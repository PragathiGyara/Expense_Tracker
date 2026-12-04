"""Creates the default user and the same starter lists the web app ships with."""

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


def seed_defaults(db: Session) -> None:
    """Runs once: does nothing if the default user already exists."""
    if db.get(User, DEFAULT_USER_ID) is not None:
        return

    db.add(User(id=DEFAULT_USER_ID, username="me"))
    db.flush()  # the user row must exist before rows that point to it
    for name, kind, subs in DEFAULT_CATEGORIES:
        db.add(Category(name=name, kind=kind, subcategories=[Subcategory(name=s) for s in subs]))
    db.add_all(Account(name=name) for name in DEFAULT_ACCOUNTS)
    db.add_all(PaymentMode(name=name, uses_app=uses_app) for name, uses_app in DEFAULT_PAYMENT_MODES)
    db.add_all(PaymentApp(name=name) for name in DEFAULT_PAYMENT_APPS)
    db.commit()
