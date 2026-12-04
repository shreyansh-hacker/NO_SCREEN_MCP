/**
 * SoloConnect — Workspace Isolation & Controlled Demo Participant Guardrails
 */

import { ConnectionRequestRecord, ConnectionStatus, SoloConnectError, SoloProfile } from "../types";

export function assertSameWorkspace(
  expectedWorkspaceId: string,
  actualWorkspaceId: string,
  resourceLabel: string
): void {
  if (expectedWorkspaceId !== actualWorkspaceId) {
    throw new SoloConnectError(
      "WORKSPACE_ISOLATION_DENIED",
      `${resourceLabel} does not belong to workspace '${expectedWorkspaceId}'. Cross-workspace access is blocked.`
    );
  }
}

export function assertConnectionResponseAuthorized(params: {
  connection: ConnectionRequestRecord;
  actingProfile: SoloProfile;
  recipientProfile: SoloProfile;
  decision: "ACCEPTED" | "REJECTED" | "WITHDRAWN" | "BLOCKED";
  demoSyntheticPeerAck: boolean;
}): void {
  const { connection, actingProfile, recipientProfile, decision, demoSyntheticPeerAck } = params;

  if (
    actingProfile.id !== connection.requester_profile_id &&
    actingProfile.id !== connection.recipient_profile_id
  ) {
    throw new SoloConnectError(
      "UNAUTHORIZED_DEMO_ACTION",
      "acting_profile_id must be either the requester or recipient of this connection."
    );
  }

  if (decision === "WITHDRAWN") {
    if (actingProfile.id !== connection.requester_profile_id) {
      throw new SoloConnectError(
        "UNAUTHORIZED_DEMO_ACTION",
        "Only the original requester profile can withdraw a pending connection request."
      );
    }
    if (connection.status !== "PENDING") {
      throw new SoloConnectError(
        "INVALID_STATE_TRANSITION",
        `Cannot withdraw connection in state ${connection.status}; only PENDING connections can be withdrawn.`
      );
    }
    return;
  }

  if (decision === "BLOCKED") {
    const allowedFrom: ConnectionStatus[] = ["PENDING", "ACCEPTED", "REJECTED"];
    if (!allowedFrom.includes(connection.status)) {
      throw new SoloConnectError(
        "INVALID_STATE_TRANSITION",
        `Cannot block connection from state ${connection.status}.`
      );
    }
    return;
  }

  // ACCEPTED or REJECTED
  if (connection.status !== "PENDING") {
    throw new SoloConnectError(
      "INVALID_STATE_TRANSITION",
      `Cannot transition connection from ${connection.status} to ${decision}. Only PENDING requests may be accepted or rejected.`
    );
  }

  if (actingProfile.id === connection.requester_profile_id) {
    throw new SoloConnectError(
      "UNAUTHORIZED_DEMO_ACTION",
      "A requester cannot accept or reject their own outgoing connection request."
    );
  }

  if (actingProfile.id !== connection.recipient_profile_id) {
    throw new SoloConnectError(
      "UNAUTHORIZED_DEMO_ACTION",
      "Only the recipient profile can accept or reject an incoming connection request."
    );
  }

  if (recipientProfile.participant_kind === "SYNTHETIC_PEER" && !demoSyntheticPeerAck) {
    throw new SoloConnectError(
      "UNAUTHORIZED_DEMO_ACTION",
      "Responding on behalf of a controlled synthetic demo peer requires demo_synthetic_peer_ack=true. Note: this simulates peer acceptance for demo purposes and never represents verified real human consent."
    );
  }
}
