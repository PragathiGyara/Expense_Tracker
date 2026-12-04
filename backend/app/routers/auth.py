"""Sign up and log in.

Deliberately simple: the user ID and password are checked against the users table and the
result is returned. There are no sessions or tokens; the web app remembers who logged in and
sends their id in the X-User-Id header (see deps.py).
"""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..logging_setup import logger
from ..models import User
from ..passwords import hash_password, verify_password
from ..schemas import Credentials, UserOut
from ..seed import seed_lists

router = APIRouter(prefix="/auth", tags=["auth"])


def _find(db: Session, user_id: str) -> User | None:
    """User IDs are matched ignoring case."""
    return db.scalar(select(User).where(func.lower(User.username) == user_id.lower()))


@router.post("/signup", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def sign_up(body: Credentials, db: Session = Depends(get_db)):
    if _find(db, body.user_id) is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, f'The user ID "{body.user_id}" is taken. Choose another, or log in.')
    user = User(username=body.user_id, password_hash=hash_password(body.password))
    db.add(user)
    db.flush()
    seed_lists(db, user.id)  # every new user starts with the default categories, accounts, etc.
    db.commit()
    logger.info('Signed up "%s" (id %s)', user.username, user.id)
    return user


@router.post("/login", response_model=UserOut)
def log_in(body: Credentials, db: Session = Depends(get_db)):
    user = _find(db, body.user_id)
    if user is None or not verify_password(body.password, user.password_hash):
        # Same message either way, so it doesn't reveal which user IDs exist.
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Wrong user ID or password.")
    logger.info('Logged in "%s" (id %s)', user.username, user.id)
    return user
