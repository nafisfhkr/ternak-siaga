"""Domain errors yang diterjemahkan ke error envelope kontrak internal.

Tidak pernah membawa stack trace, secret, atau detail upstream ke klien.
"""

from typing import Any


class ApiError(Exception):
    """Error aplikasi dengan status HTTP dan code kontrak yang eksplisit."""

    def __init__(
        self,
        status_code: int,
        code: str,
        message: str,
        details: dict[str, Any] | None = None,
        headers: dict[str, str] | None = None,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message
        self.details: dict[str, Any] = details or {}
        self.headers = headers
