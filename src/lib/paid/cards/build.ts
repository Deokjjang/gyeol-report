/**
 * paid v1 렌즈별 카드 만들기(결정론, 호출 0). 재료: v5 지식 DB(명리 · MBTI) · ZW-1 자미 DB · 측정 스냅샷 읽기.
 * - 장면은 입력 없는 사실 조건(연애 · 자녀 · 일 모두 any)만 쓴다(paid v1은 직업 · 연애 상태를 받지 않는다).
 * - 렌즈마다 두드러진 것부터 고른다(설계안 §1 표). 판정이 근거로 쓰는 카드는 cards/index.ts가 더 넣는다.
 */
import type { Domain, MyeongriFeature, SceneItem } from "@/data/knowledge-v5/schema";
import type { Knowledge } from "@/lib/brief/knowledge";
import type { FeatureHit } from "@/lib/brief/featureTypes";
import type { ZiweiKnowledge } from "@/lib/ziwei/knowledge";
import type { ZiweiChart } from "@/lib/ziwei/types";
import { PALACE_NAMES, STAR_NAMES } from "@/lib/ziwei/ids";
import { plainGrade } from "@/lib/brief/cards/features";
import { FACET_TEXT, FACET_IDS, WORDS, type FacetId } from "../measure/snapshot";
import type { MeasureReading } from "../measure/read";
import type { Area, CardDraft, CardScene, Strength } from "./types";

const AREA_OF: Readonly<Partial<Record<Domain, Area>>> = { work: "work", money: "money", love: "love", relationships: "rel", alone: "mind" };
const anyScene = (s: { requires: { relationship: string; children: string; job: string } }) => s.requires.relationship === "any" && s.requires.children === "any" && s.requires.job === "any";
function scenesOf(scenes: Readonly<Partial<Record<Domain, readonly (SceneItem | { text: string; broad: string; requires: SceneItem["requires"] })[]>>>): Partial<Record<Area, CardScene[]>> {
  const out: Partial<Record<Area, CardScene[]>> = {};
  for (const [d, list] of Object.entries(scenes) as [Domain, readonly SceneItem[]][]) {
    const a = AREA_OF[d];
    if (!a || !list) continue;
    const ok = list.filter(anyScene).map(s => ({ text: s.text, ...(s.broad ? { broad: s.broad } : {}) }));
    if (ok.length) out[a] = [...(out[a] ?? []), ...ok].slice(0, 3);
  }
  return out;
}

// ── 명리 ─────────────────────────────────────────────
const POS: Readonly<Record<string, string>> = { year: "연주", month: "월주", day: "일주", hour: "시주" };
const FAMILY_WEIGHT: Readonly<Record<string, number>> = {
  dayPillar: 1, dayMaster: 0.95, element: 0.85, tenGodBalance: 0.8, tenGod: 0.75, shinsal: 0.7, gwiin: 0.7, structure: 0.65, relation: 0.6, twelveStage: 0.6, climate: 0.55, yinYang: 0.5, branch: 0.45, stem: 0.45,
};
const RANK: Readonly<Record<Strength, number>> = { strong: 3, medium: 2, weak: 1 };
export const MYEONGRI_CARD_MAX = 7;
/** 같은 묶음이 너무 많이 들어오지 않게(일주 · 일간은 하나씩, 그 밖 묶음은 둘까지). */
const FAMILY_CAP: Readonly<Record<string, number>> = { dayPillar: 1, dayMaster: 1, element: 2, tenGod: 2, tenGodBalance: 2, shinsal: 2, gwiin: 1, twelveStage: 1, structure: 1, relation: 1, climate: 1, yinYang: 1, branch: 1, stem: 1 };

export function myeongriDraft(hit: FeatureHit, f: MyeongriFeature, version: string): CardDraft {
  // 판정 등급 말(과다 · 신강 …)은 뜻 말로(v5 plainGrade — 작가 입력에 등급 말을 주지 않는다).
  const term = plainGrade(f.name.replace(/\s?\([^)]*\)/g, "").trim());
  const where = hit.positions.length ? `${hit.positions.map(p => POS[p]).join(" · ")}의 ${term}` : `원국 전체의 ${term}`;
  return {
    lens: "myeongri", key: hit.id, name: term, where,
    basis: { featureId: hit.id, family: hit.family, positions: hit.positions, strength: hit.strength, count: hit.count, ...(hit.variantKey ? { variantKey: hit.variantKey } : {}) },
    tags: hit.family === "relation" ? {} : f.dimensionTags, strength: hit.strength,
    salience: RANK[hit.strength] * (FAMILY_WEIGHT[hit.family] ?? 0.4) + Math.min(hit.count - 1, 2) * 0.1,
    meaning: f.meaning, image: f.image, good: [f.forYou.base, ...f.strengths].slice(0, 4), overuse: [...f.overuse, f.shadow].slice(0, 4),
    scenes: scenesOf(f.scenes), source: { db: "knowledge-v5/myeongri", version },
  };
}
export function pickMyeongri(drafts: readonly CardDraft[], must: ReadonlySet<string>, max = MYEONGRI_CARD_MAX): CardDraft[] {
  const sorted = [...drafts].sort((a, b) => b.salience - a.salience || a.key.localeCompare(b.key));
  const out: CardDraft[] = [], used = new Map<string, number>();
  const famOf = (c: CardDraft) => String(c.basis.family);
  for (const c of sorted.filter(c => must.has(c.key))) { out.push(c); used.set(famOf(c), (used.get(famOf(c)) ?? 0) + 1); }
  for (const c of sorted) {
    if (out.length >= max) break;
    if (out.includes(c)) continue;
    const fam = famOf(c);
    if ((used.get(fam) ?? 0) >= (FAMILY_CAP[fam] ?? 1)) continue;
    out.push(c); used.set(fam, (used.get(fam) ?? 0) + 1);
  }
  return out.sort((a, b) => b.salience - a.salience);
}
export const myeongriDrafts = (hits: readonly FeatureHit[], k: Knowledge, version: string): CardDraft[] =>
  hits.flatMap(h => { const f = k.features.get(h.id); return f ? [myeongriDraft(h, f, version)] : []; });

// ── 자미 ─────────────────────────────────────────────
export function ziweiDrafts(chart: ZiweiChart, zk: ZiweiKnowledge, version: string): CardDraft[] {
  const out: CardDraft[] = [];
  const life = chart.palaces.find(p => p.id === "myeong")!, body = chart.palaces.find(p => p.isBody)!;
  const borrowed = life.empty && life.borrowFrom ? chart.palaces.find(p => p.id === life.borrowFrom)! : null;
  const starCard = (id: string, role: string, weight: number, where: string, extra: Record<string, unknown> = {}): CardDraft | null => {
    const s = zk.stars.get(id);
    if (!s) return null;
    return {
      lens: "ziwei", key: `zw:star:${id}`, name: `${(STAR_NAMES as Readonly<Record<string, { ko: string }>>)[id]?.ko ?? s.name}(${s.easyName})`, where, basis: { star: id, role, ...extra }, tags: s.dimensionTags,
      strength: weight >= 1 ? "strong" : weight >= 0.6 ? "medium" : "weak", salience: 3 * weight,
      meaning: s.meaning, image: s.image, good: [s.forYou.base, ...s.strengths].slice(0, 4), overuse: [...s.overuse, s.shadow].slice(0, 4),
      scenes: scenesOf(s.scenes as never), source: { db: "knowledge-v5/ziwei", version },
    };
  };
  const lifeMajors = borrowed ? borrowed.majors : life.majors;
  for (const m of lifeMajors) { const c = starCard(m, borrowed ? "life-borrowed" : "life", 1, borrowed ? `빈 명궁이 맞은편(${PALACE_NAMES[borrowed.id].ko})에서 빌려 온 ${STAR_NAMES[m].ko}` : `명궁(${life.branch})의 ${STAR_NAMES[m].ko}`, { palace: "myeong", branch: life.branch }); if (c) out.push(c); }
  if (body.id !== "myeong") for (const m of body.majors) { const c = starCard(m, "body", 0.6, `신궁(${PALACE_NAMES[body.id].ko} 칸)의 ${STAR_NAMES[m].ko}`, { palace: body.id, branch: body.branch }); if (c && !out.some(x => x.key === c.key)) out.push(c); }
  for (const m of [...life.helpers, ...life.malefics].slice(0, 2)) { const c = starCard(m, "life-minor", 0.3, `명궁(${life.branch})의 ${STAR_NAMES[m].ko}`, { palace: "myeong" }); if (c) out.push(c); }
  for (const mu of chart.mutagens.filter(x => x.mutagen === "rok" || x.mutagen === "gi")) {
    const e = zk.mutagens.get(mu.mutagen), p = zk.palaces.get(mu.palace);
    if (!e) continue;
    out.push({
      lens: "ziwei", key: `zw:mutagen:${mu.mutagen}:${mu.palace}`, name: `${e.easyName} · ${p?.easyName ?? PALACE_NAMES[mu.palace].ko}`,
      where: `태어난 해의 ${e.easyName}이 ${PALACE_NAMES[mu.palace].ko}(${STAR_NAMES[mu.star].ko})에`, basis: { mutagen: mu.mutagen, star: mu.star, palace: mu.palace, schoolVariant: mu.schoolVariant },
      tags: {}, strength: "medium", salience: 1.5, meaning: e.meaning, image: e.image, good: [e.forYou.base, ...e.strengths].slice(0, 3), overuse: [...e.overuse].slice(0, 2),
      scenes: {}, source: { db: "knowledge-v5/ziwei", version },
    });
  }
  return out;
}

// ── MBTI ────────────────────────────────────────────
export function mbtiDrafts(type: string, k: Knowledge, version: string): CardDraft[] {
  const p = k.mbti.get(type as never);
  if (!p) return [];
  const scenes = scenesOf(p.signals as never);
  const [dom, aux] = p.cognitiveFunctions;
  const base = { lens: "mbti" as const, tags: p.dimensionTags, source: { db: "knowledge-v5/mbti", version } };
  return [
    { ...base, key: type, name: p.easyName, where: `MBTI ${type}`, basis: { type }, strength: "strong", salience: 3, meaning: p.oneLiner, image: p.image, good: [], overuse: [...p.shadows], scenes },
    { ...base, key: `${type}:fn:${dom.code}`, name: dom.easy.split(/[.,]/)[0]?.slice(0, 16) || dom.code, where: `${type}의 주기능(${dom.code})`, basis: { type, fn: dom.code, role: dom.role }, tags: {}, strength: "medium", salience: 2, meaning: dom.easy, image: null, good: [], overuse: [], scenes: {} },
    { ...base, key: `${type}:fn:${aux.code}`, name: aux.easy.split(/[.,]/)[0]?.slice(0, 16) || aux.code, where: `${type}의 부기능(${aux.code})`, basis: { type, fn: aux.code, role: aux.role }, tags: {}, strength: "weak", salience: 1.5, meaning: aux.easy, image: null, good: [], overuse: [], scenes: {} },
  ];
}

// ── 측정 ────────────────────────────────────────────
export const MEASURE_SELF_MAX = 6;
export function measureDrafts(r: MeasureReading, selfWords: readonly number[], friendWords: readonly { word: number; count: number }[], snapshotId: string): { self: CardDraft[]; others: CardDraft[] } {
  const src = { db: "measure-snapshot", version: snapshotId };
  const facetCard = (f: FacetId, pct: number, lens: "measureSelf" | "measureOthers", extra: Record<string, unknown> = {}): CardDraft => ({
    lens, key: `facet:${f}${lens === "measureOthers" ? ":others" : ""}`, name: `${FACET_TEXT[f].name} ${pct}%`,
    where: `${lens === "measureSelf" ? "스스로 답한" : "친구들이 답한"} ${FACET_TEXT[f].name} ${pct}%(${pct >= 50 ? FACET_TEXT[f].high : FACET_TEXT[f].low} 쪽)`,
    basis: { facet: f, pct, ...extra }, tags: { [`facet:${f}`]: (pct - 50) / 50 }, strength: Math.abs(pct - 50) >= 30 ? "strong" : Math.abs(pct - 50) >= 15 ? "medium" : "weak",
    salience: Math.abs(pct - 50) / 15, meaning: `${FACET_TEXT[f].low} ↔ ${FACET_TEXT[f].high}`, image: null, good: [], overuse: [], scenes: {}, draft: true, source: src,
  });
  const selfFacets = FACET_IDS.filter(f => r.facets[f].self && r.facets[f].self!.pole !== "mid")
    .sort((a, b) => Math.abs(r.facets[b].self!.pct - 50) - Math.abs(r.facets[a].self!.pct - 50)).slice(0, MEASURE_SELF_MAX - 2);
  const self: CardDraft[] = selfFacets.map(f => facetCard(f, r.facets[f].self!.pct, "measureSelf"));
  const s = (f: FacetId) => r.facets[f].self?.pct ?? 50;
  const attach = s("check") >= 50 ? (s("dist") >= 50 ? "불안-회피형" : "불안형") : s("dist") >= 50 ? "회피형" : "안정형";
  self.push({ lens: "measureSelf", key: "map:attachment", name: `가까운 관계 지도: ${attach}`, where: `확인 ${s("check")}% · 거리 ${s("dist")}%`, basis: { check: s("check"), dist: s("dist"), type: attach }, tags: {}, strength: "medium", salience: 1.2, meaning: "확인(애착 불안) × 거리(애착 회피) 두 값으로 찍은 점", image: null, good: [], overuse: [], scenes: {}, draft: true, source: src });
  const focus = s("gain") >= 50 ? (s("guard") >= 50 ? "전천후" : "공격형") : s("guard") >= 50 ? "수비형" : "유유자적";
  self.push({ lens: "measureSelf", key: "map:focus", name: `나만 아는 나 지도: ${focus}`, where: `얻기 ${s("gain")}% · 지키기 ${s("guard")}%`, basis: { gain: s("gain"), guard: s("guard"), type: focus }, tags: {}, strength: "medium", salience: 1.1, meaning: "얻기(촉진) × 지키기(예방) 두 값", image: null, good: [], overuse: [], scenes: {}, draft: true, source: src });
  if (selfWords.length) self.push({ lens: "measureSelf", key: "words:self", name: `내가 고른 단어: ${selfWords.map(i => WORDS[i]).join(" · ")}`, where: "스스로 고른 단어 셋", basis: { words: selfWords }, tags: {}, strength: "weak", salience: 0.8, meaning: "", image: null, good: [], overuse: [], scenes: {}, source: src });
  const others: CardDraft[] = FACET_IDS.filter(f => r.facets[f].gap).map(f => facetCard(f, r.facets[f].others!.pct, "measureOthers", { selfPct: r.facets[f].self!.pct, gap: r.facets[f].gap }));
  if (friendWords.length && r.people > 0) others.push({ lens: "measureOthers", key: "words:friends", name: `친구들이 고른 단어: ${friendWords.slice(0, 3).map(w => `${WORDS[w.word]}(${w.count})`).join(" · ")}`, where: `친구 ${r.people}명이 고른 단어`, basis: { words: friendWords }, tags: {}, strength: "weak", salience: 0.9, meaning: "", image: null, good: [], overuse: [], scenes: {}, source: src });
  return { self, others };
}
