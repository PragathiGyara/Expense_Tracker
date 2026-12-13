"""The option lists transactions use: categories (with subcategories), accounts, payment modes,
payment apps and income sources. Each can be listed, added, renamed and deleted.

Because transactions store ids, a rename shows up on every transaction straight away.
What a delete does to transactions that use the item:
- account: refused while any transaction uses it (balances would silently change)
- category / subcategory: those transactions become uncategorised
- payment mode / payment app / income source: the field is cleared on those transactions
"""

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import current_user_id
from ..models import Account, Category, IncomeSource, PaymentApp, PaymentMode, Subcategory, Transaction
from ..schemas import (
    AccountOut,
    AccountUpdate,
    CategoryIn,
    CategoryOrder,
    CategoryOut,
    NamedOut,
    NameIn,
    PaymentModeIn,
    PaymentModeOut,
    PaymentModeUpdate,
    SubcategoryOut,
    to_paise,
)

router = APIRouter(tags=["lists"])


# ---------- Shared helpers ----------


def _ensure_unique(db: Session, model, user_id: int, name: str, label: str, exclude_id: int | None = None) -> None:
    """Names are unique per user, ignoring case ("food" clashes with "Food")."""
    query = select(model).where(model.user_id == user_id, func.lower(model.name) == name.lower())
    if exclude_id is not None:
        query = query.where(model.id != exclude_id)
    clash = db.scalar(query)
    if clash is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, f'{label} "{clash.name}" already exists.')


def _get(db: Session, model, obj_id: int, user_id: int, label: str):
    obj = db.get(model, obj_id)
    if obj is None or obj.user_id != user_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"{label} not found.")
    return obj


def _list(db: Session, model, user_id: int):
    return db.scalars(select(model).where(model.user_id == user_id).order_by(model.id)).all()


def _save(db: Session, obj):
    db.add(obj)
    db.commit()
    db.refresh(obj)
    return obj


def _delete(db: Session, obj) -> Response:
    db.delete(obj)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


def _rename(db: Session, model, obj_id: int, body: NameIn, user_id: int, label: str):
    obj = _get(db, model, obj_id, user_id, label)
    _ensure_unique(db, model, user_id, body.name, label, exclude_id=obj.id)
    obj.name = body.name
    return _save(db, obj)


# ---------- Categories ----------


@router.get("/categories", response_model=list[CategoryOut])
def list_categories(db: Session = Depends(get_db), user_id: int = Depends(current_user_id)):
    """In the user's chosen order."""
    query = select(Category).where(Category.user_id == user_id).order_by(Category.position, Category.id)
    return db.scalars(query).all()


@router.post("/categories", response_model=CategoryOut, status_code=status.HTTP_201_CREATED)
def create_category(body: CategoryIn, db: Session = Depends(get_db), user_id: int = Depends(current_user_id)):
    """New categories go at the end."""
    _ensure_unique(db, Category, user_id, body.name, "Category")
    last = db.scalar(select(func.max(Category.position)).where(Category.user_id == user_id))
    return _save(db, Category(user_id=user_id, name=body.name, kind=body.kind, position=(last or 0) + 1))


@router.put("/categories/order", response_model=list[CategoryOut])
def reorder_categories(body: CategoryOrder, db: Session = Depends(get_db), user_id: int = Depends(current_user_id)):
    """Sets the order. `ids` must list each of the user's categories exactly once."""
    categories = {c.id: c for c in db.scalars(select(Category).where(Category.user_id == user_id))}
    if sorted(body.ids) != sorted(categories):
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "The categories have changed since the list was loaded. Refresh and try again.",
        )
    for position, category_id in enumerate(body.ids):
        categories[category_id].position = position
    db.commit()
    return list_categories(db, user_id)


@router.patch("/categories/{category_id}", response_model=CategoryOut)
def rename_category(
    category_id: int, body: NameIn, db: Session = Depends(get_db), user_id: int = Depends(current_user_id)
):
    return _rename(db, Category, category_id, body, user_id, "Category")


@router.delete("/categories/{category_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_category(category_id: int, db: Session = Depends(get_db), user_id: int = Depends(current_user_id)):
    """Also deletes its subcategories. Transactions that used it become uncategorised."""
    return _delete(db, _get(db, Category, category_id, user_id, "Category"))


# ---------- Subcategories ----------


def _get_subcategory(db: Session, subcategory_id: int, user_id: int) -> Subcategory:
    sub = db.get(Subcategory, subcategory_id)
    if sub is None or sub.category.user_id != user_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Subcategory not found.")
    return sub


def _ensure_unique_subcategory(category: Category, name: str, exclude_id: int | None = None) -> None:
    if any(s.name.lower() == name.lower() and s.id != exclude_id for s in category.subcategories):
        raise HTTPException(status.HTTP_409_CONFLICT, f'"{name}" already exists in {category.name}.')


@router.post(
    "/categories/{category_id}/subcategories",
    response_model=SubcategoryOut,
    status_code=status.HTTP_201_CREATED,
)
def create_subcategory(
    category_id: int, body: NameIn, db: Session = Depends(get_db), user_id: int = Depends(current_user_id)
):
    category = _get(db, Category, category_id, user_id, "Category")
    _ensure_unique_subcategory(category, body.name)
    return _save(db, Subcategory(category_id=category_id, name=body.name))


@router.patch("/subcategories/{subcategory_id}", response_model=SubcategoryOut)
def rename_subcategory(
    subcategory_id: int, body: NameIn, db: Session = Depends(get_db), user_id: int = Depends(current_user_id)
):
    sub = _get_subcategory(db, subcategory_id, user_id)
    _ensure_unique_subcategory(sub.category, body.name, exclude_id=sub.id)
    sub.name = body.name
    return _save(db, sub)


@router.delete("/subcategories/{subcategory_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_subcategory(
    subcategory_id: int, db: Session = Depends(get_db), user_id: int = Depends(current_user_id)
):
    """Transactions that used it keep their category but lose the subcategory."""
    return _delete(db, _get_subcategory(db, subcategory_id, user_id))


# ---------- Accounts ----------


@router.get("/accounts", response_model=list[AccountOut])
def list_accounts(db: Session = Depends(get_db), user_id: int = Depends(current_user_id)):
    return _list(db, Account, user_id)


@router.post("/accounts", response_model=AccountOut, status_code=status.HTTP_201_CREATED)
def create_account(body: NameIn, db: Session = Depends(get_db), user_id: int = Depends(current_user_id)):
    _ensure_unique(db, Account, user_id, body.name, "Account")
    return _save(db, Account(user_id=user_id, name=body.name))


@router.patch("/accounts/{account_id}", response_model=AccountOut)
def update_account(
    account_id: int, body: AccountUpdate, db: Session = Depends(get_db), user_id: int = Depends(current_user_id)
):
    """Rename, and/or set the opening balance (which also marks it as set)."""
    account = _get(db, Account, account_id, user_id, "Account")
    if body.name is not None:
        _ensure_unique(db, Account, user_id, body.name, "Account", exclude_id=account.id)
        account.name = body.name
    if body.opening_balance is not None:
        account.opening_balance_paise = to_paise(body.opening_balance)
        account.opening_balance_set = True
    return _save(db, account)


@router.delete("/accounts/{account_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_account(account_id: int, db: Session = Depends(get_db), user_id: int = Depends(current_user_id)):
    """Refused while transactions use the account, since removing it would change balances."""
    account = _get(db, Account, account_id, user_id, "Account")
    used = db.scalar(
        select(func.count())
        .select_from(Transaction)
        .where(or_(Transaction.account_id == account.id, Transaction.to_account_id == account.id))
    )
    if used:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            f'"{account.name}" is used by {used} transaction{"" if used == 1 else "s"}. '
            "Delete or change those first.",
        )
    return _delete(db, account)


# ---------- Payment modes ----------


@router.get("/payment-modes", response_model=list[PaymentModeOut])
def list_payment_modes(db: Session = Depends(get_db), user_id: int = Depends(current_user_id)):
    return _list(db, PaymentMode, user_id)


@router.post("/payment-modes", response_model=PaymentModeOut, status_code=status.HTTP_201_CREATED)
def create_payment_mode(
    body: PaymentModeIn, db: Session = Depends(get_db), user_id: int = Depends(current_user_id)
):
    _ensure_unique(db, PaymentMode, user_id, body.name, "Payment mode")
    return _save(db, PaymentMode(user_id=user_id, name=body.name, uses_app=body.uses_app))


@router.patch("/payment-modes/{mode_id}", response_model=PaymentModeOut)
def update_payment_mode(
    mode_id: int, body: PaymentModeUpdate, db: Session = Depends(get_db), user_id: int = Depends(current_user_id)
):
    mode = _get(db, PaymentMode, mode_id, user_id, "Payment mode")
    if body.name is not None:
        _ensure_unique(db, PaymentMode, user_id, body.name, "Payment mode", exclude_id=mode.id)
        mode.name = body.name
    if body.uses_app is not None:
        mode.uses_app = body.uses_app
    return _save(db, mode)


@router.delete("/payment-modes/{mode_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_payment_mode(mode_id: int, db: Session = Depends(get_db), user_id: int = Depends(current_user_id)):
    return _delete(db, _get(db, PaymentMode, mode_id, user_id, "Payment mode"))


# ---------- Payment apps ----------


@router.get("/payment-apps", response_model=list[NamedOut])
def list_payment_apps(db: Session = Depends(get_db), user_id: int = Depends(current_user_id)):
    return _list(db, PaymentApp, user_id)


@router.post("/payment-apps", response_model=NamedOut, status_code=status.HTTP_201_CREATED)
def create_payment_app(body: NameIn, db: Session = Depends(get_db), user_id: int = Depends(current_user_id)):
    _ensure_unique(db, PaymentApp, user_id, body.name, "Payment app")
    return _save(db, PaymentApp(user_id=user_id, name=body.name))


@router.patch("/payment-apps/{app_id}", response_model=NamedOut)
def rename_payment_app(
    app_id: int, body: NameIn, db: Session = Depends(get_db), user_id: int = Depends(current_user_id)
):
    return _rename(db, PaymentApp, app_id, body, user_id, "Payment app")


@router.delete("/payment-apps/{app_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_payment_app(app_id: int, db: Session = Depends(get_db), user_id: int = Depends(current_user_id)):
    return _delete(db, _get(db, PaymentApp, app_id, user_id, "Payment app"))


# ---------- Income sources ----------


@router.get("/income-sources", response_model=list[NamedOut])
def list_income_sources(db: Session = Depends(get_db), user_id: int = Depends(current_user_id)):
    return _list(db, IncomeSource, user_id)


@router.post("/income-sources", response_model=NamedOut, status_code=status.HTTP_201_CREATED)
def create_income_source(body: NameIn, db: Session = Depends(get_db), user_id: int = Depends(current_user_id)):
    _ensure_unique(db, IncomeSource, user_id, body.name, "Income source")
    return _save(db, IncomeSource(user_id=user_id, name=body.name))


@router.patch("/income-sources/{source_id}", response_model=NamedOut)
def rename_income_source(
    source_id: int, body: NameIn, db: Session = Depends(get_db), user_id: int = Depends(current_user_id)
):
    return _rename(db, IncomeSource, source_id, body, user_id, "Income source")


@router.delete("/income-sources/{source_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_income_source(source_id: int, db: Session = Depends(get_db), user_id: int = Depends(current_user_id)):
    return _delete(db, _get(db, IncomeSource, source_id, user_id, "Income source"))
