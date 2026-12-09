from datetime import date
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, PlainSerializer

# Valores monetários entram como Decimal (precisão exata) e saem como número no JSON.
Money = Annotated[Decimal, PlainSerializer(float, return_type=float)]
MoneyIn = Annotated[Decimal, Field(max_digits=14, decimal_places=2)]
PositiveMoney = Annotated[Decimal, Field(gt=0, max_digits=14, decimal_places=2)]
Color = Annotated[str, Field(pattern=r"^#[0-9a-fA-F]{6}$")]
MonthStr = Annotated[str, Field(pattern=r"^\d{4}-(0[1-9]|1[0-2])$")]

AccountType = Literal["corrente", "poupanca", "carteira", "investimento", "cartao_credito", "outro"]
CategoryKind = Literal["receita", "despesa"]
TxType = Literal["receita", "despesa", "transferencia"]


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ---------- Auth ----------
# Usuário: letras minúsculas, números, ponto, hífen ou sublinhado (3 a 50 caracteres).
USERNAME_PATTERN = r"^[a-z0-9._-]{3,50}$"
Username = Annotated[str, BeforeValidator(lambda v: v.strip().lower() if isinstance(v, str) else v)]


class UserCreate(BaseModel):
    name: Annotated[str, Field(min_length=1, max_length=100)]
    username: Annotated[Username, Field(pattern=USERNAME_PATTERN)]
    password: Annotated[str, Field(min_length=8, max_length=72)]


class LoginIn(BaseModel):
    username: Annotated[Username, Field(max_length=50)]
    password: Annotated[str, Field(max_length=72)]


class UserOut(ORM):
    id: int
    name: str
    username: str


class AuthConfig(BaseModel):
    allow_registration: bool


class HouseholdOut(BaseModel):
    id: int
    name: str
    members: list[UserOut]


# ---------- Contas ----------
class AccountIn(BaseModel):
    name: Annotated[str, Field(min_length=1, max_length=80)]
    type: AccountType
    initial_balance: MoneyIn = Decimal("0")
    color: Color = "#6366f1"
    archived: bool = False


class AccountOut(ORM):
    id: int
    name: str
    type: str
    initial_balance: Money
    color: str
    archived: bool
    balance: Money = Decimal("0")


# ---------- Categorias ----------
class CategoryIn(BaseModel):
    name: Annotated[str, Field(min_length=1, max_length=60)]
    kind: CategoryKind
    color: Color = "#64748b"


class CategoryOut(ORM):
    id: int
    name: str
    kind: str
    color: str


# ---------- Lançamentos ----------
class TransactionBase(BaseModel):
    type: TxType
    description: Annotated[str, Field(min_length=1, max_length=200)]
    amount: PositiveMoney
    date: date
    paid: bool = True
    account_id: int
    destination_account_id: int | None = None
    category_id: int | None = None
    notes: Annotated[str | None, Field(max_length=2000)] = None


class TransactionCreate(TransactionBase):
    installments: Annotated[int, Field(ge=1, le=120)] = 1


class TransactionOut(ORM):
    id: int
    user_id: int | None  # quem lançou
    type: str
    description: str
    amount: Money
    date: date
    paid: bool
    account_id: int
    destination_account_id: int | None
    category_id: int | None
    notes: str | None
    recurring_id: int | None = None
    installment_group: str | None
    installment_number: int | None
    installment_total: int | None


class PaidIn(BaseModel):
    paid: bool


class BatchItem(TransactionBase):
    recurring_id: int | None = None


class BatchIn(BaseModel):
    items: Annotated[list[BatchItem], Field(min_length=1, max_length=500)]


# ---------- Planejamento (despesas/receitas fixas) ----------
class RecurringIn(BaseModel):
    type: CategoryKind
    description: Annotated[str, Field(min_length=1, max_length=200)]
    amount: PositiveMoney
    day: Annotated[int, Field(ge=1, le=31)]
    account_id: int
    category_id: int | None = None
    active: bool = True


class RecurringOut(ORM):
    id: int
    type: str
    description: str
    amount: Money
    day: int
    account_id: int
    category_id: int | None
    active: bool


# ---------- Orçamentos ----------
class BudgetIn(BaseModel):
    category_id: int
    month: MonthStr
    amount: Annotated[Decimal, Field(ge=0, max_digits=14, decimal_places=2)]


class BudgetRow(BaseModel):
    category_id: int
    name: str
    color: str
    budget: Money
    spent: Money


class BudgetCopyIn(BaseModel):
    from_month: MonthStr
    to_month: MonthStr


# ---------- Dashboard ----------
class PlannedRealized(BaseModel):
    realized: Money
    planned: Money


class CategoryTotal(BaseModel):
    category_id: int | None
    name: str
    color: str
    amount: Money


class MonthTotals(BaseModel):
    month: str
    income: Money
    expense: Money


class DashboardOut(BaseModel):
    month: str
    income: PlannedRealized
    expense: PlannedRealized
    result_realized: Money
    result_planned: Money
    savings_rate: float | None
    total_balance: Money
    assets: Money
    liabilities: Money
    net_worth: Money
    budget_total: Money
    expenses_by_category: list[CategoryTotal]
    history: list[MonthTotals]
    pending: list[TransactionOut]
