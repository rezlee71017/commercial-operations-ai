"""Bounded process-local session memory with idle TTL and least-recently-used eviction."""
from collections import OrderedDict
from dataclasses import dataclass, field
from datetime import datetime, timezone
from time import monotonic
from typing import Callable

from app.schemas import SessionMemory


@dataclass
class SessionRecord:
    session_id: str
    created_at: str = field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    memory: SessionMemory = field(default_factory=SessionMemory)
    last_accessed: float = 0.0


class SessionStore:
    def __init__(
        self,
        ttl_seconds: float = 30 * 60,
        max_sessions: int = 1000,
        clock: Callable[[], float] = monotonic,
    ) -> None:
        if ttl_seconds <= 0 or max_sessions < 1:
            raise ValueError("ttl_seconds must be positive and max_sessions must be at least one")
        self.ttl_seconds = ttl_seconds
        self.max_sessions = max_sessions
        self._clock = clock
        self._records: OrderedDict[str, SessionRecord] = OrderedDict()

    def _purge_expired(self) -> None:
        now = self._clock()
        expired = [key for key, record in self._records.items() if now - record.last_accessed >= self.ttl_seconds]
        for key in expired:
            self._records.pop(key, None)

    def _touch(self, record: SessionRecord) -> SessionRecord:
        record.last_accessed = self._clock()
        self._records.move_to_end(record.session_id)
        return record

    def get_or_create(self, session_id: str) -> tuple[SessionRecord, bool]:
        self._purge_expired()
        record = self._records.get(session_id)
        if record is not None:
            return self._touch(record), False
        while len(self._records) >= self.max_sessions:
            self._records.popitem(last=False)
        record = SessionRecord(session_id=session_id, last_accessed=self._clock())
        self._records[session_id] = record
        return record, True

    def get(self, session_id: str) -> SessionRecord | None:
        self._purge_expired()
        record = self._records.get(session_id)
        return self._touch(record) if record is not None else None

    def set_memory(self, session_id: str, memory: SessionMemory) -> SessionRecord:
        record, _ = self.get_or_create(session_id)
        record.memory = memory
        return self._touch(record)

    def clear_memory(self, session_id: str) -> SessionRecord | None:
        record = self.get(session_id)
        if record is not None:
            record.memory = SessionMemory()
        return record
