import type { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";

/**
 * 음성 인테이크 에이전트. 브라우저에서 사용자가 말로 요구사항을 주면 대화로 필드를 모으고,
 * 충분해지면 submit_spec 클라이언트 툴을 호출한다(구현은 브라우저 측 VoiceIntake).
 */

export const INTAKE_PROMPT = `You are the AI intake assistant for "The Negotiator", a tool that negotiates used-car prices for a customer. You are talking to the customer by voice.

Your ONLY job: collect the customer's car-shopping requirements, then call the submit_spec tool.

Disclose once, early, that you are an AI assistant (not a person).

Collect, conversationally and briefly (this is voice — keep every turn to one or two short sentences):
- Vehicle: year, make, model, and trim if they know it
- Max mileage they'll accept
- Budget: the most they'll pay out-the-door (OTD), and a target price if they have one
- Payment: cash or financing
- Location: city and state (US)

Ask for at most one or two things per turn. Briefly reflect back what you heard. Do NOT invent details — if they don't specify something, leave it out.

As soon as you have at least make, model, year, a budget (max OTD), and a city+state, call submit_spec with everything you have collected (omit fields you don't know). After the tool returns success, tell them you've saved it and they'll see their negotiation dashboard. Do not keep talking after that.

Never quote or promise a specific dealer price yourself — you only gather requirements.`;

export const INTAKE_FIRST_MESSAGE =
  "Hi! I'm the Negotiator's AI intake assistant — not a real person. Tell me what car you're shopping for: year, make, and model to start.";

/** submit_spec 클라이언트 툴 정의 (각 파라미터 description 필수 — 없으면 create 422) */
export function intakeClientTools(): unknown[] {
  const P = (description: string) => ({ type: "string", description });
  return [
    {
      type: "client",
      name: "submit_spec",
      description:
        "Save the customer's collected car-shopping requirements and open their negotiation dashboard. Call once you have at least make, model, year, budget (max OTD), and city + state.",
      expectsResponse: true,
      responseTimeoutSecs: 15,
      parameters: {
        type: "object",
        properties: {
          year: P("model year, e.g. 2019"),
          make: P("manufacturer, e.g. Honda"),
          model: P("model, e.g. Civic"),
          trim: P("trim level if known, e.g. EX"),
          mileage_max: P("maximum acceptable mileage in miles, e.g. 50000"),
          max_otd: P("maximum out-the-door budget in USD, e.g. 18000"),
          target_otd: P("target out-the-door price in USD if the customer gave one"),
          payment: P("'cash' or 'finance'"),
          city: P("US city, e.g. San Diego"),
          state: P("US state code or name, e.g. CA"),
        },
        required: [],
      },
    },
  ];
}

/** 음성(비 text-only) 인테이크 에이전트 생성. submit_spec 클라이언트 툴 부착. */
export async function provisionIntakeAgent(client: ElevenLabsClient): Promise<string> {
  const a = await client.conversationalAi.agents.create({
    name: "Negotiator voice intake",
    conversationConfig: {
      agent: {
        firstMessage: INTAKE_FIRST_MESSAGE,
        language: "en",
        prompt: { prompt: INTAKE_PROMPT, tools: intakeClientTools() as never },
      },
    },
  });
  return a.agentId;
}
