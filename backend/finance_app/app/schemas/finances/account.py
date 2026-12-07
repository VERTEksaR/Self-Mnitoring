from typing import Optional

from pydantic import BaseModel, ConfigDict, Field
from decimal import Decimal
from datetime import date

from backend.finance_app.app.db.models import AccountType
from backend.finance_app.app.schemas.common.common import forbid_null


class AccountCreate(BaseModel):
    name: str
    account_type: AccountType = AccountType.CHECKING
    goal_amount: Optional[Decimal] = None
    bank_id: int | None = None


class AccountRead(BaseModel):
    id: int
    name: str
    user_id: int
    account_type: AccountType
    goal_amount: Optional[Decimal] = None
    bank_id: int | None = None
    known_balance: Decimal | None = None
    known_balance_date: date | None = None

    model_config = ConfigDict(from_attributes=True)


class AccountChange(BaseModel):
    name: Optional[str] = None
    account_type: Optional[AccountType] = None
    goal_amount: Optional[Decimal] = None
    bank_id: int | None = None

    check_not_null = forbid_null("name", "account_type")


class AccountBalancesRead(BaseModel):
    account_id: int
    account_name: str
    income: Decimal
    expense: Decimal
    balance: Decimal

    model_config = ConfigDict(from_attributes=True)


class AccountKnownBalanceSet(BaseModel):
    known_balance: Decimal = Field(max_digits=12, allow_inf_nan=False, decimal_places=2)


class AccountBalanceRead(BaseModel):
    account_id: int
    account_name: str
    balance: Decimal

    model_config = ConfigDict(from_attributes=True)
