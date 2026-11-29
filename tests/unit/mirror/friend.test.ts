// 친구 흐름 서버(handleFriend): 랜딩 · 주인 기기 · 답 받기 꺼짐 · 시작(다양한 은하) · 한 번 17 · 잘 모르겠어요 · 85 상한 · 끝내기(일치) · 무효 · 다시 하기 · 익명.
import { NextResponse } from "next/server";
import { describe, expect, it } from "vitest";
import { MAIN_QUESTIONS, QUESTION_BY_ID, QUESTIONS } from "../../../src/data/mirror/questions";
import { diffLine, handleFriend, RATE, rateKey, skyView, skyGuide, type BoardSession, type FriendRow, type FriendStore, type OwnerRow } from "../../../src/lib/mirror/friend";
import type { Answer, Closeness, Level } from "../../../src/lib/mirror/measure";

const OWNER: OwnerRow = { userId: "owner-1", name: "민지", handle: "minji", receiving: true, galaxySeed: 777 };
function fakeStore(opts: { receiving?: boolean; ownerDevices?: string[] } = {}) {
  const owner = { ...OWNER, receiving: opts.receiving ?? true };
  const sessions: (FriendRow & { device: string; linked: string | null; void: boolean; clock: number })[] = [];
  const hits = new Map<string, number>();
  const self = new Map<string, Answer>(QUESTIONS.map(q => [q.id, { questionId: q.id, version: q.version, level: 3 as Level }]));
  let clock = 1_000_000;
  const store: FriendStore = {
    ownerByHandle: async h => (h === owner.handle ? owner : null),
    deviceOwnedBy: async d => (opts.ownerDevices ?? []).includes(d),
    friendSession: async (_o, d, linked) => sessions.find(s => s.device === d) ?? (linked ? sessions.find(s => s.linked === linked) ?? null : null),
    createFriendSession: async (_o, closeness, device, linked, galaxySeed) => { const id = `s${sessions.length + 1}`; sessions.push({ id, closeness, galaxySeed, words: null, endedAt: null, answers: [], device, linked, void: false, clock: 0 }); return id; },
    saveFriendAnswer: async (id, qid, version, level) => {
      const s = sessions.find(x => x.id === id)!; clock += 2000;
      const i = s.answers.findIndex(a => a.questionId === qid), a = { questionId: qid, version, level, at: clock };
      if (i >= 0) s.answers[i] = a; else s.answers.push(a);
      return true;
    },
    finishFriendSession: async (id, words) => { const s = sessions.find(x => x.id === id)!; s.words = words; s.endedAt = "2026-11-30T00:00:00Z"; return true; },
    resetFriendSession: async (id, closeness) => { const s = sessions.find(x => x.id === id)!; s.answers = []; s.words = null; s.endedAt = null; s.closeness = closeness; s.void = false; return true; },
    voidSession: async id => { sessions.find(x => x.id === id)!.void = true; },
    board: async (): Promise<BoardSession[]> => sessions.filter(s => !s.void).map(s => ({ id: s.id, closeness: s.closeness, ownerDevice: false, galaxySeed: s.galaxySeed, words: s.words, endedAt: s.endedAt, asked: s.answers.length, answers: s.answers })),
    ownerSelf: async () => self,
    rateHit: async key => { const n = (hits.get(key) ?? 0) + 1; hits.set(key, n); return n; },
  };
  return { store, sessions, speed: (ms: number) => { store.saveFriendAnswer = (async (id: string, qid: string, version: number, level: Level | null) => { const s = sessions.find(x => x.id === id)!; clock += ms; s.answers.push({ questionId: qid, version, level, at: clock }); return true; }) as FriendStore["saveFriendAnswer"]; } };
}
const json = (body: object, status = 200) => NextResponse.json(body, { status });
const call = async (f: ReturnType<typeof fakeStore>, action: string, body: Record<string, unknown> = {}, who: { device?: string; userId?: string | null } = {}) => {
  const r = await handleFriend({ body: { handle: "minji", ...body }, query: new URLSearchParams("handle=minji"), deviceHash: who.device ?? "d".repeat(64), ip: null, userId: who.userId ?? null, store: f.store, json, withDevice: x => x }, action);
  return { status: r.status, body: await r.json() };
};
async function answerRound(f: ReturnType<typeof fakeStore>, round: { id: string; version: number }[], level: (i: number) => Level | null = () => 3, device?: string) {
  for (const [i, q] of round.entries()) expect((await call(f, "friend-answer", { questionId: q.id, version: q.version, level: level(i) }, { device })).status).toBe(200);
}

describe("친구 흐름", () => {
  it("랜딩: 이름 · 남은 개수 · 주인 은하만(주인이 고른 답 · 계정 id · 시각 없음)", async () => {
    const f = fakeStore();
    const r = await call(f, "friend");
    expect(r.body).toMatchObject({ name: "민지", ownerDevice: false, receiving: true, remaining: 85, full: false, session: null, sky: { owner: 777, others: [] } });
    expect(JSON.stringify(r.body)).not.toMatch(/owner-1|answeredAt|startedAt|endedAt/);
    expect((await call(f, "friend", { handle: "nobody" })).status).toBe(404);
  });
  it("주인 기기 · 로그인한 주인 · 답 받기 꺼짐: 답을 받지 않는다", async () => {
    const own = fakeStore({ ownerDevices: ["o".repeat(64)] });
    expect((await call(own, "friend", {}, { device: "o".repeat(64) })).body.ownerDevice).toBe(true);
    expect((await call(own, "friend-start", { closeness: 2 }, { device: "o".repeat(64) })).status).toBe(409);
    expect((await call(own, "friend-start", { closeness: 2 }, { userId: "owner-1" })).body.code).toBe("OWNER_DEVICE");
    const off = fakeStore({ receiving: false });
    expect((await call(off, "friend-start", { closeness: 2 })).body.code).toBe("NOT_RECEIVING");
  });
  it("시작: 친밀도 필수 · 첫 한 번 17문항(면마다 1, 친구용 문장, 나만 아는 15 없음) · 같은 브라우저는 세션 하나", async () => {
    const f = fakeStore();
    expect((await call(f, "friend-start", { closeness: 4 })).status).toBe(400);
    const r = await call(f, "friend-start", { closeness: 2 });
    expect(r.body.round).toHaveLength(17);
    expect(new Set(r.body.round.map((q: { id: string }) => QUESTION_BY_ID.get(q.id)!.facet)).size).toBe(17);
    expect(r.body.round[0].situation).toContain("민지");
    expect(r.body.round.every((q: { id: string }) => QUESTION_BY_ID.get(q.id)!.friend)).toBe(true);
    await call(f, "friend-start", { closeness: 3 });
    expect(f.sessions).toHaveLength(1);
  });
  it("두 번째 친구의 은하는 첫 친구 · 주인과 다른 색 · 모양 쪽으로", async () => {
    const f = fakeStore();
    await call(f, "friend-start", { closeness: 2 }, { device: "a".repeat(64) });
    await call(f, "friend-start", { closeness: 2 }, { device: "b".repeat(64) });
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
  it("한 사람 최대 85(다섯 번), 그 뒤 새 문항은 거절", async () => {
    const f = fakeStore();
    let { body } = await call(f, "friend-start", { closeness: 3 });
    for (let k = 0; k < 5; k++) { await answerRound(f, body.round); body = (await call(f, "friend-round")).body; }
    expect(body.round).toEqual([]);
    expect(f.sessions[0].answers).toHaveLength(85);
    expect((await call(f, "friend")).body).toMatchObject({ remaining: 0, full: true, session: { asked: 85, stage: 5, canMore: false } });
  });
  it("끝내기: 단어 3개 · 일치율 하나만(주인 답 없음) · 하늘의 다른 은하는 익명", async () => {
    const f = fakeStore();
    const other = (await call(f, "friend-start", { closeness: 2 }, { device: "x".repeat(64) })).body;
    await answerRound(f, other.round, () => 3, "x".repeat(64));
    const { body } = await call(f, "friend-start", { closeness: 2 });
    await answerRound(f, body.round, i => (i % 2 ? 3 : 2));
    expect((await call(f, "friend-finish", { words: [1, 2] })).status).toBe(400);
    const done = (await call(f, "friend-finish", { words: [5, 6, 7] })).body;
    expect(done.agreement).toBeGreaterThan(80);
    expect(done.agreement).toBeLessThan(100);
    expect(done.sky.others).toEqual([{ seed: f.sessions[0].galaxySeed, stage: 1 }]);
    expect(JSON.stringify(done)).not.toMatch(/"level"|questionId|x{64}/);
  });
  it("사람이 불가능한 속도(한 번 8초 안)는 무효 — 개수에 안 들어간다", async () => {
    const f = fakeStore();
    const { body } = await call(f, "friend-start", { closeness: 2 });
    f.speed(100);
    await answerRound(f, body.round);
    await call(f, "friend-finish", { words: [1, 2, 3] });
    expect(f.sessions[0].void).toBe(true);
    expect((await call(f, "friend", {}, { device: "z".repeat(64) })).body.remaining).toBe(85);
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
    await call(f, "friend-start", { closeness: 2 }, { device: "p".repeat(64), userId: "friend-9" });
    expect((await call(f, "friend", {}, { device: "q".repeat(64), userId: "friend-9" })).body.session).not.toBeNull();
  });
  it("폭주 제한: 한 기기 · 한 IP 횟수를 넘으면 429(남에게 피해 가는 폭주만)", async () => {
    const f = fakeStore(), dev = "d".repeat(64);
    const { body } = await call(f, "friend-start", { closeness: 2 });
    for (let i = 0; i < RATE.answer.dev; i++) await f.store.rateHit(rateKey("answer", "dev", dev), 3600);
    expect((await call(f, "friend-answer", { questionId: body.round[0].id, version: 1, level: 2 })).status).toBe(429);
    const g = fakeStore();
    for (let i = 0; i < RATE.start.ip; i++) await g.store.rateHit(rateKey("start", "ip", "1.2.3.4"), 3600);
    const r = await handleFriend({ body: { handle: "minji", closeness: 2 }, query: new URLSearchParams(), deviceHash: "n".repeat(64), ip: "1.2.3.4", userId: null, store: g.store, json, withDevice: x => x }, "friend-start");
    expect(r.status).toBe(429);
  });
  it("하늘 안내 한 줄(설계본 표)", () => {
    expect(skyGuide(true, 0, 85)).toBe("가까운 사람 2~3명이면 충분해요. 85개가 모이면 비교 분석이 열려요.");
    expect(skyGuide(true, 20, 34)).toBe("비교 분석까지 34개");
    expect(skyGuide(true, 90, 0)).toBe("많이 받을수록 더 정확해져요.");
    expect(skyGuide(false, 90, 0)).toBe("지금은 답을 받지 않고 있어요.");
    expect(MAIN_QUESTIONS).toHaveLength(85);
  });

  it("하늘: 친구 은하(단계 이름 · 일치 · 가장 다르게 본 면) · 마지막 방문 뒤 온 은하 · 익명 키 · 주인 기기 제외", () => {
    const self = new Map(QUESTIONS.map(q => [q.id, { questionId: q.id, version: q.version, level: (q.facet === "soc" ? 0 : 3) as Level }]));
    const soc = MAIN_QUESTIONS.filter(q => q.facet === "soc").map(q => ({ questionId: q.id, version: 1, level: 3 as Level }));
    const emp = MAIN_QUESTIONS.filter(q => q.facet === "emp").map(q => ({ questionId: q.id, version: 1, level: 3 as Level }));
    const board: BoardSession[] = [
      { id: "secret-a", closeness: 3, ownerDevice: false, galaxySeed: 5, words: [1, 2, 3], endedAt: "2026-11-29T00:00:00Z", asked: 17, answers: [...soc, ...emp] },
      { id: "secret-b", closeness: 1, ownerDevice: false, galaxySeed: 6, words: null, endedAt: "2026-12-01T00:00:00Z", asked: 34, answers: emp },
      { id: "me-dev", closeness: 2, ownerDevice: true, galaxySeed: 7, words: null, endedAt: null, asked: 5, answers: emp },
    ];
    const v = skyView(self, board, "2026-11-30T00:00:00Z", true);
    expect(v.friends).toHaveLength(2);
    expect(v.friends[0]).toMatchObject({ seed: 5, stage: 1, stageName: "별", agree: 50, line: "사교를 나보다 100점 높게 봤어요", arrived: false });
    expect(v.friends[1]).toMatchObject({ stageName: "성단", agree: 100, line: null, arrived: true });
    expect(JSON.stringify(v)).not.toMatch(/secret|closeness|2026-/);
    expect(v.guide).toBe("비교 분석까지 75개");
    expect(diffLine(self, { id: "x", closeness: 2, answers: emp })).toBeNull();
  });
});
