/**
 * 신년운 명리 2027 값(INT-3 · INTERP-01 §4 해석 사슬 · 채움 판정) — 순수 함수 · 값 꼴. 계산은 엔진(src/lib/saju)만 한다. 이 파일은 엔진을 읽기만 한다(계산 바꿈 0).
 *  - 지금 10년(대운): 엔진 calculateCustomerDayun → selectCustomerDayun(그해)의 결과를 받아 책 값으로 고정한다(대운 엔진 호출은 node 전용이라 발행 도구가 하고 — 시안은
 *    tools/paid/v2-myeongri-fix.ts — 여기는 그 결과만 받는다). 결과지(draft.sheet 「- 대운:」 줄)와 엔진 재계산이 같을 때만 고정한다(다르면 도구가 멈춘다).
 *    그해 안에 대운이 바뀌면 transition(전환 전 · 뒤 둘 다), 엔진이 하나로 정하지 못하면 uncertain(지어내지 않는다 — 글은 「출생 시간을 알면 …」).
 *  - 세운 × 지금 대운: 엔진 detectRelations · detectStemClashes가 내는 합 · 충 · 형만(파 · 해 · 원진은 이 줄에 넣지 않는다 — fortune.ts 신호와 같은 갈래).
 *  - 채움 판정(§4 — 새 계산, 엔진 값만, 억부 용신 안 씀):
 *    조후(analyzeClimate · CLIMATE_TABLE 그 사람 칸)의 필요 기운이 세운 · 대운 기둥에 있으면(엔진 규칙 그대로 — 천간 드러남 또는 규칙표 지지) 원국에서 못 찾은 기운이면 「채움」, 이미 있으면 「더함」.
 *    오행 판정(judgeElementBalance — 시간 모름이면 6자)에서 「없음」인 기운을 세운 · 대운이 주면 「빈칸 채움」, 「많음」인 기운을 주면 「넘침」. 기둥이 주는 기운 = 천간 오행 · 지지 본기 오행.
 *    판 2.3(INT-3.1 · 덕짱 12-11 확정): 「부족」인 기운을 주면 ④ 「보탬」, 「많음」인 기운이 낳는(생하는) 기운을 주면 ⑤ 「흘림」(많은 기운이 그쪽으로 빠져나감 — 받는 기운이 이미 많음이면
 *    흘림이 아니라 넘침 ③). 억부 용신 고르기가 아니라 엔진 판정 위의 오행 흐름 묘사다.
 *    고리: 같은 글자(같은 출처 · 같은 자리)에 걸린 줄은 한 고리로 묶는다. 본문 고리 = 좋은 쪽 2개(우선 채움 · 빈칸 채움 · 흘림 · 보탬 · 더함) + 넘침 1개까지. 세운(올해) · 대운(지금 10년 바탕)은
 *    고리마다 출처를 나눠 둔다. 고리가 하나도 없으면 quiet(「판의 결이 크게 바뀌지 않는 해」 꼴 — 같은 장 앞 단계와 어긋나지 않게).
 *    INTERP-01의 개수 규칙(원국 드러난 글자 0개 → 빈칸 · 3개 이상 → 넘침)도 같은 자리에서 세어 엔진 판정과 다른 곳을 남긴다(책 글은 엔진 판정을 따른다 — 보고용).
 */
import { analyzeClimate } from "../../saju/detections/climate";
import { judgeElementBalance, ELEMENT_ORDER, type ElementLevel } from "../../saju/detections/elementBalance";
import { detectRelations, detectStemClashes } from "../../saju/detections/relations";
import { CLIMATE_TABLE } from "../../saju/detections/tables";
import { getAnnualPillar } from "../../saju/detections/timeline";
import { STEM_ELEMENT, BRANCH_MAIN_ELEMENT, HIDDEN_STEMS } from "../../saju/constants";
import { getTenGod } from "../../saju/tenGods";
import type { ChartPosition, PositionedPillar, RelationHit, RelationKind } from "../../saju/detections/types";
import type { EarthlyBranch, FiveElement, HeavenlyStem, Pillar, TenGod } from "../../saju/types";
import type { DayunSelection } from "../../saju/customerDayun";
import type { NatalPillars } from "./fortune";

/** 판 2(INT-3.1): 채움 판정 판 2.3(④ 보탬 · ⑤ 흘림 · 고리). 판 1(INT-3) 값은 꼴이 아니다 — 발행 도구가 채움 밖 칸이 같은지 보고 다시 고정한다(v2-myeongri-fix --upgrade). */
export const ANNUAL_MYEONGRI_VERSION = "annual-myeongri-3" as const;
export const ANNUAL_MYEONGRI_V1 = "annual-myeongri-1" as const;
/** 판 2(INT-3.1) — 고리 판 2.3. 판 3(INT-4)은 본문 고리 고르기에 「같은 길」(echo)을 더한다(채움 줄 · 고리 묶음은 그대로). */
export const ANNUAL_MYEONGRI_V2 = "annual-myeongri-2" as const;
export const ELEMENT_KO: Readonly<Record<FiveElement, string>> = { WOOD: "목", FIRE: "화", EARTH: "토", METAL: "금", WATER: "수" };
export const ELEMENT_EASY: Readonly<Record<FiveElement, string>> = { WOOD: "나무", FIRE: "불", EARTH: "흙", METAL: "쇠", WATER: "물" };
const STEMS = "甲乙丙丁戊己庚辛壬癸", BRANCHES = "子丑寅卯辰巳午未申酉戌亥";
const STEM_KO = "갑을병정무기경신임계", BRANCH_KO = "자축인묘진사오미신유술해";
export const hanKo = (c: string): string => (STEMS.includes(c) ? STEM_KO[STEMS.indexOf(c)] : BRANCHES.includes(c) ? BRANCH_KO[BRANCHES.indexOf(c)] : c);
const mainStem = (b: EarthlyBranch): HeavenlyStem => HIDDEN_STEMS[b].find(h => h.kind === "MAIN")!.stem as HeavenlyStem;
const POS_ORDER: readonly ChartPosition[] = ["year", "month", "day", "hour"];

// ---------- 값 꼴 ----------
export type MyeongriCycle = {
  readonly ganji: string; readonly stem: HeavenlyStem; readonly branch: EarthlyBranch; readonly startYear: number; readonly endYear: number;
  /** 십성(일간 기준): 천간 · 지지 본기. */
  readonly stemGod: TenGod; readonly branchGod: TenGod;
};
export type DayunState = "known" | "transition" | "uncertain";
export type AnnualDayun = {
  /** known = 그해 내내 같은 대운 · transition = 그해 안에 바뀜(전환 전 · 뒤) · uncertain = 엔진이 하나로 정하지 못함(지어내지 않는다). */
  readonly state: DayunState;
  /** 그해의 대운(transition이면 전환 뒤 대운). uncertain이면 null. */
  readonly cycle: MyeongriCycle | null;
  /** transition만: 전환 전 대운(첫 대운 전이면 null). */
  readonly before: MyeongriCycle | null;
  /** transition만: 전환 시각(시간 앎) 또는 범위(시간 모름). */
  readonly at: string | null; readonly range: { readonly earliestKst: string; readonly latestKst: string } | null;
  /** 엔진 안내 줄(selectCustomerDayun notice) · 엔진 오류 코드(uncertain). */
  readonly notice: string; readonly error: string | null;
  /** 대운표(장 끝 근거 접기): 결과지 표기 그대로(시간 모름이면 연도만) · 그해 대운 표시. */
  readonly table: readonly { readonly ganji: string; readonly span: string; readonly current: boolean }[];
};
export type MyeongriTouch = { readonly kind: RelationKind; readonly key: string; readonly name: string; readonly layer: "stem" | "branch"; readonly chars: string };
export type FillKind = "채움" | "더함" | "빈칸 채움" | "넘침" | "보탬" | "흘림";
/** 판 2.2(INT-3) 규칙의 줄 갈래 — 이전 규칙 대조(empty-rate · fill.md)용. 판 2.3은 여기에 보탬 · 흘림을 더한다. */
export const FILL_KINDS_V22: readonly FillKind[] = ["채움", "더함", "빈칸 채움", "넘침"];
/** 좋은 쪽 고리의 우선 차례(INTERP-01 §4 판 2.3). 넘침은 따로 1개까지. */
export const FILL_GOOD_ORDER: readonly FillKind[] = ["채움", "빈칸 채움", "흘림", "보탬", "더함"];
/** 오행 상생(목 → 화 → 토 → 금 → 수 → 목): 많은 기운이 낳는 기운(흘림). 엔진 십성(식신 · 상관 = 일간이 낳는 기운)과 같은 표 — 시험이 맞춘다. */
export const ELEMENT_PRODUCES: Readonly<Record<FiveElement, FiveElement>> = { WOOD: "FIRE", FIRE: "EARTH", EARTH: "METAL", METAL: "WATER", WATER: "WOOD" };
export type FillBy = "세운 천간" | "세운 지지" | "대운 천간" | "대운 지지" | "전환 전 대운 천간" | "전환 전 대운 지지";
export type FillRow = {
  readonly kind: FillKind; readonly element: FiveElement; readonly by: FillBy; readonly char: string;
  /** 조후 줄만: 필요 천간 · 자리(primary 필요 · secondary 보조 필요 · support 도움) · 원국에서 찾은 자리. */
  readonly need?: { readonly stem: HeavenlyStem; readonly role: "primary" | "secondary" | "support"; readonly natalAt: readonly ChartPosition[] };
  /** 오행 줄만: 엔진 판정(많음 · 없음 · 부족)과 점유율. 흘림은 받는 기운의 판정 · 점유율. */
  readonly level?: ElementLevel; readonly share?: number;
  /** 흘림 줄만: 빠져나가는 많은 기운(엔진 판정 많음)과 그 점유율. */
  readonly flow?: { readonly from: FiveElement; readonly share: number };
  /** 근거 한 줄(만든 방법 · 근거 접기 · 브리프 계산 값). */
  readonly basis: string;
};
/** 고리의 출처(세운 = 올해 · 대운 = 지금 10년 바탕 · 전환 전 대운). */
export type FillSource = "세운" | "대운" | "전환 전 대운";
export type FillRing = {
  readonly source: FillSource; readonly by: FillBy; readonly char: string; readonly layer: "stem" | "branch";
  /** 그 글자에 걸린 판정(좋은 쪽 우선 차례 → 넘침) · 그 줄들(fill 칸 번호). */
  readonly kinds: readonly FillKind[]; readonly rows: readonly number[];
  /** 본문 자리: good = 좋은 쪽 2개 안 · over = 넘침 1개 · both = 좋은 쪽이면서 그 고리의 넘침이 넘침 자리
   *  · echo = 첫 본문 고리와 같은 판정 · 같은 기운(같은 길 — 본문에 한마디만, INT-4) · null = 근거에만. */
  readonly body: FillBody;
};
export type FillBody = "good" | "over" | "both" | "echo" | null;
export type FillPlan = {
  readonly rings: readonly FillRing[];
  /** 본문 고리(rings 칸 번호) — 좋은 쪽(우선 차례) → 넘침. */
  readonly body: readonly number[];
  /** 같은 길 고리(rings 칸 번호 — 첫 본문 고리와 같은 첫 판정 · 같은 기운): 본문 자리를 받지 않고 한마디(「대운 午도 같은 길」 꼴)만. */
  readonly echo: readonly number[];
  /** 고리가 하나도 없음 → 「판의 결이 크게 바뀌지 않는 해」 꼴. */
  readonly quiet: boolean;
};
export type CountRow = { readonly kind: "빈칸 채움" | "넘침"; readonly element: FiveElement; readonly by: FillBy; readonly char: string; readonly visible: number };
export type AnnualMyeongri = {
  readonly version: typeof ANNUAL_MYEONGRI_VERSION;
  readonly year: number; readonly yearPillar: Pillar; readonly hasHour: boolean;
  readonly natal: NatalPillars; readonly dayMaster: HeavenlyStem;
  /** 조후(엔진 analyzeClimate): 계절 · 규칙 열쇠 · 충족 수준 · 필요 기운(원국에서 찾은 자리) · 모자란 기운. */
  readonly climate: { readonly season: string; readonly featureKey: string; readonly level: string; readonly rule: string; readonly needs: readonly { readonly stem: HeavenlyStem; readonly element: FiveElement; readonly role: "primary" | "secondary" | "support"; readonly natalAt: readonly ChartPosition[] }[]; readonly lacking: readonly FiveElement[] };
  /** 오행 판정(엔진 judgeElementBalance): 기운마다 판정 · 점유율 · 드러난 글자 수. */
  readonly balance: { readonly status: Readonly<Record<FiveElement, ElementLevel>>; readonly shares: Readonly<Record<FiveElement, number>>; readonly visible: Readonly<Record<FiveElement, number>>; readonly strongest: FiveElement; readonly weakest: FiveElement };
  readonly dayun: AnnualDayun;
  /** 세운 × 그해 대운(합 · 충 · 형 — 엔진 관계). transition이면 전환 뒤 대운과. */
  readonly yearDayun: readonly MyeongriTouch[];
  /** 채움 판정(엔진 값만 — 책 글이 따르는 것). */
  readonly fill: readonly FillRow[];
  /** 고리(같은 글자 묶음) · 본문 고리(좋은 쪽 2 + 넘침 1) · 고리 없음(판 2.3). */
  readonly plan: FillPlan;
  /** INTERP-01 개수 규칙으로 센 줄 · 엔진 판정과 다른 곳(보고용). */
  readonly countRule: { readonly rows: readonly CountRow[]; readonly diffs: readonly string[] };
  readonly computedAt: string; readonly by: string;
};

// ---------- 계산 ----------
const natalEntries = (n: NatalPillars): PositionedPillar[] => [
  { position: "year", pillar: n.year }, { position: "month", pillar: n.month }, { position: "day", pillar: n.day }, ...(n.hour ? [{ position: "hour" as const, pillar: n.hour }] : []),
];
const ganjiOf = (p: Pillar) => `${p.stem}${p.branch}`;
const cycleOf = (dm: HeavenlyStem, c: { readonly ganji: string; readonly startYear: number; readonly endYear: number }): MyeongriCycle => {
  const stem = c.ganji[0] as HeavenlyStem, branch = c.ganji[1] as EarthlyBranch;
  return { ganji: c.ganji, stem, branch, startYear: c.startYear, endYear: c.endYear, stemGod: getTenGod(dm, stem), branchGod: getTenGod(dm, mainStem(branch)) };
};
/** 엔진 대운 결과(selectCustomerDayun) → 책 값. table = 도구가 결과지 표기 함수(sheet.ts cycleSpanSheet)로 만든 대운표. */
export type DayunPick = { readonly ok: true; readonly value: DayunSelection } | { readonly ok: false; readonly error: string };
export function annualDayunOf(dm: HeavenlyStem, pick: DayunPick, table: readonly { readonly ganji: string; readonly span: string }[]): AnnualDayun {
  if (!pick.ok) return { state: "uncertain", cycle: null, before: null, at: null, range: null, notice: "", error: pick.error, table: table.map(t => ({ ...t, current: false })) };
  const s = pick.value, cur = cycleOf(dm, s.selectedCycle), t = s.transition;
  const mark = table.map(r => ({ ...r, current: r.ganji === cur.ganji }));
  if (!t) return { state: "known", cycle: cur, before: null, at: null, range: null, notice: s.notice, error: null, table: mark };
  return { state: "transition", cycle: cur, before: t.beforeCycle ? cycleOf(dm, t.beforeCycle) : null, at: t.startSolarKst, range: t.startSolarKst ? null : { earliestKst: t.startSolarRange.earliestKst, latestKst: t.startSolarRange.latestKst }, notice: s.notice, error: null, table: mark };
}

const REL_KO: Readonly<Partial<Record<RelationKind, string>>> = { STEM_HAP: "천간합", STEM_CHUNG: "천간충", YUKHAP: "육합", SAMHAP: "삼합", BANGHAP: "방합", CHUNG: "충", HYEONG: "형" };
/** 합 · 충 · 형 갈래(fortune RELATION_SIGNAL과 같은 갈래 + 천간충). */
export const TOUCH_KINDS: readonly RelationKind[] = ["STEM_HAP", "YUKHAP", "SAMHAP", "BANGHAP", "CHUNG", "HYEONG", "STEM_CHUNG"];
export const relNameOf = (r: Pick<RelationHit, "kind" | "key" | "completeness">): string => {
  const keyKo = [...r.key].map(hanKo).join("");
  return r.kind === "SAMHAP" && r.completeness === "half" ? `삼합 반쪽(${keyKo})` : r.kind === "HYEONG" ? `형(${keyKo})` : r.kind === "SAMHAP" || r.kind === "BANGHAP" ? `${REL_KO[r.kind]}(${keyKo})` : REL_KO[r.kind] ?? r.kind;
};
/** 두 기둥 사이 합 · 충 · 형(엔진 관계 그대로). */
export function touchesBetween(a: Pillar, b: Pillar): MyeongriTouch[] {
  const es: PositionedPillar[] = [{ position: "dayun", pillar: a }, { position: "annual", pillar: b }];
  return [...detectRelations(es), ...detectStemClashes(es)].filter(r => TOUCH_KINDS.includes(r.kind))
    .map(r => ({ kind: r.kind, key: r.key, name: relNameOf(r), layer: r.kind === "STEM_HAP" || r.kind === "STEM_CHUNG" ? "stem" as const : "branch" as const, chars: r.members.map(m => m.char).join("") }));
}

type Source = { readonly by: FillBy; readonly char: string; readonly element: FiveElement; readonly layer: "stem" | "branch"; readonly pillar: Pillar };
const sourcesOf = (yp: Pillar, d: AnnualDayun): Source[] => {
  const of = (p: Pillar, stemBy: FillBy, branchBy: FillBy): Source[] => [
    { by: stemBy, char: p.stem, element: STEM_ELEMENT[p.stem], layer: "stem", pillar: p },
    { by: branchBy, char: p.branch, element: BRANCH_MAIN_ELEMENT[p.branch], layer: "branch", pillar: p },
  ];
  return [
    ...of(yp, "세운 천간", "세운 지지"),
    ...(d.cycle ? of({ stem: d.cycle.stem, branch: d.cycle.branch }, "대운 천간", "대운 지지") : []),
    ...(d.state === "transition" && d.before ? of({ stem: d.before.stem, branch: d.before.branch }, "전환 전 대운 천간", "전환 전 대운 지지") : []),
  ];
};
const POS_KO: Readonly<Record<ChartPosition, string>> = { year: "연주", month: "월주", day: "일주", hour: "시주" };
const ROLE_KO = { primary: "필요 기운", secondary: "보조 기운", support: "도움 기운" } as const;
const pct = (x: number) => `${Math.round(x * 100)}%`;
/** 오행 한 글자 주격 토씨(목이 · 화가 · 토가 · 금이 · 수가). */
const SUBJ: Readonly<Record<FiveElement, string>> = { WOOD: "이", FIRE: "가", EARTH: "가", METAL: "이", WATER: "가" };
const BY_ORDER: readonly FillBy[] = ["세운 천간", "세운 지지", "대운 천간", "대운 지지", "전환 전 대운 천간", "전환 전 대운 지지"];
export const fillSourceOf = (by: FillBy): FillSource => (by.startsWith("세운") ? "세운" : by.startsWith("전환 전") ? "전환 전 대운" : "대운");
const kindRank = (k: FillKind): number => (k === "넘침" ? FILL_GOOD_ORDER.length : FILL_GOOD_ORDER.indexOf(k));
/**
 * 고리 묶기 · 본문 고르기(INTERP-01 §4 판 2.3): 같은 글자(같은 by)에 걸린 줄 = 한 고리. 좋은 쪽 고리는 가장 앞선 판정 차례(채움 → 빈칸 채움 → 흘림 → 보탬 → 더함) → 출처 차례(세운 천간 → … )로 2개,
 *  넘침은 1개까지 — 좋은 쪽으로 뽑힌 고리에 넘침이 있으면 그 고리가 넘침 자리도 맡는다(both). kinds = 허락한 갈래만(판 2.2 대조는 FILL_KINDS_V22).
 *  판 3(INT-4): 첫 고리와 첫 판정 · 기운이 같은 고리는 같은 길(echo — 한마디만)이고, 둘째 자리는 판정 · 기운이 다른 고리가 받는다(유나: 세운 丁 흘림 화 → 대운 午 흘림 화는 같은 길 · 둘째 자리 = 대운 庚 보탬 금).
 */
export function fillPlanOf(fill: readonly FillRow[], kinds: readonly FillKind[] = [...FILL_GOOD_ORDER, "넘침"]): FillPlan {
  const groups = new Map<FillBy, number[]>();
  fill.forEach((f, i) => { if (kinds.includes(f.kind)) groups.set(f.by, [...(groups.get(f.by) ?? []), i]); });
  const base = BY_ORDER.filter(b => groups.has(b)).map(by => {
    const rows = groups.get(by)!, ks = [...new Set(rows.map(i => fill[i].kind))].sort((a, b) => kindRank(a) - kindRank(b));
    return { source: fillSourceOf(by), by, char: fill[rows[0]].char, layer: by.endsWith("천간") ? "stem" as const : "branch" as const, kinds: ks, rows };
  });
  const goodRank = (r: (typeof base)[number]) => Math.min(...r.kinds.filter(k => k !== "넘침").map(kindRank), Infinity);
  const lead = (r: (typeof base)[number]) => r.kinds.find(k => k !== "넘침")!;
  const cand = base.map((r, i) => ({ r, i })).filter(x => goodRank(x.r) < Infinity).sort((x, y) => goodRank(x.r) - goodRank(y.r) || x.i - y.i).map(x => x.i);
  // INT-4(INTERP-01 §22 ①): 첫 본문 고리와 첫 판정 · 기운이 같은 고리(같은 길)는 둘째 자리를 받지 않는다 — 둘째 자리는 판정 · 기운이 둘 다 다른 고리 → 하나만 다른 고리 차례.
  // 기운 = 그 고리 첫 판정 줄의 기운(조후 줄은 필요 기운 · 오행 줄은 그 글자 기운).
  const first = cand[0], el = (i: number) => fill[base[i].rows.find(j => fill[j].kind === lead(base[i]))!].element;
  const echo = first === undefined ? [] : cand.slice(1).filter(i => lead(base[i]) === lead(base[first]) && el(i) === el(first));
  const rest = cand.slice(1).filter(i => !echo.includes(i));
  const second = first === undefined ? undefined : rest.find(i => lead(base[i]) !== lead(base[first]) && el(i) !== el(first)) ?? rest[0];
  const good = [...(first === undefined ? [] : [first]), ...(second === undefined ? [] : [second])].sort((a, b) => cand.indexOf(a) - cand.indexOf(b));
  const bothAt = good.find(i => base[i].kinds.includes("넘침"));
  const overAt = bothAt === undefined ? base.findIndex((r, i) => !good.includes(i) && !echo.includes(i) && r.kinds.includes("넘침")) : -1;
  const rings: FillRing[] = base.map((r, i) => ({ ...r, body: i === bothAt ? "both" : good.includes(i) ? "good" : echo.includes(i) ? "echo" : i === overAt ? "over" : null }));
  return { rings, body: [...good, ...(overAt >= 0 ? [overAt] : [])], echo, quiet: rings.length === 0 };
}

/** 원국(시간 모름이면 hour null — 6자) · 그해 · 엔진 대운 결과 → 책 값. */
export function annualMyeongriOf(natal: NatalPillars, year: number, dayun: AnnualDayun, by: string, now: () => Date = () => new Date()): AnnualMyeongri {
  const entries = natalEntries(natal), dm = natal.day.stem, yp = getAnnualPillar(year);
  const cl = analyzeClimate(entries), rule = CLIMATE_TABLE[cl.featureKey], bal = judgeElementBalance(entries);
  const srcs = sourcesOf(yp, dayun);
  const fill: FillRow[] = [];
  // 조후: 규칙표 줄마다 엔진 규칙 그대로(천간 드러남 — visible 줄만 · 규칙표 지지).
  rule.needs.forEach((row, i) => {
    const natalAt = cl.needs[i].foundAt;
    for (const s of srcs) {
      const hit = s.layer === "stem" ? row.visible && s.char === row.stem : (row.branches as readonly string[]).includes(s.char);
      if (!hit) continue;
      const kind: FillKind = natalAt.length ? "더함" : "채움";
      fill.push({ kind, element: STEM_ELEMENT[row.stem], by: s.by, char: s.char, need: { stem: row.stem, role: row.role, natalAt },
        basis: `조후 ${cl.featureKey}(${rule.rule}) — ${ROLE_KO[row.role]} ${row.stem}${row.branches.length ? `(지지 ${row.branches.join("·")})` : ""}: ${s.by} ${s.char}${natalAt.length ? ` · 원국 ${natalAt.map(p => POS_KO[p]).join(" · ")}에 이미 있음 → 더함` : " · 원국에 없음 → 채움"}` });
    }
  });
  // 오행 판정: 없음 → 빈칸 채움 · 많음 → 넘침 · 부족 → 보탬(④). 많음이 낳는 기운 → 흘림(⑤ — 받는 기운이 많음이면 넘침만).
  const many = ELEMENT_ORDER.find(e => bal.status[e] === "많음") ?? null;
  for (const s of srcs) {
    const lv = bal.status[s.element];
    if (lv === "없음" || lv === "많음" || lv === "부족") {
      const kind: FillKind = lv === "없음" ? "빈칸 채움" : lv === "많음" ? "넘침" : "보탬";
      fill.push({ kind, element: s.element, by: s.by, char: s.char, level: lv, share: bal.shares[s.element],
        basis: `오행 판정 ${ELEMENT_KO[s.element]} ${lv}(점유율 ${pct(bal.shares[s.element])}${lv === "많음" ? " — 가장 센 기운 · 30% 이상" : lv === "없음" ? " — 지장간까지 0" : " — 10% 아래"}) — ${s.by} ${s.char}(${ELEMENT_KO[s.element]})${kind === "보탬" ? " → 보탬" : ""}` });
    }
    if (many && ELEMENT_PRODUCES[many] === s.element && lv !== "많음") {
      fill.push({ kind: "흘림", element: s.element, by: s.by, char: s.char, level: lv, share: bal.shares[s.element], flow: { from: many, share: bal.shares[many] },
        basis: `오행 판정 ${ELEMENT_KO[many]} 많음(점유율 ${pct(bal.shares[many])} — 가장 센 기운 · 30% 이상) — ${ELEMENT_KO[many]}${SUBJ[many]} 낳는 ${ELEMENT_KO[s.element]}(${lv}): ${s.by} ${s.char}(${ELEMENT_KO[s.element]}) → 흘림` });
    }
  }
  // 개수 규칙(INTERP-01 §4 글): 원국 드러난 글자(천간 + 지지 본기) 0개 → 빈칸 채움 · 3개 이상 → 넘침.
  const visible = Object.fromEntries(ELEMENT_ORDER.map(e => [e, bal.parts[e].visible])) as Record<FiveElement, number>;
  const rows: CountRow[] = srcs.flatMap((s): CountRow[] => (visible[s.element] === 0 ? [{ kind: "빈칸 채움", element: s.element, by: s.by, char: s.char, visible: 0 }] : visible[s.element] >= 3 ? [{ kind: "넘침", element: s.element, by: s.by, char: s.char, visible: visible[s.element] }] : []));
  const diffs: string[] = [];
  const engineKey = new Set(fill.filter(f => f.kind === "빈칸 채움" || f.kind === "넘침").map(f => `${f.kind}|${f.by}`));
  for (const r of rows) if (!engineKey.has(`${r.kind}|${r.by}`)) diffs.push(`${r.by} ${r.char}(${ELEMENT_KO[r.element]}): 개수 규칙 ${r.kind}(원국 드러난 ${ELEMENT_KO[r.element]} ${r.visible}개) ↔ 엔진 ${bal.status[r.element]}(점유율 ${pct(bal.shares[r.element])}${r.kind === "빈칸 채움" ? ` · 지장간 ${bal.parts[r.element].hidden}` : bal.strongest.element === r.element ? " · 30% 아래" : ` · 가장 센 기운은 ${ELEMENT_KO[bal.strongest.element]}`}) → 엔진을 따라 ${r.kind} 아님`);
  const countKey = new Set(rows.map(r => `${r.kind}|${r.by}`));
  for (const f of fill) if ((f.kind === "빈칸 채움" || f.kind === "넘침") && !countKey.has(`${f.kind}|${f.by}`)) diffs.push(`${f.by} ${f.char}(${ELEMENT_KO[f.element]}): 엔진 ${f.level}(점유율 ${pct(f.share ?? 0)}) → ${f.kind} ↔ 개수 규칙은 아님(원국 드러난 ${ELEMENT_KO[f.element]} ${visible[f.element]}개)`);
  const yd = dayun.cycle ? touchesBetween({ stem: dayun.cycle.stem, branch: dayun.cycle.branch }, yp) : [];
  return {
    version: ANNUAL_MYEONGRI_VERSION, year, yearPillar: yp, hasHour: !!natal.hour, natal, dayMaster: dm,
    climate: { season: cl.season, featureKey: cl.featureKey, level: cl.level, rule: rule.rule, needs: rule.needs.map((r, i) => ({ stem: r.stem, element: STEM_ELEMENT[r.stem], role: r.role, natalAt: cl.needs[i].foundAt })), lacking: cl.lackingElements },
    balance: { status: bal.status, shares: bal.shares, visible, strongest: bal.strongest.element, weakest: bal.weakest.element },
    dayun, yearDayun: yd, fill, plan: fillPlanOf(fill), countRule: { rows, diffs }, computedAt: now().toISOString(), by,
  };
}

/** 저장된 값과 재계산이 같은가(계산 시각 · 도구 이름은 빼고 본다). 다른 칸 목록(빈 목록 = 같음). */
export function annualMyeongriDiff(stored: AnnualMyeongri, fresh: AnnualMyeongri): string[] {
  const strip = (z: AnnualMyeongri) => JSON.stringify({ ...z, computedAt: "", by: "" });
  if (strip(stored) === strip(fresh)) return [];
  return (["year", "yearPillar", "hasHour", "natal", "climate", "balance", "dayun", "yearDayun", "fill", "plan", "countRule"] as const).filter(k => JSON.stringify(stored[k]) !== JSON.stringify(fresh[k]));
}
const isPillar = (p: unknown): p is Pillar => !!p && STEMS.includes((p as Pillar).stem) && BRANCHES.includes((p as Pillar).branch);
/** 저장된 책 값 꼴(화면 · 브리프가 읽기 전에 본다). */
export function isAnnualMyeongri(x: unknown): x is AnnualMyeongri {
  const z = x as Partial<AnnualMyeongri> | null;
  if (!z || z.version !== ANNUAL_MYEONGRI_VERSION || !Number.isInteger(z.year) || !isPillar(z.yearPillar) || typeof z.hasHour !== "boolean") return false;
  if (!z.natal || !isPillar(z.natal.year) || !isPillar(z.natal.month) || !isPillar(z.natal.day) || (z.natal.hour !== null && !isPillar(z.natal.hour)) || (z.natal.hour !== null) !== z.hasHour) return false;
  const d = z.dayun;
  if (!d || !["known", "transition", "uncertain"].includes(d.state) || (d.state === "uncertain") !== (d.cycle === null) || !Array.isArray(d.table)) return false;
  return Array.isArray(z.fill) && Array.isArray(z.yearDayun) && !!z.climate && !!z.balance && !!z.countRule && !!z.plan && Array.isArray(z.plan.rings) && Array.isArray(z.plan.body) && Array.isArray(z.plan.echo)
    && z.plan.quiet === (z.plan.rings.length === 0) && z.plan.rings.every(r => r.rows.every((i: number) => Number.isInteger(i) && i >= 0 && i < z.fill!.length));
}
/**
 * 옛 판 값 → 지금 판(판 3)으로 다시 고정해도 되는가: 채움 밖 칸(해 · 원국 · 조후 · 오행 판정 · 대운 · 세운 × 대운 · 개수 규칙)이 재계산과 같아야 한다.
 *  판 1(INT-3): 판 1의 채움 줄이 지금 줄의 판 2.2 갈래와 같은지도 본다(규칙만 넓혔지 엔진 값은 같음).
 *  판 2(INT-3.1): 채움 줄 · 고리 묶음(출처 · 글자 · 판정 · 줄)까지 같아야 한다 — 바뀌는 것은 본문 자리(같은 길 echo)뿐.
 *  같으면 빈 목록 · 다르면 다른 칸 목록.
 */
export function myeongriUpgradeDiff(old: unknown, fresh: AnnualMyeongri): string[] {
  const o = old as (Omit<Partial<AnnualMyeongri>, "version" | "plan"> & { version?: string; plan?: { rings?: readonly (Omit<FillRing, "body"> & { body?: unknown })[] } }) | null;
  if (!o || (o.version !== ANNUAL_MYEONGRI_V1 && o.version !== ANNUAL_MYEONGRI_V2)) return [`판 1 · 판 2 값이 아님(${o?.version ?? "꼴 없음"})`];
  const out: string[] = (["year", "yearPillar", "hasHour", "natal", "climate", "balance", "dayun", "yearDayun", "countRule"] as const).filter(k => JSON.stringify(o[k]) !== JSON.stringify(fresh[k]));
  if (o.version === ANNUAL_MYEONGRI_V1) {
    const v22 = fresh.fill.filter(f => FILL_KINDS_V22.includes(f.kind)).map(f => JSON.stringify(f));
    if (JSON.stringify((o.fill ?? []).map(f => JSON.stringify(f))) !== JSON.stringify(v22)) out.push("fill(판 2.2 갈래)");
    return out;
  }
  if (JSON.stringify(o.fill) !== JSON.stringify(fresh.fill)) out.push("fill");
  const bare = (rs: readonly (Omit<FillRing, "body"> & { body?: unknown })[]) => JSON.stringify(rs.map(r => ({ source: r.source, by: r.by, char: r.char, layer: r.layer, kinds: r.kinds, rows: r.rows })));
  if (bare(o.plan?.rings ?? []) !== bare(fresh.plan.rings)) out.push("plan.rings(고리 묶음)");
  return out;
}
/** 저장된 값이 이 책 것인지(해 · 원국 · 출생 시간 유무). */
export function myeongriMismatch(z: AnnualMyeongri, year: number, natal: NatalPillars): string[] {
  const g = (p: Pillar | null) => (p ? ganjiOf(p) : "—");
  return [
    ...(z.year !== year ? [`명리 값 해 ${z.year} ≠ 책 해 ${year}`] : []),
    ...(POS_ORDER.some(k => g(z.natal[k]) !== g(natal[k])) ? [`명리 값 원국 ${POS_ORDER.map(k => g(z.natal[k])).join(" ")} ≠ 책 결과지 ${POS_ORDER.map(k => g(natal[k])).join(" ")}`] : []),
  ];
}

// ---------- 결과지(draft.sheet 「- 대운:」 줄) ----------
/** 결과지 대운 줄 → [간지, 기간(결과지 표기), 지금 표시]. 줄이 없거나 「계산 안 됨」이면 null. */
export function sheetDayunRows(sheet: readonly string[]): { readonly ganji: string; readonly span: string; readonly now: boolean }[] | null {
  const l = sheet.find(x => x.startsWith("- 대운: "));
  if (!l || /계산 안 됨/.test(l)) return null;
  return l.slice("- 대운: ".length).split(" · ").map(x => {
    const m = /^([甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]) (\S+?)(\(지금\))?$/.exec(x.trim());
    return m ? { ganji: m[1], span: m[2], now: !!m[3] } : { ganji: "?", span: x.trim(), now: false };
  });
}

// ---------- 화면 값 ----------
export type MyeongriView = {
  readonly dayun: AnnualDayun;
  readonly yearDayun: readonly MyeongriTouch[];
  readonly fill: readonly FillRow[];
  readonly plan: FillPlan;
  readonly climate: AnnualMyeongri["climate"];
  readonly balance: AnnualMyeongri["balance"];
};
export function myeongriViewOf(z: AnnualMyeongri): MyeongriView {
  if (!isAnnualMyeongri(z)) throw new Error("저장된 명리 값 꼴이 아님");
  return { dayun: z.dayun, yearDayun: z.yearDayun, fill: z.fill, plan: z.plan, climate: z.climate, balance: z.balance };
}
/** 대운 한 줄(근거 · 브리프 계산 값): 「경오(庚午) 대운 2026~2035 · 천간 정관 · 지지 본기 식신」. */
export const cycleLine = (c: MyeongriCycle, ko: (g: TenGod) => string): string => `${hanKo(c.stem)}${hanKo(c.branch)}(${c.ganji}) 대운 ${c.startYear}~${c.endYear} · 천간 ${ko(c.stemGod)} · 지지 본기 ${ko(c.branchGod)}`;
