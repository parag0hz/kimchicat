# The Negotiator — 중고차 딜러 협상 에이전트 (빌드 핸드오프)

HackNation 6th Global AI Hackathon · **Challenge 1: The Negotiator** (후원: ElevenLabs)
Claude Code로 빌드 착수하기 위한 문서 세트.

## 한 줄 정의
중고차를 살 때, AI 음성 에이전트가 여러 **딜러**에게 전화를 걸어 같은 차 스펙에 대한
**out-the-door(OTD) 견적을 모으고**, 시장가(KBB)를 근거로 **협상**해서, 최적의 딜을 랭킹 리포트로 추천한다.

## 확정된 방향 (아이데이션 결과)
- **시장(vertical)**: 중고차 구매 (used car buying).
- **왜 중고차**: 시장가가 형성돼 있어 **ground truth(공정가)**가 존재 → 비교·red-flag·협상 목표가 모두 근거 기반.
- **타겟**: **딜러 3~4곳이 뼈대**(같은 스펙 → OTD 비교 가능), **급한 개인 판매자 1명은 협상 하이라이트용 양념**.
- **통화 상대**: **카운터 에이전트 (agent-to-agent)** — 판매자를 성격/예약가 기반 AI로 시뮬레이션.
- **필수 플랫폼**: ElevenLabs Agents (음성). 실제 전화(Twilio/SIP)는 선택.

## 핵심 차별화 (심사 홀리는 3가지)
1. **OTD 정규화** — 스티커가 아니라 doc fee·강제옵션·시장조정 포함 총액으로 비교 (comparability 요건 격파).
2. **근거 기반 협상** — "KBB $17,400인데 당신 OTD $19,200, $1,800 과다" 식으로 시장가를 레버리지.
3. **Red-flag 탐지** — 시장가 30%↓ = 사고/침수 경고, 과다 수수료 플래그.

## 문서 인덱스 (읽는 순서)
| 파일 | 내용 |
|---|---|
| `01-spec.md` | 대회 요구사항·3모듈·Success Criteria·심사·강/약 제출 |
| `02-concept.md` | 제품 컨셉·"시장가=ground truth" 논지·딜러 타겟 결정 |
| `03-architecture.md` | 시스템 아키텍처·컴포넌트·기술 스택 |
| `04-data-model.md` | job_spec / quote / pricing_anchor / seller_config 스키마 |
| `05-pricing-redflags.md` | Pricing Anchor 엔진·벤치마크 소스·red-flag 규칙 |
| `06-negotiation-agents.md` | 협상 전략 엔진(룰) + 판매자 에이전트 성격 프롬프트 |
| `07-demo-eval-build.md` | 데모 대본·eval(골든콜)·MVP 빌드 플랜 |

## Claude Code 착수 순서
1. `01`~`02` 읽고 목표·요건 정렬.
2. `04` 스키마부터 타입/모델 정의.
3. `05` Pricing Anchor + red-flag 규칙(순수 함수, 테스트 먼저).
4. `06` 협상 전략 엔진 + 판매자 에이전트.
5. `03` 오케스트레이션 + 대시보드.
6. `07` 데모 대본대로 end-to-end 연결.

## 필수 준수 (Non-Negotiable)
- **정직성**: 에이전트는 AI임을 밝히고("로봇이세요?"에 정직), **없는 경쟁 견적을 조작하지 않음**(실제 모은 것만 레버리지).
- **모든 통화는 구조화된 결과로 종료**: 항목별 견적 / 콜백 약속 / 문서화된 거절.
- **루프 닫기**: 인테이크 → 통화 → 협상 → 랭킹 추천 + 녹취 근거.
- 이 챌린지는 모델 아키텍처가 아니라 **대화 설계(call design)**로 이긴다.
