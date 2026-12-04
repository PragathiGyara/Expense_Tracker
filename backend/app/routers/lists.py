"""The option lists the Add Transaction form picks from.

For now: list them and add new ones. Renaming and deleting come in a later step.
"""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import current_user_id
from ..models import Account, Category, IncomeSource, PaymentApp, PaymentMode, Subcategory
from ..schemas import (
    AccountOut,
    CategoryIn,
    CategoryOut,
    NamedOut,
    NameIn,
    PaymentModeIn,
    PaymentModeOut,
    SubcategoryOut,
)

router = APIRouter(tags=["lists"])


def _ensure_unique(db: Session, model, user_id: int, name: str, label: str) -> None:
    """Names are unique per user, ignoring case ("food" clashes with "Food")."""
    clash = db.scalar(select(model).where(model.user_id == user_id, func.lower(model.name) == name.lower()))
    if clash is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, f'{label} "{clash.name}" already exists.')


def _list(db: Session, model, user_id: int):
    return db.scalars(select(model).where(model.user_id == user_id).order_by(model.id)).all()


def _create(db: Session, obj):
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


# ---------- Categories ----------


@router.get("/categories", response_model=list[CategoryOut])
def list_categories(db: Session = Depends(get_db), user_id: int = Depends(current_user_id)):
    return _list(db, Category, user_id)


@router.post("/categories", response_model=CategoryOut, status_code=status.HTTP_201_CREATED)
def create_category(body: CategoryIn, db: Session = Depends(get_db), user_id: int = Depends(current_user_id)):
    _ensure_unique(db, Category, user_id, body.name, "Category")
    return _create(db, Category(user_id=user_id, name=body.name, kind=body.kind))


@router.post(
    "/categories/{category_id}/subcategories",
    response_model=SubcategoryOut,
    status_code=status.HTTP_201_CREATED,
)
def create_subcategory(
    category_id: int, body: NameIn, db: Session = Depends(get_db), user_id: int = Depends(current_user_id)
):
    category = db.get(Category, category_id)
    if category is None or category.user_id != user_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Category not found.")
    if any(s.name.lower() == body.name.lower() for s in category.subcategories):
        raise HTTPException(status.HTTP_409_CONFLICT, f'"{body.name}" already exists in {category.name}.')
    return _create(db, Subcategory(category_id=category_id, name=body.name))


# ---------- Accounts ----------


@router.get("/accounts", response_model=list[AccountOut])
def list_accounts(db: Session = Depends(get_db), user_id: int = Depends(current_user_id)):
    return _list(db, Account, user_id)


@router.post("/accounts", response_model=AccountOut, status_code=status.HTTP_201_CREATED)
def create_account(body: NameIn, db: Session = Depends(get_db), user_id: int = Depends(current_user_id)):
    _ensure_unique(db, Account, user_id, body.name, "Account")
    return _create(db, Account(user_id=user_id, name=body.name))


# ---------- Payment modes ----------


@router.get("/payment-modes", response_model=list[PaymentModeOut])
def list_payment_modes(db: Session = Depends(get_db), user_id: int = Depends(current_user_id)):
    return _list(db, PaymentMode, user_id)


@router.post("/payment-modes", response_model=PaymentModeOut, status_code=status.HTTP_201_CREATED)
def create_payment_mode(
    body: PaymentModeIn, db: Session = Depends(get_db), user_id: int = Depends(current_user_id)
):
    _ensure_unique(db, PaymentMode, user_id, body.name, "Payment mode")
    return _create(db, PaymentMode(user_id=user_id, name=body.name, uses_app=body.uses_app))


# ---------- Payment apps ----------


@router.get("/payment-apps", response_model=list[NamedOut])
def list_payment_apps(db: Session = Depends(get_db), user_id: int = Depends(current_user_id)):
    return _list(db, PaymentApp, user_id)


@router.post("/payment-apps", response_model=NamedOut, status_code=status.HTTP_201_CREATED)
def create_payment_app(body: NameIn, db: Session = Depends(get_db), user_id: int = Depends(current_user_id)):
    _ensure_unique(db, PaymentApp, user_id, body.name, "Payment app")
    return _create(db, PaymentApp(user_id=user_id, name=body.name))


# ---------- Income sources ----------


@router.get("/income-sources", response_model=list[NamedOut])
def list_income_sources(db: Session = Depends(get_db), user_id: int = Depends(current_user_id)):
    return _list(db, IncomeSource, user_id)


@router.post("/income-sources", response_model=NamedOut, status_code=status.HTTP_201_CREATED)
def create_income_source(body: NameIn, db: Session = Depends(get_db), user_id: int = Depends(current_user_id)):
    _ensure_unique(db, IncomeSource, user_id, body.name, "Income source")
    return _create(db, IncomeSource(user_id=user_id, name=body.name))
