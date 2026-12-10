import { describe, expect, it } from "vitest";
import { NAME_AVOID, NAME_DICT, WORDS } from "../../../src/data/mirror/names";
import { BASE_FACETS, CORE_FACETS, CORE_QUESTIONS, EXTRA_FACETS, FACETS, HIDDEN_QUESTIONS, MAIN_FACETS, QUESTIONS, QUESTION_BY_ID, friendCurrent, questionsOf, selfCurrent, type FacetId } from "../../../src/data/mirror/questions";
import { seededRandom, hash32 } from "../../../src/lib/mirror/hash";
import {
  attachment, buildSnapshot, canAskMore, friendsSplitAmong, readSnapshot, focusType, friendStage, humorStyle, itemAgreement, levelOf, mbtiFromFacets, nameOf, openState, optionOrder,
  othersScores, overallAgreement, personAgreement, pickOf, pickRound, remainingToFull, selfOrder, hiddenOrder, selfScores, answerCounts, selfMainDone,
  friendFacets, nextRoundSize, roundEnd, roundsFor, roundTooFast, FRIEND_ROUNDS,
  validWords, wordFrequency, wordOrder, band, leanOf, poleOf,
  type Answer, type Closeness, type FriendSession, type Level, type SelfAnswers,
} from "../../../src/lib/mirror/measure";

const ans = (id: string, level: Level | null): Answer => ({ questionId: id, version: QUESTION_BY_ID.get(id)!.version, level });
const selfAll = (fn: (id: string, facet: FacetId, k: number) => Level): SelfAnswers =>
  new Map(QUESTIONS.map(q => [q.id, ans(q.id, fn(q.id, q.facet, Number(q.id.split("-")[1])))]));
const session = (id: string, answers: Answer[], closeness: Closeness = 2, ownerDevice = false): FriendSession => ({ id, closeness, answers, ownerDevice });

describe("문항 데이터", () => {
  it("20면 · 100문항 · 면당 5 · 본 측정 17면 85 · 나만 아는 3면 15", () => {
    expect(FACETS).toHaveLength(20);
    expect(QUESTIONS).toHaveLength(100);
    for (const f of FACETS) expect(questionsOf(f.id)).toHaveLength(5);
    expect(QUESTIONS.filter(q => q.friend)).toHaveLength(85);
    expect(HIDDEN_QUESTIONS).toHaveLength(15);
    expect(QUESTIONS.map(q => q.no)).toEqual(QUESTIONS.map((_, i) => i + 1));
    expect(new Set(QUESTIONS.map(q => q.id)).size).toBe(100);
  });
  it("v1 60문항 문장 유지(1번 · 60번), 거리 면만 b가 100%, 새 문항 61 · 100", () => {
    expect(QUESTIONS[0].self).toEqual({ situation: "주말에 약속이 하나도 없으면", a: "누구 만날 사람 없나 찾아본다", b: "혼자 쉴 수 있어서 반갑다" });
    expect(QUESTIONS.filter(q => q.key === "b").map(q => q.facet)).toEqual(Array(5).fill("dist"));
    expect(QUESTIONS[60]).toMatchObject({ id: "mood-1", self: { situation: "모임이 조용해지면" } });
    expect(QUESTIONS[99]).toMatchObject({ id: "sense-5", friend: null });
  });
  it("친구용 문장에 1인칭(나 · 내)이 남지 않는다", () => {
    for (const q of QUESTIONS) if (q.friend) for (const t of Object.values(q.friend)) expect(t.replace(/"[^"]*"/g, ""), q.id).not.toMatch(/(^|\s)(나를|내가|내 |나에게)|^나는/);
  });
});

describe("4단계 채점", () => {
  it("방향 키에 맞춰 0 · 33 · 67 · 100, 화면 점으로 되돌린다", () => {
    const a = QUESTION_BY_ID.get("soc-1")!, b = QUESTION_BY_ID.get("dist-1")!;
    expect([levelOf(a, "a", true), levelOf(a, "a", false), levelOf(a, "b", false), levelOf(a, "b", true)]).toEqual([3, 2, 1, 0]);
    expect([levelOf(b, "b", true), levelOf(b, "a", true)]).toEqual([3, 0]);
    for (const q of [a, b]) for (const l of [0, 1, 2, 3] as Level[]) { const p = pickOf(q, l); expect(levelOf(q, p.side, p.strong)).toBe(l); }
  });
  it("내 면 점수 = 5문항 평균, 하나라도 없으면 null", () => {
    const self = new Map(selfAll((_, f, k) => (f === "soc" ? ([3, 3, 2, 1, 0][k - 1] as Level) : 3)));
    expect(selfScores(self).soc).toBeCloseTo((100 + 100 + 67 + 33 + 0) / 5);
    self.delete("lead-2");
    expect(selfScores(self).lead).toBeNull();
  });
  it("옛 버전 답은 빠진다", () => {
    const self = new Map(selfAll(() => 3));
    self.set("soc-1", { questionId: "soc-1", version: 99, level: 0 });
    expect(selfScores(self).soc).toBeNull();
  });
  it("내 답 · 친구 답 판을 따로 본다(R8 23.6): 친구 문장만 바뀐 문항은 옛 내 답도 지금 답 · 옛 친구 답은 빠진다", () => {
    // R7 22.8-1 친구 문장 29개 = 내 문장 1판부터 그대로 · 친구 문장 2판. R6 15개 = 둘 다 2판. guard-5 = 나만(2판).
    // MAIN-02(MAIN-01 §12): 상상 73 · 74 · 75줄(imag-2 · 3 · 4)은 나 · 친구 문장 함께 새 판 — imag-2는 R7 친구 문장(2판)에서 3판으로.
    expect(QUESTIONS.filter(q => q.selfFrom === 1 && q.friendFrom === 2).map(q => q.id)).toHaveLength(28);
    expect(["imag-2", "imag-3", "imag-4"].map(id => { const q = QUESTION_BY_ID.get(id)!; return [q.version, q.selfFrom, q.friendFrom, q.self.situation, q.friend!.situation]; })).toEqual([
      [3, 3, 3, "구름이나 얼룩을 보면", "{이름:은는} 구름이나 얼룩을 보면"], [2, 2, 2, "새 카페에 가면", "{이름:은는} 새 카페에 가면"], [2, 2, 2, "새 물건이 생기면", "{이름:은는} 새 물건이 생기면"]]);
    expect([QUESTION_BY_ID.get("imag-1")!.version, QUESTION_BY_ID.get("imag-5")!.version]).toEqual([1, 1]);
    expect(QUESTIONS.filter(q => q.selfFrom === 2 && q.friendFrom === 2).map(q => q.id)).toHaveLength(15 + 2); // R6 15 + MAIN-02 imag-3 · 4
    expect(QUESTION_BY_ID.get("guard-5")).toMatchObject({ version: 2, selfFrom: 2, friendFrom: 1, friend: null });
    expect(QUESTIONS.every(q => q.version === Math.max(q.selfFrom, q.friendFrom))).toBe(true);
    expect([selfCurrent("soc-1", 1), selfCurrent("soc-1", 2), friendCurrent("soc-1", 1), friendCurrent("soc-1", 2)]).toEqual([true, true, false, true]);
    expect([selfCurrent("lead-2", 1), friendCurrent("lead-2", 1), selfCurrent("guard-5", 1), selfCurrent("soc-1", 3), selfCurrent("nope-1", 1)]).toEqual([false, false, false, false, false]);
    const self = new Map(selfAll(() => 3));
    self.set("soc-1", { questionId: "soc-1", version: 1, level: 3 });
    expect(selfScores(self).soc).toBe(100);
    expect(selfMainDone(self)).toBe(true);
    self.set("lead-2", { questionId: "lead-2", version: 1, level: 3 });
    expect(selfMainDone(self)).toBe(false);
    // 친구 답: soc-1 옛 판(1)은 일치 셈에서 빠지고 지금 판(2)만 센다.
    expect(personAgreement(self, session("x", [{ questionId: "soc-1", version: 1, level: 3 }]))).toBeNull();
    expect(personAgreement(self, session("x", [ans("soc-1", 3)]))?.n).toBe(1);
  });
});

describe("일치 · 사람 단위 합산", () => {
  it("같은 칸 100, 한 칸 67, 두 칸 33, 정반대 0", () => {
    expect([itemAgreement(3, 3), itemAgreement(3, 2), itemAgreement(3, 1), itemAgreement(3, 0)]).toEqual([100, 67, 33, 0]);
  });
  it("설계본 예: A 5문항 80 · B 2문항 60 → 71(답 개수대로면 74)", () => {
    // 80 = 평균(100,100,67,67,67)=80.2, 60 = 평균(67,..)이 안 되므로 레벨 조합으로 근사 대신 가중치 식을 직접 검증한다.
    const A = session("A", ["soc-1", "soc-2", "soc-3", "soc-4", "soc-5"].map((id, i) => ans(id, ([3, 3, 2, 2, 2] as Level[])[i])));
    const B = session("B", [ans("soc-1", 2), ans("soc-2", 2)]);
    const sa = (100 + 100 + 67 + 67 + 67) / 5, sb = 67;
    const expected = ((5 / 6) * sa + (2 / 3) * sb) / (5 / 6 + 2 / 3);
    expect(othersScores([A, B]).soc!.score).toBeCloseTo(expected);
    expect(Math.round(((5 / 6) * 80 + (2 / 3) * 60) / (5 / 6 + 2 / 3))).toBe(71);
    expect(Math.round((5 * 80 + 2 * 60) / 7)).toBe(74);
  });
  it("잘 모르겠어요 · 주인 기기는 어디에도 안 들어간다", () => {
    const o = othersScores([session("a", [ans("soc-1", 3), ans("soc-2", null)]), session("me", [ans("soc-1", 0)], 3, true)]);
    expect(o.soc).toMatchObject({ score: 100, answers: 1, people: 1 });
    expect(remainingToFull([session("a", [ans("soc-2", null)])])).toBe(85);
  });
  it("친구 일치율: 면별 평균 → 면끼리 평균, 전체는 n/(n+1) 가중", () => {
    const self = selfAll(() => 3);
    const f1 = session("f1", [ans("soc-1", 3), ans("soc-2", 0), ans("lead-1", 2)]); // soc (100+0)/2 = 50, lead 67 → 58.5
    expect(personAgreement(self, f1)).toEqual({ rate: (50 + 67) / 2, n: 3 });
    const f2 = session("f2", [ans("emp-1", 3)]);
    expect(overallAgreement(self, [f1, f2])).toBeCloseTo(((3 / 4) * 58.5 + (1 / 2) * 100) / (3 / 4 + 1 / 2));
    expect(overallAgreement(self, [session("x", [ans("emp-1", null)])])).toBeNull();
  });
});

describe("친구 묶음(MAIN-03 8) · 남은 개수 · 열림 단계", () => {
  const perFacet = (qs: readonly { facet: FacetId }[]) => { const m = new Map<FacetId, number>(); for (const q of qs) m.set(q.facet, (m.get(q.facet) ?? 0) + 1); return m; };
  it("첫 묶음 = 20문항, 필수 12면이 모두 한 번 이상(고르게 — 8면 두 번 · 4면 한 번), 면 안에서는 덜 답한 문항부터, 같은 영역이 연달아 안 나온다", () => {
    const counts = new Map([["soc-1", 3], ["soc-2", 0], ["soc-3", 1], ["soc-4", 0], ["soc-5", 2]]);
    for (const seed of ["s", "t", "u", "v", "w"]) {
      const r = pickRound({ asked: new Set(), counts, seed });
      expect(r).toHaveLength(FRIEND_ROUNDS[0]);
      const m = perFacet(r);
      expect([...m.keys()].sort()).toEqual([...CORE_FACETS].sort());
      expect([...m.values()].sort()).toEqual([1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2]);
      const soc = r.filter(q => q.facet === "soc").map(q => q.id);
      for (const id of soc) expect(["soc-2", "soc-4"]).toContain(id);
      const g = (id: string) => FACETS.find(f => f.id === QUESTION_BY_ID.get(id)!.facet)!.group;
      for (let i = 1; i < r.length; i++) expect(g(r[i].id)).not.toBe(g(r[i - 1].id));
    }
  });
  it("묶음 20 · 20 · 20(필수 60 — 면마다 5개) 다음 열린 유머 · 맞춤 25 한 묶음 → 85, 더 낼 게 없다", () => {
    const asked = new Set<string>(), sizes: number[] = [], next: number[] = [];
    for (let i = 0; i < 4; i++) {
      next.push(nextRoundSize(asked));
      const r = pickRound({ asked, counts: new Map(), seed: "s" });
      sizes.push(r.length);
      for (const q of r) asked.add(q.id);
      // 필수 면마다 받은 수가 고르다(20k/12의 내림 ~ 올림).
      if (i < 3) for (const n of perFacet(CORE_QUESTIONS.filter(q => asked.has(q.id))).values()) { expect(n).toBeGreaterThanOrEqual(Math.floor((20 * (i + 1)) / 12)); expect(n).toBeLessThanOrEqual(Math.ceil((20 * (i + 1)) / 12)); }
      if (i === 2) expect(CORE_QUESTIONS.every(q => asked.has(q.id))).toBe(true);
    }
    expect(sizes).toEqual([20, 20, 20, 25]);
    expect(next).toEqual([20, 20, 20, 25]);
    expect(asked.size).toBe(85);
    expect(canAskMore(asked)).toBe(false);
    expect(nextRoundSize(asked)).toBe(0);
    expect(pickRound({ asked, counts: new Map(), seed: "s" })).toEqual([]);
  });
  it("주인이 25를 안 했으면 필수 60(세 묶음)에서 끝 · 25는 다 했을 때만 열린다(일부만 답한 면은 닫힘)", () => {
    const asked = new Set<string>();
    for (let i = 0; i < 3; i++) for (const q of pickRound({ asked, counts: new Map(), seed: "c", facets: CORE_FACETS })) asked.add(q.id);
    expect(asked.size).toBe(60);
    expect(canAskMore(asked, CORE_FACETS)).toBe(false);
    expect(nextRoundSize(asked, CORE_FACETS)).toBe(0);
    expect(pickRound({ asked, counts: new Map(), seed: "c", facets: CORE_FACETS })).toEqual([]);
    const core = selfAll(() => 2), coreOnly = new Map([...core].filter(([id]) => CORE_FACETS.includes(QUESTION_BY_ID.get(id)!.facet)));
    expect(friendFacets(core)).toEqual([...CORE_FACETS, ...EXTRA_FACETS]);
    expect(friendFacets(coreOnly)).toEqual(CORE_FACETS);
    const partial = new Map([...coreOnly, ...questionsOf("tease").map(q => [q.id, ans(q.id, 2)] as const)]);
    expect(friendFacets(partial)).toEqual(CORE_FACETS);
  });
  it("묶음 번호 · 끝 개수 · 너무 빠른 묶음(문항당 평균 0.5초 미만 — 20개 10초 · 25개 12.5초)", () => {
    expect([0, 1, 20, 21, 40, 41, 60, 61, 85, 90].map(roundsFor)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4, 4]);
    expect([0, 1, 2, 3, 4, 5].map(roundEnd)).toEqual([0, 20, 40, 60, 85, 85]);
    const at = (n: number, last: number) => Array.from({ length: n }, (_, i) => Math.round(((i + 1) / n) * last));
    expect(roundTooFast(at(20, 9_999), 0)).toBe(true);
    expect(roundTooFast(at(20, 10_000), 0)).toBe(false);
    expect(roundTooFast(at(25, 12_499), 0)).toBe(true);
    expect(roundTooFast(at(25, 12_500), 0)).toBe(false);
    // 묶음을 낸 때(from)부터 센다: 앞에서 오래 머물다 마지막에 몰아서 눌러도 평균이 0.5초 넘으면 무효가 아니다.
    expect(roundTooFast([...Array(19).fill(30_000), 30_100], 0)).toBe(false);
    expect(roundTooFast(at(20, 9_000).map(t => t + 50_000), 50_000)).toBe(true);
    expect(roundTooFast([], 0)).toBe(false);
  });
  it("내 85문항 순서: 다섯 바퀴 · 영역 연속 없음 · 같은 시드 같은 순서", () => {
    const o = selfOrder("u1");
    expect(o).toHaveLength(85);
    expect(new Set(o.map(q => q.id)).size).toBe(85);
    expect(selfOrder("u1").map(q => q.id)).toEqual(o.map(q => q.id));
    const g = (i: number) => FACETS.find(f => f.id === o[i].facet)!.group;
    for (let i = 1; i < o.length; i++) expect(g(i)).not.toBe(g(i - 1));
    expect(hiddenOrder("u1")).toHaveLength(15);
    expect(new Set(QUESTIONS.slice(0, 20).map(q => optionOrder("u1", q.id)[0])).size).toBe(2);
  });
  it("열림(MAIN-03 9): 20 단어 · 60 영역(면 2개 합 6개) · 전체(열린 면 각 5개 — 85, 25를 안 한 주인은 60) · 친밀도 묶음 3명", () => {
    const one = (id: string, n: number, c: Closeness = 2) => Array.from({ length: n }, (_, i) => session(`${id}${i}`, [ans(id, 2)], c));
    expect(openState(one("soc-1", 19)).words).toBe(false);
    expect(openState(one("soc-1", 20)).words).toBe(true);
    const s59 = [...one("soc-1", 3), ...one("lead-1", 3), ...one("emp-1", 53)], s60 = [...s59, ...one("emp-2", 1)];
    expect(openState(s59).domains).toEqual([]);
    expect(openState(s60).domains).toEqual(["에너지", "관계"]);
    expect(openState(s60).full).toBe(false);
    // 가까운 관계는 60에서 열리지 않는다(전체와 함께, 감사 R9).
    const attach = [...one("check-1", 3), ...one("dist-1", 3), ...one("emp-1", 54)];
    expect(openState(attach).domains).toEqual(["관계"]);
    expect(openState([]).fullAt).toBe(85);
    expect(openState([], CORE_FACETS).fullAt).toBe(60);
    const core60 = [session("all", CORE_QUESTIONS.map(q => ans(q.id, 2)))];
    expect(openState(core60, CORE_FACETS)).toMatchObject({ answers: 60, remaining: 0, full: true });
    expect(openState(core60)).toMatchObject({ remaining: 25, full: false });
    expect(openState(one("soc-1", 2, 1)).closenessGroups).toEqual([]);
    expect(openState(one("soc-1", 3, 1)).closenessGroups).toEqual([1]);
  });
});

describe("단계 · 지도 · 이름 · MBTI · 단어", () => {
  it("단계 이름 번호", () => {
    expect([0, 19, 20, 39, 40, 59, 60, 84, 85].map(friendStage)).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4]);
    expect([0, 19, 20, 21, 40, 41, 59, 60, 79, 80, 100].map(band)).toEqual([0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
  });
  it("구간 함수 하나(REDESIGN-03 v4 1장): 기운 쪽 % 50~59 균형 · 60~79 조금 · 80~100 뚜렷, 0~100 거울", () => {
    const at = (v: number) => { const l = leanOf(v); return `${l.high ? "H" : "L"}${l.pct}:${l.band}`; };
    expect([40, 41, 59, 60, 20, 21, 79, 80].map(at)).toEqual(["L60:slight", "L59:balance", "H59:balance", "H60:slight", "L80:clear", "L79:slight", "H79:slight", "H80:clear"]);
    expect([40, 41, 59, 60, 20, 21, 79, 80].map(poleOf)).toEqual(["L", "M", "M", "H", "L", "L", "H", "H"]);
    const mirrorPole = { H: "L", L: "H", M: "M" } as const;
    for (let v = 0; v <= 100; v++) {
      const a = leanOf(v), b = leanOf(100 - v);
      // 거울: 기운 쪽 % · 구간이 같고 쪽만 반대(50은 둘 다 50% 균형).
      expect(a.pct).toBe(b.pct); expect(a.band).toBe(b.band);
      if (v !== 50) expect(a.high).toBe(!b.high);
      expect(poleOf(100 - v)).toBe(mirrorPole[poleOf(v)]);
      expect(band(100 - v)).toBe(4 - band(v));
    }
  });
  it("지도 4유형(2.2 v4): 60 이상 H · 40 이하 L · 하나가 41~59면 H가 아닌 것으로 세고 alt = 그 띠에 닿은 다른 칸(R7 22.1 「사이」) · 둘 다면 균형(type null) · 유머 대표", () => {
    expect(attachment(30, 30)).toEqual({ type: "secure", near: false });
    expect(attachment(70, 30).type).toBe("anxious");
    expect(attachment(30, 70).type).toBe("avoidant");
    expect(attachment(70, 55)).toEqual({ type: "anxious", near: true, alt: "fearful" });
    expect(attachment(33, 47)).toEqual({ type: "secure", near: true, alt: "avoidant" });
    expect(attachment(33, 40)).toEqual({ type: "secure", near: false }); // v4: 거리 40은 L
    expect(attachment(33, 41)).toEqual({ type: "secure", near: true, alt: "avoidant" });
    expect(attachment(50, 25)).toEqual({ type: "secure", near: true, alt: "anxious" });
    expect(attachment(60, 40)).toEqual({ type: "anxious", near: false });
    expect(attachment(59, 41)).toEqual({ type: null, near: false });
    expect(attachment(55, 45)).toEqual({ type: null, near: false });
    expect(attachment(70, 70).type).toBe("fearful");
    expect([focusType(70, 30), focusType(30, 70), focusType(70, 70), focusType(30, 30)].map(x => x.type)).toEqual(["attack", "defend", "allround", "easy"]);
    expect(focusType(53, 80)).toEqual({ type: "defend", near: true, alt: "allround" });
    expect(focusType(75, 50)).toEqual({ type: "attack", near: true, alt: "allround" });
    expect(humorStyle({ mood: 40, cope: 60, tease: 20, selfdp: 75 })).toBe("selfdp");
  });
  it("이름: 맨 끝 면 명사 + 두 번째 면 놀리는 구절, 구절 선택은 사람마다 고정, 균형가", () => {
    const base: Partial<Record<FacetId, number>> = Object.fromEntries(BASE_FACETS.map(f => [f, 50]));
    const n = nameOf({ ...base, imag: 92, inq: 10 }, "minji")!;
    expect(n.noun).toEqual({ facet: "imag", side: "high" });
    expect(n.phrase).toMatchObject({ facet: "inq", side: "low" });
    expect(n.text).toMatch(/ 몽상가$/);
    expect(NAME_DICT.inq!.low.phrases).toContain(n.text.replace(/ 몽상가$/, ""));
    expect(nameOf({ ...base, imag: 92, inq: 10 }, "minji")!.text).toBe(n.text);
    expect(nameOf({ ...base, soc: 64, plan: 36 }, "x")!.text).toBe("어느 자리에도 잘 섞이는 균형가");
    expect(nameOf({ soc: 90 }, "x")).toBeNull();
    // 사람마다 ①·② 둘 다 나온다
    expect(new Set(Array.from({ length: 30 }, (_, i) => nameOf({ ...base, imag: 92, inq: 10 }, `p${i}`)!.phrase!.pick)).size).toBe(2);
  });
  it("이름 조합 720개, 모두 다름", () => {
    const all = new Set<string>();
    for (const nf of BASE_FACETS) for (const ns of ["high", "low"] as const) for (const pf of BASE_FACETS) {
      if (pf === nf) continue;
      for (const ps of ["high", "low"] as const) for (const ph of NAME_DICT[pf]![ps].phrases) all.add(`${ph} ${NAME_DICT[nf]![ns].noun}`);
    }
    expect(all.size).toBe(720);
  });
  it("어색한 3쌍(R4 답 1)은 같은 면 · 같은 쪽의 다른 구절로: 어떤 사람에게도 나오지 않는다", () => {
    const banned = new Set(["내일의 나를 믿는 믿음꾼", "계획표는 사흘 가는 완주자", "남 얘기에 같이 우는 포커페이스"]);
    const got = new Map<string, Set<string>>();
    for (const nf of BASE_FACETS) for (const ns of ["high", "low"] as const) for (const pf of BASE_FACETS) {
      if (pf === nf) continue;
      for (const ps of ["high", "low"] as const) for (let i = 0; i < 24; i++) {
        const scores: Partial<Record<FacetId, number>> = { ...Object.fromEntries(BASE_FACETS.map(f => [f, 50])), [nf]: ns === "high" ? 95 : 5, [pf]: ps === "high" ? 80 : 20 };
        const n = nameOf(scores, `s${i}`)!;
        expect(banned.has(n.text)).toBe(false);
        const k = `${pf}.${ps}>${nf}.${ns}`; got.set(k, (got.get(k) ?? new Set()).add(n.text));
      }
    }
    expect(got.get("drive.low>trust.high")).toEqual(new Set(["마감 전날 각성하는 믿음꾼"]));
    expect(got.get("plan.low>drive.high")).toEqual(new Set(["가서 정하는 완주자"]));
    expect(got.get("emp.high>emo.low")).toEqual(new Set(["괜찮냐부터 묻는 포커페이스"]));
    // 그 밖의 조합은 ① · ② 둘 다 그대로 나온다(717쌍 × 2 = 1,434 중 위 3쌍만 하나로).
    expect([...got.values()].reduce((n, x) => n + x.size, 0)).toBe(720 - NAME_AVOID.length);
  });
  it("R7 22.2a 동점 가르기: 같은 거리면 표 순서가 아니라 사람 씨앗으로 — 같은 사람은 늘 같은 이름, 사람마다 어느 면이든 명사가 된다", () => {
    const base: Partial<Record<FacetId, number>> = Object.fromEntries(BASE_FACETS.map(f => [f, 50]));
    // 사교 · 걱정이 똑같이 멀다(예전에는 표 앞 면인 사교가 늘 명사였다).
    const tied = { ...base, soc: 90, worry: 10, plan: 70 };
    const nouns = new Set(Array.from({ length: 40 }, (_, i) => nameOf(tied, `t${i}`)!.noun!.facet));
    expect(nouns).toEqual(new Set(["soc", "worry"]));
    for (let i = 0; i < 40; i++) expect(nameOf(tied, `t${i}`)).toEqual(nameOf(tied, `t${i}`));
    // 두 번째 자리 동점도 씨앗으로(구절 면이 사람마다 갈린다).
    const second = { ...base, imag: 95, lead: 75, emo: 25 };
    expect(new Set(Array.from({ length: 40 }, (_, i) => nameOf(second, `u${i}`)!.phrase!.facet))).toEqual(new Set(["lead", "emo"]));
    // 소수 오차 동점: 73.4(367/5)와 26.6(133/5)은 50에서 같은 거리 — 예전에는 늘 높은 쪽이 이겼다.
    const mirror = { ...base, drive: 367 / 5, inq: 133 / 5 };
    expect(Math.abs(367 / 5 - 50)).not.toBe(Math.abs(133 / 5 - 50));
    expect(new Set(Array.from({ length: 40 }, (_, i) => nameOf(mirror, `m${i}`)!.noun!.facet))).toEqual(new Set(["drive", "inq"]));
    // 동점이 아니면 씨앗과 상관없이 거리 순서 그대로.
    for (let i = 0; i < 20; i++) expect(nameOf({ ...base, imag: 92, inq: 10 }, `v${i}`)!.noun).toEqual({ facet: "imag", side: "high" });
  });
  it("MBTI 글자(3D): 설계본 예 — 내 답 INFJ · 친구 ISFJ", () => {
    expect(mbtiFromFacets({ soc: 41, imag: 92, emp: 80, plan: 58 })).toBe("INFJ");
    expect(mbtiFromFacets({ soc: 30, imag: 35, emp: 78, plan: 70 })).toBe("ISFJ");
  });
  it("단어: 40개 · 정확히 3개 · 순서는 사람마다 · 빈도(주인 기기 제외)", () => {
    expect(WORDS).toHaveLength(40);
    expect(new Set(WORDS).size).toBe(40);
    expect(validWords([0, 1, 2])).toBe(true);
    expect(validWords([0, 0, 2])).toBe(false);
    expect(validWords([0, 1])).toBe(false);
    expect(validWords([0, 1, 40])).toBe(false);
    expect(wordOrder("a")).not.toEqual(wordOrder("b"));
    expect(wordFrequency([{ words: [1, 2, 3] }, { words: [2, 3, 4] }, { words: [2, 9, 9], ownerDevice: true }])).toEqual([
      { word: 2, count: 2 }, { word: 3, count: 2 }, { word: 1, count: 1 }, { word: 4, count: 1 },
    ]);
  });
  it("측정 스냅샷 계약", () => {
    const snap = buildSnapshot({
      userId: "u", attempt: 2, measuredAt: "2026-11-30T00:00:00Z", self: selfAll(() => 2), sessions: [session("a", [ans("soc-1", 3)], 3)],
      selfWords: [1, 2, 3], friendWords: [{ words: [4, 5, 6] }], mbti: "INFP",
    });
    expect(Object.keys(snap.self)).toHaveLength(20);
    expect(snap).toMatchObject({ schema: 2, attempt: 2, people: 1, peopleByCloseness: { 1: 0, 2: 0, 3: 1 }, others: { soc: 100 }, mbti: "INFP", spread: { soc: 0 }, split: { soc: false } });
    expect(snap.answersByFacet.soc).toBe(1);
    expect(Object.keys(snap.itemVersions)).toHaveLength(100);
    expect(Object.keys(snap).sort()).toEqual(["answersByFacet", "attempt", "friendWords", "itemVersions", "mbti", "measuredAt", "others", "people", "peopleByCloseness", "schema", "self", "selfWords", "split", "spread", "userId"]);
  });
  it("스냅샷 2(유료 연결부 1번 변경): 면마다 친구 점수 폭 · 「친구들 사이에서도 갈림」(결정 37) — 1은 그대로 읽힌다", () => {
    const three = (id: string, l: Level) => session(id, questionsOf("soc").slice(0, 3).map(q => ans(q.id, l)));
    const two = (id: string, l: Level) => session(id, questionsOf("soc").slice(0, 2).map(q => ans(q.id, l)));
    const mk = (sessions: FriendSession[]) => buildSnapshot({ userId: "u", attempt: 1, measuredAt: "2026-11-30T00:00:00Z", self: selfAll(() => 2), sessions, selfWords: [1, 2, 3], friendWords: [], mbti: null });
    // 3문항 이상 답한 친구 2명이 0 · 100 → 갈림. 2문항씩이면 폭은 커도 갈림 아님.
    expect(mk([three("a", 0), three("b", 3)])).toMatchObject({ spread: { soc: 100 }, split: { soc: true } });
    expect(mk([two("a", 0), two("b", 3)])).toMatchObject({ spread: { soc: 100 }, split: { soc: false } });
    expect(mk([three("a", 2), three("b", 3)]).split.soc).toBe(true);
    expect(friendsSplitAmong([three("a", 2), three("b", 2)], "soc")).toBe(false);
    const v2 = mk([three("a", 0), three("b", 3)]);
    expect(readSnapshot(JSON.parse(JSON.stringify(v2)))).toMatchObject({ schema: 2, spread: { soc: 100 }, split: { soc: true } });
    const rest: Record<string, unknown> = { ...v2, schema: 1 };
    delete rest.spread; delete rest.split;
    const v1 = readSnapshot(rest);
    expect(v1).toMatchObject({ schema: 1, spread: null, split: null, attempt: 1, userId: "u" });
    expect(v1!.self.soc).toBe(67);
    expect(readSnapshot({ schema: 3 })).toBeNull();
    expect(readSnapshot(null)).toBeNull();
  });
});

// ── 시뮬레이션 5종 ───────────────────────────────────────
type Persona = Partial<Record<FacetId, number>>; // 면별 "참" 점수(0~100)
const personaLevel = (p: Persona, facet: FacetId, r: () => number): Level => {
  const t = (p[facet] ?? 50) / 100 * 3 + (r() - 0.5) * 1.2;
  return Math.max(0, Math.min(3, Math.round(t))) as Level;
};
/** 친구 한 명이 rounds번 답한다(그때그때 주인에게 모인 수를 보고 배정). skipRate = 잘 모르겠어요 비율. */
function friendRuns(n: number, rounds: number, truth: Persona, seed: string, closeness: Closeness = 2, skipRate = 0, prior: FriendSession[] = []): FriendSession[] {
  const out: FriendSession[] = [...prior];
  for (let i = 0; i < n; i++) {
    const r = seededRandom(hash32(`${seed}:${i}`)), id = `${seed}-${i}`, asked = new Set<string>(), answers: Answer[] = [];
    for (let k = 0; k < rounds; k++) {
      const counts = answerCounts([...out, session(id, answers)]);
      for (const q of pickRound({ asked, counts, seed: id })) { asked.add(q.id); answers.push(ans(q.id, r() < skipRate ? null : personaLevel(truth, q.facet, r))); }
    }
    out.push(session(id, answers, closeness));
  }
  return out;
}
const truth: Persona = { soc: 85, lead: 70, emp: 30, trust: 60, plan: 15, drive: 40, imag: 90, inq: 10, emo: 75, worry: 35, check: 55, dist: 45, mood: 80, cope: 60, tease: 30, selfdp: 70, adapt: 65 };
const selfFrom = (p: Persona, seed: string) => { const r = seededRandom(hash32(seed)); return selfAll((_, f) => personaLevel(p, f, r)); };

describe("시뮬레이션 5종", () => {
  const self = selfFrom(truth, "self");
  it("① 1명이 85개(네 묶음): 비교 분석이 열리고, 남이 본 점수가 참값 쪽 5구간 ±1 안", () => {
    const s = friendRuns(1, 4, truth, "one");
    expect(s[0].answers).toHaveLength(85);
    const st = openState(s);
    expect(st).toMatchObject({ answers: 85, remaining: 0, full: true, words: true });
    const o = othersScores(s);
    for (const f of MAIN_FACETS) expect(Math.abs(band(o[f]!.score) - band(truth[f]!))).toBeLessThanOrEqual(1);
    expect(overallAgreement(self, s)!).toBeGreaterThan(60);
  });
  it("② 9명이 첫 묶음씩(180개): 덜 답한 문항부터 배정돼 필수 60문항이 고르게 채워진다(25를 안 한 주인이면 전체 열림)", () => {
    const s = friendRuns(9, 1, truth, "nine");
    const st = openState(s);
    expect(st.answers).toBe(180);
    expect(st.full).toBe(false);
    expect(openState(s, CORE_FACETS).full).toBe(true);
    const counts = [...answerCounts(s).values()];
    expect(counts.length).toBe(60);
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
    expect(othersScores(s).soc!.people).toBe(9);
  });
  it("③ 아는 사이만 3명: 친밀도 묶음 1만 열리고 「가까울수록」은 닫힘", () => {
    const s = friendRuns(3, 1, truth, "acq", 1);
    const st = openState(s);
    expect(st.closenessGroups).toEqual([1]);
    expect(st.closer).toBe(false);
    expect(st.answers).toBe(60);
    expect(st.domains.length).toBeGreaterThan(0);
  });
  it("④ 잘 모르겠어요 많음(40%): 점수에 안 들어가고, 넘긴 문항은 0개로 남아 다음 친구에게 다시 간다", () => {
    const first = friendRuns(1, 1, truth, "skip", 2, 0.4);
    const skipped = first[0].answers.filter(a => a.level === null).map(a => a.questionId);
    expect(skipped.length).toBeGreaterThan(0);
    expect(openState(first).answers).toBe(20 - skipped.length);
    const next = pickRound({ asked: new Set(), counts: answerCounts(first), seed: "next" });
    const answered = first[0].answers.filter(a => a.level !== null).map(a => a.questionId);
    for (const id of skipped) expect(answerCounts(first).get(id)).toBeUndefined();
    for (const id of answered) expect(next.map(q => q.id)).not.toContain(id);
    expect(remainingToFull(first)).toBe(85 - (20 - skipped.length));
  });
  it("⑤ 다시 하기 뒤 재계산: 내 답만 바꾸면 일치율 · 이름이 바로 바뀌고 친구 점수는 그대로", () => {
    const s = friendRuns(3, 2, truth, "redo");
    const before = overallAgreement(self, s)!, othersBefore = othersScores(s);
    const flipped: Persona = Object.fromEntries(Object.entries(truth).map(([f, v]) => [f, 100 - v!]));
    const self2 = selfFrom(flipped, "self2");
    const after = overallAgreement(self2, s)!;
    expect(after).toBeLessThan(before - 20);
    expect(othersScores(s)).toEqual(othersBefore);
    expect(nameOf(selfScores(self2), "u")!.text).not.toBe(nameOf(selfScores(self), "u")!.text);
  });
});
