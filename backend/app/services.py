import calendar
from collections import defaultdict
from datetime import date
from decimal import Decimal

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .models import Account, Category, Transaction

DEFAULT_CATEGORIES = [
    ("Salário", "receita", "#10b981"),
    ("Freelance", "receita", "#14b8a6"),
    ("Rendimentos", "receita", "#0ea5e9"),
    ("Outras receitas", "receita", "#64748b"),
    ("Moradia", "despesa", "#6366f1"),
    ("Alimentação", "despesa", "#f59e0b"),
    ("Transporte", "despesa", "#3b82f6"),
    ("Saúde", "despesa", "#ef4444"),
    ("Educação", "despesa", "#8b5cf6"),
    ("Lazer", "despesa", "#ec4899"),
    ("Assinaturas", "despesa", "#06b6d4"),
    ("Compras", "despesa", "#f97316"),
    ("Impostos e taxas", "despesa", "#78716c"),
    ("Outras despesas", "despesa", "#94a3b8"),
]


def seed_defaults(db: Session, household_id: int, user_id: int | None = None) -> None:
    for name, kind, color in DEFAULT_CATEGORIES:
        db.add(Category(household_id=household_id, user_id=user_id, name=name, kind=kind, color=color))
    db.add(Account(household_id=household_id, user_id=user_id, name="Carteira", type="carteira", color="#10b981"))


def month_range(month: str) -> tuple[date, date]:
    """'2026-12' -> (2026-12-01, 2027-01-01) — intervalo semiaberto."""
    year, mon = map(int, month.split("-"))
    start = date(year, mon, 1)
    return start, add_months(start, 1)


def add_months(d: date, n: int) -> date:
    total = d.year * 12 + (d.month - 1) + n
    year, mon = divmod(total, 12)
    mon += 1
    day = min(d.day, calendar.monthrange(year, mon)[1])
    return date(year, mon, day)


def account_balances(db: Session, household_id: int) -> dict[int, Decimal]:
    """Saldo de caixa: saldo inicial + lançamentos já pagos/recebidos."""
    balances: dict[int, Decimal] = defaultdict(Decimal)
    for acc_id, initial in db.execute(
        select(Account.id, Account.initial_balance).where(Account.household_id == household_id)
    ):
        balances[acc_id] = initial

    paid = (Transaction.household_id == household_id, Transaction.paid.is_(True))
    for acc_id, tx_type, total in db.execute(
        select(Transaction.account_id, Transaction.type, func.sum(Transaction.amount))
        .where(*paid)
        .group_by(Transaction.account_id, Transaction.type)
    ):
        balances[acc_id] += total if tx_type == "receita" else -total

    for acc_id, total in db.execute(
        select(Transaction.destination_account_id, func.sum(Transaction.amount))
        .where(*paid, Transaction.type == "transferencia")
        .group_by(Transaction.destination_account_id)
    ):
        balances[acc_id] += total

    return balances


def get_owned(db: Session, model, obj_id: int, household_id: int, label: str):
    """Busca um registro garantindo que pertence à família do usuário logado."""
    obj = db.get(model, obj_id)
    if obj is None or obj.household_id != household_id:
        raise HTTPException(404, f"{label} não encontrada")
    return obj
