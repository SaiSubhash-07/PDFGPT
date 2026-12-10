from datetime import datetime, timedelta, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.security import check_and_increment_ai_quota, get_current_user
from app.db.database import get_db
from app.db.models import Flashcard, FlashcardReview, FlashcardSessionReview, User, UserProgress
from app.services.agents import generate_flashcards_for_documents

router = APIRouter(prefix="/api/flashcards", tags=["Flashcards & Spaced Repetition"])


class GenerateFlashcardsRequest(BaseModel):
    document_ids: List[str] = Field(default_factory=list)
    count: int = Field(default=8, ge=1, le=25)
    deck_name: str = Field(default="Workshop Revision", max_length=110)


class FlashcardCreate(BaseModel):
    deck_name: str = Field(default="Custom Deck", max_length=110)
    topic: str = Field(default="Core Concept", max_length=110)
    difficulty: str = Field(default="medium")
    front: str = Field(..., min_length=1)
    back: str = Field(..., min_length=1)
    document_id: Optional[str] = None
    source_page: Optional[int] = None


class FlashcardUpdate(BaseModel):
    front: Optional[str] = None
    back: Optional[str] = None
    topic: Optional[str] = None
    deck_name: Optional[str] = None
    difficulty: Optional[str] = None
    is_bookmarked: Optional[bool] = None


class FlashcardReviewRequest(BaseModel):
    # SM-2 quality rating: 1=Again, 3=Hard, 4=Good, 5=Easy
    quality_rating: int = Field(..., ge=1, le=5)


class FlashcardSessionCompleteRequest(BaseModel):
    review_session_id: str = Field(..., min_length=4, max_length=64)


def _serialize_card(c: Flashcard) -> dict:
    now = datetime.now(timezone.utc)
    next_rev = c.next_review_at
    if next_rev and next_rev.tzinfo is None:
        next_rev = next_rev.replace(tzinfo=timezone.utc)
    is_due = next_rev <= now if next_rev else True
    return {
        "id": c.id,
        "document_id": c.document_id,
        "deck_name": c.deck_name,
        "topic": c.topic,
        "difficulty": c.difficulty,
        "front": c.front,
        "back": c.back,
        "source_page": c.source_page,
        "is_bookmarked": c.is_bookmarked,
        "ease_factor": round(c.ease_factor, 2),
        "interval_days": c.interval_days,
        "repetitions": c.repetitions,
        "is_due": is_due,
        "next_review_at": c.next_review_at.isoformat() if c.next_review_at else None,
        "last_reviewed_at": c.last_reviewed_at.isoformat() if c.last_reviewed_at else None,
    }


@router.get("")
def list_flashcards(
    deck_name: str = Query(default=""),
    due_only: bool = Query(default=False),
    bookmarked_only: bool = Query(default=False),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(Flashcard).filter(Flashcard.user_id == current_user.id)
    if deck_name.strip():
        q = q.filter(Flashcard.deck_name == deck_name.strip())
    if bookmarked_only:
        q = q.filter(Flashcard.is_bookmarked == True)  # noqa: E712
    cards = q.order_by(Flashcard.next_review_at.asc()).all()
    serialized = [_serialize_card(c) for c in cards]
    if due_only:
        serialized = [c for c in serialized if c["is_due"]]
    decks = sorted({c.deck_name for c in cards})
    return {"items": serialized, "decks": decks, "total": len(serialized)}


@router.post("/generate")
def generate_flashcards(
    payload: GenerateFlashcardsRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    check_and_increment_ai_quota(db, current_user)
    try:
        cards_data, model_used = generate_flashcards_for_documents(
            db=db,
            user=current_user,
            document_ids=payload.document_ids,
            count=payload.count,
            deck_name=payload.deck_name,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    created = []
    for item in cards_data:
        card = Flashcard(
            user_id=current_user.id,
            document_id=item.get("document_id"),
            deck_name=item["deck_name"],
            topic=item["topic"],
            difficulty=item["difficulty"],
            front=item["front"],
            back=item["back"],
            source_page=item.get("source_page"),
        )
        db.add(card)
        db.flush()
        created.append(card)
    db.commit()
    return {"items": [_serialize_card(c) for c in created], "model_used": model_used}


@router.post("")
def create_flashcard(
    payload: FlashcardCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    card = Flashcard(
        user_id=current_user.id,
        document_id=payload.document_id,
        deck_name=payload.deck_name.strip() or "Custom Deck",
        topic=payload.topic.strip() or "Core Concept",
        difficulty=payload.difficulty,
        front=payload.front.strip(),
        back=payload.back.strip(),
        source_page=payload.source_page,
    )
    db.add(card)
    db.commit()
    db.refresh(card)
    return _serialize_card(card)


@router.patch("/{card_id}")
def update_flashcard(
    card_id: str,
    payload: FlashcardUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    card = db.query(Flashcard).filter(Flashcard.id == card_id, Flashcard.user_id == current_user.id).first()
    if not card:
        raise HTTPException(status_code=404, detail="Flashcard not found.")
    if payload.front is not None:
        card.front = payload.front.strip() or card.front
    if payload.back is not None:
        card.back = payload.back.strip() or card.back
    if payload.topic is not None:
        card.topic = payload.topic.strip() or card.topic
    if payload.deck_name is not None:
        card.deck_name = payload.deck_name.strip() or card.deck_name
    if payload.difficulty is not None:
        card.difficulty = payload.difficulty
    if payload.is_bookmarked is not None:
        card.is_bookmarked = payload.is_bookmarked
    db.commit()
    db.refresh(card)
    return _serialize_card(card)


@router.post("/{card_id}/review")
def review_flashcard(
    card_id: str,
    payload: FlashcardReviewRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Applies SM-2 spaced-repetition scheduling and persists review history."""
    card = db.query(Flashcard).filter(Flashcard.id == card_id, Flashcard.user_id == current_user.id).first()
    if not card:
        raise HTTPException(status_code=404, detail="Flashcard not found.")

    q = payload.quality_rating
    is_correct = q >= 3
    now = datetime.now(timezone.utc)

    if q < 3:
        card.repetitions = 0
        card.interval_days = 1
    else:
        if card.repetitions == 0:
            card.interval_days = 1
        elif card.repetitions == 1:
            card.interval_days = 6
        else:
            card.interval_days = max(1, round(card.interval_days * card.ease_factor))
        card.repetitions += 1

    ef = card.ease_factor + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))
    card.ease_factor = max(1.3, round(ef, 3))
    card.last_reviewed_at = now
    card.next_review_at = now + timedelta(days=card.interval_days)

    db.add(
        FlashcardReview(
            flashcard_id=card.id,
            user_id=current_user.id,
            quality_rating=q,
            is_correct=is_correct,
        )
    )

    today = now.strftime("%Y-%m-%d")
    prog = (
        db.query(UserProgress)
        .filter(UserProgress.user_id == current_user.id, UserProgress.activity_date == today)
        .first()
    )
    if not prog:
        prog = UserProgress(user_id=current_user.id, activity_date=today, flashcards_reviewed=1, study_minutes=2)
        db.add(prog)
    else:
        prog.flashcards_reviewed += 1
        prog.study_minutes += 1

    db.commit()
    db.refresh(card)
    return _serialize_card(card)


@router.post("/{card_id}/session-complete")
def complete_flashcard_review_session(
    card_id: str,
    payload: FlashcardSessionCompleteRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Records passive flip-to-answer review completion for a study session without fabricating
    SM-2 quality ratings, ease-factor adjustments, or retention accuracy. Idempotent per session.
    """
    card = db.query(Flashcard).filter(Flashcard.id == card_id, Flashcard.user_id == current_user.id).first()
    if not card:
        raise HTTPException(status_code=404, detail="Flashcard not found.")

    session_id = payload.review_session_id.strip()
    existing = (
        db.query(FlashcardSessionReview)
        .filter(
            FlashcardSessionReview.user_id == current_user.id,
            FlashcardSessionReview.flashcard_id == card.id,
            FlashcardSessionReview.review_session_id == session_id,
        )
        .first()
    )
    if existing:
        return {
            "recorded": False,
            "duplicate": True,
            "flashcard_id": card.id,
            "deck_name": card.deck_name,
            "review_session_id": session_id,
            "reviewed_at": existing.reviewed_at.isoformat() if existing.reviewed_at else None,
        }

    now = datetime.now(timezone.utc)
    rec = FlashcardSessionReview(
        user_id=current_user.id,
        flashcard_id=card.id,
        deck_name=card.deck_name,
        review_session_id=session_id,
        reviewed_at=now,
    )
    db.add(rec)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        return {
            "recorded": False,
            "duplicate": True,
            "flashcard_id": card.id,
            "deck_name": card.deck_name,
            "review_session_id": session_id,
            "reviewed_at": now.isoformat(),
        }

    card.last_reviewed_at = now
    today = now.strftime("%Y-%m-%d")
    prog = (
        db.query(UserProgress)
        .filter(UserProgress.user_id == current_user.id, UserProgress.activity_date == today)
        .first()
    )
    if not prog:
        prog = UserProgress(user_id=current_user.id, activity_date=today, flashcards_reviewed=1, study_minutes=1)
        db.add(prog)
    else:
        prog.flashcards_reviewed += 1
        prog.study_minutes += 1

    db.commit()
    return {
        "recorded": True,
        "duplicate": False,
        "flashcard_id": card.id,
        "deck_name": card.deck_name,
        "review_session_id": session_id,
        "reviewed_at": now.isoformat(),
    }


@router.delete("/{card_id}")
def delete_flashcard(
    card_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    card = db.query(Flashcard).filter(Flashcard.id == card_id, Flashcard.user_id == current_user.id).first()
    if not card:
        raise HTTPException(status_code=404, detail="Flashcard not found.")
    db.delete(card)
    db.commit()
    return {"deleted": True}
