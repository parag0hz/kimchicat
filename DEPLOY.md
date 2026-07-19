# 배포 가이드 (심사용 공개 URL)

The Negotiator를 **심사자가 열어서 쓸 수 있는 공개 URL**로 배포하는 방법. 배포 준비성 감사(6-dimension) 결과를 반영했다.

## 핵심 결정: 서버리스 금지, 단일 상시 컨테이너

이 앱은 **Vercel/Lambda 같은 서버리스에 배포하면 안 된다.** 이유:

1. **SessionStore가 in-memory(globalThis 싱글턴)** — `intake → confirm → call → 세션 페이지 → MCP 견적 로깅`이 **모두 같은 프로세스**를 쳐야 동작한다. 서버리스는 요청마다 다른 인스턴스로 갈 수 있어 "Session not found"가 뜬다.
2. **라이브 통화가 ~75–90초** — buyer/seller 에이전트 프로비저닝 + 릴레이(70s) + 정리. Vercel Hobby의 60초 함수 제한에 잘린다.

→ **Railway 권장** (단일 상시 Node 컨테이너, `npm run build && npm start`, **오토스케일 OFF · 인스턴스 정확히 1개 · scale-to-zero 비활성**). Render / Fly.io(1 인스턴스 고정, spin-down 없음)도 동등한 대안.

**설정 파일은 둘 다 준비돼 있다** — 고른 플랫폼이 자기 파일을 읽는다:
- Railway → [`railway.json`](railway.json) (NIXPACKS, `npm start`, replica 1)
- Render → [`render.yaml`](render.yaml) Blueprint (starter=상시, `plan: free`는 15분 유휴 시 잠들어 세션 소멸 주의)

---

## Railway 배포 절차

1. **GitHub 연동**: Railway → New Project → Deploy from GitHub repo → `parag0hz/kimchicat` (main 브랜치).
2. **빌드/스타트**: Railway는 Next.js를 자동 감지한다. 확인만:
   - Build: `npm run build`
   - Start: `npm start` (= `next start -p ${PORT:-3000}`, Railway가 주입하는 `$PORT`를 존중)
   - Node: `20.x` (`engines`/`.nvmrc`/`.node-version`로 고정됨)
3. **환경변수 설정** (Service → Variables) — 아래 표.
4. **인스턴스 설정** (Service → Settings):
   - Replicas / Autoscaling: **1개 고정, 오토스케일 OFF**
   - **Idle spin-down / sleep 비활성** (세션은 메모리에만 있으므로 컨테이너가 자면 다 날아감)
5. **배포 후 반드시 공개 URL로 end-to-end 스모크** (아래 체크리스트).

### 환경변수

| 변수 | 필수 | 용도 |
|---|---|---|
| `ELEVENLABS_API_KEY` | ✅ **필수** | 음성 인테이크 + 라이브 통화. 이거 없으면 데모 전체가 죽음 |
| `ANTHROPIC_API_KEY` | 권장 | 텍스트/음성전사 인테이크 추출 (`sk-ant-...`). 없으면 텍스트·음성 인테이크의 분석 단계 실패 |
| `GOOGLE_MAPS_API_KEY` | 선택 | `/dealers` 실시간 San Diego 딜러 조회. 없으면 샘플 데이터로 폴백 |
| `PORT` | 자동 | Railway가 주입. 스타트 스크립트가 이미 존중 — 직접 설정 금지 |

> ⚠️ **로컬 `.env`는 배포에 안 쓰인다** (gitignore, `next start`가 원격에서 읽지 않음). 반드시 **호스트 대시보드**에 넣을 것.
> ⚠️ **어떤 시크릿도 `NEXT_PUBLIC_` 접두사를 붙이지 말 것** (클라이언트 번들로 노출됨). `.env`를 git 원격에 커밋 금지.

---

## 배포 전 체크리스트

- [ ] 단일 컨테이너 호스트 선택(Railway), **오토스케일 OFF · 1인스턴스 · spin-down 비활성**
- [ ] 호스트 대시보드에 `ELEVENLABS_API_KEY`(필수), `ANTHROPIC_API_KEY`, (선택)`GOOGLE_MAPS_API_KEY` 설정
- [ ] 로컬에서 `npm run typecheck` 통과 확인 (`scripts/**`도 빌드 TS 프로그램에 포함 — 스크립트 에러가 프로덕션 빌드를 깨뜨림)
- [ ] 빌드/스타트 = `npm run build && npm start`, Node `20.x`
- [ ] 호스트 엣지/프록시가 **≥120초 단일 요청** 허용 확인 (Railway 기본 OK. 앞에 Cloudflare 두면 `/api/session/*/call` 버퍼링/타임아웃 해제)
- [ ] `next.config.mjs`의 `serverComponentsExternalPackages`에 `ws`·`@elevenlabs/elevenlabs-js` 유지 (프로덕션 통화의 `bufferUtil.mask` 크래시 방지)
- [ ] ElevenLabs 계정 동시 WS 용량 확인 (무료 티어는 3번째 동시 통화를 간헐 거부 → 빈 'callback' 전사)

## 배포 후 스모크 (공개 URL로, 심사 전 반드시)

1. `/intake` → **음성**("🎙️ Start talking" → 마이크 허용 → 지원 5종 중 하나를 말함, 예: "2019 Honda Civic EX, under 50,000 miles, 18k out the door, cash, San Diego California" → **Done — analyze**) **또는 텍스트**로 job_spec 생성
2. `/session/[id]` → **Confirm**
3. **Run live call** (firm) → 40–60초 후 전사 + `LiveResults`에 실제 견적 랭킹 렌더
4. (선택) persona 바꿔 1–2통 더 → 여러 딜러 랭킹 비교

## 운영 주의 (심사 중)

- ⚠️ **심사 진행 중 재배포·재시작 금지** — in-memory 세션이 전부 날아간다. 컨테이너가 recycle되면 심사자는 `/intake`부터 다시 시작하면 됨.
- ⚠️ 세션은 **휘발성**(설계상 데모용). 영속이 필요하면 `src/store/session.ts`의 `createSession/getSession/addQuote/confirmSession` API 뒤에 SQLite/Redis를 끼우면 됨(surface는 이미 격리됨).
- 무료/저티어 호스트의 **idle sleep을 반드시 끌 것.**

## (선택) 더 견고하게 — 데모 이후 하드닝

감사에서 나온, 지금은 단일 인스턴스로 우회 중인 개선점:

- **세션 영속화**: in-memory Map → SQLite(볼륨 마운트) 또는 Redis. 그러면 서버리스/멀티인스턴스/재배포에도 견딤.
- **인테이크 에이전트 재사용**: `/api/voice`가 재시작마다 새 ElevenLabs 에이전트를 만든다(globalThis 캐시). `INTAKE_AGENT_ID` env로 한 번 프로비저닝한 id를 재사용하면 계정에 중복 에이전트가 안 쌓임.
- **buyer/seller 에이전트**: 통화마다 create/delete. 재사용 id로 바꾸면 지연·실패면적 감소.
- **통화 견적을 응답으로도 반환**: `/api/session/[id]/call`이 로깅한 견적을 JSON으로 돌려주고 `LiveResults`를 클라이언트 상태로 렌더하면, 표시가 서버 메모리 재조회에 의존하지 않음.
