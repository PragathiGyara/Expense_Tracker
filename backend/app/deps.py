"""Shared request dependencies."""

from fastapi import Depends, Header, HTTPException, status
from sqlalchemy.orm import Session

from .database import get_db
from .models import DEFAULT_USER_ID, User


def current_user_id(
    x_user_id: int | None = Header(None, description="Id of the logged-in user (from /auth/login). Defaults to 1."),
    db: Session = Depends(get_db),
) -> int:
    """Whose data a request reads and writes.

    The web app sends the id it got from logging in. Nothing checks that the caller really is that
    user. That's intentional for now: login only decides which data you see.
    """
    if x_user_id is None:
        return DEFAULT_USER_ID
    if db.get(User, x_user_id) is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, f"User {x_user_id} does not exist. Log in again.")
    return x_user_id
