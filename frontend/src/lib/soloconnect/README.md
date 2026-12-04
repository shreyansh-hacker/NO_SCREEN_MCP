# SoloConnect Module (`frontend/src/lib/soloconnect`)

Independent, database-backed **Zero-Screen Trusted Travel Network** module for RailPilot AI.

## Key Isolation Guarantees
- **Separate Module**: Zero modifications to RailPilot's existing railway, hotel, weather, currency, itinerary, booking, or financial ledger engines.
- **Feature-Flagged**: Controlled by `SOLOCONNECT_ENABLED=true`. When disabled (`false` or unset), zero SoloConnect tools are registered and zero Supabase initialization occurs.
- **Lazy Server-Only Database**: Uses `@supabase/supabase-js` with server-only `SOLOCONNECT_SUPABASE_URL` and `SOLOCONNECT_SUPABASE_SERVICE_ROLE_KEY`, initialized lazily per query with an explicit request timeout.
- **Deterministic Explainable Matching**: Weighted Hybrid Compatibility Model (`0.30 * Date + 0.25 * Interests + 0.20 * Route + 0.15 * Style + 0.10 * Budget`) with zero external LLM/vector dependencies.
- **Public Demo Safety**: Bounded `workspace_id` isolation, PII input rejection, self-expiring profiles, simulated safety/assistance logs, and controlled synthetic peer demo acknowledgements.
