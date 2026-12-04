/**
 * SoloConnect — Traveller Profile & Preference Management Service
 */

import {
  DEMO_CONSENT_DISCLAIMER,
  SOLOCONNECT_DEFAULT_WORKSPACE,
} from "../constants";
import { createSoloConnectRepository, SoloConnectRepository } from "../database/repository";
import { assertSameWorkspace } from "../security/isolation";
import { toPublicProfileSummary } from "../security/sanitization";
import {
  assertNoPersonalInfo,
  assertValidWorkspaceId,
  buildCorridorKey,
  computeProfileExpiresAt,
  normalizeDestination,
  normalizeInterests,
  normalizeStationCode,
  validateBudgetRange,
  validateJourneySegmentsCount,
  validateTravelDateRange,
} from "../security/validation";
import {
  ConsentEventRecord,
  GroupSizePreference,
  JourneySegment,
  PreferredPace,
  PublicSoloProfileSummary,
  SoloConnectError,
  SoloProfile,
  TravelStyle,
  TravellerPreferences,
} from "../types";

export interface CreateProfileInput {
  workspace_id?: string;
  display_alias: string;
  destination: string;
  travel_start_date: string;
  travel_end_date: string;
  interests: string[];
  travel_style: TravelStyle;
  budget_min?: number | null;
  budget_max?: number | null;
  budget_currency?: string;
  opt_in_consent: boolean;
  preferred_pace?: PreferredPace;
  group_size_preference?: GroupSizePreference;
  languages?: string[];
  quiet_hours_preferred?: boolean;
  journey_segments?: Array<{
    origin_code: string;
    origin_name?: string;
    destination_code: string;
    destination_name?: string;
    train_number?: string;
    travel_date: string;
    departure_window?: "morning" | "afternoon" | "evening" | "overnight";
  }>;
}

export interface UpdateProfileInput {
  workspace_id?: string;
  profile_id: string;
  display_alias?: string;
  destination?: string;
  travel_start_date?: string;
  travel_end_date?: string;
  interests?: string[];
  travel_style?: TravelStyle;
  budget_min?: number | null;
  budget_max?: number | null;
  budget_currency?: string;
  opt_in_consent?: boolean;
  preferred_pace?: PreferredPace;
  group_size_preference?: GroupSizePreference;
  languages?: string[];
  quiet_hours_preferred?: boolean;
  journey_segments?: Array<{
    origin_code: string;
    origin_name?: string;
    destination_code: string;
    destination_name?: string;
    train_number?: string;
    travel_date: string;
    departure_window?: "morning" | "afternoon" | "evening" | "overnight";
  }>;
}

function genId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
}

function buildSegments(
  workspaceId: string,
  profileId: string,
  inputs?: CreateProfileInput["journey_segments"]
): JourneySegment[] {
  if (!inputs || inputs.length === 0) return [];
  validateJourneySegmentsCount(inputs.length);
  const now = new Date().toISOString();
  return inputs.map((seg) => {
    const oCode = normalizeStationCode(seg.origin_code);
    const dCode = normalizeStationCode(seg.destination_code);
    return {
      id: genId("seg"),
      profile_id: profileId,
      workspace_id: workspaceId,
      origin_code: oCode,
      origin_name: assertNoPersonalInfo(seg.origin_name || oCode, "origin_name"),
      destination_code: dCode,
      destination_name: assertNoPersonalInfo(seg.destination_name || dCode, "destination_name"),
      corridor_key: buildCorridorKey(oCode, dCode),
      train_number: seg.train_number ? seg.train_number.trim().toUpperCase() : null,
      travel_date: seg.travel_date,
      departure_window: seg.departure_window || null,
      created_at: now,
    };
  });
}

export class SoloProfileService {
  constructor(private readonly repo: SoloConnectRepository = createSoloConnectRepository()) {}

  async createProfile(input: CreateProfileInput): Promise<{
    success: true;
    profile: PublicSoloProfileSummary;
    is_synthetic_demo: true;
    notice: string;
  }> {
    const workspaceId = assertValidWorkspaceId(input.workspace_id || SOLOCONNECT_DEFAULT_WORKSPACE);
    const alias = assertNoPersonalInfo(input.display_alias, "display_alias");
    const destination = assertNoPersonalInfo(input.destination, "destination");

    validateTravelDateRange(input.travel_start_date, input.travel_end_date);
    validateBudgetRange(input.budget_min, input.budget_max);

    const interests = normalizeInterests(input.interests);
    if (interests.length === 0) {
      throw new SoloConnectError("VALIDATION_ERROR", "At least one valid interest tag is required.");
    }

    await this.repo.ensureWorkspaceSeeded(workspaceId);

    const profileId = genId("solo");
    const now = new Date().toISOString();
    const expiresAt = computeProfileExpiresAt(input.travel_end_date);

    const profile: SoloProfile = {
      id: profileId,
      workspace_id: workspaceId,
      display_alias: alias,
      destination,
      destination_normalized: normalizeDestination(destination),
      travel_start_date: input.travel_start_date,
      travel_end_date: input.travel_end_date,
      interests,
      travel_style: input.travel_style,
      budget_min: input.budget_min ?? null,
      budget_max: input.budget_max ?? null,
      budget_currency: (input.budget_currency || "USD").toUpperCase(),
      opt_in_consent: Boolean(input.opt_in_consent),
      consent_updated_at: now,
      consent_withdrawn_at: null,
      is_active: Boolean(input.opt_in_consent),
      is_synthetic_demo: true,
      participant_kind: "REQUESTER_DEMO",
      expires_at: expiresAt,
      created_at: now,
      updated_at: now,
    };

    const preferences: TravellerPreferences = {
      profile_id: profileId,
      workspace_id: workspaceId,
      preferred_pace: input.preferred_pace || "moderate",
      group_size_preference: input.group_size_preference || "small_group",
      languages: (input.languages || ["en"]).map((l) => l.trim().toLowerCase()).slice(0, 8),
      accessibility_notes: null,
      quiet_hours_preferred: Boolean(input.quiet_hours_preferred),
      updated_at: now,
    };

    const segments = buildSegments(workspaceId, profileId, input.journey_segments);

    const consentEvent: ConsentEventRecord = {
      id: genId("ce"),
      workspace_id: workspaceId,
      profile_id: profileId,
      event_type: input.opt_in_consent ? "OPT_IN_GRANTED" : "PREFERENCES_UPDATED",
      consent_scope: "discovery_and_matching",
      reason: input.opt_in_consent
        ? "Demo profile created with explicit opt-in consent"
        : "Demo profile created with discovery disabled (opt_in_consent=false)",
      is_synthetic_demo: true,
      created_at: now,
    };

    const saved = await this.repo.createProfile({
      profile,
      preferences,
      segments,
      consentEvent,
    });

    return {
      success: true,
      profile: toPublicProfileSummary(saved),
      is_synthetic_demo: true,
      notice: DEMO_CONSENT_DISCLAIMER,
    };
  }

  async getProfile(workspaceIdInput: string | undefined, profileId: string): Promise<{
    success: true;
    profile: PublicSoloProfileSummary;
    is_synthetic_demo: true;
  }> {
    const workspaceId = assertValidWorkspaceId(workspaceIdInput);
    await this.repo.ensureWorkspaceSeeded(workspaceId);
    const profile = await this.repo.getProfileById(workspaceId, profileId);
    if (!profile) {
      throw new SoloConnectError("NOT_FOUND", `SoloConnect profile '${profileId}' not found in workspace '${workspaceId}'.`);
    }
    assertSameWorkspace(workspaceId, profile.workspace_id, "SoloConnect profile");
    return {
      success: true,
      profile: toPublicProfileSummary(profile),
      is_synthetic_demo: true,
    };
  }

  async updateProfile(input: UpdateProfileInput): Promise<{
    success: true;
    profile: PublicSoloProfileSummary;
    is_synthetic_demo: true;
    notice: string;
  }> {
    const workspaceId = assertValidWorkspaceId(input.workspace_id);
    const existing = await this.repo.getProfileById(workspaceId, input.profile_id);
    if (!existing) {
      throw new SoloConnectError("NOT_FOUND", `SoloConnect profile '${input.profile_id}' not found in workspace '${workspaceId}'.`);
    }
    assertSameWorkspace(workspaceId, existing.workspace_id, "SoloConnect profile");

    if (existing.participant_kind === "SYNTHETIC_PEER") {
      throw new SoloConnectError(
        "UNAUTHORIZED_DEMO_ACTION",
        "Seeded synthetic peer fixtures cannot be mutated directly."
      );
    }

    const nextStart = input.travel_start_date || existing.travel_start_date;
    const nextEnd = input.travel_end_date || existing.travel_end_date;
    validateTravelDateRange(nextStart, nextEnd);

    const nextBudgetMin = input.budget_min !== undefined ? input.budget_min : existing.budget_min;
    const nextBudgetMax = input.budget_max !== undefined ? input.budget_max : existing.budget_max;
    validateBudgetRange(nextBudgetMin, nextBudgetMax);

    const now = new Date().toISOString();
    const profilePatch: Partial<SoloProfile> = { updated_at: now };

    if (input.display_alias !== undefined) {
      profilePatch.display_alias = assertNoPersonalInfo(input.display_alias, "display_alias");
    }
    if (input.destination !== undefined) {
      const dest = assertNoPersonalInfo(input.destination, "destination");
      profilePatch.destination = dest;
      profilePatch.destination_normalized = normalizeDestination(dest);
    }
    if (input.travel_start_date !== undefined) profilePatch.travel_start_date = input.travel_start_date;
    if (input.travel_end_date !== undefined) {
      profilePatch.travel_end_date = input.travel_end_date;
      profilePatch.expires_at = computeProfileExpiresAt(input.travel_end_date);
    }
    if (input.interests !== undefined) {
      const norm = normalizeInterests(input.interests);
      if (norm.length === 0) {
        throw new SoloConnectError("VALIDATION_ERROR", "interests must contain at least one valid tag.");
      }
      profilePatch.interests = norm;
    }
    if (input.travel_style !== undefined) profilePatch.travel_style = input.travel_style;
    if (input.budget_min !== undefined) profilePatch.budget_min = input.budget_min;
    if (input.budget_max !== undefined) profilePatch.budget_max = input.budget_max;
    if (input.budget_currency !== undefined) profilePatch.budget_currency = input.budget_currency.toUpperCase();

    if (input.opt_in_consent !== undefined) {
      profilePatch.opt_in_consent = input.opt_in_consent;
      profilePatch.is_active = input.opt_in_consent;
      profilePatch.consent_updated_at = now;
      if (input.opt_in_consent) {
        profilePatch.consent_withdrawn_at = null;
      } else {
        profilePatch.consent_withdrawn_at = now;
      }
    }

    const preferencesPatch: Partial<TravellerPreferences> = {};
    if (input.preferred_pace !== undefined) preferencesPatch.preferred_pace = input.preferred_pace;
    if (input.group_size_preference !== undefined) {
      preferencesPatch.group_size_preference = input.group_size_preference;
    }
    if (input.languages !== undefined) {
      preferencesPatch.languages = input.languages.map((l) => l.trim().toLowerCase()).slice(0, 8);
    }
    if (input.quiet_hours_preferred !== undefined) {
      preferencesPatch.quiet_hours_preferred = input.quiet_hours_preferred;
    }
    if (Object.keys(preferencesPatch).length > 0) preferencesPatch.updated_at = now;

    const replaceSegments =
      input.journey_segments !== undefined
        ? buildSegments(workspaceId, input.profile_id, input.journey_segments)
        : null;

    const consentEvent: ConsentEventRecord = {
      id: genId("ce"),
      workspace_id: workspaceId,
      profile_id: input.profile_id,
      event_type:
        input.opt_in_consent === false
          ? "CONSENT_WITHDRAWN"
          : input.opt_in_consent === true && !existing.opt_in_consent
          ? "OPT_IN_GRANTED"
          : "PREFERENCES_UPDATED",
      consent_scope: "discovery_and_matching",
      reason: "Profile preferences updated",
      is_synthetic_demo: true,
      created_at: now,
    };

    const updated = await this.repo.updateProfile({
      workspaceId,
      profileId: input.profile_id,
      profilePatch,
      preferencesPatch: Object.keys(preferencesPatch).length > 0 ? preferencesPatch : null,
      replaceSegments,
      consentEvent,
    });

    return {
      success: true,
      profile: toPublicProfileSummary(updated),
      is_synthetic_demo: true,
      notice: DEMO_CONSENT_DISCLAIMER,
    };
  }
}
