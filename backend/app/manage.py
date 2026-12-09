"""Comandos administrativos.

Criar (ou redefinir a senha de) um usuário:
    python -m app.manage create-user <usuario> --name "Nome" [--join <usuario_da_familia>]

Colocar um usuário na mesma família (conta conjunta) de outro:
    python -m app.manage join-household <usuario> <usuario_da_familia>

Listar usuários e famílias:
    python -m app.manage list-users

A senha é lida da variável de ambiente NEW_USER_PASSWORD ou pedida no terminal,
para não ficar no histórico de comandos.
"""

import argparse
import getpass
import os
import re
import sys

from sqlalchemy import delete, func, select, update

from .database import SessionLocal, engine
from .db_init import init_db
from .models import Account, Budget, Category, Household, Transaction, User
from .schemas import USERNAME_PATTERN
from .security import hash_password
from .services import DEFAULT_CATEGORIES, seed_defaults

DATA_MODELS = (Account, Category, Transaction, Budget)


def _get_user(db, username: str) -> User:
    user = db.scalar(select(User).where(User.username == username.strip().lower()))
    if not user:
        sys.exit(f"Usuário '{username}' não encontrado.")
    return user


def create_user(username: str, name: str, password: str, join: str | None = None) -> None:
    username = username.strip().lower()
    if not re.fullmatch(USERNAME_PATTERN, username):
        sys.exit("Usuário inválido: use 3 a 50 letras minúsculas, números, '.', '-' ou '_'.")
    if not 8 <= len(password) <= 72:
        sys.exit("A senha deve ter entre 8 e 72 caracteres.")

    init_db()
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.username == username))
        if user:
            user.password_hash = hash_password(password)
            user.name = name or user.name
            db.commit()
            print(f"Usuário '{username}' já existia: senha e nome atualizados.")
        else:
            name = name or username.capitalize()
            if join:
                household_id = _get_user(db, join).household_id
            else:
                household = Household(name=name)
                db.add(household)
                db.flush()
                household_id = household.id
            user = User(name=name, username=username, password_hash=hash_password(password), household_id=household_id)
            db.add(user)
            db.flush()
            if not join:
                seed_defaults(db, household_id, user.id)
            db.commit()
            print(f"Usuário '{username}' criado (id {user.id}).")
    if join:
        join_household(username, join)


def _only_default_data(db, household_id: int) -> bool:
    """True se a família só tem o que é criado automaticamente (categorias padrão e Carteira zerada)."""
    if db.scalar(select(func.count()).select_from(Transaction).where(Transaction.household_id == household_id)):
        return False
    if db.scalar(select(func.count()).select_from(Budget).where(Budget.household_id == household_id)):
        return False
    default_names = {n for n, _, _ in DEFAULT_CATEGORIES}
    cat_names = set(db.scalars(select(Category.name).where(Category.household_id == household_id)))
    if not cat_names <= default_names:
        return False
    accounts = db.execute(
        select(Account.name, Account.initial_balance).where(Account.household_id == household_id)
    ).all()
    return all(n == "Carteira" and b == 0 for n, b in accounts)


def _merge_duplicates(db, old: int, new: int, owner: str) -> str:
    """Antes de mover os dados: une categorias de mesmo nome e remove contas vazias duplicadas."""
    target_cats = {(c.name, c.kind): c.id for c in db.scalars(select(Category).where(Category.household_id == new))}
    cats_merged = 0
    for cat in db.scalars(select(Category).where(Category.household_id == old)).all():
        target_id = target_cats.get((cat.name, cat.kind))
        if target_id is None:
            continue
        db.execute(update(Transaction).where(Transaction.category_id == cat.id).values(category_id=target_id))
        for b in db.scalars(select(Budget).where(Budget.category_id == cat.id)).all():
            exists = db.scalar(
                select(Budget.id).where(
                    Budget.household_id == new, Budget.category_id == target_id, Budget.month == b.month
                )
            )
            if exists:
                db.delete(b)  # a família de destino já tem orçamento para esse mês
            else:
                b.category_id = target_id
        db.flush()
        db.delete(cat)
        cats_merged += 1

    target_accounts = set(db.scalars(select(Account.name).where(Account.household_id == new)))
    accounts_removed = accounts_renamed = 0
    for acc in db.scalars(select(Account).where(Account.household_id == old)).all():
        if acc.name not in target_accounts:
            continue
        used = db.scalar(
            select(Transaction.id)
            .where((Transaction.account_id == acc.id) | (Transaction.destination_account_id == acc.id))
            .limit(1)
        )
        if not used and acc.initial_balance == 0:
            db.delete(acc)
            accounts_removed += 1
        else:
            acc.name = f"{acc.name} ({owner})"[:80]
            accounts_renamed += 1
    db.flush()
    return (
        f"Categorias unidas: {cats_merged}; contas vazias duplicadas removidas: {accounts_removed}; "
        f"contas renomeadas: {accounts_renamed}."
    )


def join_household(username: str, target_username: str) -> None:
    init_db()
    with SessionLocal() as db:
        user = _get_user(db, username)
        target = _get_user(db, target_username)
        old, new = user.household_id, target.household_id
        if old == new:
            print(f"'{user.username}' e '{target.username}' já estão na mesma família.")
            return

        others = db.scalar(
            select(func.count()).select_from(User).where(User.household_id == old, User.id != user.id)
        )
        user.household_id = new
        if others:
            print(f"A família antiga tem outros membros: só '{user.username}' foi movido, os dados ficaram lá.")
        elif _only_default_data(db, old):
            db.flush()
            db.execute(delete(Household).where(Household.id == old))  # apaga categorias/Carteira duplicadas
            print(f"Dados padrão duplicados de '{user.username}' removidos (não havia lançamentos).")
        else:
            merged = _merge_duplicates(db, old, new, user.name.split(" ")[0])
            for model in DATA_MODELS:
                db.execute(update(model).where(model.household_id == old).values(household_id=new))
            db.flush()
            db.execute(delete(Household).where(Household.id == old))
            print(f"Dados de '{user.username}' movidos para a família de '{target.username}'. {merged}")

        household = db.get(Household, new)
        names = db.scalars(select(User.name).where(User.household_id == new).order_by(User.id)).all()
        household.name = " e ".join(names)
        db.commit()
        print(f"Família '{household.name}' agora tem: {', '.join(names)}.")


def list_users() -> None:
    url = engine.url
    print(f"Banco: {url.host}:{url.port or 5432}/{url.database}")
    init_db()
    with SessionLocal() as db:
        rows = db.execute(
            select(User, Household.name).join(Household, Household.id == User.household_id).order_by(User.id)
        ).all()
    if not rows:
        print("Nenhum usuário cadastrado.")
    for u, household in rows:
        print(f"  {u.id:>4}  {u.username:<20} {u.name:<20} família: {household}")


def main() -> None:
    parser = argparse.ArgumentParser(prog="python -m app.manage")
    sub = parser.add_subparsers(dest="cmd", required=True)
    cu = sub.add_parser("create-user", help="cria um usuário ou redefine a senha")
    cu.add_argument("username")
    cu.add_argument("--name", default="")
    cu.add_argument("--join", help="coloca o usuário na família (conta conjunta) deste outro usuário")
    jh = sub.add_parser("join-household", help="coloca um usuário na família de outro (conta conjunta)")
    jh.add_argument("username")
    jh.add_argument("target_username")
    sub.add_parser("list-users", help="lista usuários, famílias e o banco conectado")
    args = parser.parse_args()

    if args.cmd == "list-users":
        list_users()
    elif args.cmd == "join-household":
        join_household(args.username, args.target_username)
    elif args.cmd == "create-user":
        password = os.environ.get("NEW_USER_PASSWORD") or getpass.getpass("Senha: ")
        create_user(args.username, args.name, password, args.join)


if __name__ == "__main__":
    main()
