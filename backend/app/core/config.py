from functools import lru_cache
from pathlib import Path
from typing import List
import secrets
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "WorkshopNotes AI"
    APP_ENV: str = "development"
    HOST: str = "127.0.0.1"
    PORT: int = 8000
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

    # Security & Rate Limiting
    JWT_SECRET_KEY: str = secrets.token_urlsafe(48)
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440
    PASSWORD_RESET_EXPIRE_MINUTES: int = 30
    RATE_LIMIT_DEFAULT: str = "240/minute"
    RATE_LIMIT_AUTH: str = "25/minute"

    # Email / SMTP (optional for password reset delivery)
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASS: str = ""
    SMTP_FROM: str = ""
    SMTP_SECURITY: str = "starttls"  # none | starttls | ssl
    APP_PUBLIC_ORIGIN: str = "http://127.0.0.1:5173"

    # Storage
    DATA_DIR: str = "./data"
    DATABASE_URL: str = "sqlite:///./data/workshopnotes.db"
    UPLOAD_DIR: str = "./data/uploads"
    FAISS_DIR: str = "./data/faiss"
    CHROMA_DIR: str = "./data/chroma"
    BACKUP_DIR: str = "./data/backups"
    MAX_UPLOAD_MB: int = 25

    # Groq AI
    GROQ_API_KEY: str = ""
    GROQ_PRIMARY_MODEL: str = "openai/gpt-oss-120b"
    GROQ_FAST_MODEL: str = "openai/gpt-oss-20b"
    GROQ_FALLBACK_MODELS: str = "qwen/qwen3.8-27b,openai/gpt-oss-20b,openai/gpt-oss-120b"
    GROQ_TIMEOUT_SECONDS: int = 45
    AI_DAILY_REQUEST_LIMIT: int = 500

    # Deployment Memory Profile ("full" | "lite")
    MEMORY_PROFILE: str = "full"
    LOW_MEMORY_MODE: bool = False

    # Embeddings & RAG
    EMBEDDING_BACKEND: str = "sentence_transformers"  # sentence_transformers | onnx
    EMBEDDING_MODEL: str = "BAAI/bge-small-en-v1.5"
    ONNX_EMBEDDING_REPO: str = "Xenova/bge-small-en-v1.5"
    ONNX_EMBEDDING_FILE: str = "onnx/model_quantized.onnx"
    EMBEDDING_DIMENSION: int = 384
    EMBEDDING_BATCH_SIZE: int = 8
    EMBEDDING_CPU_THREADS: int = 2
    EMBEDDING_WARMUP_ON_STARTUP: bool = True
    CHROMA_ENABLED: bool = True
    RERANKER_ENABLED: bool = False
    RERANKER_MODEL: str = "cross-encoder/ms-marco-MiniLM-L-6-v2"
    DEFAULT_CHUNK_SIZE: int = 750
    DEFAULT_CHUNK_OVERLAP: int = 120

    # Durable Ingestion & Parsing Limits
    INGESTION_CONCURRENCY: int = 1
    INGESTION_STALE_SECONDS: int = 180
    INGESTION_TIMEOUT_SECONDS: int = 300
    INGESTION_MAX_RETRIES: int = 2
    MAX_PDF_PAGES: int = 250
    PDF_TABLE_EXTRACTION_MAX_PAGES: int = 40
    OCR_ENABLED: bool = True
    OCR_MAX_PAGES: int = 10

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip().rstrip("/") for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @property
    def has_explicit_jwt_secret(self) -> bool:
        return "JWT_SECRET_KEY" in self.model_fields_set

    def model_post_init(self, __context) -> None:
        self.APP_PUBLIC_ORIGIN = self.APP_PUBLIC_ORIGIN.strip().rstrip("/")
        is_lite = self.LOW_MEMORY_MODE or self.MEMORY_PROFILE.strip().lower() in {"lite", "low_memory", "render_free"}
        if is_lite:
            self.MEMORY_PROFILE = "lite"
            self.LOW_MEMORY_MODE = True
            if "EMBEDDING_BACKEND" not in self.model_fields_set:
                self.EMBEDDING_BACKEND = "onnx"
            if "CHROMA_ENABLED" not in self.model_fields_set:
                self.CHROMA_ENABLED = False
            if "RERANKER_ENABLED" not in self.model_fields_set:
                self.RERANKER_ENABLED = False
            if "EMBEDDING_BATCH_SIZE" not in self.model_fields_set:
                self.EMBEDDING_BATCH_SIZE = 4
            if "EMBEDDING_CPU_THREADS" not in self.model_fields_set:
                self.EMBEDDING_CPU_THREADS = 1
            if "EMBEDDING_WARMUP_ON_STARTUP" not in self.model_fields_set:
                self.EMBEDDING_WARMUP_ON_STARTUP = False
            if "INGESTION_CONCURRENCY" not in self.model_fields_set:
                self.INGESTION_CONCURRENCY = 1
            if "PDF_TABLE_EXTRACTION_MAX_PAGES" not in self.model_fields_set:
                self.PDF_TABLE_EXTRACTION_MAX_PAGES = 15
            if "OCR_ENABLED" not in self.model_fields_set:
                self.OCR_ENABLED = False

        data_root = Path(self.DATA_DIR)
        if self.DATA_DIR != "./data":
            if self.DATABASE_URL == "sqlite:///./data/workshopnotes.db":
                self.DATABASE_URL = f"sqlite:///{(data_root / 'workshopnotes.db').as_posix()}"
            if self.UPLOAD_DIR == "./data/uploads":
                self.UPLOAD_DIR = str(data_root / "uploads")
            if self.FAISS_DIR == "./data/faiss":
                self.FAISS_DIR = str(data_root / "faiss")
            if self.CHROMA_DIR == "./data/chroma":
                self.CHROMA_DIR = str(data_root / "chroma")
            if self.BACKUP_DIR == "./data/backups":
                self.BACKUP_DIR = str(data_root / "backups")

    @property
    def fallback_model_list(self) -> List[str]:
        return [m.strip() for m in self.GROQ_FALLBACK_MODELS.split(",") if m.strip()]

    def ensure_directories(self) -> None:
        for d in [self.DATA_DIR, self.UPLOAD_DIR, self.FAISS_DIR, self.CHROMA_DIR, self.BACKUP_DIR]:
            Path(d).mkdir(parents=True, exist_ok=True)


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    settings.ensure_directories()
    return settings
