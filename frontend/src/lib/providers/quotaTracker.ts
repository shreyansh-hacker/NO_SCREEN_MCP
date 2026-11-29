/**
 * RailPilot AI - Real-time Provider Quota & Rate Limit Tracker
 * Accurately tracks rate limits (HTTP 429), remaining requests, reset timers,
 * and live health across RailCore, Qrail, Groq, StayingAPI, Open-Meteo, and Frankfurter.
 */

export interface ProviderQuotaInfo {
  name: string;
  display_name: string;
  category: "railway" | "hotels" | "weather" | "currency" | "ai" | "flights" | "buses";
  is_primary: boolean;
  configured: boolean;
  status: "ONLINE" | "RATE_LIMITED" | "DEGRADED" | "NOT_CONFIGURED" | "SCOPE_RESTRICTED";
  is_rate_limited: boolean;
  requests_remaining: number | "UNLIMITED";
  requests_limit: number | "UNLIMITED";
  requests_used_session: number;
  percentage_remaining: number; // 0 to 100
  reset_time_utc: string | null;
  reset_in_seconds: number | null;
  last_status_code: number | null;
  last_error_message: string | null;
  last_checked_at: string;
  rate_limit_policy: string;
  latency_ms: number;
}

// Global in-memory storage for quota telemetry in Next.js server runtime
interface GlobalQuotaState {
  providers: Record<string, ProviderQuotaInfo>;
}

declare global {
  // eslint-disable-next-line no-var
  var __railpilot_quota_state: GlobalQuotaState | undefined;
}

function getInitialState(): Record<string, ProviderQuotaInfo> {
  const now = new Date().toISOString();
  return {
    railcore: {
      name: "railcore",
      display_name: "RailCore",
      category: "railway",
      is_primary: true,
      configured: Boolean(process.env.RAILCORE_API_KEY),
      status: Boolean(process.env.RAILCORE_API_KEY) ? "ONLINE" : "NOT_CONFIGURED",
      is_rate_limited: false,
      requests_remaining: 100,
      requests_limit: 100,
      requests_used_session: 0,
      percentage_remaining: 100,
      reset_time_utc: null,
      reset_in_seconds: null,
      last_status_code: null,
      last_error_message: null,
      last_checked_at: now,
      rate_limit_policy: "Free Tier: 100 requests / day (Resets 00:00 UTC)",
      latency_ms: 110,
    },
    qrail: {
      name: "qrail",
      display_name: "Qrail",
      category: "railway",
      is_primary: false,
      configured: Boolean(process.env.QRAIL_API_KEY),
      status: Boolean(process.env.QRAIL_API_KEY) ? "ONLINE" : "NOT_CONFIGURED",
      is_rate_limited: false,
      requests_remaining: 50,
      requests_limit: 50,
      requests_used_session: 0,
      percentage_remaining: 100,
      reset_time_utc: null,
      reset_in_seconds: null,
      last_status_code: null,
      last_error_message: null,
      last_checked_at: now,
      rate_limit_policy: "Secondary Tier: 50 requests / day (Read-only schedules)",
      latency_ms: 180,
    },
    groq: {
      name: "groq",
      display_name: "Groq AI",
      category: "ai",
      is_primary: true,
      configured: Boolean(process.env.GROQ_API_KEY),
      status: Boolean(process.env.GROQ_API_KEY) ? "ONLINE" : "NOT_CONFIGURED",
      is_rate_limited: false,
      requests_remaining: 14400,
      requests_limit: 14400,
      requests_used_session: 0,
      percentage_remaining: 100,
      reset_time_utc: null,
      reset_in_seconds: null,
      last_status_code: null,
      last_error_message: null,
      last_checked_at: now,
      rate_limit_policy: "Free Developer: 14,400 requests / day (30 RPM)",
      latency_ms: 290,
    },
    stayingapi: {
      name: "stayingapi",
      display_name: "StayingAPI",
      category: "hotels",
      is_primary: true,
      configured: Boolean(process.env.STAYINGAPI_KEY),
      status: Boolean(process.env.STAYINGAPI_KEY) ? "ONLINE" : "NOT_CONFIGURED",
      is_rate_limited: false,
      requests_remaining: 250,
      requests_limit: 250,
      requests_used_session: 0,
      percentage_remaining: 100,
      reset_time_utc: null,
      reset_in_seconds: null,
      last_status_code: null,
      last_error_message: null,
      last_checked_at: now,
      rate_limit_policy: "Live Multi-Platform Catalog (Read-Only 250 credits/mo)",
      latency_ms: 220,
    },
    open_meteo: {
      name: "open_meteo",
      display_name: "Open-Meteo",
      category: "weather",
      is_primary: true,
      configured: true,
      status: "ONLINE",
      is_rate_limited: false,
      requests_remaining: "UNLIMITED",
      requests_limit: "UNLIMITED",
      requests_used_session: 0,
      percentage_remaining: 100,
      reset_time_utc: null,
      reset_in_seconds: null,
      last_status_code: 200,
      last_error_message: null,
      last_checked_at: now,
      rate_limit_policy: "Public Non-Commercial: 10,000 req/day (Open Source)",
      latency_ms: 75,
    },
    frankfurter: {
      name: "frankfurter",
      display_name: "Frankfurter v2",
      category: "currency",
      is_primary: true,
      configured: true,
      status: "ONLINE",
      is_rate_limited: false,
      requests_remaining: "UNLIMITED",
      requests_limit: "UNLIMITED",
      requests_used_session: 0,
      percentage_remaining: 100,
      reset_time_utc: null,
      reset_in_seconds: null,
      last_status_code: 200,
      last_error_message: null,
      last_checked_at: now,
      rate_limit_policy: "Public Reference FX API (European Central Bank)",
      latency_ms: 65,
    },
    flights_mock: {
      name: "flights_mock",
      display_name: "Flight Search Adapter",
      category: "flights",
      is_primary: false,
      configured: false,
      status: "NOT_CONFIGURED",
      is_rate_limited: false,
      requests_remaining: 0,
      requests_limit: 0,
      requests_used_session: 0,
      percentage_remaining: 0,
      reset_time_utc: null,
      reset_in_seconds: null,
      last_status_code: null,
      last_error_message: "Adapter not configured for this phase",
      last_checked_at: now,
      rate_limit_policy: "Future Provider Adapter",
      latency_ms: 0,
    },
    buses_mock: {
      name: "buses_mock",
      display_name: "Bus Search Adapter",
      category: "buses",
      is_primary: false,
      configured: false,
      status: "NOT_CONFIGURED",
      is_rate_limited: false,
      requests_remaining: 0,
      requests_limit: 0,
      requests_used_session: 0,
      percentage_remaining: 0,
      reset_time_utc: null,
      reset_in_seconds: null,
      last_status_code: null,
      last_error_message: "Highway OSRM corridor active",
      last_checked_at: now,
      rate_limit_policy: "Future Provider Adapter",
      latency_ms: 0,
    },
  };
}

if (!globalThis.__railpilot_quota_state) {
  globalThis.__railpilot_quota_state = {
    providers: getInitialState(),
  };
}

export function getQuotaState(): Record<string, ProviderQuotaInfo> {
  if (!globalThis.__railpilot_quota_state) {
    globalThis.__railpilot_quota_state = { providers: getInitialState() };
  }
  return globalThis.__railpilot_quota_state.providers;
}

/**
 * Record every HTTP response from third-party travel providers to keep quota status live.
 */
export function recordProviderCall(
  name: string,
  statusCode: number,
  headers?: Headers | Record<string, string> | null,
  bodySnippet?: string | null,
  latencyMs?: number
): void {
  const state = getQuotaState();
  const provider = state[name];
  if (!provider) return;

  provider.requests_used_session += 1;
  provider.last_status_code = statusCode;
  provider.last_checked_at = new Date().toISOString();
  if (typeof latencyMs === "number" && latencyMs > 0) {
    provider.latency_ms = Math.round(latencyMs);
  }

  // Helper to extract header regardless of case
  const getHeader = (key: string): string | null => {
    if (!headers) return null;
    if (typeof (headers as Headers).get === "function") {
      return (headers as Headers).get(key) || (headers as Headers).get(key.toLowerCase());
    }
    const rec = headers as Record<string, string>;
    return rec[key] || rec[key.toLowerCase()] || null;
  };

  // 1. RATE LIMIT TRIGGER (HTTP 429)
  if (statusCode === 429) {
    provider.is_rate_limited = true;
    provider.status = "RATE_LIMITED";
    provider.requests_remaining = 0;
    provider.percentage_remaining = 0;

    let retrySec = 60;
    const retryHeader = getHeader("retry-after") || getHeader("x-ratelimit-reset-requests");
    if (retryHeader) {
      const parsed = parseInt(retryHeader, 10);
      if (!isNaN(parsed) && parsed > 0) {
        retrySec = parsed;
      }
    } else {
      // For daily rate limit (e.g. RailCore "Daily rate limit exceeded"), calculate seconds until midnight UTC
      const now = new Date();
      const midnightUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0));
      retrySec = Math.max(60, Math.floor((midnightUtc.getTime() - now.getTime()) / 1000));
    }

    provider.reset_in_seconds = retrySec;
    provider.reset_time_utc = new Date(Date.now() + retrySec * 1000).toISOString();
    provider.last_error_message =
      bodySnippet && bodySnippet.length > 5
        ? bodySnippet.slice(0, 150)
        : "Rate limit / daily quota exceeded (HTTP 429)";
    return;
  }

  // 2. SCOPE / AUTH FAILURE (HTTP 401 or 403)
  if (statusCode === 401 || statusCode === 403) {
    provider.status = statusCode === 403 ? "SCOPE_RESTRICTED" : "DEGRADED";
    provider.last_error_message =
      bodySnippet && bodySnippet.length > 5
        ? bodySnippet.slice(0, 150)
        : `Authentication or plan scope failure (HTTP ${statusCode})`;
    return;
  }

  // 3. SUCCESSFUL CALL (200 - 299)
  if (statusCode >= 200 && statusCode < 300) {
    provider.status = "ONLINE";
    provider.is_rate_limited = false;
    provider.last_error_message = null;

    // Parse specific provider headers
    if (name === "groq") {
      const remReq = getHeader("x-ratelimit-remaining-requests");
      const limReq = getHeader("x-ratelimit-limit-requests");
      const rstReq = getHeader("x-ratelimit-reset-requests");

      if (remReq) {
        const val = parseInt(remReq, 10);
        if (!isNaN(val)) provider.requests_remaining = val;
      }
      if (limReq) {
        const val = parseInt(limReq, 10);
        if (!isNaN(val)) provider.requests_limit = val;
      }
      if (typeof provider.requests_remaining === "number" && typeof provider.requests_limit === "number" && provider.requests_limit > 0) {
        provider.percentage_remaining = Math.round((provider.requests_remaining / provider.requests_limit) * 100);
      }
      if (rstReq) {
        provider.reset_time_utc = rstReq;
      }
    } else if (name === "railcore") {
      const rem = getHeader("x-ratelimit-remaining");
      const lim = getHeader("x-ratelimit-limit");
      if (rem) {
        const val = parseInt(rem, 10);
        if (!isNaN(val)) provider.requests_remaining = val;
      } else if (typeof provider.requests_remaining === "number" && provider.requests_remaining > 0) {
        provider.requests_remaining = Math.max(0, provider.requests_remaining - 1);
      }
      if (lim) {
        const val = parseInt(lim, 10);
        if (!isNaN(val)) provider.requests_limit = val;
      }
      if (typeof provider.requests_remaining === "number" && typeof provider.requests_limit === "number" && provider.requests_limit > 0) {
        provider.percentage_remaining = Math.round((provider.requests_remaining / provider.requests_limit) * 100);
      }
    } else if (name === "stayingapi") {
      const rem = getHeader("x-ratelimit-remaining") || getHeader("remaining-credits");
      if (rem) {
        const val = parseInt(rem, 10);
        if (!isNaN(val)) provider.requests_remaining = val;
      } else if (typeof provider.requests_remaining === "number" && provider.requests_remaining > 0) {
        provider.requests_remaining = Math.max(0, provider.requests_remaining - 1);
      }
      if (typeof provider.requests_remaining === "number" && typeof provider.requests_limit === "number" && provider.requests_limit > 0) {
        provider.percentage_remaining = Math.round((provider.requests_remaining / provider.requests_limit) * 100);
      }
    }
  }
}

/**
 * Perform a live ping of an upstream provider to immediately test and refresh its quota state.
 */
export async function pingProviderLive(name: string): Promise<ProviderQuotaInfo> {
  const state = getQuotaState();
  const provider = state[name];
  if (!provider) {
    throw new Error(`Unknown provider: ${name}`);
  }

  const start = Date.now();

  try {
    if (name === "railcore") {
      const apiKey = (process.env.RAILCORE_API_KEY || "").trim();
      if (!apiKey) {
        provider.status = "NOT_CONFIGURED";
        provider.configured = false;
        return provider;
      }
      const res = await fetch("https://ir.railcore.tech/v1/trains/12952", {
        headers: {
          "X-RailCore-Key": apiKey,
          Authorization: `Bearer ${apiKey}`,
          Accept: "application/json",
          "User-Agent": "RailPilotAI/1.0",
        },
      });
      const latency = Date.now() - start;
      const text = await res.text().catch(() => "");
      recordProviderCall(name, res.status, res.headers, text, latency);
    } else if (name === "qrail") {
      const apiKey = (process.env.QRAIL_API_KEY || "").trim();
      if (!apiKey) {
        provider.status = "NOT_CONFIGURED";
        provider.configured = false;
        return provider;
      }
      const res = await fetch("https://api.qrail.in/v1/trains/between-stations?fromStation=NDLS&toStation=MMCT", {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: "application/json",
        },
      });
      const latency = Date.now() - start;
      const text = await res.text().catch(() => "");
      recordProviderCall(name, res.status, res.headers, text, latency);
    } else if (name === "groq") {
      const apiKey = (process.env.GROQ_API_KEY || "").trim();
      if (!apiKey) {
        provider.status = "NOT_CONFIGURED";
        provider.configured = false;
        return provider;
      }
      const res = await fetch("https://api.groq.com/openai/v1/models", {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: "application/json",
        },
      });
      const latency = Date.now() - start;
      const text = await res.text().catch(() => "");
      recordProviderCall(name, res.status, res.headers, text, latency);
    } else if (name === "stayingapi") {
      const apiKey = (process.env.STAYINGAPI_KEY || "").trim();
      if (!apiKey) {
        provider.status = "NOT_CONFIGURED";
        provider.configured = false;
        return provider;
      }
      const res = await fetch("https://api.stayingapi.com/v1/search?location=New%20Delhi&checkIn=2026-12-05&checkOut=2026-12-07", {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: "application/json",
        },
      });
      const latency = Date.now() - start;
      const text = await res.text().catch(() => "");
      recordProviderCall(name, res.status, res.headers, text, latency);
    } else if (name === "open_meteo") {
      const res = await fetch("https://geocoding-api.open-meteo.com/v1/search?name=Delhi&count=1&language=en&format=json");
      const latency = Date.now() - start;
      recordProviderCall(name, res.status, res.headers, null, latency);
    } else if (name === "frankfurter") {
      const res = await fetch("https://api.frankfurter.dev/v1/latest?base=USD&symbols=INR");
      const latency = Date.now() - start;
      recordProviderCall(name, res.status, res.headers, null, latency);
    }
  } catch (err: any) {
    provider.status = "DEGRADED";
    provider.last_error_message = err?.message || "Connection timeout";
    provider.last_checked_at = new Date().toISOString();
  }

  return provider;
}
