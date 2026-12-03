/**
 * P5 궁합(saju_mbti_compatibility, S4-r4 답 Q4-2): 관계 유형 · 받는 사람(「당신」)을 정해 한 방향 1권.
 * 엔진 그대로: 점수 computeCompatScore(v2.2, 7유형 무게 — A/B 순서 고정 계약) · 방향 줄(direction.aToB/bToA) · 기둥 × 기둥 관계 pairRelations.
 * 두 명반을 잇는 엔진 · 글감은 없다(S4-r4 설계안) → 자미는 각자 명궁 별을 나란히, 판정 없음. 「서로 본 나」는 뺀다(개인정보 — Q4-6).
 */
import { loadKnowledge } from "@/lib/brief/knowledge";
import { computeCompatScore, type CompatCategory, type CompatScore } from "@/lib/compat/score";
import { pairRelations, type PairRelation } from "@/lib/compat/relations";
import { assemblePerson, type PersonMaterial } from "../assemble";
import { AREA_NAME, type PaidCard } from "../cards/types";
import { MEASURE_AXES } from "../crosswalk";
import { finalizePlan, SCENE_PLACES, type ChapterPlan } from "../edit";
import { FACET_TEXT, type FacetId } from "../measure/snapshot";
import { poleOf } from "../measure/read";
import { josa, withJosa, type JosaPair } from "../josa";
import { bookMbti, COMPUTED_MBTI_NOTE, MBTI_LETTER_FACETS } from "../measure/mbti";
import { inputMbti, type PaidPerson } from "../people";
import { fixText } from "../review";
import COMPAT_SCENES from "@/data/paid/compat-scenes.json";

const POS_KO: Readonly<Record<string, string>> = { year: "연주", month: "월주", day: "일주", hour: "시주" };
const STEM_KO: Readonly<Record<string, string>> = Object.fromEntries([..."甲乙丙丁戊己庚辛壬癸"].map((c, i) => [c, ["갑목", "을목", "병화", "정화", "무토", "기토", "경금", "신금", "임수", "계수"][i]]));
export const COMPAT_TYPE_KO: Readonly<Record<CompatCategory, string>> = { love: "연인", marriage: "부부", parentChild: "부모와 자녀", coworker: "동료", managerReport: "상사와 팀원", businessPartner: "사업 파트너", friendship: "친구" };
const pole = (x: number) => poleOf(x);
const card = (c: Pick<PaidCard, "id" | "lens" | "key" | "name" | "where" | "basis"> & Partial<PaidCard>): PaidCard => ({ tags: {}, strength: "medium", salience: 1, meaning: "", image: null, good: [], overuse: [], scenes: {}, source: { db: "engine(compat)", version: "p5-v1" }, ...c } as PaidCard);
/**
 * G6(S5-C 답): 관계 유형 장면 주제의 측정 면 축 태그(유료 쪽 — v5 scenes.json은 그대로). 장면 dims와 별개로 「두 사람 값 차이」를 재는 면.
 * 연인 · 부부만 붙였다. 다른 유형은 태그가 없어 전처럼 장면 dims로만 고른다.
 */
const TOPIC_FACETS: Partial<Record<CompatCategory, Record<string, readonly FacetId[]>>> = {
  love: { contact: ["check", "dist"], afterFight: ["emo", "dist"], hurt: ["emo", "emp"], datePlan: ["plan", "imag"], anniversary: ["plan", "emo"], friendMeet: ["soc", "mood"], future: ["plan", "worry"], photoShare: ["soc", "mood"], dateCost: [] },
  marriage: { aloneTime: ["dist", "check", "soc"], budget: ["plan"], chores: ["plan"], inLaws: ["soc"], bigSpend: ["worry"], weekend: ["soc", "plan"], sickDay: ["emp"], housing: ["plan", "worry"], meals: ["plan"], routine: ["plan"] },
};
/** 두 사람 가까운 관계 지도가 다 있으면 반드시 넣는 주제(연인 = 연락, 부부 = 혼자 시간 — 부부 장면 DB에 연락 주제가 없다). */
const MUST_TOPIC: Partial<Record<CompatCategory, string>> = { love: "contact", marriage: "aloneTime" };
const TOPIC_LABEL: Readonly<Record<string, string>> = { contact: "연락과 기다림" };
export const TOPIC_COUNT = 4;
/**
 * P2-C2 답 2장 Q1 · Q2(2026-12-03, AskUserQuestion 답 「주제 + 장면」 · 「장면별 역할 표」). 데이터 src/data/paid/compat-scenes.json(v5 장면 DB는 그대로).
 * Q1: 부모-자녀 주제 · 장면에 자녀 나이 태그(18세 이하 minor · 19세 이상 adult · all). 자녀 = B, 기준일 만 나이. 태그 없는 주제 · 장면은 쓰지 않는다.
 * Q2: 역할이 정해진 유형(부모-자녀 · 상사-팀원)은 장면 글의 「한쪽 · 다른 쪽」을 역할 말로 바꾼 표(to)를 쓰고, 역할 말을 이름(「당신」 · 「상대 이름님」)으로 바꿔 넘긴다.
 */
type AgeBand = "adult" | "minor" | "all";
type AgeTopic = { readonly band: AgeBand; readonly label?: Partial<Record<"adult" | "minor", string>>; readonly scenes: readonly AgeBand[] };
type RoleRow = { readonly i: number; readonly from: string; readonly to: string };
const CS = COMPAT_SCENES as unknown as { age: { parentChild: Record<string, AgeTopic> }; roles: { words: Record<string, { A: string; B: string }>; parentChild: Record<string, RoleRow[]>; managerReport: Record<string, RoleRow[]> } };
export const AGE_TAGS: Readonly<Record<string, AgeTopic>> = CS.age.parentChild;
export const ROLE_FIXED: ReadonlySet<CompatCategory> = new Set(["parentChild", "managerReport"]);
export const ROLE_WORDS: Readonly<Partial<Record<CompatCategory, { readonly A: string; readonly B: string }>>> = CS.roles.words as never;
export const ROLE_ROWS: Readonly<Partial<Record<CompatCategory, Readonly<Record<string, readonly RoleRow[]>>>>> = { parentChild: CS.roles.parentChild, managerReport: CS.roles.managerReport };
/** 기준일 만 나이(양력 생일 YYYY-MM-DD). */
export const ageOn = (solarBirth: string, asOf: string) => { const [y, m, d] = solarBirth.split("-").map(Number), [ay, am, ad] = asOf.split("-").map(Number); return ay - y - (am < m || (am === m && ad < d) ? 1 : 0); };
export const childBand = (age: number): "adult" | "minor" => (age <= 18 ? "minor" : "adult");
const fits = (b: AgeBand | undefined, band: "adult" | "minor") => b === "all" || b === band;
/** 역할 말(부모 · 자녀 · 상사 · 팀원) + 조사 → 이름 + 조사. 받침이 갈리는 조사(은/는 · 이/가 · 을/를 · 과/와)만 다시 붙인다. */
const JOSA_OF: Readonly<Record<string, JosaPair>> = { 은: "은/는", 는: "은/는", 이: "이/가", 가: "이/가", 을: "을/를", 를: "을/를", 과: "과/와", 와: "과/와" };
/** 작가에게 넘기는 장면 글 한 줄: TEXT_FIXES → (역할이 정해진 유형) 역할 표 → 역할 말을 이름으로. 표의 from이 DB 글과 다르면 표를 쓰지 않는다(시험이 막는다). */
export function sceneLine(category: CompatCategory, topic: string, i: number, s: { readonly text: string; readonly broad?: string }, names: { readonly A: string; readonly B: string }): string {
  const b = fixText(s.broad ?? s.text), words = ROLE_WORDS[category];
  if (!words) return b;
  const row = ROLE_ROWS[category]?.[topic]?.find(r => r.i === i && r.from === b);
  return nameRoles(row ? row.to : b, words, names);
}
export function nameRoles(text: string, words: { readonly A: string; readonly B: string }, names: { readonly A: string; readonly B: string }): string {
  return text.replace(new RegExp(`(?<![가-힣])(${words.A}|${words.B})(은|는|이|가|을|를|과|와)?(?![가-힣])`, "g"), (_m, w: string, j: string | undefined) => {
    const name = w === words.A ? names.A : names.B;
    return j ? `${name}${josa(name, JOSA_OF[j])}` : name;
  }).replace(new RegExp(`(?<![가-힣])(${words.A}|${words.B})(?=의|에게|도|만|한테|보다|께|로서)`, "g"), w => (w === words.A ? names.A : names.B));
}
/** P2-A 답 3: 연인 · 부부 밖 유형의 첫 장면 장소는 유형에 맞는 것만(연인 · 부부는 8곳 모두). */
export const COMPAT_PLACES: Readonly<Record<CompatCategory, readonly string[]>> = {
  love: SCENE_PLACES, marriage: SCENE_PLACES, parentChild: ["집", "가족", "이동"], coworker: ["일터", "모임", "온라인"], managerReport: ["일터", "모임", "온라인"], businessPartner: ["일터", "모임", "온라인"], friendship: ["모임", "이동", "온라인"],
};
const COUPLE: ReadonlySet<CompatCategory> = new Set(["love", "marriage"]);
/**
 * P2-A 답 3: 연인 · 부부 밖 유형에서 일주 카드 뜻의 「속마음과 배우자 자리」(v5 일주 글 60개 모두)는 「속마음 자리」로 넘긴다(v5 파일은 그대로).
 * 좋은 면 · 과사용 가운데 애정 상대를 놓고 쓴 항목은 뺀다(관계 유형 밖의 역할 말).
 */
const COUPLE_WORD = /(?<![가-힣])(배우자|남편|아내|연인|애인|연애)/; // 앞 글자 막음: 「잡아내는」의 「아내」를 잡지 않는다.
const forType = (c: PaidCard, category: CompatCategory): PaidCard => COUPLE.has(category) || c.basis.family !== "dayPillar" ? c
  : { ...c, meaning: c.meaning.replace(/속마음과 배우자 자리/g, "속마음 자리"), good: c.good.filter(g => !COUPLE_WORD.test(g)), overuse: c.overuse.filter(o => !COUPLE_WORD.test(o)) };
/** 원국 관계(합 · 충 등)와 이어지는 행동 차원: v5 관계 특징(relation:<KIND>)의 차원 태그 |값| 0.5 이상(judge.ts 태그 잇기와 같은 문턱). 특징이 없는 관계(천간충 · 원진)는 잇지 않는다. */
export const RELATION_DIM_MIN = 0.5;
/** 상대 카드 id: 앞에 p를 붙인다(m1 → pm1). */
const partnerId = (id: string) => `p${id}`;

/** 판독본 전용(작가 입력 아님): 상담 주제 순위 — 장면 DB 주제마다 근거 점수 · 글자 축 · 원국 관계 · 필수 · DB 순서 · 골림. */
export type TopicRank = { readonly key: string; readonly label: string; readonly measured: boolean; readonly score: number; readonly hit: number; readonly axes: readonly string[]; readonly relations: readonly string[]; readonly must: boolean; readonly db: number; readonly picked: boolean };
export type CompatBook = { readonly product: "saju_mbti_compatibility"; readonly m: PersonMaterial; readonly plan: readonly ChapterPlan[]; readonly addendum: string; readonly facts: readonly string[]; readonly score: CompatScore; readonly relations: readonly PairRelation[]; readonly receiver: "A" | "B"; readonly extra: Record<string, unknown>; readonly topicRank: readonly TopicRank[] };

export function compatBook(a: PaidPerson, b: PaidPerson, receiver: "A" | "B", category: CompatCategory, asOf: string, kv: string): CompatBook {
  const k = loadKnowledge();
  const ma = assemblePerson(a, asOf, kv), mb = assemblePerson(b, asOf, kv);
  // P2-A 답 4 · 5: 점수의 MBTI는 입력 MBTI(구매자 입력 → 측정 때 입력)만 — 계산한 유형은 MBTI 장 글감에만.
  const score = computeCompatScore(category, { saju: ma.saju, name: a.callName, mbti: inputMbti(a) as never, gender: a.gender }, { saju: mb.saju, name: b.callName, mbti: inputMbti(b) as never, gender: b.gender });
  const relations = pairRelations(ma.saju, mb.saju);
  const [me, other] = receiver === "A" ? [ma, mb] : [mb, ma];
  // 엔진 direction.aToB = 「B에게 A는」(B 일간 기준 A 일간의 십성, score.ts direction(from=a, to=b)). 받는 사람(나) 기준 「나에게 상대는」은 상대 → 나 줄이다.
  const dirMe = receiver === "A" ? score.direction.bToA : score.direction.aToB, dirOther = receiver === "A" ? score.direction.aToB : score.direction.bToA;
  const meName = `${me.person.callName}님`, otherName = `${other.person.callName}님`;
  // 사람 카드: 일간 · 일주 · MBTI 유형 · 명궁 별(각자). 상대 카드는 id 앞에 p, 이름 앞에 상대 이름.
  const pick = (m: PersonMaterial) => m.cards.filter(c => c.basis.family === "dayMaster" || c.basis.family === "dayPillar" || (c.lens === "mbti" && !c.key.includes(":")) || (c.lens === "ziwei" && String(c.basis.role).startsWith("life")));
  const mine = pick(me).map(c => forType(c, category)), theirs = pick(other).map(c => forType(c, category)).map(c => ({ ...c, id: partnerId(c.id), name: `${otherName}의 ${c.name}`, where: `${otherName} — ${c.where}`, scenes: {}, overuse: [] }));
  const pair: PaidCard[] = [];
  let q = 0;
  const qid = () => `q${++q}`;
  pair.push(card({ id: qid(), lens: "myeongri", key: "compat:score", name: `궁합 점수 ${score.total}점(${COMPAT_TYPE_KO[category]})`, where: score.items.map(i => `${i.name} ${i.points}/${i.max}(${i.level})`).join(" · "), basis: { family: "compatScore", category, total: score.total, band: score.band, items: score.items, fromName: "두 사람" }, meaning: score.notice }));
  pair.push(card({ id: qid(), lens: "myeongri", key: "compat:direction:me", name: `${meName}에게 ${otherName}: ${dirMe.tenGod}`, where: `${STEM_KO[me.saju.dayMaster]}(${meName} 일간)에게 ${STEM_KO[other.saju.dayMaster]}(${otherName} 일간)${josa(STEM_KO[other.saju.dayMaster], "은/는")} ${dirMe.tenGod} — ${dirMe.role}${dirMe.gives ? ` · ${dirMe.gives}` : ""}`, basis: { family: "compatDirection", ...dirMe, fromName: "두 사람" } }));
  pair.push(card({ id: qid(), lens: "myeongri", key: "compat:direction:other", name: `${otherName}에게 ${meName}: ${dirOther.tenGod}`, where: `${STEM_KO[other.saju.dayMaster]}(${otherName} 일간)에게 ${STEM_KO[me.saju.dayMaster]}(${meName} 일간)${josa(STEM_KO[me.saju.dayMaster], "은/는")} ${dirOther.tenGod} — ${dirOther.role}${dirOther.gives ? ` · ${dirOther.gives}` : ""}`, basis: { family: "compatDirection", ...dirOther, fromName: "두 사람" } }));
  const rels = [...relations].sort((x, y) => y.impact - x.impact).slice(0, 4);
  for (const r of rels) {
    const [mePos, otherPos] = receiver === "A" ? [r.a, r.b] : [r.b, r.a];
    pair.push(card({ id: qid(), lens: "myeongri", key: `compat:relation:${r.kind}:${r.key}`, name: `${r.name}(${r.chars.join("")})`, where: `${meName} ${mePos.map(p => POS_KO[p]).join("·")} ↔ ${otherName} ${otherPos.map(p => POS_KO[p]).join("·")} — ${r.group === "hap" ? "묶이는 관계" : "부딪는 관계"}`, basis: { family: "compatRelation", kind: r.kind, group: r.group, fromName: "두 사람" } }));
  }
  // MBTI 조합: 받는 사람 유형 파일의 conventionalCompat에서 상대 유형 줄(방향이 있다 — 내 쪽에서 본 상대).
  const meB = bookMbti(me.person), otB = bookMbti(other.person), meT = meB.type, otT = otB.type, anyComputed = meB.computed || otB.computed;
  const cc = meT && otT ? (k.mbti.get(meT as never) as unknown as { conventionalCompat: { type: string; fit: string; why: string }[] }).conventionalCompat.find(x => x.type === otT) ?? null : null;
  const tagOf = (b: typeof meB) => (b.computed ? "(스스로 한 답으로 계산한 유형)" : "");
  if (meT && otT) pair.push(card({ id: qid(), lens: "mbti", key: `compat:mbti:${meT}:${otT}`, name: `${meT} × ${otT}${cc ? `(${cc.fit})` : meT === otT ? "(같은 유형)" : ""}`, where: `${meName} ${meT}${tagOf(meB)} · ${otherName} ${otT}${tagOf(otB)}${cc ? ` — ${meT} 쪽에서 본 ${otT}` : ""}`, basis: { family: "compatMbti", fit: cc?.fit ?? null, fromName: "두 사람", ...(anyComputed ? { computed: true } : {}) }, meaning: cc?.why ?? "" }));
  // 측정 쌍: 두 사람 모두 극인 면 — 같은 쪽 / 다른 쪽(친구도 답하는 17면만, 측정-나 기준).
  const facets = (Object.keys(FACET_TEXT) as FacetId[]).filter(f => !["gain", "guard", "sense"].includes(f));
  const sameF: FacetId[] = [], diffF: FacetId[] = [];
  for (const f of facets) {
    const x = me.measure?.facets[f].self?.pct, y = other.measure?.facets[f].self?.pct;
    if (x === undefined || y === undefined) continue;
    const px = pole(x), py = pole(y); if (px === "mid" || py === "mid") continue;
    const t = FACET_TEXT[f], side = (p: string) => (p === "+" ? t.high : t.low);
    (px === py ? sameF : diffF).push(f);
    pair.push(card({ id: qid(), lens: "measureSelf", key: `compat:facet:${f}`, name: px === py ? `${t.name}: 둘 다 ${side(px)}` : `${t.name}: ${side(px)} ↔ ${side(py)}`, where: `스스로 답한 ${t.name} — ${meName} ${x}% · ${otherName} ${y}%`, basis: { family: "compatFacet", facet: f, same: px === py, fromName: "두 사람" } }));
  }
  // G6(S5-C 답): 관계 유형 장면(compat/scenes.json) 주제 고르기 — 주제마다 측정 면 축 태그(TOPIC_FACETS, 유료 쪽)를 붙이고,
  // 두 사람이 스스로 답한 값의 차이가 큰 축과 이어진 주제부터 4개. 연인 · 부부에서 두 사람 가까운 관계 지도(확인 · 거리)가 다 있으면 「연락과 기다림」을 반드시 넣는다.
  const types = (k as unknown as { compatScenes: { types: { type: string; topics: { key: string; label: string; scenes: { text: string; broad?: string; dims: Record<string, number> }[] }[] }[] } }).compatScenes.types;
  const diffDims = new Set(diffF.map(f => MEASURE_AXES.find(a => a.facet === f)?.dim).filter((x): x is string => Boolean(x)));
  const selfPct = (mm: PersonMaterial, f: FacetId) => mm.measure?.facets[f].self?.pct;
  const gapOf = (fs: readonly FacetId[]) => fs.reduce((a, f) => { const x = selfPct(me, f), y = selfPct(other, f); return a + (x !== undefined && y !== undefined ? Math.abs(x - y) : 0); }, 0);
  const tagged = TOPIC_FACETS[category] ?? {};
  const must = MUST_TOPIC[category], mapsBoth = ["check", "dist"].every(f => selfPct(me, f as FacetId) !== undefined && selfPct(other, f as FacetId) !== undefined);
  // P2-C2 Q1 · Q2: 부모-자녀는 자녀 나이로 주제 · 장면을 거르고, 역할이 정해진 유형은 장면 글을 역할 표 → 이름으로 바꾼다. 모든 장면 글은 TEXT_FIXES를 지난다.
  const band = category === "parentChild" ? childBand(ageOn(mb.time.solarDate, asOf)) : null;
  const roleNames = receiver === "A" ? { A: "당신", B: otherName } : { A: otherName, B: "당신" };
  const roleWords = ROLE_WORDS[category];
  const sceneBroad = (topic: string, i: number, s: { text: string; broad?: string }) => sceneLine(category, topic, i, s, roleNames);
  const dbTopics = (types.find(t => t.type === category)?.topics ?? []).flatMap(t => {
    const tag = band ? AGE_TAGS[t.key] : null;
    if (band && (!tag || !fits(tag.band, band))) return [];
    const scenes = t.scenes.map((sc, i) => ({ ...sc, i })).filter(sc => !band || fits(tag!.scenes[sc.i], band)).map(sc => ({ text: fixText(sc.text), broad: sceneBroad(t.key, sc.i, sc), dims: sc.dims, i: sc.i }));
    if (band && scenes.length < 2) return [];
    return [{ key: t.key, label: (band && tag?.label?.[band]) || t.label, scenes }];
  });
  // P2-A 답 4: 마지막 동점은 장면 DB 순서로 가른다(영문 키 순은 없앴다).
  const dbIndex = (key: string) => dbTopics.findIndex(t => t.key === key);
  const measuredBoth = Boolean(me.measure && other.measure);
  // P2-A 답 4: 한 사람이라도 측정이 없으면 근거가 있는 주제부터 — ① 두 사람의 MBTI 글자가 다른 축 · 원국 관계(합 · 충 등)와 이어진 주제 ② 유형 필수 주제 ③ 장면 DB 순서.
  // 글자 축 쪽: 입력 MBTI 글자(계산한 유형은 쓰지 않는다), 내 입력이 없으면 내 측정 극. 주제와 잇기: 주제 축 태그(연인 · 부부) 또는 장면 차원에 그 면의 행동 차원.
  const letterSide = (mm: PersonMaterial, i: number): "+" | "-" | null => { const t = inputMbti(mm.person), [hi, , f] = MBTI_LETTER_FACETS[i]; if (t) return t.includes(hi) ? "+" : "-"; const x = selfPct(mm, f); const p = x === undefined ? "mid" : poleOf(x); return p === "mid" ? null : p; };
  const letterAxes = MBTI_LETTER_FACETS.map((row, i) => ({ f: row[2], me: letterSide(me, i), other: letterSide(other, i) })).filter(x => x.me && x.other);
  const facetDim = (f: FacetId) => MEASURE_AXES.find(a => a.facet === f)?.dim;
  const linksFacet = (t: (typeof dbTopics)[number], f: FacetId) => (tagged[t.key] ?? []).includes(f) || Boolean(facetDim(f) && t.scenes.some(sc => facetDim(f)! in sc.dims));
  const relFeat = (kind: string) => (k.features.get(`relation:${kind}`) as unknown as { dimensionTags?: Record<string, number> } | undefined)?.dimensionTags ?? {};
  const relDims = rels.map(r => ({ r, dims: Object.entries(relFeat(r.kind)).filter(([, v]) => Math.abs(v) >= RELATION_DIM_MIN).map(([d]) => d) })).filter(x => x.dims.length);
  const evidenceOf = (t: (typeof dbTopics)[number]) => {
    const axes = letterAxes.filter(x => x.me !== x.other && linksFacet(t, x.f)).map(x => x.f);
    const relKeys = [...new Set(relDims.filter(x => t.scenes.some(sc => x.dims.some(d => d in sc.dims))).map(x => x.r.name))];
    return { axes, relKeys, score: axes.length + relKeys.length };
  };
  const ranked = measuredBoth
    ? dbTopics.map(t => ({ t, facets: tagged[t.key] ?? [], gap: gapOf(tagged[t.key] ?? []), hit: t.scenes.reduce((s, sc) => s + Object.keys(sc.dims).filter(d => diffDims.has(d)).length, 0), rel: [] as string[] }))
      .sort((x, y) => Number(mapsBoth && y.t.key === must) - Number(mapsBoth && x.t.key === must) || y.gap - x.gap || y.hit - x.hit || dbIndex(x.t.key) - dbIndex(y.t.key))
    : dbTopics.map(t => { const e = evidenceOf(t); return { t, facets: e.axes, gap: e.score, hit: 0, rel: e.relKeys }; })
      .sort((x, y) => y.gap - x.gap || Number(y.t.key === must) - Number(x.t.key === must) || dbIndex(x.t.key) - dbIndex(y.t.key));
  // 축이 이미 고른 주제와 같은(또는 그 안에 드는) 주제는 건너뛴다 — 같은 차이를 두 장에서 되풀이하지 않게(사진과 SNS = 친구 모임과 같은 사교 · 분위기).
  // P2-B 답 2장 2 (가): 유형 필수 주제(연인 · 부부 「연락과 기다림」)는 건너뛰지 않는다.
  const topics: typeof ranked = [];
  const evKeys = (x: (typeof ranked)[number]) => [...x.facets, ...x.rel];
  for (const x of ranked) { if (topics.length >= TOPIC_COUNT) break; if (x.t.key !== must && evKeys(x).length && topics.some(y => evKeys(x).every(f => evKeys(y).includes(f)))) continue; topics.push(x); }
  for (const x of ranked) { if (topics.length >= TOPIC_COUNT) break; if (!topics.includes(x)) topics.push(x); }
  const sideOf = (f: FacetId, x: number) => { const p = poleOf(x); return p === "+" ? FACET_TEXT[f].high : p === "-" ? FACET_TEXT[f].low : "가운데"; };
  const mapName = (mm: PersonMaterial) => mm.cards.find(c => c.key === "map:attachment")?.name.replace(/^가까운 관계 지도: /, "") ?? null;
  // G7: 주제마다 「누가 어느 쪽」 줄(측정 값 근거) — 작가가 「한쪽은 / 다른 쪽은」 대신 「당신 / 상대 이름」으로 쓰게.
  // P2-A 답 4: 측정이 없는 쪽은 입력 MBTI 글자로 알 수 있는 축(사교 · 상상 · 공감 · 계획)에서만 「누가 어느 쪽」 줄을 쓴다.
  const sideKo = (mm: PersonMaterial, who: string, f: FacetId) => { const x = selfPct(mm, f); if (x !== undefined) return `${who} ${x}%(${sideOf(f, x)})`; const i = MBTI_LETTER_FACETS.findIndex(r => r[2] === f), t = inputMbti(mm.person); if (i < 0 || !t) return null; const hi = t.includes(MBTI_LETTER_FACETS[i][0]); return `${who} ${hi ? MBTI_LETTER_FACETS[i][0] : MBTI_LETTER_FACETS[i][1]}(${hi ? FACET_TEXT[f].high : FACET_TEXT[f].low} — 입력 MBTI 글자)`; };
  const whoAxes = (t: (typeof ranked)[number]) => (measuredBoth ? t.facets : letterAxes.filter(x => linksFacet(t.t, x.f)).map(x => x.f));
  const whoLines = (fs: readonly FacetId[], key: string) => [
    ...fs.flatMap(f => { const a = sideKo(me, "당신", f), b = sideKo(other, otherName, f); return a && b ? [`누가 어느 쪽 — ${FACET_TEXT[f].name}: ${a} · ${b}`] : []; }),
    ...(key === must && mapsBoth && mapName(me) && mapName(other) ? [`누가 어느 쪽 — 가까운 관계 지도: 당신 ${mapName(me)}(확인 ${selfPct(me, "check")}% · 거리 ${selfPct(me, "dist")}%) · ${otherName} ${mapName(other)}(확인 ${selfPct(other, "check")}% · 거리 ${selfPct(other, "dist")}%)`] : []),
  ];
  const topicCards = topics.map(x => { const { t, facets: fs, gap, rel } = x, label = TOPIC_LABEL[t.key] ?? t.label; return card({ id: qid(), lens: "measureSelf", key: `compat:topic:${t.key}`, name: `${COMPAT_TYPE_KO[category]} 장면: ${label}`, where: `${COMPAT_TYPE_KO[category]} 사이의 ${label} 장면(관계 유형 장면 DB)${fs.length ? ` — 축 ${fs.map(f => FACET_TEXT[f].name).join(" · ")}` : ""}${rel.length ? ` — 이어진 두 원국 관계: ${rel.join(" · ")}` : ""}`, basis: { family: "compatTopic", category, topic: t.key, facets: fs, gap, ...(rel.length ? { relations: rel } : {}), who: whoLines(whoAxes(x), t.key), fromName: "두 사람" }, scenes: { love: t.scenes.slice(0, 3).map(s => ({ text: s.text, broad: s.broad })) } }); });
  pair.push(...topicCards);
  const all = [...mine, ...theirs, ...pair];
  const m: PersonMaterial = { ...me, cards: all, judgements: [], partner: other };
  const ref = (c: PaidCard, part: "core" | "love" = "core") => ({ ref: part === "core" ? c.id : `${c.id}.${part}`, card: c.id, part });
  const byKey = (re: RegExp) => pair.filter(c => re.test(c.key));
  const notes = [`사실: 관계 유형은 ${COMPAT_TYPE_KO[category]}. 「당신」은 ${meName}, 상대는 ${otherName}. 점수 · 방향 줄은 카드 그대로(엔진 계산).`, "합은 무조건 좋게, 충은 무조건 나쁘게 쓰지 않는다. 두 명반을 잇는 판정은 없다."];
  const plan: ChapterPlan[] = [];
  let n = 1;
  plan.push({ n: n++, id: "summary", title: "한눈에 보는 두 사람", questions: ["한 줄로 말하면 두 사람은 어디서 맞고 어디서 부딪히나?(`[결론]` 줄 하나만, 근거는 [c:q1])"], parts: [ref(pair[0])], judgements: [], notes: [notes[0]] });
  if (sameF.length + diffF.length) plan.push({ n: n++, id: "measure", title: "측정으로 본 두 사람", questions: ["두 사람이 같은 쪽으로 답한 결은?", "서로 다른 쪽으로 답한 결은?(어느 쪽이 맞다고 쓰지 않음)"], parts: byKey(/^compat:facet:/).map(c => ref(c)), judgements: [], notes: ["두 사람이 스스로 답한 값만 쓴다(서로에 대해 답한 값은 없음)."] });
  plan.push({ n: n++, id: "myeongri", title: "명리로 본 두 사람", questions: ["두 일간은 서로에게 어떤 자리인가?(방향 줄 두 개 그대로)", rels.length > 0 && "두 원국에서 묶이는 곳 · 부딪는 곳은?"].filter((x): x is string => Boolean(x)), parts: [...mine, ...theirs].filter(c => c.lens === "myeongri").map(c => ref(c)).concat(byKey(/^compat:(direction|relation):/).map(c => ref(c))), judgements: [], notes: [notes[1]] });
  if (me.ziwei && other.ziwei) plan.push({ n: n++, id: "ziwei", title: "자미두수로 본 두 사람", questions: ["두 사람의 명궁 별은 각각 어떤 결인가?(나란히만 — 둘을 잇는 판정은 없음)"], parts: [...mine, ...theirs].filter(c => c.lens === "ziwei").map(c => ref(c)), judgements: [], notes: ["사실: 두 명반을 잇는 엔진 · 글감은 없다. 각자 명궁 별을 나란히 놓고, 「잘 맞는 별」처럼 잇지 않는다."] });
  // P2-A 답 5: 계산한 유형이면 MBTI 장에서 밝히고, 교차 장 근거로 넘기지 않는다(아래 crossCh).
  const computedNotes = [...(meB.computed ? [`사실: 당신은 MBTI를 입력하지 않아 ${meT}은 측정 답으로 계산한 유형이다 — ${COMPUTED_MBTI_NOTE}`] : []), ...(otB.computed ? [`사실: ${otherName}은 MBTI를 입력하지 않아 ${otT}은 측정 답으로 계산한 유형이다 — ${COMPUTED_MBTI_NOTE}`] : []), ...(anyComputed ? ["이 장 첫머리에 계산한 유형이고 공식 검사 결과가 아니라고 한 번 밝힌다. 다른 장에서는 이 유형을 근거로 쓰지 않는다."] : [])];
  if (meT && otT) plan.push({ n: n++, id: "mbti", title: "MBTI로 본 두 사람", questions: ["두 유형의 조합은?(조합 카드 그대로)"], parts: [...mine, ...theirs].filter(c => c.lens === "mbti").map(c => ref(c)).concat(byKey(/^compat:mbti:/).map(c => ref(c))), judgements: [], notes: computedNotes });
  plan.push({ n: n++, id: "cross", title: "맞는 곳, 부딪히는 곳", questions: ["여러 시선에서 두 사람이 맞는 곳은?", "부딪히기 쉬운 곳과 그게 무슨 뜻인지는?(어느 쪽이 맞다고 쓰지 않음)"], parts: [], judgements: [], notes: [`같은 쪽 면: ${sameF.map(f => FACET_TEXT[f].name).join(" · ") || "없음"} / 다른 쪽 면: ${diffF.map(f => FACET_TEXT[f].name).join(" · ") || "없음"} / 묶이는 관계 ${rels.filter(r => r.group === "hap").length} · 부딪는 관계 ${rels.filter(r => r.group === "friction").length}`, "앞 장 카드 id로 근거를 단다(새 사실 없음)."] });
  for (const tc of topicCards) plan.push({ n: n++, id: `consult-${String(tc.basis.topic)}`, title: `${String(tc.name).replace(/^.*장면: /, "")}: 두 사람이 맞추는 법 · 부딪힐 때 · 이번 달 해 볼 것`, questions: ["두 사람의 결이 잘 맞는 장면은?", "부딪힐 때 당신이 해 볼 것은?(상대를 바꾸려 하지 않음)", "이번 달 해 볼 것 한 가지는?(날짜 · 결과 약속 없이)"], parts: [ref(tc, "love")], judgements: [], notes: ["근거 설명은 앞 장에서 끝났다. 장면과 행동만.", ...(tc.basis.who as string[])] });
  // cross 장에 앞 장 카드를 근거로 쓸 수 있게 parts로 이름만 넘긴다(핵심 부분 아님 — 같은 카드 id).
  const crossCh = plan.find(c => c.id === "cross")!;
  (crossCh as { parts: unknown }).parts = [...byKey(anyComputed ? /^compat:(facet|relation):/ : /^compat:(facet|relation|mbti):/), pair[1], pair[2]].map(c => ref(c));
  const facts = [`| 항목 | 점수 | 최대 | 수준 |`, `| --- | --- | --- | --- |`, ...score.items.map(i => `| ${i.name} | ${i.points} | ${i.max} | ${i.level} |`), `| **합계** | **${score.total}** | 100 | ${score.band.label} |`, "", `- ${pair[1].where}`, `- ${pair[2].where}`, ...(score.notice ? [`- ${score.notice}`] : [])];
  const addendum = `
# 이 책: 궁합(${COMPAT_TYPE_KO[category]})
- 「당신」은 ${meName}${josa(meName, "이에요/예요") === "예요" ? "다" : "이다"}. 상대는 늘 「${otherName}」${josa(otherName, "으로/로")} 부른다. 두 사람의 사실(직업 · 나이 · 사귄 기간 · 같이 사는지)은 입력에 없다 — 가정으로 쓴다.
- 점수 · 항목 · 방향 줄은 카드 글 그대로 쓴다(숫자를 바꾸지 않는다). 점수로 관계의 앞날을 단정하지 않는다.
- 상대의 속마음을 단정하지 않는다(「${withJosa(otherName, "은/는")} ~할 때가 많아요」처럼 그쪽 카드가 말하는 결로만).
- 관계 유형(${COMPAT_TYPE_KO[category]}) 밖의 역할 말(상사 · 부모 · 동업자 등)을 쓰지 않는다.
- 상대 카드(p로 시작하는 id)와 두 사람 카드(q로 시작하는 id)도 근거 표시에 그대로 쓴다.
${roleWords ? `- 역할이 정해진 유형에서는 「한쪽 · 다른 쪽」을 쓰지 않는다. 이 책의 ${roleWords.A}${josa(roleWords.A, "은/는")} ${roleNames.A}, ${roleWords.B}${josa(roleWords.B, "은/는")} ${roleNames.B}이고, 장면 글도 이름으로 넘겼다. 「당신」「${otherName}」으로 쓴다.
- 장면 글의 몫(누가 무엇을 하는지)이 장 notes의 「누가 어느 쪽」 줄과 어긋나면 「누가 어느 쪽」 줄을 따른다.` : `- 장 notes의 「누가 어느 쪽」 줄로 아는 쪽은 「한쪽은 · 다른 쪽은」이 아니라 「당신」「${otherName}」으로 쓴다. 값이 없는 장면만 「한쪽 · 다른 쪽」으로 쓴다.`}`;
  const extra = { pair: { type: COMPAT_TYPE_KO[category], me: { callName: me.person.callName, mbti: meT }, other: { callName: other.person.callName, mbti: otT } } };
  const topicRank: TopicRank[] = ranked.map(x => ({ key: x.t.key, label: TOPIC_LABEL[x.t.key] ?? x.t.label, measured: measuredBoth, score: x.gap, hit: x.hit, axes: x.facets.map(f => FACET_TEXT[f].name), relations: x.rel, must: x.t.key === must, db: dbIndex(x.t.key) + 1, picked: topics.includes(x) }));
  return { product: "saju_mbti_compatibility", m, plan: finalizePlan(plan, COMPAT_PLACES[category]), addendum, facts, score, relations, receiver, extra, topicRank };
}
export const COMPAT_AREA_NAME = AREA_NAME;
