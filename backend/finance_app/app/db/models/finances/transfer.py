from typing import TYPE_CHECKING, List
from datetime import date
from decimal import Decimal

from sqlalchemy import String, Integer, ForeignKey, CheckConstraint, Numeric, DATE
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.finance_app.app.db.base import Base

if TYPE_CHECKING:
    from backend.finance_app.app.db.models.common.user import User
    from backend.finance_app.app.db.models.finances.account import Account
    from backend.finance_app.app.db.models.finances.transaction import Transaction


class Transfer(Base):
    __tablename__ = "transfers"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    transfer_date: Mapped[date] = mapped_column(DATE, nullable=False)
    destination: Mapped[str | None] = mapped_column(String, nullable=True)

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False)
    user: Mapped["User"] = relationship("User", back_populates="transfers")

    source_account_id: Mapped[int] = mapped_column(ForeignKey("accounts.id", ondelete="RESTRICT"), nullable=False)
    source_account: Mapped["Account"] = relationship("Account", back_populates="outgoing_transfers", foreign_keys=[source_account_id])

    target_account_id: Mapped[int] = mapped_column(ForeignKey("accounts.id", ondelete="RESTRICT"), nullable=False)
    target_account: Mapped["Account"] = relationship("Account", back_populates="incoming_transfers", foreign_keys=[target_account_id])

    transactions: Mapped[List["Transaction"]] = relationship(
        "Transaction", back_populates="transfer", cascade="all, delete-orphan"
    )


    __table_args__ = (CheckConstraint("amount > 0", name="transfer_amount_check"),
                      CheckConstraint("source_account_id != target_account_id", name="transfer_accounts_differ_check"))

    def __str__(self):
        return f"{self.source_account_id} -> {self.target_account_id}"
