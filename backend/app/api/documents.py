import json
from pathlib import Path
from typing import List, Optional
import uuid

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import get_current_user, safe_filename
from app.db.database import get_db
from app.db.models import Document, DocumentChunk, IngestionJob, User
from app.rag.parser import SUPPORTED_EXTENSIONS, compute_sha256, parse_document
from app.rag.retriever import hybrid_retrieve
from app.rag.vector_store import get_vector_engine
from app.services.ingestion_service import process_document_ingestion

router = APIRouter(prefix="/api/documents", tags=["Documents & RAG"])


class SearchRequest(BaseModel):
    query: str
    document_ids: Optional[List[str]] = None
    top_k: int = 6


def _serialize_doc(doc: Document, job: Optional[IngestionJob] = None) -> dict:
    try:
        meta = json.loads(doc.metadata_json or "{}")
    except Exception:
        meta = {}
    return {
        "id": doc.id,
        "title": doc.title,
        "original_filename": doc.original_filename,
        "file_ext": doc.file_ext,
        "mime_type": doc.mime_type,
        "file_size_bytes": doc.file_size_bytes,
        "page_count": doc.page_count,
        "word_count": doc.word_count,
        "chunk_count": doc.chunk_count,
        "subject": doc.subject,
        "status": doc.status,
        "error_message": doc.error_message,
        "metadata": meta,
        "created_at": doc.created_at.isoformat() if doc.created_at else None,
        "job": {
            "id": job.id,
            "status": job.status,
            "progress_pct": job.progress_pct,
            "stage": job.stage,
            "message": job.message,
            "retries": job.retries,
        }
        if job
        else None,
    }


@router.post("/upload")
async def upload_documents(
    background_tasks: BackgroundTasks,
    files: List[UploadFile] = File(...),
    subject: str = Form(default="General Workshop"),
    chunk_size: Optional[int] = Form(default=None),
    chunk_overlap: Optional[int] = Form(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    settings = get_settings()
    max_bytes = settings.MAX_UPLOAD_MB * 1024 * 1024
    user_dir = Path(settings.UPLOAD_DIR) / current_user.id
    user_dir.mkdir(parents=True, exist_ok=True)

    uploaded_results = []
    skipped_duplicates = []

    for up_file in files:
        orig_name = up_file.filename or "untitled.txt"
        ext = Path(orig_name).suffix.lower()
        if ext not in SUPPORTED_EXTENSIONS:
            raise HTTPException(
                status_code=400,
                detail=f"Unsupported file type '{ext}' for '{orig_name}'. Supported: {', '.join(sorted(SUPPORTED_EXTENSIONS))}",
            )

        content = await up_file.read()
        if not content:
            raise HTTPException(status_code=400, detail=f"Uploaded file '{orig_name}' is empty.")
        if len(content) > max_bytes:
            raise HTTPException(
                status_code=413,
                detail=f"File '{orig_name}' exceeds {settings.MAX_UPLOAD_MB} MB upload limit.",
            )

        file_hash = compute_sha256(content)
        duplicate = (
            db.query(Document)
            .filter(Document.user_id == current_user.id, Document.sha256_hash == file_hash)
            .first()
        )
        if duplicate:
            skipped_duplicates.append(
                {
                    "filename": orig_name,
                    "existing_document_id": duplicate.id,
                    "existing_title": duplicate.title,
                    "reason": "Duplicate content (matching SHA-256 checksum).",
                }
            )
            continue

        doc_id = str(uuid.uuid4())
        cleaned_name = safe_filename(orig_name)
        stored_path = user_dir / f"{doc_id}_{cleaned_name}"
        stored_path.write_bytes(content)

        title = Path(orig_name).stem.replace("_", " ").replace("-", " ").strip() or orig_name
        doc = Document(
            id=doc_id,
            user_id=current_user.id,
            title=title[:250],
            original_filename=orig_name[:250],
            stored_path=str(stored_path),
            file_ext=ext,
            mime_type=up_file.content_type or "application/octet-stream",
            file_size_bytes=len(content),
            sha256_hash=file_hash,
            subject=subject.strip()[:110] or "General Workshop",
            status="queued",
        )
        db.add(doc)
        db.flush()

        job = IngestionJob(
            document_id=doc.id,
            user_id=current_user.id,
            status="queued",
            progress_pct=5,
            stage="queued",
            message="Queued for text extraction and vector indexing...",
        )
        db.add(job)
        db.commit()
        db.refresh(doc)
        db.refresh(job)

        background_tasks.add_task(
            process_document_ingestion,
            doc.id,
            job.id,
            chunk_size,
            chunk_overlap,
        )
        uploaded_results.append(_serialize_doc(doc, job))

    return {
        "uploaded": uploaded_results,
        "duplicates": skipped_duplicates,
    }


@router.get("")
def list_documents(
    search: str = Query(default=""),
    subject: str = Query(default=""),
    status: str = Query(default=""),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=50, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(Document).filter(Document.user_id == current_user.id)
    if search.strip():
        like = f"%{search.strip()}%"
        q = q.filter((Document.title.ilike(like)) | (Document.original_filename.ilike(like)))
    if subject.strip():
        q = q.filter(Document.subject == subject.strip())
    if status.strip():
        q = q.filter(Document.status == status.strip())

    total = q.count()
    docs = (
        q.order_by(Document.created_at.desc())
        .offset((page - 1) * limit)
        .limit(limit)
        .all()
    )

    items = []
    for d in docs:
        latest_job = (
            db.query(IngestionJob)
            .filter(IngestionJob.document_id == d.id)
            .order_by(IngestionJob.created_at.desc())
            .first()
        )
        items.append(_serialize_doc(d, latest_job))
    return {"items": items, "total": total, "page": page, "limit": limit}


@router.get("/{doc_id}")
def get_document(
    doc_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = db.query(Document).filter(Document.id == doc_id, Document.user_id == current_user.id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")
    latest_job = (
        db.query(IngestionJob)
        .filter(IngestionJob.document_id == doc.id)
        .order_by(IngestionJob.created_at.desc())
        .first()
    )
    chunks = (
        db.query(DocumentChunk)
        .filter(DocumentChunk.document_id == doc.id, DocumentChunk.user_id == current_user.id)
        .order_by(DocumentChunk.page_number, DocumentChunk.chunk_index)
        .all()
    )
    outline = []
    seen_sec = set()
    for c in chunks:
        if c.section_title not in seen_sec:
            seen_sec.add(c.section_title)
            outline.append({"section": c.section_title, "page_number": c.page_number})

    data = _serialize_doc(doc, latest_job)
    data["outline"] = outline[:40]
    return data


@router.get("/{doc_id}/pages")
def get_document_pages(
    doc_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = db.query(Document).filter(Document.id == doc_id, Document.user_id == current_user.id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")

    path = Path(doc.stored_path)
    if not path.exists():
        raise HTTPException(status_code=404, detail="Document source file is missing on disk.")

    try:
        parsed = parse_document(path, doc.original_filename, doc.mime_type)
        pages = [
            {
                "page_number": p.page_number,
                "text": p.text,
                "tables": p.tables,
                "section_hint": p.section_hint,
            }
            for p in parsed.pages
        ]
    except Exception:
        # Fallback to stored parent/child chunks grouped by page
        chunks = (
            db.query(DocumentChunk)
            .filter(DocumentChunk.document_id == doc.id, DocumentChunk.user_id == current_user.id)
            .order_by(DocumentChunk.page_number, DocumentChunk.chunk_index)
            .all()
        )
        by_page = {}
        for c in chunks:
            if c.chunk_type == "parent" or c.page_number not in by_page:
                by_page.setdefault(c.page_number, []).append(c.content)
        pages = [
            {"page_number": pnum, "text": "\n\n".join(parts), "tables": [], "section_hint": ""}
            for pnum, parts in sorted(by_page.items())
        ]

    return {"document_id": doc.id, "title": doc.title, "file_ext": doc.file_ext, "pages": pages}


@router.get("/{doc_id}/file")
def get_document_file(
    doc_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = db.query(Document).filter(Document.id == doc_id, Document.user_id == current_user.id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")
    path = Path(doc.stored_path)
    if not path.exists():
        raise HTTPException(status_code=404, detail="Document file not found.")
    return FileResponse(path=str(path), media_type=doc.mime_type, filename=doc.original_filename)


@router.post("/{doc_id}/retry")
def retry_ingestion(
    doc_id: str,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = db.query(Document).filter(Document.id == doc_id, Document.user_id == current_user.id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")
    prev_job = (
        db.query(IngestionJob)
        .filter(IngestionJob.document_id == doc.id)
        .order_by(IngestionJob.created_at.desc())
        .first()
    )
    retries = (prev_job.retries + 1) if prev_job else 1
    job = IngestionJob(
        document_id=doc.id,
        user_id=current_user.id,
        status="queued",
        progress_pct=5,
        stage="retrying",
        message="Retrying document processing...",
        retries=retries,
    )
    doc.status = "queued"
    doc.error_message = None
    db.add(job)
    db.commit()
    db.refresh(job)

    background_tasks.add_task(process_document_ingestion, doc.id, job.id)
    return _serialize_doc(doc, job)


@router.delete("/{doc_id}")
def delete_document(
    doc_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = db.query(Document).filter(Document.id == doc_id, Document.user_id == current_user.id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")

    get_vector_engine().delete_document(current_user.id, doc.id)
    path = Path(doc.stored_path)
    if path.exists():
        try:
            path.unlink()
        except Exception:
            pass

    db.delete(doc)
    db.commit()
    return {"deleted": True, "document_id": doc_id}


@router.post("/search")
def search_documents(
    payload: SearchRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    hits = hybrid_retrieve(
        db=db,
        user_id=current_user.id,
        query=payload.query,
        top_k=min(20, max(1, payload.top_k)),
        document_ids=payload.document_ids,
    )
    return {
        "query": payload.query,
        "results": [
            {
                "chunk_id": h.chunk_id,
                "document_id": h.document_id,
                "document_title": h.document_title,
                "page_number": h.page_number,
                "section_title": h.section_title,
                "snippet": h.snippet,
                "score": h.score,
                "retrieval_sources": h.retrieval_sources,
            }
            for h in hits
        ],
    }
