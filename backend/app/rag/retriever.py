from dataclasses import dataclass
import logging
import re
from typing import Dict, List, Optional
from rank_bm25 import BM25Okapi
from sqlalchemy.orm import Session

from app.db.models import Document, DocumentChunk
from app.rag.embeddings import get_embedding_service
from app.rag.vector_store import get_vector_engine

logger = logging.getLogger(__name__)


@dataclass
class RetrievedEvidence:
    chunk_id: str
    document_id: str
    document_title: str
    page_number: int
    section_title: str
    snippet: str
    parent_context: str
    score: float
    retrieval_sources: List[str]


def _tokenize(text: str) -> List[str]:
    return re.findall(r"[a-z0-9]+", (text or "").lower())


def expand_queries_deterministic(query: str) -> List[str]:
    """Generates clean query variants without external API latency; augmented by LLM when requested."""
    cleaned = query.strip()
    variants = [cleaned]
    words = [w for w in re.findall(r"[A-Za-z0-9_-]{3,}", cleaned) if w.lower() not in {
        "what", "where", "when", "which", "explain", "describe", "how", "does", "the", "and", "for", "with", "about"
    }]
    if len(words) >= 2:
        variants.append(" ".join(words))
    return list(dict.fromkeys(variants))


def hybrid_retrieve(
    db: Session,
    user_id: str,
    query: str,
    top_k: int = 6,
    document_ids: Optional[List[str]] = None,
    extra_queries: Optional[List[str]] = None,
    min_score_threshold: float = 0.008,
) -> List[RetrievedEvidence]:
    """
    Hybrid Retrieval combining:
    1. Multi-query semantic vector search (FAISS + ChromaDB common interface)
    2. BM25 lexical keyword search over user's owned document chunks
    3. Reciprocal Rank Fusion (RRF)
    4. Optional Cross-Encoder reranking
    5. Parent-child context enrichment
    """
    if not query or not query.strip():
        return []

    # Strictly enforce user ownership at DB level
    doc_q = db.query(Document).filter(Document.user_id == user_id, Document.status == "ready")
    if document_ids:
        doc_q = doc_q.filter(Document.id.in_(document_ids))
    user_docs = doc_q.all()
    if not user_docs:
        return []

    doc_title_map = {d.id: d.title for d in user_docs}
    eligible_doc_ids = list(doc_title_map.keys())

    chunk_rows = (
        db.query(DocumentChunk)
        .filter(
            DocumentChunk.user_id == user_id,
            DocumentChunk.document_id.in_(eligible_doc_ids),
            DocumentChunk.chunk_type.in_(["child", "table"]),
        )
        .all()
    )
    if not chunk_rows:
        return []

    chunk_map: Dict[str, DocumentChunk] = {c.id: c for c in chunk_rows}
    parent_ids = {c.parent_chunk_id for c in chunk_rows if c.parent_chunk_id}
    parent_map: Dict[str, str] = {}
    if parent_ids:
        parents = (
            db.query(DocumentChunk)
            .filter(DocumentChunk.id.in_(list(parent_ids)), DocumentChunk.user_id == user_id)
            .all()
        )
        parent_map = {p.id: p.content for p in parents}

    queries = expand_queries_deterministic(query)
    if extra_queries:
        for q in extra_queries:
            if q and q.strip() and q.strip() not in queries:
                queries.append(q.strip())
    queries = queries[:3]

    embedder = get_embedding_service()
    vector_engine = get_vector_engine()

    rrf_k = 60.0
    rrf_scores: Dict[str, float] = {}
    sources_map: Dict[str, set] = {}

    # 1. Dense semantic search across query variants
    for q_idx, q_text in enumerate(queries):
        q_vec = embedder.embed_query(q_text)
        hits = vector_engine.search(
            user_id=user_id,
            query_embedding=q_vec,
            top_k=max(10, top_k * 2),
            document_ids=eligible_doc_ids,
            engine="hybrid",
        )
        weight = 1.0 if q_idx == 0 else 0.7
        for rank, hit in enumerate(hits, start=1):
            if hit.chunk_id not in chunk_map:
                continue
            rrf_scores[hit.chunk_id] = rrf_scores.get(hit.chunk_id, 0.0) + weight * (1.0 / (rrf_k + rank))
            sources_map.setdefault(hit.chunk_id, set()).add("vector")

    # 2. BM25 keyword search
    corpus_tokens = [_tokenize(c.content + " " + c.section_title) for c in chunk_rows]
    bm25 = BM25Okapi(corpus_tokens)
    q_tokens = _tokenize(" ".join(queries))
    if q_tokens:
        bm25_scores = bm25.get_scores(q_tokens)
        ranked_bm25 = sorted(
            [(chunk_rows[i].id, float(bm25_scores[i])) for i in range(len(chunk_rows)) if bm25_scores[i] > 0],
            key=lambda x: x[1],
            reverse=True,
        )[: max(10, top_k * 2)]
        for rank, (cid, _) in enumerate(ranked_bm25, start=1):
            rrf_scores[cid] = rrf_scores.get(cid, 0.0) + (1.0 / (rrf_k + rank))
            sources_map.setdefault(cid, set()).add("bm25")

    if not rrf_scores:
        return []

    ranked_ids = [cid for cid, sc in sorted(rrf_scores.items(), key=lambda x: x[1], reverse=True) if sc >= min_score_threshold]
    candidates = ranked_ids[: max(top_k * 2, 10)]

    # 3. Optional cross-encoder reranking
    rerank_scores = embedder.rerank(query, [chunk_map[cid].content for cid in candidates])
    if rerank_scores is not None:
        paired = sorted(zip(candidates, rerank_scores), key=lambda x: x[1], reverse=True)
        final_ids = [(cid, float(sc)) for cid, sc in paired[:top_k]]
    else:
        final_ids = [(cid, rrf_scores[cid]) for cid in candidates[:top_k]]

    results: List[RetrievedEvidence] = []
    for cid, sc in final_ids:
        chunk = chunk_map[cid]
        parent_ctx = parent_map.get(chunk.parent_chunk_id or "", chunk.content)
        results.append(
            RetrievedEvidence(
                chunk_id=chunk.id,
                document_id=chunk.document_id,
                document_title=doc_title_map.get(chunk.document_id, "Workshop Document"),
                page_number=chunk.page_number,
                section_title=chunk.section_title,
                snippet=chunk.content,
                parent_context=parent_ctx,
                score=round(sc, 4),
                retrieval_sources=sorted(sources_map.get(cid, {"hybrid"})),
            )
        )
    return results
