/**
 * SoloConnect — Deterministic Weighted Hybrid Compatibility Model
 *
 * Compatibility Score =
 *   0.30 * Date Overlap Score
 * + 0.25 * Interest Similarity Score
 * + 0.20 * Route Overlap Score
 * + 0.15 * Travel Style Score
 * + 0.10 * Budget Compatibility Score
 */

import { MATCHING_WEIGHTS } from "../constants";
import { CompatibilityBreakdown, SoloProfile, TravelStyle } from "../types";
import { calculateDateOverlap } from "./date-overlap";
import { calculateInterestSimilarity } from "./interest-similarity";
import { calculateRouteOverlap, JourneySegmentInput } from "./route-overlap";

const STYLE_AFFINITY: Record<TravelStyle, Partial<Record<TravelStyle, number>>> = {
  slow_rail: { slow_rail: 100, heritage: 80, nature: 80, cultural: 75, budget: 60, backpacker: 55, comfort: 55 },
  heritage: { heritage: 100, cultural: 85, slow_rail: 80, comfort: 70, nature: 60, budget: 50, backpacker: 45 },
  cultural: { cultural: 100, heritage: 85, slow_rail: 75, nature: 65, backpacker: 60, budget: 55, comfort: 60 },
  nature: { nature: 100, slow_rail: 80, backpacker: 75, cultural: 65, heritage: 60, budget: 60, comfort: 45 },
  backpacker: { backpacker: 100, budget: 85, nature: 75, cultural: 60, slow_rail: 55, heritage: 45, comfort: 25 },
  budget: { budget: 100, backpacker: 85, slow_rail: 60, nature: 60, cultural: 55, heritage: 50, comfort: 25 },
  comfort: { comfort: 100, heritage: 70, cultural: 60, slow_rail: 55, nature: 45, budget: 25, backpacker: 25 },
};

export function calculateTravelStyleScore(styleA?: TravelStyle | null, styleB?: TravelStyle | null): number {
  if (!styleA || !styleB) return 50; // Neutral normalization if missing
  if (styleA === styleB) return 100;
  return STYLE_AFFINITY[styleA]?.[styleB] ?? 50;
}

export function calculateBudgetCompatibilityScore(profileA: SoloProfile, profileB: SoloProfile): number {
  const hasA = profileA.budget_min !== null && profileA.budget_min !== undefined ||
    profileA.budget_max !== null && profileA.budget_max !== undefined;
  const hasB = profileB.budget_min !== null && profileB.budget_min !== undefined ||
    profileB.budget_max !== null && profileB.budget_max !== undefined;

  if (!hasA || !hasB) {
    // Documented neutral normalization when optional budget is omitted
    return 50;
  }

  if (
    (profileA.budget_currency || "USD").toUpperCase() !==
    (profileB.budget_currency || "USD").toUpperCase()
  ) {
    // Different currencies without FX conversion: neutral baseline
    return 50;
  }

  const minA = profileA.budget_min ?? profileA.budget_max ?? 0;
  const maxA = profileA.budget_max ?? profileA.budget_min ?? minA;
  const minB = profileB.budget_min ?? profileB.budget_max ?? 0;
  const maxB = profileB.budget_max ?? profileB.budget_min ?? minB;

  const overlapMin = Math.max(minA, minB);
  const overlapMax = Math.min(maxA, maxB);

  if (overlapMax >= overlapMin) {
    const unionWidth = Math.max(maxA, maxB) - Math.min(minA, minB);
    if (unionWidth === 0) return 100;
    const overlapWidth = overlapMax - overlapMin;
    return Math.round((60 + 40 * (overlapWidth / unionWidth)) * 100) / 100;
  }

  const gap = overlapMin - overlapMax;
  const midA = (minA + maxA) / 2;
  const midB = (minB + maxB) / 2;
  const avgMid = Math.max(1, (midA + midB) / 2);
  const score = Math.max(0, Math.min(59, 60 - (gap / avgMid) * 100));
  return Math.round(score * 100) / 100;
}

export function computeCompatibility(
  requester: SoloProfile,
  candidate: SoloProfile,
  options?: {
    querySegments?: JourneySegmentInput[];
    allowRouteDestinationFallback?: boolean;
  }
): CompatibilityBreakdown {
  const dateOverlap = calculateDateOverlap(
    requester.travel_start_date,
    requester.travel_end_date,
    candidate.travel_start_date,
    candidate.travel_end_date
  );

  const interestSim = calculateInterestSimilarity(requester.interests, candidate.interests);

  const requesterSegments = options?.querySegments?.length
    ? options.querySegments
    : requester.journey_segments || [];
  const candidateSegments = candidate.journey_segments || [];

  const routeOverlap = calculateRouteOverlap(requesterSegments, candidateSegments, {
    allowDestinationFallback: options?.allowRouteDestinationFallback ?? true,
  });

  const styleScore = calculateTravelStyleScore(requester.travel_style, candidate.travel_style);
  const budgetScore = calculateBudgetCompatibilityScore(requester, candidate);

  const weightedTotal =
    MATCHING_WEIGHTS.DATE_OVERLAP * dateOverlap.score +
    MATCHING_WEIGHTS.INTEREST_SIMILARITY * interestSim.score +
    MATCHING_WEIGHTS.ROUTE_OVERLAP * routeOverlap.score +
    MATCHING_WEIGHTS.TRAVEL_STYLE * styleScore +
    MATCHING_WEIGHTS.BUDGET_COMPATIBILITY * budgetScore;

  const totalScore = Math.round(weightedTotal * 100) / 100;

  const reasons: string[] = [];
  if (dateOverlap.hasOverlap) {
    reasons.push(
      `Overlapping travel dates: ${dateOverlap.overlapDays} day(s) (${dateOverlap.overlapStartDate} to ${dateOverlap.overlapEndDate})`
    );
  } else {
    reasons.push("No travel date overlap");
  }

  if (interestSim.sharedInterests.length > 0) {
    reasons.push(`Shared interests (${interestSim.sharedInterests.length}): ${interestSim.sharedInterests.join(", ")}`);
  } else {
    reasons.push("No shared interest tags listed");
  }

  if (routeOverlap.matchedSegmentSummary) {
    reasons.push(routeOverlap.matchedSegmentSummary);
  }

  reasons.push(
    `Travel style pairing: ${requester.travel_style} + ${candidate.travel_style} (${styleScore}/100)`
  );

  return {
    total_score: totalScore,
    weights: {
      date_overlap: MATCHING_WEIGHTS.DATE_OVERLAP,
      interest_similarity: MATCHING_WEIGHTS.INTEREST_SIMILARITY,
      route_overlap: MATCHING_WEIGHTS.ROUTE_OVERLAP,
      travel_style: MATCHING_WEIGHTS.TRAVEL_STYLE,
      budget_compatibility: MATCHING_WEIGHTS.BUDGET_COMPATIBILITY,
    },
    components: {
      date_overlap_score: dateOverlap.score,
      interest_similarity_score: interestSim.score,
      route_overlap_score: routeOverlap.score,
      travel_style_score: styleScore,
      budget_compatibility_score: budgetScore,
    },
    overlap_days: dateOverlap.overlapDays,
    overlap_start_date: dateOverlap.overlapStartDate,
    overlap_end_date: dateOverlap.overlapEndDate,
    shared_interests: interestSim.sharedInterests,
    route_match_tier: routeOverlap.tier,
    reasons,
  };
}
