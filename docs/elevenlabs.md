# ElevenLabs Agents — 연동 노트 (검증됨)

> `npm run agents:smoke`로 **라이브 검증 완료**: buyer 에이전트 생성 → text-only WS → 텍스트 왕복 + client tool 콜.
> 웹 리서치(2026-07-18) + 실측 기반. SDK: `@elevenlabs/elevenlabs-js@2.x` (서버), 세션은 raw `ws`.

## 패키지 (중요)
- **`@elevenlabs/elevenlabs-js`** — 서버 REST 프로비저닝(에이전트/툴 CRUD). `new ElevenLabsClient({ apiKey })` (또는 `ELEVENLABS_API_KEY` 자동 로드).
- **`ws`** — Node에서 대화 세션 WebSocket. (`@elevenlabs/client`는 브라우저 전용 — 헤드리스 불가, 프론트엔드에서만.)
- 인증: REST는 `xi-api-key` 헤더. WS 핸드셰이크도 `headers: { "xi-api-key": KEY }`로 통과(실측).

## 에이전트 생성 (config 네스팅 주의)
```ts
client.conversationalAi.agents.create({
  name, tags,
  conversationConfig: {
    agent: {
      firstMessage: "...",           // agent 바로 아래
      language: "en",                // agent 바로 아래
      prompt: {
        prompt: "<system prompt>",   // ⚠️ prompt.prompt (prompt 안의 prompt)
        llm: undefined,              // 첫 스모크는 생략(플랫폼 기본). id는 자주 바뀜.
        toolIds: ["<tool_id>"],      // 커스텀 툴 부착
      },
    },
    conversation: { textOnly: true }, // ⚠️ 생성 시 심을 것 (런타임 override는 whitelist 안 하면 무시됨)
    tts: { voiceId, modelId: "eleven_flash_v2" }, // text-only면 무시 가능
  },
}) // → { agentId }
```
- **#1 실패(422)**: system prompt는 `conversationConfig.agent.prompt.prompt`. snake_case(REST)와 camelCase(SDK) 섞지 말 것.
- client tool 파라미터는 **네이티브 배열** 형식(webhook 툴만 JSON-Schema). 각 속성에 `description` 필수.

## 커스텀 툴 (client tool = 우리 코드가 실행)
```ts
const tool = await client.conversationalAi.tools.create({
  toolConfig: { type: "client", name: "log_quote", description: "...",
    expectsResponse: true, responseTimeoutSecs: 10,
    parameters: [{ id, type, valueType: "llm_prompt", required, description }] },
}); // → { id }  → agent prompt.toolIds에 부착
```
- 4종: **client**(WS로 우리에게 전달), **webhook/server**(EL 백엔드가 우리 HTTP 호출, text-only도 됨), **system**(transfer_to_agent 등), **MCP**.

## 세션 WebSocket 프로토콜 (text-only)
```
wss://api.elevenlabs.io/v1/convai/conversation?agent_id=<id>
open → send conversation_initiation_client_data
     → recv conversation_initiation_metadata (conversation_id)
     → send { type:"user_message", text }
     → recv { type:"agent_response", agent_response_event:{ agent_response } }
     → recv agent_response_complete
```
- **ping/pong 필수**: 서버가 `{type:"ping",ping_event:{event_id}}` → 즉시 `{type:"pong",event_id}` 안 하면 소켓 끊김.
- **프레임 네스팅 불균일**: client→server는 flat(`{type:"user_message",text}`), server→client는 `<type>_event`로 래핑 — **단 `client_tool_call`은 suffix 없음**, 스트리밍은 `text_response_part`.
- **client tool 왕복**:
  ```
  recv { type:"client_tool_call", client_tool_call:{ tool_name, tool_call_id, parameters, expects_response } }
  send { type:"client_tool_result", tool_call_id:<동일>, result:<STRING; 객체는 JSON.stringify>, is_error:false }
  ```
  `expects_response===false`면 응답하지 말 것(fire-and-forget). 부착했는데 안 다루면 ~20s 후 에러.

## buyer↔seller 릴레이 (네이티브 없음 — 직접 브리지)
- 두 개의 독립 text-only WS 세션을 열고, 한쪽 `agent_response` → 다른 쪽 `user_message`로 직접 파이프.
- **무한 루프 방지**: max-turn 카운터 + 종료 조건(accept/walk). 한 턴 full response(또는 stop part)까지 기다렸다가 forward.
- 두 세션 = 동시 2+ → 무료 티어 concurrency 확인 필요.
- 판단은 우리 `nextMove`가, seller floor는 seller 엔진이. 에이전트는 표현만.

## 리스크 / 확인 필요
- text_only 무료 티어 과금(오디오는 안 들지만 LLM 사용량은 카운트). Agents 기능이 무료 워크스페이스에 열려있는지(스모크로 create 성공 → 열려있음 확인).
- LLM id는 자주 바뀜 → 생략(기본) 또는 live 문서 확인 후 pin.
- 문서 URL 리네이밍 중(conversational-ai → eleven-agents). SDK의 `.d.ts`가 필드 네스팅의 최종 진실.
