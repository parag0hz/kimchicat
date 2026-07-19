import { NextResponse } from "next/server";
import { getSession } from "@/store";
import { runOneLiveCall } from "@/agents";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300; // 라이브 통화는 오래 걸릴 수 있음

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const s = getSession(params.id);
  if (!s) return NextResponse.json({ error: "Session not found" }, { status: 404 });
  if (s.status !== "confirmed") {
    return NextResponse.json({ error: "Confirm the spec before calling." }, { status: 409 });
  }
  if (!process.env.ELEVENLABS_API_KEY) {
    return NextResponse.json(
      { error: "ELEVENLABS_API_KEY is not configured on the server." },
      { status: 500 }
    );
  }

  let persona = "firm";
  try {
    const body = (await req.json()) as { persona?: unknown };
    if (typeof body.persona === "string") persona = body.persona;
  } catch {
    /* default */
  }

  try {
    const result = await runOneLiveCall(params.id, process.env.ELEVENLABS_API_KEY, {
      personaKey: persona,
    });
    return NextResponse.json({
      sellerLabel: result.sellerLabel,
      outcome: result.outcome,
      turns: result.turns,
      transcript: result.transcript,
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : String(e) },
      { status: 500 }
    );
  }
}
