from functools import lru_cache
import logging
import threading
from typing import Callable, Dict, List, Optional
import numpy as np

from app.core.config import get_settings

logger = logging.getLogger(__name__)


class EmbeddingService:
    """Thread-safe Sentence-Transformers embedding service with warmup, batch control, validation, and readiness reporting."""

    def __init__(self) -> None:
        self._settings = get_settings()
        self._model = None
        self._reranker = None
        self._lock = threading.Lock()
        self._dimension: Optional[int] = None
        self._load_state: str = "idle"  # idle | loading | ready | error
        self._load_error: Optional[str] = None
        self._warmup_thread: Optional[threading.Thread] = None

    @property
    def model_name(self) -> str:
        return self._settings.EMBEDDING_MODEL

    def get_status(self) -> Dict[str, object]:
        return {
            "state": self._load_state,
            "model": self.model_name,
            "dimension": self._dimension or 384,
            "batch_size": max(1, int(self._settings.EMBEDDING_BATCH_SIZE)),
            "error": self._load_error,
        }

    def warmup_async(self) -> None:
        if self._model is not None or self._load_state in {"loading", "ready"}:
            return
        with self._lock:
            if self._warmup_thread and self._warmup_thread.is_alive():
                return
            self._warmup_thread = threading.Thread(
                target=self._safe_warmup,
                name="embedding-warmup",
                daemon=True,
            )
            self._warmup_thread.start()

    def _safe_warmup(self) -> None:
        try:
            self._load_model()
        except Exception as exc:
            logger.warning("Background embedding model warmup failed: %s", exc)

    def _load_model(self):
        if self._model is None:
            with self._lock:
                if self._model is None:
                    self._load_state = "loading"
                    self._load_error = None
                    try:
                        threads = int(self._settings.EMBEDDING_CPU_THREADS or 0)
                        if threads > 0:
                            import torch

                            torch.set_num_threads(threads)
                    except Exception:
                        pass
                    try:
                        from sentence_transformers import SentenceTransformer

                        logger.info("Loading embedding model: %s", self.model_name)
                        self._model = SentenceTransformer(self.model_name, device="cpu")
                        dim_fn = getattr(self._model, "get_embedding_dimension", None) or getattr(
                            self._model, "get_sentence_embedding_dimension", None
                        )
                        self._dimension = int(dim_fn()) if dim_fn else 384
                        self._load_state = "ready"
                        logger.info("Embedding model loaded (dim=%s)", self._dimension)
                    except Exception as exc:
                        self._load_state = "error"
                        self._load_error = str(exc)
                        raise
        return self._model

    @property
    def dimension(self) -> int:
        if self._dimension is None:
            self._load_model()
        return self._dimension or 384

    def _format_query(self, text: str) -> str:
        name = self.model_name.lower()
        if "bge" in name:
            return f"Represent this sentence for searching relevant passages: {text}"
        if "e5" in name:
            return f"query: {text}"
        return text

    def _format_passage(self, text: str) -> str:
        name = self.model_name.lower()
        if "e5" in name:
            return f"passage: {text}"
        return text

    def embed_passages(
        self,
        texts: List[str],
        batch_size: Optional[int] = None,
        progress_cb: Optional[Callable[[int, int], None]] = None,
    ) -> np.ndarray:
        if not texts:
            return np.zeros((0, self.dimension), dtype=np.float32)

        model = self._load_model()
        bs = max(1, int(batch_size or self._settings.EMBEDDING_BATCH_SIZE or 8))
        formatted = [self._format_passage(t) for t in texts]
        total = len(formatted)
        expected_dim = self._dimension or 384
        chunks_out: List[np.ndarray] = []

        for start in range(0, total, bs):
            sub = formatted[start : start + bs]
            vecs = model.encode(
                sub,
                batch_size=bs,
                normalize_embeddings=True,
                show_progress_bar=False,
            )
            arr = np.asarray(vecs, dtype=np.float32)
            if arr.ndim == 1:
                arr = arr.reshape(1, -1)
            if arr.shape != (len(sub), expected_dim):
                raise ValueError(f"Embedding shape mismatch: expected {(len(sub), expected_dim)}, got {arr.shape}")
            if not np.isfinite(arr).all():
                raise ValueError("Embedding generation produced non-finite (NaN/Inf) vector values.")
            chunks_out.append(arr)
            if progress_cb:
                progress_cb(min(total, start + len(sub)), total)

        return np.vstack(chunks_out).astype(np.float32)

    @lru_cache(maxsize=512)
    def _embed_query_cached(self, query: str) -> tuple:
        model = self._load_model()
        formatted = self._format_query(query)
        vec = model.encode([formatted], normalize_embeddings=True, show_progress_bar=False)[0]
        return tuple(float(x) for x in vec)

    def embed_query(self, query: str) -> np.ndarray:
        cleaned = (query or "").strip()
        if not cleaned:
            return np.zeros((self.dimension,), dtype=np.float32)
        return np.asarray(self._embed_query_cached(cleaned), dtype=np.float32)

    def rerank(self, query: str, texts: List[str]) -> Optional[List[float]]:
        if not self._settings.RERANKER_ENABLED or not texts:
            return None
        try:
            if self._reranker is None:
                with self._lock:
                    if self._reranker is None:
                        from sentence_transformers import CrossEncoder

                        logger.info("Loading cross-encoder reranker: %s", self._settings.RERANKER_MODEL)
                        self._reranker = CrossEncoder(self._settings.RERANKER_MODEL, device="cpu")
            pairs = [(query, t) for t in texts]
            scores = self._reranker.predict(pairs)
            return [float(s) for s in scores]
        except Exception as exc:
            logger.warning("Cross-encoder reranking skipped due to error: %s", exc)
            return None


@lru_cache
def get_embedding_service() -> EmbeddingService:
    return EmbeddingService()
