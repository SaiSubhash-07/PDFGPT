from functools import lru_cache
import gc
import logging
import threading
from typing import Callable, Dict, List, Optional
import numpy as np

from app.core.config import get_settings

logger = logging.getLogger(__name__)


class EmbeddingService:
    """
    Thread-safe embedding service supporting:
    - Low-memory ONNX Runtime INT8 inference (`Xenova/bge-small-en-v1.5`, ~142 MB RSS, zero PyTorch)
    - Full-resource SentenceTransformers inference (`BAAI/bge-small-en-v1.5` + optional CrossEncoder reranker)
    """

    def __init__(self) -> None:
        self._settings = get_settings()
        self._model = None
        self._onnx_session = None
        self._onnx_tokenizer = None
        self._onnx_input_names: List[str] = []
        self._reranker = None
        self._lock = threading.Lock()
        self._dimension: Optional[int] = None
        self._load_state: str = "idle"  # idle | loading | ready | error
        self._load_error: Optional[str] = None
        self._warmup_thread: Optional[threading.Thread] = None

    @property
    def backend_name(self) -> str:
        return (self._settings.EMBEDDING_BACKEND or "sentence_transformers").strip().lower()

    @property
    def model_name(self) -> str:
        if self.backend_name == "onnx":
            return f"{self._settings.ONNX_EMBEDDING_REPO}/{self._settings.ONNX_EMBEDDING_FILE}"
        return self._settings.EMBEDDING_MODEL

    @property
    def known_dimension(self) -> int:
        """Returns configured/cached embedding dimension WITHOUT triggering heavy model initialization."""
        return int(self._dimension or self._settings.EMBEDDING_DIMENSION or 384)

    @property
    def dimension(self) -> int:
        if self._dimension is None:
            self._load_model()
        return self._dimension or self.known_dimension

    def get_status(self) -> Dict[str, object]:
        return {
            "state": self._load_state,
            "backend": self.backend_name,
            "memory_profile": self._settings.MEMORY_PROFILE,
            "model": self.model_name,
            "dimension": self.known_dimension,
            "batch_size": max(1, int(self._settings.EMBEDDING_BATCH_SIZE)),
            "error": self._load_error,
        }

    def warmup_async(self) -> None:
        if self._load_state in {"loading", "ready"}:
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

    def _load_onnx_model(self) -> None:
        from huggingface_hub import hf_hub_download
        import onnxruntime as ort
        from tokenizers import Tokenizer

        repo = self._settings.ONNX_EMBEDDING_REPO
        onnx_file = self._settings.ONNX_EMBEDDING_FILE
        logger.info("Loading lightweight ONNX embedding model: %s (%s)", repo, onnx_file)

        model_path = hf_hub_download(repo_id=repo, filename=onnx_file)
        tok_path = hf_hub_download(repo_id=repo, filename="tokenizer.json")

        tok = Tokenizer.from_file(tok_path)
        tok.enable_truncation(max_length=512)
        tok.enable_padding(length=None)

        threads = max(1, int(self._settings.EMBEDDING_CPU_THREADS or 1))
        opts = ort.SessionOptions()
        opts.intra_op_num_threads = threads
        opts.inter_op_num_threads = 1
        opts.enable_cpu_mem_arena = False
        opts.enable_mem_pattern = True
        opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL

        sess = ort.InferenceSession(model_path, sess_options=opts, providers=["CPUExecutionProvider"])
        self._onnx_tokenizer = tok
        self._onnx_session = sess
        self._onnx_input_names = [i.name for i in sess.get_inputs()]

        out_shape = sess.get_outputs()[0].shape if sess.get_outputs() else None
        dim = self._settings.EMBEDDING_DIMENSION or 384
        if out_shape and isinstance(out_shape[-1], int) and out_shape[-1] > 0:
            dim = int(out_shape[-1])
        self._dimension = dim
        self._load_state = "ready"
        logger.info("ONNX embedding model loaded (dim=%s, threads=%s)", self._dimension, threads)

    def _load_sentence_transformers_model(self) -> None:
        threads = int(self._settings.EMBEDDING_CPU_THREADS or 0)
        if threads > 0:
            try:
                import torch

                torch.set_num_threads(threads)
            except Exception:
                pass

        from sentence_transformers import SentenceTransformer

        logger.info("Loading SentenceTransformer embedding model: %s", self._settings.EMBEDDING_MODEL)
        self._model = SentenceTransformer(self._settings.EMBEDDING_MODEL, device="cpu")
        dim_fn = getattr(self._model, "get_embedding_dimension", None) or getattr(
            self._model, "get_sentence_embedding_dimension", None
        )
        self._dimension = int(dim_fn()) if dim_fn else (self._settings.EMBEDDING_DIMENSION or 384)
        self._load_state = "ready"
        logger.info("SentenceTransformer model loaded (dim=%s)", self._dimension)

    def _load_model(self):
        if self.backend_name == "onnx":
            if self._onnx_session is None:
                with self._lock:
                    if self._onnx_session is None:
                        self._load_state = "loading"
                        self._load_error = None
                        try:
                            self._load_onnx_model()
                        except Exception as exc:
                            self._load_state = "error"
                            self._load_error = str(exc)
                            raise
            return self._onnx_session

        if self._model is None:
            with self._lock:
                if self._model is None:
                    self._load_state = "loading"
                    self._load_error = None
                    try:
                        self._load_sentence_transformers_model()
                    except Exception as exc:
                        self._load_state = "error"
                        self._load_error = str(exc)
                        raise
        return self._model

    def _encode_onnx_batch(self, texts: List[str]) -> np.ndarray:
        self._load_model()
        encoded = self._onnx_tokenizer.encode_batch(texts)
        input_ids = np.array([e.ids for e in encoded], dtype=np.int64)
        attention_mask = np.array([e.attention_mask for e in encoded], dtype=np.int64)
        feed = {}
        if "input_ids" in self._onnx_input_names:
            feed["input_ids"] = input_ids
        if "attention_mask" in self._onnx_input_names:
            feed["attention_mask"] = attention_mask
        if "token_type_ids" in self._onnx_input_names:
            feed["token_type_ids"] = np.zeros_like(input_ids, dtype=np.int64)

        outputs = self._onnx_session.run(None, feed)[0]
        # BGE models use CLS pooling on token 0
        cls = outputs[:, 0, :] if outputs.ndim == 3 else outputs
        arr = np.asarray(cls, dtype=np.float32)
        norms = np.linalg.norm(arr, axis=1, keepdims=True)
        return (arr / np.clip(norms, 1e-12, None)).astype(np.float32)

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
            return np.zeros((0, self.known_dimension), dtype=np.float32)

        self._load_model()
        bs = max(1, int(batch_size or self._settings.EMBEDDING_BATCH_SIZE or 4))
        formatted = [self._format_passage(t) for t in texts]
        total = len(formatted)
        expected_dim = self.known_dimension
        chunks_out: List[np.ndarray] = []

        for start in range(0, total, bs):
            sub = formatted[start : start + bs]
            if self.backend_name == "onnx":
                arr = self._encode_onnx_batch(sub)
            else:
                vecs = self._model.encode(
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

        if self._settings.LOW_MEMORY_MODE:
            gc.collect()
        return np.vstack(chunks_out).astype(np.float32)

    @lru_cache(maxsize=512)
    def _embed_query_cached(self, query: str) -> tuple:
        self._load_model()
        formatted = self._format_query(query)
        if self.backend_name == "onnx":
            vec = self._encode_onnx_batch([formatted])[0]
        else:
            vec = self._model.encode([formatted], normalize_embeddings=True, show_progress_bar=False)[0]
        return tuple(float(x) for x in vec)

    def embed_query(self, query: str) -> np.ndarray:
        cleaned = (query or "").strip()
        if not cleaned:
            return np.zeros((self.known_dimension,), dtype=np.float32)
        return np.asarray(self._embed_query_cached(cleaned), dtype=np.float32)

    def rerank(self, query: str, texts: List[str]) -> Optional[List[float]]:
        if self._settings.LOW_MEMORY_MODE or not self._settings.RERANKER_ENABLED or not texts:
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
