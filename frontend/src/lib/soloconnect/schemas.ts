/**
 * SoloConnect — Zod Input Schemas for MCP Tools and Service Validation
 */

import { z } from "zod";
import {
  ASSISTANCE_CATEGORIES,
  REPORT_REASON_CATEGORIES,
  SAFETY_CHECKIN_STATUSES,
  SOLOCONNECT_MAX_INTERESTS,
  SOLOCONNECT_MAX_QUERY_LIMIT,
  SOLOCONNECT_MAX_SEGMENTS,
  TRAVEL_STYLES,
} from "./constants";

const dateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format");

const workspaceIdSchema = z
  .string()
  .min(3)
  .max(40)
  .regex(/^[a-zA-Z0-9_-]+$/, "workspace_id may contain only letters, digits, _ and -")
  .optional()
  .default("demo_public");

const journeySegmentInputSchema = z.object({
  origin_code: z.string().min(2).max(12),
  origin_name: z.string().min(2).max(80).optional(),
  destination_code: z.string().min(2).max(12),
  destination_name: z.string().min(2).max(80).optional(),
  train_number: z.string().min(2).max(12).optional(),
  travel_date: dateStringSchema,
  departure_window: z.enum(["morning", "afternoon", "evening", "overnight"]).optional(),
});

export const createSoloProfileSchema = {
  workspace_id: workspaceIdSchema.describe("Bounded demo workspace identifier (default: demo_public)"),
  display_alias: z.string().min(2).max(60).describe("Privacy-preserving display alias (no real contact info)"),
  destination: z.string().min(2).max(80).describe("Primary travel destination city"),
  travel_start_date: dateStringSchema.describe("Trip start date (YYYY-MM-DD)"),
  travel_end_date: dateStringSchema.describe("Trip end date (YYYY-MM-DD)"),
  interests: z
    .array(z.string().min(2).max(40))
    .min(1)
    .max(SOLOCONNECT_MAX_INTERESTS)
    .describe("List of travel interests (e.g. heritage, railways, street food)"),
  travel_style: z.enum(TRAVEL_STYLES).describe("Traveller style category"),
  budget_min: z.number().nonnegative().max(1000000).optional().describe("Optional minimum trip budget"),
  budget_max: z.number().nonnegative().max(1000000).optional().describe("Optional maximum trip budget"),
  budget_currency: z.string().length(3).optional().default("USD").describe("3-letter currency code"),
  opt_in_consent: z.boolean().describe("Explicit opt-in consent for SoloConnect demo discovery (must be true to be discoverable)"),
  preferred_pace: z.enum(["relaxed", "moderate", "fast"]).optional().default("moderate"),
  group_size_preference: z.enum(["one_on_one", "small_group", "circle_only"]).optional().default("small_group"),
  languages: z.array(z.string().min(2).max(20)).max(8).optional().default(["en"]),
  quiet_hours_preferred: z.boolean().optional().default(false),
  journey_segments: z.array(journeySegmentInputSchema).max(SOLOCONNECT_MAX_SEGMENTS).optional(),
};

export const getSoloProfileSchema = {
  workspace_id: workspaceIdSchema,
  profile_id: z.string().min(4).max(64).describe("SoloConnect profile ID"),
};

export const updateSoloProfileSchema = {
  workspace_id: workspaceIdSchema,
  profile_id: z.string().min(4).max(64).describe("SoloConnect profile ID"),
  display_alias: z.string().min(2).max(60).optional(),
  destination: z.string().min(2).max(80).optional(),
  travel_start_date: dateStringSchema.optional(),
  travel_end_date: dateStringSchema.optional(),
  interests: z.array(z.string().min(2).max(40)).min(1).max(SOLOCONNECT_MAX_INTERESTS).optional(),
  travel_style: z.enum(TRAVEL_STYLES).optional(),
  budget_min: z.number().nonnegative().max(1000000).optional(),
  budget_max: z.number().nonnegative().max(1000000).optional(),
  budget_currency: z.string().length(3).optional(),
  opt_in_consent: z.boolean().optional(),
  preferred_pace: z.enum(["relaxed", "moderate", "fast"]).optional(),
  group_size_preference: z.enum(["one_on_one", "small_group", "circle_only"]).optional(),
  languages: z.array(z.string().min(2).max(20)).max(8).optional(),
  quiet_hours_preferred: z.boolean().optional(),
  journey_segments: z.array(journeySegmentInputSchema).max(SOLOCONNECT_MAX_SEGMENTS).optional(),
};

export const findSoloMatchesSchema = {
  workspace_id: workspaceIdSchema,
  profile_id: z.string().min(4).max(64).describe("Requesting traveller's SoloConnect profile ID"),
  limit: z.number().int().min(1).max(SOLOCONNECT_MAX_QUERY_LIMIT).optional().default(10),
  min_score: z.number().min(0).max(100).optional().default(0),
};

export const findJourneyCompanionsSchema = {
  workspace_id: workspaceIdSchema,
  profile_id: z.string().min(4).max(64).describe("Requesting traveller's SoloConnect profile ID"),
  origin_code: z.string().min(2).max(12).describe("Origin station code (e.g. NDLS)"),
  destination_code: z.string().min(2).max(12).describe("Destination station code (e.g. JP)"),
  travel_date: dateStringSchema.describe("Journey date (YYYY-MM-DD)"),
  train_number: z.string().min(2).max(12).optional().describe("Optional 5-digit train number for exact train+date matching"),
  limit: z.number().int().min(1).max(SOLOCONNECT_MAX_QUERY_LIMIT).optional().default(10),
};

export const requestSoloConnectionSchema = {
  workspace_id: workspaceIdSchema,
  requester_profile_id: z.string().min(4).max(64),
  recipient_profile_id: z.string().min(4).max(64),
  intro_message: z.string().max(280).optional().describe("Short privacy-safe greeting (no phone/email/address)"),
};

export const respondSoloConnectionSchema = {
  workspace_id: workspaceIdSchema,
  connection_id: z.string().min(4).max(64),
  acting_profile_id: z.string().min(4).max(64).describe("Profile performing the response action"),
  decision: z.enum(["ACCEPTED", "REJECTED", "WITHDRAWN", "BLOCKED"]),
  demo_synthetic_peer_ack: z
    .boolean()
    .optional()
    .default(false)
    .describe("Explicitly acknowledge controlled synthetic peer simulation when responding as a synthetic demo peer"),
};

export const listTravelCirclesSchema = {
  workspace_id: workspaceIdSchema,
  destination: z.string().max(80).optional().describe("Filter circles by destination city"),
  interest_tag: z.string().max(40).optional().describe("Filter circles by topic tag"),
  limit: z.number().int().min(1).max(SOLOCONNECT_MAX_QUERY_LIMIT).optional().default(10),
};

export const joinTravelCircleSchema = {
  workspace_id: workspaceIdSchema,
  circle_id: z.string().min(4).max(64),
  profile_id: z.string().min(4).max(64),
};

export const leaveTravelCircleSchema = {
  workspace_id: workspaceIdSchema,
  circle_id: z.string().min(4).max(64),
  profile_id: z.string().min(4).max(64),
};

export const getMyConnectionsSchema = {
  workspace_id: workspaceIdSchema,
  profile_id: z.string().min(4).max(64),
  status_filter: z
    .enum(["PENDING", "ACCEPTED", "REJECTED", "WITHDRAWN", "BLOCKED", "EXPIRED"])
    .optional(),
};

export const soloSafetyActionSchema = {
  workspace_id: workspaceIdSchema,
  profile_id: z.string().min(4).max(64),
  action_type: z.enum(["CHECK_IN", "ASSISTANCE_REQUEST", "REPORT_TRAVELLER", "REPORT_CIRCLE"]),
  station_or_city: z.string().min(2).max(80).optional(),
  checkin_status: z.enum(SAFETY_CHECKIN_STATUSES).optional(),
  assistance_category: z.enum(ASSISTANCE_CATEGORIES).optional(),
  target_id: z.string().min(4).max(64).optional().describe("Target profile_id or circle_id for moderation reports"),
  reason_category: z.enum(REPORT_REASON_CATEGORIES).optional(),
  note_or_details: z.string().min(3).max(400).describe("Safe summary or note (never include contact info)"),
};

export const withdrawSoloConsentSchema = {
  workspace_id: workspaceIdSchema,
  profile_id: z.string().min(4).max(64),
  reason: z.string().max(240).optional().default("User withdrew SoloConnect discovery consent"),
};
