"""Saving and reading transactions.

Rules per type (the same ones the Add Transaction form applies). "Sent" and "Received" are money
given to or received from family and friends: they change account balances but are not spending
or income.

| Field            | Expense   | Income        | Transfer             | Sent         | Received      |
|------------------|-----------|---------------|----------------------|--------------|---------------|
| amount, date     | required  | required      | required             | required     | required      |
| category         | optional  | **required**  | not allowed          | not allowed  | not allowed   |
| subcategory      | optional  | optional      | not allowed          | not allowed  | not allowed   |
| itemPurpose      | required  | not allowed   | optional (a note)    | optional     | optional      |
| payee            | optional  | not allowed   | not allowed          | **required** (the person) ||
| incomeSource     | no        | **required**  | not allowed          | not allowed  | not allowed   |
| paymentMode/App  | optional  | not allowed   | not allowed          | optional     | not allowed   |
| account          | optional  | **required**  | required ("from")    | optional     | **required**  |
| toAccount        | no        | not allowed   | required, ≠ account  | not allowed  | not allowed   |
"""

import datetime as dt

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import current_user_id
from ..models import Account, Category, IncomeSource, PaymentApp, PaymentMode, Subcategory, Transaction
from ..schemas import TransactionIn, TransactionOut, TransactionType, to_paise

router = APIRouter(prefix="/transactions", tags=["transactions"])


class _Errors:
    """Collects every problem so the caller can fix them all at once."""

    def __init__(self) -> None:
        self.items: list[dict[str, str]] = []

    def add(self, field: str, message: str) -> None:
        self.items.append({"field": field, "message": message})

    def raise_if_any(self) -> None:
        if self.items:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, self.items)


def _owned(db: Session, model, obj_id: int | None, user_id: int):
    """The row, if it exists and belongs to this user."""
    if obj_id is None:
        return None
    obj = db.get(model, obj_id)
    return obj if obj is not None and obj.user_id == user_id else None


def validate(db: Session, body: TransactionIn, user_id: int) -> None:
    errors = _Errors()
    t = body.type

    def required(field: str, value, message: str) -> bool:
        if value in (None, ""):
            errors.add(field, message)
            return False
        return True

    def not_allowed(field: str, value) -> None:
        if value not in (None, ""):
            errors.add(field, f"Not used for {t} transactions; leave it empty.")

    def must_exist(field: str, model, obj_id: int | None, label: str):
        obj = _owned(db, model, obj_id, user_id)
        if obj_id is not None and obj is None:
            errors.add(field, f"{label} {obj_id} does not exist.")
        return obj

    people = t in ("sent", "received")

    # Category and subcategory (expense and income).
    if t == "transfer" or people:
        not_allowed("categoryId", body.category_id)
        not_allowed("subcategoryId", body.subcategory_id)
    else:
        if t == "income":
            required("categoryId", body.category_id, "Choose a category.")
        category = must_exist("categoryId", Category, body.category_id, "Category")
        if category is not None and category.kind != t:
            errors.add("categoryId", f'"{category.name}" is an {category.kind} category, not {t}.')
        if body.subcategory_id is not None:
            sub = db.get(Subcategory, body.subcategory_id)
            if body.category_id is None:
                errors.add("subcategoryId", "Choose a category before a subcategory.")
            elif sub is None or sub.category_id != body.category_id:
                errors.add("subcategoryId", "That subcategory does not belong to the chosen category.")

    # Item / purpose, payee, income source.
    if t == "expense":
        required("itemPurpose", body.item_purpose, "Enter what the expense was for.")
        not_allowed("incomeSourceId", body.income_source_id)
    elif t == "income":
        not_allowed("itemPurpose", body.item_purpose)
        not_allowed("payee", body.payee)
        if required("incomeSourceId", body.income_source_id, "Choose who the income was received from."):
            must_exist("incomeSourceId", IncomeSource, body.income_source_id, "Income source")
    elif people:
        required("payee", body.payee, "Enter who the money was sent to." if t == "sent" else "Enter who sent the money.")
        not_allowed("incomeSourceId", body.income_source_id)
    else:
        not_allowed("payee", body.payee)
        not_allowed("incomeSourceId", body.income_source_id)

    # Payment mode and app (expense and money sent).
    if t in ("expense", "sent"):
        mode = must_exist("paymentModeId", PaymentMode, body.payment_mode_id, "Payment mode")
        app = must_exist("paymentAppId", PaymentApp, body.payment_app_id, "Payment app")
        if app is not None and (mode is None or not mode.uses_app):
            errors.add("paymentAppId", "A payment app can only be set for a payment mode that uses an app.")
    else:
        not_allowed("paymentModeId", body.payment_mode_id)
        not_allowed("paymentAppId", body.payment_app_id)

    # Accounts.
    if t == "income":
        required("accountId", body.account_id, "Choose the account the income was received into.")
    if t == "received":
        required("accountId", body.account_id, "Choose the account the money was received into.")
    if t == "transfer":
        required("accountId", body.account_id, "Choose the account to transfer from.")
        required("toAccountId", body.to_account_id, "Choose the account to transfer to.")
        if body.account_id is not None and body.account_id == body.to_account_id:
            errors.add("toAccountId", "The “from” and “to” accounts must be different.")
        must_exist("toAccountId", Account, body.to_account_id, "Account")
    else:
        not_allowed("toAccountId", body.to_account_id)
    must_exist("accountId", Account, body.account_id, "Account")

    errors.raise_if_any()


@router.post("", response_model=TransactionOut, status_code=status.HTTP_201_CREATED)
def create_transaction(body: TransactionIn, db: Session = Depends(get_db), user_id: int = Depends(current_user_id)):
    validate(db, body, user_id)
    tx = Transaction(
        user_id=user_id,
        **body.model_dump(exclude={"amount"}),
        amount_paise=to_paise(body.amount),
    )
    db.add(tx)
    db.commit()
    db.refresh(tx)
    return tx


@router.get("", response_model=list[TransactionOut])
def list_transactions(
    date_from: dt.date | None = Query(None, alias="from", description="First date to include (YYYY-MM-DD)"),
    date_to: dt.date | None = Query(None, alias="to", description="Last date to include (YYYY-MM-DD)"),
    type: TransactionType | None = None,
    db: Session = Depends(get_db),
    user_id: int = Depends(current_user_id),
):
    """Newest first."""
    query = select(Transaction).where(Transaction.user_id == user_id)
    if date_from:
        query = query.where(Transaction.date >= date_from)
    if date_to:
        query = query.where(Transaction.date <= date_to)
    if type:
        query = query.where(Transaction.type == type)
    return db.scalars(query.order_by(Transaction.date.desc(), Transaction.id.desc())).all()


def _get_or_404(db: Session, transaction_id: int, user_id: int) -> Transaction:
    tx = _owned(db, Transaction, transaction_id, user_id)
    if tx is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Transaction not found.")
    return tx


@router.get("/{transaction_id}", response_model=TransactionOut)
def read_transaction(transaction_id: int, db: Session = Depends(get_db), user_id: int = Depends(current_user_id)):
    return _get_or_404(db, transaction_id, user_id)


@router.put("/{transaction_id}", response_model=TransactionOut)
def update_transaction(
    transaction_id: int, body: TransactionIn, db: Session = Depends(get_db), user_id: int = Depends(current_user_id)
):
    """Replaces every field, with the same rules as creating one."""
    tx = _get_or_404(db, transaction_id, user_id)
    validate(db, body, user_id)
    for field, value in body.model_dump(exclude={"amount"}).items():
        setattr(tx, field, value)
    tx.amount_paise = to_paise(body.amount)
    db.commit()
    db.refresh(tx)
    return tx


@router.delete("/{transaction_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_transaction(
    transaction_id: int, db: Session = Depends(get_db), user_id: int = Depends(current_user_id)
):
    db.delete(_get_or_404(db, transaction_id, user_id))
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
