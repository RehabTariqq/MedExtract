import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pymongo.errors import PyMongoError
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address
from starlette.concurrency import run_in_threadpool

from app.api.v1.router import api_router
from app.core.config import (
    COHERE_API_KEY,
    CORS_ORIGINS,
    GROQ_API_KEY,
    MONGO_URI,
    QDRANT_HOST,
    QDRANT_URL,
)
from app.core.exceptions import MedExtractException
from app.db.database import check_connection_status, get_storage_mode
from app.services.vector_store import get_qdrant_client, get_qdrant_mode

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("medextract")

limiter = Limiter(key_func=get_remote_address)

app = FastAPI(title="MedExtract API")

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router, prefix="/api/v1")


@app.exception_handler(MedExtractException)
async def medextract_exception_handler(request: Request, exc: MedExtractException):
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": exc.message, "detail": None},
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    return JSONResponse(
        status_code=422,
        content={"error": "Invalid request data", "detail": exc.errors()},
    )


@app.exception_handler(PyMongoError)
async def pymongo_exception_handler(request: Request, exc: PyMongoError):
    logger.exception("Database error on %s %s", request.method, request.url.path)
    return JSONResponse(
        status_code=503,
        content={"error": "Database unavailable. Check MongoDB connection settings.", "detail": None},
    )


@app.exception_handler(Exception)
async def generic_exception_handler(request: Request, exc: Exception):
    logger.exception("Unhandled error on %s %s", request.method, request.url.path)
    return JSONResponse(
        status_code=500,
        content={"error": "Internal server error", "detail": None},
    )


@app.get("/")
def root():
    return {"status": "ok", "service": "MedExtract API", "docs": "/docs"}


@app.get("/health")
def health_check():
    return {"status": "ok", "service": "MedExtract API"}


@app.get("/health/db")
async def health_check_db():
    connected, error_type = await check_connection_status()
    if connected:
        return {"status": "ok", "database": "connected", "mode": "mongodb"}
    return {
        "status": "ok",
        "database": "local_sqlite_fallback",
        "mongodb_error": error_type,
        "mode": get_storage_mode(),
    }


@app.get("/health/services")
async def health_check_services():
    """Reports connectivity/configuration status without exposing secrets or URIs."""
    mongo_ok, mongo_err = await check_connection_status()
    mongo_configured = bool(MONGO_URI and "localhost" not in MONGO_URI and "127.0.0.1" not in MONGO_URI)

    qdrant_configured = bool(QDRANT_URL or (QDRANT_HOST and QDRANT_HOST != "localhost"))
    qdrant_ok = False
    qdrant_err = None
    try:
        await run_in_threadpool(get_qdrant_client().get_collections)
        qdrant_ok = True
    except Exception as e:
        qdrant_err = type(e).__name__

    return {
        "mongodb": {
            "configured": mongo_configured,
            "connected": mongo_ok,
            "error_type": mongo_err,
            "active_mode": "mongodb" if mongo_ok else "local_sqlite_fallback",
        },
        "qdrant": {
            "configured": qdrant_configured,
            "connected": qdrant_ok,
            "error_type": qdrant_err,
            "mode": get_qdrant_mode(),
        },
        "groq": {"configured": bool(GROQ_API_KEY)},
        "cohere": {"configured": bool(COHERE_API_KEY)},
    }