/**
 * SoloConnect — Synthetic Demo Seed Data (Zero Real Personal Information)
 * Provides deterministic, workspace-scoped synthetic demo peers and Travel Circles.
 */

import {
  JourneySegment,
  SoloProfile,
  TravelCircle,
  TravellerPreferences,
} from "../types";
import {
  buildCorridorKey,
  computeProfileExpiresAt,
  normalizeDestination,
  normalizeInterests,
  normalizeStationCode,
} from "../security/validation";

export interface SeedDataset {
  profiles: SoloProfile[];
  preferences: TravellerPreferences[];
  segments: JourneySegment[];
  circles: TravelCircle[];
}

function makeSegment(
  workspaceId: string,
  profileId: string,
  suffix: string,
  originCode: string,
  originName: string,
  destinationCode: string,
  destinationName: string,
  travelDate: string,
  trainNumber?: string,
  departureWindow: "morning" | "afternoon" | "evening" | "overnight" = "morning"
): JourneySegment {
  const oCode = normalizeStationCode(originCode);
  const dCode = normalizeStationCode(destinationCode);
  return {
    id: `seg_seed_${workspaceId}_${suffix}`,
    profile_id: profileId,
    workspace_id: workspaceId,
    origin_code: oCode,
    origin_name: originName,
    destination_code: dCode,
    destination_name: destinationName,
    corridor_key: buildCorridorKey(oCode, dCode),
    train_number: trainNumber || null,
    travel_date: travelDate,
    departure_window: departureWindow,
    created_at: "2026-12-01T00:00:00.000Z",
  };
}

export function buildSyntheticSeedDataset(workspaceId: string = "demo_public"): SeedDataset {
  const ws = workspaceId;
  const pid = (name: string) => `solo_seed_${ws}_${name}`;
  const cid = (name: string) => `circ_seed_${ws}_${name}`;

  const profiles: SoloProfile[] = [
    {
      id: pid("aarav"),
      workspace_id: ws,
      display_alias: "Aarav (Demo Peer)",
      destination: "Jaipur",
      destination_normalized: normalizeDestination("Jaipur"),
      travel_start_date: "2026-12-14",
      travel_end_date: "2026-12-18",
      interests: normalizeInterests(["heritage", "railways", "photography", "street food"]),
      travel_style: "slow_rail",
      budget_min: 180,
      budget_max: 340,
      budget_currency: "USD",
      opt_in_consent: true,
      consent_updated_at: "2026-12-01T08:00:00.000Z",
      consent_withdrawn_at: null,
      is_active: true,
      is_synthetic_demo: true,
      participant_kind: "SYNTHETIC_PEER",
      expires_at: computeProfileExpiresAt("2026-12-18"),
      created_at: "2026-12-01T08:00:00.000Z",
      updated_at: "2026-12-01T08:00:00.000Z",
    },
    {
      id: pid("meera"),
      workspace_id: ws,
      display_alias: "Meera (Demo Peer)",
      destination: "Jaipur",
      destination_normalized: normalizeDestination("Jaipur"),
      travel_start_date: "2026-12-15",
      travel_end_date: "2026-12-19",
      interests: normalizeInterests(["heritage", "architecture", "museums", "chai cafes"]),
      travel_style: "heritage",
      budget_min: 220,
      budget_max: 420,
      budget_currency: "USD",
      opt_in_consent: true,
      consent_updated_at: "2026-12-01T08:05:00.000Z",
      consent_withdrawn_at: null,
      is_active: true,
      is_synthetic_demo: true,
      participant_kind: "SYNTHETIC_PEER",
      expires_at: computeProfileExpiresAt("2026-12-19"),
      created_at: "2026-12-01T08:05:00.000Z",
      updated_at: "2026-12-01T08:05:00.000Z",
    },
    {
      id: pid("kabir"),
      workspace_id: ws,
      display_alias: "Kabir (Demo Peer)",
      destination: "Varanasi",
      destination_normalized: normalizeDestination("Varanasi"),
      travel_start_date: "2026-12-17",
      travel_end_date: "2026-12-22",
      interests: normalizeInterests(["cultural", "ghats", "sunrise walks", "railways"]),
      travel_style: "cultural",
      budget_min: 140,
      budget_max: 260,
      budget_currency: "USD",
      opt_in_consent: true,
      consent_updated_at: "2026-12-01T08:10:00.000Z",
      consent_withdrawn_at: null,
      is_active: true,
      is_synthetic_demo: true,
      participant_kind: "SYNTHETIC_PEER",
      expires_at: computeProfileExpiresAt("2026-12-22"),
      created_at: "2026-12-01T08:10:00.000Z",
      updated_at: "2026-12-01T08:10:00.000Z",
    },
    {
      id: pid("elena"),
      workspace_id: ws,
      display_alias: "Elena (Demo Peer)",
      destination: "Mumbai",
      destination_normalized: normalizeDestination("Mumbai"),
      travel_start_date: "2026-12-15",
      travel_end_date: "2026-12-20",
      interests: normalizeInterests(["railways", "coastal walks", "street food", "markets"]),
      travel_style: "backpacker",
      budget_min: 150,
      budget_max: 300,
      budget_currency: "USD",
      opt_in_consent: true,
      consent_updated_at: "2026-12-01T08:15:00.000Z",
      consent_withdrawn_at: null,
      is_active: true,
      is_synthetic_demo: true,
      participant_kind: "SYNTHETIC_PEER",
      expires_at: computeProfileExpiresAt("2026-12-20"),
      created_at: "2026-12-01T08:15:00.000Z",
      updated_at: "2026-12-01T08:15:00.000Z",
    },
    {
      id: pid("expired_fixture"),
      workspace_id: ws,
      display_alias: "Expired Demo Fixture",
      destination: "Jaipur",
      destination_normalized: normalizeDestination("Jaipur"),
      travel_start_date: "2026-11-01",
      travel_end_date: "2026-11-05",
      interests: normalizeInterests(["heritage", "railways"]),
      travel_style: "heritage",
      budget_min: 200,
      budget_max: 300,
      budget_currency: "USD",
      opt_in_consent: true,
      consent_updated_at: "2026-10-20T08:00:00.000Z",
      consent_withdrawn_at: null,
      is_active: true,
      is_synthetic_demo: true,
      participant_kind: "SYNTHETIC_PEER",
      expires_at: computeProfileExpiresAt("2026-11-05"),
      created_at: "2026-10-20T08:00:00.000Z",
      updated_at: "2026-10-20T08:00:00.000Z",
    },
  ];

  const preferences: TravellerPreferences[] = [
    {
      profile_id: pid("aarav"),
      workspace_id: ws,
      preferred_pace: "relaxed",
      group_size_preference: "small_group",
      languages: ["en", "hi"],
      accessibility_notes: null,
      quiet_hours_preferred: true,
      updated_at: "2026-12-01T08:00:00.000Z",
    },
    {
      profile_id: pid("meera"),
      workspace_id: ws,
      preferred_pace: "moderate",
      group_size_preference: "small_group",
      languages: ["en", "hi"],
      accessibility_notes: null,
      quiet_hours_preferred: false,
      updated_at: "2026-12-01T08:05:00.000Z",
    },
    {
      profile_id: pid("kabir"),
      workspace_id: ws,
      preferred_pace: "relaxed",
      group_size_preference: "circle_only",
      languages: ["en", "hi"],
      accessibility_notes: null,
      quiet_hours_preferred: true,
      updated_at: "2026-12-01T08:10:00.000Z",
    },
    {
      profile_id: pid("elena"),
      workspace_id: ws,
      preferred_pace: "fast",
      group_size_preference: "small_group",
      languages: ["en", "es"],
      accessibility_notes: null,
      quiet_hours_preferred: false,
      updated_at: "2026-12-01T08:15:00.000Z",
    },
  ];

  const segments: JourneySegment[] = [
    makeSegment(ws, pid("aarav"), "1", "NDLS", "New Delhi", "JP", "Jaipur Junction", "2026-12-15", "12015", "morning"),
    makeSegment(ws, pid("meera"), "2", "NDLS", "New Delhi", "JP", "Jaipur Junction", "2026-12-15", "12916", "afternoon"),
    makeSegment(ws, pid("kabir"), "3", "NDLS", "New Delhi", "BSB", "Varanasi Junction", "2026-12-18", "22436", "morning"),
    makeSegment(ws, pid("elena"), "4", "NDLS", "New Delhi", "MMCT", "Mumbai Central", "2026-12-16", "12952", "evening"),
  ];

  const circles: TravelCircle[] = [
    {
      id: cid("jaipur_heritage"),
      workspace_id: ws,
      name: "Pink City Heritage & Rail Explorers (Demo)",
      destination: "Jaipur",
      destination_normalized: normalizeDestination("Jaipur"),
      topic_tags: ["heritage", "railways", "photography"],
      travel_start_date: "2026-12-14",
      travel_end_date: "2026-12-21",
      max_capacity: 12,
      member_count: 0,
      moderation_status: "APPROVED",
      is_synthetic_demo: true,
      expires_at: computeProfileExpiresAt("2026-12-21"),
      created_at: "2026-12-01T08:00:00.000Z",
    },
    {
      id: cid("varanasi_ghats"),
      workspace_id: ws,
      name: "Varanasi Sunrise & Ghats Circle (Demo)",
      destination: "Varanasi",
      destination_normalized: normalizeDestination("Varanasi"),
      topic_tags: ["cultural", "ghats", "sunrise walks"],
      travel_start_date: "2026-12-16",
      travel_end_date: "2026-12-24",
      max_capacity: 10,
      member_count: 0,
      moderation_status: "APPROVED",
      is_synthetic_demo: true,
      expires_at: computeProfileExpiresAt("2026-12-24"),
      created_at: "2026-12-01T08:00:00.000Z",
    },
    {
      id: cid("mumbai_coastal"),
      workspace_id: ws,
      name: "Mumbai Rail & Coastal Walkers (Demo)",
      destination: "Mumbai",
      destination_normalized: normalizeDestination("Mumbai"),
      topic_tags: ["railways", "street food", "coastal walks"],
      travel_start_date: "2026-12-15",
      travel_end_date: "2026-12-22",
      max_capacity: 2,
      member_count: 0,
      moderation_status: "APPROVED",
      is_synthetic_demo: true,
      expires_at: computeProfileExpiresAt("2026-12-22"),
      created_at: "2026-12-01T08:00:00.000Z",
    },
  ];

  return { profiles, preferences, segments, circles };
}
