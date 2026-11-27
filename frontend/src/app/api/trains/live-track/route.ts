import { NextRequest, NextResponse } from "next/server";
import { getTrainLiveTelemetry } from "@/lib/providers/railway";

export async function GET(req: NextRequest) {
  try {
    const train = req.nextUrl.searchParams.get("train") || "";
    const date = req.nextUrl.searchParams.get("date") || undefined;

    if (!train) {
      return NextResponse.json({ success: false, error: "train query parameter is required" }, { status: 400 });
    }

    const telemetry = await getTrainLiveTelemetry(train, date);
    if (!telemetry) {
      return NextResponse.json({ success: false, error: "Unable to load live telemetry" }, { status: 404 });
    }

    return NextResponse.json({ success: true, telemetry });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Live telemetry error" },
      { status: 500 }
    );
  }
}
