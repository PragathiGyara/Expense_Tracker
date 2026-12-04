from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Preferences
from ..schemas import PreferencesOut, PreferencesUpdate

router = APIRouter(prefix="/preferences", tags=["preferences"])


def get_or_create_preferences(db: Session) -> Preferences:
    prefs = db.get(Preferences, 1)
    if prefs is None:
        prefs = Preferences(id=1, currency_symbol="₹", salary_at_month_end=False)
        db.add(prefs)
        db.commit()
    return prefs


@router.get("", response_model=PreferencesOut)
def read_preferences(db: Session = Depends(get_db)):
    return get_or_create_preferences(db)


@router.patch("", response_model=PreferencesOut)
def update_preferences(update: PreferencesUpdate, db: Session = Depends(get_db)):
    prefs = get_or_create_preferences(db)
    for field, value in update.model_dump(exclude_unset=True).items():
        if value is not None:
            setattr(prefs, field, value)
    db.commit()
    return prefs
