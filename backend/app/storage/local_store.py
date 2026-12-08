from __future__ import annotations

import json
import shutil
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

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


class LocalStore:
    """Persists master profile, up to 3 side CVs, Q&A memory, and application history in gitignored data/."""

    def __init__(self, data_dir: Path, max_side_cvs: int = 3) -> None:
        self.data_dir = Path(data_dir)
        self.max_side_cvs = max_side_cvs
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self.applications_dir = self.data_dir / "applications"
        self.applications_dir.mkdir(parents=True, exist_ok=True)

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

    # --- Profile Photo ---
    def has_profile_photo(self) -> bool:
        return self.profile_photo_path.is_file() and self.profile_photo_path.stat().st_size > 0

    def get_profile_photo_bytes(self) -> Optional[bytes]:
        if not self.has_profile_photo():
            return None
        return self.profile_photo_path.read_bytes()

    def save_profile_photo(self, jpeg_bytes: bytes) -> Path:
        self.profile_photo_path.write_bytes(jpeg_bytes)
        return self.profile_photo_path

    def delete_profile_photo(self) -> None:
        if self.profile_photo_path.exists():
            self.profile_photo_path.unlink()

    # --- Master CV ---
    def get_master_cv(self) -> MasterCV:
        if not self.master_profile_path.exists():
            return MasterCV()
        data = json.loads(self.master_profile_path.read_text(encoding="utf-8"))
        return MasterCV.model_validate(data)

    def save_master_cv(self, cv: MasterCV) -> MasterCV:
        self.master_profile_path.write_text(
            cv.model_dump_json(indent=2), encoding="utf-8"
        )
        return cv

    # --- Side CVs (max 3) ---
    def list_side_cvs(self) -> list[SideCV]:
        if not self.side_cvs_path.exists():
            return []
        raw = json.loads(self.side_cvs_path.read_text(encoding="utf-8"))
        return [SideCV.model_validate(item) for item in raw]

    def _save_side_cvs(self, items: list[SideCV]) -> None:
        self.side_cvs_path.write_text(
            json.dumps([i.model_dump() for i in items], indent=2, ensure_ascii=False),
            encoding="utf-8",
        )

    def add_side_cv(self, payload: SideCVCreate) -> SideCV:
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
        items = self.list_side_cvs()
        for item in items:
            if item.id == side_cv_id:
                item.active = active
                self._save_side_cvs(items)
                return item
        raise KeyError(f"Side CV not found: {side_cv_id}")

    def delete_side_cv(self, side_cv_id: str) -> None:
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
        if not self.qa_memory_path.exists():
            return []
        raw = json.loads(self.qa_memory_path.read_text(encoding="utf-8"))
        return [QAMemoryEntry.model_validate(item) for item in raw]

    def _save_qa_memory(self, entries: list[QAMemoryEntry]) -> None:
        self.qa_memory_path.write_text(
            json.dumps([e.model_dump() for e in entries], indent=2, ensure_ascii=False),
            encoding="utf-8",
        )

    def append_qa_memory(self, new_entries: list[tuple[str, str, str]]) -> int:
        """Append (question, answer, topic) entries, skipping blank or duplicate answers."""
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
        entries = self.list_qa_memory()
        for entry in entries:
            if entry.id == entry_id:
                entry.answer = answer.strip()
                self._save_qa_memory(entries)
                return entry
        raise KeyError(f"Q&A memory entry not found: {entry_id}")

    def delete_qa_memory(self, entry_id: str) -> None:
        entries = self.list_qa_memory()
        filtered = [e for e in entries if e.id != entry_id]
        if len(filtered) == len(entries):
            raise KeyError(f"Q&A memory entry not found: {entry_id}")
        self._save_qa_memory(filtered)

    def get_profile_bundle(self) -> ProfileBundle:
        return ProfileBundle(
            master_cv=self.get_master_cv(),
            side_cvs=self.list_side_cvs(),
            qa_memory=self.list_qa_memory(),
            has_photo=self.has_profile_photo(),
        )

    # --- Applications History ---
    def _app_dir(self, application_id: str) -> Path:
        safe_id = "".join(c for c in application_id if c.isalnum() or c in ("-", "_"))
        if not safe_id:
            raise ValueError("Invalid application_id")
        return self.applications_dir / safe_id

    def save_application(self, record: ApplicationRecord) -> ApplicationRecord:
        record.updated_at = datetime.now(timezone.utc).isoformat()
        app_dir = self._app_dir(record.application_id)
        app_dir.mkdir(parents=True, exist_ok=True)
        (app_dir / "record.json").write_text(
            record.model_dump_json(indent=2), encoding="utf-8"
        )
        for lang, tex in record.latex_sources.items():
            (app_dir / f"cv_{lang}.tex").write_text(tex, encoding="utf-8")
        return record

    def save_application_pdf(
        self, application_id: str, lang: str, pdf_bytes: bytes
    ) -> Path:
        app_dir = self._app_dir(application_id)
        app_dir.mkdir(parents=True, exist_ok=True)
        pdf_path = app_dir / f"cv_{lang}.pdf"
        pdf_path.write_bytes(pdf_bytes)
        return pdf_path

    def get_application(self, application_id: str) -> ApplicationRecord:
        record_path = self._app_dir(application_id) / "record.json"
        if not record_path.exists():
            raise KeyError(f"Application not found: {application_id}")
        return ApplicationRecord.model_validate_json(
            record_path.read_text(encoding="utf-8")
        )

    def list_applications(self) -> list[ApplicationSummary]:
        summaries: list[ApplicationSummary] = []
        for path in self.applications_dir.glob("*/record.json"):
            try:
                rec = ApplicationRecord.model_validate_json(
                    path.read_text(encoding="utf-8")
                )
                summaries.append(
                    ApplicationSummary(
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
                )
            except Exception:
                continue
        summaries.sort(key=lambda s: (s.pinned, s.updated_at), reverse=True)
        return summaries

    def update_application_meta(
        self,
        application_id: str,
        *,
        custom_title: Optional[str] = None,
        pinned: Optional[bool] = None,
    ) -> ApplicationRecord:
        rec = self.get_application(application_id)
        if custom_title is not None:
            rec.custom_title = custom_title.strip()
        if pinned is not None:
            rec.pinned = pinned
        return self.save_application(rec)

    def delete_application(self, application_id: str) -> None:
        app_dir = self._app_dir(application_id)
        if not app_dir.exists():
            raise KeyError(f"Application not found: {application_id}")
        shutil.rmtree(app_dir)
