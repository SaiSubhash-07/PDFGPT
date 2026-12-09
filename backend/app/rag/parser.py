from dataclasses import dataclass, field
import hashlib
import logging
from pathlib import Path
import re
import shutil
from typing import Any, Dict, List

from app.core.config import get_settings

logger = logging.getLogger(__name__)

SUPPORTED_EXTENSIONS = {".pdf", ".docx", ".pptx", ".txt", ".md", ".csv", ".png", ".jpg", ".jpeg", ".webp"}


def is_tesseract_available() -> bool:
    return bool(shutil.which("tesseract"))


def compute_sha256(file_bytes: bytes) -> str:
    return hashlib.sha256(file_bytes).hexdigest()


def compute_sha256_file(file_path: Path, chunk_size: int = 65536) -> str:
    h = hashlib.sha256()
    with file_path.open("rb") as fh:
        while True:
            buf = fh.read(chunk_size)
            if not buf:
                break
            h.update(buf)
    return h.hexdigest()


def validate_file_signature(file_path: Path, ext: str) -> None:
    """Validates basic file signatures and catches corrupt or password-protected PDFs before queueing."""
    with file_path.open("rb") as fh:
        head = fh.read(1024)

    if not head:
        raise ValueError("Uploaded file is empty.")

    if ext == ".pdf":
        if b"%PDF-" not in head:
            raise ValueError("Invalid PDF signature: file does not start with a valid %PDF header.")
        import fitz

        try:
            doc = fitz.open(str(file_path))
        except Exception as exc:
            raise ValueError(f"Corrupt or unreadable PDF file: {exc}") from exc
        try:
            if doc.needs_pass:
                raise ValueError(
                    "Encrypted PDF detected: remove password protection before uploading."
                )
            settings = get_settings()
            if len(doc) > settings.MAX_PDF_PAGES:
                raise ValueError(
                    f"PDF has {len(doc)} pages, exceeding the configured limit of {settings.MAX_PDF_PAGES} pages."
                )
            if len(doc) == 0:
                raise ValueError("Uploaded PDF contains 0 pages.")
        finally:
            doc.close()
    elif ext in {".docx", ".pptx"}:
        if not head.startswith(b"PK\x03\x04"):
            raise ValueError(f"Invalid {ext.upper()} archive signature.")
    elif ext == ".png":
        if not head.startswith(b"\x89PNG\r\n\x1a\n"):
            raise ValueError("Invalid PNG image signature.")
    elif ext in {".jpg", ".jpeg"}:
        if not head.startswith(b"\xff\xd8\xff"):
            raise ValueError("Invalid JPEG image signature.")
    elif ext == ".webp":
        if not (head.startswith(b"RIFF") and head[8:12] == b"WEBP"):
            raise ValueError("Invalid WEBP image signature.")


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


def _table_to_markdown(rows: List[List[Any]]) -> str:
    if not rows:
        return ""
    cleaned_rows = []
    max_cols = max((len(r) for r in rows if r), default=0)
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


def parse_document(
    file_path: Path,
    original_filename: str,
    mime_type: str,
    fast_view: bool = False,
) -> ParsedDocument:
    ext = Path(original_filename).suffix.lower()
    if ext not in SUPPORTED_EXTENSIONS:
        raise ValueError(f"Unsupported file type '{ext}'. Allowed: {', '.join(sorted(SUPPORTED_EXTENSIONS))}")

    sha256 = compute_sha256_file(file_path)
    size_bytes = file_path.stat().st_size
    title = Path(original_filename).stem.replace("_", " ").replace("-", " ").strip() or original_filename
    pages: List[ExtractedPage] = []
    metadata: Dict[str, Any] = {"original_filename": original_filename}

    if ext == ".pdf":
        pages, pdf_meta = _parse_pdf(file_path, fast_view=fast_view)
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
        text = file_path.read_text(encoding="utf-8", errors="replace")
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
        if metadata.get("scanned_without_tesseract"):
            raise ValueError(
                "This PDF contains scanned images with no selectable text, and Tesseract OCR is not available on the server. Upload a text-based PDF or run OCR before uploading."
            )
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


def _looks_tabular(text: str) -> bool:
    if not text:
        return False
    tabular_lines = 0
    for line in text.splitlines():
        if "|" in line or re.search(r"\S\s{2,}\S", line):
            tabular_lines += 1
            if tabular_lines >= 2:
                return True
    return False


def _parse_pdf(file_path: Path, fast_view: bool = False):
    import fitz

    settings = get_settings()
    pages: List[ExtractedPage] = []
    meta: Dict[str, Any] = {}

    try:
        doc = fitz.open(str(file_path))
    except Exception as exc:
        raise ValueError(f"Corrupt or unreadable PDF file: {exc}") from exc

    try:
        if doc.needs_pass:
            raise ValueError("Encrypted PDF detected: remove password protection before uploading.")
        if len(doc) > settings.MAX_PDF_PAGES:
            raise ValueError(
                f"PDF has {len(doc)} pages, exceeding the configured limit of {settings.MAX_PDF_PAGES} pages."
            )

        raw_meta = doc.metadata or {}
        if raw_meta.get("title"):
            meta["title"] = raw_meta["title"]
        if raw_meta.get("author"):
            meta["author"] = raw_meta["author"]

        page_texts: List[str] = []
        candidate_table_pages: List[int] = []
        low_text_indices: List[int] = []

        for idx, page in enumerate(doc, start=1):
            try:
                text = page.get_text("text") or ""
                text = re.sub(r"\n{3,}", "\n\n", text).strip()
            except Exception as exc:
                logger.warning("PyMuPDF page %s extraction warning: %s", idx, exc)
                text = ""
            page_texts.append(text)
            if len(text) < 25:
                low_text_indices.append(idx)
            elif not fast_view and len(candidate_table_pages) < settings.PDF_TABLE_EXTRACTION_MAX_PAGES and _looks_tabular(text):
                candidate_table_pages.append(idx)

        tables_by_page: Dict[int, List[str]] = {}
        if candidate_table_pages and not fast_view:
            import pdfplumber

            try:
                with pdfplumber.open(str(file_path)) as plumber:
                    for page_num in candidate_table_pages:
                        if 1 <= page_num <= len(plumber.pages):
                            p_page = plumber.pages[page_num - 1]
                            try:
                                extracted = p_page.extract_tables() or []
                                md_tables = [_table_to_markdown(t) for t in extracted if t and len(t) >= 2]
                                clean_tables = [t for t in md_tables if t]
                                if clean_tables:
                                    tables_by_page[page_num] = clean_tables
                            except Exception as p_exc:
                                logger.warning("pdfplumber page %s table skip: %s", page_num, p_exc)
                            finally:
                                try:
                                    p_page.flush_cache()
                                except Exception:
                                    pass
            except Exception as exc:
                logger.warning("pdfplumber table extraction warning: %s", exc)

        tesseract_ready = is_tesseract_available() if (settings.OCR_ENABLED and low_text_indices and not fast_view) else False
        if low_text_indices and not tesseract_ready and not fast_view:
            meta["scanned_without_tesseract"] = True

        ocr_attempted = 0
        for idx, text in enumerate(page_texts, start=1):
            if len(text) < 25 and tesseract_ready and ocr_attempted < settings.OCR_MAX_PAGES:
                ocr_attempted += 1
                ocr_text = _try_ocr_pdf_page(doc[idx - 1])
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
    import csv
    import statistics

    with file_path.open("r", encoding="utf-8", errors="replace", newline="") as fh:
        all_rows = list(csv.reader(fh))

    if not all_rows:
        return [ExtractedPage(page_number=1, text="Empty CSV file.")], {"rows": 0, "columns": []}

    headers = [str(c).strip() or f"col_{i + 1}" for i, c in enumerate(all_rows[0])]
    data_rows = all_rows[1:]
    meta = {"rows": len(data_rows), "columns": headers}
    summary_lines = [
        f"# Dataset Overview ({len(data_rows)} rows, {len(headers)} columns)",
        "Columns: " + ", ".join(headers),
    ]

    # Lightweight numeric summary without loading pandas
    stats_rows = [["Metric", *headers]]
    numeric_cols_found = False
    counts_row = ["count"]
    means_row = ["mean"]
    mins_row = ["min"]
    maxs_row = ["max"]
    for col_idx in range(len(headers)):
        nums = []
        for r in data_rows:
            if col_idx < len(r):
                try:
                    nums.append(float(r[col_idx]))
                except (TypeError, ValueError):
                    pass
        if nums and len(nums) >= max(1, len(data_rows) // 2):
            numeric_cols_found = True
            counts_row.append(str(len(nums)))
            means_row.append(str(round(statistics.mean(nums), 3)))
            mins_row.append(str(round(min(nums), 3)))
            maxs_row.append(str(round(max(nums), 3)))
        else:
            counts_row.append("-")
            means_row.append("-")
            mins_row.append("-")
            maxs_row.append("-")

    if numeric_cols_found:
        summary_lines.append("## Summary Statistics")
        stats_rows.extend([counts_row, means_row, mins_row, maxs_row])
        summary_lines.append(_table_to_markdown(stats_rows))

    pages: List[ExtractedPage] = []
    chunk_rows = 30
    for page_idx, start in enumerate(range(0, max(1, len(data_rows)), chunk_rows), start=1):
        sub_rows = data_rows[start : start + chunk_rows]
        rows = [headers] + [[str(c) for c in r] for r in sub_rows]
        md_table = _table_to_markdown(rows)
        text = "\n\n".join(summary_lines) if page_idx == 1 else f"Rows {start + 1} to {start + len(sub_rows)}"
        pages.append(
            ExtractedPage(
                page_number=page_idx,
                text=text,
                tables=[md_table] if md_table else [],
                section_hint=f"CSV Rows {start + 1}-{start + len(sub_rows)}",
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
