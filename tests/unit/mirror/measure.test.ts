import { describe, expect, it } from "vitest";
import { NAME_AVOID, NAME_DICT, WORDS, WORDS_ADDED, WORD_LIST, WORD_TEST, wordsOfTest } from "../../../src/data/mirror/names";
import {
  BASE_FACETS, FACETS, FACET_BY_ID, FACET_TEST, FRIEND_TEST_IDS, HIDDEN_FACETS, HIDDEN_QUESTIONS, MAIN_FACETS, MAIN_QUESTIONS, QUESTIONS, QUESTION_BY_ID, TESTS, TEST_IDS,
  firstRoundSize, friendCurrent, isTestId, questionsOf, selfCurrent, testOf, testQuestions, type FacetId, type Question, type TestId,
} from "../../../src/data/mirror/questions";
import { seededRandom, hash32 } from "../../../src/lib/mirror/hash";
import * as measure from "../../../src/lib/mirror/measure";
import {
  attachment, buildSnapshot, canAskMore, friendsSplitAmong, readSnapshot, focusType, humorStyle, itemAgreement, levelOf, mbtiFromFacets, nameOf, openState, optionOrder,
  othersScores, overallAgreement, personAgreement, pickOf, pickRound, remainingToFull, selfScores, answerCounts, selfTestAnswered,
  facetQuestions, facetSize, friendFacets, friendRounds, mergeDone, nextRoundFacets, nextRoundSize, ownerTests, selfAnswerLocked, testDone, testRounds, testsDone, testWords, withTestWords, MAX_ROUNDS,
  validWords, wordFrequency, wordOrder, band, leanOf, poleOf,
  type Answer, type AttemptRow, type Closeness, type FriendSession, type Level, type SelfAnswers,
} from "../../../src/lib/mirror/measure";

const ans = (id: string, level: Level | null): Answer => ({ questionId: id, version: QUESTION_BY_ID.get(id)!.version, level });
const selfAll = (fn: (id: string, facet: FacetId, k: number) => Level): SelfAnswers =>
  new Map(QUESTIONS.map(q => [q.id, ans(q.id, fn(q.id, q.facet, Number(q.id.split("-")[1])))]));
const session = (id: string, answers: Answer[], closeness: Closeness = 2, ownerDevice = false): FriendSession => ({ id, closeness, answers, ownerDevice });
/** 성향들의 문항 id(성향마다 앞 k개). */
const idsOf = (fs: readonly FacetId[], k = 8): string[] => fs.flatMap(f => questionsOf(f).slice(0, k).map(q => q.id));
const facetsIn = (r: readonly Question[]): FacetId[] => [...new Set(r.map(q => q.facet))];

describe("문항 데이터", () => {
  it("23면 · 154문항(MEASURE-01 1): 면 문항 수 = 그 테스트 per(① · ② 8 · ③ · ④ 5) · 친구 18면 129 · 나만 아는 5면 25", () => {
    expect(FACETS).toHaveLength(23);
    expect(QUESTIONS).toHaveLength(154);
    for (const f of FACETS) {
      expect(questionsOf(f.id), f.id).toHaveLength(testOf(FACET_TEST[f.id]).per);
      expect(facetSize(f.id)).toBe(questionsOf(f.id).length);
      expect(questionsOf(f.id).map(q => q.id)).toEqual(questionsOf(f.id).map((_, i) => `${f.id}-${i + 1}`));
    }
    expect([FACETS.filter(f => questionsOf(f.id).length === 8).length, FACETS.filter(f => questionsOf(f.id).length === 5).length]).toEqual([13, 10]);
    expect([MAIN_FACETS.length, HIDDEN_FACETS.length]).toEqual([18, 5]);
    expect(QUESTIONS.filter(q => q.friend)).toHaveLength(129);
    expect(MAIN_QUESTIONS).toHaveLength(129);
    expect(HIDDEN_QUESTIONS).toHaveLength(25);
    expect(QUESTIONS.map(q => q.no)).toEqual(QUESTIONS.map((_, i) => i + 1));
    expect(new Set(QUESTIONS.map(q => q.id)).size).toBe(154);
  });
  it("v1 60문항 문장 유지(1번 · 60번), 앞 100개 중 거리 면만 b가 100%, 61 · 100 그대로 · 새 54문항(101~154)은 끝에만(MEASURE-01 1)", () => {
    expect(QUESTIONS[0].self).toEqual({ situation: "주말에 약속이 하나도 없으면", a: "누구 만날 사람 없나 찾아본다", b: "혼자 쉴 수 있어서 반갑다" });
    expect(QUESTIONS.slice(0, 100).filter(q => q.key === "b").map(q => q.facet)).toEqual(Array(5).fill("dist"));
    expect(QUESTIONS[60]).toMatchObject({ id: "mood-1", self: { situation: "모임이 조용해지면" } });
    expect(QUESTIONS[99]).toMatchObject({ id: "sense-5", friend: null });
    expect(QUESTIONS[100]).toMatchObject({ no: 101, id: "emo-6" });
    expect(QUESTIONS[153]).toMatchObject({ no: 154, id: "gaze-5", friend: null });
    // 새 54 = ① · ② 기존 12면에 3문항씩(36) + 갈등 8 + 기준 5 + 시선 5. 모두 1판.
    const added: Record<string, number> = {};
    for (const q of QUESTIONS.slice(100)) added[q.facet] = (added[q.facet] ?? 0) + 1;
    expect(added).toEqual({ emo: 3, worry: 3, emp: 3, trust: 3, check: 3, dist: 3, clash: 8, soc: 3, lead: 3, plan: 3, drive: 3, imag: 3, inq: 3, strict: 5, gaze: 5 });
    // 새 54는 1판으로 시작 — MAIN-05 [6]에서 보기 말을 고친 trust-6 · clash-3 · clash-7만 2판(아래 「판을 따로 본다」).
    const main05 = ["trust-6", "clash-3", "clash-7"];
    expect(QUESTIONS.slice(100).filter(q => !main05.includes(q.id)).every(q => q.version === 1 && q.selfFrom === 1 && q.friendFrom === 1)).toBe(true);
    // 기존 면에 붙은 3문항도 방향 키 a · b가 섞인다.
    for (const f of [...testOf(1).facets, ...testOf(2).facets].filter(f => f !== "clash")) expect(new Set(questionsOf(f).slice(5).map(q => q.key)).size, f).toBe(2);
  });
  it("친구용 문장에 1인칭(나 · 내)이 남지 않는다", () => {
    for (const q of QUESTIONS) if (q.friend) for (const t of Object.values(q.friend)) expect(t.replace(/"[^"]*"/g, ""), q.id).not.toMatch(/(^|\s)(나를|내가|내 |나에게)|^나는/);
  });
});

describe("테스트 넷(MEASURE-01 1)", () => {
  it("표: ① 회피형 7성향 × 8 = 56 · ② 리더형 6 × 8 = 48 · ③ 유머 5 × 5 = 25 · ④ 나만 아는 나 5 × 5 = 25, 친구는 ① · ② · ③만 · 첫 묶음 32 · 24 · 25", () => {
    expect(TESTS.map(t => [t.id, t.key, t.title, t.facets, t.per, t.friends, t.rounds])).toEqual([
      [1, "attach", "나 회피형이야?", ["emo", "worry", "emp", "trust", "check", "dist", "clash"], 8, true, [4, 3]],
      [2, "lead", "나 리더형이야?", ["soc", "lead", "plan", "drive", "imag", "inq"], 8, true, [3, 3]],
      [3, "humor", "내 유머 방식은?", ["mood", "cope", "tease", "selfdp", "adapt"], 5, true, [5]],
      [4, "hidden", "나만 아는 나", ["gain", "guard", "sense", "strict", "gaze"], 5, false, []],
    ]);
    for (const t of TESTS) for (const f of t.facets) expect(questionsOf(f), f).toHaveLength(t.per);
    expect(TESTS.map(t => t.facets.map(f => questionsOf(f).length))).toEqual([[8, 8, 8, 8, 8, 8, 8], [8, 8, 8, 8, 8, 8], [5, 5, 5, 5, 5], [5, 5, 5, 5, 5]]);
    expect(TEST_IDS.map(t => testQuestions(t).length)).toEqual([56, 48, 25, 25]);
    expect(TEST_IDS).toEqual([1, 2, 3, 4]);
    expect(FRIEND_TEST_IDS).toEqual([1, 2, 3]);
    expect(TESTS.map(t => t.friends)).toEqual([true, true, true, false]);
    // 친구가 답하는 테스트 = 문항마다 친구용 문장이 있다(④는 하나도 없다).
    for (const t of TESTS) expect(testQuestions(t.id).every(q => (q.friend !== null) === t.friends), `${t.id}`).toBe(true);
    expect(TEST_IDS.map(firstRoundSize)).toEqual([32, 24, 25, 0]);
    // 묶음 성향 수 합 = 그 테스트 성향 수(④는 묶음 없음) · 한 친구 최대 5묶음.
    expect(TESTS.map(t => t.rounds.reduce((s, k) => s + k, 0))).toEqual([7, 6, 5, 0]);
    expect(MAX_ROUNDS).toBe(5);
    expect([0, 1, 2, 3, 4, 5, "1", null].map(isTestId)).toEqual([false, true, true, true, true, false, false, false]);
  });
  it("성향은 정확히 한 테스트에: 23성향 · 154문항이 넷에 빠짐없이 겹치지 않게 · 친구 18성향 = ① ② ③ · 나만 아는 5성향 = ④", () => {
    const all = TESTS.flatMap(t => t.facets);
    expect(all).toHaveLength(23);
    expect([...all].sort()).toEqual(FACETS.map(f => f.id).sort());
    for (const f of FACETS) expect(TESTS.filter(t => t.facets.includes(f.id)).map(t => t.id), f.id).toEqual([FACET_TEST[f.id]]);
    expect(TEST_IDS.reduce((n, t) => n + testQuestions(t).length, 0)).toBe(154);
    expect(new Set(TEST_IDS.flatMap(t => testQuestions(t).map(q => q.id))).size).toBe(154);
    expect([...MAIN_FACETS].sort()).toEqual(FRIEND_TEST_IDS.flatMap(t => testOf(t).facets).sort());
    expect(HIDDEN_FACETS).toEqual(testOf(4).facets);
    expect(MAIN_QUESTIONS.map(q => q.id).sort()).toEqual(FRIEND_TEST_IDS.flatMap(t => testQuestions(t).map(q => q.id)).sort());
  });
  it("새 성향 셋: 갈등(관계 · 친구 O) · 기준 · 시선(나만 아는 나) 양 끝 이름, 문항마다 방향 키 a · b가 섞인다", () => {
    expect((["clash", "strict", "gaze"] as const).map(id => FACET_BY_ID.get(id))).toEqual([
      { id: "clash", group: "관계", name: "갈등", low: "부딪힘을 피함", high: "바로 꺼내 풀기", friend: true },
      { id: "strict", group: "나만 아는 나", name: "기준", low: "나에게 너그러움", high: "나에게 엄격함", friend: false },
      { id: "gaze", group: "나만 아는 나", name: "시선", low: "남의 시선에 무던함", high: "남의 평가가 오래 남음", friend: false },
    ]);
    expect([FACET_TEST.clash, FACET_TEST.strict, FACET_TEST.gaze]).toEqual([1, 4, 4]);
    const keys = (f: FacetId) => questionsOf(f).map(q => q.key).join("");
    expect([keys("clash"), keys("strict"), keys("gaze")]).toEqual(["abababab", "ababa", "ababa"]);
    expect(questionsOf("clash").every(q => q.friend !== null)).toBe(true);
    expect([...questionsOf("strict"), ...questionsOf("gaze")].every(q => q.friend === null)).toBe(true);
  });
});

describe("4단계 채점", () => {
  it("방향 키에 맞춰 0 · 33 · 67 · 100, 화면 점으로 되돌린다", () => {
    const a = QUESTION_BY_ID.get("soc-1")!, b = QUESTION_BY_ID.get("dist-1")!;
    expect([levelOf(a, "a", true), levelOf(a, "a", false), levelOf(a, "b", false), levelOf(a, "b", true)]).toEqual([3, 2, 1, 0]);
    expect([levelOf(b, "b", true), levelOf(b, "a", true)]).toEqual([3, 0]);
    for (const q of [a, b]) for (const l of [0, 1, 2, 3] as Level[]) { const p = pickOf(q, l); expect(levelOf(q, p.side, p.strong)).toBe(l); }
  });
  it("내 면 점수 = 그 면 문항 전부 평균(① · ② 8 · ③ · ④ 5 — MEASURE-01 1), 하나라도 없으면 null", () => {
    const soc: Level[] = [3, 3, 2, 1, 0, 3, 1, 2], mood: Level[] = [3, 3, 2, 1, 0];
    const self = new Map(selfAll((_, f, k) => (f === "soc" ? soc[k - 1] : f === "mood" ? mood[k - 1] : 3)));
    expect(selfScores(self).soc).toBeCloseTo((100 + 100 + 67 + 33 + 0 + 100 + 33 + 67) / 8);
    expect(selfScores(self).mood).toBeCloseTo((100 + 100 + 67 + 33 + 0) / 5);
    self.delete("lead-2");
    expect(selfScores(self).lead).toBeNull();
    // 새로 붙은 문항(soc-8)이 빠져도 null
    self.delete("soc-8");
    expect(selfScores(self).soc).toBeNull();
  });
  it("옛 버전 답은 빠진다", () => {
    const self = new Map(selfAll(() => 3));
    self.set("soc-1", { questionId: "soc-1", version: 99, level: 0 });
    expect(selfScores(self).soc).toBeNull();
  });
  it("MAIN-05 [6] 보기 말 고침: 121 clash-3 나 B · 125 clash-7 나 · 친구 B · 110 trust-6 친구 A — 바뀐 쪽만 2판(방향 키 그대로) · 옛 답은 바뀐 쪽만 빠진다", () => {
    const row = (no: number) => QUESTIONS[no - 1];
    expect([row(110).id, row(121).id, row(125).id]).toEqual(["trust-6", "clash-3", "clash-7"]);
    expect(row(121)).toMatchObject({ key: "a", version: 2, selfFrom: 2, friendFrom: 1, self: { situation: "식당에서 주문과 다른 메뉴가 나오면", b: "그냥 먹는다" }, friend: { b: "\"그냥 먹자\" 한다" } });
    expect(row(125)).toMatchObject({ key: "a", version: 2, selfFrom: 2, friendFrom: 2, self: { situation: "줄을 서 있는데 누가 새치기하면", b: "그냥 넘어간다" }, friend: { b: "그냥 넘어간다" } });
    expect(row(110)).toMatchObject({ key: "b", version: 2, selfFrom: 1, friendFrom: 2, self: { situation: "친구가 \"금방 갈게\"라고 하면", a: "진짜 금방일지는 반쯤만 믿는다" }, friend: { a: "\"그 말 반만 믿을게\" 한다" } });
    // 저장된 1판 답: 바뀐 쪽만 지금 답이 아니다(clash-3 친구 답 · trust-6 내 답은 그대로 쓴다).
    expect([selfCurrent("clash-3", 1), friendCurrent("clash-3", 1), selfCurrent("clash-7", 1), friendCurrent("clash-7", 1), selfCurrent("trust-6", 1), friendCurrent("trust-6", 1)])
      .toEqual([false, true, false, false, true, false]);
    for (const id of ["clash-3", "clash-7", "trust-6"]) expect([selfCurrent(id, 2), friendCurrent(id, 2)], id).toEqual([true, true]);
  });
  it("MAIN-05 [6] 맞춤법: 얻기 높은 쪽 「더 나아질 기회를 좇음」(쫓음 아님)", () => {
    expect(FACET_BY_ID.get("gain")!.high).toBe("더 나아질 기회를 좇음");
    expect(FACETS.flatMap(f => [f.low, f.high]).join(" ")).not.toContain("쫓");
  });
  it("내 답 · 친구 답 판을 따로 본다(R8 23.6): 친구 문장만 바뀐 문항은 옛 내 답도 지금 답 · 옛 친구 답은 빠진다", () => {
    // R7 22.8-1 친구 문장 29개 = 내 문장 1판부터 그대로 · 친구 문장 2판. R6 15개 = 둘 다 2판. guard-5 = 나만(2판).
    // MAIN-02(MAIN-01 §12): 상상 73 · 74 · 75줄(imag-2 · 3 · 4)은 나 · 친구 문장 함께 새 판 — imag-2는 R7 친구 문장(2판)에서 3판으로.
    expect(QUESTIONS.filter(q => q.selfFrom === 1 && q.friendFrom === 2).map(q => q.id)).toHaveLength(28 + 1); // + MAIN-05 trust-6(친구 문장만)
    expect(["imag-2", "imag-3", "imag-4"].map(id => { const q = QUESTION_BY_ID.get(id)!; return [q.version, q.selfFrom, q.friendFrom, q.self.situation, q.friend!.situation]; })).toEqual([
      [3, 3, 3, "구름이나 얼룩을 보면", "{이름:은는} 구름이나 얼룩을 보면"], [2, 2, 2, "새 카페에 가면", "{이름:은는} 새 카페에 가면"], [2, 2, 2, "새 물건이 생기면", "{이름:은는} 새 물건이 생기면"]]);
    expect([QUESTION_BY_ID.get("imag-1")!.version, QUESTION_BY_ID.get("imag-5")!.version]).toEqual([1, 1]);
    expect(QUESTIONS.filter(q => q.selfFrom === 2 && q.friendFrom === 2).map(q => q.id)).toHaveLength(15 + 2 + 1); // R6 15 + MAIN-02 imag-3 · 4 + MAIN-05 clash-7
    expect(QUESTION_BY_ID.get("guard-5")).toMatchObject({ version: 2, selfFrom: 2, friendFrom: 1, friend: null });
    expect(QUESTIONS.every(q => q.version === Math.max(q.selfFrom, q.friendFrom))).toBe(true);
    expect([selfCurrent("soc-1", 1), selfCurrent("soc-1", 2), friendCurrent("soc-1", 1), friendCurrent("soc-1", 2)]).toEqual([true, true, false, true]);
    expect([selfCurrent("lead-2", 1), friendCurrent("lead-2", 1), selfCurrent("guard-5", 1), selfCurrent("soc-1", 3), selfCurrent("nope-1", 1)]).toEqual([false, false, false, false, false]);
    const self = new Map(selfAll(() => 3));
    self.set("soc-1", { questionId: "soc-1", version: 1, level: 3 });
    expect(selfScores(self).soc).toBe(100);
    expect(selfTestAnswered(self, 2)).toBe(true);
    self.set("lead-2", { questionId: "lead-2", version: 1, level: 3 });
    // 옛 판 답이 있는 테스트(② — 사교 · 주도)만 안 끝난 것으로 본다. 다른 테스트는 그대로.
    expect(TEST_IDS.map(t => selfTestAnswered(self, t))).toEqual([true, false, true, true]);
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
  it("잘 모르겠어요 · 주인 기기는 어디에도 안 들어간다(남은 개수 = 친구 18성향 × 6 = 108 — MEASURE-01 7)", () => {
    const o = othersScores([session("a", [ans("soc-1", 3), ans("soc-2", null)]), session("me", [ans("soc-1", 0)], 3, true)]);
    expect(o.soc).toMatchObject({ score: 100, answers: 1, people: 1 });
    expect(remainingToFull([session("a", [ans("soc-2", null)])])).toBe(108);
    expect(remainingToFull([session("me", questionsOf("soc").map(q => ans(q.id, 2)), 2, true)])).toBe(108);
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

describe("친구 묶음(MEASURE-01 6) · 남은 개수 · 열림 단계", () => {
  it("첫 묶음 = 성향 단위(① 4성향 32 · ② 3성향 24 · ③ 5성향 25): 그 성향 문항을 한 번에, 친구 답이 덜 모인 성향부터, 화면 순서 = 표 순서 · 성향 안은 사람마다 섞음", () => {
    // ①: 신뢰 · 확인 · 거리에 친구 답이 모여 있으면 나머지 넷(감정 · 걱정 · 공감 · 갈등)부터.
    const counts = new Map([["trust-1", 3], ["check-2", 1], ["dist-8", 2]]);
    for (const seed of ["s", "t", "u", "v", "w"]) {
      const r = pickRound({ test: 1, asked: new Set(), counts, seed });
      expect(r).toHaveLength(32);
      expect(facetsIn(r)).toEqual(["emo", "worry", "emp", "clash"]);
      // 한 화면 = 한 성향: 성향 문항이 붙어서 나오고, 성향 안 순서는 facetQuestions(사람마다 고정).
      expect(r.map(q => q.facet)).toEqual(facetsIn(r).flatMap(f => Array(8).fill(f)));
      for (const f of facetsIn(r)) expect(r.filter(q => q.facet === f).map(q => q.id)).toEqual(facetQuestions(f, seed).map(q => q.id));
      expect(pickRound({ test: 1, asked: new Set(), counts, seed })).toEqual(r);
    }
    // ②: 사교 · 주도 · 계획에 답이 있으면 추진 · 상상 · 탐구(성향 합으로 센다 — 어느 문항이든).
    const r2 = pickRound({ test: 2, asked: new Set(), counts: new Map([["soc-1", 1], ["lead-8", 1], ["plan-3", 1]]), seed: "s" });
    expect([r2.length, facetsIn(r2)]).toEqual([24, ["drive", "imag", "inq"]]);
    // ③: 다섯 성향 25문항 한 번에.
    const r3 = pickRound({ test: 3, asked: new Set(), counts: new Map(), seed: "s" });
    expect([r3.length, facetsIn(r3)]).toEqual([25, [...testOf(3).facets]]);
    // 답 수가 같으면 시드로 갈린다: 사람마다 다른 성향 조합 · 어느 성향이든 첫 묶음에 든다.
    const firsts = Array.from({ length: 40 }, (_, i) => facetsIn(pickRound({ test: 1, asked: new Set(), counts: new Map(), seed: `p${i}` })));
    expect(new Set(firsts.map(fs => fs.join())).size).toBeGreaterThan(1);
    expect(new Set(firsts.flat())).toEqual(new Set(testOf(1).facets));
    for (const fs of firsts) expect(fs).toEqual(testOf(1).facets.filter(f => fs.includes(f)));
  });
  it("묶음 차례: ① 32 → 24 · ② 24 → 24 · ③ 25 한 번에 — 마지막 묶음 뒤에는 더 낼 게 없다(friendRounds 1 · 2 · 3 · 4 · 5)", () => {
    const asked = new Set<string>(), sizes: number[][] = [], next: number[][] = [], rounds: number[] = [];
    for (const t of FRIEND_TEST_IDS) {
      const s: number[] = [], n: number[] = [];
      while (canAskMore(t, asked) && s.length < 5) {
        n.push(nextRoundSize(t, asked));
        const r = pickRound({ test: t, asked, counts: new Map(), seed: "s" });
        s.push(r.length);
        for (const q of r) asked.add(q.id);
        rounds.push(friendRounds(asked));
        // 성향을 통째로 받는다(받은 성향은 다 받음 · 안 받은 성향은 0).
        for (const f of testOf(t).facets) expect([0, testOf(t).per]).toContain(questionsOf(f).filter(q => asked.has(q.id)).length);
      }
      sizes.push(s); next.push(n);
      expect(testRounds(t, asked)).toBe(testOf(t).rounds.length);
      expect([nextRoundSize(t, asked), nextRoundFacets(t, asked), canAskMore(t, asked)]).toEqual([0, 0, false]);
      expect(pickRound({ test: t, asked, counts: new Map(), seed: "s" })).toEqual([]);
    }
    expect(sizes).toEqual([[32, 24], [24, 24], [25]]);
    expect(next).toEqual(sizes);
    expect(rounds).toEqual([1, 2, 3, 4, 5]);
    expect(asked.size).toBe(129);
    expect(friendRounds(asked)).toBe(MAX_ROUNDS);
  });
  it("④ 나만 아는 나는 친구 묶음이 없다(rounds []): 낼 문항 0 · 더 묻기 없음 · 묶음 0", () => {
    const none = new Set<string>();
    expect(pickRound({ test: 4, asked: none, counts: new Map(), seed: "s" })).toEqual([]);
    expect([nextRoundSize(4, none), nextRoundFacets(4, none), canAskMore(4, none), testRounds(4, none)]).toEqual([0, 0, false, 0]);
  });
  it("묶음 번호 · 다음 묶음 수(MEASURE-01 6): 다 받은 성향 수로 센다 — ① 4성향에서 1 · 7성향에서 2, 덜 받은 성향은 안 센다 · 묶음 끝과 어긋나면 다음 끝까지 · 너무 빠른 묶음 규칙은 없앴다", () => {
    const t1 = testOf(1).facets, upTo = (n: number) => new Set(idsOf(t1.slice(0, n)));
    const ns = [0, 1, 3, 4, 5, 6, 7];
    expect(ns.map(n => testRounds(1, upTo(n)))).toEqual([0, 0, 0, 1, 1, 1, 2]);
    expect(ns.map(n => nextRoundFacets(1, upTo(n)))).toEqual([4, 3, 1, 3, 2, 1, 0]);
    expect(ns.map(n => nextRoundSize(1, upTo(n)))).toEqual([32, 24, 8, 24, 16, 8, 0]);
    expect(ns.map(n => canAskMore(1, upTo(n)))).toEqual([true, true, true, true, true, true, false]);
    // 한 성향에서 7개만 받았으면 그 성향은 아직 안 받은 것(성향 단위) — 묶음 수에 안 들어가고, 다음 묶음이 첫 묶음 끝(4성향)까지 채운다.
    const partial = new Set([...idsOf(t1.slice(0, 3)), ...idsOf([t1[3]], 7)]);
    expect([testRounds(1, partial), nextRoundFacets(1, partial), canAskMore(1, partial)]).toEqual([0, 1, true]);
    // ②: 3성향에서 1 · 6성향에서 2. ③: 5성향에서 1.
    expect([0, 2, 3, 5, 6].map(n => testRounds(2, new Set(idsOf(testOf(2).facets.slice(0, n)))))).toEqual([0, 0, 1, 1, 2]);
    expect([0, 4, 5].map(n => testRounds(3, new Set(idsOf(testOf(3).facets.slice(0, n)))))).toEqual([0, 0, 1]);
    // 저장 칸 rounds = 테스트 합(①②③ 각각 센다): ① 다 + ③ 다 = 2 + 1.
    expect(friendRounds(new Set([...idsOf(testOf(1).facets), ...idsOf(testOf(3).facets)]))).toBe(3);
    // 다른 테스트 문항은 그 테스트 묶음 수에 안 들어간다.
    expect(testRounds(2, new Set(idsOf(testOf(1).facets)))).toBe(0);
    // 너무 빠른 묶음(예전 문항당 평균 0.5초 미만 → 무효) 규칙은 없앴다(MEASURE-01 명령).
    expect(Object.keys(measure).filter(k => /roundTooFast|TOO_FAST/.test(k))).toEqual([]);
  });
  it("옛 친구(예전 면마다 5문항씩 받음): 새로 붙은 문항이 있는 성향은 아직 안 받은 성향 — 이어서 받고, 다음 묶음 글(nextRoundSize)은 실제 묶음 크기와 같다", () => {
    const old = new Set(QUESTIONS.slice(0, 85).map(q => q.id)); // 예전 친구 85문항(1~85)
    expect(QUESTIONS.slice(0, 85).every(q => q.friend !== null)).toBe(true);
    // ③ 유머 · 맞춤은 5문항 그대로라 이미 다 받은 것(1묶음).
    expect([testRounds(3, old), canAskMore(3, old), friendRounds(old)]).toEqual([1, false, 1]);
    for (const t of [1, 2] as const) {
      expect([testRounds(t, old), canAskMore(t, old)]).toEqual([0, true]);
      for (const seed of ["a", "b", "c"]) {
        const r = pickRound({ test: t, asked: old, counts: new Map(), seed });
        expect(r.every(q => !old.has(q.id))).toBe(true);
        expect(facetsIn(r)).toHaveLength(testOf(t).rounds[0]);
        expect(nextRoundSize(t, old), `${t}:${seed}`).toBe(r.length);
      }
    }
  });
  it("친구에게 열린 성향 = 주인이 끝낸 친구 테스트의 성향(테스트 단위 — 일부만 답한 테스트 · 문장이 바뀐 테스트는 닫힘 · ④는 친구 없음)", () => {
    const all = selfAll(() => 2), only = (ts: TestId[]) => new Map([...all].filter(([id]) => ts.includes(FACET_TEST[QUESTION_BY_ID.get(id)!.facet])));
    expect(ownerTests(all)).toEqual([1, 2, 3]);
    expect(friendFacets(all)).toEqual([...testOf(1).facets, ...testOf(2).facets, ...testOf(3).facets]);
    expect([ownerTests(only([2])), friendFacets(only([2]))]).toEqual([[2], [...testOf(2).facets]]);
    expect([ownerTests(only([3, 1])), friendFacets(only([3, 1]))]).toEqual([[1, 3], [...testOf(1).facets, ...testOf(3).facets]]);
    expect([ownerTests(only([4])), friendFacets(only([4]))]).toEqual([[], []]);
    // 유머 성향 하나만 다 답한 주인: ③은 닫힘.
    const partial = new Map([...only([1]), ...questionsOf("tease").map(q => [q.id, ans(q.id, 2)] as const)]);
    expect(ownerTests(partial)).toEqual([1]);
    // ① 새 문항 하나가 빠지면 ①이 닫힘.
    const missing = new Map(only([1, 3]));
    missing.delete("clash-8");
    expect(ownerTests(missing)).toEqual([3]);
    // 문장이 바뀐 문항(주도 2 — 옛 판 답)이 있으면 ②가 닫힘.
    const stale = new Map(all);
    stale.set("lead-2", { questionId: "lead-2", version: 1, level: 2 });
    expect(ownerTests(stale)).toEqual([1, 3]);
  });
  it("내 화면 순서(MEASURE-01 2): 한 성향 화면의 문항 순서는 사람마다 섞고 같은 사람은 늘 같다 · 위아래 순서도 사람마다", () => {
    for (const f of FACETS) {
      const o = facetQuestions(f.id, "u1");
      expect(o.map(q => q.id).sort()).toEqual(questionsOf(f.id).map(q => q.id).sort());
      expect(facetQuestions(f.id, "u1")).toEqual(o);
    }
    expect(FACETS.some(f => facetQuestions(f.id, "u1").map(q => q.id).join() !== facetQuestions(f.id, "u2").map(q => q.id).join())).toBe(true);
    expect(new Set(QUESTIONS.slice(0, 20).map(q => optionOrder("u1", q.id)[0])).size).toBe(2);
  });
  it("열림(MEASURE-01 7): 싱크로율 = 그 테스트 친구 답이 첫 묶음 크기 이상(① 32 · ② 24 · ③ 25) · 성향 비교 = 그 성향 6개 · 전체 = 열린 성향 모두 6개 · 친밀도 묶음 3명", () => {
    const one = (id: string, n: number, c: Closeness = 2) => Array.from({ length: n }, (_, i) => session(`${id}${i}`, [ans(id, 2)], c));
    const T1 = testOf(1).facets, T2 = testOf(2).facets, T3 = testOf(3).facets;
    // 싱크로율(words 단계): 테스트마다 그 테스트 성향 친구 답의 합.
    expect(openState(one("emo-1", 31), T1)).toMatchObject({ answers: 31, words: false, synced: [] });
    expect(openState(one("emo-1", 32), T1)).toMatchObject({ answers: 32, words: true, synced: [1] });
    expect(openState([...one("emo-1", 16), ...one("clash-8", 16)], T1).synced).toEqual([1]);
    expect([openState(one("soc-1", 23), T2).synced, openState(one("soc-1", 24), T2).synced]).toEqual([[], [2]]);
    expect([openState(one("mood-1", 24), T3).synced, openState(one("mood-1", 25), T3).synced]).toEqual([[], [3]]);
    // 열리지 않은 테스트 답은 안 센다: ①만 연 주인에게 사교 답 40개 → 0.
    expect(openState(one("soc-1", 40), T1)).toMatchObject({ answers: 0, words: false, synced: [] });
    // 기본(친구 18성향): 테스트마다 따로.
    expect(openState([...one("emo-1", 32), ...one("soc-1", 23), ...one("mood-1", 25)]).synced).toEqual([1, 3]);
    // 성향 비교: 그 성향 친구 답 6개부터.
    expect([openState(one("emo-1", 5), T1).facets, openState(one("emo-1", 6), T1).facets]).toEqual([[], ["emo"]]);
    expect(openState([...one("emo-1", 6), ...one("clash-3", 6), ...one("worry-1", 5)], T1).facets).toEqual(["emo", "clash"]);
    // 친구 한 명이 ① 첫 묶음(4성향 32)을 하면 싱크로율과 그 4성향이 열린다.
    const f1 = session("f1", pickRound({ test: 1, asked: new Set(), counts: new Map(), seed: "f1" }).map(q => ans(q.id, 2)));
    const s1 = openState([f1], T1);
    expect(s1).toMatchObject({ answers: 32, synced: [1], words: true, remaining: 18, full: false });
    expect(s1.facets).toEqual(T1.filter(f => f1.answers.some(a => a.questionId.startsWith(`${f}-`))));
    expect(s1.facets).toHaveLength(4);
    // 전체: 열린 성향 모두 6개.
    const six = (fs: readonly FacetId[]) => fs.flatMap(f => one(`${f}-1`, 6));
    expect(openState(six(T1.slice(0, 6)), T1)).toMatchObject({ remaining: 6, full: false, fullAt: 42 });
    expect(openState(six(T1), T1)).toMatchObject({ answers: 42, remaining: 0, full: true, fullAt: 42, facets: [...T1] });
    expect(openState(six(T1))).toMatchObject({ remaining: 108 - 42, full: false, fullAt: 108 });
    expect(openState(six(MAIN_FACETS))).toMatchObject({ answers: 108, remaining: 0, full: true, synced: [1, 2, 3], facets: [...MAIN_FACETS] });
    expect(openState([], [])).toMatchObject({ answers: 0, remaining: 0, words: false, synced: [], facets: [], full: false, fullAt: 0 });
    expect(openState([]).fullAt).toBe(108);
    expect(openState(one("soc-1", 2, 1)).closenessGroups).toEqual([]);
    expect(openState(one("soc-1", 3, 1)).closenessGroups).toEqual([1]);
  });
});

describe("테스트 끝 · 답 고정 · 비교용 내 답(MEASURE-01 3 · 4)", () => {
  const all = selfAll(() => 2), W1 = [1, 2, 3], W2 = [6, 7, 11], W3 = [0, 4, 40];
  it("테스트 끝 = 그 테스트 문항을 지금 판으로 다 + (① · ② · ③) 그 테스트 단어 3개 · ④는 문항만", () => {
    expect(testsDone(all, null)).toEqual([4]);
    expect(testsDone(all, W1)).toEqual([1, 4]);
    expect(testsDone(all, [...W2, ...W1])).toEqual([1, 2, 4]);
    expect(testsDone(all, [...W1, ...W2, ...W3])).toEqual([1, 2, 3, 4]);
    expect(testDone(all, [1, 2], 1)).toBe(false); // 단어 2개
    expect(testDone(all, [1, 2, 6], 1)).toBe(false); // 다른 테스트 단어는 안 센다
    expect(testDone(all, W2, 1)).toBe(false);
    const missing = new Map(all);
    missing.delete("clash-8");
    expect([selfTestAnswered(missing, 1), testDone(missing, W1, 1)]).toEqual([false, false]);
    expect(testsDone(missing, [...W1, ...W2, ...W3])).toEqual([2, 3, 4]);
    // ④: 문장이 바뀐 문항(지키기 5 — 옛 판 답)이 있으면 안 끝남.
    const stale = new Map(all);
    stale.set("guard-5", { questionId: "guard-5", version: 1, level: 2 });
    expect([testDone(stale, null, 4), testsDone(stale, W1)]).toEqual([false, [1]]);
  });
  it("답 고정: 그 시도에서 그 테스트를 끝내면(답 + 단어) 그 테스트 문항만 고정 · 단어 전에는 고칠 수 있다 · ④는 고정하지 않는다", () => {
    const answers = [...all.values()], q = (id: string) => QUESTION_BY_ID.get(id)!;
    expect([selfAnswerLocked(q("emo-1"), answers, W1), selfAnswerLocked(q("clash-8"), answers, W1)]).toEqual([true, true]);
    expect(selfAnswerLocked(q("emo-1"), answers, null)).toBe(false); // 답은 다 했지만 단어 전
    expect(selfAnswerLocked(q("soc-1"), answers, W1)).toBe(false); // ②는 안 끝남
    expect(selfAnswerLocked(q("soc-1"), answers, [...W1, ...W2])).toBe(true);
    expect(selfAnswerLocked(q("mood-1"), answers, [...W1, ...W2, ...W3])).toBe(true);
    expect(selfAnswerLocked(q("gain-1"), answers, [...W1, ...W2, ...W3])).toBe(false); // ④
    // 문장이 바뀐 문항(신뢰 1 — 옛 판 답): 그 문항은 다시 답하고, 그 테스트도 안 끝난 것으로 보여 다른 문항도 풀린다.
    const stale = answers.map(a => (a.questionId === "trust-1" ? { ...a, version: 1 } : a));
    expect([selfAnswerLocked(q("trust-1"), stale, W1), selfAnswerLocked(q("emo-1"), stale, W1)]).toEqual([false, false]);
    expect(selfAnswerLocked(q("emo-1"), answers.filter(a => a.questionId !== "emo-1"), W1)).toBe(false); // 답이 없는 문항
  });
  it("비교용 내 답(mergeDone): 테스트마다 그 테스트를 끝낸 가장 최근 시도 · ④는 가장 최근 답 · last = 가장 최근에 끝낸 테스트", () => {
    const at = (ts: TestId[], level: Level, time: number) => QUESTIONS.filter(q => ts.includes(FACET_TEST[q.facet])).map(q => ({ ...ans(q.id, level), at: time }));
    const level = (d: ReturnType<typeof mergeDone>, id: string) => d!.answers.find(a => a.questionId === id)?.level;
    // 시도 1: ① · ② 끝 · 시도 2: ②만 다시 끝 · 시도 3: ① 답은 다 했지만 단어 전(안 끝남).
    const rows: AttemptRow[] = [
      { attempt: 1, words: [...W1, ...W2], answers: at([1, 2], 1, 100) },
      { attempt: 3, words: null, answers: at([1], 3, 300) },
      { attempt: 2, words: [6, 13, 14], answers: at([2], 2, 200) },
    ];
    const d = mergeDone(rows, [])!;
    expect([d.tests, d.attempt, d.words, d.last]).toEqual([[1, 2], 2, [...W1, 6, 13, 14], 2]);
    expect([level(d, "emo-1"), level(d, "clash-8"), level(d, "soc-1"), level(d, "inq-8")]).toEqual([1, 1, 2, 2]);
    expect(d.answers).toHaveLength(56 + 48);
    // ④: 시도와 상관없이 가장 최근 답(hidden). 다 있어야 끝.
    const hidden = at([4], 3, 50);
    const d4 = mergeDone(rows, hidden)!;
    expect([d4.tests, d4.last, level(d4, "gain-1"), level(d4, "gaze-5")]).toEqual([[1, 2, 4], 2, 3, 3]);
    expect(d4.answers).toHaveLength(56 + 48 + 25);
    expect(mergeDone(rows, hidden.slice(1))!.tests).toEqual([1, 2]);
    expect(mergeDone(rows, at([4], 3, 400))!.last).toBe(4);
    // last = 그 테스트 마지막 답 시각이 가장 늦은 테스트(시도 번호가 아니라).
    const later1: AttemptRow[] = [{ attempt: 1, words: W2, answers: at([2], 2, 500) }, { attempt: 2, words: W1, answers: at([1], 2, 600) }];
    expect(mergeDone(later1, [])!.last).toBe(1);
    expect(mergeDone([{ attempt: 4, words: [...W1, ...W2, ...W3], answers: at([1, 2, 3], 2, 100) }], [])).toMatchObject({ tests: [1, 2, 3], attempt: 4, words: [...W1, ...W2, ...W3], last: 3 });
    // ④만 끝냄: 시도 번호는 가장 최근 시도 · 단어 없음.
    expect(mergeDone([{ attempt: 2, words: null, answers: at([1], 2, 10) }], hidden)).toMatchObject({ tests: [4], attempt: 2, words: [], last: 4 });
    // 끝낸 테스트가 없으면 null.
    expect(mergeDone([{ attempt: 1, words: null, answers: at([1, 2, 3], 2, 10) }], [])).toBeNull();
    expect(mergeDone([], [])).toBeNull();
  });
});

describe("단계 · 지도 · 이름 · MBTI · 단어", () => {
  it("단계 번호(MEASURE-01 6): 친구 화면 stage = 끝낸 묶음 수(테스트 합 — ① 32 · 56 · ② 80 · 104 · ③ 129, 최대 5) · 5구간", () => {
    const order = FRIEND_TEST_IDS.flatMap(t => idsOf(testOf(t).facets)), first = (n: number) => new Set(order.slice(0, n));
    expect([0, 31, 32, 55, 56, 79, 80, 103, 104, 128, 129].map(n => friendRounds(first(n)))).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5]);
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
  it("단어(MEASURE-01 5): WORD_LIST 47 = WORDS 40(번호 · 순서 그대로 — 유료가 읽음) + 새 7 · 묶음 16 · 16 · 15 겹치지 않음 · 그 테스트 묶음에서 서로 다른 3개만 · 칩 순서는 사람마다 그 묶음 안에서 · 빈도(주인 기기 제외)", () => {
    expect(WORDS).toEqual([
      "밝은", "차분한", "다정한", "솔직한", "엉뚱한", "섬세한", "대담한", "꼼꼼한", "느긋한", "재치 있는",
      "든든한", "똑똑한", "단단한", "열정적인", "성실한", "유쾌한", "진지한", "자유로운", "배려 깊은", "현명한",
      "용감한", "겸손한", "호기심 많은", "의리 있는", "털털한", "부지런한", "감성적인", "논리적인", "독립적인", "눈치 빠른",
      "귀여운", "멋있는", "끈기 있는", "순수한", "센스 있는", "당당한", "말솜씨 좋은", "카리스마 있는", "소신 있는", "낭만적인",
    ]);
    // MAIN-05 [6]: 45번 「유머러스한」 → 「웃음 많은」(같은 자리 — 저장된 번호 그대로, 유머 묶음 그대로).
    expect(WORDS_ADDED).toEqual(["능청스러운", "장난기 많은", "익살스러운", "넉살 좋은", "해맑은", "웃음 많은", "흥 많은"]);
    expect([WORD_LIST[45], WORD_TEST[45]]).toEqual(["웃음 많은", 3]); expect(WORD_LIST).not.toContain("유머러스한");
    expect(WORD_LIST).toEqual([...WORDS, ...WORDS_ADDED]);
    expect([WORD_LIST.length, new Set(WORD_LIST).size, WORD_TEST.length]).toEqual([47, 47, 47]);
    // 묶음: 16 · 16 · 15, 겹치지 않고 47개를 다 덮는다. 새 7개(40~46)는 유머 묶음.
    expect(([1, 2, 3] as const).map(t => wordsOfTest(t).length)).toEqual([16, 16, 15]);
    expect(([1, 2, 3] as const).flatMap(t => wordsOfTest(t)).sort((a, b) => a - b)).toEqual(WORD_LIST.map((_, i) => i));
    expect(wordsOfTest(3).filter(i => i >= 40)).toEqual([40, 41, 42, 43, 44, 45, 46]);
    expect([WORD_TEST[2], WORD_TEST[37], WORD_TEST[9]]).toEqual([1, 2, 3]); // 다정한 · 카리스마 있는 · 재치 있는
    // 그 테스트 묶음에서 서로 다른 3개만.
    expect([validWords([1, 2, 3], 1), validWords([6, 7, 11], 2), validWords([0, 4, 40], 3), validWords([44, 45, 46], 3)]).toEqual([true, true, true, true]);
    expect(validWords([1, 1, 2], 1)).toBe(false);
    expect(validWords([1, 2], 1)).toBe(false);
    expect(validWords([1, 2, 3, 5], 1)).toBe(false);
    expect(validWords([1, 2, 6], 1)).toBe(false); // 6 = ② 묶음
    expect(validWords([1, 2, 3], 2)).toBe(false);
    expect(validWords([1, 2, 3], 4)).toBe(false); // ④는 단어 없음
    expect(validWords([0, 4, 47], 3)).toBe(false);
    expect(validWords([0, 4, -1], 3)).toBe(false);
    expect(validWords([1, 2, 3.5], 1)).toBe(false);
    // 칩 순서: 그 묶음 전체를 사람마다 섞는다(같은 사람은 늘 같다). ④는 없다.
    for (const t of [1, 2, 3] as const) {
      expect([...wordOrder("a", t)].sort((x, y) => x - y)).toEqual(wordsOfTest(t));
      expect(wordOrder("a", t)).toEqual(wordOrder("a", t));
      expect(wordOrder("a", t)).not.toEqual(wordOrder("b", t));
    }
    expect(wordOrder("a", 4)).toEqual([]);
    expect(wordFrequency([{ words: [1, 2, 3] }, { words: [2, 3, 4] }, { words: [2, 9, 9], ownerDevice: true }])).toEqual([
      { word: 2, count: 2 }, { word: 3, count: 2 }, { word: 1, count: 1 }, { word: 4, count: 1 },
    ]);
  });
  it("저장 단어 배열(MEASURE-01 5): 테스트마다 3개씩 이어 붙임(최대 9) — 번호만 보고 테스트별로 나누고, 한 테스트 단어만 바꿔 넣는다", () => {
    const words = [1, 2, 3, 6, 7, 11, 0, 4, 40];
    expect(TEST_IDS.map(t => testWords(words, t))).toEqual([[1, 2, 3], [6, 7, 11], [0, 4, 40], []]);
    expect(testWords([0, 4, 40, 1, 2, 3], 1)).toEqual([1, 2, 3]); // 저장 차례와 상관없이
    expect([testWords(null, 1), testWords(undefined, 2), testWords([], 3)]).toEqual([[], [], []]);
    expect(withTestWords(words, 2, [13, 14, 17])).toEqual([1, 2, 3, 0, 4, 40, 13, 14, 17]);
    expect(withTestWords(null, 1, [1, 2, 3])).toEqual([1, 2, 3]);
    expect(withTestWords([1, 2, 3], 3, [41, 42, 43])).toEqual([1, 2, 3, 41, 42, 43]);
    expect(withTestWords([1, 2, 3, 6, 7, 11], 1, [5, 8, 10])).toEqual([6, 7, 11, 5, 8, 10]);
  });
  it("측정 스냅샷 계약(MEASURE-01: 23면 · 154문항 · tests 칸을 더함 — 옛 칸 selfWords · friendWords는 WORDS 40 번호만)", () => {
    const snap = buildSnapshot({
      userId: "u", attempt: 2, measuredAt: "2026-11-30T00:00:00Z", self: selfAll(() => 2), sessions: [session("a", [ans("soc-1", 3)], 3)],
      selfWords: [1, 2, 3], friendWords: [{ words: [4, 5, 6] }], mbti: "INFP",
    });
    expect(Object.keys(snap.self)).toHaveLength(23);
    expect(Object.keys(snap.answersByFacet)).toHaveLength(23);
    expect(snap).toMatchObject({ schema: 2, attempt: 2, people: 1, peopleByCloseness: { 1: 0, 2: 0, 3: 1 }, others: { soc: 100 }, mbti: "INFP", spread: { soc: 0 }, split: { soc: false } });
    expect(snap.answersByFacet.soc).toBe(1);
    expect(Object.keys(snap.itemVersions)).toHaveLength(154);
    expect(Object.keys(snap).sort()).toEqual(["answersByFacet", "attempt", "friendWords", "itemVersions", "mbti", "measuredAt", "others", "people", "peopleByCloseness", "schema", "self", "selfWords", "split", "spread", "tests", "userId"]);
    // tests: 끝낸 테스트(단어 ①만 → ① · ④) · 테스트마다 내 단어 · 친구 단어 빈도.
    expect(snap.tests).toEqual({ v: 1, done: [1, 4], words: { 1: [1, 2, 3] }, friendWords: { 1: [{ word: 5, count: 1 }], 2: [{ word: 6, count: 1 }], 3: [{ word: 4, count: 1 }] } });
    // 새 단어 7개(40~46)는 tests에만 — 옛 리더가 WORDS[i]로 읽어도 깨지지 않게.
    const s2 = buildSnapshot({
      userId: "u", attempt: 3, measuredAt: "2026-12-12T00:00:00Z", self: selfAll(() => 2), sessions: [],
      selfWords: [1, 2, 3, 6, 7, 11, 0, 4, 40], friendWords: [{ words: [41, 0, 9] }, { words: [41, 2, 3], ownerDevice: true }], mbti: null,
    });
    expect([s2.selfWords, s2.friendWords]).toEqual([[1, 2, 3, 6, 7, 11, 0, 4], [{ word: 0, count: 1 }, { word: 9, count: 1 }]]);
    expect(s2.tests).toEqual({ v: 1, done: [1, 2, 3, 4], words: { 1: [1, 2, 3], 2: [6, 7, 11], 3: [0, 4, 40] }, friendWords: { 3: [{ word: 0, count: 1 }, { word: 9, count: 1 }, { word: 41, count: 1 }] } });
    // 끝낸 테스트를 넘기면(비교용 내 답 mergeDone.tests) 그것을 차례대로.
    expect(buildSnapshot({ userId: "u", attempt: 1, measuredAt: "2026-12-12T00:00:00Z", self: selfAll(() => 2), sessions: [], selfWords: [], friendWords: [], mbti: null, tests: [3, 1] }).tests.done).toEqual([1, 3]);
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
/** 친구 한 명이 rounds번 답한다(회피형 → 리더형 → 유머 차례로 묶음마다, 그때그때 주인에게 모인 수를 보고 성향 단위로 배정 — MEASURE-01 6). skipRate = 잘 모르겠어요 비율(옛 시험 데이터). */
function friendRuns(n: number, rounds: number, truth: Persona, seed: string, closeness: Closeness = 2, skipRate = 0, prior: FriendSession[] = []): FriendSession[] {
  const out: FriendSession[] = [...prior];
  for (let i = 0; i < n; i++) {
    const r = seededRandom(hash32(`${seed}:${i}`)), id = `${seed}-${i}`, asked = new Set<string>(), answers: Answer[] = [];
    for (let k = 0; k < rounds; k++) {
      const test = FRIEND_TEST_IDS.find(t => canAskMore(t, asked));
      if (!test) break;
      const counts = answerCounts([...out, session(id, answers)]);
      for (const q of pickRound({ test, asked, counts, seed: id })) { asked.add(q.id); answers.push(ans(q.id, r() < skipRate ? null : personaLevel(truth, q.facet, r))); }
    }
    out.push(session(id, answers, closeness));
  }
  return out;
}
const truth: Persona = { soc: 85, lead: 70, emp: 30, trust: 60, clash: 25, plan: 15, drive: 40, imag: 90, inq: 10, emo: 75, worry: 35, check: 55, dist: 45, mood: 80, cope: 60, tease: 30, selfdp: 70, adapt: 65 };
const selfFrom = (p: Persona, seed: string) => { const r = seededRandom(hash32(seed)); return selfAll((_, f) => personaLevel(p, f, r)); };

describe("시뮬레이션 5종", () => {
  const self = selfFrom(truth, "self");
  it("① 1명이 129개(다섯 묶음 — 회피형 32 · 24 · 리더형 24 · 24 · 유머 25): 싱크로율 셋 다 · 회피형 · 리더형 성향 비교가 열리고(성향마다 8개), 유머 성향은 5개라 1명으로는 닫힘(6개부터) · 2명이면 전체, 남이 본 점수가 참값 쪽 5구간 ±1 안", () => {
    const s = friendRuns(1, 5, truth, "one");
    expect(s[0].answers).toHaveLength(129);
    expect(friendRounds(new Set(s[0].answers.map(a => a.questionId)))).toBe(5);
    const st = openState(s);
    expect(st).toMatchObject({ answers: 129, remaining: 5, full: false, words: true, synced: [1, 2, 3], facets: MAIN_FACETS.filter(f => FACET_TEST[f] !== 3) });
    expect(openState(friendRuns(2, 5, truth, "two"))).toMatchObject({ answers: 258, remaining: 0, full: true, facets: [...MAIN_FACETS] });
    const o = othersScores(s);
    for (const f of MAIN_FACETS) expect(Math.abs(band(o[f]!.score) - band(truth[f]!)), f).toBeLessThanOrEqual(1);
    expect(overallAgreement(self, s)!).toBeGreaterThan(60);
  });
  it("② 9명이 회피형 첫 묶음씩(288개): 덜 모인 성향부터 배정돼 회피형 7성향이 고르게 채워진다(성향마다 5~6명 · 문항 답 수 차이 1 이하)", () => {
    const s = friendRuns(9, 1, truth, "nine"), T1 = testOf(1).facets;
    const st = openState(s);
    expect(st.answers).toBe(288);
    expect(st.synced).toEqual([1]);
    expect(st.full).toBe(false);
    expect(openState(s, T1)).toMatchObject({ full: true, remaining: 0, facets: [...T1] });
    const counts = [...answerCounts(s).values()];
    expect(counts.length).toBe(56);
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
    const o = othersScores(s);
    expect(T1.map(f => o[f]!.people).sort()).toEqual([5, 5, 5, 5, 5, 5, 6]);
  });
  it("③ 아는 사이만 3명(회피형 첫 묶음씩): 친밀도 묶음 1만 열리고 「가까울수록」은 닫힘", () => {
    const s = friendRuns(3, 1, truth, "acq", 1);
    const st = openState(s);
    expect(st.closenessGroups).toEqual([1]);
    expect(st.closer).toBe(false);
    expect(st.answers).toBe(96);
    expect(st.synced).toEqual([1]);
    expect(st.facets).toEqual(MAIN_FACETS.filter(f => FACET_TEST[f] === 1));
  });
  it("④ 잘 모르겠어요 많음(40% — 옛 시험 데이터): 점수에 안 들어가고, 넘긴 문항은 0개로 남아 그 성향이 덜 모인 성향으로 다음 친구에게 먼저 간다", () => {
    const first = friendRuns(1, 1, truth, "skip", 2, 0.4);
    const skipped = first[0].answers.filter(a => a.level === null).map(a => a.questionId);
    expect(skipped.length).toBeGreaterThan(0);
    expect(first[0].answers).toHaveLength(32);
    expect(openState(first).answers).toBe(32 - skipped.length);
    for (const id of skipped) expect(answerCounts(first).get(id)).toBeUndefined();
    const T1 = testOf(1).facets, got = new Set(first[0].answers.map(a => QUESTION_BY_ID.get(a.questionId)!.facet));
    const total = (f: FacetId) => questionsOf(f).reduce((n, q) => n + (answerCounts(first).get(q.id) ?? 0), 0);
    const next = facetsIn(pickRound({ test: 1, asked: new Set(), counts: answerCounts(first), seed: "next" }));
    // 첫 친구가 안 받은 3성향(0개)이 다 들어가고, 넷째는 받은 성향 중 답이 가장 덜 모인 성향.
    expect(next).toHaveLength(4);
    for (const f of T1.filter(f => !got.has(f))) expect(next).toContain(f);
    expect(total(next.find(f => got.has(f))!)).toBe(Math.min(...[...got].map(total)));
    expect(remainingToFull(first)).toBe(108 - [...got].reduce((n, f) => n + Math.min(6, total(f)), 0));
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
