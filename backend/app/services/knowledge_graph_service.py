import json
import logging
import re
from typing import Dict, List, Set, Tuple
from sqlalchemy.orm import Session

from app.db.models import Document, KnowledgeGraphEdge, KnowledgeGraphNode, LearningTopic
from app.rag.chunker import ChunkRecord
from app.services.groq_client import get_groq_service

logger = logging.getLogger(__name__)

STOPWORDS = {
    "the", "and", "for", "with", "that", "this", "from", "into", "using", "based", "when",
    "where", "which", "while", "these", "those", "their", "there", "about", "after", "before",
    "between", "under", "over", "main", "content", "page", "section", "table", "slide", "notes",
    "introduction", "summary", "conclusion", "overview", "example", "examples", "workshop",
}


def extract_and_store_graph_for_document(
    db: Session,
    doc: Document,
    chunks: List[ChunkRecord],
) -> None:
    """
    Knowledge Graph Agent: Extracts real concepts, topics, and relationships from document chunks.
    Uses Groq structured extraction when configured, augmented/backed by heading & co-occurrence extraction.
    """
    # Clear existing graph entries for this document before storing fresh ones
    db.query(KnowledgeGraphEdge).filter(
        KnowledgeGraphEdge.user_id == doc.user_id,
        KnowledgeGraphEdge.document_id == doc.id,
    ).delete()
    db.query(KnowledgeGraphNode).filter(
        KnowledgeGraphNode.user_id == doc.user_id,
        KnowledgeGraphNode.document_id == doc.id,
    ).delete()
    db.commit()

    # Create root document cluster node
    doc_node = KnowledgeGraphNode(
        user_id=doc.user_id,
        document_id=doc.id,
        label=doc.title[:120],
        node_type="document",
        subject=doc.subject,
        description=f"Document cluster: {doc.original_filename} ({doc.page_count} pages)",
        importance_score=2.0,
        source_page=1,
        metadata_json=json.dumps({"filename": doc.original_filename}),
    )
    db.add(doc_node)
    db.flush()

    concepts: List[Dict] = []
    edges_spec: List[Tuple[str, str, str]] = []

    sample_text = "\n\n".join(
        f"[Page {c.page_number} | {c.section_title}] {c.content[:450]}"
        for c in chunks
        if c.chunk_type in {"child", "table"}
    )[:6500]

    groq = get_groq_service()
    if groq.is_configured and sample_text.strip():
        try:
            prompt = (
                "Extract the key educational concepts/topics and their relationships from the workshop notes below.\n"
                "Return strict JSON with keys:\n"
                '  "concepts": [{"label": str, "node_type": "concept"|"topic"|"algorithm", "description": str, "importance": float (0.5-1.8), "source_page": int}],\n'
                '  "relationships": [{"source": str, "target": str, "relationship": str}]\n'
                "Keep 6 to 14 concrete concepts explicitly present in the text.\n\n"
                f"NOTES:\n{sample_text}"
            )
            data, _ = groq.generate_json(
                messages=[
                    {"role": "system", "content": "You are a Knowledge Graph Extraction Agent. Output valid JSON only."},
                    {"role": "user", "content": prompt},
                ],
                prefer_fast=True,
                max_tokens=1400,
            )
            concepts = data.get("concepts") or []
            for rel in data.get("relationships") or []:
                s = str(rel.get("source", "")).strip()
                t = str(rel.get("target", "")).strip()
                r = str(rel.get("relationship", "related_to")).strip()[:60]
                if s and t and s != t:
                    edges_spec.append((s, t, r or "related_to"))
        except Exception as exc:
            logger.warning("Groq KG extraction fallback to deterministic parser: %s", exc)
            concepts = []

    if not concepts:
        concepts, edges_spec = _deterministic_concept_extraction(chunks)

    label_to_node: Dict[str, KnowledgeGraphNode] = {}
    for c in concepts[:16]:
        label = str(c.get("label", "")).strip()[:120]
        if not label or label.lower() == doc.title.lower():
            continue
        key = label.lower()
        if key in label_to_node:
            continue
        node = KnowledgeGraphNode(
            user_id=doc.user_id,
            document_id=doc.id,
            label=label,
            node_type=str(c.get("node_type", "concept"))[:30],
            subject=doc.subject,
            description=str(c.get("description", ""))[:400],
            importance_score=float(c.get("importance", 1.0)),
            source_page=int(c.get("source_page") or 1),
            metadata_json=json.dumps({"document_title": doc.title}),
        )
        db.add(node)
        db.flush()
        label_to_node[key] = node

        # Connect concept to its parent document node
        db.add(
            KnowledgeGraphEdge(
                user_id=doc.user_id,
                document_id=doc.id,
                source_node_id=doc_node.id,
                target_node_id=node.id,
                relationship="contains",
                weight=1.0,
            )
        )

        # Ensure LearningTopic exists for analytics tracking
        existing_topic = (
            db.query(LearningTopic)
            .filter(LearningTopic.user_id == doc.user_id, LearningTopic.topic_name == label)
            .first()
        )
        if not existing_topic:
            db.add(
                LearningTopic(
                    user_id=doc.user_id,
                    document_id=doc.id,
                    topic_name=label,
                    subject=doc.subject,
                )
            )

    seen_edges: Set[Tuple[str, str]] = set()
    for src_label, tgt_label, rel in edges_spec:
        src_node = label_to_node.get(src_label.lower())
        tgt_node = label_to_node.get(tgt_label.lower())
        if src_node and tgt_node and src_node.id != tgt_node.id:
            pair = (src_node.id, tgt_node.id)
            if pair in seen_edges:
                continue
            seen_edges.add(pair)
            db.add(
                KnowledgeGraphEdge(
                    user_id=doc.user_id,
                    document_id=doc.id,
                    source_node_id=src_node.id,
                    target_node_id=tgt_node.id,
                    relationship=rel,
                    weight=0.85,
                )
            )

    db.commit()


def _deterministic_concept_extraction(chunks: List[ChunkRecord]):
    """Extracts concepts deterministically from section headings and bold/capitalized terms."""
    concepts: List[Dict] = []
    seen: Set[str] = set()
    section_sequence: List[str] = []

    for ch in chunks:
        sec = (ch.section_title or "").strip()
        sec_clean = re.sub(r"\s*\(Table \d+\)$", "", sec).strip()
        if sec_clean and not sec_clean.lower().startswith("page ") and sec_clean.lower() not in seen:
            seen.add(sec_clean.lower())
            section_sequence.append(sec_clean)
            concepts.append(
                {
                    "label": sec_clean[:100],
                    "node_type": "topic",
                    "description": ch.content[:240].replace("\n", " "),
                    "importance": 1.3,
                    "source_page": ch.page_number,
                }
            )

        # Also pull capitalized multi-word technical phrases & markdown bold terms
        bold_terms = re.findall(r"\*\*([A-Za-z0-9][A-Za-z0-9\s/-]{2,40})\*\*", ch.content)
        cap_terms = re.findall(r"\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,2})\b", ch.content)
        for term in bold_terms + cap_terms:
            t_clean = term.strip()
            t_low = t_clean.lower()
            if len(t_clean) < 4 or t_low in seen or all(w in STOPWORDS for w in t_low.split()):
                continue
            seen.add(t_low)
            concepts.append(
                {
                    "label": t_clean[:100],
                    "node_type": "concept",
                    "description": ch.content[:220].replace("\n", " "),
                    "importance": 1.0,
                    "source_page": ch.page_number,
                }
            )
            if len(concepts) >= 14:
                break
        if len(concepts) >= 14:
            break

    edges: List[Tuple[str, str, str]] = []
    for i in range(len(section_sequence) - 1):
        edges.append((section_sequence[i], section_sequence[i + 1], "leads_to"))
    if section_sequence:
        root_topic = section_sequence[0]
        for c in concepts:
            if c["label"] != root_topic and c["node_type"] == "concept":
                edges.append((root_topic, c["label"], "explains"))
    return concepts, edges
