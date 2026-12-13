"""Satu boundary outbound MAGMA: allowlist, pacing, timeout, dan sanitasi error.

Tidak ada URL yang dapat dikendalikan klien, tidak ada redirect bebas, tidak ada
retry otomatis. Transport dapat di-inject untuk tes offline; mode live tetap
terkunci oleh konfigurasi dan gate Nafis.
"""

from __future__ import annotations

import asyncio
import re
import threading
import time
from dataclasses import dataclass
from typing import Any, Literal, Protocol

import httpx

ALLOWED_HOST = "vsi.esdm.go.id"
ALLOWED_BASE_PATH = "/data"

# Shared by all transport/adapter instances in this single-worker service.
_PACING_LOCK = threading.Lock()
_NEXT_ALLOWED_REQUEST_AT = 0.0

Method = Literal["GET", "POST"]

# Hanya endpoint/parameter yang terdokumentasi di MAGMA_INTEGRATION_SPEC.md.
_ALLOWED: dict[tuple[Method, re.Pattern[str]], frozenset[str]] = {
    ("POST", re.compile(r"^/data/api/login/stakeholder$")): frozenset({"app_id", "secret_key"}),
    ("GET", re.compile(r"^/data/api/v2/volcano/list$")): frozenset(),
    ("GET", re.compile(r"^/data/api/v2/volcano/list/status$")): frozenset(),
    ("GET", re.compile(r"^/data/api/v2/volcano/list/status-date$")): frozenset(),
    ("GET", re.compile(r"^/data/api/v2/volcano/var$")): frozenset(),
    ("GET", re.compile(r"^/data/api/v2/volcano/var/[^/]+$")): frozenset({"page"}),
    ("GET", re.compile(r"^/data/api/v2/volcano/var/[^/]+/[^/]+$")): frozenset(),
    ("GET", re.compile(r"^/data/api/public/geohazard/my-location$")): frozenset({"lat", "lng"}),
}


class MagmaTransportError(Exception):
    """Error transport generik; tidak membawa URL kredensial atau badan sensitif."""


class MagmaHttpError(MagmaTransportError):
    def __init__(self, status_code: int, code: str, retry_after: int | None = None) -> None:
        super().__init__(f"MAGMA HTTP {status_code}")
        self.status_code = status_code
        self.code = code
        self.retry_after = retry_after


@dataclass(frozen=True)
class TransportResponse:
    status_code: int
    payload: Any
    headers: dict[str, str]


class HttpTransport(Protocol):
    async def request(
        self,
        method: str,
        url: str,
        params: dict[str, Any],
        headers: dict[str, str],
        timeout_sec: float,
    ) -> TransportResponse: ...


class HttpxTransport:
    """Transport live;ActiveOnly saat mode LIVE dan gate Nafis terbuka."""

    def __init__(self, max_response_bytes: int = 2_000_000) -> None:
        self.max_response_bytes = max_response_bytes

    async def request(
        self,
        method: str,
        url: str,
        params: dict[str, Any],
        headers: dict[str, str],
        timeout_sec: float,
    ) -> TransportResponse:
        try:
            async with httpx.AsyncClient(
                follow_redirects=False,
                timeout=httpx.Timeout(timeout_sec),
            ) as client:
                response = await client.request(method, url, params=params, headers=headers)
        except httpx.HTTPError as exc:
            # Jangan sertakan pesan exc: dapat berisi URL dengan secret.
            raise MagmaTransportError("Gagal menghubungi MAGMA.") from exc
        if len(response.content) > self.max_response_bytes:
            raise MagmaTransportError("Respons MAGMA terlalu besar.")
        retry_raw = response.headers.get("retry-after")
        try:
            retry_after = int(retry_raw) if retry_raw is not None else None
        except ValueError:
            retry_after = None
        try:
            payload = response.json()
        except ValueError:
            payload = None
        return TransportResponse(
            status_code=response.status_code,
            payload=payload,
            headers={"retry-after": str(retry_after)} if retry_after is not None else {},
        )


class MagmaTransport:
    def __init__(
        self,
        *,
        transport: HttpTransport,
        min_pacing_sec: float = 3.0,
        timeout_sec: float = 10.0,
    ) -> None:
        self.transport = transport
        self.min_pacing_sec = min_pacing_sec
        self.timeout_sec = timeout_sec

    @staticmethod
    def allowed_path(method: str, path: str) -> bool:
        return any(
            method == candidate_method and pattern.match(path)
            for candidate_method, pattern in _ALLOWED
        )

    @staticmethod
    def allowed_params(method: str, path: str, params: dict[str, Any]) -> bool:
        for (candidate_method, pattern), allowed in _ALLOWED.items():
            if candidate_method == method and pattern.match(path):
                return set(params).issubset(allowed)
        return False

    def build_url(self, method: Method, path: str) -> str:
        """URL dibangun server-side dari host/path yang diizinkan."""

        if not path.startswith(ALLOWED_BASE_PATH + "/") or not self.allowed_path(method, path):
            raise MagmaTransportError("Path MAGMA tidak diizinkan.")
        return f"https://{ALLOWED_HOST}{path}"

    async def request(
        self,
        method: Method,
        path: str,
        params: dict[str, Any] | None = None,
        headers: dict[str, str] | None = None,
        *,
        pace: bool = True,
    ) -> TransportResponse:
        params = params or {}
        if not self.allowed_path(method, path):
            raise MagmaTransportError("Permintaan MAGMA tidak diizinkan.")
        if not self.allowed_params(method, path, params):
            raise MagmaTransportError("Parameter MAGMA tidak diizinkan.")
        url = self.build_url(method, path)
        global _NEXT_ALLOWED_REQUEST_AT
        wait = 0.0
        if pace and self.min_pacing_sec > 0:
            with _PACING_LOCK:
                now = time.monotonic()
                scheduled_at = max(now, _NEXT_ALLOWED_REQUEST_AT)
                _NEXT_ALLOWED_REQUEST_AT = scheduled_at + self.min_pacing_sec
                wait = scheduled_at - now
        if wait > 0:
            await asyncio.sleep(wait)
        response = await self.transport.request(method, url, params, headers or {}, self.timeout_sec)
        if response.status_code == 429:
            retry_raw = response.headers.get("retry-after")
            retry_after = int(retry_raw) if retry_raw and retry_raw.isdigit() else None
            raise MagmaHttpError(429, "MAGMA_RATE_LIMITED", retry_after)
        if response.status_code in (401, 403):
            raise MagmaHttpError(response.status_code, "MAGMA_AUTH_ERROR")
        if response.status_code >= 500:
            raise MagmaHttpError(response.status_code, "MAGMA_UPSTREAM_ERROR")
        if response.status_code >= 400:
            raise MagmaHttpError(response.status_code, "MAGMA_REQUEST_ERROR")
        return response
