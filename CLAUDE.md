# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 저장소 현재 상태 (먼저 읽을 것)
- **필수 5요건 관통 완료 — end-to-end 앱 동작(음성 인테이크 → 컨펌 → 라이브 통화 → 실제 견적 랭킹 리포트).**
  - 스펙: 번호순 마크다운 [01-spec.md](docs/01-spec.md)~[07-demo-eval-build.md](docs/07-demo-eval-build.md), 인덱스 [README.md](README.md). (대회 원본 PDF는 배포 제한으로 저장소 제외 — `.gitignore`, 로컬에만 보관.)
  - [src/core/](src/core/) — Pricing Anchor·red-flag·OTD 정규화·**협상 엔진(`nextMove`)** 순수 함수 + Vitest. LLM 없는 결정론 코어이자 시스템의 "심장".
  - [src/calllist/](src/calllist/) — **Google Places API (New) v1** 딜러 콜 리스트. `npm run dealers` (San Diego 실시간 검증됨).
  - [src/intake/](src/intake/) — `parseFields`(관대한 강제 변환)·`extractedToJobSpec`. 텍스트 인테이크는 Claude(`claude-opus-4-8`)로 추출, 음성 인테이크는 에이전트가 추출한 필드를 그대로 정규화.
  - [src/agents/](src/agents/) — ElevenLabs Agents. `intake.ts`(음성 인테이크 에이전트 + `submit_spec` 클라이언트 툴), `relay.ts`(buyer↔seller 릴레이, MCP 툴로 견적 로깅), `campaign.ts`(`runOneLiveCall`), `prompts.ts`(buyer/seller 페르소나), `session.ts`(text-only WS 프로토콜).
  - [src/mcp/](src/mcp/) — `handleToolCall` (log_quote/lookup_market_price/get_competing_best/flag_redflag) → 코어 + SessionStore.
  - [src/store/](src/store/) — in-memory `SessionStore`(globalThis 싱글턴), draft→confirmed 게이트, 실제 견적 로깅.
  - [src/app/](src/app/) — **Next.js 대시보드**. `/intake`(음성[@elevenlabs/react] + 텍스트), `/session/[id]`(컨펌 게이트 → `LiveCallPanel` 라이브 통화 실행 + `LiveResults` 실제 견적 랭킹 + 결정론 참조 시뮬), `/demo`, `/dealers`. API: `/api/voice`(서명 URL), `/api/intake`·`/api/intake/voice`, `/api/confirm`, `/api/session/[id]/call`(라이브 통화 트리거). `npm run dev` → localhost:3000.
- **검증됨(라이브)**: 음성 인테이크 에이전트 프로비저닝 + 서명 URL, 앱에서 라이브 통화 firm $18,300→$18,117(현금 레버리지, 견적 2건 로깅), 캠페인 firm+upseller 구별 견적.
- **남은 것/주의**: lowball 3번째 통화는 무료티어 동시성 한계로 간헐 실패(티어 업 시 해소). 음성 브라우저 마이크 대화는 헤드리스 검증 불가(서버측 서명 URL·에이전트·SDK 타입은 검증됨) — 실제 마이크 데모는 브라우저에서 확인.
- **⚠️ Next 번들 주의**: `ws`/`@elevenlabs/elevenlabs-js`는 `next.config.mjs`의 `serverComponentsExternalPackages`로 번들 제외해야 함(안 하면 API 라우트 통화에서 `bufferUtil.mask` 크래시 → 0턴).
- **📋 전체 빌드 플랜 → [PLAN.md](docs/PLAN.md)** — 6단계 시스템 마스터 플랜(70 태스크·마일스톤 M0–M5·크리티컬 패스·데모 경로·리스크·열린 결정). 후속 구현은 이 순서를 따를 것. **핵심: 판단=결정론 코드/표현=에이전트, 단일 SessionStore, in-process 오케, 2-phase 통화(수집→레버리지), 오프라인 캠페인은 제출물 아님(내부 de-risk), 최소통과 게이트(D1)가 폴리시보다 우선.**
- 모든 문서는 한국어. 도메인 식별자(`job_spec`, `otd_total`, persona 이름 등)는 영문 그대로 유지.

## 명령어 / 개발 환경
- **스택**: TypeScript + Next.js(App Router, `src/app`) + Vitest. 경로 별칭 `@/*` → `src/*`.
- 자주 쓰는 명령:
  - `npm run dev` — 대시보드 dev 서버 (localhost:3000). Next가 `.env` 자동 로드(서버 사이드에서만 키 사용).
  - `npm run build` / `npm start` — 프로덕션 빌드/기동
  - `npm test` — 유닛테스트 (`vitest run`)
  - `npm run test:watch` — 워치 모드
  - `npm run typecheck` — `tsc --noEmit`
  - 단일 파일/패턴: `npx vitest run src/core/__tests__/anchor.test.ts` · `npx vitest run -t "excessive_fees"`
  - `npm run dealers` — 콜 리스트 데모 (San Diego 딜러 조회, `.env`의 `GOOGLE_MAPS_API_KEY` 필요)
- **⚠️ Node 주의**: 이 머신의 homebrew `node`(v22)는 icu4c 업그레이드로 깨져 있음(`libicui18n.74.dylib` 로드 실패). **작동하는 node는 `/usr/local/bin/node`(v20)**. 명령 앞에 `export PATH=/usr/local/bin:$PATH`를 붙일 것. 영구 해결은 `brew reinstall node`.
- 코어 규칙: pricing/red-flag/협상 로직은 **순수 함수·테스트 우선, LLM 금지**. 필드명은 wire JSON과 1:1로 snake_case 유지(MCP/저장소 interop).

## 프로젝트: The Negotiator
HackNation 6th Global AI Hackathon **Challenge 1** (후원: ElevenLabs)용 **중고차 딜러 협상 음성 에이전트**.

AI 음성 에이전트가 여러 딜러에게 전화해 같은 차 스펙의 **out-the-door(OTD) 견적**을 모으고, 시장가(KBB)를 근거로 협상해, 최적 딜을 랭킹 리포트로 추천한다. 통화 상대는 실제 사람이 아니라 **카운터 에이전트**(성격/예약가 기반 AI 판매자, agent-to-agent).

**필수 3개 모듈** (대회 요건):
1. **The Estimator** — 인테이크. 음성 인터뷰(ElevenLabs Agent, 필수) + 문서 인테이크(매물 스크린샷) ≥1종. 두 경로 모두 동일한 `job_spec` JSON 생성.
2. **The Caller** — 병렬 견적 수집. buyer 에이전트가 `job_spec`을 verbatim 설명, 항목화된 OTD 견적 추출.
3. **The Closer** — 협상 & 최종 랭킹 리포트. 경쟁 견적 레버리지, 수수료 압박, red-flag 적용.

## 문서 읽는 순서
| 순서 | 파일 | 내용 |
|---|---|---|
| 1 | [01-spec.md](docs/01-spec.md) | 대회 요구사항·Success Criteria·강/약 제출 |
| 2 | [02-concept.md](docs/02-concept.md) | "시장가=ground truth" 논지·딜러 타겟 결정 |
| 3 | [04-data-model.md](docs/04-data-model.md) | 전 스키마 (`job_spec`/`quote`/`pricing_anchor`/`seller_config`/`negotiation_move`/`report`) |
| 4 | [05-pricing-redflags.md](docs/05-pricing-redflags.md) | Pricing Anchor 엔진·red-flag 규칙 (결정론) |
| 5 | [06-negotiation-agents.md](docs/06-negotiation-agents.md) | 협상 전략 엔진(룰) + 판매자/buyer 에이전트 프롬프트 + MCP 툴 |
| 6 | [03-architecture.md](docs/03-architecture.md) | 시스템 아키텍처·컴포넌트·스택 |
| 7 | [07-demo-eval-build.md](docs/07-demo-eval-build.md) | 데모 대본·골든콜 eval·빌드 플랜 |

## 빌드 순서 (의존성順 — 이 순서로 구현할 것)
1. ✅ **스키마/타입 정의** ([04](docs/04-data-model.md)) — [src/core/types.ts](src/core/types.ts).
2. ✅ **Pricing Anchor + red-flag** ([05](docs/05-pricing-redflags.md)) — [src/core/](src/core/) (anchor·redflags·otd·quote), 벤치마크 5차종 고정 JSON, 유닛테스트 35개.
3. ✅ **협상 전략 엔진** ([06](docs/06-negotiation-agents.md)) — [src/core/negotiation.ts](src/core/negotiation.ts) `nextMove`(anchor/leverage/attack_fee/cash_close/accept/walk/counter) + concede 순서, 유닛테스트 13개. **← seller/buyer 에이전트가 이 move를 대화로 표현**
4. **Seller 카운터 에이전트 4종** — 프롬프트 + `seller_config` 로직 (예약가 밑으론 절대 안 파는 가드).
5. **Buyer 에이전트 + MCP 툴** — `log_quote`, `lookup_market_price`, `get_competing_best`, `flag_redflag`.
6. **오케스트레이터** — 병렬 세션 생성/실행, buyer↔seller 턴 릴레이, 녹취/전사 수집.
7. **대시보드** — `job_spec` / anchor / 라이브 전사 / OTD 비교표 / 추천.
8. **end-to-end 리허설** ([07](docs/07-demo-eval-build.md) 데모 대본) + 골든콜 eval.

## 기술 스택 (결정: **TypeScript**, [03](docs/03-architecture.md))
- **음성/에이전트**: ElevenLabs Agents Platform (필수). 에이전트 툴은 **MCP**로 노출.
- **언어/런타임**: TypeScript(Node). 오케스트레이션 병렬 세션은 async.
- **Pricing/Rules**: TypeScript 순수 함수 모듈([src/core/](src/core/), Vitest) — **LLM 금지**. ✅ 착수 완료.
- **저장**: 인메모리 또는 SQLite. **Vision/OCR**: 매물 스크린샷 → `job_spec`. **대시보드**: Next.js.
- 실제 전화(Twilio/SIP + batch calling)는 **선택/스트레치** — 데모는 카운터 에이전트로 완결.

## 아키텍처 핵심 원칙 (여러 문서에 흩어짐 — 구현 시 반드시 지킬 것)
- **판단 ≠ 표현 분리**: 협상의 *다음 수*는 결정론 룰 엔진(`next_move`)이 정하고, 에이전트는 그것을 *말로 표현*만 한다. 가격 판단을 LLM에게 맡기지 말 것.
- **Pricing/red-flag/negotiation 로직은 전부 결정론 코드, LLM 금지.** 테스트 가능한 순수 함수로.
- **`job_spec`은 한 번 사용자 확인 후 모든 통화에 verbatim 재사용** (Success Criteria). 통화마다 임의 변경 금지.
- **견적은 통화 중 MCP 툴(`log_quote`)로 구조화 로깅.** 자유 텍스트 사후 파싱 의존 최소화.
- **모든 산출물에 근거 첨부**: 녹취 타임스탬프 / `quote_id`. red-flag은 *정보 제공*이지 옵션을 조용히 숨기는 게 아님.
- **Config 기반 vertical**: job-spec 분류·가격 벤치마크·red-flag 규칙·협상 레버를 config로 분리 (중고차 → 다른 vertical 교체 가능하게).
- Seller 에이전트: 가격 결정은 `seller_config` 로직이, 말투/저항은 프롬프트가. **예약가(`reservation_pct`) 밑으론 절대 안 팔게 가드.**

## 결정론 계산 규칙 (코드로 — [04](docs/04-data-model.md)/[05](docs/05-pricing-redflags.md))
```
otd_total   = vehicle_price + doc_fee + sum(add_ons) + warranty + taxes_est + other_fees
vs_market   = (otd_total - anchor.fair) / anchor.fair
target_otd  ≈ round(fair * 1.046)      # fair는 mileage/condition 보정 후 값
walk_away   ≈ round(fair * 1.09)
red_flag_low = round(fair * 0.70)      # otd_total < red_flag_low → "below_market_title_risk" (30%↓)
excessive_fees: sum(fees) > vehicle_price * 0.12 (fee_flag_ratio)
```
협상 concede 원칙: **차량 가격 사수 → doc fee/강제옵션부터 양보 받기 → 마지막에 소폭 가격.**
`next_move` 우선순위: `anchor` → `leverage_competitor` → `attack_fee` → `cash_close` → `accept` → `walk` → `counter`.

## 정직성 제약 (Non-Negotiable — 위반 시 제출 실패로 간주)
- 에이전트는 **AI임을 공개**하고 "로봇이세요?"에 정직하게 답한다 (견적을 잃지 않으면서).
- **없는 경쟁 견적/가짜 재고/작업 왜곡 조작 금지.** 레버리지는 **오직 실제로 모은 경쟁 견적 + 시장가**에서만.
- **모든 통화는 구조화된 결과로 종료**: 항목별 견적 / 콜백 약속 / 문서화된 거절. 모호한 "대략 2천" 금지.
- friction(끼어들기·"직접 오세요"·모호한 답)은 예의 있게 핵심(OTD 항목)으로 되돌린다.

## 승부처 (판단 기준)
이 챌린지는 **모델 아키텍처가 아니라 call design(대화 설계)으로 이긴다.** 에이전트 스택 과설계보다 **"통화 중 가격이 실제로 움직이는 협상 1건 + 정직성 + 비교 가능한 OTD 리포트"**를 확실히 하는 데 우선순위를 둘 것. 논지의 축은 항상 **"시장가 = ground truth"**.
