from datetime import datetime, timezone
import json
import logging
from pathlib import Path
from typing import Optional

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db.database import SessionLocal
from app.db.models import Document, DocumentChunk, IngestionJob, Notification
from app.rag.chunker import chunk_document_pages
from app.rag.embeddings import get_embedding_service
from app.rag.parser import parse_document
from app.rag.vector_store import get_vector_engine
from app.services.knowledge_graph_service import extract_and_store_graph_for_document

logger = logging.getLogger(__name__)


def _update_job(
    db: Session,
    job: IngestionJob,
    status: str,
    progress_pct: int,
    stage: str,
    message: str,
) -> None:
    job.status = status
    job.progress_pct = progress_pct
    job.stage = stage
    job.message = message
    if status == "processing" and not job.started_at:
        job.started_at = datetime.now(timezone.utc)
    if status in {"ready", "failed"}:
        job.completed_at = datetime.now(timezone.utc)
    db.commit()


def process_document_ingestion(document_id: str, job_id: str, chunk_size: Optional[int] = None, chunk_overlap: Optional[int] = None) -> None:
    """
    Runs end-to-end document ingestion in background:
    parse -> heading/table-aware parent-child chunking -> BGE embeddings -> FAISS + Chroma indexing -> KG extraction.
    """
    settings = get_settings()
    c_size = chunk_size or settings.DEFAULT_CHUNK_SIZE
    c_overlap = chunk_overlap or settings.DEFAULT_CHUNK_OVERLAP

    db: Session = SessionLocal()
    try:
        doc = db.query(Document).filter(Document.id == document_id).first()
        job = db.query(IngestionJob).filter(IngestionJob.id == job_id).first()
        if not doc or not job:
            return

        doc.status = "processing"
        doc.error_message = None
        _update_job(db, job, "processing", 15, "parsing", f"Extracting text and tables from {doc.original_filename}...")

        parsed = parse_document(Path(doc.stored_path), doc.original_filename, doc.mime_type)
        doc.title = doc.title or parsed.title
        doc.page_count = parsed.page_count
        doc.word_count = parsed.word_count
        doc.metadata_json = json.dumps(parsed.metadata)
        db.commit()

        _update_job(db, job, "processing", 40, "chunking", "Creating heading-aware parent-child & table chunks...")
        chunks = chunk_document_pages(parsed.pages, chunk_size=c_size, chunk_overlap=c_overlap)

        # Clear any old chunks if retrying
        db.query(DocumentChunk).filter(DocumentChunk.document_id == doc.id).delete()
        db.commit()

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

        db.bulk_save_objects(db_chunks)
        doc.chunk_count = len(db_chunks)
        db.commit()

        _update_job(db, job, "processing", 68, "embedding", f"Generating embeddings for {len(index_texts)} passages...")
        embedder = get_embedding_service()
        embeddings = embedder.embed_passages(index_texts)

        _update_job(db, job, "processing", 84, "indexing", "Indexing vectors into FAISS & ChromaDB...")
        vector_engine = get_vector_engine()
        vector_engine.index_chunks(
            user_id=doc.user_id,
            document_id=doc.id,
            chunk_ids=index_chunk_ids,
            texts=index_texts,
            embeddings=embeddings,
            metadatas=index_metas,
        )

        _update_job(db, job, "processing", 94, "knowledge_graph", "Extracting concepts for 3D Knowledge Universe...")
        try:
            extract_and_store_graph_for_document(db, doc, chunks)
        except Exception as kg_exc:
            logger.warning("Knowledge graph extraction warning for %s: %s", doc.id, kg_exc)

        doc.status = "ready"
        _update_job(
            db,
            job,
            "ready",
            100,
            "completed",
            f"Indexed {len(index_texts)} passages across {doc.page_count} page(s).",
        )

        db.add(
            Notification(
                user_id=doc.user_id,
                title="Document Indexed",
                message=f"'{doc.title}' is ready ({doc.page_count} pages, {len(index_texts)} searchable passages).",
                category="success",
                link=f"/documents/{doc.id}",
            )
        )
        db.commit()

    except Exception as exc:
        logger.exception("Document ingestion failed for %s: %s", document_id, exc)
        db.rollback()
        doc = db.query(Document).filter(Document.id == document_id).first()
        job = db.query(IngestionJob).filter(IngestionJob.id == job_id).first()
        if doc:
            doc.status = "failed"
            doc.error_message = str(exc)
        if job:
            job.status = "failed"
            job.stage = "failed"
            job.message = str(exc)
            job.completed_at = datetime.now(timezone.utc)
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
