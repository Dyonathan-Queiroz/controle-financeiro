from decimal import Decimal

from fastapi import APIRouter, Query, status
from sqlalchemy import func, select

from ..deps import DB, CurrentUser
from ..models import Budget, Category, Transaction
from ..schemas import BudgetCopyIn, BudgetIn, BudgetRow
from ..services import get_owned, month_range

router = APIRouter(prefix="/budgets", tags=["budgets"])

MONTH = Query(..., pattern=r"^\d{4}-(0[1-9]|1[0-2])$")


@router.get("", response_model=list[BudgetRow])
def list_budgets(user: CurrentUser, db: DB, month: str = MONTH):
    start, end = month_range(month)
    budgets = dict(
        db.execute(
            select(Budget.category_id, Budget.amount).where(Budget.household_id == user.household_id, Budget.month == start)
        ).all()
    )
    # Gasto por competência (pago ou pendente) no mês
    spent = dict(
        db.execute(
            select(Transaction.category_id, func.sum(Transaction.amount))
            .where(
                Transaction.household_id == user.household_id,
                Transaction.type == "despesa",
                Transaction.date >= start,
                Transaction.date < end,
            )
            .group_by(Transaction.category_id)
        ).all()
    )
    cats = db.scalars(
        select(Category).where(Category.household_id == user.household_id, Category.kind == "despesa").order_by(Category.name)
    )
    return [
        BudgetRow(
            category_id=c.id,
            name=c.name,
            color=c.color,
            budget=budgets.get(c.id, Decimal("0")),
            spent=spent.get(c.id, Decimal("0")),
        )
        for c in cats
    ]


@router.put("", status_code=status.HTTP_204_NO_CONTENT)
def set_budget(data: BudgetIn, user: CurrentUser, db: DB):
    get_owned(db, Category, data.category_id, user.household_id, "Categoria")
    start, _ = month_range(data.month)
    existing = db.scalar(
        select(Budget).where(
            Budget.household_id == user.household_id, Budget.category_id == data.category_id, Budget.month == start
        )
    )
    if data.amount == 0:
        if existing:
            db.delete(existing)
    elif existing:
        existing.amount = data.amount
    else:
        db.add(Budget(household_id=user.household_id,user_id=user.id, category_id=data.category_id, month=start, amount=data.amount))
    db.commit()


@router.post("/copy", status_code=status.HTTP_204_NO_CONTENT)
def copy_budgets(data: BudgetCopyIn, user: CurrentUser, db: DB):
    src, _ = month_range(data.from_month)
    dst, _ = month_range(data.to_month)
    already = set(
        db.scalars(select(Budget.category_id).where(Budget.household_id == user.household_id, Budget.month == dst))
    )
    for b in db.scalars(select(Budget).where(Budget.household_id == user.household_id, Budget.month == src)):
        if b.category_id not in already:
            db.add(Budget(household_id=user.household_id,user_id=user.id, category_id=b.category_id, month=dst, amount=b.amount))
    db.commit()
