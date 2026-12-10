from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
import hashlib
import json
import logging
import secrets
import smtplib
import ssl
from typing import Optional
from urllib.parse import urlencode
from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.logging_config import mask_email
from app.core.rate_limit import limiter
from app.core.security import (
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
)
from app.db.database import get_db
from app.db.models import Notification, PasswordResetToken, User
from app.rag.vector_store import get_vector_engine

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/auth", tags=["Authentication"])


class RegisterRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=255)
    full_name: str = Field(..., min_length=2, max_length=120)
    password: str = Field(..., min_length=6, max_length=128)
    knowledge_level: str = Field(default="intermediate")


class LoginRequest(BaseModel):
    email: str
    password: str


class UpdateProfileRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    knowledge_level: Optional[str] = None
    daily_study_minutes: Optional[int] = Field(default=None, ge=10, le=600)
    preferences: Optional[dict] = None


class ForgotPasswordRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=255)


class ResetPasswordRequest(BaseModel):
    token: str = Field(..., min_length=16, max_length=255)
    new_password: str = Field(..., min_length=6, max_length=128)


def _hash_reset_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def _send_reset_email(recipient_email: str, reset_url: str) -> bool:
    """
    Sends password reset email when SMTP_HOST is configured.
    Never raises raw token data in public responses; returns delivery status boolean.
    """
    settings = get_settings()
    if not settings.SMTP_HOST.strip():
        logger.info("Password reset requested for %s; SMTP_HOST is not configured.", mask_email(recipient_email))
        return False

    msg = EmailMessage()
    msg["Subject"] = "PDFGPT — Reset your studio password"
    msg["From"] = settings.SMTP_FROM.strip() or settings.SMTP_USER.strip() or "noreply@pdfgpt.local"
    msg["To"] = recipient_email
    msg.set_content(
        "Hello,\n\n"
        "A password reset was requested for your PDFGPT account.\n"
        f"Reset link (valid for {settings.PASSWORD_RESET_EXPIRE_MINUTES} minutes):\n{reset_url}\n\n"
        "If you did not request this, you can safely ignore this email.\n"
    )
    sec = (settings.SMTP_SECURITY or "starttls").lower()
    if sec == "ssl":
        with smtplib.SMTP_SSL(settings.SMTP_HOST, int(settings.SMTP_PORT), timeout=10, context=ssl.create_default_context()) as srv:
            if settings.SMTP_USER:
                srv.login(settings.SMTP_USER, settings.SMTP_PASS)
            srv.send_message(msg)
    else:
        with smtplib.SMTP(settings.SMTP_HOST, int(settings.SMTP_PORT), timeout=10) as srv:
            if sec == "starttls":
                srv.starttls(context=ssl.create_default_context())
            if settings.SMTP_USER:
                srv.login(settings.SMTP_USER, settings.SMTP_PASS)
            srv.send_message(msg)
    return True


def _serialize_user(user: User) -> dict:
    try:
        prefs = json.loads(user.preferences_json or "{}")
    except Exception:
        prefs = {}
    return {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "role": user.role,
        "knowledge_level": user.knowledge_level,
        "daily_study_minutes": user.daily_study_minutes,
        "streak_days": user.streak_days,
        "preferences": prefs,
        "created_at": user.created_at.isoformat() if user.created_at else None,
    }


def _update_streak(user: User) -> None:
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    if user.last_active_date == today:
        return
    if user.last_active_date:
        try:
            prev = datetime.strptime(user.last_active_date, "%Y-%m-%d").date()
            curr = datetime.strptime(today, "%Y-%m-%d").date()
            diff = (curr - prev).days
            user.streak_days = user.streak_days + 1 if diff == 1 else 1
        except Exception:
            user.streak_days = 1
    else:
        user.streak_days = 1
    user.last_active_date = today


def _log_auth_activity(
    event_type: str,
    *,
    user_id: Optional[str],
    email: str,
    level: int = logging.INFO,
    reason: Optional[str] = None,
) -> None:
    """
    Emits structured single-line auth telemetry directly to stdout (Render Dashboard Logs).
    Never logs passwords, hashes, JWT tokens, API keys, or private documents.
    """
    payload = {
        "event": event_type,
        "user_id": user_id or "none",
        "email": mask_email(email),
        "timestamp_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    }
    if reason:
        payload["reason"] = reason
    logger.log(level, "AUTH_ACTIVITY %s", json.dumps(payload, sort_keys=True))


@router.post("/register", status_code=status.HTTP_201_CREATED)
@limiter.limit(lambda: get_settings().RATE_LIMIT_AUTH)
def register(request: Request, payload: RegisterRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    if "@" not in email or "." not in email.split("@")[-1]:
        _log_auth_activity(
            "USER_REGISTER_FAILED",
            user_id=None,
            email=email,
            level=logging.WARNING,
            reason="invalid_email",
        )
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")
    existing = db.query(User).filter(User.email == email).first()
    if existing:
        _log_auth_activity(
            "USER_REGISTER_FAILED",
            user_id=existing.id,
            email=email,
            level=logging.WARNING,
            reason="duplicate_email",
        )
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    level = payload.knowledge_level if payload.knowledge_level in {"beginner", "intermediate", "advanced"} else "intermediate"
    user = User(
        email=email,
        full_name=payload.full_name.strip(),
        password_hash=hash_password(payload.password),
        knowledge_level=level,
        streak_days=1,
        last_active_date=datetime.now(timezone.utc).strftime("%Y-%m-%d"),
    )
    db.add(user)
    db.flush()

    db.add(
        Notification(
            user_id=user.id,
            title="Welcome to PDFGPT",
            message="Upload your PDF, DOCX, PPTX, Markdown, or CSV notes to start grounded RAG learning.",
            category="info",
            link="/documents",
        )
    )
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id, user.email, token_version=user.token_version)
    _log_auth_activity("USER_REGISTERED", user_id=user.id, email=user.email, level=logging.INFO)
    return {"access_token": token, "token_type": "bearer", "user": _serialize_user(user)}


@router.post("/login")
@limiter.limit(lambda: get_settings().RATE_LIMIT_AUTH)
def login(request: Request, payload: LoginRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        _log_auth_activity(
            "USER_LOGIN_FAILED",
            user_id=user.id if user else None,
            email=email,
            level=logging.WARNING,
            reason="invalid_credentials",
        )
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password.")

    _update_streak(user)
    db.commit()
    db.refresh(user)
    token = create_access_token(user.id, user.email, token_version=user.token_version)
    _log_auth_activity("USER_LOGIN_SUCCESS", user_id=user.id, email=user.email, level=logging.INFO)
    return {"access_token": token, "token_type": "bearer", "user": _serialize_user(user)}


@router.post("/forgot-password")
@limiter.limit(lambda: get_settings().RATE_LIMIT_AUTH)
def forgot_password(request: Request, payload: ForgotPasswordRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == email).first()
    settings = get_settings()
    generic_msg = "If an account exists for that email address, password reset instructions have been sent."

    if not user:
        return {"message": generic_msg, "email_configured": bool(settings.SMTP_HOST.strip())}

    raw_token = secrets.token_urlsafe(32)
    token_hash = _hash_reset_token(raw_token)
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=settings.PASSWORD_RESET_EXPIRE_MINUTES)

    # Invalidate prior unused reset tokens for this user before issuing a new one
    now = datetime.now(timezone.utc)
    db.query(PasswordResetToken).filter(
        PasswordResetToken.user_id == user.id,
        PasswordResetToken.used_at.is_(None),
    ).update({"used_at": now})

    db.add(
        PasswordResetToken(
            user_id=user.id,
            token_hash=token_hash,
            expires_at=expires_at,
        )
    )
    db.commit()

    origin = settings.APP_PUBLIC_ORIGIN.rstrip("/")
    reset_url = f"{origin}/?{urlencode({'reset_token': raw_token})}"
    delivered = False
    try:
        delivered = _send_reset_email(user.email, reset_url)
    except Exception as exc:
        logger.warning("Password reset email delivery error for %s: %s", mask_email(user.email), exc)
    if not delivered:
        logger.info("Password reset token generated for %s (external SMTP email not delivered).", mask_email(user.email))

    return {"message": generic_msg, "email_configured": bool(settings.SMTP_HOST.strip())}


@router.post("/reset-password")
@limiter.limit(lambda: get_settings().RATE_LIMIT_AUTH)
def reset_password(request: Request, payload: ResetPasswordRequest, db: Session = Depends(get_db)):
    token_hash = _hash_reset_token(payload.token.strip())
    record = db.query(PasswordResetToken).filter(PasswordResetToken.token_hash == token_hash).first()
    now = datetime.now(timezone.utc)
    if not record or record.used_at is not None:
        raise HTTPException(status_code=400, detail="Invalid or already used password reset token.")

    exp = record.expires_at
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if exp < now:
        raise HTTPException(status_code=400, detail="Password reset token has expired.")

    user = db.query(User).filter(User.id == record.user_id).first()
    if not user:
        raise HTTPException(status_code=400, detail="Invalid password reset request.")

    user.password_hash = hash_password(payload.new_password)
    user.token_version = int(getattr(user, "token_version", 1) or 1) + 1
    record.used_at = now
    # Mark any remaining reset tokens used
    db.query(PasswordResetToken).filter(
        PasswordResetToken.user_id == user.id,
        PasswordResetToken.used_at.is_(None),
    ).update({"used_at": now})
    db.commit()
    return {"message": "Password reset successful. Sign in with your new password."}


@router.get("/me")
def get_me(current_user: User = Depends(get_current_user)):
    return {"user": _serialize_user(current_user)}


@router.patch("/me")
def update_me(
    payload: UpdateProfileRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.full_name is not None:
        current_user.full_name = payload.full_name.strip()
    if payload.knowledge_level in {"beginner", "intermediate", "advanced"}:
        current_user.knowledge_level = payload.knowledge_level
    if payload.daily_study_minutes is not None:
        current_user.daily_study_minutes = payload.daily_study_minutes
    if payload.preferences is not None:
        current_user.preferences_json = json.dumps(payload.preferences)
    db.commit()
    db.refresh(current_user)
    return {"user": _serialize_user(current_user)}


@router.delete("/me")
def delete_account(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    from pathlib import Path
    from app.db.models import Document

    docs = db.query(Document).filter(Document.user_id == current_user.id).all()
    vec = get_vector_engine()
    for d in docs:
        vec.delete_document(current_user.id, d.id)
        p = Path(d.stored_path)
        if p.exists():
            try:
                p.unlink()
            except Exception:
                pass
    db.delete(current_user)
    db.commit()
    return {"deleted": True}
