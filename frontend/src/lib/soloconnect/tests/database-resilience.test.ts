import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { resetSoloConnectClientForTests } from "../database/client";
import { createSoloConnectHandlers } from "../mcp/handlers";
import { registerSoloConnectTools, SOLOCONNECT_TOOL_NAMES } from "../mcp/registerTools";
import { isSoloConnectEnabled } from "../config";

function parseToolJson(res: { content: Array<{ type: "text"; text: string }> }) {
  return JSON.parse(res.content[0].text);
}

test("Missing database credentials return clean SOLOCONNECT_CONFIG_ERROR without crashing", async () => {
  const prevFlag = process.env.SOLOCONNECT_ENABLED;
  const prevSoloUrl = process.env.SOLOCONNECT_SUPABASE_URL;
  const prevSoloKey = process.env.SOLOCONNECT_SUPABASE_SERVICE_ROLE_KEY;
  const prevSharedUrl = process.env.SUPABASE_URL;
  const prevSharedKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  try {
    process.env.SOLOCONNECT_ENABLED = "true";
    delete process.env.SOLOCONNECT_SUPABASE_URL;
    delete process.env.SOLOCONNECT_SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    resetSoloConnectClientForTests();

    const handlers = createSoloConnectHandlers();
    const res = parseToolJson(await handlers.list_travel_circles({ workspace_id: "demo_public" }));
    assert.equal(res.success, false);
    assert.equal(res.error_code, "SOLOCONNECT_CONFIG_ERROR");
  } finally {
    process.env.SOLOCONNECT_ENABLED = prevFlag;
    process.env.SOLOCONNECT_SUPABASE_URL = prevSoloUrl;
    process.env.SOLOCONNECT_SUPABASE_SERVICE_ROLE_KEY = prevSoloKey;
    process.env.SUPABASE_URL = prevSharedUrl;
    process.env.SUPABASE_SERVICE_ROLE_KEY = prevSharedKey;
    resetSoloConnectClientForTests();
  }
});

test("Database timeout returns clean SOLOCONNECT_DB_TIMEOUT without crashing", async () => {
  const prevFlag = process.env.SOLOCONNECT_ENABLED;
  const prevUrl = process.env.SOLOCONNECT_SUPABASE_URL;
  const prevKey = process.env.SOLOCONNECT_SUPABASE_SERVICE_ROLE_KEY;
  const prevTimeout = process.env.SOLOCONNECT_DB_TIMEOUT_MS;

  const hangingServer = http.createServer((_req, res) => {
    // Intentionally delay longer than timeout
    setTimeout(() => {
      if (!res.writableEnded) {
        res.writeHead(200);
        res.end("[]");
      }
    }, 3000);
  });

  await new Promise<void>((resolve) => hangingServer.listen(0, "127.0.0.1", () => resolve()));
  const addr = hangingServer.address() as { port: number };

  try {
    process.env.SOLOCONNECT_ENABLED = "true";
    process.env.SOLOCONNECT_SUPABASE_URL = `http://127.0.0.1:${addr.port}`;
    process.env.SOLOCONNECT_SUPABASE_SERVICE_ROLE_KEY = "test_service_role_key_placeholder";
    process.env.SOLOCONNECT_DB_TIMEOUT_MS = "1000";
    resetSoloConnectClientForTests();

    const handlers = createSoloConnectHandlers();
    const res = parseToolJson(await handlers.list_travel_circles({ workspace_id: "demo_public" }));
    assert.equal(res.success, false);
    assert.equal(res.error_code, "SOLOCONNECT_DB_TIMEOUT");
  } finally {
    process.env.SOLOCONNECT_ENABLED = prevFlag;
    process.env.SOLOCONNECT_SUPABASE_URL = prevUrl;
    process.env.SOLOCONNECT_SUPABASE_SERVICE_ROLE_KEY = prevKey;
    process.env.SOLOCONNECT_DB_TIMEOUT_MS = prevTimeout;
    resetSoloConnectClientForTests();
    hangingServer.closeAllConnections?.();
    await new Promise<void>((resolve) => hangingServer.close(() => resolve()));
  }
});

test("Unreachable database endpoint returns clean SOLOCONNECT_DB_UNAVAILABLE without crashing", async () => {
  const prevFlag = process.env.SOLOCONNECT_ENABLED;
  const prevUrl = process.env.SOLOCONNECT_SUPABASE_URL;
  const prevKey = process.env.SOLOCONNECT_SUPABASE_SERVICE_ROLE_KEY;

  try {
    process.env.SOLOCONNECT_ENABLED = "true";
    process.env.SOLOCONNECT_SUPABASE_URL = "http://127.0.0.1:59999";
    process.env.SOLOCONNECT_SUPABASE_SERVICE_ROLE_KEY = "test_service_role_key_placeholder";
    resetSoloConnectClientForTests();

    const handlers = createSoloConnectHandlers();
    const res = parseToolJson(await handlers.list_travel_circles({ workspace_id: "demo_public" }));
    assert.equal(res.success, false);
    assert.equal(res.error_code, "SOLOCONNECT_DB_UNAVAILABLE");
  } finally {
    process.env.SOLOCONNECT_ENABLED = prevFlag;
    process.env.SOLOCONNECT_SUPABASE_URL = prevUrl;
    process.env.SOLOCONNECT_SUPABASE_SERVICE_ROLE_KEY = prevKey;
    resetSoloConnectClientForTests();
  }
});

test("Feature flag SOLOCONNECT_ENABLED gates handlers and tool registration", async () => {
  const prevFlag = process.env.SOLOCONNECT_ENABLED;
  try {
    process.env.SOLOCONNECT_ENABLED = "false";
    assert.equal(isSoloConnectEnabled(), false);

    const handlers = createSoloConnectHandlers();
    const disabledRes = parseToolJson(await handlers.list_travel_circles({ workspace_id: "demo_public" }));
    assert.equal(disabledRes.success, false);
    assert.equal(disabledRes.error_code, "SOLOCONNECT_DISABLED");

    // Verify registerSoloConnectTools registers all 13 tools without initializing DB
    process.env.SOLOCONNECT_ENABLED = "true";
    assert.equal(isSoloConnectEnabled(), true);
    const server = new McpServer({ name: "TestServer", version: "1.0.0" });
    registerSoloConnectTools(server);
    assert.equal(SOLOCONNECT_TOOL_NAMES.length, 13);
  } finally {
    process.env.SOLOCONNECT_ENABLED = prevFlag;
  }
});
