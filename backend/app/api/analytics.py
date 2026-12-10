from datetime import datetime, timezone
import json
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.security import check_and_increment_ai_quota, get_current_user
from app.db.database import get_db
from app.db.models import (
    Citation,
    Conversation,
    Document,
    Flashcard,
    FlashcardReview,
    FlashcardSessionReview,
    LearningTopic,
    Message,
    Notebook,
    Notification,
    Quiz,
    QuizAttempt,
    StudyPlan,
    User,
    UserProgress,
)
from app.services.agents import generate_personalized_study_plan

router = APIRouter(prefix="/api", tags=["Analytics, Study Plans & Notifications"])


class GenerateStudyPlanRequest(BaseModel):
    daily_minutes: int = Field(default=45, ge=15, le=360)
    target_days: int = Field(default=7, ge=1, le=30)


@router.get("/analytics/overview")
def analytics_overview(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    docs = db.query(Document).filter(Document.user_id == current_user.id).all()
    ready_docs = [d for d in docs if d.status == "ready"]
    convs = db.query(Conversation).filter(Conversation.user_id == current_user.id).order_by(Conversation.updated_at.desc()).all()
    notebooks_count = db.query(Notebook).filter(Notebook.user_id == current_user.id).count()
    quizzes_count = db.query(Quiz).filter(Quiz.user_id == current_user.id).count()

    attempts = (
        db.query(QuizAttempt)
        .filter(QuizAttempt.user_id == current_user.id)
        .order_by(QuizAttempt.completed_at.asc())
        .all()
    )
    quiz_map = {q.id: q.title for q in db.query(Quiz).filter(Quiz.user_id == current_user.id).all()}

    avg_quiz_score = round(sum(a.score_pct for a in attempts) / len(attempts), 1) if attempts else None
    quiz_trend = [
        {
            "attempt": idx + 1,
            "quiz_title": quiz_map.get(a.quiz_id, "Quiz"),
            "score": a.score_pct,
            "date": a.completed_at.strftime("%Y-%m-%d") if a.completed_at else "",
        }
        for idx, a in enumerate(attempts[-15:])
    ]

    topics = db.query(LearningTopic).filter(LearningTopic.user_id == current_user.id).all()
    assessed_topics = [t for t in topics if t.attempts_count > 0]
    weak_topics = [
        {
            "topic": t.topic_name,
            "subject": t.subject,
            "mastery_score": t.mastery_score,
            "attempts": t.attempts_count,
        }
        for t in assessed_topics
        if t.is_weak
    ]
    strong_topics = [
        {
            "topic": t.topic_name,
            "subject": t.subject,
            "mastery_score": t.mastery_score,
            "attempts": t.attempts_count,
        }
        for t in assessed_topics
        if t.mastery_score >= 75.0
    ]

    topic_performance = [
        {
            "topic": t.topic_name[:28],
            "mastery": t.mastery_score,
            "attempts": t.attempts_count,
        }
        for t in sorted(assessed_topics, key=lambda x: x.mastery_score)[:12]
    ]

    # Flashcard review completion & assessed SM-2 retention (kept strictly separate)
    cards = db.query(Flashcard).filter(Flashcard.user_id == current_user.id).all()
    rated_reviews = db.query(FlashcardReview).filter(FlashcardReview.user_id == current_user.id).all()
    session_reviews = db.query(FlashcardSessionReview).filter(FlashcardSessionReview.user_id == current_user.id).all()
    now = datetime.now(timezone.utc)

    def _is_due_card(card_obj: Flashcard) -> bool:
        nr = card_obj.next_review_at
        if not nr:
            return False
        if nr.tzinfo is None:
            nr = nr.replace(tzinfo=timezone.utc)
        return nr <= now

    due_cards = sum(1 for c in cards if _is_due_card(c))
    card_ids = {c.id for c in cards}
    reviewed_card_ids = (
        {r.flashcard_id for r in session_reviews if r.flashcard_id in card_ids}
        | {r.flashcard_id for r in rated_reviews if r.flashcard_id in card_ids}
    )
    total_flashcard_reviews = len(session_reviews) + len(rated_reviews)
    unique_flashcards_reviewed = len(reviewed_card_ids)
    review_completion_pct = (
        round((unique_flashcards_reviewed / len(cards)) * 100.0, 1)
        if cards
        else 0.0
    )

    deck_groups = {}
    for c in cards:
        grp = deck_groups.setdefault(c.deck_name, {"total": 0, "reviewed": 0, "due": 0})
        grp["total"] += 1
        if c.id in reviewed_card_ids:
            grp["reviewed"] += 1
        if _is_due_card(c):
            grp["due"] += 1

    deck_completion = [
        {
            "deck_name": dname,
            "total_cards": stats["total"],
            "reviewed_cards": stats["reviewed"],
            "due_cards": stats["due"],
            "completion_pct": round((stats["reviewed"] / stats["total"]) * 100.0, 1) if stats["total"] else 0.0,
        }
        for dname, stats in sorted(deck_groups.items())
    ]

    # Assessed recall retention only from actual SM-2 rated reviews (never fabricated from passive flips)
    retention_rate = (
        round((sum(1 for r in rated_reviews if r.is_correct) / len(rated_reviews)) * 100.0, 1)
        if rated_reviews
        else None
    )

    # Study activity over recent days
    progress_rows = (
        db.query(UserProgress)
        .filter(UserProgress.user_id == current_user.id)
        .order_by(UserProgress.activity_date.asc())
        .all()
    )
    activity_series = [
        {
            "date": p.activity_date,
            "study_minutes": p.study_minutes,
            "questions": p.questions_answered,
            "flashcards": p.flashcards_reviewed,
            "chats": p.chat_queries,
        }
        for p in progress_rows[-14:]
    ]

    # Document citation usage
    user_doc_ids = {d.id: d.title for d in docs}
    doc_citations = {}
    if user_doc_ids:
        cits = db.query(Citation).filter(Citation.document_id.in_(list(user_doc_ids.keys()))).all()
        for c in cits:
            title = user_doc_ids.get(c.document_id, c.document_title)
            doc_citations[title] = doc_citations.get(title, 0) + 1
    document_usage = [
        {"document": k[:26], "citations": v}
        for k, v in sorted(doc_citations.items(), key=lambda x: x[1], reverse=True)[:8]
    ]

    today_str = now.strftime("%Y-%m-%d")
    today_prog = next((p for p in progress_rows if p.activity_date == today_str), None)
    today_minutes = today_prog.study_minutes if today_prog else 0
    goal_completion_pct = min(100, round((today_minutes / max(1, current_user.daily_study_minutes)) * 100))

    return {
        "counts": {
            "documents": len(docs),
            "ready_documents": len(ready_docs),
            "total_pages": sum(d.page_count for d in ready_docs),
            "conversations": len(convs),
            "notebooks": notebooks_count,
            "quizzes": quizzes_count,
            "quiz_attempts": len(attempts),
            "flashcards": len(cards),
            "due_flashcards": due_cards,
            "flashcard_reviews": total_flashcard_reviews,
            "unique_flashcards_reviewed": unique_flashcards_reviewed,
            "rated_flashcard_reviews": len(rated_reviews),
            "topics_tracked": len(topics),
        },
        "streak_days": current_user.streak_days,
        "daily_goal_minutes": current_user.daily_study_minutes,
        "today_study_minutes": today_minutes,
        "goal_completion_pct": goal_completion_pct,
        "avg_quiz_score": avg_quiz_score,
        "flashcard_retention_pct": retention_rate,
        "review_completion_pct": review_completion_pct,
        "deck_completion": deck_completion,
        "weak_topics": weak_topics,
        "strong_topics": strong_topics,
        "topic_performance": topic_performance,
        "quiz_trend": quiz_trend,
        "activity_series": activity_series,
        "document_usage": document_usage,
        "recent_conversations": [
            {
                "id": c.id,
                "title": c.title,
                "mode": c.mode,
                "updated_at": c.updated_at.isoformat() if c.updated_at else None,
            }
            for c in convs[:5]
        ],
    }


@router.get("/study-plans")
def list_study_plans(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    plans = (
        db.query(StudyPlan)
        .filter(StudyPlan.user_id == current_user.id)
        .order_by(StudyPlan.created_at.desc())
        .limit(10)
        .all()
    )
    return {
        "items": [
            {
                "id": p.id,
                "title": p.title,
                "daily_minutes": p.daily_minutes,
                "target_days": p.target_days,
                "plan": json.loads(p.plan_json),
                "rationale": p.rationale,
                "created_at": p.created_at.isoformat() if p.created_at else None,
            }
            for p in plans
        ]
    }


@router.post("/study-plans/generate")
def create_study_plan(
    payload: GenerateStudyPlanRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    check_and_increment_ai_quota(db, current_user)
    plan_data = generate_personalized_study_plan(
        db=db,
        user=current_user,
        daily_minutes=payload.daily_minutes,
        target_days=payload.target_days,
    )
    sp = StudyPlan(
        user_id=current_user.id,
        title=plan_data["title"][:250],
        daily_minutes=payload.daily_minutes,
        target_days=payload.target_days,
        plan_json=json.dumps(plan_data),
        rationale=plan_data["rationale"],
    )
    db.add(sp)
    db.commit()
    db.refresh(sp)
    return {
        "id": sp.id,
        "title": sp.title,
        "daily_minutes": sp.daily_minutes,
        "target_days": sp.target_days,
        "plan": plan_data,
        "rationale": sp.rationale,
        "created_at": sp.created_at.isoformat() if sp.created_at else None,
    }


@router.get("/notifications")
def list_notifications(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    notifs = (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id)
        .order_by(Notification.created_at.desc())
        .limit(30)
        .all()
    )
    unread = sum(1 for n in notifs if not n.is_read)
    return {
        "unread_count": unread,
        "items": [
            {
                "id": n.id,
                "title": n.title,
                "message": n.message,
                "category": n.category,
                "is_read": n.is_read,
                "link": n.link,
                "created_at": n.created_at.isoformat() if n.created_at else None,
            }
            for n in notifs
        ],
    }


@router.post("/notifications/{notif_id}/read")
def mark_notification_read(
    notif_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    n = db.query(Notification).filter(Notification.id == notif_id, Notification.user_id == current_user.id).first()
    if not n:
        raise HTTPException(status_code=404, detail="Notification not found.")
    n.is_read = True
    db.commit()
    return {"ok": True}


@router.post("/notifications/read-all")
def mark_all_notifications_read(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.query(Notification).filter(Notification.user_id == current_user.id, Notification.is_read == False).update({"is_read": True})  # noqa: E712
    db.commit()
    return {"ok": True}


@router.get("/history")
def unified_history(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    docs = db.query(Document).filter(Document.user_id == current_user.id).order_by(Document.created_at.desc()).limit(20).all()
    convs = db.query(Conversation).filter(Conversation.user_id == current_user.id).order_by(Conversation.updated_at.desc()).limit(20).all()
    attempts = db.query(QuizAttempt).filter(QuizAttempt.user_id == current_user.id).order_by(QuizAttempt.completed_at.desc()).limit(20).all()
    quiz_map = {q.id: q.title for q in db.query(Quiz).filter(Quiz.user_id == current_user.id).all()}

    events = []
    for d in docs:
        events.append({"type": "document", "id": d.id, "title": f"Uploaded '{d.title}'", "detail": f"{d.page_count} page(s) • {d.status}", "timestamp": d.created_at.isoformat() if d.created_at else ""})
    for c in convs:
        msg_cnt = db.query(Message).filter(Message.conversation_id == c.id).count()
        events.append({"type": "chat", "id": c.id, "title": c.title, "detail": f"Mode: {c.mode} • {msg_cnt} message(s)", "timestamp": c.updated_at.isoformat() if c.updated_at else ""})
    for a in attempts:
        events.append({"type": "quiz", "id": a.id, "title": f"Completed '{quiz_map.get(a.quiz_id, 'Quiz')}'", "detail": f"Score: {a.score_pct}% ({a.correct_count}/{a.total_count})", "timestamp": a.completed_at.isoformat() if a.completed_at else ""})

    events.sort(key=lambda x: x["timestamp"], reverse=True)
    return {"items": events[:50]}
