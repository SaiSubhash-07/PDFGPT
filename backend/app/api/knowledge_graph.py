import json
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.security import check_and_increment_ai_quota, get_current_user
from app.db.database import get_db
from app.db.models import (
    Document,
    DocumentChunk,
    KnowledgeGraphEdge,
    KnowledgeGraphNode,
    LearningTopic,
    User,
)
from app.rag.chunker import ChunkRecord
from app.services.knowledge_graph_service import extract_and_store_graph_for_document
from app.services.visualization_service import generate_structured_visualization

router = APIRouter(prefix="/api", tags=["Knowledge Graph & Visual Lab"])


class VisualizationRequest(BaseModel):
    viz_type: str = Field(default="mind_map")
    topic: str = Field(..., min_length=1, max_length=250)
    document_ids: List[str] = Field(default_factory=list)


@router.get("/knowledge-graph")
def get_knowledge_graph(
    document_id: Optional[str] = Query(default=None),
    subject: Optional[str] = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    nq = db.query(KnowledgeGraphNode).filter(KnowledgeGraphNode.user_id == current_user.id)
    if document_id:
        nq = nq.filter(KnowledgeGraphNode.document_id == document_id)
    if subject:
        nq = nq.filter(KnowledgeGraphNode.subject == subject)
    nodes = nq.all()

    node_ids = {n.id for n in nodes}
    edges = []
    if node_ids:
        raw_edges = db.query(KnowledgeGraphEdge).filter(KnowledgeGraphEdge.user_id == current_user.id).all()
        edges = [e for e in raw_edges if e.source_node_id in node_ids and e.target_node_id in node_ids]

    topic_status = {
        t.topic_name.lower(): {
            "mastery_score": t.mastery_score,
            "is_weak": t.is_weak,
            "is_completed": t.is_completed,
            "attempts": t.attempts_count,
        }
        for t in db.query(LearningTopic).filter(LearningTopic.user_id == current_user.id).all()
    }
    doc_titles = {d.id: d.title for d in db.query(Document).filter(Document.user_id == current_user.id).all()}

    return {
        "nodes": [
            {
                "id": n.id,
                "document_id": n.document_id,
                "document_title": doc_titles.get(n.document_id, ""),
                "label": n.label,
                "node_type": n.node_type,
                "subject": n.subject,
                "description": n.description,
                "importance": n.importance_score,
                "source_page": n.source_page,
                "learning_status": topic_status.get(
                    n.label.lower(),
                    {"mastery_score": 0.0, "is_weak": False, "is_completed": False, "attempts": 0},
                ),
            }
            for n in nodes
        ],
        "edges": [
            {
                "id": e.id,
                "source": e.source_node_id,
                "target": e.target_node_id,
                "relationship": e.relationship,
                "weight": e.weight,
            }
            for e in edges
        ],
        "subjects": sorted({n.subject for n in nodes if n.subject}),
    }


@router.post("/knowledge-graph/rebuild/{doc_id}")
def rebuild_document_graph(
    doc_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = db.query(Document).filter(Document.id == doc_id, Document.user_id == current_user.id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")
    db_chunks = (
        db.query(DocumentChunk)
        .filter(DocumentChunk.document_id == doc.id, DocumentChunk.user_id == current_user.id)
        .order_by(DocumentChunk.chunk_index)
        .all()
    )
    chunk_records = [
        ChunkRecord(
            id=c.id,
            chunk_index=c.chunk_index,
            parent_chunk_id=c.parent_chunk_id,
            page_number=c.page_number,
            section_title=c.section_title,
            chunk_type=c.chunk_type,
            content=c.content,
            token_count=c.token_count,
            char_start=c.char_start,
            char_end=c.char_end,
        )
        for c in db_chunks
    ]
    extract_and_store_graph_for_document(db, doc, chunk_records)
    return {"rebuilt": True, "document_id": doc.id}


@router.post("/visualizations/generate")
def generate_visualization(
    payload: VisualizationRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    check_and_increment_ai_quota(db, current_user)
    return generate_structured_visualization(
        db=db,
        user=current_user,
        viz_type=payload.viz_type,
        topic=payload.topic,
        document_ids=payload.document_ids,
    )
