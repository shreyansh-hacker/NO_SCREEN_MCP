import assert from "node:assert/strict";
import test from "node:test";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { FixtureSoloConnectRepository, type SoloConnectRepository } from "../database/repository";
import { registerSoloConnectTools, SOLOCONNECT_TOOL_NAMES } from "../mcp/registerTools";

async function mcpRequest(
  repo: SoloConnectRepository,
  method: string,
  params: Record<string, unknown> = {},
  id = 1
) {
  // Mirror Vercel stateless serverless invocation: fresh McpServer & transport per request
  const server = new McpServer({ name: "SoloConnectTest", version: "1.0.0" });
  registerSoloConnectTools(server, { repo, bypassEnabledCheckForTests: true });
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });
  await server.connect(transport);

  const req = new Request("http://localhost/mcp", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
  });

  const res = await transport.handleRequest(req);
  const raw = await res.text();
  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("text/event-stream")) {
    const lines = raw
      .split(/\r?\n/)
      .filter((l) => l.startsWith("data:"))
      .map((l) => l.slice(5).trim())
      .filter(Boolean);
    return JSON.parse(lines[lines.length - 1]);
  }
  return JSON.parse(raw);
}

test("All 13 SoloConnect MCP tools register and persist across stateless Streamable HTTP invocations", async () => {
  const repo = new FixtureSoloConnectRepository();

  const init = await mcpRequest(
    repo,
    "initialize",
    {
      protocolVersion: "2025-03-26",
      capabilities: {},
      clientInfo: { name: "soloconnect-test-client", version: "1.0.0" },
    },
    1
  );
  assert.equal(init.result?.serverInfo?.name, "SoloConnectTest");

  const list = await mcpRequest(repo, "tools/list", {}, 2);
  const names = (list.result?.tools || []).map((t: { name: string }) => t.name);
  assert.equal(names.length, 13);
  for (const expected of SOLOCONNECT_TOOL_NAMES) {
    assert.ok(names.includes(expected), `Missing tool ${expected}`);
  }

  const callTool = async (name: string, args: Record<string, unknown>, id: number) => {
    const r = await mcpRequest(repo, "tools/call", { name, arguments: args }, id);
    const text = r.result?.content?.[0]?.text;
    assert.ok(text, `Expected JSON text output from ${name}`);
    return JSON.parse(text);
  };

  // 1. create_solo_profile
  const created = await callTool(
    "create_solo_profile",
    {
      workspace_id: "ws_mcp_e2e",
      display_alias: "Karan Rail Explorer",
      destination: "Jaipur",
      travel_start_date: "2026-12-14",
      travel_end_date: "2026-12-18",
      interests: ["heritage", "railways", "photography"],
      travel_style: "slow_rail",
      budget_min: 180,
      budget_max: 340,
      opt_in_consent: true,
      journey_segments: [
        {
          origin_code: "NDLS",
          destination_code: "JP",
          train_number: "12015",
          travel_date: "2026-12-15",
        },
      ],
    },
    10
  );
  assert.equal(created.success, true);
  const profileId = created.profile.id;

  // 2. get_solo_profile (separate stateless server instance)
  const got = await callTool("get_solo_profile", { workspace_id: "ws_mcp_e2e", profile_id: profileId }, 11);
  assert.equal(got.success, true);
  assert.equal(got.profile.id, profileId);

  // 3. update_solo_profile
  const upd = await callTool(
    "update_solo_profile",
    { workspace_id: "ws_mcp_e2e", profile_id: profileId, interests: ["heritage", "railways", "street food"] },
    12
  );
  assert.equal(upd.success, true);

  // 4. find_solo_matches
  const matches = await callTool("find_solo_matches", { workspace_id: "ws_mcp_e2e", profile_id: profileId }, 13);
  assert.equal(matches.success, true);
  assert.ok(matches.matches_count >= 2);
  const peerId = matches.matches[0].profile.id;

  // 5. find_journey_companions
  const companions = await callTool(
    "find_journey_companions",
    {
      workspace_id: "ws_mcp_e2e",
      profile_id: profileId,
      origin_code: "NDLS",
      destination_code: "JP",
      travel_date: "2026-12-15",
      train_number: "12015",
    },
    14
  );
  assert.equal(companions.success, true);
  assert.ok(companions.companions_count >= 1);
  assert.equal(companions.companions[0].match_classification, "CONFIRMED_SAME_TRAIN_DATE");

  // 6. request_solo_connection
  const reqConn = await callTool(
    "request_solo_connection",
    {
      workspace_id: "ws_mcp_e2e",
      requester_profile_id: profileId,
      recipient_profile_id: peerId,
      intro_message: "Looking forward to exploring Jaipur forts!",
    },
    15
  );
  assert.equal(reqConn.success, true);
  assert.equal(reqConn.connection.status, "PENDING");

  // 7. respond_solo_connection
  const respConn = await callTool(
    "respond_solo_connection",
    {
      workspace_id: "ws_mcp_e2e",
      connection_id: reqConn.connection.id,
      acting_profile_id: peerId,
      decision: "ACCEPTED",
      demo_synthetic_peer_ack: true,
    },
    16
  );
  assert.equal(respConn.success, true);
  assert.equal(respConn.connection.status, "ACCEPTED");

  // 8. list_travel_circles
  const circles = await callTool(
    "list_travel_circles",
    { workspace_id: "ws_mcp_e2e", destination: "Jaipur" },
    17
  );
  assert.equal(circles.success, true);
  assert.ok(circles.circles_count >= 1);
  const circleId = circles.circles[0].id;

  // 9. join_travel_circle
  const joined = await callTool(
    "join_travel_circle",
    { workspace_id: "ws_mcp_e2e", circle_id: circleId, profile_id: profileId },
    18
  );
  assert.equal(joined.success, true);
  assert.equal(joined.circle.member_count, 1);

  // 10. leave_travel_circle
  const left = await callTool(
    "leave_travel_circle",
    { workspace_id: "ws_mcp_e2e", circle_id: circleId, profile_id: profileId },
    19
  );
  assert.equal(left.success, true);
  assert.equal(left.circle.member_count, 0);

  // 11. get_my_connections
  const myConns = await callTool(
    "get_my_connections",
    { workspace_id: "ws_mcp_e2e", profile_id: profileId },
    20
  );
  assert.equal(myConns.success, true);
  assert.equal(myConns.connections_count, 1);

  // 12. solo_safety_action
  const safety = await callTool(
    "solo_safety_action",
    {
      workspace_id: "ws_mcp_e2e",
      profile_id: profileId,
      action_type: "CHECK_IN",
      station_or_city: "Jaipur Junction",
      checkin_status: "ARRIVED_SAFELY",
      note_or_details: "Arrived at Jaipur station safely.",
    },
    21
  );
  assert.equal(safety.success, true);
  assert.equal(safety.is_simulated, true);

  // 13. withdraw_solo_consent
  const withdrawn = await callTool(
    "withdraw_solo_consent",
    {
      workspace_id: "ws_mcp_e2e",
      profile_id: profileId,
      reason: "Completed demo session",
    },
    22
  );
  assert.equal(withdrawn.success, true);
  assert.equal(withdrawn.expired_connections_count, 1);
});
