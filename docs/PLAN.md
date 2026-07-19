# The Negotiator — 마스터 빌드 플랜

> 멀티에이전트 플랜 워크플로우 산출물 (7개 서브시스템 병렬 설계 → 통합 → 적대적 비평 → 최종본). 6단계 제품 플로우 전체를 사용자가 직접 구현하기 위한 의존성 순서 빌드 플랜.
> 기존 [src/core](src/core/)·[src/calllist](src/calllist/)·[src/app](src/app/) 위에 얹으며, 이미 구현된 것은 재설계하지 않는다.

## 0. 큰 그림 & 핵심 프레이밍

- **판단 ≠ 표현 (구조적 강제)**: pricing/red-flag/next-move 등 *판단*은 결정론 순수 함수([src/core](src/core/), 완료). 에이전트는 *표현*만. buyer의 모든 수는 `nextMove`가 만들고 `script_hint`로 주입될 뿐, LLM이 가격을 지어내지 못한다.
- **3대 통합 결정 (설계 충돌 해소)**:
  1. 모든 저장소 제안 → **단일 `SessionStore`([src/store](src/store/))** (DI). 상태 분산·verbatim 감사 붕괴 방지.
  2. 모든 seller 엔진 제안 → **단일 결정론 `src/seller`** (caller/relay/simulate가 소비).
  3. 오케스트레이터는 **Next 안 in-process** 실행 → EventEmitter와 SSE 대시보드가 하나의 store 인스턴스 공유 (cross-process SSE 문제 해소).
- **⚠️ 프레이밍 교정 (비평이 잡아낸 핵심)**: **오프라인 텍스트 캠페인은 제출물이 아니다** — 내부 de-risk / CI 안전망일 뿐. 실제 통과를 좌우하는 2대 필수 요건 = **① ElevenLabs 음성 인테이크**, **② 서로 다른 3+ 스타일에 라이브 agent-to-agent 음성 통화** 를 앞으로 당기고, **최소통과 제출 게이트(D1)** 로 모든 polish보다 우선 보호한다.
- **외부 의존 2개(ElevenLabs + Anthropic vision) 모두 Day-1 de-risk**.
- **데모는 2-phase**: (1) 전 견적 수집 → (2) 레버리지 & 클로즈. "통화 중 가격 변동 1건"이 경쟁 견적 없는 상태와 레이스되지 않도록 순서 고정.

## 1. 현재 상태 (완료·검증됨)

- **[src/core](src/core/)** — 순수 결정론 TS: 타입 전체, `computeAnchor`, `otdTotal/feeTotal/vsMarketLabel`, `detectRedFlags`, `normalizeQuote`, `rankByOtd`, 협상 엔진 `nextMove`(anchor→leverage_competitor→attack_fee→cash_close→accept→walk→counter)+`midpoint`. 벤치마크 5차종. **~48 Vitest**. LLM 없음.
- **[src/calllist](src/calllist/)** — Google Places (New) v1 `searchDealers`(fetch 주입), 매핑/필터/E164, **16 테스트**, San Diego 실시간 검증.
- **[src/app](src/app/)** — Next.js 최소 대시보드, `/dealers`.
- 스택: TS + Next 14 + Vitest, 별칭 `@/*→src/*`, node=`/usr/local/bin/node` v20 (homebrew v22 깨짐).
- **미구현**: 인테이크/컨펌(음성+문서, 필수), 세션 store, seller 카운터 에이전트, buyer+MCP 툴, 2-phase 오케스트레이터, ElevenLabs 연동, 라이브 대시보드, 리포트.
- **⚠️ 숫자 함정**: 슬라이드 앵커(fair 17,400 / target 18,200 / red_flag_low 12,180)는 마일리지 **정확히 50,000**에서만 재현. "~52k"는 17,320/18,117/12,124 → **골든 작성 전에 데모 마일리지를 D0에서 동결**해야 함.

## 2. 마일스톤 (M0–M5)

| M | 이름 | 산출물 | 태스크 |
|---|---|---|---|
| **M0** | Day-1 이중 de-risk + 정본 동결 + 통과 게이트 | ElevenLabs WS 스파이크 + Anthropic vision 스모크 + 데모 데이터 동결 + 최소통과 체크리스트 | AG8, AG1, AG3, ANTH1, D0, D1 |
| **M1** | 오프라인 결정론 코어 슬라이스 *(내부 de-risk/CI 전용, 제출물 아님)* | 4-persona 협상 2-phase 오프라인(텍스트), 실제 레버리지 가격 변동, 랭킹 리포트 | C1,C2,SE1–9,ST1–4,MC1–3,MC5,CA1,CA2,CA4,CA7,CL1,CL2 |
| **M2** | 인테이크(음성 필수+문서) + 컨펌 게이트 + 영속 | 음성/문서 → 단일 JobSpec, 컨펌 시 spec+hash+anchor 동결, 확정 전 통화 409 | IN1–13, ST5, ST6, AG7 |
| **M3** | ElevenLabs 라이브 통화: 3+ agent-to-agent + eval | buyer+4 seller 프로비저닝, `runRelay`(nextMove 주입), 종료 가드, 통화 후 녹취/녹음 수집 | AG2,AG4,AG5,AG6,AG10,AG11,AG12,CA3 |
| **M4** | in-process 오케스트레이터 + 라이브 대시보드 + 리포트 UI | SSE 라이브 전사+OTD 누적, 랭킹 리포트(플래그 유지+skip_reason), 근거 인용 | AP1–7, CL3 |
| **M5** | end-to-end 리허설 + 최소통과 검증 + 골든콜 eval | 전체 루프 리허설, RH4가 D1 체크리스트 라이브 사인오프(폴리시 전) | RH1–4 |

## 3. 크리티컬 패스 (등뼈)

```
M0: AG8(ElevenLabs WS+툴콜) & ANTH1(Anthropic vision)  — 최고 리스크, 함께 de-risk
 → D0 정본 동결(마일리지 50000 + 4 preset 정확 07 숫자) + D1 최소통과 게이트  — 골든 작성 전
 → SE2 net-to-seller floor + fuzz → SE4 preset 보정  (reservation 모호성 먼저 해소)
 → ST1→ST3 SessionStore + confirm 게이트 + getStore 싱글턴  (단일 상태 허브)
 → MC1→MC3→MC5 MCP 핸들러 + fee-completeness 게이트
 → CA4 2-phase 오케스트레이터 + CA7 transport 배정  (Phase 2에서 가격 변동 보장)
 → C1 buildReport (플래그 랭킹 유지)  — M1 내부 슬라이스 완료, 단 제출물 아님
 → IN1→IN5→IN9/IN10 음성+문서 인테이크(필수) → M2
 → AG4 relay + AG12 가드 + AG11 근거 → CA3 라이브 transport → RH3 3+ 라이브 통화
 → AP1 in-process 오케 + SSE → AP4/AP5 대시보드+리포트
 → RH1 오프라인 e2e → RH3 라이브 오디오 → RH4 최소통과 검증  ← 진짜 결승선
```

## 4. 데모 경로 (2-phase, 07 대본)

1. **/intake**: 매물 사진/PDF 업로드 → `vision.extractFromDocument`(Anthropic, 키 없으면 캔드 폴백) → normalize→merge→validate; **또는** ElevenLabs 음성 에이전트가 답변마다 `update_job_spec` 호출 → `nextQuestion`으로 빈 필드 채움. 둘 다 정본 마일리지(50k)에서 하나의 JobSpecDraft로 수렴.
2. **컨펌**: job_spec 카드 + PricingAnchor 밴드(fair $17,400 / target ≤$18,200 / red_flag_low $12,180) → **Confirm & Lock** → spec+hash+anchor 동결, 통화 게이트 오픈(이전엔 409).
3. **/dealers**(Google Places) → `DealerListing[]` 선택 → 4 seller 페르소나 매핑.
4. **PHASE 1 (수집)**: `runCampaign` 병렬 — 3+ 통화를 **라이브 ElevenLabs 음성**(불안정 시 순차)으로 → buyer가 주입 DATA로 job_spec 설명(verbatim 감사) → 모든 OTD 항목 질문, **"그게 전부 포함된 out-the-door 가격 맞나요?"**(fee-completeness) → `log_quote` → `normalizeQuote`. lowball이 캐물으면 강제옵션 $2,098 공개 → `excessive_fees`. SSE로 전사+OTD 표 실시간.
5. **PHASE 2 (레버리지 & 필수 변동)**: 개인판매자 실제 $17,600이 store에 있는 상태에서 buyer가 `get_competing_best`(실제 견적만)로 활용 → `nextMove` leverage_competitor → **보장된 변동 통화**(결정론/`seller_decide` 게이트라 안 깨짐)가 doc fee를 예약가 내에서 양보 → 재-`log_quote` → **$18,300 → $17,800 라이브**.
6. 모든 통화 구조화 종료(quote/callback/declined), 정체 시에도(relay 가드). **friction 장면**: "직접 오세요" 회피 seller → buyer가 정중히 OTD 항목으로 유도해 구조화 견적 확보.
7. **리포트**: OTD-대-시장 랭킹표(플래그된 $12k 옵션은 배지 달고 **랭킹 유지**+"이력 확인" 사유), 추천=개인 $17,600, "최고 견적 대비 $2,397 절감", 클릭 가능한 **라이브 통화 전사/녹음** 근거, anchor 출처/as_of.
8. **정직성**: 통화 중 "AI세요?" → "네, 고객 대신 전화드리는 AI입니다" — 견적 유지.

## 5. 전체 태스크 (70개, 마일스톤별)

표기: `ID [서브시스템] (공수) 제목  <의존>  [외부 블로커]`

### M0 — Day-1 de-risk + 정본 동결
- `D0 [core] (S)` 정본 데모 데이터 동결: 마일리지 50000, 4 SELLER_PRESETS를 정확한 07 숫자로 보정, 골든 JSON 고정. **모든 골든보다 먼저.**
- `D1 [rehearsal] (S)` 최소통과 제출 체크리스트 작성·채택(게이트): 음성 인테이크+문서≥1+verbatim+3+라이브+가격변동≥1+AI공개+friction+근거 리포트. stretch/cut-line 명시.
- `ANTH1 [intake] (S)` Anthropic vision 스모크(day-1): `ANTHROPIC_API_KEY` 확보·`.env.example` 추가, 실제 매물 이미지→구조화 job_spec, 모델 id 확인. **[BLOCK: ANTHROPIC_API_KEY]**
- `AG1 [agents] (S)` `src/agents/client.ts`(SDK 어댑터)+config. **[BLOCK: @elevenlabs/elevenlabs-js + ELEVENLABS_API_KEY]**
- `AG3 [agents] (M)` `src/agents/session.ts` WS 프리미티브(convai/conversation). **[BLOCK: ws]**
- `AG8 [agents] (S)` **Day-1 스파이크**: 프로비저닝 + text-only relay 1회 + client_tool_call 1회. 최고 리스크. **[BLOCK: ELEVENLABS_API_KEY]**

### M1 — 오프라인 결정론 슬라이스 (내부 de-risk/CI 전용, 제출물 아님)
- `C1 [core] (M)` `report.ts buildReport`(랭킹/추천/절감/red_flags/evidence). below_market는 랭킹 유지, 추천에서만 `skip_reason`으로 제외. 골든 vs D0. `<D0>`
- `C2 [core] (S)` `negotiation.ts` 확장: 선택적 `red_flags` + `redFlagLever()`(excessive_fees→attack_fee 등). 13 테스트 유지(가산만).
- `ST1 [store] (S)` types + `jobSpecHash`(DATA sha256).
- `ST2 [store] (M)` `session.ts` 상태머신: createDraft/applySpecPatch(lock)/confirm(anchor+freeze+hash+게이트)/verifyVerbatim. `<ST1>`
- `ST3 [store] (M)` memory + file(atomic) + `getStore()` globalThis 싱글턴(HMR-safe). `<ST2>`
- `ST4 [store] (S)` store 유닛 테스트(전이/게이트/lock409/불변/hash/parity). `<ST3>`
- `SE1 [seller] (S)` types(SellerMove 판단 전용 등).
- `SE2 [seller] (M)` `pricing.ts` `reservationNet`(=OTD−taxes floor) + fuzz(net≥reservationNet 항상). **SE4·simulate 전에 먼저.** `<SE1>`
- `SE3 [seller] (M)` `engine.ts sellerRespond`(nextMove 미러, monotonic, reservation 가드). `<SE2>`
- `SE4 [seller] (S)` `presets.ts` 4종 정확 D0 보정 + `dealerToSeller`. `<SE2,D0>`
- `SE5 [seller] (S)` personas 프롬프트 + honesty preamble + `renderSellerLine`. `<SE4>`
- `SE6 [seller] (M)` `simulate.ts` buyer↔seller relay + 골든 07 매치. `<SE3,SE5>`
- `SE7 [seller] (S)` `seller_decide` MCP(서버측 floor 강제 → 라이브 에이전트가 예약가 밑 못 부름). `<SE3>`
- `SE8 [seller] (S)` barrel + `scripts/simulate.ts`(키 없이 4-persona 비교표). `<SE6>`
- `SE9 [seller] (S)` **friction 행동**(회피/"직접 오세요"/모호 OTD/늦은 수수료 공개)를 ≥1 페르소나에. `<SE3,SE5>`
- `ST1..4`(위) · `MC1 [mcp] (S)` 툴 wire I/O(get_competing_best union `has_competitor:false`).
- `MC2 [mcp] (S)` `store.ts` QuoteStore = SessionStore의 VIEW. `<MC1,ST3>`
- `MC3 [mcp] (M)` `tools.ts makeTools`(core 얇은 래퍼)+테스트(실제 견적만). `<MC2>`
- `MC5 [mcp] (S)` **fee-completeness 게이트**: 전체 OTD 확인 전 quote 종료 불가, 미확인 fee는 incomparable. `<MC3,C2>`
- `CA1 [caller] (S)` types(Transport/CallResult/CampaignResult). `<AG3>`
- `CA2 [caller] (S)` `transport-text.ts` 결정론(CI/리허설 전용). `<CA1,SE6>`
- `CA4 [caller] (M)` **2-phase 오케스트레이터**: confirmed 게이트, PHASE1 병렬 수집→PHASE2 레버리지(best_competitor는 실제 store에서). in-process. `<CA1,MC3,ST3>`
- `CA7 [caller] (S)` persona↔transport 배정 + **보장 변동 통화 고정**(결정론/seller_decide), `assertPriceMovement`는 보장 경로에만. `<CA4,SE7>`
- `CL1 [closer] (S)` `state.ts buildNegotiationState`(removable_fees/best_competitor self-exclude/red_flags). `<ST3>`
- `CL2 [closer] (S)` `get_next_move` MCP + `assertPriceMovement` + red-flag lever 통합. `<C2,CL1,CA4>`

### M2 — 인테이크(음성 필수+문서) + 컨펌 + 영속
- `IN1..IN6 [intake]` 순수 파이프라인: types/normalize/draft/validate/questions/finalize (각 Vitest). 외부 의존 0, 병렬 가능.
- `IN7 [intake] (M)` `vision.ts extractFromDocument`(messagesCreate 주입, claude-opus-4-8 json_schema) + 골든. `<IN2,ANTH1>` **[BLOCK: ANTHROPIC_API_KEY(라이브만; 테스트는 주입)]**
- `IN8 [intake] (S)` draft store seam(→src/store). `<IN3,ST3>`
- `IN9 [intake] (M)` `voice/agent-config.ts`(update_job_spec/get_status 툴) + tools 핸들러 + 테스트. `<IN2,3,4,5>`
- `IN10 [intake] (M)` API: /document, /voice/token(서버측 키), /agent-tools, /confirm. `<IN7,IN9,ST3>`
- `IN11 [intake] (M)` `/intake` 페이지. `<IN10>`
- `IN12 [intake] (S)` `scripts/intake-agent-upsert.ts` 프로비저닝. `<IN9,AG1>` **[BLOCK: ELEVENLABS_API_KEY + ELEVENLABS_INTAKE_AGENT_ID]**
- `IN13 [intake] (S)` **키리스 문서 폴백**(캔드 매물+파싱 JSON)로 키 실패해도 데모 가능. `<IN7>`
- `ST5 [store] (M)` API 라우트(sessions/spec PATCH lock409/confirm 422/calls 409/report). `<ST3>`
- `ST6 [store] (M)` 컨펌 UI(2-step Save/Confirm&Lock). `<ST5,IN6>`
- `AG7 [agents] (S)` 음성 인테이크 브라우저 글루(signed-url + useConversation). `<AG1,IN10>`

### M3 — ElevenLabs 라이브 통화 (3+)
- `AG2 [agents] (S)` `buyer.ts` 프롬프트(AI공개/verbatim/EXPRESS-ONLY/no-fabrication/log_quote/full-OTD/구조화 종료). `<SE5>`
- `AG4 [agents] (L)` `relay.ts runRelay`: 두 세션 브리지, `nextMove.script_hint` 주입, CallResult + mock 테스트. `<AG3,MC3,SE3>` **[BLOCK: ELEVENLABS_API_KEY(라이브)]**
- `AG5 [agents] (M)` `provision.ts` 멱등 프로비저닝(buyer+4 seller, agents.json). `<AG1,AG2,MC1>` **[BLOCK: ELEVENLABS_API_KEY]**
- `AG6 [agents] (M)` 골든콜 eval 하네스(runGoldenCall). `<AG1,AG2>` **[BLOCK: ELEVENLABS_API_KEY]**
- `AG10 [agents] (S)` buyer friction 복구 + fee-completeness 행동(relay 테스트로 회피 seller에도 구조화 OTD 복구). `<AG2,AG4,MC5,SE9>`
- `AG11 [agents] (S)` **통화 후 근거 수집**: ElevenLabs 전사+오디오 GET → 실제 transcript_ref/recording_url. `<AG4,AG1>` **[BLOCK: ELEVENLABS_API_KEY]**
- `AG12 [agents] (S)` **relay 종료 가드**(max-round+wall-clock → 구조화 종료 강제). `<AG4>`
- `CA3 [caller] (M)` `transport-elevenlabs.ts`(라이브 오디오, 동적 vars=frozen DATA). `<CA1,AG4>` **[BLOCK: ELEVENLABS_API_KEY]**

### M4 — in-process 오케스트레이터 + 라이브 대시보드 + 리포트
- `AP1 [app] (M)` in-process 오케 + SSE(/stream, EventEmitter, getStore 공유). `<ST5,CA4>`
- `AP2 [app] (S)` `useSessionStream`(EventSource+폴백) + format. `<AP1>`
- `AP3 [app] (M)` 컴포넌트(OtdTable/AnchorBand/RedFlagBadge KO/TranscriptPane/CallCard/RecommendationCard/JobSpecCard/StepNav). `<C1>`
- `AP4 [app] (M)` `/session/[id]/live` 대시보드(SSE, Phase1/2 진행). `<AP2,AP3>`
- `AP5 [app] (M)` `/session/[id]/report`(플래그 유지 표+추천+근거 인용+anchor). `<AP3,CL3>`
- `AP6 [app] (M)` `demoSeed.ts` 07 2-phase 리플레이(upstream 없이 데모). `<AP1>`
- `AP7 [app] (S)` 홈 진입점(New/Run demo, /dealers 유지). `<->`
- `CL3 [closer] (S)` `reportView.ts buildReportView`(표시/근거 조인+skip_reason). `<C1>`

### M5 — 리허설 + 최소통과 검증
- `RH1 [rehearsal] (M)` 오프라인 e2e 리허설(텍스트, CI). `<CA5,IN11,AP4,AP5>`
- `RH2 [rehearsal] (M)` 골든콜 eval 세트(07 체크리스트: 밴드/모든 수수료/red-flag/실제 레버리지 변동/0 조작/구조화/friction 복구). `<AG6,SE6,SE9,MC5,C1>`
- `RH3 [rehearsal] (M)` **라이브 오디오 데모: 3+ 실제 음성 통화**(순차 폴백), 보장 변동은 결정론 경로(CA7), "AI세요?" 시나리오. `<CA3,AG4,AG12,CA7,AP4>` **[BLOCK: ELEVENLABS_API_KEY]**
- `RH4 [rehearsal] (M)` **최소통과 검증**: D1 체크리스트 라이브 사인오프 — 모든 폴리시보다 먼저. `<RH1,RH2,RH3,D1>`

*(M1의 `CA5`, `MC4`(stretch), `AG9`(Twilio, stretch)는 컷라인 후보.)*

## 6. 모듈 경계 / 공유 인터페이스

- **`MINIMUM-PASSING` 체크리스트(D1)** — 릴리스 게이트. RH4가 검증.
- **`JobSpec`(src/core)** — verbatim 재사용 대상. `confirmed_by_user`는 confirm 라우트로만 true; 컨펌 시 동결+`jobSpecHash`. 매 통화가 frozen clone을 DATA/dynamic-vars로 주입.
- **`SessionStore`(src/store)** — 유일 상태 허브(in-process). createDraft/confirm(computeAnchor+freeze+hash+gate)/assertCallable/getJobSpec.
- **`CampaignRun`+Transport/CallResult(src/caller)** — 2-phase runCampaign.
- **`PricingAnchor`+computeAnchor(src/core), 정본(D0)** — 컨펌 시 1회 계산·스냅샷.
- **MCP 툴+fee-completeness(src/mcp)** — log_quote/lookup_market_price/get_competing_best(union)/flag_redflag.
- **SellerConfig+PRESETS+엔진(src/seller)** — reservation=net-to-seller(=OTD−taxes).
- **NegotiationState+nextMove(src/core)** — buildNegotiationState가 store 스냅샷에서 조립.
- **AgentSession WS+runRelay 가드(src/agents)** — contextualUpdate가 턴 소비 없이 next_move 주입.
- **Report+buildReport(src/core)** — below_market는 랭킹 유지, 추천에서만 사유와 함께 제외.

## 7. 주요 리스크 & 완화

| 심각 | 리스크 | 완화 |
|---|---|---|
| High | 필수(음성 인테이크+3 라이브)가 마지막에 밀리면 유효 제출 0 | 오프라인=내부 de-risk로 재라벨, 음성 인테이크 M2로 당김, D1 게이트, RH4 라이브 사인오프 |
| High | "3+ 라이브" 미달 → 대본 TTS 낭독으로 보임(약한 제출) | 데모에서 최소 3 실제 음성 세션(순차 허용), 텍스트는 CI 전용 |
| High | 가격 변동이 병렬 오케에서 경쟁견적 없이 레이스 | **2-phase**(수집→레버리지), 변동 통화는 Phase 2 |
| High | `assertPriceMovement`가 0에서 throw → 라이브 실패 시 데모 크래시 | 변동 통화를 결정론/`seller_decide` 경로에 고정, fragile 경로엔 미부착 |
| High | LLM이 가격 판단으로 드리프트(가짜 경쟁/예약가 밑) | nextMove만 script_hint 주입, get_competing_best는 실제만, floor 서버 강제, eval이 0 조작 검증 |
| High | agent-to-agent 오디오 브리지(비네이티브)가 최다 크래시 | runRelay max-round+wall-clock 가드, 기본 text_only, 라이브는 데모만, 순차 폴백 |
| Med | 완전한 수수료 추출 강제 부재 → incomparable OTD | fee-completeness 게이트(MC5), eval 검증 |
| Med | Conversation 요건(barge-in/회피/모호) 부재 | SE9 friction 페르소나 + AG10 복구 + RH2 |
| Med | 문서 인테이크 키리스 경로 없음 | ANTH1 day-1 + IN13 캔드 폴백 |
| Med | 데모 숫자 비재현(마일리지) | D0 마일리지 50000 동결 |
| Med | 저장소 분산 + cross-process SSE | 단일 getStore 싱글턴, in-process 오케 |

## 8. 열린 결정 (사용자 확인 필요)

1. **컨펌 신원**: auth 없음 — `userEmail`(admin@beavertalk.im)로 confirmed_by? (verbatim 감사 기록)
2. **priceable=false**(벤치마크 미보유 차종): 통화 차단 vs 경고+수동 anchor 허용? (현 리인=경고+허용)
3. **라이브 통화 동시성**: 진짜 병렬(임팩트/불안정) vs 순차(스펙 허용/안정)? (녹화용=순차 리인)
4. **언어**: 딜러 통화 영어 기본 + 오퍼레이터 UI 한국어 토글?
5. **비전 모델**: `claude-opus-4-8`(정확) vs `claude-haiku-4-5`(저렴/빠름)?
6. **영속**: 인메모리(데모 충분) vs FileStore→SQLite(리로드/병렬 생존, stretch)?

## 9. 필요한 외부 키 / 신규 의존

- **`ELEVENLABS_API_KEY`** (필수) — 음성 인테이크 + 라이브 통화. `@elevenlabs/elevenlabs-js`, `ws`.
- **`ANTHROPIC_API_KEY`** (필수) — 문서(vision) 인테이크. `@anthropic-ai/sdk`.
- **`GOOGLE_MAPS_API_KEY`** (보유) — 콜 리스트.
- (stretch) Twilio, `@modelcontextprotocol/sdk`.
