from datetime import datetime, timezone
import logging
import sqlite3
from pathlib import Path
from sqlalchemy import text
from sqlalchemy.engine import Engine

from app.core.config import get_settings
from app.db.database import Base, engine

logger = logging.getLogger(__name__)


MIGRATIONS = [
    (1, "initial_schema", "Base.metadata.create_all"),
    (
        2,
        "performance_indexes",
        [
            "CREATE INDEX IF NOT EXISTS ix_documents_user_status ON documents (user_id, status);",
            "CREATE INDEX IF NOT EXISTS ix_chunks_doc_page ON document_chunks (document_id, page_number);",
            "CREATE INDEX IF NOT EXISTS ix_learning_topics_user_weak ON learning_topics (user_id, is_weak);",
            "CREATE INDEX IF NOT EXISTS ix_flashcards_user_deck ON flashcards (user_id, deck_name);",
            "CREATE INDEX IF NOT EXISTS ix_notes_user_notebook ON notes (user_id, notebook_id);",
        ],
    ),
    (
        3,
        "password_reset_and_token_version",
        [
            "CREATE INDEX IF NOT EXISTS ix_reset_tokens_user_exp ON password_reset_tokens (user_id, expires_at);",
        ],
    ),
    (
        4,
        "durable_ingestion_queue",
        [
            "CREATE INDEX IF NOT EXISTS ix_jobs_status_retry ON ingestion_jobs (status, next_retry_at);",
        ],
    ),
    (
        5,
        "flashcard_session_reviews",
        [
            "CREATE INDEX IF NOT EXISTS ix_fc_session_user_card ON flashcard_session_reviews (user_id, flashcard_id);",
        ],
    ),
]


def _ensure_user_token_version_column(conn) -> None:
    cols = {row[1] for row in conn.execute(text("PRAGMA table_info(users)")).fetchall()}
    if "token_version" not in cols:
        conn.execute(text("ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 1;"))


def _ensure_ingestion_job_columns(conn) -> None:
    cols = {row[1] for row in conn.execute(text("PRAGMA table_info(ingestion_jobs)")).fetchall()}
    additions = {
        "max_retries": "INTEGER NOT NULL DEFAULT 2",
        "worker_id": "TEXT",
        "heartbeat_at": "DATETIME",
        "next_retry_at": "DATETIME",
        "chunk_size_cfg": "INTEGER",
        "chunk_overlap_cfg": "INTEGER",
        "kg_status": "TEXT NOT NULL DEFAULT 'pending'",
        "kg_error": "TEXT",
    }
    for col_name, col_def in additions.items():
        if col_name not in cols:
            conn.execute(text(f"ALTER TABLE ingestion_jobs ADD COLUMN {col_name} {col_def};"))


def run_migrations(target_engine: Engine = engine) -> None:
    Base.metadata.create_all(bind=target_engine)
    with target_engine.begin() as conn:
        _ensure_user_token_version_column(conn)
        _ensure_ingestion_job_columns(conn)
        conn.execute(
            text(
                """
                CREATE TABLE IF NOT EXISTS schema_migrations (
                    version INTEGER PRIMARY KEY,
                    name TEXT NOT NULL,
                    applied_at TEXT NOT NULL
                );
                """
            )
        )
        applied = {
            row[0]
            for row in conn.execute(text("SELECT version FROM schema_migrations")).fetchall()
        }
        for version, name, statements in MIGRATIONS:
            if version in applied:
                continue
            if isinstance(statements, list):
                for stmt in statements:
                    conn.execute(text(stmt))
            conn.execute(
                text(
                    "INSERT INTO schema_migrations (version, name, applied_at) VALUES (:v, :n, :t)"
                ),
                {"v": version, "n": name, "t": datetime.now(timezone.utc).isoformat()},
            )
            logger.info("Applied database migration v%s (%s)", version, name)


def create_sqlite_backup() -> str:
    settings = get_settings()
    if not settings.DATABASE_URL.startswith("sqlite"):
        return ""
    raw_path = settings.DATABASE_URL.replace("sqlite:///", "", 1).split("?", 1)[0]
    db_path = Path(raw_path)
    if not db_path.exists():
        return ""
    Path(settings.BACKUP_DIR).mkdir(parents=True, exist_ok=True)
    ts = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    backup_path = Path(settings.BACKUP_DIR) / f"workshopnotes_{ts}.db"
    src_conn = sqlite3.connect(str(db_path))
    dst_conn = sqlite3.connect(str(backup_path))
    try:
        src_conn.backup(dst_conn)
    finally:
        dst_conn.close()
        src_conn.close()
    return str(backup_path)
