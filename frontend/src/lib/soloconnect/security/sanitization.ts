/**
 * SoloConnect — Output Sanitization & Safe Error Projection
 * Ensures only explicitly allowed fields are returned and no secrets or PII leak.
 */

import {
  PublicSoloProfileSummary,
  SoloConnectError,
  SoloProfile,
} from "../types";

const REDACT_EMAIL_RE = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const REDACT_URL_RE = /https?:\/\/\S+/gi;
const REDACT_KEY_RE = /\b(?:eyJ[A-Za-z0-9_-]{10,}|sb_[a-zA-Z0-9_-]{10,}|gsk_[A-Za-z0-9_-]{10,})\b/g;

export function sanitizeFreeText(input: string | null | undefined): string {
  if (!input) return "";
  return input
    .replace(REDACT_EMAIL_RE, "[redacted-email]")
    .replace(REDACT_URL_RE, "[redacted-url]")
    .replace(REDACT_KEY_RE, "[redacted-token]")
    .trim();
}

export function toPublicProfileSummary(profile: SoloProfile): PublicSoloProfileSummary {
  return {
    id: profile.id,
    workspace_id: profile.workspace_id,
    display_alias: sanitizeFreeText(profile.display_alias),
    destination: profile.destination,
    travel_start_date: profile.travel_start_date,
    travel_end_date: profile.travel_end_date,
    interests: [...profile.interests],
    travel_style: profile.travel_style,
    budget_range:
      profile.budget_min !== null && profile.budget_min !== undefined ||
      profile.budget_max !== null && profile.budget_max !== undefined
        ? {
            min: profile.budget_min ?? null,
            max: profile.budget_max ?? null,
            currency: profile.budget_currency || "USD",
          }
        : undefined,
    participant_kind: profile.participant_kind,
    is_synthetic_demo: true,
    opt_in_consent: profile.opt_in_consent,
    is_active: profile.is_active,
    expires_at: profile.expires_at,
    preferences: profile.preferences
      ? {
          preferred_pace: profile.preferences.preferred_pace,
          group_size_preference: profile.preferences.group_size_preference,
          languages: [...profile.preferences.languages],
          quiet_hours_preferred: profile.preferences.quiet_hours_preferred,
        }
      : null,
    journey_segments: (profile.journey_segments || []).map((seg) => ({
      origin_code: seg.origin_code,
      destination_code: seg.destination_code,
      train_number: seg.train_number ?? null,
      travel_date: seg.travel_date,
      departure_window: seg.departure_window ?? null,
    })),
  };
}

export function toSafeErrorPayload(err: unknown): {
  success: false;
  error_code: string;
  error: string;
  is_synthetic_demo: true;
  details?: Record<string, unknown>;
} {
  if (err instanceof SoloConnectError) {
    return {
      success: false,
      error_code: err.code,
      error: sanitizeFreeText(err.message),
      is_synthetic_demo: true,
      ...(err.details ? { details: err.details } : {}),
    };
  }

  const rawMsg = err instanceof Error ? err.message : "Unexpected SoloConnect error";
  return {
    success: false,
    error_code: "SOLOCONNECT_INTERNAL_ERROR",
    error: sanitizeFreeText(rawMsg),
    is_synthetic_demo: true,
  };
}
