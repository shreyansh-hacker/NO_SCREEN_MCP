# SoloConnect — Database Architecture & Migration Report

## 1. Inspection of Existing Schema (`backend/database/migrations/001_initial_schema.sql`)
- `001_initial_schema.sql` defines 19 tables (`profiles`, `user_preferences`, `providers`, `provider_health_checks`, `provider_usage_logs`, `trips`, `itineraries`, `itinerary_items`, `railway_stations`, `train_services`, `bookings`, `transactions`, `exchange_rates`, `weather_cache`, `cms_destinations`, `cms_faqs`, `solo_profiles`, `travel_circles`, `audit_logs`) plus RLS on 5 tables (`profiles`, `user_preferences`, `bookings`, `trips`, `audit_logs`).
- **Why existing `solo_profiles` and `travel_circles` were not reused directly**:
  - `solo_profiles` only has 5 columns (`id`, `display_name`, `travel_vibe`, `verified_traveller`, `active_circle`) and lacks `workspace_id`, `destination_normalized`, date ranges, `opt_in_consent`, `expires_at`, `interests`, `travel_style`, and `budget_min`/`budget_max`.
  - `travel_circles` lacks `workspace_id`, `topic_tags`, date ranges, `max_capacity`, `expires_at`, and capacity constraints.
  - Applying `001_initial_schema.sql` blindly would create 17 unused tables tied to unimplemented `profiles` / `auth.uid()` / `trips` chains.
- **Runtime Connection Inspection**: Prior to SoloConnect, no Supabase SDK existed in `frontend/package.json` and no Supabase URL/keys were configured locally (`.env` absent; `.env.example` holds placeholders only).

## 2. Isolated Additive Migration
Created identical additive migrations at:
- `frontend/src/lib/soloconnect/database/migrations/001_soloconnect_schema.sql`
- `backend/database/migrations/002_soloconnect_schema.sql`

### Tables Created (10 Namespaced Tables in `public`)
1. `soloconnect_profiles` — Privacy-preserving profiles, date check (`travel_end_date >= travel_start_date`), budget check, discovery & date composite indexes.
2. `soloconnect_preferences` — FK `profile_id -> soloconnect_profiles(id) ON DELETE CASCADE`.
3. `soloconnect_journey_segments` — FK `profile_id`, corridor + train + date indexes.
4. `soloconnect_connections` — Self-connection check (`requester_profile_id <> recipient_profile_id`), status enum check, and partial unique index preventing duplicate `PENDING`/`ACCEPTED`/`BLOCKED` pairs in either direction.
5. `soloconnect_travel_circles` — Capacity bounds (`max_capacity BETWEEN 2 AND 100`, `member_count <= max_capacity`), date bounds, discovery index.
6. `soloconnect_circle_memberships` — `UNIQUE (circle_id, profile_id)` for idempotent membership persistence.
7. `soloconnect_consent_events` — Consent grant, preference update, withdrawal, and expiry audit trail.
8. `soloconnect_safety_checkins` — `is_simulated` check-in log.
9. `soloconnect_assistance_requests` — Enforces `notification_mode = 'SIMULATED_DEMO_LOG'` and `is_simulated = TRUE`.
10. `soloconnect_moderation_reports` — Traveller and Circle moderation reports.

### Transaction-Safe PostgreSQL RPCs
- `soloconnect_join_circle(...)` — Uses `FOR UPDATE` row locking on `soloconnect_travel_circles` and `soloconnect_circle_memberships` to enforce `member_count < max_capacity` under concurrency and maintain exact active member counts.
- `soloconnect_leave_circle(...)` — Row-locked membership leave and count recalculation.
- `soloconnect_withdraw_consent(...)` — Atomically disables profile discovery, expires `PENDING`/`ACCEPTED` connections (preserving `BLOCKED`), removes active circle memberships, updates circle counts, and logs `CONSENT_WITHDRAWN`.

### Security Model
- RLS is enabled on all 10 `soloconnect_*` tables with zero permissive policies for `anon`/`authenticated`.
- Direct privileges on all 10 tables and 3 RPCs are explicitly `REVOKE`d from `anon` and `authenticated` (`EXECUTE` granted only to `service_role`).
- Server-only `getSoloConnectSupabaseClient()` (`frontend/src/lib/soloconnect/database/client.ts`) uses lazy initialization, `persistSession: false`, explicit request timeout (`AbortController`), and never imports/runs in browser context.

## 3. Supabase Connection & Live Persistence Status
- **Status**: **BLOCKED (Missing Credentials)**
- `SOLOCONNECT_SUPABASE_URL` and `SOLOCONNECT_SUPABASE_SERVICE_ROLE_KEY` (and `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY`) are not present in `.env` or environment variables.
- Live PostgreSQL migration execution and live Supabase persistence round-trips have **not** been executed and are reported honestly as **BLOCKED** until credentials for an isolated Supabase project are provided.
