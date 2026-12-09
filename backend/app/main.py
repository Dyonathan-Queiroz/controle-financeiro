import logging
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI
from sqlalchemy import text

from . import models  # noqa: F401  (registra as tabelas)
from .database import Base, engine
from .routers import accounts, auth, budgets, categories, dashboard, transactions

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


@asynccontextmanager
async def lifespan(_: FastAPI):
    wait_for_db()
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(
    title="Controle Financeiro API",
    lifespan=lifespan,
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
    redoc_url=None,
)

for r in (auth, accounts, categories, transactions, budgets, dashboard):
    app.include_router(r.router, prefix="/api")


@app.get("/api/health", tags=["health"])
def health():
    return {"status": "ok"}
