from __future__ import annotations

import logging
import re
import threading
import uuid
from collections import deque
from datetime import datetime, timezone
from typing import Literal

from pydantic import BaseModel

LogLevel = Literal["info", "warning", "error"]

_SECRET_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"AIza[0-9A-Za-z\-_]{20,}"), "[REDACTED_API_KEY]"),
    (re.compile(r"\bsk-(?:ant-|or-|proj-)?[A-Za-z0-9\-_]{16,}"), "[REDACTED_API_KEY]"),
    (re.compile(r"\bgsk_[A-Za-z0-9\-_]{16,}"), "[REDACTED_API_KEY]"),
    (re.compile(r"\bgh[pousr]_[A-Za-z0-9]{20,}"), "[REDACTED_TOKEN]"),
    (re.compile(r"(Bearer\s+)[^\s,;\"']+", re.IGNORECASE), r"\1[REDACTED]"),
    (
        re.compile(
            r"((?:x-gemini-api-key|x-llm-api-key|x-api-key|x-app-token|api[_-]?key|token|secret|password|authorization)\s*[=:]\s*)([^\s,;\"']+)",
            re.IGNORECASE,
        ),
        r"\1[REDACTED]",
    ),
    (re.compile(r"/(?:Users|home)/[^/\s'\"]+(?:/[^\s'\"]*)*"), "[LOCAL_PATH]"),
    (
        re.compile(r"/(?:private/)?(?:var/folders|tmp)/[^\s'\"]+"),
        "[TEMP_PATH]",
    ),
]


def sanitize_log_text(text: str) -> str:
    cleaned = text
    for pattern, repl in _SECRET_PATTERNS:
        cleaned = pattern.sub(repl, cleaned)
    return cleaned


class ActivityLogEntry(BaseModel):
    id: str
    timestamp: str
    level: LogLevel
    source: str
    message: str
    detail: str = ""


class ActivityLogStore:
    """Thread-safe ring buffer + Python logger so users see clear diagnostics in terminal and UI."""

    def __init__(self, max_entries: int = 120) -> None:
        self._lock = threading.Lock()
        self._entries: deque[ActivityLogEntry] = deque(maxlen=max_entries)
        self._logger = logging.getLogger("deutsch_cv_tailor")
        if not self._logger.handlers:
            handler = logging.StreamHandler()
            handler.setFormatter(
                logging.Formatter(
                    "[%(asctime)s] %(levelname)s [%(name)s] %(message)s",
                    datefmt="%H:%M:%S",
                )
            )
            self._logger.addHandler(handler)
            self._logger.setLevel(logging.INFO)

    def add(
        self,
        level: LogLevel,
        source: str,
        message: str,
        detail: str = "",
    ) -> ActivityLogEntry:
        safe_msg = sanitize_log_text(message)
        safe_detail = sanitize_log_text(detail)[:600]
        entry = ActivityLogEntry(
            id=f"log-{uuid.uuid4().hex[:8]}",
            timestamp=datetime.now(timezone.utc).isoformat(),
            level=level,
            source=source,
            message=safe_msg,
            detail=safe_detail,
        )
        with self._lock:
            self._entries.appendleft(entry)

        log_line = f"[{source.upper()}] {safe_msg}" + (
            f" | {safe_detail}" if safe_detail else ""
        )
        if level == "error":
            self._logger.error(log_line)
        elif level == "warning":
            self._logger.warning(log_line)
        else:
            self._logger.info(log_line)
        return entry

    def list_entries(self, limit: int = 60) -> list[ActivityLogEntry]:
        with self._lock:
            return list(self._entries)[:limit]

    def clear(self) -> None:
        with self._lock:
            self._entries.clear()


activity_log = ActivityLogStore()
