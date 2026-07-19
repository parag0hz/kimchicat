# 03 · 시스템 아키텍처 & 스택

## 하이레벨 흐름
```
[Estimator]
  음성 인터뷰(ElevenLabs Agent) + 매물 스크린샷 파싱(Vision/OCR)
        → job_spec (JSON, 사용자 확인)
        → Pricing Anchor 계산 (시장가 밴드)

[Caller — 오케스트레이터]
  판매자 카운터 에이전트 N명과 병렬 세션
    각 seller = ElevenLabs 음성 + 성격/예약가 config
  Buyer 에이전트가 job_spec을 verbatim 설명 → 견적 추출
    MCP 툴: log_quote(), lookup_market_price(), flag_redflag()

[Closer]
  협상 전략 엔진(룰) — 레버리지/수수료공격/walk-away
  red-flag 규칙 적용
        → quotes[] (구조화, OTD 정규화)

[Report / Dashboard]
  job_spec / Pricing Anchor / 라이브 녹취 / OTD 비교표 / 추천 딜 + 근거
```

## 컴포넌트
1. **Buyer Agent** (ElevenLabs voice agent)
   - system prompt: job_spec 대변, 정직성 제약, 협상 전략 엔진 호출.
   - tools(MCP): `log_quote`, `lookup_market_price`, `get_competing_best`, `flag_redflag`.
2. **Seller Counter-Agents** (ElevenLabs voice agents × N)
   - 각 성격 프롬프트 + `reservation_price`, `fee_behavior` config (문서 06).
3. **Orchestrator** — 세션 생성/병렬 실행, 턴 릴레이(buyer↔seller), 녹취/전사 수집.
4. **Pricing Anchor Service** — job_spec → {low, fair, high, target_otd, walk_away, red_flag_low}.
5. **Negotiation Strategy Engine** (순수 룰 모듈) — 다음 수 결정(anchor/counter/leverage/concede/walk).
6. **Quote Store & Ranking** — 견적 정규화(OTD), 랭킹, red-flag.
7. **Dashboard** (웹) — 실시간 통화·견적·추천.

## 기술 스택 제안
- **음성/에이전트**: ElevenLabs Agents Platform (필수). 툴은 MCP로 노출.
- **오케스트레이션**: Python(FastAPI) 또는 Node. 병렬 세션 async.
- **Vision/OCR**: 매물 스크린샷 → job_spec 필드(비전 LLM 또는 OCR).
- **Pricing/Rules**: 순수 파이썬 모듈(테스트 가능하게 분리, LLM 금지).
- **저장**: 인메모리 or SQLite(해커톤 규모 충분) — quotes/transcripts/anchor.
- **대시보드**: React/Next 또는 Streamlit(빠름). 라이브 전사 스트리밍 + OTD 비교표.
- **실제 전화(선택)**: Twilio/SIP + batch calling.

## 데이터 흐름 핵심 규칙
- **job_spec은 한 번 확정 후 모든 통화에 verbatim** (Success Criteria).
- 견적은 통화 중 MCP 툴로 **구조화 로깅** (자유 텍스트 파싱 의존 최소화).
- 협상 결정은 **엔진(룰)**이, 대화 표현은 에이전트가 (판단 ≠ 표현 분리).
- 모든 최종 산출물에 **출처(녹취 타임스탬프/견적 ID)** 첨부.

## 주의 (call design이 승부처)
latency·barge-in·턴테이킹·friction 처리(끼어들기, "직접 오세요", 모호한 답)를 프롬프트/오케스트레이션에서 명시적으로 설계.
ElevenLabs Agents의 실제 API·툴 연동 방식은 공식 문서(elevenlabs.io/docs)에서 확인 후 구현.
