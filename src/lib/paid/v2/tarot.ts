/**
 * 운명 카드(MATERIALS-01 §7 · MAT-2a 5) — 카드 표와 「저장된 뽑기」를 화면 값으로 바꾸는 순수 함수. 뽑기 자체(서버 난수)는 tarotDraw.ts(서버 전용)에 있다.
 * 화면은 저장된 카드만 읽는다(다시 뽑기 없음). 사람 데이터로 씨앗을 만들지 않는다 — R-1.3의 책 id 해시 씨앗(tarotOf)은 MAT-2a에서 뺐다.
 * 번호는 라이더-웨이트(8 힘 · 11 정의). 카드 본문 DB(뜻 · 그림 상징 · 올해 · 일 · 연애 · 관계 · 조언)는 src/data/paid/v2/t1-tarot-1~3 — 서버 전용 불러오기(materials.ts)로만 읽는다.
 */
import tarotData from "../../../data/paid/tarot-major.json";

export type TarotCard = { readonly n: number; readonly roman: string; readonly ko: string; readonly en: string; readonly upright: readonly string[]; readonly reversed: readonly string[] };
export const TAROT: readonly TarotCard[] = (tarotData as { cards: TarotCard[] }).cards;

/** 저장된 뽑기 한 번(개발 자료 · 운영은 R-3에서 DB). */
export const TAROT_DRAW_VERSION = "tarot-draw-v1" as const;
export type TarotDraw = { readonly version: typeof TAROT_DRAW_VERSION; readonly n: number; readonly reversed: boolean; readonly drawnAt: string; readonly by: string };
export type TarotShown = { readonly card: TarotCard; readonly reversed: boolean; readonly words: readonly string[]; readonly drawnAt: string };

export function isTarotDraw(x: unknown): x is TarotDraw {
  const d = x as Partial<TarotDraw> | null;
  return !!d && d.version === TAROT_DRAW_VERSION && Number.isInteger(d.n) && d.n! >= 0 && d.n! < TAROT.length && typeof d.reversed === "boolean" && typeof d.drawnAt === "string" && typeof d.by === "string";
}

/** 저장된 뽑기 → 화면 값(카드 · 방향 · 그 방향의 열쇠말). */
export function shownTarot(d: TarotDraw): TarotShown {
  if (!isTarotDraw(d)) throw new Error("저장된 타로 뽑기 꼴이 아님");
  const card = TAROT[d.n];
  return { card, reversed: d.reversed, words: d.reversed ? card.reversed : card.upright, drawnAt: d.drawnAt };
}
