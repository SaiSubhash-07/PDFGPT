from dataclasses import dataclass, field
import hashlib
import logging
from pathlib import Path
import re
from typing import Any, Dict, List

import pandas as pd

logger = logging.getLogger(__name__)

SUPPORTED_EXTENSIONS = {".pdf", ".docx", ".pptx", ".txt", ".md", ".csv", ".png", ".jpg", ".jpeg", ".webp"}


@dataclass
class ExtractedPage:
    page_number: int
    text: str
    tables: List[str] = field(default_factory=list)
    section_hint: str = ""


@dataclass
class ParsedDocument:
    title: str
    file_ext: str
    mime_type: str
    file_size_bytes: int
    sha256_hash: str
    page_count: int
    word_count: int
    pages: List[ExtractedPage]
    metadata: Dict[str, Any] = field(default_factory=dict)


def compute_sha256(file_bytes: bytes) -> str:
    return hashlib.sha256(file_bytes).hexdigest()


def _table_to_markdown(rows: List[List[Any]]) -> str:
    if not rows:
        return ""
    cleaned_rows = []
    max_cols = max(len(r) for r in rows if r)
    if max_cols == 0:
        return ""
    for row in rows:
        cells = [str(c or "").replace("\n", " ").replace("|", "\\|").strip() for c in row]
        while len(cells) < max_cols:
            cells.append("")
        cleaned_rows.append(cells[:max_cols])
    header = "| " + " | ".join(cleaned_rows[0]) + " |"
    separator = "| " + " | ".join(["---"] * max_cols) + " |"
    body = ["| " + " | ".join(r) + " |" for r in cleaned_rows[1:]]
    return "\n".join([header, separator, *body])


def parse_document(file_path: Path, original_filename: str, mime_type: str) -> ParsedDocument:
    ext = Path(original_filename).suffix.lower()
    if ext not in SUPPORTED_EXTENSIONS:
        raise ValueError(f"Unsupported file type '{ext}'. Allowed: {', '.join(sorted(SUPPORTED_EXTENSIONS))}")

    raw_bytes = file_path.read_bytes()
    sha256 = compute_sha256(raw_bytes)
    size_bytes = len(raw_bytes)
    title = Path(original_filename).stem.replace("_", " ").replace("-", " ").strip() or original_filename
    pages: List[ExtractedPage] = []
    metadata: Dict[str, Any] = {"original_filename": original_filename}

    if ext == ".pdf":
        pages, pdf_meta = _parse_pdf(file_path)
        metadata.update(pdf_meta)
        if pdf_meta.get("title"):
            title = str(pdf_meta["title"]).strip() or title
    elif ext == ".docx":
        pages, docx_meta = _parse_docx(file_path)
        metadata.update(docx_meta)
    elif ext == ".pptx":
        pages, pptx_meta = _parse_pptx(file_path)
        metadata.update(pptx_meta)
    elif ext in {".txt", ".md"}:
        text = raw_bytes.decode("utf-8", errors="replace")
        pages = _split_text_into_logical_pages(text)
    elif ext == ".csv":
        pages, csv_meta = _parse_csv(file_path)
        metadata.update(csv_meta)
    elif ext in {".png", ".jpg", ".jpeg", ".webp"}:
        pages, ocr_meta = _parse_image_ocr(file_path)
        metadata.update(ocr_meta)

    if not pages:
        pages = [ExtractedPage(page_number=1, text="")]

    total_words = sum(len((p.text + " " + " ".join(p.tables)).split()) for p in pages)
    if total_words == 0:
        raise ValueError("No readable text could be extracted from this file.")

    return ParsedDocument(
        title=title[:250],
        file_ext=ext,
        mime_type=mime_type or "application/octet-stream",
        file_size_bytes=size_bytes,
        sha256_hash=sha256,
        page_count=len(pages),
        word_count=total_words,
        pages=pages,
        metadata=metadata,
    )


def _parse_pdf(file_path: Path):
    import fitz
    import pdfplumber

    pages: List[ExtractedPage] = []
    meta: Dict[str, Any] = {}

    doc = fitz.open(str(file_path))
    try:
        raw_meta = doc.metadata or {}
        if raw_meta.get("title"):
            meta["title"] = raw_meta["title"]
        if raw_meta.get("author"):
            meta["author"] = raw_meta["author"]

        tables_by_page: Dict[int, List[str]] = {}
        try:
            with pdfplumber.open(str(file_path)) as plumber:
                for idx, p_page in enumerate(plumber.pages, start=1):
                    extracted = p_page.extract_tables() or []
                    md_tables = [_table_to_markdown(t) for t in extracted if t and len(t) >= 2]
                    tables_by_page[idx] = [t for t in md_tables if t]
        except Exception as exc:
            logger.warning("pdfplumber table extraction warning: %s", exc)

        for idx, page in enumerate(doc, start=1):
            text = page.get_text("text") or ""
            text = re.sub(r"\n{3,}", "\n\n", text).strip()
            # Optional OCR fallback if page appears scanned (very little text)
            if len(text) < 25:
                ocr_text = _try_ocr_pdf_page(page)
                if ocr_text:
                    text = ocr_text
                    meta["ocr_used"] = True
            pages.append(
                ExtractedPage(
                    page_number=idx,
                    text=text,
                    tables=tables_by_page.get(idx, []),
                )
            )
    finally:
        doc.close()

    return pages, meta


def _try_ocr_pdf_page(page) -> str:
    try:
        from PIL import Image
        import pytesseract
        import io

        pix = page.get_pixmap(dpi=150)
        img = Image.open(io.BytesIO(pix.tobytes("png")))
        return pytesseract.image_to_string(img).strip()
    except Exception:
        return ""


def _parse_docx(file_path: Path):
    from docx import Document as DocxDocument

    doc = DocxDocument(str(file_path))
    meta: Dict[str, Any] = {}
    if doc.core_properties.title:
        meta["title"] = doc.core_properties.title
    if doc.core_properties.author:
        meta["author"] = doc.core_properties.author

    lines: List[str] = []
    for para in doc.paragraphs:
        txt = para.text.strip()
        if not txt:
            continue
        style_name = (para.style.name or "").lower() if para.style else ""
        if "heading 1" in style_name:
            lines.append(f"# {txt}")
        elif "heading 2" in style_name:
            lines.append(f"## {txt}")
        elif "heading" in style_name:
            lines.append(f"### {txt}")
        else:
            lines.append(txt)

    tables: List[str] = []
    for table in doc.tables:
        rows = [[cell.text.strip() for cell in row.cells] for row in table.rows]
        md = _table_to_markdown(rows)
        if md:
            tables.append(md)

    combined = "\n\n".join(lines)
    pages = _split_text_into_logical_pages(combined, chars_per_page=2800)
    if pages and tables:
        pages[0].tables.extend(tables)
    return pages, meta


def _parse_pptx(file_path: Path):
    from pptx import Presentation

    prs = Presentation(str(file_path))
    pages: List[ExtractedPage] = []
    for idx, slide in enumerate(prs.slides, start=1):
        slide_title = ""
        body_parts: List[str] = []
        tables: List[str] = []

        if slide.shapes.title and slide.shapes.title.text:
            slide_title = slide.shapes.title.text.strip()
            body_parts.append(f"## {slide_title}")

        for shape in slide.shapes:
            if shape.has_text_frame:
                txt = shape.text_frame.text.strip()
                if txt and txt != slide_title:
                    body_parts.append(txt)
            if shape.has_table:
                rows = [[cell.text.strip() for cell in row.cells] for row in shape.table.rows]
                md = _table_to_markdown(rows)
                if md:
                    tables.append(md)

        if slide.has_notes_slide and slide.notes_slide.notes_text_frame:
            notes = slide.notes_slide.notes_text_frame.text.strip()
            if notes:
                body_parts.append(f"Speaker Notes: {notes}")

        pages.append(
            ExtractedPage(
                page_number=idx,
                text="\n\n".join(body_parts),
                tables=tables,
                section_hint=slide_title or f"Slide {idx}",
            )
        )
    return pages, {"slide_count": len(pages)}


def _parse_csv(file_path: Path):
    df = pd.read_csv(file_path)
    meta = {"rows": int(len(df)), "columns": list(df.columns)}
    summary_lines = [
        f"# Dataset Overview ({len(df)} rows, {len(df.columns)} columns)",
        "Columns: " + ", ".join(str(c) for c in df.columns),
    ]
    numeric_cols = df.select_dtypes(include="number").columns.tolist()
    if numeric_cols:
        stats = df[numeric_cols].describe().round(3)
        summary_lines.append("## Summary Statistics")
        rows = [["Metric", *stats.columns.tolist()]]
        for idx_name, row in stats.iterrows():
            rows.append([str(idx_name), *[str(v) for v in row.tolist()]])
        summary_lines.append(_table_to_markdown(rows))

    pages: List[ExtractedPage] = []
    chunk_rows = 30
    for page_idx, start in enumerate(range(0, max(1, len(df)), chunk_rows), start=1):
        sub = df.iloc[start : start + chunk_rows]
        rows = [sub.columns.astype(str).tolist()] + sub.astype(str).values.tolist()
        md_table = _table_to_markdown(rows)
        text = "\n\n".join(summary_lines) if page_idx == 1 else f"Rows {start + 1} to {start + len(sub)}"
        pages.append(
            ExtractedPage(
                page_number=page_idx,
                text=text,
                tables=[md_table] if md_table else [],
                section_hint=f"CSV Rows {start + 1}-{start + len(sub)}",
            )
        )
    return pages, meta


def _parse_image_ocr(file_path: Path):
    from PIL import Image

    img = Image.open(file_path)
    meta = {"width": img.width, "height": img.height, "format": img.format}
    try:
        import pytesseract

        text = pytesseract.image_to_string(img).strip()
        meta["ocr_used"] = True
    except Exception as exc:
        raise ValueError(
            "Image OCR requires Tesseract OCR installed on the host system, or upload PDF/DOCX/MD/TXT."
        ) from exc

    if not text:
        raise ValueError("OCR found no readable text in the uploaded image.")
    return [ExtractedPage(page_number=1, text=text, section_hint="OCR Extracted Image")], meta


def _split_text_into_logical_pages(text: str, chars_per_page: int = 3000) -> List[ExtractedPage]:
    cleaned = re.sub(r"\r\n?", "\n", text).strip()
    if not cleaned:
        return [ExtractedPage(page_number=1, text="")]
    paragraphs = cleaned.split("\n\n")
    pages: List[ExtractedPage] = []
    buf: List[str] = []
    cur_len = 0
    page_num = 1
    for p in paragraphs:
        if cur_len + len(p) > chars_per_page and buf:
            pages.append(ExtractedPage(page_number=page_num, text="\n\n".join(buf)))
            page_num += 1
            buf = [p]
            cur_len = len(p)
        else:
            buf.append(p)
            cur_len += len(p) + 2
    if buf:
        pages.append(ExtractedPage(page_number=page_num, text="\n\n".join(buf)))
    return pages
