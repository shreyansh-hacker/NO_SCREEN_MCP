/**
 * SoloConnect — Deterministic Eligibility Filtering & Match Ranking
 */

import { COMPATIBILITY_DISCLAIMER } from "../constants";
import { isProfileDiscoverable } from "../security/consent";
import { sanitizeFreeText, toPublicProfileSummary } from "../security/sanitization";
import { normalizeDestination } from "../security/validation";
import { SoloMatchResult, SoloProfile } from "../types";
import { computeCompatibility } from "./compatibility.model";
import { JourneySegmentInput } from "./route-overlap";

export function rankDestinationMatches(params: {
  requester: SoloProfile;
  candidates: SoloProfile[];
  blockedProfileIds: Set<string>;
  limit: number;
  minScore?: number;
  now?: Date;
}): SoloMatchResult[] {
  const now = params.now || new Date();
  const reqDest = normalizeDestination(params.requester.destination);
  const results: SoloMatchResult[] = [];

  for (const candidate of params.candidates) {
    // Mandatory eligibility filters
    if (candidate.id === params.requester.id) continue;
    if (candidate.workspace_id !== params.requester.workspace_id) continue;
    if (params.blockedProfileIds.has(candidate.id)) continue;
    if (!isProfileDiscoverable(candidate, now)) continue;
    if (normalizeDestination(candidate.destination) !== reqDest) continue;

    const compatibility = computeCompatibility(params.requester, candidate, {
      allowRouteDestinationFallback: true,
    });

    if (compatibility.overlap_days <= 0) continue;
    if (params.minScore !== undefined && compatibility.total_score < params.minScore) continue;

    results.push({
      profile: toPublicProfileSummary(candidate),
      compatibility,
      disclaimer: COMPATIBILITY_DISCLAIMER,
    });
  }

  return results
    .sort((a, b) => {
      if (b.compatibility.total_score !== a.compatibility.total_score) {
        return b.compatibility.total_score - a.compatibility.total_score;
      }
      if (b.compatibility.overlap_days !== a.compatibility.overlap_days) {
        return b.compatibility.overlap_days - a.compatibility.overlap_days;
      }
      return a.profile.id.localeCompare(b.profile.id);
    })
    .slice(0, params.limit);
}

export function rankJourneyCompanions(params: {
  requester: SoloProfile;
  candidates: SoloProfile[];
  blockedProfileIds: Set<string>;
  querySegment: JourneySegmentInput;
  limit: number;
  now?: Date;
}): Array<SoloMatchResult & { match_classification: "CONFIRMED_SAME_TRAIN_DATE" | "BROAD_ROUTE_SIMILARITY" }> {
  const now = params.now || new Date();
  const out: Array<
    SoloMatchResult & { match_classification: "CONFIRMED_SAME_TRAIN_DATE" | "BROAD_ROUTE_SIMILARITY" }
  > = [];

  for (const candidate of params.candidates) {
    if (candidate.id === params.requester.id) continue;
    if (candidate.workspace_id !== params.requester.workspace_id) continue;
    if (params.blockedProfileIds.has(candidate.id)) continue;
    if (!isProfileDiscoverable(candidate, now)) continue;

    const compatibility = computeCompatibility(params.requester, candidate, {
      querySegments: [params.querySegment],
      allowRouteDestinationFallback: false,
    });

    // Journey companion matching strictly requires actual segment overlap
    if (compatibility.components.route_overlap_score <= 0) continue;

    const match_classification =
      compatibility.route_match_tier === "EXACT_TRAIN_AND_DATE"
        ? "CONFIRMED_SAME_TRAIN_DATE"
        : "BROAD_ROUTE_SIMILARITY";

    out.push({
      profile: toPublicProfileSummary(candidate),
      compatibility: {
        ...compatibility,
        reasons: compatibility.reasons.map((r) => sanitizeFreeText(r)),
      },
      match_classification,
      disclaimer: COMPATIBILITY_DISCLAIMER,
    });
  }

  return out
    .sort((a, b) => {
      // Prioritize exact train+date matches first, then higher route score, then total score
      if (a.match_classification !== b.match_classification) {
        return a.match_classification === "CONFIRMED_SAME_TRAIN_DATE" ? -1 : 1;
      }
      if (b.compatibility.components.route_overlap_score !== a.compatibility.components.route_overlap_score) {
        return b.compatibility.components.route_overlap_score - a.compatibility.components.route_overlap_score;
      }
      if (b.compatibility.total_score !== a.compatibility.total_score) {
        return b.compatibility.total_score - a.compatibility.total_score;
      }
      return a.profile.id.localeCompare(b.profile.id);
    })
    .slice(0, params.limit);
}
