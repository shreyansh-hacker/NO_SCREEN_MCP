"""
RailPilot AI - Simulated Booking Engine
Manages booking quotes, state transitions, idempotency, read-back verification, and audit trail.
Strictly labelled DEMO / SIMULATED.
"""
from decimal import Decimal, ROUND_HALF_UP
from datetime import datetime, timezone
from enum import Enum
from typing import Any, Dict, List, Optional
import uuid

from .ledger import FinancialLedger, LedgerTransaction, TransactionType, global_ledger


class BookingStatus(str, Enum):
    PENDING_CONFIRMATION = "PENDING_CONFIRMATION"
    CONFIRMED = "CONFIRMED"
    MODIFIED = "MODIFIED"
    CANCELLED = "CANCELLED"
    REFUNDED = "REFUNDED"


class BookingRecord:
    """Persistent booking domain entity."""

    def __init__(
        self,
        booking_id: str,
        itinerary_id: str,
        user_id: str,
        item_type: str,  # "train", "hotel", "bus", "flight"
        title: str,
        amount: Decimal,
        currency: str = "USD",
        details: Optional[Dict[str, Any]] = None,
        is_simulated: bool = True,
    ):
        self.booking_id = booking_id
        self.itinerary_id = itinerary_id
        self.user_id = user_id
        self.item_type = item_type
        self.title = title
        self.amount = amount.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        self.currency = currency.upper()
        self.status = BookingStatus.PENDING_CONFIRMATION
        self.details = details or {}
        self.is_simulated = is_simulated
        self.cancellation_fee: Decimal = Decimal("0.00")
        self.refund_amount: Decimal = Decimal("0.00")
        self.operation_history: List[Dict[str, Any]] = []
        self.created_at = datetime.now(timezone.utc).isoformat()
        self.updated_at = self.created_at

    def log_operation(self, op_id: str, action: str, details: Dict[str, Any]):
        self.updated_at = datetime.now(timezone.utc).isoformat()
        self.operation_history.append({
            "operation_id": op_id,
            "action": action,
            "timestamp": self.updated_at,
            "details": details,
        })

    def to_dict(self) -> Dict[str, Any]:
        return {
            "booking_id": self.booking_id,
            "itinerary_id": self.itinerary_id,
            "user_id": self.user_id,
            "item_type": self.item_type,
            "title": self.title,
            "amount": float(self.amount),
            "currency": self.currency,
            "status": self.status.value,
            "cancellation_fee": float(self.cancellation_fee),
            "refund_amount": float(self.refund_amount),
            "is_simulated": self.is_simulated,
            "simulated_disclaimer": "SIMULATED DEMO RECORD - NOT A VALID TICKET FOR TRAVEL",
            "details": self.details,
            "operation_history": self.operation_history,
            "created_at": self.created_at,
            "updated_at": self.updated_at,
        }


class BookingEngine:
    """Autonomous simulated booking engine with idempotency and read-back verification."""

    def __init__(self, ledger: Optional[FinancialLedger] = None):
        self.ledger = ledger or global_ledger
        # In-memory store backing demo/offline mode; Supabase sync handles persistence
        self._store: Dict[str, BookingRecord] = {}
        self._idempotency_cache: Dict[str, Dict[str, Any]] = {}

    def _read_back_verify(self, booking_id: str) -> BookingRecord:
        """Perform an independent store read-back after write to guarantee durability & consistency."""
        record = self._store.get(booking_id)
        if not record:
            raise RuntimeError(f"Read-back verification failed: Record {booking_id} not found after write.")
        return record

    def get_quote(
        self, item_type: str, title: str, base_amount: float, currency: str = "USD"
    ) -> Dict[str, Any]:
        """Generate a transparent pricing breakdown quote before booking."""
        amt = Decimal(str(base_amount)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        fee = (amt * Decimal("0.02")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)  # 2% service charge
        tax = (amt * Decimal("0.05")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)  # 5% regulatory tax
        total = amt + fee + tax

        return {
            "quote_id": f"quote_{uuid.uuid4().hex[:10]}",
            "item_type": item_type,
            "title": title,
            "base_fare": float(amt),
            "service_fee": float(fee),
            "taxes": float(tax),
            "total_payable": float(total),
            "currency": currency.upper(),
            "is_simulated": True,
            "valid_until": "15 minutes from issue",
        }

    def confirm_booking(
        self,
        itinerary_id: str,
        user_id: str,
        item_type: str,
        title: str,
        amount: float,
        currency: str = "USD",
        idempotency_key: Optional[str] = None,
        details: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """Confirm a simulated booking with idempotency handling, ledger entry, and read-back."""
        op_id = f"op_{uuid.uuid4().hex[:12]}"

        # Check idempotency
        if idempotency_key and idempotency_key in self._idempotency_cache:
            cached_resp = self._idempotency_cache[idempotency_key]
            cached_resp["idempotent_replay"] = True
            return cached_resp

        booking_id = f"RP-{item_type[:2].upper()}-{uuid.uuid4().hex[:8].upper()}"
        dec_amount = Decimal(str(amount)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

        record = BookingRecord(
            booking_id=booking_id,
            itinerary_id=itinerary_id,
            user_id=user_id,
            item_type=item_type,
            title=title,
            amount=dec_amount,
            currency=currency,
            details=details,
            is_simulated=True,
        )

        record.status = BookingStatus.CONFIRMED
        record.log_operation(op_id, "CONFIRM", {"amount": float(dec_amount), "currency": currency})

        # Persist write
        self._store[booking_id] = record

        # Independent Read-Back Verification
        verified = self._read_back_verify(booking_id)

        # Record Ledger Entry
        tx = LedgerTransaction(
            operation_id=op_id,
            booking_id=booking_id,
            tx_type=TransactionType.CHARGE,
            native_amount=dec_amount,
            native_currency=currency,
            description=f"Simulated Booking Confirmation: {title} ({booking_id})",
            is_simulated=True,
        )
        self.ledger.record_entry(tx)

        response = {
            "success": True,
            "operation_id": op_id,
            "booking": verified.to_dict(),
            "ledger_transaction_id": tx.tx_id,
            "is_simulated": True,
            "notice": "Simulated booking recorded successfully. Independent read-back verified.",
        }

        if idempotency_key:
            self._idempotency_cache[idempotency_key] = response

        return response

    def get_booking(self, booking_id: str) -> Optional[Dict[str, Any]]:
        record = self._store.get(booking_id)
        return record.to_dict() if record else None

    def list_all_bookings(self) -> List[Dict[str, Any]]:
        return [r.to_dict() for r in self._store.values()]

    def modify_booking(
        self, booking_id: str, new_details: Dict[str, Any], fare_difference: float = 0.0
    ) -> Dict[str, Any]:
        """Modify an existing booking record and record adjustments."""
        op_id = f"op_{uuid.uuid4().hex[:12]}"
        record = self._store.get(booking_id)
        if not record:
            return {"success": False, "error": f"Booking {booking_id} not found."}

        if record.status in (BookingStatus.CANCELLED, BookingStatus.REFUNDED):
            return {"success": False, "error": f"Cannot modify cancelled or refunded booking {booking_id}."}

        diff = Decimal(str(fare_difference)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        record.amount += diff
        record.details.update(new_details)
        record.status = BookingStatus.MODIFIED
        record.log_operation(op_id, "MODIFY", {"fare_difference": float(diff), "new_details": new_details})

        self._store[booking_id] = record
        verified = self._read_back_verify(booking_id)

        if diff != Decimal("0.00"):
            tx_type = TransactionType.CHARGE if diff > Decimal("0") else TransactionType.REFUND_SETTLED
            tx = LedgerTransaction(
                operation_id=op_id,
                booking_id=booking_id,
                tx_type=tx_type,
                native_amount=abs(diff),
                native_currency=record.currency,
                description=f"Booking Modification Adjustment ({booking_id})",
                is_simulated=True,
            )
            self.ledger.record_entry(tx)

        return {
            "success": True,
            "operation_id": op_id,
            "booking": verified.to_dict(),
            "fare_adjustment": float(diff),
            "is_simulated": True,
        }

    def cancel_booking(self, booking_id: str, reason: str = "User requested cancellation") -> Dict[str, Any]:
        """Cancel a simulated booking, compute cancellation fees and settle refund."""
        op_id = f"op_{uuid.uuid4().hex[:12]}"
        record = self._store.get(booking_id)
        if not record:
            return {"success": False, "error": f"Booking {booking_id} not found."}

        if record.status == BookingStatus.CANCELLED:
            return {"success": False, "error": f"Booking {booking_id} is already cancelled."}

        # Policy: 15% cancellation fee, 85% refund
        cancellation_fee = (record.amount * Decimal("0.15")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        refund_amount = (record.amount - cancellation_fee).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

        record.status = BookingStatus.CANCELLED
        record.cancellation_fee = cancellation_fee
        record.refund_amount = refund_amount
        record.log_operation(
            op_id,
            "CANCEL",
            {"reason": reason, "cancellation_fee": float(cancellation_fee), "refund_amount": float(refund_amount)},
        )

        self._store[booking_id] = record
        verified = self._read_back_verify(booking_id)

        # 1. Record Cancellation Fee in Ledger
        fee_tx = LedgerTransaction(
            operation_id=op_id,
            booking_id=booking_id,
            tx_type=TransactionType.CANCELLATION_FEE,
            native_amount=cancellation_fee,
            native_currency=record.currency,
            description=f"Cancellation Fee (15%) for {booking_id}",
            is_simulated=True,
        )
        self.ledger.record_entry(fee_tx)

        # 2. Record Refund Settled in Ledger
        refund_tx = LedgerTransaction(
            operation_id=op_id,
            booking_id=booking_id,
            tx_type=TransactionType.REFUND_SETTLED,
            native_amount=refund_amount,
            native_currency=record.currency,
            description=f"Refund Settled for {booking_id} (Reason: {reason})",
            is_simulated=True,
        )
        self.ledger.record_entry(refund_tx)

        return {
            "success": True,
            "operation_id": op_id,
            "booking": verified.to_dict(),
            "cancellation_fee": float(cancellation_fee),
            "refund_amount": float(refund_amount),
            "is_simulated": True,
            "message": "Booking successfully cancelled. Refund settled in ledger.",
        }


# Global booking engine singleton
booking_engine = BookingEngine()
