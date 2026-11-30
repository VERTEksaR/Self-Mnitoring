import enum
from datetime import date
from decimal import Decimal
from typing import List, TYPE_CHECKING

from sqlalchemy import String, Integer, ForeignKey, UniqueConstraint, Numeric, Enum, DATE, CheckConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship
from backend.finance_app.app.db.base import Base

if TYPE_CHECKING:
    from backend.finance_app.app.db.models.common.user import User
    from backend.finance_app.app.db.models.finances.transaction import Transaction
    from backend.finance_app.app.db.models.finances.bank import Bank
    from backend.finance_app.app.db.models.finances.transfer import Transfer


class AccountType(str, enum.Enum):
    CHECKING = "Обычный"
    SAVINGS = "Накопительный"
    INVESTMENT = "Инвестиционный"

    def __str__(self):
        return self.value


class Account(Base):
    __tablename__ = "accounts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String, index=True, nullable=False)
    account_type: Mapped[AccountType] = mapped_column(
        Enum(
            AccountType,
            values_callable=lambda c: [e.value for e in c],
            native_enum=False
        ), nullable=False, server_default=AccountType.CHECKING
    )
    goal_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=True)
    known_balance: Mapped[Decimal | None] = mapped_column(Numeric(12, 2), nullable=True)
    known_balance_date: Mapped[date | None] = mapped_column(DATE, nullable=True)

    transactions: Mapped[List["Transaction"]] = relationship("Transaction", back_populates="account")

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False)
    user: Mapped["User"] = relationship("User", back_populates="accounts")

    bank_id: Mapped[int | None] = mapped_column(ForeignKey("banks.id", ondelete="RESTRICT"), nullable=True)
    bank: Mapped["Bank | None"] = relationship("Bank", back_populates="accounts")

    outgoing_transfers: Mapped[List["Transfer"]] = relationship(
        "Transfer", back_populates="source_account",
        foreign_keys="Transfer.source_account_id", passive_deletes="all",
    )
    incoming_transfers: Mapped[List["Transfer"]] = relationship(
        "Transfer", back_populates="target_account",
        foreign_keys="Transfer.target_account_id", passive_deletes="all",
    )

    __table_args__ = (UniqueConstraint("name", "user_id", "bank_id", name="uq_accounts_name_user_bank",
                                       postgresql_nulls_not_distinct=True),
                      CheckConstraint(
                          "(known_balance IS NOT NULL AND known_balance_date IS NOT NULL) OR "
                          "(known_balance IS NULL AND known_balance_date IS NULL)",
                          name="ck_accounts_known_balance_pair"
                      ))

    def __str__(self):
        return self.name
