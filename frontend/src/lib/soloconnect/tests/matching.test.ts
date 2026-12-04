import assert from "node:assert/strict";
import test from "node:test";
import { calculateDateOverlap } from "../matching/date-overlap";
import { calculateInterestSimilarity } from "../matching/interest-similarity";
import { calculateRouteOverlap } from "../matching/route-overlap";
import { computeCompatibility } from "../matching/compatibility.model";
import { rankDestinationMatches, rankJourneyCompanions } from "../matching/ranking";
import { computeProfileExpiresAt, normalizeDestination } from "../security/validation";
import type { SoloProfile } from "../types";

function makeProfile(overrides: Partial<SoloProfile> = {}): SoloProfile {
  const end = overrides.travel_end_date || "2026-12-18";
  return {
    id: overrides.id || "solo_p1",
    workspace_id: overrides.workspace_id || "demo_test",
    display_alias: overrides.display_alias || "Traveller One",
    destination: overrides.destination || "Jaipur",
    destination_normalized: normalizeDestination(overrides.destination || "Jaipur"),
    travel_start_date: overrides.travel_start_date || "2026-12-14",
    travel_end_date: end,
    interests: overrides.interests || ["heritage", "railways", "photography"],
    travel_style: overrides.travel_style || "slow_rail",
    budget_min: overrides.budget_min !== undefined ? overrides.budget_min : 180,
    budget_max: overrides.budget_max !== undefined ? overrides.budget_max : 320,
    budget_currency: overrides.budget_currency || "USD",
    opt_in_consent: overrides.opt_in_consent !== undefined ? overrides.opt_in_consent : true,
    consent_updated_at: "2026-12-01T00:00:00.000Z",
    consent_withdrawn_at: overrides.consent_withdrawn_at ?? null,
    is_active: overrides.is_active !== undefined ? overrides.is_active : true,
    is_synthetic_demo: true,
    participant_kind: overrides.participant_kind || "SYNTHETIC_PEER",
    expires_at: overrides.expires_at || computeProfileExpiresAt(end),
    created_at: "2026-12-01T00:00:00.000Z",
    updated_at: "2026-12-01T00:00:00.000Z",
    journey_segments: overrides.journey_segments || [],
  };
}

test("Date overlap calculation computes exact overlap days and Jaccard score", () => {
  const full = calculateDateOverlap("2026-12-14", "2026-12-18", "2026-12-14", "2026-12-18");
  assert.equal(full.hasOverlap, true);
  assert.equal(full.overlapDays, 5);
  assert.equal(full.score, 100);

  const partial = calculateDateOverlap("2026-12-14", "2026-12-18", "2026-12-16", "2026-12-20");
  // Overlap: Dec 16,17,18 (3 days); Union: Dec 14..20 (7 days) -> 3/7 * 100 = 42.86
  assert.equal(partial.hasOverlap, true);
  assert.equal(partial.overlapDays, 3);
  assert.equal(partial.overlapStartDate, "2026-12-16");
  assert.equal(partial.overlapEndDate, "2026-12-18");
  assert.equal(partial.score, 42.86);

  const disjoint = calculateDateOverlap("2026-12-10", "2026-12-12", "2026-12-15", "2026-12-18");
  assert.equal(disjoint.hasOverlap, false);
  assert.equal(disjoint.overlapDays, 0);
  assert.equal(disjoint.score, 0);
});

test("Interest similarity computes deterministic Jaccard percentage", () => {
  const res = calculateInterestSimilarity(
    ["Heritage", "Railways", "Photography"],
    ["heritage", "railways", "Street Food"]
  );
  assert.deepEqual(res.sharedInterests, ["heritage", "railways"]);
  assert.equal(res.unionCount, 4);
  assert.equal(res.score, 50);
});

test("Route overlap distinguishes exact train+date from broad corridor similarity", () => {
  const exact = calculateRouteOverlap(
    [{ origin_code: "NDLS", destination_code: "JP", train_number: "12015", travel_date: "2026-12-15" }],
    [{ origin_code: "NDLS", destination_code: "JP", train_number: "12015", travel_date: "2026-12-15" }],
    { allowDestinationFallback: false }
  );
  assert.equal(exact.tier, "EXACT_TRAIN_AND_DATE");
  assert.equal(exact.score, 100);
  assert.equal(exact.isExactTrainAndDate, true);

  const corridor = calculateRouteOverlap(
    [{ origin_code: "NDLS", destination_code: "JP", train_number: "12015", travel_date: "2026-12-15" }],
    [{ origin_code: "NDLS", destination_code: "JP", train_number: "12916", travel_date: "2026-12-17" }],
    { allowDestinationFallback: false }
  );
  assert.equal(corridor.tier, "CORRIDOR_SIMILARITY");
  assert.equal(corridor.score, 65);
  assert.equal(corridor.isExactTrainAndDate, false);
});

test("Weighted compatibility model matches exact 0.30/0.25/0.20/0.15/0.10 formula", () => {
  const a = makeProfile({
    id: "solo_a",
    journey_segments: [
      {
        id: "s1",
        profile_id: "solo_a",
        workspace_id: "demo_test",
        origin_code: "NDLS",
        origin_name: "New Delhi",
        destination_code: "JP",
        destination_name: "Jaipur",
        corridor_key: "NDLS->JP",
        train_number: "12015",
        travel_date: "2026-12-15",
        created_at: "2026-12-01T00:00:00.000Z",
      },
    ],
  });
  const b = makeProfile({
    id: "solo_b",
    journey_segments: [
      {
        id: "s2",
        profile_id: "solo_b",
        workspace_id: "demo_test",
        origin_code: "NDLS",
        origin_name: "New Delhi",
        destination_code: "JP",
        destination_name: "Jaipur",
        corridor_key: "NDLS->JP",
        train_number: "12015",
        travel_date: "2026-12-15",
        created_at: "2026-12-01T00:00:00.000Z",
      },
    ],
  });

  const compat = computeCompatibility(a, b);
  assert.equal(compat.components.date_overlap_score, 100);
  assert.equal(compat.components.interest_similarity_score, 100);
  assert.equal(compat.components.route_overlap_score, 100);
  assert.equal(compat.components.travel_style_score, 100);
  assert.equal(compat.components.budget_compatibility_score, 100);
  assert.equal(compat.total_score, 100);
});

test("Ranking enforces destination, expiry, consent, self, block, and workspace exclusions", () => {
  const now = new Date("2026-12-04T12:00:00.000Z");
  const requester = makeProfile({ id: "solo_req", participant_kind: "REQUESTER_DEMO" });

  const eligible = makeProfile({ id: "solo_ok", display_alias: "Eligible Peer" });
  const diffDest = makeProfile({ id: "solo_varanasi", destination: "Varanasi" });
  const expired = makeProfile({
    id: "solo_exp",
    travel_start_date: "2026-11-01",
    travel_end_date: "2026-11-05",
    expires_at: computeProfileExpiresAt("2026-11-05"),
  });
  const noConsent = makeProfile({ id: "solo_noconsent", opt_in_consent: false });
  const blocked = makeProfile({ id: "solo_blocked" });
  const otherWorkspace = makeProfile({ id: "solo_other_ws", workspace_id: "ws_other" });
  const noDateOverlap = makeProfile({
    id: "solo_later",
    travel_start_date: "2026-12-25",
    travel_end_date: "2026-12-28",
  });

  const ranked = rankDestinationMatches({
    requester,
    candidates: [requester, eligible, diffDest, expired, noConsent, blocked, otherWorkspace, noDateOverlap],
    blockedProfileIds: new Set(["solo_blocked"]),
    limit: 10,
    now,
  });

  assert.equal(ranked.length, 1);
  assert.equal(ranked[0].profile.id, "solo_ok");
});

test("Journey companion ranking orders exact train+date above corridor similarity", () => {
  const now = new Date("2026-12-04T12:00:00.000Z");
  const requester = makeProfile({ id: "solo_req", participant_kind: "REQUESTER_DEMO" });
  const exactTrain = makeProfile({
    id: "solo_exact",
    journey_segments: [
      {
        id: "s_ex",
        profile_id: "solo_exact",
        workspace_id: "demo_test",
        origin_code: "NDLS",
        origin_name: "New Delhi",
        destination_code: "JP",
        destination_name: "Jaipur",
        corridor_key: "NDLS->JP",
        train_number: "12015",
        travel_date: "2026-12-15",
        created_at: "2026-12-01T00:00:00.000Z",
      },
    ],
  });
  const sameCorridor = makeProfile({
    id: "solo_corr",
    journey_segments: [
      {
        id: "s_co",
        profile_id: "solo_corr",
        workspace_id: "demo_test",
        origin_code: "NDLS",
        origin_name: "New Delhi",
        destination_code: "JP",
        destination_name: "Jaipur",
        corridor_key: "NDLS->JP",
        train_number: "12916",
        travel_date: "2026-12-15",
        created_at: "2026-12-01T00:00:00.000Z",
      },
    ],
  });

  const results = rankJourneyCompanions({
    requester,
    candidates: [sameCorridor, exactTrain],
    blockedProfileIds: new Set(),
    querySegment: {
      origin_code: "NDLS",
      destination_code: "JP",
      travel_date: "2026-12-15",
      train_number: "12015",
    },
    limit: 10,
    now,
  });

  assert.equal(results.length, 2);
  assert.equal(results[0].profile.id, "solo_exact");
  assert.equal(results[0].match_classification, "CONFIRMED_SAME_TRAIN_DATE");
  assert.equal(results[1].profile.id, "solo_corr");
  assert.equal(results[1].match_classification, "BROAD_ROUTE_SIMILARITY");
});
