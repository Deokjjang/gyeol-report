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
import { withScenePlaces, type ChapterPlan } from "../edit";
import { FACET_TEXT, type FacetId } from "../measure/snapshot";
import { poleOf } from "../measure/read";
import { josa, withJosa } from "../josa";
import type { PaidPerson } from "../people";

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
/** 상대 카드 id: 앞에 p를 붙인다(m1 → pm1). */
const partnerId = (id: string) => `p${id}`;

export type CompatBook = { readonly product: "saju_mbti_compatibility"; readonly m: PersonMaterial; readonly plan: readonly ChapterPlan[]; readonly addendum: string; readonly facts: readonly string[]; readonly score: CompatScore; readonly relations: readonly PairRelation[]; readonly receiver: "A" | "B"; readonly extra: Record<string, unknown> };

export function compatBook(a: PaidPerson, b: PaidPerson, receiver: "A" | "B", category: CompatCategory, asOf: string, kv: string): CompatBook {
  const k = loadKnowledge();
  const ma = assemblePerson(a, asOf, kv), mb = assemblePerson(b, asOf, kv);
  const score = computeCompatScore(category, { saju: ma.saju, name: a.callName, mbti: (ma.person.snapshot?.data.mbti ?? null) as never, gender: a.gender }, { saju: mb.saju, name: b.callName, mbti: (mb.person.snapshot?.data.mbti ?? null) as never, gender: b.gender });
  const relations = pairRelations(ma.saju, mb.saju);
  const [me, other] = receiver === "A" ? [ma, mb] : [mb, ma];
  // 엔진 direction.aToB = 「B에게 A는」(B 일간 기준 A 일간의 십성, score.ts direction(from=a, to=b)). 받는 사람(나) 기준 「나에게 상대는」은 상대 → 나 줄이다.
  const dirMe = receiver === "A" ? score.direction.bToA : score.direction.aToB, dirOther = receiver === "A" ? score.direction.aToB : score.direction.bToA;
  const meName = `${me.person.callName}님`, otherName = `${other.person.callName}님`;
  // 사람 카드: 일간 · 일주 · MBTI 유형 · 명궁 별(각자). 상대 카드는 id 앞에 p, 이름 앞에 상대 이름.
  const pick = (m: PersonMaterial) => m.cards.filter(c => c.basis.family === "dayMaster" || c.basis.family === "dayPillar" || (c.lens === "mbti" && !c.key.includes(":")) || (c.lens === "ziwei" && String(c.basis.role).startsWith("life")));
  const mine = pick(me), theirs = pick(other).map(c => ({ ...c, id: partnerId(c.id), name: `${otherName}의 ${c.name}`, where: `${otherName} — ${c.where}`, scenes: {}, overuse: [] }));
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
  const meT = me.person.snapshot?.data.mbti ?? null, otT = other.person.snapshot?.data.mbti ?? null;
  const cc = meT && otT ? (k.mbti.get(meT as never) as unknown as { conventionalCompat: { type: string; fit: string; why: string }[] }).conventionalCompat.find(x => x.type === otT) ?? null : null;
  if (meT && otT) pair.push(card({ id: qid(), lens: "mbti", key: `compat:mbti:${meT}:${otT}`, name: `${meT} × ${otT}${cc ? `(${cc.fit})` : meT === otT ? "(같은 유형)" : ""}`, where: `${meName} ${meT} · ${otherName} ${otT}${cc ? ` — ${meT} 쪽에서 본 ${otT}` : ""}`, basis: { family: "compatMbti", fit: cc?.fit ?? null, fromName: "두 사람" }, meaning: cc?.why ?? "" }));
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
  const ranked = (types.find(t => t.type === category)?.topics ?? []).map(t => ({ t, facets: tagged[t.key] ?? [], gap: gapOf(tagged[t.key] ?? []), hit: t.scenes.reduce((s, sc) => s + Object.keys(sc.dims).filter(d => diffDims.has(d)).length, 0) }))
    .sort((x, y) => Number(mapsBoth && y.t.key === must) - Number(mapsBoth && x.t.key === must) || y.gap - x.gap || y.hit - x.hit || x.t.key.localeCompare(y.t.key));
  // 축이 이미 고른 주제와 같은(또는 그 안에 드는) 주제는 건너뛴다 — 같은 차이를 두 장에서 되풀이하지 않게(사진과 SNS = 친구 모임과 같은 사교 · 분위기).
  const topics: typeof ranked = [];
  for (const x of ranked) { if (topics.length >= TOPIC_COUNT) break; if (x.facets.length && topics.some(y => x.facets.every(f => y.facets.includes(f)))) continue; topics.push(x); }
  for (const x of ranked) { if (topics.length >= TOPIC_COUNT) break; if (!topics.includes(x)) topics.push(x); }
  const sideOf = (f: FacetId, x: number) => { const p = poleOf(x); return p === "+" ? FACET_TEXT[f].high : p === "-" ? FACET_TEXT[f].low : "가운데"; };
  const mapName = (mm: PersonMaterial) => mm.cards.find(c => c.key === "map:attachment")?.name.replace(/^가까운 관계 지도: /, "") ?? null;
  // G7: 주제마다 「누가 어느 쪽」 줄(측정 값 근거) — 작가가 「한쪽은 / 다른 쪽은」 대신 「당신 / 상대 이름」으로 쓰게.
  const whoLines = (fs: readonly FacetId[], key: string) => [
    ...fs.flatMap(f => { const x = selfPct(me, f), y = selfPct(other, f); return x !== undefined && y !== undefined ? [`누가 어느 쪽 — ${FACET_TEXT[f].name}: 당신 ${x}%(${sideOf(f, x)}) · ${otherName} ${y}%(${sideOf(f, y)})`] : []; }),
    ...(key === must && mapsBoth && mapName(me) && mapName(other) ? [`누가 어느 쪽 — 가까운 관계 지도: 당신 ${mapName(me)}(확인 ${selfPct(me, "check")}% · 거리 ${selfPct(me, "dist")}%) · ${otherName} ${mapName(other)}(확인 ${selfPct(other, "check")}% · 거리 ${selfPct(other, "dist")}%)`] : []),
  ];
  const topicCards = topics.map(({ t, facets: fs, gap }) => { const label = TOPIC_LABEL[t.key] ?? t.label; return card({ id: qid(), lens: "measureSelf", key: `compat:topic:${t.key}`, name: `${COMPAT_TYPE_KO[category]} 장면: ${label}`, where: `${COMPAT_TYPE_KO[category]} 사이의 ${label} 장면(관계 유형 장면 DB)${fs.length ? ` — 축 ${fs.map(f => FACET_TEXT[f].name).join(" · ")}` : ""}`, basis: { family: "compatTopic", category, topic: t.key, facets: fs, gap, who: whoLines(fs, t.key), fromName: "두 사람" }, scenes: { love: t.scenes.slice(0, 3).map(s => ({ text: s.text, ...(s.broad ? { broad: s.broad } : {}) })) } }); });
  pair.push(...topicCards);
  const all = [...mine, ...theirs, ...pair];
  const m: PersonMaterial = { ...me, cards: all, judgements: [], partner: other };
  const ref = (c: PaidCard, part: "core" | "love" = "core") => ({ ref: part === "core" ? c.id : `${c.id}.${part}`, card: c.id, part });
  const byKey = (re: RegExp) => pair.filter(c => re.test(c.key));
  const notes = [`사실: 관계 유형은 ${COMPAT_TYPE_KO[category]}. 「당신」은 ${meName}, 상대는 ${otherName}. 점수 · 방향 줄은 카드 그대로(엔진 계산).`, "합은 무조건 좋게, 충은 무조건 나쁘게 쓰지 않는다. 두 명반을 잇는 판정은 없다."];
  const plan: ChapterPlan[] = [];
  let n = 1;
  plan.push({ n: n++, id: "summary", title: "한눈에 보는 두 사람", questions: ["한 줄로 말하면 두 사람은 어디서 맞고 어디서 부딪히나?(`[결론]` 줄 하나만, 근거는 [c:q1])"], parts: [ref(pair[0])], judgements: [], notes: [notes[0]] });
  if (sameF.length + diffF.length) plan.push({ n: n++, id: "measure", title: "측정으로 본 두 사람", questions: ["두 사람이 같은 쪽으로 답한 결은?", "서로 다른 쪽으로 답한 결은?(어느 쪽이 맞다고 쓰지 않음)"], parts: byKey(/^compat:facet:/).map(c => ref(c)), judgements: [], notes: ["두 사람이 스스로 답한 값만 쓴다(서로 본 나는 없음)."] });
  plan.push({ n: n++, id: "myeongri", title: "명리로 본 두 사람", questions: ["두 일간은 서로에게 어떤 자리인가?(방향 줄 두 개 그대로)", rels.length > 0 && "두 원국에서 묶이는 곳 · 부딪는 곳은?"].filter((x): x is string => Boolean(x)), parts: [...mine, ...theirs].filter(c => c.lens === "myeongri").map(c => ref(c)).concat(byKey(/^compat:(direction|relation):/).map(c => ref(c))), judgements: [], notes: [notes[1]] });
  if (me.ziwei && other.ziwei) plan.push({ n: n++, id: "ziwei", title: "자미두수로 본 두 사람", questions: ["두 사람의 명궁 별은 각각 어떤 결인가?(나란히만 — 둘을 잇는 판정은 없음)"], parts: [...mine, ...theirs].filter(c => c.lens === "ziwei").map(c => ref(c)), judgements: [], notes: ["사실: 두 명반을 잇는 엔진 · 글감은 없다. 각자 명궁 별을 나란히 놓고, 「잘 맞는 별」처럼 잇지 않는다."] });
  if (meT && otT) plan.push({ n: n++, id: "mbti", title: "MBTI로 본 두 사람", questions: ["두 유형의 조합은?(조합 카드 그대로)"], parts: [...mine, ...theirs].filter(c => c.lens === "mbti").map(c => ref(c)).concat(byKey(/^compat:mbti:/).map(c => ref(c))), judgements: [], notes: [] });
  plan.push({ n: n++, id: "cross", title: "맞는 곳, 부딪히는 곳", questions: ["여러 시선에서 두 사람이 맞는 곳은?", "부딪히기 쉬운 곳과 그게 무슨 뜻인지는?(갈림은 모순이 아니라 결의 차이)"], parts: [], judgements: [], notes: [`같은 쪽 면: ${sameF.map(f => FACET_TEXT[f].name).join(" · ") || "없음"} / 다른 쪽 면: ${diffF.map(f => FACET_TEXT[f].name).join(" · ") || "없음"} / 묶이는 관계 ${rels.filter(r => r.group === "hap").length} · 부딪는 관계 ${rels.filter(r => r.group === "friction").length}`, "앞 장 카드 id로 근거를 단다(새 사실 없음)."] });
  for (const tc of topicCards) plan.push({ n: n++, id: `consult-${String(tc.basis.topic)}`, title: `${String(tc.name).replace(/^.*장면: /, "")}: 두 사람이 맞추는 법 · 부딪힐 때 · 이번 달 해 볼 것`, questions: ["두 사람의 결이 잘 맞는 장면은?", "부딪힐 때 당신이 해 볼 것은?(상대를 바꾸려 하지 않음)", "이번 달 해 볼 것 한 가지는?(날짜 · 결과 약속 없이)"], parts: [ref(tc, "love")], judgements: [], notes: ["근거 설명은 앞 장에서 끝났다. 장면과 행동만.", ...(tc.basis.who as string[])] });
  // cross 장에 앞 장 카드를 근거로 쓸 수 있게 parts로 이름만 넘긴다(핵심 부분 아님 — 같은 카드 id).
  const crossCh = plan.find(c => c.id === "cross")!;
  (crossCh as { parts: unknown }).parts = [...byKey(/^compat:(facet|relation|mbti):/), pair[1], pair[2]].map(c => ref(c));
  const facts = [`| 항목 | 점수 | 최대 | 수준 |`, `| --- | --- | --- | --- |`, ...score.items.map(i => `| ${i.name} | ${i.points} | ${i.max} | ${i.level} |`), `| **합계** | **${score.total}** | 100 | ${score.band.label} |`, "", `- ${pair[1].where}`, `- ${pair[2].where}`, ...(score.notice ? [`- ${score.notice}`] : [])];
  const addendum = `
# 이 책: 궁합(${COMPAT_TYPE_KO[category]})
- 「당신」은 ${meName}${josa(meName, "이에요/예요") === "예요" ? "다" : "이다"}. 상대는 늘 「${otherName}」${josa(otherName, "으로/로")} 부른다. 두 사람의 사실(직업 · 나이 · 사귄 기간 · 같이 사는지)은 입력에 없다 — 가정으로 쓴다.
- 점수 · 항목 · 방향 줄은 카드 글 그대로 쓴다(숫자를 바꾸지 않는다). 점수로 관계의 앞날을 단정하지 않는다.
- 상대의 속마음을 단정하지 않는다(「${withJosa(otherName, "은/는")} ~할 때가 많아요」처럼 그쪽 카드가 말하는 결로만).
- 관계 유형(${COMPAT_TYPE_KO[category]}) 밖의 역할 말(상사 · 부모 · 동업자 등)을 쓰지 않는다.
- 상대 카드(p로 시작하는 id)와 두 사람 카드(q로 시작하는 id)도 근거 표시에 그대로 쓴다.
- 장 notes의 「누가 어느 쪽」 줄로 아는 쪽은 「한쪽은 · 다른 쪽은」이 아니라 「당신」「${otherName}」으로 쓴다. 값이 없는 장면만 「한쪽 · 다른 쪽」으로 쓴다.`;
  const extra = { pair: { type: COMPAT_TYPE_KO[category], me: { callName: me.person.callName, mbti: meT }, other: { callName: other.person.callName, mbti: otT } } };
  return { product: "saju_mbti_compatibility", m, plan: withScenePlaces(plan), addendum, facts, score, relations, receiver, extra };
}
export const COMPAT_AREA_NAME = AREA_NAME;
