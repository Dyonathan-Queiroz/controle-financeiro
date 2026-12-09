from fastapi import APIRouter, HTTPException, status
from sqlalchemy import or_, select

from ..deps import DB, CurrentUser
from ..models import Account, RecurringItem, Transaction
from ..schemas import AccountIn, AccountOut
from ..services import account_balances, get_owned

router = APIRouter(prefix="/accounts", tags=["accounts"])


def _out(acc: Account, balance) -> AccountOut:
    out = AccountOut.model_validate(acc)
    out.balance = balance
    return out


@router.get("", response_model=list[AccountOut])
def list_accounts(user: CurrentUser, db: DB):
    balances = account_balances(db, user.household_id)
    accounts = db.scalars(
        select(Account).where(Account.household_id == user.household_id).order_by(Account.archived, Account.name)
    )
    return [_out(a, balances[a.id]) for a in accounts]


@router.post("", response_model=AccountOut, status_code=status.HTTP_201_CREATED)
def create_account(data: AccountIn, user: CurrentUser, db: DB):
    acc = Account(household_id=user.household_id,user_id=user.id, **data.model_dump())
    db.add(acc)
    db.commit()
    return _out(acc, acc.initial_balance)


@router.put("/{account_id}", response_model=AccountOut)
def update_account(account_id: int, data: AccountIn, user: CurrentUser, db: DB):
    acc = get_owned(db, Account, account_id, user.household_id, "Conta")
    for k, v in data.model_dump().items():
        setattr(acc, k, v)
    db.commit()
    return _out(acc, account_balances(db, user.household_id)[acc.id])


@router.delete("/{account_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_account(account_id: int, user: CurrentUser, db: DB):
    acc = get_owned(db, Account, account_id, user.household_id, "Conta")
    has_tx = db.scalar(
        select(Transaction.id)
        .where(or_(Transaction.account_id == acc.id, Transaction.destination_account_id == acc.id))
        .limit(1)
    )
    if has_tx:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Esta conta possui lançamentos. Arquive-a em vez de excluir.",
        )
    if db.scalar(select(RecurringItem.id).where(RecurringItem.account_id == acc.id).limit(1)):
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Esta conta é usada em despesas fixas do Planejamento. Troque a conta delas antes de excluir.",
        )
    db.delete(acc)
    db.commit()
