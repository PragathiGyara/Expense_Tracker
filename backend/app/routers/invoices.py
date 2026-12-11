"""Uploaded invoices: bills and receipts the app will later read into transactions.

Files are saved under backend/uploads/<user id>/ (override with UPLOAD_DIR) with a name we choose,
so a user's file name can never point outside that folder. The database keeps the original name.
"""

import os
import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Response, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import current_user_id
from ..logging_setup import logger
from ..models import Invoice
from ..schemas import InvoiceOut

router = APIRouter(prefix="/invoices", tags=["invoices"])

UPLOAD_DIR = Path(os.environ.get("UPLOAD_DIR") or Path(__file__).resolve().parent.parent.parent / "uploads")
MAX_BYTES = 10 * 1024 * 1024

# What we accept, recognised by the file's first bytes rather than its name or the browser's claim.
SIGNATURES = {
    b"%PDF-": ("application/pdf", ".pdf"),
    b"\xff\xd8\xff": ("image/jpeg", ".jpg"),
    b"\x89PNG\r\n\x1a\n": ("image/png", ".png"),
}


def _kind(head: bytes) -> tuple[str, str] | None:
    return next((kind for magic, kind in SIGNATURES.items() if head.startswith(magic)), None)


def _path(invoice: Invoice) -> Path:
    return UPLOAD_DIR / str(invoice.user_id) / invoice.stored_name


def _get_or_404(db: Session, invoice_id: int, user_id: int) -> Invoice:
    invoice = db.get(Invoice, invoice_id)
    if invoice is None or invoice.user_id != user_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Invoice not found.")
    return invoice


@router.post("", response_model=InvoiceOut, status_code=status.HTTP_201_CREATED)
async def upload_invoice(file: UploadFile, db: Session = Depends(get_db), user_id: int = Depends(current_user_id)):
    """Upload a PDF, JPG or PNG of up to 10 MB."""
    data = await file.read(MAX_BYTES + 1)
    if not data:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "The file is empty.")
    if len(data) > MAX_BYTES:
        raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE, "The file is larger than 10 MB.")
    kind = _kind(data[:8])
    if kind is None:
        raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, "Only PDF, JPG and PNG files can be uploaded.")
    content_type, extension = kind

    invoice = Invoice(
        user_id=user_id,
        filename=(Path(file.filename or "").name or f"invoice{extension}")[:255],
        stored_name=f"{uuid.uuid4().hex}{extension}",
        content_type=content_type,
        size_bytes=len(data),
    )
    path = _path(invoice)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    try:
        db.add(invoice)
        db.commit()
    except Exception:
        path.unlink(missing_ok=True)
        raise
    db.refresh(invoice)
    logger.info("Saved invoice %s as %s", invoice.filename, path)
    return invoice


@router.get("", response_model=list[InvoiceOut])
def list_invoices(db: Session = Depends(get_db), user_id: int = Depends(current_user_id)):
    """Newest first."""
    return db.scalars(select(Invoice).where(Invoice.user_id == user_id).order_by(Invoice.id.desc())).all()


@router.get("/{invoice_id}/file")
def download_invoice(invoice_id: int, db: Session = Depends(get_db), user_id: int = Depends(current_user_id)):
    invoice = _get_or_404(db, invoice_id, user_id)
    path = _path(invoice)
    if not path.is_file():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "The invoice's file is missing on the server.")
    return FileResponse(path, media_type=invoice.content_type, filename=invoice.filename, content_disposition_type="inline")


@router.delete("/{invoice_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_invoice(invoice_id: int, db: Session = Depends(get_db), user_id: int = Depends(current_user_id)):
    invoice = _get_or_404(db, invoice_id, user_id)
    path = _path(invoice)
    db.delete(invoice)
    db.commit()
    path.unlink(missing_ok=True)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
