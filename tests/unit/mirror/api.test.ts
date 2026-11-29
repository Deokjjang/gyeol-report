// 「남이 본 나」 v2 서버 라우트 본체(handleMirror): 관문 · 출처 · 동의 재사용 · 프로필(MBTI) · 85/15 답 · 완료 · 단어 · 스냅샷 · 다시 하기 · 일회용 토큰. 외부 호출 0.
import { NextRequest, NextResponse } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { HIDDEN_QUESTIONS, MAIN_QUESTIONS } from "../../../src/data/mirror/questions";
import type { AccountPort } from "../../../src/lib/account/handler";
import { ACCOUNT_POLICY_VERSIONS, type AccountIdentity, type AccountSnapshot } from "../../../src/lib/account/policy";
import { DEVICE_COOKIE, deviceHash, handleMirror, safeMirrorNext, type MirrorProfile, type MirrorStore, type SelfState } from "../../../src/lib/mirror/api";
import type { Answer, MeasureSnapshot } from "../../../src/lib/mirror/measure";

const ORIGIN = "http://localhost:3100";
const USER: AccountIdentity = { id: "u-1", provider: "kakao", displayName: "카카오 민지" };
const consented: AccountSnapshot = { profile: { id: "u-1", provider: "kakao", displayName: "민지" }, consents: Object.entries(ACCOUNT_POLICY_VERSIONS).map(([t, v]) => ({ consent_type: t as "terms", document_version: v, is_agreed: true, required: true, recorded_at: "2026-11-01" })), contact: null };

function fakes(opts: { user?: AccountIdentity | null; snapshot?: AccountSnapshot } = {}) {
  let profile: MirrorProfile | null = null;
  const attempts: { no: number; done: string | null; words: number[] | null; answers: Map<string, Answer> }[] = [];
  const issues: { issueNo: number; issuedAt: string; stage: string; report: unknown }[] = [];
  const devices: string[] = [], snapshots: MeasureSnapshot[] = [], handoffs = new Map<string, { deviceToken: string | null; next: string; used: boolean }>();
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
      if (!cur) return { attempt: 0, mainCompletedAt: null, words: null, answers: [], everCompleted: false };
      const answers = new Map<string, Answer>();
      for (const a of attempts) for (const [id, v] of a.answers) if (hidden.has(id) || a === cur) answers.set(id, v);
      return { attempt: cur.no, mainCompletedAt: cur.done, words: cur.words, answers: [...answers.values()], everCompleted: attempts.some(a => !!a.done) };
    },
    saveSelfAnswer: async (_u, no, id, version, level) => { attempts.find(a => a.no === no)!.answers.set(id, { questionId: id, version, level }); return true; },
    completeMain: async (_u, no) => { attempts.find(a => a.no === no)!.done = "2026-11-30T00:00:00.000Z"; return true; },
    saveWords: async (_u, no, w) => { attempts.find(a => a.no === no)!.words = w; return true; },
    newAttempt: async () => { const no = attempts.length + 1; attempts.push({ no, done: null, words: null, answers: new Map() }); return no; },
    saveSnapshot: async (_u, s) => { snapshots.push(s); return `snap-${snapshots.length}`; },
    touchDevice: async h => { devices.push(h); },
    contactName: async () => "장민지",
    mintHandoff: async (hash, token, next) => { handoffs.set(hash, { deviceToken: token, next, used: false }); return true; },
    redeemHandoff: async hash => { const h = handoffs.get(hash); if (!h || h.used) return null; h.used = true; const out = { deviceToken: h.deviceToken, next: h.next }; h.deviceToken = null; return out; },
    withdraw: async () => true,
    touchSkySeen: async () => undefined,
    board: async () => [],
    issues: async () => issues,
    publishIssue: async (_u: string, issueNo: number, _s: string, stage: string, report: unknown) => { issues.push({ issueNo, issuedAt: "2026-11-30T03:00:00Z", stage, report }); return true; },
  } as unknown as MirrorStore;
  return { account, store, devices, snapshots, attempts, issues };
}
const req = (action: string, init: { method?: string; body?: unknown; origin?: string | null; cookie?: string; query?: string } = {}) => {
  const headers: Record<string, string> = { host: "localhost:3100" };
  if (init.origin !== null) headers.origin = init.origin ?? ORIGIN;
  if (init.cookie) headers.cookie = init.cookie;
  return new NextRequest(`${ORIGIN}/api/mirror/${action}${init.query ?? ""}`, { method: init.method ?? "GET", headers, ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}) });
};
const run = (f: ReturnType<typeof fakes>, action: string, init?: Parameters<typeof req>[1], enabled = true) => handleMirror(req(action, init), action, { enabled, account: f.account, store: f.store, dev: true, now: () => new Date("2026-11-30T03:00:00Z") });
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
  it("아이디 확인: 문구는 설계본 두 문장", async () => {
    const f = fakes();
    expect(await (await run(f, "handle", { query: "?value=@Minji.K" })).json()).toEqual({ handle: "minji.k", available: true });
    expect(await (await run(f, "handle", { query: "?value=taken.one" })).json()).toMatchObject({ available: false, message: "이미 있는 아이디예요" });
    expect(await (await run(f, "handle", { query: "?value=.m" })).json()).toMatchObject({ available: false, message: "영문 소문자·숫자·.·_ 3~20자" });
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
    expect(f.snapshots[0]).toMatchObject({ schema: 1, attempt: 1, selfWords: [4, 0, 39], mbti: "INFP", people: 0 });
    expect(f.snapshots[0].self.soc).toBe(67);
    // 1호가 바로 나온다(스냅샷 id를 적은 호).
    expect(f.issues).toHaveLength(1);
    expect(f.issues[0]).toMatchObject({ issueNo: 1, stage: "solo" });
    const rec = await (await run(f, "record")).json();
    expect(rec.issues).toHaveLength(1);
    expect(rec.report.names.self).toBeTruthy();
    expect(rec.live).toMatchObject({ remaining: 85, full: false });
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
  it("세션은 로그인한 기기를 기록한다(주인 기기 답 제외용)", async () => {
    const f = fakes({ snapshot: consented });
    const r = await run(f, "session", { cookie: `${DEVICE_COOKIE}=${"D".repeat(43)}` });
    expect(r.headers.get("set-cookie")).toBeNull();
    expect(f.devices).toEqual([deviceHash("D".repeat(43))]);
  });
});

describe("다른 브라우저로 넘어가기 · 미리 채움 · 계정 정보", () => {
  it("일회용 토큰: 한 번 쓰면 같은 기기 쿠키로 이어지고, 두 번째는 첫 화면", async () => {
    const f = fakes({ user: null }), device = "E".repeat(43);
    const minted = await (await run(f, "handoff", { method: "POST", body: { next: "/@minji.k" }, cookie: `${DEVICE_COOKIE}=${device}` })).json();
    const query = minted.path.slice(minted.path.indexOf("?"));
    const first = await run(f, "handoff", { query });
    expect(first.headers.get("location")).toBe(`${ORIGIN}/@minji.k`);
    expect(first.headers.get("set-cookie")).toContain(`${DEVICE_COOKIE}=${device}`);
    expect((await run(f, "handoff", { query })).headers.get("location")).toBe(`${ORIGIN}/`);
  });
  it("돌아갈 곳은 이 서비스 화면만", () => {
    expect(["/", "/@minji.k", "/u/minji.k"].map(safeMirrorNext)).toEqual(["/", "/@minji.k", "/u/minji.k"]);
    expect(["//evil.example", "https://evil.example", "/account", "/@a", 3].map(safeMirrorNext)).toEqual(["/", "/", "/", "/", "/"]);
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
