import { NextResponse } from "next/server";
import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// 역할별로 확실히 구별되는 보이스 (계정 premade). buyer=Sarah(여·차분), seller=Roger(남·세일즈).
const VOICE: Record<"buyer" | "seller", string> = {
  buyer: "EXAVITQu4vr4xnSDxMaL", // Sarah — Mature, Reassuring, Confident
  seller: "CwhRBWXzGAHq8TQ4Fs17", // Roger — Laid-Back, Casual, Resonant
};

export async function POST(req: Request) {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "ELEVENLABS_API_KEY is not set" }, { status: 500 });
  }

  let text = "";
  let role: "buyer" | "seller" = "buyer";
  try {
    const b = (await req.json()) as { text?: unknown; role?: unknown };
    if (typeof b.text === "string") text = b.text.slice(0, 800);
    if (b.role === "seller" || b.role === "buyer") role = b.role;
  } catch {
    /* validated below */
  }
  if (!text.trim()) {
    return NextResponse.json({ error: "`text` is required." }, { status: 400 });
  }

  try {
    const client = new ElevenLabsClient({ apiKey });
    const audio = await client.textToSpeech.convert(VOICE[role], {
      text,
      modelId: "eleven_turbo_v2_5",
      outputFormat: "mp3_44100_128",
    });

    // SDK는 web ReadableStream(또는 Node Readable)을 준다 — 둘 다 버퍼로 수집
    const chunks: Uint8Array[] = [];
    const maybeReader = audio as unknown as { getReader?: () => ReadableStreamDefaultReader<Uint8Array> };
    if (typeof maybeReader.getReader === "function") {
      const reader = maybeReader.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) chunks.push(value);
      }
    } else {
      for await (const c of audio as unknown as AsyncIterable<Uint8Array>) chunks.push(c);
    }

    return new Response(Buffer.concat(chunks), {
      headers: { "content-type": "audio/mpeg", "cache-control": "no-store" },
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : String(e) },
      { status: 500 }
    );
  }
}
