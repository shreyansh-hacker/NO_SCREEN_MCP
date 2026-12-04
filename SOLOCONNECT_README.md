# SoloConnect — Zero-Screen Trusted Travel Network

Independent, persistent, feature-flagged MCP module integrated into RailPilot AI (`frontend/src/lib/soloconnect/`).

## Overview
SoloConnect enables AI voice and chat assistants operating over RailPilot AI's public Streamable HTTP MCP endpoint (`/mcp`) to discover compatible synthetic demo travel companions, find shared train journey companions, manage mutual-consent connections, join/leave destination Travel Circles, log simulated safety check-ins or assistance requests, submit moderation reports, and withdraw consent with immediate discovery exclusion.

## Module Architecture (`frontend/src/lib/soloconnect/`)
- `index.ts` — Public module exports
- `config.ts` — Server-only environment configuration and `SOLOCONNECT_ENABLED` flag
- `constants.ts` — Model weights, limits, enums, and safety/demo disclaimers
- `types.ts` — Privacy-preserving DTOs and structured `SoloConnectError` types
- `schemas.ts` — Zod schemas for all 13 MCP tools
- `database/` — Lazy `@supabase/supabase-js` client (`client.ts`), `SupabaseSoloConnectRepository` + test-only `FixtureSoloConnectRepository` (`repository.ts`), isolated SQL migration (`migrations/001_soloconnect_schema.sql`), and synthetic seed dataset (`seed.ts`)
- `matching/` — Deterministic Weighted Hybrid Compatibility Model (`compatibility.model.ts`, `date-overlap.ts`, `interest-similarity.ts`, `route-overlap.ts`, `ranking.ts`)
- `services/` — Domain services (`profile.service.ts`, `matching.service.ts`, `journey.service.ts`, `connection.service.ts`, `circle.service.ts`, `safety.service.ts`, `privacy.service.ts`)
- `security/` — Input/PII validation (`validation.ts`), output sanitization (`sanitization.ts`), workspace & demo peer isolation (`isolation.ts`), and consent/expiry enforcement (`consent.ts`)
- `mcp/` — `registerSoloConnectTools(server)` (`registerTools.ts`) and error-isolated handlers (`handlers.ts`)
- `tests/` — Unit, integration, resilience, and Streamable HTTP MCP tests

## Environment Variables (Server-Only)
Add to server environment (never prefix with `NEXT_PUBLIC_`):
```env
SOLOCONNECT_ENABLED=false
SOLOCONNECT_DEMO_MODE=true
SOLOCONNECT_SUPABASE_URL=
SOLOCONNECT_SUPABASE_SERVICE_ROLE_KEY=
SOLOCONNECT_DB_TIMEOUT_MS=8000
```

## 13 MCP Tools (Registered when `SOLOCONNECT_ENABLED=true`)
1. `create_solo_profile`
2. `get_solo_profile`
3. `update_solo_profile`
4. `find_solo_matches`
5. `find_journey_companions`
6. `request_solo_connection`
7. `respond_solo_connection`
8. `list_travel_circles`
9. `join_travel_circle`
10. `leave_travel_circle`
11. `get_my_connections`
12. `solo_safety_action`
13. `withdraw_solo_consent`

## Compatibility Formula
```text
Compatibility Score =
  0.30 * Date Overlap Score
+ 0.25 * Interest Similarity Score
+ 0.20 * Route Overlap Score
+ 0.15 * Travel Style Score
+ 0.10 * Budget Compatibility Score
```
All component scores are normalized `0–100`. Compatibility is never a safety rating, identity verification, or proof of trustworthiness.

## Running Automated Tests
```bash
npx tsc -p frontend/tsconfig.json --noEmit
```
SoloConnect's isolated test suite (`frontend/src/lib/soloconnect/tests/*.test.ts`) executes with Node `node:test` + `jiti` against `FixtureSoloConnectRepository` and local fault-injection resilience checks.
