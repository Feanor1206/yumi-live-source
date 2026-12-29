import asyncio
import logging
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager, suppress
from uuid import uuid4

from fastapi import FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor
from prometheus_fastapi_instrumentator import Instrumentator
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from starlette.exceptions import HTTPException
from starlette.responses import JSONResponse

from app.api.routes import register_routes
from app.core.http import JwtVerifier, Problem
from app.core.settings import Settings, get_settings
from app.core.telemetry import request_id, tracing
from app.infra.database import create_db, migrate
from app.infra.store import MemoryStore
from app.workers.graded import GradedConsumer

log = logging.getLogger(__name__)


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    engine = create_db(settings.async_database_url)
    store = MemoryStore(engine, settings)
    provider = tracing(settings)
    worker = GradedConsumer(settings.nats_url, store, provider.get_tracer("learner-model"))

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        task: asyncio.Task[None] | None = None
        try:
            await migrate(engine)
            task = asyncio.create_task(worker.run(), name="graded-consumer")
            log.info("Learner Model migrations complete")
            yield
        finally:
            if task:
                task.cancel()
                with suppress(asyncio.CancelledError):
                    await task
            await engine.dispose()
            await asyncio.to_thread(provider.shutdown)

    app = FastAPI(title="learner-model service", version="1.0.0", lifespan=lifespan)
    app.state.store = store
    app.state.internal_token = settings.internal_api_token.get_secret_value().encode()
    app.state.verifier = JwtVerifier(settings.jwks_url, settings.jwt_issuer, settings.jwt_audience)
    register_routes(app)

    @app.middleware("http")
    async def log_request(
        request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        supplied = request.headers.get("X-Request-Id", "")
        identifier = (
            supplied
            if supplied.isascii() and supplied.isprintable() and 0 < len(supplied) <= 128
            else str(uuid4())
        )
        token = request_id.set(identifier)
        try:
            response = await call_next(request)
            response.headers["X-Request-Id"] = identifier
            log.info("%s %s returned %s", request.method, request.url.path, response.status_code)
            return response
        finally:
            request_id.reset(token)

    @app.exception_handler(Problem)
    async def on_problem(request: Request, exc: Problem) -> JSONResponse:
        return exc.response(request.url.path)

    @app.exception_handler(RequestValidationError)
    async def on_validation(request: Request, exc: RequestValidationError) -> JSONResponse:
        errors = [
            {"field": ".".join(map(str, item["loc"])), "message": item["msg"]}
            for item in exc.errors()
        ]
        return Problem(422, "VALIDATION_FAILED", "Validation failed").response(
            request.url.path, errors
        )

    @app.exception_handler(HTTPException)
    async def on_http_error(request: Request, exc: HTTPException) -> JSONResponse:
        if exc.status_code == 400:
            # FastAPI uses 400 when a JSON body cannot be decoded as text.
            return Problem(422, "VALIDATION_FAILED", "Invalid request body").response(
                request.url.path
            )
        code = "NOT_FOUND" if exc.status_code == 404 else "HTTP_ERROR"
        return Problem(exc.status_code, code, str(exc.detail)).response(request.url.path)

    @app.exception_handler(OSError)
    @app.exception_handler(SQLAlchemyError)
    async def on_database_error(request: Request, exc: SQLAlchemyError | OSError) -> JSONResponse:
        log.warning("Database request failed (%s)", type(exc).__name__)
        return Problem(503, "DEPENDENCY_UNAVAILABLE", "Database unavailable").response(
            request.url.path
        )

    @app.exception_handler(Exception)
    async def on_error(request: Request, exc: Exception) -> JSONResponse:
        log.error("Learner request failed (%s)", type(exc).__name__)
        return Problem(500, "INTERNAL", "Internal error").response(request.url.path)

    @app.get("/healthz", operation_id="healthz")
    async def health() -> dict[str, str]:
        return {"status": "ok"}

    @app.get("/readyz", operation_id="readyz")
    async def ready() -> JSONResponse:
        database = "down"
        try:
            async with asyncio.timeout(1.5), engine.connect() as db:
                if await db.scalar(text("SELECT 1")) == 1:
                    database = "ok"
        except (SQLAlchemyError, OSError, TimeoutError):
            pass
        checks = {"db": database, "nats": "ok" if worker.ready else "down"}
        ok = all(value == "ok" for value in checks.values())
        return JSONResponse(
            {"status": "ok" if ok else "down", "checks": checks}, status_code=200 if ok else 503
        )

    FastAPIInstrumentor.instrument_app(
        app, tracer_provider=provider, excluded_urls="healthz,readyz,metrics"
    )
    Instrumentator(excluded_handlers=["/healthz", "/readyz", "/metrics"]).instrument(app).expose(
        app, include_in_schema=False
    )
    return app
