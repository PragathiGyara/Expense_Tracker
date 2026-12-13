"""Database tables.

Money is stored as whole paise (₹99.50 → 9950) so sums never pick up rounding errors.
The API converts to and from rupees.
"""

import json
from datetime import date, datetime, timezone

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base

DEFAULT_USER_ID = 1


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    """There is a single user (id 1) until login is added."""

    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    username: Mapped[str] = mapped_column(String(50), unique=True)
    # Filled in when login is added.
    password_hash: Mapped[str | None] = mapped_column(String(255), default=None)


class Preferences(Base):
    """App-wide preferences. There is a single row (id = 1)."""

    __tablename__ = "preferences"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    currency_symbol: Mapped[str] = mapped_column(String(4), default="₹")
    # Salary arrives on the last day of the month, so each month starts on the previous month's last day.
    salary_at_month_end: Mapped[bool] = mapped_column(Boolean, default=False)


class UserOwned:
    """Columns shared by every per-user table."""

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), default=DEFAULT_USER_ID, index=True)


class Account(UserOwned, Base):
    __tablename__ = "accounts"
    __table_args__ = (UniqueConstraint("user_id", "name"),)

    name: Mapped[str] = mapped_column(String(50))
    opening_balance_paise: Mapped[int] = mapped_column(Integer, default=0)
    # True once the user has chosen an opening balance (even ₹0), so the app stops asking.
    opening_balance_set: Mapped[bool] = mapped_column(Boolean, default=False)

    @property
    def opening_balance(self) -> float:
        return self.opening_balance_paise / 100


class Category(UserOwned, Base):
    __tablename__ = "categories"
    __table_args__ = (UniqueConstraint("user_id", "name"),)

    name: Mapped[str] = mapped_column(String(50))
    kind: Mapped[str] = mapped_column(String(10))  # "expense" | "income"
    # Where it shows in the lists; the user can reorder. Ties (e.g. before any reordering) go by id.
    position: Mapped[int] = mapped_column(Integer, default=0)

    subcategories: Mapped[list["Subcategory"]] = relationship(
        back_populates="category", cascade="all, delete-orphan", order_by="Subcategory.id"
    )


class Subcategory(Base):
    __tablename__ = "subcategories"
    __table_args__ = (UniqueConstraint("category_id", "name"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    category_id: Mapped[int] = mapped_column(ForeignKey("categories.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(50))

    category: Mapped[Category] = relationship(back_populates="subcategories")


class PaymentMode(UserOwned, Base):
    __tablename__ = "payment_modes"
    __table_args__ = (UniqueConstraint("user_id", "name"),)

    name: Mapped[str] = mapped_column(String(50))
    # When true, the form asks which payment app was used.
    uses_app: Mapped[bool] = mapped_column(Boolean, default=False)


class PaymentApp(UserOwned, Base):
    __tablename__ = "payment_apps"
    __table_args__ = (UniqueConstraint("user_id", "name"),)

    name: Mapped[str] = mapped_column(String(50))


class IncomeSource(UserOwned, Base):
    """Who income is received from (employer, client…)."""

    __tablename__ = "income_sources"
    __table_args__ = (UniqueConstraint("user_id", "name"),)

    name: Mapped[str] = mapped_column(String(50))


class Transaction(UserOwned, Base):
    __tablename__ = "transactions"

    type: Mapped[str] = mapped_column(String(10), index=True)  # "expense" | "income" | "transfer" | "sent" | "received"
    amount_paise: Mapped[int] = mapped_column(Integer)
    date: Mapped[date] = mapped_column(Date, index=True)

    category_id: Mapped[int | None] = mapped_column(ForeignKey("categories.id", ondelete="SET NULL"))
    subcategory_id: Mapped[int | None] = mapped_column(ForeignKey("subcategories.id", ondelete="SET NULL"))
    # Expense: what it was for (required). Transfer: optional note. Income: not used.
    item_purpose: Mapped[str] = mapped_column(String(200), default="")
    # Expense only: person or merchant paid.
    payee: Mapped[str] = mapped_column(String(100), default="")
    # Income only: "Received from".
    income_source_id: Mapped[int | None] = mapped_column(ForeignKey("income_sources.id", ondelete="SET NULL"))
    payment_mode_id: Mapped[int | None] = mapped_column(ForeignKey("payment_modes.id", ondelete="SET NULL"))
    payment_app_id: Mapped[int | None] = mapped_column(ForeignKey("payment_apps.id", ondelete="SET NULL"))
    # Expense: paid from. Income: received into. Transfer: from.
    account_id: Mapped[int | None] = mapped_column(ForeignKey("accounts.id", ondelete="RESTRICT"))
    # Transfer only: destination account.
    to_account_id: Mapped[int | None] = mapped_column(ForeignKey("accounts.id", ondelete="RESTRICT"))

    # Set when the transaction was saved from an invoice; reviewing that invoice again edits it.
    invoice_id: Mapped[int | None] = mapped_column(ForeignKey("invoices.id", ondelete="SET NULL"), default=None, index=True)
    # Set when it was added as one of several items together (see TransactionGroup).
    group_id: Mapped[int | None] = mapped_column(
        ForeignKey("transaction_groups.id", ondelete="SET NULL"), default=None, index=True
    )

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    @property
    def amount(self) -> float:
        return self.amount_paise / 100


class TransactionGroup(UserOwned, Base):
    """Expenses added together as one group of items (e.g. one shopping trip), shown together in History."""

    __tablename__ = "transaction_groups"

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    transactions: Mapped[list["Transaction"]] = relationship(viewonly=True, order_by="Transaction.id")


class Invoice(UserOwned, Base):
    """An uploaded bill (a PDF). The file itself is kept on disk, see routers/invoices.py.

    `status` is "uploaded", "read" (suggested lines are in `reading`) or "unreadable". The API reports
    "added" instead while any transaction saved from it still exists (`current_status`).
    """

    __tablename__ = "invoices"

    filename: Mapped[str] = mapped_column(String(255))  # the uploaded file's own name, kept as it was
    name: Mapped[str] = mapped_column(String(100), default="")  # optional name the user gives it, e.g. "Dec groceries"
    stored_name: Mapped[str] = mapped_column(String(64), unique=True)  # name on disk, chosen by us
    content_type: Mapped[str] = mapped_column(String(50))
    size_bytes: Mapped[int] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(20), default="uploaded")
    # The suggested transactions as JSON (see invoice_reader.read_pdf); empty until read.
    reading_json: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    transactions: Mapped[list["Transaction"]] = relationship(viewonly=True, order_by="Transaction.id")

    @property
    def transaction_ids(self) -> list[int]:
        return [tx.id for tx in self.transactions]

    @property
    def added_count(self) -> int:
        return len(self.transactions)

    @property
    def current_status(self) -> str:
        return "added" if self.transactions else self.status

    @property
    def reading(self) -> dict | None:
        return json.loads(self.reading_json) if self.reading_json else None
