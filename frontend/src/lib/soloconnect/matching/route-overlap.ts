/**
 * SoloConnect — Journey Route Overlap Calculator (0-100 Normalized)
 * Distinguishes confirmed same-train + same-date matching from broader corridor similarity.
 */

import { CompatibilityBreakdown, JourneySegment } from "../types";
import { normalizeStationCode, parseIsoDateUtc } from "../security/validation";

export interface JourneySegmentInput {
  origin_code: string;
  destination_code: string;
  train_number?: string | null;
  travel_date: string;
}

export interface RouteOverlapResult {
  score: number; // 0-100
  tier: CompatibilityBreakdown["route_match_tier"];
  matchedSegmentSummary: string | null;
  isExactTrainAndDate: boolean;
}

function dayDiffAbs(dateA: string, dateB: string): number {
  const msA = parseIsoDateUtc(dateA, "travel_date").getTime();
  const msB = parseIsoDateUtc(dateB, "travel_date").getTime();
  return Math.abs(Math.round((msA - msB) / 86400000));
}

function scoreSegmentPair(a: JourneySegmentInput, b: JourneySegmentInput): RouteOverlapResult {
  const aOrig = normalizeStationCode(a.origin_code);
  const aDest = normalizeStationCode(a.destination_code);
  const bOrig = normalizeStationCode(b.origin_code);
  const bDest = normalizeStationCode(b.destination_code);

  const aTrain = (a.train_number || "").trim().toUpperCase();
  const bTrain = (b.train_number || "").trim().toUpperCase();

  const sameCorridor = aOrig === bOrig && aDest === bDest;
  const reverseOrConnected = aOrig === bDest || aDest === bOrig;
  const sharedHub = aOrig === bOrig || aDest === bDest || reverseOrConnected;
  const daysApart = dayDiffAbs(a.travel_date, b.travel_date);

  if (aTrain && bTrain && aTrain === bTrain && daysApart === 0 && (sameCorridor || sharedHub)) {
    return {
      score: 100,
      tier: "EXACT_TRAIN_AND_DATE",
      matchedSegmentSummary: `Same train #${aTrain} on ${a.travel_date} (${aOrig}->${aDest})`,
      isExactTrainAndDate: true,
    };
  }

  if (sameCorridor && daysApart === 0) {
    return {
      score: 85,
      tier: "SAME_CORRIDOR_SAME_DATE",
      matchedSegmentSummary: `Same rail corridor ${aOrig}->${aDest} on ${a.travel_date}`,
      isExactTrainAndDate: false,
    };
  }

  if (aTrain && bTrain && aTrain === bTrain && daysApart <= 2) {
    return {
      score: 75,
      tier: "CORRIDOR_SIMILARITY",
      matchedSegmentSummary: `Same train #${aTrain} within ${daysApart} day(s)`,
      isExactTrainAndDate: false,
    };
  }

  if (sameCorridor && daysApart <= 3) {
    return {
      score: 65,
      tier: "CORRIDOR_SIMILARITY",
      matchedSegmentSummary: `Matching corridor ${aOrig}->${aDest} within ${daysApart} day(s)`,
      isExactTrainAndDate: false,
    };
  }

  if (sharedHub && daysApart <= 2) {
    return {
      score: 45,
      tier: "SHARED_HUB",
      matchedSegmentSummary: `Shared railway hub near ${a.travel_date}`,
      isExactTrainAndDate: false,
    };
  }

  return {
    score: 0,
    tier: "NO_SEGMENT_OVERLAP",
    matchedSegmentSummary: null,
    isExactTrainAndDate: false,
  };
}

export function calculateRouteOverlap(
  segmentsA: Array<JourneySegment | JourneySegmentInput>,
  segmentsB: Array<JourneySegment | JourneySegmentInput>,
  options: { allowDestinationFallback: boolean } = { allowDestinationFallback: true }
): RouteOverlapResult {
  if (segmentsA.length === 0 || segmentsB.length === 0) {
    if (options.allowDestinationFallback) {
      // Documented neutral baseline (50/100) when optional journey segments are omitted in destination matching
      return {
        score: 50,
        tier: "DESTINATION_FALLBACK",
        matchedSegmentSummary: "Destination-level match (optional journey segments not provided by both profiles)",
        isExactTrainAndDate: false,
      };
    }
    return {
      score: 0,
      tier: "NO_SEGMENT_OVERLAP",
      matchedSegmentSummary: null,
      isExactTrainAndDate: false,
    };
  }

  let best: RouteOverlapResult = {
    score: 0,
    tier: "NO_SEGMENT_OVERLAP",
    matchedSegmentSummary: null,
    isExactTrainAndDate: false,
  };

  for (const a of segmentsA) {
    for (const b of segmentsB) {
      const candidate = scoreSegmentPair(a, b);
      if (candidate.score > best.score) {
        best = candidate;
      }
    }
  }

  return best;
}
