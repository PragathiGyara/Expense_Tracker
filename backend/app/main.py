"""Expense Tracker API. Run with: fastapi dev app/main.py"""

import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .database import Base, SessionLocal, engine
from .routers import lists, preferences, transactions
from .seed import seed_defaults


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Creates any missing tables. Fine while the schema only grows; migrations come later if needed.
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        seed_defaults(db)
    yield


app = FastAPI(title="Expense Tracker API", version="0.1.0", lifespan=lifespan)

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


app.include_router(preferences.router)
app.include_router(lists.router)
app.include_router(transactions.router)
