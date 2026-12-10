import logging
import re
import sys
from datetime import datetime, timezone

_JWT_RE = re.compile(r"\beyJ[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{6,}\b")
_GROQ_KEY_RE = re.compile(r"\bgsk_[A-Za-z0-9_-]{6,}")


def mask_email(email: str) -> str:
    """Returns a privacy-safe masked email address without leaking raw credentials."""
    cleaned = (email or "").strip().lower()
    if "@" not in cleaned:
        return "***"
    local, domain = cleaned.split("@", 1)
    if not domain or "." not in domain:
        return "***"
    if len(local) >= 4:
        masked_local = f"{local[0]}***{local[-1]}"
    elif len(local) >= 1:
        masked_local = f"{local[0]}***"
    else:
        masked_local = "***"
    return f"{masked_local}@{domain}"


class StructuredFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        ts = datetime.now(timezone.utc).isoformat()
        msg = record.getMessage()
        # Never accidentally log bearer JWTs or Groq API keys
        msg = _GROQ_KEY_RE.sub("gsk_***REDACTED***", msg)
        msg = _JWT_RE.sub("***JWT_REDACTED***", msg)
        return f"{ts} | {record.levelname:<7} | {record.name} | {msg}"


def configure_logging(level: str = "INFO") -> None:
    root = logging.getLogger()
    root.setLevel(getattr(logging, level.upper(), logging.INFO))
    if not root.handlers:
        handler = logging.StreamHandler(sys.stdout)
        handler.setFormatter(StructuredFormatter())
        root.addHandler(handler)
    else:
        for h in root.handlers:
            h.setFormatter(StructuredFormatter())
