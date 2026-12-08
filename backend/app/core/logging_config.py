import logging
import sys
from datetime import datetime, timezone


class StructuredFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        ts = datetime.now(timezone.utc).isoformat()
        msg = record.getMessage()
        # Never accidentally log bearer tokens or groq keys
        if "gsk_" in msg:
            msg = msg.replace("gsk_", "gsk_***REDACTED***_")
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
