import "server-only";
/**
 * PKG-1 02 §4 — 타로 뽑기 · 읽기 서버 한 곳. 운영 API(/api/reports/[reportId]/tarot — 책 열람과 같은 canReadPurchasedBook 뒤)와
 * 개발 미리보기(/dev/book-v2 서버 함수 — 메모리 저장소)가 같은 함수를 쓴다. 화면에는 뽑힌 카드 몫(CardSide)만 넘긴다.
 */
import { drawSlot, type RandInt, cryptoInt, type TarotStore } from "./tarotStore";
import { cardSide } from "./tarotText";
import { isSpotSlot, type DrawReply, type ShownPick, type TarotPick } from "./tarotSpread";
export type { DrawReply, ShownPick };

export const shownOf = (pick: TarotPick): ShownPick => ({ pick, side: cardSide(pick.card, pick.reversed) });

/** 그 책의 저장된 카드 전부(뽑은 차례 — 자리 · 칸 차례로 정렬). */
export async function listShown(store: TarotStore, reportId: string): Promise<ShownPick[]> {
  const picks = await store.list(reportId);
  return [...picks].sort((a, b) => (a.spot === b.spot ? a.slot - b.slot : a.spot === "year" ? -1 : 1)).map(shownOf);
}

/** 한 자리 · 칸 뽑기(이미 있으면 그 값). 자리 · 칸이 틀리면 BAD_SLOT, 저장 실패는 STORAGE(값을 지어내지 않는다). */
export async function drawShown(store: TarotStore, reportId: string, spot: unknown, slot: unknown, rand: RandInt = cryptoInt): Promise<DrawReply> {
  if (!isSpotSlot(spot, slot)) return { ok: false, code: "BAD_SLOT" };
  try {
    const r = await drawSlot(store, reportId, spot, slot as number, rand);
    return { ok: true, pick: r.pick, side: cardSide(r.pick.card, r.pick.reversed), fresh: r.fresh };
  } catch {
    return { ok: false, code: "STORAGE" };
  }
}
