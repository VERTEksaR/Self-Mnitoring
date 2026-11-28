from datetime import date
from decimal import Decimal
from math import ceil

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from backend.finance_app.app.db.models import Account, ModulesUsers, Transaction, Transfer
from backend.finance_app.app.db.redis import get_redis
from backend.finance_app.app.db.session import get_session
from backend.finance_app.app.dependencies.auth import get_finances
from backend.finance_app.app.schemas.common.common import Page, PageNumber, PageSize
from backend.finance_app.app.schemas.finances.transfer import TransferChange, TransferCreate, TransferRead
from backend.finance_app.app.utils.check_availability import check_availability
from backend.finance_app.app.utils.redis_cache_key import invalidate_cache

router = APIRouter()


async def find_transfer(transfer_id, user_id, session, *, for_update=False):
    query = select(Transfer).where(Transfer.id == transfer_id, Transfer.user_id == user_id)
    if for_update:
        query = query.with_for_update()
    transfer = (await session.execute(query)).scalar_one_or_none()
    if transfer is None:
        raise HTTPException(status_code=404, detail="Перевод не найден")
    return transfer


async def validate_accounts(source_id, target_id, user_id, session):
    if source_id == target_id:
        raise HTTPException(status_code=422, detail="Счета списания и зачисления должны различаться")
    await check_availability(source_id, user_id, Account, session)
    await check_availability(target_id, user_id, Account, session)


def sync_movements(transfer):
    movements = transfer.transactions
    if (
        len(movements) != 2
        or {movement.replenishment for movement in movements} != {False, True}
        or any(movement.user_id != transfer.user_id for movement in movements)
    ):
        raise HTTPException(status_code=409, detail="Нарушена структура движений перевода")
    for movement in movements:
        movement.account_id = (
            transfer.target_account_id if movement.replenishment else transfer.source_account_id
        )
        movement.amount = transfer.amount
        movement.transaction_date = transfer.transfer_date
        movement.destination = transfer.destination
        movement.category_id = None
        movement.cashback = Decimal("0.00")


async def invalidate_transfer_cache(user_id):
    redis = await get_redis()
    for prefix in ("transfers", "transactions", "accounts"):
        await invalidate_cache(redis_object=redis, prefix=prefix, user_id=user_id)


@router.post("/", response_model=TransferRead, status_code=201)
async def create_transfer(
    data: TransferCreate,
    session: AsyncSession = Depends(get_session),
    current_user: ModulesUsers = Depends(get_finances),
):
    try:
        await validate_accounts(data.source_account_id, data.target_account_id, current_user.user_id, session)
        transfer = Transfer(**data.model_dump(), user_id=current_user.user_id)
        transfer.transactions = [
            Transaction(user_id=current_user.user_id, replenishment=False),
            Transaction(user_id=current_user.user_id, replenishment=True),
        ]
        sync_movements(transfer)
        session.add(transfer)
        await session.flush()
        response = TransferRead.model_validate(transfer)
        await session.commit()
    except IntegrityError:
        await session.rollback()
        raise HTTPException(status_code=409, detail="Не удалось создать перевод: связанные данные изменились")
    except Exception:
        await session.rollback()
        raise
    await invalidate_transfer_cache(current_user.user_id)
    return response


@router.get("/", response_model=Page[TransferRead])
async def get_transfers(
    page: PageNumber = 1,
    size: PageSize = 10,
    account_id: int | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
    session: AsyncSession = Depends(get_session),
    current_user: ModulesUsers = Depends(get_finances),
):
    if date_from and date_to and date_from > date_to:
        raise HTTPException(status_code=422, detail="Начальная дата не может быть позже конечной")
    conditions = [Transfer.user_id == current_user.user_id]
    if account_id is not None:
        await check_availability(account_id, current_user.user_id, Account, session)
        conditions.append(or_(Transfer.source_account_id == account_id, Transfer.target_account_id == account_id))
    if date_from is not None:
        conditions.append(Transfer.transfer_date >= date_from)
    if date_to is not None:
        conditions.append(Transfer.transfer_date <= date_to)
    total = await session.scalar(select(func.count()).select_from(Transfer).where(*conditions))
    result = await session.execute(
        select(Transfer).where(*conditions)
        .order_by(Transfer.transfer_date.desc(), Transfer.id.desc())
        .offset((page - 1) * size).limit(size)
    )
    return dict(items=result.scalars().all(), total=total,
                pages=ceil(total / size) if total else 1, page=page, size=size)


@router.get("/{transfer_id}/", response_model=TransferRead)
async def get_transfer(
    transfer_id: int,
    session: AsyncSession = Depends(get_session),
    current_user: ModulesUsers = Depends(get_finances),
):
    return await find_transfer(transfer_id, current_user.user_id, session)


@router.patch("/{transfer_id}/", response_model=TransferRead)
async def change_transfer(
    transfer_id: int,
    data: TransferChange,
    session: AsyncSession = Depends(get_session),
    current_user: ModulesUsers = Depends(get_finances),
):
    try:
        transfer = await find_transfer(transfer_id, current_user.user_id, session, for_update=True)
        updated_data = data.model_dump(exclude_unset=True)
        source_id = updated_data.get("source_account_id", transfer.source_account_id)
        target_id = updated_data.get("target_account_id", transfer.target_account_id)
        await validate_accounts(source_id, target_id, current_user.user_id, session)
        await session.refresh(transfer, attribute_names=["transactions"])
        for field, value in updated_data.items():
            setattr(transfer, field, value)
        sync_movements(transfer)
        await session.flush()
        response = TransferRead.model_validate(transfer)
        await session.commit()
    except IntegrityError:
        await session.rollback()
        raise HTTPException(status_code=409, detail="Не удалось изменить перевод: связанные данные изменились")
    except Exception:
        await session.rollback()
        raise
    await invalidate_transfer_cache(current_user.user_id)
    return response


@router.delete("/{transfer_id}/", status_code=204)
async def delete_transfer(
    transfer_id: int,
    session: AsyncSession = Depends(get_session),
    current_user: ModulesUsers = Depends(get_finances),
):
    try:
        transfer = await find_transfer(transfer_id, current_user.user_id, session, for_update=True)
        await session.refresh(transfer, attribute_names=["transactions"])
        await session.delete(transfer)
        await session.commit()
    except IntegrityError:
        await session.rollback()
        raise HTTPException(status_code=409, detail="Не удалось удалить перевод из-за связанных данных")
    except Exception:
        await session.rollback()
        raise
    await invalidate_transfer_cache(current_user.user_id)
    return None
