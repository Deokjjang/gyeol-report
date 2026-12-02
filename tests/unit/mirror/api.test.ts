// 「남이 본 나」 v2 서버 라우트 본체(handleMirror): 관문 · 출처 · 동의 재사용 · 프로필(MBTI) · 85/15 답 · 완료 · 단어 · 스냅샷 · 다시 하기 · 일회용 토큰. 외부 호출 0.
import { NextRequest, NextResponse } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { HIDDEN_QUESTIONS, MAIN_QUESTIONS } from "../../../src/data/mirror/questions";
import type { AccountPort } from "../../../src/lib/account/handler";
import { ACCOUNT_POLICY_VERSIONS, type AccountIdentity, type AccountSnapshot } from "../../../src/lib/account/policy";
import { DEVICE_COOKIE, deviceHash, handleMirror, HANDOFF_FROM_COOKIE, HANDOFF_SECONDS, safeMirrorNext, type MirrorProfile, type MirrorStore, type SelfState } from "../../../src/lib/mirror/api";
import type { BoardSession } from "../../../src/lib/mirror/friend";
import type { Answer, MeasureSnapshot } from "../../../src/lib/mirror/measure";

const ORIGIN = "http://localhost:3100";
const USER: AccountIdentity = { id: "u-1", provider: "kakao", displayName: "카카오 민지" };
const consented: AccountSnapshot = { profile: { id: "u-1", provider: "kakao", displayName: "민지" }, consents: Object.entries(ACCOUNT_POLICY_VERSIONS).map(([t, v]) => ({ consent_type: t as "terms", document_version: v, is_agreed: true, required: true, recorded_at: "2026-11-01" })), contact: null };

function fakes(opts: { user?: AccountIdentity | null; snapshot?: AccountSnapshot; board?: BoardSession[] } = {}) {
  let profile: MirrorProfile | null = null;
  const attempts: { no: number; done: string | null; words: number[] | null; answers: Map<string, Answer> }[] = [];
  const issues: { issueNo: number; issuedAt: string; stage: string; report: unknown }[] = [];
  const devices: string[] = [], snapshots: MeasureSnapshot[] = [], handoffs = new Map<string, { deviceHash: string; ipKey: string | null; next: string; expiresAt: string }>();
  let snapshot = opts.snapshot ?? { profile: null, consents: [], contact: null };
  const account: AccountPort = {
    authorizationOrigin: "http://127.0.0.1:54321",
    currentUser: async () => opts.user === undefined ? USER : opts.user,
    read: async () => snapshot,
    consent: vi.fn(async () => { snapshot = consented; return true; }),
    start: async () => null, exchange: async () => false, logout: async () => true,
    finish: (r: NextResponse) => r,
  };
  const hidden = new Set(HIDDEN_QUESTIONS.map(q => q.id));
  const store = {
    profile: async () => profile,
    resolveHandle: async () => null,
    handleTaken: async h => h === "taken.one",
    saveProfile: async (_u, input) => {
      if (input.handle === "taken.one") return { ok: false, code: "HANDLE_TAKEN" };
      if (!profile && !input.age14) return { ok: false, code: "AGE_REQUIRED" };
      profile = { name: input.name, handle: input.handle, handleChangedAt: null, mbti: input.mbti, receiving: true, shareLine: null, shareShowCount: false, galaxySeed: 123, reportCode: "7KQ4P", skySeenAt: null, birthDate: null, birthTime: null };
      if (!attempts.length) attempts.push({ no: 1, done: null, words: null, answers: new Map() });
      return { ok: true };
    },
    selfState: async (): Promise<SelfState> => {
      const cur = attempts.at(-1);
      if (!cur) return { attempt: 0, mainCompletedAt: null, words: null, answers: [], everCompleted: false, done: null };
      const pick = (main: typeof cur) => { const answers = new Map<string, Answer>(); for (const a of attempts) for (const [id, v] of a.answers) if (hidden.has(id) || a === main) answers.set(id, v); return [...answers.values()]; };
      const fin = [...attempts].reverse().find(a => a.done && a.words) ?? null;
      return { attempt: cur.no, mainCompletedAt: cur.done, words: cur.words, answers: pick(cur), everCompleted: attempts.some(a => !!a.done), done: fin ? { attempt: fin.no, words: fin.words!, answers: pick(fin) } : null };
    },
    saveSelfAnswer: async (_u, no, id, version, level) => { attempts.find(a => a.no === no)!.answers.set(id, { questionId: id, version, level }); return true; },
    completeMain: async (_u, no) => { attempts.find(a => a.no === no)!.done = "2026-11-30T00:00:00.000Z"; return true; },
    saveWords: async (_u, no, w) => { attempts.find(a => a.no === no)!.words = w; return true; },
    newAttempt: async () => { const no = attempts.length + 1; attempts.push({ no, done: null, words: null, answers: new Map() }); return no; },
    touchDevice: async h => { devices.push(h); },
    contactName: async () => "장민지",
    mintHandoff: async (hash, deviceHash, ipKey, next, expiresAt) => { handoffs.set(hash, { deviceHash, ipKey, next, expiresAt }); return true; },
    redeemHandoff: async (hash, nowIso) => { const h = handoffs.get(hash); handoffs.delete(hash); return h && h.expiresAt > nowIso ? { deviceHash: h.deviceHash, ipKey: h.ipKey, next: h.next } : null; },
    withdraw: async () => true,
    touchSkySeen: async () => undefined,
    saveShare: async (_u: string, line: string | null, showCount: boolean) => { profile = profile && { ...profile, shareLine: line, shareShowCount: showCount }; return true; },
    setReceiving: async (_u: string, on: boolean) => { profile = profile && { ...profile, receiving: on }; return true; },
    board: async () => opts.board ?? [],
    lastIssue: async () => issues.at(-1) ?? null,
    publishIssue: async (_u: string, issueNo: number, stage: string, report: unknown, snap: MeasureSnapshot) => { issues.push({ issueNo, issuedAt: "2026-11-30T03:00:00Z", stage, report }); snapshots.push(snap); return true; },
  } as unknown as MirrorStore;
  return { account, store, devices, snapshots, attempts, issues, handoffs };
}
const req = (action: string, init: { method?: string; body?: unknown; origin?: string | null; cookie?: string; query?: string } = {}) => {
  const headers: Record<string, string> = { host: "localhost:3100" };
  if (init.origin !== null) headers.origin = init.origin ?? ORIGIN;
  if (init.cookie) headers.cookie = init.cookie;
  return new NextRequest(`${ORIGIN}/api/mirror/${action}${init.query ?? ""}`, { method: init.method ?? "GET", headers, ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}) });
};
const run = (f: ReturnType<typeof fakes>, action: string, init?: Parameters<typeof req>[1] & { ip?: string | null; at?: string }, enabled = true) =>
  handleMirror(req(action, init), action, { enabled, account: f.account, store: f.store, dev: true, ip: init?.ip ?? null, now: () => new Date(init?.at ?? "2026-11-30T03:00:00Z") });
const post = (f: ReturnType<typeof fakes>, action: string, body: object = {}) => run(f, action, { method: "POST", body });
const profileBody = (extra: object = {}) => ({ name: "민지", handle: "Minji.K", mbti: "INFP", age14: true, ...extra });
const consentBody = { requestId: "0b8f8c8e-1d2a-4c3b-9a8b-7c6d5e4f3a2b", terms: true, privacy: true, versions: ACCOUNT_POLICY_VERSIONS };
const answerAll = async (f: ReturnType<typeof fakes>, list = MAIN_QUESTIONS, level = 2) => { for (const q of list) expect((await post(f, "answer", { questionId: q.id, version: q.version, level })).status).toBe(200); };

describe("관문 · 출처", () => {
  it("관문이 닫혀 있으면 모든 주소가 404", async () => {
    const f = fakes();
    for (const a of ["session", "profile", "answer", "words", "retake", "handoff", "nope"]) expect((await run(f, a, {}, false)).status).toBe(404);
  });
  it("POST는 같은 출처만, 모르는 주소 404, 방법 405, v1 주소(이야기 · 기록판)는 없다", async () => {
    const f = fakes({ snapshot: consented });
    expect((await run(f, "profile", { method: "POST", body: profileBody(), origin: "https://evil.example" })).status).toBe(403);
    expect((await run(f, "profile", { method: "POST", body: profileBody(), origin: null })).status).toBe(403);
    for (const a of ["nope", "stories", "space", "heart", "board"]) expect((await run(f, a)).status).toBe(404);
    expect((await run(f, "profile")).status).toBe(405);
  });
});

describe("세션 · 프로필", () => {
  it("로그인 전: guest + 기기 쿠키(httpOnly)", async () => {
    const r = await run(fakes({ user: null }), "session");
    expect(await r.json()).toEqual({ account: "guest" });
    expect(r.headers.get("set-cookie")).toMatch(new RegExp(`${DEVICE_COOKIE}=[A-Za-z0-9_-]{43};.*HttpOnly`, "i"));
  });
  it("첫 로그인: 동의를 함께 받고, 닉네임은 가입 정보 이름으로 채운다 · MBTI · 보고서 코드 · 계정 id는 안 보낸다", async () => {
    const f = fakes();
    const s = await (await run(f, "session")).json();
    expect(s).toMatchObject({ account: "needs_consent", prefillName: "장민지", profile: null });
    expect(JSON.stringify(s)).not.toContain("u-1");
    expect((await (await post(f, "profile", profileBody())).json()).code).toBe("CONSENT_REQUIRED");
    const saved = await (await post(f, "profile", profileBody({ consent: consentBody }))).json();
    expect(f.account.consent).toHaveBeenCalledWith(USER, consentBody.requestId, "first_login");
    expect(saved).toMatchObject({ account: "member", profile: { name: "민지", handle: "minji.k", mbti: "INFP", reportCode: "7KQ4P", receiving: true }, self: { attempt: 1, mainCompletedAt: null } });
    expect(saved.profile).not.toHaveProperty("birthDate");
  });
  it("만 14세 · 아이디 중복 · MBTI 형식 · 닉네임 길이 · MBTI 모름(null)", async () => {
    const f = fakes({ snapshot: consented });
    expect((await (await post(f, "profile", profileBody({ age14: false }))).json()).code).toBe("AGE_REQUIRED");
    expect((await post(f, "profile", profileBody({ handle: "taken.one" }))).status).toBe(409);
    expect((await post(f, "profile", profileBody({ mbti: "XXXX" }))).status).toBe(400);
    expect((await (await post(f, "profile", profileBody({ name: "민" }))).json()).error).toBe("닉네임은 2~10자예요");
    expect((await (await post(f, "profile", profileBody({ mbti: null }))).json()).profile.mbti).toBeNull();
  });
  it("아이디 확인: 문구는 13.2 표(쓸 수 있음 · 이미 있음 · 규칙) + 길이 문구", async () => {
    const f = fakes();
    expect(await (await run(f, "handle", { query: "?value=@Minji.K" })).json()).toEqual({ handle: "minji.k", available: true });
    expect(await (await run(f, "handle", { query: "?value=taken.one" })).json()).toMatchObject({ available: false, message: "이미 있는 아이디예요" });
    expect(await (await run(f, "handle", { query: "?value=.m" })).json()).toMatchObject({ available: false, message: "3~20자로 정해 주세요" });
    expect(await (await run(f, "handle", { query: "?value=ab%23c" })).json()).toMatchObject({ available: false, message: "영문 소문자 · 숫자 · _ 만 쓸 수 있어요" });
  });
});

describe("내 측정", () => {
  it("85문항: 4단계 레벨만 · 다 답해야 완료 · 완료 뒤 85는 고정, 15는 85를 끝낸 뒤에만", async () => {
    const f = fakes({ snapshot: consented });
    expect((await post(f, "answer", { questionId: "soc-1", version: 1, level: 3 })).status).toBe(409);
    await post(f, "profile", profileBody());
    expect((await post(f, "answer", { questionId: "soc-9", version: 1, level: 3 })).status).toBe(400);
    expect((await post(f, "answer", { questionId: "soc-1", version: 2, level: 3 })).status).toBe(400);
    expect((await post(f, "answer", { questionId: "soc-1", version: 1, level: 4 })).status).toBe(400);
    expect((await post(f, "answer", { questionId: "gain-1", version: 1, level: 3 })).status).toBe(409);
    await answerAll(f, MAIN_QUESTIONS.slice(0, 84));
    expect((await post(f, "complete")).status).toBe(409);
    await answerAll(f, MAIN_QUESTIONS.slice(84));
    const done = await (await post(f, "complete")).json();
    expect(done.self.mainCompletedAt).toBe("2026-11-30T00:00:00.000Z");
    expect(Object.keys(done.self.answers)).toHaveLength(85);
    expect((await post(f, "answer", { questionId: "soc-1", version: 1, level: 0 })).status).toBe(409);
    await answerAll(f, HIDDEN_QUESTIONS, 3);
  });
  it("단어 3개: 정확히 3개 · 85 뒤 · 저장하면 측정 스냅샷 한 장(유료 연결부 1)", async () => {
    const f = fakes({ snapshot: consented });
    await post(f, "profile", profileBody());
    expect((await post(f, "words", { words: [1, 2, 3] })).status).toBe(409);
    await answerAll(f); await post(f, "complete");
    for (const bad of [[1, 2], [1, 1, 2], [1, 2, 40], "x"]) expect((await post(f, "words", { words: bad })).status).toBe(400);
    const ok = await (await post(f, "words", { words: [4, 0, 39] })).json();
    expect(ok.self.words).toEqual([4, 0, 39]);
    expect(f.snapshots).toHaveLength(1);
    expect(f.snapshots[0]).toMatchObject({ schema: 2, attempt: 1, selfWords: [4, 0, 39], mbti: "INFP", people: 0, spread: {}, split: {} });
    expect(f.snapshots[0].self.soc).toBe(67);
    // 첫 내부 기록(결과지 + 반영본)이 스냅샷과 함께 바로 남는다. 다시 열어도 바뀐 게 없으면 기록을 더 남기지 않는다.
    expect(f.issues).toHaveLength(1);
    expect(f.issues[0]).toMatchObject({ issueNo: 1, stage: "solo", report: { kind: "sheet", reflection: { v: 1, friends: [] } } });
    const rec = await (await run(f, "record")).json();
    expect(rec.sheet.summary.names.self).toBeTruthy();
    expect(rec.sheet.next).toMatchObject({ top: true, left: 17 });
    expect(rec.sheet.head).toMatchObject({ friends: 0, answers: 0, pending: 0 });
    expect(JSON.stringify(rec)).not.toMatch(/reflection|issueNo|issuedAt/);
    expect(f.issues).toHaveLength(1);
  });
  it("다시 하기: 새 시도(이전 답 보관) · 85는 비고 15는 남는다 · 끝내기 전 다시 눌러도 하나", async () => {
    const f = fakes({ snapshot: consented });
    await post(f, "profile", profileBody());
    await answerAll(f); await post(f, "complete"); await post(f, "words", { words: [1, 2, 3] }); await answerAll(f, HIDDEN_QUESTIONS);
    const r = await (await post(f, "retake")).json();
    expect(r.self).toMatchObject({ attempt: 2, mainCompletedAt: null, everCompleted: true, words: null });
    expect(Object.keys(r.self.answers).sort()).toEqual(HIDDEN_QUESTIONS.map(q => q.id).sort());
    expect((await (await post(f, "retake")).json()).self.attempt).toBe(2);
    expect(f.attempts[0].answers.size).toBe(100);
  });
  it("다시 하기 중에도 비교는 마지막으로 끝낸 시도로(감사 F2): 하늘 일치 · 기록 수치가 그대로, 새 시도를 끝내면 바뀐다", async () => {
    const friend = MAIN_QUESTIONS.slice(0, 17).map(q => ({ questionId: q.id, version: q.version, level: 2 as const }));
    const f = fakes({ snapshot: consented, board: [{ id: "s1", closeness: 2, ownerDevice: false, galaxySeed: 9, words: [1, 2, 3], endedAt: null, asked: 17, answers: friend }] });
    await post(f, "profile", profileBody());
    await answerAll(f, MAIN_QUESTIONS, 2); await post(f, "complete"); await post(f, "words", { words: [1, 2, 3] });
    const before = await (await run(f, "session")).json();
    expect(before.sky.agreement).toBe(100);
    const during = await (await post(f, "retake")).json();
    expect(during.self).toMatchObject({ attempt: 2, mainCompletedAt: null });
    expect(during.sky.agreement).toBe(100);
    expect(during.sky.friends[0].agree).toBe(100);
    expect((await (await run(f, "record")).json()).sheet.head.agreement).toBe(100);
    await answerAll(f, MAIN_QUESTIONS, 0); await post(f, "complete"); await post(f, "words", { words: [4, 5, 6] });
    const after = await (await run(f, "session")).json();
    expect(after.sky.agreement).toBe(33);
    expect(f.issues.map(i => i.issueNo)).toEqual([1, 2]);
  });
  it("결과지 반영(v3 4.1 · 5장): 친구 1명은 바로 · 2번째는 대기 줄 · 3번째에 함께 · 내 답은 바로 · 반영할 때마다 내부 기록 + 스냅샷 · 응답에 반영본 없음", async () => {
    const board: BoardSession[] = [];
    const f = fakes({ snapshot: consented, board });
    await post(f, "profile", profileBody());
    await answerAll(f, MAIN_QUESTIONS, 2); await post(f, "complete"); await post(f, "words", { words: [1, 2, 3] });
    const one = (id: string, qs: typeof MAIN_QUESTIONS, words: number[] | null = [1, 2, 3]): BoardSession => ({
      id, closeness: 2, ownerDevice: false, galaxySeed: 9, words, endedAt: words ? "2026-12-01T00:00:00Z" : null, asked: qs.length, rounds: words ? Math.ceil(qs.length / 17) : 0,
      answers: qs.map(q => ({ questionId: q.id, version: q.version, level: 2 as const })),
    });
    const view = async () => { const r = await (await run(f, "record")).json(); expect(JSON.stringify(r)).not.toContain("reflection"); return r.sheet; };
    board.push(one("A", MAIN_QUESTIONS.slice(0, 17)));
    expect((await view()).head).toMatchObject({ friends: 1, answers: 17, pending: 0 });
    board.push(one("B", MAIN_QUESTIONS.slice(17, 34)));
    let s = await view();
    expect(s.head).toMatchObject({ friends: 1, answers: 17, pending: 1 }); expect(s.stage).toBe("words");
    // 아직 끝내지 않은(단어 없는) 친구는 반영 후보가 아니다 · 내 15문항은 대기 중에도 바로.
    board.push(one("X", MAIN_QUESTIONS.slice(0, 5), null));
    await answerAll(f, HIDDEN_QUESTIONS);
    s = await view();
    expect(s.head).toMatchObject({ friends: 1, answers: 17, pending: 1, selfAnswers: 100 });
    board.push(one("C", MAIN_QUESTIONS.slice(34, 51)));
    s = await view();
    expect(s.head).toMatchObject({ friends: 3, answers: 51, pending: 0 });
    expect((await view()).head.pending).toBe(0);
    // 기록: 85 + 단어(혼자) · A 반영 · 15문항 · A+B+C 반영 — 대기 · 같은 값 다시 열기는 기록을 남기지 않는다.
    expect(f.issues.map(i => i.issueNo)).toEqual([1, 2, 3, 4]);
    expect(f.snapshots.map(x => x.people)).toEqual([0, 1, 1, 3]);
    expect((f.issues.at(-1)!.report as { reflection: { friends: { id: string }[] } }).reflection.friends.map(x => x.id)).toEqual(["A", "B", "C"]);
  });
  it("문항 버전이 바뀌면 85를 끝낸 뒤에도 그 문항만 다시 받는다(감사 F3)", async () => {
    const f = fakes({ snapshot: consented });
    await post(f, "profile", profileBody());
    await answerAll(f); await post(f, "complete"); await post(f, "words", { words: [1, 2, 3] });
    // soc-1의 저장된 답이 옛 버전(0)이라고 친다.
    f.attempts[0].answers.set("soc-1", { questionId: "soc-1", version: 0, level: 2 });
    const view = await (await run(f, "session")).json();
    expect(view.self.answers["soc-1"]).toBeUndefined();
    expect((await post(f, "answer", { questionId: "soc-1", version: 1, level: 3 })).status).toBe(200);
    expect((await post(f, "answer", { questionId: "soc-1", version: 1, level: 0 })).status).toBe(409);
    expect((await post(f, "answer", { questionId: "soc-2", version: 1, level: 0 })).status).toBe(409);
  });
  it("세션은 로그인한 기기를 기록한다(주인 기기 답 제외용)", async () => {
    const f = fakes({ snapshot: consented });
    const r = await run(f, "session", { cookie: `${DEVICE_COOKIE}=${"D".repeat(43)}` });
    expect(r.headers.get("set-cookie")).toBeNull();
    expect(f.devices).toEqual([deviceHash("D".repeat(43))]);
  });
});

describe("공유(D6)", () => {
  it("한마디 · 친구 수: 정리해서 저장 · 20자 · 욕설 · 연락처는 400 · 빈 한마디는 기본 문장(null)", async () => {
    const f = fakes({ snapshot: consented });
    await post(f, "profile", profileBody());
    const ok = await (await post(f, "share", { line: "  나는   어떤\n사람?  ", showCount: true })).json();
    expect(ok.share).toEqual({ line: "나는 어떤 사람?", showCount: true });
    expect((await (await run(f, "session")).json()).profile.share).toEqual({ line: "나는 어떤 사람?", showCount: true });
    for (const bad of ["가".repeat(21), "시발 뭐야", "010-1234-5678로 연락", "me@x.com 연락"]) {
      const r = await post(f, "share", { line: bad, showCount: false });
      expect(r.status, bad).toBe(400);
      expect((await r.json()).code).toBe("LINE_INVALID");
    }
    for (const bad of [{ line: 3, showCount: true }, { line: "a" }, {}]) expect((await post(f, "share", bad)).status).toBe(400);
    expect((await (await post(f, "share", { line: "", showCount: false })).json()).share).toEqual({ line: null, showCount: false });
    expect((await post(f, "share", { line: null, showCount: true })).status).toBe(200);
    // 흔한 말은 막지 않는다.
    expect((await post(f, "share", { line: "미친 듯이 웃긴 나", showCount: false })).status).toBe(200);
  });
  it("세션 카드 값: 85 + 단어 전에는 없음 · 뒤에는 보고서 머리와 같은 이름 · 일치(친구 답 17개부터) · 친구 수", async () => {
    const friend = MAIN_QUESTIONS.slice(0, 17).map(q => ({ questionId: q.id, version: q.version, level: 2 as const }));
    const f = fakes({ snapshot: consented, board: [{ id: "s1", closeness: 2, ownerDevice: false, galaxySeed: 9, words: [1, 2, 3], endedAt: null, asked: 17, answers: friend }] });
    await post(f, "profile", profileBody());
    expect((await (await run(f, "session")).json()).card).toBeNull();
    await answerAll(f, MAIN_QUESTIONS, 2); await post(f, "complete"); await post(f, "words", { words: [1, 2, 3] });
    const view = await (await run(f, "session")).json(), rec = await (await run(f, "record")).json();
    expect(view.card).toEqual({ selfName: rec.sheet.summary.names.self, othersName: null, agreement: rec.sheet.head.agreement, friends: 1 });
    expect(view.card.agreement).toBe(100);
  });
});

describe("계정(D7)", () => {
  it("답 받기 스위치(감사 R3): 끄고 켜면 세션 · 하늘 안내가 바로 바뀐다 · 형식이 틀리면 400 · 프로필 없으면 409", async () => {
    const f = fakes({ snapshot: consented });
    expect((await post(f, "receiving", { on: false })).status).toBe(409);
    await post(f, "profile", profileBody());
    await answerAll(f); await post(f, "complete"); await post(f, "words", { words: [1, 2, 3] });
    const off = await (await post(f, "receiving", { on: false })).json();
    expect(off.profile.receiving).toBe(false);
    expect(off.sky.guide).toBe("지금은 답을 받지 않고 있어요.");
    for (const bad of [{ on: "no" }, {}, { on: 1 }]) expect((await post(f, "receiving", bad)).status).toBe(400);
    expect((await (await post(f, "receiving", { on: true })).json()).profile.receiving).toBe(true);
  });
});

describe("다른 브라우저로 넘어가기 · 미리 채움 · 계정 정보", () => {
  it("일회용 토큰(감사 F5 · R4): 해시만 저장 · 기기 쿠키는 옮기지 않음 · 한 번 · 3분 · 같은 IP에서만(다르면 「로그인해서 이어 하기」)", async () => {
    const f = fakes({ user: null }), device = "E".repeat(43);
    const mint = async (ip: string | null) => { const m = await (await run(f, "handoff", { method: "POST", body: { next: "/start" }, cookie: `${DEVICE_COOKIE}=${device}`, ip })).json(); return (m.path as string).slice(m.path.indexOf("?")); };
    const query = await mint("1.1.1.1");
    // 저장소에는 토큰 원문 · 기기 쿠키 원문 · IP 원문이 없다.
    const row = JSON.stringify([...f.handoffs]);
    expect(row).not.toContain(query.slice(3));
    expect(row).not.toContain(device);
    expect(row).not.toContain("1.1.1.1");
    expect([...f.handoffs.values()][0].deviceHash).toBe(deviceHash(device));
    const first = await run(f, "handoff", { query, ip: "1.1.1.1" });
    expect(first.headers.get("location")).toBe(`${ORIGIN}/start`);
    const set = first.headers.get("set-cookie") ?? "";
    expect(set).toContain(`${HANDOFF_FROM_COOKIE}=${deviceHash(device)}`);
    expect(set).not.toContain(`${DEVICE_COOKIE}=`);
    expect((await run(f, "handoff", { query, ip: "1.1.1.1" })).headers.get("location")).toBe(`${ORIGIN}/`);
    // 다른 IP(와이파이 ↔ 데이터 · 다른 사람에게 보낸 주소) → 잇지 않고 돌아갈 화면에 「로그인해서 이어 하기」 표시, 쿠키 없음.
    const other = await run(f, "handoff", { query: await mint("1.1.1.1"), ip: "2.2.2.2" });
    expect(other.headers.get("location")).toBe(`${ORIGIN}/start?handoff=login`);
    expect(f.handoffs.size).toBe(0);
    // 3분 지남 · 이상한 토큰 → 첫 화면, 쿠키 없음.
    expect(other.headers.get("set-cookie") ?? "").not.toContain(HANDOFF_FROM_COOKIE);
    const late = await run(f, "handoff", { query: await mint("1.1.1.1"), ip: "1.1.1.1", at: new Date(Date.parse("2026-11-30T03:00:00Z") + (HANDOFF_SECONDS + 1) * 1000).toISOString() });
    expect(late.headers.get("location")).toBe(`${ORIGIN}/`);
    expect((await run(f, "handoff", { query: "?t=bad" })).headers.get("location")).toBe(`${ORIGIN}/`);
  });
  it("넘김을 받은 브라우저에서 로그인하면 발급한 기기를 내 기기로 남기고 쿠키를 지운다", async () => {
    const f = fakes({ snapshot: consented }), from = deviceHash("F".repeat(43));
    const r = await run(f, "session", { cookie: `${DEVICE_COOKIE}=${"D".repeat(43)}; ${HANDOFF_FROM_COOKIE}=${from}` });
    expect(f.devices).toEqual([deviceHash("D".repeat(43)), from]);
    expect(r.headers.get("set-cookie")).toMatch(new RegExp(`${HANDOFF_FROM_COOKIE}=;.*Max-Age=0`, "i"));
  });
  it("돌아갈 곳은 주인 화면만", () => {
    expect(["/", "/start", "/me"].map(safeMirrorNext)).toEqual(["/", "/start", "/me"]);
    // 친구 흐름은 넘기지 않는다(덕짱 2-4 답): /@아이디 · /u/아이디도 첫 화면.
    expect(["//evil.example", "https://evil.example", "/account", "/@minji.k", "/u/minji.k", 3].map(safeMirrorNext)).toEqual(["/", "/", "/", "/", "/", "/"]);
    // 인앱 공유 시트의 「브라우저로 열기」(REDESIGN-01 3장): 시트를 연 채로(?ask=1)만 더 받는다.
    expect(["/?ask=1", "/start?ask=1"].map(safeMirrorNext)).toEqual(["/?ask=1", "/start?ask=1"]);
    expect(["/?ask=2", "/me?ask=1", "/?ask=1&x=1", "/?h=x"].map(safeMirrorNext)).toEqual(["/", "/", "/", "/"]);
  });
  it("prefill: 출생 칸은 무료 가입에서 비어 있다 · 로그인 전 401", async () => {
    const f = fakes({ snapshot: consented });
    await post(f, "profile", profileBody());
    expect(await (await run(f, "prefill")).json()).toEqual({ birthDate: null, birthTime: null });
    expect((await run(fakes({ user: null }), "prefill")).status).toBe(401);
  });
  it("session: 가린 이메일만", async () => {
    const f = fakes({ user: { ...USER, email: "minji99@kakao.com" }, snapshot: { ...consented, contact: { name: "장민지", email: "minji99@kakao.com" } } });
    const body = await (await run(f, "session")).json();
    expect(body.who).toEqual({ name: "장민지", email: "min***@kakao.com" });
    expect(JSON.stringify(body)).not.toContain("minji99@");
  });
});
