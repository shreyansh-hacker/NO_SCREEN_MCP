/**
 * SoloConnect — Interest Similarity Calculator (Jaccard Set Similarity, 0-100)
 */

import { normalizeInterests } from "../security/validation";

export interface InterestSimilarityResult {
  sharedInterests: string[];
  unionCount: number;
  score: number; // 0-100
}

export function calculateInterestSimilarity(
  interestsA: string[],
  interestsB: string[]
): InterestSimilarityResult {
  const setA = new Set(normalizeInterests(interestsA));
  const setB = new Set(normalizeInterests(interestsB));

  if (setA.size === 0 && setB.size === 0) {
    // Neutral normalization when both profiles omit optional interest tags
    return { sharedInterests: [], unionCount: 0, score: 50 };
  }
  if (setA.size === 0 || setB.size === 0) {
    return { sharedInterests: [], unionCount: setA.size + setB.size, score: 0 };
  }

  const shared: string[] = [];
  for (const item of setA) {
    if (setB.has(item)) shared.push(item);
  }
  shared.sort();

  const union = new Set([...setA, ...setB]);
  const score = Math.round((shared.length / union.size) * 100 * 100) / 100;

  return {
    sharedInterests: shared,
    unionCount: union.size,
    score,
  };
}
