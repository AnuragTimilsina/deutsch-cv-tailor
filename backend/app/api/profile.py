from __future__ import annotations

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import Response
from starlette.concurrency import run_in_threadpool

from app.api.deps import get_gemini_service, get_store
from app.schemas.cv import (
    MasterCV,
    QAMemoryEntry,
    QAMemoryUpdate,
    SideCV,
    SideCVCreate,
    SideCVToggle,
)
from app.schemas.workflow import ProfileBundle
from app.services.activity_log import activity_log
from app.services.cv_importer import (
    extract_text_from_upload,
    import_master_cv_from_upload,
)
from app.services.llm.base import LLMProvider
from app.services.photo_processor import MAX_PHOTO_BYTES, sanitize_and_normalize_photo
from app.storage.local_store import LocalStore

router = APIRouter(prefix="/api/profile", tags=["profile"])

MAX_DOCUMENT_BYTES = 15 * 1024 * 1024
_UPLOAD_CHUNK_SIZE = 64 * 1024


async def _read_upload_bounded(
    upload: UploadFile, max_bytes: int, limit_label: str
) -> bytes:
    """Stream-read an UploadFile in fixed chunks and abort with HTTP 413 before exhausting RAM."""
    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = await upload.read(_UPLOAD_CHUNK_SIZE)
        if not chunk:
            break
        total += len(chunk)
        if total > max_bytes:
            raise HTTPException(
                status_code=413,
                detail=f"Uploaded file exceeds the {limit_label} limit.",
            )
        chunks.append(chunk)
    return b"".join(chunks)


@router.get("", response_model=ProfileBundle)
def get_profile(store: LocalStore = Depends(get_store)) -> ProfileBundle:
    return store.get_profile_bundle()


@router.put("", response_model=MasterCV)
def save_profile(
    cv: MasterCV,
    store: LocalStore = Depends(get_store),
) -> MasterCV:
    return store.save_master_cv(cv)


@router.post("/import", response_model=MasterCV)
async def import_master_cv(
    file: UploadFile = File(...),
    save: bool = Form(default=True),
    store: LocalStore = Depends(get_store),
    gemini: LLMProvider = Depends(get_gemini_service),
) -> MasterCV:
    content = await _read_upload_bounded(file, MAX_DOCUMENT_BYTES, "15 MB")
    try:
        parsed = await run_in_threadpool(
            import_master_cv_from_upload,
            file.filename or "cv.pdf",
            content,
            gemini,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    if save:
        await run_in_threadpool(store.save_master_cv, parsed)
    return parsed


@router.get("/side-cvs", response_model=list[SideCV])
def list_side_cvs(store: LocalStore = Depends(get_store)) -> list[SideCV]:
    return store.list_side_cvs()


@router.post("/side-cvs", response_model=SideCV)
def create_side_cv_text(
    payload: SideCVCreate,
    store: LocalStore = Depends(get_store),
) -> SideCV:
    try:
        return store.add_side_cv(payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/side-cvs/upload", response_model=SideCV)
async def upload_side_cv(
    label: str = Form(...),
    file: UploadFile = File(...),
    store: LocalStore = Depends(get_store),
    gemini: LLMProvider = Depends(get_gemini_service),
) -> SideCV:
    content = await _read_upload_bounded(file, MAX_DOCUMENT_BYTES, "15 MB")
    try:
        raw_text, source_type = await run_in_threadpool(
            extract_text_from_upload,
            file.filename or "side_cv.pdf",
            content,
            gemini,
        )
        return await run_in_threadpool(
            store.add_side_cv,
            SideCVCreate(
                label=label,
                content=raw_text,
                source_type=source_type,  # type: ignore[arg-type]
                filename=file.filename or "",
                active=True,
            ),
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.patch("/side-cvs/{side_cv_id}", response_model=SideCV)
def toggle_side_cv(
    side_cv_id: str,
    payload: SideCVToggle,
    store: LocalStore = Depends(get_store),
) -> SideCV:
    try:
        return store.toggle_side_cv(side_cv_id, payload.active)
    except KeyError as exc:
        msg = str(exc.args[0]) if exc.args else "Side CV not found."
        raise HTTPException(status_code=404, detail=msg) from exc


@router.delete("/side-cvs/{side_cv_id}")
def delete_side_cv(
    side_cv_id: str,
    store: LocalStore = Depends(get_store),
) -> dict[str, str]:
    try:
        store.delete_side_cv(side_cv_id)
        return {"status": "deleted", "id": side_cv_id}
    except KeyError as exc:
        msg = str(exc.args[0]) if exc.args else "Side CV not found."
        raise HTTPException(status_code=404, detail=msg) from exc


@router.patch("/qa-memory/{entry_id}", response_model=QAMemoryEntry)
def update_qa_memory(
    entry_id: str,
    payload: QAMemoryUpdate,
    store: LocalStore = Depends(get_store),
) -> QAMemoryEntry:
    try:
        return store.update_qa_memory(entry_id, payload.answer)
    except KeyError as exc:
        msg = str(exc.args[0]) if exc.args else "Q&A memory entry not found."
        raise HTTPException(status_code=404, detail=msg) from exc


@router.delete("/qa-memory/{entry_id}")
def delete_qa_memory(
    entry_id: str,
    store: LocalStore = Depends(get_store),
) -> dict[str, str]:
    try:
        store.delete_qa_memory(entry_id)
        return {"status": "deleted", "id": entry_id}
    except KeyError as exc:
        msg = str(exc.args[0]) if exc.args else "Q&A memory entry not found."
        raise HTTPException(status_code=404, detail=msg) from exc


@router.get("/photo")
def get_profile_photo(store: LocalStore = Depends(get_store)) -> Response:
    photo = store.get_profile_photo_bytes()
    if not photo:
        raise HTTPException(status_code=404, detail="No profile photo uploaded.")
    return Response(
        content=photo,
        media_type="image/jpeg",
        headers={"Cache-Control": "no-store"},
    )


@router.post("/photo")
async def upload_profile_photo(
    file: UploadFile = File(...),
    aspect: str = Form(default="portrait"),
    store: LocalStore = Depends(get_store),
) -> dict[str, object]:
    raw_bytes = await _read_upload_bounded(file, MAX_PHOTO_BYTES, "10 MB")
    aspect_mode = "square" if aspect == "square" else "portrait"
    try:
        normalized_jpeg = await run_in_threadpool(
            sanitize_and_normalize_photo,
            raw_bytes,
            aspect_mode,
        )
    except ValueError as exc:
        activity_log.add("warning", "photo", f"Rejected photo upload: {exc}")
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    await run_in_threadpool(store.save_profile_photo, normalized_jpeg)
    activity_log.add(
        "info",
        "photo",
        f"Saved sanitized CV profile photo ({len(normalized_jpeg) // 1024} KB, {aspect_mode}).",
    )
    return {
        "has_photo": True,
        "size_bytes": len(normalized_jpeg),
        "aspect": aspect_mode,
    }


@router.delete("/photo")
def delete_profile_photo(
    store: LocalStore = Depends(get_store),
) -> dict[str, object]:
    store.delete_profile_photo()
    activity_log.add("info", "photo", "Removed saved CV profile photo.")
    return {"has_photo": False}
