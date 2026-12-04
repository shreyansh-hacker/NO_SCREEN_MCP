/**
 * SoloConnect — Dynamic Travel Circles Service
 */

import { DEMO_CONSENT_DISCLAIMER } from "../constants";
import { createSoloConnectRepository, SoloConnectRepository } from "../database/repository";
import { assertValidWorkspaceId, clampLimit, normalizeDestination } from "../security/validation";
import { CircleMembership, TravelCircle } from "../types";

export class SoloCircleService {
  constructor(private readonly repo: SoloConnectRepository = createSoloConnectRepository()) {}

  async listCircles(params: {
    workspace_id?: string;
    destination?: string;
    interest_tag?: string;
    limit?: number;
    now?: Date;
  }): Promise<{
    success: true;
    workspace_id: string;
    circles_count: number;
    circles: TravelCircle[];
    is_synthetic_demo: true;
  }> {
    const now = params.now || new Date();
    const workspaceId = assertValidWorkspaceId(params.workspace_id);
    await this.repo.ensureWorkspaceSeeded(workspaceId);

    const circles = await this.repo.listTravelCircles({
      workspaceId,
      destinationNormalized: params.destination
        ? normalizeDestination(params.destination)
        : undefined,
      interestTag: params.interest_tag,
      limit: clampLimit(params.limit),
      nowIso: now.toISOString(),
    });

    return {
      success: true,
      workspace_id: workspaceId,
      circles_count: circles.length,
      circles,
      is_synthetic_demo: true,
    };
  }

  async joinCircle(params: {
    workspace_id?: string;
    circle_id: string;
    profile_id: string;
  }): Promise<{
    success: true;
    action: "JOINED" | "ALREADY_MEMBER";
    circle: TravelCircle;
    membership: CircleMembership;
    is_synthetic_demo: true;
    notice: string;
  }> {
    const workspaceId = assertValidWorkspaceId(params.workspace_id);
    await this.repo.ensureWorkspaceSeeded(workspaceId);

    const membershipId = `mem_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
    const res = await this.repo.joinTravelCircle({
      workspaceId,
      circleId: params.circle_id,
      profileId: params.profile_id,
      membershipId,
    });

    return {
      success: true,
      action: res.action,
      circle: res.circle,
      membership: res.membership,
      is_synthetic_demo: true,
      notice:
        res.action === "ALREADY_MEMBER"
          ? "Profile is already an active member of this Travel Circle (idempotent join)."
          : `Joined Travel Circle '${res.circle.name}'. ${DEMO_CONSENT_DISCLAIMER}`,
    };
  }

  async leaveCircle(params: {
    workspace_id?: string;
    circle_id: string;
    profile_id: string;
  }): Promise<{
    success: true;
    action: "LEFT" | "NOT_A_MEMBER";
    circle: TravelCircle;
    is_synthetic_demo: true;
  }> {
    const workspaceId = assertValidWorkspaceId(params.workspace_id);
    await this.repo.ensureWorkspaceSeeded(workspaceId);

    const res = await this.repo.leaveTravelCircle({
      workspaceId,
      circleId: params.circle_id,
      profileId: params.profile_id,
    });

    return {
      success: true,
      action: res.action,
      circle: res.circle,
      is_synthetic_demo: true,
    };
  }
}
