"""Validate, extract, persist, and compose simple document context."""

import re
from io import BytesIO
from pathlib import Path
from uuid import uuid4

from fastapi import UploadFile
from pypdf import PdfReader

from models.resource import Resource

MAX_FILE_SIZE = 5 * 1024 * 1024
MAX_CONTEXT_CHARS = 40_000
ALLOWED_EXTENSIONS = {".txt": "txt", ".md": "markdown", ".pdf": "pdf"}


class ResourceValidationError(ValueError):
    """An uploaded resource is unsafe, unsupported, or unreadable."""


def sanitize_filename(filename: str) -> str:
    basename = Path(filename.replace("\\", "/")).name
    cleaned = re.sub(r"[^a-zA-Z0-9._ -]", "_", basename).strip(" .")
    return cleaned[:255] or "resource"


def extract_text(filename: str, content: bytes) -> tuple[str, str]:
    suffix = Path(filename).suffix.lower()
    file_type = ALLOWED_EXTENSIONS.get(suffix)
    if file_type is None:
        raise ResourceValidationError("Only TXT, Markdown, and PDF files are supported")
    if not content:
        raise ResourceValidationError("The uploaded file is empty")
    if len(content) > MAX_FILE_SIZE:
        raise ResourceValidationError("The uploaded file exceeds the 5 MB limit")

    try:
        if file_type == "pdf":
            if not content.startswith(b"%PDF-"):
                raise ResourceValidationError("The file does not contain a valid PDF signature")
            reader = PdfReader(BytesIO(content))
            text = "\n\n".join(page.extract_text() or "" for page in reader.pages)
        else:
            text = content.decode("utf-8")
    except ResourceValidationError:
        raise
    except (UnicodeDecodeError, OSError, ValueError) as exc:
        raise ResourceValidationError("The file could not be read as text") from exc
    except Exception as exc:
        raise ResourceValidationError("The PDF could not be parsed") from exc

    text = text.strip()
    if not text:
        raise ResourceValidationError("No readable text was found in the file")
    return file_type, text


class ResourceService:
    def __init__(self, upload_dir: Path | None = None) -> None:
        self.upload_dir = upload_dir or Path(__file__).resolve().parents[1] / "uploads"
        self.upload_dir.mkdir(parents=True, exist_ok=True)

    async def prepare(self, agent_id: int, upload: UploadFile) -> Resource:
        safe_name = sanitize_filename(upload.filename or "resource")
        content = await upload.read(MAX_FILE_SIZE + 1)
        file_type, text = extract_text(safe_name, content)
        stored_filename = f"{uuid4().hex}{Path(safe_name).suffix.lower()}"
        (self.upload_dir / stored_filename).write_bytes(content)
        return Resource(
            agent_id=agent_id,
            filename=safe_name,
            stored_filename=stored_filename,
            file_type=file_type,
            size_bytes=len(content),
            text_content=text,
        )

    def delete_file(self, resource: Resource) -> None:
        path = self.upload_dir / resource.stored_filename
        if path.is_file():
            path.unlink()


default_resource_service = ResourceService()


def get_resource_service() -> ResourceService:
    return default_resource_service


def build_resource_context(resources: list[Resource]) -> str:
    """Join extracted documents with clear boundaries and a prompt-size cap."""
    remaining = MAX_CONTEXT_CHARS
    sections: list[str] = []
    for resource in resources:
        heading = f"[Resource: {resource.filename}]\n"
        available = max(0, remaining - len(heading))
        if available == 0:
            break
        body = resource.text_content[:available]
        sections.append(f"{heading}{body}")
        remaining -= len(heading) + len(body)
    return "\n\n".join(sections)
