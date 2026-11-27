import { NextRequest, NextResponse } from "next/server";
import { processUserChat } from "@/lib/providers/groq";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { message, history } = body;

    if (!message || typeof message !== "string") {
      return NextResponse.json({ error: "Message is required" }, { status: 400 });
    }

    const response = await processUserChat(message, history || []);
    return NextResponse.json(response);
  } catch (err: any) {
    console.error("API /api/chat error:", err);
    return NextResponse.json(
      {
        message: "Unable to process travel query. Please check connection and try again.",
        tool_events: [],
        error: err?.message,
      },
      { status: 500 }
    );
  }
}
