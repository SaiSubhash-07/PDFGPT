from datetime import datetime, timezone
import json
from typing import Dict, List
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.security import check_and_increment_ai_quota, get_current_user
from app.db.database import get_db
from app.db.models import (
    LearningTopic,
    Notification,
    Question,
    Quiz,
    QuizAttempt,
    User,
    UserProgress,
)
from app.services.agents import evaluate_quiz_answers, generate_quiz_questions

router = APIRouter(prefix="/api/quizzes", tags=["Quizzes & Exams"])


class GenerateQuizRequest(BaseModel):
    title: str = Field(default="Workshop Practice Quiz", max_length=250)
    subject: str = Field(default="General", max_length=110)
    difficulty: str = Field(default="medium")
    num_questions: int = Field(default=5, ge=1, le=25)
    question_types: List[str] = Field(default_factory=lambda: ["mcq", "true_false", "short_answer"])
    document_ids: List[str] = Field(default_factory=list)
    topic: str = Field(default="")
    time_limit_minutes: int = Field(default=15, ge=1, le=180)


class SubmitQuizRequest(BaseModel):
    answers: Dict[str, str]
    duration_seconds: int = Field(default=0, ge=0)


def _serialize_quiz(quiz: Quiz, include_answers: bool = False) -> dict:
    try:
        q_types = json.loads(quiz.question_types_json or "[]")
    except Exception:
        q_types = []
    try:
        doc_ids = json.loads(quiz.document_ids_json or "[]")
    except Exception:
        doc_ids = []
    return {
        "id": quiz.id,
        "title": quiz.title,
        "subject": quiz.subject,
        "difficulty": quiz.difficulty,
        "question_types": q_types,
        "document_ids": doc_ids,
        "time_limit_minutes": quiz.time_limit_minutes,
        "total_questions": quiz.total_questions,
        "created_at": quiz.created_at.isoformat() if quiz.created_at else None,
        "questions": [
            {
                "id": q.id,
                "question_index": q.question_index,
                "question_type": q.question_type,
                "topic": q.topic,
                "difficulty": q.difficulty,
                "prompt": q.prompt,
                "options": json.loads(q.options_json or "[]"),
                "source_document_id": q.source_document_id,
                "source_page": q.source_page,
                "source_snippet": q.source_snippet,
                **({"correct_answer": q.correct_answer, "explanation": q.explanation} if include_answers else {}),
            }
            for q in sorted(quiz.questions, key=lambda x: x.question_index)
        ],
    }


@router.get("")
def list_quizzes(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    quizzes = (
        db.query(Quiz)
        .filter(Quiz.user_id == current_user.id)
        .order_by(Quiz.created_at.desc())
        .limit(50)
        .all()
    )
    items = []
    for qz in quizzes:
        last_attempt = (
            db.query(QuizAttempt)
            .filter(QuizAttempt.quiz_id == qz.id, QuizAttempt.user_id == current_user.id)
            .order_by(QuizAttempt.completed_at.desc())
            .first()
        )
        d = _serialize_quiz(qz, include_answers=False)
        d["last_score_pct"] = last_attempt.score_pct if last_attempt else None
        items.append(d)
    return {"items": items}


@router.post("/generate")
def create_generated_quiz(
    payload: GenerateQuizRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    check_and_increment_ai_quota(db, current_user)
    try:
        generated, model_used = generate_quiz_questions(
            db=db,
            user=current_user,
            document_ids=payload.document_ids,
            num_questions=payload.num_questions,
            difficulty=payload.difficulty,
            question_types=payload.question_types,
            topic=payload.topic,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    quiz = Quiz(
        user_id=current_user.id,
        title=payload.title.strip() or "Workshop Quiz",
        subject=payload.subject.strip() or "General",
        difficulty=payload.difficulty,
        question_types_json=json.dumps(payload.question_types),
        document_ids_json=json.dumps(payload.document_ids),
        time_limit_minutes=payload.time_limit_minutes,
        total_questions=len(generated),
    )
    db.add(quiz)
    db.flush()

    for idx, q in enumerate(generated, start=1):
        db.add(
            Question(
                quiz_id=quiz.id,
                question_index=idx,
                question_type=q["question_type"],
                topic=q["topic"],
                difficulty=q["difficulty"],
                prompt=q["prompt"],
                options_json=json.dumps(q.get("options") or []),
                correct_answer=q["correct_answer"],
                explanation=q["explanation"],
                source_document_id=q.get("source_document_id"),
                source_page=q.get("source_page"),
                source_snippet=q.get("source_snippet"),
            )
        )
    db.commit()
    db.refresh(quiz)
    res = _serialize_quiz(quiz, include_answers=False)
    res["model_used"] = model_used
    return res


@router.get("/attempts/history")
def list_quiz_attempts(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    attempts = (
        db.query(QuizAttempt)
        .filter(QuizAttempt.user_id == current_user.id)
        .order_by(QuizAttempt.completed_at.desc())
        .limit(50)
        .all()
    )
    quiz_map = {q.id: q.title for q in db.query(Quiz).filter(Quiz.user_id == current_user.id).all()}
    return {
        "items": [
            {
                "id": a.id,
                "quiz_id": a.quiz_id,
                "quiz_title": quiz_map.get(a.quiz_id, "Quiz"),
                "score_pct": a.score_pct,
                "correct_count": a.correct_count,
                "total_count": a.total_count,
                "duration_seconds": a.duration_seconds,
                "completed_at": a.completed_at.isoformat() if a.completed_at else None,
            }
            for a in attempts
        ]
    }


@router.get("/{quiz_id}")
def get_quiz(
    quiz_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    quiz = db.query(Quiz).filter(Quiz.id == quiz_id, Quiz.user_id == current_user.id).first()
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found.")
    return _serialize_quiz(quiz, include_answers=False)


@router.post("/{quiz_id}/submit")
def submit_quiz(
    quiz_id: str,
    payload: SubmitQuizRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    quiz = db.query(Quiz).filter(Quiz.id == quiz_id, Quiz.user_id == current_user.id).first()
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found.")

    questions = sorted(quiz.questions, key=lambda x: x.question_index)
    evaluation = evaluate_quiz_answers(questions, payload.answers)

    attempt = QuizAttempt(
        quiz_id=quiz.id,
        user_id=current_user.id,
        answers_json=json.dumps(payload.answers),
        evaluation_json=json.dumps(evaluation["results"]),
        score_pct=evaluation["score_pct"],
        correct_count=evaluation["correct_count"],
        total_count=evaluation["total_count"],
        duration_seconds=payload.duration_seconds,
    )
    db.add(attempt)

    # Update topic-wise mastery and weak topic flags using actual attempt results
    newly_weak = []
    for item in evaluation["results"]:
        topic_name = (item["topic"] or "Core Concept")[:150]
        lt = (
            db.query(LearningTopic)
            .filter(LearningTopic.user_id == current_user.id, LearningTopic.topic_name == topic_name)
            .first()
        )
        if not lt:
            lt = LearningTopic(
                user_id=current_user.id,
                topic_name=topic_name,
                subject=quiz.subject,
                attempts_count=0,
                correct_count=0,
                mastery_score=0.0,
            )
            db.add(lt)
        lt.attempts_count += 1
        if item["is_correct"]:
            lt.correct_count += 1
        lt.mastery_score = round((lt.correct_count / max(1, lt.attempts_count)) * 100.0, 1)
        lt.is_weak = lt.mastery_score < 65.0
        lt.is_completed = lt.attempts_count >= 2 and lt.mastery_score >= 80.0
        if lt.is_weak and topic_name not in newly_weak:
            newly_weak.append(topic_name)

    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    prog = (
        db.query(UserProgress)
        .filter(UserProgress.user_id == current_user.id, UserProgress.activity_date == today)
        .first()
    )
    mins = max(2, payload.duration_seconds // 60)
    if not prog:
        prog = UserProgress(
            user_id=current_user.id,
            activity_date=today,
            questions_answered=evaluation["total_count"],
            study_minutes=mins,
        )
        db.add(prog)
    else:
        prog.questions_answered += evaluation["total_count"]
        prog.study_minutes += mins

    if newly_weak:
        db.add(
            Notification(
                user_id=current_user.id,
                title="Weak Topics Detected",
                message=f"Quiz score {evaluation['score_pct']}%. Review recommended for: {', '.join(newly_weak[:3])}.",
                category="warning",
                link="/study-planner",
            )
        )

    db.commit()
    db.refresh(attempt)
    return {
        "attempt_id": attempt.id,
        "quiz_id": quiz.id,
        "score_pct": evaluation["score_pct"],
        "correct_count": evaluation["correct_count"],
        "total_count": evaluation["total_count"],
        "has_ai_estimates": evaluation["has_ai_estimates"],
        "results": evaluation["results"],
        "weak_topics": newly_weak,
    }


@router.delete("/{quiz_id}")
def delete_quiz(
    quiz_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    quiz = db.query(Quiz).filter(Quiz.id == quiz_id, Quiz.user_id == current_user.id).first()
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found.")
    db.delete(quiz)
    db.commit()
    return {"deleted": True}
