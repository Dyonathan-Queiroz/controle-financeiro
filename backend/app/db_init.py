import logging
import time

from sqlalchemy import text

from . import models  # noqa: F401  (registra as tabelas)
from .database import Base, engine

log = logging.getLogger("uvicorn.error")


def wait_for_db(retries: int = 30) -> None:
    for attempt in range(1, retries + 1):
        try:
            with engine.connect() as conn:
                conn.execute(text("SELECT 1"))
            return
        except Exception:  # noqa: BLE001
            log.info("Aguardando banco de dados (%s/%s)...", attempt, retries)
            time.sleep(1)
    raise RuntimeError("Banco de dados indisponível")


def _migrate_email_to_username() -> None:
    """Bancos criados antes da troca: users.email -> users.username."""
    with engine.begin() as conn:
        cols = {
            r[0]
            for r in conn.execute(
                text("SELECT column_name FROM information_schema.columns WHERE table_name = 'users'")
            )
        }
        if not cols:
            return  # tabela ainda não existe; create_all cria no formato novo
        if "username" not in cols:
            log.info("Migrando users.email -> users.username")
            conn.execute(text("ALTER TABLE users ADD COLUMN username VARCHAR(50)"))
            conn.execute(
                text("UPDATE users SET username = left(lower(split_part(email, '@', 1)), 40) || '-' || id")
            )
            conn.execute(text("ALTER TABLE users ALTER COLUMN username SET NOT NULL"))
            conn.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS ix_users_username ON users (username)"))
        if "email" in cols:
            conn.execute(text("ALTER TABLE users DROP COLUMN email"))


def init_db() -> None:
    wait_for_db()
    _migrate_email_to_username()
    Base.metadata.create_all(bind=engine)
