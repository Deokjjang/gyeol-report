/**
 * 신년운 2027 화면 값(R-1.3, PAID-REDESIGN-02 §5) — 저장된 세운 책 한 권(reader-fixtures --mock 결과) + 글 칸 → 화면이 그리는 값. 순수 함수, 서버에서만 부른다(DB · 외부 호출 0).
 * 운 · 세기 · 히트맵 · 좋은 달은 fortune.ts가 엔진 값으로 계산하고(MAT-2a.1: 영역 세기는 영역 기준선 · 좋은 달 · 쉬어 갈 달은 비기면 목록), 원국 · 측정 · MBTI · 계산 기준 줄은 책의 결과지(draft.sheet, 코드 표)에서 읽는다.
 * 책의 달 표(draft.facts, timeline.ts 코드 표)는 엔진 관계 값(unit.engine.relations)과 맞는지 대조만 한다(factsCheck — 시험이 0건을 본다).
 * 운명 카드는 저장된 뽑기(TarotDraw)만 읽는다(MAT-2a — 책 id 해시 씨앗은 뺐다).
 * MAT-3.1(SELECT-02 §2.2): 나의 한 줄(검증된 입력 — annualInput)을 받아 7장 그림(한 줄 영역의 세기 · 좋은 달 · 쉬어 갈 달 · 닿는 운) · 8장 카드 칸 · 9장 다시 부를 분기를 만든다.
 *  고객의 한 줄 글자는 그대로 넘긴다(화면이 React 글자로 찍는다 — HTML로 해석하지 않음). 위기 한 줄이면 7장은 고정 안내 글(lineText), 8 · 9장은 한 줄과 잇지 않는다.
 */
import { computeFortune, fortuneInputOf, rulesTable, areaLevelOf, LUCK_OF, AREAS, TEN_GOD_KO, TEN_GOD_LUCK, charKo, type Fortune, type FortuneUnit, type UnitLuck, type NatalPillars, type AreaId, type Level } from "./fortune";
import { FACET_IDS, FACET_TEXT, type FacetId } from "../measure/snapshot";
import { leanBand, leanPct } from "../measure/read";
import { GROUP_GODS } from "../products/common";
import { getTenGod } from "../../saju/tenGods";
import { STEM_ELEMENT, BRANCH_MAIN_ELEMENT, HIDDEN_STEMS } from "../../saju/constants";
import { getAnnualPillar } from "../../saju/detections/timeline";
import type { ChartPosition } from "../../saju/detections/types";
import type { EarthlyBranch, HeavenlyStem, Pillar, TenGod } from "../../saju/types";
import { hash32 } from "../../mirror/hash";
import { shownTarot, type TarotDraw, type TarotShown } from "./tarot";
import type { AnnualSlots } from "./annualSlots";
import type { AnnualLine } from "./annualInput";
import { CRISIS_GUIDE, DECISION_NOTE } from "./lineText";
import { crisisOf } from "./lineWords";
import { ziweiViewOf, type AnnualZiwei, type ZiweiView } from "./ziwei";
import type { Element } from "./tokens";

/** 저장된 세운 책에서 읽는 것만. */
export type AnnualBookLike = {
  readonly id: string; readonly createdAtIso?: string;
  readonly draft: { readonly title: string; readonly callName: string; readonly sheet: readonly string[]; readonly facts: readonly string[] };
  readonly evidencePacket: { readonly fixture?: { readonly spec?: string; readonly asOf?: string }; readonly generatedAt?: string };
};

// ---------- 결과지(코드 표) 읽기 ----------
const cellsOf = (line: string) => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map(c => c.trim());
const section = (sheet: readonly string[], head: RegExp): string[] => {
  const i = sheet.findIndex(l => head.test(l));
  if (i < 0) return [];
  const out: string[] = [];
  for (const l of sheet.slice(i + 1)) { if (/^#{2,3}\s/.test(l)) break; out.push(l); }
  return out;
};
const HAN_STEMS = "甲乙丙丁戊己庚辛壬癸", HAN_BRANCHES = "子丑寅卯辰巳午未申酉戌亥";
/** 만세력 표의 천간 · 지지 줄(연주 · 월주 · 일주 · 시주). 시주가 「—」면 null(시간 모름). */
export function natalOf(sheet: readonly string[]): NatalPillars {
  const rows = section(sheet, /^###\s.*만세력/);
  const stems = cellsOf(rows.find(l => /^\|\s*천간\s*\|/.test(l)) ?? "").slice(1), branches = cellsOf(rows.find(l => /^\|\s*지지\s*\|/.test(l)) ?? "").slice(1);
  const p = (i: number): Pillar | null => (HAN_STEMS.includes(stems[i]) && HAN_BRANCHES.includes(branches[i]) ? { stem: stems[i] as HeavenlyStem, branch: branches[i] as EarthlyBranch } : null);
  const [year, month, day, hour] = [p(0), p(1), p(2), p(3)];
  if (!year || !month || !day) throw new Error("결과지에 원국(만세력 표)이 없음");
  return { year, month, day, hour };
}
export type MeasureRow = { readonly facet: FacetId; readonly me: number; readonly friend: number | null };
/** 측정 20면 표: 면 이름 → 나 % · 남 %(「(나만)」이면 null). */
export function measureOf(sheet: readonly string[]): MeasureRow[] {
  const byName = new Map(FACET_IDS.map(f => [FACET_TEXT[f].name, f] as const));
  return section(sheet, /^###\s.*측정 20면/).flatMap(l => {
    const c = cellsOf(l), f = byName.get(c[0]);
    if (!f || !/^\d+%$/.test(c[3] ?? "")) return [];
    return [{ facet: f, me: Number(c[3].slice(0, -1)), friend: /^\d+%$/.test(c[4] ?? "") ? Number(c[4].slice(0, -1)) : null }];
  });
}
const summaryCell = (sheet: readonly string[], key: string) => cellsOf(sheet.find(l => new RegExp(`^\\|\\s*${key}\\s*\\|`).test(l)) ?? "")[1] ?? null;

// ---------- 달 표(코드 표) 대조 ----------
const FACT_HAP = /천간합|육합|삼합|방합/;
const ENGINE_HAP = new Set(["STEM_HAP", "YUKHAP", "SAMHAP", "BANGHAP"]);
/** draft.facts 달 표와 엔진 값(십성 · 합 · 충 · 형 건수 — unit.engine.relations, 겹침 규칙 전의 엔진 건수)이 맞는지. 틀린 줄 목록(빈 목록이면 맞음). 파 · 해 · 원진은 운 계산에 쓰지 않아 대조하지 않는다. */
export function factsCheck(facts: readonly string[], f: Fortune): string[] {
  const rows = facts.filter(l => /^\|\s*(\*\*)?\d/.test(l)).map(cellsOf);
  const units = [f.yearUnit, ...f.months], out: string[] = [];
  if (rows.length !== units.length) out.push(`줄 수 ${rows.length} ≠ 계산 ${units.length}`);
  rows.forEach((c, i) => {
    const u = units[i]; if (!u) return;
    const rel = (c[5] ?? "").split(" · ").map(x => x.trim()).filter(Boolean);
    const cnt = { hap: rel.filter(x => FACT_HAP.test(x)).length, chung: rel.filter(x => /와 충$/.test(x)).length, hyeong: rel.filter(x => /와 형$/.test(x)).length };
    const rs = u.engine.relations, mine = { hap: rs.filter(r => ENGINE_HAP.has(r.kind)).length, chung: rs.filter(r => r.kind === "CHUNG").length, hyeong: rs.filter(r => r.kind === "HYEONG").length };
    const want = [c[2], TEN_GOD_KO[u.stemGod], TEN_GOD_KO[u.branchGod]], got = [u.ganjiKo, c[3], c[4]];
    if (want[0] !== got[0] || want[1] !== got[1] || want[2] !== got[2]) out.push(`${c[0]}: 표 ${c[2]} ${c[3]} ${c[4]} ≠ 계산 ${u.ganjiKo} ${TEN_GOD_KO[u.stemGod]} ${TEN_GOD_KO[u.branchGod]}`);
    if (cnt.hap !== mine.hap || cnt.chung !== mine.chung || cnt.hyeong !== mine.hyeong) out.push(`${c[0]}: 표 합 ${cnt.hap} · 충 ${cnt.chung} · 형 ${cnt.hyeong} ≠ 계산 ${mine.hap} · ${mine.chung} · ${mine.hyeong}`);
  });
  return out;
}

// ---------- 6장: 올해와 맞물리는 성향 셋 ----------
/** timeline.ts GROUP_FACETS와 같은 표(십성 묶음 → 측정 면). 같은지는 시험이 timeline.ts 원문과 대조한다. */
export const GROUP_FACETS: Readonly<Record<string, readonly FacetId[]>> = { PEER: ["lead", "drive", "guard"], OUTPUT: ["emo", "imag", "mood"], WEALTH: ["gain", "guard", "plan"], OFFICER: ["worry", "plan", "trust"], RESOURCE: ["inq", "sense"] };
const groupOf = (tg: TenGod) => Object.entries(GROUP_GODS).find(([, gs]) => gs.includes(tg))![0];
export type Trait = { readonly facet: FacetId; readonly name: string; readonly desc: string; readonly me: number; readonly friend: number | null; readonly from: string };
/**
 * 규칙: 올해 천간 십성 묶음에서 뚜렷한 면 둘 + 지지 본기 십성 묶음에서 뚜렷한 면 하나(이미 고른 면은 건너뜀).
 * 뚜렷함 = 기운 쪽 %(leanPct)가 큰 순, 같으면 묶음 표 차례. 가운데(균형 41~59%)는 뺀다. 묶음에 고를 면이 모자라면 다른 묶음에서 채우지 않는다(셋보다 적을 수 있다).
 */
export function traitsOf(rows: readonly MeasureRow[], stemGod: TenGod, branchGod: TenGod): Trait[] {
  const by = new Map(rows.map(r => [r.facet, r] as const)), picked: Trait[] = [];
  /** from = 그 면을 고른 올해 운(운 이름 + 십성 한 번 — 02 §3.2). 「묶음」은 코드 안 말이라 화면에 쓰지 않는다. */
  const take = (tg: TenGod, n: number) => {
    const g = groupOf(tg);
    const cands = GROUP_FACETS[g].map(f => by.get(f)).filter((r): r is MeasureRow => !!r && leanBand(r.me) !== "balance" && !picked.some(p => p.facet === r.facet))
      .map((r, i) => ({ r, i })).sort((a, b) => leanPct(b.r.me) - leanPct(a.r.me) || a.i - b.i).slice(0, n);
    for (const { r } of cands) {
      const plus = r.me >= 50;
      picked.push({ facet: r.facet, name: FACET_TEXT[r.facet].name, desc: plus ? FACET_TEXT[r.facet].high : FACET_TEXT[r.facet].low, me: leanPct(r.me),
        friend: r.friend === null ? null : plus ? r.friend : 100 - r.friend, from: `올해 ${LUCK_OF[TEN_GOD_LUCK[tg]].name}(${TEN_GOD_KO[tg]})` });
    }
  };
  take(stemGod, 2); take(branchGod, 1);
  return picked;
}

// ---------- 화면 값 ----------
const EL: Readonly<Record<string, Element>> = { WOOD: "wood", FIRE: "fire", EARTH: "earth", METAL: "metal", WATER: "water" };
export type Touch = { readonly kind: "hap" | "chung" | "hyeong"; readonly name: string; readonly layer: "stem" | "branch" };
export type NatalCol = {
  readonly key: ChartPosition; readonly label: string; readonly me: boolean; readonly stem: string; readonly stemKo: string; readonly stemEl: Element;
  readonly branch: string; readonly branchKo: string; readonly branchEl: Element; readonly topGod: string; readonly botGod: string; readonly touches: readonly Touch[];
};
export type MonthView = FortuneUnit & { readonly termLine: string; readonly ganjiLine: string; readonly before: string | null; readonly top: readonly UnitLuck[]; readonly isBest: boolean; readonly isRest: boolean };
export type AnnualView = {
  readonly id: string; readonly seed: number; readonly callName: string; readonly title: string; readonly asOf: string; readonly year: number;
  readonly slots: AnnualSlots; readonly fortune: Fortune;
  readonly yearPillar: { readonly ganji: string; readonly ko: string; readonly stemEl: Element; readonly branchEl: Element; readonly stemGod: string; readonly branchGod: string; readonly stemLuck: string; readonly branchLuck: string; readonly startKst: string; readonly term: string };
  readonly natal: readonly NatalCol[]; readonly hasHour: boolean;
  readonly top3: readonly UnitLuck[]; readonly otherLucks: readonly UnitLuck[];
  /** 가장 좋은 달 · 쉬어 갈 달 — 비기면 모두(최대 3, 달 차례). 없으면 빈 목록. */
  readonly best: readonly MonthView[]; readonly rest: readonly MonthView[];
  readonly months: readonly MonthView[];
  readonly heat: { readonly cols: readonly { readonly id: AreaId; readonly name: string }[]; readonly rows: readonly { readonly key: string; readonly label: string; readonly cells: readonly { readonly n: number; readonly level: Level }[]; readonly best: boolean; readonly rest: boolean }[] };
  /** bests = 영역의 좋은 달(변화는 움직임이 큰 달) — 비기면 모두(최대 3), 달마다 그 영역 근거 줄. */
  readonly areas: readonly (Fortune["areas"][number] & { readonly bests: readonly { readonly month: MonthView; readonly lines: readonly string[] }[]; readonly lines: readonly string[] })[];
  readonly traits: readonly Trait[];
  readonly tarot: TarotShown;
  readonly quarters: readonly { readonly label: string; readonly keys: readonly string[] }[];
  readonly rules: ReturnType<typeof rulesTable>;
  readonly made: { readonly mbti: string | null; readonly friends: string | null; readonly chartLine: string | null; readonly facets: number };
  readonly factsProblems: readonly string[];
  /** 7 · 8 · 9장 나의 한 줄(입력이 없으면 null — 그때 7장은 비운다). */
  readonly line: LineView | null;
  /** 3장 올해 네 별(INT-2): 발행 때 고정한 자미 값(AnnualZiwei)의 화면 값. 출생 시간 없음이면 hasChart false(궁 · 유년 명궁 · 명반 없음). */
  readonly ziwei: ZiweiView;
};
export type LineView = {
  readonly kind: AnnualLine["kind"];
  /** 고객의 한 줄(가린 뒤) — 화면은 자기 칸에 글자 그대로 찍는다. 생성 글에는 넣지 않는다. */
  readonly text: string;
  readonly area: AnnualView["areas"][number];
  readonly rest: readonly MonthView[];
  readonly crisis: boolean;
  /** 위기 한 줄의 고정 안내 글(위기가 아니면 null). */
  readonly guide: readonly string[] | null;
  /** 의료 · 법률 · 투자 결정 한 줄의 고정 꼬리(아니면 null). */
  readonly note: string | null;
  /** 9장에서 한 줄을 다시 부르는 분기(quarters 차례) — 그 영역 좋은 달이 처음 드는 분기. 위기 · 좋은 달 없음이면 null. */
  readonly recall: number | null;
};

/** 9장 분기 자르기(달 13개: 3 · 3 · 3 · 4) — 화면과 브리프(나의 한 줄 다시 부르기)가 같은 자르기를 쓴다. */
export const quarterCuts = (n: number): readonly (readonly [number, number])[] => [[0, 3], [3, 6], [6, 9], [9, n]];
/** 한 줄을 다시 부를 분기: 그 영역 좋은 달이 처음 드는 분기(달 차례). 브리프 recallOf와 같은 규칙(시험이 둘을 맞춰 본다). */
export const recallQuarterOf = (monthKeys: readonly string[], bestKeys: readonly string[]): number | null => {
  const i = quarterCuts(monthKeys.length).findIndex(([a, b]) => monthKeys.slice(a, b).some(k => bestKeys.includes(k)));
  return i < 0 ? null : i;
};
/** 저장된 자미 값이 이 책 것인지(해 · 출생 시간 유무). */
const ziweiMismatch = (z: AnnualZiwei, year: number, hasHour: boolean): string[] => [
  ...(z.year !== year ? [`자미 값 해 ${z.year} ≠ 책 해 ${year}`] : []),
  ...(z.hasChart !== hasHour ? [`자미 값 명반 ${z.hasChart ? "있음" : "없음"} ≠ 책 출생 시간 ${hasHour ? "있음" : "없음"}`] : []),
];
const POS_LABEL: Readonly<Record<ChartPosition, string>> = { hour: "시주", day: "일주 · 나", month: "월주", year: "연주" };
const kstDate = (iso: string) => `${iso.slice(0, 4)}.${iso.slice(5, 7)}.${iso.slice(8, 10)}`;

/** ziwei = 발행 때 고정한 자미 값(v2-ziwei-fix — 화면은 다시 계산하지 않는다). 책 해 · 출생 시간 유무와 어긋나면 factsProblems에 남긴다. */
export function buildAnnualView(book: AnnualBookLike, slots: AnnualSlots, tarot: TarotDraw, line: AnnualLine | null, ziwei: AnnualZiwei): AnnualView {
  const sheet = book.draft.sheet, natal = natalOf(sheet), spec = book.evidencePacket.fixture?.spec ?? "";
  const year = Number(/:(\d{4})$/.exec(spec)?.[1] ?? /(\d{4})/.exec(book.draft.title)?.[1]);
  const fortune = computeFortune(fortuneInputOf(natal, year)), y = fortune.yearUnit, dm = natal.day.stem;
  const prevYear = getAnnualPillar(year - 1);

  const monthView = (u: FortuneUnit): MonthView => ({
    ...u, termLine: `${u.term}부터`, ganjiLine: `${u.ganjiKo}월`,
    before: u.startKst < y.startKst ? `입춘 전 · 올해 운은 아직 ${year - 1} ${charKo(prevYear.stem)}${charKo(prevYear.branch)}년` : null,
    top: u.lucks.slice(0, 2), isBest: fortune.best.includes(u.key), isRest: fortune.rest.includes(u.key),
  });
  const months = fortune.months.map(monthView), byKey = new Map(months.map(m => [m.key, m] as const));

  const touchesOf = (pos: ChartPosition): Touch[] => y.signals.flatMap(s => (s.kind === "hap" || s.kind === "chung" || s.kind === "hyeong") && s.at.includes(pos)
    ? [{ kind: s.kind, name: s.text.split(" · ").at(-1)!, layer: /천간합/.test(s.text) ? "stem" as const : "branch" as const }] : []);
  const cols: NatalCol[] = (["hour", "day", "month", "year"] as const).flatMap(k => {
    const p = natal[k]; if (!p) return [];
    const main = HIDDEN_STEMS[p.branch].find(h => h.kind === "MAIN")!.stem;
    return [{ key: k, label: POS_LABEL[k], me: k === "day", stem: p.stem, stemKo: charKo(p.stem), stemEl: EL[STEM_ELEMENT[p.stem]], branch: p.branch, branchKo: charKo(p.branch), branchEl: EL[BRANCH_MAIN_ELEMENT[p.branch]],
      topGod: k === "day" ? "나" : TEN_GOD_KO[getTenGod(dm, p.stem)], botGod: TEN_GOD_KO[getTenGod(dm, main)], touches: touchesOf(k) }];
  });

  const quarters = quarterCuts(months.length).map(([a, b]) => {
    const ms = months.slice(a, b);
    return { label: `${ms[0].label} ~ ${ms.at(-1)!.label}`, keys: ms.map(m => m.key) };
  });

  const rows = measureOf(sheet);
  const areas = fortune.areas.map(a => {
    const inArea = (u: FortuneUnit) => u.signals.filter(s => (s.areas[a.id] ?? 0) > 0).map(s => s.text);
    return { ...a, bests: a.bestMonths.map(k => { const month = byKey.get(k)!; return { month, lines: inArea(month) }; }), lines: inArea(y) };
  });
  const lineArea = line ? areas.find(a => a.id === line.area)! : null;
  // 위기 안전망(SELECT-03 §1): 브리프와 같은 판정(lineWords crisisOf) — 정상 흐름에서는 주문서에서 막혀 닿지 않는다.
  const crisis = line ? crisisOf(line) : false;
  const lineView: LineView | null = line && lineArea ? {
    kind: line.kind, text: line.text, area: lineArea, rest: fortune.rest.map(k => byKey.get(k)!), crisis,
    guide: crisis ? CRISIS_GUIDE : null, note: !crisis && line.decision ? DECISION_NOTE[line.decision] : null,
    recall: crisis ? null : recallQuarterOf(months.map(m => m.key), lineArea.bestMonths),
  } : null;
  return {
    id: book.id, seed: hash32(book.id), callName: book.draft.callName, title: book.draft.title,
    asOf: book.evidencePacket.fixture?.asOf ?? (book.createdAtIso ?? "").slice(0, 10), year, slots, fortune,
    yearPillar: { ganji: y.ganji, ko: y.ganjiKo, stemEl: EL[STEM_ELEMENT[y.pillar.stem]], branchEl: EL[BRANCH_MAIN_ELEMENT[y.pillar.branch]], stemGod: TEN_GOD_KO[y.stemGod], branchGod: TEN_GOD_KO[y.branchGod],
      stemLuck: LUCK_OF[y.signals[0].luck!].name, branchLuck: LUCK_OF[y.signals[1].luck!].name, startKst: kstDate(y.startKst), term: y.term },
    natal: cols, hasHour: !!natal.hour,
    top3: fortune.lucks.slice(0, 3), otherLucks: fortune.lucks.slice(3),
    best: fortune.best.map(k => byKey.get(k)!), rest: fortune.rest.map(k => byKey.get(k)!), months,
    heat: { cols: AREAS.map(a => ({ id: a.id, name: a.name })), rows: months.map(m => ({ key: m.key, label: m.label, cells: AREAS.map(a => ({ n: m.areas[a.id], level: areaLevelOf(a.id, m.areas[a.id]) })), best: m.isBest, rest: m.isRest })) },
    areas,
    traits: traitsOf(rows, y.stemGod, y.branchGod),
    tarot: shownTarot(tarot), quarters, rules: rulesTable(),
    made: { mbti: summaryCell(sheet, "MBTI"), friends: summaryCell(sheet, "남이 본 나"), chartLine: sheet.find(l => l.startsWith("> 계산 기준: "))?.slice(2) ?? null, facets: rows.length },
    factsProblems: [...factsCheck(book.draft.facts, fortune), ...ziweiMismatch(ziwei, year, !!natal.hour)],
    line: lineView,
    ziwei: ziweiViewOf(ziwei),
  };
}
