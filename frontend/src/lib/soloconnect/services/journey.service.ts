/**
 * SoloConnect — Journey Companion Matching Service
 * Operates strictly on validated SoloConnect inputs without modifying the railway engine.
 */

import { COMPATIBILITY_DISCLAIMER } from "../constants";
import { createSoloConnectRepository, SoloConnectRepository } from "../database/repository";
import { rankJourneyCompanions } from "../matching/ranking";
import { assertProfileActiveAndConsented } from "../security/consent";
import {
  assertValidWorkspaceId,
  clampLimit,
  normalizeStationCode,
  parseIsoDateUtc,
} from "../security/validation";
import { SoloConnectError, SoloMatchResult } from "../types";

export class SoloJourneyService {
  constructor(private readonly repo: SoloConnectRepository = createSoloConnectRepository()) {}

  async findJourneyCompanions(params: {
    workspace_id?: string;
    profile_id: string;
    origin_code: string;
    destination_code: string;
    travel_date: string;
    train_number?: string;
    limit?: number;
    now?: Date;
  }): Promise<{
    success: true;
    workspace_id: string;
    requester_profile_id: string;
    query_segment: {
      origin_code: string;
      destination_code: string;
      travel_date: string;
      train_number: string | null;
    };
    companions_count: number;
    companions: Array<
      SoloMatchResult & { match_classification: "CONFIRMED_SAME_TRAIN_DATE" | "BROAD_ROUTE_SIMILARITY" }
    >;
    is_synthetic_demo: true;
    disclaimer: string;
  }> {
    const now = params.now || new Date();
    const workspaceId = assertValidWorkspaceId(params.workspace_id);
    const limit = clampLimit(params.limit);
    parseIsoDateUtc(params.travel_date, "travel_date");

    const originCode = normalizeStationCode(params.origin_code);
    const destinationCode = normalizeStationCode(params.destination_code);
    const trainNumber = params.train_number ? params.train_number.trim().toUpperCase() : null;

    await this.repo.ensureWorkspaceSeeded(workspaceId);
    const requester = await this.repo.getProfileById(workspaceId, params.profile_id);
    if (!requester) {
      throw new SoloConnectError(
        "NOT_FOUND",
        `Profile '${params.profile_id}' not found in workspace '${workspaceId}'.`
      );
    }

    assertProfileActiveAndConsented(requester, "journey companion matching", now);

    const [candidates, blockedIds] = await Promise.all([
      this.repo.listDiscoverableProfiles({
        workspaceId,
        nowIso: now.toISOString(),
      }),
      this.repo.getBlockedProfileIds(workspaceId, requester.id),
    ]);

    const companions = rankJourneyCompanions({
      requester,
      candidates,
      blockedProfileIds: blockedIds,
      querySegment: {
        origin_code: originCode,
        destination_code: destinationCode,
        travel_date: params.travel_date,
        train_number: trainNumber,
      },
      limit,
      now,
    });

    return {
      success: true,
      workspace_id: workspaceId,
      requester_profile_id: requester.id,
      query_segment: {
        origin_code: originCode,
        destination_code: destinationCode,
        travel_date: params.travel_date,
        train_number: trainNumber,
      },
      companions_count: companions.length,
      companions,
      is_synthetic_demo: true,
      disclaimer: COMPATIBILITY_DISCLAIMER,
    };
  }
}
