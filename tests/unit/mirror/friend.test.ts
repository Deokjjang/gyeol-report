// 친구 흐름 서버(handleFriend): 랜딩 · 주인 기기 · 답 받기 꺼짐 · 시작(다양한 은하) · 한 번 17 · 잘 모르겠어요 · 85 상한 · 끝내기(일치) · 무효 · 다시 하기 · 익명.
// 감사 01 반영: 낸 문항만 받기 · 일치율 12개부터 5단위 · 다시 하기 하루 3번 · 저장 때 무효 · 새 세션 상한 · 하늘 한 줄 3문항부터 방향만 · 랜딩 제한 · 빈 세션 하늘 제외.
import { NextResponse } from "next/server";
import { describe, expect, it } from "vitest";
import { MAIN_QUESTIONS, QUESTION_BY_ID, QUESTIONS } from "../../../src/data/mirror/questions";
import {
  diffLine, friendAgreement, handleFriend, keyedHex, LIMITED_MESSAGE, NEW_SESSION_LIMIT, RATE, rateKey, RESET_PER_DAY, skyView, skyGuide, tooFast,
  type BoardSession, type FriendRow, type FriendStore, type OwnerRow,
} from "../../../src/lib/mirror/friend";
import type { Answer, Closeness, Level } from "../../../src/lib/mirror/measure";

const OWNER: OwnerRow = { userId: "owner-1", name: "민지", handle: "minji", receiving: true, galaxySeed: 777 };
type Row = FriendRow & { device: string; linked: string | null; void: boolean };
function fakeStore(opts: { receiving?: boolean; ownerDevices?: string[]; ownerLevel?: (id: string) => Level } = {}) {
  const owner = { ...OWNER, receiving: opts.receiving ?? true };
  const sessions: Row[] = [];
  const hits = new Map<string, number>();
  const self = new Map<string, Answer>(QUESTIONS.map(q => [q.id, { questionId: q.id, version: q.version, level: opts.ownerLevel?.(q.id) ?? 3 as Level }]));
  let clock = 1_000_000, step = 2000;
  const real = (s: Row) => s.answers.filter(a => a.level !== null).map(a => a.at);
  const store: FriendStore = {
    ownerByHandle: async h => (h === owner.handle ? owner : null),
    deviceOwnedBy: async d => (opts.ownerDevices ?? []).includes(d),
    friendSession: async (_o, d, linked) => sessions.find(s => s.device === d) ?? (linked ? sessions.find(s => s.linked === linked) ?? null : null),
    createFriendSession: async (_o, closeness, device, linked, galaxySeed) => { const id = `s${sessions.length + 1}`; sessions.push({ id, closeness, galaxySeed, words: null, endedAt: null, round: null, answers: [], device, linked, void: false }); return id; },
    setRound: async (id, ids) => { sessions.find(x => x.id === id)!.round = ids; return true; },
    saveFriendAnswer: async (id, qid, version, level) => {
      const s = sessions.find(x => x.id === id)!; clock += step;
      const i = s.answers.findIndex(a => a.questionId === qid), a = { questionId: qid, version, level, at: clock };
      if (i >= 0) s.answers[i] = a; else s.answers.push(a);
      return clock;
    },
    recentAnswerTimes: async (id, n) => real(sessions.find(x => x.id === id)!).sort((a, b) => b - a).slice(0, n),
    finishFriendSession: async (id, words) => { const s = sessions.find(x => x.id === id)!; s.words = words; s.endedAt = "2026-11-30T00:00:00Z"; return true; },
    // 무효 표시는 다시 하기로 지우지 않는다(저장소와 같게).
    resetFriendSession: async (id, closeness) => { const s = sessions.find(x => x.id === id)!; s.answers = []; s.words = null; s.endedAt = null; s.round = null; s.closeness = closeness; return true; },
    voidSession: async id => { sessions.find(x => x.id === id)!.void = true; },
    // 집계는 표시된 무효 + 답 시각으로 다시 거른다(mirror_owner_board와 같게).
    board: async (): Promise<BoardSession[]> => sessions.filter(s => !s.void && !tooFast(real(s))).map(s => ({ id: s.id, closeness: s.closeness, ownerDevice: false, galaxySeed: s.galaxySeed, words: s.words, endedAt: s.endedAt, asked: s.answers.length, answers: s.answers })),
    ownerSelf: async () => self,
    rateHit: async key => { const n = (hits.get(key) ?? 0) + 1; hits.set(key, n); return n; },
  };
  return { store, sessions, self, speed: (ms: number) => { step = ms; } };
}
const json = (body: object, status = 200) => NextResponse.json(body, { status });
type Who = { device?: string; userId?: string | null; ip?: string | null };
const call = async (f: ReturnType<typeof fakeStore>, action: string, body: Record<string, unknown> = {}, who: Who = {}) => {
  const r = await handleFriend({ body: { handle: "minji", ...body }, query: new URLSearchParams("handle=minji"), deviceHash: who.device ?? "d".repeat(64), ip: who.ip ?? null, userId: who.userId ?? null, store: f.store, json, withDevice: x => x }, action);
  return { status: r.status, body: await r.json() };
};
async function answerRound(f: ReturnType<typeof fakeStore>, round: { id: string; version: number }[], level: (i: number) => Level | null = () => 3, device?: string) {
  for (const [i, q] of round.entries()) expect((await call(f, "friend-answer", { questionId: q.id, version: q.version, level: level(i) }, { device })).status).toBe(200);
}
const dev = (c: string) => c.repeat(64);

describe("친구 흐름", () => {
  it("랜딩: 이름 · 남은 개수 · 주인 은하만(주인이 고른 답 · 계정 id · 시각 없음)", async () => {
    const f = fakeStore();
    const r = await call(f, "friend");
    expect(r.body).toMatchObject({ name: "민지", ownerDevice: false, receiving: true, remaining: 85, full: false, session: null, sky: { owner: 777, others: [] } });
    expect(JSON.stringify(r.body)).not.toMatch(/owner-1|answeredAt|startedAt|endedAt/);
    expect((await call(f, "friend", { handle: "nobody" })).status).toBe(404);
  });
  it("주인 기기 · 로그인한 주인 · 답 받기 꺼짐: 답을 받지 않는다", async () => {
    const own = fakeStore({ ownerDevices: [dev("o")] });
    expect((await call(own, "friend", {}, { device: dev("o") })).body.ownerDevice).toBe(true);
    expect((await call(own, "friend-start", { closeness: 2 }, { device: dev("o") })).status).toBe(409);
    expect((await call(own, "friend-start", { closeness: 2 }, { userId: "owner-1" })).body.code).toBe("OWNER_DEVICE");
    const off = fakeStore({ receiving: false });
    expect((await call(off, "friend-start", { closeness: 2 })).body.code).toBe("NOT_RECEIVING");
  });
  it("시작: 친밀도 필수 · 첫 한 번 17문항(면마다 1, 친구용 문장, 나만 아는 15 없음) · 한 기기는 한 주인에게 세션 하나", async () => {
    const f = fakeStore();
    expect((await call(f, "friend-start", { closeness: 4 })).status).toBe(400);
    const r = await call(f, "friend-start", { closeness: 2 });
    expect(r.body.round).toHaveLength(17);
    expect(new Set(r.body.round.map((q: { id: string }) => QUESTION_BY_ID.get(q.id)!.facet)).size).toBe(17);
    expect(r.body.round[0].situation).toContain("민지");
    expect(r.body.round.every((q: { id: string }) => QUESTION_BY_ID.get(q.id)!.friend)).toBe(true);
    expect(f.sessions[0].round).toEqual(r.body.round.map((q: { id: string }) => q.id));
    const again = await call(f, "friend-start", { closeness: 3 });
    expect(again.body.round).toBeUndefined();
    expect(again.body.session.closeness).toBe(2);
    expect(f.sessions).toHaveLength(1);
  });
  it("두 번째 친구의 은하는 첫 친구 · 주인과 다른 색 · 모양 쪽으로", async () => {
    const f = fakeStore();
    await call(f, "friend-start", { closeness: 2 }, { device: dev("a") });
    await call(f, "friend-start", { closeness: 2 }, { device: dev("b") });
    const [a, b] = f.sessions.map(s => s.galaxySeed);
    expect(a).not.toBe(b);
  });
  it("답: 잘 모르겠어요(null)는 점수에서 빠지고 · 나만 아는 문항은 거절 · ← 고치기는 덮어쓰기", async () => {
    const f = fakeStore();
    const { body } = await call(f, "friend-start", { closeness: 1 });
    expect((await call(f, "friend-answer", { questionId: "gain-1", version: 1, level: 3 })).status).toBe(400);
    expect((await call(f, "friend-answer", { questionId: body.round[0].id, version: 1, level: 5 })).status).toBe(400);
    await answerRound(f, body.round, i => (i < 5 ? null : 2));
    await call(f, "friend-answer", { questionId: body.round[5].id, version: 1, level: 0 });
    expect(f.sessions[0].answers).toHaveLength(17);
    expect((await call(f, "friend")).body.remaining).toBe(85 - 12);
  });
  it("답 하나 저장은 주인 하늘 전체(board)를 읽지 않는다(감사 R6) · 답 받기가 꺼지면 안내 문구와 함께 409", async () => {
    const f = fakeStore();
    const { body } = await call(f, "friend-start", { closeness: 2 });
    let boards = 0, sessions = 0;
    const board = f.store.board, friendSession = f.store.friendSession;
    f.store.board = async o => { boards++; return board(o); };
    f.store.friendSession = async (...a) => { sessions++; return friendSession(...a); };
    await answerRound(f, body.round.slice(0, 16));
    expect(boards).toBe(0);
    expect(sessions).toBe(16);
    expect(f.sessions[0].answers).toHaveLength(16);
    const off = fakeStore();
    const started = await call(off, "friend-start", { closeness: 2 });
    (await off.store.ownerByHandle("minji"))!.receiving = false;
    const r = await call(off, "friend-answer", { questionId: started.body.round[0].id, version: 1, level: 2 });
    expect(r.status).toBe(409);
    expect(r.body).toMatchObject({ code: "NOT_RECEIVING", error: "지금은 답을 받지 않고 있어요." });
  });
  it("서버가 낸 한 번의 문항만 받는다(감사 B1) · 이어서 하기는 같은 한 번의 남은 문항부터", async () => {
    const f = fakeStore();
    const { body } = await call(f, "friend-start", { closeness: 2 });
    const issued = new Set(body.round.map((q: { id: string }) => q.id));
    const other = MAIN_QUESTIONS.find(q => !issued.has(q.id))!;
    expect((await call(f, "friend-answer", { questionId: other.id, version: other.version, level: 0 })).status).toBe(400);
    await answerRound(f, body.round.slice(0, 10));
    const resume = (await call(f, "friend-round")).body.round.map((q: { id: string }) => q.id);
    expect(resume).toEqual(body.round.slice(10).map((q: { id: string }) => q.id));
    await answerRound(f, body.round.slice(10));
    const next = (await call(f, "friend-round")).body.round;
    expect(next).toHaveLength(17);
    expect(next.some((q: { id: string }) => issued.has(q.id))).toBe(false);
  });
  it("한 사람 최대 85(다섯 번), 그 뒤 새 문항은 거절", async () => {
    const f = fakeStore();
    let { body } = await call(f, "friend-start", { closeness: 3 });
    for (let k = 0; k < 5; k++) { await answerRound(f, body.round); body = (await call(f, "friend-round")).body; }
    expect(body.round).toEqual([]);
    expect(f.sessions[0].answers).toHaveLength(85);
    expect((await call(f, "friend")).body).toMatchObject({ remaining: 0, full: true, session: { asked: 85, stage: 5, canMore: false } });
  });
  it("끝내기: 단어 3개 · 일치율 하나만(5단위, 주인 답 없음) · 하늘의 다른 은하는 익명", async () => {
    const f = fakeStore();
    const other = (await call(f, "friend-start", { closeness: 2 }, { device: dev("x") })).body;
    await answerRound(f, other.round, () => 3, dev("x"));
    const { body } = await call(f, "friend-start", { closeness: 2 });
    await answerRound(f, body.round, i => (i % 2 ? 3 : 2));
    expect((await call(f, "friend-finish", { words: [1, 2] })).status).toBe(400);
    const done = (await call(f, "friend-finish", { words: [5, 6, 7] })).body;
    expect(done.agreement % 5).toBe(0);
    expect(done.agreement).toBeGreaterThan(80);
    expect(done.agreement).toBeLessThan(100);
    expect(done.sky.others).toEqual([{ seed: f.sessions[0].galaxySeed, stage: 1 }]);
    expect(JSON.stringify(done)).not.toMatch(/"level"|questionId|x{64}/);
  });
  it("일치율로 주인 답을 알아낼 수 없다(감사 B1): 실제 답 12개 미만이면 일치율 없음 · 다시 하기는 하루 3번", async () => {
    const f = fakeStore({ ownerLevel: id => (id.endsWith("-1") ? 1 : 2) as Level });
    let { body } = await call(f, "friend-start", { closeness: 1 });
    for (let k = 0; k < RESET_PER_DAY; k++) {
      // 한 문항만 답하고(나머지 잘 모르겠어요) 끝내기 → 일치율을 보내지 않는다.
      await answerRound(f, body.round, i => (i === 0 ? 0 : null));
      expect((await call(f, "friend-finish", { words: [5, 6, 7] })).body.agreement).toBeNull();
      body = (await call(f, "friend-reset", { closeness: 1 })).body;
      expect(body.round).toHaveLength(17);
    }
    const blocked = await call(f, "friend-reset", { closeness: 1 });
    expect(blocked).toMatchObject({ status: 429, body: { error: LIMITED_MESSAGE } });
    // 5단위: 정확한 값 대신 가까운 5의 배수.
    const exact = { id: "x", closeness: 2 as Closeness, answers: MAIN_QUESTIONS.slice(0, 17).map(q => ({ questionId: q.id, version: q.version, level: (q.id.endsWith("-1") ? 2 : 2) as Level })) };
    expect(friendAgreement(f.self, exact)! % 5).toBe(0);
  });
  it("사람이 불가능한 속도: 답을 저장할 때 무효 — 끝내기를 안 불러도, 다시 하기로도 안 풀린다(감사 B2)", async () => {
    const f = fakeStore();
    const { body } = await call(f, "friend-start", { closeness: 2 });
    f.speed(100);
    await answerRound(f, body.round);
    expect(f.sessions[0].void).toBe(true);
    expect((await call(f, "friend", {}, { device: dev("z") })).body).toMatchObject({ remaining: 85, sky: { others: [] } });
    const again = await call(f, "friend-reset", { closeness: 2 });
    f.speed(2000);
    await answerRound(f, again.body.round);
    expect(f.sessions[0].void).toBe(true);
    expect((await call(f, "friend", {}, { device: dev("z") })).body.remaining).toBe(85);
  });
  it("잘 모르겠어요를 빨리 누르는 건 무효가 아니다 · 무효 창은 실제 답 17개", () => {
    expect(tooFast(Array.from({ length: 17 }, (_, i) => i * 400))).toBe(true);
    expect(tooFast(Array.from({ length: 17 }, (_, i) => i * 600))).toBe(false);
    expect(tooFast(Array.from({ length: 16 }, (_, i) => i * 10))).toBe(false);
    expect(tooFast([...Array.from({ length: 10 }, (_, i) => i * 5000), ...Array.from({ length: 17 }, (_, i) => 100_000 + i * 100)])).toBe(true);
  });
  it("다시 하기: 이전 답 · 단어를 지우고 같은 은하로 처음부터, 친밀도 다시", async () => {
    const f = fakeStore();
    const { body } = await call(f, "friend-start", { closeness: 1 });
    await answerRound(f, body.round);
    await call(f, "friend-finish", { words: [1, 2, 3] });
    const seed = f.sessions[0].galaxySeed;
    const r = await call(f, "friend-reset", { closeness: 3 });
    expect(r.body.round).toHaveLength(17);
    expect(f.sessions[0]).toMatchObject({ galaxySeed: seed, closeness: 3 as Closeness, words: null, answers: [] });
  });
  it("로그인한 친구는 다른 기기에서도 같은 세션", async () => {
    const f = fakeStore();
    await call(f, "friend-start", { closeness: 2 }, { device: dev("p"), userId: "friend-9" });
    expect((await call(f, "friend", {}, { device: dev("q"), userId: "friend-9" })).body.session).not.toBeNull();
  });
  it("폭주 제한: 한 기기 · 한 IP 횟수를 넘으면 429(남에게 피해 가는 폭주만)", async () => {
    const f = fakeStore();
    const { body } = await call(f, "friend-start", { closeness: 2 });
    for (let i = 0; i < RATE.answer.dev; i++) await f.store.rateHit(rateKey("answer", "dev", dev("d")), 3600);
    expect((await call(f, "friend-answer", { questionId: body.round[0].id, version: 1, level: 2 })).status).toBe(429);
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
  it("하늘 안내 한 줄(설계본 표)", () => {
    // REDESIGN-01 5.4: 「많이 받을수록 더 정확해져요」는 친구 답 17개 전까지만.
    expect(skyGuide(true, 0)).toBe("많이 받을수록 더 정확해져요");
    expect(skyGuide(true, 16)).toBe("많이 받을수록 더 정확해져요");
    expect(skyGuide(true, 17)).toBeNull();
    expect(skyGuide(true, 90)).toBeNull();
    expect(skyGuide(false, 90)).toBe("지금은 답을 받지 않고 있어요.");
    expect(MAIN_QUESTIONS).toHaveLength(85);
  });

  it("하늘: 친구 은하(단계 이름 · 일치는 실제 답 12개부터 · 3문항 넘게 답한 면의 방향) · 전체 일치는 친구 답 17개부터 · 마지막 방문 뒤 온 은하 · 익명 키 · 주인 기기 · 빈 세션 제외", () => {
    const self = new Map(QUESTIONS.map(q => [q.id, { questionId: q.id, version: q.version, level: (q.facet === "soc" ? 0 : 3) as Level }]));
    const of = (facet: string, level: Level | null, n = 5) => MAIN_QUESTIONS.filter(q => q.facet === facet).slice(0, n).map(q => ({ questionId: q.id, version: 1, level }));
    const board: BoardSession[] = [
      { id: "secret-a", closeness: 3, ownerDevice: false, galaxySeed: 5, words: [1, 2, 3], endedAt: "2026-11-29T00:00:00Z", asked: 17, answers: [...of("soc", 3), ...of("emp", 3)] },
      { id: "secret-b", closeness: 1, ownerDevice: false, galaxySeed: 6, words: null, endedAt: "2026-12-01T00:00:00Z", asked: 34, answers: of("emp", 3) },
      { id: "me-dev", closeness: 2, ownerDevice: true, galaxySeed: 7, words: null, endedAt: null, asked: 5, answers: of("emp", 3) },
      { id: "only-skip", closeness: 2, ownerDevice: false, galaxySeed: 8, words: null, endedAt: null, asked: 17, answers: of("lead", null) },
    ];
    const v = skyView(self, board, "2026-11-30T00:00:00Z", true);
    expect(v.friends).toHaveLength(2);
    // 실제 답 10개 · 5개 → 친구별 일치 없음, 합 15개 → 전체 일치 없음(덕짱 3 답: 모든 화면이 같은 시점에 연다).
    expect(v.friends[0]).toMatchObject({ seed: 5, stage: 1, stageName: "별", agree: null, line: "사교를 나보다 높게 봤어요", arrived: false });
    expect(v.friends[1]).toMatchObject({ stageName: "성단", agree: null, line: null, arrived: true });
    expect(v.agreement).toBeNull();
    expect(JSON.stringify(v)).not.toMatch(/secret|closeness|2026-|\d+점/);
    expect(v.guide).toBe("많이 받을수록 더 정확해져요"); // 친구 답 10개(17개 전)
    const more = [...board, { id: "secret-c", closeness: 2 as const, ownerDevice: false, galaxySeed: 9, words: null, endedAt: null, asked: 17, answers: [...of("emp", 3), ...of("trust", 3), ...of("plan", 3, 2)] }];
    const w = skyView(self, more, "2026-11-30T00:00:00Z", true);
    expect(w.friends.map(f => f.agree)).toEqual([null, null, 100]);
    expect(w.agreement).toBeGreaterThan(0);
    expect(diffLine(self, { id: "x", closeness: 2, answers: of("emp", 3) })).toBeNull();
    // 그 면 답이 2개뿐이면 한 줄 없음(한 문항 답이 드러나지 않게, 감사 F1).
    expect(diffLine(self, { id: "y", closeness: 2, answers: of("soc", 3, 2) })).toBeNull();
    expect(diffLine(self, { id: "z", closeness: 2, answers: of("soc", 3, 3) })).toBe("사교를 나보다 높게 봤어요");
  });
});
