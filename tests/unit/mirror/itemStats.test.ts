// 「남이 본 나」 v2 문항 통계(/admin/mirror-items): 순수 계산(① 쏠림 ② 따로 노는 문항 ③ 잘 모르겠어요 ④ 면끼리 상관 ⑤ α ⑥ 겹침 ⑦ 완주).
// MEASURE-01: 23성향 · 154문항 · 테스트 넷 — 완주는 테스트마다(funnel.tests), 겹침에 새 성향(갈등 · 시선 · 기준) 문항을 더했다.
import { describe, expect, it } from "vitest";
import { FACETS, QUESTIONS, questionsOf, testOf, type FacetId, type TestId } from "../../../src/data/mirror/questions";
import { seededRandom } from "../../../src/lib/mirror/hash";
import { computeItemStats, cronbachAlpha, ITEM_STAT_RULES, OVERLAP_CHECKS, pearson, type ItemStatsInput } from "../../../src/lib/mirror/itemStats";

type Self = ItemStatsInput["self"][number];
const clamp = (x: number) => Math.max(0, Math.min(3, Math.round(x)));
/**
 * 가짜 응답자 n명: 면마다 잠재 성향(-1.5~1.5) + 문항 잡음 → 레벨. same = 두 면이 같은 성향을 쓴다(면끼리 상관). noise = 그 문항은 성향과 무관한 무작위.
 * fixed = 그 문항은 모두 같은 레벨. 문항마다 난수를 하나씩 쓴다(fixed 문항도 — 고정 문항이 있어도 다른 문항 답이 바뀌지 않게, MEASURE-01 1).
 */
function people(n: number, o: { same?: [FacetId, FacetId]; noise?: string[]; fixed?: Record<string, number>; attempt?: number } = {}): Self[] {
  const r = seededRandom(1234), out: Self[] = [];
  for (let u = 0; u < n; u++) {
    const trait = new Map<FacetId, number>();
    for (const q of QUESTIONS) if (!trait.has(q.facet)) trait.set(q.facet, (r() - 0.5) * 3);
    if (o.same) trait.set(o.same[1], trait.get(o.same[0])!);
    for (const q of QUESTIONS) {
      const x = r(), level = o.fixed?.[q.id] ?? (o.noise?.includes(q.id) ? Math.floor(x * 4) : clamp(1.5 + trait.get(q.facet)! + (x - 0.5) * 1.2));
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
    // MEASURE-01: 23성향 · 154문항 · 테스트 넷을 모두 센다.
    expect(s.items).toHaveLength(154);
    expect(s.facets.map(f => f.id)).toEqual(FACETS.map(f => f.id));
    expect(s.facets).toHaveLength(23);
    expect(s.funnel.tests.map(t => [t.test, t.title])).toEqual([[1, "나 회피형이야?"], [2, "나 리더형이야?"], [3, "내 유머 방식은?"], [4, "나만 아는 나"]]);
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
    expect(s.pairs).toHaveLength(23 * 22 / 2);
  });
  it("⑥ 겹침: 93번(지키기)이 계획 성향대로 답해지면 섞임 의심, 나머지 겹침 문항은 통과", () => {
    const base = people(40), plan = new Map<string, number>();
    for (const s of base) if (s.questionId.startsWith("plan-")) plan.set(s.userId, (plan.get(s.userId) ?? 0) + s.level);
    const q93 = QUESTIONS.find(q => q.no === 93)!;
    // 계획 평균 레벨(계획은 MEASURE-01부터 8문항 — 예전 /5 대신 문항 수로 나눈다).
    const self = base.map(s => (s.questionId === q93.id ? { ...s, level: clamp(plan.get(s.userId)! / questionsOf("plan").length) } : s));
    const o = computeItemStats(input(self)).overlaps;
    expect(o.find(x => x.no === 93)!.flag).toBe("flag");
    expect(o.filter(x => x.no !== 93).every(x => x.flag === "ok")).toBe(true);
    // 옛 10개 + 새 성향 문항 전부(갈등 119~126 · 기준 145~149 · 시선 150~154 — MEASURE-01 표 순서: 갈등 → 시선 → 기준).
    expect(o.map(x => x.no)).toEqual([63, 65, 96, 70, 83, 86, 89, 93, 95, 99, 119, 120, 121, 122, 123, 124, 125, 126, 150, 151, 152, 153, 154, 145, 146, 147, 148, 149]);
  });
  it("⑥ 겹침(MEASURE-01): 갈등 ↔ 거리 · 주도 · 공감, 시선 ↔ 걱정 · 확인, 기준 ↔ 계획 · 걱정 — 새 성향 문항이 그 면 성향대로 답해지면 섞임 의심", () => {
    const against = (facet: FacetId) => questionsOf(facet).map(q => OVERLAP_CHECKS.find(x => x.no === q.no)?.against);
    expect(against("clash")).toEqual(Array(8).fill(["dist", "lead", "emp"]));
    expect(against("gaze")).toEqual(Array(5).fill(["worry", "check"]));
    expect(against("strict")).toEqual(Array(5).fill(["plan", "worry"]));
    // 옛 겹침은 그대로(93번 지키기 ↔ 계획 · 걱정 등).
    expect(OVERLAP_CHECKS.find(x => x.no === 93)!.against).toEqual(["plan", "worry"]);
    expect(OVERLAP_CHECKS).toHaveLength(10 + 8 + 5 + 5);
    // 새 성향 문항 셋을 각각 겹칠 수 있는 면의 평균 레벨대로 답하게 하면 그 셋만 점검.
    const base = people(40), sum = new Map<string, number>();
    for (const s of base) { const f = QUESTIONS.find(q => q.id === s.questionId)!.facet; sum.set(`${s.userId}|${f}`, (sum.get(`${s.userId}|${f}`) ?? 0) + s.level); }
    const follow: Record<string, FacetId> = { "clash-1": "dist", "gaze-2": "check", "strict-3": "plan" };
    const self = base.map(s => (follow[s.questionId] ? { ...s, level: clamp(sum.get(`${s.userId}|${follow[s.questionId]}`)! / questionsOf(follow[s.questionId]).length) } : s));
    const o = computeItemStats(input(self)).overlaps;
    const no = (id: string) => QUESTIONS.find(q => q.id === id)!.no;
    expect(o.filter(x => x.flag === "flag").map(x => x.no).sort((a, b) => a - b)).toEqual(Object.keys(follow).map(no).sort((a, b) => a - b));
    expect(o.filter(x => x.flag !== "flag").every(x => x.flag === "ok")).toBe(true);
    expect(o.find(x => x.no === no("clash-1"))!.against.map(a => a.name)).toEqual(["거리", "주도", "공감"]);
  });
  it("내 답은 테스트를 끝낸 마지막 시도: 다시 하기 중인 시도(일부만 답함)는 ① · ② · ③ 문항 통계에 안 섞인다 · ④ 나만 아는 나는 가장 최근 답(MEASURE-01)", () => {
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
  it("친구 답: 주인 기기 · 무효 표시 세션을 빼고 · 옛 무효 묶음의 답(voided — MEASURE-01부터 새로 만들지 않음)은 답 단위로 빼고, ③ 잘 모르겠어요 30% 초과를 잡는다", () => {
    const q = questionsOf("soc")[0], other = questionsOf("emp")[0];
    const sessions: ItemStatsInput["sessions"][number][] = [], answers: ItemStatsInput["answers"][number][] = [];
    for (let i = 0; i < 40; i++) {
      sessions.push({ id: `s${i}`, ownerId: "o", deviceHash: `d${i}`, linkedUserId: null, ended: i < 10 });
      answers.push({ sessionId: `s${i}`, questionId: q.id, version: q.version, level: i < 16 ? null : 2, at: i * 1000 });
      answers.push({ sessionId: `s${i}`, questionId: other.id, version: other.version, level: i % 4, at: i * 1000 + 1 });
    }
    sessions.push({ id: "own", ownerId: "o", deviceHash: "od", linkedUserId: null, ended: true }, { id: "linked", ownerId: "o", deviceHash: "x", linkedUserId: "o", ended: true });
    sessions.push({ id: "marked", ownerId: "o", deviceHash: "m", linkedUserId: null, ended: true }, { id: "fast", ownerId: "o", deviceHash: "f", linkedUserId: null, ended: true });
    for (const id of ["own", "linked", "marked"]) answers.push({ sessionId: id, questionId: q.id, version: q.version, level: 3, at: 0 });
    // 옛 무효 묶음(MAIN-03 9 때 DB에 남은 행): 그 묶음의 답만 voided — 세션은 셈에 남고 다른 묶음 답은 센다.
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
    expect(s.funnel.friend).toMatchObject({ sessions: 41, ownerDevice: 2, voided: 1, voidedAnswers: 20, ended: 11 });
    // 친구 첫 묶음 완주는 테스트마다(① 32 · ② 24 · ③ 25 — 여기는 문항 하나 · 둘씩이라 없음, ④는 친구 없음).
    expect(s.funnel.tests.map(t => t.round1)).toEqual([0, 0, 0, null]);
    // 나만 아는 문항은 친구 건너뜀 점검 대상이 아니다.
    expect(s.items.filter(x => !x.friendAsked).every(x => x.friend.skipFlag === "ok")).toBe(true);
  });
  it("⑦ 완주율은 테스트마다(첫 시도 — 그 테스트 문항을 다 답한 사람) · 그만둔 자리 = 다 답한 성향 수(k/n성향) · ④는 시도와 상관없이(MEASURE-01 7)", () => {
    const facetAnswers = (u: string, facets: readonly FacetId[], attemptNo = 1, level = 2): Self[] => facets.flatMap(f => questionsOf(f).map(q => ({ userId: u, attemptNo, questionId: q.id, version: q.version, level })));
    const part = (u: string, f: FacetId, n: number, attemptNo = 1): Self[] => questionsOf(f).slice(0, n).map(q => ({ userId: u, attemptNo, questionId: q.id, version: q.version, level: 1 }));
    const all = (t: TestId) => testOf(t).facets;
    const self = [
      // a: 네 테스트 모두 다 답함.
      ...facetAnswers("a", [...all(1), ...all(2), ...all(3), ...all(4)]),
      // b: ①만 다 답함.
      ...facetAnswers("b", all(1)),
      // c: ① 성향 3개를 다 답하고 4번째 성향은 2문항에서 그만둠(3/7성향).
      ...facetAnswers("c", all(1).slice(0, 3)), ...part("c", all(1)[3], 2),
      // d: ① 첫 성향 5문항(8문항 성향 — 다 답한 성향 0, 0/7성향).
      ...part("d", all(1)[0], 5),
      // e: ② 다 답함 · ③ 성향 2개(2/5성향).
      ...facetAnswers("e", all(2)), ...facetAnswers("e", all(3).slice(0, 2)),
      // f: ④는 둘째 시도에 성향 4개 — 시도와 상관없이 센다(4/5성향). 둘째 시도의 ① 답은 첫 시도가 아니라 세지 않는다.
      ...facetAnswers("f", all(4).slice(0, 4), 2), ...facetAnswers("f", all(1), 2),
      // g: 둘째 시도에만 ② 답 — 첫 시도 답이 없어 시작으로 세지 않는다.
      ...facetAnswers("g", all(2), 2),
    ];
    const attempts = [["a", 1], ["b", 1], ["c", 1], ["d", 1], ["e", 1], ["f", 1], ["f", 2], ["g", 1], ["g", 2]].map(([u, n]) => ({ userId: u as string, attemptNo: n as number, completed: true }));
    const f = computeItemStats(input(self, { attempts, profiles: 8 })).funnel;
    expect(f).toMatchObject({ profiles: 8, started: 6, retakes: 2 });
    expect(f.tests.map(t => ({ test: t.test, started: t.started, completed: t.completed }))).toEqual([
      { test: 1, started: 4, completed: 2 }, { test: 2, started: 2, completed: 2 }, { test: 3, started: 2, completed: 1 }, { test: 4, started: 2, completed: 1 },
    ]);
    expect(f.tests.map(t => t.rate)).toEqual([0.5, 1, 0.5, 0.5]);
    const dropped = (t: TestId) => Object.fromEntries(f.tests[t - 1].dropped.map(d => [d.label, d.people]));
    expect(dropped(1)).toEqual({ "0/7성향": 1, "1/7성향": 0, "2/7성향": 0, "3/7성향": 1, "4/7성향": 0, "5/7성향": 0, "6/7성향": 0 });
    expect(dropped(2)).toEqual({ "0/6성향": 0, "1/6성향": 0, "2/6성향": 0, "3/6성향": 0, "4/6성향": 0, "5/6성향": 0 });
    expect(dropped(3)).toEqual({ "0/5성향": 0, "1/5성향": 0, "2/5성향": 1, "3/5성향": 0, "4/5성향": 0 });
    expect(dropped(4)).toEqual({ "0/5성향": 0, "1/5성향": 0, "2/5성향": 0, "3/5성향": 0, "4/5성향": 1 });
    // 답한 테스트가 없으면 완주율 없음(0으로 나누지 않는다).
    expect(computeItemStats(input([])).funnel.tests.map(t => t.rate)).toEqual([null, null, null, null]);
  });
  it("⑦ 친구 첫 묶음 완주는 테스트마다 — 그 테스트 친구 답이 첫 묶음 크기(① 32 · ② 24 · ③ 25) 이상인 셈에 넣는 세션 · ④는 없음(MEASURE-01 7)", () => {
    const friendQs = (t: TestId, n: number) => QUESTIONS.filter(q => q.friend && testOf(t).facets.includes(q.facet)).slice(0, n);
    const sessions: ItemStatsInput["sessions"][number][] = [], answers: ItemStatsInput["answers"][number][] = [];
    const add = (id: string, parts: [TestId, number][], o: { device?: string; voided?: boolean } = {}) => {
      sessions.push({ id, ownerId: "o", deviceHash: o.device ?? id, linkedUserId: null, ended: true });
      for (const [t, n] of parts) friendQs(t, n).forEach((q, k) => answers.push({ sessionId: id, questionId: q.id, version: q.version, level: 2, at: k * 5000, voided: o.voided }));
    };
    add("one", [[1, 32]]); // ① 첫 묶음 딱 32
    add("short", [[1, 31], [2, 23], [3, 24]]); // 하나씩 모자람 — 어느 테스트도 세지 않는다
    add("two", [[2, 24], [3, 25]]); // ② · ③ 첫 묶음
    add("all", [[1, 56], [2, 48], [3, 25]]); // 한 친구 최대 129
    add("own", [[1, 32]], { device: "od" }); // 주인 기기 — 빼고
    add("old", [[1, 32]], { voided: true }); // 옛 무효 묶음의 답 — 빼고
    const s = computeItemStats(input([], { sessions, answers, devices: [{ deviceHash: "od", userId: "o" }] }));
    expect(s.funnel.tests.map(t => t.round1)).toEqual([2, 2, 2, null]);
    expect(s.funnel.friend).toMatchObject({ sessions: 5, ownerDevice: 1, voided: 0, voidedAnswers: 32 });
    expect(s.funnel.friend.meanAnswers).toBeCloseTo((32 + 78 + 49 + 129 + 0) / 5);
  });
});
const MAIN20 = QUESTIONS.filter(q => q.friend).slice(0, 20);
