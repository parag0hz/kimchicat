import { NextResponse } from "next/server";
import { computeAnchor, lookupBenchmark, BENCHMARKS } from "@/core";
import { parseFields, extractedToJobSpec } from "@/intake";
import { createSession } from "@/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * 음성 인테이크 전용: submit_spec 클라이언트 툴이 넘긴 구조화 필드로 세션을 생성한다.
 * 추출은 이미 음성 에이전트가 했으므로 Claude 호출 없이 정규화(parseFields)만 재사용.
 */
export async function POST(req: Request) {
  let body: { fields?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Failed to parse request body" }, { status: 400 });
  }
  const raw = body.fields;
  if (!raw || typeof raw !== "object") {
    return NextResponse.json({ error: "`fields` object is required." }, { status: 400 });
  }

  // parseFields는 "$18k"·"52k" 같은 값도 관대하게 강제 변환한다. 문자열화해서 재사용.
  const fields = parseFields(JSON.stringify(raw));
  const { spec, missing } = extractedToJobSpec(fields, "js_" + Date.now().toString(36));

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

  if (!anchor) {
    return NextResponse.json(
      {
        error:
          "No market benchmark for that vehicle (demo covers 5 models). Try a 2019 Honda Civic EX.",
        missing,
        priceable: false,
      },
      { status: 422 }
    );
  }
  if (missing.length > 0) {
    return NextResponse.json(
      { error: `Still missing: ${missing.join(", ")}.`, missing, priceable: true },
      { status: 422 }
    );
  }

  const sessionId = createSession(spec, anchor).id;
  return NextResponse.json({ sessionId, spec, anchor, missing, priceable: true });
}
