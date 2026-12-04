/**
 * SoloConnect — Domain Types (Privacy-Preserving DTOs)
 */

export type TravelStyle =
  | "slow_rail"
  | "heritage"
  | "cultural"
  | "nature"
  | "backpacker"
  | "budget"
  | "comfort";

export type PreferredPace = "relaxed" | "moderate" | "fast";
export type GroupSizePreference = "one_on_one" | "small_group" | "circle_only";
export type ParticipantKind = "REQUESTER_DEMO" | "SYNTHETIC_PEER";

export type ConnectionStatus =
  | "PENDING"
  | "ACCEPTED"
  | "REJECTED"
  | "WITHDRAWN"
  | "BLOCKED"
  | "EXPIRED";

export type CircleModerationStatus = "APPROVED" | "PENDING" | "FLAGGED" | "ARCHIVED";
export type MembershipStatus = "ACTIVE" | "LEFT" | "REMOVED_ON_CONSENT_WITHDRAWAL";

export type ConsentEventType =
  | "OPT_IN_GRANTED"
  | "PREFERENCES_UPDATED"
  | "CONSENT_WITHDRAWN"
  | "PROFILE_EXPIRED";

export type SafetyCheckinStatus = "ARRIVED_SAFELY" | "IN_TRANSIT" | "DELAYED" | "COMPLETED";

export type AssistanceCategory =
  | "STATION_GUIDANCE"
  | "ITINERARY_HELP"
  | "CO_TRAVELLER_CONCERN"
  | "GENERAL_ASSISTANCE";

export type ReportTargetType = "PROFILE" | "CIRCLE";
export type ReportReasonCategory =
  | "SPAM"
  | "HARASSMENT"
  | "IMPERSONATION"
  | "SAFETY_CONCERN"
  | "OFF_TOPIC"
  | "OTHER";

export interface TravellerPreferences {
  profile_id: string;
  workspace_id: string;
  preferred_pace: PreferredPace;
  group_size_preference: GroupSizePreference;
  languages: string[];
  accessibility_notes?: string | null;
  quiet_hours_preferred: boolean;
  updated_at: string;
}

export interface JourneySegment {
  id: string;
  profile_id: string;
  workspace_id: string;
  origin_code: string;
  origin_name: string;
  destination_code: string;
  destination_name: string;
  corridor_key: string;
  train_number?: string | null;
  travel_date: string; // YYYY-MM-DD
  departure_window?: "morning" | "afternoon" | "evening" | "overnight" | null;
  created_at: string;
}

export interface SoloProfile {
  id: string;
  workspace_id: string;
  display_alias: string;
  destination: string;
  destination_normalized: string;
  travel_start_date: string; // YYYY-MM-DD
  travel_end_date: string; // YYYY-MM-DD
  interests: string[];
  travel_style: TravelStyle;
  budget_min?: number | null;
  budget_max?: number | null;
  budget_currency: string;
  opt_in_consent: boolean;
  consent_updated_at?: string | null;
  consent_withdrawn_at?: string | null;
  is_active: boolean;
  is_synthetic_demo: true;
  participant_kind: ParticipantKind;
  expires_at: string;
  created_at: string;
  updated_at: string;
  preferences?: TravellerPreferences | null;
  journey_segments?: JourneySegment[];
}

export interface PublicSoloProfileSummary {
  id: string;
  workspace_id: string;
  display_alias: string;
  destination: string;
  travel_start_date: string;
  travel_end_date: string;
  interests: string[];
  travel_style: TravelStyle;
  budget_range?: {
    min?: number | null;
    max?: number | null;
    currency: string;
  };
  participant_kind: ParticipantKind;
  is_synthetic_demo: true;
  opt_in_consent: boolean;
  is_active: boolean;
  expires_at: string;
  preferences?: {
    preferred_pace: PreferredPace;
    group_size_preference: GroupSizePreference;
    languages: string[];
    quiet_hours_preferred: boolean;
  } | null;
  journey_segments?: Array<{
    origin_code: string;
    destination_code: string;
    train_number?: string | null;
    travel_date: string;
    departure_window?: string | null;
  }>;
}

export interface CompatibilityBreakdown {
  total_score: number;
  weights: {
    date_overlap: number;
    interest_similarity: number;
    route_overlap: number;
    travel_style: number;
    budget_compatibility: number;
  };
  components: {
    date_overlap_score: number;
    interest_similarity_score: number;
    route_overlap_score: number;
    travel_style_score: number;
    budget_compatibility_score: number;
  };
  overlap_days: number;
  overlap_start_date: string | null;
  overlap_end_date: string | null;
  shared_interests: string[];
  route_match_tier:
    | "EXACT_TRAIN_AND_DATE"
    | "SAME_CORRIDOR_SAME_DATE"
    | "CORRIDOR_SIMILARITY"
    | "SHARED_HUB"
    | "DESTINATION_FALLBACK"
    | "NO_SEGMENT_OVERLAP";
  reasons: string[];
}

export interface SoloMatchResult {
  profile: PublicSoloProfileSummary;
  compatibility: CompatibilityBreakdown;
  disclaimer: string;
}

export interface ConnectionRequestRecord {
  id: string;
  workspace_id: string;
  requester_profile_id: string;
  recipient_profile_id: string;
  status: ConnectionStatus;
  intro_message?: string | null;
  compatibility_score?: number | null;
  is_synthetic_demo: true;
  responded_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface TravelCircle {
  id: string;
  workspace_id: string;
  name: string;
  destination: string;
  destination_normalized: string;
  topic_tags: string[];
  travel_start_date: string;
  travel_end_date: string;
  max_capacity: number;
  member_count: number;
  moderation_status: CircleModerationStatus;
  is_synthetic_demo: true;
  expires_at: string;
  created_at: string;
}

export interface CircleMembership {
  id: string;
  workspace_id: string;
  circle_id: string;
  profile_id: string;
  status: MembershipStatus;
  joined_at: string;
  left_at?: string | null;
}

export interface ConsentEventRecord {
  id: string;
  workspace_id: string;
  profile_id: string;
  event_type: ConsentEventType;
  consent_scope: string;
  reason?: string | null;
  is_synthetic_demo: true;
  created_at: string;
}

export interface SafetyCheckinRecord {
  id: string;
  workspace_id: string;
  profile_id: string;
  station_or_city: string;
  status: SafetyCheckinStatus;
  note?: string | null;
  is_simulated: true;
  created_at: string;
}

export interface AssistanceRequestRecord {
  id: string;
  workspace_id: string;
  profile_id: string;
  category: AssistanceCategory;
  summary: string;
  station_or_city?: string | null;
  notification_mode: "SIMULATED_DEMO_LOG";
  status: "LOGGED_SIMULATED" | "ACKNOWLEDGED_SIMULATED" | "RESOLVED_SIMULATED";
  is_simulated: true;
  created_at: string;
}

export interface ModerationReportRecord {
  id: string;
  workspace_id: string;
  reporter_profile_id: string;
  target_type: ReportTargetType;
  target_id: string;
  reason_category: ReportReasonCategory;
  details: string;
  status: "OPEN" | "UNDER_REVIEW" | "ACTIONED" | "DISMISSED";
  is_synthetic_demo: true;
  created_at: string;
}

export type SoloConnectErrorCode =
  | "SOLOCONNECT_DISABLED"
  | "SOLOCONNECT_CONFIG_ERROR"
  | "SOLOCONNECT_DB_TIMEOUT"
  | "SOLOCONNECT_DB_UNAVAILABLE"
  | "VALIDATION_ERROR"
  | "CONSENT_REQUIRED"
  | "NOT_FOUND"
  | "WORKSPACE_ISOLATION_DENIED"
  | "UNAUTHORIZED_DEMO_ACTION"
  | "DUPLICATE_RESOURCE"
  | "INVALID_STATE_TRANSITION"
  | "CAPACITY_FULL"
  | "PROFILE_EXPIRED";

export class SoloConnectError extends Error {
  readonly code: SoloConnectErrorCode;
  readonly details?: Record<string, unknown>;

  constructor(code: SoloConnectErrorCode, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = "SoloConnectError";
    this.code = code;
    this.details = details;
  }
}
