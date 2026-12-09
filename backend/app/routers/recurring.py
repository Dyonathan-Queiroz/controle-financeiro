from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import select

from ..deps import DB, CurrentUser
from ..models import Account, Category, RecurringItem, Transaction
from ..schemas import RecurringIn, RecurringOut
from ..services import get_owned, month_range

router = APIRouter(prefix="/recurring", tags=["planejamento"])

MONTH_RE = r"^\d{4}-(0[1-9]|1[0-2])$"


def _validate(db, household_id: int, data: RecurringIn) -> None:
    get_owned(db, Account, data.account_id, household_id, "Conta")
    if data.category_id is not None:
        cat = get_owned(db, Category, data.category_id, household_id, "Categoria")
        if cat.kind != data.type:
            raise HTTPException(422, f"A categoria escolhida não é de {data.type}")


@router.get("", response_model=list[RecurringOut])
def list_recurring(user: CurrentUser, db: DB):
    return db.scalars(
        select(RecurringItem)
        .where(RecurringItem.household_id == user.household_id)
        .order_by(RecurringItem.type.desc(), RecurringItem.day, RecurringItem.description)
    ).all()


@router.post("", response_model=RecurringOut, status_code=status.HTTP_201_CREATED)
def create_recurring(data: RecurringIn, user: CurrentUser, db: DB):
    _validate(db, user.household_id, data)
    item = RecurringItem(household_id=user.household_id, user_id=user.id, **data.model_dump())
    db.add(item)
    db.commit()
    return item


@router.put("/{item_id}", response_model=RecurringOut)
def update_recurring(item_id: int, data: RecurringIn, user: CurrentUser, db: DB):
    item = get_owned(db, RecurringItem, item_id, user.household_id, "Despesa fixa")
    _validate(db, user.household_id, data)
    for k, v in data.model_dump().items():
        setattr(item, k, v)
    db.commit()
    return item


@router.delete("/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_recurring(item_id: int, user: CurrentUser, db: DB):
    # Os lançamentos já feitos a partir dela continuam existindo.
    item = get_owned(db, RecurringItem, item_id, user.household_id, "Despesa fixa")
    db.delete(item)
    db.commit()


@router.get("/launched", response_model=dict[str, list[int]])
def launched(user: CurrentUser, db: DB, months: str = Query(..., max_length=200)):
    """Para cada mês (AAAA-MM, separados por vírgula), os ids das fixas que já foram lançadas."""
    import re

    result: dict[str, list[int]] = {}
    for month in months.split(","):
        if not re.fullmatch(MONTH_RE, month):
            raise HTTPException(422, f"Mês inválido: {month}")
        start, end = month_range(month)
        result[month] = sorted(
            set(
                db.scalars(
                    select(Transaction.recurring_id).where(
                        Transaction.household_id == user.household_id,
                        Transaction.recurring_id.is_not(None),
                        Transaction.date >= start,
                        Transaction.date < end,
                    )
                )
            )
        )
    return result
