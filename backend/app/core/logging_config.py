from datetime import datetime, timedelta, timezone
import logging
import re
import sys

IST_TZ = timezone(timedelta(hours=5, minutes=30))
_JWT_RE = re.compile(r"\beyJ[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{6,}\b")
_GROQ_KEY_RE = re.compile(r"\bgsk_[A-Za-z0-9_-]{6,}")


def format_ist_timestamp(dt: datetime | None = None) -> str:
    """Returns current or given timestamp formatted in Indian Standard Time (IST)."""
    ref = dt or datetime.now(timezone.utc)
    if ref.tzinfo is None:
        ref = ref.replace(tzinfo=timezone.utc)
    return ref.astimezone(IST_TZ).strftime("%Y-%m-%d %H:%M:%S IST")


def mask_email(email: str) -> str:
    """Returns a privacy-safe masked email address (e.g. student***@gmail.com) without leaking raw credentials."""
    cleaned = (email or "").strip().lower()
    if "@" not in cleaned:
        return "***"
    local, domain = cleaned.split("@", 1)
    if not domain or "." not in domain:
        return "***"
    if len(local) >= 5:
        prefix_len = min(7, len(local) - 3)
        masked_local = f"{local[:prefix_len]}***"
    elif len(local) >= 1:
        masked_local = f"{local[0]}***"
    else:
        masked_local = "***"
    return f"{masked_local}@{domain}"


class StructuredFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        ts = datetime.now(IST_TZ).strftime("%Y-%m-%d %H:%M:%S IST")
        msg = record.getMessage()
        # Never accidentally log bearer JWTs or Groq API keys
        msg = _GROQ_KEY_RE.sub("gsk_***REDACTED***", msg)
        msg = _JWT_RE.sub("***JWT_REDACTED***", msg)
        return f"{ts} | {record.levelname:<7} | {record.name} | {msg}"


def configure_logging(level: str = "INFO") -> None:
    resolved_level = getattr(logging, level.upper(), logging.INFO)
    root = logging.getLogger()
    root.setLevel(resolved_level)
    logging.getLogger("app").setLevel(resolved_level)
    if not root.handlers:
        handler = logging.StreamHandler(sys.stdout)
        handler.setFormatter(StructuredFormatter())
        root.addHandler(handler)
    else:
        for h in root.handlers:
            h.setFormatter(StructuredFormatter())
