/**
 * .env 키 실호출 검증 (키 값은 출력하지 않음).
 *   node --env-file=.env --import tsx scripts/keycheck.ts
 */
import Anthropic from "@anthropic-ai/sdk";
import { searchDealers, SAN_DIEGO } from "../src/calllist/index";

const mask = (v?: string): string => (v ? `설정됨 (길이 ${v.length})` : "❌ 없음");

const anthKey = process.env.ANTHROPIC_API_KEY;
const googleKey = process.env.GOOGLE_MAPS_API_KEY;
const elevenKey = process.env.ELEVENLABS_API_KEY;

console.log("\n=== .env 키 존재 여부 ===");
console.log("ANTHROPIC_API_KEY  :", mask(anthKey));
console.log("GOOGLE_MAPS_API_KEY:", mask(googleKey));
console.log("ELEVENLABS_API_KEY :", mask(elevenKey));
console.log("\n=== 실호출 검증 ===");

// 1) Anthropic (Claude)
if (anthKey) {
  try {
    const client = new Anthropic(); // ANTHROPIC_API_KEY 자동 로드
    const res = await client.messages.create({
      model: "claude-opus-4-8",
      max_tokens: 16,
      messages: [{ role: "user", content: "Reply with exactly: OK" }],
    });
    const text = res.content.find((b) => b.type === "text") as
      | { text: string }
      | undefined;
    console.log(
      `✅ Anthropic  — 모델 ${res.model}, 응답 "${text?.text?.trim() ?? ""}", 토큰 ${res.usage.input_tokens}→${res.usage.output_tokens}`
    );
  } catch (e: any) {
    console.log(`❌ Anthropic  — ${e?.status ?? ""} ${e?.name ?? ""}: ${e?.message ?? e}`);
  }
} else {
  console.log("⏭  Anthropic  — 키 없음, 스킵");
}

// 2) Google Places
if (googleKey) {
  try {
    const dealers = await searchDealers(
      { city: "San Diego, CA", locationBias: SAN_DIEGO, maxResults: 3 },
      { apiKey: googleKey }
    );
    console.log(
      `✅ Google Places — 딜러 ${dealers.length}곳 조회 (예: ${dealers[0]?.display_name ?? "-"})`
    );
  } catch (e: any) {
    console.log(`❌ Google Places — ${e?.message ?? e}`);
  }
} else {
  console.log("⏭  Google Places — 키 없음, 스킵");
}

// 3) ElevenLabs
if (elevenKey) {
  try {
    const r = await fetch("https://api.elevenlabs.io/v1/user", {
      headers: { "xi-api-key": elevenKey },
    });
    if (r.ok) {
      const j: any = await r.json();
      console.log(
        `✅ ElevenLabs — HTTP ${r.status} (tier: ${j?.subscription?.tier ?? "?"})`
      );
    } else {
      console.log(`❌ ElevenLabs — HTTP ${r.status} (키 무효/권한?)`);
    }
  } catch (e: any) {
    console.log(`❌ ElevenLabs — ${e?.message ?? e}`);
  }
} else {
  console.log("⏭  ElevenLabs — 키 없음, 스킵");
}

console.log();
