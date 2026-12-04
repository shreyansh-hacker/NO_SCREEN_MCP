/**
 * SoloConnect — Lazy, Server-Only Supabase Client
 * Never throws at import time and never exposes privileged credentials.
 */

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSoloConnectConfig } from "../config";
import { SoloConnectError } from "../types";

let cachedClient: SupabaseClient | null = null;
let cachedSignature = "";

function createTimeoutFetch(timeoutMs: number): typeof fetch {
  return async (input, init) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    const existingSignal = init?.signal;
    if (existingSignal) {
      if (existingSignal.aborted) {
        controller.abort();
      } else {
        existingSignal.addEventListener("abort", () => controller.abort(), { once: true });
      }
    }

    try {
      return await fetch(input, {
        ...init,
        signal: controller.signal,
      });
    } catch (err: unknown) {
      if (controller.signal.aborted || (err instanceof Error && err.name === "AbortError")) {
        return new Response(
          JSON.stringify({
            message: `SoloConnect database request timeout after ${timeoutMs}ms.`,
            code: "57014",
          }),
          {
            status: 504,
            headers: { "Content-Type": "application/json" },
          }
        );
      }
      return new Response(
        JSON.stringify({
          message: "SoloConnect database endpoint is unreachable or unavailable.",
          code: "08006",
        }),
        {
          status: 503,
          headers: { "Content-Type": "application/json" },
        }
      );
    } finally {
      clearTimeout(timer);
    }
  };
}

export function getSoloConnectSupabaseClient(): SupabaseClient {
  if (typeof window !== "undefined") {
    throw new SoloConnectError(
      "SOLOCONNECT_CONFIG_ERROR",
      "SoloConnect Supabase client is strictly server-only."
    );
  }

  const config = getSoloConnectConfig();
  if (!config.isConfigured) {
    throw new SoloConnectError(
      "SOLOCONNECT_CONFIG_ERROR",
      "SoloConnect database credentials are missing. Configure SOLOCONNECT_SUPABASE_URL and SOLOCONNECT_SUPABASE_SERVICE_ROLE_KEY on the server."
    );
  }

  if (!config.supabaseUrl.startsWith("https://") && !config.supabaseUrl.startsWith("http://")) {
    throw new SoloConnectError(
      "SOLOCONNECT_CONFIG_ERROR",
      "Invalid SoloConnect Supabase URL configuration."
    );
  }

  const signature = `${config.supabaseUrl}::${config.requestTimeoutMs}::${config.supabaseServiceRoleKey.length}`;
  if (cachedClient && cachedSignature === signature) {
    return cachedClient;
  }

  cachedClient = createClient(config.supabaseUrl, config.supabaseServiceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      fetch: createTimeoutFetch(config.requestTimeoutMs),
    },
  });
  cachedSignature = signature;

  return cachedClient;
}

export function resetSoloConnectClientForTests(): void {
  cachedClient = null;
  cachedSignature = "";
}
