import { NextResponse } from "next/server";
import { getSession } from "@/store";
import { runOneLiveCall } from "@/agents";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300; // 라이브 통화는 오래 걸릴 수 있음

/**
 * 라이브 통화를 SSE로 스트리밍한다. 각 턴이 생기는 대로 `data: {type:"turn",...}` 이벤트를
 * 흘려보내고(실시간 전사), 끝나면 `type:"done"`(판매자/결과), 실패 시 `type:"error"`.
 */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const s = getSession(params.id);
  if (!s) return NextResponse.json({ error: "Session not found" }, { status: 404 });
  if (s.status !== "confirmed") {
    return NextResponse.json({ error: "Confirm the spec before calling." }, { status: 409 });
  }
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) {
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

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const send = (obj: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`));
        } catch {
          closed = true; // 클라이언트가 끊음
        }
      };
      try {
        const result = await runOneLiveCall(params.id, apiKey, {
          personaKey: persona,
          onTurn: (t) => send({ type: "turn", role: t.role, text: t.text }),
        });
        send({
          type: "done",
          sellerLabel: result.sellerLabel,
          outcome: result.outcome,
          turns: result.turns,
        });
      } catch (e) {
        send({ type: "error", error: e instanceof Error ? e.message : String(e) });
      } finally {
        closed = true;
        try {
          controller.close();
        } catch {
          /* 이미 닫힘 */
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no", // 프록시 버퍼링 방지 (실시간 flush)
    },
  });
}
