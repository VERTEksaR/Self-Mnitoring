from sqlalchemy import select, func, case
from sqlalchemy.ext.asyncio import AsyncSession

from backend.finance_app.app.db.models.finances.account import Account
from backend.finance_app.app.db.models.finances.transaction import Transaction


async def calculate_balance(session: AsyncSession, current_user, check_date, account_id = None):
    first_element = func.coalesce(func.sum(case(
            ((Transaction.replenishment.is_(True)) & (Transaction.transaction_date <= check_date), Transaction.amount),
            ((Transaction.replenishment.is_(False)) & (Transaction.transaction_date <= check_date),
             -Transaction.amount),
            else_=0
        )), 0)

    second_element = func.coalesce(func.sum(case(
            ((Transaction.replenishment.is_(True)) & (Transaction.transaction_date <= check_date) & (
                Account.known_balance_date < Transaction.transaction_date), Transaction.amount),
            ((Transaction.replenishment.is_(False)) & (Transaction.transaction_date <= check_date) & (
                Account.known_balance_date < Transaction.transaction_date),
             -Transaction.amount),
            else_=0
        )), 0)

    third_element = func.coalesce(func.sum(case(
            ((Transaction.replenishment.is_(True)) & (Transaction.transaction_date > check_date) & (
                    Account.known_balance_date >= Transaction.transaction_date), Transaction.amount),
            ((Transaction.replenishment.is_(False)) & (Transaction.transaction_date > check_date) & (
                    Account.known_balance_date >= Transaction.transaction_date),
                -Transaction.amount),
            else_=0
        )), 0)

    whole_case = case(
        (Account.known_balance_date.is_(None), first_element),
        (Account.known_balance_date <= check_date, Account.known_balance + second_element),
        else_=Account.known_balance - third_element
    )

    conditions = [Account.user_id == current_user.user_id]

    if account_id is not None:
        conditions.append(Account.id == account_id)

    result_data = await session.execute(
        select(
            Account.id.label("account_id"),
            Account.name.label("account_name"),
            whole_case.label("balance"),
        )
        .outerjoin(Transaction, (Transaction.account_id == Account.id) & (Transaction.user_id == current_user.user_id))
        .where(
            *conditions
        )
        .group_by(Account.id)
        .order_by(Account.id)
    )

    return result_data.all()