from datetime import datetime, timezone
import json
import queue
import threading
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import HTMLResponse, PlainTextResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from sse_starlette.sse import EventSourceResponse

from app.core.security import check_and_increment_ai_quota, get_current_user
from app.db.database import SessionLocal, get_db
from app.db.models import Bookmark, Document, Note, Notebook, User
from app.services.agents import SummaryValidationError, generate_summary_or_guide

router = APIRouter(prefix="/api", tags=["Notebooks, Summaries & Bookmarks"])


class NotebookCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=250)
    subject: str = Field(default="General", max_length=110)
    folder: str = Field(default="Workshop Notes", max_length=110)
    description: str = Field(default="", max_length=1000)


class NoteCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=250)
    content: str = Field(..., min_length=1)
    note_type: str = Field(default="note")
    document_id: Optional[str] = None
    page_number: Optional[int] = None
    tags: List[str] = Field(default_factory=list)


class NoteUpdate(BaseModel):
    title: Optional[str] = None
    content: Optional[str] = None
    note_type: Optional[str] = None
    tags: Optional[List[str]] = None


class SummaryRequest(BaseModel):
    document_ids: List[str] = Field(default_factory=list)
    summary_type: str = Field(default="revision_notes")
    topic_focus: str = Field(default="")
    save_to_notebook_id: Optional[str] = None


class BookmarkCreate(BaseModel):
    document_id: str
    page_number: int = 1
    title: str = Field(..., min_length=1, max_length=250)
    excerpt: str = ""
    note: str = ""


def _serialize_note(n: Note) -> dict:
    try:
        tags = json.loads(n.tags_json or "[]")
    except Exception:
        tags = []
    return {
        "id": n.id,
        "notebook_id": n.notebook_id,
        "document_id": n.document_id,
        "page_number": n.page_number,
        "title": n.title,
        "content": n.content,
        "note_type": n.note_type,
        "tags": tags,
        "created_at": n.created_at.isoformat() if n.created_at else None,
        "updated_at": n.updated_at.isoformat() if n.updated_at else None,
    }


@router.get("/notebooks")
def list_notebooks(
    search: str = "",
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(Notebook).filter(Notebook.user_id == current_user.id)
    if search.strip():
        like = f"%{search.strip()}%"
        q = q.filter((Notebook.title.ilike(like)) | (Notebook.subject.ilike(like)) | (Notebook.folder.ilike(like)))
    items = q.order_by(Notebook.updated_at.desc()).all()
    out = []
    for nb in items:
        note_count = db.query(Note).filter(Note.notebook_id == nb.id, Note.user_id == current_user.id).count()
        out.append(
            {
                "id": nb.id,
                "title": nb.title,
                "subject": nb.subject,
                "folder": nb.folder,
                "description": nb.description,
                "note_count": note_count,
                "updated_at": nb.updated_at.isoformat() if nb.updated_at else None,
            }
        )
    return {"items": out}


@router.post("/notebooks")
def create_notebook(
    payload: NotebookCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    nb = Notebook(
        user_id=current_user.id,
        title=payload.title.strip(),
        subject=payload.subject.strip() or "General",
        folder=payload.folder.strip() or "Workshop Notes",
        description=payload.description.strip(),
    )
    db.add(nb)
    db.commit()
    db.refresh(nb)
    return {
        "id": nb.id,
        "title": nb.title,
        "subject": nb.subject,
        "folder": nb.folder,
        "description": nb.description,
        "note_count": 0,
    }


@router.delete("/notebooks/{nb_id}")
def delete_notebook(
    nb_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    nb = db.query(Notebook).filter(Notebook.id == nb_id, Notebook.user_id == current_user.id).first()
    if not nb:
        raise HTTPException(status_code=404, detail="Notebook not found.")
    db.delete(nb)
    db.commit()
    return {"deleted": True}


@router.get("/notebooks/{nb_id}/notes")
def list_notes(
    nb_id: str,
    search: str = "",
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    nb = db.query(Notebook).filter(Notebook.id == nb_id, Notebook.user_id == current_user.id).first()
    if not nb:
        raise HTTPException(status_code=404, detail="Notebook not found.")
    q = db.query(Note).filter(Note.notebook_id == nb.id, Note.user_id == current_user.id)
    if search.strip():
        like = f"%{search.strip()}%"
        q = q.filter((Note.title.ilike(like)) | (Note.content.ilike(like)))
    notes = q.order_by(Note.updated_at.desc()).all()
    return {"items": [_serialize_note(n) for n in notes]}


@router.post("/notebooks/{nb_id}/notes")
def create_note(
    nb_id: str,
    payload: NoteCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    nb = db.query(Notebook).filter(Notebook.id == nb_id, Notebook.user_id == current_user.id).first()
    if not nb:
        raise HTTPException(status_code=404, detail="Notebook not found.")
    if payload.document_id:
        doc = db.query(Document).filter(Document.id == payload.document_id, Document.user_id == current_user.id).first()
        if not doc:
            raise HTTPException(status_code=404, detail="Referenced document not found.")
    n = Note(
        notebook_id=nb.id,
        user_id=current_user.id,
        document_id=payload.document_id,
        page_number=payload.page_number,
        title=payload.title.strip(),
        content=payload.content,
        note_type=payload.note_type,
        tags_json=json.dumps(payload.tags),
    )
    db.add(n)
    db.commit()
    db.refresh(n)
    return _serialize_note(n)


@router.patch("/notes/{note_id}")
def update_note(
    note_id: str,
    payload: NoteUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    n = db.query(Note).filter(Note.id == note_id, Note.user_id == current_user.id).first()
    if not n:
        raise HTTPException(status_code=404, detail="Note not found.")
    if payload.title is not None:
        n.title = payload.title.strip() or n.title
    if payload.content is not None:
        n.content = payload.content
    if payload.note_type is not None:
        n.note_type = payload.note_type
    if payload.tags is not None:
        n.tags_json = json.dumps(payload.tags)
    db.commit()
    db.refresh(n)
    return _serialize_note(n)


@router.delete("/notes/{note_id}")
def delete_note(
    note_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    n = db.query(Note).filter(Note.id == note_id, Note.user_id == current_user.id).first()
    if not n:
        raise HTTPException(status_code=404, detail="Note not found.")
    db.delete(n)
    db.commit()
    return {"deleted": True}


@router.get("/notebooks/{nb_id}/export")
def export_notebook(
    nb_id: str,
    format: str = "markdown",
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    nb = db.query(Notebook).filter(Notebook.id == nb_id, Notebook.user_id == current_user.id).first()
    if not nb:
        raise HTTPException(status_code=404, detail="Notebook not found.")
    notes = db.query(Note).filter(Note.notebook_id == nb.id, Note.user_id == current_user.id).order_by(Note.created_at.asc()).all()

    if format == "html":
        sections = "".join(
            f"<section style='margin-bottom:24px;'><h2>{n.title}</h2><pre style='white-space:pre-wrap;font-family:inherit;'>{n.content}</pre></section>"
            for n in notes
        )
        html = f"<!doctype html><html><head><meta charset='utf-8'><title>{nb.title}</title></head><body style='font-family:system-ui;max-width:800px;margin:40px auto;line-height:1.6;'><h1>{nb.title}</h1><p><strong>Subject:</strong> {nb.subject} | <strong>Folder:</strong> {nb.folder}</p><hr/>{sections}</body></html>"
        return HTMLResponse(content=html)

    md_lines = [f"# {nb.title}\n", f"**Subject:** {nb.subject} | **Folder:** {nb.folder}\n", "---\n"]
    for n in notes:
        md_lines.append(f"## {n.title} ({n.note_type})\n\n{n.content}\n")
    return PlainTextResponse(
        content="\n".join(md_lines),
        headers={"Content-Disposition": f'attachment; filename="{nb.title.replace(" ", "_")}.md"'},
    )


def _verify_target_notebook(db: Session, user_id: str, notebook_id: Optional[str]) -> Optional[Notebook]:
    if not notebook_id:
        return None
    nb = db.query(Notebook).filter(Notebook.id == notebook_id, Notebook.user_id == user_id).first()
    if not nb:
        raise HTTPException(status_code=404, detail="Selected notebook not found.")
    return nb


def _persist_generated_note(
    db: Session,
    user: User,
    payload: SummaryRequest,
    res: dict,
) -> Optional[dict]:
    if not payload.save_to_notebook_id:
        return None
    nb = (
        db.query(Notebook)
        .filter(Notebook.id == payload.save_to_notebook_id, Notebook.user_id == user.id)
        .first()
    )
    if not nb:
        raise HTTPException(status_code=404, detail="Selected notebook not found.")
    doc_id = payload.document_ids[0] if payload.document_ids else (res.get("citations") or [{}])[0].get("document_id")
    note = Note(
        notebook_id=nb.id,
        user_id=user.id,
        document_id=doc_id,
        title=res["title"][:240],
        content=res["content"],
        note_type=payload.summary_type,
        tags_json=json.dumps(["ai-generated", payload.summary_type]),
    )
    nb.updated_at = datetime.now(timezone.utc)
    db.add(note)
    db.commit()
    db.refresh(note)
    return _serialize_note(note)


@router.post("/summaries/generate")
def generate_summary(
    payload: SummaryRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _verify_target_notebook(db, current_user.id, payload.save_to_notebook_id)
    check_and_increment_ai_quota(db, current_user)
    try:
        res = generate_summary_or_guide(
            db=db,
            user=current_user,
            document_ids=payload.document_ids,
            summary_type=payload.summary_type,
            topic_focus=payload.topic_focus,
        )
    except SummaryValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc

    res["saved_note"] = _persist_generated_note(db, current_user, payload, res)
    return res


@router.post("/summaries/generate/stream")
def generate_summary_stream(
    payload: SummaryRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _verify_target_notebook(db, current_user.id, payload.save_to_notebook_id)
    check_and_increment_ai_quota(db, current_user)
    user_id = current_user.id
    req_data = payload.model_copy()

    def event_generator():
        q: queue.Queue = queue.Queue()

        def worker():
            worker_db = SessionLocal()
            try:
                worker_user = worker_db.query(User).filter(User.id == user_id).first()
                res = generate_summary_or_guide(
                    db=worker_db,
                    user=worker_user,
                    document_ids=req_data.document_ids,
                    summary_type=req_data.summary_type,
                    topic_focus=req_data.topic_focus,
                    progress_cb=lambda stage, label: q.put(("stage", {"stage": stage, "label": label})),
                )
                if req_data.save_to_notebook_id:
                    q.put(("stage", {"stage": "saving", "label": "Saving notebook"}))
                res["saved_note"] = _persist_generated_note(worker_db, worker_user, req_data, res)
                q.put(("result", res))
            except SummaryValidationError as exc:
                q.put(("error", {"detail": str(exc), "status": exc.status_code}))
            except HTTPException as exc:
                q.put(("error", {"detail": str(exc.detail), "status": exc.status_code}))
            except Exception as exc:
                q.put(("error", {"detail": f"Study guide generation failed: {exc}", "status": 500}))
            finally:
                worker_db.close()
                q.put(("__eof__", None))

        threading.Thread(target=worker, daemon=True).start()

        while True:
            evt_type, evt_data = q.get()
            if evt_type == "__eof__":
                break
            yield {"event": evt_type, "data": json.dumps(evt_data)}

    return EventSourceResponse(event_generator())


@router.get("/bookmarks")
def list_bookmarks(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    bms = db.query(Bookmark).filter(Bookmark.user_id == current_user.id).order_by(Bookmark.created_at.desc()).all()
    doc_map = {d.id: d.title for d in db.query(Document).filter(Document.user_id == current_user.id).all()}
    return {
        "items": [
            {
                "id": b.id,
                "document_id": b.document_id,
                "document_title": doc_map.get(b.document_id, "Document"),
                "page_number": b.page_number,
                "title": b.title,
                "excerpt": b.excerpt,
                "note": b.note,
                "created_at": b.created_at.isoformat() if b.created_at else None,
            }
            for b in bms
        ]
    }


@router.post("/bookmarks")
def create_bookmark(
    payload: BookmarkCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = db.query(Document).filter(Document.id == payload.document_id, Document.user_id == current_user.id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")
    clean_title = payload.title.strip()
    existing = (
        db.query(Bookmark)
        .filter(
            Bookmark.user_id == current_user.id,
            Bookmark.document_id == doc.id,
            Bookmark.page_number == payload.page_number,
            Bookmark.title == clean_title,
        )
        .first()
    )
    if existing:
        if payload.excerpt.strip() and not existing.excerpt:
            existing.excerpt = payload.excerpt[:1000]
            db.commit()
            db.refresh(existing)
        return {
            "id": existing.id,
            "document_id": existing.document_id,
            "page_number": existing.page_number,
            "title": existing.title,
            "duplicate": True,
        }
    bm = Bookmark(
        user_id=current_user.id,
        document_id=doc.id,
        page_number=payload.page_number,
        title=clean_title,
        excerpt=payload.excerpt[:1000],
        note=payload.note[:1000],
    )
    db.add(bm)
    db.commit()
    db.refresh(bm)
    return {"id": bm.id, "document_id": bm.document_id, "page_number": bm.page_number, "title": bm.title}


@router.delete("/bookmarks/{bm_id}")
def delete_bookmark(
    bm_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    bm = db.query(Bookmark).filter(Bookmark.id == bm_id, Bookmark.user_id == current_user.id).first()
    if not bm:
        raise HTTPException(status_code=404, detail="Bookmark not found.")
    db.delete(bm)
    db.commit()
    return {"deleted": True}
