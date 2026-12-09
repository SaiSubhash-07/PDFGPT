from contextlib import asynccontextmanager
import logging
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware

from app.api import analytics, auth, chat, documents, flashcards, health, knowledge_graph, notebooks, quizzes
from app.core.config import get_settings
from app.core.logging_config import configure_logging
from app.core.rate_limit import limiter
from app.db.migrations import run_migrations
from app.rag.embeddings import get_embedding_service
from app.services.ingestion_service import start_ingestion_worker, stop_ingestion_worker

configure_logging()
logger = logging.getLogger(__name__)
settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings.ensure_directories()
    run_migrations()
    start_ingestion_worker()
    if settings.EMBEDDING_WARMUP_ON_STARTUP:
        get_embedding_service().warmup_async()
    if settings.APP_ENV.lower() == "production":
        if not settings.has_explicit_jwt_secret:
            logger.warning("JWT_SECRET_KEY is not explicitly set; sessions will invalidate on restart.")
        if any("localhost" in o or "127.0.0.1" in o for o in settings.cors_origin_list):
            logger.warning("CORS_ORIGINS includes localhost/127.0.0.1 in production environment.")
        if not settings.SMTP_HOST.strip():
            logger.warning("SMTP_HOST is empty; password-reset emails will not be delivered externally.")
    logger.info("WorkshopNotes AI backend initialized (env=%s)", settings.APP_ENV)
    try:
        yield
    finally:
        stop_ingestion_worker(timeout=15.0)


app = FastAPI(
    title="WorkshopNotes AI API",
    description="Next-Generation Multi-Agent RAG Learning Workspace API with Hybrid FAISS+ChromaDB Retrieval & Groq Inference.",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
app.add_middleware(SlowAPIMiddleware)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.exception("Unhandled error on %s %s: %s", request.method, request.url.path, exc)
    return JSONResponse(
        status_code=500,
        content={"detail": "An internal server error occurred. Please try again."},
    )


app.include_router(health.router)
app.include_router(auth.router)
app.include_router(documents.router)
app.include_router(chat.router)
app.include_router(notebooks.router)
app.include_router(quizzes.router)
app.include_router(flashcards.router)
app.include_router(analytics.router)
app.include_router(knowledge_graph.router)


@app.get("/")
def root():
    return {"name": "WorkshopNotes AI", "docs": "/docs", "health": "/api/health"}
