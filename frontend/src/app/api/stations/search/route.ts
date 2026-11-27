import { NextRequest, NextResponse } from "next/server";
import { searchStations } from "@/lib/providers/railway";

export async function GET(req: NextRequest) {
  try {
    const q = req.nextUrl.searchParams.get("q") || "";
    const results = await searchStations(q);
    return NextResponse.json({ success: true, results });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, results: [], error: err?.message || "Station search failed" },
      { status: 500 }
    );
  }
}
