from datetime import datetime, timezone
import json
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from sse_starlette.sse import EventSourceResponse

from app.core.security import check_and_increment_ai_quota, get_current_user
from app.db.database import SessionLocal, get_db
from app.db.models import Citation, Conversation, Message, User, UserProgress
from app.services.agents import AI_MODES, stream_orchestrated_chat

router = APIRouter(prefix="/api", tags=["AI Chat & Conversations"])


class ConversationCreate(BaseModel):
    title: str = Field(default="New Learning Session", max_length=250)
    mode: str = Field(default="quick_answer")
    selected_document_ids: List[str] = Field(default_factory=list)


class ConversationUpdate(BaseModel):
    title: Optional[str] = Field(default=None, max_length=250)
    mode: Optional[str] = None
    selected_document_ids: Optional[List[str]] = None


class ChatStreamRequest(BaseModel):
    conversation_id: Optional[str] = None
    message: str = Field(..., min_length=1, max_length=4000)
    mode: str = Field(default="quick_answer")
    document_ids: Optional[List[str]] = None
    edit_message_id: Optional[str] = None
    regenerate_from_message_id: Optional[str] = None


def _serialize_conversation(conv: Conversation) -> dict:
    try:
        doc_ids = json.loads(conv.selected_document_ids_json or "[]")
    except Exception:
        doc_ids = []
    return {
        "id": conv.id,
        "title": conv.title,
        "mode": conv.mode,
        "selected_document_ids": doc_ids,
        "created_at": conv.created_at.isoformat() if conv.created_at else None,
        "updated_at": conv.updated_at.isoformat() if conv.updated_at else None,
    }


def _serialize_message(msg: Message) -> dict:
    try:
        follow_ups = json.loads(msg.follow_ups_json or "[]")
    except Exception:
        follow_ups = []
    try:
        trace = json.loads(msg.agent_trace_json or "[]")
    except Exception:
        trace = []
    return {
        "id": msg.id,
        "conversation_id": msg.conversation_id,
        "role": msg.role,
        "content": msg.content,
        "mode": msg.mode,
        "agent_used": msg.agent_used,
        "model_used": msg.model_used,
        "verification_status": msg.verification_status,
        "verification_note": msg.verification_note,
        "is_grounded": msg.is_grounded,
        "follow_ups": follow_ups,
        "agent_trace": trace,
        "latency_ms": msg.latency_ms,
        "created_at": msg.created_at.isoformat() if msg.created_at else None,
        "citations": [
            {
                "id": c.id,
                "document_id": c.document_id,
                "chunk_id": c.chunk_id,
                "document_title": c.document_title,
                "page_number": c.page_number,
                "section_title": c.section_title,
                "snippet": c.snippet,
                "relevance_score": c.relevance_score,
            }
            for c in msg.citations
        ],
    }


@router.get("/chat/modes")
def list_chat_modes():
    return {
        "modes": [
            {"id": k, "label": v["label"], "agent": v["agent"], "description": v["instruction"]}
            for k, v in AI_MODES.items()
        ]
    }


@router.get("/conversations")
def list_conversations(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    convs = (
        db.query(Conversation)
        .filter(Conversation.user_id == current_user.id)
        .order_by(Conversation.updated_at.desc())
        .limit(100)
        .all()
    )
    return {"items": [_serialize_conversation(c) for c in convs]}


@router.post("/conversations")
def create_conversation(
    payload: ConversationCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv = Conversation(
        user_id=current_user.id,
        title=payload.title.strip() or "New Learning Session",
        mode=payload.mode if payload.mode in AI_MODES else "quick_answer",
        selected_document_ids_json=json.dumps(payload.selected_document_ids),
    )
    db.add(conv)
    db.commit()
    db.refresh(conv)
    return _serialize_conversation(conv)


@router.patch("/conversations/{conv_id}")
def update_conversation(
    conv_id: str,
    payload: ConversationUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv = (
        db.query(Conversation)
        .filter(Conversation.id == conv_id, Conversation.user_id == current_user.id)
        .first()
    )
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    if payload.title is not None:
        conv.title = payload.title.strip() or conv.title
    if payload.mode and payload.mode in AI_MODES:
        conv.mode = payload.mode
    if payload.selected_document_ids is not None:
        conv.selected_document_ids_json = json.dumps(payload.selected_document_ids)
    db.commit()
    db.refresh(conv)
    return _serialize_conversation(conv)


@router.delete("/conversations/{conv_id}")
def delete_conversation(
    conv_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv = (
        db.query(Conversation)
        .filter(Conversation.id == conv_id, Conversation.user_id == current_user.id)
        .first()
    )
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    db.delete(conv)
    db.commit()
    return {"deleted": True}


@router.get("/conversations/{conv_id}/messages")
def get_conversation_messages(
    conv_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv = (
        db.query(Conversation)
        .filter(Conversation.id == conv_id, Conversation.user_id == current_user.id)
        .first()
    )
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    msgs = (
        db.query(Message)
        .filter(Message.conversation_id == conv.id, Message.user_id == current_user.id)
        .order_by(Message.created_at.asc())
        .all()
    )
    return {"conversation": _serialize_conversation(conv), "messages": [_serialize_message(m) for m in msgs]}


@router.get("/conversations/{conv_id}/export")
def export_conversation(
    conv_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv = (
        db.query(Conversation)
        .filter(Conversation.id == conv_id, Conversation.user_id == current_user.id)
        .first()
    )
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    msgs = (
        db.query(Message)
        .filter(Message.conversation_id == conv.id, Message.user_id == current_user.id)
        .order_by(Message.created_at.asc())
        .all()
    )
    lines = [f"# {conv.title}\n", f"Mode: `{conv.mode}`\n", "---\n"]
    for m in msgs:
        speaker = "You" if m.role == "user" else f"WorkshopNotes AI ({m.agent_used or 'Assistant'})"
        lines.append(f"## {speaker}\n\n{m.content}\n")
        if m.citations:
            lines.append("**Citations:**\n")
            for idx, c in enumerate(m.citations, start=1):
                lines.append(f"- [Source {idx}] {c.document_title} (Page {c.page_number}, {c.section_title})")
            lines.append("")
    return PlainTextResponse(
        content="\n".join(lines),
        headers={"Content-Disposition": f'attachment; filename="conversation_{conv.id[:8]}.md"'},
    )


def _record_chat_activity(db: Session, user_id: str) -> None:
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    prog = (
        db.query(UserProgress)
        .filter(UserProgress.user_id == user_id, UserProgress.activity_date == today)
        .first()
    )
    if not prog:
        prog = UserProgress(user_id=user_id, activity_date=today, chat_queries=1, study_minutes=3)
        db.add(prog)
    else:
        prog.chat_queries += 1
        prog.study_minutes += 2
    db.commit()


@router.post("/chat/stream")
def chat_stream(
    payload: ChatStreamRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    check_and_increment_ai_quota(db, current_user)
    mode = payload.mode if payload.mode in AI_MODES else "quick_answer"

    if payload.conversation_id:
        conv = (
            db.query(Conversation)
            .filter(Conversation.id == payload.conversation_id, Conversation.user_id == current_user.id)
            .first()
        )
        if not conv:
            raise HTTPException(status_code=404, detail="Conversation not found.")
    else:
        auto_title = payload.message.strip()[:56] + ("..." if len(payload.message.strip()) > 56 else "")
        conv = Conversation(
            user_id=current_user.id,
            title=auto_title or "New Learning Session",
            mode=mode,
            selected_document_ids_json=json.dumps(payload.document_ids or []),
        )
        db.add(conv)
        db.commit()
        db.refresh(conv)

    # Support editing a user message or regenerating from an assistant message
    target_id = payload.edit_message_id or payload.regenerate_from_message_id
    if target_id:
        anchor = (
            db.query(Message)
            .filter(Message.id == target_id, Message.conversation_id == conv.id, Message.user_id == current_user.id)
            .first()
        )
        if anchor:
            to_delete = (
                db.query(Message)
                .filter(Message.conversation_id == conv.id, Message.created_at >= anchor.created_at)
                .all()
            )
            for td in to_delete:
                db.delete(td)
            db.commit()

    prior_msgs = (
        db.query(Message)
        .filter(Message.conversation_id == conv.id, Message.user_id == current_user.id)
        .order_by(Message.created_at.asc())
        .all()
    )
    history = [{"role": m.role, "content": m.content} for m in prior_msgs]

    user_msg = Message(
        conversation_id=conv.id,
        user_id=current_user.id,
        role="user",
        content=payload.message.strip(),
        mode=mode,
    )
    db.add(user_msg)
    conv.mode = mode
    if payload.document_ids is not None:
        conv.selected_document_ids_json = json.dumps(payload.document_ids)
    conv.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(user_msg)

    try:
        effective_doc_ids = payload.document_ids if payload.document_ids is not None else json.loads(conv.selected_document_ids_json or "[]")
    except Exception:
        effective_doc_ids = None

    _record_chat_activity(db, current_user.id)

    conv_id = conv.id
    conv_title = conv.title
    user_msg_id = user_msg.id
    user_id = current_user.id
    query_text = payload.message.strip()

    def event_generator():
        stream_db = SessionLocal()
        try:
            stream_user = stream_db.query(User).filter(User.id == user_id).first()
            yield {
                "event": "session",
                "data": json.dumps({"conversation_id": conv_id, "user_message_id": user_msg_id, "title": conv_title}),
            }
            answer_chunks: List[str] = []
            captured_citations: List[dict] = []
            final_meta: dict = {}

            for evt in stream_orchestrated_chat(
                db=stream_db,
                user=stream_user,
                query=query_text,
                mode=mode,
                document_ids=effective_doc_ids or None,
                history=history,
            ):
                etype = evt["event"]
                edata = evt["data"]
                if etype == "citations":
                    captured_citations = edata.get("citations") or []
                elif etype == "delta":
                    answer_chunks.append(edata.get("text", ""))
                elif etype == "done":
                    final_meta = edata
                yield {"event": etype, "data": json.dumps(edata)}

            assistant_content = "".join(answer_chunks).strip() or "Response stopped."
            assistant_msg = Message(
                conversation_id=conv_id,
                user_id=user_id,
                role="assistant",
                content=assistant_content,
                mode=mode,
                agent_used=final_meta.get("agent_used"),
                model_used=final_meta.get("model_used"),
                verification_status=final_meta.get("verification_status"),
                verification_note=final_meta.get("verification_note"),
                follow_ups_json=json.dumps(final_meta.get("follow_ups") or []),
                agent_trace_json=json.dumps(final_meta.get("agent_trace") or []),
                is_grounded=bool(final_meta.get("is_grounded", True)),
                latency_ms=int(final_meta.get("latency_ms", 0)),
            )
            stream_db.add(assistant_msg)
            stream_db.flush()

            for c in captured_citations:
                stream_db.add(
                    Citation(
                        message_id=assistant_msg.id,
                        document_id=c["document_id"],
                        chunk_id=c.get("chunk_id"),
                        document_title=c["document_title"],
                        page_number=int(c.get("page_number", 1)),
                        section_title=c.get("section_title", "Main Content"),
                        snippet=c.get("snippet", ""),
                        relevance_score=float(c.get("relevance_score", 0.0)),
                    )
                )
            stream_db.commit()
            yield {"event": "saved", "data": json.dumps({"assistant_message_id": assistant_msg.id})}
        finally:
            stream_db.close()

    return EventSourceResponse(event_generator())
