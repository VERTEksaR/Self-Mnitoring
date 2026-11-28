import logging
import json
from math import ceil

from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from backend.finance_app.app.db.redis import get_redis
from backend.finance_app.app.dependencies.auth import get_finances
from backend.finance_app.app.db.session import get_session
from backend.finance_app.app.db.models import Transaction, ModulesUsers, Category, Account
from backend.finance_app.app.schemas.finances.transaction import TransactionRead, TransactionCreate, TransactionFilter, \
    TransactionChange
from backend.finance_app.app.schemas.common.common import Page, PageNumber, PageSize
from backend.finance_app.app.utils.check_availability import check_availability
from backend.finance_app.app.utils.redis_cache_key import make_cache_key, invalidate_cache, safe_get, safe_set

router = APIRouter()

logging.basicConfig(
    level=logging.INFO,
    format="%(levelname)s - %(name)s - %(asctime)s - %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
)
logger = logging.getLogger(__name__)


@router.get("/{transaction_id}/", response_model=TransactionRead, status_code=200)
async def get_transaction(transaction_id: int, session: AsyncSession = Depends(get_session), current_user: ModulesUsers = Depends(get_finances)):
    result = await session.execute(
        select(Transaction).where((Transaction.id == transaction_id) & (Transaction.user_id == current_user.user_id))
    )
    transaction = result.scalar_one_or_none()

    if not transaction:
        logger.error(f"Транзакция с id {transaction_id} не была найдена")
        raise HTTPException(status_code=404, detail=f"Транзакция с id {transaction_id} не была найдена")

    logger.info(f"Транзакция с id {transaction_id} была найдена")
    return transaction


@router.delete("/{transaction_id}/", status_code=204)
async def delete_transaction(transaction_id: int, session: AsyncSession = Depends(get_session), current_user: ModulesUsers = Depends(get_finances)):
    result = await session.execute(
        select(Transaction)
        .where(Transaction.id == transaction_id,
               Transaction.user_id == current_user.user_id)
    )

    transaction = result.scalar_one_or_none()

    if not transaction:
        logger.error(f"Транзакция с id {transaction_id} не была найдена")
        raise HTTPException(status_code=404, detail=f"Транзакция с id {transaction_id} не была найдена")

    if transaction.transfer_id is not None:
        raise HTTPException(status_code=409, detail="Это движение перевода. Удаляйте перевод целиком")

    await session.delete(transaction)
    await session.commit()
    await invalidate_cache(redis_object=await get_redis(),
                           prefix="transactions",
                           user_id=current_user.user_id)
    logger.info(f"Транзакция с id {transaction_id} была удалена")
    return None


@router.post('/', response_model=TransactionRead, status_code=201)
async def create_transaction(transaction_data: TransactionCreate, session: AsyncSession = Depends(get_session), current_user: ModulesUsers = Depends(get_finances)):
    await check_availability(transaction_data.category_id, current_user.user_id, Category, session)
    await check_availability(transaction_data.account_id, current_user.user_id, Account, session)
    transaction = Transaction(**transaction_data.model_dump(), user_id=current_user.user_id)
    session.add(transaction)
    await session.commit()
    logger.info(f"Транзакция с id {transaction.id} была создана")
    await invalidate_cache(redis_object=await get_redis(),
                           prefix="transactions",
                           user_id=current_user.user_id)
    return transaction


@router.patch("/{transaction_id}/", response_model=TransactionRead, status_code=200)
async def change_transaction(transaction_id: int, transaction_data: TransactionChange, session: AsyncSession = Depends(get_session), current_user: ModulesUsers = Depends(get_finances)):
    result = await session.execute(
        select(Transaction)
        .where(Transaction.id == transaction_id,
               Transaction.user_id == current_user.user_id)
    )

    transaction = result.scalar_one_or_none()

    if not transaction:
        logger.error(f"Транзакция с id {transaction_id} не была найдена")
        raise HTTPException(status_code=404, detail=f"Транзакция с id {transaction_id} не была найдена")

    if transaction.transfer_id is not None:
        raise HTTPException(status_code=409, detail="Это движение перевода. Изменяйте перевод целиком")

    updated_data = transaction_data.model_dump(exclude_unset=True)

    if "category_id" in updated_data:
        await check_availability(updated_data["category_id"], current_user.user_id, Category, session)
    if "account_id" in updated_data:
        await check_availability(updated_data["account_id"], current_user.user_id, Account, session)

    for field, value in updated_data.items():
        setattr(transaction, field, value)

    await session.commit()
    await session.refresh(transaction)
    await invalidate_cache(redis_object=await get_redis(),
                           prefix="transactions",
                           user_id=current_user.user_id)
    return transaction


@router.get('/', response_model=Page[TransactionRead], status_code=200)
async def get_transactions(page: PageNumber = 1, size: PageSize = 10, filters: TransactionFilter = Depends(), session: AsyncSession = Depends(get_session), current_user: ModulesUsers = Depends(get_finances)):
    conditions = [Transaction.user_id == current_user.user_id]

    redis_object = await get_redis()

    if filters.destination:
        conditions.append(Transaction.destination.like(f'%{filters.destination}%'))

    if filters.min_amount:
        conditions.append(Transaction.amount >= filters.min_amount)

    if filters.max_amount:
        conditions.append(Transaction.amount <= filters.max_amount)

    if filters.amount:
        conditions.append(Transaction.amount == filters.amount)

    if filters.min_cashback:
        conditions.append(Transaction.cashback >= filters.min_cashback)

    if filters.max_cashback:
        conditions.append(Transaction.cashback <= filters.max_cashback)

    if filters.cashback:
        conditions.append(Transaction.cashback == filters.cashback)

    if filters.category_id:
        conditions.append(Transaction.category_id.in_(filters.category_id))

    if filters.account_id:
        conditions.append(Transaction.account_id.in_(filters.account_id))

    if filters.transaction_date_from:
        conditions.append(Transaction.transaction_date >= filters.transaction_date_from)

    if filters.transaction_date_to:
        conditions.append(Transaction.transaction_date <= filters.transaction_date_to)

    if filters.transaction_date:
        conditions.append(Transaction.transaction_date == filters.transaction_date)

    total_result = await session.execute(
        select(func.count()).where(*conditions)
    )
    total = total_result.scalar_one()

    cache_key = await make_cache_key("transactions", current_user.user_id,
                               page=page, size=size, **filters.model_dump(exclude_none=True))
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
        select(Transaction).where(*conditions)
        .order_by(Transaction.id)
        .offset((page - 1) * size)
        .limit(size)
    )
    transactions = result.scalars().all()

    await safe_set(redis_object, cache_key,
                   json.dumps([TransactionRead.model_validate(t).model_dump(mode='json') for t in transactions]),
                   ex=3600)

    logger.info(f"Всего было найдено {total} транзакций")
    result = {
        'items': [TransactionRead.model_validate(t).model_dump(mode='json') for t in transactions],
        'total': total,
        'pages': ceil(total / size) if total > 0 else 1,
        'page': page,
        'size': size,
    }
    return result
