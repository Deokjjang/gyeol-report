// 「남이 본 나」 v2 문항 통계(/admin/mirror-items): 순수 계산(① 쏠림 ② 따로 노는 문항 ③ 잘 모르겠어요 ④ 면끼리 상관 ⑤ α ⑥ 겹침 ⑦ 완주).
import { describe, expect, it } from "vitest";
import { QUESTIONS, questionsOf, type FacetId } from "../../../src/data/mirror/questions";
import { seededRandom } from "../../../src/lib/mirror/hash";
import { computeItemStats, cronbachAlpha, ITEM_STAT_RULES, pearson, type ItemStatsInput } from "../../../src/lib/mirror/itemStats";

type Self = ItemStatsInput["self"][number];
const clamp = (x: number) => Math.max(0, Math.min(3, Math.round(x)));
/**
 * 가짜 응답자 n명: 면마다 잠재 성향(-1.5~1.5) + 문항 잡음 → 레벨. same = 두 면이 같은 성향을 쓴다(면끼리 상관). noise = 그 문항은 성향과 무관한 무작위.
 * fixed = 그 문항은 모두 같은 레벨.
 */
function people(n: number, o: { same?: [FacetId, FacetId]; noise?: string[]; fixed?: Record<string, number>; attempt?: number } = {}): Self[] {
  const r = seededRandom(1234), out: Self[] = [];
  for (let u = 0; u < n; u++) {
    const trait = new Map<FacetId, number>();
    for (const q of QUESTIONS) if (!trait.has(q.facet)) trait.set(q.facet, (r() - 0.5) * 3);
    if (o.same) trait.set(o.same[1], trait.get(o.same[0])!);
    for (const q of QUESTIONS) {
      const level = o.fixed?.[q.id] ?? (o.noise?.includes(q.id) ? Math.floor(r() * 4) : clamp(1.5 + trait.get(q.facet)! + (r() - 0.5) * 1.2));
      out.push({ userId: `u${u}`, attemptNo: o.attempt ?? 1, questionId: q.id, version: q.version, level });
    }
  }
  return out;
}
const attemptsOf = (self: Self[]) => [...new Set(self.map(s => s.userId))].map(userId => ({ userId, attemptNo: 1, completed: true }));
const input = (self: Self[], more: Partial<ItemStatsInput> = {}): ItemStatsInput => ({ profiles: 0, attempts: attemptsOf(self), self, sessions: [], answers: [], devices: [], voids: [], ...more });

describe("문항 통계 계산", () => {
  it("피어슨 r · 크론바흐 α 기본값", () => {
    expect(pearson([1, 2, 3], [2, 4, 6])).toBeCloseTo(1);
    expect(pearson([1, 1, 1], [1, 2, 3])).toBeNull();
    expect(cronbachAlpha([[1, 1], [2, 2], [3, 3]])).toBeCloseTo(1);
    expect(cronbachAlpha([[1, 1], [1, 1]])).toBeNull();
  });
  it("성향대로 답한 40명: 면 상관 · α가 높고 점검 없음 / 무작위 문항은 ② · 모두 같은 답 문항은 ①", () => {
    const noisy = questionsOf("soc")[2].id, flat = questionsOf("plan")[0].id;
    const s = computeItemStats(input(people(40, { noise: [noisy], fixed: { [flat]: 3 } })));
    const row = (id: string) => s.items.find(x => x.id === id)!;
    expect(row(noisy).corr.flag).toBe("flag");
    expect(row(flat).self.flag).toBe("flag");
    expect(row(flat).self.topShare).toBe(1);
    expect(row(flat).corr.flag).toBe("flat");
    const ok = s.items.filter(x => x.id !== noisy && x.facet !== "plan");
    for (const x of ok) { expect(x.corr.flag).toBe("ok"); expect(x.corr.r!).toBeGreaterThan(ITEM_STAT_RULES.lowCorrelation); }
    const alpha = new Map(s.facets.map(f => [f.id, f]));
    expect(alpha.get("emp")!.alpha!).toBeGreaterThan(0.7);
    expect(alpha.get("emp")!.flag).toBe("ok");
    expect(s.selfPeople).toBe(40);
  });
  it("표본 30 미만이면 「표본 부족」(점검 표시 없음)", () => {
    const s = computeItemStats(input(people(12)));
    expect(s.items.every(x => x.corr.flag === "thin" && x.self.flag === "thin")).toBe(true);
    expect(s.facets.every(f => f.flag === "thin")).toBe(true);
  });
  it("④ 같은 성향을 재는 두 면은 상관 .7 초과로 점검, 맨 앞에 온다", () => {
    const s = computeItemStats(input(people(40, { same: ["plan", "worry"] })));
    expect(s.pairs[0]).toMatchObject({ a: "plan", b: "worry", flag: "flag" });
    expect(s.pairs[0].r!).toBeGreaterThan(ITEM_STAT_RULES.facetCorrelation);
    expect(s.pairs.filter(p => p.flag === "flag")).toHaveLength(1);
    expect(s.pairs).toHaveLength(20 * 19 / 2);
  });
  it("⑥ 겹침: 93번(지키기)이 계획 성향대로 답해지면 섞임 의심, 나머지 겹침 문항은 통과", () => {
    const base = people(40), plan = new Map<string, number>();
    for (const s of base) if (s.questionId.startsWith("plan-")) plan.set(s.userId, (plan.get(s.userId) ?? 0) + s.level);
    const q93 = QUESTIONS.find(q => q.no === 93)!;
    const self = base.map(s => (s.questionId === q93.id ? { ...s, level: clamp(plan.get(s.userId)! / 5) } : s));
    const o = computeItemStats(input(self)).overlaps;
    expect(o.find(x => x.no === 93)!.flag).toBe("flag");
    expect(o.filter(x => x.no !== 93).every(x => x.flag === "ok")).toBe(true);
    expect(o.map(x => x.no)).toEqual([63, 65, 96, 70, 83, 86, 89, 93, 95, 99]);
  });
  it("내 답은 85를 끝낸 마지막 시도: 다시 하기 중인 시도(일부만 답함)는 85 문항 통계에 안 섞인다 · 15는 가장 최근 답", () => {
    const one = people(1), soc = questionsOf("soc")[0], gain = questionsOf("gain")[0];
    const self: Self[] = [...one, { userId: "u0", attemptNo: 2, questionId: soc.id, version: soc.version, level: 0 }, { userId: "u0", attemptNo: 2, questionId: gain.id, version: gain.version, level: 0 }];
    const s = computeItemStats(input(self, { attempts: [{ userId: "u0", attemptNo: 1, completed: true }, { userId: "u0", attemptNo: 2, completed: false }] }));
    expect(s.items.find(x => x.id === soc.id)!.self.mean).toBe(one.find(x => x.questionId === soc.id)!.level);
    expect(s.items.find(x => x.id === gain.id)!.self.mean).toBe(0);
    expect(s.funnel.retakes).toBe(1);
  });
  it("옛 버전 답은 세지 않는다", () => {
    const q = QUESTIONS[0];
    const s = computeItemStats(input([{ userId: "u", attemptNo: 1, questionId: q.id, version: q.version + 1, level: 3 }]));
    expect(s.items[0].self.n).toBe(0);
  });
  it("친구 답: 주인 기기 · 무효 표시 세션을 빼고 · 너무 빠른 묶음의 답(voided)은 답 단위로 빼고, ③ 잘 모르겠어요 30% 초과를 잡는다", () => {
    const q = questionsOf("soc")[0], other = questionsOf("emp")[0];
    const sessions: ItemStatsInput["sessions"] = [], answers: ItemStatsInput["answers"][number][] = [];
    for (let i = 0; i < 40; i++) {
      sessions.push({ id: `s${i}`, ownerId: "o", deviceHash: `d${i}`, linkedUserId: null, ended: i < 10 });
      answers.push({ sessionId: `s${i}`, questionId: q.id, version: q.version, level: i < 16 ? null : 2, at: i * 1000 });
      answers.push({ sessionId: `s${i}`, questionId: other.id, version: other.version, level: i % 4, at: i * 1000 + 1 });
    }
    sessions.push({ id: "own", ownerId: "o", deviceHash: "od", linkedUserId: null, ended: true }, { id: "linked", ownerId: "o", deviceHash: "x", linkedUserId: "o", ended: true });
    sessions.push({ id: "marked", ownerId: "o", deviceHash: "m", linkedUserId: null, ended: true }, { id: "fast", ownerId: "o", deviceHash: "f", linkedUserId: null, ended: true });
    for (const id of ["own", "linked", "marked"]) answers.push({ sessionId: id, questionId: q.id, version: q.version, level: 3, at: 0 });
    // 너무 빠른 묶음(MAIN-03 9): 그 묶음의 답만 voided — 세션은 셈에 남고 다른 묶음 답은 센다.
    MAIN20.forEach((m, k) => answers.push({ sessionId: "fast", questionId: m.id, version: m.version, level: 3, at: k * 300, voided: true }));
    const late = QUESTIONS.filter(x => x.friend).at(-1)!;
    answers.push({ sessionId: "fast", questionId: late.id, version: late.version, level: 1, at: 60_000 });
    const s = computeItemStats(input([], { sessions, answers, devices: [{ deviceHash: "od", userId: "o" }], voids: ["marked"] }));
    const row = s.items.find(x => x.id === q.id)!;
    expect(row.friend).toMatchObject({ n: 24, skips: 16, total: 40, skipFlag: "flag", flag: "thin" });
    expect(row.friend.skipShare).toBeCloseTo(0.4);
    expect(s.items.find(x => x.id === other.id)!.friend).toMatchObject({ skipFlag: "ok", n: 40 });
    expect(s.items.find(x => x.id === late.id)!.friend.n).toBe(1);
    expect(MAIN20.some(x => x.id === late.id)).toBe(false);
    expect(s.funnel.friend).toMatchObject({ sessions: 41, ownerDevice: 2, voided: 1, voidedAnswers: 20, ended: 11, round1: 0 });
    // 나만 아는 문항은 친구 건너뜀 점검 대상이 아니다.
    expect(s.items.filter(x => !x.friendAsked).every(x => x.friend.skipFlag === "ok")).toBe(true);
  });
  it("⑦ 필수 60 완주율(첫 시도) · 그만둔 자리(20개씩) · 나만 아는 15", () => {
    const main = QUESTIONS.filter(q => q.friend);
    const answered = (u: string, n: number): Self[] => main.slice(0, n).map(q => ({ userId: u, attemptNo: 1, questionId: q.id, version: q.version, level: 2 }));
    const hidden = QUESTIONS.filter(q => !q.friend).map(q => ({ userId: "a", attemptNo: 1, questionId: q.id, version: q.version, level: 1 }));
    const self = [...answered("a", 85), ...hidden, ...answered("b", 85), ...answered("c", 60), ...answered("d", 5), ...answered("e", 40), ...answered("f", 60)];
    const attempts = [["a", true], ["b", true], ["c", true], ["d", false], ["e", false], ["f", false]].map(([u, c]) => ({ userId: u as string, attemptNo: 1, completed: c as boolean }));
    const f = computeItemStats(input(self, { attempts, profiles: 8 })).funnel;
    expect(f).toMatchObject({ profiles: 8, started: 6, completed: 3, hiddenDone: 1 });
    expect(f.rate).toBeCloseTo(0.5);
    expect(Object.fromEntries(f.dropped.map(d => [d.label, d.people]))).toEqual({ "1~19": 1, "20~39": 0, "40~59": 1, "60 · 끝내기 전": 1 });
  });
});
const MAIN20 = QUESTIONS.filter(q => q.friend).slice(0, 20);
