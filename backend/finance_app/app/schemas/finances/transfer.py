from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, model_validator
from datetime import date

from backend.finance_app.app.schemas.common.common import forbid_null


AccountId = Annotated[int, Field(gt=0)]
TransferAmount = Annotated[
    Decimal, Field(gt=0, max_digits=12, decimal_places=2, allow_inf_nan=False)
]


class TransferCreate(BaseModel):
    source_account_id: AccountId
    target_account_id: AccountId
    amount: TransferAmount
    transfer_date: date
    destination: str | None = None

    @model_validator(mode="after")
    def validate_accounts(self):
        if self.source_account_id == self.target_account_id:
            raise ValueError("Счета списания и зачисления должны различаться")
        return self


class TransferRead(BaseModel):
    id: int
    source_account_id: int
    target_account_id: int
    amount: Decimal
    transfer_date: date
    user_id: int
    destination: str | None = None

    model_config = ConfigDict(from_attributes=True)


class TransferChange(BaseModel):
    source_account_id: AccountId | None = None
    target_account_id: AccountId | None = None
    amount: TransferAmount | None = None
    transfer_date: date | None = None
    destination: str | None = None

    check_not_null = forbid_null(
        "source_account_id", "target_account_id", "amount", "transfer_date"
    )

    @model_validator(mode="after")
    def validate_accounts(self):
        if (
            self.source_account_id is not None
            and self.target_account_id is not None
            and self.source_account_id == self.target_account_id
        ):
            raise ValueError("Счета списания и зачисления должны различаться")
        return self
