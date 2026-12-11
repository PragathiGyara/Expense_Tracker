"""Uploaded invoices: digital PDF bills, read on this server into suggested transactions.

Flow: upload → POST /{id}/read (suggests lines, nothing saved; see invoice_reader.py) → the user
reviews them → PUT /{id}/transactions (saves them, all or none; saving again edits the same transactions). PDFs that can't be read are marked
"unreadable" and the user adds those transactions by hand.

Files are saved under backend/uploads/<user id>/ (override with UPLOAD_DIR) with a name we choose,
so a user's file name can never point outside that folder. The database keeps the original name.
"""

import json
import os
import uuid
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, Depends, Form, HTTPException, Response, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import current_user_id
from ..invoice_reader import NotProcessable, read_pdf
from ..logging_setup import logger
from ..models import Category, Invoice, Subcategory, Transaction
from ..schemas import InvoiceLineIn, InvoiceName, InvoiceOut, InvoiceUpdate, TransactionOut, to_paise
from .transactions import validate

router = APIRouter(prefix="/invoices", tags=["invoices"])

UPLOAD_DIR = Path(os.environ.get("UPLOAD_DIR") or Path(__file__).resolve().parent.parent.parent / "uploads")
MAX_BYTES = 10 * 1024 * 1024

# What we accept (PDF only), recognised by the file's first bytes rather than its name or the browser's claim.
SIGNATURES = {
    b"%PDF-": ("application/pdf", ".pdf"),
}

NOT_PROCESSABLE = "Not able to process this document. Please add the transactions manually."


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
async def upload_invoice(
    file: UploadFile,
    name: Annotated[InvoiceName, Form(description="Optional name of your own, e.g. “Dec groceries”")] = "",
    db: Session = Depends(get_db),
    user_id: int = Depends(current_user_id),
):
    """Upload a PDF of up to 10 MB, optionally with a name to recognise it by."""
    data = await file.read(MAX_BYTES + 1)
    if not data:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "The file is empty.")
    if len(data) > MAX_BYTES:
        raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE, "The file is larger than 10 MB.")
    kind = _kind(data[:8])
    if kind is None:
        raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, "Only PDF files can be uploaded.")
    content_type, extension = kind

    invoice = Invoice(
        user_id=user_id,
        filename=(Path(file.filename or "").name or f"invoice{extension}")[:255],
        name=name,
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


@router.patch("/{invoice_id}", response_model=InvoiceOut)
def rename_invoice(
    invoice_id: int, body: InvoiceUpdate, db: Session = Depends(get_db), user_id: int = Depends(current_user_id)
):
    """Set or change the invoice's own name. The file name is never changed."""
    invoice = _get_or_404(db, invoice_id, user_id)
    invoice.name = body.name
    db.commit()
    db.refresh(invoice)
    return invoice


def _suggest_categories(db: Session, user_id: int, lines: list[dict]) -> None:
    """Fills in the category the user chose last time for an item of the same name, if any."""
    for line in lines:
        last = db.execute(
            select(Category.name, Subcategory.name)
            .select_from(Transaction)
            .join(Category, Transaction.category_id == Category.id)
            .outerjoin(Subcategory, Transaction.subcategory_id == Subcategory.id)
            .where(
                Transaction.user_id == user_id,
                Transaction.type == "expense",
                func.lower(Transaction.item_purpose) == line["item"].lower(),
            )
            .order_by(Transaction.date.desc(), Transaction.id.desc())
            .limit(1)
        ).first()
        if last:
            line["category"], line["subcategory"] = last


@router.post("/{invoice_id}/read", response_model=InvoiceOut)
def read_invoice(invoice_id: int, db: Session = Depends(get_db), user_id: int = Depends(current_user_id)):
    """Reads the PDF and suggests one expense per line. Saves the suggestion, not transactions.

    If the PDF can't be read (a scan, or a layout this app doesn't know), the invoice's status becomes
    "unreadable" and the response says so; nothing else changes.
    """
    invoice = _get_or_404(db, invoice_id, user_id)
    path = _path(invoice)
    if not path.is_file():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "The invoice's file is missing on the server.")

    try:
        suggestion = read_pdf(path.read_bytes())
    except NotProcessable as err:
        logger.info("Invoice %s (%s) not processable: %s", invoice.id, invoice.filename, err)
        invoice.status = "unreadable"
        invoice.reading_json = ""
        db.commit()
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, NOT_PROCESSABLE) from err

    _suggest_categories(db, user_id, suggestion["lines"])
    logger.info("Invoice %s read: %d lines, total %s", invoice.id, len(suggestion["lines"]), suggestion["total"])
    invoice.reading_json = json.dumps(suggestion, ensure_ascii=False)
    invoice.status = "read"
    db.commit()
    db.refresh(invoice)
    return invoice


@router.put("/{invoice_id}/transactions", response_model=list[TransactionOut])
def save_invoice_transactions(
    invoice_id: int,
    body: list[InvoiceLineIn],
    db: Session = Depends(get_db),
    user_id: int = Depends(current_user_id),
):
    """Makes the invoice's transactions exactly these lines, all or none, so nothing is ever duplicated.

    A line with `id` updates that transaction (it must have been saved from this invoice), a line
    without `id` is created, and transactions saved from this invoice that aren't listed are deleted.
    Same rules as POST /transactions. Errors name the line: {"field": "lines[2].itemPurpose",
    "message": "Line 3: Enter what …"}.
    """
    invoice = _get_or_404(db, invoice_id, user_id)
    if not body:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Add at least one line.")

    existing = {tx.id: tx for tx in invoice.transactions}
    problems = []
    seen_ids = set()
    for index, line in enumerate(body):
        if line.id is not None:
            if line.id not in existing:
                problems.append({"field": f"lines[{index}].id", "message": f"Line {index + 1}: that transaction isn't from this invoice."})
            elif line.id in seen_ids:
                problems.append({"field": f"lines[{index}].id", "message": f"Line {index + 1}: listed twice."})
            seen_ids.add(line.id)
        try:
            validate(db, line, user_id)
        except HTTPException as err:
            problems += [
                {"field": f"lines[{index}].{p['field']}", "message": f"Line {index + 1}: {p['message']}"}
                for p in err.detail
            ]
    if problems:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, problems)

    saved = []
    for line in body:
        values = line.model_dump(exclude={"amount", "id"})
        if line.id is not None:
            tx = existing[line.id]
            for key, value in values.items():
                setattr(tx, key, value)
            tx.amount_paise = to_paise(line.amount)
        else:
            tx = Transaction(user_id=user_id, invoice_id=invoice.id, **values, amount_paise=to_paise(line.amount))
            db.add(tx)
        saved.append(tx)
    removed = [tx for tx_id, tx in existing.items() if tx_id not in seen_ids]
    for tx in removed:
        db.delete(tx)
    db.commit()
    for tx in saved:
        db.refresh(tx)
    db.expire(invoice)
    logger.info(
        "Invoice %s: %d transactions updated, %d added, %d deleted",
        invoice.id, len(seen_ids), len(saved) - len(seen_ids), len(removed),
    )
    return saved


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
