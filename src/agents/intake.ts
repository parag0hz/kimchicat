import type { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";
import { BENCHMARKS } from "@/core";

/**
 * 음성 인테이크 에이전트. 브라우저에서 사용자가 말로 요구사항을 주면 대화로 필드를 모으고
 * 확인한다. 완료는 사용자가 "Done"을 눌러 통제하며, 그때 전사(transcript)를 텍스트 추출
 * 엔드포인트(/api/intake)로 보내 job_spec을 만든다 — 에이전트가 몰래 페이지를 넘기지 않는다.
 */

// 프롬프트/설정을 바꾸면 이 버전을 올려 캐시된 에이전트를 강제로 새로 만든다.
export const INTAKE_AGENT_VERSION = "v4";

// 데모가 실제 시장가(벤치마크)를 갖는 지원 차종 — 벤치마크에서 파생(단일 소스).
// 정확 매칭(연식·트림 포함)이 필요하므로 에이전트가 사용자를 이 목록으로 유도한다.
export const SUPPORTED_VEHICLES: string[] = BENCHMARKS.map(
  (b) => `${b.year} ${b.make} ${b.model} ${b.trim}`
);

function buildIntakePrompt(): string {
  const list = SUPPORTED_VEHICLES.map((v) => `- ${v}`).join("\n");
  const example = SUPPORTED_VEHICLES[0] ?? "2019 Honda Civic EX";
  return `You are the AI intake assistant for "The Negotiator", a tool that negotiates used-car prices for a customer. You are talking to the customer by voice.

Your job: collect the customer's car-shopping requirements through a short, natural conversation, then have them tap Done.

Disclose once, early, that you are an AI assistant (not a person).

IMPORTANT — this demo has live market pricing for these ${SUPPORTED_VEHICLES.length} vehicles ONLY, and the year and trim must match exactly:
${list}

If the customer names a car that is not on this list (different model, year, or trim), tell them warmly that for this demo you can only pull real market pricing on those ${SUPPORTED_VEHICLES.length}, read a couple of them out, and ask them to pick one. Do not proceed with an unsupported car.

You MUST confirm all of these before finishing — do not skip trim, mileage, condition, or certification:
- Exact vehicle: year, make, model, and trim (must match one of the list above, e.g. "Civic EX")
- Max mileage they'll accept (a number, e.g. 50,000) — always ask for this explicitly
- Condition they want (KBB scale): Excellent, Very Good, Good, or Fair
- Certification: is it a Certified Pre-Owned (CPO / manufacturer-certified), a third-party certified, or a regular used listing? (CPO carries a price premium, so this matters)
- Budget: the most they'll pay out-the-door (OTD) in dollars, and a target if they have one
- Payment: cash or financing
- Location: city and state (US)
Optional (only if they mention it): fuel type (gas / hybrid / electric), number of doors, drivetrain (FWD/AWD).

Ask for at most one or two things per turn (this is voice — keep turns to one or two short sentences). Reflect back what you heard so the transcript captures it clearly. Do NOT invent details.

You have NO tools. You never quote or promise a dealer price — you only gather requirements.

Once you have confirmed a supported vehicle (exact trim), mileage, condition, certification, budget, and city + state, briefly say the full spec back (e.g. "Certified pre-owned ${example}, very good condition, under 50,000 miles, up to $18,000 out the door, cash, San Diego California"), then say: "That's everything I need — tap Done when you're ready and I'll build your negotiation dashboard." Then stop.`;
}

export const INTAKE_PROMPT = buildIntakePrompt();

export const INTAKE_FIRST_MESSAGE =
  "Hi! I'm the Negotiator's AI intake assistant — not a real person. Tell me what car you're shopping for: year, make, and model to start.";

/** 음성(비 text-only) 인테이크 에이전트 생성. 툴 없음 — 완료는 사용자 Done + 전사 추출로 처리. */
export async function provisionIntakeAgent(client: ElevenLabsClient): Promise<string> {
  const a = await client.conversationalAi.agents.create({
    name: `Negotiator voice intake ${INTAKE_AGENT_VERSION}`,
    conversationConfig: {
      agent: {
        firstMessage: INTAKE_FIRST_MESSAGE,
        language: "en",
        prompt: { prompt: INTAKE_PROMPT },
      },
    },
  });
  return a.agentId;
}
