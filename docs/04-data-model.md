# 04 · 데이터 모델 / 스키마

모든 스키마는 JSON. 타입/모델 먼저 정의하고 시작.

## job_spec (인테이크 산출물 — 모든 통화에 verbatim 재사용)
```json
{
  "spec_id": "js_001",
  "vehicle": {
    "make": "Honda", "model": "Civic", "year": 2019, "trim": "EX",
    "mileage_max": 60000, "color_pref": ["white", "gray"],
    "must_have": ["backup_cam", "apple_carplay"],
    "condition_min": "good", "title": "clean"
  },
  "budget": { "max_otd": 19000, "target_otd": 18200 },
  "payment": "cash",           // cash | finance
  "trade_in": null,             // {make,model,year,mileage} | null
  "location": { "city": "Charlotte", "state": "NC", "radius_mi": 40 },
  "date_flex": true,
  "confirmed_by_user": true
}
```

## quote (통화에서 추출, OTD로 정규화)
```json
{
  "quote_id": "q_A1",
  "seller_id": "dealer_firm",
  "spec_id": "js_001",
  "line_items": {
    "vehicle_price": 16900,
    "doc_fee": 799,
    "add_ons": [ {"name":"nitrogen_tires","price":199},
                 {"name":"paint_protection","price":899} ],
    "warranty": 0,
    "taxes_est": 1200,
    "other_fees": 0
  },
  "otd_total": 19997,           // 계산 = 모든 line_items 합
  "estimate_type": "firm",      // firm | subject_to_inspection
  "vs_market": "+15%",          // Pricing Anchor 대비
  "call_outcome": "quote",      // quote | callback | declined
  "evidence": { "transcript_ref": "t_A1#12:33", "recording_url": "..." },
  "red_flags": ["excessive_fees"]
}
```

## pricing_anchor (job_spec 기반, 협상 목표·red-flag 임계값)
```json
{
  "spec_id": "js_001",
  "market": { "low": 15800, "fair": 17400, "high": 18900 },
  "target_otd": 18200,
  "walk_away": 19000,
  "red_flag_low": 12180,        // fair * 0.7 (30%↓)
  "fee_flag_ratio": 0.12,       // 수수료합 > 차값*0.12 → 플래그
  "source": "KBB used retail, mileage/condition adjusted",
  "as_of": "2026-07-18"
}
```

## seller_config (카운터 에이전트 성격/전략)
```json
{
  "seller_id": "dealer_lowball",
  "display_name": "Sunrise Auto",
  "type": "dealer",             // dealer | private
  "persona": "lowball_hidden_fees",
  "reservation_pct": -0.02,     // fair 대비 최저 판매선 (fair*(1+pct))
  "opening_pct": -0.05,         // 첫 제안 (매력적 스티커)
  "fee_behavior": {
    "doc_fee": 899,
    "mandatory_addons": [ {"name":"vin_etching","price":399},
                          {"name":"paint_protection","price":1200} ],
    "reveals_fees": "late"      // upfront | on_ask | late
  },
  "concession_style": "resists_then_folds", // firm | resists_then_folds | flexible
  "responds_to": { "competing_quote": 0.3, "cash": 0.2, "walk": 0.5 } // 반응 강도 0~1
}
```

## negotiation_move (전략 엔진 출력 — 대화로 표현)
```json
{
  "move": "leverage_competitor",  // anchor|counter|leverage_competitor|attack_fee|cash_close|concede|walk
  "target_line": "doc_fee",
  "ask_value": 17800,
  "justification": "KBB fair $17,400; competitor OTD $17,900",
  "script_hint": "다른 딜러가 OTD 17,900을 제시했어요. doc fee를 빼주시면 여기서 결정할게요."
}
```

## report (최종 산출물)
```json
{
  "spec_id": "js_001",
  "ranked": ["q_priv", "q_A1", "q_upsell", "q_lowball"], // OTD 오름차순
  "recommended": "q_priv",
  "savings_vs_first": 1800,
  "market_context": {"fair": 17400},
  "red_flags": {"q_below": ["below_market_title_risk"]},
  "evidence_pack": ["t_priv", "t_A1", ...]
}
```

## 계산 규칙 (코드로, LLM 아님)
- `otd_total = vehicle_price + doc_fee + sum(add_ons) + warranty + taxes_est + other_fees`
- `vs_market = (otd_total - anchor.fair) / anchor.fair`
- `red_flag: otd_total < anchor.red_flag_low` → below_market_title_risk
- `red_flag: sum(fees) > vehicle_price * anchor.fee_flag_ratio` → excessive_fees
