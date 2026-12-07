"use client";
/**
 * P-4d 완성 알림 · 서재 카드 장 수(P4-design 5절 3 · 4, P-4e 답 3장). 서재 · 진열대가 열려 있을 때만 묻는다 — 웹 푸시 · 카톡 · 이메일은 없다.
 * - 묻는 곳 · 주기는 대기 화면과 같다(/api/reports/<id>/progress 읽기 전용, pollDelay 3초 → 20초, 탭이 보일 때만).
 * - v5는 그대로: 첫 응답의 책 판이 paid-v1이 아니면 그 자리에서 멈춘다(카드 글 · 알림 없음).
 * - 서재 카드: 만드는 중이고 전체 장 수를 알면 「n/{장 수}장」. 완성이면 화면 위 알림 「책이 다 됐어요 · 펼치기」, 결론(완성 · 결제 취소 등)이면 서재를 다시 읽어 카드를 바꾼다.
 * - 진열대는 로그인 없이 열려 서재 목록을 읽지 않는다. 대기 화면이 만드는 중인 paid-v1 책 id를 이 기기(localStorage)에 적어 두고, 진열대는 그 id만 묻는다.
 *   40분(30분 결론 + 여유)이 지난 id는 버리고, 결론이 나면 잊는다.
 */
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { isConcluded, pollDelay, type GenerationProgress } from "../report/generationProgress";
import n from "./bookDoneNotice.module.css";

export const BOOK_DONE_COPY = { title: "책이 다 됐어요", open: "펼치기" } as const;
export const MAKING_STORE_KEY = "gyeol.making-books";
export const MAKING_REMEMBER_MS = 40 * 60_000;
/** 진행 요청 하나의 상한(대기 화면 PROGRESS_FETCH_TIMEOUT_MS와 같은 값). */
const FETCH_TIMEOUT_MS = 8_000;
/** 진행 상태를 못 읽는 일이 이만큼 이어지면 묻기를 멈춘다(카드는 지금 글 그대로). */
const UNKNOWN_LIMIT = 3;
const REPORT_ID = /^report_[a-z0-9]{13,64}$/;

type Remembered = Readonly<Record<string, number>>;
/** 기억한 id 중 기한 안의 것(순수, 시험). */
export function freshMaking(v: Remembered, now: number): string[] {
  return Object.entries(v).filter(([id, at]) => REPORT_ID.test(id) && typeof at === "number" && now - at >= 0 && now - at < MAKING_REMEMBER_MS).map(([id]) => id);
}
/** 서재 카드 장 수 글(순수, 시험): paid-v1 · 만드는 중 · 전체 장 수를 알 때만. */
export function liveLabel(p: Pick<GenerationProgress, "book" | "state" | "chapters"> | null): string | null {
  return p && p.book === "paid-v1" && p.state === "making" && p.chapters?.total ? `${Math.min(p.chapters.done, p.chapters.total)}/${p.chapters.total}장` : null;
}

const readStore = (): Record<string, number> => {
  try { const v: unknown = JSON.parse(localStorage.getItem(MAKING_STORE_KEY) ?? "{}"); return v && typeof v === "object" && !Array.isArray(v) ? v as Record<string, number> : {}; } catch { return {}; }
};
const writeStore = (v: Record<string, number>) => {
  try { if (Object.keys(v).length) localStorage.setItem(MAKING_STORE_KEY, JSON.stringify(v)); else localStorage.removeItem(MAKING_STORE_KEY); } catch { /* 저장하지 못하면 진열대 알림만 없다 */ }
};
/** 대기 화면: 만드는 중인 paid-v1 책을 이 기기에 적어 둔다(처음 본 시각). */
export function rememberMaking(reportId: string, now = Date.now()) {
  if (!REPORT_ID.test(reportId)) return;
  const v = readStore();
  if (typeof v[reportId] === "number" && now - v[reportId] < MAKING_REMEMBER_MS) return;
  writeStore({ ...v, [reportId]: now });
}
export function forgetMaking(reportId: string) {
  const v = readStore();
  if (!(reportId in v)) return;
  delete v[reportId]; writeStore(v);
}

export type BookLive = { readonly label: string | null; readonly done: boolean; readonly dismiss: () => void };
/** 만드는 중인 책 하나의 진행을 묻는다. id가 null이면 묻지 않는다. 결론이 나면 멈추고 잊고, onConcluded를 부른다(완성이면 done). */
export function useBookLive(reportId: string | null, onConcluded?: (p: GenerationProgress) => void): BookLive {
  const [label, setLabel] = useState<string | null>(null), [done, setDone] = useState(false);
  const concluded = useRef(onConcluded);
  useEffect(() => { concluded.current = onConcluded; });
  useEffect(() => {
    if (!reportId) return;
    let step = 0, unknown = 0, stopped = false, timer: ReturnType<typeof setTimeout> | null = null, inflight: AbortController | null = null;
    const end = () => { stopped = true; if (timer) clearTimeout(timer); };
    const ask = async () => {
      if (stopped || inflight || document.visibilityState !== "visible") return;
      const controller = new AbortController(); inflight = controller;
      const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
      try {
        const r = await fetch(`/api/reports/${encodeURIComponent(reportId)}/progress`, { cache: "no-store", signal: controller.signal });
        const p = r.ok ? await r.json() as GenerationProgress : null;
        if (stopped) return;
        if (!p || p.state === "unknown") { if (++unknown >= UNKNOWN_LIMIT) end(); return; }
        unknown = 0;
        if (p.book !== "paid-v1") { end(); return; } // v5: 카드 · 알림 그대로
        if (isConcluded(p.state)) {
          end(); forgetMaking(reportId); setLabel(null); if (p.state === "ready") setDone(true);
          concluded.current?.(p); return;
        }
        setLabel(liveLabel(p));
      } catch { /* 다음 차례에 다시 묻는다 */ } finally { clearTimeout(timeout); inflight = null; }
    };
    const loop = async () => { await ask(); if (!stopped) timer = setTimeout(() => void loop(), pollDelay(step++)); };
    const again = () => { if (stopped || document.visibilityState !== "visible") return; step = 0; if (inflight) return; if (timer) clearTimeout(timer); void loop(); };
    void loop();
    document.addEventListener("visibilitychange", again); window.addEventListener("online", again);
    return () => { end(); inflight?.abort(); document.removeEventListener("visibilitychange", again); window.removeEventListener("online", again); };
  }, [reportId]);
  return { label, done, dismiss: () => setDone(false) };
}

/** P-4d 답 1장 4: 알림 자리 = 머리 띠(서재 · 진열대의 main > header) 바로 아래 — 머리 띠 글자를 덮지 않게. 머리 띠가 없거나 화면 위로 지나갔으면 null(CSS 기본 자리, 화면 위 12px). 순수, 시험. */
export function toastTop(headerBottom: number | null | undefined): number | null {
  return typeof headerBottom === "number" && headerBottom > 0 ? Math.round(headerBottom) + 8 : null;
}
/** 화면 위 알림 「책이 다 됐어요 · 펼치기」. 펼치기 = 그 책 주소. */
export function BookDoneToast({ reportId, onClose }: { reportId: string; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const top = toastTop(document.querySelector("main > header")?.getBoundingClientRect().bottom);
    if (top !== null && box.current) box.current.style.top = `${top}px`;
  }, []);
  return <div ref={box} className={n.toast} role="status" data-book-done={reportId}>
    <p><span>{BOOK_DONE_COPY.title}</span><span aria-hidden="true"> · </span><Link href={`/reports/${encodeURIComponent(reportId)}`} data-book-done-open>{BOOK_DONE_COPY.open}</Link></p>
    <button type="button" className={n.close} aria-label="알림 닫기" onClick={onClose}>×</button>
  </div>;
}

function MakingWatch({ reportId, onReady }: { reportId: string; onReady: (id: string) => void }) {
  useBookLive(reportId, p => { if (p.state === "ready") onReady(reportId); });
  return null;
}
/** 진열대: 이 기기의 대기 화면이 적어 둔 만드는 중인 paid-v1 책만 묻고, 완성되면 알림을 띄운다. */
export function ShelfDoneWatch() {
  const [ids, setIds] = useState<readonly string[]>([]), [ready, setReady] = useState<string | null>(null);
  useEffect(() => {
    const v = readStore(), fresh = freshMaking(v, Date.now());
    writeStore(Object.fromEntries(fresh.map(id => [id, v[id]])));
    if (fresh.length) queueMicrotask(() => setIds(fresh));
  }, []);
  return <>{ids.map(id => <MakingWatch key={id} reportId={id} onReady={setReady} />)}{ready ? <BookDoneToast reportId={ready} onClose={() => setReady(null)} /> : null}</>;
}
