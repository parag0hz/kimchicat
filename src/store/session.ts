import type { JobSpec, PricingAnchor } from "@/core";

export type SessionStatus = "draft" | "confirmed";

/**
 * 세션 = 인테이크 산출물(job_spec) + Pricing Anchor + 확정 상태.
 * 확정(confirmed) 전에는 통화/협상이 잠긴다 (컨펌 게이트).
 */
export interface Session {
  id: string;
  status: SessionStatus;
  spec: JobSpec;
  anchor: PricingAnchor;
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
    created_at: new Date().toISOString(),
  };
  sessions.set(s.id, s);
  return s;
}

export function getSession(id: string): Session | undefined {
  return sessions.get(id);
}

/** 컨펌 게이트 통과 — 이후 협상/통화 허용, job_spec에 confirmed_by_user 표시 */
export function confirmSession(id: string): Session | undefined {
  const s = sessions.get(id);
  if (!s) return undefined;
  s.status = "confirmed";
  s.spec = { ...s.spec, confirmed_by_user: true };
  return s;
}
