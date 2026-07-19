import type { JobSpec, PricingAnchor, Quote } from "@/core";

export type SessionStatus = "draft" | "confirmed";

export interface CallTurn {
  role: "buyer" | "seller";
  text: string;
}

/** 한 통화의 영속 기록 (근거·출처 추적용 — 견적은 transcript_ref로 이걸 가리킴) */
export interface CallRecord {
  seller_id: string; // 로깅된 견적의 seller_id와 동일 (slug)
  label: string; // 표시명 (예: "Firm Motors")
  turns: CallTurn[]; // 전체 전사
  outcome: string;
  at: string;
}

/**
 * 세션 = 인테이크 산출물(job_spec) + Pricing Anchor + 확정 상태 + 수집 견적 + 통화 기록.
 * 확정(confirmed) 전에는 통화/협상이 잠긴다 (컨펌 게이트).
 */
export interface Session {
  id: string;
  status: SessionStatus;
  spec: JobSpec;
  anchor: PricingAnchor;
  quotes: Quote[]; // 통화 중 MCP 툴 log_quote로 누적
  calls: CallRecord[]; // 통화 전사 영속 (리로드에도 유지, 리포트 근거)
  created_at: string;
}

// 인메모리 저장소 (Next dev 단일 프로세스에서 요청 간 유지 · HMR-safe globalThis 싱글턴).
// 프로덕션/멀티 인스턴스에선 FileStore→SQLite로 교체 (stretch).
const g = globalThis as unknown as { __negotiatorSessions?: Map<string, Session> };
const sessions: Map<string, Session> = (g.__negotiatorSessions ??= new Map());

function newId(): string {
  const raw =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().replace(/-/g, "")
      : Math.random().toString(36).slice(2);
  return "s_" + raw.slice(0, 8);
}

/** draft 세션 생성 (아직 미확정) */
export function createSession(spec: JobSpec, anchor: PricingAnchor): Session {
  const s: Session = {
    id: newId(),
    status: "draft",
    spec,
    anchor,
    quotes: [],
    calls: [],
    created_at: new Date().toISOString(),
  };
  sessions.set(s.id, s);
  return s;
}

export function getSession(id: string): Session | undefined {
  return sessions.get(id);
}

/** 통화 중 수집한 견적 누적 (MCP log_quote) */
export function addQuote(id: string, quote: Quote): void {
  const s = sessions.get(id);
  if (s) s.quotes.push(quote);
}

export function getQuotes(id: string): Quote[] {
  return sessions.get(id)?.quotes ?? [];
}

/** 통화 전사 영속 저장 (같은 seller 재통화 시 최신으로 교체) */
export function saveCall(id: string, rec: Omit<CallRecord, "at">): void {
  const s = sessions.get(id);
  if (!s) return;
  const calls = (s.calls ?? []).filter((c) => c.seller_id !== rec.seller_id);
  calls.push({ ...rec, at: new Date().toISOString() });
  s.calls = calls;
}

export function getCalls(id: string): CallRecord[] {
  return sessions.get(id)?.calls ?? [];
}

/** 컨펌 게이트 통과 — 이후 협상/통화 허용, job_spec에 confirmed_by_user 표시 */
export function confirmSession(id: string): Session | undefined {
  const s = sessions.get(id);
  if (!s) return undefined;
  s.status = "confirmed";
  s.spec = { ...s.spec, confirmed_by_user: true };
  return s;
}
