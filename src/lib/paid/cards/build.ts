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
import { leanBand, poleOf, type MeasureReading } from "../measure/read";
import type { Area, CardDraft, CardScene, Strength } from "./types";
import { withJosa } from "../josa";
import MEASURE_LINES from "@/data/paid/measure-lines.json";
import MAP_NEAR from "@/data/paid/map-near.json";

/**
 * S5-E 답 1장 3: 형제궁은 궁 이름(「형제궁」)만 그대로 두고, 작가에게 넘기는 쉬운 뜻에서 「형제」를 뺀다(고객에게 형제가 있는지는 입력에 없다). 자미 DB · ids는 그대로.
 * P2-D 답 1장 1: 명궁의 쉬운 뜻 「나」(1인칭)는 「자기 자신」으로(카드 이름 「공들이는 칸 · 나」 → 「공들이는 칸 · 자기 자신」).
 */
export const palaceEasy = (id: string, easy: string): string => (id === "hyeongje" ? easy.replace(/^형제와 /, "") : id === "myeong" && easy === "나" ? "자기 자신" : easy);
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
      lens: "ziwei", key: `zw:mutagen:${mu.mutagen}:${mu.palace}`, name: `${e.easyName} · ${p?.easyName ? palaceEasy(mu.palace, p.easyName) : PALACE_NAMES[mu.palace].ko}`,
      where: `태어난 해의 ${withJosa(e.easyName, "이/가")} ${PALACE_NAMES[mu.palace].ko}(${STAR_NAMES[mu.star].ko})에`, basis: { mutagen: mu.mutagen, star: mu.star, palace: mu.palace, schoolVariant: mu.schoolVariant },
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
/** 균형(기운 쪽 59% 이하 = 41~59)은 어느 쪽도 아닌 「가운데」(S3 답 A — 카드 · 판정 모두). 구간은 measure/read.ts leanBand 하나(REDESIGN-03 v4 · S5-E 답 N5). */
export const isMidPct = (pct: number) => leanBand(pct) === "balance";
const sideText = (f: FacetId, pct: number) => (isMidPct(pct) ? "가운데" : `${poleOf(pct) === "+" ? FACET_TEXT[f].high : FACET_TEXT[f].low} 쪽`);

type MapText = { readonly text: string; readonly from: string } | null;
const MAPS = (MEASURE_LINES as unknown as { maps: { attach: Record<string, { name: string; self: MapText; others: MapText; differ: MapText }>; focus: Record<string, { name: string; text: MapText }>; middle: { attach: string; focus: string; attachOthers: string } } }).maps;
/**
 * K6(S4-r4 답): 지도 유형은 극 기준 — H(60 이상)만 「높음」. M(41~59)은 높음이 아니다((가운데, 80) = 수비형 쪽).
 * REDESIGN-03 v4 2.2: H 60 이상 · L 40 이하 · M 41~59(leanBand). v3까지는 L이 39 이하였다 — 무료 attachment() · focusType()은 무료 창이 v4로 맞춘다(S5-E 경계 시험은 v3 기준 24/24 같음).
 */
const HIGH = (x: number) => poleOf(x) === "+";
const attachKey = (c: number, d: number) => (HIGH(c) ? (HIGH(d) ? "fearful" : "anxious") : HIGH(d) ? "avoidant" : "secure");
const focusKey = (g: number, k: number) => (HIGH(g) ? (HIGH(k) ? "allround" : "aggressive") : HIGH(k) ? "defensive" : "easygoing");
/** D6 바로잡음(S5-A 답): 가까운 관계 4유형 이름은 뱅크 이름 그대로(안정형 · 불안형 · 회피형 · 불안-회피형, 무료 REDESIGN-03 2.2). 이름은 근거(확인 · 거리 값)와 함께 — 이름만 선 문장은 쓰지 않는다. */
const mapState = (a: number, b: number) => (isMidPct(a) && isMidPct(b) ? "mid" : isMidPct(a) || isMidPct(b) ? "near" : "full");
/**
 * P2-B 답 1장 · 덕짱 AskUserQuestion (가)(2026-12-03): 「~에 가까움」(하나가 가운데)은 유형 문장 전체 대신 가운데 면을 단정하는 문장을 뺀 글(src/data/paid/map-near.json).
 * 어느 면이 가운데인지에 따라 글이 다르다. 검수 키 paid:map-near:<지도>.<유형>.<면>-mid — 글이 없으면 이름 · 근거 줄만(키가 reviewed.json에 없어 draft).
 */
type NearText = { readonly text: string };
const NEAR = MAP_NEAR as unknown as Record<"attach" | "focus" | "attachOthers", Record<string, Record<string, NearText>>>;
const nearText = (sec: "attach" | "focus" | "attachOthers", type: string, midFacet: FacetId) => { const key = `paid:map-near:${sec}.${type}.${midFacet}-mid`; return { text: NEAR[sec][type]?.[`${midFacet}-mid`]?.text ?? "", review: [key] }; };
/**
 * 측정 지도(S3 답 5 · E): 무료 뱅크 「가까운 관계 4유형」(나 · 남 · 둘이 다름) · 「얻기·지키기 4칸」, 무료 규칙 그대로(mirror/01 report.ts 0555aa19):
 * 두 값이 다 41~59(v4)면 유형 없이 가운데 한 줄, 하나만 41~59면 「~에 가까워요」 머리줄만, 아니면 유형 + 문장. 친구 쪽은 남 렌즈(답 5개 이상)가 확인 · 거리 둘 다 있을 때만.
 */
export function mapDrafts(r: MeasureReading, src: { db: string; version: string }): { self: CardDraft[]; others: CardDraft[] } {
  const S = (f: FacetId) => r.facets[f].self?.pct ?? null;
  const self: CardDraft[] = [], others: CardDraft[] = [];
  const base = { tags: {}, strength: "medium" as const, image: null, good: [], overuse: [], scenes: {}, source: src };
  const c = S("check"), d = S("dist");
  if (c !== null && d !== null) {
    const k = attachKey(c, d), st = mapState(c, d), A = MAPS.attach[k];
    // D6: 「~형에 가까워요」처럼 유형 이름만 선 문장은 쓰지 않는다 — 「가까움」은 이름 · 근거 줄에만. 하나가 가운데면 가운데 면 문장을 뺀 글(P2-B 답 1장, nearText).
    const text = st === "mid" ? { text: MAPS.middle.attach, from: "mirror:MIDDLE_LINE.attach" } : A.self;
    const near = st === "near" ? nearText("attach", k, isMidPct(c) ? "check" : "dist") : null;
    self.push({ ...base, lens: "measureSelf", key: "map:attachment", name: `가까운 관계 지도: ${st === "mid" ? "가운데" : st === "near" ? `${A.name}에 가까움` : A.name}`, where: `확인 ${c}% · 거리 ${d}%${st === "mid" ? "(둘 다 가운데)" : st === "near" ? "(하나가 가운데 — 60 이상만 높음으로 봄)" : ""}`,
      basis: { check: c, dist: d, type: st === "mid" ? null : k, state: st }, salience: 1.2, meaning: near ? near.text : text?.text ?? "", review: near ? near.review : text?.from ? [text.from.startsWith("mirror:") ? text.from : `bank:${text.from}`] : [] });
    const oc = r.facets.check.others?.pct ?? null, od = r.facets.dist.others?.pct ?? null;
    if (oc !== null && od !== null) {
      const ok = attachKey(oc, od), ost = mapState(oc, od), O = MAPS.attach[ok];
      // D6: 친구 쪽도 유형 이름 문장 없이 — 같은 유형이면 친구 문장, 두 지도가 다 뚜렷하고 유형이 다르면 「둘이 다름」 문장, 내가 가운데 · 가까움이면 친구 문장.
      // P2-C 답 2장 4 · 덕짱 AskUserQuestion (가)(2026-12-03): 친구 지도가 「가까움」이면 내 유형과 상관없이 친구 문장에서 친구의 가운데 면 문장을 뺀 글(attachOthers 초안 — P-6 전 검수, 그때까지 이름 · 근거 줄만).
      const line: MapText = ost === "mid" ? { text: MAPS.middle.attachOthers, from: "mirror:MIDDLE_LINE.attachOthers" } : ok === k || st !== "full" ? O.others : A.differ;
      const oNear = ost === "near" ? nearText("attachOthers", ok, isMidPct(oc) ? "check" : "dist") : null;
      others.push({ ...base, lens: "measureOthers", key: "map:attachment:others", name: `가까운 관계 지도(친구들): ${ost === "mid" ? "가운데" : ost === "near" ? `${O.name}에 가까움` : O.name}`, where: `친구들이 답한 확인 ${oc}% · 거리 ${od}%`,
        basis: { check: oc, dist: od, type: ost === "mid" ? null : ok, state: ost, selfType: st === "mid" ? null : k }, salience: 1.1, meaning: oNear ? oNear.text : line?.text ?? "", review: oNear ? oNear.review : line?.from ? [line.from.startsWith("mirror:") ? line.from : `bank:${line.from}`] : [] });
    }
  }
  const g = S("gain"), kk = S("guard");
  if (g !== null && kk !== null) {
    const k = focusKey(g, kk), st = mapState(g, kk), F = MAPS.focus[k];
    // D6 · REDESIGN-02 5.2: 「얻기와 지키기로 보면 ~예요」처럼 면 이름 · 유형 이름만 선 문장은 쓰지 않는다 — 그 유형 장면 문장(뱅크)만.
    const text = st === "mid" ? { text: MAPS.middle.focus, from: "mirror:MIDDLE_LINE.focus" } : F.text ? { text: F.text.text, from: F.text.from } : null;
    const near = st === "near" ? nearText("focus", k, isMidPct(g) ? "gain" : "guard") : null;
    self.push({ ...base, lens: "measureSelf", key: "map:focus", name: `나만 아는 나 지도: ${st === "mid" ? "가운데" : st === "near" ? `${F.name}에 가까움` : F.name}`, where: `얻기 ${g}% · 지키기 ${kk}%${st === "mid" ? "(둘 다 가운데)" : st === "near" ? "(하나가 가운데 — 60 이상만 높음으로 봄)" : ""}`,
      basis: { gain: g, guard: kk, type: st === "mid" ? null : k, state: st }, salience: 1.1, meaning: near ? near.text : text?.text ?? "", review: near ? near.review : text?.from ? [text.from.startsWith("mirror:") ? text.from : `bank:${text.from}`] : [] });
  }
  return { self, others };
}
export const MEASURE_SELF_MAX = 6;
export function measureDrafts(r: MeasureReading, selfWords: readonly number[], friendWords: readonly { word: number; count: number }[], snapshotId: string): { self: CardDraft[]; others: CardDraft[] } {
  const src = { db: "measure-snapshot", version: snapshotId };
  const facetCard = (f: FacetId, pct: number, lens: "measureSelf" | "measureOthers", extra: Record<string, unknown> = {}): CardDraft => ({
    lens, key: `facet:${f}${lens === "measureOthers" ? ":others" : ""}`, name: `${FACET_TEXT[f].name} ${pct}%`,
    where: `${lens === "measureSelf" ? "스스로 답한" : "친구들이 답한"} ${FACET_TEXT[f].name} ${pct}%(${sideText(f, pct)})`,
    basis: { facet: f, pct, ...extra }, tags: { [`facet:${f}`]: (pct - 50) / 50 }, strength: Math.abs(pct - 50) >= 30 ? "strong" : Math.abs(pct - 50) >= 15 ? "medium" : "weak",
    salience: Math.abs(pct - 50) / 15, meaning: `${FACET_TEXT[f].low} ↔ ${FACET_TEXT[f].high}`, image: null, good: [], overuse: [], scenes: {}, draft: true, source: src,
  });
  const selfFacets = FACET_IDS.filter(f => r.facets[f].self && r.facets[f].self!.pole !== "mid")
    .sort((a, b) => Math.abs(r.facets[b].self!.pct - 50) - Math.abs(r.facets[a].self!.pct - 50)).slice(0, MEASURE_SELF_MAX - 2);
  const self: CardDraft[] = selfFacets.map(f => facetCard(f, r.facets[f].self!.pct, "measureSelf"));
  self.push(...mapDrafts(r, src).self);
  // S5-E 답 N2: 단어는 「」로 감싸 넘긴다(관형형 낱말 뒤에 조사를 바로 붙인 「카리스마 있는이에요」를 막는다 — 지침 「단어는 「」 그대로」 · C24).
  if (selfWords.length) self.push({ lens: "measureSelf", key: "words:self", name: `스스로 고른 단어: ${selfWords.map(i => `「${WORDS[i]}」`).join(" · ")}`, where: "스스로 고른 단어 셋", basis: { words: selfWords }, tags: {}, strength: "weak", salience: 0.8, meaning: "", image: null, good: [], overuse: [], scenes: {}, source: src });
  const others: CardDraft[] = FACET_IDS.filter(f => r.facets[f].gap).map(f => facetCard(f, r.facets[f].others!.pct, "measureOthers", { selfPct: r.facets[f].self!.pct, gap: r.facets[f].gap }));
  others.push(...mapDrafts(r, src).others);
  // P2-A 답 8 ①: 친구가 1명이면 「친구 1명이 고른 단어」(「친구들이」 복수 표기 · 낱말마다 「1명」을 쓰지 않는다).
  const one = r.people === 1;
  if (friendWords.length && r.people > 0) others.push({ lens: "measureOthers", key: "words:friends", name: one ? `친구 1명이 고른 단어: ${friendWords.slice(0, 3).map(w => `「${WORDS[w.word]}」`).join(" · ")}` : `친구들이 고른 단어: ${friendWords.slice(0, 3).map(w => `「${WORDS[w.word]}」 ${w.count}명`).join(" · ")}`, where: `친구 ${r.people}명이 고른 단어`, basis: { words: friendWords }, tags: {}, strength: "weak", salience: 0.9, meaning: "", image: null, good: [], overuse: [], scenes: {}, source: src });
  return { self, others };
}
