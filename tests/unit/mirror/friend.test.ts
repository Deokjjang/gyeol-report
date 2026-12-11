// 친구 흐름 서버(handleFriend): 랜딩 · 주인 기기 · 답 받기 꺼짐 · 시작 · 테스트마다 성향 단위 묶음(① 32 · 24 · ② 24 · 24 · ③ 25 — MEASURE-01) · 129 상한 · 끝내기(일치) · 다시 하기 · 익명.
// 감사 01 반영: 낸 문항만 받기 · 일치율 12개부터 5단위 · 다시 하기 하루 3번 · 새 세션 상한 · 랜딩 제한(MAIN-02: 하늘 화면은 뺐다).
// R4 답 3: 답은 한 묶음을 끝낼 때 friend-finish로 한꺼번에(끝내지 않은 답은 기기에만) · 답 시각은 서버가 묶음을 낸 시각부터 받은 시각 사이로.
// MEASURE-01: 모든 친구 요청에 test(GET은 query, 나머지는 body) — 요청 테스트 → 마지막 공유 테스트 → 주인이 끝낸 첫 친구 테스트. 너무 빠른 묶음 무효는 없앴다(옛 무효 행은 집계에서 계속 빠진다).
import { NextResponse } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { wordsOfTest } from "../../../src/data/mirror/names";
import { MAIN_QUESTIONS, QUESTION_BY_ID, QUESTIONS, testOf, testQuestions, type FacetId, type TestId } from "../../../src/data/mirror/questions";
import {
  friendAgreement, handleFriend, keyedHex, LIMITED_MESSAGE, NEW_SESSION_LIMIT, RATE, rateKey, RESET_PER_DAY, roundAnswers, stampRound,
  type BoardSession, type FriendCtx, type FriendRow, type FriendStore, type OwnerRow,
} from "../../../src/lib/mirror/friend";
import { type Answer, type Closeness, type Level } from "../../../src/lib/mirror/measure";

const OWNER: OwnerRow = { userId: "owner-1", name: "민지", handle: "minji", receiving: true, galaxySeed: 777 };
/** voided = 옛 너무 빠른 묶음(MAIN-03 9)으로 DB에 남은 답의 문항 id(mirror_friend_answers.voided와 같게 — MEASURE-01부터 새로 만들지 않는다). rounds = 끝낼 때 저장한 묶음 수. */
type Row = FriendRow & { device: string; linked: string | null; void: boolean; voided: string[]; rounds: number };
function fakeStore(opts: { receiving?: boolean; ownerDevices?: string[]; ownerLevel?: (id: string) => Level; shareTest?: TestId | null } = {}) {
  const owner: OwnerRow = { ...OWNER, receiving: opts.receiving ?? true, shareTest: opts.shareTest ?? null };
  const sessions: Row[] = [];
  const hits = new Map<string, number>();
  const self = new Map<string, Answer>(QUESTIONS.map(q => [q.id, { questionId: q.id, version: q.version, level: opts.ownerLevel?.(q.id) ?? 3 as Level }]));
  let clock = 1_000_000, step = 2000;
  const store: FriendStore = {
    ownerByHandle: async h => (h === owner.handle ? owner : null),
    deviceOwnedBy: async d => (opts.ownerDevices ?? []).includes(d),
    // DB 읽기처럼 복사본(19.6 — 같은 객체를 돌려주면 저장 뒤 row.answers가 함께 바뀌어 답이 두 번 셈).
    friendSession: async (_o, d, linked) => { const x = sessions.find(s => s.device === d) ?? (linked ? sessions.find(s => s.linked === linked) ?? null : null); return x ? { ...x, answers: [...x.answers], round: x.round ? [...x.round] : x.round, words: x.words ? [...x.words] : x.words } : null; },
    createFriendSession: async (_o, closeness, device, linked, galaxySeed) => { const id = `s${sessions.length + 1}`; sessions.push({ id, closeness, galaxySeed, words: null, endedAt: null, round: null, roundAt: null, answers: [], device, linked, void: false, voided: [], rounds: 0 }); return id; },
    setRound: async (id, ids) => { const s = sessions.find(x => x.id === id)!; s.round = ids; s.roundAt = clock; return true; },
    // MEASURE-01: 너무 빠른 묶음 무효 인자가 없다 — 새 답은 늘 센다.
    saveFriendRound: async (id, list) => {
      const s = sessions.find(x => x.id === id)!;
      for (const a of list) { const i = s.answers.findIndex(x => x.questionId === a.questionId); if (i >= 0) s.answers[i] = { ...a }; else s.answers.push({ ...a }); }
      s.voided = s.voided.filter(q => !list.some(a => a.questionId === q));
      return true;
    },
    finishFriendSession: async (id, words, rounds) => { const s = sessions.find(x => x.id === id)!; if (words) s.words = [...words]; s.rounds = rounds; s.endedAt = "2026-11-30T00:00:00Z"; return true; },
    // 다시 하기는 답(옛 무효 묶음의 답 포함)을 지운다. 예전 세션 무효 표시(void)는 지우지 않는다(저장소와 같게).
    resetFriendSession: async (id, closeness) => { const s = sessions.find(x => x.id === id)!; s.answers = []; s.voided = []; s.words = null; s.endedAt = null; s.round = null; s.roundAt = null; s.rounds = 0; s.closeness = closeness; return true; },
    // 집계는 세션 무효 표시와 옛 무효 묶음의 답을 뺀다(20261211120000 mirror_owner_board_v2와 같게).
    board: async (): Promise<BoardSession[]> => sessions.filter(s => !s.void).map(s => {
      const answers = s.answers.filter(a => !s.voided.includes(a.questionId));
      return { id: s.id, closeness: s.closeness, ownerDevice: false, galaxySeed: s.galaxySeed, words: s.words, endedAt: s.endedAt, asked: answers.length, answers };
    }),
    ownerSelf: async () => self,
    rateHit: async key => { const n = (hits.get(key) ?? 0) + 1; hits.set(key, n); return n; },
  };
  /** 사람이 n문항(기본 한 묶음 32)을 답하는 시간만큼 시계를 민다(한 문항 step ms). */
  return { store, owner, sessions, self, speed: (ms: number) => { step = ms; }, tick: (n = 32) => { clock += step * n; }, now: () => clock, step: () => step };
}
const json = (body: object, status = 200) => NextResponse.json(body, { status });
type Who = { device?: string; userId?: string | null; ip?: string | null };
/** 테스트(MEASURE-01): GET(friend)은 주소 query로, 나머지는 body로 보낸다(라우트와 같게). test가 없으면 서버가 고른다. */
const call = async (f: ReturnType<typeof fakeStore>, action: string, body: Record<string, unknown> = {}, who: Who = {}) => {
  const { test, ...rest } = body, get = action === "friend";
  const query = new URLSearchParams({ handle: "minji", ...(get && test !== undefined ? { test: String(test) } : {}) });
  const r = await handleFriend({ body: { handle: "minji", ...rest, ...(!get && test !== undefined ? { test } : {}) }, query, deviceHash: who.device ?? "d".repeat(64), ip: who.ip ?? null, userId: who.userId ?? null, store: f.store, json, withDevice: x => x, now: f.now }, action);
  return { status: r.status, body: await r.json() };
};
/** 테스트마다 단어 묶음(① 16 · ② 16 · ③ 15)에서 3개 — W = 첫 3개, W2 = 그다음 3개. */
const W = (t: 1 | 2 | 3) => wordsOfTest(t).slice(0, 3), W2 = (t: 1 | 2 | 3) => wordsOfTest(t).slice(3, 6);
type Q = { id: string; version: number };
/** 한 묶음을 다 답하고 끝낸다(답은 끝낼 때 한꺼번에). words = 단어(기본: 그 테스트 첫 3개 — 첫 묶음 끝에 한 번, 그 뒤에는 처음 것 그대로). */
async function finishRound(f: ReturnType<typeof fakeStore>, round: Q[], o: { level?: (i: number) => Level | null; device?: string; words?: number[] | null; test?: 1 | 2 | 3 } = {}) {
  f.tick(round.length);
  const words = o.words === undefined ? W(o.test ?? 1) : o.words;
  const answers = round.map((q, i) => ({ questionId: q.id, version: q.version, level: o.level ? o.level(i) : 3, t: (i + 1) * f.step() }));
  return call(f, "friend-finish", { answers, ...(words ? { words } : {}), ...(o.test ? { test: o.test } : {}) }, { device: o.device });
}
const dev = (c: string) => c.repeat(64);
const facetOf = (q: { id: string }) => QUESTION_BY_ID.get(q.id)!.facet;
/** 한 묶음의 성향(화면 순서 — 한 화면 = 한 성향이라 성향끼리 붙어 있다). */
const facetRuns = (round: { id: string }[]): FacetId[] => round.map(facetOf).filter((x, i, a) => i === 0 || a[i - 1] !== x);
/** 한 묶음이 그 테스트의 성향 k개를 통째로(성향마다 그 성향 문항 전부) 담았나 — 성향 순서는 표 순서. */
function expectFacetRound(round: { id: string }[], t: TestId, k: number) {
  const runs = facetRuns(round), order = testOf(t).facets;
  expect(runs).toHaveLength(k);
  expect(new Set(runs).size).toBe(k);
  expect(runs.every(x => order.includes(x))).toBe(true);
  expect([...runs].sort((a, b) => order.indexOf(a) - order.indexOf(b))).toEqual(runs);
  expect(round).toHaveLength(k * testOf(t).per);
  for (const x of runs) expect(round.filter(q => facetOf(q) === x)).toHaveLength(testQuestions(t).filter(q => q.facet === x).length);
}

describe("친구 흐름", () => {
  it("랜딩: 이름 · 테스트 · 남은 개수 · 주인 은하만(주인이 고른 답 · 계정 id · 시각 없음)", async () => {
    const f = fakeStore();
    const r = await call(f, "friend");
    // MEASURE-01: 남은 개수 · 다 열림은 그 테스트 성향 기준(① 7성향 × 6 = 42).
    expect(r.body).toMatchObject({ name: "민지", ownerDevice: false, receiving: true, test: 1, tests: [1, 2, 3], remaining: 42, full: false, session: null });
    expect(r.body).not.toHaveProperty("sky");
    expect(JSON.stringify(r.body)).not.toMatch(/owner-1|answeredAt|startedAt|endedAt/);
    expect((await call(f, "friend", { handle: "nobody" })).status).toBe(404);
  });
  it("테스트 고르기(MEASURE-01 4): 요청 테스트 → 마지막 공유 테스트 → 주인이 끝낸 첫 친구 테스트 · ④ 나만 아는 나는 친구에게 없다 · 남은 개수는 그 테스트 성향 × 6", async () => {
    const f = fakeStore();
    const land = async (test?: number) => (await call(f, "friend", test === undefined ? {} : { test })).body as { test: TestId | null; tests: TestId[]; remaining: number };
    expect(await land()).toMatchObject({ test: 1, tests: [1, 2, 3], remaining: 42 });
    expect(await land(2)).toMatchObject({ test: 2, remaining: 36 });
    expect(await land(3)).toMatchObject({ test: 3, remaining: 30 });
    expect(await land(4)).toMatchObject({ test: 1, tests: [1, 2, 3] });
    expect(await land(9)).toMatchObject({ test: 1 });
    // 마지막으로 공유한 테스트(그냥 /@아이디): 요청이 없거나 주인이 끝내지 않은 테스트면 그것.
    f.owner.shareTest = 3;
    expect(await land()).toMatchObject({ test: 3, remaining: 30 });
    expect(await land(2)).toMatchObject({ test: 2 });
    expect(await land(4)).toMatchObject({ test: 3 });
    // 주인이 ①을 다 답하지 않았으면(문항 하나 빠짐) ①은 없다 — 공유 테스트도 끝낸 것만.
    f.self.delete(testQuestions(1)[0].id);
    f.owner.shareTest = 1;
    expect(await land()).toMatchObject({ test: 2, tests: [2, 3], remaining: 36 });
    expect(await land(1)).toMatchObject({ test: 2 });
    // POST는 body.test: ③을 고르면 첫 묶음 = 5성향 25문항 한 번에.
    const r = await call(f, "friend-start", { closeness: 2, test: 3 });
    expect(r.body.test).toBe(3);
    expectFacetRound(r.body.round, 3, 5);
    expect(r.body.session).toMatchObject({ asked: 0, stage: 0, next: 25, canMore: true, rounds: 0, finished: [], words: [] });
  });
  it("주인이 끝낸 친구 테스트가 없으면(링크만 먼저 보냄): 랜딩은 test null · 시작 · 묶음 · 끝내기 · 다시 하기는 409 NOT_READY(MEASURE-01 4)", async () => {
    const f = fakeStore();
    // 먼저 ①에 세션을 만든 친구(그 뒤 주인 답이 지금 판이 아니게 된 경우와 같다).
    await call(f, "friend-start", { closeness: 2 }, { device: dev("a") });
    for (const q of MAIN_QUESTIONS) f.self.delete(q.id);
    const r = await call(f, "friend");
    expect(r).toMatchObject({ status: 200, body: { test: null, tests: [], remaining: 0, full: false, session: null, agreement: null } });
    expect((await call(f, "friend", {}, { device: dev("a") })).body).toMatchObject({ test: null, session: { asked: 0, canMore: false, next: 0, rounds: 0, finished: [], words: [] } });
    for (const [action, body] of [["friend-start", { closeness: 2 }], ["friend-round", {}], ["friend-finish", { answers: [] }], ["friend-reset", { closeness: 1 }]] as const) {
      const x = await call(f, action, { ...body }, { device: dev(action === "friend-start" ? "n" : "a") });
      expect(x).toMatchObject({ status: 409, body: { code: "NOT_READY", test: null } });
    }
    expect(f.sessions).toHaveLength(1);
    // ④만 끝낸 주인도 같다(④는 친구가 답하지 않는다).
    expect(QUESTIONS.filter(q => !q.friend).every(q => f.self.has(q.id))).toBe(true);
  });
  it("주인 기기 · 로그인한 주인 · 답 받기 꺼짐: 답을 받지 않는다", async () => {
    const own = fakeStore({ ownerDevices: [dev("o")] });
    expect((await call(own, "friend", {}, { device: dev("o") })).body.ownerDevice).toBe(true);
    expect((await call(own, "friend-start", { closeness: 2 }, { device: dev("o") })).status).toBe(409);
    expect((await call(own, "friend-start", { closeness: 2 }, { userId: "owner-1" })).body.code).toBe("OWNER_DEVICE");
    const off = fakeStore({ receiving: false });
    expect((await call(off, "friend-start", { closeness: 2 })).body.code).toBe("NOT_RECEIVING");
  });
  it("시작: 친밀도 필수 · 첫 묶음 = ① 4성향 32문항(성향 단위, 친구용 문장, 나만 아는 나 없음) · 한 기기는 한 주인에게 세션 하나(MEASURE-01 6)", async () => {
    const f = fakeStore();
    expect((await call(f, "friend-start", { closeness: 4 })).status).toBe(400);
    const r = await call(f, "friend-start", { closeness: 2 });
    expect(r.body.test).toBe(1);
    expectFacetRound(r.body.round, 1, 4);
    expect(r.body.session).toMatchObject({ asked: 0, stage: 0, next: 32, canMore: true, rounds: 0, finished: [], words: [] });
    expect(r.body.round[0].situation).toContain("민지");
    expect(r.body.round.every((q: { id: string }) => QUESTION_BY_ID.get(q.id)!.friend)).toBe(true);
    expect(f.sessions[0].round).toEqual(r.body.round.map((q: { id: string }) => q.id));
    const again = await call(f, "friend-start", { closeness: 2 });
    expect(again.body.round).toBeUndefined();
    expect(again.body.session.closeness).toBe(2);
    // 첫 회차를 끝내기 전(받은 답 0)에 관계를 다시 고르면 그 관계로 바뀌고 새 한 번이 온다(조용히 무시하지 않는다).
    const changed = await call(f, "friend-start", { closeness: 3 });
    expect(changed.body.round).toHaveLength(32);
    expect(changed.body.session.closeness).toBe(3);
    expect(f.sessions).toHaveLength(1);
    // 한 번이라도 끝낸 뒤에는 그대로(다시 하기로만 바꾼다) — 다른 테스트로 시작해도 같은 세션 · 같은 친밀도.
    await finishRound(f, changed.body.round);
    expect((await call(f, "friend-start", { closeness: 1 })).body.session.closeness).toBe(3);
    const other = await call(f, "friend-start", { closeness: 1, test: 2 });
    expect(other.body).toMatchObject({ test: 2, session: { closeness: 3, asked: 0, stage: 1, next: 24 } });
    expect(other.body.round).toBeUndefined();
    expect(f.sessions).toHaveLength(1);
  });
  it("친구는 주인이 끝낸 테스트만(FREE-01 §4): ①만 끝낸 주인이면 32 · 24에서 끝(남은 개수 · 다 열림도 ① 기준) · 주인이 ②를 다 하면 ② 24 · 24가 열린다", async () => {
    const f = fakeStore();
    for (const q of [...testQuestions(2), ...testQuestions(3)]) f.self.delete(q.id);
    expect((await call(f, "friend")).body).toMatchObject({ test: 1, tests: [1], remaining: 42, full: false });
    expect((await call(f, "friend", { test: 2 })).body).toMatchObject({ test: 1, tests: [1] });
    const r1 = (await call(f, "friend-start", { closeness: 2 })).body.round as Q[];
    expectFacetRound(r1, 1, 4);
    const d1 = await finishRound(f, r1);
    expect(d1.status).toBe(200);
    expect(d1.body).toMatchObject({ test: 1, remaining: 42 - 4 * 6, full: false, session: { asked: 32, stage: 1, next: 24, canMore: true, rounds: 1, finished: [], words: W(1) } });
    const r2 = (await call(f, "friend-round")).body.round as Q[];
    expectFacetRound(r2, 1, 3);
    expect(new Set([...facetRuns(r1), ...facetRuns(r2)])).toEqual(new Set(testOf(1).facets));
    const d2 = await finishRound(f, r2, { words: null });
    expect(d2.body).toMatchObject({ remaining: 0, full: true, session: { asked: 56, stage: 2, next: 0, canMore: false, rounds: 2, finished: [1], words: W(1) } });
    expect((await call(f, "friend-round")).body.code).toBe("ROUND_DONE");
    // 주인이 끝내지 않은 ②를 달라고 해도 ①(더 낼 문항 없음).
    expect((await call(f, "friend-round", { test: 2 })).body).toMatchObject({ code: "ROUND_DONE", test: 1, round: [] });
    // 일부만 답한 ②는 열지 않는다(테스트 단위).
    for (const q of testQuestions(2).slice(0, 10)) f.self.set(q.id, { questionId: q.id, version: q.version, level: 3 });
    expect((await call(f, "friend", { test: 2 })).body).toMatchObject({ test: 1, tests: [1] });
    // 주인이 ②를 다 끝내면 ②가 열린다(다음 묶음 = 3성향 24, 「24개 더 답하기」).
    for (const q of testQuestions(2)) f.self.set(q.id, { questionId: q.id, version: q.version, level: 3 });
    expect((await call(f, "friend", { test: 2 })).body).toMatchObject({ test: 2, tests: [1, 2], remaining: 36, full: false, session: { asked: 0, stage: 2, next: 24, canMore: true, rounds: 0, finished: [1], words: [] } });
    const r3 = (await call(f, "friend-round", { test: 2 })).body.round as Q[];
    expectFacetRound(r3, 2, 3);
    expect((await finishRound(f, r3, { test: 2 })).body).toMatchObject({ test: 2, remaining: 36 - 3 * 6, full: false, session: { asked: 24, stage: 3, next: 24, canMore: true, rounds: 1, words: W(2) } });
    const r4 = (await call(f, "friend-round", { test: 2 })).body.round as Q[];
    expectFacetRound(r4, 2, 3);
    expect((await finishRound(f, r4, { test: 2, words: null })).body).toMatchObject({ remaining: 0, full: true, session: { asked: 48, stage: 4, next: 0, canMore: false, rounds: 2, finished: [1, 2] } });
    expect(f.sessions[0].answers).toHaveLength(56 + 48);
    expect(f.sessions[0].words).toEqual([...W(1), ...W(2)]);
  });
  it("두 번째 친구의 은하는 첫 친구 · 주인과 다른 색 · 모양 쪽으로", async () => {
    const f = fakeStore();
    await call(f, "friend-start", { closeness: 2 }, { device: dev("a") });
    await call(f, "friend-start", { closeness: 2 }, { device: dev("b") });
    const [a, b] = f.sessions.map(s => s.galaxySeed);
    expect(a).not.toBe(b);
  });
  it("끝내기: 낸 한 번의 문항을 빠짐없이 한 번씩만(빠짐 · 남음 · 겹침 · 버전 · 나만 아는 문항 · 범위 밖 답 · 빈 답(null — R6 21.2 d 「잘 모르겠어요」 없음)은 거절", async () => {
    const f = fakeStore();
    const { body } = await call(f, "friend-start", { closeness: 1 });
    const ok = body.round.map((q: Q) => ({ questionId: q.id, version: q.version, level: 2 }));
    const bad = async (answers: unknown, words: number[] = W(1)) => (await call(f, "friend-finish", { answers, words })).status;
    expect(await bad(ok.slice(1))).toBe(400);
    expect(await bad([...ok, { questionId: "gain-1", version: 1, level: 3 }])).toBe(400);
    expect(await bad([ok[0], ...ok.slice(0, 31)])).toBe(400);
    expect(await bad(ok.map((a: object, i: number) => (i ? a : { ...a, version: 9 })))).toBe(400);
    expect(await bad(ok.map((a: object, i: number) => (i ? a : { ...a, level: 5 })))).toBe(400);
    expect(await bad(ok.map((a: object, i: number) => (i ? a : { ...a, level: null })))).toBe(400);
    expect(await bad(ok.map((a: object) => ({ ...a, level: null })))).toBe(400);
    expect(await bad(ok.map((a: object, i: number) => (i ? a : { ...a, questionId: "gain-1" })))).toBe(400);
    // MEASURE-01 5: 단어는 그 테스트 묶음에서만 — 다른 테스트 묶음 단어 · 섞인 3개는 거절(답도 저장하지 않는다).
    expect(await bad(ok, W(2))).toBe(400);
    expect(await bad(ok, [W(1)[0], W(1)[1], W(3)[0]])).toBe(400);
    expect(f.sessions[0].answers).toHaveLength(0);
    // 19.5: 마친 묶음은 단어 없이도 그때 센다(단어는 첫 묶음 끝에 한 번 — 화면은 묶음을 보낸 뒤 단어를 따로 보낸다).
    expect((await finishRound(f, body.round, { level: i => (i % 4) as Level, words: null })).status).toBe(200);
    expect(f.sessions[0].answers).toHaveLength(32);
    expect(f.sessions[0].answers.every(a => a.level !== null)).toBe(true);
    expect(f.sessions[0].words ?? null).toBeNull();
    expect((await call(f, "friend")).body.remaining).toBe(42 - 4 * 6);
    // 단어만 따로 한 번(남은 문항 없이) — 2개 · 다른 테스트 단어는 거절, 그 테스트 3개는 받는다.
    expect((await call(f, "friend-finish", { answers: [], words: W(1).slice(0, 2) })).status).toBe(400);
    expect((await call(f, "friend-finish", { answers: [], words: W(2) })).body.code).toBe("WORDS_INVALID");
    expect((await call(f, "friend-finish", { answers: [], words: W(1) })).status).toBe(200);
    expect(f.sessions[0].words).toEqual(W(1));
    // 답하지 않은 테스트(②)에 단어만 보내면 먼저 답해 달라고 한다.
    expect((await call(f, "friend-finish", { answers: [], words: W(2), test: 2 })).body.code).toBe("NO_ANSWERS");
    expect(f.sessions[0].words).toEqual(W(1));
  });
  it("끝내지 않은 답은 서버에 없다: 이어서 하기는 같은 한 번 전체 · 끝낸 뒤 같은 끝내기를 다시 보내도 그대로 · 답 받기가 꺼지면 409", async () => {
    const f = fakeStore();
    const { body } = await call(f, "friend-start", { closeness: 2 });
    expect(f.sessions[0].answers).toHaveLength(0);
    const resume = (await call(f, "friend-round")).body.round.map((q: { id: string }) => q.id);
    expect(resume).toEqual(body.round.map((q: { id: string }) => q.id));
    const first = await finishRound(f, body.round);
    expect(first.status).toBe(200);
    const again = await finishRound(f, body.round);
    expect(again.status).toBe(200);
    expect(again.body.agreement).toBe(first.body.agreement);
    expect(f.sessions[0].answers).toHaveLength(32);
    const off = fakeStore();
    const started = await call(off, "friend-start", { closeness: 2 });
    off.owner.receiving = false;
    const r = await finishRound(off, started.body.round);
    expect(r.status).toBe(409);
    expect(r.body).toMatchObject({ code: "NOT_RECEIVING" });
    expect(off.sessions[0].answers).toHaveLength(0);
  });
  it("서버가 낸 한 번의 문항만 받는다(감사 B1) · 다음 한 번은 새 문항 · 두 번째부터 단어는 처음 고른 그대로", async () => {
    const f = fakeStore();
    const { body } = await call(f, "friend-start", { closeness: 2 });
    const issued = new Set(body.round.map((q: { id: string }) => q.id));
    // 같은 테스트(①)의 낸 적 없는 문항으로 바꿔치기해도 거절.
    const other = testQuestions(1).find(q => !issued.has(q.id))!;
    const swapped = body.round.map((q: Q, i: number) => (i ? { questionId: q.id, version: q.version, level: 0 } : { questionId: other.id, version: other.version, level: 0 }));
    expect((await call(f, "friend-finish", { answers: swapped, words: W(1) })).status).toBe(400);
    await finishRound(f, body.round, { words: W(1) });
    const next = (await call(f, "friend-round")).body.round;
    expect(next).toHaveLength(24);
    expect(next.some((q: { id: string }) => issued.has(q.id))).toBe(false);
    expect((await finishRound(f, next, { words: W2(1) })).status).toBe(200);
    expect(f.sessions[0]).toMatchObject({ words: W(1) });
    expect(f.sessions[0].answers).toHaveLength(56);
  });
  it("세션은 주인 · 기기마다 하나(테스트를 옮겨도) · 다른 테스트 묶음을 받아 두고 이 테스트로 오면 이 테스트 묶음을 새로 낸다 · 단어는 테스트마다 따로(MEASURE-01 4)", async () => {
    const f = fakeStore();
    const r1 = (await call(f, "friend-start", { closeness: 2 })).body.round as Q[];
    expectFacetRound(r1, 1, 4);
    // ① 묶음 답을 ③ 끝내기로 보냄(낸 묶음이 이 테스트 것이 아님): 저장 없이 400 — 200으로 조용히 넘기지 않는다.
    const a1 = r1.map((q, i) => ({ questionId: q.id, version: q.version, level: 3, t: i + 1 }));
    expect(await call(f, "friend-finish", { answers: a1, words: W(3), test: 3 })).toMatchObject({ status: 400, body: { code: "ANSWER_INVALID" } });
    expect(f.sessions[0].answers).toEqual([]);
    // ① 묶음을 받아 두고 ③으로 옴: ③ 25를 새로 낸다(① 묶음을 돌려주지 않는다).
    const r3 = await call(f, "friend-round", { test: 3 });
    expect(r3.body.test).toBe(3);
    expectFacetRound(r3.body.round, 3, 5);
    expect(f.sessions[0].round).toEqual(r3.body.round.map((q: Q) => q.id));
    // ③ 묶음은 ① 단어를 받지 않는다(③ 묶음 단어만).
    f.tick(25);
    const a3 = r3.body.round.map((q: Q, i: number) => ({ questionId: q.id, version: q.version, level: 3, t: (i + 1) * f.step() }));
    expect((await call(f, "friend-finish", { answers: a3, words: W(1), test: 3 })).body.code).toBe("WORDS_INVALID");
    const d3 = await finishRound(f, r3.body.round, { test: 3 });
    // ③은 성향마다 5문항 — 친구 한 명으로는 성향마다 5개라 6개(FACET_OPEN_ANSWERS)에 하나씩 모자란다(남은 5).
    expect(d3.body).toMatchObject({ test: 3, remaining: 5, full: false, session: { asked: 25, stage: 1, next: 0, canMore: false, rounds: 1, finished: [3], words: W(3) } });
    // ①로 돌아오면 ① 첫 묶음을 새로 낸다(아직 ① 답 없음 — 32).
    const back = await call(f, "friend-round", { test: 1 });
    expectFacetRound(back.body.round, 1, 4);
    expect(back.body.session).toMatchObject({ asked: 0, stage: 1, next: 32, rounds: 0, finished: [3], words: [] });
    await finishRound(f, back.body.round, { test: 1 });
    expect(f.sessions).toHaveLength(1);
    expect(f.sessions[0].words).toEqual([...W(3), ...W(1)]);
    expect((await call(f, "friend", { test: 1 })).body.session).toMatchObject({ asked: 32, stage: 2, words: W(1) });
    expect((await call(f, "friend", { test: 3 })).body.session).toMatchObject({ asked: 25, stage: 2, words: W(3) });
    expect((await call(f, "friend", { test: 2 })).body.session).toMatchObject({ asked: 0, stage: 2, next: 24, words: [] });
  });
  it("답 시각: 묶음을 낸 시각부터 받은 시각 사이 — 기기가 보낸 간격이 그 창보다 길면 줄이고, 없으면 고르게(시각은 문항 통계 · 순서에만 — 너무 빠른 묶음 판정은 MEASURE-01에서 없앴다)", () => {
    const list = Array.from({ length: 17 }, (_, i) => ({ questionId: `q${i}`, t: (i + 1) * 60_000 }));
    const at = stampRound(list, 1000, 9000).map(a => a.at);
    expect(Math.max(...at)).toBe(9000);
    expect(at.every((x, i) => x >= 1000 && (i === 0 || x >= at[i - 1]))).toBe(true);
    // 32문항이 창(10초 미만)보다 긴 간격을 보내도 창 안으로 줄인다(마지막 답 = 받은 시각).
    const many = Array.from({ length: 32 }, (_, i) => ({ questionId: `q${i}`, t: (i + 1) * 60_000 }));
    const squeezed = stampRound(many, 0, 9_999).map(a => a.at);
    expect(squeezed.every((x, i) => x >= 0 && x <= 9_999 && (i === 0 || x >= squeezed[i - 1]))).toBe(true);
    expect(squeezed[31]).toBe(9_999);
    expect(squeezed[0]).toBe(Math.round(60_000 * (9_999 / (32 * 60_000))));
    const even = stampRound(list.map(x => ({ ...x, t: null })), 0, 17_000).map(a => a.at);
    expect(even[0]).toBe(1000);
    expect(even[16]).toBe(17_000);
    const honest = stampRound(list.map((x, i) => ({ ...x, t: i * 1500 })), 0, 60_000).map(a => a.at);
    expect(honest[16]).toBe(24_000);
    expect(roundAnswers([{ questionId: "soc-3", version: 1, level: 3, t: -5 }], ["soc-3"])).toEqual([{ questionId: "soc-3", version: 1, level: 3, t: null }]);
  });
  it("한 사람 최대 129(다섯 묶음 ① 32 · 24 · ② 24 · 24 · ③ 25), 그 뒤 새 문항은 없다 · stage = 테스트 합 · finished = 다 답한 테스트(MEASURE-01 6)", async () => {
    const f = fakeStore();
    const sizes: number[] = [], stages: number[] = [];
    let { body } = await call(f, "friend-start", { closeness: 3 });
    for (const t of [1, 2, 3] as const) {
      if (t !== 1) body = (await call(f, "friend-round", { test: t })).body;
      for (let k = 0; k < testOf(t).rounds.length; k++) {
        expectFacetRound(body.round, t, testOf(t).rounds[k]);
        sizes.push(body.round.length);
        const done = await finishRound(f, body.round, { test: t });
        stages.push(done.body.session.stage);
        body = (await call(f, "friend-round", { test: t })).body;
      }
      expect(body).toMatchObject({ code: "ROUND_DONE", round: [] });
    }
    expect(sizes).toEqual([32, 24, 24, 24, 25]);
    expect(stages).toEqual([1, 2, 3, 4, 5]);
    expect(f.sessions[0].answers).toHaveLength(129);
    expect(f.sessions[0].rounds).toBe(5);
    expect(f.sessions[0].words).toEqual([...W(1), ...W(2), ...W(3)]);
    const done = { stage: 5, next: 0, canMore: false, finished: [1, 2, 3] };
    expect((await call(f, "friend", { test: 1 })).body).toMatchObject({ remaining: 0, full: true, session: { ...done, asked: 56, rounds: 2, words: W(1) } });
    expect((await call(f, "friend", { test: 2 })).body).toMatchObject({ remaining: 0, full: true, session: { ...done, asked: 48, rounds: 2, words: W(2) } });
    // ③은 성향마다 5문항이라 친구 한 명으로는 성향마다 5개 — 6개 기준에 하나씩 모자란다(남은 5 · 다 열림 아님).
    expect((await call(f, "friend", { test: 3 })).body).toMatchObject({ remaining: 5, full: false, session: { ...done, asked: 25, rounds: 1, words: W(3) } });
  });
  it("끝내기: 단어 3개 · 일치율 하나만(5단위, 주인 답 없음) — 싱크로율 · 한 줄 · 답 수 · 하늘은 없음(MAIN-02: 하늘 화면을 뺐다)", async () => {
    const f = fakeStore();
    const other = (await call(f, "friend-start", { closeness: 2 }, { device: dev("x") })).body;
    await finishRound(f, other.round, { device: dev("x") });
    const { body } = await call(f, "friend-start", { closeness: 2 });
    expect((await call(f, "friend-finish", { answers: [], words: W(1).slice(0, 2) })).status).toBe(400);
    const done = (await finishRound(f, body.round, { level: i => (i % 2 ? 3 : 2) })).body;
    expect(done.agreement % 5).toBe(0);
    // 주인 3 · 친구 2와 3을 번갈아(문항 일치 67 · 100) — 32문항이 4성향 × 8에 나뉘어 성향마다 83.5 → 5단위 85.
    expect(done.agreement).toBeGreaterThanOrEqual(80);
    expect(done.agreement).toBeLessThan(100);
    expect(done.agreement).toBe(85);
    expect(done).not.toHaveProperty("sky");
    expect(JSON.stringify(done)).not.toMatch(/"level"|questionId|x{64}/);
  });
  it("일치율은 그 테스트 답으로(MEASURE-01): ① 다 같음 100 · ② 다 반대 0이 섞이지 않는다 · 그 테스트 실제 답 12개부터", async () => {
    const f = fakeStore();
    const r1 = (await call(f, "friend-start", { closeness: 2 })).body.round as Q[];
    expect((await finishRound(f, r1, { level: () => 3 })).body.agreement).toBe(100);
    const r2 = (await call(f, "friend-round", { test: 2 })).body.round as Q[];
    expect((await finishRound(f, r2, { level: () => 0, test: 2 })).body.agreement).toBe(0);
    expect((await call(f, "friend", { test: 1 })).body.agreement).toBe(100);
    expect((await call(f, "friend", { test: 2 })).body.agreement).toBe(0);
    // 다른 테스트 답이 많아도 그 테스트 답이 11개면 일치율 없음 · 12개부터.
    const with3 = (n: number) => ({ id: "z", closeness: 2 as Closeness, answers: [...testQuestions(1).slice(0, 32), ...testQuestions(3).slice(0, n)].map(q => ({ questionId: q.id, version: q.version, level: 3 as Level })) });
    expect(friendAgreement(f.self, with3(11), 3)).toBeNull();
    expect(friendAgreement(f.self, with3(12), 3)).toBe(100);
    expect(friendAgreement(f.self, with3(11), 1)).toBe(100);
  });
  it("일치율로 주인 답을 알아낼 수 없다(감사 B1): 실제 답 12개 미만(옛 빈 답 데이터)이면 일치율 없음 · 다시 하기는 하루 3번", async () => {
    const f = fakeStore({ ownerLevel: id => (id.endsWith("-1") ? 1 : 2) as Level });
    let { body } = await call(f, "friend-start", { closeness: 1 });
    for (let k = 0; k < RESET_PER_DAY; k++) {
      expect((await finishRound(f, body.round, { level: () => 0 })).status).toBe(200);
      body = (await call(f, "friend-reset", { closeness: 1 })).body;
      expect(body.round).toHaveLength(32);
    }
    // R6(21.2 d): 새 답에는 빈 값이 없다 — 이미 저장된 옛 빈 답(시험 데이터)은 계산이 깨지지 않고 B1 규칙 그대로(실제 답 1개 → 일치율 없음).
    const legacy = { id: "y", closeness: 1 as Closeness, answers: MAIN_QUESTIONS.slice(0, 17).map((q, i) => ({ questionId: q.id, version: q.version, level: (i === 0 ? 0 : null) as Level | null })) };
    expect(friendAgreement(f.self, legacy)).toBeNull();
    const blocked = await call(f, "friend-reset", { closeness: 1 });
    expect(blocked).toMatchObject({ status: 429, body: { error: LIMITED_MESSAGE } });
    // 5단위: 정확한 값 대신 가까운 5의 배수.
    const exact = { id: "x", closeness: 2 as Closeness, answers: MAIN_QUESTIONS.slice(0, 17).map(q => ({ questionId: q.id, version: q.version, level: (q.id.endsWith("-1") ? 2 : 2) as Level })) };
    expect(friendAgreement(f.self, exact)! % 5).toBe(0);
  });
  it("빠른 묶음도 그대로 센다(MEASURE-01 — 너무 빠른 묶음 무효를 없앰): 32개를 0.32초에 끝내도 주인 집계 · 남은 개수에 들어간다 · 옛 무효 묶음의 답(DB에 남은 voided 행)은 계속 빠진다", async () => {
    const f = fakeStore();
    const { body } = await call(f, "friend-start", { closeness: 2 });
    f.speed(10); // 32개가 0.32초
    const fast = await finishRound(f, body.round);
    expect(fast.status).toBe(200);
    expect(f.sessions[0].answers).toHaveLength(32);
    expect(f.sessions[0].voided).toEqual([]);
    expect(f.sessions[0].void).toBe(false);
    expect(fast.body).toMatchObject({ remaining: 42 - 4 * 6, session: { asked: 32, stage: 1, next: 24, canMore: true } });
    expect(fast.body.agreement).toBe(100);
    expect((await call(f, "friend", {}, { device: dev("z") })).body.remaining).toBe(42 - 4 * 6);
    // 다음 묶음도 빠르게 — 그대로 센다(① 다 열림).
    const next = (await call(f, "friend-round")).body.round as Q[];
    await finishRound(f, next, { words: null });
    expect((await call(f, "friend", {}, { device: dev("z") })).body).toMatchObject({ remaining: 0, full: true });
    // 옛 무효 묶음(MAIN-03 9 때 저장된 voided 행): 주인 집계(board)는 계속 뺀다 — 다시 하기는 그 답도 지운다.
    f.sessions[0].voided = f.sessions[0].answers.slice(0, 32).map(a => a.questionId);
    expect((await call(f, "friend", {}, { device: dev("z") })).body.remaining).toBe(4 * 6);
    const again = await call(f, "friend-reset", { closeness: 2 });
    expect(f.sessions[0]).toMatchObject({ answers: [], voided: [] });
    await finishRound(f, again.body.round);
    expect((await call(f, "friend", {}, { device: dev("z") })).body.remaining).toBe(42 - 4 * 6);
  });
  it("다시 하기: 이전 답 · 단어를 모든 테스트에서 지우고 같은 은하로 처음부터, 친밀도 다시", async () => {
    const f = fakeStore();
    const { body } = await call(f, "friend-start", { closeness: 1 });
    await finishRound(f, body.round, { words: W(1) });
    const r2 = (await call(f, "friend-round", { test: 2 })).body.round as Q[];
    await finishRound(f, r2, { test: 2 });
    expect(f.sessions[0].words).toEqual([...W(1), ...W(2)]);
    const seed = f.sessions[0].galaxySeed;
    const r = await call(f, "friend-reset", { closeness: 3 });
    expect(r.body.round).toHaveLength(32);
    expect(r.body.session).toMatchObject({ asked: 0, stage: 0, rounds: 0, finished: [], words: [] });
    expect(f.sessions[0]).toMatchObject({ galaxySeed: seed, closeness: 3 as Closeness, words: null, answers: [] });
    expect((await call(f, "friend", { test: 2 })).body.session).toMatchObject({ asked: 0, stage: 0, next: 24, words: [] });
  });
  it("로그인한 친구는 다른 기기에서도 같은 세션", async () => {
    const f = fakeStore();
    await call(f, "friend-start", { closeness: 2 }, { device: dev("p"), userId: "friend-9" });
    expect((await call(f, "friend", {}, { device: dev("q"), userId: "friend-9" })).body.session).not.toBeNull();
  });
  it("폭주 제한: 한 기기 · 한 IP 횟수를 넘으면 429(남에게 피해 가는 폭주만)", async () => {
    const f = fakeStore();
    const { body } = await call(f, "friend-start", { closeness: 2 });
    for (let i = 0; i < RATE.finish.dev; i++) await f.store.rateHit(rateKey("finish", "dev", dev("d")), 3600);
    expect((await finishRound(f, body.round)).status).toBe(429);
    expect(f.sessions[0].answers).toHaveLength(0);
    const g = fakeStore();
    for (let i = 0; i < RATE.start.ip; i++) await g.store.rateHit(rateKey("start", "ip", "1.2.3.4"), 3600);
    expect((await call(g, "friend-start", { closeness: 2 }, { device: dev("n"), ip: "1.2.3.4" })).status).toBe(429);
  });
  it("새 세션 상한(감사 B2): 같은 IP → 같은 주인 1시간 10개 · 주인 한 명 1시간 60개 · 안내는 「잠시 뒤에 다시 해 주세요」", async () => {
    const f = fakeStore();
    for (let i = 0; i < NEW_SESSION_LIMIT.ipOwner; i++) expect((await call(f, "friend-start", { closeness: 1 }, { device: `${i}`.padStart(64, "a"), ip: "9.9.9.9" })).status).toBe(200);
    expect(await call(f, "friend-start", { closeness: 1 }, { device: dev("b"), ip: "9.9.9.9" })).toMatchObject({ status: 429, body: { error: LIMITED_MESSAGE } });
    expect((await call(f, "friend-start", { closeness: 1 }, { device: dev("c"), ip: "8.8.8.8" })).status).toBe(200);
    const g = fakeStore();
    for (let i = 0; i < NEW_SESSION_LIMIT.owner; i++) expect((await call(g, "friend-start", { closeness: 1 }, { device: `${i}`.padStart(64, "e"), ip: `10.0.0.${i}` })).status).toBe(200);
    expect((await call(g, "friend-start", { closeness: 1 }, { device: dev("f"), ip: "10.0.1.1" })).status).toBe(429);
    expect(g.sessions).toHaveLength(NEW_SESSION_LIMIT.owner);
  });
  it("랜딩 열기도 기기 · IP 제한(감사 R2)", async () => {
    const f = fakeStore();
    for (let i = 0; i < RATE.view.dev; i++) await f.store.rateHit(rateKey("view", "dev", dev("v")), 3600);
    expect((await call(f, "friend", {}, { device: dev("v") })).status).toBe(429);
    expect((await call(f, "friend", {}, { device: dev("w") })).status).toBe(200);
  });
  it("제한 열쇠는 서버 비밀값 HMAC(감사 R1): 원래 값이 안 보이고, 비밀값이 다르면 다르다", () => {
    const k = rateKey("start", "ip", "1.2.3.4");
    expect(k).toMatch(/^start:ip:[0-9a-f]{32}$/);
    expect(k).not.toContain("1.2.3.4");
    expect(keyedHex("rate", "1.2.3.4", { REPORT_ADMIN_SECRET: "a" })).not.toBe(keyedHex("rate", "1.2.3.4", { REPORT_ADMIN_SECRET: "b" }));
  });
});

describe("첫 친구 답 세기(R9 24.4)", () => {
  const harness = (f: ReturnType<typeof fakeStore>, funnel: FriendCtx["funnel"]) => {
    const go = async (action: string, body: Record<string, unknown>, device: string) => {
      const r = await handleFriend({ body: { handle: "minji", ...body }, query: new URLSearchParams("handle=minji"), deviceHash: device, ip: null, userId: null, store: f.store, json, withDevice: x => x, now: f.now, funnel }, action);
      return { status: r.status, body: await r.json() };
    };
    const finish = async (device: string, round: Q[], words: number[] | null, test?: TestId) => {
      f.tick(round.length);
      return go("friend-finish", { answers: round.map((q, i) => ({ questionId: q.id, version: q.version, level: 3, t: (i + 1) * f.step() })), ...(words ? { words } : {}), ...(test ? { test } : {}) }, device);
    };
    return { go, finish };
  };
  it("이 주인에게 끝낸 친구 답이 처음 생길 때 한 번만 m_friend_first(유입 direct) — 같은 친구 다음 회차 · 다른 테스트 · 두 번째 친구는 세지 않음", async () => {
    const f = fakeStore(), funnel = vi.fn(), { go, finish } = harness(f, funnel);
    const a = (await go("friend-start", { closeness: 2 }, dev("a"))).body.round;
    expect(funnel).not.toHaveBeenCalled();
    expect((await finish(dev("a"), a, W(1))).status).toBe(200);
    expect(funnel.mock.calls).toEqual([[["m_friend_first"], "owner-1", { direct: true }]]);
    const a2 = (await go("friend-round", {}, dev("a"))).body.round;
    expect((await finish(dev("a"), a2, null)).status).toBe(200);
    const a3 = (await go("friend-round", { test: 3 }, dev("a"))).body.round;
    expect((await finish(dev("a"), a3, W(3), 3)).status).toBe(200);
    const b = (await go("friend-start", { closeness: 1, test: 2 }, dev("b"))).body.round;
    expect((await finish(dev("b"), b, W(2), 2)).status).toBe(200);
    expect(funnel).toHaveBeenCalledTimes(1);
  });
  it("빠른 묶음도 첫 친구 답으로 센다(MEASURE-01 — 무효 없음) · 옛 무효 묶음의 답만 있는 주인은 아직 첫 친구 답이 없다 — 그다음 센 묶음에서 한 번", async () => {
    const f = fakeStore(), funnel = vi.fn(), { go, finish } = harness(f, funnel);
    // 옛 무효 묶음만 남은 친구(답이 모두 voided · 단어 없음): 주인 집계에 없다.
    const old = (await call(f, "friend-start", { closeness: 2 }, { device: dev("o") })).body.round as Q[];
    await finishRound(f, old, { device: dev("o"), words: null });
    f.sessions[0].voided = f.sessions[0].answers.map(a => a.questionId);
    f.speed(10);
    expect((await finish(dev("a"), (await go("friend-start", { closeness: 2 }, dev("a"))).body.round, null)).status).toBe(200);
    expect(funnel.mock.calls).toEqual([[["m_friend_first"], "owner-1", { direct: true }]]);
    f.speed(2000);
    expect((await finish(dev("a"), (await go("friend-round", {}, dev("a"))).body.round, null)).status).toBe(200);
    expect(funnel).toHaveBeenCalledTimes(1);
  });
});
