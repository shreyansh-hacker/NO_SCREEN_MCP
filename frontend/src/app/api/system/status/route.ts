import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    system: "RailPilot AI",
    status: "OPERATIONAL",
    environment: process.env.NODE_ENV || "production",
    mcp_protocol_version: "2.x",
    demo_mode: process.env.DEMO_MODE !== "false",
    booking_mode: "mock",
    rail_data_mode: "live",
    timestamp: new Date().toISOString(),
  });
}
