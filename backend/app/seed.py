"""Starter data: the default user, and the same starter lists the web app ships with."""

from sqlalchemy.orm import Session

from .models import DEFAULT_USER_ID, Account, Category, PaymentApp, PaymentMode, Subcategory, User

DEFAULT_CATEGORIES = [
    ("Food", "expense", ["Breakfast", "Lunch", "Dinner", "Snacks"]),
    ("Travel", "expense", ["Fuel", "Cab", "Bus / Train"]),
    ("Shopping", "expense", ["Groceries", "Clothes"]),
    ("Bills", "expense", ["Electricity", "Phone", "Internet", "Rent"]),
    ("Salary", "income", []),
    ("Freelance", "income", []),
    ("Interest", "income", []),
    ("Gifts", "income", []),
]
DEFAULT_ACCOUNTS = ["SBI", "HDFC", "Wallet"]
DEFAULT_PAYMENT_MODES = [("Online", True), ("Cash", False)]
DEFAULT_PAYMENT_APPS = ["Google Pay", "PhonePe"]


def seed_lists(db: Session, user_id: int) -> None:
    """Gives a user the starter categories, accounts and payment options. Does not commit."""
    for name, kind, subs in DEFAULT_CATEGORIES:
        db.add(Category(user_id=user_id, name=name, kind=kind, subcategories=[Subcategory(name=s) for s in subs]))
    db.add_all(Account(user_id=user_id, name=name) for name in DEFAULT_ACCOUNTS)
    db.add_all(PaymentMode(user_id=user_id, name=name, uses_app=uses_app) for name, uses_app in DEFAULT_PAYMENT_MODES)
    db.add_all(PaymentApp(user_id=user_id, name=name) for name in DEFAULT_PAYMENT_APPS)


def seed_defaults(db: Session) -> None:
    """Creates user 1 (used when a request names no user). Does nothing if it already exists."""
    if db.get(User, DEFAULT_USER_ID) is not None:
        return
    db.add(User(id=DEFAULT_USER_ID, username="me"))
    db.flush()  # the user row must exist before rows that point to it
    seed_lists(db, DEFAULT_USER_ID)
    db.commit()
