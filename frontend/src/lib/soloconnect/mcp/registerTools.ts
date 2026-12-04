/**
 * SoloConnect — MCP Tool Registration (13 Typed Tools)
 * Registers SoloConnect tools onto the existing McpServer without initializing
 * Supabase at registration time.
 */

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { SoloConnectRepository } from "../database/repository";
import {
  createSoloProfileSchema,
  findJourneyCompanionsSchema,
  findSoloMatchesSchema,
  getMyConnectionsSchema,
  getSoloProfileSchema,
  joinTravelCircleSchema,
  leaveTravelCircleSchema,
  listTravelCirclesSchema,
  requestSoloConnectionSchema,
  respondSoloConnectionSchema,
  soloSafetyActionSchema,
  updateSoloProfileSchema,
  withdrawSoloConsentSchema,
} from "../schemas";
import { createSoloConnectHandlers } from "./handlers";

export const SOLOCONNECT_TOOL_NAMES = [
  "create_solo_profile",
  "get_solo_profile",
  "update_solo_profile",
  "find_solo_matches",
  "find_journey_companions",
  "request_solo_connection",
  "respond_solo_connection",
  "list_travel_circles",
  "join_travel_circle",
  "leave_travel_circle",
  "get_my_connections",
  "solo_safety_action",
  "withdraw_solo_consent",
] as const;

export function registerSoloConnectTools(
  server: McpServer,
  options?: { repo?: SoloConnectRepository; bypassEnabledCheckForTests?: boolean }
): void {
  const handlers = createSoloConnectHandlers(options?.repo, {
    bypassEnabledCheckForTests: options?.bypassEnabledCheckForTests,
  });

  // 1. create_solo_profile
  server.registerTool(
    "create_solo_profile",
    {
      description:
        "Create a privacy-preserving, self-expiring SoloConnect synthetic demo traveller profile with explicit opt-in consent.",
      inputSchema: createSoloProfileSchema,
    },
    async (args) => handlers.create_solo_profile(args)
  );

  // 2. get_solo_profile
  server.registerTool(
    "get_solo_profile",
    {
      description:
        "Retrieve a SoloConnect synthetic demo traveller profile and preferences within its bounded workspace.",
      inputSchema: getSoloProfileSchema,
    },
    async (args) => handlers.get_solo_profile(args)
  );

  // 3. update_solo_profile
  server.registerTool(
    "update_solo_profile",
    {
      description:
        "Update destination, travel dates, interests, travel style, budget range, journey segments, or opt-in consent for a SoloConnect demo profile.",
      inputSchema: updateSoloProfileSchema,
    },
    async (args) => handlers.update_solo_profile(args)
  );

  // 4. find_solo_matches
  server.registerTool(
    "find_solo_matches",
    {
      description:
        "Find explainable, deterministic companion matches at the same destination using the Weighted Hybrid Compatibility Model (synthetic demo data; not a safety rating).",
      inputSchema: findSoloMatchesSchema,
    },
    async (args) => handlers.find_solo_matches(args)
  );

  // 5. find_journey_companions
  server.registerTool(
    "find_journey_companions",
    {
      description:
        "Find SoloConnect synthetic demo companions on overlapping rail segments or trains, distinguishing confirmed same-train/same-date matches from broader corridor similarity.",
      inputSchema: findJourneyCompanionsSchema,
    },
    async (args) => handlers.find_journey_companions(args)
  );

  // 6. request_solo_connection
  server.registerTool(
    "request_solo_connection",
    {
      description:
        "Send a mutual-consent connection request (created in PENDING state; never auto-accepted) between two active demo profiles.",
      inputSchema: requestSoloConnectionSchema,
    },
    async (args) => handlers.request_solo_connection(args)
  );

  // 7. respond_solo_connection
  server.registerTool(
    "respond_solo_connection",
    {
      description:
        "Accept, reject, withdraw, or block a SoloConnect connection request with state-transition validation and controlled synthetic demo peer acknowledgement.",
      inputSchema: respondSoloConnectionSchema,
    },
    async (args) => handlers.respond_solo_connection(args)
  );

  // 8. list_travel_circles
  server.registerTool(
    "list_travel_circles",
    {
      description:
        "List active, approved, non-expired destination and interest-based Travel Circles in the demo workspace.",
      inputSchema: listTravelCirclesSchema,
    },
    async (args) => handlers.list_travel_circles(args)
  );

  // 9. join_travel_circle
  server.registerTool(
    "join_travel_circle",
    {
      description:
        "Join a SoloConnect Travel Circle idempotently with atomic capacity enforcement and persistent membership tracking.",
      inputSchema: joinTravelCircleSchema,
    },
    async (args) => handlers.join_travel_circle(args)
  );

  // 10. leave_travel_circle
  server.registerTool(
    "leave_travel_circle",
    {
      description:
        "Leave a SoloConnect Travel Circle and update persistent active member counts.",
      inputSchema: leaveTravelCircleSchema,
    },
    async (args) => handlers.leave_travel_circle(args)
  );

  // 11. get_my_connections
  server.registerTool(
    "get_my_connections",
    {
      description:
        "List persistent SoloConnect connection requests and statuses (PENDING, ACCEPTED, REJECTED, WITHDRAWN, BLOCKED, EXPIRED) for a demo profile.",
      inputSchema: getMyConnectionsSchema,
    },
    async (args) => handlers.get_my_connections(args)
  );

  // 12. solo_safety_action
  server.registerTool(
    "solo_safety_action",
    {
      description:
        "Record a persistent simulated safe-arrival check-in, simulated assistance request log, or traveller/circle moderation report.",
      inputSchema: soloSafetyActionSchema,
    },
    async (args) => handlers.solo_safety_action(args)
  );

  // 13. withdraw_solo_consent
  server.registerTool(
    "withdraw_solo_consent",
    {
      description:
        "Withdraw SoloConnect discovery consent, immediately excluding the profile from matching, expiring active/pending connections, and removing active circle memberships.",
      inputSchema: withdrawSoloConsentSchema,
    },
    async (args) => handlers.withdraw_solo_consent(args)
  );
}
