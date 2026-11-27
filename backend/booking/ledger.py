"""
RailPilot AI - Financial Ledger
Tracks booking charges, cancellation fees, pending/settled refunds, and budgets with Decimal precision.
Separates native transaction currency from reference FX conversions.
"""
from decimal import Decimal, ROUND_HALF_UP
from datetime import datetime, timezone
from enum import Enum
from typing import Any, Dict, List, Optional
import uuid


class TransactionType(str, Enum):
    CHARGE = "CHARGE"
    CANCELLATION_FEE = "CANCELLATION_FEE"
    REFUND_PENDING = "REFUND_PENDING"
    REFUND_SETTLED = "REFUND_SETTLED"
    REPLACEMENT_EXPENSE = "REPLACEMENT_EXPENSE"


class LedgerTransaction:
    """Immutable financial ledger transaction record."""

    def __init__(
        self,
        operation_id: str,
        booking_id: str,
        tx_type: TransactionType,
        native_amount: Decimal,
        native_currency: str = "USD",
        fx_rate: Decimal = Decimal("1.0"),
        fx_currency: str = "USD",
        description: str = "",
        is_simulated: bool = True,
    ):
        self.tx_id = f"tx_{uuid.uuid4().hex[:12]}"
        self.operation_id = operation_id
        self.booking_id = booking_id
        self.tx_type = tx_type
        self.native_amount = native_amount.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        self.native_currency = native_currency.upper()
        self.fx_rate = fx_rate
        self.fx_currency = fx_currency.upper()
        self.fx_amount = (native_amount * fx_rate).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        self.description = description
        self.is_simulated = is_simulated
        self.created_at = datetime.now(timezone.utc).isoformat()

    def to_dict(self) -> Dict[str, Any]:
        return {
            "tx_id": self.tx_id,
            "operation_id": self.operation_id,
            "booking_id": self.booking_id,
            "type": self.tx_type.value,
            "native_amount": float(self.native_amount),
            "native_currency": self.native_currency,
            "fx_rate": float(self.fx_rate),
            "fx_currency": self.fx_currency,
            "fx_amount": float(self.fx_amount),
            "description": self.description,
            "is_simulated": self.is_simulated,
            "created_at": self.created_at,
        }


class FinancialLedger:
    """Manages transaction entries, balances, refunds, and reconciliation."""

    def __init__(self, initial_budget: Decimal = Decimal("1000.00"), base_currency: str = "USD"):
        self.initial_budget = initial_budget
        self.base_currency = base_currency
        self.transactions: List[LedgerTransaction] = []

    def record_entry(self, tx: LedgerTransaction) -> LedgerTransaction:
        self.transactions.append(tx)
        return tx

    def get_summary(self) -> Dict[str, Any]:
        """Calculates total charges, fees, refunds, net expense, and remaining budget in base currency."""
        total_charges = Decimal("0.00")
        total_cancellation_fees = Decimal("0.00")
        pending_refunds = Decimal("0.00")
        settled_refunds = Decimal("0.00")
        replacement_expenses = Decimal("0.00")

        for tx in self.transactions:
            amt = tx.fx_amount
            if tx.tx_type == TransactionType.CHARGE:
                total_charges += amt
            elif tx.tx_type == TransactionType.CANCELLATION_FEE:
                total_cancellation_fees += amt
            elif tx.tx_type == TransactionType.REFUND_PENDING:
                pending_refunds += amt
            elif tx.tx_type == TransactionType.REFUND_SETTLED:
                settled_refunds += amt
            elif tx.tx_type == TransactionType.REPLACEMENT_EXPENSE:
                replacement_expenses += amt

        # Net Expense = Charges + Fees + Replacements - Settled Refunds
        net_expense = (total_charges + total_cancellation_fees + replacement_expenses - settled_refunds).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )
        remaining_budget = (self.initial_budget - net_expense).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )

        return {
            "initial_budget": float(self.initial_budget),
            "base_currency": self.base_currency,
            "total_charges": float(total_charges),
            "total_cancellation_fees": float(total_cancellation_fees),
            "pending_refunds": float(pending_refunds),
            "settled_refunds": float(settled_refunds),
            "replacement_expenses": float(replacement_expenses),
            "net_expense": float(net_expense),
            "remaining_budget": float(remaining_budget),
            "total_transactions_count": len(self.transactions),
            "disclaimer": "Simulated financial reconciliation ledger with Decimal precision.",
        }

    def get_all_transactions(self) -> List[Dict[str, Any]]:
        return [t.to_dict() for t in self.transactions]


# Global ledger singleton
global_ledger = FinancialLedger()
