from datetime import datetime, timezone
from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import get_current_user
from app.db.database import get_db
from app.db.migrations import create_sqlite_backup
from app.db.models import User
from app.rag.embeddings import get_embedding_service
from app.services.groq_client import get_groq_service
from app.services.ingestion_service import get_ingestion_worker_status

router = APIRouter(prefix="/api", tags=["Health & Reliability"])


@router.get("/health")
def health_check(db: Session = Depends(get_db)):
    settings = get_settings()
    db_ok = True
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        db_ok = False

    groq = get_groq_service()
    return {
        "status": "healthy" if db_ok else "degraded",
        "app": settings.APP_NAME,
        "environment": settings.APP_ENV,
        "database": "connected" if db_ok else "error",
        "groq_configured": groq.is_configured,
        "groq_primary_model": settings.GROQ_PRIMARY_MODEL,
        "groq_fast_model": settings.GROQ_FAST_MODEL,
        "memory_profile": settings.MEMORY_PROFILE,
        "low_memory_mode": settings.LOW_MEMORY_MODE,
        "embedding_model": get_embedding_service().model_name,
        "embedding_status": get_embedding_service().get_status(),
        "ingestion_worker": get_ingestion_worker_status(),
        "vector_engines": ["faiss", "chromadb"] if settings.CHROMA_ENABLED else ["faiss"],
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@router.post("/system/backup")
def trigger_backup(current_user: User = Depends(get_current_user)):
    backup_path = create_sqlite_backup()
    return {"created": bool(backup_path), "backup_file": backup_path or "Non-SQLite database"}
