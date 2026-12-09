"""Comandos administrativos.

Criar (ou redefinir a senha de) um usuário:
    python -m app.manage create-user <usuario> --name "Nome"

A senha é lida da variável de ambiente NEW_USER_PASSWORD ou pedida no terminal,
para não ficar no histórico de comandos.
"""

import argparse
import getpass
import os
import re
import sys

from sqlalchemy import select

from .database import SessionLocal
from .db_init import init_db
from .models import User
from .schemas import USERNAME_PATTERN
from .security import hash_password
from .services import seed_defaults


def create_user(username: str, name: str, password: str) -> None:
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
            return
        user = User(name=name or username.capitalize(), username=username, password_hash=hash_password(password))
        db.add(user)
        db.flush()
        seed_defaults(db, user.id)
        db.commit()
        print(f"Usuário '{username}' criado (id {user.id}).")


def main() -> None:
    parser = argparse.ArgumentParser(prog="python -m app.manage")
    sub = parser.add_subparsers(dest="cmd", required=True)
    cu = sub.add_parser("create-user", help="cria um usuário ou redefine a senha")
    cu.add_argument("username")
    cu.add_argument("--name", default="")
    args = parser.parse_args()

    if args.cmd == "create-user":
        password = os.environ.get("NEW_USER_PASSWORD") or getpass.getpass("Senha: ")
        create_user(args.username, args.name, password)


if __name__ == "__main__":
    main()
