/** 「남이 본 나」 화면 ↔ 서버(/api/mirror/*) 주고받기. 화면은 표를 직접 읽지 않는다. */
import { useEffect } from "react";
import { QUESTION_BY_ID, type TestId } from "../../data/mirror/questions";
import type { Answer, Level, Mbti, SelfAnswers } from "../../lib/mirror/measure";
import { onTrialHost } from "../../lib/mirror/trial";
import type { CardState } from "../../lib/mirror/card";

export type ProfileView = {
  name: string; handle: string; mbti: Mbti | null; receiving: boolean; reportCode: string; galaxySeed: number;
  /** test = 마지막으로 공유한 테스트(MEASURE-01 6). 한 줄 · 사진은 테스트마다 따로(share-cards — MAIN-06). */ share: { showCount: boolean; test?: TestId | null }; handleChangeAllowedAt: string | null;
};
/** tests = 끝낸 테스트(비교용) · current = 지금 시도에서 끝낸 테스트(고정 · 이어 하기) · last = 가장 최근에 끝낸 테스트(MEASURE-01). */
export type SelfView = { attempt: number; mainCompletedAt: string | null; everCompleted: boolean; words: number[] | null; seed: string; answers: Record<string, Level>; tests: TestId[]; current: TestId[]; last: TestId | null };
/** 로그인 전 측정(R9 24.3): 이 브라우저(익명 표시)의 답 — 7일 안이면 이어서. null = 아직 시작 안 함. tests = 끝낸 테스트. */
export type GuestView = { seed: string; galaxySeed: number; mainCompletedAt: string | null; words: number[] | null; answers: Record<string, Level>; tests: TestId[] };
export type SessionView =
  | { account: "guest"; guest?: GuestView | null }
  | { account: "needs_consent" | "member"; provider: "kakao" | "google"; policy: { terms: string; privacy: string }; /** 가입 정보까지 있는 기존 결리포트 회원(v5 회원, R4 답 2). */ returning?: boolean; prefillName?: string; profile: ProfileView | null; self: SelfView; card: CardState | null; who: { name: string; email: string | null }; /** 운영자가 공유 카드 사진을 표지로 바꿈(MAIN-06 [3]) — 이번 접속에 한 줄. */ photoReset?: true };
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
  } catch { return { ok: false, status: 0, data: { error: "연결이 끊겼습니다. 다시 시도해 주세요." } }; }
}

/** 클립보드: 보안 출처가 아니면(같은 Wi-Fi 개발 서버 등) 옛 방식으로. */
export async function copyText(text: string): Promise<boolean> {
  try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; } } catch { /* 아래로 */ }
  try {
    const ta = document.createElement("textarea"); ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select(); const ok = document.execCommand("copy"); ta.remove(); return ok;
  } catch { return false; }
}

/** 내 링크 주소: 운영은 gyeolreport.com, 로컬은 지금 주소. test = 그 테스트로 바로(/@아이디/1 · 2 · 3 — MEASURE-01 6). */
export const myLink = (handle: string, test?: TestId | null): string => `${location.hostname.endsWith("gyeolreport.com") ? "https://gyeolreport.com" : location.origin}/@${handle}${test && test <= 3 ? `/${test}` : ""}`;
/** 보이는 링크 글자 · 카드 주소의 호스트: 늘 gyeolreport.com, 로컬 시험 모드 터널 주소에서 열렸을 때만 그 주소(친구 폰에서 바로 열리게). */
export const linkHost = (): string => typeof location !== "undefined" && onTrialHost(location.hostname) ? location.host : "gyeolreport.com";
export const displayLink = (handle: string): string => `${linkHost()}/@${handle}`;

/**
 * 「남이 본 나」 화면(홈 · 질문지 · 친구 응답)에는 사이트 공통 푸터를 두지 않는다(명령 2 추가 1 — 사업자 정보는 로그인 화면 맨 아래 한 줄과 내 계정 > 설정에).
 * 레이아웃은 그대로 두고, 이 화면이 떠 있는 동안만 바깥 푸터를 숨긴다(화면 읽기 프로그램에도 안 읽히게 hidden).
 */
export { useHideSiteFooter } from "./siteFooter";

/** 키보드로 옮긴 초점인가(21.11): Tab · 방향 키를 누르면 켜지고, 누르거나 만지면 꺼진다. */
export const KBD_KEYS = /^(Tab|Arrow(Up|Down|Left|Right))$/;
/**
 * 초점 테두리는 키보드 초점일 때만(21.11): 사파리는 누른 뒤 스크립트가 옮긴 초점(시트를 열 때 · 입력 칸 autoFocus)에도 :focus-visible 테두리를 그린다.
 * 마지막 입력이 키보드 이동일 때만 <html data-kbd>를 붙이고(mirror.module.css가 그때만 테두리를 켠다), 누르거나 만지면 뗀다.
 */
export function useKeyboardFocus() {
  useEffect(() => {
    const root = document.documentElement;
    const key = (e: KeyboardEvent) => { if (KBD_KEYS.test(e.key)) root.dataset.kbd = "1"; };
    const point = () => { delete root.dataset.kbd; };
    addEventListener("keydown", key, true); addEventListener("pointerdown", point, true);
    return () => { removeEventListener("keydown", key, true); removeEventListener("pointerdown", point, true); delete root.dataset.kbd; };
  }, []);
}
