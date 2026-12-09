from abc import ABC, abstractmethod
from dataclasses import dataclass
from functools import lru_cache
import json
import logging
import os
from pathlib import Path
import threading
from typing import Any, Dict, List, Optional
import uuid
import numpy as np

from app.core.config import get_settings

logger = logging.getLogger(__name__)


@dataclass
class VectorSearchHit:
    chunk_id: str
    document_id: str
    score: float
    content: str
    metadata: Dict[str, Any]


class BaseVectorStore(ABC):
    """Common retrieval interface for both FAISS and ChromaDB vector engines."""

    @abstractmethod
    def add_chunks(
        self,
        user_id: str,
        document_id: str,
        chunk_ids: List[str],
        texts: List[str],
        embeddings: np.ndarray,
        metadatas: List[Dict[str, Any]],
    ) -> None:
        pass

    @abstractmethod
    def search(
        self,
        user_id: str,
        query_embedding: np.ndarray,
        top_k: int = 8,
        document_ids: Optional[List[str]] = None,
    ) -> List[VectorSearchHit]:
        pass

    @abstractmethod
    def delete_document(self, user_id: str, document_id: str) -> None:
        pass


class FAISSVectorStore(BaseVectorStore):
    """Per-user persistent FAISS cosine-similarity index using normalized inner product."""

    def __init__(self, base_dir: str, dimension: int) -> None:
        self._base_dir = Path(base_dir)
        self._base_dir.mkdir(parents=True, exist_ok=True)
        self._dimension = dimension
        self._lock = threading.Lock()

    def _user_paths(self, user_id: str):
        safe_uid = "".join(c for c in user_id if c.isalnum() or c in "-_")
        return (
            self._base_dir / f"{safe_uid}.index",
            self._base_dir / f"{safe_uid}.meta.json",
        )

    def _load_user_index(self, user_id: str):
        import faiss

        idx_path, meta_path = self._user_paths(user_id)
        if idx_path.exists() and meta_path.exists():
            try:
                index = faiss.read_index(str(idx_path))
                if index.d != self._dimension:
                    logger.warning("FAISS dimension mismatch for user %s; rebuilding empty index", user_id)
                    idx_path.unlink(missing_ok=True)
                    meta_path.unlink(missing_ok=True)
                    return faiss.IndexFlatIP(self._dimension), []
                records = json.loads(meta_path.read_text(encoding="utf-8"))
                if not isinstance(records, list) or len(records) != index.ntotal:
                    raise ValueError(
                        f"FAISS metadata/index mismatch (records={len(records) if isinstance(records, list) else type(records).__name__}, ntotal={index.ntotal})"
                    )
                return index, records
            except Exception as exc:
                logger.warning(
                    "Corrupted FAISS index or metadata for user %s (%s); resetting index cleanly",
                    user_id,
                    exc,
                )
                idx_path.unlink(missing_ok=True)
                meta_path.unlink(missing_ok=True)
        elif idx_path.exists() or meta_path.exists():
            idx_path.unlink(missing_ok=True)
            meta_path.unlink(missing_ok=True)
        return faiss.IndexFlatIP(self._dimension), []

    def _save_user_index(self, user_id: str, index, records: List[Dict[str, Any]]) -> None:
        import faiss

        idx_path, meta_path = self._user_paths(user_id)
        suffix = uuid.uuid4().hex[:8]
        idx_tmp = self._base_dir / f".{idx_path.name}.{suffix}.tmp"
        meta_tmp = self._base_dir / f".{meta_path.name}.{suffix}.tmp"
        try:
            faiss.write_index(index, str(idx_tmp))
            meta_tmp.write_text(json.dumps(records), encoding="utf-8")
            os.replace(idx_tmp, idx_path)
            os.replace(meta_tmp, meta_path)
        finally:
            idx_tmp.unlink(missing_ok=True)
            meta_tmp.unlink(missing_ok=True)

    def add_chunks(
        self,
        user_id: str,
        document_id: str,
        chunk_ids: List[str],
        texts: List[str],
        embeddings: np.ndarray,
        metadatas: List[Dict[str, Any]],
    ) -> None:
        if not chunk_ids or len(embeddings) == 0:
            return
        with self._lock:
            index, records = self._load_user_index(user_id)
            # Remove any existing entries for same document_id before adding
            existing_keep = [i for i, r in enumerate(records) if r.get("document_id") != document_id]
            if len(existing_keep) != len(records):
                self._rebuild_filtered(user_id, index, records, existing_keep)
                index, records = self._load_user_index(user_id)

            vecs = np.asarray(embeddings, dtype=np.float32)
            if vecs.ndim == 1:
                vecs = vecs.reshape(1, -1)
            index.add(vecs)
            for cid, text, meta in zip(chunk_ids, texts, metadatas):
                records.append(
                    {
                        "chunk_id": cid,
                        "document_id": document_id,
                        "content": text,
                        "metadata": meta,
                    }
                )
            self._save_user_index(user_id, index, records)

    def _rebuild_filtered(self, user_id: str, old_index, old_records: List[Dict[str, Any]], keep_indices: List[int]):
        import faiss

        new_index = faiss.IndexFlatIP(self._dimension)
        new_records: List[Dict[str, Any]] = []
        valid_keep = [i for i in keep_indices if 0 <= i < old_index.ntotal and 0 <= i < len(old_records)]
        if valid_keep and old_index.ntotal > 0:
            vecs = np.vstack([old_index.reconstruct(i) for i in valid_keep]).astype(np.float32)
            new_index.add(vecs)
            new_records = [old_records[i] for i in valid_keep]
        self._save_user_index(user_id, new_index, new_records)

    def search(
        self,
        user_id: str,
        query_embedding: np.ndarray,
        top_k: int = 8,
        document_ids: Optional[List[str]] = None,
    ) -> List[VectorSearchHit]:
        with self._lock:
            index, records = self._load_user_index(user_id)
            if index.ntotal == 0 or not records:
                return []
            q = np.asarray(query_embedding, dtype=np.float32).reshape(1, -1)
            fetch_k = min(index.ntotal, max(top_k * 4, top_k + 20))
            scores, indices = index.search(q, fetch_k)
            doc_filter = set(document_ids) if document_ids else None
            hits: List[VectorSearchHit] = []
            for score, idx in zip(scores[0], indices[0]):
                if idx < 0 or idx >= len(records):
                    continue
                rec = records[idx]
                if doc_filter and rec["document_id"] not in doc_filter:
                    continue
                hits.append(
                    VectorSearchHit(
                        chunk_id=rec["chunk_id"],
                        document_id=rec["document_id"],
                        score=float(score),
                        content=rec["content"],
                        metadata=rec["metadata"],
                    )
                )
                if len(hits) >= top_k:
                    break
            return hits

    def delete_document(self, user_id: str, document_id: str) -> None:
        idx_path, meta_path = self._user_paths(user_id)
        if not idx_path.exists() and not meta_path.exists():
            return
        with self._lock:
            index, records = self._load_user_index(user_id)
            if not records:
                return
            keep = [i for i, r in enumerate(records) if r.get("document_id") != document_id]
            if len(keep) != len(records):
                self._rebuild_filtered(user_id, index, records, keep)


class ChromaVectorStore(BaseVectorStore):
    """Persistent ChromaDB collection with strict user_id & document_id metadata filtering."""

    def __init__(self, base_dir: str) -> None:
        import chromadb
        from chromadb.config import Settings as ChromaSettings

        Path(base_dir).mkdir(parents=True, exist_ok=True)
        self._client = chromadb.PersistentClient(
            path=str(base_dir),
            settings=ChromaSettings(anonymized_telemetry=False),
        )
        self._collection = self._client.get_or_create_collection(
            name="workshopnotes_chunks",
            metadata={"hnsw:space": "cosine"},
        )
        self._lock = threading.Lock()

    def add_chunks(
        self,
        user_id: str,
        document_id: str,
        chunk_ids: List[str],
        texts: List[str],
        embeddings: np.ndarray,
        metadatas: List[Dict[str, Any]],
    ) -> None:
        if not chunk_ids or len(embeddings) == 0:
            return
        with self._lock:
            # Remove prior chunks for this document if re-indexing
            try:
                self._collection.delete(where={"$and": [{"user_id": user_id}, {"document_id": document_id}]})
            except Exception:
                pass

            clean_metas = []
            for m in metadatas:
                clean_metas.append(
                    {
                        "user_id": str(user_id),
                        "document_id": str(document_id),
                        "page_number": int(m.get("page_number", 1)),
                        "section_title": str(m.get("section_title", "Main Content"))[:200],
                        "document_title": str(m.get("document_title", "Document"))[:200],
                        "chunk_type": str(m.get("chunk_type", "child")),
                        "subject": str(m.get("subject", "General"))[:100],
                    }
                )
            self._collection.upsert(
                ids=chunk_ids,
                documents=texts,
                embeddings=embeddings.tolist(),
                metadatas=clean_metas,
            )

    def search(
        self,
        user_id: str,
        query_embedding: np.ndarray,
        top_k: int = 8,
        document_ids: Optional[List[str]] = None,
    ) -> List[VectorSearchHit]:
        with self._lock:
            if self._collection.count() == 0:
                return []
            where_clause: Dict[str, Any] = {"user_id": user_id}
            if document_ids:
                where_clause = {
                    "$and": [
                        {"user_id": user_id},
                        {"document_id": {"$in": list(document_ids)}},
                    ]
                }
            res = self._collection.query(
                query_embeddings=[query_embedding.tolist()],
                n_results=top_k,
                where=where_clause,
                include=["documents", "metadatas", "distances"],
            )
            ids = (res.get("ids") or [[]])[0]
            docs = (res.get("documents") or [[]])[0]
            metas = (res.get("metadatas") or [[]])[0]
            dists = (res.get("distances") or [[]])[0]

            hits: List[VectorSearchHit] = []
            for cid, doc_txt, meta, dist in zip(ids, docs, metas, dists):
                # cosine distance -> similarity in [0, 1]
                sim = max(0.0, 1.0 - float(dist))
                hits.append(
                    VectorSearchHit(
                        chunk_id=cid,
                        document_id=str(meta.get("document_id", "")),
                        score=sim,
                        content=doc_txt or "",
                        metadata=meta or {},
                    )
                )
            return hits

    def delete_document(self, user_id: str, document_id: str) -> None:
        with self._lock:
            try:
                self._collection.delete(
                    where={"$and": [{"user_id": user_id}, {"document_id": document_id}]}
                )
            except Exception as exc:
                logger.warning("Chroma delete warning for doc %s: %s", document_id, exc)


class UnifiedVectorEngine:
    """
    Coordinates FAISS (fast local cosine similarity) and optional ChromaDB (persistent metadata filtering)
    through the shared BaseVectorStore interface while computing embeddings only once.
    """

    def __init__(self, dimension: int = 384, chroma_enabled: Optional[bool] = None) -> None:
        settings = get_settings()
        use_chroma = settings.CHROMA_ENABLED if chroma_enabled is None else chroma_enabled
        self.faiss = FAISSVectorStore(settings.FAISS_DIR, dimension=dimension)
        self.chroma = ChromaVectorStore(settings.CHROMA_DIR) if use_chroma else None

    def index_chunks(
        self,
        user_id: str,
        document_id: str,
        chunk_ids: List[str],
        texts: List[str],
        embeddings: np.ndarray,
        metadatas: List[Dict[str, Any]],
    ) -> None:
        self.faiss.add_chunks(user_id, document_id, chunk_ids, texts, embeddings, metadatas)
        if self.chroma is not None:
            self.chroma.add_chunks(user_id, document_id, chunk_ids, texts, embeddings, metadatas)

    def search(
        self,
        user_id: str,
        query_embedding: np.ndarray,
        top_k: int = 8,
        document_ids: Optional[List[str]] = None,
        engine: str = "hybrid",
    ) -> List[VectorSearchHit]:
        if engine == "faiss" or self.chroma is None:
            return self.faiss.search(user_id, query_embedding, top_k, document_ids)
        if engine == "chroma":
            return self.chroma.search(user_id, query_embedding, top_k, document_ids)

        chroma_hits = self.chroma.search(user_id, query_embedding, top_k, document_ids)
        faiss_hits = self.faiss.search(user_id, query_embedding, top_k, document_ids)
        merged: Dict[str, VectorSearchHit] = {}
        for hit in chroma_hits + faiss_hits:
            prev = merged.get(hit.chunk_id)
            if prev is None or hit.score > prev.score:
                merged[hit.chunk_id] = hit
        return sorted(merged.values(), key=lambda h: h.score, reverse=True)[:top_k]

    def delete_document(self, user_id: str, document_id: str) -> None:
        self.faiss.delete_document(user_id, document_id)
        if self.chroma is not None:
            self.chroma.delete_document(user_id, document_id)


@lru_cache
def get_vector_engine() -> UnifiedVectorEngine:
    from app.rag.embeddings import get_embedding_service

    # Use configured/known dimension so vector index setup/cleanup NEVER forces model loading
    dim = get_embedding_service().known_dimension
    return UnifiedVectorEngine(dimension=dim)
