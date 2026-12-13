"""Database connection and session handling."""

import os
from collections.abc import Iterator
from pathlib import Path

from sqlalchemy import create_engine, event, inspect, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

# SQLite file next to the backend folder by default; override with DATABASE_URL.
DEFAULT_DB_PATH = Path(__file__).resolve().parent.parent / "expense_tracker.db"
DATABASE_URL = os.environ.get("DATABASE_URL", f"sqlite:///{DEFAULT_DB_PATH}")

engine = create_engine(
    DATABASE_URL,
    # FastAPI may use the connection from a different thread than the one that opened it.
    connect_args={"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {},
)


@event.listens_for(engine, "connect")
def _enable_sqlite_foreign_keys(dbapi_connection, _record):
    """SQLite ignores foreign keys unless asked; later steps rely on them."""
    if DATABASE_URL.startswith("sqlite"):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def get_db() -> Iterator[Session]:
    """FastAPI dependency: one session per request."""
    with SessionLocal() as session:
        yield session


# Columns added after their table was first created. create_all() only makes missing tables,
# so existing databases get these added on startup. Each needs a default for the rows already there.
ADDED_COLUMNS = [
    ("invoices", "name", "VARCHAR(100) NOT NULL DEFAULT ''"),
    ("invoices", "reading_json", "TEXT NOT NULL DEFAULT ''"),
    ("invoices", "added_count", "INTEGER NOT NULL DEFAULT 0"),  # no longer used; counted from transactions
    ("transactions", "invoice_id", "INTEGER REFERENCES invoices(id) ON DELETE SET NULL"),
    ("categories", "position", "INTEGER NOT NULL DEFAULT 0"),
    ("transactions", "group_id", "INTEGER REFERENCES transaction_groups(id) ON DELETE SET NULL"),
]


def add_missing_columns() -> list[str]:
    """Adds any ADDED_COLUMNS an existing database lacks. Returns what was added."""
    inspector = inspect(engine)
    added = []
    with engine.begin() as conn:
        for table, column, ddl in ADDED_COLUMNS:
            if not inspector.has_table(table):
                continue
            if column not in {c["name"] for c in inspector.get_columns(table)}:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {ddl}"))
                added.append(f"{table}.{column}")
    return added
