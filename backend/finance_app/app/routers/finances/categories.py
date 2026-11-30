import logging
import json
from math import ceil

from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from backend.finance_app.app.db.redis import get_redis
from backend.finance_app.app.dependencies.auth import get_finances
from backend.finance_app.app.db.session import get_session
from backend.finance_app.app.db.models import Category, ModulesUsers, Transaction
from backend.finance_app.app.schemas.finances.category import CategoryRead, CategoryCreate, CategoryChange
from backend.finance_app.app.schemas.common.common import Page, PageNumber, PageSize
from backend.finance_app.app.utils.commit import commit_or_conflict
from backend.finance_app.app.utils.redis_cache_key import invalidate_cache, make_cache_key, safe_get, safe_set

router = APIRouter()

logging.basicConfig(
    level=logging.INFO,
    format="%(levelname)s - %(name)s - %(asctime)s - %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
)
logger = logging.getLogger(__name__)


@router.get('/{category_id}/', response_model=CategoryRead, status_code=200)
async def get_category(category_id: int, session: AsyncSession = Depends(get_session), current_user: ModulesUsers = Depends(get_finances)):
    result = await session.execute(
        select(Category).where((Category.id == category_id) & (Category.user_id == current_user.user_id))
    )
    category = result.scalar_one_or_none()

    if not category:
        logger.error(f"Категория с id {category_id} не была найдена")
        raise HTTPException(status_code=404, detail=f"Категория с id {category_id} не была найдена")

    logger.info(f"Категория с id {category_id} была найдена")
    return category


@router.delete('/{category_id}/', status_code=204)
async def delete_category(category_id: int, session: AsyncSession = Depends(get_session), current_user: ModulesUsers = Depends(get_finances)):
    result = await session.execute(
        select(Category)
        .where(Category.id == category_id,
               Category.user_id == current_user.user_id)
    )

    category = result.scalar_one_or_none()

    if not category:
        logger.error(f"Категория с id {category_id} не была найдена")
        raise HTTPException(status_code=404, detail=f"Категория с id {category_id} не была найдена")

    has_transactions = await session.scalar(
        select(func.count()).select_from(Transaction).where(Transaction.category_id == category_id)
    )
    if has_transactions:
        raise HTTPException(status_code=409, detail="Нельзя удалить категорию, по которой есть транзакции")

    await session.delete(category)
    await commit_or_conflict(session, "Нельзя удалить категорию: по ней есть транзакции")
    logger.info(f"Категория с id {category_id} была удалена")
    await invalidate_cache(redis_object=await get_redis(),
                           prefix="categories",
                           user_id=current_user.user_id)
    return None


@router.patch('/{category_id}/', response_model=CategoryRead, status_code=200)
async def change_category(category_id: int, data: CategoryChange, session: AsyncSession = Depends(get_session), current_user: ModulesUsers = Depends(get_finances)):
    result = await session.execute(
        select(Category)
        .where(Category.id == category_id,
               Category.user_id == current_user.user_id)
    )

    category = result.scalar_one_or_none()

    if not category:
        logger.error(f"Категория с id {category_id} не была найдена")
        raise HTTPException(status_code=404, detail=f"Категория с id {category_id} не была найдена")

    update_data = data.model_dump(exclude_unset=True)

    for field, value in update_data.items():
        setattr(category, field, value)

    await commit_or_conflict(session, f"Категория «{category.name}» уже есть")
    await session.refresh(category)
    await invalidate_cache(redis_object=await get_redis(),
                           prefix="categories",
                           user_id=current_user.user_id)
    return category


@router.post('/', response_model=CategoryRead, status_code=201)
async def create_category(category_data: CategoryCreate, session: AsyncSession = Depends(get_session), current_user: ModulesUsers = Depends(get_finances)):
    category = Category(**category_data.model_dump(), user_id=current_user.user_id)
    session.add(category)
    await commit_or_conflict(session, f"Категория «{category.name}» уже есть")
    logger.info(f"Категория с id {category.id} была создана")
    await invalidate_cache(redis_object=await get_redis(),
                           prefix="categories",
                           user_id=current_user.user_id)
    return category


@router.get('/', response_model=Page[CategoryRead], status_code=200)
async def get_categories(page: PageNumber = 1, size: PageSize = 10, name: str = '', session: AsyncSession = Depends(get_session), current_user: ModulesUsers = Depends(get_finances)):
    redis_object = await get_redis()
    filters = {"name": name}

    total_result = await session.execute(
        select(func.count())
        .where((Category.name.like(f"%{name}%")) & (Category.user_id == current_user.user_id))
    )
    total = total_result.scalar_one()

    cache_key = await make_cache_key("categories", user_id=current_user.user_id,
                                     page=page, size=size, **filters)
    cache = await safe_get(redis_object, cache_key)

    if cache:
        return {
            'items': json.loads(cache),
            'total': total,
            'pages': ceil(total / size) if total > 0 else 1,
            'page': page,
            'size': size,
        }

    result = await session.execute(
        select(Category)
        .where((Category.name.like(f"%{name}%")) & (Category.user_id == current_user.user_id))
        .order_by(Category.id)
        .offset((page - 1) * size)
        .limit(size)
    )
    categories = result.scalars().all()

    await safe_set(redis_object, cache_key,
                   json.dumps(
                       [CategoryRead.model_validate(t).model_dump(mode='json') for t in categories]),
                   ex=3600)

    logger.info(f"Всего было найдено {total} категорий")
    result = {
        'items': [CategoryRead.model_validate(c).model_dump(mode='json') for c in categories],
        'total': total,
        'pages': ceil(total / size) if total > 0 else 1,
        'page': page,
        'size': size,
    }
    return result
