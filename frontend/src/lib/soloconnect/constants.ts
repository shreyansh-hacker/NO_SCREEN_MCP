/**
 * SoloConnect — Constants & Weights
 */

export const SOLOCONNECT_MODULE_VERSION = "1.0.0";
export const SOLOCONNECT_DEFAULT_WORKSPACE = "demo_public";
export const SOLOCONNECT_DEFAULT_TTL_DAYS = 14;
export const SOLOCONNECT_MAX_TTL_DAYS = 90;
export const SOLOCONNECT_MAX_QUERY_LIMIT = 25;
export const SOLOCONNECT_MAX_INTERESTS = 15;
export const SOLOCONNECT_MAX_SEGMENTS = 10;

export const MATCHING_WEIGHTS = {
  DATE_OVERLAP: 0.30,
  INTEREST_SIMILARITY: 0.25,
  ROUTE_OVERLAP: 0.20,
  TRAVEL_STYLE: 0.15,
  BUDGET_COMPATIBILITY: 0.10,
} as const;

export const TRAVEL_STYLES = [
  "slow_rail",
  "heritage",
  "cultural",
  "nature",
  "backpacker",
  "budget",
  "comfort",
] as const;

export const CONNECTION_STATUSES = [
  "PENDING",
  "ACCEPTED",
  "REJECTED",
  "WITHDRAWN",
  "BLOCKED",
  "EXPIRED",
] as const;

export const SAFETY_CHECKIN_STATUSES = [
  "ARRIVED_SAFELY",
  "IN_TRANSIT",
  "DELAYED",
  "COMPLETED",
] as const;

export const ASSISTANCE_CATEGORIES = [
  "STATION_GUIDANCE",
  "ITINERARY_HELP",
  "CO_TRAVELLER_CONCERN",
  "GENERAL_ASSISTANCE",
] as const;

export const REPORT_REASON_CATEGORIES = [
  "SPAM",
  "HARASSMENT",
  "IMPERSONATION",
  "SAFETY_CONCERN",
  "OFF_TOPIC",
  "OTHER",
] as const;

export const COMPATIBILITY_DISCLAIMER =
  "Compatibility scores reflect deterministic overlap in dates, interests, routes, travel style, and budget among synthetic demo profiles. Compatibility is NOT a safety rating, identity verification, or proof of trustworthiness.";

export const DEMO_CONSENT_DISCLAIMER =
  "Public unauthenticated demo mode: operations use isolated synthetic demo profiles and bounded workspaces. Synthetic participant actions do not represent verified real human identity or real-world consent.";

export const SIMULATED_SAFETY_DISCLAIMER =
  "SIMULATED DEMO SAFETY LOG: Check-ins and assistance requests are persisted for demo traceability only. No real emergency services or external SMS/voice notifications are dispatched.";
