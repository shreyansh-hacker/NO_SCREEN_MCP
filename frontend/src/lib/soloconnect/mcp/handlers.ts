/**
 * SoloConnect — MCP Tool Handlers
 * Wraps every SoloConnect service call in strict error isolation so DB or validation
 * failures never crash the parent RailPilot MCP server.
 */

import { isSoloConnectEnabled } from "../config";
import { createSoloConnectRepository, SoloConnectRepository } from "../database/repository";
import { toSafeErrorPayload } from "../security/sanitization";
import { SoloCircleService } from "../services/circle.service";
import { SoloConnectionService } from "../services/connection.service";
import { SoloJourneyService } from "../services/journey.service";
import { SoloMatchingService } from "../services/matching.service";
import { SoloPrivacyService } from "../services/privacy.service";
import { CreateProfileInput, SoloProfileService, UpdateProfileInput } from "../services/profile.service";
import { SoloSafetyActionInput, SoloSafetyService } from "../services/safety.service";
import { ConnectionStatus, SoloConnectError } from "../types";

export interface SoloConnectServices {
  profile: SoloProfileService;
  matching: SoloMatchingService;
  journey: SoloJourneyService;
  connection: SoloConnectionService;
  circle: SoloCircleService;
  safety: SoloSafetyService;
  privacy: SoloPrivacyService;
}

export function createSoloConnectServices(
  repo: SoloConnectRepository = createSoloConnectRepository()
): SoloConnectServices {
  return {
    profile: new SoloProfileService(repo),
    matching: new SoloMatchingService(repo),
    journey: new SoloJourneyService(repo),
    connection: new SoloConnectionService(repo),
    circle: new SoloCircleService(repo),
    safety: new SoloSafetyService(repo),
    privacy: new SoloPrivacyService(repo),
  };
}

export function mcpJsonResult(payload: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(payload, null, 2),
      },
    ],
  };
}

export function createSoloConnectHandlers(
  repo?: SoloConnectRepository,
  options: { bypassEnabledCheckForTests?: boolean } = {}
) {
  let cachedServices: SoloConnectServices | null = null;
  const getServices = (): SoloConnectServices => {
    if (!cachedServices) {
      cachedServices = createSoloConnectServices(repo);
    }
    return cachedServices;
  };

  async function runIsolated<T>(fn: (svc: SoloConnectServices) => Promise<T>) {
    try {
      if (!options.bypassEnabledCheckForTests && !isSoloConnectEnabled()) {
        throw new SoloConnectError(
          "SOLOCONNECT_DISABLED",
          "SoloConnect module is disabled. Set SOLOCONNECT_ENABLED=true on the server to enable it."
        );
      }
      const result = await fn(getServices());
      return mcpJsonResult(result);
    } catch (err: unknown) {
      return mcpJsonResult(toSafeErrorPayload(err));
    }
  }

  return {
    create_solo_profile: (args: CreateProfileInput) =>
      runIsolated((svc) => svc.profile.createProfile(args)),

    get_solo_profile: (args: { workspace_id?: string; profile_id: string }) =>
      runIsolated((svc) => svc.profile.getProfile(args.workspace_id, args.profile_id)),

    update_solo_profile: (args: UpdateProfileInput) =>
      runIsolated((svc) => svc.profile.updateProfile(args)),

    find_solo_matches: (args: {
      workspace_id?: string;
      profile_id: string;
      limit?: number;
      min_score?: number;
    }) => runIsolated((svc) => svc.matching.findDestinationMatches(args)),

    find_journey_companions: (args: {
      workspace_id?: string;
      profile_id: string;
      origin_code: string;
      destination_code: string;
      travel_date: string;
      train_number?: string;
      limit?: number;
    }) => runIsolated((svc) => svc.journey.findJourneyCompanions(args)),

    request_solo_connection: (args: {
      workspace_id?: string;
      requester_profile_id: string;
      recipient_profile_id: string;
      intro_message?: string;
    }) => runIsolated((svc) => svc.connection.requestConnection(args)),

    respond_solo_connection: (args: {
      workspace_id?: string;
      connection_id: string;
      acting_profile_id: string;
      decision: "ACCEPTED" | "REJECTED" | "WITHDRAWN" | "BLOCKED";
      demo_synthetic_peer_ack?: boolean;
    }) => runIsolated((svc) => svc.connection.respondConnection(args)),

    list_travel_circles: (args: {
      workspace_id?: string;
      destination?: string;
      interest_tag?: string;
      limit?: number;
    }) => runIsolated((svc) => svc.circle.listCircles(args)),

    join_travel_circle: (args: {
      workspace_id?: string;
      circle_id: string;
      profile_id: string;
    }) => runIsolated((svc) => svc.circle.joinCircle(args)),

    leave_travel_circle: (args: {
      workspace_id?: string;
      circle_id: string;
      profile_id: string;
    }) => runIsolated((svc) => svc.circle.leaveCircle(args)),

    get_my_connections: (args: {
      workspace_id?: string;
      profile_id: string;
      status_filter?: ConnectionStatus;
    }) => runIsolated((svc) => svc.connection.getMyConnections(args)),

    solo_safety_action: (args: SoloSafetyActionInput) =>
      runIsolated((svc) => svc.safety.executeSafetyAction(args)),

    withdraw_solo_consent: (args: {
      workspace_id?: string;
      profile_id: string;
      reason?: string;
    }) => runIsolated((svc) => svc.privacy.withdrawConsent(args)),
  };
}
