from datetime import UTC, datetime

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.config import get_settings
from app.errors import ApiError
from app.routers import auth, inventory, location, magma, peternak, plans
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


@app.exception_handler(ApiError)
def api_error(_: Request, exc: ApiError) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "error": {"code": exc.code, "message": exc.message, "details": exc.details}
        },
        headers=exc.headers,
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


@app.middleware("http")
async def request_guards(request: Request, call_next):
    """Batasi ukuran body dan mencegah cache pada endpoint sensitif."""

    content_length = request.headers.get("content-length")
    if content_length is not None:
        try:
            if int(content_length) > settings.max_request_body_bytes:
                return error_response(413, "PAYLOAD_TOO_LARGE", "Body permintaan terlalu besar.")
        except ValueError:
            return error_response(400, "VALIDATION_ERROR", "Content-Length tidak valid.")
    response = await call_next(request)
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


app.include_router(auth.router)
app.include_router(peternak.router)
app.include_router(inventory.router)
app.include_router(plans.router)
app.include_router(magma.router)
app.include_router(location.router)


@app.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    return HealthResponse(
        status="ok",
        service="ternaksiaga-api",
        magma_source_mode=settings.magma_source_mode,
        inventory_source_mode=settings.inventory_source_mode,
        plan_mode=settings.plan_mode,
        features={
            "peternak_portal": settings.enable_peternak_portal,
            "location_awareness": settings.enable_location_awareness,
        },
        timestamp=datetime.now(UTC),
    )
