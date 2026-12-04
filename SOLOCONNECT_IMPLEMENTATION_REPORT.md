# SoloConnect — Implementation Report

## 1. Phase 0 & Original Application Architecture
- **Base Git Revision**: `1416bbe456fd7ad66afa41db94125d11860ef2e4` (`feat/railpilot-foundation-admin`)
- **Working Branch**: `feat/soloconnect-mcp`
- **Production MCP Entrypoint**: `frontend/src/app/mcp/route.ts` -> `createTravelMcpServer()` in `frontend/src/lib/mcp/travelMcpServer.ts` (served at `https://no-screen-mcp.vercel.app/mcp`).
- **Runtime Storage Observed**:
  - `frontend/src/lib/mcp/travelMcpServer.ts` uses `globalThis.__railpilot_demo_mcp_store` (`Map` + array) for ephemeral simulated itineraries, bookings, idempotency cache, and ledger transactions.
  - `backend/booking/engine.py`, `backend/itinerary/engine.py`, and `backend/api/main.py` use Python in-memory dictionaries/lists.
  - `backend/database/migrations/001_initial_schema.sql` defines 19 PostgreSQL tables, but no active Supabase SDK or runtime PostgreSQL driver existed in `frontend/package.json` prior to this implementation.

## 2. Actual Implemented SoloConnect Architecture
- Implemented as a fully independent module at `frontend/src/lib/soloconnect/` with zero dependency from any existing travel provider, booking engine, itinerary engine, financial ledger, or frontend UI component.
- Connected to `frontend/src/lib/mcp/travelMcpServer.ts` through a single gated hook:
  - `if (isSoloConnectEnabled()) { registerSoloConnectTools(server); }`
- **Existing 18 MCP tools**: Completely preserved (zero changes to names, descriptions, Zod schemas, execution paths, or RAM storage).
- **New SoloConnect MCP tools**: 13 typed tools registered only when `SOLOCONNECT_ENABLED=true`, bringing combined tool count to `31`.

## 3. Implemented Weighted Hybrid Compatibility Model
Deterministic formula implemented in `frontend/src/lib/soloconnect/matching/compatibility.model.ts`:
- **Travel Date Overlap (`0.30`)**: Inclusive UTC day overlap divided by union span (`overlapDays / unionDays * 100`). Disjoint dates yield `overlapDays = 0` and are excluded by mandatory eligibility filters.
- **Interest Similarity (`0.25`)**: Normalized lowercase tag Jaccard similarity (`|A ∩ B| / |A ∪ B| * 100`). Both empty -> neutral `50`; one empty -> `0`.
- **Journey Route Overlap (`0.20`)**: Segment-pair scoring distinguishing `EXACT_TRAIN_AND_DATE` (`100`), `SAME_CORRIDOR_SAME_DATE` (`85`), `CORRIDOR_SIMILARITY` (`65–75`), and `SHARED_HUB` (`45`). Missing segments in destination matching use documented neutral fallback `50`; `find_journey_companions` requires `route_overlap_score > 0` (no fallback).
- **Travel Style (`0.15`)**: Deterministic affinity matrix across `slow_rail`, `heritage`, `cultural`, `nature`, `backpacker`, `budget`, `comfort` (`100` exact, `25–85` paired, `50` if missing).
- **Budget Compatibility (`0.10`)**: Interval overlap ratio (`60–100`) when currencies match and ranges overlap; gap-decay (`0–59`) when disjoint; `50` when optional budgets are omitted or currencies differ.
- Mandatory eligibility filters (`ranking.ts`): same normalized destination, overlapping dates, `opt_in_consent === true`, `is_active === true`, unexpired `expires_at` & `travel_end_date`, `candidate.id !== requester.id`, not in `BLOCKED` pairs, and exact `workspace_id` match.

## 4. Security & Public Demo Isolation
- Bounded `workspace_id` validation (`^[a-zA-Z0-9_-]{3,40}$`) enforced on every repository query and service method.
- PII input rejection (`validation.ts`) blocks emails, phone numbers, external URLs, and hotel room/apartment patterns in aliases, greetings, notes, and reports.
- Output projection (`sanitization.ts`) returns allowlisted DTO fields only and redacts accidental tokens/emails/URLs.
- Controlled synthetic demo peer responses (`isolation.ts`) prohibit requester self-acceptance and require `demo_synthetic_peer_ack: true` for `SYNTHETIC_PEER` acceptance, explicitly noting that synthetic peer acceptance is not verified real human consent.
- Safety check-ins and assistance requests are explicitly tagged `is_simulated: true` and `notification_mode: "SIMULATED_DEMO_LOG"`.

## 5. Files Changed Outside `frontend/src/lib/soloconnect/`
1. `frontend/package.json` — Added `"@supabase/supabase-js": "^2.120.0"` only (no unrelated upgrades).
2. `frontend/package-lock.json` — Lockfile update corresponding to `@supabase/supabase-js`.
3. `frontend/src/lib/mcp/travelMcpServer.ts` — Imported `isSoloConnectEnabled` and `registerSoloConnectTools` (+2 lines) and conditionally called `registerSoloConnectTools(server)` (+3 lines).
4. `.env.example` — Added SoloConnect server-only environment variable template entries (+7 lines).
5. `backend/database/migrations/002_soloconnect_schema.sql` — Canonical additive SoloConnect PostgreSQL migration mirroring `frontend/src/lib/soloconnect/database/migrations/001_soloconnect_schema.sql`.

## 6. Known Limitations & Remaining Blockers
- **Missing Live Supabase Credentials**: Neither `.env` nor shell environment contains `SOLOCONNECT_SUPABASE_URL` or `SOLOCONNECT_SUPABASE_SERVICE_ROLE_KEY` (nor `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY`). Live PostgreSQL persistence tests are therefore **BLOCKED** pending credentials and migration application.
- **Vercel Preview Deployment Blocked**: `vercel` CLI is not installed/authenticated in this environment (`where.exe vercel` returned none, `.vercel` directory absent). Preview deployment and remote verification remain **BLOCKED** until pushed/deployed with Vercel credentials.
- **Pre-existing Local Turbopack Build Issue**: On Windows in this environment, `npm run build` (`next build` with Turbopack `next@16.4.6`) panicked spawning a CSS loader subprocess for `maplibre-gl.css.css` even on the unmodified baseline commit `1416bbe`; `tsc --noEmit` passes cleanly (`exit 0`).
