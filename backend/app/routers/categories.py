from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select, update

from ..deps import DB, CurrentUser
from ..models import Category, Transaction
from ..schemas import CategoryIn, CategoryOut
from ..services import get_owned

router = APIRouter(prefix="/categories", tags=["categories"])


@router.get("", response_model=list[CategoryOut])
def list_categories(user: CurrentUser, db: DB):
    return db.scalars(
        select(Category).where(Category.household_id == user.household_id).order_by(Category.kind, Category.name)
    ).all()


@router.post("", response_model=CategoryOut, status_code=status.HTTP_201_CREATED)
def create_category(data: CategoryIn, user: CurrentUser, db: DB):
    cat = Category(household_id=user.household_id,user_id=user.id, **data.model_dump())
    db.add(cat)
    db.commit()
    return cat


@router.put("/{category_id}", response_model=CategoryOut)
def update_category(category_id: int, data: CategoryIn, user: CurrentUser, db: DB):
    cat = get_owned(db, Category, category_id, user.household_id, "Categoria")
    if data.kind != cat.kind:
        used = db.scalar(select(Transaction.id).where(Transaction.category_id == cat.id).limit(1))
        if used:
            raise HTTPException(
                status.HTTP_409_CONFLICT,
                "Não é possível mudar o tipo de uma categoria que já tem lançamentos.",
            )
    for k, v in data.model_dump().items():
        setattr(cat, k, v)
    db.commit()
    return cat


@router.delete("/{category_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_category(category_id: int, user: CurrentUser, db: DB):
    cat = get_owned(db, Category, category_id, user.household_id, "Categoria")
    db.execute(update(Transaction).where(Transaction.category_id == cat.id).values(category_id=None))
    db.delete(cat)
    db.commit()
