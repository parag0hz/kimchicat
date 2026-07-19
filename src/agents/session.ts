import WebSocket from "ws";

/**
 * ElevenLabs Agents text-only 대화 세션 헬퍼 (raw ws).
 * 스모크에서 검증한 프로토콜을 재사용 가능하게 모듈화.
 */

export interface ToolCall {
  toolName: string;
  toolCallId: string;
  parameters: Record<string, unknown>;
  expectsResponse: boolean;
}

export interface ConversationHandlers {
  onReady?: (conversationId: string) => void;
  onAgentText?: (text: string) => void;
  onToolCall?: (call: ToolCall) => void;
  onError?: (message: string) => void;
  onClose?: () => void;
}

export interface Conversation {
  sendUser(text: string): void;
  /** 컨텍스트만 주입 (턴 소비 없음 — nextMove 힌트용) */
  sendContextual(text: string): void;
  sendToolResult(toolCallId: string, result: string, isError?: boolean): void;
  close(): void;
}

const CONVAI_URL = "wss://api.elevenlabs.io/v1/convai/conversation";

export function openConversation(
  agentId: string,
  apiKey: string,
  handlers: ConversationHandlers
): Conversation {
  const ws = new WebSocket(`${CONVAI_URL}?agent_id=${agentId}`, {
    headers: { "xi-api-key": apiKey },
  });

  ws.on("open", () => {
    ws.send(
      JSON.stringify({
        type: "conversation_initiation_client_data",
        conversation_config_override: { conversation: { text_only: true } },
      })
    );
  });

  ws.on("message", (raw: WebSocket.RawData) => {
    let m: Record<string, unknown>;
    try {
      m = JSON.parse(raw.toString());
    } catch {
      return;
    }
    switch (m.type) {
      case "conversation_initiation_metadata": {
        const ev = m.conversation_initiation_metadata_event as
          | { conversation_id?: string }
          | undefined;
        handlers.onReady?.(ev?.conversation_id ?? "");
        break;
      }
      case "ping": {
        const ev = m.ping_event as { event_id: number } | undefined;
        ws.send(JSON.stringify({ type: "pong", event_id: ev?.event_id ?? 0 }));
        break;
      }
      case "agent_response": {
        const ev = m.agent_response_event as { agent_response?: string } | undefined;
        handlers.onAgentText?.(ev?.agent_response ?? "");
        break;
      }
      case "client_tool_call": {
        const c = m.client_tool_call as {
          tool_name: string;
          tool_call_id: string;
          parameters?: Record<string, unknown>;
          expects_response?: boolean;
        };
        handlers.onToolCall?.({
          toolName: c.tool_name,
          toolCallId: c.tool_call_id,
          parameters: c.parameters ?? {},
          expectsResponse: c.expects_response ?? false,
        });
        break;
      }
      case "client_error":
      case "error": {
        const msg = (m.error as string) ?? JSON.stringify(m);
        handlers.onError?.(String(msg));
        break;
      }
      default:
        break;
    }
  });

  ws.on("error", (e) => handlers.onError?.(e instanceof Error ? e.message : String(e)));
  ws.on("close", () => handlers.onClose?.());

  return {
    sendUser: (text) => safeSend(ws, { type: "user_message", text }),
    sendContextual: (text) => safeSend(ws, { type: "contextual_update", text }),
    sendToolResult: (toolCallId, result, isError = false) =>
      safeSend(ws, { type: "client_tool_result", tool_call_id: toolCallId, result, is_error: isError }),
    close: () => {
      try {
        ws.close();
      } catch {
        /* noop */
      }
    },
  };
}

function safeSend(ws: WebSocket, obj: unknown): void {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(obj));
}
