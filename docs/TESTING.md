# Automated Testing Guide

Run the automated test suite using `pytest`:

```bash
python -m pytest backend/tests/test_railpilot.py -v
```

### Test Coverage Highlights
- `test_railcore_search_and_normalization`: Verifies RailCore normalization and strict live availability flags.
- `test_qrail_secondary_provider`: Ensures Qrail never claims live seat availability on free plan.
- `test_provider_router_fallback`: Tests router failing over to Qrail when RailCore is disabled or failing.
- `test_stayingapi_read_only_and_external_links`: Enforces read-only accommodation guarantees and external booking links.
- `test_open_meteo_weather_geocoding_and_caching`: Validates dynamic coordinate lookup and caching.
- `test_frankfurter_currency_decimal_precision`: Confirms Decimal mathematical precision in currency conversion.
- `test_circuit_breaker_mechanism`: Tests circuit breaker state transitions (`CLOSED` -> `OPEN` -> `HALF_OPEN`).
- `test_booking_idempotency_and_read_back`: Tests idempotency replay and independent read-back verification.
- `test_booking_cancellation_fee_and_ledger`: Validates cancellation fees, refund settlement, and net ledger balances.
- `test_mcp_tools_registration`: Asserts all 24 required MCP tools are registered.
