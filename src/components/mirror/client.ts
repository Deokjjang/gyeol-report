/** 「남이 본 나」 화면 ↔ 서버(/api/mirror/*) 주고받기. 화면은 표를 직접 읽지 않는다. */
import { useEffect } from "react";
import { QUESTION_BY_ID } from "../../data/mirror/questions";
import type { Answer, Level, Mbti, SelfAnswers } from "../../lib/mirror/measure";
import { onTrialHost } from "../../lib/mirror/trial";
import type { CardState } from "../../lib/mirror/card";
import type { SkyView } from "../../lib/mirror/friend";

export type ProfileView = {
  name: string; handle: string; mbti: Mbti | null; receiving: boolean; reportCode: string; galaxySeed: number;
  share: { line: string | null; showCount: boolean }; handleChangeAllowedAt: string | null;
};
export type SelfView = { attempt: number; mainCompletedAt: string | null; everCompleted: boolean; words: number[] | null; seed: string; answers: Record<string, Level> };
export type SessionView =
  | { account: "guest" }
  | { account: "needs_consent" | "member"; provider: "kakao" | "google"; policy: { terms: string; privacy: string }; prefillName?: string; profile: ProfileView | null; self: SelfView; sky: SkyView | null; card: CardState | null; who: { name: string; email: string | null } };
export type Member = Extract<SessionView, { account: "needs_consent" | "member" }>;
/** 화면의 답(문항 id → 레벨) → 계산용 답 지도(지금 버전). */
export const toSelfAnswers = (answers: Readonly<Record<string, Level>>): SelfAnswers =>
  new Map(Object.entries(answers).flatMap(([id, level]): [string, Answer][] => { const q = QUESTION_BY_ID.get(id); return q ? [[id, { questionId: id, version: q.version, level }]] : []; }));
export type ApiError = { code?: string; error?: string };

export async function mirrorApi<T>(action: string, init: { method?: "GET" | "POST"; body?: unknown; query?: string } = {}): Promise<{ ok: true; data: T } | { ok: false; status: number; data: ApiError }> {
  try {
    const r = await fetch(`/api/mirror/${action}${init.query ?? ""}`, {
      method: init.method ?? "GET", cache: "no-store",
      ...(init.method === "POST" ? { headers: { "content-type": "application/json" }, body: JSON.stringify(init.body ?? {}) } : {}),
    });
    const data = await r.json().catch(() => ({}));
    return r.ok ? { ok: true, data: data as T } : { ok: false, status: r.status, data: data as ApiError };
  } catch { return { ok: false, status: 0, data: { error: "연결이 끊겼어요. 다시 시도해 주세요." } }; }
}

/** 클립보드: 보안 출처가 아니면(같은 Wi-Fi 개발 서버 등) 옛 방식으로. */
export async function copyText(text: string): Promise<boolean> {
  try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; } } catch { /* 아래로 */ }
  try {
    const ta = document.createElement("textarea"); ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select(); const ok = document.execCommand("copy"); ta.remove(); return ok;
  } catch { return false; }
}

/**
 * 혜택 알림(선택 동의 — 광고성 정보 수신, REDESIGN-01 5.2 · 5.3). 기존 가입 정보 길(/auth/profile)을 그대로 쓴다 — 동의 · 철회는 기존 동의 기록 표(account_consent_events)에 따로 남는다.
 *  - 가입 정보가 있으면 동의만 바꾼다(op marketing).
 *  - 없으면 켤 때만 가입 정보를 처음 저장한다(이름 = 프로필 이름, 이메일 = 로그인에서 받은 확인된 이메일 — 화면에서 묻지 않는다). 기존 규칙대로 이 첫 저장에서
 *    가입 이용권 지급(행사 기간) · 신규 가입 집계가 돈다(덕짱 결정 2026-12-01). 확인된 이메일이 없으면 needEmail — 그 줄 아래 이메일 칸 하나.
 */
export type MarketingState = { agreed: boolean; contact: boolean; emailKnown: boolean };
export async function marketingState(): Promise<MarketingState | null> {
  try {
    const r = await fetch("/auth/profile", { cache: "no-store" }), b = await r.json().catch(() => ({}));
    return r.ok ? { agreed: !!b.marketing?.agreed, contact: !!b.contact, emailKnown: !!b.prefill?.emailLocked } : null;
  } catch { return null; }
}
export async function setMarketing(on: boolean, o: { name: string; email?: string }): Promise<{ ok: true; agreed: boolean } | { ok: false; needEmail?: boolean; error: string }> {
  const fail = { ok: false as const, error: "저장하지 못했어요. 다시 시도해 주세요." };
  try {
    const r = await fetch("/auth/profile", { cache: "no-store" }), b = await r.json().catch(() => ({}));
    if (!r.ok) return { ok: false, error: b.error ?? fail.error };
    const post = async (body: object) => { const x = await fetch("/auth/profile", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...body, requestId: crypto.randomUUID() }) }); return { ok: x.ok, b: await x.json().catch(() => ({})) }; };
    if (b.contact) { const x = await post({ op: "marketing", marketing: on }); return x.ok ? { ok: true, agreed: !!x.b.marketing?.agreed } : { ok: false, error: x.b.error ?? fail.error }; }
    if (!on) return { ok: true, agreed: false };
    const locked = !!b.prefill?.emailLocked, email = locked ? String(b.prefill.email) : (o.email ?? "").trim().toLowerCase();
    if (!email) return { ok: false, needEmail: true, error: "혜택 알림을 받을 이메일을 적어 주세요." };
    const x = await post({ name: o.name, email, emailConfirm: email, emailSource: locked ? "provider" : "typed", phone: "", marketing: true });
    return x.ok ? { ok: true, agreed: true } : { ok: false, needEmail: !locked, error: x.b.error ?? fail.error };
  } catch { return fail; }
}

/** 내 링크 주소: 운영은 gyeolreport.com, 로컬은 지금 주소. */
export const myLink = (handle: string): string => `${location.hostname.endsWith("gyeolreport.com") ? "https://gyeolreport.com" : location.origin}/@${handle}`;
/** 보이는 링크 글자 · 카드 주소의 호스트: 늘 gyeolreport.com, 로컬 시험 모드 터널 주소에서 열렸을 때만 그 주소(친구 폰에서 바로 열리게). */
export const linkHost = (): string => typeof location !== "undefined" && onTrialHost(location.hostname) ? location.host : "gyeolreport.com";
export const displayLink = (handle: string): string => `${linkHost()}/@${handle}`;

/**
 * 「남이 본 나」 화면(홈 · 질문지 · 친구 응답)에는 사이트 공통 푸터를 두지 않는다(명령 2 추가 1 — 사업자 정보는 로그인 화면 맨 아래 한 줄과 내 계정 > 설정에).
 * 레이아웃은 그대로 두고, 이 화면이 떠 있는 동안만 바깥 푸터를 숨긴다(화면 읽기 프로그램에도 안 읽히게 hidden).
 */
export function useHideSiteFooter() {
  useEffect(() => {
    const footers = [...document.querySelectorAll<HTMLElement>("body > footer, body footer")].filter(el => !el.closest("[data-mirror-phase],[data-mirror-friend]") && !el.hidden);
    for (const el of footers) el.hidden = true;
    return () => { for (const el of footers) el.hidden = false; };
  }, []);
}
