/** 측정 스냅샷 읽기 — S2 결정 2a(5구간 극) · 2b(남 렌즈 답 5개 · 친구끼리 갈림 · 20점 차이) 경계값과 표준 인물. */
import { describe, expect, it } from "vitest";
import { STANDARD_PEOPLE } from "@/lib/paid/people";
import { poleOf, readSnapshot, SnapshotSchemaError } from "@/lib/paid/measure/read";
import { FACET_IDS, type FacetId, type SnapshotRecord } from "@/lib/paid/measure/snapshot";

const blank = (over: Partial<SnapshotRecord["data"]> = {}): SnapshotRecord => ({
  id: "t", data: {
    schema: 1, userId: "t", attempt: 1, measuredAt: "2026-11-30T00:00:00Z", itemVersions: {},
    self: Object.fromEntries(FACET_IDS.map(f => [f, 50])) as Record<FacetId, number | null>, others: {}, answersByFacet: Object.fromEntries(FACET_IDS.map(f => [f, 0])) as Record<FacetId, number>,
    people: 0, peopleByCloseness: { 1: 0, 2: 0, 3: 0 }, selfWords: [], friendWords: [], mbti: null, ...over,
  },
});

describe("극(2a: 60 이상 + · 39 이하 − · 40~59 중간, 반올림 %)", () => {
  it("경계값", () => {
    expect([39, 40, 59, 60].map(poleOf)).toEqual(["-", "mid", "mid", "+"]);
    const r = readSnapshot(blank({ self: { ...blank().data.self, soc: 59.6, plan: 39.4, emp: 39.6 } }));
    expect(r.facets.soc.self).toEqual({ pct: 60, pole: "+" });
    expect(r.facets.plan.self).toEqual({ pct: 39, pole: "-" });
    expect(r.facets.emp.self).toEqual({ pct: 40, pole: "mid" });
  });
});

describe("남 렌즈(2b)", () => {
  const withOthers = (answers: number, people = 3) => blank({ people, others: { soc: 80 }, answersByFacet: { ...blank().data.answersByFacet, soc: answers } });
  it("답 5개부터 렌즈, 4개면 없음", () => {
    expect(readSnapshot(withOthers(5)).facets.soc.others).toEqual({ pct: 80, pole: "+", answers: 5 });
    expect(readSnapshot(withOthers(4)).facets.soc).toMatchObject({ others: null, othersMissing: "few-answers", gap: null });
  });
  it("친구 3명 이상 · 25점 넘게 갈리면 극 없이 표시만(25는 갈림 아님)", () => {
    expect(readSnapshot(withOthers(6), { spread: { soc: 26 } }).facets.soc).toMatchObject({ others: null, othersMissing: "friends-split", friendsSplit: true });
    expect(readSnapshot(withOthers(6), { spread: { soc: 25 } }).facets.soc.friendsSplit).toBe(false);
    expect(readSnapshot(withOthers(6, 2), { spread: { soc: 40 } }).facets.soc.friendsSplit).toBe(false);
  });
  it("나만 아는 3면은 남 렌즈 없음", () => expect(readSnapshot(withOthers(6)).facets.sense.othersMissing).toBe("hidden-facet"));
  it("나와 남 차이 20점부터, 남 렌즈가 있을 때만", () => {
    const at = (self: number, o: number, answers = 5) => readSnapshot(blank({ people: 3, self: { ...blank().data.self, soc: self }, others: { soc: o }, answersByFacet: { ...blank().data.answersByFacet, soc: answers } })).facets.soc.gap;
    expect(at(50, 70)).toEqual({ points: 20, othersHigher: true });
    expect(at(50, 69)).toBeNull();
    expect(at(50, 80, 4)).toBeNull();
  });
  it("schema가 다르면 오류", () => expect(() => readSnapshot({ id: "x", data: { ...blank().data, schema: 2 as 1 } })).toThrow(SnapshotSchemaError));
});

describe("표준 인물", () => {
  const read = (i: number) => readSnapshot(STANDARD_PEOPLE[i].snapshot!);
  it("P1 감정: 나 53(중간) → 남 78, 차이 25 · 남이 더 높게", () => expect(read(0).facets.emo).toMatchObject({ self: { pct: 53, pole: "mid" }, others: { pct: 78, pole: "+" }, gap: { points: 25, othersHigher: true } }));
  it("P2 공감: 나 33(−) → 남 61(+), 차이 28", () => expect(read(1).facets.emp).toMatchObject({ self: { pole: "-" }, others: { pct: 61, pole: "+" }, gap: { points: 28 } }));
  it("P3 친구 0: 남 렌즈 없음", () => expect(read(2).facets.soc.othersMissing).toBe("no-friends"));
  it("P4 친구 2명 · 면별 답 3개: 친구는 있지만 남 렌즈 없음", () => {
    const r = read(3);
    expect(r.people).toBe(2);
    expect(FACET_IDS.filter(f => r.facets[f].others !== null)).toEqual([]);
    expect(r.facets.lead.othersMissing).toBe("few-answers");
  });
});
