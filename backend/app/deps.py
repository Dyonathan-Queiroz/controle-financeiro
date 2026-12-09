from typing import Annotated

from fastapi import Cookie, Depends, HTTPException, status
from sqlalchemy.orm import Session

from .database import get_db
from .models import User
from .security import decode_access_token

COOKIE_NAME = "access_token"

DB = Annotated[Session, Depends(get_db)]


def get_current_user(db: DB, access_token: Annotated[str | None, Cookie()] = None) -> User:
    unauthorized = HTTPException(status.HTTP_401_UNAUTHORIZED, "Não autenticado")
    if not access_token:
        raise unauthorized
    user_id = decode_access_token(access_token)
    if user_id is None:
        raise unauthorized
    user = db.get(User, user_id)
    if user is None:
        raise unauthorized
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]
