import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";
import {
  provisionBuyer,
  provisionSeller,
  deleteAgents,
  runRelay,
  type RelayResult,
  type RelayTurn,
} from "./relay";
import { SELLER_PERSONAS } from "./prompts";

/**
 * 앱에서 호출하는 단일 라이브 통화: buyer + 한 seller 페르소나를 프로비저닝하고
 * 릴레이 한 통화를 돌린 뒤 정리한다. 견적은 세션에 로깅됨(runRelay 내부 MCP).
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
  const client = new ElevenLabsClient({ apiKey });
  const persona =
    SELLER_PERSONAS.find((p) => p.key === opts.personaKey) ?? SELLER_PERSONAS[0]!;

  const buyerId = await provisionBuyer(client);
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
