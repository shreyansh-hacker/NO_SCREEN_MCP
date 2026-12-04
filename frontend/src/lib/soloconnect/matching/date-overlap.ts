/**
 * SoloConnect — Travel Date Overlap Calculator (0-100 Normalized)
 */

import { parseIsoDateUtc } from "../security/validation";

export interface DateOverlapResult {
  hasOverlap: boolean;
  overlapDays: number;
  unionDays: number;
  overlapStartDate: string | null;
  overlapEndDate: string | null;
  score: number; // 0-100
}

function toIsoDate(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function calculateDateOverlap(
  startA: string,
  endA: string,
  startB: string,
  endB: string
): DateOverlapResult {
  const sA = parseIsoDateUtc(startA, "startA").getTime();
  const eA = parseIsoDateUtc(endA, "endA").getTime();
  const sB = parseIsoDateUtc(startB, "startB").getTime();
  const eB = parseIsoDateUtc(endB, "endB").getTime();

  const overlapStartMs = Math.max(sA, sB);
  const overlapEndMs = Math.min(eA, eB);

  if (overlapEndMs < overlapStartMs) {
    return {
      hasOverlap: false,
      overlapDays: 0,
      unionDays: Math.floor((Math.max(eA, eB) - Math.min(sA, sB)) / 86400000) + 1,
      overlapStartDate: null,
      overlapEndDate: null,
      score: 0,
    };
  }

  const overlapDays = Math.floor((overlapEndMs - overlapStartMs) / 86400000) + 1;
  const unionStartMs = Math.min(sA, sB);
  const unionEndMs = Math.max(eA, eB);
  const unionDays = Math.floor((unionEndMs - unionStartMs) / 86400000) + 1;

  // Jaccard interval ratio mapped to [0, 100]
  const rawScore = unionDays > 0 ? (overlapDays / unionDays) * 100 : 0;
  const score = Math.round(rawScore * 100) / 100;

  return {
    hasOverlap: true,
    overlapDays,
    unionDays,
    overlapStartDate: toIsoDate(overlapStartMs),
    overlapEndDate: toIsoDate(overlapEndMs),
    score,
  };
}
