/**
 * PKG-1 02 — 읽는 중 두 번 뽑는 타로(INTERP-01 §44~§47 · TAROT-01 §8). 화면 · 서버가 같이 쓰는 순수 값(클라이언트 안전 — 재료 JSON을 싣지 않는다).
 *  - 자리 두 곳: ① 올해의 카드(4장 · 3장 — 여는 · 고비 · 남는) · ② 답의 카드(11장 나의 한 줄 · 1장). 위기 한 줄이면 ② 뽑기 없음(화면이 자리를 그리지 않는다).
 *  - 정직한 뽑기: 고르는 순간 서버가 그 책에서 아직 안 뽑힌 카드 가운데 하나와 정/역(각 1/2)을 정해 저장한다(tarotStore.ts — 서버 전용). 고른 자리에 미리 정한 카드는 없다.
 *  - 해석은 작가 없이 재료로 조립한다: 자리 틀 한 줄(고정) → 카드 그 방향의 뜻 → ① 「올해」 칸 / ② 그 한 줄 영역 칸 → 계산 다리 한 줄 → (② 만) 「조언」 칸.
 *    ①은 세 장을 잇는 한 문단을 더한다(여는 → 고비 → 남는 — 열쇠말 첫 낱말로 엮는다).
 *  카드 본문(뜻 · 영역 칸 · 조언)과 우리 그림 설명은 서버가 뽑은 카드 한 장 몫만 넘긴다(tarotText.ts — CardSide).
 */
import { TAROT, type TarotCard } from "./tarot";
import type { AreaId, LuckId } from "./fortune";

export type TarotSpot = "year" | "answer";
export const TAROT_SPOTS: readonly TarotSpot[] = ["year", "answer"];
/** 자리마다 장수. */
export const SPOT_SLOTS: Readonly<Record<TarotSpot, number>> = { year: 3, answer: 1 };
/** 자리 카드 이름(카드마다의 뜻). */
export const SLOT_NAME: Readonly<Record<TarotSpot, readonly string[]>> = { year: ["여는 카드", "고비 카드", "남는 카드"], answer: ["답의 카드"] };
/** 자리 틀 한 줄(자리마다 고정 — 해요체). */
export const SLOT_FRAME: Readonly<Record<TarotSpot, readonly string[]>> = {
  year: ["여는 카드는 올해를 여는 기운이에요.", "고비 카드는 올해 넘어서는 것이에요.", "남는 카드는 올해가 지나고 남는 것이에요."],
  answer: ["답의 카드는 나의 한 줄에 카드가 하는 대답이에요."],
};
/** 12장 만든 방법 한 줄(02 §3 — 니다체 고정 글). */
export const TAROT_MADE_LINE = "카드는 고르는 순간 남은 카드에서 무작위로 정해 저장합니다. 다시 열어도 같습니다.";
export const DECK_SIZE = TAROT.length;

/** 저장된 한 장(책 · 자리 · 칸마다 하나). drawnAt은 ISO 시각. */
export type TarotPick = { readonly spot: TarotSpot; readonly slot: number; readonly card: number; readonly reversed: boolean; readonly drawnAt: string };

export const isSpotSlot = (spot: unknown, slot: unknown): spot is TarotSpot =>
  (spot === "year" || spot === "answer") && Number.isInteger(slot) && (slot as number) >= 0 && (slot as number) < SPOT_SLOTS[spot];
export const isTarotPick = (x: unknown): x is TarotPick => {
  const p = x as Partial<TarotPick> | null;
  return !!p && isSpotSlot(p.spot, p.slot) && Number.isInteger(p.card) && p.card! >= 0 && p.card! < DECK_SIZE && typeof p.reversed === "boolean" && typeof p.drawnAt === "string";
};
/** 그 책에서 아직 안 뽑힌 카드(번호 차례). 처음이면 22장, ① 세 장 뒤의 ②는 19장. */
export const remainingCards = (picks: readonly Pick<TarotPick, "card">[]): number[] => {
  const used = new Set(picks.map(p => p.card));
  return TAROT.map(c => c.n).filter(n => !used.has(n));
};
export const pickAt = (picks: readonly TarotPick[], spot: TarotSpot, slot: number): TarotPick | null => picks.find(p => p.spot === spot && p.slot === slot) ?? null;
/** 다음에 채울 칸(고른 차례대로 여는 → 고비 → 남는). 다 찼으면 null. */
export const nextSlot = (picks: readonly TarotPick[], spot: TarotSpot): number | null => {
  for (let i = 0; i < SPOT_SLOTS[spot]; i++) if (!pickAt(picks, spot, i)) return i;
  return null;
};

/** 카드 한 장 그 방향의 본문(서버가 재료에서 뽑은 카드 몫만 넘긴다 — tarotText.ts). art = 우리 그림 설명(tarot-art.json). */
export type CardSide = {
  readonly meaning: string; readonly art: string; readonly year: string; readonly advice: string;
  readonly work: string; readonly love: string; readonly relationships: string; readonly money: string; readonly condition: string;
};
/** 영역 → 카드 칸(annualBrief AREA_CARD_FIELD와 같은 표 — 시험이 맞춰 본다). 변화는 올해(year). */
export const AREA_SIDE_FIELD: Readonly<Record<AreaId, keyof CardSide>> = { work: "work", money: "money", love: "love", people: "relationships", condition: "condition", change: "year" };

/** 화면에 넘기는 한 장(저장된 값 + 그 방향 본문 — 서버가 뽑은 카드 몫만). */
export type ShownPick = { readonly pick: TarotPick; readonly side: CardSide };
/** 뽑기 답(운영 API · 개발 미리보기 같은 꼴). 실패는 값을 지어내지 않는다. */
export type DrawReply =
  | { readonly ok: true; readonly pick: TarotPick; readonly side: CardSide; readonly fresh: boolean }
  | { readonly ok: false; readonly code: "BAD_SLOT" | "FORBIDDEN" | "STORAGE" };

/** 받침 있는 낱말인가(한글 끝 글자 — 「」 · 괄호 · 공백은 건너뛴다). 한글이 아니면 받침 없음으로 본다. */
export const hasBatchim = (w: string): boolean => {
  const c = [...w.replace(/[\s」』)\]"']+$/u, "")].at(-1) ?? "";
  const code = c.charCodeAt(0) - 0xac00;
  return code >= 0 && code <= 11171 && code % 28 !== 0;
};
const josa = (w: string, withB: string, without: string) => `${w}${hasBatchim(w) ? withB : without}`;
/** 「(으)로」: ㄹ 받침은 「로」. */
const ro = (w: string) => { const c = [...w.replace(/[\s」』)\]"']+$/u, "")].at(-1) ?? "", code = c.charCodeAt(0) - 0xac00; return `${w}${code >= 0 && code <= 11171 && code % 28 !== 0 && code % 28 !== 8 ? "으로" : "로"}`; };

/**
 * ① 계산 다리: 올해 TOP 운 가운데 카드 열쇠말과 맞닿는 것(고정 표 — 운의 뜻 fortune LUCKS.mean과 카드 열쇠말 tarot-major.json이 같은 일을 말하는 짝).
 *  표에 없는 짝은 잇지 않는다(억지로 잇지 않음 — 없으면 다리 줄 없음).
 */
export const LUCK_CARD_WORDS: Readonly<Record<LuckId, readonly string[]>> = {
  talent: ["재주를 꺼내 쓰기", "흩어진 재주", "막힌 표현", "키우는 힘", "아름다움", "상상"],
  challenge: ["말이 앞섬", "내 방식 찾기", "낡은 틀이 허물어짐", "틀에 갇힘"],
  steadyMoney: ["든든한 기반", "풍요", "알맞음"],
  chanceMoney: ["기회", "흐름이 바뀜", "가벼운 모험"],
  rank: ["밝은 성취", "완성", "틀과 책임", "질서", "분명한 판단"],
  pressure: ["틀과 책임", "지나친 통제", "참을성", "다스리는 힘"],
  study: ["배움", "믿을 만한 조언", "전통"],
  intuition: ["직감", "깊은 직관", "혼자 깊이 보기", "흐려진 직감", "다른 시각", "상상"],
  peer: ["내 방식 찾기", "의지", "밀고 나가는 힘"],
  rival: ["강한 끌림", "집착", "지나침", "서두름"],
  change: ["한 장의 끝", "정리", "새 장의 시작", "갑작스러운 바뀜", "묵은 것 붙들기", "흐름이 바뀜"],
  bond: ["마음이 맞는 선택", "관계", "엇갈린 마음", "조화"],
  charm: ["아름다움", "기쁨", "활력", "강한 끌림"],
  move: ["앞으로 나아감", "가벼운 모험", "새 출발"],
  helper: ["믿을 만한 조언", "희망", "회복", "부름"],
};
export const sideWords = (card: TarotCard, reversed: boolean): readonly string[] => (reversed ? card.reversed : card.upright);

/** ① 다리 한 줄: TOP 운 차례로 처음 맞닿는 운 · 열쇠말. 없으면 null. */
export function yearBridge(card: TarotCard, reversed: boolean, top: readonly { readonly id: LuckId; readonly name: string }[]): string | null {
  const words = sideWords(card, reversed);
  for (const l of top) {
    const w = LUCK_CARD_WORDS[l.id].find(x => words.includes(x));
    if (w) return `올해 들어오는 ${josa(l.name, "과", "와")} 이 카드의 열쇠말 「${w}」${hasBatchim(w) ? "이" : "가"} 맞닿아요.`;
  }
  return null;
}
/** ② 다리 한 줄: 그 한 줄 영역의 좋은 달(변화는 움직임이 큰 달). */
export function answerBridge(area: { readonly name: string; readonly best: string; readonly months: readonly string[] }): string {
  return area.months.length
    ? `${area.name}의 ${josa(area.best, "은", "는")} ${area.months.join(" · ")}이에요.`
    : `${josa(area.name, "은", "는")} 올해 따로 꼽은 ${josa(area.best, "이", "가")} 없어요.`;
}

/** 한 장 풀이(화면 차례 그대로). advice는 ②만. */
export type TarotReading = {
  readonly spot: TarotSpot; readonly slot: number; readonly slotName: string;
  readonly card: number; readonly roman: string; readonly ko: string; readonly en: string; readonly reversed: boolean;
  readonly frame: string; readonly meaning: string; readonly field: string; readonly bridge: string | null; readonly advice: string | null; readonly art: string;
};
export type ReadingCtx =
  | { readonly spot: "year"; readonly top: readonly { readonly id: LuckId; readonly name: string }[] }
  | { readonly spot: "answer"; readonly area: { readonly id: AreaId; readonly name: string; readonly best: string; readonly months: readonly string[] } };

export function readingOf(pick: TarotPick, side: CardSide, ctx: ReadingCtx): TarotReading {
  if (pick.spot !== ctx.spot) throw new Error("자리와 풀이 맥락이 다름");
  const card = TAROT[pick.card];
  const field = ctx.spot === "year" ? side.year : side[AREA_SIDE_FIELD[ctx.area.id]];
  const bridge = ctx.spot === "year" ? yearBridge(card, pick.reversed, ctx.top) : answerBridge(ctx.area);
  return {
    spot: pick.spot, slot: pick.slot, slotName: SLOT_NAME[pick.spot][pick.slot], card: pick.card, roman: card.roman, ko: card.ko, en: card.en, reversed: pick.reversed,
    frame: SLOT_FRAME[pick.spot][pick.slot], meaning: side.meaning, field, bridge, advice: ctx.spot === "answer" ? side.advice : null, art: side.art,
  };
}

/** 카드 이름 표기: 「XV 악마 · THE DEVIL」(역방향은 화면이 따로 「역방향」 표시). */
export const cardTitle = (n: number): string => { const c = TAROT[n]; return `${c.roman} ${c.ko} · ${c.en}`; };

/** ① 세 장을 잇는 한 문단(여는 → 고비 → 남는). 세 장이 다 있을 때만. 열쇠말 첫 낱말로 엮는다. */
export function yearLink(picks: readonly TarotPick[]): string | null {
  const [a, b, c] = [0, 1, 2].map(i => picks.find(p => p.spot === "year" && p.slot === i));
  if (!a || !b || !c) return null;
  const nameOf = (p: TarotPick) => `${TAROT[p.card].ko}${p.reversed ? "(역방향)" : ""}`;
  const word = (p: TarotPick) => `「${sideWords(TAROT[p.card], p.reversed)[0]}」`;
  return `올해는 여는 카드 ${nameOf(a)}의 ${ro(word(a))} 문을 열고, 고비 카드 ${nameOf(b)}의 ${josa(word(b), "을", "를")} 지나, 남는 카드 ${nameOf(c)}의 ${josa(word(c), "이", "가")} 남는 흐름이에요.`;
}

/** 그림 주소(public/paid/tarot — 뽑힌 카드만 불러온다). */
export const cardImage = (n: number): string => `/paid/tarot/${String(n).padStart(2, "0")}.webp`;
export const CARD_BACK = "/paid/tarot/back.webp";
