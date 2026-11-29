/**
 * paid v1 인물 재료 모으기(결정론, 호출 0): 시간 모듈 → 원국 · 명반 · 측정 읽기 → 렌즈별 카드 후보 → 교차 판정 → 카드 고르기 · id · 보충 글감.
 * 보충 글감(측정 40줄 · 지식 보충)은 덕짱 검수 전이라 카드에 draft로 표시한다(S2 결정 5 — 생성에 쓰지 않음).
 */
import { collectFeatureHits } from "@/lib/brief/featureHits";
import { loadKnowledge } from "@/lib/brief/knowledge";
import { analyzeChartDetections } from "@/lib/saju/detections/analyze";
import type { SajuCalcResult, TenGod } from "@/lib/saju/types";
import { computeZiweiChart } from "@/lib/ziwei/chart";
import { loadZiweiKnowledge } from "@/lib/ziwei/knowledge";
import type { ZiweiChart } from "@/lib/ziwei/types";
import MEASURE_LINES from "@/data/paid/measure-lines.json";
import { measureDrafts, mbtiDrafts, myeongriDrafts, pickMyeongri, ziweiDrafts } from "./cards/build";
import { LENS_PREFIX, type Area, type CardDraft, type Lens, type PaidCard } from "./cards/types";
import { MEASURE_AXES, axisOfDim } from "./crosswalk";
import { judge, type Judgement } from "./judge";
import { loadPaidKnowledge } from "./knowledge";
import { readSnapshot, type MeasureReading } from "./measure/read";
import { FACET_TEXT, type FacetId } from "./measure/snapshot";
import type { PaidPerson } from "./people";
import { paidSaju } from "./saju";
import { resolvePaidBirthTime, type PaidBirthTime } from "./time/resolve";
import { getTenGod } from "@/lib/saju/tenGods";
import type { HeavenlyStem } from "@/lib/saju/types";
import { dayunOf } from "./sheet";

const TEN_GOD_KO: Readonly<Record<string, string>> = { 比肩: "비견", 劫財: "겁재", 食神: "식신", 傷官: "상관", 偏財: "편재", 正財: "정재", 偏官: "편관", 正官: "정관", 偏印: "편인", 正印: "정인" };
/** 지금 대운 카드(명리 장 「지금 대운의 결」): 대운 천간의 십성(일간 기준) · 60간지 그림 + 대운 층 보충(그림자 · 장면, 검수 전). 다음 대운은 basis에 한 줄. */
function dayunDraft(m: Pick<PersonMaterial, "time" | "saju" | "person">, asOfYear: number, k: ReturnType<typeof loadKnowledge>, pk: ReturnType<typeof loadPaidKnowledge>): CardDraft | null {
  const dy = dayunOf(m as PersonMaterial, asOfYear);
  if (!dy.ok || !dy.current) return null;
  const cur = dy.current, idx = dy.cycles.indexOf(cur), next = dy.cycles[idx + 1] ?? null;
  const dm = m.saju.pillars.day.stem as HeavenlyStem;
  const tg = getTenGod(dm, cur.ganji[0] as HeavenlyStem), g = k.ganji.get(cur.ganji), sup = pk.period.get(tg);
  const scenes: Partial<Record<Area, { text: string }[]>> = {};
  const AREA: Record<string, Area> = { work: "work", money: "money", love: "love", relationships: "rel", alone: "mind" };
  for (const [d, list] of Object.entries(sup?.major.periodScenes ?? {})) { const a = AREA[d]; if (a) scenes[a] = (list ?? []).filter(x => x.requires.relationship === "any" && x.requires.children === "any" && x.requires.job === "any").map(x => ({ text: x.text })).slice(0, 2); }
  return { lens: "myeongri", key: `dayun:${cur.ganji}`, name: `지금 대운 ${g?.name ?? cur.ganji}(${TEN_GOD_KO[tg]})`, where: `${cur.startYear}~${cur.endYear}년 대운 ${g?.name ?? cur.ganji} — 일간에게 ${TEN_GOD_KO[tg]}`,
    basis: { ganji: cur.ganji, tenGod: tg, startYear: cur.startYear, endYear: cur.endYear, ...(next ? { next: { ganji: next.ganji, name: k.ganji.get(next.ganji)?.name ?? next.ganji, tenGod: TEN_GOD_KO[getTenGod(dm, next.ganji[0] as HeavenlyStem)], startYear: next.startYear } } : {}) },
    tags: {}, strength: "medium", salience: 1.8, meaning: g?.imageLine ?? "", image: g?.image ?? null, good: [], overuse: sup ? [sup.major.periodShadow] : [], scenes, ...(sup ? { draft: true } : {}), source: { db: "knowledge-v5/timeline + paid/knowledge(period)", version: "paid-knowledge-v1" } };
}

export type PersonMaterial = {
  readonly person: PaidPerson;
  readonly time: PaidBirthTime;
  readonly saju: SajuCalcResult;
  readonly ziwei: ZiweiChart | null;
  readonly measure: MeasureReading | null;
  readonly cards: readonly PaidCard[];
  readonly judgements: readonly Judgement[];
  readonly versions: { readonly knowledge: string; readonly ziweiDb: string; readonly measureLines: string };
};

const GROUP_GODS: Readonly<Record<string, readonly TenGod[]>> = { PEER: ["比肩", "劫財"], OUTPUT: ["食神", "傷官"], WEALTH: ["偏財", "正財"], OFFICER: ["偏官", "正官"], RESOURCE: ["偏印", "正印"] };
const FACET_AREA: Readonly<Record<string, Area>> = { 에너지: "rel", 관계: "rel", 일: "work", 생각: "mind", 마음: "mind", "가까운 관계": "love", 유머: "rel", 맞춤: "rel", "나만 아는 나": "mind" };
type Line = { facet: FacetId; pole: "low" | "high"; meaning: string; good: string; overuse: string; scene: string; tip?: string };
const LINES = new Map((MEASURE_LINES as { lines: Line[] }).lines.map(l => [`${l.facet}:${l.pole}`, l]));
const OTHER_LINES = new Map(((MEASURE_LINES as unknown as { others?: { facet: string; kind: string; text: string }[] }).others ?? []).map(l => [`${l.facet}:${l.kind}`, l.text]));
/** 남 카드 글감: 나와 같은 쪽이면 agree, 20점 넘게 다르면 gap(방향 · 크기), 그 밖에는 없음(같은 문장을 되풀이하지 않는다). */
function othersLine(f: FacetId, selfPct: number | null, othersPct: number): string | null {
  const side = (x: number) => (x >= 60 ? "high" : x <= 39 ? "low" : "mid");
  if (selfPct !== null && Math.abs(othersPct - selfPct) >= 20) return OTHER_LINES.get(`${f}:gap-${othersPct > selfPct ? "higher" : "lower"}-${Math.abs(othersPct - selfPct) >= 40 ? "40" : "20"}`) ?? null;
  if (selfPct !== null && side(selfPct) !== "mid" && side(selfPct) === side(othersPct)) return OTHER_LINES.get(`${f}:agree-${side(othersPct)}`) ?? null;
  return null;
}

/** 「없음」 새 상태(S2 답 보충 ③): 그 그룹 십성이 원국(천간 + 지장간)에 0개일 때만. 엔진은 그대로, 개수는 원국 분포에서 센다. */
export function groupNoneDrafts(saju: SajuCalcResult): CardDraft[] {
  const pk = loadPaidKnowledge(), dist = saju.tenGods.distribution;
  return Object.entries(GROUP_GODS).flatMap(([g, gods]) => {
    if (gods.reduce((a, t) => a + (dist[t] ?? 0), 0) > 0) return [];
    const e = pk.groupNone.get(g);
    if (!e) return [];
    return [{ lens: "myeongri" as const, key: e.id, name: e.name.replace(/\s?\([^)]*\)/, ""), where: `원국에 ${e.name.replace(/\s?\([^)]*\)/, "").replace(/ 없음$/, "")}이 하나도 없음`, basis: { group: g, count: 0 },
      tags: {}, strength: "medium" as const, salience: 1.7, meaning: e.meaning, image: null, good: [e.none, ...e.strengths].slice(0, 4), overuse: [e.shadow], scenes: { mind: [{ text: e.life }] }, draft: true, source: { db: "paid/knowledge", version: "paid-knowledge-v1" } }];
  });
}

export function assemblePerson(person: PaidPerson, asOf: string, knowledgeVersion: string): PersonMaterial {
  const k = loadKnowledge(), pk = loadPaidKnowledge();
  const time = resolvePaidBirthTime(person.birth);
  const saju = paidSaju(time, person.gender);
  const hits = collectFeatureHits(saju, analyzeChartDetections(saju));
  const dayun = dayunDraft({ time, saju, person }, Number(asOf.slice(0, 4)), k, pk);
  const mDrafts = [...myeongriDrafts(hits, k, knowledgeVersion), ...groupNoneDrafts(saju), ...(dayun ? [dayun] : [])];
  let ziwei: ZiweiChart | null = null, zDrafts: CardDraft[] = [];
  const zk = loadZiweiKnowledge();
  if (time.precision === "exact" && time.input.time) {
    ziwei = computeZiweiChart({ birthDate: time.solarDate, birthTime: time.input.time, birthTimeUnknown: false, gender: person.gender }, asOf, time.policy);
    zDrafts = ziweiDrafts(ziwei, zk, "ziwei-db");
  }
  const mbti = person.snapshot?.data.mbti ?? null;
  const bDrafts = mbti ? mbtiDrafts(mbti, k, knowledgeVersion) : [];
  const measure = person.snapshot ? readSnapshot(person.snapshot) : null;
  const md = measure && person.snapshot ? measureDrafts(measure, person.snapshot.data.selfWords, person.snapshot.data.friendWords, person.snapshot.id) : { self: [], others: [] };
  // 판정은 측정 면 카드 전부(극인 면)를 본다 — 고르기 전에.
  const allSelfFacets: CardDraft[] = measure ? Object.values(measure.facets).filter(f => f.self && f.self.pole !== "mid").map(f => ({ ...md.self.find(c => c.key === `facet:${f.facet}`) ?? facetSelfCard(f.facet, f.self!.pct, person.snapshot!.id) })) : [];
  const ziweiMbti = new Map([...zk.mbti.entries()].map(([key, r]) => [key, { id: r.id, kind: r.kind, dimension: r.dimension, why: r.why, ...(r.scene ? { scene: { text: r.scene.text } } : {}) }]));
  const dimPoles = new Map(k.ontology.dimensions.map(d => [d.id, { name: d.name, plus: d.poles.plus.label, minus: d.poles.minus.label }]));
  const mbtiLinks = new Map([...k.features.values()].map(f => [f.id, f.mbtiLinks]));
  const judgements = judge({ measure, mbti, drafts: [...mDrafts, ...zDrafts, ...bDrafts, ...allSelfFacets, ...md.others], fusion: k.fusionByFeature, mbtiLinks, ziweiMbti, dimPoles });
  // 고르기(명리): 일주 · 일간을 먼저 넣고 두드러진 순서로 6장. 판정 근거는 고른 카드 안에서 찾고, 없으면 받쳐 주는 카드 1장을 더한다(최대 9장).
  const core = new Set(mDrafts.filter(c => c.basis.family === "dayPillar" || c.basis.family === "dayMaster" || c.key.startsWith("dayun:")).map(c => c.key));
  const pickedM = pickMyeongri(mDrafts, core, 6);
  for (const j of judgements) for (const l of j.lenses.filter(x => x.lens === "myeongri")) {
    if (l.cards.some(key => pickedM.some(c => c.key === key)) || pickedM.length >= 9) continue;
    const add = mDrafts.find(c => c.key === l.cards[0]); if (add) pickedM.push(add);
  }
  const keep = new Set(pickedM.map(c => c.key));
  const trimmed: Judgement[] = judgements.map(j => ({ ...j, lenses: j.lenses.map(l => (l.lens === "myeongri" || l.lens === "ziwei") ? { ...l, cards: l.cards.filter(key => l.lens === "ziwei" || keep.has(key)).slice(0, 2) } : l) }));
  for (const j of trimmed) if (j.kind === "gap" && measure) { const f = j.axis as FacetId; if (!allSelfFacets.some(c => c.key === `facet:${f}`) && measure.facets[f].self) allSelfFacets.push(facetSelfCard(f, measure.facets[f].self!.pct, person.snapshot!.id)); }
  const cited = new Set(trimmed.flatMap(j => j.lenses.flatMap(l => l.cards)));
  const selfPicked = [...md.self, ...allSelfFacets.filter(c => cited.has(c.key) && !md.self.some(x => x.key === c.key))];
  const othersPicked = [...md.others, ...[...cited].filter(key => key.endsWith(":others") && !md.others.some(c => c.key === key)).map(key => othersCard(key, measure!, person.snapshot!.id))];
  const drafts: CardDraft[] = [...selfPicked, ...othersPicked, ...pickedM, ...zDrafts, ...bDrafts].map(c => withSupplement(c, pk));
  const cards = assignIds(drafts, trimmed);
  return { person, time, saju, ziwei, measure, cards, judgements: renameCards(trimmed, cards), versions: { knowledge: knowledgeVersion, ziweiDb: zk.files.length ? `ziwei-db:${zk.files.length}files` : "none", measureLines: "paid-measure-lines-v1" } };
}

function facetSelfCard(f: FacetId, pct: number, snapshotId: string): CardDraft {
  return { lens: "measureSelf", key: `facet:${f}`, name: `${FACET_TEXT[f].name} ${pct}%`, where: `스스로 답한 ${FACET_TEXT[f].name} ${pct}%(${pct >= 50 ? FACET_TEXT[f].high : FACET_TEXT[f].low} 쪽)`, basis: { facet: f, pct }, tags: { [`facet:${f}`]: (pct - 50) / 50 },
    strength: Math.abs(pct - 50) >= 30 ? "strong" : Math.abs(pct - 50) >= 15 ? "medium" : "weak", salience: Math.abs(pct - 50) / 15, meaning: `${FACET_TEXT[f].low} ↔ ${FACET_TEXT[f].high}`, image: null, good: [], overuse: [], scenes: {}, draft: true, source: { db: "measure-snapshot", version: snapshotId } };
}
function othersCard(key: string, m: MeasureReading, snapshotId: string): CardDraft {
  const f = key.split(":")[1] as FacetId, o = m.facets[f].others!;
  return { lens: "measureOthers", key, name: `${FACET_TEXT[f].name} ${o.pct}%(친구들)`, where: `친구들이 답한 ${FACET_TEXT[f].name} ${o.pct}%`, basis: { facet: f, pct: o.pct, answers: o.answers, selfPct: m.facets[f].self?.pct ?? null }, tags: { [`facet:${f}`]: (o.pct - 50) / 50 },
    strength: "medium", salience: Math.abs(o.pct - 50) / 15, meaning: `${FACET_TEXT[f].low} ↔ ${FACET_TEXT[f].high}`, image: null, good: [], overuse: [], scenes: {}, draft: true, source: { db: "measure-snapshot", version: snapshotId } };
}

/** 보충 글감(검수 전 → draft): 측정 면 40줄 · MBTI 강점 · 합충 짝. */
function withSupplement(c: CardDraft, pk: ReturnType<typeof loadPaidKnowledge>): CardDraft {
  if (c.lens === "measureOthers" && c.key.startsWith("facet:")) {
    const f = String(c.basis.facet) as FacetId, line = othersLine(f, typeof c.basis.selfPct === "number" ? c.basis.selfPct : null, Number(c.basis.pct));
    return { ...c, meaning: line ?? "", good: [], overuse: [], scenes: {}, draft: true };
  }
  if (c.lens === "measureSelf" && c.key.startsWith("facet:")) {
    const f = String(c.basis.facet) as FacetId, pct = Number(c.basis.pct);
    const line = LINES.get(`${f}:${pct >= 50 ? "high" : "low"}`);
    if (!line) return c;
    return { ...c, meaning: line.meaning, good: [line.good], overuse: [line.overuse], scenes: { [FACET_AREA[FACET_TEXT[f].group] ?? "mind"]: [{ text: line.scene }] }, draft: true };
  }
  if (c.lens === "mbti" && !c.key.includes(":fn:")) {
    const s = pk.mbtiStrengths.get(c.key);
    return s ? { ...c, good: s.strengths, draft: true } : c;
  }
  if (c.lens === "myeongri" && c.basis.variantKey) {
    const s = pk.relationPairs.get(`${c.key}:${String(c.basis.variantKey)}`);
    if (!s) return c;
    const scenes: Partial<Record<Area, { text: string }[]>> = {};
    const AREA: Record<string, Area> = { work: "work", money: "money", love: "love", relationships: "rel", alone: "mind" };
    for (const [d, list] of Object.entries(s.scenes)) { const a = AREA[d]; if (a) scenes[a] = (list ?? []).filter(x => x.requires.relationship === "any" && x.requires.children === "any" && x.requires.job === "any").map(x => ({ text: x.text })).slice(0, 2); }
    return { ...c, name: s.name, good: s.strengths, scenes, draft: true };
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
