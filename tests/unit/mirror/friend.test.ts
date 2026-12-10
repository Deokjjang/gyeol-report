// 친구 흐름 서버(handleFriend): 랜딩 · 주인 기기 · 답 받기 꺼짐 · 시작(다양한 은하) · 한 번 17 · 잘 모르겠어요 · 85 상한 · 끝내기(일치) · 무효 · 다시 하기 · 익명.
// 감사 01 반영: 낸 문항만 받기 · 일치율 12개부터 5단위 · 다시 하기 하루 3번 · 끝낼 때 무효 · 새 세션 상한 · 하늘 한 줄 3문항부터 방향만 · 랜딩 제한 · 빈 세션 하늘 제외.
// R4 답 3: 답은 한 번(17문항)을 끝낼 때 friend-finish로 한꺼번에(끝내지 않은 답은 기기에만) · 답 시각은 서버가 회차를 낸 시각부터 받은 시각 사이로.
import { NextResponse } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { CORE_FACETS, EXTRA_QUESTIONS, MAIN_QUESTIONS, QUESTION_BY_ID, QUESTIONS } from "../../../src/data/mirror/questions";
import {
  diffLine, friendAgreement, handleFriend, keyedHex, LIMITED_MESSAGE, NEW_SESSION_LIMIT, RATE, rateKey, RESET_PER_DAY, roundAnswers, skyView, skyGuide, stampRound, tooFast,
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
    // DB 읽기처럼 복사본(19.6 — 같은 객체를 돌려주면 저장 뒤 row.answers가 함께 바뀌어 답이 두 번 셈).
    friendSession: async (_o, d, linked) => { const x = sessions.find(s => s.device === d) ?? (linked ? sessions.find(s => s.linked === linked) ?? null : null); return x ? { ...x, answers: [...x.answers], round: x.round ? [...x.round] : x.round } : null; },
    createFriendSession: async (_o, closeness, device, linked, galaxySeed) => { const id = `s${sessions.length + 1}`; sessions.push({ id, closeness, galaxySeed, words: null, endedAt: null, round: null, roundAt: null, answers: [], device, linked, void: false }); return id; },
    setRound: async (id, ids) => { const s = sessions.find(x => x.id === id)!; s.round = ids; s.roundAt = clock; return true; },
    saveFriendRound: async (id, list) => {
      const s = sessions.find(x => x.id === id)!;
      for (const a of list) { const i = s.answers.findIndex(x => x.questionId === a.questionId); if (i >= 0) s.answers[i] = { ...a }; else s.answers.push({ ...a }); }
      return true;
    },
    finishFriendSession: async (id, words) => { const s = sessions.find(x => x.id === id)!; if (words) s.words = words; s.endedAt = "2026-11-30T00:00:00Z"; return true; },
    // 무효 표시는 다시 하기로 지우지 않는다(저장소와 같게).
    resetFriendSession: async (id, closeness) => { const s = sessions.find(x => x.id === id)!; s.answers = []; s.words = null; s.endedAt = null; s.round = null; s.roundAt = null; s.closeness = closeness; return true; },
    voidSession: async id => { sessions.find(x => x.id === id)!.void = true; },
    // 집계는 표시된 무효 + 답 시각으로 다시 거른다(mirror_owner_board와 같게).
    board: async (): Promise<BoardSession[]> => sessions.filter(s => !s.void && !tooFast(real(s))).map(s => ({ id: s.id, closeness: s.closeness, ownerDevice: false, galaxySeed: s.galaxySeed, words: s.words, endedAt: s.endedAt, asked: s.answers.length, answers: s.answers })),
    ownerSelf: async () => self,
    rateHit: async key => { const n = (hits.get(key) ?? 0) + 1; hits.set(key, n); return n; },
  };
  /** 사람이 17문항을 답하는 시간만큼 시계를 민다(한 문항 step ms). */
  return { store, sessions, self, speed: (ms: number) => { step = ms; }, tick: () => { clock += step * 17; }, now: () => clock, step: () => step };
}
const json = (body: object, status = 200) => NextResponse.json(body, { status });
type Who = { device?: string; userId?: string | null; ip?: string | null };
const call = async (f: ReturnType<typeof fakeStore>, action: string, body: Record<string, unknown> = {}, who: Who = {}) => {
  const r = await handleFriend({ body: { handle: "minji", ...body }, query: new URLSearchParams("handle=minji"), deviceHash: who.device ?? "d".repeat(64), ip: who.ip ?? null, userId: who.userId ?? null, store: f.store, json, withDevice: x => x, now: f.now }, action);
  return { status: r.status, body: await r.json() };
};
/** 한 번을 다 답하고 끝낸다(답은 끝낼 때 한꺼번에). words = 단어(첫 회차는 꼭). */
async function finishRound(f: ReturnType<typeof fakeStore>, round: { id: string; version: number }[], level: (i: number) => Level | null = () => 3, device?: string, words: number[] | null = [5, 6, 7]) {
  f.tick();
  const answers = round.map((q, i) => ({ questionId: q.id, version: q.version, level: level(i), t: (i + 1) * f.step() }));
  return call(f, "friend-finish", { answers, ...(words ? { words } : {}) }, { device });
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
    const again = await call(f, "friend-start", { closeness: 2 });
    expect(again.body.round).toBeUndefined();
    expect(again.body.session.closeness).toBe(2);
    // 첫 회차를 끝내기 전(받은 답 0)에 관계를 다시 고르면 그 관계로 바뀌고 새 한 번이 온다(조용히 무시하지 않는다).
    const changed = await call(f, "friend-start", { closeness: 3 });
    expect(changed.body.round).toHaveLength(17);
    expect(changed.body.session.closeness).toBe(3);
    expect(f.sessions).toHaveLength(1);
    // 한 번이라도 끝낸 뒤에는 그대로(다시 하기로만 바꾼다).
    await finishRound(f, changed.body.round);
    expect((await call(f, "friend-start", { closeness: 1 })).body.session.closeness).toBe(3);
  });
  it("MAIN-02: 친구는 주인이 끝낸 성향만 — 필수 60만 끝낸 주인이면 한 묶음 = 필수 12면마다 1문항, 5번이면 더 없음", async () => {
    const f = fakeStore();
    for (const q of EXTRA_QUESTIONS) f.self.delete(q.id);
    const facets = (round: { id: string }[]) => new Set(round.map(q => QUESTION_BY_ID.get(q.id)!.facet));
    let round = (await call(f, "friend-start", { closeness: 2 })).body.round as { id: string; version: number }[];
    expect(round).toHaveLength(12);
    expect(facets(round)).toEqual(new Set(CORE_FACETS));
    for (let i = 0; i < 5; i++) {
      expect((await finishRound(f, round, () => 3, undefined, i === 0 ? [5, 6, 7] : null)).status).toBe(200);
      if (i === 4) break;
      round = (await call(f, "friend-round")).body.round;
      expect(round).toHaveLength(12);
      expect(facets(round)).toEqual(new Set(CORE_FACETS));
    }
    expect((await call(f, "friend-round")).body.code).toBe("ROUND_DONE");
    expect((await call(f, "friend")).body.session).toMatchObject({ asked: 60, canMore: false });
    // 주인이 나머지를 마저 끝내면 그 면이 열린다(다음 묶음 = 새로 연 5면마다 1문항).
    for (const q of EXTRA_QUESTIONS) f.self.set(q.id, { questionId: q.id, version: q.version, level: 3 });
    const more = (await call(f, "friend-round")).body.round as { id: string }[];
    expect(more).toHaveLength(5);
    expect([...facets(more)].every(x => !CORE_FACETS.includes(x))).toBe(true);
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
    const ok = body.round.map((q: { id: string; version: number }) => ({ questionId: q.id, version: q.version, level: 2 }));
    const bad = async (answers: unknown) => (await call(f, "friend-finish", { answers, words: [1, 2, 3] })).status;
    expect(await bad(ok.slice(1))).toBe(400);
    expect(await bad([...ok, { questionId: "gain-1", version: 1, level: 3 }])).toBe(400);
    expect(await bad([ok[0], ...ok.slice(0, 16)])).toBe(400);
    expect(await bad(ok.map((a: object, i: number) => (i ? a : { ...a, version: 9 })))).toBe(400);
    expect(await bad(ok.map((a: object, i: number) => (i ? a : { ...a, level: 5 })))).toBe(400);
    expect(await bad(ok.map((a: object, i: number) => (i ? a : { ...a, level: null })))).toBe(400);
    expect(await bad(ok.map((a: object) => ({ ...a, level: null })))).toBe(400);
    expect(await bad(ok.map((a: object, i: number) => (i ? a : { ...a, questionId: "gain-1" })))).toBe(400);
    expect(f.sessions[0].answers).toHaveLength(0);
    // 19.5: 17개를 마친 회차는 단어 없이도 그때 센다(단어는 마지막에 한 번 — R4 「첫 회차에 단어 꼭」을 바꿈).
    expect((await finishRound(f, body.round, i => (i % 4) as Level, undefined, null)).status).toBe(200);
    expect(f.sessions[0].answers).toHaveLength(17);
    expect(f.sessions[0].answers.every(a => a.level !== null)).toBe(true);
    expect(f.sessions[0].words ?? null).toBeNull();
    expect((await call(f, "friend")).body.remaining).toBe(85 - 17);
    // 단어만 마지막에 한 번(남은 문항 없이) — 2개는 거절, 3개는 받는다.
    expect((await call(f, "friend-finish", { answers: [], words: [1, 2] })).status).toBe(400);
    expect((await call(f, "friend-finish", { answers: [], words: [1, 2, 3] })).status).toBe(200);
    expect(f.sessions[0].words).toEqual([1, 2, 3]);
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
    expect(f.sessions[0].answers).toHaveLength(17);
    const off = fakeStore();
    const started = await call(off, "friend-start", { closeness: 2 });
    (await off.store.ownerByHandle("minji"))!.receiving = false;
    const r = await finishRound(off, started.body.round);
    expect(r.status).toBe(409);
    expect(r.body).toMatchObject({ code: "NOT_RECEIVING" });
    expect(off.sessions[0].answers).toHaveLength(0);
  });
  it("서버가 낸 한 번의 문항만 받는다(감사 B1) · 다음 한 번은 새 문항 · 두 번째부터 단어는 처음 고른 그대로", async () => {
    const f = fakeStore();
    const { body } = await call(f, "friend-start", { closeness: 2 });
    const issued = new Set(body.round.map((q: { id: string }) => q.id));
    const other = MAIN_QUESTIONS.find(q => !issued.has(q.id))!;
    const swapped = body.round.map((q: { id: string; version: number }, i: number) => (i ? { questionId: q.id, version: q.version, level: 0 } : { questionId: other.id, version: other.version, level: 0 }));
    expect((await call(f, "friend-finish", { answers: swapped, words: [1, 2, 3] })).status).toBe(400);
    await finishRound(f, body.round, () => 3, undefined, [1, 2, 3]);
    const next = (await call(f, "friend-round")).body.round;
    expect(next).toHaveLength(17);
    expect(next.some((q: { id: string }) => issued.has(q.id))).toBe(false);
    expect((await finishRound(f, next, () => 3, undefined, null)).status).toBe(200);
    expect(f.sessions[0]).toMatchObject({ words: [1, 2, 3] });
    expect(f.sessions[0].answers).toHaveLength(34);
  });
  it("답 시각: 회차를 낸 시각부터 받은 시각 사이 — 기기가 보낸 간격이 그 창보다 길면 줄이고, 없으면 고르게", () => {
    const list = Array.from({ length: 17 }, (_, i) => ({ questionId: `q${i}`, t: (i + 1) * 60_000 }));
    const at = stampRound(list, 1000, 9000).map(a => a.at);
    expect(Math.max(...at)).toBe(9000);
    expect(at.every((x, i) => x >= 1000 && (i === 0 || x >= at[i - 1]))).toBe(true);
    expect(tooFast(at)).toBe(true);
    const even = stampRound(list.map(x => ({ ...x, t: null })), 0, 17_000).map(a => a.at);
    expect(even[0]).toBe(1000);
    expect(even[16]).toBe(17_000);
    const honest = stampRound(list.map((x, i) => ({ ...x, t: i * 1500 })), 0, 60_000).map(a => a.at);
    expect(honest[16]).toBe(24_000);
    expect(roundAnswers([{ questionId: "soc-3", version: 1, level: 3, t: -5 }], ["soc-3"])).toEqual([{ questionId: "soc-3", version: 1, level: 3, t: null }]);
  });
  it("한 사람 최대 85(다섯 번), 그 뒤 새 문항은 없다", async () => {
    const f = fakeStore();
    let { body } = await call(f, "friend-start", { closeness: 3 });
    for (let k = 0; k < 5; k++) { await finishRound(f, body.round); body = (await call(f, "friend-round")).body; }
    expect(body.round).toEqual([]);
    expect(f.sessions[0].answers).toHaveLength(85);
    expect((await call(f, "friend")).body).toMatchObject({ remaining: 0, full: true, session: { asked: 85, stage: 5, canMore: false } });
  });
  it("끝내기: 단어 3개 · 일치율 하나만(5단위, 주인 답 없음) · 하늘은 주인 하늘과 같은 목록 · 순서 · 무리 · 순위 · 답 색(19.6) — 싱크로율 · 한 줄 · 답 수는 없음", async () => {
    const f = fakeStore();
    const other = (await call(f, "friend-start", { closeness: 2 }, { device: dev("x") })).body;
    await finishRound(f, other.round, () => 3, dev("x"));
    const { body } = await call(f, "friend-start", { closeness: 2 });
    expect((await call(f, "friend-finish", { answers: [], words: [1, 2] })).status).toBe(400);
    const done = (await finishRound(f, body.round, i => (i % 2 ? 3 : 2))).body;
    expect(done.agreement % 5).toBe(0);
    expect(done.agreement).toBeGreaterThan(80);
    expect(done.agreement).toBeLessThan(100);
    // 도착 순서 그대로(앞 친구 → 내 몫), 내 몫은 mine으로 표시. 주인 하늘(skyView)과 같은 키 · 무리 · 순위.
    expect(done.sky.others.map((o: { seed: number; stage: number; mine?: boolean }) => [o.seed, o.stage, !!o.mine])).toEqual([[f.sessions[0].galaxySeed, 1, false], [f.sessions[1].galaxySeed, 1, true]]);
    for (const o of done.sky.others) { expect(Object.keys(o).sort()).toEqual(expect.arrayContaining(["group", "key", "palette", "rank", "seed", "stage"])); expect(o).not.toHaveProperty("agree"); expect(o).not.toHaveProperty("line"); expect(o).not.toHaveProperty("answered"); }
    expect(done.sky.others.map((o: { rank: number }) => o.rank).sort()).toEqual([0, 1]);
    expect(JSON.stringify(done)).not.toMatch(/"level"|questionId|x{64}/);
  });
  it("일치율로 주인 답을 알아낼 수 없다(감사 B1): 실제 답 12개 미만(옛 빈 답 데이터)이면 일치율 없음 · 다시 하기는 하루 3번", async () => {
    const f = fakeStore({ ownerLevel: id => (id.endsWith("-1") ? 1 : 2) as Level });
    let { body } = await call(f, "friend-start", { closeness: 1 });
    for (let k = 0; k < RESET_PER_DAY; k++) {
      expect((await finishRound(f, body.round, () => 0)).status).toBe(200);
      body = (await call(f, "friend-reset", { closeness: 1 })).body;
      expect(body.round).toHaveLength(17);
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
  it("사람이 불가능한 속도: 끝낼 때 무효 — 서버가 회차를 낸 뒤 8초 안에 17개가 오면, 다시 하기로도 안 풀린다(감사 B2)", async () => {
    const f = fakeStore();
    const { body } = await call(f, "friend-start", { closeness: 2 });
    f.speed(100);
    await finishRound(f, body.round);
    expect(f.sessions[0].void).toBe(true);
    expect((await call(f, "friend", {}, { device: dev("z") })).body).toMatchObject({ remaining: 85, sky: { others: [] } });
    const again = await call(f, "friend-reset", { closeness: 2 });
    f.speed(2000);
    await finishRound(f, again.body.round);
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
    await finishRound(f, body.round, () => 3, undefined, [1, 2, 3]);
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
    const of = (facet: string, level: Level | null, n = 5) => MAIN_QUESTIONS.filter(q => q.facet === facet).slice(0, n).map(q => ({ questionId: q.id, version: q.version, level }));
    const board: BoardSession[] = [
      { id: "secret-a", closeness: 3, ownerDevice: false, galaxySeed: 5, words: [1, 2, 3], endedAt: "2026-11-29T00:00:00Z", asked: 17, answers: [...of("soc", 3), ...of("emp", 3)] },
      { id: "secret-b", closeness: 1, ownerDevice: false, galaxySeed: 6, words: null, endedAt: "2026-12-01T00:00:00Z", asked: 34, answers: of("emp", 3) },
      { id: "me-dev", closeness: 2, ownerDevice: true, galaxySeed: 7, words: null, endedAt: null, asked: 5, answers: of("emp", 3) },
      { id: "only-skip", closeness: 2, ownerDevice: false, galaxySeed: 8, words: null, endedAt: null, asked: 17, answers: of("lead", null) },
    ];
    const v = skyView(self, board, "2026-11-30T00:00:00Z", true);
    expect(v.friends).toHaveLength(2);
    // 실제 답 10개 · 5개 → 친구별 일치 없음, 합 15개 → 전체 일치 없음(덕짱 3 답: 모든 화면이 같은 시점에 연다).
    expect(v.friends[0]).toMatchObject({ seed: 5, stage: 1, stageName: "성운", agree: null, line: "사교를 나보다 높게 봤어요", arrived: false });
    expect(v.friends[1]).toMatchObject({ stageName: "별", agree: null, line: null, arrived: true });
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

describe("첫 친구 답 세기(R9 24.4)", () => {
  it("이 주인에게 끝낸 친구 답이 처음 생길 때 한 번만 m_friend_first(유입 direct) — 같은 친구 다음 회차 · 두 번째 친구는 세지 않음", async () => {
    const f = fakeStore(), funnel = vi.fn();
    const go = async (action: string, body: Record<string, unknown>, device: string) => {
      const r = await handleFriend({ body: { handle: "minji", ...body }, query: new URLSearchParams("handle=minji"), deviceHash: device, ip: null, userId: null, store: f.store, json, withDevice: x => x, now: f.now, funnel }, action);
      return { status: r.status, body: await r.json() };
    };
    const finish = async (device: string, round: { id: string; version: number }[], words: number[] | null) => {
      f.tick();
      return go("friend-finish", { answers: round.map((q, i) => ({ questionId: q.id, version: q.version, level: 3, t: (i + 1) * f.step() })), ...(words ? { words } : {}) }, device);
    };
    const a = (await go("friend-start", { closeness: 2 }, dev("a"))).body.round;
    expect(funnel).not.toHaveBeenCalled();
    expect((await finish(dev("a"), a, [5, 6, 7])).status).toBe(200);
    expect(funnel.mock.calls).toEqual([[["m_friend_first"], "owner-1", { direct: true }]]);
    const a2 = (await go("friend-round", {}, dev("a"))).body.round;
    expect((await finish(dev("a"), a2, null)).status).toBe(200);
    const b = (await go("friend-start", { closeness: 1 }, dev("b"))).body.round;
    expect((await finish(dev("b"), b, [1, 2, 3])).status).toBe(200);
    expect(funnel).toHaveBeenCalledTimes(1);
  });
});
