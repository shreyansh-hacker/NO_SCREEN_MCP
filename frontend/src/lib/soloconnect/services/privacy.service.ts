/**
 * SoloConnect — Privacy & Consent Withdrawal Service
 *
 * When consent is withdrawn:
 * 1. Profile opt_in_consent and is_active become false, consent_withdrawn_at is recorded.
 * 2. Profile is immediately excluded from destination & journey discovery queries.
 * 3. Active PENDING and ACCEPTED connections transition to EXPIRED (BLOCKED records remain enforced).
 * 4. Active Travel Circle memberships transition to REMOVED_ON_CONSENT_WITHDRAWAL and member counts update.
 * 5. A CONSENT_WITHDRAWN audit event is persisted.
 */

import { createSoloConnectRepository, SoloConnectRepository } from "../database/repository";
import { toPublicProfileSummary } from "../security/sanitization";
import { assertNoPersonalInfo, assertValidWorkspaceId } from "../security/validation";
import { PublicSoloProfileSummary, SoloConnectError } from "../types";

export class SoloPrivacyService {
  constructor(private readonly repo: SoloConnectRepository = createSoloConnectRepository()) {}

  async withdrawConsent(params: {
    workspace_id?: string;
    profile_id: string;
    reason?: string;
  }): Promise<{
    success: true;
    profile: PublicSoloProfileSummary;
    expired_connections_count: number;
    removed_circle_memberships_count: number;
    is_synthetic_demo: true;
    notice: string;
  }> {
    const workspaceId = assertValidWorkspaceId(params.workspace_id);
    const reason = params.reason
      ? assertNoPersonalInfo(params.reason, "reason")
      : "User withdrew SoloConnect discovery consent";

    const existing = await this.repo.getProfileById(workspaceId, params.profile_id);
    if (!existing) {
      throw new SoloConnectError("NOT_FOUND", `Profile '${params.profile_id}' not found in workspace.`);
    }

    const result = await this.repo.withdrawConsent({
      workspaceId,
      profileId: params.profile_id,
      eventId: `ce_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`,
      reason,
    });

    return {
      success: true,
      profile: toPublicProfileSummary(result.profile),
      expired_connections_count: result.expired_connections_count,
      removed_circle_memberships_count: result.removed_circle_memberships_count,
      is_synthetic_demo: true,
      notice:
        "Discovery consent withdrawn. Profile excluded from matching; active/pending connections expired (blocks preserved); active Travel Circle memberships removed.",
    };
  }
}
