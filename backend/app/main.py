from datetime import UTC, datetime

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.config import get_settings
from app.schemas import HealthResponse

settings = get_settings()
app = FastAPI(title="TernakSiaga API", version="1.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)


def error_response(
    status_code: int, code: str, message: str, headers: dict[str, str] | None = None
) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
        content={"error": {"code": code, "message": message, "details": {}}},
        headers=headers,
    )


@app.exception_handler(RequestValidationError)
def validation_error(_: Request, __: RequestValidationError) -> JSONResponse:
    return error_response(400, "VALIDATION_ERROR", "Permintaan tidak valid.")


@app.exception_handler(StarletteHTTPException)
def http_error(_: Request, exc: StarletteHTTPException) -> JSONResponse:
    code = {
        400: "VALIDATION_ERROR",
        401: "UNAUTHORIZED",
        403: "FORBIDDEN_ROLE",
        404: "NOT_FOUND",
        405: "VALIDATION_ERROR",
        413: "PAYLOAD_TOO_LARGE",
        429: "RATE_LIMITED",
    }.get(exc.status_code, "INTERNAL_ERROR")
    return error_response(exc.status_code, code, str(exc.detail), headers=exc.headers)


@app.exception_handler(Exception)
def internal_error(_: Request, __: Exception) -> JSONResponse:
    return error_response(500, "INTERNAL_ERROR", "Terjadi kesalahan internal.")


@app.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    return HealthResponse(
        status="ok",
        service="ternaksiaga-api",
        magma_source_mode=settings.magma_source_mode,
        inventory_source_mode=settings.inventory_source_mode,
        plan_mode=settings.plan_mode,
        features={"peternak_portal": False, "location_awareness": False},
        timestamp=datetime.now(UTC),
    )
