import "server-only";
/**
 * PKG-1 02 §3 · §4 — 타로 뽑기 저장(서버 전용). 운영 = paid_book_tarot_draws(service_role만 · RLS 켬 · 정책 없음), 개발 미리보기 = 같은 인터페이스의 메모리 저장소.
 *  - 정직한 뽑기: 고르는 순간 그 책에서 아직 안 뽑힌 카드 가운데 하나와 정/역(각 1/2)을 서버 난수(node:crypto randomInt — 편향 없는 거절 표본)로 정한다.
 *    사람 데이터 · 책 id로 씨앗을 만들지 않는다. 고른 자리(부채의 몇 번째 카드)는 결과에 쓰지 않는다 — 미리 정해 둔 카드가 없다.
 *  - 한 번 저장하면 그대로: 같은 자리 · 칸을 다시 누르면 저장된 값을 돌려준다(두 번 눌러도 하나만 저장 — 기본키 report_id · spot · slot).
 *  - 한 책에 같은 카드 없음: 저장 직전 다른 요청이 같은 카드를 먼저 저장했으면(유일 제약 report_id · card) 남은 카드에서 다시 고른다.
 */
import { randomInt } from "node:crypto";
import { DECK_SIZE, isSpotSlot, isTarotPick, pickAt, remainingCards, type TarotPick, type TarotSpot } from "./tarotSpread";

/** [0, max) 정수. 시험만 바꿔 끼운다. */
export type RandInt = (maxExclusive: number) => number;
export const cryptoInt: RandInt = max => randomInt(max);

export type InsertResult = "ok" | "slot_taken" | "card_taken";
export interface TarotStore {
  list(reportId: string): Promise<TarotPick[]>;
  insert(reportId: string, pick: TarotPick): Promise<InsertResult>;
}

/** 메모리 저장소(개발 미리보기 · 시험). 서버 프로세스가 살아 있는 동안 같은 책은 같은 값. */
export function memoryTarotStore(rows: Map<string, TarotPick[]> = new Map()): TarotStore {
  return {
    async list(reportId) { return [...(rows.get(reportId) ?? [])]; },
    async insert(reportId, pick) {
      const cur = rows.get(reportId) ?? [];
      if (pickAt(cur, pick.spot, pick.slot)) return "slot_taken";
      if (cur.some(p => p.card === pick.card)) return "card_taken";
      rows.set(reportId, [...cur, pick]);
      return "ok";
    },
  };
}

/** 남은 카드 가운데 하나 · 정/역 각 1/2. */
export function drawCard(picks: readonly TarotPick[], rand: RandInt = cryptoInt): { card: number; reversed: boolean } {
  const left = remainingCards(picks);
  if (!left.length) throw new Error("남은 카드 없음");
  const i = rand(left.length), r = rand(2);
  if (!Number.isInteger(i) || i < 0 || i >= left.length || (r !== 0 && r !== 1)) throw new Error("난수 범위 밖");
  return { card: left[i], reversed: r === 1 };
}

export type DrawOutcome = { readonly pick: TarotPick; readonly fresh: boolean; readonly picks: readonly TarotPick[] };
/** 한 자리 · 칸 뽑기. 이미 있으면 그 값(fresh false). */
export async function drawSlot(store: TarotStore, reportId: string, spot: TarotSpot, slot: number, rand: RandInt = cryptoInt, now: () => Date = () => new Date()): Promise<DrawOutcome> {
  if (!isSpotSlot(spot, slot)) throw new Error("자리 · 칸이 아님");
  for (let attempt = 0; attempt < DECK_SIZE; attempt++) {
    const picks = await store.list(reportId), have = pickAt(picks, spot, slot);
    if (have) return { pick: have, fresh: false, picks };
    const { card, reversed } = drawCard(picks, rand);
    const pick: TarotPick = { spot, slot, card, reversed, drawnAt: now().toISOString() };
    const r = await store.insert(reportId, pick);
    if (r === "ok") return { pick, fresh: true, picks: [...picks, pick] };
    // slot_taken: 다른 요청이 먼저 저장 → 다음 돌림에서 그 값을 돌려준다. card_taken: 남은 카드에서 다시.
  }
  throw new Error("뽑기 저장 실패");
}

/** 운영 저장소(service_role 클라이언트). 표: paid_book_tarot_draws(report_id · spot · slot · card · reversed · drawn_at). */
type Db = { from(t: string): {
  select(cols: string): { eq(c: string, v: string): PromiseLike<{ data: unknown[] | null; error: { message: string } | null }> };
  insert(row: Record<string, unknown>): PromiseLike<{ error: { code?: string; message: string; details?: string } | null }>;
} };
export const TAROT_TABLE = "paid_book_tarot_draws";
export function supabaseTarotStore(db: Db): TarotStore {
  return {
    async list(reportId) {
      const { data, error } = await db.from(TAROT_TABLE).select("spot,slot,card,reversed,drawn_at").eq("report_id", reportId);
      if (error) throw new Error(`타로 읽기 실패: ${error.message}`);
      return (data ?? []).map(r => { const x = r as { spot: string; slot: number; card: number; reversed: boolean; drawn_at: string }; return { spot: x.spot, slot: x.slot, card: x.card, reversed: x.reversed, drawnAt: x.drawn_at }; }).filter(isTarotPick);
    },
    async insert(reportId, p) {
      const { error } = await db.from(TAROT_TABLE).insert({ report_id: reportId, spot: p.spot, slot: p.slot, card: p.card, reversed: p.reversed, drawn_at: p.drawnAt });
      if (!error) return "ok";
      // 유일 제약 이름으로 가른다(책 id 글자에 「card」가 들어 있어도 헷갈리지 않게): 카드 = paid_book_tarot_draws_card_key, 그 밖(기본키) = 자리.
      if (error.code === "23505") return /paid_book_tarot_draws_card_key/.test(`${error.message} ${error.details ?? ""}`) ? "card_taken" : "slot_taken";
      throw new Error(`타로 저장 실패: ${error.message}`);
    },
  };
}
