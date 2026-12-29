"""Small in-memory sliding-window rate limiter for public preview routes."""

from __future__ import annotations

import threading
import time
from collections import deque
from typing import Callable


class RateLimiter:
    """Thread-safe per-key request limiter.

    Counts requests in a sliding window. A request is allowed only when the
    key has fewer than ``limit`` timestamps within the last ``window_seconds``.
    """

    def __init__(
        self,
        limit: int,
        window_seconds: int,
        *,
        clock: Callable[[], float] = time.monotonic,
        max_keys: int = 2048,
    ) -> None:
        self.limit = max(1, int(limit))
        self.window_seconds = max(1.0, float(window_seconds))
        self._clock = clock
        self._max_keys = max(1, int(max_keys))
        self._events: dict[str, deque[float]] = {}
        self._lock = threading.Lock()

    def check(self, key: str) -> tuple[bool, int]:
        """Record one request for ``key``.

        Returns ``(allowed, retry_after_seconds)``. When blocked, the request
        is not recorded.
        """
        now = self._clock()
        cutoff = now - self.window_seconds
        with self._lock:
            if len(self._events) > self._max_keys:
                self._prune_empty(cutoff)
                while len(self._events) > self._max_keys:
                    self._events.pop(next(iter(self._events)))

            bucket = self._events.get(key)
            if bucket is None:
                bucket = deque()
                self._events[key] = bucket
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()
            if len(bucket) >= self.limit:
                retry_after = max(1, int(self.window_seconds - (now - bucket[0])) + 1)
                return False, retry_after
            bucket.append(now)
            return True, 0

    def reset(self) -> None:
        with self._lock:
            self._events.clear()

    def _prune_empty(self, cutoff: float) -> None:
        stale = []
        for key, bucket in self._events.items():
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()
            if not bucket:
                stale.append(key)
        for key in stale:
            self._events.pop(key, None)
