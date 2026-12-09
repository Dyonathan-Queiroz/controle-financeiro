import uuid
from decimal import ROUND_DOWN, Decimal

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import delete, or_, select

from ..deps import DB, CurrentUser
from ..models import Account, Category, RecurringItem, Transaction
from ..schemas import BatchIn, PaidIn, TransactionBase, TransactionCreate, TransactionOut, TxType
from ..services import add_months, get_owned, month_range

router = APIRouter(prefix="/transactions", tags=["transactions"])


def _validate(db, household_id: int, data: TransactionBase) -> None:
    get_owned(db, Account, data.account_id, household_id, "Conta")
    if data.type == "transferencia":
        if data.destination_account_id is None:
            raise HTTPException(422, "Informe a conta de destino da transferência")
        if data.destination_account_id == data.account_id:
            raise HTTPException(422, "A conta de destino deve ser diferente da conta de origem")
        get_owned(db, Account, data.destination_account_id, household_id, "Conta de destino")
        data.category_id = None
    else:
        data.destination_account_id = None
        if data.category_id is not None:
            cat = get_owned(db, Category, data.category_id, household_id, "Categoria")
            if cat.kind != data.type:
                raise HTTPException(422, f"A categoria escolhida não é de {data.type}")


@router.get("", response_model=list[TransactionOut])
def list_transactions(
    user: CurrentUser,
    db: DB,
    month: str | None = Query(None, pattern=r"^\d{4}-(0[1-9]|1[0-2])$"),
    type: TxType | None = None,
    account_id: int | None = None,
    category_id: int | None = None,
    paid: bool | None = None,
    q: str | None = Query(None, max_length=100),
):
    stmt = select(Transaction).where(Transaction.household_id == user.household_id)
    if month:
        start, end = month_range(month)
        stmt = stmt.where(Transaction.date >= start, Transaction.date < end)
    if type:
        stmt = stmt.where(Transaction.type == type)
    if account_id:
        stmt = stmt.where(
            or_(Transaction.account_id == account_id, Transaction.destination_account_id == account_id)
        )
    if category_id:
        stmt = stmt.where(Transaction.category_id == category_id)
    if paid is not None:
        stmt = stmt.where(Transaction.paid.is_(paid))
    if q:
        stmt = stmt.where(Transaction.description.ilike(f"%{q}%"))
    return db.scalars(stmt.order_by(Transaction.date.desc(), Transaction.id.desc())).all()


@router.post("", response_model=list[TransactionOut], status_code=status.HTTP_201_CREATED)
def create_transaction(data: TransactionCreate, user: CurrentUser, db: DB):
    _validate(db, user.household_id, data)
    n = 1 if data.type == "transferencia" else data.installments
    fields = data.model_dump(exclude={"installments"})

    if n == 1:
        tx = Transaction(household_id=user.household_id,user_id=user.id, **fields)
        db.add(tx)
        db.commit()
        return [tx]

    # Parcelamento: o valor informado é o total, dividido em n parcelas mensais.
    # A diferença de centavos fica na primeira parcela.
    each = (data.amount / n).quantize(Decimal("0.01"), rounding=ROUND_DOWN)
    first = data.amount - each * (n - 1)
    group = str(uuid.uuid4())
    created = []
    for i in range(n):
        tx = Transaction(
            household_id=user.household_id,
            user_id=user.id,
            **{
                **fields,
                "description": f"{data.description} ({i + 1}/{n})",
                "amount": first if i == 0 else each,
                "date": add_months(data.date, i),
                "paid": data.paid if i == 0 else False,
            },
            installment_group=group,
            installment_number=i + 1,
            installment_total=n,
        )
        db.add(tx)
        created.append(tx)
    db.commit()
    return created


@router.post("/batch", response_model=list[TransactionOut], status_code=status.HTTP_201_CREATED)
def create_batch(data: BatchIn, user: CurrentUser, db: DB):
    """Lança vários itens de uma vez (Planejamento). Tudo ou nada: se um item for inválido, nenhum é criado."""
    created = []
    for item in data.items:
        _validate(db, user.household_id, item)
        if item.recurring_id is not None:
            get_owned(db, RecurringItem, item.recurring_id, user.household_id, "Despesa fixa")
        tx = Transaction(household_id=user.household_id, user_id=user.id, **item.model_dump())
        db.add(tx)
        created.append(tx)
    db.commit()
    return created


@router.put("/{tx_id}", response_model=TransactionOut)
def update_transaction(tx_id: int, data: TransactionBase, user: CurrentUser, db: DB):
    tx = get_owned(db, Transaction, tx_id, user.household_id, "Lançamento")
    _validate(db, user.household_id, data)
    for k, v in data.model_dump().items():
        setattr(tx, k, v)
    db.commit()
    return tx


@router.patch("/{tx_id}/paid", response_model=TransactionOut)
def set_paid(tx_id: int, data: PaidIn, user: CurrentUser, db: DB):
    tx = get_owned(db, Transaction, tx_id, user.household_id, "Lançamento")
    tx.paid = data.paid
    db.commit()
    return tx


@router.delete("/{tx_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_transaction(tx_id: int, user: CurrentUser, db: DB, all_installments: bool = False):
    tx = get_owned(db, Transaction, tx_id, user.household_id, "Lançamento")
    if all_installments and tx.installment_group:
        db.execute(
            delete(Transaction).where(
                Transaction.household_id == user.household_id, Transaction.installment_group == tx.installment_group
            )
        )
    else:
        db.delete(tx)
    db.commit()
