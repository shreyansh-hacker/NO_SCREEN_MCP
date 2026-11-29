import { NextRequest, NextResponse } from "next/server";
import { getQuotaState, pingProviderLive, ProviderQuotaInfo } from "@/lib/providers/quotaTracker";

export async function GET(req: NextRequest) {
  const shouldPing = req.nextUrl.searchParams.get("ping") === "true";
  const targetProvider = req.nextUrl.searchParams.get("provider");

  if (shouldPing) {
    if (targetProvider) {
      await pingProviderLive(targetProvider).catch(() => null);
    } else {
      // Ping real configured providers concurrently with timeout protection
      const pingPromises = ["railcore", "qrail", "groq", "stayingapi", "open_meteo", "frankfurter"].map((p) =>
        pingProviderLive(p).catch(() => null)
      );
      await Promise.allSettled(pingPromises);
    }
  }

  const quotaMap = getQuotaState();
  const providerList: ProviderQuotaInfo[] = Object.values(quotaMap);

  const rateLimitedProviders = providerList.filter((p) => p.is_rate_limited || p.status === "RATE_LIMITED");
  const hasRateLimited = rateLimitedProviders.length > 0;

  let criticalAlert: string | null = null;
  if (hasRateLimited) {
    const names = rateLimitedProviders.map((p) => p.display_name).join(", ");
    criticalAlert = `CRITICAL: Rate limit / daily quota reached for ${names}. Requests remaining: 0. Auto-failover and fallback caches are actively engaged.`;
  }

  return NextResponse.json({
    success: true,
    has_rate_limited: hasRateLimited,
    rate_limited_count: rateLimitedProviders.length,
    critical_alert: criticalAlert,
    providers: providerList,
    primary_railway: "railcore",
    secondary_railway: "qrail",
    timestamp: new Date().toISOString(),
  });
}
