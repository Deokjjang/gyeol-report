/** paid v1 교차 판정 규칙(S2 결정 2 · 2c · 대응표 보충 둘): 경계값 · 표준 인물 · 결정론. */
import { describe, expect, it } from "vitest";
import type { FusionRule } from "@/data/knowledge-v5/schema";
import { judge, myeongriRules, TAG_LINK_MIN, type JudgeInput } from "@/lib/paid/judge";
import { readSnapshot } from "@/lib/paid/measure/read";
import { FACET_IDS, type FacetId, type SnapshotRecord } from "@/lib/paid/measure/snapshot";
import type { CardDraft, Lens, Strength } from "@/lib/paid/cards/types";
import { assemblePerson } from "@/lib/paid/assemble";
import { STANDARD_PEOPLE } from "@/lib/paid/people";
import { writerKnowledge } from "@/lib/writer/publish";

const card = (lens: Lens, key: string, tags: Record<string, number>, strength: Strength = "strong", basis: Record<string, unknown> = {}): CardDraft => ({
  lens, key, name: key, where: key, basis, tags, strength, salience: 1, meaning: "", image: null, good: [], overuse: [], scenes: {}, source: { db: "t", version: "t" },
});
const snap = (self: Partial<Record<FacetId, number>>, others: Partial<Record<FacetId, number>> = {}, answers = 0): SnapshotRecord => ({ id: "t", data: {
  schema: 1, userId: "t", attempt: 1, measuredAt: "x", itemVersions: {}, self: Object.fromEntries(FACET_IDS.map(f => [f, self[f] ?? 50])) as Record<FacetId, number | null>,
  others, answersByFacet: Object.fromEntries(FACET_IDS.map(f => [f, others[f] !== undefined ? answers : 0])) as Record<FacetId, number>, people: answers ? 3 : 0, peopleByCloseness: { 1: 0, 2: 3, 3: 0 }, selfWords: [], friendWords: [], mbti: null } });
const base = (over: Partial<JudgeInput>): JudgeInput => ({ measure: null, mbti: null, drafts: [], fusion: new Map(), mbtiLinks: new Map(), ziweiMbti: new Map(), dimPoles: new Map([["caretaking", { name: "챙김", plus: "먼저 챙김", minus: "알아서 하게 둠" }]]), ...over });
const rule = (id: string, featureId: string, mbti: string, dimension: string, kind: "resonance" | "tension"): FusionRule => ({ id, myeongriId: featureId, mbtiTarget: mbti, kind, dimension, why: "왜", scene: { text: "장면 장면 장면 장면 장면", requires: { relationship: "any", children: "any", job: "any" } } } as unknown as FusionRule);

describe("중간 렌즈 · 극 렌즈 수", () => {
  it("측정이 중간(50)이면 그 렌즈만 빼고 MBTI · 명리로 판정(quiet에 측정)", () => {
    const js = judge(base({ measure: readSnapshot(snap({ soc: 50 })), mbti: "ENFP", drafts: [card("myeongri", "m", { socialEnergy: 0.8 })] }));
    const soc = js.find(j => j.axis === "soc")!;
    expect(soc).toMatchObject({ kind: "agree", quiet: ["measureSelf"] });
    expect(soc.lenses.map(l => l.lens).sort()).toEqual(["mbti", "myeongri"]);
  });
  it("극 렌즈 하나면 단독, 반대면 갈림", () => {
    expect(judge(base({ measure: readSnapshot(snap({ soc: 80 })) })).find(j => j.axis === "soc")!.kind).toBe("solo");
    expect(judge(base({ measure: readSnapshot(snap({ soc: 20 })), mbti: "ENFP" })).find(j => j.axis === "soc")!.kind).toBe("split");
  });
});

describe("출처 묶음 수(2c)", () => {
  it("측정-나 + MBTI만 같은 쪽 → 일치 · 묶음 1 · 자기보고만", () => {
    const j = judge(base({ measure: readSnapshot(snap({ soc: 80 })), mbti: "ENFP" })).find(x => x.axis === "soc")!;
    expect(j).toMatchObject({ kind: "agree", groups: 1, selfReportOnly: true });
  });
  it("남 렌즈(답 5개)가 더해지면 묶음 2 · 자기보고만 아님", () => {
    const j = judge(base({ measure: readSnapshot(snap({ soc: 80 }, { soc: 75 }, 5)), mbti: "ENFP" })).find(x => x.axis === "soc")!;
    expect(j).toMatchObject({ kind: "agree", groups: 2, selfReportOnly: false });
  });
});

describe("행동 차원 축(측정 면 없음)", () => {
  const m = card("myeongri", "f1", { caretaking: 0.7 });
  it("규칙도 자미도 없으면 판정 없음", () => expect(judge(base({ mbti: "ESFJ", drafts: [m] })).some(j => j.axis === "dim:caretaking")).toBe(false));
  it("fusion 공명 → 일치(규칙 근거), 긴장 → 갈림", () => {
    const res = judge(base({ mbti: "ESFJ", drafts: [m], fusion: new Map([["f1", [rule("fu1", "f1", "ESFJ", "caretaking", "resonance")]]]) })).find(j => j.axis === "dim:caretaking")!;
    expect(res).toMatchObject({ kind: "agree", axisName: "챙김" });
    expect(res.rules[0]).toMatchObject({ id: "fu1", source: "fusion" });
    expect(judge(base({ mbti: "ESFJ", drafts: [m], fusion: new Map([["f1", [rule("fu2", "f1", "ESFJ", "caretaking", "tension")]]]) })).find(j => j.axis === "dim:caretaking")!.kind).toBe("split");
  });
  it("fusion이 없으면 mbtiLinks(차원 = |태그| 최대), fusion이 있으면 fusion만", () => {
    const links = new Map([["f1", [{ target: "ESFJ", kind: "resonance", why: "링크 왜" }, { target: "Fe", kind: "resonance", why: "기능" }]]]);
    const r1 = myeongriRules({ mbti: "ESFJ", fusion: new Map(), mbtiLinks: links }, card("myeongri", "f1", { caretaking: 0.7, planning: -0.2 }));
    expect(r1).toEqual([expect.objectContaining({ source: "mbtiLink", dimension: "caretaking", kind: "resonance" })]);
    const r2 = myeongriRules({ mbti: "ESFJ", fusion: new Map([["f1", [rule("fu3", "f1", "ESFJ", "planning", "tension")]]]), mbtiLinks: links }, card("myeongri", "f1", { caretaking: 0.7 }));
    expect(r2.map(r => r.source)).toEqual(["fusion"]);
  });
  it(`명리 · 자미 태그 연결: 둘 다 |값| ≥ ${TAG_LINK_MIN}일 때만(tagOnly · 묶음 2)`, () => {
    const z = (v: number) => card("ziwei", "zw:star:x", { caretaking: v }, "strong", { star: "x" });
    const yes = judge(base({ drafts: [m, z(0.55)] })).find(j => j.axis === "dim:caretaking")!;
    expect(yes).toMatchObject({ kind: "agree", tagOnly: true, groups: 2 });
    expect(judge(base({ drafts: [m, z(0.45)] })).some(j => j.axis === "dim:caretaking")).toBe(false);
    expect(judge(base({ drafts: [m, z(-0.6)] })).find(j => j.axis === "dim:caretaking")!.kind).toBe("split");
  });
});

describe("나와 남의 차이", () => {
  it("나 중간 · 남 극 · 20점 이상 → 차이 판정, 남 단독은 겹쳐서 뺀다", () => {
    const js = judge(base({ measure: readSnapshot(snap({ emo: 53 }, { emo: 78 }, 6)) }));
    expect(js.find(j => j.axis === "emo" && j.kind === "gap")?.gap).toEqual({ facet: "emo", self: 53, others: 78, othersHigher: true });
    expect(js.some(j => j.axis === "emo" && j.kind === "solo")).toBe(false);
  });
  it("남 렌즈가 낀 갈림이면 그 판정에 붙인다(따로 만들지 않음)", () => {
    const js = judge(base({ measure: readSnapshot(snap({ emp: 33 }, { emp: 63 }, 5)), mbti: "ISTJ" }));
    expect(js.filter(j => j.axis === "emp").map(j => j.kind)).toEqual(["split"]);
    expect(js.find(j => j.axis === "emp")!.gap).toMatchObject({ self: 33, others: 63 });
  });
});

describe("표준 인물", () => {
  const v = writerKnowledge().version;
  const mats = STANDARD_PEOPLE.map(p => assemblePerson(p, "2026-11-30", v));
  it("P2 공감: MBTI T · 나(−) 대 남(+) 갈림 + 차이 28", () => {
    const j = mats[1].judgements.find(x => x.axis === "emp")!;
    expect(j.kind).toBe("split");
    expect(j.gap).toMatchObject({ self: 33, others: 61 });
  });
  it("P3: 자미 카드 0 · 남 렌즈 0, P4: 남 렌즈 0(면별 답 3개)", () => {
    expect(mats[2].cards.filter(c => c.lens === "ziwei")).toEqual([]);
    for (const i of [2, 3]) expect(mats[i].judgements.some(j => j.lenses.some(l => l.lens === "measureOthers"))).toBe(false);
  });
  it("판정이 인용하는 카드는 모두 있다", () => {
    for (const m of mats) { const ids = new Set(m.cards.map(c => c.id)); for (const j of m.judgements) for (const l of j.lenses) for (const c of l.cards) expect(ids.has(c), `${m.person.id} ${j.id} ${c}`).toBe(true); }
  });
  it("결정론: 두 번 모아도 같다", () => {
    const again = assemblePerson(STANDARD_PEOPLE[0], "2026-11-30", v);
    expect(JSON.stringify(again.judgements)).toBe(JSON.stringify(mats[0].judgements));
    expect(JSON.stringify(again.cards)).toBe(JSON.stringify(mats[0].cards));
  });
});
