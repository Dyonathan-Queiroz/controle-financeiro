import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from .db_init import init_db
from .routers import accounts, auth, budgets, categories, dashboard, recurring, transactions


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="Controle Financeiro API",
    lifespan=lifespan,
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
    redoc_url=None,
)

for r in (auth, accounts, categories, transactions, budgets, dashboard, recurring):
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
