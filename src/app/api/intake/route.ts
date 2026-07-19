import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { computeAnchor, lookupBenchmark, BENCHMARKS } from "@/core";
import { EXTRACT_SYSTEM, parseFields, extractedToJobSpec } from "@/intake";
import { createSession } from "@/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  let body: { text?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Failed to parse request body" }, { status: 400 });
  }
  const text = typeof body.text === "string" ? body.text.trim() : "";
  if (!text) {
    return NextResponse.json({ error: "`text` is required." }, { status: 400 });
  }
  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json(
      { error: "ANTHROPIC_API_KEY is not configured on the server." },
      { status: 500 }
    );
  }

  try {
    const client = new Anthropic(); // ANTHROPIC_API_KEY 자동 로드 (서버 사이드)
    const res = await client.messages.create({
      model: "claude-opus-4-8",
      max_tokens: 512,
      system: EXTRACT_SYSTEM,
      messages: [{ role: "user", content: text.slice(0, 8000) }],
    });
    const block = res.content.find((b) => b.type === "text") as
      | { text: string }
      | undefined;

    const fields = parseFields(block?.text ?? "");
    const { spec, missing } = extractedToJobSpec(
      fields,
      "js_" + Date.now().toString(36)
    );

    const entry =
      spec.vehicle.make && spec.vehicle.model
        ? lookupBenchmark(
            BENCHMARKS,
            spec.vehicle.make,
            spec.vehicle.model,
            spec.vehicle.year,
            spec.vehicle.trim
          )
        : undefined;
    const anchor = entry ? computeAnchor(spec, BENCHMARKS) : null;

    // 가격 산정 가능하고 필수 필드가 완비되면 draft 세션 생성 → 컨펌 게이트로 이어짐
    const sessionId =
      anchor && missing.length === 0 ? createSession(spec, anchor).id : null;

    // 데모 지원 차종(벤치마크에서 파생) — 미지원 차를 말했을 때 클라이언트가 안내에 사용
    const supported = BENCHMARKS.map((b) => `${b.year} ${b.make} ${b.model} ${b.trim}`);
    const v = spec.vehicle;
    // 관측성: 전사 길이 / 추출 결과 / 실패 원인을 서버 로그로 남긴다
    console.info(
      `[intake] len=${text.length} → ${v.year} ${v.make} ${v.model} '${v.trim}' ` +
        `mi=${v.mileage_max} otd=${spec.budget.max_otd} | missing=[${missing.join(",")}] ` +
        `priceable=${!!anchor} session=${sessionId ?? "-"}`
    );

    return NextResponse.json({
      fields,
      spec,
      missing,
      anchor,
      priceable: !!anchor,
      sessionId,
      supported,
      model: res.model,
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ error: `Extraction failed: ${msg}` }, { status: 500 });
  }
}
