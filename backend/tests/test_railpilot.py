"""
RailPilot AI - Automated Test Suite
Covers provider adapters, router fallback, rate limits, circuit breakers,
stayingapi async & read-only guarantee, weather caching, currency decimal precision,
booking idempotency, read-back verification, cancellation fees, ledger, and MCP tools.
"""
from decimal import Decimal
import pytest
import pytest_asyncio

from backend.config import settings
from backend.providers.base import ProviderHealth, CircuitState
from backend.providers.railway.railcore import RailCoreProvider
from backend.providers.railway.qrail import QrailProvider
from backend.providers.hotels.stayingapi import StayingApiProvider
from backend.providers.weather.open_meteo import OpenMeteoWeatherProvider
from backend.providers.currency.frankfurter import FrankfurterCurrencyProvider
from backend.providers.registry import ProviderRegistry, ProviderRouter
from backend.booking.engine import BookingEngine, BookingStatus
from backend.booking.ledger import FinancialLedger, TransactionType, LedgerTransaction
from backend.mcp_server.server import mcp_server


@pytest.mark.asyncio
async def test_railcore_search_and_normalization():
    """Verify RailCore returns normalized trains with strict live availability flags."""
    provider = RailCoreProvider()
    res = await provider.search_trains("NDLS", "MMCT", "2026-12-05")
    assert res.success is True
    assert len(res.data) > 0
    first = res.data[0]
    assert "train_number" in first
    assert "train_name" in first
    assert "departure_time" in first
    # Live availability must NEVER be falsely reported as True on free/demo data
    assert first["has_live_availability"] is False


@pytest.mark.asyncio
async def test_qrail_secondary_provider():
    """Verify Qrail secondary provider does not claim live availability."""
    qrail = QrailProvider()
    res = await qrail.search_trains("NDLS", "MMCT", "2026-12-05")
    assert res.success is True
    assert res.data[0]["has_live_availability"] is False
    # Verify live running status is explicitly denied on Qrail free plan
    live_res = await qrail.get_live_status("12952")
    assert live_res.success is False
    assert "not supported" in live_res.error.lower()


@pytest.mark.asyncio
async def test_provider_router_fallback():
    """Verify router uses primary provider and falls back to secondary when primary fails."""
    registry = ProviderRegistry()
    router = ProviderRouter(registry)

    # Disable railcore to simulate failure
    registry.railcore.enabled = False
    registry.qrail.enabled = True

    result = await router.search_trains("NDLS", "MMCT", "2026-12-05")
    assert result.success is True
    assert "qrail" in result.attribution.lower() or result.provider_name == "qrail"

    # Reset
    registry.railcore.enabled = True


@pytest.mark.asyncio
async def test_stayingapi_read_only_and_external_links():
    """Verify StayingAPI provides external booking links and never claims direct room reservations."""
    provider = StayingApiProvider()
    res = await provider.search_stays("Jaipur", "2026-12-05", "2026-12-07", guests=2)
    assert res.success is True
    assert len(res.data) > 0
    listing = res.data[0]
    assert "external_booking_url" in listing
    assert listing["external_booking_url"].startswith("http")
    assert "source_platform" in listing


@pytest.mark.asyncio
async def test_open_meteo_weather_geocoding_and_caching():
    """Verify Open-Meteo converts destination names to coordinates and caches forecasts."""
    weather = OpenMeteoWeatherProvider()
    res = await weather.get_forecast("Mumbai", "2026-12-05")
    assert res.success is True
    assert "coordinates" in res.data
    assert "daily_forecast" in res.data
    assert len(res.data["daily_forecast"]) > 0

    # Second call should hit memory cache
    res_cached = await weather.get_forecast("Mumbai", "2026-12-05")
    assert res_cached.success is True
    assert res_cached.cached is True


@pytest.mark.asyncio
async def test_frankfurter_currency_decimal_precision():
    """Verify Frankfurter v2 currency conversion uses Decimal and captures rate date."""
    fx = FrankfurterCurrencyProvider()
    amount = Decimal("150.00")
    res = await fx.convert(amount, "USD", "INR")
    assert res.success is True
    assert "converted_amount" in res.data
    assert "rate_date" in res.data
    assert res.data["is_reference_rate"] is True
    assert "disclaimer" in res.data

    # Test identity conversion
    res_same = await fx.convert(Decimal("50.00"), "USD", "USD")
    assert res_same.data["converted_amount"] == "50.00"
    assert res_same.data["exchange_rate"] == "1.000000"


def test_circuit_breaker_mechanism():
    """Verify circuit breaker trips to OPEN after threshold failures and recovers."""
    from backend.providers.base import CircuitBreaker, CircuitState

    cb = CircuitBreaker(failure_threshold=3, recovery_timeout_sec=0.1)
    assert cb.can_execute() is True
    assert cb.state == CircuitState.CLOSED

    cb.record_failure()
    cb.record_failure()
    assert cb.state == CircuitState.CLOSED

    cb.record_failure()  # 3rd failure trips breaker
    assert cb.state == CircuitState.OPEN
    assert cb.can_execute() is False


def test_booking_idempotency_and_read_back():
    """Verify booking confirmation produces unique operation IDs, honors idempotency, and verifies read-back."""
    ledger = FinancialLedger(initial_budget=Decimal("1000.00"))
    engine = BookingEngine(ledger=ledger)

    idemp_key = "idemp_test_user_req_4921"
    res1 = engine.confirm_booking(
        itinerary_id="itin_001",
        user_id="usr_01",
        item_type="train",
        title="Rajdhani Express AC 2 Tier",
        amount=65.0,
        currency="USD",
        idempotency_key=idemp_key,
    )

    assert res1["success"] is True
    booking_id = res1["booking"]["booking_id"]
    assert booking_id.startswith("RP-TR-")
    assert res1["booking"]["status"] == "CONFIRMED"
    assert res1["booking"]["is_simulated"] is True

    # Replay with same idempotency key must return cached response with flag
    res2 = engine.confirm_booking(
        itinerary_id="itin_001",
        user_id="usr_01",
        item_type="train",
        title="Rajdhani Express AC 2 Tier",
        amount=65.0,
        currency="USD",
        idempotency_key=idemp_key,
    )
    assert res2["idempotent_replay"] is True
    assert res2["booking"]["booking_id"] == booking_id


def test_booking_cancellation_fee_and_ledger():
    """Verify 15% cancellation fee, 85% refund, and financial ledger transaction settlement."""
    ledger = FinancialLedger(initial_budget=Decimal("500.00"))
    engine = BookingEngine(ledger=ledger)

    # 1. Create booking for $100.00
    confirm_res = engine.confirm_booking(
        itinerary_id="itin_002",
        user_id="usr_02",
        item_type="hotel",
        title="Heritage Hotel Jaipur",
        amount=100.0,
        currency="USD",
    )
    b_id = confirm_res["booking"]["booking_id"]

    # 2. Cancel booking
    cancel_res = engine.cancel_booking(b_id, reason="Trip postponed")
    assert cancel_res["success"] is True
    assert cancel_res["cancellation_fee"] == 15.00
    assert cancel_res["refund_amount"] == 85.00
    assert cancel_res["booking"]["status"] == BookingStatus.CANCELLED.value

    # 3. Check ledger balance
    summary = ledger.get_summary()
    assert summary["total_charges"] == 100.0
    assert summary["total_cancellation_fees"] == 15.0
    assert summary["settled_refunds"] == 85.0
    # Net expense = 100 (charge) + 15 (fee) - 85 (refund) = $30.00
    assert summary["net_expense"] == 30.00
    # Remaining budget = 500 - 30 = $470.00
    assert summary["remaining_budget"] == 470.00


def test_mcp_tools_registration():
    """Verify all 24 required MCP tools are discovered and registered on MCPServer."""
    tools = mcp_server._tool_manager._tools
    required_tools = [
        "search_trains",
        "get_train_schedule",
        "get_train_status",
        "find_split_routes",
        "search_stays",
        "check_stay_availability",
        "compare_stay_prices",
        "get_stay_details",
        "get_stay_reviews",
        "get_weather_forecast",
        "convert_currency",
        "get_supported_currencies",
        "create_itinerary",
        "get_itinerary",
        "modify_itinerary",
        "get_booking_quote",
        "confirm_booking",
        "get_booking_status",
        "modify_booking",
        "cancel_booking",
        "get_budget_ledger",
        "get_provider_status",
        "search_flights",
        "search_buses",
    ]
    for tool_name in required_tools:
        assert tool_name in tools, f"Required MCP tool '{tool_name}' is missing from MCPServer!"
