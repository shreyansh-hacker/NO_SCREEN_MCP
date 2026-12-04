/**
 * SoloConnect — Isolated Configuration
 * Reads server-only environment variables safely without throwing on import.
 */

export interface SoloConnectConfig {
  enabled: boolean;
  demoMode: boolean;
  supabaseUrl: string;
  supabaseServiceRoleKey: string;
  requestTimeoutMs: number;
  defaultWorkspaceId: string;
  isConfigured: boolean;
  configSource: "soloconnect_env" | "shared_supabase_env" | "unconfigured";
}

function parseBool(value: string | undefined, defaultValue: boolean): boolean {
  if (value === undefined || value.trim() === "") return defaultValue;
  return ["true", "1", "yes", "on"].includes(value.trim().toLowerCase());
}

export function isSoloConnectEnabled(): boolean {
  return process.env.SOLOCONNECT_ENABLED === "true";
}

export function getSoloConnectConfig(): SoloConnectConfig {
  const soloUrl = (process.env.SOLOCONNECT_SUPABASE_URL || "").trim();
  const soloKey = (process.env.SOLOCONNECT_SUPABASE_SERVICE_ROLE_KEY || "").trim();

  // Only fall back to shared Supabase credentials if BOTH solo-specific vars are empty
  // and shared server-side credentials are explicitly provided.
  const sharedUrl = (process.env.SUPABASE_URL || "").trim();
  const sharedKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();

  const useSolo = Boolean(soloUrl && soloKey);
  const useShared = !useSolo && Boolean(sharedUrl && sharedKey);

  const supabaseUrl = useSolo ? soloUrl : useShared ? sharedUrl : "";
  const supabaseServiceRoleKey = useSolo ? soloKey : useShared ? sharedKey : "";

  const parsedTimeout = Number(process.env.SOLOCONNECT_DB_TIMEOUT_MS || "8000");
  const requestTimeoutMs =
    Number.isFinite(parsedTimeout) && parsedTimeout >= 1000 && parsedTimeout <= 30000
      ? parsedTimeout
      : 8000;

  return {
    enabled: isSoloConnectEnabled(),
    demoMode: parseBool(process.env.SOLOCONNECT_DEMO_MODE, true),
    supabaseUrl,
    supabaseServiceRoleKey,
    requestTimeoutMs,
    defaultWorkspaceId: "demo_public",
    isConfigured: Boolean(supabaseUrl && supabaseServiceRoleKey),
    configSource: useSolo
      ? "soloconnect_env"
      : useShared
      ? "shared_supabase_env"
      : "unconfigured",
  };
}
