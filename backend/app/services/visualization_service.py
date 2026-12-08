import logging
from typing import Any, Dict, List, Optional
from sqlalchemy.orm import Session

from app.db.models import Document, DocumentChunk, User
from app.rag.retriever import hybrid_retrieve
from app.services.groq_client import get_groq_service

logger = logging.getLogger(__name__)

VISUALIZATION_TYPES = {
    "flowchart",
    "mind_map",
    "concept_map",
    "architecture",
    "timeline",
    "comparison",
    "binary_tree",
    "graph_traversal",
    "stack_queue",
    "neural_network",
    "solar_system",
    "geometric_model",
}


def generate_structured_visualization(
    db: Session,
    user: User,
    viz_type: str,
    topic: str,
    document_ids: Optional[List[str]] = None,
) -> Dict[str, Any]:
    """
    Produces validated structured JSON for 2D SVG/Canvas diagrams and interactive 3D models.
    Never returns executable JavaScript. Explicitly marks illustrative vs accurate models.
    """
    v_type = viz_type if viz_type in VISUALIZATION_TYPES else "mind_map"
    clean_topic = (topic or "Workshop Knowledge Structure").strip()

    evidence = hybrid_retrieve(db, user.id, query=clean_topic, top_k=6, document_ids=document_ids or None)
    if not evidence:
        chunks = (
            db.query(DocumentChunk)
            .filter(
                DocumentChunk.user_id == user.id,
                DocumentChunk.document_id.in_(document_ids) if document_ids else True,
                DocumentChunk.chunk_type == "child",
            )
            .limit(5)
            .all()
        )
        docs = {d.id: d.title for d in db.query(Document).filter(Document.user_id == user.id).all()}
        context_text = "\n".join(f"[{docs.get(c.document_id, 'Doc')} p.{c.page_number}] {c.content[:350]}" for c in chunks)
    else:
        context_text = "\n".join(f"[{e.document_title} p.{e.page_number}] {e.snippet[:350]}" for e in evidence)

    is_3d = v_type in {"binary_tree", "graph_traversal", "stack_queue", "neural_network", "solar_system", "geometric_model"}
    accuracy_note = (
        "Algorithmic structural model (deterministic step-by-step traversal)"
        if v_type in {"binary_tree", "graph_traversal", "stack_queue"}
        else "Illustrative conceptual visualization (not a physical/astrophysical scale simulation)"
    )

    groq = get_groq_service()
    if groq.is_configured and context_text.strip():
        try:
            prompt = (
                f"Generate a validated structured visualization of type '{v_type}' for topic '{clean_topic}' "
                "using the provided workshop notes.\n"
                "Return strict JSON with keys:\n"
                '  "title": str,\n'
                '  "summary": str,\n'
                '  "nodes": [{"id": str, "label": str, "group": str, "detail": str}],\n'
                '  "edges": [{"from": str, "to": str, "label": str}],\n'
                '  "steps": [{"step": int, "title": str, "detail": str, "highlight_node": str}],\n'
                '  "comparison_rows": [{"aspect": str, "item_a": str, "item_b": str}]\n'
                f"NOTES:\n{context_text[:3500]}"
            )
            data, model_used = groq.generate_json(
                messages=[
                    {"role": "system", "content": "You are a Visual Learning Architect. Return strict valid JSON only."},
                    {"role": "user", "content": prompt},
                ],
                prefer_fast=True,
                max_tokens=1600,
            )
            if data.get("nodes"):
                return {
                    "viz_type": v_type,
                    "is_3d": is_3d,
                    "accuracy_badge": accuracy_note,
                    "model_used": model_used,
                    "title": str(data.get("title") or clean_topic),
                    "summary": str(data.get("summary") or f"Visual breakdown of {clean_topic}."),
                    "nodes": data.get("nodes", [])[:18],
                    "edges": data.get("edges", [])[:24],
                    "steps": data.get("steps", [])[:10],
                    "comparison_rows": data.get("comparison_rows", [])[:8],
                    "sources": [
                        {"document_title": e.document_title, "page_number": e.page_number}
                        for e in evidence[:4]
                    ],
                }
        except Exception as exc:
            logger.warning("Groq visualization generation fallback: %s", exc)

    # Deterministic structured presets backed by document sections when available
    return _deterministic_viz_preset(v_type, clean_topic, is_3d, accuracy_note, evidence)


def _deterministic_viz_preset(
    v_type: str,
    topic: str,
    is_3d: bool,
    accuracy_note: str,
    evidence: List[Any],
) -> Dict[str, Any]:
    sources = [{"document_title": e.document_title, "page_number": e.page_number} for e in evidence[:4]]
    if v_type == "binary_tree":
        nodes = [
            {"id": "n1", "label": "50 (Root)", "group": "root", "detail": "Initial balanced root value"},
            {"id": "n2", "label": "30 (Left)", "group": "left", "detail": "Values < 50 route left"},
            {"id": "n3", "label": "70 (Right)", "group": "right", "detail": "Values > 50 route right"},
            {"id": "n4", "label": "20", "group": "leaf", "detail": "Left leaf of 30"},
            {"id": "n5", "label": "40", "group": "leaf", "detail": "Right leaf of 30"},
            {"id": "n6", "label": "60", "group": "leaf", "detail": "Left leaf of 70"},
            {"id": "n7", "label": "80", "group": "leaf", "detail": "Right leaf of 70"},
        ]
        edges = [
            {"from": "n1", "to": "n2", "label": "< 50"},
            {"from": "n1", "to": "n3", "label": "> 50"},
            {"from": "n2", "to": "n4", "label": "< 30"},
            {"from": "n2", "to": "n5", "label": "> 30"},
            {"from": "n3", "to": "n6", "label": "< 70"},
            {"from": "n3", "to": "n7", "label": "> 70"},
        ]
        steps = [
            {"step": 1, "title": "Inspect Root (50)", "detail": "In-order & BFS start at root node 50.", "highlight_node": "n1"},
            {"step": 2, "title": "Descend Left Subtree (30)", "detail": "Traverse left child 30 before visiting leaves.", "highlight_node": "n2"},
            {"step": 3, "title": "Visit Leaf (20)", "detail": "Smallest element reached at leftmost leaf.", "highlight_node": "n4"},
            {"step": 4, "title": "Visit Right Child (40)", "detail": "Complete left subtree traversal.", "highlight_node": "n5"},
            {"step": 5, "title": "Descend Right Subtree (70)", "detail": "Process right subtree nodes 60 and 80.", "highlight_node": "n3"},
        ]
    elif v_type == "neural_network":
        nodes = [
            {"id": "i1", "label": "Input x1", "group": "input", "detail": "Feature embedding dim 1"},
            {"id": "i2", "label": "Input x2", "group": "input", "detail": "Feature embedding dim 2"},
            {"id": "i3", "label": "Input x3", "group": "input", "detail": "Feature embedding dim 3"},
            {"id": "h1", "label": "Hidden h1 (ReLU)", "group": "hidden", "detail": "Non-linear feature representation"},
            {"id": "h2", "label": "Hidden h2 (ReLU)", "group": "hidden", "detail": "Learned contextual projection"},
            {"id": "h3", "label": "Hidden h3 (ReLU)", "group": "hidden", "detail": "Latent pattern detector"},
            {"id": "o1", "label": "Output y1 (Softmax)", "group": "output", "detail": "Class probability 1"},
            {"id": "o2", "label": "Output y2 (Softmax)", "group": "output", "detail": "Class probability 2"},
        ]
        edges = [
            {"from": "i1", "to": "h1", "label": "w11"}, {"from": "i2", "to": "h1", "label": "w21"},
            {"from": "i2", "to": "h2", "label": "w22"}, {"from": "i3", "to": "h2", "label": "w32"},
            {"from": "i1", "to": "h3", "label": "w13"}, {"from": "i3", "to": "h3", "label": "w33"},
            {"from": "h1", "to": "o1", "label": "v11"}, {"from": "h2", "to": "o1", "label": "v21"},
            {"from": "h2", "to": "o2", "label": "v22"}, {"from": "h3", "to": "o2", "label": "v32"},
        ]
        steps = [
            {"step": 1, "title": "Input Encoding", "detail": "Normalized input features enter layer 1.", "highlight_node": "i1"},
            {"step": 2, "title": "Linear + Activation", "detail": "Hidden neurons compute ReLU(Wx + b).", "highlight_node": "h2"},
            {"step": 3, "title": "Output Logits", "detail": "Softmax maps final hidden state into probabilities.", "highlight_node": "o1"},
        ]
    elif v_type == "stack_queue":
        nodes = [
            {"id": "s1", "label": "Frame 1 (Base)", "group": "stack", "detail": "First pushed / bottom of stack"},
            {"id": "s2", "label": "Frame 2", "group": "stack", "detail": "Middle item"},
            {"id": "s3", "label": "Frame 3 (Top / LIFO)", "group": "stack", "detail": "Last In, First Out"},
            {"id": "q1", "label": "Queue Front (FIFO)", "group": "queue", "detail": "Dequeue happens here"},
            {"id": "q2", "label": "Queue Mid", "group": "queue", "detail": "Waiting element"},
            {"id": "q3", "label": "Queue Rear", "group": "queue", "detail": "Enqueue happens here"},
        ]
        edges = [
            {"from": "s1", "to": "s2", "label": "push"},
            {"from": "s2", "to": "s3", "label": "push"},
            {"from": "q1", "to": "q2", "label": "next"},
            {"from": "q2", "to": "q3", "label": "next"},
        ]
        steps = [
            {"step": 1, "title": "Stack Push (O(1))", "detail": "Elements stack vertically; top is popped first (LIFO).", "highlight_node": "s3"},
            {"step": 2, "title": "Queue Enqueue/Dequeue (O(1))", "detail": "Front leaves first while new items join at rear (FIFO).", "highlight_node": "q1"},
        ]
    elif v_type == "solar_system":
        nodes = [
            {"id": "sun", "label": "Sun (Star)", "group": "star", "detail": "Central gravitational anchor"},
            {"id": "mercury", "label": "Mercury", "group": "planet", "detail": "Innermost rocky planet"},
            {"id": "venus", "label": "Venus", "group": "planet", "detail": "Dense CO2 atmosphere"},
            {"id": "earth", "label": "Earth", "group": "planet", "detail": "Habitable zone planet"},
            {"id": "mars", "label": "Mars", "group": "planet", "detail": "Iron-oxide terrestrial planet"},
        ]
        edges = [
            {"from": "sun", "to": "mercury", "label": "orbit 1"},
            {"from": "sun", "to": "venus", "label": "orbit 2"},
            {"from": "sun", "to": "earth", "label": "orbit 3"},
            {"from": "sun", "to": "mars", "label": "orbit 4"},
        ]
        steps = [
            {"step": 1, "title": "Central Star", "detail": "Illustrative orbital hierarchy around the Sun.", "highlight_node": "sun"},
            {"step": 2, "title": "Terrestrial Orbits", "detail": "Inner planets orbit at varying angular speeds.", "highlight_node": "earth"},
        ]
    elif v_type == "geometric_model":
        nodes = [
            {"id": "poly", "label": "Icosahedron / Polyhedron", "group": "geometry", "detail": "3D symmetry & Euler formula V - E + F = 2"},
            {"id": "verts", "label": "Vertices (V)", "group": "part", "detail": "Corner points in 3D Euclidean space"},
            {"id": "edges", "label": "Edges (E)", "group": "part", "detail": "Line segments connecting vertices"},
            {"id": "faces", "label": "Faces (F)", "group": "part", "detail": "Planar polygonal surfaces"},
        ]
        edges = [
            {"from": "poly", "to": "verts", "label": "has"},
            {"from": "poly", "to": "edges", "label": "bounded_by"},
            {"from": "poly", "to": "faces", "label": "composed_of"},
        ]
        steps = [
            {"step": 1, "title": "Euler Characteristic", "detail": "For convex polyhedra, V - E + F = 2.", "highlight_node": "poly"},
        ]
    else:
        # Derive nodes & edges directly from retrieved evidence sections!
        nodes = [{"id": "root", "label": topic[:48], "group": "core", "detail": "Primary workshop focus"}]
        edges = []
        steps = []
        seen_labels = {topic.lower()}
        for idx, ev in enumerate(evidence[:6], start=1):
            lbl = ev.section_title[:48]
            if lbl.lower() in seen_labels:
                lbl = f"{lbl} (p.{ev.page_number})"
            seen_labels.add(lbl.lower())
            nid = f"c{idx}"
            nodes.append({"id": nid, "label": lbl, "group": ev.document_title[:24], "detail": ev.snippet[:220]})
            edges.append({"from": "root" if idx == 1 or v_type != "flowchart" else f"c{idx-1}", "to": nid, "label": f"p.{ev.page_number}"})
            steps.append({"step": idx, "title": lbl, "detail": ev.snippet[:160], "highlight_node": nid})
        if len(nodes) == 1:
            for idx, lbl in enumerate(["Core Definition", "Key Mechanism", "Practical Application", "Exam Pitfalls"], start=1):
                nid = f"d{idx}"
                nodes.append({"id": nid, "label": lbl, "group": "concept", "detail": f"{lbl} for {topic}"})
                edges.append({"from": "root", "to": nid, "label": "includes"})
                steps.append({"step": idx, "title": lbl, "detail": f"Explore {lbl} in your uploaded notes.", "highlight_node": nid})

    comparison_rows = [
        {"aspect": "Primary Purpose", "item_a": nodes[1]["label"] if len(nodes) > 1 else topic, "item_b": nodes[2]["label"] if len(nodes) > 2 else "Alternative Approach"},
        {"aspect": "Evidence Source", "item_a": sources[0]["document_title"] if sources else "Uploaded Notes", "item_b": sources[1]["document_title"] if len(sources) > 1 else "Uploaded Notes"},
    ]
    return {
        "viz_type": v_type,
        "is_3d": is_3d,
        "accuracy_badge": accuracy_note,
        "model_used": "structured-preset",
        "title": f"{v_type.replace('_', ' ').title()}: {topic}",
        "summary": f"Interactive structured visualization for '{topic}'.",
        "nodes": nodes,
        "edges": edges,
        "steps": steps,
        "comparison_rows": comparison_rows,
        "sources": sources,
    }
