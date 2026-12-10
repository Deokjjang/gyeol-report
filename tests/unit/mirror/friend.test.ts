// 친구 흐름 서버(handleFriend): 랜딩 · 주인 기기 · 답 받기 꺼짐 · 시작 · 묶음 20 · 20 · 20 · 25(MAIN-03 8) · 85 상한 · 끝내기(일치) · 묶음별 무효(MAIN-03 9) · 다시 하기 · 익명.
// 감사 01 반영: 낸 문항만 받기 · 일치율 12개부터 5단위 · 다시 하기 하루 3번 · 끝낼 때 무효 · 새 세션 상한 · 랜딩 제한(MAIN-02: 하늘 화면은 뺐다).
// R4 답 3: 답은 한 묶음을 끝낼 때 friend-finish로 한꺼번에(끝내지 않은 답은 기기에만) · 답 시각은 서버가 묶음을 낸 시각부터 받은 시각 사이로.
import { NextResponse } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { CORE_FACETS, EXTRA_QUESTIONS, MAIN_QUESTIONS, QUESTION_BY_ID, QUESTIONS } from "../../../src/data/mirror/questions";
import {
  friendAgreement, handleFriend, keyedHex, LIMITED_MESSAGE, NEW_SESSION_LIMIT, RATE, rateKey, RESET_PER_DAY, roundAnswers, stampRound,
  type BoardSession, type FriendRow, type FriendStore, type OwnerRow,
} from "../../../src/lib/mirror/friend";
import { roundTooFast, type Answer, type Closeness, type Level } from "../../../src/lib/mirror/measure";

const OWNER: OwnerRow = { userId: "owner-1", name: "민지", handle: "minji", receiving: true, galaxySeed: 777 };
/** voided = 너무 빠른 묶음으로 저장된 답의 문항 id(mirror_friend_answers.voided와 같게). */
type Row = FriendRow & { device: string; linked: string | null; void: boolean; voided: string[] };
function fakeStore(opts: { receiving?: boolean; ownerDevices?: string[]; ownerLevel?: (id: string) => Level } = {}) {
  const owner = { ...OWNER, receiving: opts.receiving ?? true };
  const sessions: Row[] = [];
  const hits = new Map<string, number>();
  const self = new Map<string, Answer>(QUESTIONS.map(q => [q.id, { questionId: q.id, version: q.version, level: opts.ownerLevel?.(q.id) ?? 3 as Level }]));
  let clock = 1_000_000, step = 2000;
  const store: FriendStore = {
    ownerByHandle: async h => (h === owner.handle ? owner : null),
    deviceOwnedBy: async d => (opts.ownerDevices ?? []).includes(d),
    // DB 읽기처럼 복사본(19.6 — 같은 객체를 돌려주면 저장 뒤 row.answers가 함께 바뀌어 답이 두 번 셈).
    friendSession: async (_o, d, linked) => { const x = sessions.find(s => s.device === d) ?? (linked ? sessions.find(s => s.linked === linked) ?? null : null); return x ? { ...x, answers: [...x.answers], round: x.round ? [...x.round] : x.round } : null; },
    createFriendSession: async (_o, closeness, device, linked, galaxySeed) => { const id = `s${sessions.length + 1}`; sessions.push({ id, closeness, galaxySeed, words: null, endedAt: null, round: null, roundAt: null, answers: [], device, linked, void: false, voided: [] }); return id; },
    setRound: async (id, ids) => { const s = sessions.find(x => x.id === id)!; s.round = ids; s.roundAt = clock; return true; },
    saveFriendRound: async (id, list, voided) => {
      const s = sessions.find(x => x.id === id)!;
      for (const a of list) { const i = s.answers.findIndex(x => x.questionId === a.questionId); if (i >= 0) s.answers[i] = { ...a }; else s.answers.push({ ...a }); }
      s.voided = [...s.voided.filter(q => !list.some(a => a.questionId === q)), ...(voided ? list.map(a => a.questionId) : [])];
      return true;
    },
    finishFriendSession: async (id, words) => { const s = sessions.find(x => x.id === id)!; if (words) s.words = words; s.endedAt = "2026-11-30T00:00:00Z"; return true; },
    // 다시 하기는 답(무효 묶음의 답 포함)을 지운다. 예전 세션 무효 표시(void)는 지우지 않는다(저장소와 같게).
    resetFriendSession: async (id, closeness) => { const s = sessions.find(x => x.id === id)!; s.answers = []; s.voided = []; s.words = null; s.endedAt = null; s.round = null; s.roundAt = null; s.closeness = closeness; return true; },
    // 집계는 세션 무효 표시와 무효 묶음의 답을 뺀다(20261211120000 mirror_owner_board와 같게).
    board: async (): Promise<BoardSession[]> => sessions.filter(s => !s.void).map(s => {
      const answers = s.answers.filter(a => !s.voided.includes(a.questionId));
      return { id: s.id, closeness: s.closeness, ownerDevice: false, galaxySeed: s.galaxySeed, words: s.words, endedAt: s.endedAt, asked: answers.length, answers };
    }),
    ownerSelf: async () => self,
    rateHit: async key => { const n = (hits.get(key) ?? 0) + 1; hits.set(key, n); return n; },
  };
  /** 사람이 n문항(기본 한 묶음 20)을 답하는 시간만큼 시계를 민다(한 문항 step ms). */
  return { store, sessions, self, speed: (ms: number) => { step = ms; }, tick: (n = 20) => { clock += step * n; }, now: () => clock, step: () => step };
}
const json = (body: object, status = 200) => NextResponse.json(body, { status });
type Who = { device?: string; userId?: string | null; ip?: string | null };
const call = async (f: ReturnType<typeof fakeStore>, action: string, body: Record<string, unknown> = {}, who: Who = {}) => {
  const r = await handleFriend({ body: { handle: "minji", ...body }, query: new URLSearchParams("handle=minji"), deviceHash: who.device ?? "d".repeat(64), ip: who.ip ?? null, userId: who.userId ?? null, store: f.store, json, withDevice: x => x, now: f.now }, action);
  return { status: r.status, body: await r.json() };
};
/** 한 묶음을 다 답하고 끝낸다(답은 끝낼 때 한꺼번에). words = 단어(첫 묶음 끝에 한 번). */
async function finishRound(f: ReturnType<typeof fakeStore>, round: { id: string; version: number }[], level: (i: number) => Level | null = () => 3, device?: string, words: number[] | null = [5, 6, 7]) {
  f.tick(round.length);
  const answers = round.map((q, i) => ({ questionId: q.id, version: q.version, level: level(i), t: (i + 1) * f.step() }));
  return call(f, "friend-finish", { answers, ...(words ? { words } : {}) }, { device });
}
const dev = (c: string) => c.repeat(64);

describe("친구 흐름", () => {
  it("랜딩: 이름 · 남은 개수 · 주인 은하만(주인이 고른 답 · 계정 id · 시각 없음)", async () => {
    const f = fakeStore();
    const r = await call(f, "friend");
    expect(r.body).toMatchObject({ name: "민지", ownerDevice: false, receiving: true, remaining: 85, full: false, session: null });
    expect(r.body).not.toHaveProperty("sky");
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
  it("시작: 친밀도 필수 · 첫 묶음 20문항(필수 12면이 모두 한 번 이상, 친구용 문장, 나만 아는 15 없음) · 한 기기는 한 주인에게 세션 하나", async () => {
    const f = fakeStore();
    expect((await call(f, "friend-start", { closeness: 4 })).status).toBe(400);
    const r = await call(f, "friend-start", { closeness: 2 });
    expect(r.body.round).toHaveLength(20);
    expect(new Set(r.body.round.map((q: { id: string }) => QUESTION_BY_ID.get(q.id)!.facet))).toEqual(new Set(CORE_FACETS));
    expect(r.body.session).toMatchObject({ asked: 0, stage: 0, next: 20, canMore: true });
    expect(r.body.round[0].situation).toContain("민지");
    expect(r.body.round.every((q: { id: string }) => QUESTION_BY_ID.get(q.id)!.friend)).toBe(true);
    expect(f.sessions[0].round).toEqual(r.body.round.map((q: { id: string }) => q.id));
    const again = await call(f, "friend-start", { closeness: 2 });
    expect(again.body.round).toBeUndefined();
    expect(again.body.session.closeness).toBe(2);
    // 첫 회차를 끝내기 전(받은 답 0)에 관계를 다시 고르면 그 관계로 바뀌고 새 한 번이 온다(조용히 무시하지 않는다).
    const changed = await call(f, "friend-start", { closeness: 3 });
    expect(changed.body.round).toHaveLength(20);
    expect(changed.body.session.closeness).toBe(3);
    expect(f.sessions).toHaveLength(1);
    // 한 번이라도 끝낸 뒤에는 그대로(다시 하기로만 바꾼다).
    await finishRound(f, changed.body.round);
    expect((await call(f, "friend-start", { closeness: 1 })).body.session.closeness).toBe(3);
  });
  it("MAIN-03 8: 필수 60만 끝낸 주인이면 묶음 20 · 20 · 20에서 끝(남은 개수 · 다 열림도 60 기준) · 주인이 25를 다 하면 마지막 25 한 묶음이 열린다", async () => {
    const f = fakeStore();
    for (const q of EXTRA_QUESTIONS) f.self.delete(q.id);
    const facets = (round: { id: string }[]) => new Set(round.map(q => QUESTION_BY_ID.get(q.id)!.facet));
    expect((await call(f, "friend")).body).toMatchObject({ remaining: 60, full: false });
    let round = (await call(f, "friend-start", { closeness: 2 })).body.round as { id: string; version: number }[];
    for (let i = 0; i < 3; i++) {
      expect(round).toHaveLength(20);
      expect(facets(round)).toEqual(new Set(CORE_FACETS));
      const done = await finishRound(f, round, () => 3, undefined, i === 0 ? [5, 6, 7] : null);
      expect(done.status).toBe(200);
      expect(done.body.session).toMatchObject({ asked: 20 * (i + 1), stage: i + 1, next: i < 2 ? 20 : 0, canMore: i < 2 });
      expect(done.body.remaining).toBe(60 - 20 * (i + 1));
      if (i === 2) break;
      round = (await call(f, "friend-round")).body.round;
    }
    expect((await call(f, "friend-round")).body.code).toBe("ROUND_DONE");
    expect((await call(f, "friend")).body).toMatchObject({ remaining: 0, full: true, session: { asked: 60, canMore: false } });
    // 일부만 답한 25는 열지 않는다(한 부분 단위).
    for (const q of EXTRA_QUESTIONS.slice(0, 10)) f.self.set(q.id, { questionId: q.id, version: q.version, level: 3 });
    expect((await call(f, "friend-round")).body.code).toBe("ROUND_DONE");
    // 주인이 25를 다 끝내면 그 5면이 열린다(다음 묶음 = 25 전부, 「25개 더 답하기」).
    for (const q of EXTRA_QUESTIONS) f.self.set(q.id, { questionId: q.id, version: q.version, level: 3 });
    expect((await call(f, "friend")).body).toMatchObject({ remaining: 25, full: false, session: { next: 25, canMore: true } });
    const more = (await call(f, "friend-round")).body.round as { id: string; version: number }[];
    expect(more).toHaveLength(25);
    expect([...facets(more)].every(x => !CORE_FACETS.includes(x))).toBe(true);
    expect((await finishRound(f, more, () => 3, undefined, null)).body).toMatchObject({ remaining: 0, full: true, session: { asked: 85, stage: 4, next: 0, canMore: false } });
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
    expect(await bad([ok[0], ...ok.slice(0, 19)])).toBe(400);
    expect(await bad(ok.map((a: object, i: number) => (i ? a : { ...a, version: 9 })))).toBe(400);
    expect(await bad(ok.map((a: object, i: number) => (i ? a : { ...a, level: 5 })))).toBe(400);
    expect(await bad(ok.map((a: object, i: number) => (i ? a : { ...a, level: null })))).toBe(400);
    expect(await bad(ok.map((a: object) => ({ ...a, level: null })))).toBe(400);
    expect(await bad(ok.map((a: object, i: number) => (i ? a : { ...a, questionId: "gain-1" })))).toBe(400);
    expect(f.sessions[0].answers).toHaveLength(0);
    // 19.5: 마친 묶음은 단어 없이도 그때 센다(단어는 첫 묶음 끝에 한 번 — 화면은 묶음을 보낸 뒤 단어를 따로 보낸다).
    expect((await finishRound(f, body.round, i => (i % 4) as Level, undefined, null)).status).toBe(200);
    expect(f.sessions[0].answers).toHaveLength(20);
    expect(f.sessions[0].answers.every(a => a.level !== null)).toBe(true);
    expect(f.sessions[0].words ?? null).toBeNull();
    expect((await call(f, "friend")).body.remaining).toBe(85 - 20);
    // 단어만 따로 한 번(남은 문항 없이) — 2개는 거절, 3개는 받는다.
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
    expect(f.sessions[0].answers).toHaveLength(20);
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
    expect(next).toHaveLength(20);
    expect(next.some((q: { id: string }) => issued.has(q.id))).toBe(false);
    expect((await finishRound(f, next, () => 3, undefined, [9, 10, 11])).status).toBe(200);
    expect(f.sessions[0]).toMatchObject({ words: [1, 2, 3] });
    expect(f.sessions[0].answers).toHaveLength(40);
  });
  it("답 시각: 묶음을 낸 시각부터 받은 시각 사이 — 기기가 보낸 간격이 그 창보다 길면 줄이고(속도 판정을 속일 수 없게), 없으면 고르게", () => {
    const list = Array.from({ length: 17 }, (_, i) => ({ questionId: `q${i}`, t: (i + 1) * 60_000 }));
    const at = stampRound(list, 1000, 9000).map(a => a.at);
    expect(Math.max(...at)).toBe(9000);
    expect(at.every((x, i) => x >= 1000 && (i === 0 || x >= at[i - 1]))).toBe(true);
    expect(roundTooFast(at, 1000)).toBe(true);
    const twenty = Array.from({ length: 20 }, (_, i) => ({ questionId: `q${i}`, t: (i + 1) * 60_000 }));
    expect(roundTooFast(stampRound(twenty, 0, 9_999).map(a => a.at), 0)).toBe(true);
    expect(roundTooFast(stampRound(twenty, 0, 10_000).map(a => a.at), 0)).toBe(false);
    const even = stampRound(list.map(x => ({ ...x, t: null })), 0, 17_000).map(a => a.at);
    expect(even[0]).toBe(1000);
    expect(even[16]).toBe(17_000);
    const honest = stampRound(list.map((x, i) => ({ ...x, t: i * 1500 })), 0, 60_000).map(a => a.at);
    expect(honest[16]).toBe(24_000);
    expect(roundAnswers([{ questionId: "soc-3", version: 1, level: 3, t: -5 }], ["soc-3"])).toEqual([{ questionId: "soc-3", version: 1, level: 3, t: null }]);
  });
  it("한 사람 최대 85(네 묶음 20 · 20 · 20 · 25), 그 뒤 새 문항은 없다", async () => {
    const f = fakeStore();
    let { body } = await call(f, "friend-start", { closeness: 3 });
    const sizes: number[] = [];
    for (let k = 0; k < 4; k++) { sizes.push(body.round.length); await finishRound(f, body.round); body = (await call(f, "friend-round")).body; }
    expect(sizes).toEqual([20, 20, 20, 25]);
    expect(body.round).toEqual([]);
    expect(f.sessions[0].answers).toHaveLength(85);
    expect((await call(f, "friend")).body).toMatchObject({ remaining: 0, full: true, session: { asked: 85, stage: 4, next: 0, canMore: false } });
  });
  it("끝내기: 단어 3개 · 일치율 하나만(5단위, 주인 답 없음) — 싱크로율 · 한 줄 · 답 수 · 하늘은 없음(MAIN-02: 하늘 화면을 뺐다)", async () => {
    const f = fakeStore();
    const other = (await call(f, "friend-start", { closeness: 2 }, { device: dev("x") })).body;
    await finishRound(f, other.round, () => 3, dev("x"));
    const { body } = await call(f, "friend-start", { closeness: 2 });
    expect((await call(f, "friend-finish", { answers: [], words: [1, 2] })).status).toBe(400);
    const done = (await finishRound(f, body.round, i => (i % 2 ? 3 : 2))).body;
    expect(done.agreement % 5).toBe(0);
    expect(done.agreement).toBeGreaterThanOrEqual(80); // 주인 3 · 친구 2와 3을 번갈아(문항 일치 67 · 100) — 20문항이 12면에 나뉘어 80
    expect(done.agreement).toBeLessThan(100);
    expect(done).not.toHaveProperty("sky");
    expect(JSON.stringify(done)).not.toMatch(/"level"|questionId|x{64}/);
  });
  it("일치율로 주인 답을 알아낼 수 없다(감사 B1): 실제 답 12개 미만(옛 빈 답 데이터)이면 일치율 없음 · 다시 하기는 하루 3번", async () => {
    const f = fakeStore({ ownerLevel: id => (id.endsWith("-1") ? 1 : 2) as Level });
    let { body } = await call(f, "friend-start", { closeness: 1 });
    for (let k = 0; k < RESET_PER_DAY; k++) {
      expect((await finishRound(f, body.round, () => 0)).status).toBe(200);
      body = (await call(f, "friend-reset", { closeness: 1 })).body;
      expect(body.round).toHaveLength(20);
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
  it("너무 빠른 묶음(MAIN-03 9): 문항당 평균 0.5초 미만이면 그 묶음만 무효 — 답은 남아 다시 묻지 않고, 주인 집계 · 남은 개수에서 빠진다 · 묶음마다 따로 판정", async () => {
    const f = fakeStore();
    const { body } = await call(f, "friend-start", { closeness: 2 });
    f.speed(400); // 20개가 8초(10초 미만)
    const fast = await finishRound(f, body.round);
    expect(fast.status).toBe(200);
    expect(f.sessions[0].answers).toHaveLength(20);
    expect(f.sessions[0].voided).toHaveLength(20);
    expect(f.sessions[0].void).toBe(false);
    // 친구 화면은 그대로 이어진다(무효를 드러내지 않는다) — 남은 개수만 주인 집계 기준.
    expect(fast.body).toMatchObject({ remaining: 85, session: { asked: 20, stage: 1, next: 20, canMore: true } });
    expect(fast.body.agreement).not.toBeNull();
    expect((await call(f, "friend", {}, { device: dev("z") })).body.remaining).toBe(85);
    const next = (await call(f, "friend-round")).body.round as { id: string; version: number }[];
    expect(next.some(q => body.round.some((x: { id: string }) => x.id === q.id))).toBe(false);
    f.speed(600); // 20개가 12초 — 다음 묶음은 센다
    await finishRound(f, next, () => 3, undefined, null);
    expect(f.sessions[0].voided).toHaveLength(20);
    expect((await call(f, "friend", {}, { device: dev("z") })).body.remaining).toBe(85 - 20);
    // 다시 하기는 무효 묶음의 답도 함께 지운다. 다시 답한 묶음은 같은 기준으로 새로 판정.
    const again = await call(f, "friend-reset", { closeness: 2 });
    expect(f.sessions[0]).toMatchObject({ answers: [], voided: [] });
    f.speed(2000);
    await finishRound(f, again.body.round);
    expect((await call(f, "friend", {}, { device: dev("z") })).body.remaining).toBe(85 - 20);
  });
  it("다시 하기: 이전 답 · 단어를 지우고 같은 은하로 처음부터, 친밀도 다시", async () => {
    const f = fakeStore();
    const { body } = await call(f, "friend-start", { closeness: 1 });
    await finishRound(f, body.round, () => 3, undefined, [1, 2, 3]);
    const seed = f.sessions[0].galaxySeed;
    const r = await call(f, "friend-reset", { closeness: 3 });
    expect(r.body.round).toHaveLength(20);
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
  it("너무 빠른 묶음(무효)은 첫 친구 답으로 세지 않는다 — 그다음 센 묶음에서 한 번", async () => {
    const f = fakeStore(), funnel = vi.fn();
    const go = async (action: string, body: Record<string, unknown>) => {
      const r = await handleFriend({ body: { handle: "minji", ...body }, query: new URLSearchParams("handle=minji"), deviceHash: dev("a"), ip: null, userId: null, store: f.store, json, withDevice: x => x, now: f.now, funnel }, action);
      return { status: r.status, body: await r.json() };
    };
    const finish = async (round: { id: string; version: number }[]) => { f.tick(round.length); return go("friend-finish", { answers: round.map((q, i) => ({ questionId: q.id, version: q.version, level: 3, t: (i + 1) * f.step() })) }); };
    f.speed(100);
    expect((await finish((await go("friend-start", { closeness: 2 })).body.round)).status).toBe(200);
    expect(funnel).not.toHaveBeenCalled();
    f.speed(2000);
    expect((await finish((await go("friend-round", {})).body.round)).status).toBe(200);
    expect(funnel.mock.calls).toEqual([[["m_friend_first"], "owner-1", { direct: true }]]);
  });
});
