"use client";
/**
 * PKG-1 02 — 책 한 권의 타로 뽑기 상태(① · ② 두 자리가 같이 쓴다 — ① 뒤의 ②는 남은 19장). 가벼운 조각(책 전체를 감싼다).
 * 무거운 자리 화면(TarotSpread — 부채 · 연출 · 카드 표)은 TarotSpot이 따로 나뉜 조각으로 불러온다.
 *  - initial = 서버가 읽은 저장값(다시 열기 — 연출 없음) · draw = 뽑기(개발 미리보기 서버 함수) · reportId = 운영 API(책 열람과 같은 확인 뒤).
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { DrawReply, ShownPick, TarotSpot } from "../../../lib/paid/v2/tarotSpread";

export type TarotDrawFn = (spot: TarotSpot, slot: number) => Promise<DrawReply>;
type Shared = { readonly picks: readonly ShownPick[]; readonly draw: TarotDrawFn | null; add(p: ShownPick): void };
const TarotCtx = createContext<Shared>({ picks: [], draw: null, add: () => {} });

/** 운영: 책 열람과 같은 확인 뒤의 API(같은 출처 · JSON). 답 꼴이 틀리면 저장 실패로 본다. */
const apiDraw = (reportId: string): TarotDrawFn => async (spot, slot) => {
  try {
    const r = await fetch(`/api/reports/${encodeURIComponent(reportId)}/tarot`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ spot, slot }), cache: "no-store" });
    const j = (await r.json()) as DrawReply;
    return j && typeof j === "object" && "ok" in j ? j : { ok: false, code: "STORAGE" };
  } catch { return { ok: false, code: "STORAGE" }; }
};

/** 책 한 권의 뽑기 상태(① · ② 두 자리가 같이 쓴다 — ① 뒤의 ②는 남은 19장). initial = 서버가 읽은 저장값(다시 열기). */
export function TarotProvider({ initial, draw, reportId, children }: { initial?: readonly ShownPick[]; draw?: TarotDrawFn; reportId?: string; children?: ReactNode }) {
  const [picks, setPicks] = useState<readonly ShownPick[]>(initial ?? []);
  const fn = useMemo<TarotDrawFn | null>(() => draw ?? (reportId ? apiDraw(reportId) : null), [draw, reportId]);
  const add = useCallback((p: ShownPick) => setPicks(cur => (cur.some(x => x.pick.spot === p.pick.spot && x.pick.slot === p.pick.slot) ? cur : [...cur, p])), []);
  // 운영에서 저장값을 따로 받지 않았으면 한 번 읽는다(다시 열기).
  useEffect(() => {
    if (initial || !reportId) return;
    let dead = false;
    fetch(`/api/reports/${encodeURIComponent(reportId)}/tarot`, { cache: "no-store" }).then(r => r.json()).then((j: { ok?: boolean; picks?: ShownPick[] }) => {
      if (!dead && j?.ok && Array.isArray(j.picks)) setPicks(cur => [...cur, ...j.picks!.filter(p => !cur.some(x => x.pick.spot === p.pick.spot && x.pick.slot === p.pick.slot))]);
    }).catch(() => {});
    return () => { dead = true; };
  }, [initial, reportId]);
  const value = useMemo(() => ({ picks, draw: fn, add }), [picks, fn, add]);
  return <TarotCtx.Provider value={value}>{children}</TarotCtx.Provider>;
}

/** 자리 화면이 읽는 뽑기 상태. */
export const useTarot = () => useContext(TarotCtx);
