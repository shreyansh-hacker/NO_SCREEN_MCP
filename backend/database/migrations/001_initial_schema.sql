-- ==============================================================================
-- RailPilot AI — Supabase PostgreSQL Database Migration 001
-- Zero-Screen Autonomous Rail & Travel Orchestrator
-- ==============================================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Profiles & Authentication Roles
CREATE TYPE user_role_enum AS ENUM (
    'super_admin',
    'admin',
    'content_editor',
    'support',
    'read_only',
    'traveller'
);

CREATE TABLE IF NOT EXISTS profiles (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email TEXT UNIQUE NOT NULL,
    full_name TEXT,
    avatar_url TEXT,
    role user_role_enum NOT NULL DEFAULT 'traveller',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. User Preferences
CREATE TABLE IF NOT EXISTS user_preferences (
    user_id UUID PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
    default_currency TEXT NOT NULL DEFAULT 'USD',
    preferred_train_class TEXT DEFAULT '2A',
    dietary_preference TEXT,
    seat_preference TEXT DEFAULT 'WINDOW',
    max_walking_distance_km NUMERIC(4, 2) DEFAULT 1.5,
    auto_rebook_on_delay BOOLEAN DEFAULT FALSE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Providers & Configurations
CREATE TABLE IF NOT EXISTS providers (
    id TEXT PRIMARY KEY, -- 'railcore', 'qrail', 'stayingapi', 'open_meteo', 'frankfurter', etc.
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    is_primary BOOLEAN DEFAULT FALSE,
    is_enabled BOOLEAN DEFAULT TRUE,
    priority INT DEFAULT 10,
    supports_live_availability BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS provider_health_checks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    provider_id TEXT REFERENCES providers(id) ON DELETE CASCADE,
    status TEXT NOT NULL, -- 'ONLINE', 'DEGRADED', 'OFFLINE'
    latency_ms NUMERIC(8, 2),
    error_message TEXT,
    checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS provider_usage_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    provider_id TEXT REFERENCES providers(id) ON DELETE CASCADE,
    endpoint TEXT NOT NULL,
    status_code INT,
    latency_ms NUMERIC(8, 2),
    credits_used NUMERIC(6, 2) DEFAULT 0,
    is_mock BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Trips & Itineraries
CREATE TABLE IF NOT EXISTS trips (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    origin TEXT NOT NULL,
    destination TEXT NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    total_budget NUMERIC(10, 2) NOT NULL DEFAULT 500.00,
    currency TEXT NOT NULL DEFAULT 'USD',
    status TEXT NOT NULL DEFAULT 'PLANNED',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS itineraries (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    trip_id UUID REFERENCES trips(id) ON DELETE CASCADE,
    version INT NOT NULL DEFAULT 1,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS itinerary_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    itinerary_id UUID REFERENCES itineraries(id) ON DELETE CASCADE,
    item_order INT NOT NULL,
    item_type TEXT NOT NULL, -- 'train', 'hotel', 'flight', 'bus', 'activity'
    title TEXT NOT NULL,
    start_time TIMESTAMPTZ,
    end_time TIMESTAMPTZ,
    cost_amount NUMERIC(10, 2) DEFAULT 0.00,
    currency TEXT DEFAULT 'USD',
    booking_reference TEXT,
    details JSONB DEFAULT '{}'::jsonb
);

-- 5. Railway Stations & Cache
CREATE TABLE IF NOT EXISTS railway_stations (
    code TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    city TEXT,
    state TEXT,
    latitude NUMERIC(9, 6),
    longitude NUMERIC(9, 6)
);

CREATE TABLE IF NOT EXISTS train_services (
    train_number TEXT PRIMARY KEY,
    train_name TEXT NOT NULL,
    from_station TEXT REFERENCES railway_stations(code),
    to_station TEXT REFERENCES railway_stations(code),
    running_days TEXT[],
    classes TEXT[]
);

-- 6. Bookings & Segments (Simulation / Demo Protected)
CREATE TABLE IF NOT EXISTS bookings (
    id TEXT PRIMARY KEY, -- RP-TR-..., RP-HT-...
    trip_id UUID REFERENCES trips(id) ON DELETE SET NULL,
    user_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
    item_type TEXT NOT NULL,
    title TEXT NOT NULL,
    amount NUMERIC(10, 2) NOT NULL,
    currency TEXT NOT NULL DEFAULT 'USD',
    status TEXT NOT NULL DEFAULT 'CONFIRMED', -- PENDING, CONFIRMED, MODIFIED, CANCELLED, REFUNDED
    cancellation_fee NUMERIC(10, 2) DEFAULT 0.00,
    refund_amount NUMERIC(10, 2) DEFAULT 0.00,
    is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
    details JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Financial Transactions & Ledger
CREATE TABLE IF NOT EXISTS transactions (
    id TEXT PRIMARY KEY, -- tx_...
    operation_id TEXT NOT NULL,
    booking_id TEXT REFERENCES bookings(id) ON DELETE SET NULL,
    type TEXT NOT NULL, -- CHARGE, CANCELLATION_FEE, REFUND_PENDING, REFUND_SETTLED, REPLACEMENT_EXPENSE
    native_amount NUMERIC(12, 2) NOT NULL,
    native_currency TEXT NOT NULL DEFAULT 'USD',
    fx_rate NUMERIC(12, 6) NOT NULL DEFAULT 1.0,
    fx_currency TEXT NOT NULL DEFAULT 'USD',
    fx_amount NUMERIC(12, 2) NOT NULL,
    description TEXT,
    is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS exchange_rates (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    base_currency TEXT NOT NULL,
    target_currency TEXT NOT NULL,
    rate NUMERIC(14, 6) NOT NULL,
    rate_date DATE NOT NULL,
    source TEXT NOT NULL DEFAULT 'Frankfurter v2',
    cached_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(base_currency, target_currency, rate_date)
);

CREATE TABLE IF NOT EXISTS weather_cache (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    destination TEXT NOT NULL,
    latitude NUMERIC(9, 6) NOT NULL,
    longitude NUMERIC(9, 6) NOT NULL,
    forecast_data JSONB NOT NULL,
    cached_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL
);

-- 8. CMS (Content Management System)
CREATE TABLE IF NOT EXISTS cms_destinations (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    state_or_country TEXT NOT NULL,
    summary TEXT NOT NULL,
    railway_station_code TEXT,
    top_attractions TEXT[],
    is_published BOOLEAN DEFAULT TRUE,
    hero_image_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cms_faqs (
    id TEXT PRIMARY KEY,
    question TEXT NOT NULL,
    answer TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Railway',
    is_published BOOLEAN DEFAULT TRUE
);

-- 9. SoloConnect Community
CREATE TABLE IF NOT EXISTS solo_profiles (
    id TEXT PRIMARY KEY,
    display_name TEXT NOT NULL,
    travel_vibe TEXT NOT NULL,
    verified_traveller BOOLEAN DEFAULT TRUE,
    active_circle TEXT
);

CREATE TABLE IF NOT EXISTS travel_circles (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    destination TEXT NOT NULL,
    member_count INT DEFAULT 1,
    moderation_status TEXT DEFAULT 'APPROVED'
);

-- 10. Audit Logs
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    operation_id TEXT NOT NULL,
    user_or_agent TEXT NOT NULL,
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT,
    metadata JSONB DEFAULT '{}'::jsonb,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for high-performance querying
CREATE INDEX IF NOT EXISTS idx_bookings_user_id ON bookings(user_id);
CREATE INDEX IF NOT EXISTS idx_transactions_booking_id ON transactions(booking_id);
CREATE INDEX IF NOT EXISTS idx_transactions_operation_id ON transactions(operation_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_operation_id ON audit_logs(operation_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON audit_logs(timestamp DESC);

-- Enable Row Level Security (RLS)
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE trips ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- RLS Policies
-- Profiles: users read own profile, super_admin/admin read all
CREATE POLICY "Users read own profile" ON profiles
    FOR SELECT USING (auth.uid() = id);

-- Bookings: travellers see own bookings, admins see all
CREATE POLICY "Users read own bookings" ON bookings
    FOR SELECT USING (
        auth.uid() = user_id OR
        EXISTS (
            SELECT 1 FROM profiles
            WHERE profiles.id = auth.uid()
            AND profiles.role IN ('super_admin', 'admin', 'support')
        )
    );

-- Audit logs: Admin only read
CREATE POLICY "Admins read audit logs" ON audit_logs
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM profiles
            WHERE profiles.id = auth.uid()
            AND profiles.role IN ('super_admin', 'admin')
        )
    );
