from datetime import datetime, timedelta, timezone
import gc
import json
import logging
from pathlib import Path
import threading
import time
from typing import Dict, List, Optional
import uuid

from sqlalchemy import update
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db.database import SessionLocal
from app.db.models import Document, DocumentChunk, IngestionJob, Notification
from app.rag.chunker import ChunkRecord, chunk_document_pages
from app.rag.embeddings import get_embedding_service
from app.rag.parser import parse_document
from app.rag.vector_store import get_vector_engine
from app.services.knowledge_graph_service import extract_and_store_graph_for_document

logger = logging.getLogger(__name__)


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _as_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)


def _is_terminal_error(exc: Exception) -> bool:
    msg = str(exc).lower()
    if isinstance(exc, (ValueError, FileNotFoundError)):
        return True
    terminal_markers = (
        "encrypted pdf",
        "corrupt",
        "unsupported file",
        "empty",
        "0 pages",
        "0 searchable",
        "exceeding the configured limit",
        "no selectable text",
        "no readable text",
        "missing on disk",
        "signature",
    )
    return any(marker in msg for marker in terminal_markers)


def _cleanup_partial_index(db: Session, user_id: str, document_id: str) -> None:
    try:
        db.query(DocumentChunk).filter(
            DocumentChunk.document_id == document_id,
            DocumentChunk.user_id == user_id,
        ).delete()
        db.commit()
    except Exception:
        db.rollback()
    try:
        get_vector_engine().delete_document(user_id, document_id)
    except Exception as exc:
        logger.warning("Partial vector cleanup warning for %s: %s", document_id, exc)


def _touch_job(
    db: Session,
    job: IngestionJob,
    status: str,
    progress_pct: int,
    stage: str,
    message: str,
) -> None:
    now = _utcnow()
    job.status = status
    job.progress_pct = progress_pct
    job.stage = stage
    job.message = message
    job.heartbeat_at = now
    if status == "processing" and not job.started_at:
        job.started_at = now
    if status in {"ready", "failed"}:
        job.completed_at = now
    db.commit()


def _run_independent_knowledge_graph(
    document_id: str,
    job_id: str,
    chunks: List[ChunkRecord],
) -> None:
    """Runs optional KG extraction after document readiness so slow/failing LLM calls never block search/chat."""
    db: Session = SessionLocal()
    try:
        doc = db.query(Document).filter(Document.id == document_id).first()
        job = db.query(IngestionJob).filter(IngestionJob.id == job_id).first()
        if not doc or not job:
            return
        job.kg_status = "running"
        job.kg_error = None
        db.commit()

        extract_and_store_graph_for_document(db, doc, chunks)

        job = db.query(IngestionJob).filter(IngestionJob.id == job_id).first()
        if job:
            job.kg_status = "ready"
            job.kg_error = None
            db.commit()
    except Exception as exc:
        logger.warning("Independent Knowledge Graph extraction warning for %s: %s", document_id, exc)
        db.rollback()
        job = db.query(IngestionJob).filter(IngestionJob.id == job_id).first()
        if job:
            job.kg_status = "failed"
            job.kg_error = str(exc)[:400]
            db.commit()
    finally:
        db.close()


def process_document_ingestion(
    document_id: str,
    job_id: str,
    chunk_size: Optional[int] = None,
    chunk_overlap: Optional[int] = None,
    worker_id: str = "inline",
) -> None:
    """
    Executes durable end-to-end ingestion:
    QUEUED -> PARSING -> CHUNKING -> EMBEDDING -> INDEXING -> READY
    with stage heartbeats, deadlines, bounded retries, and isolated optional KG generation.
    """
    settings = get_settings()
    deadline = time.monotonic() + max(30, int(settings.INGESTION_TIMEOUT_SECONDS))

    def _check_deadline(stage_name: str) -> None:
        if time.monotonic() > deadline:
            raise TimeoutError(f"Ingestion timed out during stage '{stage_name}'.")

    db: Session = SessionLocal()
    chunks_for_kg: List[ChunkRecord] = []
    should_run_kg = False

    try:
        doc = db.query(Document).filter(Document.id == document_id).first()
        job = db.query(IngestionJob).filter(IngestionJob.id == job_id).first()
        if not doc or not job:
            return

        c_size = chunk_size or job.chunk_size_cfg or settings.DEFAULT_CHUNK_SIZE
        c_overlap = chunk_overlap or job.chunk_overlap_cfg or settings.DEFAULT_CHUNK_OVERLAP

        job.worker_id = worker_id
        job.next_retry_at = None
        doc.status = "processing"
        doc.error_message = None
        _touch_job(db, job, "processing", 15, "parsing", f"Extracting text and tables from {doc.original_filename}...")

        src_path = Path(doc.stored_path)
        if not src_path.exists():
            raise FileNotFoundError(f"Uploaded file '{doc.original_filename}' is missing on disk.")

        _check_deadline("parsing")
        parsed = parse_document(src_path, doc.original_filename, doc.mime_type)
        doc.title = doc.title or parsed.title
        doc.page_count = parsed.page_count
        doc.word_count = parsed.word_count
        doc.metadata_json = json.dumps(parsed.metadata)
        db.commit()

        _check_deadline("chunking")
        _touch_job(db, job, "processing", 30, "chunking", "Creating heading-aware parent-child & table chunks...")
        chunks = chunk_document_pages(parsed.pages, chunk_size=c_size, chunk_overlap=c_overlap)
        chunks_for_kg = chunks
        del parsed

        # Reconcile/clear prior partial chunks or vector indexes cleanly without loading embedding weights
        _cleanup_partial_index(db, doc.user_id, doc.id)

        db_chunks = []
        index_chunk_ids = []
        index_texts = []
        index_metas = []

        for c in chunks:
            db_chunks.append(
                DocumentChunk(
                    id=c.id,
                    document_id=doc.id,
                    user_id=doc.user_id,
                    chunk_index=c.chunk_index,
                    parent_chunk_id=c.parent_chunk_id,
                    page_number=c.page_number,
                    section_title=c.section_title,
                    chunk_type=c.chunk_type,
                    content=c.content,
                    token_count=c.token_count,
                    char_start=c.char_start,
                    char_end=c.char_end,
                    metadata_json=json.dumps({"subject": doc.subject}),
                )
            )
            if c.chunk_type in {"child", "table"}:
                index_chunk_ids.append(c.id)
                index_texts.append(c.content)
                index_metas.append(
                    {
                        "page_number": c.page_number,
                        "section_title": c.section_title,
                        "document_title": doc.title,
                        "chunk_type": c.chunk_type,
                        "subject": doc.subject,
                    }
                )

        if not index_texts:
            raise ValueError("Document produced 0 searchable text passages.")

        db.bulk_save_objects(db_chunks)
        doc.chunk_count = len(db_chunks)
        db.commit()
        del db_chunks

        _check_deadline("initializing_embeddings")
        embedder = get_embedding_service()
        _touch_job(
            db,
            job,
            "processing",
            42,
            "initializing_embeddings",
            f"Initializing {embedder.backend_name.upper()} embedding engine...",
        )
        embedder._load_model()

        _check_deadline("embedding")
        _touch_job(db, job, "processing", 52, "embedding", f"Generating embeddings for {len(index_texts)} passages...")

        def _on_embed_progress(done: int, total: int) -> None:
            _check_deadline("embedding")
            pct = 52 + int(32 * (done / max(1, total)))
            _touch_job(
                db,
                job,
                "processing",
                min(84, pct),
                "embedding",
                f"Embedded {done}/{total} passages...",
            )

        embeddings = embedder.embed_passages(index_texts, progress_cb=_on_embed_progress)
        if len(embeddings) != len(index_chunk_ids):
            raise RuntimeError("Embedding output count mismatch against chunk count.")

        _check_deadline("indexing")
        target_label = "FAISS & ChromaDB" if settings.CHROMA_ENABLED else "FAISS"
        _touch_job(db, job, "processing", 88, "indexing", f"Indexing vectors into {target_label}...")
        vector_engine = get_vector_engine()
        vector_engine.index_chunks(
            user_id=doc.user_id,
            document_id=doc.id,
            chunk_ids=index_chunk_ids,
            texts=index_texts,
            embeddings=embeddings,
            metadatas=index_metas,
        )
        del embeddings
        del index_texts
        del index_metas
        if settings.LOW_MEMORY_MODE:
            gc.collect()

        # Readiness guarantee: verify persisted chunks exist before marking READY
        persisted_count = (
            db.query(DocumentChunk)
            .filter(DocumentChunk.document_id == doc.id, DocumentChunk.chunk_type.in_(["child", "table"]))
            .count()
        )
        if persisted_count <= 0:
            raise RuntimeError("Indexed chunk verification failed after vector write.")

        doc.status = "ready"
        doc.error_message = None
        job.kg_status = "pending"
        indexed_count = (
            db.query(DocumentChunk)
            .filter(DocumentChunk.document_id == doc.id, DocumentChunk.chunk_type.in_(["child", "table"]))
            .count()
        )
        _touch_job(
            db,
            job,
            "ready",
            100,
            "completed",
            f"Indexed {indexed_count} passages across {doc.page_count} page(s).",
        )

        db.add(
            Notification(
                user_id=doc.user_id,
                title="Document Indexed",
                message=f"'{doc.title}' is ready ({doc.page_count} pages, {indexed_count} searchable passages).",
                category="success",
                link=f"/documents/{doc.id}",
            )
        )
        db.commit()
        should_run_kg = True

    except Exception as exc:
        logger.exception("Document ingestion failed for %s: %s", document_id, exc)
        db.rollback()
        doc = db.query(Document).filter(Document.id == document_id).first()
        job = db.query(IngestionJob).filter(IngestionJob.id == job_id).first()
        user_id = doc.user_id if doc else None

        if user_id:
            _cleanup_partial_index(db, user_id, document_id)
            doc = db.query(Document).filter(Document.id == document_id).first()
            job = db.query(IngestionJob).filter(IngestionJob.id == job_id).first()

        if doc:
            doc.chunk_count = 0

        max_ret = int(getattr(job, "max_retries", settings.INGESTION_MAX_RETRIES) if job else 0)
        can_retry = (
            worker_id != "inline"
            and job is not None
            and not _is_terminal_error(exc)
            and int(job.retries or 0) < max_ret
        )

        if can_retry and doc and job:
            delay_s = min(120, 5 * (2 ** int(job.retries or 0)))
            job.retries = int(job.retries or 0) + 1
            job.status = "queued"
            job.stage = "queued"
            job.progress_pct = 5
            job.heartbeat_at = None
            job.worker_id = None
            job.next_retry_at = _utcnow() + timedelta(seconds=delay_s)
            job.message = f"Transient error ({str(exc)[:100]}); retrying automatically ({job.retries}/{max_ret})..."
            doc.status = "queued"
            doc.error_message = None
            db.commit()
        else:
            if doc:
                doc.status = "failed"
                doc.error_message = str(exc)[:500]
            if job:
                job.status = "failed"
                job.stage = "failed"
                job.message = str(exc)[:500]
                job.heartbeat_at = _utcnow()
                job.completed_at = _utcnow()
            if doc:
                db.add(
                    Notification(
                        user_id=doc.user_id,
                        title="Ingestion Failed",
                        message=f"Failed to process '{doc.original_filename}': {str(exc)[:140]}",
                        category="error",
                        link="/documents",
                    )
                )
            db.commit()
    finally:
        db.close()

    if should_run_kg and chunks_for_kg:
        _run_independent_knowledge_graph(document_id, job_id, chunks_for_kg)


class DurableIngestionWorker:
    """SQLite-backed background ingestion queue with atomic claiming, heartbeats, crash recovery, and graceful shutdown."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._stop_event = threading.Event()
        self._wake_event = threading.Event()
        self._threads: List[threading.Thread] = []
        self._active_jobs: Dict[str, str] = {}
        self._instance_prefix = uuid.uuid4().hex[:8]
        self._last_reap_monotonic = 0.0

    def reconcile_jobs(self, startup: bool = False) -> Dict[str, int]:
        """Recovers abandoned processing jobs on restart or jobs whose heartbeats went stale."""
        settings = get_settings()
        stale_cutoff = _utcnow() - timedelta(seconds=max(30, int(settings.INGESTION_STALE_SECONDS)))
        requeued = 0
        failed = 0
        db: Session = SessionLocal()
        try:
            processing_jobs = db.query(IngestionJob).filter(IngestionJob.status == "processing").all()
            now = _utcnow()
            for job in processing_jobs:
                hb = _as_utc(job.heartbeat_at) or _as_utc(job.started_at) or _as_utc(job.created_at)
                is_active_local = (not startup) and (job.id in self._active_jobs)
                is_stale = startup or (not is_active_local and hb is not None and hb < stale_cutoff)
                if not is_stale:
                    continue

                doc = db.query(Document).filter(Document.id == job.document_id).first()
                max_ret = int(getattr(job, "max_retries", settings.INGESTION_MAX_RETRIES) or 0)
                if int(job.retries or 0) < max_ret and doc is not None:
                    _cleanup_partial_index(db, doc.user_id, doc.id)
                    job = db.query(IngestionJob).filter(IngestionJob.id == job.id).first()
                    doc = db.query(Document).filter(Document.id == doc.id).first()
                    job.retries = int(job.retries or 0) + 1
                    job.status = "queued"
                    job.stage = "queued"
                    job.progress_pct = 5
                    job.worker_id = None
                    job.heartbeat_at = None
                    job.next_retry_at = now
                    job.message = "Recovered abandoned indexing job after restart; re-queued."
                    doc.status = "queued"
                    doc.chunk_count = 0
                    doc.error_message = None
                    requeued += 1
                else:
                    job.status = "failed"
                    job.stage = "failed"
                    job.completed_at = now
                    job.message = "Ingestion failed after worker interruption or heartbeat timeout."
                    if doc:
                        doc.status = "failed"
                        doc.error_message = job.message
                    failed += 1
                db.commit()

            # Heal documents stuck in queued/processing without a live queued/processing job
            stuck_docs = db.query(Document).filter(Document.status.in_(["queued", "processing"])).all()
            for doc in stuck_docs:
                latest_job = (
                    db.query(IngestionJob)
                    .filter(IngestionJob.document_id == doc.id)
                    .order_by(IngestionJob.created_at.desc())
                    .first()
                )
                if not latest_job:
                    new_job = IngestionJob(
                        document_id=doc.id,
                        user_id=doc.user_id,
                        status="queued",
                        progress_pct=5,
                        stage="queued",
                        message="Recovered orphaned document into durable queue.",
                        max_retries=settings.INGESTION_MAX_RETRIES,
                    )
                    doc.status = "queued"
                    db.add(new_job)
                    db.commit()
                    requeued += 1
                elif latest_job.status == "failed":
                    doc.status = "failed"
                    doc.error_message = doc.error_message or latest_job.message
                    db.commit()
                    failed += 1
                elif latest_job.status == "ready" and doc.chunk_count > 0:
                    doc.status = "ready"
                    db.commit()

            if requeued or failed:
                logger.info("Ingestion reconciliation complete: requeued=%s failed=%s", requeued, failed)
        except Exception as exc:
            logger.warning("Ingestion job reconciliation warning: %s", exc)
            db.rollback()
        finally:
            db.close()
        return {"requeued": requeued, "failed": failed}

    def _claim_next_job(self, worker_id: str) -> Optional[tuple]:
        db: Session = SessionLocal()
        try:
            now = _utcnow()
            candidates = (
                db.query(IngestionJob)
                .filter(IngestionJob.status == "queued")
                .order_by(IngestionJob.created_at.asc())
                .limit(20)
                .all()
            )
            for cand in candidates:
                retry_at = _as_utc(cand.next_retry_at)
                if retry_at is not None and retry_at > now:
                    continue

                # Never run two jobs for the same document concurrently
                active_same_doc = (
                    db.query(IngestionJob.id)
                    .filter(
                        IngestionJob.document_id == cand.document_id,
                        IngestionJob.status == "processing",
                    )
                    .first()
                )
                if active_same_doc:
                    continue

                res = db.execute(
                    update(IngestionJob)
                    .where(IngestionJob.id == cand.id, IngestionJob.status == "queued")
                    .values(
                        status="processing",
                        worker_id=worker_id,
                        heartbeat_at=now,
                        started_at=cand.started_at or now,
                    )
                )
                db.commit()
                if res.rowcount == 1:
                    return (
                        cand.document_id,
                        cand.id,
                        cand.chunk_size_cfg,
                        cand.chunk_overlap_cfg,
                    )
            return None
        except Exception as exc:
            logger.warning("Claim next job warning: %s", exc)
            db.rollback()
            return None
        finally:
            db.close()

    def _worker_loop(self, worker_idx: int) -> None:
        worker_id = f"{self._instance_prefix}-w{worker_idx}"
        while not self._stop_event.is_set():
            claimed = self._claim_next_job(worker_id)
            if claimed:
                doc_id, job_id, c_size, c_overlap = claimed
                with self._lock:
                    self._active_jobs[job_id] = doc_id
                try:
                    process_document_ingestion(
                        document_id=doc_id,
                        job_id=job_id,
                        chunk_size=c_size,
                        chunk_overlap=c_overlap,
                        worker_id=worker_id,
                    )
                finally:
                    with self._lock:
                        self._active_jobs.pop(job_id, None)
                continue

            now_m = time.monotonic()
            if now_m - self._last_reap_monotonic >= 30.0:
                self._last_reap_monotonic = now_m
                self.reconcile_jobs(startup=False)

            self._wake_event.wait(timeout=1.5)
            self._wake_event.clear()

    def start(self) -> None:
        with self._lock:
            alive = [t for t in self._threads if t.is_alive()]
            if alive:
                self._threads = alive
                return
            self._stop_event.clear()
            self._wake_event.clear()

        self.reconcile_jobs(startup=True)
        concurrency = max(1, int(get_settings().INGESTION_CONCURRENCY or 1))
        with self._lock:
            self._threads = []
            for idx in range(concurrency):
                t = threading.Thread(
                    target=self._worker_loop,
                    args=(idx,),
                    name=f"pdfgpt-ingestion-worker-{idx}",
                    daemon=True,
                )
                t.start()
                self._threads.append(t)
        logger.info("Durable ingestion worker pool started (concurrency=%s)", concurrency)

    def notify(self) -> None:
        self._wake_event.set()

    def stop(self, timeout: float = 15.0) -> None:
        self._stop_event.set()
        self._wake_event.set()
        with self._lock:
            threads = list(self._threads)
        for t in threads:
            t.join(timeout=timeout)
        with self._lock:
            self._threads = [t for t in self._threads if t.is_alive()]

    def status(self) -> Dict[str, object]:
        db: Session = SessionLocal()
        try:
            queued_count = db.query(IngestionJob).filter(IngestionJob.status == "queued").count()
            processing_count = db.query(IngestionJob).filter(IngestionJob.status == "processing").count()
        except Exception:
            queued_count = -1
            processing_count = -1
        finally:
            db.close()

        with self._lock:
            running_workers = sum(1 for t in self._threads if t.is_alive())
            active_jobs = list(self._active_jobs.keys())
        return {
            "running": running_workers > 0,
            "workers": running_workers,
            "active_jobs": active_jobs,
            "queued_jobs": queued_count,
            "processing_jobs": processing_count,
        }


_worker_singleton = DurableIngestionWorker()


def start_ingestion_worker() -> None:
    _worker_singleton.start()


def stop_ingestion_worker(timeout: float = 15.0) -> None:
    _worker_singleton.stop(timeout=timeout)


def notify_ingestion_worker() -> None:
    if not any(t.is_alive() for t in _worker_singleton._threads):
        _worker_singleton.start()
    _worker_singleton.notify()


def get_ingestion_worker_status() -> Dict[str, object]:
    return _worker_singleton.status()


def reconcile_ingestion_jobs(startup: bool = False) -> Dict[str, int]:
    return _worker_singleton.reconcile_jobs(startup=startup)
