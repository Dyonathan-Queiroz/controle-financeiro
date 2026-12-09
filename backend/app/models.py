from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from .database import Base

MONEY = Numeric(14, 2)


def _household_fk() -> Mapped[int]:
    return mapped_column(ForeignKey("households.id", ondelete="CASCADE"), index=True)


def _author_fk() -> Mapped[int | None]:
    # Quem criou o registro. Se o usuário for removido, os dados da família continuam.
    return mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)


class Household(Base):
    """Família / conta conjunta: todos os membros compartilham os mesmos dados financeiros."""

    __tablename__ = "households"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    username: Mapped[str] = mapped_column(String(50), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    household_id: Mapped[int] = mapped_column(ForeignKey("households.id", ondelete="RESTRICT"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Account(Base):
    """Conta financeira: corrente, poupança, carteira, investimento, cartão de crédito..."""

    __tablename__ = "accounts"

    id: Mapped[int] = mapped_column(primary_key=True)
    household_id: Mapped[int] = _household_fk()
    user_id: Mapped[int | None] = _author_fk()
    name: Mapped[str] = mapped_column(String(80))
    type: Mapped[str] = mapped_column(String(20))
    initial_balance: Mapped[Decimal] = mapped_column(MONEY, default=Decimal("0"))
    color: Mapped[str] = mapped_column(String(7), default="#6366f1")
    archived: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Category(Base):
    """Item do plano de contas: categoria de receita ou despesa."""

    __tablename__ = "categories"

    id: Mapped[int] = mapped_column(primary_key=True)
    household_id: Mapped[int] = _household_fk()
    user_id: Mapped[int | None] = _author_fk()
    name: Mapped[str] = mapped_column(String(60))
    kind: Mapped[str] = mapped_column(String(10))  # receita | despesa
    color: Mapped[str] = mapped_column(String(7), default="#64748b")


class RecurringItem(Base):
    """Despesa/receita fixa (modelo) usada no Planejamento para lançar os meses seguintes."""

    __tablename__ = "recurring_items"

    id: Mapped[int] = mapped_column(primary_key=True)
    household_id: Mapped[int] = _household_fk()
    user_id: Mapped[int | None] = _author_fk()
    type: Mapped[str] = mapped_column(String(10))  # receita | despesa
    description: Mapped[str] = mapped_column(String(200))
    amount: Mapped[Decimal] = mapped_column(MONEY)
    day: Mapped[int] = mapped_column(Integer)  # dia do vencimento (1-31; ajustado ao fim do mês)
    account_id: Mapped[int] = mapped_column(ForeignKey("accounts.id", ondelete="RESTRICT"))
    category_id: Mapped[int | None] = mapped_column(ForeignKey("categories.id", ondelete="SET NULL"), nullable=True)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Transaction(Base):
    """Lançamento. `date` é a data de competência; `paid` indica se já afetou o caixa."""

    __tablename__ = "transactions"

    id: Mapped[int] = mapped_column(primary_key=True)
    household_id: Mapped[int] = _household_fk()
    user_id: Mapped[int | None] = _author_fk()
    type: Mapped[str] = mapped_column(String(15))  # receita | despesa | transferencia
    description: Mapped[str] = mapped_column(String(200))
    amount: Mapped[Decimal] = mapped_column(MONEY)
    date: Mapped[date] = mapped_column(Date, index=True)
    paid: Mapped[bool] = mapped_column(Boolean, default=True)
    account_id: Mapped[int] = mapped_column(ForeignKey("accounts.id", ondelete="RESTRICT"), index=True)
    destination_account_id: Mapped[int | None] = mapped_column(
        ForeignKey("accounts.id", ondelete="RESTRICT"), nullable=True
    )
    category_id: Mapped[int | None] = mapped_column(
        ForeignKey("categories.id", ondelete="SET NULL"), nullable=True, index=True
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    recurring_id: Mapped[int | None] = mapped_column(
        ForeignKey("recurring_items.id", ondelete="SET NULL"), nullable=True, index=True
    )
    installment_group: Mapped[str | None] = mapped_column(String(36), nullable=True, index=True)
    installment_number: Mapped[int | None] = mapped_column(Integer, nullable=True)
    installment_total: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Budget(Base):
    """Orçamento mensal (previsto) para uma categoria de despesa."""

    __tablename__ = "budgets"
    __table_args__ = (UniqueConstraint("household_id", "category_id", "month", name="uq_budgets_household_cat_month"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    household_id: Mapped[int] = _household_fk()
    user_id: Mapped[int | None] = _author_fk()
    category_id: Mapped[int] = mapped_column(ForeignKey("categories.id", ondelete="CASCADE"))
    month: Mapped[date] = mapped_column(Date)  # sempre o dia 1 do mês
    amount: Mapped[Decimal] = mapped_column(MONEY)


DATA_TABLES = ("accounts", "categories", "transactions", "budgets")
