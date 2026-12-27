
from io import BytesIO
from pathlib import Path
from uuid import uuid4
import zipfile

from docx import Document as WordDocument
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pypdf import PdfReader
from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import settings
from .database import get_db
from .models import Document
from .schemas import DocumentOut


router = APIRouter(
    prefix=f"{settings.api_prefix}/documents",
    tags=["Documents"],
)

UPLOAD_DIR = Path(__file__).resolve().parent.parent / "uploads" / "documents"
MAX_FILE_SIZE = 10 * 1024 * 1024

ALLOWED_EXTENSIONS = {".pdf", ".docx", ".txt"}


def extract_text(file_bytes: bytes, extension: str) -> str:
    try:
        if extension == ".pdf":
            if not file_bytes.startswith(b"%PDF"):
                raise ValueError("Invalid PDF file.")

            reader = PdfReader(BytesIO(file_bytes))
            text = "\n".join(
                page.extract_text() or "" for page in reader.pages
            )

        elif extension == ".docx":
            if not zipfile.is_zipfile(BytesIO(file_bytes)):
                raise ValueError("Invalid DOCX file.")

            document = WordDocument(BytesIO(file_bytes))
            text = "\n".join(
                paragraph.text for paragraph in document.paragraphs
            )

            for table in document.tables:
                for row in table.rows:
                    text += "\n" + " | ".join(
                        cell.text for cell in row.cells
                    )

        elif extension == ".txt":
            try:
                text = file_bytes.decode("utf-8-sig")
            except UnicodeDecodeError:
                text = file_bytes.decode("cp1252")

        else:
            raise ValueError("Unsupported file type.")

        text = text.strip()

        if not text:
            raise ValueError(
                "No readable text found. Scanned PDFs may require OCR."
            )

        return text

    except ValueError:
        raise
    except Exception as exc:
        raise ValueError(
            "Could not extract text. Please check the uploaded file."
        ) from exc


@router.post("/upload", response_model=DocumentOut, status_code=201)
async def upload_document(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    original_name = Path(file.filename or "document").name
    extension = Path(original_name).suffix.lower()

    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=415,
            detail="Only PDF, DOCX and TXT files are supported.",
        )

    file_bytes = await file.read(MAX_FILE_SIZE + 1)

    if not file_bytes:
        raise HTTPException(status_code=400, detail="The file is empty.")

    if len(file_bytes) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=413,
            detail="Maximum file size is 10 MB.",
        )

    try:
        extracted_text = extract_text(file_bytes, extension)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))

    stored_filename = f"{uuid4().hex}{extension}"
    file_path = UPLOAD_DIR / stored_filename

    try:
        UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
        file_path.write_bytes(file_bytes)

        document = Document(
            filename=original_name[:255],
            stored_filename=stored_filename,
            content_type=file.content_type or "application/octet-stream",
            file_size=len(file_bytes),
            extracted_text=extracted_text,
        )

        db.add(document)
        db.commit()
        db.refresh(document)

        return document

    except Exception:
        db.rollback()
        file_path.unlink(missing_ok=True)
        raise HTTPException(
            status_code=500,
            detail="Could not save the uploaded document.",
        )

    finally:
        await file.close()


@router.get("", response_model=list[DocumentOut])
def list_documents(db: Session = Depends(get_db)):
    statement = select(Document).order_by(Document.created_at.desc())
    return db.scalars(statement).all()


@router.delete("/{document_id}")
def delete_document(
    document_id: int,
    db: Session = Depends(get_db),
):
    document = db.get(Document, document_id)

    if not document:
        raise HTTPException(
            status_code=404,
            detail="Document not found.",
        )

    file_path = UPLOAD_DIR / document.stored_filename

    try:
        db.delete(document)
        db.commit()
        file_path.unlink(missing_ok=True)

        return {"deleted": True, "document_id": document_id}

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Could not delete the document.",
        )
