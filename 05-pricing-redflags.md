# 05 · Pricing Anchor 엔진 & Red-flag 규칙

이 시스템의 심장. **전부 결정론(코드). LLM 금지.**

## Pricing Anchor 엔진
job_spec → 공정가 밴드 + 협상 목표 + red-flag 임계값.

```python
def compute_anchor(spec, benchmark_table):
    b = benchmark_table.lookup(spec.make, spec.model, spec.year, spec.trim)  # {low, fair, high}
    # 마일리지 보정: 기준 마일리지 대비 초과분에 감가
    fair = b.fair - mileage_adjust(spec.mileage_actual_or_max, b.ref_mileage)
    fair = condition_adjust(fair, spec.condition)  # good/fair/excellent
    return {
        "market": {"low": b.low, "fair": fair, "high": b.high},
        "target_otd": round(fair * 1.046),   # 세금/등록 등 최소 가산 근사
        "walk_away":  round(fair * 1.09),
        "red_flag_low": round(fair * 0.70),   # 30%↓
        "fee_flag_ratio": 0.12,
        "source": "benchmark_table + mileage/condition adj",
        "as_of": today()
    }
```

### 벤치마크 테이블 (해커톤용)
- 실시간 API 대신 **대표 차종 5~10개의 시장가 테이블을 미리 조사해 JSON**으로 고정 (데모 안정성).
- 소스: **KBB**(used retail), **Edmunds**(TMV), **CarGurus/Autotrader** 실거래 리스팅 평균.
- 예: `2019 Honda Civic EX @ ~50k mi → {low:15800, fair:17400, high:18900}`.
- 마일리지 보정 계수: 예) 기준 50k 대비 +10k마다 fair −$400 (차종별 조정 가능, config).
- 확장: 여유되면 CarGurus/Autotrader 스크래핑 또는 KBB 페이지 파싱으로 동적화(스트레치).

### VIN / 차량 이력 (선택)
- **NHTSA vPIC API**(무료)로 VIN 디코드 → make/model/year/trim 검증.
- 실제 사고/침수 이력은 Carfax(유료)라 데모엔 **합성 이력**으로 red-flag 시연.

## Red-flag 규칙 (중고차 특화)
```python
def red_flags(quote, anchor):
    flags = []
    if quote.otd_total < anchor.red_flag_low:
        flags.append("below_market_title_risk")   # 사고/침수/salvage 의심
    fees = quote.doc_fee + sum(a.price for a in quote.add_ons) + quote.other_fees
    if fees > quote.vehicle_price * anchor.fee_flag_ratio:
        flags.append("excessive_fees")            # 과다 수수료
    if quote.estimate_type == "subject_to_inspection":
        flags.append("non_firm_quote")            # 확정 아님 → 당일 변동 위험
    if quote.requires_nonrefundable_deposit:
        flags.append("deposit_pressure")
    if quote.vin and not vin_matches(quote.vin, spec):
        flags.append("vin_mismatch")
    return flags
```

### red-flag → 협상/리포트 반영
- `below_market_title_risk`: 리포트에 경고 배지 + "차량이력 확인 권장". 순위에서 **자동 제외 아님**(정보 제공, 사용자 결정).
- `excessive_fees`: 협상 엔진이 fee 제거 우선 타겟으로. 리포트에 "수수료 $X 과다" 표시.
- `non_firm_quote`: "확정 견적으로 만들어달라" 협상 레버로 사용.

## 정직성 (중요)
- red-flag는 **정보 제공**이지 옵션을 조용히 숨기지 않음(약한 제출 = 옵션 은폐).
- 시장가 근거·출처(as_of, source)를 리포트에 명시 → evidence-backed.
