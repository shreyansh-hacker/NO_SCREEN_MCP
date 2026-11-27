import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    ready: true,
    service: "RailPilot AI",
    runtime: "Next.js Node.js",
    timestamp: new Date().toISOString(),
  });
}
