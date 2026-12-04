-- ==============================================================================
-- SoloConnect — Isolated Additive PostgreSQL / Supabase Migration (001)
-- Zero-Screen Trusted Travel Network
-- Safe to apply alongside existing RailPilot schema without altering existing tables.
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Solo Traveller Profiles (Privacy-Preserving & Self-Expiring)
CREATE TABLE IF NOT EXISTS public.soloconnect_profiles (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL DEFAULT 'demo_public',
    display_alias TEXT NOT NULL CHECK (char_length(display_alias) BETWEEN 2 AND 60),
    destination TEXT NOT NULL CHECK (char_length(destination) BETWEEN 2 AND 80),
    destination_normalized TEXT NOT NULL,
    travel_start_date DATE NOT NULL,
    travel_end_date DATE NOT NULL,
    interests TEXT[] NOT NULL DEFAULT '{}',
    travel_style TEXT NOT NULL CHECK (
        travel_style IN ('slow_rail', 'heritage', 'cultural', 'nature', 'backpacker', 'budget', 'comfort')
    ),
    budget_min NUMERIC(10, 2) CHECK (budget_min IS NULL OR budget_min >= 0),
    budget_max NUMERIC(10, 2) CHECK (budget_max IS NULL OR budget_max >= 0),
    budget_currency TEXT NOT NULL DEFAULT 'USD' CHECK (char_length(budget_currency) = 3),
    opt_in_consent BOOLEAN NOT NULL DEFAULT FALSE,
    consent_updated_at TIMESTAMPTZ,
    consent_withdrawn_at TIMESTAMPTZ,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    is_synthetic_demo BOOLEAN NOT NULL DEFAULT TRUE,
    participant_kind TEXT NOT NULL DEFAULT 'REQUESTER_DEMO' CHECK (
        participant_kind IN ('REQUESTER_DEMO', 'SYNTHETIC_PEER')
    ),
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT soloconnect_profiles_dates_valid CHECK (travel_end_date >= travel_start_date),
    CONSTRAINT soloconnect_profiles_budget_valid CHECK (
        budget_min IS NULL OR budget_max IS NULL OR budget_max >= budget_min
    )
);

CREATE INDEX IF NOT EXISTS idx_soloconnect_profiles_discovery
    ON public.soloconnect_profiles (workspace_id, destination_normalized, is_active, opt_in_consent, expires_at);

CREATE INDEX IF NOT EXISTS idx_soloconnect_profiles_dates
    ON public.soloconnect_profiles (workspace_id, travel_start_date, travel_end_date);

-- 2. Traveller Preferences
CREATE TABLE IF NOT EXISTS public.soloconnect_preferences (
    profile_id TEXT PRIMARY KEY REFERENCES public.soloconnect_profiles(id) ON DELETE CASCADE,
    workspace_id TEXT NOT NULL DEFAULT 'demo_public',
    preferred_pace TEXT NOT NULL DEFAULT 'moderate' CHECK (preferred_pace IN ('relaxed', 'moderate', 'fast')),
    group_size_preference TEXT NOT NULL DEFAULT 'small_group' CHECK (
        group_size_preference IN ('one_on_one', 'small_group', 'circle_only')
    ),
    languages TEXT[] NOT NULL DEFAULT ARRAY['en']::TEXT[],
    accessibility_notes TEXT,
    quiet_hours_preferred BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Journey Segments
CREATE TABLE IF NOT EXISTS public.soloconnect_journey_segments (
    id TEXT PRIMARY KEY,
    profile_id TEXT NOT NULL REFERENCES public.soloconnect_profiles(id) ON DELETE CASCADE,
    workspace_id TEXT NOT NULL DEFAULT 'demo_public',
    origin_code TEXT NOT NULL CHECK (char_length(origin_code) BETWEEN 2 AND 12),
    origin_name TEXT NOT NULL,
    destination_code TEXT NOT NULL CHECK (char_length(destination_code) BETWEEN 2 AND 12),
    destination_name TEXT NOT NULL,
    corridor_key TEXT NOT NULL,
    train_number TEXT,
    travel_date DATE NOT NULL,
    departure_window TEXT CHECK (
        departure_window IS NULL OR departure_window IN ('morning', 'afternoon', 'evening', 'overnight')
    ),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_soloconnect_segments_profile
    ON public.soloconnect_journey_segments (workspace_id, profile_id);

CREATE INDEX IF NOT EXISTS idx_soloconnect_segments_corridor_date
    ON public.soloconnect_journey_segments (workspace_id, travel_date, origin_code, destination_code);

CREATE INDEX IF NOT EXISTS idx_soloconnect_segments_train_date
    ON public.soloconnect_journey_segments (workspace_id, train_number, travel_date);

-- 4. Mutual Consent Connection Requests
CREATE TABLE IF NOT EXISTS public.soloconnect_connections (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL DEFAULT 'demo_public',
    requester_profile_id TEXT NOT NULL REFERENCES public.soloconnect_profiles(id) ON DELETE CASCADE,
    recipient_profile_id TEXT NOT NULL REFERENCES public.soloconnect_profiles(id) ON DELETE CASCADE,
    status TEXT NOT NULL CHECK (status IN ('PENDING', 'ACCEPTED', 'REJECTED', 'WITHDRAWN', 'BLOCKED', 'EXPIRED')),
    intro_message TEXT CHECK (intro_message IS NULL OR char_length(intro_message) <= 280),
    compatibility_score NUMERIC(5, 2),
    is_synthetic_demo BOOLEAN NOT NULL DEFAULT TRUE,
    responded_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT soloconnect_connections_no_self CHECK (requester_profile_id <> recipient_profile_id)
);

-- Prevent duplicate active, pending, or blocked connection pairs in either direction
CREATE UNIQUE INDEX IF NOT EXISTS idx_soloconnect_unique_active_pair
    ON public.soloconnect_connections (
        workspace_id,
        LEAST(requester_profile_id, recipient_profile_id),
        GREATEST(requester_profile_id, recipient_profile_id)
    )
    WHERE status IN ('PENDING', 'ACCEPTED', 'BLOCKED');

CREATE INDEX IF NOT EXISTS idx_soloconnect_connections_profiles
    ON public.soloconnect_connections (workspace_id, requester_profile_id, recipient_profile_id, status);

-- 5. Travel Circles
CREATE TABLE IF NOT EXISTS public.soloconnect_travel_circles (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL DEFAULT 'demo_public',
    name TEXT NOT NULL CHECK (char_length(name) BETWEEN 3 AND 100),
    destination TEXT NOT NULL,
    destination_normalized TEXT NOT NULL,
    topic_tags TEXT[] NOT NULL DEFAULT '{}',
    travel_start_date DATE NOT NULL,
    travel_end_date DATE NOT NULL,
    max_capacity INT NOT NULL CHECK (max_capacity BETWEEN 2 AND 100),
    member_count INT NOT NULL DEFAULT 0 CHECK (member_count >= 0),
    moderation_status TEXT NOT NULL DEFAULT 'APPROVED' CHECK (
        moderation_status IN ('APPROVED', 'PENDING', 'FLAGGED', 'ARCHIVED')
    ),
    is_synthetic_demo BOOLEAN NOT NULL DEFAULT TRUE,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT soloconnect_circles_dates_valid CHECK (travel_end_date >= travel_start_date),
    CONSTRAINT soloconnect_circles_capacity_valid CHECK (member_count <= max_capacity)
);

CREATE INDEX IF NOT EXISTS idx_soloconnect_circles_discovery
    ON public.soloconnect_travel_circles (workspace_id, destination_normalized, moderation_status, expires_at);

-- 6. Circle Memberships (Idempotent & Unique per Circle + Profile)
CREATE TABLE IF NOT EXISTS public.soloconnect_circle_memberships (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL DEFAULT 'demo_public',
    circle_id TEXT NOT NULL REFERENCES public.soloconnect_travel_circles(id) ON DELETE CASCADE,
    profile_id TEXT NOT NULL REFERENCES public.soloconnect_profiles(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (
        status IN ('ACTIVE', 'LEFT', 'REMOVED_ON_CONSENT_WITHDRAWAL')
    ),
    joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    left_at TIMESTAMPTZ,
    UNIQUE (circle_id, profile_id)
);

CREATE INDEX IF NOT EXISTS idx_soloconnect_memberships_circle_status
    ON public.soloconnect_circle_memberships (workspace_id, circle_id, status);

-- 7. Consent Events (Audit Trail)
CREATE TABLE IF NOT EXISTS public.soloconnect_consent_events (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL DEFAULT 'demo_public',
    profile_id TEXT NOT NULL REFERENCES public.soloconnect_profiles(id) ON DELETE CASCADE,
    event_type TEXT NOT NULL CHECK (
        event_type IN ('OPT_IN_GRANTED', 'PREFERENCES_UPDATED', 'CONSENT_WITHDRAWN', 'PROFILE_EXPIRED')
    ),
    consent_scope TEXT NOT NULL,
    reason TEXT,
    is_synthetic_demo BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_soloconnect_consent_events_profile
    ON public.soloconnect_consent_events (workspace_id, profile_id, created_at DESC);

-- 8. Safety Check-Ins (Simulated Demo Persistence)
CREATE TABLE IF NOT EXISTS public.soloconnect_safety_checkins (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL DEFAULT 'demo_public',
    profile_id TEXT NOT NULL REFERENCES public.soloconnect_profiles(id) ON DELETE CASCADE,
    station_or_city TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('ARRIVED_SAFELY', 'IN_TRANSIT', 'DELAYED', 'COMPLETED')),
    note TEXT,
    is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Assistance Requests (Explicitly Simulated Demo Log)
CREATE TABLE IF NOT EXISTS public.soloconnect_assistance_requests (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL DEFAULT 'demo_public',
    profile_id TEXT NOT NULL REFERENCES public.soloconnect_profiles(id) ON DELETE CASCADE,
    category TEXT NOT NULL CHECK (
        category IN ('STATION_GUIDANCE', 'ITINERARY_HELP', 'CO_TRAVELLER_CONCERN', 'GENERAL_ASSISTANCE')
    ),
    summary TEXT NOT NULL,
    station_or_city TEXT,
    notification_mode TEXT NOT NULL DEFAULT 'SIMULATED_DEMO_LOG' CHECK (
        notification_mode = 'SIMULATED_DEMO_LOG'
    ),
    status TEXT NOT NULL DEFAULT 'LOGGED_SIMULATED' CHECK (
        status IN ('LOGGED_SIMULATED', 'ACKNOWLEDGED_SIMULATED', 'RESOLVED_SIMULATED')
    ),
    is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Moderation Reports (Traveller & Circle Reports)
CREATE TABLE IF NOT EXISTS public.soloconnect_moderation_reports (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL DEFAULT 'demo_public',
    reporter_profile_id TEXT NOT NULL REFERENCES public.soloconnect_profiles(id) ON DELETE CASCADE,
    target_type TEXT NOT NULL CHECK (target_type IN ('PROFILE', 'CIRCLE')),
    target_id TEXT NOT NULL,
    reason_category TEXT NOT NULL CHECK (
        reason_category IN ('SPAM', 'HARASSMENT', 'IMPERSONATION', 'SAFETY_CONCERN', 'OFF_TOPIC', 'OTHER')
    ),
    details TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'UNDER_REVIEW', 'ACTIONED', 'DISMISSED')),
    is_synthetic_demo BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==============================================================================
-- Transaction-Safe RPC Operations (Row-Locked Concurrency & Atomic State Updates)
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.soloconnect_join_circle(
    p_workspace_id TEXT,
    p_circle_id TEXT,
    p_profile_id TEXT,
    p_membership_id TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_circle public.soloconnect_travel_circles%ROWTYPE;
    v_profile public.soloconnect_profiles%ROWTYPE;
    v_existing public.soloconnect_circle_memberships%ROWTYPE;
    v_active_count INT;
BEGIN
    SELECT * INTO v_profile
    FROM public.soloconnect_profiles
    WHERE id = p_profile_id AND workspace_id = p_workspace_id;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'error_code', 'NOT_FOUND', 'message', 'Profile not found in workspace.');
    END IF;

    IF NOT v_profile.is_active OR NOT v_profile.opt_in_consent OR v_profile.consent_withdrawn_at IS NOT NULL OR v_profile.expires_at < NOW() THEN
        RETURN jsonb_build_object('ok', false, 'error_code', 'CONSENT_REQUIRED', 'message', 'Active, unexpired opt-in profile required to join a Travel Circle.');
    END IF;

    -- Lock circle row to prevent concurrent over-capacity joins
    SELECT * INTO v_circle
    FROM public.soloconnect_travel_circles
    WHERE id = p_circle_id AND workspace_id = p_workspace_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'error_code', 'NOT_FOUND', 'message', 'Travel Circle not found in workspace.');
    END IF;

    IF v_circle.moderation_status <> 'APPROVED' OR v_circle.expires_at < NOW() THEN
        RETURN jsonb_build_object('ok', false, 'error_code', 'INVALID_STATE_TRANSITION', 'message', 'Travel Circle is unavailable or expired.');
    END IF;

    SELECT * INTO v_existing
    FROM public.soloconnect_circle_memberships
    WHERE circle_id = p_circle_id AND profile_id = p_profile_id
    FOR UPDATE;

    IF FOUND AND v_existing.status = 'ACTIVE' THEN
        SELECT COUNT(*)::INT INTO v_active_count
        FROM public.soloconnect_circle_memberships
        WHERE circle_id = p_circle_id AND status = 'ACTIVE';

        UPDATE public.soloconnect_travel_circles
        SET member_count = v_active_count
        WHERE id = p_circle_id;

        RETURN jsonb_build_object(
            'ok', true,
            'action', 'ALREADY_MEMBER',
            'member_count', v_active_count,
            'membership_id', v_existing.id
        );
    END IF;

    SELECT COUNT(*)::INT INTO v_active_count
    FROM public.soloconnect_circle_memberships
    WHERE circle_id = p_circle_id AND status = 'ACTIVE';

    IF v_active_count >= v_circle.max_capacity THEN
        RETURN jsonb_build_object('ok', false, 'error_code', 'CAPACITY_FULL', 'message', 'Travel Circle has reached maximum capacity.');
    END IF;

    IF FOUND THEN
        UPDATE public.soloconnect_circle_memberships
        SET status = 'ACTIVE', joined_at = NOW(), left_at = NULL
        WHERE id = v_existing.id;
    ELSE
        INSERT INTO public.soloconnect_circle_memberships (id, workspace_id, circle_id, profile_id, status, joined_at)
        VALUES (p_membership_id, p_workspace_id, p_circle_id, p_profile_id, 'ACTIVE', NOW());
    END IF;

    SELECT COUNT(*)::INT INTO v_active_count
    FROM public.soloconnect_circle_memberships
    WHERE circle_id = p_circle_id AND status = 'ACTIVE';

    UPDATE public.soloconnect_travel_circles
    SET member_count = v_active_count
    WHERE id = p_circle_id;

    RETURN jsonb_build_object(
        'ok', true,
        'action', 'JOINED',
        'member_count', v_active_count,
        'membership_id', COALESCE(v_existing.id, p_membership_id)
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.soloconnect_leave_circle(
    p_workspace_id TEXT,
    p_circle_id TEXT,
    p_profile_id TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_circle public.soloconnect_travel_circles%ROWTYPE;
    v_existing public.soloconnect_circle_memberships%ROWTYPE;
    v_active_count INT;
BEGIN
    SELECT * INTO v_circle
    FROM public.soloconnect_travel_circles
    WHERE id = p_circle_id AND workspace_id = p_workspace_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'error_code', 'NOT_FOUND', 'message', 'Travel Circle not found in workspace.');
    END IF;

    SELECT * INTO v_existing
    FROM public.soloconnect_circle_memberships
    WHERE circle_id = p_circle_id AND profile_id = p_profile_id AND workspace_id = p_workspace_id
    FOR UPDATE;

    IF NOT FOUND OR v_existing.status <> 'ACTIVE' THEN
        SELECT COUNT(*)::INT INTO v_active_count
        FROM public.soloconnect_circle_memberships
        WHERE circle_id = p_circle_id AND status = 'ACTIVE';

        RETURN jsonb_build_object(
            'ok', true,
            'action', 'NOT_A_MEMBER',
            'member_count', v_active_count
        );
    END IF;

    UPDATE public.soloconnect_circle_memberships
    SET status = 'LEFT', left_at = NOW()
    WHERE id = v_existing.id;

    SELECT COUNT(*)::INT INTO v_active_count
    FROM public.soloconnect_circle_memberships
    WHERE circle_id = p_circle_id AND status = 'ACTIVE';

    UPDATE public.soloconnect_travel_circles
    SET member_count = v_active_count
    WHERE id = p_circle_id;

    RETURN jsonb_build_object(
        'ok', true,
        'action', 'LEFT',
        'member_count', v_active_count,
        'membership_id', v_existing.id
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.soloconnect_withdraw_consent(
    p_workspace_id TEXT,
    p_profile_id TEXT,
    p_event_id TEXT,
    p_reason TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_profile public.soloconnect_profiles%ROWTYPE;
    v_expired_connections INT := 0;
    v_removed_memberships INT := 0;
    v_circle_rec RECORD;
BEGIN
    SELECT * INTO v_profile
    FROM public.soloconnect_profiles
    WHERE id = p_profile_id AND workspace_id = p_workspace_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'error_code', 'NOT_FOUND', 'message', 'Profile not found in workspace.');
    END IF;

    UPDATE public.soloconnect_profiles
    SET
        opt_in_consent = FALSE,
        is_active = FALSE,
        consent_withdrawn_at = NOW(),
        consent_updated_at = NOW(),
        updated_at = NOW()
    WHERE id = p_profile_id AND workspace_id = p_workspace_id;

    -- Expire PENDING and ACCEPTED connections; preserve BLOCKED records so safety blocks remain enforced
    UPDATE public.soloconnect_connections
    SET status = 'EXPIRED', updated_at = NOW()
    WHERE workspace_id = p_workspace_id
      AND (requester_profile_id = p_profile_id OR recipient_profile_id = p_profile_id)
      AND status IN ('PENDING', 'ACCEPTED');
    GET DIAGNOSTICS v_expired_connections = ROW_COUNT;

    -- Remove active circle memberships and recalculate circle member counts
    FOR v_circle_rec IN
        SELECT circle_id
        FROM public.soloconnect_circle_memberships
        WHERE workspace_id = p_workspace_id
          AND profile_id = p_profile_id
          AND status = 'ACTIVE'
    LOOP
        UPDATE public.soloconnect_circle_memberships
        SET status = 'REMOVED_ON_CONSENT_WITHDRAWAL', left_at = NOW()
        WHERE workspace_id = p_workspace_id
          AND circle_id = v_circle_rec.circle_id
          AND profile_id = p_profile_id
          AND status = 'ACTIVE';
        v_removed_memberships := v_removed_memberships + 1;

        UPDATE public.soloconnect_travel_circles
        SET member_count = (
            SELECT COUNT(*)::INT
            FROM public.soloconnect_circle_memberships
            WHERE circle_id = v_circle_rec.circle_id AND status = 'ACTIVE'
        )
        WHERE id = v_circle_rec.circle_id;
    END LOOP;

    INSERT INTO public.soloconnect_consent_events (
        id, workspace_id, profile_id, event_type, consent_scope, reason, is_synthetic_demo, created_at
    )
    VALUES (
        p_event_id,
        p_workspace_id,
        p_profile_id,
        'CONSENT_WITHDRAWN',
        'discovery_and_matching',
        p_reason,
        TRUE,
        NOW()
    );

    RETURN jsonb_build_object(
        'ok', true,
        'profile_id', p_profile_id,
        'expired_connections_count', v_expired_connections,
        'removed_circle_memberships_count', v_removed_memberships
    );
END;
$$;

-- ==============================================================================
-- Strict Access Control: Default-Deny RLS + Revoke Direct Anon/Authenticated Access
-- Server-side service_role only, bounded by workspace_id in application queries.
-- ==============================================================================

ALTER TABLE public.soloconnect_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.soloconnect_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.soloconnect_journey_segments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.soloconnect_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.soloconnect_travel_circles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.soloconnect_circle_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.soloconnect_consent_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.soloconnect_safety_checkins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.soloconnect_assistance_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.soloconnect_moderation_reports ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.soloconnect_profiles FROM anon, authenticated;
REVOKE ALL ON public.soloconnect_preferences FROM anon, authenticated;
REVOKE ALL ON public.soloconnect_journey_segments FROM anon, authenticated;
REVOKE ALL ON public.soloconnect_connections FROM anon, authenticated;
REVOKE ALL ON public.soloconnect_travel_circles FROM anon, authenticated;
REVOKE ALL ON public.soloconnect_circle_memberships FROM anon, authenticated;
REVOKE ALL ON public.soloconnect_consent_events FROM anon, authenticated;
REVOKE ALL ON public.soloconnect_safety_checkins FROM anon, authenticated;
REVOKE ALL ON public.soloconnect_assistance_requests FROM anon, authenticated;
REVOKE ALL ON public.soloconnect_moderation_reports FROM anon, authenticated;

REVOKE ALL ON FUNCTION public.soloconnect_join_circle(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.soloconnect_leave_circle(TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.soloconnect_withdraw_consent(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.soloconnect_join_circle(TEXT, TEXT, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.soloconnect_leave_circle(TEXT, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.soloconnect_withdraw_consent(TEXT, TEXT, TEXT, TEXT) TO service_role;
