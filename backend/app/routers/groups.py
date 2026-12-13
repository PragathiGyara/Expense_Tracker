"""Groups of expenses added together, e.g. several items bought on one shopping trip.

Each item is an ordinary transaction with `groupId` set, so it counts, filters and edits like any
other. Saving a group's lines again edits those same transactions (see line_sets.replace_lines), so a
group never produces duplicates.
"""

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import current_user_id
from ..line_sets import replace_lines
from ..logging_setup import logger
from ..models import TransactionGroup
from ..schemas import InvoiceLineIn, TransactionOut

router = APIRouter(prefix="/transaction-groups", tags=["transaction groups"])


def _get_or_404(db: Session, group_id: int, user_id: int) -> TransactionGroup:
    group = db.get(TransactionGroup, group_id)
    if group is None or group.user_id != user_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Group not found.")
    return group


@router.post("", response_model=list[TransactionOut], status_code=status.HTTP_201_CREATED)
def create_group(body: list[InvoiceLineIn], db: Session = Depends(get_db), user_id: int = Depends(current_user_id)):
    """Adds these lines as new transactions in a new group, all or none."""
    group = TransactionGroup(user_id=user_id)
    db.add(group)
    db.flush()
    try:
        saved, _, _ = replace_lines(db, user_id, [], body, {"group_id": group.id}, "group")
    except HTTPException:
        db.rollback()
        raise
    logger.info("Group %s: %d transactions added", group.id, len(saved))
    return saved


@router.put("/{group_id}/transactions", response_model=list[TransactionOut])
def save_group(
    group_id: int,
    body: list[InvoiceLineIn],
    db: Session = Depends(get_db),
    user_id: int = Depends(current_user_id),
):
    """Makes the group's transactions exactly these lines: `id` edits one, no `id` adds one, unlisted ones are deleted."""
    group = _get_or_404(db, group_id, user_id)
    saved, updated, deleted = replace_lines(db, user_id, group.transactions, body, {"group_id": group.id}, "group")
    db.expire(group)
    logger.info("Group %s: %d updated, %d added, %d deleted", group.id, updated, len(saved) - updated, deleted)
    return saved


@router.delete("/{group_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_group(group_id: int, db: Session = Depends(get_db), user_id: int = Depends(current_user_id)):
    """Deletes the group and every transaction in it."""
    group = _get_or_404(db, group_id, user_id)
    for tx in group.transactions:
        db.delete(tx)
    db.delete(group)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
