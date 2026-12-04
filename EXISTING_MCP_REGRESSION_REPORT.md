# Existing MCP Server Zero-Regression Report

## 1. Baseline Captured Before Code Changes
- **Git HEAD**: `1416bbe456fd7ad66afa41db94125d11860ef2e4`
- **Production Endpoint Checked**: `https://no-screen-mcp.vercel.app/mcp` (`18` tools, HTTP `200`).
  - Pre-existing production behaviors observed at baseline:
    - `search_stays` returned `success: false` (`"No live accommodations returned for Jaipur right now."`).
    - Ephemeral `globalThis.__railpilot_demo_mcp_store` state did not persist across separate Vercel serverless instances (`get_itinerary`, `modify_itinerary`, `get_booking_status`, `cancel_booking` returned `"not found"` when routed to another instance; `get_budget_ledger` returned `total_transactions_count: 0`).
- **Local Next.js Baseline Captured**: `http://localhost:3011/mcp` (`18` tools, HTTP `200`).
  - With no local `.env` API keys, `search_trains` / `track_live_train` / `find_split_routes` / `search_stays` reported expected unconfigured key messages; `resolve_stations`, `plan_multimodal_journey`, `get_weather_forecast`, `convert_currency`, `create_itinerary`, `get_itinerary`, `modify_itinerary`, `get_booking_quote`, `confirm_booking`, `get_booking_status`, `modify_booking`, `cancel_booking`, `get_budget_ledger`, and `get_provider_status` all succeeded in-process.

## 2. Post-Implementation Verification Across Modes (Real Next.js `/mcp` HTTP Route)
Executed `regression_verify.mjs` against real `next dev` instances serving `frontend/src/app/mcp/route.ts`:

| Mode | `SOLOCONNECT_ENABLED` | DB State | Tools Registered | Schema/Description Diffs on Original 18 | Original 18 Execution | SoloConnect Probe |
| :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| Mode A | `false` | Disabled (no DB init) | `18` | `0` | Exact baseline match (18/18 HTTP 200) | Not registered |
| Mode B | `true` | Missing credentials | `31` | `0` | Exact baseline match (18/18 HTTP 200) | `list_travel_circles` -> `SOLOCONNECT_CONFIG_ERROR` |
| Mode C | `true` | Unreachable (`127.0.0.1:59999`) | `31` | `0` | Exact baseline match (18/18 HTTP 200) | `list_travel_circles` -> `SOLOCONNECT_DB_UNAVAILABLE` |
| Mode D | `true` | Working Live Supabase | — | — | **BLOCKED** (missing Supabase credentials) | **BLOCKED** (missing Supabase credentials) |

## 3. Conclusion
- **Zero regressions detected** across all 18 original tool names, descriptions, input schemas, response contracts, and error behavior when SoloConnect is disabled, enabled with missing credentials, or enabled with an unreachable database endpoint.
- **Note**: Verification with a live, working Supabase database in Next.js runtime remains **BLOCKED** pending Supabase credentials.
