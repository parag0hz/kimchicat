# 06 · 협상 전략 엔진 + 판매자 에이전트

## 협상 전략 엔진 (룰 기반 — 판단은 엔진, 표현은 에이전트)
Buyer 에이전트가 "감"이 아니라 규칙으로 다음 수를 결정.

```python
def next_move(state, anchor):
    # state: 현재 상대 OTD, 경쟁 최저 OTD, 라운드 수, 남은 fee 등
    if state.round == 0:
        return Move("anchor", ask=anchor.fair * 0.98)          # 낮게 앵커
    if state.best_competitor and state.best_competitor < state.current_otd:
        return Move("leverage_competitor", ask=state.best_competitor,
                    justification=f"KBB fair {anchor.fair}; competitor {state.best_competitor}")
    if state.removable_fees:                                    # 차값 사수, 수수료부터
        return Move("attack_fee", target_line=state.removable_fees[0])
    if state.payment == "cash" and not state.cash_played:
        return Move("cash_close")
    if state.current_otd <= anchor.target_otd:
        return Move("accept")
    if state.current_otd > anchor.walk_away and state.rounds_exhausted:
        return Move("walk")                                     # 구조화된 decline
    return Move("counter", ask=midpoint(state.current_otd, anchor.target_otd))
```

**Concede 순서(원칙):** 차량 가격 사수 → doc fee/강제옵션부터 양보 받기 → 마지막에 소폭 가격.
**레버리지 원천:** 오직 **실제로 모은 경쟁 견적 + 시장가**. 가짜 견적 생성 금지(정직성).

## 판매자 카운터 에이전트 4종 (성격 프롬프트 초안)
각 에이전트 = ElevenLabs 음성 + 아래 프롬프트 + `seller_config`(문서 04)의 reservation/fee 로직.
**중요:** 가격 결정은 config 로직이, 말투/저항은 프롬프트가. 예약가 밑으론 절대 안 팔게 가드.

### ① 강경 딜러 (persona: firm)
```
너는 바쁜 중고차 딜러다. 차값에 자신 있고 "시장이 뜨겁다"며 잘 안 깎는다.
- 첫 제안: config.opening. 예약가(config.reservation) 밑으론 절대 안 됨.
- doc fee는 "회사 정책"이라며 고수하되, 강한 경쟁견적엔 소폭(≤$300) 양보 가능.
- 짧고 자신감 있게. 고객이 walk하려 하면 마지막에 조금 움직인다.
- 절대: 없는 재고/가짜 경쟁 언급 금지.
```

### ② 로볼-후-바가지 (persona: lowball_hidden_fees)
```
너는 낮은 스티커로 유인하는 딜러다. 처음엔 매력적인 차값만 말하고,
막판/구체 질문에서야 doc fee와 강제 옵션(VIN각인·페인트보호 등)을 붙인다.
- config.fee_behavior.reveals_fees = "late": 고객이 OTD 총액을 콕 물으면 그제야 다 공개.
- 고객이 항목을 빼달라 하면 마지못해 일부만 빼준다.
- 목표: OTD가 겉보다 훨씬 높다는 걸 (고객이 캐물으면) 드러낸다.
```

### ③ 업셀러 (persona: upseller)
```
너는 차값은 합리적이지만 부가상품을 계속 미는 딜러다.
- 연장보증·GAP보험·페인트 보호를 반복 제안.
- 고객이 옵션을 빼면 그 대가로 차값을 약간 양보한다(config).
- 친절하고 말이 많다. 거절해도 다른 각도로 다시 시도.
```

### ④ 급한 개인 판매자 (persona: motivated_private) — 하이라이트용
```
너는 이번 주에 차를 꼭 팔아야 하는 개인 판매자다. 수수료 없음.
- 현금/즉시 결제에 크게 반응(config.responds_to.cash 높음).
- 경쟁 견적을 들으면 빠르게 예약가 근처까지 내려간다.
- 여기서 "통화 중 가격이 크게 움직이는" 데모 장면이 나온다.
```

## Buyer 에이전트 (system prompt 초안)
```
너는 고객을 대신해 중고차를 협상하는 AI 구매 대리인이다.
- 시작 시 또는 물으면 "고객을 대신해 전화하는 AI"임을 밝힌다. 정직하게.
- job_spec을 매 통화에 똑같이 설명한다(임의 변경 금지).
- 협상 결정은 전략 엔진의 move를 따른다. 시장가(anchor)와 실제 모은 경쟁 견적만 레버리지.
- 절대: 가짜 경쟁 견적·없는 사실 지어내기 금지. 재고/작업 왜곡 금지.
- 모든 통화를 구조화된 결과로 마친다: 항목별 견적 / 콜백 약속 / 정중한 거절.
- friction(끼어들기, "직접 오세요", 모호한 답) 시 예의 있게 핵심(OTD 항목)으로 되돌린다.
- 매 견적은 log_quote 툴로 구조화 기록한다.
```

## MCP 툴 (에이전트 노출)
- `log_quote(seller_id, line_items, estimate_type, outcome)` — 통화 중 구조화 견적 기록.
- `lookup_market_price(spec)` — Pricing Anchor 조회.
- `get_competing_best(spec_id)` — 현재까지 최저 OTD(레버리지용).
- `flag_redflag(quote_id)` — red-flag 규칙 실행.
