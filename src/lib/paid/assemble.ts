/**
 * paid v1 인물 재료 모으기(결정론, 호출 0): 시간 모듈 → 원국 · 명반 · 측정 읽기 → 렌즈별 카드 후보 → 교차 판정 → 카드 고르기 · id · 보충 글감.
 * 보충 글감(측정 40줄 · 지식 보충)은 덕짱 검수 전이라 카드에 draft로 표시한다(S2 결정 5 — 생성에 쓰지 않음).
 */
import { josa } from "./josa";
import { koDate } from "./textChecks";
import { collectFeatureHits } from "@/lib/brief/featureHits";
import type { FeatureHit } from "@/lib/brief/featureTypes";
import { loadKnowledge } from "@/lib/brief/knowledge";
import { analyzeChartDetections } from "@/lib/saju/detections/analyze";
import type { SajuCalcResult, TenGod } from "@/lib/saju/types";
import { computeZiweiChart } from "@/lib/ziwei/chart";
import { loadZiweiKnowledge } from "@/lib/ziwei/knowledge";
import type { ZiweiChart } from "@/lib/ziwei/types";
import MEASURE_LINES from "@/data/paid/measure-lines.json";
import GENDER_LOVE from "@/data/paid/gender-love.json";
import { measureDrafts, mbtiDrafts, myeongriDrafts, pickMyeongri, ziweiDrafts } from "./cards/build";
import { LENS_PREFIX, type Area, type CardDraft, type Lens, type PaidCard } from "./cards/types";
import { MEASURE_AXES, axisOfDim } from "./crosswalk";
import { judge, type Judgement } from "./judge";
import { loadPaidKnowledge } from "./knowledge";
import { leanBand, poleOf, readSnapshot, type MeasureReading } from "./measure/read";
import { FACET_TEXT, type FacetId } from "./measure/snapshot";
import { inputMbti, type PaidPerson } from "./people";
import { bookMbti } from "./measure/mbti";
import { paidSaju } from "./saju";
import { paidBirthTimeOf, type PaidTime } from "./noonBasis";
import { getTenGod } from "@/lib/saju/tenGods";
import type { HeavenlyStem } from "@/lib/saju/types";
import { cycleSpanKo, cycleStartKo, dayunOf, ymRangeKo } from "./sheet";
import { HIDDEN_STEMS } from "@/lib/saju/constants";
import type { EarthlyBranch } from "@/lib/saju/types";
import { groupElements, type TenGodGroupKey } from "@/lib/saju/groupStrength";
import { isMidPct } from "./cards/build";
import { fixTags, fixText, isDraft } from "./review";
import { GROUP_KO, groupPlaces } from "./products/common";
import { splitSentences } from "@/lib/writer/safety/patterns";

/** F1(S5-B 답): 조사는 josa.ts 한 곳에서(받침으로). */
const eunNeun = (w: string) => josa(w, "은/는");
const iGa = (w: string) => josa(w, "이/가");
const TEN_GOD_KO: Readonly<Record<string, string>> = { 比肩: "비견", 劫財: "겁재", 食神: "식신", 傷官: "상관", 偏財: "편재", 正財: "정재", 偏官: "편관", 正官: "정관", 偏印: "편인", 正印: "정인" };
/**
 * 대운 카드(명리 장 「지금 대운의 결」): 대운 천간의 십성(일간 기준) · 60간지 그림 + 대운 층 보충(그림자 · 장면). 지지(본기) 십성도 같이(S3 답 C).
 * K5(S4-r4 답): 「지금 대운」은 엔진 전환 시각으로 고르고(sheet.dayunOf), 다음 대운이 12개월 안에 시작하면 다음 대운 카드도 같은 무게(같은 두드러짐)로 만든다.
 */
function periodCard(dm: HeavenlyStem, ganji: string, k: ReturnType<typeof loadKnowledge>, pk: ReturnType<typeof loadPaidKnowledge>) {
  const tg = getTenGod(dm, ganji[0] as HeavenlyStem), g = k.ganji.get(ganji), sup = pk.period.get(tg);
  const branch = ganji[1] as EarthlyBranch, mainStem = HIDDEN_STEMS[branch].find(h => h.kind === "MAIN")!.stem as HeavenlyStem, btg = getTenGod(dm, mainStem);
  const nm = g?.name ?? ganji;
  const scenes: Partial<Record<Area, { text: string }[]>> = {};
  const AREA: Record<string, Area> = { work: "work", money: "money", love: "love", relationships: "rel", alone: "mind" };
  for (const [d, list] of Object.entries(sup?.major.periodScenes ?? {})) { const a = AREA[d]; if (a) scenes[a] = (list ?? []).filter(x => x.requires.relationship === "any" && x.requires.children === "any" && x.requires.job === "any").map(x => ({ text: x.text })).slice(0, 2); }
  return { tg, btg, mainStem, nm, g, sup, scenes };
}
export function dayunDrafts(m: Pick<PersonMaterial, "time" | "saju" | "person" | "asOf">, k: ReturnType<typeof loadKnowledge>, pk: ReturnType<typeof loadPaidKnowledge>, forceNext = false): CardDraft[] {
  const dy = dayunOf(m as PersonMaterial, m.asOf);
  if (!dy.ok || !dy.current) return [];
  const cur = dy.current, next = dy.next;
  const dm = m.saju.pillars.day.stem as HeavenlyStem;
  // F3(S5-B 답): 작가에게 가는 날짜는 「2027년 5월 10일」까지(시 · 분은 결과지 표에만).
  // P2-A 답 8 ②: 시간 모름이면 연 · 달 범위만(「2033년 3~7월 사이」).
  const when = (c: NonNullable<typeof next>) => (c.startKst ? koDate(c.startKst) : ymRangeKo(c.startRange!));
  const card = (c: typeof cur, role: "current" | "next"): CardDraft => {
    const p = periodCard(dm, c.ganji, k, pk);
    const name = role === "current" ? `지금 대운 ${p.nm}(${TEN_GOD_KO[p.tg]} · ${TEN_GOD_KO[p.btg]})` : `다음 대운 ${p.nm}(${TEN_GOD_KO[p.tg]} · ${TEN_GOD_KO[p.btg]})`;
    // S5-E 답 N4: 기간은 실제 전환 연 · 월(「2017년 5월~2027년 5월」) — 엔진 startYear · endYear(「2017~2026」)와 전환 날짜가 어긋나 보이지 않게.
    const span = role === "current" ? `${cycleSpanKo(dy.cycles, c)} 대운 ${p.nm}${dy.transition ? `(${when(dy.transition.next)}에 끝남)` : ""}` : `${c.startKst ? `${when(c)}부터` : `${when(c)}에 시작하는`} 대운 ${p.nm}`;
    return { lens: "myeongri", key: role === "current" ? `dayun:${c.ganji}` : `dayun:next:${c.ganji}`, name, where: `${span} — 일간에게 천간 ${p.nm[0]}${eunNeun(p.nm[0])} ${TEN_GOD_KO[p.tg]}, 지지 ${p.nm[1]}(본기)${eunNeun(p.nm[1])} ${TEN_GOD_KO[p.btg]}`,
      basis: { ganji: c.ganji, role, tenGod: p.tg, branchMainStem: p.mainStem, branchTenGod: p.btg, startYear: c.startYear, endYear: c.endYear, ...(role === "current" && dy.transition ? { transition: { next: dy.transition.next.ganji, at: dy.transition.at, range: dy.transition.range, daysLeft: dy.transition.daysLeft } } : {}),
        ...(role === "current" && next && !dy.transition ? { next: { ganji: next.ganji, name: k.ganji.get(next.ganji)?.name ?? next.ganji, tenGod: TEN_GOD_KO[getTenGod(dm, next.ganji[0] as HeavenlyStem)], start: cycleStartKo(next) } } : {}) },
      tags: {}, strength: "medium", salience: 1.8, meaning: (p.g?.imageLine ?? "").replace(/해$/, "시기"), image: p.g?.image ?? null, good: [], overuse: p.sup ? [p.sup.major.periodShadow] : [], scenes: p.scenes, ...(p.sup ? { review: [`paid:period:${p.tg}`] } : {}), source: { db: "knowledge-v5/timeline + paid/knowledge(period)", version: "paid-knowledge-v1" } };
  };
  return [card(cur, "current"), ...(dy.transition ? [card(dy.transition.next, "next")] : forceNext && next ? [card(next, "next")] : [])];
}

/** K1(S4-r4 답): 오행 카드의 근거 줄은 결과지와 같은 수(드러난 글자 개수)와 세기 순서(숨은 글자까지)를 그대로 적는다. 정의 문장의 「가장 강하고」는 세기 1위일 때만, 등급 말 「과다」는 「많음」으로. */
const EL_KO: Readonly<Record<string, string>> = { WOOD: "목", FIRE: "화", EARTH: "토", METAL: "금", WATER: "수" };
const EL_ORDER = ["WOOD", "FIRE", "EARTH", "METAL", "WATER"] as const;
export function elementFacts(saju: SajuCalcResult): { countLine: string; tieLine: string | null; strengthOrder: string; maxVisible: string[]; maxWeighted: string } {
  const v = saju.elements.visible as Record<string, number>, w = saju.elements.weighted as Record<string, number>, n = saju.pillars.hour ? "여덟" : "여섯";
  const top = Math.max(...EL_ORDER.map(e => v[e] ?? 0)), maxVisible = EL_ORDER.filter(e => (v[e] ?? 0) === top);
  const NUM = ["", "하나", "둘", "셋", "넷", "다섯", "여섯", "일곱", "여덟"];
  const tieLine = maxVisible.length > 1 ? `${maxVisible.map(e => EL_KO[e]).join("와 ")}가 ${NUM[top] ?? top}씩 같다(가장 많은 것이 하나가 아님)` : null;
  const order = [...EL_ORDER].sort((a, b) => (w[b] ?? 0) - (w[a] ?? 0));
  return { countLine: `드러난 ${n} 글자: ${EL_ORDER.map(e => `${EL_KO[e]} ${v[e] ?? 0}`).join(" · ")}`, tieLine, strengthOrder: `숨은 글자까지 합친 세기: ${order.map(e => `${EL_KO[e]} ${Math.round((w[e] ?? 0) * 10) / 10}`).join(" > ")}`, maxVisible: maxVisible.map(e => EL_KO[e]), maxWeighted: EL_KO[order[0]] };
}
export function fixElementCard(c: CardDraft, saju: SajuCalcResult): CardDraft {
  const m = /^element:([A-Z]+):(STRONG|WEAK|MISSING)$/.exec(c.key); if (!m) return c;
  const f = elementFacts(saju), el = EL_KO[m[1]];
  const isTop = f.maxWeighted === el;
  const meaning = c.meaning.replace(new RegExp(`${el} 과다는`), `${el} 많음은`).replace(/과다/g, "많음").replace(isTop ? /$^/ : /가장 강하고 /, "");
  return { ...c, where: `${c.where} — ${f.countLine}${f.tieLine ? `(${f.tieLine})` : ""} · ${f.strengthOrder}`, meaning, basis: { ...c.basis, counts: f.countLine, tie: f.tieLine, strength: f.strengthOrder } };
}

/**
 * R3(S4-r2 답): 일간이 아닌 천간 · 지지 글자 카드(stem:* · branch:*)는 일간 기준 십성 카드로 읽는다(지지는 엔진 지장간 표의 본기).
 * 같은 십성 카드가 이미 있으면 자리를 합친다. 글자 그림(물상)은 성격 근거 · 판정 재료로 쓰지 않고 basis.glyphs에 비유로만 남긴다.
 */
type Glyph = { readonly pos: string; readonly kind: "천간" | "지지"; readonly char: string; readonly name: string; readonly image: string | null };
function readAsTenGods(hits: readonly FeatureHit[], dm: HeavenlyStem, k: ReturnType<typeof loadKnowledge>): { hits: FeatureHit[]; glyphs: Map<string, Glyph[]> } {
  const out = new Map<string, FeatureHit>(), glyphs = new Map<string, Glyph[]>(), order: string[] = [];
  const put = (h: FeatureHit) => { if (!out.has(h.id)) order.push(h.id); out.set(h.id, h); };
  for (const h of hits) {
    if (h.family !== "stem" && h.family !== "branch") { put(out.has(h.id) ? { ...h, positions: [...new Set([...out.get(h.id)!.positions, ...h.positions])] } : h); continue; }
    const char = h.id.split(":")[1], stem = (h.family === "stem" ? char : HIDDEN_STEMS[char as EarthlyBranch]?.find(x => x.kind === "MAIN")?.stem) as HeavenlyStem | undefined;
    if (!stem) continue;
    const id = `tenGod:${getTenGod(dm, stem)}`;
    if (!k.features.get(id)) continue;
    const prev = out.get(id);
    put(prev ? { ...prev, positions: [...new Set([...prev.positions, ...h.positions])], count: prev.count + h.count } : { id, family: "tenGod", positions: h.positions, strength: h.strength, count: h.count, basis: `R3: ${h.id} → ${id}` } as FeatureHit);
    const f = k.features.get(h.id);
    glyphs.set(id, [...(glyphs.get(id) ?? []), ...h.positions.map(pos => ({ pos: POS_KO[pos] ?? pos, kind: h.family === "stem" ? "천간" as const : "지지" as const, char: KO_CHAR[char] ?? char, name: plainName(f?.name ?? char), image: f?.image ? f.image.metaphor : null }))]);
  }
  return { hits: order.map(id => out.get(id)!), glyphs };
}
const POS_KO: Readonly<Record<string, string>> = { year: "연주", month: "월주", day: "일주", hour: "시주" };
const plainName = (s: string) => s.replace(/\s?\([^)]*\)/g, "").trim();
/** P2-D 답 1장 1: 행동 차원 극 이름(온톨로지 label)의 1인칭은 유료 층에서만 바꾼다(지식 파일은 그대로). 판정 쪽 이름(sides · firm)으로 작가에게 간다. */
export const DIM_POLE_FIXES: Readonly<Record<string, string>> = { "내가 이끔": "주도권을 쥠", "내 방식대로": "자기 방식대로", "내 것으로 챙김": "자기 것으로 챙김", "내 만족이면 됨": "스스로 만족하면 됨" };
export const dimPole = (label: string): string => DIM_POLE_FIXES[label] ?? label;
/** R4: 「없음」이 흔히 함축하는 약점 쪽 차원(확실한 결과 부딪치는지 볼 때만 쓴다 — 판정 재료 아님). */
export const NONE_IMPLIES: Readonly<Record<string, readonly (readonly [string, 1 | -1])[]>> = {
  WEALTH: [["spendingControl", -1], ["planning", -1]], OFFICER: [["ruleAdherence", -1], ["planning", -1], ["dutifulness", -1]],
  RESOURCE: [["learningDrive", -1], ["introspection", -1]], OUTPUT: [["verbalOutput", -1]], PEER: [["independence", -1]],
};

export type PersonMaterial = {
  readonly person: PaidPerson;
  /** 기준일(KST 날짜) — 지금 대운 · 대운 전환 · 결과지에 쓴다. */
  readonly asOf: string;
  /** ORD-1: 임의 기준(정오) 책이면 assumed가 붙는다(noonBasis.ts). */
  readonly time: PaidTime;
  readonly saju: SajuCalcResult;
  readonly ziwei: ZiweiChart | null;
  readonly measure: MeasureReading | null;
  readonly cards: readonly PaidCard[];
  readonly judgements: readonly Judgement[];
  readonly versions: { readonly knowledge: string; readonly ziweiDb: string; readonly measureLines: string };
  /** 궁합: 상대 재료(검사가 상대 MBTI · 간지 · 별 · 이름을 입력으로 본다). */
  readonly partner?: PersonMaterial;
};

const KO_CHAR: Readonly<Record<string, string>> = Object.fromEntries([..."甲乙丙丁戊己庚辛壬癸"].map((c, i) => [c, "갑을병정무기경신임계"[i]]).concat([..."子丑寅卯辰巳午未申酉戌亥"].map((c, i) => [c, "자축인묘진사오미신유술해"[i]])));
const GROUP_GODS: Readonly<Record<string, readonly TenGod[]>> = { PEER: ["比肩", "劫財"], OUTPUT: ["食神", "傷官"], WEALTH: ["偏財", "正財"], OFFICER: ["偏官", "正官"], RESOURCE: ["偏印", "正印"] };
const FACET_AREA: Readonly<Record<string, Area>> = { 에너지: "rel", 관계: "rel", 일: "work", 생각: "mind", 마음: "mind", "가까운 관계": "love", 유머: "rel", 맞춤: "rel", "나만 아는 나": "mind" };
type Line = { facet: FacetId; pole: "low" | "high"; meaning: string; good: string; overuse: string; scene: string | null; tip?: string };
const LINES = new Map((MEASURE_LINES as { lines: Line[] }).lines.map(l => [`${l.facet}:${l.pole}`, l]));
/** P2-B 답 0장: 기운 쪽 60~79%(「조금」, leanBand slight)는 bank-v2 「조금」 구간 글감(mild) — 양 끝 글감(lines)은 80% 이상(뚜렷)에만. 키 measure-lines:{면}:{low|high}:mild. */
const MILD_LINES = new Map(((MEASURE_LINES as unknown as { mild?: Line[] }).mild ?? []).map(l => [`${l.facet}:${l.pole}`, l]));
const OTHER_LINES = new Map(((MEASURE_LINES as unknown as { others?: { facet: string; kind: string; text: string; from: string }[] }).others ?? []).map(l => [`${l.facet}:${l.kind}`, { text: l.text, from: l.from }]));
const MIDS = new Map(((MEASURE_LINES as unknown as { mids?: { facet: string; text: string; from: string }[] }).mids ?? []).map(l => [l.facet, l]));
/** 남 카드 글감: 나와 같은 쪽이면 agree, 20점 넘게 다르면 gap(방향 · 크기), 그 밖에는 없음(같은 문장을 되풀이하지 않는다). */
function othersLine(f: FacetId, selfPct: number | null, othersPct: number): { text: string; from: string } | null {
  const side = (x: number) => { const p = poleOf(x); return p === "+" ? "high" : p === "-" ? "low" : "mid"; };
  if (selfPct !== null && Math.abs(othersPct - selfPct) >= 20) return OTHER_LINES.get(`${f}:gap-${othersPct > selfPct ? "higher" : "lower"}-${Math.abs(othersPct - selfPct) >= 40 ? "40" : "20"}`) ?? null;
  if (selfPct !== null && side(selfPct) !== "mid" && side(selfPct) === side(othersPct)) return OTHER_LINES.get(`${f}:agree-${side(othersPct)}`) ?? null;
  return null;
}

/**
 * 「없음」 새 상태(S2 답 보충 ③ · S3 답 3): 드러난 글자(천간 + 지지 본기 — 오행 개수 elements.visible과 같은 기준)에 그 묶음 오행이 0개일 때만.
 * 비겁은 일간 자신을 뺀다(groupStrength.ts 최종판3 1과 같음). 지장간에 그 묶음 십성이 있으면 hidden — 작가는 「겉으로는 없고 속에 숨어 있다」.
 * 글감의 「원국에 하나도 없는」은 「드러난 여덟 글자에 없는」(시간 모름이면 여섯 글자)으로 바꾼다. 엔진은 그대로.
 */
export function groupNoneDrafts(saju: SajuCalcResult): CardDraft[] {
  const pk = loadPaidKnowledge(), els = groupElements(saju.dayMaster), n = saju.pillars.hour ? "여덟" : "여섯";
  const fixNone = (s: string) => s.replace(/원국에 하나도 없는/g, `드러난 ${n} 글자에 없는`).replace(/원국에 하나도 없/g, `드러난 ${n} 글자에 없`).replace(/원국에 없/g, `드러난 ${n} 글자에 없`);
  return (Object.keys(GROUP_GODS) as TenGodGroupKey[]).flatMap(g => {
    const visible = (saju.elements.visible[els[g]] ?? 0) - (g === "PEER" ? 1 : 0);
    if (visible > 0) return [];
    const e = pk.groupNone.get(g);
    if (!e) return [];
    // 지장간은 엔진 표(saju.tenGods.hiddenStems)를 그대로 — 본기는 드러난 글자에 이미 셌으므로 0개인 묶음이면 여기 걸리는 것은 중기 · 여기뿐이다.
    const hiddenIn = saju.tenGods.hiddenStems.filter(h => h.tenGod && GROUP_GODS[g].includes(h.tenGod)).map(h => `${h.branch}:${h.stem}`);
    const hidden = hiddenIn.length > 0;
    const ko = (x: string) => KO_CHAR[x] ?? x;
    // S5-E 답 N3: 숨은 글자마다 실제 십성을 붙인다(「진 속 계(정관)」) — 묶음 이름만 주면 작가가 묶음의 십성 둘 다 숨어 있다고 쓴다(e1 「편관과 정관은 … 진 속 계에 숨어 있어요」).
    const tgOf = new Map(saju.tenGods.hiddenStems.filter(h => h.tenGod).map(h => [`${h.branch}:${h.stem}`, TEN_GOD_KO[h.tenGod!] ?? h.tenGod!]));
    const hiddenKo = hidden ? [...new Set(hiddenIn)].map(x => { const [b, st] = x.split(":"); return `${ko(b)} 속 ${ko(st)}(${tgOf.get(x)})`; }).join(" · ") : "";
    const label = e.name.replace(/\s?\([^)]*\)/, "").replace(/ 없음$/, "");
    // S4 답 E3: 숨어 있음 / 완전 없음 문장을 나눈다. 이번에는 뜻 · 좋은 면 · 숨음 줄만(과사용 · 장면은 다른 시선과 부딪쳐 싣지 않음).
    const definition = splitSentences(fixNone(e.meaning))[0] ?? fixNone(e.meaning);
    const hiddenText = hidden ? `겉으로 드러난 ${n} 글자에는 없고 지장간(${hiddenKo})에 숨어 있어, 조건이 맞을 때 꺼내 쓰는 힘입니다.` : null;
    return [{ lens: "myeongri" as const, key: e.id, name: `${label} 없음${hidden ? "(속에 숨어 있음)" : ""}`, where: `드러난 ${n} 글자에 ${label}${iGa(label)} 없음${hidden ? ` — 지장간(${hiddenKo})에는 있음` : " — 지장간에도 없음"}`, basis: { group: g, visible: 0, hidden, hiddenIn, ...(hiddenText ? { hiddenText } : {}) },
      // R1(S4-r2 답): 숨어 있음이면 「좋은 면」(없을 때 좋은 점)을 쓰지 않는다 — 숨음 줄과 다리 지침만. R4: implies(약점 쪽 차원)는 반대 거르기에만.
      tags: {}, strength: "medium" as const, salience: 1.7, meaning: hidden ? `${definition} ${hiddenText}` : fixNone(e.meaning), image: null, good: hidden ? [] : [e.none, ...e.strengths].slice(0, 4).map(fixNone), overuse: [], scenes: {}, review: [`paid:ten-god-group-none:${g}`], source: { db: "paid/knowledge", version: "paid-knowledge-v1" } }]
      .map(c => ({ ...c, basis: { ...c.basis, implies: NONE_IMPLIES[g] ?? [], ...(hidden ? {} : { noneLine: fixNone(e.none) }) } }));
  });
}

/**
 * 상품별 재료 갈래(P5, S4-r4 답 3장 A): 엔진 계산은 그대로, 카드 고르기 · 더할 카드 · 측정 면 · 판정 축만 바꾼다. 비우면 종합과 같다.
 */
export type AssembleOpts = {
  /** 명리에서 꼭 넣을 카드(기본: 일주 · 일간 · 대운 · 「없음」). */
  readonly core?: (c: CardDraft) => boolean;
  /** 명리 고를 장 수(기본 6, 판정 근거로 최대 9). */
  readonly myeongriPick?: number;
  /** 더할 카드(엔진 값으로 만든 상품 전용 카드). 명리 쪽은 꼭 넣는다. */
  readonly extraMyeongri?: (ctx: { saju: SajuCalcResult; person: PaidPerson; hits: readonly FeatureHit[]; k: ReturnType<typeof loadKnowledge> }) => CardDraft[];
  readonly extraZiwei?: (chart: ZiweiChart, zk: ReturnType<typeof loadZiweiKnowledge>) => CardDraft[];
  readonly extraMbti?: (type: string, k: ReturnType<typeof loadKnowledge>) => CardDraft[];
  /** 측정-나 카드로 쓸 면(기본: 두드러진 순 6장). 지도는 maps에 든 것만(기본 둘 다). */
  readonly selfFacets?: readonly FacetId[];
  readonly maps?: readonly ("map:attachment" | "map:focus")[];
  /** 이 상품에서 쓰는 판정 축. */
  readonly axis?: (axis: string) => boolean;
};

export function assemblePerson(person: PaidPerson, asOf: string, knowledgeVersion: string, opts: AssembleOpts = {}): PersonMaterial {
  const k = loadKnowledge(), pk = loadPaidKnowledge();
  const time = paidBirthTimeOf(person);
  const saju = paidSaju(time, person.gender);
  const rawHits = collectFeatureHits(saju, analyzeChartDetections(saju));
  const { hits, glyphs } = readAsTenGods(rawHits, saju.dayMaster as HeavenlyStem, k);
  const dayun = dayunDrafts({ time, saju, person, asOf }, k, pk);
  // S4 답 4: 같은 묶음이면 「없음」만 쓰고 v5 「부족」(tenGodBalance:<묶음>:*)은 뺀다.
  const none = groupNoneDrafts(saju), noneGroups = new Set(none.map(c => String(c.basis.group)));
  const dmName = k.features.get(`dayMaster:${saju.dayMaster}`)?.name ? plainName(k.features.get(`dayMaster:${saju.dayMaster}`)!.name) : saju.dayMaster;
  let v5 = myeongriDrafts(hits, k, knowledgeVersion).filter(c => !noneGroups.has(c.key.match(/^tenGodBalance:([A-Z]+):/)?.[1] ?? "")).map(c => fixElementCard(c, saju)).map(c => fixGroupScoreLine(c, saju))
    .map(c => { const gl = glyphs.get(c.key); return gl ? { ...c, where: `${c.where} — ${gl.map(x => `${x.pos} ${x.kind} ${x.char}`).join(" · ")}${eunNeun(gl[gl.length - 1].char)} ${dmName}에게 ${c.name}`, basis: { ...c.basis, glyphs: gl } } : c; });
  // R2(S4-r2 답): 없는 오행이 없는 십성 묶음과 같은 사실이면(庚의 목 = 재성) 오행 카드를 「없음」 카드에 합친다(오행 카드 태그는 합친 카드로).
  const els = groupElements(saju.dayMaster);
  const merged = none.map(c => {
    const g = String(c.basis.group) as TenGodGroupKey, el = v5.find(x => x.key === `element:${els[g]}:MISSING`);
    if (!el) return c;
    v5 = v5.filter(x => x !== el);
    const elName = el.name.replace(/\s*없음$/, ""), label = c.name.replace(/\s?없음.*$/, "");
    return { ...c, name: `${c.name.replace(/(없음)/, `$1`)}(${elName} 없음)`, where: `${elName}${iGa(elName)} 없다 = ${dmName}에게 ${label}${iGa(label)} 없다 — ${c.where}`, meaning: `${elName}${iGa(elName)} 없다는 건 ${dmName}에게 ${label}${iGa(label)} 없다는 뜻입니다. ${c.meaning}`, tags: el.tags, basis: { ...c.basis, mergedElement: el.key } };
  });
  const extraM = opts.extraMyeongri ? opts.extraMyeongri({ saju, person, hits, k }) : [];
  const mDrafts = [...v5, ...merged, ...dayun, ...extraM];
  let ziwei: ZiweiChart | null = null, zDrafts: CardDraft[] = [];
  const zk = loadZiweiKnowledge();
  // P3 답 2 · 1장 3: 대략 시각도 시진 가운데 시계 시각(time.clock)으로 명반을 세운다 — 명궁도 시진으로 정해진다(엔진 그대로).
  if (time.clock) {
    ziwei = computeZiweiChart({ birthDate: time.clock.date, birthTime: time.clock.time, birthTimeUnknown: false, gender: person.gender }, asOf, time.policy);
    zDrafts = [...ziweiDrafts(ziwei, zk, "ziwei-db"), ...(opts.extraZiwei ? opts.extraZiwei(ziwei, zk) : [])];
  }
  // P2-A 답 5(결정 7): 판정 렌즈는 입력 MBTI만(구매자 입력 → 측정 때 입력). 입력이 없으면 「내 답으로 계산한 유형」을 MBTI 장 글감에만 —
  // 장면을 떼어 컨설팅 장으로 가지 않게 하고(basis.computed), 판정에는 넘기지 않는다(같은 답에서 나온 값이라 일치가 저절로 생긴다).
  const mbti = inputMbti(person), bm = bookMbti(person);
  const bAll = bm.type ? [...mbtiDrafts(bm.type, k, knowledgeVersion), ...(opts.extraMbti ? opts.extraMbti(bm.type, k) : [])] : [];
  const bDrafts = bm.computed ? bAll.map(computedMbtiCard) : bAll;
  const measure = person.snapshot ? readSnapshot(person.snapshot) : null;
  const md = measure && person.snapshot ? measureDrafts(measure, person.snapshot.data.selfWords, person.snapshot.data.friendWords, person.snapshot.id) : { self: [], others: [] };
  // 판정은 측정 면 카드 전부(극인 면)를 본다 — 고르기 전에.
  const allSelfFacets: CardDraft[] = measure ? Object.values(measure.facets).filter(f => f.self && f.self.pole !== "mid").map(f => ({ ...md.self.find(c => c.key === `facet:${f.facet}`) ?? facetSelfCard(f.facet, f.self!.pct, person.snapshot!.id) })) : [];
  const ziweiMbti = new Map([...zk.mbti.entries()].map(([key, r]) => [key, { id: r.id, kind: r.kind, dimension: r.dimension, why: r.why, ...(r.scene ? { scene: { text: r.scene.text } } : {}) }]));
  const dimPoles = new Map(k.ontology.dimensions.map(d => [d.id, { name: d.name, plus: dimPole(d.poles.plus.label), minus: dimPole(d.poles.minus.label) }]));
  const mbtiLinks = new Map([...k.features.values()].map(f => [f.id, f.mbtiLinks]));
  const judgements = judge({ measure, mbti, drafts: [...mDrafts, ...zDrafts, ...(bm.computed ? [] : bDrafts), ...allSelfFacets, ...md.others], fusion: k.fusionByFeature, mbtiLinks, ziweiMbti, dimPoles }).filter(j => !opts.axis || opts.axis(j.axis));
  // 고르기(명리): 일주 · 일간을 먼저 넣고 두드러진 순서로 6장. 판정 근거는 고른 카드 안에서 찾고, 없으면 받쳐 주는 카드 1장을 더한다(최대 9장).
  // 「없음」 카드도 꼭 넣는다(S4 전 보충 2026-11-30: 전에는 두드러짐 순 6장 고르기에서 밀려 P1~P4 모두 빠졌다).
  const isCore = opts.core ?? ((c: CardDraft) => c.basis.family === "dayPillar" || c.basis.family === "dayMaster" || c.key.startsWith("dayun:") || c.key.startsWith("paid:tenGodBalance:"));
  const core = new Set(mDrafts.filter(c => isCore(c) || extraM.includes(c)).map(c => c.key));
  const nPick = opts.myeongriPick ?? 6;
  const pickedM = pickMyeongri(mDrafts, core, nPick);
  for (const j of judgements) for (const l of j.lenses.filter(x => x.lens === "myeongri")) {
    if (l.cards.some(key => pickedM.some(c => c.key === key)) || pickedM.length >= nPick + 3) continue;
    const add = mDrafts.find(c => c.key === l.cards[0]); if (add) pickedM.push(add);
  }
  const keep = new Set(pickedM.map(c => c.key));
  const trimmed: Judgement[] = judgements.map(j => ({ ...j, lenses: j.lenses.map(l => (l.lens === "myeongri" || l.lens === "ziwei") ? { ...l, cards: l.cards.filter(key => l.lens === "ziwei" || keep.has(key)).slice(0, 2) } : l) }));
  for (const j of trimmed) if (j.kind === "gap" && measure) { const f = j.axis as FacetId; if (!allSelfFacets.some(c => c.key === `facet:${f}`) && measure.facets[f].self) allSelfFacets.push(facetSelfCard(f, measure.facets[f].self!.pct, person.snapshot!.id)); }
  const cited = new Set(trimmed.flatMap(j => j.lenses.flatMap(l => l.cards)));
  // 상품별 측정 면: selfFacets가 있으면 그 면(스스로 답한 값이 있는 것)과 지도(maps)만, 판정 근거 면은 그대로 더한다.
  const baseSelf = opts.selfFacets && measure && person.snapshot
    ? [...opts.selfFacets.filter(f => measure.facets[f].self && measure.facets[f].self!.pole !== "mid").map(f => md.self.find(c => c.key === `facet:${f}`) ?? facetSelfCard(f, measure.facets[f].self!.pct, person.snapshot!.id)), ...md.self.filter(c => c.key.startsWith("map:") && (opts.maps ?? ["map:attachment", "map:focus"]).includes(c.key as "map:attachment"))]
    : md.self.filter(c => !c.key.startsWith("map:") || (opts.maps ?? ["map:attachment", "map:focus"]).includes(c.key as "map:attachment"));
  const selfPicked = [...baseSelf, ...allSelfFacets.filter(c => cited.has(c.key) && !baseSelf.some(x => x.key === c.key))];
  const othersPicked = [...md.others.filter(c => !c.key.startsWith("map:") || (opts.maps ?? ["map:attachment", "map:focus"]).includes("map:attachment")), ...[...cited].filter(key => key.endsWith(":others") && !md.others.some(c => c.key === key)).map(key => othersCard(key, measure!, person.snapshot!.id))];
  const drafts: CardDraft[] = [...selfPicked, ...othersPicked, ...pickedM, ...zDrafts, ...bDrafts].map(c => genderScenes(finalize(withSupplement(c, pk)), person.gender));
  const cards = assignIds(drafts, trimmed);
  return { person, asOf, time, saju, ziwei, measure, cards, judgements: renameCards(trimmed, cards), versions: { knowledge: knowledgeVersion, ziweiDb: zk.files.length ? `ziwei-db:${zk.files.length}files` : "none", measureLines: (MEASURE_LINES as { version: string }).version } };
}

/** 계산한 유형 카드(P2-A 답 5): 근거 줄에 계산한 유형이라고 적고, 장면은 뗀다(MBTI 장 글감에만). */
export const computedMbtiCard = (c: CardDraft): CardDraft => ({ ...c, where: `${c.where}(MBTI 입력 없음 — 스스로 한 답으로 계산한 유형)`, basis: { ...c.basis, computed: true }, scenes: {} });
function facetSelfCard(f: FacetId, pct: number, snapshotId: string): CardDraft {
  return { lens: "measureSelf", key: `facet:${f}`, name: `${FACET_TEXT[f].name} ${pct}%`, where: `스스로 답한 ${FACET_TEXT[f].name} ${pct}%(${isMidPct(pct) ? "가운데" : `${poleOf(pct) === "+" ? FACET_TEXT[f].high : FACET_TEXT[f].low} 쪽`})`, basis: { facet: f, pct }, tags: { [`facet:${f}`]: (pct - 50) / 50 },
    strength: Math.abs(pct - 50) >= 30 ? "strong" : Math.abs(pct - 50) >= 15 ? "medium" : "weak", salience: Math.abs(pct - 50) / 15, meaning: `${FACET_TEXT[f].low} ↔ ${FACET_TEXT[f].high}`, image: null, good: [], overuse: [], scenes: {}, draft: true, source: { db: "measure-snapshot", version: snapshotId } };
}
function othersCard(key: string, m: MeasureReading, snapshotId: string): CardDraft {
  const f = key.split(":")[1] as FacetId, o = m.facets[f].others!;
  return { lens: "measureOthers", key, name: `${FACET_TEXT[f].name} ${o.pct}%(친구들)`, where: `친구들이 답한 ${FACET_TEXT[f].name} ${o.pct}%(${isMidPct(o.pct) ? "가운데" : `${poleOf(o.pct) === "+" ? FACET_TEXT[f].high : FACET_TEXT[f].low} 쪽`})`, basis: { facet: f, pct: o.pct, answers: o.answers, selfPct: m.facets[f].self?.pct ?? null }, tags: { [`facet:${f}`]: (o.pct - 50) / 50 },
    strength: "medium", salience: Math.abs(o.pct - 50) / 15, meaning: `${FACET_TEXT[f].low} ↔ ${FACET_TEXT[f].high}`, image: null, good: [], overuse: [], scenes: {}, draft: true, source: { db: "measure-snapshot", version: snapshotId } };
}

/**
 * K3(S4-r4 답): 관성을 상대(남편 별)로 읽는 연애 글은 여성에게만, 재성을 상대(아내 별)로 읽는 글은 남성에게만 — 다른 성별이면 그 장면을 싣지 않는다.
 * 목록은 사람이 고른 데이터(src/data/paid/gender-love.json, 근거 · 출처 칸 포함). 자기 성향 연애 장면(연애할 때 나는 어떻다)은 성별과 상관없어 그대로 둔다.
 */
const GENDER_ONLY = new Map((GENDER_LOVE as { items: { text: string; gender: "FEMALE" | "MALE" }[] }).items.map(x => [x.text, x.gender]));
export function genderScenes<T extends CardDraft>(c: T, gender: "MALE" | "FEMALE"): T {
  const ok = (t: string) => { const g = GENDER_ONLY.get(t); return !g || g === gender; };
  const scenes = Object.fromEntries(Object.entries(c.scenes).map(([a, list]) => [a, (list ?? []).filter(s => ok(s.text) && (!s.broad || ok(s.broad)))]).filter(([, l]) => (l as unknown[]).length));
  return { ...c, scenes, good: c.good.filter(ok), overuse: c.overuse.filter(ok) };
}
export const genderOnlyOf = (text: string) => GENDER_ONLY.get(text) ?? null;

/**
 * G2(S5-C 답): v5 십성 묶음 세기 카드(tenGodBalance:<묶음>:WEAK|STRONG)의 뜻 첫 줄 「~의 점수가 기준보다 낮아/크게 많아 …」는 내부 계산 말이라,
 * 엔진이 센 드러난 자리 수(groupPlaces)로 쉬운 말로 바꿔 끼운다(v5 파일은 그대로). 예: 「관성은 있지만 드러난 자리가 한 곳뿐이라, 나를 묶는 규칙과 책임의 틀이 얇은 구성입니다.」
 */
const GROUP_CLAUSE: Readonly<Record<string, { weak: string; strong: string }>> = {
  PEER: { weak: "나와 같은 편에서 받쳐 주는 힘이 얇은", strong: "나와 같은 편의 힘이 두터운" },
  OUTPUT: { weak: "표현하고 만들어 내는 힘이 얇은", strong: "말과 손, 아이디어가 쉬지 않고 밖으로 나오는" },
  WEALTH: { weak: "돈과 결과를 세는 감각이 옅은", strong: "돈과 성과, 현실의 일이 쉬지 않고 몰려오는" },
  OFFICER: { weak: "나를 묶는 규칙과 책임의 틀이 얇은", strong: "지켜야 할 기준과 평가가 사방에서 오는" },
  RESOURCE: { weak: "받쳐 주고 쉬게 하는 힘이 얇은", strong: "생각과 준비, 받는 힘이 넘치는" },
};
const NUM_KO = ["", "한", "두", "세", "네", "다섯", "여섯", "일곱", "여덟"];
export function fixGroupScoreLine(c: CardDraft, saju: PersonMaterial["saju"]): CardDraft {
  const mm = /^tenGodBalance:([A-Z]+):(WEAK|STRONG)$/.exec(c.key);
  if (!mm || !/점수/.test(c.meaning)) return c;
  const [, group, side] = mm, label = GROUP_KO[group], cl = GROUP_CLAUSE[group], g = groupPlaces(saju, group), n = g.shown.length;
  const line = side === "WEAK"
    ? `${label}${josa(label, "은/는")} ${n ? `있지만 드러난 자리가 ${NUM_KO[n] ?? n} 곳뿐이라` : g.hidden.length ? "드러난 글자에 없고 지장간에만 있어" : "드러난 글자에도 지장간에도 없어"}, ${cl.weak} 구성입니다.`
    : `${label}${josa(label, "이/가")} ${n >= 2 ? `드러난 자리에 ${NUM_KO[n] ?? n} 곳이나 있어` : "숨은 글자까지 합치면 두텁게 있어"}, ${cl.strong} 구성입니다.`;
  const sents = c.meaning.split(/(?<=[.!?])\s+/);
  return { ...c, meaning: sents.map(s => (/점수/.test(s) ? line : s)).join(" "), basis: { ...c.basis, groupShown: g.shown, groupHidden: g.hidden } };
}
/** 카드 글을 검수 고침(TEXT_FIXES)으로 바꾸고, review 키로 draft를 정한다(S3 답). */
function finalize(c: CardDraft): CardDraft {
  const f = fixText;
  const scenes = Object.fromEntries(Object.entries(c.scenes).map(([a, list]) => [a, (list ?? []).map(s => ({ ...s, text: f(s.text), ...(s.broad ? { broad: f(s.broad) } : {}) }))]));
  const { draft: _d, ...rest } = c; void _d;
  return { ...rest, tags: fixTags(c.key, c.tags), meaning: f(c.meaning), good: c.good.map(f), overuse: c.overuse.map(f), scenes, ...(isDraft(c.review) ? { draft: true } : {}) };
}
/** 보충 글감: 측정 면 40줄(가운데는 41~59 결론 한 줄, v4) · 남 카드 문장 · MBTI 강점 · 합충 짝. review 키 = 뱅크 칸 경로 · 보충 파일 id. */
function withSupplement(c: CardDraft, pk: ReturnType<typeof loadPaidKnowledge>): CardDraft {
  if (c.lens === "measureOthers" && c.key.startsWith("facet:")) {
    const f = String(c.basis.facet) as FacetId, line = othersLine(f, typeof c.basis.selfPct === "number" ? c.basis.selfPct : null, Number(c.basis.pct));
    return { ...c, meaning: line?.text ?? "", good: [], overuse: [], scenes: {}, review: line ? [`bank:${line.from}`] : [] };
  }
  if (c.lens === "measureSelf" && c.key.startsWith("facet:")) {
    const f = String(c.basis.facet) as FacetId, pct = Number(c.basis.pct);
    // S3 답 A: 가운데(v4 — 41~59, S5-E 답 N5)는 극 글감을 쓰지 않는다 — 그 면의 가운데 결론 한 줄만.
    if (isMidPct(pct)) { const mid = MIDS.get(f); return { ...c, meaning: mid?.text ?? "", good: [], overuse: [], scenes: {}, review: mid ? [`bank:${mid.from}`] : [] }; }
    // P2-B 답 0장: 구간은 leanBand 하나(v4) — 뚜렷(80 이상)은 양 끝 글감, 조금(60~79)은 mild 글감.
    const pole = poleOf(pct) === "+" ? "high" : "low", mild = leanBand(pct) === "slight", line = (mild ? MILD_LINES : LINES).get(`${f}:${pole}`);
    if (!line) return { ...c, review: [] };
    return { ...c, meaning: line.meaning, good: [line.good], overuse: [line.overuse], scenes: line.scene ? { [FACET_AREA[FACET_TEXT[f].group] ?? "mind"]: [{ text: line.scene }] } : {}, review: [`measure-lines:${f}:${pole}${mild ? ":mild" : ""}`] };
  }
  if (c.lens === "mbti" && !c.key.includes(":fn:")) {
    const s = pk.mbtiStrengths.get(c.key);
    return s ? { ...c, good: s.strengths, review: [`paid:mbti-strengths:${c.key}`] } : c;
  }
  if (c.lens === "myeongri" && c.basis.variantKey) {
    const s = pk.relationPairs.get(`${c.key}:${String(c.basis.variantKey)}`);
    if (!s) return c;
    const scenes: Partial<Record<Area, { text: string }[]>> = {};
    const AREA: Record<string, Area> = { work: "work", money: "money", love: "love", relationships: "rel", alone: "mind" };
    for (const [d, list] of Object.entries(s.scenes)) { const a = AREA[d]; if (a) scenes[a] = (list ?? []).filter(x => x.requires.relationship === "any" && x.requires.children === "any" && x.requires.job === "any").map(x => ({ text: x.text })).slice(0, 2); }
    return { ...c, name: s.name, good: s.strengths, scenes, review: [`paid:relation-pairs:${c.key}:${String(c.basis.variantKey)}`] };
  }
  return c;
}

/** 렌즈마다 두드러진 순서로 id(s1 · o1 · m1 · z1 · b1). 같은 렌즈 판정 극과 반대인 태그는 그 카드로 말하지 않을 축(suppress). */
function assignIds(drafts: readonly CardDraft[], js: readonly Judgement[]): PaidCard[] {
  const out: PaidCard[] = [];
  const counter = new Map<Lens, number>();
  for (const lens of ["measureSelf", "measureOthers", "myeongri", "ziwei", "mbti"] as const) {
    for (const c of drafts.filter(d => d.lens === lens).sort((a, b) => b.salience - a.salience)) {
      const n = (counter.get(lens) ?? 0) + 1; counter.set(lens, n);
      const suppress: string[] = [];
      for (const j of js) {
        const lr = j.lenses.find(l => l.lens === lens);
        const ax = MEASURE_AXES.find(a => a.id === j.axis) ?? (j.axis.startsWith("dim:") ? axisOfDim(j.axis.slice(4)) : null);
        if (!lr || !ax?.dim) continue;
        const v = (c.tags[ax.dim] ?? 0) * (ax.dimSign ?? 1);
        if (Math.abs(v) >= 0.4 && Math.sign(v) !== (lr.pole === "+" ? 1 : -1)) suppress.push(j.axis);
      }
      out.push({ ...c, id: `${LENS_PREFIX[lens]}${n}`, ...(suppress.length ? { suppress } : {}) });
    }
  }
  return out;
}
const renameCards = (js: readonly Judgement[], cards: readonly PaidCard[]): Judgement[] => {
  const idOf = new Map(cards.map(c => [c.key, c.id]));
  return js.map(j => ({ ...j, lenses: j.lenses.map(l => ({ ...l, cards: l.cards.map(key => idOf.get(key) ?? `?${key}`) })) }));
};
