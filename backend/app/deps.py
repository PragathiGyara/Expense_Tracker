"""Shared request dependencies."""

from .models import DEFAULT_USER_ID


def current_user_id() -> int:
    """The signed-in user. Always user 1 until login is added; then only this function changes."""
    return DEFAULT_USER_ID
