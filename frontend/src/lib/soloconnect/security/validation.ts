/**
 * SoloConnect — Input Validation & Privacy Guardrails
 */

import {
  SOLOCONNECT_DEFAULT_TTL_DAYS,
  SOLOCONNECT_MAX_INTERESTS,
  SOLOCONNECT_MAX_QUERY_LIMIT,
  SOLOCONNECT_MAX_SEGMENTS,
} from "../constants";
import { SoloConnectError } from "../types";

const EMAIL_RE = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i;
const PHONE_RE = /(?:\+?\d[\d\s().-]{7,}\d)/;
const URL_RE = /(?:https?:\/\/|www\.)\S+/i;
const ROOM_RE = /\b(?:room|suite|flat|apt|apartment)\s*(?:#|no\.?)?\s*\d{2,5}\b/i;
const WORKSPACE_RE = /^[a-zA-Z0-9_-]{3,40}$/;

export function normalizeDestination(dest: string): string {
  return dest.trim().toLowerCase().replace(/\s+/g, " ");
}

export function normalizeStationCode(code: string): string {
  return code.trim().toUpperCase();
}

export function normalizeInterests(interests: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of interests) {
    const cleaned = raw.trim().toLowerCase().replace(/\s+/g, " ");
    if (cleaned.length >= 2 && !seen.has(cleaned)) {
      seen.add(cleaned);
      out.push(cleaned);
      if (out.length >= SOLOCONNECT_MAX_INTERESTS) break;
    }
  }
  return out;
}

export function assertValidWorkspaceId(workspaceId?: string): string {
  const ws = (workspaceId || "demo_public").trim();
  if (!WORKSPACE_RE.test(ws)) {
    throw new SoloConnectError(
      "VALIDATION_ERROR",
      "Invalid workspace_id. Must be 3-40 characters of letters, digits, underscores, or hyphens."
    );
  }
  return ws;
}

export function parseIsoDateUtc(dateStr: string, fieldName = "date"): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    throw new SoloConnectError("VALIDATION_ERROR", `${fieldName} must be in YYYY-MM-DD format.`);
  }
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    throw new SoloConnectError("VALIDATION_ERROR", `${fieldName} (${dateStr}) is not a valid calendar date.`);
  }
  return dt;
}

export function validateTravelDateRange(startDate: string, endDate: string): void {
  const start = parseIsoDateUtc(startDate, "travel_start_date");
  const end = parseIsoDateUtc(endDate, "travel_end_date");
  if (end.getTime() < start.getTime()) {
    throw new SoloConnectError(
      "VALIDATION_ERROR",
      "travel_end_date must be on or after travel_start_date."
    );
  }
  const spanDays = Math.floor((end.getTime() - start.getTime()) / 86400000) + 1;
  if (spanDays > 180) {
    throw new SoloConnectError(
      "VALIDATION_ERROR",
      "Trip duration in demo mode cannot exceed 180 days."
    );
  }
}

export function computeProfileExpiresAt(endDate: string): string {
  const end = parseIsoDateUtc(endDate, "travel_end_date");
  // Expire at the end of the final travel day (23:59:59.999Z), or at least now + TTL if needed?
  // Requirement: "Automatically exclude profiles from discovery when travel dates expire or consent is withdrawn."
  // Setting expires_at to end of travel_end_date UTC enforces exact travel-date expiry.
  const exp = new Date(end.getTime() + 86400000 - 1);
  if (Number.isNaN(exp.getTime())) {
    return new Date(Date.now() + SOLOCONNECT_DEFAULT_TTL_DAYS * 86400000).toISOString();
  }
  return exp.toISOString();
}

export function validateBudgetRange(min?: number | null, max?: number | null): void {
  if (min !== undefined && min !== null && (min < 0 || !Number.isFinite(min))) {
    throw new SoloConnectError("VALIDATION_ERROR", "budget_min must be a non-negative number.");
  }
  if (max !== undefined && max !== null && (max < 0 || !Number.isFinite(max))) {
    throw new SoloConnectError("VALIDATION_ERROR", "budget_max must be a non-negative number.");
  }
  if (
    min !== undefined &&
    min !== null &&
    max !== undefined &&
    max !== null &&
    max < min
  ) {
    throw new SoloConnectError("VALIDATION_ERROR", "budget_max must be >= budget_min.");
  }
}

export function assertNoPersonalInfo(text: string, fieldName: string): string {
  const trimmed = text.trim();
  if (EMAIL_RE.test(trimmed)) {
    throw new SoloConnectError(
      "VALIDATION_ERROR",
      `${fieldName} must not contain email addresses. SoloConnect is privacy-preserving.`
    );
  }
  if (PHONE_RE.test(trimmed)) {
    throw new SoloConnectError(
      "VALIDATION_ERROR",
      `${fieldName} must not contain phone numbers or numeric contact strings.`
    );
  }
  if (URL_RE.test(trimmed)) {
    throw new SoloConnectError(
      "VALIDATION_ERROR",
      `${fieldName} must not contain external URLs or links.`
    );
  }
  if (ROOM_RE.test(trimmed)) {
    throw new SoloConnectError(
      "VALIDATION_ERROR",
      `${fieldName} must not contain hotel room numbers or apartment numbers.`
    );
  }
  return trimmed;
}

export function clampLimit(limit?: number): number {
  if (!limit || !Number.isFinite(limit)) return 10;
  return Math.max(1, Math.min(SOLOCONNECT_MAX_QUERY_LIMIT, Math.floor(limit)));
}

export function buildCorridorKey(originCode: string, destinationCode: string): string {
  return `${normalizeStationCode(originCode)}->${normalizeStationCode(destinationCode)}`;
}

export function validateJourneySegmentsCount(count: number): void {
  if (count > SOLOCONNECT_MAX_SEGMENTS) {
    throw new SoloConnectError(
      "VALIDATION_ERROR",
      `At most ${SOLOCONNECT_MAX_SEGMENTS} journey segments are allowed per profile.`
    );
  }
}
