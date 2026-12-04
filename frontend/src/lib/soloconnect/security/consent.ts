/**
 * SoloConnect — Opt-In Consent & Self-Expiring Identity Evaluation
 */

import { SoloConnectError, SoloProfile } from "../types";

export function isProfileExpired(profile: SoloProfile, now: Date = new Date()): boolean {
  const expiresMs = Date.parse(profile.expires_at);
  if (!Number.isFinite(expiresMs)) return true;
  if (now.getTime() > expiresMs) return true;

  // Also check travel_end_date UTC end-of-day
  const [y, m, d] = profile.travel_end_date.split("-").map(Number);
  const endOfTravelMs = Date.UTC(y, m - 1, d, 23, 59, 59, 999);
  return now.getTime() > endOfTravelMs;
}

export function isProfileDiscoverable(profile: SoloProfile, now: Date = new Date()): boolean {
  return (
    profile.opt_in_consent === true &&
    profile.is_active === true &&
    !profile.consent_withdrawn_at &&
    !isProfileExpired(profile, now)
  );
}

export function assertProfileActiveAndConsented(
  profile: SoloProfile,
  actionName: string,
  now: Date = new Date()
): void {
  if (!profile.is_active || !profile.opt_in_consent || profile.consent_withdrawn_at) {
    throw new SoloConnectError(
      "CONSENT_REQUIRED",
      `Profile ${profile.id} does not have active opt-in consent for ${actionName}.`
    );
  }
  if (isProfileExpired(profile, now)) {
    throw new SoloConnectError(
      "PROFILE_EXPIRED",
      `Profile ${profile.id} travel dates (${profile.travel_end_date}) have expired and it is excluded from ${actionName}.`
    );
  }
}
