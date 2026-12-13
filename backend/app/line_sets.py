"""Saving a set of transactions that belong together (an invoice's lines, or a group of items) in one go.

The set becomes exactly the given lines, all or none, so saving again never duplicates anything:
a line with `id` updates that transaction (it must already be in the set), a line without `id` is
created, and transactions in the set that aren't listed are deleted. Every line follows the same
rules as POST /transactions; errors name the line: {"field": "lines[2].itemPurpose", "message": "Line 3: …"}.
"""

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from .models import Transaction
from .routers.transactions import validate
from .schemas import InvoiceLineIn, to_paise


def replace_lines(
    db: Session,
    user_id: int,
    current: list[Transaction],
    body: list[InvoiceLineIn],
    link: dict,
    owner: str,
) -> tuple[list[Transaction], int, int]:
    """Makes `current` exactly `body`. `link` is set on new transactions (e.g. {"group_id": 3});
    `owner` names the set in errors ("invoice", "group"). Commits, and returns
    (the saved transactions in order, how many were updated, how many were deleted)."""
    if not body:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Add at least one line.")

    existing = {tx.id: tx for tx in current}
    problems = []
    seen_ids: set[int] = set()
    for index, line in enumerate(body):
        if line.id is not None:
            if line.id not in existing:
                problems.append(
                    {"field": f"lines[{index}].id", "message": f"Line {index + 1}: that transaction isn't from this {owner}."}
                )
            elif line.id in seen_ids:
                problems.append({"field": f"lines[{index}].id", "message": f"Line {index + 1}: listed twice."})
            seen_ids.add(line.id)
        try:
            validate(db, line, user_id)
        except HTTPException as err:
            problems += [
                {"field": f"lines[{index}].{p['field']}", "message": f"Line {index + 1}: {p['message']}"}
                for p in err.detail
            ]
    if problems:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, problems)

    saved = []
    for line in body:
        values = line.model_dump(exclude={"amount", "id"})
        if line.id is not None:
            tx = existing[line.id]
            for key, value in values.items():
                setattr(tx, key, value)
            tx.amount_paise = to_paise(line.amount)
        else:
            tx = Transaction(user_id=user_id, **link, **values, amount_paise=to_paise(line.amount))
            db.add(tx)
        saved.append(tx)
    removed = [tx for tx_id, tx in existing.items() if tx_id not in seen_ids]
    for tx in removed:
        db.delete(tx)
    db.commit()
    for tx in saved:
        db.refresh(tx)
    return saved, len(seen_ids), len(removed)
