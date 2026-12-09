import logging
import os
import time
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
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


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    return response


# Quando a imagem única (Dockerfile da raiz) é usada, o FastAPI também serve o frontend.
STATIC_DIR = Path(os.getenv("STATIC_DIR", "")) if os.getenv("STATIC_DIR") else None
if STATIC_DIR and (STATIC_DIR / "index.html").is_file():
    static_root = STATIC_DIR.resolve()
    app.mount("/assets", StaticFiles(directory=static_root / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        if path.startswith("api/"):
            raise HTTPException(404, "Not Found")
        file = (static_root / path).resolve()
        if path and file.is_file() and static_root in file.parents:
            return FileResponse(file)
        return FileResponse(static_root / "index.html", headers={"Cache-Control": "no-cache"})
