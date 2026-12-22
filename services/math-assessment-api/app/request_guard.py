"""Small, dependency-free request guard for the public read-only API.

The catalog is intentionally public for teacher reference.  This guard is a
polite abuse deterrent, not an identity system: Vercel functions do not share
memory, so durable edge-level limits should be added if traffic grows.
"""

from __future__ import annotations

import time
from collections import deque
from threading import Lock

WINDOW_SECONDS = 60
# One address is often a whole school or education office, so the per-minute
# limits leave room for a training room of teachers.  Responses the CDN already
# holds never reach this guard and do not count.
BUCKET_LIMITS = {"detail": 240, "list": 120, "visitors": 60, "other": 240}


class SlidingWindowLimiter:
    def __init__(self) -> None:
        self._entries: dict[str, deque[float]] = {}
        self._lock = Lock()
        self._next_sweep = 0.0

    def allow(self, key: str, *, limit: int, window_seconds: int = WINDOW_SECONDS) -> bool:
        now = time.monotonic()
        cutoff = now - window_seconds
        with self._lock:
            if now >= self._next_sweep:
                self._entries = {
                    name: seen for name, seen in self._entries.items() if seen[-1] > cutoff
                }
                self._next_sweep = now + window_seconds
            entries = self._entries.setdefault(key, deque())
            while entries and entries[0] <= cutoff:
                entries.popleft()
            if len(entries) >= limit:
                return False
            entries.append(now)
            return True

    def clear(self) -> None:
        with self._lock:
            self._entries.clear()


limiter = SlidingWindowLimiter()


def request_bucket(path: str) -> str:
    """Name the shared allowance a path draws from, never the single record in it."""
    if path == "/api/v1/visitors":
        return "visitors"
    if path in {"/api/v1/cases", "/api/v1/references", "/api/v1/curated"}:
        return "list"
    if path.startswith(("/api/v1/cases/", "/api/v1/assessment-items/")):
        return "detail"
    return "other"


def client_key(headers: dict[str, str], bucket: str) -> str:
    """Use the first Vercel-forwarded address, without storing it permanently."""
    forwarded = headers.get("x-forwarded-for") or headers.get("x-real-ip") or "unknown"
    address = forwarded.split(",", 1)[0].strip() or "unknown"
    return f"{address}:{bucket}"
