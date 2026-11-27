# API Providers & Capabilities

| Provider | Purpose | Environment Variable | Plan / Tier | Limitations & Rules |
| :--- | :--- | :--- | :--- | :--- |
| **Groq** | Natural language trip planning & tool calls | `GROQ_API_KEY` | Ultra-fast inference | Configurable model via `GROQ_MODEL`. Separated AI logic. |
| **RailCore** | Primary railway data (stations, trains, schedules) | `RAILCORE_API_KEY` | Developer Plan | Live availability only if permitted by plan. Circuit breaker protected. |
| **Qrail** | Secondary railway data (trains between stations, PNR) | `QRAIL_API_KEY` | Free Plan | Does NOT report live fare/seat availability on free plan. Used for schedule fallback. |
| **StayingAPI** | Multi-platform accommodation catalog | `STAYINGAPI_KEY` | Read-only API | **Read-only**. Provides external booking URLs. Handles 202 async jobs. |
| **Open-Meteo** | Weather forecast & geocoding | *None required* | Free non-commercial | Destination names dynamically resolved. Coordinates and forecasts cached. |
| **Frankfurter** | Reference currency conversion | *None required* | Public v2 API | Reference rates only. Calculations executed with Python `Decimal`. |
| **Flights Adapter** | Future flight search | *Unconfigured* | Mock fixture | Returns `PROVIDER_NOT_CONFIGURED` or `is_mock=True` fixtures. |
| **Buses Adapter** | Future bus search | *Unconfigured* | Mock fixture | Returns `PROVIDER_NOT_CONFIGURED` or `is_mock=True` fixtures. |
