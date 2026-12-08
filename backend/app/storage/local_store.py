from __future__ import annotations

import json
import os
import re
import shutil
import tempfile
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from app.config import ensure_private_dir
from app.schemas.cv import (
    MasterCV,
    QAMemoryEntry,
    SideCV,
    SideCVCreate,
)
from app.schemas.workflow import (
    ApplicationRecord,
    ApplicationSummary,
    ProfileBundle,
)
from app.services.activity_log import activity_log

_VALID_APP_ID_RE = re.compile(r"^[A-Za-z0-9_-]{1,64}$")
_VALID_LANG_KEYS = {"de", "en"}

_LOCK_REGISTRY_GUARD = threading.Lock()
_STORE_LOCKS: dict[str, threading.RLock] = {}


def _get_lock_for_dir(data_dir: Path) -> threading.RLock:
    key = str(data_dir.resolve())
    with _LOCK_REGISTRY_GUARD:
        lock = _STORE_LOCKS.get(key)
        if lock is None:
            lock = threading.RLock()
            _STORE_LOCKS[key] = lock
        return lock


def _atomic_write_bytes(path: Path, data: bytes) -> None:
    """Atomically write bytes with 0600 permissions via temp file + fsync + os.replace."""
    ensure_private_dir(path.parent)
    tmp_path: Optional[Path] = None
    try:
        with tempfile.NamedTemporaryFile(
            mode="wb",
            dir=str(path.parent),
            prefix=f".{path.name}.",
            suffix=".tmp",
            delete=False,
        ) as tmp:
            tmp_path = Path(tmp.name)
            tmp.write(data)
            tmp.flush()
            os.fsync(tmp.fileno())
        if os.name == "posix":
            try:
                os.chmod(tmp_path, 0o600)
            except OSError:
                pass
        os.replace(tmp_path, path)
    except Exception:
        if tmp_path is not None:
            tmp_path.unlink(missing_ok=True)
        raise


def _atomic_write_text(path: Path, text: str) -> None:
    _atomic_write_bytes(path, text.encode("utf-8"))


def _summary_from_record(rec: ApplicationRecord) -> ApplicationSummary:
    return ApplicationSummary(
        application_id=rec.application_id,
        company=rec.job.company or rec.job_requirements.company,
        role_title=rec.custom_title
        or rec.job.role_title
        or rec.job_requirements.role_title,
        custom_title=rec.custom_title,
        pinned=rec.pinned,
        language_mode=rec.language_mode,
        baseline_ats_score=rec.baseline_ats_score,
        latest_ats_scores={
            k: v.overall_score for k, v in rec.ats_reports.items()
        },
        updated_at=rec.updated_at,
    )


class LocalStore:
    """Thread-safe, atomic local persistence for master profile, side CVs, Q&A memory, photo, and history."""

    def __init__(self, data_dir: Path, max_side_cvs: int = 3) -> None:
        self.data_dir = Path(data_dir)
        self.max_side_cvs = max_side_cvs
        ensure_private_dir(self.data_dir)
        self.applications_dir = ensure_private_dir(self.data_dir / "applications")
        self._lock = _get_lock_for_dir(self.data_dir)

    @property
    def master_profile_path(self) -> Path:
        return self.data_dir / "master_profile.json"

    @property
    def side_cvs_path(self) -> Path:
        return self.data_dir / "side_cvs.json"

    @property
    def qa_memory_path(self) -> Path:
        return self.data_dir / "qa_memory.json"

    @property
    def profile_photo_path(self) -> Path:
        return self.data_dir / "profile_photo.jpg"

    @property
    def applications_index_path(self) -> Path:
        return self.applications_dir / "index.json"

    # --- Profile Photo ---
    def has_profile_photo(self) -> bool:
        try:
            return self.profile_photo_path.is_file() and self.profile_photo_path.stat().st_size > 0
        except OSError:
            return False

    def get_profile_photo_bytes(self) -> Optional[bytes]:
        try:
            data = self.profile_photo_path.read_bytes()
            return data if data else None
        except FileNotFoundError:
            return None

    def save_profile_photo(self, jpeg_bytes: bytes) -> Path:
        with self._lock:
            _atomic_write_bytes(self.profile_photo_path, jpeg_bytes)
            return self.profile_photo_path

    def delete_profile_photo(self) -> None:
        with self._lock:
            self.profile_photo_path.unlink(missing_ok=True)

    # --- Master CV ---
    def get_master_cv(self) -> MasterCV:
        with self._lock:
            try:
                raw = self.master_profile_path.read_text(encoding="utf-8")
            except FileNotFoundError:
                return MasterCV()
            return MasterCV.model_validate(json.loads(raw))

    def save_master_cv(self, cv: MasterCV) -> MasterCV:
        with self._lock:
            _atomic_write_text(
                self.master_profile_path, cv.model_dump_json(indent=2)
            )
            return cv

    # --- Side CVs (max 3) ---
    def list_side_cvs(self) -> list[SideCV]:
        with self._lock:
            try:
                raw = json.loads(self.side_cvs_path.read_text(encoding="utf-8"))
            except FileNotFoundError:
                return []
            return [SideCV.model_validate(item) for item in raw]

    def _save_side_cvs(self, items: list[SideCV]) -> None:
        _atomic_write_text(
            self.side_cvs_path,
            json.dumps([i.model_dump() for i in items], indent=2, ensure_ascii=False),
        )

    def add_side_cv(self, payload: SideCVCreate) -> SideCV:
        with self._lock:
            existing = self.list_side_cvs()
            if len(existing) >= self.max_side_cvs:
                raise ValueError(
                    f"Maximum of {self.max_side_cvs} side CVs reached. Delete one before adding another."
                )
            side_cv = SideCV(
                id=f"side-{uuid.uuid4().hex[:8]}",
                label=payload.label.strip(),
                source_type=payload.source_type,
                filename=payload.filename,
                content=payload.content.strip(),
                active=payload.active,
            )
            existing.append(side_cv)
            self._save_side_cvs(existing)
            return side_cv

    def toggle_side_cv(self, side_cv_id: str, active: bool) -> SideCV:
        with self._lock:
            items = self.list_side_cvs()
            for item in items:
                if item.id == side_cv_id:
                    item.active = active
                    self._save_side_cvs(items)
                    return item
            raise KeyError(f"Side CV not found: {side_cv_id}")

    def delete_side_cv(self, side_cv_id: str) -> None:
        with self._lock:
            items = self.list_side_cvs()
            filtered = [i for i in items if i.id != side_cv_id]
            if len(filtered) == len(items):
                raise KeyError(f"Side CV not found: {side_cv_id}")
            self._save_side_cvs(filtered)

    def get_active_side_cvs(
        self, selected_ids: Optional[list[str]] = None
    ) -> list[SideCV]:
        all_items = self.list_side_cvs()
        if selected_ids is not None:
            id_set = set(selected_ids)
            return [i for i in all_items if i.id in id_set]
        return [i for i in all_items if i.active]

    # --- Q&A Memory ---
    def list_qa_memory(self) -> list[QAMemoryEntry]:
        with self._lock:
            try:
                raw = json.loads(self.qa_memory_path.read_text(encoding="utf-8"))
            except FileNotFoundError:
                return []
            return [QAMemoryEntry.model_validate(item) for item in raw]

    def _save_qa_memory(self, entries: list[QAMemoryEntry]) -> None:
        _atomic_write_text(
            self.qa_memory_path,
            json.dumps([e.model_dump() for e in entries], indent=2, ensure_ascii=False),
        )

    def append_qa_memory(self, new_entries: list[tuple[str, str, str]]) -> int:
        """Append (question, answer, topic) entries atomically, skipping blanks and duplicates."""
        with self._lock:
            existing = self.list_qa_memory()
            seen = {(e.question.strip().lower(), e.answer.strip().lower()) for e in existing}
            added = 0
            for question, answer, topic in new_entries:
                q, a = question.strip(), answer.strip()
                if not a:
                    continue
                key = (q.lower(), a.lower())
                if key in seen:
                    continue
                seen.add(key)
                existing.append(
                    QAMemoryEntry(
                        id=f"qa-{uuid.uuid4().hex[:8]}",
                        question=q,
                        answer=a,
                        topic=topic.strip(),
                    )
                )
                added += 1
            if added:
                self._save_qa_memory(existing)
            return added

    def update_qa_memory(self, entry_id: str, answer: str) -> QAMemoryEntry:
        with self._lock:
            entries = self.list_qa_memory()
            for entry in entries:
                if entry.id == entry_id:
                    entry.answer = answer.strip()
                    self._save_qa_memory(entries)
                    return entry
            raise KeyError(f"Q&A memory entry not found: {entry_id}")

    def delete_qa_memory(self, entry_id: str) -> None:
        with self._lock:
            entries = self.list_qa_memory()
            filtered = [e for e in entries if e.id != entry_id]
            if len(filtered) == len(entries):
                raise KeyError(f"Q&A memory entry not found: {entry_id}")
            self._save_qa_memory(filtered)

    def get_profile_bundle(self) -> ProfileBundle:
        with self._lock:
            return ProfileBundle(
                master_cv=self.get_master_cv(),
                side_cvs=self.list_side_cvs(),
                qa_memory=self.list_qa_memory(),
                has_photo=self.has_profile_photo(),
            )

    # --- Applications History ---
    def _app_dir(self, application_id: str) -> Path:
        if not application_id or not _VALID_APP_ID_RE.match(application_id):
            raise ValueError(
                "Invalid application_id: expected 1-64 alphanumeric, '-' or '_' characters."
            )
        resolved = (self.applications_dir / application_id).resolve()
        if resolved.parent != self.applications_dir.resolve():
            raise ValueError("Invalid application_id path.")
        return resolved

    def _validate_lang(self, lang: str) -> str:
        if lang not in _VALID_LANG_KEYS:
            raise ValueError(f"Invalid language code '{lang}'. Expected 'de' or 'en'.")
        return lang

    def _load_index_unlocked(self) -> Optional[dict[str, ApplicationSummary]]:
        try:
            raw = json.loads(self.applications_index_path.read_text(encoding="utf-8"))
            if not isinstance(raw, dict):
                return None
            return {
                app_id: ApplicationSummary.model_validate(item)
                for app_id, item in raw.items()
            }
        except Exception:
            return None

    def _save_index_unlocked(self, index: dict[str, ApplicationSummary]) -> None:
        _atomic_write_text(
            self.applications_index_path,
            json.dumps(
                {k: v.model_dump() for k, v in index.items()},
                indent=2,
                ensure_ascii=False,
            ),
        )

    def _rebuild_index_unlocked(self) -> dict[str, ApplicationSummary]:
        index: dict[str, ApplicationSummary] = {}
        for path in self.applications_dir.glob("*/record.json"):
            try:
                rec = ApplicationRecord.model_validate_json(
                    path.read_text(encoding="utf-8")
                )
                index[rec.application_id] = _summary_from_record(rec)
            except Exception as exc:
                activity_log.add(
                    "warning",
                    "storage",
                    f"Skipping unreadable application record '{path.parent.name}'.",
                    str(exc)[:200],
                )
        self._save_index_unlocked(index)
        return index

    def save_application(self, record: ApplicationRecord) -> ApplicationRecord:
        with self._lock:
            record.updated_at = datetime.now(timezone.utc).isoformat()
            app_dir = ensure_private_dir(self._app_dir(record.application_id))
            _atomic_write_text(
                app_dir / "record.json", record.model_dump_json(indent=2)
            )
            for lang, tex in record.latex_sources.items():
                safe_lang = self._validate_lang(lang)
                _atomic_write_text(app_dir / f"cv_{safe_lang}.tex", tex)
            index = self._load_index_unlocked()
            if index is None:
                index = self._rebuild_index_unlocked()
            index[record.application_id] = _summary_from_record(record)
            self._save_index_unlocked(index)
            return record

    def save_application_pdf(
        self, application_id: str, lang: str, pdf_bytes: bytes
    ) -> Path:
        safe_lang = self._validate_lang(lang)
        with self._lock:
            app_dir = ensure_private_dir(self._app_dir(application_id))
            pdf_path = app_dir / f"cv_{safe_lang}.pdf"
            _atomic_write_bytes(pdf_path, pdf_bytes)
            return pdf_path

    def get_application(self, application_id: str) -> ApplicationRecord:
        with self._lock:
            record_path = self._app_dir(application_id) / "record.json"
            try:
                raw = record_path.read_text(encoding="utf-8")
            except FileNotFoundError as exc:
                raise KeyError(f"Application not found: {application_id}") from exc
            return ApplicationRecord.model_validate_json(raw)

    def list_applications(self) -> list[ApplicationSummary]:
        with self._lock:
            index = self._load_index_unlocked()
            if index is None:
                index = self._rebuild_index_unlocked()
            summaries = list(index.values())
            summaries.sort(key=lambda s: (s.pinned, s.updated_at), reverse=True)
            return summaries

    def update_application_meta(
        self,
        application_id: str,
        *,
        custom_title: Optional[str] = None,
        pinned: Optional[bool] = None,
    ) -> ApplicationRecord:
        with self._lock:
            rec = self.get_application(application_id)
            if custom_title is not None:
                rec.custom_title = custom_title.strip()
            if pinned is not None:
                rec.pinned = pinned
            return self.save_application(rec)

    def delete_application(self, application_id: str) -> None:
        with self._lock:
            app_dir = self._app_dir(application_id)
            if not app_dir.exists():
                raise KeyError(f"Application not found: {application_id}")
            shutil.rmtree(app_dir)
            index = self._load_index_unlocked()
            if index is not None and application_id in index:
                index.pop(application_id, None)
                self._save_index_unlocked(index)
