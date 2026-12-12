/**
 * 상품별 「장 → 구간 · 칸 자리」 표(INT-1 · LAY-1 · INT-2 · INTERP-01 판 2.2 §1 · §8) — 화면(AnnualV2 장 차례 · 목차 · data-section · 칸이 놓이는 장)과 검사(interpRules)가 이 한 곳을 읽는다.
 *  - 풀이: 값이 말하는 성향 · 특징 · 모습(공감). 해결책 · 처방 문장을 쓰지 않는다.
 *  - 마무리: 그래서 어떻게(조화) — 쓰는 법 · 계획 · 나의 한 줄 답이 모인다. 재료 종류 「쓰는 법 · 조언」은 여기서만 고른다.
 *  - 고정: 작가가 쓰지 않는 글(표지 · 만든 방법). 만든 방법 같은 근거 글은 모두 니다체.
 * LAY-1: 신년 차례 = 판 2(INTERP-01 §8). INT-2: 판 2.2 — 자미 장(올해 네 별)을 명리 장 바로 뒤 3장으로(늘 그린다 — 출생 시간 없음도 「올해 네 별이 하는 일」로).
 * PKG-1 01(INTERP-01 §44 ~ §50 — 타로는 읽는 중 두 번): 0 ~ 12. 4 「올해의 카드」(타로 ① 세 장 — 작가 칸 없음, 재료 조립으로 그린다) · 하반기의 카드(옛 7)는 지움 ·
 *  답의 카드(옛 12) + 나의 한 줄(옛 13) → 11 「나의 한 줄」(한 줄 → 타로 ② → 카드 해석 → 풀이 · 해석 · 조언 · 응원 — 작가 칸은 풀이 · 해석 · 조언 · 응원만) · 만든 방법 14 → 12.
 *  PKG-1 02: 4장은 타로 화면(TarotSpread — 고르는 순간 서버가 뽑는다)이 그린다(drawn true · 작가 칸 없음).
 *  data-ch = 표의 n. 화면에 보이는 장 번호(kicker) · 목차는 그리는 장만 1부터 차례대로(visibleNo).
 * slots = 그 장에 놓이는 글 칸 경로 꼴(읽는 차례대로). 「*」는 마디 하나. 경로 하나에 꼴이 여럿 맞으면 마디가 가장 긴 꼴이 이긴다(「months.cards.*.tip」 > 「months.cards」).
 *  브리프 칸 경로(「months.cards.m3」 · 「flow.steps.natal」)도 같은 표로 장을 찾는다. INT-3: 2장 = 해석 사슬 다섯 단계 + 들어오는 운 다리 한 줄(INTERP-01 §4).
 * inVisual = 시각 자료(목록) 안에 찍히는 칸(굵게 자리를 두지 않는다 — emphasis.chapterBold). unshown = 칸은 있지만 지금 화면이 그리지 않는 칸(R-2에서 정리).
 * 다른 상품(대운 · 종합 · 궁합 …)은 해석 방향(INTERP-01 §12)이 차례로 정해질 때 이 표에 더한다.
 */
export type Section = "풀이" | "마무리" | "고정";
export type ChapterRow = {
  readonly n: number; readonly name: string; readonly section: Section;
  /** 장 머리 질문(해요체 — INTERP-01 §2). 11장(나의 한 줄)은 한 줄 종류마다 화면이 고른다(annualLineQuestion). */
  readonly q: string;
  /** 지금 화면이 그리는가(false = 자리만). */
  readonly drawn: boolean;
  readonly slots: readonly string[];
};

/** 열두 달(fortune 달 key m0 … m12 — 1월(소한)부터 2028년 1월까지 13달)을 상반기(m0 ~ m5 = 1월 ~ 6월) · 하반기(m6 ~ m12)로 가르는 자리. */
export const ANNUAL_HALF = 6;
const MONTHS_N = 13;
const monthCards = (a: number, b: number) => Array.from({ length: b - a }, (_, i) => `months.cards.m${a + i}`);

export const SECTION_TABLE = {
  annual: {
    v2: [
      { n: 0, name: "표지", section: "고정", q: "", drawn: true, slots: ["cover"] },
      { n: 1, name: "한눈에", section: "풀이", q: "올해 무슨 운이 와?", drawn: true, slots: ["glance.lucks", "glance.comfort", "glance.monthBody", "glance.cross"] },
      { n: 2, name: "올해 기운이 내 판에 닿는 법", section: "풀이", q: "왜 그런 운이야?", drawn: true, slots: ["flow.steps.natal", "flow.steps.decade", "flow.steps.year", "flow.steps.touch", "flow.steps.fill", "flow.bridge"] },
      { n: 3, name: "올해 네 별", section: "풀이", q: "올해 네 별은 무엇을 해?", drawn: true, slots: ["ziwei.lead", "ziwei.stars"] },
      { n: 4, name: "올해의 카드", section: "풀이", q: "카드 세 장은 올해를 뭐라고 해?", drawn: true, slots: [] },
      { n: 5, name: "영역별 운", section: "풀이", q: "일 · 돈 · 사랑 · 사람 · 컨디션 · 변화는?", drawn: true, slots: ["areas"] },
      { n: 6, name: "열두 달 상반기", section: "풀이", q: "언제 무엇이 와?", drawn: true, slots: ["months.lead", ...monthCards(0, ANNUAL_HALF)] },
      { n: 7, name: "열두 달 하반기", section: "풀이", q: "남은 반년은?", drawn: true, slots: monthCards(ANNUAL_HALF, MONTHS_N) },
      { n: 8, name: "나와 올해의 결", section: "풀이", q: "올해와 내 성향은 어떻게 맞물려?", drawn: true, slots: ["traits"] },
      { n: 9, name: "올해를 쓰는 법", section: "마무리", q: "그래서 어떻게 써?", drawn: true, slots: ["use.areas", "use.year", "use.self"] },
      { n: 10, name: "올해 계획", section: "마무리", q: "뭐부터 해?", drawn: true, slots: ["plan.lead", "plan.quarters", "months.cards.*.tip", "plan.note"] },
      { n: 11, name: "나의 한 줄", section: "마무리", q: "나의 한 줄은?", drawn: true, slots: ["line"] },
      { n: 12, name: "만든 방법", section: "고정", q: "어떻게 믿어?", drawn: true, slots: ["back"] },
    ],
  },
} as const satisfies Readonly<Record<string, Readonly<Record<string, readonly ChapterRow[]>>>>;

/** 신년 차례(판 2.2 — INTERP-01 §8). 배열 자리 = n. */
export const ANNUAL_CHAPTERS: readonly ChapterRow[] = SECTION_TABLE.annual.v2;
/** 장 이름 → 장 번호(표에 없으면 오류) — 화면 · 검사 · 작가 지시가 숫자를 따로 적지 않게. */
export const annualCh = (name: string): number => { const c = ANNUAL_CHAPTERS.find(x => x.name === name); if (!c) throw new Error(`신년 장 없음: ${name}`); return c.n; };
/** 만든 방법 장(코드 글 — 화면 · 검사). PKG-1: 14 → 12. */
export const MADE_CH: number = annualCh("만든 방법");
/** 나의 한 줄 장(마지막 글 장 — 타로 ② · 작가 풀이 · 해석 · 조언 · 응원). PKG-1: 13 → 11. */
export const LINE_CH: number = annualCh("나의 한 줄");
/** 올해의 카드 장(타로 ① — 작가 칸 없음). */
export const YEAR_CARD_CH: number = annualCh("올해의 카드");
/** 시각 자료(목록) 안에 찍히는 칸 — 9장 「영역별 쓰는 법」 목록(INT-5 use.areas — 영역마다 무엇 × 어떻게) · 10장 분기 체크 목록. */
export const ANNUAL_IN_VISUAL: readonly string[] = ["use.areas", "months.cards.*.tip", "plan.quarters"];
/** 칸은 있지만 화면이 그리지 않는 칸 — 1장 요약 상자 값을 되풀이하는 결론 줄(LAY-1 · R-2에서 칸 정리). */
export const ANNUAL_UNSHOWN: readonly string[] = ["glance.lead", "glance.monthLead"];

const segs = (p: string) => p.split(".");
/** 꼴이 경로의 앞 마디와 맞으면 꼴 마디 수(「*」 = 아무 마디), 아니면 -1. */
const matchLen = (pattern: string, path: string): number => {
  const a = segs(pattern), b = segs(path);
  if (a.length > b.length) return -1;
  return a.every((x, i) => x === "*" || x === b[i]) ? a.length : -1;
};
const hits = (patterns: readonly string[], path: string) => patterns.some(p => matchLen(p, path) >= 0);

export type SlotPlace = { readonly row: ChapterRow; readonly at: number; readonly len: number };
/** 경로 → 놓이는 장 · 그 장 slots 안 자리(읽는 차례). 마디가 가장 긴 꼴이 이긴다. 그리지 않는 칸(unshown) · 표에 없는 머리면 null. */
export function annualSlotPlace(path: string): SlotPlace | null {
  if (hits(ANNUAL_UNSHOWN, path)) return null;
  let best: SlotPlace | null = null;
  for (const row of ANNUAL_CHAPTERS) for (let at = 0; at < row.slots.length; at++) {
    const len = matchLen(row.slots[at], path);
    if (len > 0 && (!best || len > best.len)) best = { row, at, len };
  }
  return best;
}
/** 글 칸 경로(「areas.work.lead」 · 브리프 「months.cards.m3」) → 신년 장. 표에 없는 머리 · 그리지 않는 칸이면 null. */
export const annualChapterOf = (path: string): ChapterRow | null => annualSlotPlace(path)?.row ?? null;
export const isAnnualUnshown = (path: string): boolean => hits(ANNUAL_UNSHOWN, path);
export const isAnnualInVisual = (path: string): boolean => hits(ANNUAL_IN_VISUAL, path);

/** 그리는 장(0 표지 빼고)의 화면 번호 1, 2, 3 … — kicker · 목차가 쓴다. 그리지 않는 장 · 표지는 null. */
export function visibleNo(n: number): number | null {
  const shown = ANNUAL_CHAPTERS.filter(c => c.drawn && c.n > 0);
  const i = shown.findIndex(c => c.n === n);
  return i < 0 ? null : i + 1;
}
export const ANNUAL_NAV: readonly ChapterRow[] = ANNUAL_CHAPTERS.filter(c => c.drawn && c.n > 0);

/**
 * 화면에 놓이는 차례(같은 장 안): 표 slots 자리 → 그 무리의 id 차례(화면이 그리는 차례 — 1장 TOP 3 · 영역 · 성향 · 달) → 칸 파일 차례.
 *  order가 있으면 그 무리 안 id가 order에 없는 칸은 화면에 없다(예: TOP 3 밖 운 한 줄 · 고르지 않은 성향) — shown false.
 *  화면(AnnualV2 굵게 자리)과 검사(interpRules)가 같은 차례로 읽는다.
 */
/** 「ziwei.stars」는 없어도 된다(없으면 칸 파일 차례). */
export type AnnualOrder = Readonly<Record<"glance.lucks" | "areas" | "traits.items" | "months.cards", readonly string[]>> & { readonly "ziwei.stars"?: readonly string[] };
/**
 * 절(문단 하나)의 열쇠(INT-3): 2장 단계(flow.steps.<단계>) · 3장 별(ziwei.stars.<사화>)은 결론 · 해설(3장 시간 없음은 + 네 별 × 내 결) 칸이 화면에서 한 문단이다 — 말투(니다 상한 · 니다는 앞쪽)가
 *  이 열쇠로 칸을 묶는다(R-2.2: 원리 한 줄 칸 why는 지움). 그 밖 칸은 칸 경로 그대로(한 칸 = 한 문단).
 */
export function paraKeyOf(path: string): string {
  const m = /^(flow\.steps\.[a-z]+|ziwei\.stars\.[a-z]+)\./.exec(path);
  return m ? m[1] : path;
}
/** 3장 네 별 차례(사화 차례 — 화록 · 화권 · 화과 · 화기). */
export const ZIWEI_STAR_ORDER: readonly string[] = ["rok", "gwon", "gwa", "gi"];
export function annualOrderOf(v: { readonly top3: readonly { readonly id: string }[]; readonly areas: readonly { readonly id: string }[]; readonly traits: readonly { readonly facet: string }[]; readonly months: readonly { readonly key: string }[]; readonly ziwei?: { readonly rows: readonly { readonly mutagen: string }[] } }): AnnualOrder {
  return { "glance.lucks": v.top3.map(l => l.id), areas: v.areas.map(a => a.id), "traits.items": v.traits.map(t => t.facet), "months.cards": v.months.map(m => m.key), "ziwei.stars": v.ziwei ? v.ziwei.rows.map(r => r.mutagen) : ZIWEI_STAR_ORDER };
}
export type Placed<X extends { readonly path: string }> = X & { readonly ch: ChapterRow; readonly shown: boolean };
export function annualReadingOrder<X extends { readonly path: string }>(texts: readonly X[], order?: AnnualOrder): Placed<X>[] {
  const groups = order ? (Object.entries(order).filter(([, ids]) => ids !== undefined) as [string, readonly string[]][]) : [];
  const rank = (path: string): number | null => {
    for (const [g, ids] of groups) if (path.startsWith(`${g}.`)) { const i = ids.indexOf(segs(path)[segs(g).length]); return i < 0 ? null : i; }
    return 0;
  };
  return texts
    .map((t, i) => ({ t, i, p: annualSlotPlace(t.path), r: rank(t.path) }))
    .filter((x): x is typeof x & { p: SlotPlace } => x.p !== null)
    .sort((a, b) => a.p.row.n - b.p.row.n || a.p.at - b.p.at || (a.r ?? 1e9) - (b.r ?? 1e9) || a.i - b.i)
    .map(x => ({ ...x.t, ch: x.p.row, shown: x.r !== null }));
}
