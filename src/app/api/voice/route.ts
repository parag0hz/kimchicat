import { NextResponse } from "next/server";
import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";
import { provisionIntakeAgent } from "@/agents";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// 인테이크 에이전트는 정적이므로 한 번만 생성하고 프로세스 전역에 캐시해 재사용한다.
// (프롬프트/툴 스키마를 바꾸면 dev 서버를 재시작해 캐시를 비운다.)
const g = globalThis as unknown as { __intakeAgentId?: string; __intakeAgentP?: Promise<string> };

async function getIntakeAgentId(client: ElevenLabsClient): Promise<string> {
  if (g.__intakeAgentId) return g.__intakeAgentId;
  if (!g.__intakeAgentP) {
    g.__intakeAgentP = provisionIntakeAgent(client).then((id) => {
      g.__intakeAgentId = id;
      return id;
    });
  }
  return g.__intakeAgentP;
}

export async function POST() {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "ELEVENLABS_API_KEY is not configured on the server." },
      { status: 500 }
    );
  }
  try {
    const client = new ElevenLabsClient({ apiKey });
    const agentId = await getIntakeAgentId(client);
    const { signedUrl } = await client.conversationalAi.conversations.getSignedUrl({ agentId });
    return NextResponse.json({ signedUrl, agentId });
  } catch (e) {
    // 캐시가 깨진 경우 다음 요청에서 재생성되도록 초기화
    g.__intakeAgentId = undefined;
    g.__intakeAgentP = undefined;
    return NextResponse.json(
      { error: e instanceof Error ? e.message : String(e) },
      { status: 500 }
    );
  }
}
