from dataclasses import dataclass
import re
from typing import List, Optional
import uuid

from app.core.security import sanitize_untrusted_text
from app.rag.parser import ExtractedPage


@dataclass
class ChunkRecord:
    id: str
    chunk_index: int
    parent_chunk_id: Optional[str]
    page_number: int
    section_title: str
    chunk_type: str  # parent | child | table
    content: str
    token_count: int
    char_start: int
    char_end: int


HEADING_RE = re.compile(
    r"^(#{1,4}\s+.+|(?:\d+(?:\.\d+)*)\s+[A-Z][^\n]{2,80}|[A-Z][A-Z0-9\s:,-]{4,60})$"
)


def _detect_heading(line: str) -> Optional[str]:
    stripped = line.strip()
    if not stripped or len(stripped) > 95:
        return None
    if stripped.startswith("#"):
        return stripped.lstrip("#").strip()
    if HEADING_RE.match(stripped) and not stripped.endswith("."):
        return stripped
    return None


def _split_paragraphs_preserving_headings(text: str, default_section: str) -> List[tuple]:
    """Returns list of (section_title, paragraph_text)."""
    lines = text.splitlines()
    blocks: List[tuple] = []
    current_section = default_section or "Main Content"
    buffer: List[str] = []

    for line in lines:
        heading = _detect_heading(line)
        if heading:
            if buffer:
                para = "\n".join(buffer).strip()
                if para:
                    blocks.append((current_section, para))
                buffer = []
            current_section = heading[:220]
            buffer.append(line)
        elif not line.strip():
            if buffer:
                para = "\n".join(buffer).strip()
                if para:
                    blocks.append((current_section, para))
                buffer = []
        else:
            buffer.append(line)

    if buffer:
        para = "\n".join(buffer).strip()
        if para:
            blocks.append((current_section, para))
    return blocks


def chunk_document_pages(
    pages: List[ExtractedPage],
    chunk_size: int = 750,
    chunk_overlap: int = 120,
    parent_multiplier: int = 2,
) -> List[ChunkRecord]:
    """
    Intelligent heading-aware, table-preserving, parent-child semantic chunker.
    Sanitizes untrusted document directives during chunk creation.
    """
    chunks: List[ChunkRecord] = []
    chunk_idx = 0
    parent_size = max(chunk_size * parent_multiplier, chunk_size + 300)

    for page in pages:
        page_num = page.page_number
        default_sec = page.section_hint or f"Page {page_num}"
        sanitized_text = sanitize_untrusted_text(page.text or "")

        blocks = _split_paragraphs_preserving_headings(sanitized_text, default_sec)

        # Group into parent chunks by heading/size
        parent_groups: List[tuple] = []
        cur_sec = default_sec
        cur_paras: List[str] = []
        cur_len = 0

        for sec, para in blocks:
            if (sec != cur_sec and cur_paras and cur_len > 250) or (
                cur_len + len(para) > parent_size and cur_paras
            ):
                parent_groups.append((cur_sec, "\n\n".join(cur_paras)))
                cur_sec = sec
                cur_paras = [para]
                cur_len = len(para)
            else:
                if not cur_paras:
                    cur_sec = sec
                cur_paras.append(para)
                cur_len += len(para) + 2

        if cur_paras:
            parent_groups.append((cur_sec, "\n\n".join(cur_paras)))

        char_cursor = 0
        for sec, parent_text in parent_groups:
            parent_id = str(uuid.uuid4())
            p_start = char_cursor
            p_end = p_start + len(parent_text)
            chunks.append(
                ChunkRecord(
                    id=parent_id,
                    chunk_index=chunk_idx,
                    parent_chunk_id=None,
                    page_number=page_num,
                    section_title=sec[:220],
                    chunk_type="parent",
                    content=parent_text,
                    token_count=max(1, len(parent_text.split())),
                    char_start=p_start,
                    char_end=p_end,
                )
            )
            chunk_idx += 1

            # Create overlapping child chunks inside parent window
            if len(parent_text) <= chunk_size:
                chunks.append(
                    ChunkRecord(
                        id=str(uuid.uuid4()),
                        chunk_index=chunk_idx,
                        parent_chunk_id=parent_id,
                        page_number=page_num,
                        section_title=sec[:220],
                        chunk_type="child",
                        content=parent_text,
                        token_count=max(1, len(parent_text.split())),
                        char_start=p_start,
                        char_end=p_end,
                    )
                )
                chunk_idx += 1
            else:
                step = max(120, chunk_size - chunk_overlap)
                pos = 0
                while pos < len(parent_text):
                    end = min(len(parent_text), pos + chunk_size)
                    # Try to snap to sentence/newline boundary if not at end
                    if end < len(parent_text):
                        boundary = max(
                            parent_text.rfind("\n", pos + step // 2, end),
                            parent_text.rfind(". ", pos + step // 2, end),
                        )
                        if boundary > pos + 80:
                            end = boundary + 1
                    slice_text = parent_text[pos:end].strip()
                    if slice_text:
                        chunks.append(
                            ChunkRecord(
                                id=str(uuid.uuid4()),
                                chunk_index=chunk_idx,
                                parent_chunk_id=parent_id,
                                page_number=page_num,
                                section_title=sec[:220],
                                chunk_type="child",
                                content=slice_text,
                                token_count=max(1, len(slice_text.split())),
                                char_start=p_start + pos,
                                char_end=p_start + end,
                            )
                        )
                        chunk_idx += 1
                    if end >= len(parent_text):
                        break
                    pos += step

            char_cursor = p_end + 2

        # Preserve extracted tables intact as dedicated table chunks
        for t_idx, table_md in enumerate(page.tables or [], start=1):
            clean_table = sanitize_untrusted_text(table_md)
            if not clean_table.strip():
                continue
            chunks.append(
                ChunkRecord(
                    id=str(uuid.uuid4()),
                    chunk_index=chunk_idx,
                    parent_chunk_id=None,
                    page_number=page_num,
                    section_title=f"{default_sec} (Table {t_idx})"[:220],
                    chunk_type="table",
                    content=clean_table,
                    token_count=max(1, len(clean_table.split())),
                    char_start=0,
                    char_end=len(clean_table),
                )
            )
            chunk_idx += 1

    return chunks
