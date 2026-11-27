import { NextResponse } from "next/server";

export async function GET() {
  const checks: Record<string, { status: string; latency_ms?: number }> = {};

  // 1. Check Groq
  const groqKey = process.env.GROQ_API_KEY;
  if (!groqKey) {
    checks.groq = { status: "NOT_CONFIGURED" };
  } else {
    try {
      const start = Date.now();
      const res = await fetch("https://api.groq.com/openai/v1/models", {
        headers: { Authorization: `Bearer ${groqKey}` },
      });
      checks.groq = {
        status: res.ok ? "CONNECTED" : "AUTHENTICATION_FAILED",
        latency_ms: Date.now() - start,
      };
    } catch {
      checks.groq = { status: "PROVIDER_UNAVAILABLE" };
    }
  }

  // 2. Check RailCore
  const railcoreKey = process.env.RAILCORE_API_KEY;
  if (!railcoreKey) {
    checks.railcore = { status: "NOT_CONFIGURED" };
  } else {
    try {
      const start = Date.now();
      const res = await fetch("https://ir.railcore.tech/v1/trains/12952", {
        headers: {
          "X-RailCore-Key": railcoreKey,
          Authorization: `Bearer ${railcoreKey}`,
        },
      });
      checks.railcore = {
        status: res.ok ? "CONNECTED" : "DEGRADED",
        latency_ms: Date.now() - start,
      };
    } catch {
      checks.railcore = { status: "PROVIDER_UNAVAILABLE" };
    }
  }

  // 3. Check StayingAPI
  const stayingKey = process.env.STAYINGAPI_KEY;
  if (!stayingKey) {
    checks.stayingapi = { status: "NOT_CONFIGURED" };
  } else {
    try {
      const start = Date.now();
      const res = await fetch("https://api.stayingapi.com/v1/health", {
        headers: { Authorization: `Bearer ${stayingKey}` },
      });
      checks.stayingapi = {
        status: res.ok ? "CONNECTED" : "DEGRADED",
        latency_ms: Date.now() - start,
      };
    } catch {
      checks.stayingapi = { status: "PROVIDER_UNAVAILABLE" };
    }
  }

  // 4. Check Open-Meteo
  try {
    const start = Date.now();
    const res = await fetch("https://api.open-meteo.com/v1/forecast?latitude=28.61&longitude=77.20&current=temperature_2m");
    checks.open_meteo = {
      status: res.ok ? "CONNECTED" : "DEGRADED",
      latency_ms: Date.now() - start,
    };
  } catch {
    checks.open_meteo = { status: "PROVIDER_UNAVAILABLE" };
  }

  // 5. Check Frankfurter
  try {
    const start = Date.now();
    const res = await fetch("https://api.frankfurter.dev/v2/currencies");
    checks.frankfurter = {
      status: res.ok ? "CONNECTED" : "DEGRADED",
      latency_ms: Date.now() - start,
    };
  } catch {
    checks.frankfurter = { status: "PROVIDER_UNAVAILABLE" };
  }

  const allHealthy = Object.values(checks).every((c) => c.status === "CONNECTED" || c.status === "DEGRADED");

  return NextResponse.json(
    {
      status: allHealthy ? "healthy" : "degraded",
      timestamp: new Date().toISOString(),
      service: "RailPilot AI",
      version: "1.2.0",
      checks,
    },
    { status: allHealthy ? 200 : 503 }
  );
}
