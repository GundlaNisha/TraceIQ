from __future__ import annotations

import io
import re
import zipfile
from xml.etree import ElementTree

from pypdf import PdfReader

SUPPORTED_DOCUMENT_SUFFIXES = {".md", ".txt", ".pdf", ".docx"}
MAX_EXTRACTED_DOCUMENT_CHARS = 200_000
MAX_DOCX_ARCHIVE_ENTRIES = 256
MAX_DOCX_UNCOMPRESSED_BYTES = 8 * 1024 * 1024
_WORD_NS = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"


class DocumentParseError(ValueError):
    """A supported source document could not be safely converted to text."""


def _validate_text(text: str) -> str:
    if "\x00" in text or re.search(r"[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]", text):
        raise DocumentParseError("The document contains unsupported binary characters")
    text = text.strip()
    if not text:
        raise DocumentParseError("No readable text was found in the document")
    if len(text) > MAX_EXTRACTED_DOCUMENT_CHARS:
        text = text[:MAX_EXTRACTED_DOCUMENT_CHARS].rstrip()
        text += "\n\n[Source text truncated at the 200,000 character limit.]"
    return text


def _extract_docx(raw: bytes) -> str:
    try:
        with zipfile.ZipFile(io.BytesIO(raw)) as archive:
            entries = archive.infolist()
            if len(entries) > MAX_DOCX_ARCHIVE_ENTRIES:
                raise DocumentParseError(
                    "The Word document contains too many archive entries"
                )
            if sum(entry.file_size for entry in entries) > MAX_DOCX_UNCOMPRESSED_BYTES:
                raise DocumentParseError(
                    "The Word document expands beyond the allowed size"
                )
            document_info = archive.getinfo("word/document.xml")
            if document_info.file_size > MAX_DOCX_UNCOMPRESSED_BYTES:
                raise DocumentParseError("The Word document content is too large")
            xml_content = archive.read(document_info)
    except (zipfile.BadZipFile, KeyError, OSError, RuntimeError) as exc:
        raise DocumentParseError(
            "The file is not a valid, readable DOCX document"
        ) from exc

    try:
        root = ElementTree.fromstring(xml_content)
    except ElementTree.ParseError as exc:
        raise DocumentParseError("The Word document content is malformed") from exc

    paragraphs: list[str] = []
    for paragraph in root.iter(f"{_WORD_NS}p"):
        text = "".join(node.text or "" for node in paragraph.iter(f"{_WORD_NS}t"))
        if text.strip():
            paragraphs.append(text)
    return "\n".join(paragraphs)


def _extract_pdf(raw: bytes) -> str:
    if not raw.startswith(b"%PDF-"):
        raise DocumentParseError("The file is not a valid PDF document")
    try:
        reader = PdfReader(io.BytesIO(raw), strict=False)
        if reader.is_encrypted:
            raise DocumentParseError("Password-protected PDFs are not supported")
        if len(reader.pages) > 100:
            raise DocumentParseError(
                "PDF source documents may contain at most 100 pages"
            )
        pages: list[str] = []
        extracted_chars = 0
        for page in reader.pages:
            page_text = page.extract_text() or ""
            if page_text:
                remaining = MAX_EXTRACTED_DOCUMENT_CHARS - extracted_chars
                pages.append(page_text[:remaining])
                extracted_chars += min(len(page_text), remaining)
            if extracted_chars >= MAX_EXTRACTED_DOCUMENT_CHARS:
                pages.append("[Source text truncated at the 200,000 character limit.]")
                break
    except DocumentParseError:
        raise
    except Exception as exc:
        raise DocumentParseError("The PDF could not be read safely") from exc
    return "\n\n".join(pages)


def extract_source_text(filename: str, raw: bytes) -> str:
    """Convert an accepted UTF-8, PDF, or DOCX source document into bounded text."""
    suffix = "." + filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    if suffix not in SUPPORTED_DOCUMENT_SUFFIXES:
        raise DocumentParseError("Use a .md, .txt, .pdf, or .docx source document")

    if suffix in {".md", ".txt"}:
        try:
            text = raw.decode("utf-8-sig")
        except UnicodeDecodeError as exc:
            raise DocumentParseError(
                "Markdown and text documents must use UTF-8 encoding"
            ) from exc
        return _validate_text(text)

    if suffix == ".pdf":
        return _validate_text(_extract_pdf(raw))

    return _validate_text(_extract_docx(raw))
