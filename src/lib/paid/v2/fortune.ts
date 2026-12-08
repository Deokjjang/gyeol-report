/**
 * 신년운 「운 계산」 층(R-1.3, PAID-REDESIGN-02 §3.2 · §9). 원국 + 세운 + 월운(엔진 값) → 들어오는 운 · 영역 세기 · 달 × 영역 히트맵 · 가장 좋은 달 · 쉬어 갈 달.
 * 결정론 · 순수 함수 · 호출 0. 엔진 계산은 바꾸지 않고 그대로 부른다:
 *  - 십성: saju/tenGods getTenGod(일간, 천간) · 지지는 본기(saju/constants HIDDEN_STEMS의 MAIN)
 *  - 원국과의 관계: saju/detections/relations detectRelations — analyzeIncoming과 같은 식(유입 기둥이 구성원인 관계만)
 *  - 신살: saju/shinsalConstants shinsalRulesFor(SAJU_CALENDAR_VERSION)의 표를 유입 지지에 그대로 댄다(도화 · 역마 = 연지 기준, 천을귀인 · 홍염 = 일간 기준 — 엔진 표 그대로)
 *  - 세운 · 월운: saju/detections/timeline getAnnualPillar · getMonthlyPillars(입춘 · 절입 시각), 절기 이름 report-knowledge/annualMonthJie
 * 규칙표(LUCKS · RELATION_LUCK · SHINSAL_LUCK · AREAS · GOOD · REST · levelOf)는 이 파일 한 곳에만 두고, 책의 「만든 방법」이 rulesTable()로 같은 표를 보인다.
 * 이번에 쓰지 않는 것(R-1.3 명령): 신강 · 신약 · 용신. 합 = 좋음 · 충 = 나쁨으로 매기지 않는다 — 세기는 「그 운을 가리키는 신호 수」일 뿐 좋고 나쁨이 아니다.
 * 인연 신호는 재성 · 관성 둘 다다(전통은 성별로 나누지만 여기서는 성별로 가르지 않는다 — 02 §3.2).
 */
import { getTenGod } from "../../saju/tenGods";
import { HIDDEN_STEMS } from "../../saju/constants";
import { detectRelations } from "../../saju/detections/relations";
import { getAnnualPillar, getMonthlyPillars } from "../../saju/detections/timeline";
import { getAnnualJieBoundaries } from "../../report-knowledge/annualMonthJie";
import { shinsalRulesFor } from "../../saju/shinsalConstants";
import { SAJU_CALENDAR_VERSION } from "../../saju/calendarVersion";
import type { ChartPosition, PositionedPillar, RelationHit, RelationKind, TemporalPosition } from "../../saju/detections/types";
import type { EarthlyBranch, HeavenlyStem, Pillar, TenGod } from "../../saju/types";
import type { ShinsalCode } from "../../saju/shinsalTypes";

// ---------- 규칙표 1: 운 이름(02 §3.2 표 그대로, 그 차례) ----------
export type LuckId = "talent" | "challenge" | "steadyMoney" | "chanceMoney" | "rank" | "pressure" | "study" | "intuition" | "peer" | "rival" | "change" | "bond" | "charm" | "move" | "helper";
export const LUCKS: readonly { readonly id: LuckId; readonly basis: string; readonly name: string; readonly mean: string }[] = [
  { id: "talent", basis: "식신", name: "재능·표현운", mean: "만들고 보여 줄수록 반응이 오는 운" },
  { id: "challenge", basis: "상관", name: "도전·말솜씨운", mean: "틀을 깨고 새 판을 짜는 운, 말이 앞서기 쉬움" },
  { id: "steadyMoney", basis: "정재", name: "안정 재물운", mean: "꾸준히 모이는 돈" },
  { id: "chanceMoney", basis: "편재", name: "기회 재물운", mean: "움직이면서 생기는 돈 · 부수입 · 새 일" },
  { id: "rank", basis: "정관", name: "자리·명예운", mean: "인정 · 자리 · 합격과 가까운 운" },
  { id: "pressure", basis: "편관", name: "큰일·압박운", mean: "책임과 압박이 커지지만, 버티면 자라는 운" },
  { id: "study", basis: "정인", name: "공부·도움운", mean: "배움 · 자격 · 문서 · 윗사람의 도움" },
  { id: "intuition", basis: "편인", name: "직감·전환운", mean: "새 분야 · 혼자 깊이 파기" },
  { id: "peer", basis: "비견", name: "독립·동료운", mean: "내 힘으로 서는 운, 동료와 나란히" },
  { id: "rival", basis: "겁재", name: "경쟁·지출운", mean: "사람이 몰리고 돈이 나가기 쉬움" },
  { id: "change", basis: "충", name: "변화·이동운", mean: "자리를 옮기거나 묵은 것을 비우는 일" },
  { id: "bond", basis: "합", name: "인연·계약운", mean: "사람 · 약속 · 계약이 묶이는 일" },
  { id: "charm", basis: "도화 · 홍염", name: "인기·매력운", mean: "사람 눈에 띄는 운" },
  { id: "move", basis: "역마", name: "이동운", mean: "이동 · 여행 · 바깥 활동" },
  { id: "helper", basis: "천을귀인", name: "귀인운", mean: "도와주는 사람이 나타나기 쉬운 운" },
];
export const LUCK_OF: Readonly<Record<LuckId, (typeof LUCKS)[number]>> = Object.fromEntries(LUCKS.map(l => [l.id, l])) as Record<LuckId, (typeof LUCKS)[number]>;
export const TEN_GOD_LUCK: Readonly<Record<TenGod, LuckId>> = { 食神: "talent", 傷官: "challenge", 正財: "steadyMoney", 偏財: "chanceMoney", 正官: "rank", 偏官: "pressure", 正印: "study", 偏印: "intuition", 比肩: "peer", 劫財: "rival" };
export const TEN_GOD_KO: Readonly<Record<TenGod, string>> = { 比肩: "비견", 劫財: "겁재", 食神: "식신", 傷官: "상관", 偏財: "편재", 正財: "정재", 偏官: "편관", 正官: "정관", 偏印: "편인", 正印: "정인" };

// ---------- 규칙표 2: 신호(R-1.3 기본안) ----------
/** 신호 종류: 천간 십성 · 지지 본기 십성 · 원국과의 합 · 충 · 형 · 신살. 파 · 해 · 원진 · 천간충은 기본안에 없어 세지 않는다(보고서 후보 표). */
export type SignalKind = "stem" | "branch" | "hap" | "chung" | "hyeong" | "shinsal";
const KIND_ORDER: Readonly<Record<SignalKind, number>> = { stem: 0, branch: 1, hap: 2, chung: 3, hyeong: 4, shinsal: 5 };
/** 관계 → 신호 종류(엔진 관계 이름). 합 = 천간합 · 육합 · 삼합(반합 포함 — 엔진 학파 기본값) · 방합. 형 = 삼형(두 글자 partial 포함) · 상형 · 자형. */
export const RELATION_SIGNAL: Partial<Record<RelationKind, "hap" | "chung" | "hyeong">> = { STEM_HAP: "hap", YUKHAP: "hap", SAMHAP: "hap", BANGHAP: "hap", CHUNG: "chung", HYEONG: "hyeong" };
/** 관계 신호 → 운. 형은 02 §3.2 운 이름표에 없어 운 이름을 주지 않는다 — 쉬어 갈 신호로만 센다(보고서 후보 표: 「형 → 변화·이동운」). */
export const RELATION_LUCK: Readonly<Record<"hap" | "chung" | "hyeong", LuckId | null>> = { hap: "bond", chung: "change", hyeong: null };
/** 신살 → 운(02 §3.2가 이름을 댄 넷만. 「등」으로 넓힐 후보는 보고서 표). 표는 엔진 것을 그대로 쓴다. */
export const SHINSAL_LUCK: Readonly<Partial<Record<ShinsalCode, LuckId>>> = { DOHWASAL: "charm", HONGYEOMSAL: "charm", YEOKMASAL: "move", CHEON_EUL_GWIIN: "helper" };
const SHINSAL_KO: Readonly<Partial<Record<ShinsalCode, string>>> = { DOHWASAL: "도화", HONGYEOMSAL: "홍염", YEOKMASAL: "역마", CHEON_EUL_GWIIN: "천을귀인" };

/** 세기 3단계(02 §3.2): 신호 1개 = 약 · 2개 = 보통 · 3개 이상 = 강. 0 = 신호 없음. 점수 숫자는 보이지 않는다. */
export type Level = 0 | 1 | 2 | 3;
export const levelOf = (n: number): Level => (n <= 0 ? 0 : n === 1 ? 1 : n === 2 ? 2 : 3);
export const LEVEL_KO: Readonly<Record<Level, string>> = { 0: "없음", 1: "약", 2: "보통", 3: "강" };
export const dotsOf = (l: Level): string => "●".repeat(l) + "○".repeat(3 - l);

// ---------- 규칙표 3: 영역 6개 ----------
export type AreaId = "work" | "money" | "love" | "people" | "condition" | "change";
/**
 * 영역마다 그 영역을 가리키는 운(R-1.3에서 정함 — 보고서 「정할 것」). 한 신호가 여러 영역을 가리킬 수 있다.
 *  - 돈: 들어오는 돈의 신호(재성 — 안정 · 기회 재물운)만. 경쟁·지출운(겁재)은 「나가는 돈」이라 돈 칸을 진하게 하지 않고 사람·관계와 쉬어 갈 신호로 센다
 *    (넣으면 겁재 달이 돈의 「좋은 달」로 뽑힌다 — 유나 2027 4월).
 *  - 사랑·인연: 인연 신호 = 재성 · 관성 둘 다(성별로 가르지 않음) + 인기·매력운 + 인연·계약운.
 *  - 컨디션: 받쳐 주는 신호 — 재능·표현운(식신: 먹고 쉬는 여유) · 공부·도움운(정인: 돌봄) · 귀인운(도움). 부담 신호(충 · 형 · 경쟁·지출 · 압박)는 쉬어 갈 달이 맡는다.
 */
export const AREAS: readonly { readonly id: AreaId; readonly name: string; readonly lucks: readonly LuckId[] }[] = [
  { id: "work", name: "일·학업", lucks: ["talent", "challenge", "rank", "pressure", "study", "intuition"] },
  { id: "money", name: "돈", lucks: ["steadyMoney", "chanceMoney"] },
  { id: "love", name: "사랑·인연", lucks: ["steadyMoney", "chanceMoney", "rank", "pressure", "charm", "bond"] },
  { id: "people", name: "사람·관계", lucks: ["peer", "rival", "helper", "bond"] },
  { id: "condition", name: "컨디션", lucks: ["talent", "study", "helper"] },
  { id: "change", name: "변화", lucks: ["change", "move", "intuition"] },
];

// ---------- 규칙표 4: 좋은 달 · 쉬어 갈 달(R-1.3 기본안) ----------
/** 좋은 달 = 재능·표현 · 재물(안정 · 기회) · 자리·명예 · 공부·도움 · 귀인 신호가 가장 많은 달. */
export const GOOD: readonly LuckId[] = ["talent", "steadyMoney", "chanceMoney", "rank", "study", "helper"];
/** 쉬어 갈 달 = 충 · 형 · 경쟁·지출 · 압박 신호가 가장 많은 달. */
export const REST_KINDS: readonly SignalKind[] = ["chung", "hyeong"];
export const REST_LUCKS: readonly LuckId[] = ["rival", "pressure"];

// ---------- 계산 ----------
export type NatalPillars = { readonly year: Pillar; readonly month: Pillar; readonly day: Pillar; readonly hour: Pillar | null };
export type FortuneUnitInput = { readonly pillar: Pillar; readonly startKst: string; readonly endKst: string; readonly term: string };
export type FortuneInput = { readonly natal: NatalPillars; readonly year: number; readonly annual: FortuneUnitInput; readonly months: readonly FortuneUnitInput[] };

/** at = 이 신호가 닿는 원국 자리(관계 신호만 — 3장 「원국 × 2027」 그림이 쓴다). */
export type Signal = { readonly kind: SignalKind; readonly luck: LuckId | null; readonly text: string; readonly rest: boolean; readonly good: boolean; readonly at: readonly ChartPosition[] };
export type UnitLuck = { readonly id: LuckId; readonly name: string; readonly n: number; readonly level: Level; readonly lines: readonly string[] };
export type FortuneUnit = {
  readonly key: string; readonly label: string; readonly calYear: number; readonly calMonth: number;
  readonly pillar: Pillar; readonly ganji: string; readonly ganjiKo: string; readonly startKst: string; readonly endKst: string; readonly term: string;
  readonly stemGod: TenGod; readonly branchGod: TenGod;
  readonly signals: readonly Signal[]; readonly lucks: readonly UnitLuck[];
  readonly areas: Readonly<Record<AreaId, number>>; readonly good: number; readonly rest: number;
};
export type AreaResult = { readonly id: AreaId; readonly name: string; readonly n: number; readonly level: Level; readonly lucks: readonly UnitLuck[]; readonly bestMonth: string | null };
export type Fortune = {
  readonly year: number; readonly yearUnit: FortuneUnit; readonly lucks: readonly UnitLuck[]; readonly areas: readonly AreaResult[];
  readonly months: readonly FortuneUnit[]; readonly best: string | null; readonly rest: string | null;
};

const STEMS = "甲乙丙丁戊己庚辛壬癸", BRANCHES = "子丑寅卯辰巳午未申酉戌亥";
const STEM_KO = "갑을병정무기경신임계", BRANCH_KO = "자축인묘진사오미신유술해";
export const charKo = (c: string): string => (STEMS.includes(c) ? STEM_KO[STEMS.indexOf(c)] : BRANCHES.includes(c) ? BRANCH_KO[BRANCHES.indexOf(c)] : c);
export const ganjiKo = (p: Pillar): string => `${charKo(p.stem)}${charKo(p.branch)}`;
const hk = (c: string) => `${charKo(c)}(${c})`;
const POS_STEM: Readonly<Record<ChartPosition, string>> = { year: "연간", month: "월간", day: "일간", hour: "시간" };
const POS_BRANCH: Readonly<Record<ChartPosition, string>> = { year: "연지", month: "월지", day: "일지", hour: "시지" };
const REL_KO: Readonly<Partial<Record<RelationKind, string>>> = { STEM_HAP: "천간합", YUKHAP: "육합", SAMHAP: "삼합", BANGHAP: "방합", CHUNG: "충", HYEONG: "형" };
const mainStem = (b: EarthlyBranch) => HIDDEN_STEMS[b].find(h => h.kind === "MAIN")!.stem as HeavenlyStem;
const natalEntries = (n: NatalPillars): PositionedPillar[] => [
  { position: "year", pillar: n.year }, { position: "month", pillar: n.month }, { position: "day", pillar: n.day }, ...(n.hour ? [{ position: "hour" as const, pillar: n.hour }] : []),
];

/** 관계 한 건의 근거 줄: 「미(未) ↔ 일지 축(丑) · 충」, 반합 「미(未) ↔ 연지 묘(卯) · 삼합 반쪽(해묘미)」. */
function relationText(r: RelationHit, pos: TemporalPosition): string {
  const inc = r.members.find(m => m.position === pos)!, others = r.members.filter(m => m.position !== pos);
  const isStem = r.kind === "STEM_HAP";
  const where = others.map(m => `${(isStem ? POS_STEM : POS_BRANCH)[m.position as ChartPosition]} ${hk(m.char)}`).join(" · ");
  const keyKo = [...r.key].map(charKo).join("");
  const name = r.kind === "SAMHAP" && r.completeness === "half" ? `삼합 반쪽(${keyKo})` : r.kind === "HYEONG" ? `형(${keyKo})` : r.kind === "SAMHAP" || r.kind === "BANGHAP" ? `${REL_KO[r.kind]}(${keyKo})` : REL_KO[r.kind] ?? r.kind;
  return `${hk(inc.char)} ↔ ${where} · ${name}`;
}

/** 유입 지지 하나에 엔진 신살 표(도화 · 홍염 · 역마 · 천을귀인)를 댄다. 기준 글자(연지 · 일간)는 엔진 규칙 종류 그대로. */
function shinsalSignals(n: NatalPillars, branch: EarthlyBranch): Signal[] {
  const out: Signal[] = [];
  for (const rule of shinsalRulesFor(SAJU_CALENDAR_VERSION)) {
    const luck = SHINSAL_LUCK[rule.code];
    if (!luck) continue;
    const src = rule.source;
    let ref: string | null = null;
    if (src.kind === "YEAR_BRANCH_TO_BRANCH" && src.table[n.year.branch]?.includes(branch)) ref = `연지 ${hk(n.year.branch)} 기준`;
    else if (src.kind === "DAY_STEM_TO_BRANCH" && src.table[n.day.stem]?.includes(branch)) ref = `일간 ${hk(n.day.stem)} 기준`;
    if (ref) out.push({ kind: "shinsal", luck, text: `${hk(branch)} · ${SHINSAL_KO[rule.code]}(${ref})`, rest: false, good: GOOD.includes(luck), at: [] });
  }
  return out;
}

const signal = (kind: SignalKind, luck: LuckId | null, text: string, at: readonly ChartPosition[] = []): Signal => ({ kind, luck, text, rest: REST_KINDS.includes(kind) || (!!luck && REST_LUCKS.includes(luck)), good: !!luck && GOOD.includes(luck), at });

/** 기둥 하나(세운 · 월운)의 신호: 천간 십성 · 지지 본기 십성 · 원국과의 합 · 충 · 형(한 건 = 신호 하나, 같은 글자가 두 자리면 두 건 — 엔진이 내는 그대로) · 신살. */
export function signalsOf(n: NatalPillars, pos: TemporalPosition, p: Pillar): Signal[] {
  const dm = n.day.stem, sg = getTenGod(dm, p.stem), bm = mainStem(p.branch), bg = getTenGod(dm, bm);
  const out: Signal[] = [
    signal("stem", TEN_GOD_LUCK[sg], `천간 ${hk(p.stem)} · ${TEN_GOD_KO[sg]}`),
    signal("branch", TEN_GOD_LUCK[bg], `지지 ${hk(p.branch)} 본기 ${hk(bm)} · ${TEN_GOD_KO[bg]}`),
  ];
  const rels = detectRelations([...natalEntries(n), { position: pos, pillar: p }]).filter(r => r.members.some(m => m.position === pos));
  for (const r of rels) {
    const kind = RELATION_SIGNAL[r.kind];
    if (kind) out.push(signal(kind, RELATION_LUCK[kind], relationText(r, pos), r.members.filter(m => m.position !== pos).map(m => m.position as ChartPosition)));
  }
  out.push(...shinsalSignals(n, p.branch));
  return out;
}

/** 신호 → 운 목록(세기 큰 순 → 먼저 드러난 신호 종류 순(천간 · 지지 · 관계 · 신살) → 운 이름표 순). */
export function lucksOf(signals: readonly Signal[]): UnitLuck[] {
  const by = new Map<LuckId, Signal[]>();
  for (const s of signals) if (s.luck) by.set(s.luck, [...(by.get(s.luck) ?? []), s]);
  const order = (id: LuckId) => LUCKS.findIndex(l => l.id === id);
  const first = (ss: readonly Signal[]) => Math.min(...ss.map(s => KIND_ORDER[s.kind]));
  return [...by.entries()].sort(([ia, a], [ib, b]) => b.length - a.length || first(a) - first(b) || order(ia) - order(ib))
    .map(([id, ss]) => ({ id, name: LUCK_OF[id].name, n: ss.length, level: levelOf(ss.length), lines: ss.map(s => s.text) }));
}

const areasOf = (signals: readonly Signal[]): Record<AreaId, number> =>
  Object.fromEntries(AREAS.map(a => [a.id, signals.filter(s => s.luck && a.lucks.includes(s.luck)).length])) as Record<AreaId, number>;

function unitOf(n: NatalPillars, pos: TemporalPosition, u: FortuneUnitInput, key: string, label: string): FortuneUnit {
  const signals = signalsOf(n, pos, u.pillar), dm = n.day.stem;
  return {
    key, label, calYear: Number(u.startKst.slice(0, 4)), calMonth: Number(u.startKst.slice(5, 7)),
    pillar: u.pillar, ganji: `${u.pillar.stem}${u.pillar.branch}`, ganjiKo: ganjiKo(u.pillar), startKst: u.startKst, endKst: u.endKst, term: u.term,
    stemGod: getTenGod(dm, u.pillar.stem), branchGod: getTenGod(dm, mainStem(u.pillar.branch)),
    signals, lucks: lucksOf(signals), areas: areasOf(signals), good: signals.filter(s => s.good).length, rest: signals.filter(s => s.rest).length,
  };
}

/** 가장 큰 값의 달(같으면 tie 값이 작은 달 → 이른 달). 가장 큰 값이 0이면 null. */
function pick(units: readonly FortuneUnit[], val: (u: FortuneUnit) => number, tie: (u: FortuneUnit) => number): string | null {
  let best: FortuneUnit | null = null;
  for (const u of units) if (val(u) > 0 && (!best || val(u) > val(best) || (val(u) === val(best) && tie(u) < tie(best)))) best = u;
  return best?.key ?? null;
}

export function computeFortune(input: FortuneInput): Fortune {
  const n = input.natal;
  const yearUnit = unitOf(n, "annual", input.annual, "year", `${input.year}년`);
  const months = input.months.map((m, i) => {
    const y = Number(m.startKst.slice(0, 4)), mo = Number(m.startKst.slice(5, 7));
    return unitOf(n, "monthly", m, `m${i}`, `${y !== input.year ? `${y}년 ` : ""}${mo}월`);
  });
  const areas: AreaResult[] = AREAS.map(a => {
    const ss = yearUnit.signals.filter(s => s.luck && a.lucks.includes(s.luck));
    return { id: a.id, name: a.name, n: ss.length, level: levelOf(ss.length), lucks: lucksOf(ss), bestMonth: pick(months, u => u.areas[a.id], u => u.rest) };
  });
  return { year: input.year, yearUnit, lucks: yearUnit.lucks, areas, months, best: pick(months, u => u.good, u => u.rest), rest: pick(months, u => u.rest, u => u.good) };
}

/**
 * 엔진 값으로 입력 만들기: 세운 = 입춘 해 기둥, 월운 = 앞 해 축월(소한 ~ 입춘, 「앞 해 마지막 달」) + 그 해 인월 ~ 축월 12절월 — 모두 13달(01 §2.5 · 기존 세운 책과 같음).
 * 달의 끝 = 다음 절입. 절기 이름은 엔진 절입표(getAnnualJieBoundaries)의 이름.
 */
export function fortuneInputOf(natal: NatalPillars, year: number): FortuneInput {
  const prev = getMonthlyPillars(year - 1)[11], cur = getMonthlyPillars(year), nextStart = getMonthlyPillars(year + 1)[0].startKst;
  const names = new Map([year - 1, year, year + 1].flatMap(y => getAnnualJieBoundaries(y)).map(j => [j.instantKst, j.name] as const));
  const list = [prev, ...cur];
  const months = list.map((m, i) => ({ pillar: m.pillar, startKst: m.startKst, endKst: i + 1 < list.length ? list[i + 1].startKst : nextStart, term: names.get(m.startKst) ?? "" }));
  return { natal, year, annual: { pillar: getAnnualPillar(year), startKst: cur[0].startKst, endKst: nextStart, term: names.get(cur[0].startKst) ?? "" }, months };
}

/** 「만든 방법」에 보이는 규칙표(이 파일의 표 그대로). */
export function rulesTable(): { readonly signals: readonly (readonly [string, string, string])[]; readonly areas: readonly (readonly [string, string])[]; readonly levels: string; readonly good: string; readonly rest: string } {
  return {
    signals: LUCKS.map(l => [l.basis, l.name, l.mean] as const),
    areas: AREAS.map(a => [a.name, a.lucks.map(id => LUCK_OF[id].name).join(" · ")] as const),
    levels: "그 운을 가리키는 신호 1개 = 약(●○○) · 2개 = 보통(●●○) · 3개 이상 = 강(●●●)",
    good: `${GOOD.map(id => LUCK_OF[id].name).join(" · ")} 신호가 가장 많은 달`,
    rest: "충 · 형 · 경쟁·지출운 · 큰일·압박운 신호가 가장 많은 달",
  };
}
