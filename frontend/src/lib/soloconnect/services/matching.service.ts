/**
 * SoloConnect — Destination Companion Matching Service
 */

import { COMPATIBILITY_DISCLAIMER } from "../constants";
import { createSoloConnectRepository, SoloConnectRepository } from "../database/repository";
import { rankDestinationMatches } from "../matching/ranking";
import { assertProfileActiveAndConsented } from "../security/consent";
import { assertValidWorkspaceId, clampLimit, normalizeDestination } from "../security/validation";
import { SoloConnectError, SoloMatchResult } from "../types";

export class SoloMatchingService {
  constructor(private readonly repo: SoloConnectRepository = createSoloConnectRepository()) {}

  async findDestinationMatches(params: {
    workspace_id?: string;
    profile_id: string;
    limit?: number;
    min_score?: number;
    now?: Date;
  }): Promise<{
    success: true;
    workspace_id: string;
    requester_profile_id: string;
    destination: string;
    matches_count: number;
    matches: SoloMatchResult[];
    is_synthetic_demo: true;
    disclaimer: string;
  }> {
    const now = params.now || new Date();
    const workspaceId = assertValidWorkspaceId(params.workspace_id);
    const limit = clampLimit(params.limit);

    await this.repo.ensureWorkspaceSeeded(workspaceId);
    const requester = await this.repo.getProfileById(workspaceId, params.profile_id);
    if (!requester) {
      throw new SoloConnectError(
        "NOT_FOUND",
        `Profile '${params.profile_id}' not found in workspace '${workspaceId}'.`
      );
    }

    assertProfileActiveAndConsented(requester, "destination companion matching", now);

    const [candidates, blockedIds] = await Promise.all([
      this.repo.listDiscoverableProfiles({
        workspaceId,
        destinationNormalized: normalizeDestination(requester.destination),
        nowIso: now.toISOString(),
      }),
      this.repo.getBlockedProfileIds(workspaceId, requester.id),
    ]);

    const matches = rankDestinationMatches({
      requester,
      candidates,
      blockedProfileIds: blockedIds,
      limit,
      minScore: params.min_score,
      now,
    });

    return {
      success: true,
      workspace_id: workspaceId,
      requester_profile_id: requester.id,
      destination: requester.destination,
      matches_count: matches.length,
      matches,
      is_synthetic_demo: true,
      disclaimer: COMPATIBILITY_DISCLAIMER,
    };
  }
}
