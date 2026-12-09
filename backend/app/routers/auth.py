from fastapi import APIRouter, HTTPException, Response, status
from sqlalchemy import select

from ..config import settings
from ..deps import COOKIE_NAME, DB, CurrentUser
from ..models import Household, User
from ..schemas import AuthConfig, HouseholdOut, LoginIn, UserCreate, UserOut
from ..security import DUMMY_HASH, create_access_token, hash_password, verify_password
from ..services import seed_defaults

router = APIRouter(prefix="/auth", tags=["auth"])


def _set_auth_cookie(response: Response, user: User) -> None:
    response.set_cookie(
        COOKIE_NAME,
        create_access_token(user.id),
        max_age=settings.access_token_expire_minutes * 60,
        httponly=True,
        samesite="strict",
        secure=settings.cookie_secure,
        path="/",
    )


@router.get("/config", response_model=AuthConfig)
def auth_config():
    return AuthConfig(allow_registration=settings.allow_registration)


@router.post("/register", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def register(data: UserCreate, response: Response, db: DB):
    if not settings.allow_registration:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "O cadastro de novos usuários está desativado")
    if db.scalar(select(User.id).where(User.username == data.username)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Este usuário já existe")
    household = Household(name=data.name.strip())
    db.add(household)
    db.flush()
    user = User(
        name=data.name.strip(),
        username=data.username,
        password_hash=hash_password(data.password),
        household_id=household.id,
    )
    db.add(user)
    db.flush()
    seed_defaults(db, household.id, user.id)
    db.commit()
    _set_auth_cookie(response, user)
    return user


@router.post("/login", response_model=UserOut)
def login(data: LoginIn, response: Response, db: DB):
    user = db.scalar(select(User).where(User.username == data.username))
    valid = verify_password(data.password, user.password_hash if user else DUMMY_HASH)
    if not user or not valid:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Usuário ou senha inválidos")
    _set_auth_cookie(response, user)
    return user


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(response: Response):
    response.delete_cookie(COOKIE_NAME, path="/", samesite="strict", httponly=True)


@router.get("/me", response_model=UserOut)
def me(user: CurrentUser):
    return user


@router.get("/household", response_model=HouseholdOut)
def household(user: CurrentUser, db: DB):
    """Família do usuário logado e seus membros (conta conjunta)."""
    h = db.get(Household, user.household_id)
    members = db.scalars(select(User).where(User.household_id == user.household_id).order_by(User.name)).all()
    return HouseholdOut(id=h.id, name=h.name, members=members)
