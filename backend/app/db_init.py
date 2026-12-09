import logging
import time

from sqlalchemy import text

from . import models  # noqa: F401  (registra as tabelas)
from .database import Base, engine
from .models import DATA_TABLES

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


def _columns(conn, table: str) -> set[str]:
    return {
        r[0]
        for r in conn.execute(
            text("SELECT column_name FROM information_schema.columns WHERE table_name = :t"), {"t": table}
        )
    }


def _migrate_households() -> None:
    """Bancos anteriores à conta conjunta: cada usuário vira uma família e os dados passam a ser dela."""
    with engine.begin() as conn:
        if "household_id" not in _columns(conn, "users"):
            log.info("Migrando usuários para famílias (households)")
            conn.execute(
                text("ALTER TABLE users ADD COLUMN household_id INTEGER REFERENCES households(id) ON DELETE RESTRICT")
            )
            for uid, name in conn.execute(text("SELECT id, name FROM users")).all():
                hid = conn.execute(
                    text("INSERT INTO households (name) VALUES (:n) RETURNING id"), {"n": name}
                ).scalar_one()
                conn.execute(text("UPDATE users SET household_id = :h WHERE id = :u"), {"h": hid, "u": uid})
            conn.execute(text("ALTER TABLE users ALTER COLUMN household_id SET NOT NULL"))
            conn.execute(text("CREATE INDEX IF NOT EXISTS ix_users_household_id ON users (household_id)"))

        for t in DATA_TABLES:
            if "household_id" in _columns(conn, t):
                continue
            log.info("Migrando %s para famílias", t)
            conn.execute(
                text(f"ALTER TABLE {t} ADD COLUMN household_id INTEGER REFERENCES households(id) ON DELETE CASCADE")
            )
            conn.execute(text(f"UPDATE {t} SET household_id = u.household_id FROM users u WHERE u.id = {t}.user_id"))
            conn.execute(text(f"ALTER TABLE {t} ALTER COLUMN household_id SET NOT NULL"))
            conn.execute(text(f"CREATE INDEX IF NOT EXISTS ix_{t}_household_id ON {t} (household_id)"))
            # user_id passa a ser só o autor: remover um usuário não apaga os dados da família
            conn.execute(text(f"ALTER TABLE {t} DROP CONSTRAINT IF EXISTS {t}_user_id_fkey"))
            conn.execute(
                text(
                    f"ALTER TABLE {t} ADD CONSTRAINT {t}_user_id_fkey "
                    "FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL"
                )
            )
            conn.execute(text(f"ALTER TABLE {t} ALTER COLUMN user_id DROP NOT NULL"))
            if t == "budgets":
                conn.execute(text("ALTER TABLE budgets DROP CONSTRAINT IF EXISTS budgets_user_id_category_id_month_key"))
                conn.execute(
                    text(
                        "ALTER TABLE budgets ADD CONSTRAINT uq_budgets_household_cat_month "
                        "UNIQUE (household_id, category_id, month)"
                    )
                )


def init_db() -> None:
    wait_for_db()
    _migrate_email_to_username()
    Base.metadata.create_all(bind=engine)  # cria tabelas novas (ex.: households, recurring_items)
    _migrate_households()
    with engine.begin() as conn:  # coluna adicionada com o Planejamento
        conn.execute(
            text(
                "ALTER TABLE transactions ADD COLUMN IF NOT EXISTS recurring_id INTEGER "
                "REFERENCES recurring_items(id) ON DELETE SET NULL"
            )
        )
        conn.execute(text("CREATE INDEX IF NOT EXISTS ix_transactions_recurring_id ON transactions (recurring_id)"))
