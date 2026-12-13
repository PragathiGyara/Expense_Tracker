"""Expense Tracker API. Run with: fastapi dev app/main.py"""

import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .database import Base, SessionLocal, add_missing_columns, engine
from .logging_setup import RequestLoggingMiddleware, install_db_logging, logger, setup_logging
from .routers import auth, groups, invoices, lists, preferences, transactions
from .seed import seed_defaults


setup_logging()
install_db_logging()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    logger.info("Starting Expense Tracker API, database: %s", engine.url)
    # Creates any missing tables. Fine while the schema only grows; migrations come later if needed.
    Base.metadata.create_all(engine)
    for column in add_missing_columns():
        logger.info("Added column %s to the existing database", column)
    with SessionLocal() as db:
        seed_defaults(db)
    logger.info("Ready. Try the endpoints at /docs")
    yield
    logger.info("Shutting down")


app = FastAPI(title="Expense Tracker API", version="0.1.0", lifespan=lifespan)

app.add_middleware(RequestLoggingMiddleware)

# The web app's dev server (Vite) runs on a different port, so the browser needs permission to call us.
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.environ.get("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health", tags=["health"])
def health():
    return {"status": "ok"}


app.include_router(auth.router)
app.include_router(preferences.router)
app.include_router(lists.router)
app.include_router(transactions.router)
app.include_router(invoices.router)
app.include_router(groups.router)
