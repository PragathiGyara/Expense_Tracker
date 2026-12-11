"""Logging: every API request, every database change, and why requests were rejected.

Logs go to the terminal and to backend/logs/backend.log (rotated at 1 MB, 5 files kept).
Set LOG_LEVEL=DEBUG for more detail, or LOG_FILE= (empty) to turn off the file.
"""

import json
import logging
import os
import time
import uuid
from contextvars import ContextVar
from logging.handlers import RotatingFileHandler
from pathlib import Path

from sqlalchemy import event, inspect
from sqlalchemy.orm import Session

logger = logging.getLogger("expense_tracker")

# Short id of the request being handled, so its database changes can be matched to it.
request_id: ContextVar[str] = ContextVar("request_id", default="-")

MAX_BODY_CHARS = 2000
SECRET_KEYS = ("password", "token", "secret")
DEFAULT_LOG_FILE = Path(__file__).resolve().parent.parent / "logs" / "backend.log"


class _RequestIdFilter(logging.Filter):
    def filter(self, record: logging.LogRecord) -> bool:
        record.request_id = request_id.get()
        return True


def setup_logging() -> None:
    if logger.handlers:  # already set up (e.g. after a reload)
        return
    level = os.environ.get("LOG_LEVEL", "INFO").upper()
    formatter = logging.Formatter("%(asctime)s %(levelname)-7s [%(request_id)s] %(message)s", "%Y-%m-%d %H:%M:%S")

    handlers: list[logging.Handler] = [logging.StreamHandler()]
    log_file = os.environ.get("LOG_FILE", str(DEFAULT_LOG_FILE))
    if log_file:
        Path(log_file).parent.mkdir(parents=True, exist_ok=True)
        handlers.append(RotatingFileHandler(log_file, maxBytes=1_000_000, backupCount=5, encoding="utf-8"))

    for handler in handlers:
        handler.setFormatter(formatter)
        handler.addFilter(_RequestIdFilter())
        logger.addHandler(handler)
    logger.setLevel(level)
    logger.propagate = False

    # Our request log replaces uvicorn's shorter access log.
    logging.getLogger("uvicorn.access").setLevel(logging.WARNING)


# ---------- Helpers ----------


def _is_secret(key) -> bool:
    return isinstance(key, str) and any(s in key.lower() for s in SECRET_KEYS)


def _redact(value):
    if isinstance(value, dict):
        # A validation error about a secret field echoes the rejected value in "input".
        about_secret = any(_is_secret(part) for part in value.get("loc", []) or [])
        return {
            k: "***" if _is_secret(k) or (about_secret and k == "input") else _redact(v) for k, v in value.items()
        }
    if isinstance(value, list):
        return [_redact(v) for v in value]
    return value


def _format_body(raw: bytes) -> str:
    if not raw:
        return ""
    try:
        text = json.dumps(_redact(json.loads(raw)), ensure_ascii=False)
    except (ValueError, UnicodeDecodeError):
        text = raw.decode("utf-8", errors="replace")
    return text if len(text) <= MAX_BODY_CHARS else text[:MAX_BODY_CHARS] + "…(truncated)"


def _caller(headers: dict[str, str]) -> str:
    """Best guess at who sent the request."""
    origin = headers.get("origin", "")
    referer = headers.get("referer", "")
    agent = headers.get("user-agent", "").lower()
    if "/docs" in referer:
        return "API docs page"
    if origin.endswith(":5173") or ":5173/" in referer:
        return f"web app ({origin or referer})"
    if agent.startswith("curl"):
        return "curl"
    if agent == "testclient":
        return "tests"
    if origin:
        return f"browser ({origin})"
    return agent.split("/")[0] or "unknown"


# ---------- Request logging ----------


class RequestLoggingMiddleware:
    """Logs each request (who, what, body) and its result (status, time, and the error if it failed)."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] == "OPTIONS":
            # OPTIONS is the browser's automatic CORS check, not a real call.
            await self.app(scope, receive, send)
            return

        token = request_id.set(uuid.uuid4().hex[:6])
        start = time.perf_counter()
        headers = {k.decode().lower(): v.decode(errors="replace") for k, v in scope["headers"]}
        method, path = scope["method"], scope["path"]
        query = scope.get("query_string", b"").decode()
        target = f"{path}?{query}" if query else path

        # Read the whole body so it can be logged, then hand it on unchanged.
        messages, body = [], b""
        while True:
            message = await receive()
            messages.append(message)
            body += message.get("body", b"")
            if not message.get("more_body"):
                break

        async def replay():
            return messages.pop(0) if messages else await receive()

        if headers.get("content-type", "").startswith("multipart/form-data"):
            body_text = f"<file upload, {len(body):,} bytes>"
        else:
            body_text = _format_body(body)
        logger.info("→ %s %s  from %s%s", method, target, _caller(headers), f"  body={body_text}" if body_text else "")

        status = {"code": 500}
        error_body = bytearray()

        async def send_and_capture(message):
            if message["type"] == "http.response.start":
                status["code"] = message["status"]
            elif message["type"] == "http.response.body" and status["code"] >= 400:
                error_body.extend(message.get("body", b""))
            await send(message)

        try:
            await self.app(scope, replay, send_and_capture)
        except Exception:
            logger.exception("✗ %s %s crashed", method, target)
            raise
        finally:
            ms = (time.perf_counter() - start) * 1000
            code = status["code"]
            if code >= 400:
                level = logging.ERROR if code >= 500 else logging.WARNING
                logger.log(level, "← %s %s %s  %.0fms  reason=%s", code, method, target, ms, _format_body(bytes(error_body)))
            else:
                logger.info("← %s %s %s  %.0fms", code, method, target, ms)
            request_id.reset(token)


# ---------- Database change logging ----------


def _row(obj) -> str:
    """All column values of a row, as readable JSON (secrets hidden)."""
    values = {c.key: getattr(obj, c.key) for c in inspect(obj).mapper.column_attrs}
    return json.dumps(_redact(values), default=str, ensure_ascii=False)


def _changes(obj) -> dict:
    out = {}
    state = inspect(obj)
    columns = {c.key for c in state.mapper.column_attrs}
    for attr in state.attrs:
        if attr.key not in columns:
            continue
        hist = attr.history
        if hist.has_changes():
            old = hist.deleted[0] if hist.deleted else None
            new = hist.added[0] if hist.added else None
            out[attr.key] = "***" if any(k in attr.key for k in SECRET_KEYS) else f"{old} → {new}"
    return out


def _table(obj) -> str:
    return obj.__tablename__


def install_db_logging() -> None:
    """Logs every row inserted, updated or deleted, with its values."""

    @event.listens_for(Session, "before_flush")
    def _collect_updates(session, _ctx, _instances):
        # Changes are only visible before the flush writes them.
        session.info["pending_updates"] = [(o, _changes(o)) for o in session.dirty if session.is_modified(o)]

    @event.listens_for(Session, "after_flush")
    def _log_changes(session, _ctx):
        for obj in session.new:
            logger.info("DB INSERT %s %s", _table(obj), _row(obj))
        for obj, changes in session.info.pop("pending_updates", []):
            if changes:
                logger.info("DB UPDATE %s id=%s %s", _table(obj), getattr(obj, "id", "?"), json.dumps(changes, ensure_ascii=False))
        for obj in session.deleted:
            logger.info("DB DELETE %s %s", _table(obj), _row(obj))
