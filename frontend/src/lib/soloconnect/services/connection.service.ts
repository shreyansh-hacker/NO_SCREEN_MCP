/**
 * SoloConnect — Mutual Consent Connections Service
 */

import { DEMO_CONSENT_DISCLAIMER } from "../constants";
import { createSoloConnectRepository, SoloConnectRepository } from "../database/repository";
import { computeCompatibility } from "../matching/compatibility.model";
import { assertProfileActiveAndConsented } from "../security/consent";
import { assertConnectionResponseAuthorized, assertSameWorkspace } from "../security/isolation";
import { toPublicProfileSummary } from "../security/sanitization";
import { assertNoPersonalInfo, assertValidWorkspaceId } from "../security/validation";
import {
  ConnectionRequestRecord,
  ConnectionStatus,
  PublicSoloProfileSummary,
  SoloConnectError,
} from "../types";

export class SoloConnectionService {
  constructor(private readonly repo: SoloConnectRepository = createSoloConnectRepository()) {}

  async requestConnection(params: {
    workspace_id?: string;
    requester_profile_id: string;
    recipient_profile_id: string;
    intro_message?: string;
    now?: Date;
  }): Promise<{
    success: true;
    connection: ConnectionRequestRecord;
    is_synthetic_demo: true;
    notice: string;
  }> {
    const now = params.now || new Date();
    const workspaceId = assertValidWorkspaceId(params.workspace_id);

    if (params.requester_profile_id === params.recipient_profile_id) {
      throw new SoloConnectError("VALIDATION_ERROR", "Cannot request a connection with yourself.");
    }

    await this.repo.ensureWorkspaceSeeded(workspaceId);

    const [requester, recipient] = await Promise.all([
      this.repo.getProfileById(workspaceId, params.requester_profile_id),
      this.repo.getProfileById(workspaceId, params.recipient_profile_id),
    ]);

    if (!requester) {
      throw new SoloConnectError("NOT_FOUND", `Requester profile '${params.requester_profile_id}' not found in workspace.`);
    }
    if (!recipient) {
      throw new SoloConnectError("NOT_FOUND", `Recipient profile '${params.recipient_profile_id}' not found in workspace.`);
    }

    assertSameWorkspace(workspaceId, requester.workspace_id, "Requester profile");
    assertSameWorkspace(workspaceId, recipient.workspace_id, "Recipient profile");
    assertProfileActiveAndConsented(requester, "connection requests", now);
    assertProfileActiveAndConsented(recipient, "receiving connection requests", now);

    const existing = await this.repo.findActiveOrBlockedConnectionBetween(
      workspaceId,
      requester.id,
      recipient.id
    );
    if (existing) {
      throw new SoloConnectError(
        "DUPLICATE_RESOURCE",
        `Cannot create connection request: an active or blocked record (${existing.status}) already exists between these profiles.`
      );
    }

    const introMessage = params.intro_message
      ? assertNoPersonalInfo(params.intro_message, "intro_message")
      : null;

    const compat = computeCompatibility(requester, recipient);
    const nowIso = now.toISOString();

    const record: ConnectionRequestRecord = {
      id: `conn_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`,
      workspace_id: workspaceId,
      requester_profile_id: requester.id,
      recipient_profile_id: recipient.id,
      status: "PENDING",
      intro_message: introMessage,
      compatibility_score: compat.total_score,
      is_synthetic_demo: true,
      responded_at: null,
      created_at: nowIso,
      updated_at: nowIso,
    };

    const created = await this.repo.createConnectionRequest(record);
    return {
      success: true,
      connection: created,
      is_synthetic_demo: true,
      notice:
        "Connection request recorded in PENDING state. Mutual acceptance is required; matching never auto-accepts. " +
        DEMO_CONSENT_DISCLAIMER,
    };
  }

  async respondConnection(params: {
    workspace_id?: string;
    connection_id: string;
    acting_profile_id: string;
    decision: "ACCEPTED" | "REJECTED" | "WITHDRAWN" | "BLOCKED";
    demo_synthetic_peer_ack?: boolean;
    now?: Date;
  }): Promise<{
    success: true;
    connection: ConnectionRequestRecord;
    is_synthetic_demo: true;
    consent_notice: string;
  }> {
    const now = params.now || new Date();
    const workspaceId = assertValidWorkspaceId(params.workspace_id);
    const connection = await this.repo.getConnectionById(workspaceId, params.connection_id);
    if (!connection) {
      throw new SoloConnectError("NOT_FOUND", `Connection '${params.connection_id}' not found in workspace.`);
    }
    assertSameWorkspace(workspaceId, connection.workspace_id, "Connection");

    const [actingProfile, recipientProfile] = await Promise.all([
      this.repo.getProfileById(workspaceId, params.acting_profile_id),
      this.repo.getProfileById(workspaceId, connection.recipient_profile_id),
    ]);

    if (!actingProfile) {
      throw new SoloConnectError("NOT_FOUND", `Acting profile '${params.acting_profile_id}' not found in workspace.`);
    }
    if (!recipientProfile) {
      throw new SoloConnectError("NOT_FOUND", "Recipient profile no longer exists.");
    }

    assertConnectionResponseAuthorized({
      connection,
      actingProfile,
      recipientProfile,
      decision: params.decision,
      demoSyntheticPeerAck: Boolean(params.demo_synthetic_peer_ack),
    });

    const updated = await this.repo.updateConnectionStatus({
      workspaceId,
      connectionId: connection.id,
      status: params.decision,
      respondedAt: now.toISOString(),
    });

    const consentNotice =
      recipientProfile.participant_kind === "SYNTHETIC_PEER" && params.decision === "ACCEPTED"
        ? "Controlled synthetic demo participant acceptance recorded. This demonstrates protocol flow using synthetic fixtures and is NOT verified real human consent."
        : DEMO_CONSENT_DISCLAIMER;

    return {
      success: true,
      connection: updated,
      is_synthetic_demo: true,
      consent_notice: consentNotice,
    };
  }

  async getMyConnections(params: {
    workspace_id?: string;
    profile_id: string;
    status_filter?: ConnectionStatus;
  }): Promise<{
    success: true;
    workspace_id: string;
    profile_id: string;
    connections_count: number;
    connections: Array<ConnectionRequestRecord & { peer_profile?: PublicSoloProfileSummary | null }>;
    is_synthetic_demo: true;
  }> {
    const workspaceId = assertValidWorkspaceId(params.workspace_id);
    const profile = await this.repo.getProfileById(workspaceId, params.profile_id);
    if (!profile) {
      throw new SoloConnectError("NOT_FOUND", `Profile '${params.profile_id}' not found in workspace.`);
    }

    const connections = await this.repo.listConnectionsForProfile(
      workspaceId,
      params.profile_id,
      params.status_filter
    );

    const peerIds = Array.from(
      new Set(
        connections.map((c) =>
          c.requester_profile_id === params.profile_id
            ? c.recipient_profile_id
            : c.requester_profile_id
        )
      )
    );

    const peerMap = new Map<string, PublicSoloProfileSummary>();
    await Promise.all(
      peerIds.map(async (pid) => {
        const peer = await this.repo.getProfileById(workspaceId, pid);
        if (peer) peerMap.set(pid, toPublicProfileSummary(peer));
      })
    );

    const enriched = connections.map((c) => {
      const peerId =
        c.requester_profile_id === params.profile_id
          ? c.recipient_profile_id
          : c.requester_profile_id;
      return {
        ...c,
        peer_profile: peerMap.get(peerId) || null,
      };
    });

    return {
      success: true,
      workspace_id: workspaceId,
      profile_id: params.profile_id,
      connections_count: enriched.length,
      connections: enriched,
      is_synthetic_demo: true,
    };
  }
}
