/**
 * 신년운 명리 2027 값(INT-3 · INTERP-01 §4 해석 사슬 · 채움 판정) — 순수 함수 · 값 꼴. 계산은 엔진(src/lib/saju)만 한다. 이 파일은 엔진을 읽기만 한다(계산 바꿈 0).
 *  - 지금 10년(대운): 엔진 calculateCustomerDayun → selectCustomerDayun(그해)의 결과를 받아 책 값으로 고정한다(대운 엔진 호출은 node 전용이라 발행 도구가 하고 — 시안은
 *    tools/paid/v2-myeongri-fix.ts — 여기는 그 결과만 받는다). 결과지(draft.sheet 「- 대운:」 줄)와 엔진 재계산이 같을 때만 고정한다(다르면 도구가 멈춘다).
 *    그해 안에 대운이 바뀌면 transition(전환 전 · 뒤 둘 다), 엔진이 하나로 정하지 못하면 uncertain(지어내지 않는다 — 글은 「출생 시간을 알면 …」).
 *  - 세운 × 지금 대운: 엔진 detectRelations · detectStemClashes가 내는 합 · 충 · 형만(파 · 해 · 원진은 이 줄에 넣지 않는다 — fortune.ts 신호와 같은 갈래).
 *  - 채움 판정(§4 — 새 계산, 엔진 값만, 억부 용신 안 씀):
 *    조후(analyzeClimate · CLIMATE_TABLE 그 사람 칸)의 필요 기운이 세운 · 대운 기둥에 있으면(엔진 규칙 그대로 — 천간 드러남 또는 규칙표 지지) 원국에서 못 찾은 기운이면 「채움」, 이미 있으면 「더함」.
 *    오행 판정(judgeElementBalance — 시간 모름이면 6자)에서 「없음」인 기운을 세운 · 대운이 주면 「빈칸 채움」, 「많음」인 기운을 주면 「넘침」. 기둥이 주는 기운 = 천간 오행 · 지지 본기 오행.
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

export const ANNUAL_MYEONGRI_VERSION = "annual-myeongri-1" as const;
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
export type FillKind = "채움" | "더함" | "빈칸 채움" | "넘침";
export type FillBy = "세운 천간" | "세운 지지" | "대운 천간" | "대운 지지" | "전환 전 대운 천간" | "전환 전 대운 지지";
export type FillRow = {
  readonly kind: FillKind; readonly element: FiveElement; readonly by: FillBy; readonly char: string;
  /** 조후 줄만: 필요 천간 · 자리(primary 필요 · secondary 보조 필요 · support 도움) · 원국에서 찾은 자리. */
  readonly need?: { readonly stem: HeavenlyStem; readonly role: "primary" | "secondary" | "support"; readonly natalAt: readonly ChartPosition[] };
  /** 오행 줄만: 엔진 판정(많음 · 없음)과 점유율. */
  readonly level?: ElementLevel; readonly share?: number;
  /** 근거 한 줄(만든 방법 · 근거 접기 · 브리프 계산 값). */
  readonly basis: string;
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
  // 오행 판정: 없음 → 빈칸 채움 · 많음 → 넘침.
  for (const s of srcs) {
    const lv = bal.status[s.element];
    if (lv !== "없음" && lv !== "많음") continue;
    fill.push({ kind: lv === "없음" ? "빈칸 채움" : "넘침", element: s.element, by: s.by, char: s.char, level: lv, share: bal.shares[s.element],
      basis: `오행 판정 ${ELEMENT_KO[s.element]} ${lv}(점유율 ${pct(bal.shares[s.element])}${lv === "많음" ? " — 가장 센 기운 · 30% 이상" : " — 지장간까지 0"}) — ${s.by} ${s.char}(${ELEMENT_KO[s.element]})` });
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
    dayun, yearDayun: yd, fill, countRule: { rows, diffs }, computedAt: now().toISOString(), by,
  };
}

/** 저장된 값과 재계산이 같은가(계산 시각 · 도구 이름은 빼고 본다). 다른 칸 목록(빈 목록 = 같음). */
export function annualMyeongriDiff(stored: AnnualMyeongri, fresh: AnnualMyeongri): string[] {
  const strip = (z: AnnualMyeongri) => JSON.stringify({ ...z, computedAt: "", by: "" });
  if (strip(stored) === strip(fresh)) return [];
  return (["year", "yearPillar", "hasHour", "natal", "climate", "balance", "dayun", "yearDayun", "fill", "countRule"] as const).filter(k => JSON.stringify(stored[k]) !== JSON.stringify(fresh[k]));
}
const isPillar = (p: unknown): p is Pillar => !!p && STEMS.includes((p as Pillar).stem) && BRANCHES.includes((p as Pillar).branch);
/** 저장된 책 값 꼴(화면 · 브리프가 읽기 전에 본다). */
export function isAnnualMyeongri(x: unknown): x is AnnualMyeongri {
  const z = x as Partial<AnnualMyeongri> | null;
  if (!z || z.version !== ANNUAL_MYEONGRI_VERSION || !Number.isInteger(z.year) || !isPillar(z.yearPillar) || typeof z.hasHour !== "boolean") return false;
  if (!z.natal || !isPillar(z.natal.year) || !isPillar(z.natal.month) || !isPillar(z.natal.day) || (z.natal.hour !== null && !isPillar(z.natal.hour)) || (z.natal.hour !== null) !== z.hasHour) return false;
  const d = z.dayun;
  if (!d || !["known", "transition", "uncertain"].includes(d.state) || (d.state === "uncertain") !== (d.cycle === null) || !Array.isArray(d.table)) return false;
  return Array.isArray(z.fill) && Array.isArray(z.yearDayun) && !!z.climate && !!z.balance && !!z.countRule;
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
  readonly climate: AnnualMyeongri["climate"];
  readonly balance: AnnualMyeongri["balance"];
};
export function myeongriViewOf(z: AnnualMyeongri): MyeongriView {
  if (!isAnnualMyeongri(z)) throw new Error("저장된 명리 값 꼴이 아님");
  return { dayun: z.dayun, yearDayun: z.yearDayun, fill: z.fill, climate: z.climate, balance: z.balance };
}
/** 대운 한 줄(근거 · 브리프 계산 값): 「경오(庚午) 대운 2026~2035 · 천간 정관 · 지지 본기 식신」. */
export const cycleLine = (c: MyeongriCycle, ko: (g: TenGod) => string): string => `${hanKo(c.stem)}${hanKo(c.branch)}(${c.ganji}) 대운 ${c.startYear}~${c.endYear} · 천간 ${ko(c.stemGod)} · 지지 본기 ${ko(c.branchGod)}`;
