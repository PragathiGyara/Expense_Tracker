"""Request and response shapes. JSON uses camelCase to match the web app's TypeScript types."""

import datetime as dt
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import AfterValidator, AliasChoices, BaseModel, ConfigDict, Field, StringConstraints
from pydantic.alias_generators import to_camel


class CamelModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, from_attributes=True)


CurrencySymbol = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=4)]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=50)]
# Rupees with at most 2 decimals, e.g. 250 or 99.50. Stored as paise.
Amount = Annotated[Decimal, Field(gt=0, max_digits=12, decimal_places=2)]


def _as_utc(value: dt.datetime) -> dt.datetime:
    """SQLite gives times back without a timezone; they are stored in UTC, so say so in the JSON."""
    return value.replace(tzinfo=dt.timezone.utc) if value.tzinfo is None else value


# A stored time, sent as e.g. "2026-12-12T04:40:16Z" so browsers read it in the right timezone.
UtcDatetime = Annotated[dt.datetime, AfterValidator(_as_utc)]


def to_paise(amount: Decimal) -> int:
    return int(amount * 100)


# ---------- Login ----------


class Credentials(CamelModel):
    user_id: Annotated[
        str,
        StringConstraints(strip_whitespace=True, min_length=3, max_length=30, pattern=r"^[A-Za-z0-9_.-]+$"),
        Field(description="3–30 letters, digits, '.', '_' or '-'"),
    ]
    password: Annotated[str, StringConstraints(min_length=4, max_length=100)]


class UserOut(CamelModel):
    id: int
    # Stored in the users.username column.
    user_id: str = Field(validation_alias=AliasChoices("username", "user_id", "userId"))


# ---------- Preferences ----------


class PreferencesOut(CamelModel):
    currency_symbol: str
    salary_at_month_end: bool


class PreferencesUpdate(CamelModel):
    """Only the fields that are sent are changed."""

    currency_symbol: CurrencySymbol | None = None
    salary_at_month_end: bool | None = None


# ---------- Lists used by the Add Transaction form ----------


class NameIn(CamelModel):
    name: Name


class NamedOut(CamelModel):
    id: int
    name: str


class SubcategoryOut(NamedOut):
    pass


class CategoryIn(CamelModel):
    name: Name
    kind: Literal["expense", "income"]


class CategoryOrder(CamelModel):
    """Every one of the user's category ids, in the order to show them."""

    ids: list[int]


class CategoryOut(NamedOut):
    kind: Literal["expense", "income"]
    subcategories: list[SubcategoryOut]


class AccountOut(NamedOut):
    opening_balance: float
    opening_balance_set: bool


class AccountUpdate(CamelModel):
    """Only the fields that are sent are changed."""

    name: Name | None = None
    # Can be zero or negative (an overdrawn account), unlike transaction amounts.
    opening_balance: Annotated[Decimal, Field(max_digits=12, decimal_places=2)] | None = None


class PaymentModeIn(CamelModel):
    name: Name
    uses_app: bool = False


class PaymentModeUpdate(CamelModel):
    name: Name | None = None
    uses_app: bool | None = None


class PaymentModeOut(NamedOut):
    uses_app: bool


# ---------- Transactions ----------

# "sent" / "received": money given to or from family and friends. It moves account balances
# but is neither spending nor income.
TransactionType = Literal["expense", "income", "transfer", "sent", "received"]


class TransactionIn(CamelModel):
    """Which fields are required or allowed depends on `type`; see routers/transactions.py."""

    type: TransactionType
    amount: Amount
    date: dt.date
    category_id: int | None = None
    subcategory_id: int | None = None
    item_purpose: Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)] = ""
    payee: Annotated[str, StringConstraints(strip_whitespace=True, max_length=100)] = ""
    income_source_id: int | None = None
    payment_mode_id: int | None = None
    payment_app_id: int | None = None
    account_id: int | None = None
    to_account_id: int | None = None


class TransactionOut(CamelModel):
    id: int
    user_id: int
    type: TransactionType
    amount: float
    date: dt.date
    category_id: int | None
    subcategory_id: int | None
    item_purpose: str
    payee: str
    income_source_id: int | None
    payment_mode_id: int | None
    payment_app_id: int | None
    account_id: int | None
    to_account_id: int | None
    invoice_id: int | None
    group_id: int | None
    created_at: UtcDatetime
    updated_at: UtcDatetime


# ---------- Invoices ----------


InvoiceName = Annotated[str, StringConstraints(strip_whitespace=True, max_length=100)]


class InvoiceUpdate(CamelModel):
    # Empty clears it, so the file name shows again.
    name: InvoiceName


class InvoiceLineIn(TransactionIn):
    """One reviewed line of an invoice. With `id` it edits that saved transaction; without, it's new."""

    id: int | None = None


class InvoiceOut(CamelModel):
    id: int
    filename: str
    name: str
    content_type: str
    size_bytes: int
    # uploaded | read | unreadable | added (while transactions saved from it exist)
    status: str = Field(validation_alias=AliasChoices("current_status", "status"))
    created_at: UtcDatetime
    # The suggestion once read: merchant, date, total, currency, paymentMode, notes, isInvoice,
    # and lines of {item, amount, category, subcategory}. Already camelCase.
    reading: dict | None
    added_count: int
    # The transactions saved from it, oldest first.
    transaction_ids: list[int]
