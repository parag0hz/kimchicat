import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";
import { getSession } from "@/store";
import {
  provisionBuyer,
  provisionSeller,
  deleteAgents,
  runRelay,
  type RelayResult,
  type RelayTurn,
} from "./relay";
import { buildSellerPersonas } from "./prompts";

/**
 * 앱에서 호출하는 단일 라이브 통화: 확정 job_spec+anchor에서 buyer/seller 프롬프트를
 * 생성해 프로비저닝하고 릴레이 한 통화를 돌린 뒤 정리. 견적은 세션에 로깅됨(runRelay 내부 MCP).
 */
export async function runOneLiveCall(
  sessionId: string,
  apiKey: string,
  opts: {
    personaKey?: string;
    maxTurns?: number;
    onTurn?: (turn: RelayTurn) => void;
  } = {}
): Promise<RelayResult> {
  const session = getSession(sessionId);
  if (!session) throw new Error("Session not found");

  const client = new ElevenLabsClient({ apiKey });
  const personas = buildSellerPersonas(session.spec, session.anchor);
  const persona = personas.find((p) => p.key === opts.personaKey) ?? personas[0]!;

  const buyerId = await provisionBuyer(client, session.spec);
  const sellerId = await provisionSeller(client, persona);
  try {
    return await runRelay({
      buyerAgentId: buyerId,
      sellerAgentId: sellerId,
      sessionId,
      apiKey,
      sellerLabel: persona.name,
      maxTurns: opts.maxTurns ?? 14,
      onTurn: opts.onTurn,
    });
  } finally {
    await deleteAgents(client, [buyerId, sellerId]);
  }
}
