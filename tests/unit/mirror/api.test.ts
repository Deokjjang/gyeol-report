// 「남이 본 나」 v2 서버 라우트 본체(handleMirror): 관문 · 출처 · 동의 재사용 · 프로필(MBTI) · 85/15 답 · 완료 · 단어 · 스냅샷 · 다시 하기 · 일회용 토큰. 외부 호출 0.
import { NextRequest, NextResponse } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { HIDDEN_QUESTIONS, MAIN_QUESTIONS } from "../../../src/data/mirror/questions";
import type { AccountPort } from "../../../src/lib/account/handler";
import { ACCOUNT_POLICY_VERSIONS, type AccountIdentity, type AccountSnapshot } from "../../../src/lib/account/policy";
import { DEVICE_COOKIE, deviceHash, handleMirror, HANDOFF_FROM_COOKIE, HANDOFF_SECONDS, RECORD_FRIENDS_MIN, safeMirrorNext, type MirrorProfile, type MirrorStore, type SelfState } from "../../../src/lib/mirror/api";
import { FRIENDS_HIDDEN_LINE, type ResultSheet } from "../../../src/lib/mirror/report";
import { RecordSheet, RecordView } from "../../../src/components/mirror/record/Record";
import { readFileSync } from "node:fs";
import { RETURN_PATH_MAX, safeReturnPath } from "../../../src/lib/mirror/returnPath";
import type { BoardSession } from "../../../src/lib/mirror/friend";
import type { Answer, MeasureSnapshot } from "../../../src/lib/mirror/measure";
import { entryOf, TERMS_TITLE, SignupScreen } from "../../../src/components/mirror/screens";
import type { Member } from "../../../src/components/mirror/client";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";

const ORIGIN = "http://localhost:3100";
const USER: AccountIdentity = { id: "u-1", provider: "kakao", displayName: "카카오 민지" };
const consented: AccountSnapshot = { profile: { id: "u-1", provider: "kakao", displayName: "민지" }, consents: Object.entries(ACCOUNT_POLICY_VERSIONS).map(([t, v]) => ({ consent_type: t as "terms", document_version: v, is_agreed: true, required: true, recorded_at: "2026-11-01" })), contact: null };

function fakes(opts: { user?: AccountIdentity | null; snapshot?: AccountSnapshot; board?: BoardSession[] } = {}) {
  let profile: MirrorProfile | null = null;
  const attempts: { no: number; done: string | null; words: number[] | null; answers: Map<string, Answer> }[] = [];
  const issues: { issueNo: number; issuedAt: string; stage: string; report: unknown }[] = [];
  const devices: string[] = [], snapshots: MeasureSnapshot[] = [], handoffs = new Map<string, { deviceHash: string; ipKey: string | null; next: string; expiresAt: string }>();
  // 기록 링크(R8 23.1): 주인 → 토큰(mirror_record_links와 같이 주인마다 하나, 탈퇴하면 지움). rate = 폭주 제한 칸이 돌려줄 횟수 · keys = 센 칸.
  const links = new Map<string, string>(), rate = { hits: 1, keys: [] as string[] };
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
    withdraw: async (u: string) => { links.delete(u); profile = null; return true; },
    recordLink: async (u: string, candidate: string) => { if (!profile) return null; if (!links.has(u)) links.set(u, candidate); return links.get(u)!; },
    ownerByRecordToken: async (t: string) => [...links].find(([, v]) => v === t)?.[0] ?? null,
    rateHit: async (key: string) => { rate.keys.push(key); return rate.hits; },
    touchSkySeen: async () => undefined,
    saveShare: async (_u: string, line: string | null, showCount: boolean) => { profile = profile && { ...profile, shareLine: line, shareShowCount: showCount }; return true; },
    setReceiving: async (_u: string, on: boolean) => { profile = profile && { ...profile, receiving: on }; return true; },
    board: async () => opts.board ?? [],
    lastIssue: async () => issues.at(-1) ?? null,
    publishIssue: async (_u: string, issueNo: number, stage: string, report: unknown, snap: MeasureSnapshot) => { issues.push({ issueNo, issuedAt: "2026-11-30T03:00:00Z", stage, report }); snapshots.push(snap); return true; },
  } as unknown as MirrorStore;
  return { account, store, devices, snapshots, attempts, issues, handoffs, links, rate, setSnapshot: (x: AccountSnapshot) => { snapshot = x; } };
}
const PHONE_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const req = (action: string, init: { method?: string; body?: unknown; origin?: string | null; cookie?: string; query?: string; ua?: string; site?: string } = {}) => {
  const headers: Record<string, string> = { host: "localhost:3100", "user-agent": init.ua ?? PHONE_UA };
  if (init.site) headers["sec-fetch-site"] = init.site;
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
    // 보이지 않는 봇 막기(16.3): 친구 답 쓰기는 스크립트 도구 User-Agent · 다른 사이트(Sec-Fetch-Site)면 403 BOT_DENIED, 같은 사이트 브라우저는 그대로.
    for (const init of [{ ua: "curl/8.4.0" }, { ua: "python-requests/2.31" }, { ua: "" }, { site: "cross-site" }]) {
      const r = await run(f, "friend-start", { method: "POST", body: { handle: "x", closeness: 2 }, ...init });
      expect(r.status).toBe(403); expect((await r.json()).code).toBe("BOT_DENIED");
    }
    expect((await (await run(f, "friend-start", { method: "POST", body: { handle: "x", closeness: 2 }, site: "same-origin" })).json()).code).not.toBe("BOT_DENIED");
    for (const a of ["nope", "stories", "space", "heart", "board"]) expect((await run(f, a)).status).toBe(404);
    expect((await run(f, "profile")).status).toBe(405);
  });
});

describe("약관이 바뀐 기존 회원(R4 답 2): 「약관이 바뀌었어요」 한 화면 · 이미 있는 값은 다시 묻지 않음 · 빠진 칸만", () => {
  const stale: AccountSnapshot = { ...consented, consents: consented.consents.map(c => ({ ...c, document_version: "2026-01-01.1" })) };
  const contact = { name: "장민지", email: "minji@example.com" };
  const html = (view: Member) => renderToStaticMarkup(createElement(SignupScreen, { session: view, onSaved: () => undefined }));
  it("이 서비스 프로필이 있는 회원: 세션은 동의를 기록하지 않고(needs_consent · 다른 동작은 막힘) 한 화면만 — 이름 · 아이디 · MBTI 칸 0, 「다음」 뒤에만 동의 → 프로필 그대로 member", async () => {
    const f = fakes({ snapshot: consented });
    expect((await post(f, "profile", profileBody())).status).toBe(200);
    f.setSnapshot(stale);
    const view = await (await run(f, "session")).json() as Member;
    expect(view).toMatchObject({ account: "needs_consent", returning: false, profile: { name: "민지", handle: "minji.k", mbti: "INFP" } });
    expect(f.account.consent).not.toHaveBeenCalled();
    expect((await post(f, "answer", { questionId: MAIN_QUESTIONS[0].id, version: MAIN_QUESTIONS[0].version, level: 2 })).status).toBe(401);
    expect(entryOf(view)).toEqual({ kind: "update", terms: true, fields: [] });
    const page = html(view);
    expect(page).toContain(TERMS_TITLE);
    expect(page).toContain("data-consent-note");
    expect(page).toContain('href="/terms"'); expect(page).toContain('href="/privacy"');
    expect(page).toContain("data-terms-next");
    for (const field of ['name="name"', 'name="handle"', 'name="mbti"', "data-signup-step"]) expect(page).not.toContain(field);
    // 「다음」 = /auth/consent(기존 동의 기록 경로) — 같은 포트의 reconsent.
    await f.account.consent(USER, consentBody.requestId, "reconsent");
    const after = await (await run(f, "session")).json() as Member;
    expect(after).toMatchObject({ account: "member", profile: { name: "민지", handle: "minji.k", mbti: "INFP" } });
    expect(entryOf(after)).toBeNull();
  });
  it("가입 정보까지 있는 v5 회원(이 서비스 프로필 없음): 약관 화면 → 아이디 칸만 한 화면(이름은 가입 정보 이름, MBTI는 묻지 않음)", async () => {
    const f = fakes({ snapshot: { ...stale, contact } });
    const view = await (await run(f, "session")).json() as Member;
    expect(view).toMatchObject({ account: "needs_consent", returning: true, profile: null, prefillName: "장민지" });
    expect(entryOf(view)).toEqual({ kind: "update", terms: true, fields: ["handle"] });
    expect(html(view)).toContain(TERMS_TITLE);
    f.setSnapshot({ ...consented, contact });
    const member = await (await run(f, "session")).json() as Member;
    expect(entryOf(member)).toEqual({ kind: "update", terms: false, fields: ["handle"] });
    const page = html(member);
    expect(page).toContain('data-fields="handle"'); expect(page).toContain('name="handle"'); expect(page).toContain("data-age-note");
    for (const field of ['name="name"', 'name="mbti"', TERMS_TITLE]) expect(page).not.toContain(field);
    const saved = await (await post(f, "profile", { name: member.prefillName, handle: "minji.k", mbti: null, age14: true })).json();
    expect(saved).toMatchObject({ account: "member", profile: { name: "장민지", handle: "minji.k", mbti: null } });
    expect(f.account.consent).not.toHaveBeenCalled();
  });
  it("가입 정보 이름이 이름 규칙(2~10자)에 맞지 않을 때만 이름 칸도 · 새 회원 · 1단계 동의만 하고 나간 새 회원은 그대로 3단계", async () => {
    const base = { account: "member" as const, profile: null, returning: true };
    expect(entryOf({ ...base, prefillName: "민" })).toEqual({ kind: "update", terms: false, fields: ["name", "handle"] });
    expect(entryOf({ ...base, prefillName: undefined })).toEqual({ kind: "update", terms: false, fields: ["name", "handle"] });
    expect(entryOf({ ...base, prefillName: "장민지" })).toEqual({ kind: "update", terms: false, fields: ["handle"] });
    const fresh = await (await run(fakes(), "session")).json() as Member;
    expect(fresh.returning).toBe(false);
    expect(entryOf(fresh)).toEqual({ kind: "signup" });
    const page = html(fresh);
    expect(page).toContain('data-signup-step="1"'); expect(page).toContain("data-consent-note"); expect(page).not.toContain(TERMS_TITLE);
    const halfway = await (await run(fakes({ snapshot: consented }), "session")).json() as Member;
    expect(halfway).toMatchObject({ account: "member", returning: false, profile: null });
    expect(entryOf(halfway)).toEqual({ kind: "signup" });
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
    expect((await post(f, "answer", { questionId: "soc-3", version: 1, level: 3 })).status).toBe(409);
    await post(f, "profile", profileBody());
    expect((await post(f, "answer", { questionId: "soc-9", version: 1, level: 3 })).status).toBe(400);
    expect((await post(f, "answer", { questionId: "soc-3", version: 2, level: 3 })).status).toBe(400);
    expect((await post(f, "answer", { questionId: "soc-3", version: 1, level: 4 })).status).toBe(400);
    expect((await post(f, "answer", { questionId: "gain-1", version: 1, level: 3 })).status).toBe(409);
    await answerAll(f, MAIN_QUESTIONS.slice(0, 84));
    expect((await post(f, "complete")).status).toBe(409);
    await answerAll(f, MAIN_QUESTIONS.slice(84));
    const done = await (await post(f, "complete")).json();
    expect(done.self.mainCompletedAt).toBe("2026-11-30T00:00:00.000Z");
    expect(Object.keys(done.self.answers)).toHaveLength(85);
    expect((await post(f, "answer", { questionId: "soc-3", version: 1, level: 0 })).status).toBe(409);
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
  it("하늘 · 공유 카드도 결과지와 같은 반영본(R4 답 4): 싱크로율 · 친구 은하 한 줄은 반영된 답으로, 은하 수 · 친구 수는 지금 값", async () => {
    const board: BoardSession[] = [];
    const f = fakes({ snapshot: consented, board });
    await post(f, "profile", profileBody());
    await answerAll(f, MAIN_QUESTIONS, 2); await post(f, "complete"); await post(f, "words", { words: [1, 2, 3] });
    const one = (id: string, qs: typeof MAIN_QUESTIONS, level: 0 | 2): BoardSession => ({
      id, closeness: 2, ownerDevice: false, galaxySeed: 9, words: [1, 2, 3], endedAt: "2026-12-01T00:00:00Z", asked: qs.length, rounds: Math.ceil(qs.length / 17),
      answers: qs.map(q => ({ questionId: q.id, version: q.version, level })),
    });
    const session = async () => (await run(f, "session")).json();
    board.push(one("A", MAIN_QUESTIONS.slice(0, 17), 2));
    let v = await session();
    expect(v.sky.agreement).toBe(100);
    expect(v.card).toMatchObject({ agreement: 100, friends: 1 });
    // B(반대로 답함)는 대기: 은하는 하늘에 바로 보이고 친구 수도 2명이지만, 싱크로율 · B 은하의 싱크로율 · 한 줄은 아직 없다.
    board.push(one("B", MAIN_QUESTIONS.slice(17, 34), 0));
    v = await session();
    expect(v.sky.friends).toHaveLength(2);
    expect(v.sky.agreement).toBe(100);
    expect(v.sky.friends[1]).toMatchObject({ agree: null, line: null });
    expect(v.card).toMatchObject({ agreement: 100, friends: 2 });
    expect((await (await run(f, "record")).json()).sheet.head).toMatchObject({ agreement: 100, friends: 1, pending: 1 });
    // C가 오면 B · C가 함께 반영된다 — 어느 화면이 먼저 열려도 같은 값.
    board.push(one("C", MAIN_QUESTIONS.slice(34, 51), 2));
    v = await session();
    const rec = (await (await run(f, "record")).json()).sheet.head;
    expect(v.sky.agreement).toBe(rec.agreement);
    expect(v.card).toMatchObject({ agreement: rec.agreement, friends: 3 });
    expect(rec).toMatchObject({ friends: 3, pending: 0 });
    expect(v.sky.agreement).toBeLessThan(100);
    expect(v.sky.friends[1].agree).toBeLessThan(50);
    expect(JSON.stringify(v)).not.toMatch(/reflection/);
  });
  it("문항 버전이 바뀌면 85를 끝낸 뒤에도 그 문항만 다시 받는다(감사 F3)", async () => {
    const f = fakes({ snapshot: consented });
    await post(f, "profile", profileBody());
    await answerAll(f); await post(f, "complete"); await post(f, "words", { words: [1, 2, 3] });
    // soc-3의 저장된 답이 옛 버전(0)이라고 친다(soc-1 · soc-2는 R7 22.8-1에서 버전 2라 버전 1 문항 soc-3 · soc-4를 쓴다).
    f.attempts[0].answers.set("soc-3", { questionId: "soc-3", version: 0, level: 2 });
    const view = await (await run(f, "session")).json();
    expect(view.self.answers["soc-3"]).toBeUndefined();
    expect((await post(f, "answer", { questionId: "soc-3", version: 1, level: 3 })).status).toBe(200);
    expect((await post(f, "answer", { questionId: "soc-3", version: 1, level: 0 })).status).toBe(409);
    expect((await post(f, "answer", { questionId: "soc-4", version: 1, level: 0 })).status).toBe(409);
  });
  it("친구 문장만 바뀐 문항의 옛 내 답은 그대로 쓴다 — 「바뀐 질문」이 다시 열리지 않는다(R8 23.6)", async () => {
    const f = fakes({ snapshot: consented });
    await post(f, "profile", profileBody());
    await answerAll(f); await post(f, "complete"); await post(f, "words", { words: [1, 2, 3] });
    // soc-1: R7 22.8-1에서 친구 문장만 바뀜(판 2, 내 문장은 1판부터 그대로). lead-2: R6에서 내 문장도 바뀜.
    f.attempts[0].answers.set("soc-1", { questionId: "soc-1", version: 1, level: 2 });
    f.attempts[0].answers.set("lead-2", { questionId: "lead-2", version: 1, level: 2 });
    const view = await (await run(f, "session")).json();
    expect(view.self.answers["soc-1"]).toBe(2);
    expect(view.self.answers["lead-2"]).toBeUndefined();
    expect((await post(f, "answer", { questionId: "soc-1", version: 2, level: 3 })).status).toBe(409);
    expect((await post(f, "answer", { questionId: "soc-1", version: 1, level: 3 })).status).toBe(400);
    expect((await post(f, "answer", { questionId: "lead-2", version: 2, level: 3 })).status).toBe(200);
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
  it("측정 하고 돌아오기(R6 21.14): 돌아갈 곳(?next=)은 사이트 안 경로만 — 열린 이동 막기", () => {
    // 받는 것: "/"로 시작하는 우리 경로(쿼리 · # 그대로, 정리한 꼴로).
    expect(["/", "/reports/report_abc123def4567", "/products?tab=love#top", "/report/new?product=love", "/a/./b"].map(safeReturnPath))
      .toEqual(["/", "/reports/report_abc123def4567", "/products?tab=love#top", "/report/new?product=love", "/a/b"]);
    // 받지 않는 것: 바깥 주소 · 스킴 · "//" · "/\" · 정리하면 "//"가 되는 꼴 · 제어 문자 · 공백(탭 · 줄바꿈을 지우면 "//") · 역슬래시 · API · 로그인 · 개발 경로 · 너무 긴 값 · 문자열 아님.
    const bad = ["//evil.example", "///evil.example", "/\\evil.example", "\\evil.example", "https://evil.example", "http:/evil.example", "javascript:alert(1)", "evil.example", "",
      "/..//evil.example", "/.//evil.example", "/\t/evil.example", "/\n/evil.example", " /reports", "/re ports", "/a\\b", "/api/mirror/handoff?t=x", "/API/x", "/auth/logout", "/dev/v5-login?as=t5",
      `/${"a".repeat(RETURN_PATH_MAX)}`, null, 3, ["/x"]];
    for (const v of bad) expect(safeReturnPath(v), String(v)).toBeNull();
    // 넘김 주소(서버): 시작 주소 + ?next=(인코딩 · 거른 값)만. 이상하면 시작 주소만, 넘김 행 칸(200자)을 넘어도 시작 주소만.
    expect(safeMirrorNext("/start?next=%2Freports%2Fr1")).toBe("/start?next=%2Freports%2Fr1");
    expect(safeMirrorNext("/?next=/products")).toBe("/?next=%2Fproducts");
    expect(["/start?next=%2F%2Fevil.example", "/start?next=https%3A%2F%2Fevil.example", "/start?next=%E0%A4%A", "/start?next=%2F..%2F%2Fevil.example"].map(safeMirrorNext)).toEqual(["/start", "/start", "/start", "/start"]);
    expect(["/me?next=%2Fx", "/start?next=%2Fx&ask=1", "/x?next=%2Fy", "//start?next=%2Fx"].map(safeMirrorNext)).toEqual(["/", "/", "/", "/"]);
    expect(safeMirrorNext(`/start?next=${encodeURIComponent(`/${"가".repeat(40)}`)}`)).toBe("/start");
  });
  it("측정 하고 돌아오기(R6 21.14): 인앱 → 기본 브라우저 넘김에 ?next=가 실려 이어지고, 바깥 주소는 실리지 않는다", async () => {
    const f = fakes({ user: null }), device = "G".repeat(43);
    const go = async (next: string) => {
      const m = await (await run(f, "handoff", { method: "POST", body: { next }, cookie: `${DEVICE_COOKIE}=${device}`, ip: "1.1.1.1" })).json();
      return (await run(f, "handoff", { query: (m.path as string).slice(m.path.indexOf("?")), ip: "1.1.1.1" })).headers.get("location");
    };
    expect(await go("/start?next=%2Freports%2Fr1")).toBe(`${ORIGIN}/start?next=%2Freports%2Fr1`);
    expect(await go("/start?next=%2F%2Fevil.example")).toBe(`${ORIGIN}/start`);
    expect(await go("https://evil.example/start")).toBe(`${ORIGIN}/`);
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

describe("기록 링크(R8 23.1 — 켜고 끄기 없음 · 탈퇴하면 지움)", () => {
  const done = async (board: BoardSession[] = []) => {
    const f = fakes({ snapshot: consented, board });
    await post(f, "profile", profileBody()); await answerAll(f); await post(f, "complete"); await post(f, "words", { words: [1, 2, 3] });
    return f;
  };
  const one = (id: string, from: number): BoardSession => ({
    id, closeness: 2, ownerDevice: false, galaxySeed: 9, words: [4, 5, 6], endedAt: "2026-12-01T00:00:00Z", asked: 17, rounds: 1,
    answers: MAIN_QUESTIONS.slice(from, from + 17).map(q => ({ questionId: q.id, version: q.version, level: 2 as const })),
  });
  // 로그인 없이(손님 계정 포트) 같은 저장소로 연다 — 기록 링크는 로그인을 보지 않는다.
  const open = (f: ReturnType<typeof fakes>, query: string, ip: string | null = null) =>
    handleMirror(req("record-view", { query }), "record-view", { enabled: true, account: fakes({ user: null }).account, store: f.store, dev: true, ip, now: () => new Date("2026-11-30T03:00:00Z") });
  const tokenOf = async (f: ReturnType<typeof fakes>) => ((await (await post(f, "record-link")).json()).path as string).slice("/rec/".length);

  it("주인만 · 결과지가 생긴 뒤에만 · 처음 누를 때 한 번 만들고 그 뒤로 늘 같은 링크(/rec/토큰 — /@아이디가 아니다)", async () => {
    expect((await post(fakes({ user: null }), "record-link")).status).toBe(401);
    const f = fakes({ snapshot: consented });
    await post(f, "profile", profileBody());
    expect((await post(f, "record-link")).status).toBe(409);
    expect(f.links.size).toBe(0);
    await answerAll(f); await post(f, "complete"); await post(f, "words", { words: [1, 2, 3] });
    const a = await (await post(f, "record-link")).json(), b = await (await post(f, "record-link")).json();
    expect(a.path).toMatch(/^\/rec\/rl_[A-Za-z0-9_-]{32}$/);
    expect(b.path).toBe(a.path);
    expect(a.path).not.toContain("minji");
    expect(f.links.size).toBe(1);
    expect((await run(f, "record-link")).status).toBe(405);
    expect((await run(f, "record-link", { method: "POST", body: {}, origin: "https://evil.example" })).status).toBe(403);
  });

  it("토큰 없음 · 꼴이 틀림 · 없는 토큰 → 404, 맞는 토큰은 로그인 없이 200, 탈퇴 뒤에는 같은 링크가 404", async () => {
    const f = await done(), t = await tokenOf(f);
    for (const q of ["", "?t=", "?t=rl_short", `?t=${t.slice(0, -1)}${t.endsWith("A") ? "B" : "A"}`, `?t=gr_${t.slice(3)}`, `?t=${t}x`]) {
      const r = await open(f, q);
      expect(r.status, q).toBe(404); expect((await r.json()).code).toBe("NOT_FOUND");
    }
    const ok = await open(f, `?t=${t}`);
    expect(ok.status).toBe(200);
    expect(ok.headers.get("cache-control")).toContain("no-store");
    await f.store.withdraw("u-1");
    expect((await open(f, `?t=${t}`)).status).toBe(404);
  });

  it("친구 0 · 1명(+대기 1명) · 2명(둘 다 반영): 친구 답 없이 다시 그린 결과지 — 싱크로율 · 친구가 본 대표 결 · 나/친구 비교 · 친구만 고른 단어 0 · 3명부터는 주인 기록과 같은 값 · 주인 전용(다음 단계 · 대기 줄) 없음", async () => {
    const board: BoardSession[] = [];
    const f = await done(board), t = await tokenOf(f);
    const view = async () => { const r = await (await open(f, `?t=${t}`)).json(); expect(JSON.stringify(r)).not.toMatch(/reflection|issueNo|u-1/); return r as { name: string; handle: string; receiving: boolean; friendsHidden: boolean; sheet: ResultSheet }; };
    const noFriends = (s: ResultSheet) => {
      expect(s.head).toMatchObject({ friends: 0, answers: 0, agreement: null, pending: 0 });
      expect(s.summary.topOthers ?? null).toBeNull(); expect(s.summary.words ?? null).toBeNull(); expect(s.summary.split ?? null).toBeNull(); expect(s.summary.same ?? null).toBeNull();
      expect(s.summary.names.others).toBeNull();
      expect(s.indicators.every(x => x.others === null && x.othersLabel === null)).toBe(true);
      expect(s.mbti.friendsOpen).toBe(false); expect(s.johari).toBeUndefined(); expect(s.next).toBeUndefined();
    };
    let v = await view();
    expect(v).toMatchObject({ name: "민지", handle: "minji.k", receiving: true, friendsHidden: true });
    noFriends(v.sheet);
    board.push(one("A", 0));
    expect((await (await run(f, "record")).json()).sheet.head).toMatchObject({ friends: 1, pending: 0 });
    board.push(one("B", 17));
    v = await view();
    expect(v.friendsHidden).toBe(true);
    noFriends(v.sheet);
    // 같은 때 주인 기록: 1명 반영 · 1명 대기(링크에는 둘 다 보이지 않는다).
    expect((await (await run(f, "record")).json()).sheet.head).toMatchObject({ friends: 1, pending: 1 });
    // 둘이 한꺼번에 반영된 2명도 3명 전이라 숨긴다.
    const two = await done([one("A", 0), one("B", 17)]), t2 = await tokenOf(two);
    expect((await (await run(two, "record")).json()).sheet.head).toMatchObject({ friends: 2, pending: 0 });
    const v2 = await (await open(two, `?t=${t2}`)).json();
    expect(v2.friendsHidden).toBe(true); noFriends(v2.sheet);
    board.push(one("C", 34));
    v = await view();
    expect(v.friendsHidden).toBe(false);
    const own = (await (await run(f, "record")).json()).sheet as ResultSheet;
    expect(own.head.friends).toBe(RECORD_FRIENDS_MIN);
    expect(own.next).toBeTruthy();
    const { next: _next, ...rest } = own; void _next;
    expect(v.sheet).toEqual({ ...rest, head: { ...own.head, pending: 0 } });
    expect(v.sheet.summary.topOthers).toBeTruthy();
  });

  it("그림: 링크로 보는 화면에는 주인 단추(공유 · 다음 단계 · 대기 줄 · 뒤로)가 0개, 3명 전에는 친구 부분 자리 3곳에 안내 한 줄 · 아래 「나도 해 보기」 · 「OO에게 답해 주기」", async () => {
    const board: BoardSession[] = [one("A", 0)];
    const f = await done(board), t = await tokenOf(f);
    await open(f, `?t=${t}`);
    board.push(one("B", 17));
    const hidden = (await (await open(f, `?t=${t}`)).json()) as { friendsHidden: boolean; sheet: ResultSheet };
    const own = (await (await run(f, "record")).json()).sheet as ResultSheet;
    const ownerHtml = renderToStaticMarkup(createElement(RecordSheet, { sheet: own, onShare: () => undefined }));
    expect(ownerHtml).toContain("data-sheet-share"); expect(ownerHtml).toContain("data-pending-line");
    const html = renderToStaticMarkup(createElement(RecordSheet, { sheet: hidden.sheet, friendsHidden: hidden.friendsHidden }));
    for (const owner of ["data-sheet-share", "data-sheet-next", "data-pending-line", "data-record-share", "aria-label=\"닫기\"", "data-num=\"agreement\"", "data-head-line"]) expect(html, owner).not.toContain(owner);
    expect(html.split(FRIENDS_HIDDEN_LINE)).toHaveLength(4);
    for (const at of ["head", "summary", "indicators"]) expect(html).toContain(`data-friends-hidden="${at}"`);
    expect(html).toContain("민지의 결 리포트");
    board.push(one("C", 34));
    const shown = (await (await open(f, `?t=${t}`)).json()) as { friendsHidden: boolean; sheet: ResultSheet };
    const open3 = renderToStaticMarkup(createElement(RecordSheet, { sheet: shown.sheet, friendsHidden: shown.friendsHidden }));
    expect(open3).not.toContain(FRIENDS_HIDDEN_LINE); expect(open3).toContain("data-num=\"agreement\""); expect(open3).not.toContain("data-sheet-share");
    const page = renderToStaticMarkup(createElement(RecordView, { token: t, name: "민지", handle: "minji.k", receiving: true, appPath: "/start" }));
    expect(page).toContain('href="/start"'); expect(page).toContain("나도 해 보기");
    expect(page).toContain('href="/@minji.k"'); expect(page).toContain("민지에게 답해 주기");
    for (const owner of ["data-mirror-layer", "data-record-share", "aria-label=\"닫기\"", "data-browser-gate"]) expect(page, owner).not.toContain(owner);
    expect(renderToStaticMarkup(createElement(RecordView, { token: t, name: "민지", handle: "minji.k", receiving: false, appPath: "/" }))).not.toContain("답해 주기");
  });

  it("폭주 제한: 친구 링크 열기(view)와 같은 값(기기 300 · IP 3000 / 시간)을 「record」 칸으로 따로 센다 → 넘으면 429", async () => {
    const f = await done(), t = await tokenOf(f);
    f.rate.keys.length = 0;
    expect((await open(f, `?t=${t}`, "203.0.113.7")).status).toBe(200);
    expect(f.rate.keys.map(k => k.split(":").slice(0, 2).join(":"))).toEqual(["record:dev", "record:ip"]);
    expect(f.rate.keys.join(" ")).not.toContain("203.0.113.7");
    f.rate.hits = 301;
    const r = await open(f, `?t=${t}`);
    expect(r.status).toBe(429); expect((await r.json()).code).toBe("RATE_LIMITED");
    f.rate.hits = 300;
    expect((await open(f, `?t=${t}`)).status).toBe(200);
  });

  it("기록은 /@아이디로 열리지 않는다: 친구 화면 · 랜딩은 결과지를 부르지 않고, 인앱 관문(BrowserGate)도 기록 링크 화면에 없다", () => {
    const read = (p: string) => readFileSync(p, "utf8");
    for (const p of ["src/app/u/[handle]/page.tsx", "src/components/mirror/friend/FriendApp.tsx", "src/components/mirror/friend/FriendEntry.tsx"]) {
      expect(read(p), p).not.toMatch(/record-view|RecordSheet|RecordView|"record"/);
    }
    const page = read("src/app/rec/[token]/page.tsx");
    expect(page).toMatch(/if \(!mirrorRoutesEnabled\(\)\) notFound\(\)/);
    expect(page).toMatch(/robots: \{ index: false, follow: false \}/);
    expect(page).not.toMatch(/import[^;]*BrowserGate|<BrowserGate/);
    expect(read("src/components/mirror/record/Record.tsx")).not.toMatch(/import[^;]*BrowserGate|<BrowserGate/);
  });
});
