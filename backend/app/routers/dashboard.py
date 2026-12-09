from decimal import Decimal

from fastapi import APIRouter, Query
from sqlalchemy import func, select

from ..deps import DB, CurrentUser
from ..models import Account, Budget, Category, Transaction
from ..schemas import CategoryTotal, DashboardOut, MonthTotals, PlannedRealized
from ..services import account_balances, add_months, month_range

router = APIRouter(prefix="/dashboard", tags=["dashboard"])

ZERO = Decimal("0")


@router.get("", response_model=DashboardOut)
def summary(user: CurrentUser, db: DB, month: str = Query(..., pattern=r"^\d{4}-(0[1-9]|1[0-2])$")):
    start, end = month_range(month)
    in_month = (Transaction.household_id == user.household_id, Transaction.date >= start, Transaction.date < end)

    # Receitas e despesas do mês: previsto (tudo) x realizado (pago)
    totals = {("receita", True): ZERO, ("receita", False): ZERO, ("despesa", True): ZERO, ("despesa", False): ZERO}
    for tx_type, paid, total in db.execute(
        select(Transaction.type, Transaction.paid, func.sum(Transaction.amount))
        .where(*in_month, Transaction.type.in_(["receita", "despesa"]))
        .group_by(Transaction.type, Transaction.paid)
    ):
        totals[(tx_type, paid)] = total

    inc_real, inc_pend = totals[("receita", True)], totals[("receita", False)]
    exp_real, exp_pend = totals[("despesa", True)], totals[("despesa", False)]
    inc_plan, exp_plan = inc_real + inc_pend, exp_real + exp_pend
    savings_rate = float((inc_real - exp_real) / inc_real * 100) if inc_real > 0 else None

    # Patrimônio (saldos de caixa)
    balances = account_balances(db, user.household_id)
    card_ids = set(
        db.scalars(select(Account.id).where(Account.household_id == user.household_id, Account.type == "cartao_credito"))
    )
    assets = sum((b for a, b in balances.items() if b > 0), ZERO)
    liabilities = -sum((b for a, b in balances.items() if b < 0), ZERO)
    total_balance = sum((b for a, b in balances.items() if a not in card_ids), ZERO)

    # Despesas por categoria (competência)
    by_cat = db.execute(
        select(Category.id, Category.name, Category.color, func.sum(Transaction.amount).label("total"))
        .select_from(Transaction)
        .outerjoin(Category, Category.id == Transaction.category_id)
        .where(*in_month, Transaction.type == "despesa")
        .group_by(Category.id, Category.name, Category.color)
        .order_by(func.sum(Transaction.amount).desc())
    ).all()
    expenses_by_category = [
        CategoryTotal(category_id=cid, name=name or "Sem categoria", color=color or "#94a3b8", amount=total)
        for cid, name, color, total in by_cat
    ]

    # Histórico dos últimos 6 meses
    hist_start = add_months(start, -5)
    month_col = func.date_trunc("month", Transaction.date)
    hist_rows = db.execute(
        select(month_col, Transaction.type, func.sum(Transaction.amount))
        .where(
            Transaction.household_id == user.household_id,
            Transaction.date >= hist_start,
            Transaction.date < end,
            Transaction.type.in_(["receita", "despesa"]),
        )
        .group_by(month_col, Transaction.type)
    ).all()
    hist_map: dict[str, dict[str, Decimal]] = {}
    for m, tx_type, total in hist_rows:
        hist_map.setdefault(m.strftime("%Y-%m"), {})[tx_type] = total
    history = []
    for i in range(6):
        key = add_months(hist_start, i).strftime("%Y-%m")
        h = hist_map.get(key, {})
        history.append(MonthTotals(month=key, income=h.get("receita", ZERO), expense=h.get("despesa", ZERO)))

    budget_total = db.scalar(
        select(func.coalesce(func.sum(Budget.amount), 0)).where(Budget.household_id == user.household_id, Budget.month == start)
    )

    # Pendências até o fim do mês (inclui atrasadas de meses anteriores)
    pending = db.scalars(
        select(Transaction)
        .where(Transaction.household_id == user.household_id, Transaction.paid.is_(False), Transaction.date < end)
        .order_by(Transaction.date, Transaction.id)
        .limit(8)
    ).all()

    return DashboardOut(
        month=month,
        income=PlannedRealized(realized=inc_real, planned=inc_plan),
        expense=PlannedRealized(realized=exp_real, planned=exp_plan),
        result_realized=inc_real - exp_real,
        result_planned=inc_plan - exp_plan,
        savings_rate=savings_rate,
        total_balance=total_balance,
        assets=assets,
        liabilities=liabilities,
        net_worth=assets - liabilities,
        budget_total=budget_total,
        expenses_by_category=expenses_by_category,
        history=history,
        pending=pending,
    )
