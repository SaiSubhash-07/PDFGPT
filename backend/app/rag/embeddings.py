from functools import lru_cache
import logging
import threading
from typing import List, Optional
import numpy as np

from app.core.config import get_settings

logger = logging.getLogger(__name__)


class EmbeddingService:
    """Thread-safe Sentence-Transformers embedding service with query caching and optional reranking."""

    def __init__(self) -> None:
        self._settings = get_settings()
        self._model = None
        self._reranker = None
        self._lock = threading.Lock()
        self._dimension: Optional[int] = None

    @property
    def model_name(self) -> str:
        return self._settings.EMBEDDING_MODEL

    def _load_model(self):
        if self._model is None:
            with self._lock:
                if self._model is None:
                    from sentence_transformers import SentenceTransformer

                    logger.info("Loading embedding model: %s", self.model_name)
                    self._model = SentenceTransformer(self.model_name, device="cpu")
                    dim_fn = getattr(self._model, "get_embedding_dimension", None) or getattr(
                        self._model, "get_sentence_embedding_dimension", None
                    )
                    self._dimension = dim_fn() if dim_fn else 384
                    logger.info("Embedding model loaded (dim=%s)", self._dimension)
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

    def embed_passages(self, texts: List[str]) -> np.ndarray:
        if not texts:
            return np.zeros((0, self.dimension), dtype=np.float32)
        model = self._load_model()
        formatted = [self._format_passage(t) for t in texts]
        vectors = model.encode(
            formatted,
            batch_size=32,
            normalize_embeddings=True,
            show_progress_bar=False,
        )
        return np.asarray(vectors, dtype=np.float32)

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
