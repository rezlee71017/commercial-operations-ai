"""Tries providers in order with bounded, polite retries. Business logic never sees provider details."""
import asyncio
import json
import time
from collections.abc import Awaitable, Callable
from datetime import date
from pathlib import Path

from app.errors import FALLBACK_KINDS, ProviderError
from app.providers.base import Provider
from app.schemas import Attempt, ChatRequest, ChatResponse


class ProviderRouter:
    def __init__(
        self,
        providers: list[Provider],
        max_retries: int = 1,
        max_wait_s: float = 20.0,
        sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
        cooldown_s: float = 0.0,
        clock: Callable[[], float] = time.monotonic,
        usage_path: Path | None = None,
    ):
        self.providers = providers
        self.usage_path = usage_path
        self.max_retries = max_retries
        self.max_wait_s = max_wait_s
        self.sleep = sleep
        # A provider that is rate limited or down is skipped for a while, so later questions do not wait for it again.
        self.cooldown_s = cooldown_s
        self.clock = clock
        self._cool_until: dict[str, float] = {}

    def _record(self, provider: str, outcome: str) -> None:
        """Daily request counts per provider, kept locally. Never breaks a request."""
        if self.usage_path is None:
            return
        try:
            data = json.loads(self.usage_path.read_text()) if self.usage_path.exists() else {}
            row = data.setdefault(date.today().isoformat(), {}).setdefault(provider, {})
            row[outcome] = row.get(outcome, 0) + 1
            self.usage_path.write_text(json.dumps(data, indent=1))
        except (OSError, ValueError, AttributeError):
            pass

    @property
    def cooling_down(self) -> list[str]:
        now = self.clock()
        return [name for name, until in self._cool_until.items() if until > now]

    @property
    def names(self) -> list[str]:
        return [p.name for p in self.providers]

    async def chat(self, req: ChatRequest) -> ChatResponse:
        candidates = [p for p in self.providers if req.provider in (None, p.name)]
        if not candidates:
            raise ProviderError("auth", req.provider or "none", None, "no provider is configured")
        # Skip providers that are cooling down, unless that would leave nothing to try or the caller forced one.
        resting = set(self.cooling_down)
        active = [p for p in candidates if p.name not in resting]
        if req.provider is not None or not active:
            active = candidates
        attempts: list[Attempt] = []
        last: ProviderError | None = None
        for provider in active:
            for retry in range(self.max_retries + 1):
                try:
                    res = await provider.chat(req)
                except ProviderError as e:
                    last = e
                    self._record(provider.name, e.kind)
                    attempts.append(Attempt(provider=provider.name, ok=False, error_kind=e.kind))
                    # Timeout retries once even without Retry-After. Rate limits wait only when the wait is short.
                    wait = e.retry_after_s
                    retryable = e.kind == "timeout" or (e.kind in ("rate_limited", "unavailable") and wait is not None and wait <= self.max_wait_s)
                    if retryable and retry < self.max_retries:
                        await self.sleep(0 if wait is None else wait + 1)
                        continue
                    if e.kind not in FALLBACK_KINDS:
                        raise  # auth / bad_request: another provider would not fix this request
                    if self.cooldown_s > 0:
                        rest = max(self.cooldown_s, wait or 0.0)
                        self._cool_until[provider.name] = self.clock() + min(rest, 300.0)
                    break  # try the next provider
                else:
                    self._cool_until.pop(provider.name, None)
                    self._record(provider.name, "ok")
                    res.attempts = [*attempts, Attempt(provider=provider.name, ok=True)]
                    return res
        assert last is not None
        raise last
