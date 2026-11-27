import { NextRequest, NextResponse } from "next/server";
import { buildMultiModalPlans } from "@/lib/providers/planner";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { origin, destination, date } = body;

    if (!origin || !destination) {
      return NextResponse.json(
        { success: false, error: "origin and destination are required" },
        { status: 400 }
      );
    }

    const planResult = await buildMultiModalPlans(String(origin), String(destination), date);
    return NextResponse.json({ success: true, ...planResult });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to compute multi-modal route plans" },
      { status: 500 }
    );
  }
}
