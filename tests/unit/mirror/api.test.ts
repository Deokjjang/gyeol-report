// 「남이 본 나」 v2 서버 라우트 본체(handleMirror): 관문 · 출처 · 동의 재사용 · 프로필(MBTI) · 테스트 넷 답(MEASURE-01) · 끝내기 · 단어 · 스냅샷 · 다시 하기 · 일회용 토큰. 외부 호출 0.
import { NextRequest, NextResponse } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { HIDDEN_FACETS, HIDDEN_QUESTIONS, MAIN_QUESTIONS, questionsOf, testOf, testQuestions, type FacetId, type Question, type TestId } from "../../../src/data/mirror/questions";
import { WORD_TEST } from "../../../src/data/mirror/names";
import type { AccountPort } from "../../../src/lib/account/handler";
import { ACCOUNT_POLICY_VERSIONS, type AccountIdentity, type AccountSnapshot } from "../../../src/lib/account/policy";
import { adminResetPhotos, DEVICE_COOKIE, deviceHash, GUEST_NAME, GUEST_TTL_SECONDS, handleMirror, HANDOFF_FROM_COOKIE, HANDOFF_SECONDS, PHOTO_PATH_RE, RECORD_FRIENDS_MIN, safeMirrorNext, withoutHidden, type GuestDraft, type MirrorProfile, type MirrorStore, type SelfState, type ShareCardRow } from "../../../src/lib/mirror/api";
import { DEFAULT_CROP, PHOTO_BLOCKED, PHOTO_RULES, type PhotoCheck, type PhotoCrop, type ShareTest } from "../../../src/lib/mirror/card";
import type { MirrorPhotos, Moderate } from "../../../src/lib/mirror/photos";
import { FRIENDS_HIDDEN_LINE, HIDDEN_LOCKED, type ResultSheet } from "../../../src/lib/mirror/report";
import { RecordSheet, RecordView } from "../../../src/components/mirror/record/Record";
import { readFileSync } from "node:fs";
import { RETURN_PATH_MAX, safeReturnPath } from "../../../src/lib/mirror/returnPath";
import type { BoardSession } from "../../../src/lib/mirror/friend";
import { mergeDone, type Answer, type Level, type MeasureSnapshot } from "../../../src/lib/mirror/measure";
import { entryOf, TERMS_TITLE, SignupScreen } from "../../../src/components/mirror/screens";
import type { Member } from "../../../src/components/mirror/client";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";

const ORIGIN = "http://localhost:3100";
const USER: AccountIdentity = { id: "u-1", provider: "kakao", displayName: "카카오 민지" };
const consented: AccountSnapshot = { profile: { id: "u-1", provider: "kakao", displayName: "민지" }, consents: Object.entries(ACCOUNT_POLICY_VERSIONS).map(([t, v]) => ({ consent_type: t as "terms", document_version: v, is_agreed: true, required: true, recorded_at: "2026-11-01" })), contact: null };

/** 저장된 답 한 줄(mirror_self_answers · mirror_guest_answers와 같은 꼴): at = answered_at(ms). */
type Row = Answer & { at: number };
const strip = (list: readonly Row[]): Answer[] => list.map(({ questionId, version, level }) => ({ questionId, version, level }));

function fakes(opts: { user?: AccountIdentity | null; snapshot?: AccountSnapshot; board?: BoardSession[] } = {}) {
  let profile: MirrorProfile | null = null;
  // 공유 카드(MAIN-06): 테스트 → 저장 줄 · 사진 저장소(경로 → JPEG) · 검사(기본 통과).
  const cards = new Map<ShareTest, ShareCardRow>(), files = new Map<string, Uint8Array>(), photoLog: string[] = [];
  const blankCard = (test: ShareTest): ShareCardRow => ({ test, line: null, mode: "cover", photoPath: null, crop: null, check: null, resetNotice: false });
  const photos: MirrorPhotos & { up: boolean } = {
    up: true,
    ready: async () => photos.up,
    put: async (path, jpeg) => { photoLog.push(`put ${path}`); files.set(path, jpeg); return true; },
    get: async path => files.get(path) ?? null,
    remove: async paths => { for (const x of paths) { photoLog.push(`remove ${x}`); files.delete(x); } return true; },
    removeUser: async userId => { for (const x of [...files.keys()]) if (x.startsWith(`${userId}/`)) { photoLog.push(`remove ${x}`); files.delete(x); } return true; },
    signed: async paths => new Map(paths.map(x => [x, `https://storage.test/sign/${x}?token=t`])),
  };
  const moderate = vi.fn<Moderate>(async () => "pass");
  // 시도마다 답(MEASURE-01): 테스트 넷 모두 한 시도에 · words = 테스트마다 3개씩 이어 붙인 배열(최대 9).
  const attempts: { no: number; done: string | null; words: number[] | null; answers: Map<string, Row> }[] = [];
  // 답한 시각(answered_at): 저장소 시계처럼 답 하나마다 1ms씩 민다 — 가장 최근에 끝낸 테스트(mergeDone last)를 고르는 데만 쓴다.
  let tick = Date.parse("2026-11-30T02:00:00.000Z");
  const answeredAt = () => ++tick;
  const issues: { issueNo: number; issuedAt: string; stage: string; report: unknown }[] = [];
  const devices: string[] = [], snapshots: MeasureSnapshot[] = [], handoffs = new Map<string, { deviceHash: string; ipKey: string | null; next: string; expiresAt: string }>();
  // 기록 링크(R8 23.1): 주인 → 토큰(mirror_record_links와 같이 주인마다 하나, 탈퇴하면 지움). rate = 폭주 제한 칸이 돌려줄 횟수 · keys = 센 칸.
  const links = new Map<string, string>(), rate = { hits: 1, keys: [] as string[] };
  // 로그인 전 답(R9 24.3): 기기 해시 → 묶음(mirror_guest_drafts + answers와 같은 꼴). clock = 저장소의 now()(요청 시각과 따로 민다). funnel = 서버가 센 단계.
  //  답에는 답한 시각을 함께 둔다(저장소 guestDraft는 돌려주지 않고, 붙이기 SQL만 그대로 옮긴다).
  const guests = new Map<string, Omit<GuestDraft, "answers"> & { answers: Row[] }>(), clock = { now: "2026-11-30T03:00:00.000Z" }, funnel = vi.fn();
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
    handleTaken: async (h: string) => h === "taken.one",
    saveProfile: async (_u: string, input: { name: string; handle: string; mbti: MirrorProfile["mbti"]; age14: boolean }) => {
      if (input.handle === "taken.one") return { ok: false, code: "HANDLE_TAKEN" };
      if (!profile && !input.age14) return { ok: false, code: "AGE_REQUIRED" };
      profile = { name: input.name, handle: input.handle, handleChangedAt: null, mbti: input.mbti, receiving: true, shareShowCount: false, shareTest: null, galaxySeed: 123, reportCode: "7KQ4P", skySeenAt: null, birthDate: null, birthTime: null };
      if (!attempts.length) attempts.push({ no: 1, done: null, words: null, answers: new Map() });
      return { ok: true };
    },
    // store.ts selfState와 같은 규칙: ① ② ③은 시도마다 그 시도의 답, ④(나만 아는 나)는 시도와 상관없이 가장 최근(번호가 큰 시도) 답.
    //  done = 테스트마다 그 테스트를 끝낸 가장 최근 시도(mergeDone — 저장소가 부르는 함수 그대로, 답한 시각과 함께).
    selfState: async (): Promise<SelfState> => {
      const rows = [...attempts].sort((a, b) => b.no - a.no), cur = rows[0];
      if (!cur) return { attempt: 0, mainCompletedAt: null, words: null, answers: [], everCompleted: false, done: null };
      const latest = new Map<string, Row & { no: number }>();
      for (const a of attempts) for (const [id, v] of a.answers) if (hidden.has(id)) { const p = latest.get(id); if (!p || p.no < a.no) latest.set(id, { ...v, no: a.no }); }
      const hiddenList: Row[] = [...latest.values()].map(x => { const { no, ...a } = x; void no; return a; });
      const own = (a: typeof cur) => [...a.answers.values()].filter(x => !hidden.has(x.questionId));
      return {
        attempt: cur.no, mainCompletedAt: cur.done, words: cur.words, answers: strip([...own(cur), ...hiddenList]), everCompleted: attempts.some(a => !!a.done),
        done: mergeDone(rows.map(a => ({ attempt: a.no, words: a.words, answers: own(a) })), hiddenList),
      };
    },
    saveSelfAnswer: async (_u: string, no: number, id: string, version: number, level: Level) => { attempts.find(a => a.no === no)!.answers.set(id, { questionId: id, version, level, at: answeredAt() }); return true; },
    // 처음 끝낸 때는 비어 있을 때만(store.ts: is("main_completed_at", null)).
    completeMain: vi.fn(async (_u: string, no: number) => { attempts.find(a => a.no === no)!.done ??= "2026-11-30T00:00:00.000Z"; return true; }),
    saveWords: async (_u: string, no: number, w: number[]) => { attempts.find(a => a.no === no)!.words = [...w]; return true; },
    // SQL mirror_new_attempt와 같게: 마지막 시도가 끝낸 것도 답도 없으면 그 번호 그대로.
    newAttempt: async () => {
      const last = attempts.at(-1)!;
      if (!last.done && !last.answers.size) return last.no;
      attempts.push({ no: last.no + 1, done: null, words: null, answers: new Map() });
      return last.no + 1;
    },
    touchDevice: async (h: string) => { devices.push(h); },
    contactName: async () => "장민지",
    mintHandoff: async (hash: string, deviceHash: string, ipKey: string | null, next: string, expiresAt: string) => { handoffs.set(hash, { deviceHash, ipKey, next, expiresAt }); return true; },
    redeemHandoff: async (hash: string, nowIso: string) => { const h = handoffs.get(hash); handoffs.delete(hash); return h && h.expiresAt > nowIso ? { deviceHash: h.deviceHash, ipKey: h.ipKey, next: h.next } : null; },
    withdraw: async (u: string) => { links.delete(u); profile = null; return true; },
    recordLink: async (u: string, candidate: string) => { if (!profile) return null; if (!links.has(u)) links.set(u, candidate); return links.get(u)!; },
    ownerByRecordToken: async (t: string) => [...links].find(([, v]) => v === t)?.[0] ?? null,
    rateHit: async (key: string) => { rate.keys.push(key); return rate.hits; },
    touchSkySeen: async () => undefined,
    // share_test(MEASURE-01 6): test가 있을 때만 바꾼다(store.ts와 같게).
    saveShare: async (_u: string, showCount: boolean, test?: TestId | null) => { profile = profile && { ...profile, shareShowCount: showCount, ...(test ? { shareTest: test } : null) }; return true; },
    // 공유 카드(MAIN-06 — mirror_share_cards와 같은 규칙: 테스트마다 한 줄, 사진 칸은 경로 · 검사가 함께).
    shareCards: async () => [...cards.values()].map(c => ({ ...c })),
    saveShareCard: async (_u: string, test: ShareTest, patch: { line?: string | null; mode?: "cover" | "photo"; crop?: PhotoCrop }) => {
      const c = cards.get(test) ?? blankCard(test);
      if (patch.mode === "photo" && !c.photoPath) return false;
      cards.set(test, { ...c, ...(patch.line !== undefined ? { line: patch.line } : {}), ...(patch.mode ? { mode: patch.mode } : {}), ...(patch.crop ? { crop: patch.crop } : {}) });
      return true;
    },
    setSharePhoto: async (_u: string, test: ShareTest, path: string, check: PhotoCheck) => {
      const c = cards.get(test) ?? blankCard(test), old = c.photoPath;
      cards.set(test, { ...c, mode: "photo", photoPath: path, crop: { ...DEFAULT_CROP }, check });
      return old;
    },
    clearSharePhoto: async (_u: string, test: ShareTest) => { const c = cards.get(test); if (c) cards.set(test, { ...c, mode: "cover", photoPath: null, crop: null, check: null }); return true; },
    setPhotoCheck: async (_u: string, test: ShareTest, path: string, check: PhotoCheck) => { const c = cards.get(test); if (c?.photoPath === path) cards.set(test, { ...c, check }); return true; },
    resetSharePhotos: async () => { let n = 0; for (const [k, c] of cards) if (c.photoPath) { cards.set(k, { ...c, mode: "cover", photoPath: null, crop: null, check: null, resetNotice: true }); n++; } return n; },
    ackShareNotice: async () => { for (const [k, c] of cards) cards.set(k, { ...c, resetNotice: false }); return true; },
    setReceiving: async (_u: string, on: boolean) => { profile = profile && { ...profile, receiving: on }; return true; },
    board: async () => opts.board ?? [],
    lastIssue: async () => issues.at(-1) ?? null,
    publishIssue: async (_u: string, issueNo: number, stage: string, report: unknown, snap: MeasureSnapshot) => { issues.push({ issueNo, issuedAt: "2026-11-30T03:00:00Z", stage, report }); snapshots.push(snap); return true; },
    // 저장소 guestDraft는 답한 시각을 읽지 않는다(question_id · question_version · level만).
    guestDraft: async (h: string): Promise<GuestDraft | null> => { const d = guests.get(h); return d ? { ...d, answers: strip(d.answers) } : null; },
    guestStart: async (h: string, personSeed: string, galaxySeed: number, staleBefore: string) => {
      const d = guests.get(h); if (d && d.updatedAt < staleBefore) guests.delete(h);
      if (!guests.has(h)) guests.set(h, { personSeed, galaxySeed, mainCompletedAt: null, words: null, updatedAt: clock.now, answers: [] });
      return true;
    },
    guestAnswer: async (h: string, questionId: string, version: number, level: Answer["level"]) => { const d = guests.get(h)!; d.answers = [...d.answers.filter(a => a.questionId !== questionId), { questionId, version, level, at: answeredAt() }]; d.updatedAt = clock.now; return true; },
    guestComplete: async (h: string) => { const d = guests.get(h)!; d.mainCompletedAt ??= clock.now; d.updatedAt = clock.now; return true; },
    guestWords: async (h: string, w: number[]) => { const d = guests.get(h)!; d.words = [...w]; d.updatedAt = clock.now; return true; },
    guestMove: async (from: string, to: string) => { const d = guests.get(from); if (!d || from === to) return false; guests.delete(to); guests.set(to, d); guests.delete(from); return true; },
    // SQL mirror_guest_claim과 같은 규칙(실제 SQL은 migration.test.ts가 PGlite로 확인한다).
    guestClaim: async (_u: string, h: string, ttl: number) => {
      const d = guests.get(h);
      if (!d) return { claimed: false };
      if (Date.parse(d.updatedAt) < Date.parse(clock.now) - ttl * 1000 || !d.answers.length) { guests.delete(h); return { claimed: false }; }
      if (!attempts.length) return null;
      const fresh = !attempts.some(a => a.done);
      let target = attempts.at(-1)!;
      if (target.done) { target = { no: target.no + 1, done: null, words: null, answers: new Map() }; attempts.push(target); }
      for (const a of d.answers) target.answers.set(a.questionId, { ...a }); // 답한 시각도 그대로(answered_at = excluded.answered_at)
      if (d.mainCompletedAt) { target.done ??= d.mainCompletedAt; target.words = d.words ?? target.words; }
      if (fresh && profile) profile = { ...profile, galaxySeed: d.galaxySeed, personSeed: d.personSeed };
      guests.delete(h);
      return { claimed: true, main: !!d.mainCompletedAt, words: !!d.words, fresh };
    },
  } as unknown as MirrorStore;
  return { account, store, devices, snapshots, attempts, issues, handoffs, links, rate, guests, clock, funnel, cards, files, photos, photoLog, moderate, getProfile: () => profile, setSnapshot: (x: AccountSnapshot) => { snapshot = x; } };
}
const PHONE_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const req = (action: string, init: { method?: string; body?: unknown; origin?: string | null; cookie?: string; query?: string; ua?: string; site?: string } = {}) => {
  const headers: Record<string, string> = { host: "localhost:3100", "user-agent": init.ua ?? PHONE_UA };
  if (init.site) headers["sec-fetch-site"] = init.site;
  if (init.origin !== null) headers.origin = init.origin ?? ORIGIN;
  if (init.cookie) headers.cookie = init.cookie;
  return new NextRequest(`${ORIGIN}/api/mirror/${action}${init.query ?? ""}`, { method: init.method ?? "GET", headers, ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}) });
};
const run = (f: ReturnType<typeof fakes>, action: string, init?: Parameters<typeof req>[1] & { ip?: string | null; at?: string; photo?: boolean }, enabled = true) =>
  handleMirror(req(action, init), action, { enabled, account: f.account, store: f.store, dev: true, ip: init?.ip ?? null, now: () => new Date(init?.at ?? "2026-11-30T03:00:00Z"), funnel: f.funnel,
    ...(init?.photo ? { photos: f.photos, moderate: f.moderate } : {}) });
const post = (f: ReturnType<typeof fakes>, action: string, body: object = {}) => run(f, action, { method: "POST", body });
const profileBody = (extra: object = {}) => ({ name: "민지", handle: "Minji.K", mbti: "INFP", age14: true, ...extra });
const consentBody = { requestId: "0b8f8c8e-1d2a-4c3b-9a8b-7c6d5e4f3a2b", terms: true, privacy: true, versions: ACCOUNT_POLICY_VERSIONS };
const answerAll = async (f: ReturnType<typeof fakes>, list: readonly Question[] = MAIN_QUESTIONS, level = 2) => { for (const q of list) expect((await post(f, "answer", { questionId: q.id, version: q.version, level })).status, q.id).toBe(200); };
/** 테스트 넷(MEASURE-01): ① 56 · ② 48 · ③ 25 · ④ 25문항. */
const T: Readonly<Record<TestId, readonly Question[]>> = { 1: testQuestions(1), 2: testQuestions(2), 3: testQuestions(3), 4: testQuestions(4) };
/** 테스트마다 그 묶음 단어 3개(names.ts WORD_TEST — ① 1 · 2 · 3, ② 6 · 7 · 11, ③ 0 · 4 · 9). ④는 단어가 없다. */
const W: Readonly<Record<1 | 2 | 3, number[]>> = { 1: [1, 2, 3], 2: [6, 7, 11], 3: [0, 4, 9] };
/** 테스트 하나 끝내기: 그 테스트 문항을 다 답함 → 끝내기(test) → (① ② ③) 그 묶음 단어 3개. */
const finish = async (f: ReturnType<typeof fakes>, t: TestId, level = 2, words: number[] | null = t === 4 ? null : W[t]) => {
  await answerAll(f, T[t], level);
  expect((await post(f, "complete", { test: t })).status).toBe(200);
  if (words) expect((await post(f, "words", { test: t, words })).status).toBe(200);
};
/** 친구 한 묶음 = 성향 단위(FREE-01 §4): ① 첫 묶음 4성향 32 · 둘째 3성향 24, ② 3성향 24 + 24, ③ 5성향 25 한 번에. */
const facetsQ = (...fs: FacetId[]): Question[] => fs.flatMap(f => [...questionsOf(f)]);
const R1A = facetsQ("emo", "worry", "emp", "trust"), R1B = facetsQ("check", "dist", "clash"), R2A = facetsQ("soc", "lead", "plan"), R2B = facetsQ("drive", "imag", "inq");
/** 측정 스냅샷 + MEASURE-01 테스트 표시(measure.ts SnapshotTests). */
type Snap = MeasureSnapshot & { tests: { v: number; done: number[]; words: Record<string, number[]>; friendWords: Record<string, unknown> } };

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
    // R9 24.3: 이 브라우저의 로그인 전 답(없으면 null — 예시 기록부터).
    expect(await r.json()).toEqual({ account: "guest", guest: null });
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
    expect(saved).toMatchObject({ account: "member", profile: { name: "민지", handle: "minji.k", mbti: "INFP", reportCode: "7KQ4P", receiving: true, share: { showCount: false, test: null } }, self: { attempt: 1, mainCompletedAt: null, tests: [], current: [], last: null } });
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
  it("테스트 넷(MEASURE-01): 4단계 레벨만 · 끝내기는 test(1~4)가 있어야 · 그 테스트 문항을 다 답해야 끝 · 순서는 자유(④부터도) · 「처음 끝낸 때」는 처음 끝낸 테스트에 한 번", async () => {
    const f = fakes({ snapshot: consented });
    expect((await post(f, "answer", { questionId: "soc-3", version: 1, level: 3 })).status).toBe(409);
    await post(f, "profile", profileBody());
    expect((await post(f, "answer", { questionId: "soc-9", version: 1, level: 3 })).status).toBe(400);
    expect((await post(f, "answer", { questionId: "soc-3", version: 2, level: 3 })).status).toBe(400);
    expect((await post(f, "answer", { questionId: "soc-3", version: 1, level: 4 })).status).toBe(400);
    // ① 7성향 × 8 · ② 6성향 × 8 · ③ 5성향 × 5 · ④ 5성향 × 5 = 154문항(친구에게도 묻는 129 + 나만 답하는 25).
    expect([T[1].length, T[2].length, T[3].length, T[4].length]).toEqual([56, 48, 25, 25]);
    expect(MAIN_QUESTIONS).toHaveLength(129); expect(HIDDEN_QUESTIONS).toHaveLength(25);
    // 순서는 자유: ④(나만 아는 나)부터 답해도 된다(예전 「15는 필수를 끝낸 뒤에만」 SELF_ORDER는 없앴다).
    expect((await post(f, "answer", { questionId: "gain-1", version: 1, level: 3 })).status).toBe(200);
    for (const bad of [{}, { test: 0 }, { test: 5 }, { test: "1" }, { test: 1.5 }, { test: null }]) {
      const r = await post(f, "complete", bad);
      expect(r.status, JSON.stringify(bad)).toBe(400); expect((await r.json()).code).toBe("INPUT_INVALID");
    }
    await answerAll(f, T[1].slice(0, 55));
    await answerAll(f, T[2]); // ②를 먼저 다 답해도 ①이 하나 빠지면 ①은 끝낼 수 없다
    const miss = await post(f, "complete", { test: 1 });
    expect(miss.status).toBe(409); expect((await miss.json()).code).toBe("SELF_INCOMPLETE");
    expect((await post(f, "complete", { test: 3 })).status).toBe(409); // 하나도 안 답한 ③
    expect(f.attempts[0].done).toBeNull();
    await answerAll(f, T[1].slice(55));
    const done = await (await post(f, "complete", { test: 1 })).json();
    expect(done.self.mainCompletedAt).toBe("2026-11-30T00:00:00.000Z");
    expect(Object.keys(done.self.answers)).toHaveLength(56 + 48 + 1);
    // 끝내기만 하고 단어 전: 아직 끝난 테스트가 아니다(테스트 끝 = 그 테스트 문항 다 + 단어 3개).
    expect(done.self).toMatchObject({ tests: [], current: [], last: null });
    // 다른 테스트를 끝내도 「처음 끝낸 때」(로그인 · 공유 계기)는 다시 쓰지 않는다.
    expect((await post(f, "complete", { test: 2 })).status).toBe(200);
    expect((await post(f, "complete", { test: 1 })).status).toBe(200);
    expect(vi.mocked(f.store.completeMain)).toHaveBeenCalledTimes(1);
    // ④는 단어 없이 다 답하고 끝내면 끝 — 끝낸 테스트에 바로 든다.
    await answerAll(f, T[4].filter(q => q.id !== "gain-1"), 3);
    const four = await (await post(f, "complete", { test: 4 })).json();
    expect(four.self).toMatchObject({ mainCompletedAt: "2026-11-30T00:00:00.000Z", tests: [4], current: [4], last: 4 });
    expect(Object.keys(four.self.answers)).toHaveLength(56 + 48 + 25);
  });
  it("테스트마다 고정(MEASURE-01): 그 시도에서 끝낸(답 + 단어) 테스트 문항만 고정 · 다 답했어도 단어 전에는 고칠 수 있다 · 다른 테스트는 이어서 답한다 · ④는 늘 다시", async () => {
    const f = fakes({ snapshot: consented });
    await post(f, "profile", profileBody());
    await finish(f, 3); // ③부터(순서 자유)
    let s = await (await run(f, "session")).json();
    expect(s.self).toMatchObject({ tests: [3], current: [3], last: 3, words: W[3] });
    expect((await post(f, "answer", { questionId: "mood-1", version: 1, level: 0 })).status).toBe(409);
    const locked = await post(f, "answer", { questionId: "adapt-5", version: 1, level: 0 });
    expect(locked.status).toBe(409); expect((await locked.json()).code).toBe("SELF_DONE");
    const first = T[1][0], last = T[1][55];
    await answerAll(f, T[1].slice(0, 55));
    expect((await post(f, "answer", { questionId: first.id, version: first.version, level: 0 })).status).toBe(200); // 아직 ①을 다 답하지 않음
    await answerAll(f, [last]);
    expect((await post(f, "complete", { test: 1 })).status).toBe(200);
    expect((await post(f, "answer", { questionId: first.id, version: first.version, level: 3 })).status).toBe(200); // 다 답했어도 단어 전 — 고칠 수 있다
    expect((await post(f, "words", { test: 1, words: W[1] })).status).toBe(200);
    for (const q of [first, last]) expect((await post(f, "answer", { questionId: q.id, version: q.version, level: 0 })).status, q.id).toBe(409);
    s = await (await run(f, "session")).json();
    expect(s.self).toMatchObject({ tests: [1, 3], current: [1, 3], last: 1, words: [...W[3], ...W[1]] });
    expect(s.self.answers[first.id]).toBe(3);
    // ②는 아직 안 끝남 — 이어서 답하고 고칠 수 있다. ④는 다 답하고 끝낸 뒤에도 늘 다시.
    await answerAll(f, T[2].slice(0, 3)); await answerAll(f, T[2].slice(0, 3), 0);
    await answerAll(f, T[4], 3);
    expect((await (await post(f, "complete", { test: 4 })).json()).self).toMatchObject({ tests: [1, 3, 4], current: [1, 3, 4], last: 4 });
    await answerAll(f, T[4], 0);
  });
  it("단어(MEASURE-01 5): 테스트마다 그 묶음에서 서로 다른 3개 · 그 테스트를 다 답하고 처음 끝낸 뒤 · 다른 테스트 단어는 그대로 · 저장하면 측정 스냅샷 한 장(유료 연결부 1)", async () => {
    const f = fakes({ snapshot: consented });
    await post(f, "profile", profileBody());
    expect((await post(f, "words", { test: 1, words: W[1] })).status).toBe(409);
    await answerAll(f, T[1]);
    expect((await post(f, "words", { test: 1, words: W[1] })).status).toBe(409); // 다 답했어도 끝내기 전(처음 끝낸 때 없음)
    await post(f, "complete", { test: 1 });
    await answerAll(f, T[2]); // ②는 다 답했지만 단어 전
    for (const bad of [{ words: W[1] }, { test: 0, words: W[1] }, { test: "1", words: W[1] }]) expect((await post(f, "words", bad)).status, JSON.stringify(bad)).toBe(400);
    // 개수 · 겹침 · 다른 묶음 단어(6 = ② · 0 · 40 = ③ — 40은 새 단어) · 없는 번호(47 · −1) · 정수 아님 · 글자 → 400.
    expect([WORD_TEST[6], WORD_TEST[0], WORD_TEST[40], WORD_TEST[47]]).toEqual([2, 3, 3, undefined]);
    for (const bad of [[1, 2], [1, 1, 2], [1, 2, 3, 5], [1, 2, 6], [1, 2, 0], [1, 2, 40], [1, 2, 47], [1, 2, -1], [1, 2, 3.5], "x"]) {
      const r = await post(f, "words", { test: 1, words: bad });
      expect(r.status, String(bad)).toBe(400); expect((await r.json()).code).toBe("WORDS_INVALID");
    }
    expect(f.snapshots).toHaveLength(0);
    const ok = await (await post(f, "words", { test: 1, words: [5, 1, 39] })).json();
    expect(ok.self).toMatchObject({ words: [5, 1, 39], tests: [1], current: [1], last: 1 });
    expect(f.snapshots).toHaveLength(1);
    const snaps = f.snapshots as Snap[];
    expect(snaps[0]).toMatchObject({ schema: 2, attempt: 1, selfWords: [5, 1, 39], mbti: "INFP", people: 0, spread: {}, split: {} });
    expect(snaps[0].tests).toEqual({ v: 1, done: [1], words: { 1: [5, 1, 39] }, friendWords: {} });
    expect(snaps[0].self.emo).toBe(67);
    expect(snaps[0].self.soc).toBeNull(); // ②는 다 답했어도 단어 전 — 끝내지 않은 테스트의 면은 빈 칸
    // 첫 내부 기록(결과지 + 반영본)이 스냅샷과 함께 바로 남는다.
    expect(f.issues).toHaveLength(1);
    expect(f.issues[0]).toMatchObject({ issueNo: 1, stage: "solo", report: { kind: "sheet", reflection: { v: 1, friends: [] } } });
    // ② 단어: ① 단어는 그대로 두고 이어 붙인다(테스트마다 3개 — 최대 9).
    const two = await (await post(f, "words", { test: 2, words: W[2] })).json();
    expect(two.self).toMatchObject({ words: [5, 1, 39, ...W[2]], tests: [1, 2], last: 2 });
    expect(snaps).toHaveLength(2);
    expect(snaps[1].tests).toEqual({ v: 1, done: [1, 2], words: { 1: [5, 1, 39], 2: W[2] }, friendWords: {} });
    expect(snaps[1].self.soc).toBe(67);
    // ③ 묶음에는 새 단어 7개(40~46)가 있다. 옛 칸 selfWords는 WORDS 40개 번호(0~39)만 — 새 단어는 tests.words에만(옛 리더가 깨지지 않게).
    await answerAll(f, T[3]);
    expect((await (await post(f, "words", { test: 3, words: [46, 40, 0] })).json()).self.words).toEqual([5, 1, 39, ...W[2], 46, 40, 0]);
    expect(snaps[2].selfWords).toEqual([5, 1, 39, ...W[2], 0]);
    expect(snaps[2].tests.words[3]).toEqual([46, 40, 0]);
    const rec = await (await run(f, "record")).json();
    expect(rec.sheet.summary.names.self).toBeTruthy();
    expect(rec.sheet.next).toMatchObject({ top: true, left: 24 }); // 친구 첫 묶음(① 32 · ② 24 · ③ 25) 중 가장 작은 것
    expect(rec.sheet.head).toMatchObject({ friends: 0, answers: 0, pending: 0 });
    expect(JSON.stringify(rec)).not.toMatch(/reflection|issueNo|issuedAt/);
    // 기록 응답(MAIN-05.1 [2]): 결과지 한 장(테스트별 보기 없음) — 끝낸 테스트 · ① ② 둘 다 끝냈는지가 결과지 안에.
    expect(Object.keys(rec)).toEqual(["sheet"]);
    expect(rec.sheet).toMatchObject({ tests: [1, 2, 3], pair: true });
    expect(rec.sheet.scope).toBeUndefined();
    expect(f.issues).toHaveLength(3);
  });
  it("④ 나만 아는 나(MEASURE-01): 단어 없음(400) · 다 답하고 끝내면 그때 결과지 · 스냅샷 한 장(처음 끝낸 테스트여도) · 친구 칸 없음 · 고정하지 않는다", async () => {
    const f = fakes({ snapshot: consented });
    await post(f, "profile", profileBody());
    await answerAll(f, T[4], 3);
    const bad = await post(f, "words", { test: 4, words: W[1] });
    expect(bad.status).toBe(400); expect((await bad.json()).code).toBe("WORDS_INVALID");
    expect(f.snapshots).toHaveLength(0);
    const done = await (await post(f, "complete", { test: 4 })).json();
    expect(done.self).toMatchObject({ mainCompletedAt: "2026-11-30T00:00:00.000Z", everCompleted: true, words: null, tests: [4], current: [4], last: 4 });
    expect(f.snapshots).toHaveLength(1);
    expect(f.snapshots[0].selfWords).toEqual([]);
    expect((f.snapshots[0] as Snap).tests).toEqual({ v: 1, done: [4], words: {}, friendWords: {} });
    expect(f.snapshots[0].self.gain).toBe(100); expect(f.snapshots[0].self.emo).toBeNull();
    const rec = await (await run(f, "record")).json();
    expect(rec.sheet).toMatchObject({ tests: [4], pair: false });
    expect(rec.sheet.next).toBeUndefined(); // 친구에게 묻지 않는 테스트만 — 「친구가 답하면 …」 칸 없음
    // ④만 끝낸 주인: 기록 링크를 만들지 않는다(링크로 보일 게 없다 — MAIN-05.1 [2]).
    const link = await post(f, "record-link");
    expect(link.status).toBe(409); expect((await link.json()).code).toBe("RECORD_EMPTY");
    expect(f.links.size).toBe(0);
    // 끝낸 뒤에도 다시 답하면 결과지에 바로(내 답은 반영 대기가 없다).
    await answerAll(f, T[4], 0);
    const gain = (await (await run(f, "record")).json()).sheet.indicators.find((x: { facet: string }) => x.facet === "gain");
    expect(gain.self).toBe(0);
  });
  it("다시 하기: 새 시도(이전 답 보관) · ① ② ③ 답은 비고 ④는 남는다 · 끝낸 테스트(비교용)는 그대로 · 하나도 끝내기 전 · 새 시도를 끝내기 전에는 다시 눌러도 하나", async () => {
    const f = fakes({ snapshot: consented });
    await post(f, "profile", profileBody());
    expect((await (await post(f, "retake")).json()).self.attempt).toBe(1);
    await finish(f, 1); await finish(f, 2); await finish(f, 3); await answerAll(f, T[4]);
    const r = await (await post(f, "retake")).json();
    expect(r.self).toMatchObject({ attempt: 2, mainCompletedAt: null, everCompleted: true, words: null, tests: [1, 2, 3, 4], current: [4], last: 4 });
    expect(Object.keys(r.self.answers).sort()).toEqual(HIDDEN_QUESTIONS.map(q => q.id).sort());
    expect((await (await post(f, "retake")).json()).self.attempt).toBe(2);
    expect(f.attempts).toHaveLength(2);
    expect(f.attempts[0].answers.size).toBe(154);
    expect(f.attempts[0].words).toEqual([...W[1], ...W[2], ...W[3]]);
    // 새 시도의 ① ② ③은 처음부터 — 앞 시도에서 고정됐던 문항도 다시 답한다.
    expect((await post(f, "answer", { questionId: "mood-1", version: 1, level: 0 })).status).toBe(200);
  });
  it("다시 하기 중에도 비교는 테스트마다 그 테스트를 마지막으로 끝낸 시도로(감사 F2 · MEASURE-01): 카드 일치 · 기록 수치가 그대로, 새 시도에서 다시 끝낸 테스트만 바뀐다", async () => {
    const friend = [...R1A, ...R2A].map(q => ({ questionId: q.id, version: q.version, level: 2 as const }));
    const f = fakes({ snapshot: consented, board: [{ id: "s1", closeness: 2, ownerDevice: false, galaxySeed: 9, words: [1, 2, 3], endedAt: null, asked: friend.length, answers: friend }] });
    await post(f, "profile", profileBody());
    await finish(f, 1, 2); await finish(f, 2, 2);
    const before = await (await run(f, "session")).json();
    expect(before.card.agreement).toBe(100);
    const during = await (await post(f, "retake")).json();
    expect(during.self).toMatchObject({ attempt: 2, mainCompletedAt: null, tests: [1, 2], current: [] });
    expect(during.card.agreement).toBe(100);
    const mid = await (await run(f, "record")).json();
    expect(mid.sheet.head.agreement).toBe(100); expect(mid.sheet.tests).toEqual([1, 2]);
    // 새 시도에서 ①만 반대로(0) 다시 끝낸다: ①은 새 시도 답, ②는 그대로 앞 시도 답으로 비교한다.
    await finish(f, 1, 0);
    const after = await (await run(f, "session")).json();
    expect(after.self).toMatchObject({ attempt: 2, tests: [1, 2], current: [1], last: 1 });
    // 문항 일치 = 100 − |0 − 67| = 33(① 4성향) · 100(② 3성향) → 성향끼리 평균 (4 × 33 + 3 × 100) ÷ 7 = 61.7 → 62.
    expect(after.card.agreement).toBe(62);
    const rec = await (await run(f, "record")).json();
    // 기록 한 장(MAIN-05.1 [2])도 같은 값: ①은 새 시도 답(0), ②는 앞 시도 답(67).
    expect(rec.sheet.head.agreement).toBe(62);
    const selfOf = (id: string) => rec.sheet.indicators.find((x: { facet: string }) => x.facet === id).self;
    expect([selfOf("emo"), selfOf("soc")]).toEqual([0, 67]);
    expect(f.issues.map(i => i.issueNo)).toEqual([1, 2, 3]);
  });
  it("결과지 반영(v3 4.1 · 5장): 친구 1명은 바로 · 2번째는 대기 줄 · 3번째에 함께 · 내 답은 바로 · 반영할 때마다 내부 기록 + 스냅샷 · 응답에 반영본 없음", async () => {
    const board: BoardSession[] = [];
    const f = fakes({ snapshot: consented, board });
    await post(f, "profile", profileBody());
    await finish(f, 1); await finish(f, 2);
    // 친구 한 묶음 = 성향 단위(MEASURE-01): A = ① 첫 묶음 32 · B = ② 첫 묶음 24 · C = ② 둘째 묶음 24.
    const one = (id: string, qs: readonly Question[], words: number[] | null = [1, 2, 3]): BoardSession => ({
      id, closeness: 2, ownerDevice: false, galaxySeed: 9, words, endedAt: words ? "2026-12-01T00:00:00Z" : null, asked: qs.length, rounds: words ? 1 : 0,
      answers: qs.map(q => ({ questionId: q.id, version: q.version, level: 2 as const })),
    });
    const view = async () => { const r = await (await run(f, "record")).json(); expect(JSON.stringify(r)).not.toContain("reflection"); return r.sheet; };
    board.push(one("A", R1A));
    expect((await view()).head).toMatchObject({ friends: 1, answers: 32, pending: 0 });
    board.push(one("B", R2A));
    let s = await view();
    expect(s.head).toMatchObject({ friends: 1, answers: 32, pending: 1 });
    // 성향 단위 묶음이라 첫 친구 한 명이 그 성향(친구 답 8개 ≥ 6)을 바로 연다 — 싱크로율(words)을 지나 성향별 비교(domains).
    expect(s.stage).toBe("domains"); expect(s.open).toEqual(["emo", "worry", "emp", "trust"]);
    // 아직 끝내지 않은(묶음도 단어도 없는) 친구는 반영 후보가 아니다 · 내 ④ 답은 대기 중에도 바로.
    board.push(one("X", facetsQ("clash"), null));
    await answerAll(f, T[4]);
    s = await view();
    expect(s.head).toMatchObject({ friends: 1, answers: 32, pending: 1, selfAnswers: 56 + 48 + 25 });
    board.push(one("C", R2B));
    s = await view();
    expect(s.head).toMatchObject({ friends: 3, answers: 32 + 24 + 24, pending: 0 });
    expect((await view()).head.pending).toBe(0);
    // 기록: ① 끝 · ② 끝(혼자) · A 반영 · ④ 답 · A+B+C 반영 — 대기 · 같은 값 다시 열기는 기록을 남기지 않는다.
    expect(f.issues.map(i => i.issueNo)).toEqual([1, 2, 3, 4, 5]);
    expect(f.snapshots.map(x => x.people)).toEqual([0, 0, 1, 1, 3]);
    expect((f.issues.at(-1)!.report as { reflection: { friends: { id: string }[] } }).reflection.friends.map(x => x.id)).toEqual(["A", "B", "C"]);
  });
  it("공유 카드도 결과지와 같은 반영본(R4 답 4): 싱크로율은 반영된 답으로, 친구 수는 지금 값(MAIN-02: 하늘 화면은 뺐다)", async () => {
    const board: BoardSession[] = [];
    const f = fakes({ snapshot: consented, board });
    await post(f, "profile", profileBody());
    await finish(f, 1); await finish(f, 2);
    const one = (id: string, qs: readonly Question[], level: 0 | 2): BoardSession => ({
      id, closeness: 2, ownerDevice: false, galaxySeed: 9, words: [1, 2, 3], endedAt: "2026-12-01T00:00:00Z", asked: qs.length, rounds: 1,
      answers: qs.map(q => ({ questionId: q.id, version: q.version, level })),
    });
    const session = async () => (await run(f, "session")).json();
    board.push(one("A", R1A, 2));
    let v = await session();
    expect(v.card).toMatchObject({ agreement: 100, friends: 1 });
    // B(반대로 답함)는 대기: 친구 수는 2명이지만 싱크로율은 아직 그대로.
    board.push(one("B", R1A, 0));
    v = await session();
    expect(v.card).toMatchObject({ agreement: 100, friends: 2 });
    expect((await (await run(f, "record")).json()).sheet.head).toMatchObject({ agreement: 100, friends: 1, pending: 1 });
    // C가 오면 B · C가 함께 반영된다 — 어느 화면이 먼저 열려도 같은 값.
    board.push(one("C", R2A, 2));
    v = await session();
    const rec = (await (await run(f, "record")).json()).sheet.head;
    expect(v.card).toMatchObject({ agreement: rec.agreement, friends: 3 });
    expect(rec).toMatchObject({ friends: 3, pending: 0 });
    expect(v.card.agreement).toBeLessThan(100);
    expect(JSON.stringify(v)).not.toMatch(/reflection/);
  });
  it("문항 판이 바뀌면(감사 F3 · MEASURE-01) 그 테스트는 지금 시도에서 안 끝난 것 — 비교는 그 테스트를 마지막으로 끝낸 시도로, 바뀐 문항에 답하면 다시 끝나고 그때 고정(옛 「바뀐 문항만 다시 받기」 단계 없음)", async () => {
    const f = fakes({ snapshot: consented });
    await post(f, "profile", profileBody());
    await finish(f, 1); await finish(f, 2);
    const session = async () => (await run(f, "session")).json();
    // 시도 하나: soc-3의 저장된 답이 옛 판(0)이라고 친다(soc-1 · soc-2는 R7 22.8-1에서 판 2라 판 1 문항 soc-3 · soc-4를 쓴다).
    f.attempts[0].answers.set("soc-3", { questionId: "soc-3", version: 0, level: 2, at: 0 });
    let view = await session();
    expect(view.self.answers["soc-3"]).toBeUndefined();
    // ②를 끝낸 시도가 없어진다 — 지금 시도에서도, 비교(기록)에서도 빠진다.
    expect(view.self).toMatchObject({ tests: [1], current: [1] });
    const rec = await (await run(f, "record")).json();
    expect(rec.sheet.tests).toEqual([1]); expect(rec.sheet.indicators.find((x: { facet: string }) => x.facet === "soc").self).toBeNull();
    // 안 끝난 테스트라 이어서 답한다(그동안 ②의 다른 문항도 고칠 수 있다). 단어는 그대로라 바뀐 문항에 답하면 다시 끝 → 고정.
    expect((await post(f, "answer", { questionId: "soc-4", version: 1, level: 2 })).status).toBe(200);
    expect((await post(f, "answer", { questionId: "soc-3", version: 1, level: 2 })).status).toBe(200);
    view = await session();
    expect(view.self).toMatchObject({ tests: [1, 2], current: [1, 2], last: 2 });
    for (const id of ["soc-3", "soc-4"]) expect((await post(f, "answer", { questionId: id, version: 1, level: 0 })).status, id).toBe(409);
    // 다시 하기 뒤 새 시도에서 ②를 반대로(0) 끝낸 다음, 그 시도의 soc-3만 옛 판이 되면 — ② 비교는 ②를 끝낸 앞 시도(답 2 → 67)로 돌아간다.
    const soc = async () => (await (await run(f, "record")).json()).sheet.indicators.find((x: { facet: string }) => x.facet === "soc").self;
    await post(f, "retake");
    await finish(f, 2, 0);
    expect(await soc()).toBe(0);
    f.attempts[1].answers.set("soc-3", { questionId: "soc-3", version: 0, level: 0, at: 0 });
    view = await session();
    expect(view.self).toMatchObject({ attempt: 2, tests: [1, 2], current: [] });
    expect(await soc()).toBe(67);
    expect((await post(f, "answer", { questionId: "soc-3", version: 1, level: 0 })).status).toBe(200);
    view = await session();
    expect(view.self).toMatchObject({ tests: [1, 2], current: [2], last: 2 });
    expect(await soc()).toBe(0);
    expect((await post(f, "answer", { questionId: "soc-3", version: 1, level: 3 })).status).toBe(409);
  });
  it("친구 문장만 바뀐 문항의 옛 내 답은 그대로 쓴다 — 「바뀐 질문」이 다시 열리지 않는다(R8 23.6)", async () => {
    const f = fakes({ snapshot: consented });
    await post(f, "profile", profileBody());
    await finish(f, 2);
    // soc-1: R7 22.8-1에서 친구 문장만 바뀜(판 2, 내 문장은 1판부터 그대로). lead-2: R6에서 내 문장도 바뀜.
    f.attempts[0].answers.set("soc-1", { questionId: "soc-1", version: 1, level: 2, at: 0 });
    let view = await (await run(f, "session")).json();
    expect(view.self.answers["soc-1"]).toBe(2);
    expect(view.self.tests).toEqual([2]); // ②는 그대로 끝난 테스트(고정)
    expect((await post(f, "answer", { questionId: "soc-1", version: 2, level: 3 })).status).toBe(409);
    expect((await post(f, "answer", { questionId: "soc-1", version: 1, level: 3 })).status).toBe(400);
    f.attempts[0].answers.set("lead-2", { questionId: "lead-2", version: 1, level: 2, at: 0 });
    view = await (await run(f, "session")).json();
    expect(view.self.answers["lead-2"]).toBeUndefined();
    expect(view.self.tests).toEqual([]); // 내 문장이 바뀐 문항은 다시 받아야 ②가 다시 끝난다
    expect((await post(f, "answer", { questionId: "lead-2", version: 2, level: 3 })).status).toBe(200);
    expect((await post(f, "answer", { questionId: "lead-2", version: 2, level: 0 })).status).toBe(409);
  });
  it("세션은 로그인한 기기를 기록한다(주인 기기 답 제외용)", async () => {
    const f = fakes({ snapshot: consented });
    const r = await run(f, "session", { cookie: `${DEVICE_COOKIE}=${"D".repeat(43)}` });
    expect(r.headers.get("set-cookie")).toBeNull();
    expect(f.devices).toEqual([deviceHash("D".repeat(43))]);
  });
});

describe("공유(D6)", () => {
  it("한 줄 · 친구 수(MAIN-06 [2]): 테스트마다 따로 · 정리해서 저장 · 20자 · 거르기는 걸린 부분을 짚는다 · 흔한 말은 통과 · 비우면 null(테이프는 그 테스트 질문)", async () => {
    const f = fakes({ snapshot: consented });
    await post(f, "profile", profileBody());
    const ok = await (await post(f, "share", { test: 1, line: "  나는   어떤\n사람?  ", showCount: true })).json();
    expect(ok.share).toEqual({ showCount: true, test: 1 });
    expect((await (await run(f, "session")).json()).profile.share).toEqual({ showCount: true, test: 1 });
    expect(f.cards.get(1)?.line).toBe("나는 어떤 사람?");
    // 테스트마다 따로: ②에 쓴 한 줄은 ①을 바꾸지 않는다 · 열 때 세 테스트 저장값이 함께 온다(저장소가 없으면 photo: false — 「내 사진」 탭 숨김).
    expect((await post(f, "share", { test: 2, line: "리더 맞아?", showCount: true })).status).toBe(200);
    expect([f.cards.get(1)?.line, f.cards.get(2)?.line, f.cards.get(3)?.line]).toEqual(["나는 어떤 사람?", "리더 맞아?", undefined]);
    expect(await (await run(f, "share-cards")).json()).toEqual({ photo: false, blocked: [], cards: {
      1: { line: "나는 어떤 사람?", mode: "cover", photo: null }, 2: { line: "리더 맞아?", mode: "cover", photo: null }, 3: { line: null, mode: "cover", photo: null } } });
    for (const [bad, part] of [["시발 뭐야", "시발"], ["씨1발 진짜", "씨1발"], ["010-1234-5678로 연락", "010-1234-5678"], ["me@x.com 연락", "me@x.com"], ["계좌 1234", "1234"], ["fuck you", "fuck"]]) {
      const r = await post(f, "share", { test: 1, line: bad, showCount: false });
      expect(r.status, bad).toBe(400);
      expect(await r.json()).toEqual({ code: "LINE_INVALID", error: `'${part}' 부분은 쓸 수 없어요` });
    }
    expect((await post(f, "share", { test: 1, line: "가".repeat(21), showCount: false })).status).toBe(400);
    expect(f.cards.get(1)?.line).toBe("나는 어떤 사람?"); // 걸린 한 줄은 저장하지 않는다
    for (const bad of [{ test: 1, line: 3, showCount: true }, { test: 1, line: "a" }, { line: "a", showCount: true }, {}]) expect((await post(f, "share", bad)).status).toBe(400);
    // 흔한 말 · 예외 낱말(「시발점」 등)은 막지 않는다.
    for (const fine of ["미친 듯이 웃긴 나", "시발점에서 출발", "수박씨 먹자", "개색깔 예쁨"]) expect((await post(f, "share", { test: 3, line: fine, showCount: false })).status, fine).toBe(200);
    expect((await post(f, "share", { test: 1, line: "", showCount: false })).status).toBe(200);
    expect(f.cards.get(1)?.line).toBeNull();
    expect((await post(f, "share", { test: 1, line: null, showCount: true })).status).toBe(200);
    // 사진이 없으면 「내 사진」 쪽 · 맞춘 자리는 받지 않는다.
    expect((await post(f, "share", { test: 1, showCount: true, mode: "photo" })).status).toBe(409);
    expect((await post(f, "share", { test: 1, showCount: true, crop: DEFAULT_CROP })).status).toBe(409);
  });
  it("공유한 테스트(MEASURE-01 6): test는 친구가 답하는 ① · ② · ③만 받아 저장(그냥 /@아이디가 여는 테스트) · 4 · 0 · 글자 · null은 400", async () => {
    const f = fakes({ snapshot: consented });
    await post(f, "profile", profileBody());
    expect((await (await post(f, "share", { showCount: false, test: 2 })).json()).share).toEqual({ showCount: false, test: 2 });
    expect(f.getProfile()!.shareTest).toBe(2);
    expect((await (await run(f, "session")).json()).profile.share).toEqual({ showCount: false, test: 2 });
    for (const test of [4, 0, "1", null, 1.5, undefined]) {
      const r = await post(f, "share", { showCount: false, test });
      expect(r.status, String(test)).toBe(400); expect((await r.json()).code).toBe("INPUT_INVALID");
    }
    expect(f.getProfile()).toMatchObject({ shareTest: 2, shareShowCount: false });
    expect((await (await post(f, "share", { showCount: true, test: 3 })).json()).share).toEqual({ showCount: true, test: 3 });
    expect(f.getProfile()).toMatchObject({ shareTest: 3, shareShowCount: true });
  });
  it("세션 카드 값: 처음 테스트를 끝내기(답 + 단어) 전에는 없음 · ① 하나면 이름은 아직(① · ② 둘 다) · 뒤에는 보고서 머리와 같은 이름 · 일치(그 테스트 친구 첫 묶음부터) · 친구 수", async () => {
    const friend = R1A.map(q => ({ questionId: q.id, version: q.version, level: 2 as const }));
    const f = fakes({ snapshot: consented, board: [{ id: "s1", closeness: 2, ownerDevice: false, galaxySeed: 9, words: [1, 2, 3], endedAt: null, asked: friend.length, answers: friend }] });
    const card = async () => (await (await run(f, "session")).json()).card;
    await post(f, "profile", profileBody());
    expect(await card()).toBeNull();
    await answerAll(f, T[1], 2); await post(f, "complete", { test: 1 });
    expect(await card()).toBeNull(); // 끝내기만 하고 단어 전 — 끝낸 테스트가 없다
    await post(f, "words", { test: 1, words: W[1] });
    // ① 첫 묶음(32) 친구 한 명: 싱크로율은 열리고, 결 이름은 기본 10면이 ① · ②에 나뉘어 있어 아직 없다.
    expect(await card()).toEqual({ selfName: null, othersName: null, agreement: 100, friends: 1 });
    await finish(f, 2, 2);
    const view = await (await run(f, "session")).json(), rec = await (await run(f, "record")).json();
    expect(view.card).toEqual({ selfName: rec.sheet.summary.names.self, othersName: null, agreement: rec.sheet.head.agreement, friends: 1 });
    expect(view.card.selfName).toBeTruthy();
    expect(view.card.agreement).toBe(100);
  });
});

describe("계정(D7)", () => {
  it("답 받기 스위치(감사 R3): 끄고 켜면 세션이 바로 바뀐다 · 형식이 틀리면 400 · 프로필 없으면 409", async () => {
    const f = fakes({ snapshot: consented });
    expect((await post(f, "receiving", { on: false })).status).toBe(409);
    await post(f, "profile", profileBody());
    await finish(f, 1);
    const off = await (await post(f, "receiving", { on: false })).json();
    expect(off.profile.receiving).toBe(false);
    expect(off).not.toHaveProperty("sky"); // MAIN-02: 하늘 화면을 뺐다 — 세션 응답에 sky 없음
    for (const bad of [{ on: "no" }, {}, { on: 1 }]) expect((await post(f, "receiving", bad)).status).toBe(400);
    expect((await (await post(f, "receiving", { on: true })).json()).profile.receiving).toBe(true);
  });
});

describe("다른 브라우저로 넘어가기 · 미리 채움 · 계정 정보", () => {
  it("일회용 토큰(감사 F5 · R4): 해시만 저장 · 기기 쿠키는 옮기지 않음 · 한 번 · 3분 · 같은 IP에서만(다르면 「로그인해서 이어 하기」)", async () => {
    const f = fakes({ user: null }), device = "E".repeat(43);
    const mint = async (ip: string | null) => { const m = await (await run(f, "handoff", { method: "POST", body: { next: "/mind" }, cookie: `${DEVICE_COOKIE}=${device}`, ip })).json(); return (m.path as string).slice(m.path.indexOf("?")); };
    const query = await mint("1.1.1.1");
    // 저장소에는 토큰 원문 · 기기 쿠키 원문 · IP 원문이 없다.
    const row = JSON.stringify([...f.handoffs]);
    expect(row).not.toContain(query.slice(3));
    expect(row).not.toContain(device);
    expect(row).not.toContain("1.1.1.1");
    expect([...f.handoffs.values()][0].deviceHash).toBe(deviceHash(device));
    const first = await run(f, "handoff", { query, ip: "1.1.1.1" });
    expect(first.headers.get("location")).toBe(`${ORIGIN}/mind`);
    const set = first.headers.get("set-cookie") ?? "";
    expect(set).toContain(`${HANDOFF_FROM_COOKIE}=${deviceHash(device)}`);
    // 보낸 기기의 쿠키 값은 옮기지 않는다. R9 24.3: 받는 브라우저에 기기 쿠키가 없으면 새 값을 준다(넘어온 로그인 전 답을 이 브라우저에 묶는 표시).
    expect(set).not.toContain(`${DEVICE_COOKIE}=${device}`);
    expect((await run(f, "handoff", { query, ip: "1.1.1.1" })).headers.get("location")).toBe(`${ORIGIN}/mind`);
    // 다른 IP(와이파이 ↔ 데이터 · 다른 사람에게 보낸 주소) → 잇지 않고 돌아갈 화면에 「로그인해서 이어 하기」 표시, 쿠키 없음.
    const other = await run(f, "handoff", { query: await mint("1.1.1.1"), ip: "2.2.2.2" });
    expect(other.headers.get("location")).toBe(`${ORIGIN}/mind?handoff=login`);
    expect(f.handoffs.size).toBe(0);
    // 3분 지남 · 이상한 토큰 → 첫 화면, 쿠키 없음.
    expect(other.headers.get("set-cookie") ?? "").not.toContain(HANDOFF_FROM_COOKIE);
    const late = await run(f, "handoff", { query: await mint("1.1.1.1"), ip: "1.1.1.1", at: new Date(Date.parse("2026-11-30T03:00:00Z") + (HANDOFF_SECONDS + 1) * 1000).toISOString() });
    expect(late.headers.get("location")).toBe(`${ORIGIN}/mind`);
    expect((await run(f, "handoff", { query: "?t=bad" })).headers.get("location")).toBe(`${ORIGIN}/mind`);
  });
  it("넘김을 받은 브라우저에서 로그인하면 발급한 기기를 내 기기로 남기고 쿠키를 지운다", async () => {
    const f = fakes({ snapshot: consented }), from = deviceHash("F".repeat(43));
    const r = await run(f, "session", { cookie: `${DEVICE_COOKIE}=${"D".repeat(43)}; ${HANDOFF_FROM_COOKIE}=${from}` });
    expect(f.devices).toEqual([deviceHash("D".repeat(43)), from]);
    expect(r.headers.get("set-cookie")).toMatch(new RegExp(`${HANDOFF_FROM_COOKIE}=;.*Max-Age=0`, "i"));
  });
  it("돌아갈 곳은 주인 화면만 — 테스트는 /mind(MAIN-02: 예전 시작 주소 \"/\" · /start로 만든 넘김도 /mind로)", () => {
    expect(["/mind", "/", "/start", "/me"].map(safeMirrorNext)).toEqual(["/mind", "/mind", "/mind", "/me"]);
    // 친구 흐름은 넘기지 않는다(덕짱 2-4 답): /@아이디 · /u/아이디도 테스트 첫 화면.
    expect(["//evil.example", "https://evil.example", "/account", "/@minji.k", "/u/minji.k", 3].map(safeMirrorNext)).toEqual(["/mind", "/mind", "/mind", "/mind", "/mind", "/mind"]);
    // 인앱 공유 시트의 「브라우저로 열기」(REDESIGN-01 3장): 시트를 연 채로(?ask=1)만 더 받는다.
    expect(["/mind?ask=1", "/?ask=1", "/start?ask=1"].map(safeMirrorNext)).toEqual(["/mind?ask=1", "/mind?ask=1", "/mind?ask=1"]);
    expect(["/?ask=2", "/me?ask=1", "/?ask=1&x=1", "/?h=x", "/minds?ask=1"].map(safeMirrorNext)).toEqual(["/mind", "/mind", "/mind", "/mind", "/mind"]);
    // R9 24.1: 로그인 전 기록의 「로그인하기」(인앱 → 기본 브라우저)는 로그인 화면으로(?login=1)만 더 받는다.
    expect(["/mind?login=1", "/?login=1", "/start?login=1"].map(safeMirrorNext)).toEqual(["/mind?login=1", "/mind?login=1", "/mind?login=1"]);
    expect(["/me?login=1", "/?login=2", "/?login=1&ask=1"].map(safeMirrorNext)).toEqual(["/mind", "/mind", "/mind"]);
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
    expect(safeMirrorNext("/mind?next=%2Freports%2Fr1")).toBe("/mind?next=%2Freports%2Fr1");
    expect(safeMirrorNext("/start?next=%2Freports%2Fr1")).toBe("/mind?next=%2Freports%2Fr1");
    expect(safeMirrorNext("/?next=/products")).toBe("/mind?next=%2Fproducts");
    expect(["/mind?next=%2F%2Fevil.example", "/mind?next=https%3A%2F%2Fevil.example", "/mind?next=%E0%A4%A", "/start?next=%2F..%2F%2Fevil.example"].map(safeMirrorNext)).toEqual(["/mind", "/mind", "/mind", "/mind"]);
    expect(["/me?next=%2Fx", "/mind?next=%2Fx&ask=1", "/x?next=%2Fy", "//mind?next=%2Fx"].map(safeMirrorNext)).toEqual(["/mind", "/mind", "/mind", "/mind"]);
    expect(safeMirrorNext(`/mind?next=${encodeURIComponent(`/${"가".repeat(40)}`)}`)).toBe("/mind");
  });
  it("측정 하고 돌아오기(R6 21.14): 인앱 → 기본 브라우저 넘김에 ?next=가 실려 이어지고, 바깥 주소는 실리지 않는다", async () => {
    const f = fakes({ user: null }), device = "G".repeat(43);
    const go = async (next: string) => {
      const m = await (await run(f, "handoff", { method: "POST", body: { next }, cookie: `${DEVICE_COOKIE}=${device}`, ip: "1.1.1.1" })).json();
      return (await run(f, "handoff", { query: (m.path as string).slice(m.path.indexOf("?")), ip: "1.1.1.1" })).headers.get("location");
    };
    expect(await go("/mind?next=%2Freports%2Fr1")).toBe(`${ORIGIN}/mind?next=%2Freports%2Fr1`);
    expect(await go("/mind?next=%2F%2Fevil.example")).toBe(`${ORIGIN}/mind`);
    expect(await go("https://evil.example/mind")).toBe(`${ORIGIN}/mind`);
  });
  it("MAIN-02: 넘김 주소에 실린 처음 유입(utm_* — 식별자 아님)은 돌아갈 주소에 그대로(거른 값) · 직접 · 이상한 값 · 다른 쿼리는 싣지 않는다 · DB에 두지 않는다", async () => {
    const f = fakes({ user: null }), device = "H".repeat(43);
    const go = async (next: string, utm: string, ip = "1.1.1.1") => {
      const m = await (await run(f, "handoff", { method: "POST", body: { next }, cookie: `${DEVICE_COOKIE}=${device}`, ip: "1.1.1.1" })).json();
      return (await run(f, "handoff", { query: `${(m.path as string).slice(m.path.indexOf("?"))}${utm}`, ip })).headers.get("location");
    };
    expect(await go("/mind?login=1", "&utm_source=Insta&utm_campaign=w1_a&utm_content=v2")).toBe(`${ORIGIN}/mind?login=1&utm_source=insta&utm_campaign=w1_a&utm_content=v2`);
    expect(JSON.stringify([...f.handoffs])).not.toContain("insta");
    expect(await go("/mind", "&utm_source=kakao&utm_campaign=bad%20value")).toBe(`${ORIGIN}/mind?utm_source=kakao`);
    expect(await go("/mind", "&utm_source=direct&utm_campaign=x")).toBe(`${ORIGIN}/mind`);
    expect(await go("/mind", "&utm_source=%3Cx%3E&next=%2F%2Fevil.example")).toBe(`${ORIGIN}/mind`);
    // 다른 IP(「로그인해서 이어 하기」)여도 유입은 실린다.
    expect(await go("/mind", "&utm_source=insta", "2.2.2.2")).toBe(`${ORIGIN}/mind?handoff=login&utm_source=insta`);
    // 지난 · 이상한 토큰도 첫 화면에 유입을 싣는다.
    expect((await run(f, "handoff", { query: "?t=bad&utm_source=insta" })).headers.get("location")).toBe(`${ORIGIN}/mind?utm_source=insta`);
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

describe("로그인 전 측정(R9 24.1 · 24.3)", () => {
  const D = "G".repeat(43), D2 = "H".repeat(43);
  const g = (f: ReturnType<typeof fakes>, action: string, body?: object, extra: { device?: string; at?: string; ip?: string } = {}) =>
    run(f, action, { method: body === undefined ? "GET" : "POST", ...(body !== undefined ? { body } : {}), cookie: `${DEVICE_COOKIE}=${extra.device ?? D}`, at: extra.at, ip: extra.ip });
  const answerAllGuest = async (f: ReturnType<typeof fakes>, list: readonly Question[] = MAIN_QUESTIONS, level = 2, device = D) => { for (const q of list) expect((await g(f, "guest-answer", { questionId: q.id, version: q.version, level }, { device })).status, q.id).toBe(200); };
  /** 로그인 전 ① ② ③(+ ④)까지 끝낸 브라우저: 테스트마다 다 답함 → 끝내기 → 그 묶음 단어 3개. */
  const finishedGuest = async (f: ReturnType<typeof fakes>, hidden = false, device = D) => {
    await g(f, "guest-start", {}, { device });
    for (const t of [1, 2, 3] as const) {
      await answerAllGuest(f, T[t], 2, device);
      expect((await g(f, "guest-complete", { test: t }, { device })).status).toBe(200);
      expect((await g(f, "guest-words", { test: t, words: W[t] }, { device })).status).toBe(200);
    }
    if (hidden) { await answerAllGuest(f, T[4], 3, device); expect((await g(f, "guest-complete", { test: 4 }, { device })).status).toBe(200); }
    return f.guests.get(deviceHash(device))!;
  };

  it("로그인 없이 시작 · 테스트 넷 · 단어: 같은 규칙(test 필수 · 순서 자유 · 테스트마다 고정 · 형식), 저장소에는 기기 해시만, 이어서 하면 같은 묶음", async () => {
    const f = fakes({ user: null });
    expect((await (await g(f, "session")).json()).guest).toBeNull();
    // 묶음 없이 저장 → 처음부터(GUEST_EXPIRED)
    expect((await g(f, "guest-answer", { questionId: "soc-3", version: 1, level: 3 })).status).toBe(409);
    const start = await (await g(f, "guest-start", {})).json();
    expect(start).toMatchObject({ ok: true, account: "guest", guest: { mainCompletedAt: null, words: null, answers: {}, tests: [] } });
    expect(start.guest.seed).toMatch(/^[0-9a-z]{1,8}$/);
    expect(start.guest.galaxySeed).toBeGreaterThanOrEqual(0);
    expect([...f.guests.keys()]).toEqual([deviceHash(D)]);
    expect(JSON.stringify([...f.guests])).not.toContain(D);
    // 다시 시작해도 같은 묶음(씨앗 그대로)
    expect((await (await g(f, "guest-start", {})).json()).guest.seed).toBe(start.guest.seed);
    expect((await g(f, "guest-answer", { questionId: "soc-9", version: 1, level: 3 })).status).toBe(400);
    expect((await g(f, "guest-answer", { questionId: "soc-3", version: 1, level: 4 })).status).toBe(400);
    // 순서는 자유: ④부터 답해도 된다(예전 「15는 필수 60 뒤」 SELF_ORDER는 없앴다).
    expect((await g(f, "guest-answer", { questionId: "gain-1", version: 1, level: 3 })).status).toBe(200);
    for (const bad of [{}, { test: 0 }, { test: 5 }, { test: "1" }]) {
      expect((await g(f, "guest-complete", bad)).status, JSON.stringify(bad)).toBe(400);
      expect((await g(f, "guest-words", { ...bad, words: W[1] })).status, JSON.stringify(bad)).toBe(400);
    }
    const first = T[1][0];
    await answerAllGuest(f, T[1].slice(0, 55));
    expect((await g(f, "guest-complete", { test: 1 })).status).toBe(409);
    expect((await g(f, "guest-words", { test: 1, words: W[1] })).status).toBe(409);
    await answerAllGuest(f, T[1].slice(55));
    expect((await g(f, "guest-words", { test: 1, words: W[1] })).status).toBe(409); // 다 답했어도 끝내기 전(처음 끝낸 때 없음)
    const done = await (await g(f, "guest-complete", { test: 1 })).json();
    expect(done.guest).toMatchObject({ mainCompletedAt: "2026-11-30T03:00:00.000Z", tests: [] }); // 단어 전 — 아직 끝낸 테스트가 아니다
    expect(Object.keys(done.guest.answers)).toHaveLength(56 + 1);
    expect((await g(f, "guest-answer", { questionId: first.id, version: first.version, level: 0 })).status).toBe(200); // 단어 전에는 고칠 수 있다
    expect(await (await g(f, "guest-record")).json()).toEqual({ sheet: null }); // 끝낸 테스트가 없으면 결과지 없음
    for (const bad of [[1, 2], [1, 2, 6], [1, 2, 47]]) expect((await g(f, "guest-words", { test: 1, words: bad })).status, String(bad)).toBe(400);
    expect((await (await g(f, "guest-words", { test: 1, words: W[1] })).json()).guest).toMatchObject({ words: W[1], tests: [1] });
    expect((await g(f, "guest-answer", { questionId: first.id, version: first.version, level: 3 })).status).toBe(409); // ①은 고정
    // ③: 처음 끝낸 때가 있어도 그 테스트 문항을 다 답해야 단어를 받는다 · 단어 전에는 고칠 수 있고 단어 뒤에는 고정.
    expect((await g(f, "guest-words", { test: 3, words: W[3] })).status).toBe(409);
    await answerAllGuest(f, T[3]);
    expect((await g(f, "guest-answer", { questionId: "mood-1", version: 1, level: 0 })).status).toBe(200);
    expect((await g(f, "guest-words", { test: 3, words: W[3] })).status).toBe(200);
    expect((await g(f, "guest-answer", { questionId: "mood-1", version: 1, level: 3 })).status).toBe(409);
    // ④는 단어가 없고(400) 다 답한 뒤에도 늘 다시.
    await answerAllGuest(f, T[4], 3); await answerAllGuest(f, T[4], 0);
    expect((await g(f, "guest-words", { test: 4, words: W[1] })).status).toBe(400);
    const view = await (await g(f, "session")).json();
    expect(view).toMatchObject({ account: "guest", guest: { seed: start.guest.seed, words: [...W[1], ...W[3]], tests: [1, 3, 4] } });
    expect(Object.keys(view.guest.answers)).toHaveLength(56 + 25 + 25);
    // 다른 브라우저(기기 쿠키가 다름)는 이 답을 보지 못한다.
    expect((await (await g(f, "session", undefined, { device: D2 })).json()).guest).toBeNull();
  });

  it("로그인 전 기록: 이름 자리 「나」 · 친구 칸은 「친구 답이 모이면 …」 상태(친구 0) · 주인 전용 단추 없음", async () => {
    const f = fakes({ user: null });
    await finishedGuest(f);
    const rec = await (await g(f, "guest-record")).json();
    const sheet = rec.sheet as ResultSheet;
    expect(sheet.head.name).toBe(GUEST_NAME);
    expect(sheet.head.friends).toBe(0);
    expect(sheet.head.agreement).toBeNull();
    const html = renderToStaticMarkup(createElement(RecordSheet, { sheet }));
    expect(html).not.toContain("data-sheet-share");
    // 로그인한 기록과 같은 꼴(MAIN-05.1 [2]): 결과지 한 장 · 끝낸 테스트는 결과지 안에.
    expect(Object.keys(rec)).toEqual(["sheet"]);
    expect(sheet).toMatchObject({ tests: [1, 2, 3], pair: true });
  });

  it("로그인한 브라우저는 guest-* 를 쓰지 않는다(409) · 로그인 전에 주인 동작은 401", async () => {
    const f = fakes({ snapshot: consented });
    for (const a of ["guest-start", "guest-answer", "guest-complete", "guest-words"]) expect((await g(f, a, {})).status, a).toBe(409);
    expect((await g(f, "guest-record")).status).toBe(409);
    const anon = fakes({ user: null });
    for (const a of ["answer", "complete", "words", "share", "record-link", "guest-claim"]) expect((await g(anon, a, {})).status, a).toBe(401);
  });

  it("7일(마지막으로 답한 때부터): 지나면 없는 것으로 보고(세션 null · 저장 409 GUEST_EXPIRED) 시작하면 새 묶음, 7일 안이면 이어짐", async () => {
    const f = fakes({ user: null });
    await g(f, "guest-start", {});
    await g(f, "guest-answer", { questionId: "soc-3", version: 1, level: 3 });
    const seed = f.guests.get(deviceHash(D))!.personSeed;
    const at = (sec: number) => new Date(Date.parse(f.clock.now) + sec * 1000).toISOString();
    expect((await (await g(f, "session", undefined, { at: at(GUEST_TTL_SECONDS - 60) })).json()).guest.answers).toEqual({ "soc-3": 3 });
    const late = at(GUEST_TTL_SECONDS + 1);
    expect((await (await g(f, "session", undefined, { at: late })).json()).guest).toBeNull();
    const r = await g(f, "guest-answer", { questionId: "soc-4", version: 1, level: 3 }, { at: late });
    expect(r.status).toBe(409); expect((await r.json()).code).toBe("GUEST_EXPIRED");
    expect((await (await g(f, "guest-record", undefined, { at: late })).json()).code).toBe("GUEST_EXPIRED");
    f.clock.now = late;
    const fresh = await (await g(f, "guest-start", {}, { at: late })).json();
    expect(fresh.guest.answers).toEqual({});
    expect(f.guests.get(deviceHash(D))!.personSeed === seed && f.guests.get(deviceHash(D))!.answers.length > 0).toBe(false);
  });

  it("폭주 제한(친구 링크 수준): 시작은 「gstart」(기기 30 · IP 400 / 시간), 저장은 「gsave」(기기 600 · IP 6000 / 시간) → 넘으면 429", async () => {
    const f = fakes({ user: null });
    f.rate.hits = 31;
    expect((await g(f, "guest-start", {}, { ip: "1.1.1.1" })).status).toBe(429);
    f.rate.hits = 30;
    expect((await g(f, "guest-start", {}, { ip: "1.1.1.1" })).status).toBe(200);
    expect(f.rate.keys.filter(k => k.startsWith("gstart:")).map(k => k.split(":")[1])).toEqual(["dev", "dev", "ip"]); // 넘은 기기 칸에서 멈춤 → 다음은 기기 · IP
    f.rate.hits = 601;
    expect((await g(f, "guest-answer", { questionId: "soc-3", version: 1, level: 3 }, { ip: "1.1.1.1" })).status).toBe(429);
    f.rate.hits = 600;
    expect((await g(f, "guest-answer", { questionId: "soc-3", version: 1, level: 3 }, { ip: "1.1.1.1" })).status).toBe(200);
    f.rate.keys.length = 0; f.rate.hits = 6001;
    expect((await g(f, "guest-answer", { questionId: "soc-3", version: 1, level: 3 }, { ip: "1.1.1.1" })).status).toBe(429);
    expect(f.rate.keys.map(k => k.split(":").slice(0, 2).join(":"))).toEqual(["gsave:dev"]);
    // 이미 있는 묶음을 다시 시작(이어 하기)하는 것은 세지 않는다.
    f.rate.keys.length = 0;
    expect((await g(f, "guest-start", {})).status).toBe(200);
    expect(f.rate.keys).toEqual([]);
  });

  it("인앱 → 기본 브라우저 넘김: 로그인 전 답을 받는 브라우저로 옮김 — IP가 달라도(덕짱 답 「답만 옮김」), 내 기기 쿠키는 같은 IP일 때만", async () => {
    const f = fakes({ user: null });
    await g(f, "guest-start", {});
    await g(f, "guest-answer", { questionId: "soc-3", version: 1, level: 1 });
    const mint = async (ip: string) => { const m = await (await run(f, "handoff", { method: "POST", body: { next: "/mind?login=1" }, cookie: `${DEVICE_COOKIE}=${D}`, ip })).json(); return (m.path as string).slice(m.path.indexOf("?")); };
    const other = await run(f, "handoff", { query: await mint("1.1.1.1"), ip: "2.2.2.2", cookie: `${DEVICE_COOKIE}=${D2}` });
    expect(other.headers.get("location")).toBe(`${ORIGIN}/mind?login=1`); // 답을 옮겼으면 「로그인해서 이어 하기」 표시 없이 로그인 화면으로
    expect(other.headers.get("set-cookie") ?? "").not.toContain(HANDOFF_FROM_COOKIE);
    expect([...f.guests.keys()]).toEqual([deviceHash(D2)]);
    expect((await (await g(f, "session", undefined, { device: D2 })).json()).guest.answers).toEqual({ "soc-3": 1 });
    expect((await (await g(f, "session")).json()).guest).toBeNull();
    // 같은 IP: 답도 옮기고 내 기기 쿠키도.
    const back = await run(f, "handoff", { method: "POST", body: { next: "/mind?login=1" }, cookie: `${DEVICE_COOKIE}=${D2}`, ip: "3.3.3.3" });
    const q = ((await back.json()).path as string);
    const same = await run(f, "handoff", { query: q.slice(q.indexOf("?")), ip: "3.3.3.3", cookie: `${DEVICE_COOKIE}=${D}` });
    expect(same.headers.get("set-cookie") ?? "").toContain(`${HANDOFF_FROM_COOKIE}=${deviceHash(D2)}`);
    expect([...f.guests.keys()]).toEqual([deviceHash(D)]);
    // 로그인 전 답이 없는 브라우저의 다른 IP 넘김은 예전처럼 「로그인해서 이어 하기」.
    const empty = fakes({ user: null });
    const m = await (await run(empty, "handoff", { method: "POST", body: { next: "/mind" }, cookie: `${DEVICE_COOKIE}=${D}`, ip: "1.1.1.1" })).json();
    expect((await run(empty, "handoff", { query: (m.path as string).slice(m.path.indexOf("?")), ip: "2.2.2.2" })).headers.get("location")).toBe(`${ORIGIN}/mind?handoff=login`);
  });

  it("로그인 뒤 붙이기 — 새 계정: 지금 시도에 테스트 넷 답 · 단어 · 처음 끝낸 때, 은하 · 이름 씨앗도 로그인 전과 같게, 결과지 한 장, 「로그인 완료」 한 번", async () => {
    const o: { user?: AccountIdentity | null; snapshot?: AccountSnapshot } = { user: null, snapshot: consented };
    const f = fakes(o);
    const draft = await finishedGuest(f, true);
    const before = (await (await g(f, "guest-record")).json()).sheet as ResultSheet;
    o.user = USER; // 로그인
    await g(f, "profile", profileBody());
    expect(f.attempts).toHaveLength(1);
    const r = await (await g(f, "guest-claim", {})).json();
    expect(r).toMatchObject({ ok: true, claimed: true, account: "member" });
    expect(f.attempts).toHaveLength(1);
    expect(f.attempts[0].answers.size).toBe(154);
    expect(f.attempts[0].done).toBe(draft.mainCompletedAt);
    expect(f.attempts[0].words).toEqual([...W[1], ...W[2], ...W[3]]);
    // 붙인 답으로 끝낸 테스트(답한 시각도 그대로 옮겨 가장 최근에 끝낸 테스트 = ④).
    expect(r.self).toMatchObject({ attempt: 1, tests: [1, 2, 3, 4], current: [1, 2, 3, 4], last: 4 });
    expect(f.getProfile()).toMatchObject({ galaxySeed: draft.galaxySeed, personSeed: draft.personSeed });
    expect(f.guests.size).toBe(0);
    expect(f.issues).toHaveLength(1);
    expect(f.funnel.mock.calls).toEqual([[["m_login_done"], "u-1"]]);
    // 로그인 전에 본 것과 같은 사람: 은하 · 질문 순서 씨앗 · 대표 결(이름은 「나」 → 내 이름).
    expect(r.self.seed).toBe(draft.personSeed);
    expect(r.profile.galaxySeed).toBe(draft.galaxySeed);
    const after = (await (await g(f, "record")).json()).sheet as ResultSheet;
    expect(after.head.name).toBe("민지");
    expect(after.summary.top).toEqual(before.summary.top);
    expect(after.summary.names.self).toBe(before.summary.names.self);
    // 두 번째 부름(같은 기기)은 붙일 것이 없다 — 「로그인 완료」도 다시 세지 않는다.
    expect(await (await g(f, "guest-claim", {})).json()).toMatchObject({ ok: true, claimed: false });
    expect(f.funnel).toHaveBeenCalledTimes(1);
  });

  it("로그인 뒤 붙이기 — 이미 측정한 계정: 새 시도(다시 하기)로 붙이고 이전 시도 · 씨앗은 그대로 · 답 · 끝내기만 했으면(단어 전) 결과지는 아직 · 비교는 앞 시도", async () => {
    const o: { user?: AccountIdentity | null; snapshot?: AccountSnapshot } = { user: undefined, snapshot: consented };
    const f = fakes(o);
    await post(f, "profile", profileBody());
    await finish(f, 1, 2, [5, 8, 10]);
    const seedBefore = f.getProfile()!.galaxySeed, issued = f.issues.length;
    o.user = null;
    await g(f, "guest-start", {});
    await answerAllGuest(f, T[1], 0);
    expect((await g(f, "guest-complete", { test: 1 })).status).toBe(200);
    o.user = USER;
    const r = await (await g(f, "guest-claim", {})).json();
    expect(r).toMatchObject({ ok: true, claimed: true });
    expect(r.self).toMatchObject({ attempt: 2, tests: [1], current: [] });
    expect(f.attempts.map(a => a.no)).toEqual([1, 2]);
    expect(f.attempts[0].words).toEqual([5, 8, 10]);
    expect([...f.attempts[0].answers.values()].every(a => a.level === 2)).toBe(true);
    expect([...f.attempts[1].answers.values()].every(a => a.level === 0)).toBe(true);
    expect(f.attempts[1].done).not.toBeNull(); expect(f.attempts[1].words).toBeNull();
    expect(f.getProfile()!.galaxySeed).toBe(seedBefore); expect(f.getProfile()!.personSeed).toBeUndefined();
    expect(f.issues).toHaveLength(issued); // 단어 전이라 새 결과지 없음
  });

  it("붙일 것이 없음(묶음 없음 · 7일 지남) → claimed false · 「로그인 완료」 안 셈 · 저장 실패 503", async () => {
    const o: { user?: AccountIdentity | null; snapshot?: AccountSnapshot } = { user: null, snapshot: consented };
    const f = fakes(o);
    await g(f, "guest-start", {});
    await g(f, "guest-answer", { questionId: "soc-3", version: 1, level: 3 });
    o.user = USER;
    await g(f, "profile", profileBody());
    f.clock.now = new Date(Date.parse(f.clock.now) + (GUEST_TTL_SECONDS + 1) * 1000).toISOString();
    expect(await (await g(f, "guest-claim", {})).json()).toMatchObject({ ok: true, claimed: false });
    expect(f.guests.size).toBe(0);
    expect(f.funnel).not.toHaveBeenCalled();
    expect(f.attempts[0].answers.size).toBe(0);
    (f.store as { guestClaim: unknown }).guestClaim = async () => null;
    expect((await g(f, "guest-claim", {})).status).toBe(503);
  });

});

describe("기록 링크(R8 23.1 — 켜고 끄기 없음 · 탈퇴하면 지움)", () => {
  /** ① · ② 를 끝낸 주인(결 이름 · MBTI 비교까지 열린 결과지). */
  const done = async (board: BoardSession[] = []) => {
    const f = fakes({ snapshot: consented, board });
    await post(f, "profile", profileBody()); await finish(f, 1); await finish(f, 2);
    return f;
  };
  /** 친구 한 묶음(성향 단위) · 단어는 그 테스트 묶음에서. */
  const one = (id: string, qs: readonly Question[], words: number[] = [8, 10, 12]): BoardSession => ({
    id, closeness: 2, ownerDevice: false, galaxySeed: 9, words, endedAt: "2026-12-01T00:00:00Z", asked: qs.length, rounds: 1,
    answers: qs.map(q => ({ questionId: q.id, version: q.version, level: 2 as const })),
  });
  const A = () => one("A", R1A), B = () => one("B", R2A, [13, 14, 17]), C = () => one("C", R1B);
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
    await answerAll(f, T[1]); await post(f, "complete", { test: 1 });
    expect((await post(f, "record-link")).status).toBe(409); // 끝내기만 하고 단어 전 — 끝낸 테스트가 없다
    await post(f, "words", { test: 1, words: W[1] });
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
    type View = { name: string; handle: string; receiving: boolean; friendsHidden: boolean; sheet: ResultSheet };
    const view = async () => { const r = await (await open(f, `?t=${t}`)).json(); expect(JSON.stringify(r)).not.toMatch(/reflection|issueNo|u-1/); return r as View; };
    const noFriends = (s: ResultSheet) => {
      expect(s.head).toMatchObject({ friends: 0, answers: 0, agreement: null, pending: 0 });
      expect(s.summary.topOthers ?? null).toBeNull(); expect(s.summary.words ?? null).toBeNull(); expect(s.summary.split ?? null).toBeNull(); expect(s.summary.same ?? null).toBeNull();
      expect(s.summary.names.others).toBeNull();
      expect(s.indicators.every(x => x.others === null && x.othersLabel === null)).toBe(true);
      expect(s.mbti.friendsOpen).toBe(false); expect(s.johari).toBeUndefined(); expect(s.next).toBeUndefined();
    };
    // 기록은 한 장(MAIN-05.1 [2]) — 테스트별 보기 · 끝낸 테스트 목록 칸이 따로 없다.
    const noFriendsAll = (x: View) => { expect(Object.keys(x).sort()).toEqual(["friendsHidden", "handle", "name", "receiving", "sheet"]); noFriends(x.sheet); };
    let v = await view();
    expect(v).toMatchObject({ name: "민지", handle: "minji.k", receiving: true, friendsHidden: true, sheet: { tests: [1, 2], pair: true } });
    noFriendsAll(v);
    board.push(A());
    expect((await (await run(f, "record")).json()).sheet.head).toMatchObject({ friends: 1, pending: 0 });
    board.push(B());
    v = await view();
    expect(v.friendsHidden).toBe(true);
    noFriendsAll(v);
    // 같은 때 주인 기록: 1명 반영 · 1명 대기(링크에는 둘 다 보이지 않는다).
    expect((await (await run(f, "record")).json()).sheet.head).toMatchObject({ friends: 1, pending: 1 });
    // 둘이 한꺼번에 반영된 2명도 3명 전이라 숨긴다.
    const two = await done([A(), B()]), t2 = await tokenOf(two);
    expect((await (await run(two, "record")).json()).sheet.head).toMatchObject({ friends: 2, pending: 0 });
    const v2 = await (await open(two, `?t=${t2}`)).json() as View;
    expect(v2.friendsHidden).toBe(true); noFriendsAll(v2);
    board.push(C());
    v = await view();
    expect(v.friendsHidden).toBe(false);
    const ownRec = await (await run(f, "record")).json(), own = ownRec.sheet as ResultSheet;
    expect(own.head.friends).toBe(RECORD_FRIENDS_MIN);
    expect(own.next).toBeTruthy();
    // 링크에는 ④(나만 아는 나) 칸이 없다(MAIN-05 [7] — 이 주인은 ④를 안 했어도 전체 결과지의 ④ 성향 줄 「「나만 아는 나」를 하면 열려요」까지 뺀다).
    const strip = (x: ResultSheet) => { const { next: _next, ...rest } = withoutHidden(x); void _next; return { ...rest, head: { ...x.head, pending: 0 } }; };
    expect(v.sheet).toEqual(strip(own));
    expect(v.sheet.summary.topOthers).toBeTruthy();
  });

  it("그림: 링크로 보는 화면에는 주인 단추(공유 · 다음 단계 · 대기 줄 · 뒤로)가 0개, 3명 전에는 친구 부분 자리 3곳에 안내 한 줄 · 아래 「나도 해 보기」 · 「OO에게 답해 주기」", async () => {
    const board: BoardSession[] = [A()];
    const f = await done(board), t = await tokenOf(f);
    await open(f, `?t=${t}`);
    board.push(B());
    const hidden = (await (await open(f, `?t=${t}`)).json()) as { friendsHidden: boolean; sheet: ResultSheet };
    const own = (await (await run(f, "record")).json()).sheet as ResultSheet;
    const ownerHtml = renderToStaticMarkup(createElement(RecordSheet, { sheet: own, owner: { ask: () => undefined, askTest: () => undefined, start: () => undefined } }));
    // MAIN-05 [7]: 사다리 안 큰 「공유하기」는 주인 기록에서도 뺐다(공유 = 머리 아이콘 · 큰 단추 = 「친구에게 물어보기」).
    expect(ownerHtml).not.toContain("data-sheet-share"); expect(ownerHtml).toContain("data-sheet-next"); expect(ownerHtml).toContain("data-pending-line");
    const html = renderToStaticMarkup(createElement(RecordSheet, { sheet: hidden.sheet, friendsHidden: hidden.friendsHidden }));
    for (const owner of ["data-sheet-share", "data-sheet-next", "data-pending-line", "data-record-share", "aria-label=\"닫기\"", "data-num=\"agreement\"", "data-head-line"]) expect(html, owner).not.toContain(owner);
    // R9 24.7: 같은 안내 줄이 세 번 나오던 것을 맨 위 한 번으로.
    expect(html.split(FRIENDS_HIDDEN_LINE)).toHaveLength(2);
    expect(html).toContain('data-friends-hidden="head"');
    for (const at of ["summary", "indicators"]) expect(html).not.toContain(`data-friends-hidden="${at}"`);
    expect(html).toContain("민지의 결 리포트");
    board.push(C());
    const shown = (await (await open(f, `?t=${t}`)).json()) as { friendsHidden: boolean; sheet: ResultSheet };
    const open3 = renderToStaticMarkup(createElement(RecordSheet, { sheet: shown.sheet, friendsHidden: shown.friendsHidden }));
    expect(open3).not.toContain(FRIENDS_HIDDEN_LINE); expect(open3).toContain("data-num=\"agreement\""); expect(open3).not.toContain("data-sheet-share");
    const page = renderToStaticMarkup(createElement(RecordView, { token: t, name: "민지", handle: "minji.k", receiving: true, appPath: "/start" }));
    expect(page).toContain('href="/start"'); expect(page).toContain("나도 해 보기");
    expect(page).toContain('href="/@minji.k"'); expect(page).toContain("민지에게 답해 주기");
    for (const owner of ["data-mirror-layer", "data-record-share", "aria-label=\"닫기\"", "data-browser-gate"]) expect(page, owner).not.toContain(owner);
    expect(renderToStaticMarkup(createElement(RecordView, { token: t, name: "민지", handle: "minji.k", receiving: false, appPath: "/" }))).not.toContain("답해 주기");
  });

  it("④(나만 아는 나)는 주인만(MAIN-05 [7] · MAIN-05.1 [2]): 기록 링크 응답(JSON)에 ④ 테스트 · 성향 · 지도 · 유형이 한 글자도 없다 · 요약은 주인과 같다 · ④만 끝냈으면 링크를 만들지 않고(409) 옛 링크는 404 · 주인 기록은 그대로", async () => {
    const f = await done([A(), B(), C()]);
    await finish(f, 4); // 주인은 ①·②·④를 끝냈고 ④가 가장 최근
    const own = (await (await run(f, "record")).json()).sheet as ResultSheet;
    expect(own.tests).toEqual([1, 2, 4]);
    expect(own.maps.focus).toBeTruthy(); expect(own.indicators.some(x => x.facet === "gain" && x.self !== null)).toBe(true); // 주인 화면은 그대로
    const t = await tokenOf(f), r = await open(f, `?t=${t}`);
    expect(r.status).toBe(200);
    const raw = await r.text(), v = (JSON.parse(raw) as { sheet: ResultSheet }).sheet;
    expect(v.tests).toEqual([1, 2]);
    for (const id of HIDDEN_FACETS) expect(raw, id).not.toMatch(new RegExp(`"${id}"|facet:${id}:`));
    for (const word of [testOf(4).title, HIDDEN_LOCKED, "얻기", "지키기", "섬세", "기준", "시선"]) expect(raw, word).not.toContain(word);
    expect(v.maps.focus).toBeNull();
    expect(v.indicators.some(i => (HIDDEN_FACETS as readonly string[]).includes(i.facet))).toBe(false);
    expect(v.summary.types.map(y => y.label)).not.toContain(testOf(4).title);
    // 요약(결 이름 · 대표 결 · 유형)은 끝낸 ① ② ③으로만 계산 — 주인과 같다.
    expect(v.summary).toEqual(own.summary);
    // 내 답 수는 ④ 답을 세지 않는다(주인 기록은 센다).
    expect(own.head.selfAnswers - v.head.selfAnswers).toBe(testQuestions(4).length);
    // ④만 끝낸 주인: 링크로 보일 결과가 없다 → 링크를 만들지 않는다(409). 예전에 받아 둔 링크는 404(없는 주소).
    const solo = fakes({ snapshot: consented });
    await post(solo, "profile", profileBody()); await finish(solo, 4);
    expect((await post(solo, "record-link")).status).toBe(409);
    const old = `rl_${"a".repeat(32)}`;
    solo.links.set("u-1", old);
    expect((await open(solo, `?t=${old}`)).status).toBe(404);
    expect((await (await run(solo, "record")).json()).sheet.tests).toEqual([4]); // 주인은 그대로 ④를 본다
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

describe("공유 카드 사진(MAIN-06 [3]) — 저장소 · 검사는 가짜(외부 호출 0)", () => {
  const JPEG = (n = 64) => { const b = new Uint8Array(n); b.set([0xff, 0xd8, 0xff, 0xe0]); return b; };
  const upload = (f: ReturnType<typeof fakes>, test: unknown, bytes: Uint8Array, headers: Record<string, string> = {}) =>
    handleMirror(new NextRequest(`${ORIGIN}/api/mirror/share-photo?test=${String(test)}`, { method: "POST", headers: { host: "localhost:3100", "user-agent": PHONE_UA, origin: ORIGIN, "content-type": "image/jpeg", ...headers }, body: bytes }),
      "share-photo", { enabled: true, account: f.account, store: f.store, dev: true, ip: null, now: () => new Date("2026-11-30T03:00:00Z"), funnel: f.funnel, photos: f.photos, moderate: f.moderate });
  const photoPost = (f: ReturnType<typeof fakes>, action: string, body: object = {}) => run(f, action, { method: "POST", body, photo: true });
  const cardsOf = async (f: ReturnType<typeof fakes>) => (await run(f, "share-cards", { photo: true })).json();
  const ready = async () => { const f = fakes({ snapshot: consented }); await post(f, "profile", profileBody()); return f; };

  it("저장소 · 검사 키가 없거나 저장소가 아직 없으면 「내 사진」을 쓰지 않는다(photo: false · 올리기 503) — 나머지는 그대로", async () => {
    const f = await ready();
    expect((await (await run(f, "share-cards")).json()).photo).toBe(false);
    f.photos.up = false;
    expect((await cardsOf(f)).photo).toBe(false);
    const r = await upload(f, 1, JPEG());
    expect(r.status).toBe(503);
    expect(f.files.size).toBe(0);
    expect((await post(f, "share", { test: 1, line: "그래도 한 줄", showCount: false })).status).toBe(200);
  });
  it("올리기: JPEG만 · 2MB까지(머리 · 실제 크기 둘 다) · 한 번 검사 → 통과면 그 칸 = 내 사진 · 맞춘 자리 처음 값 · 짧은 서명 주소, 경로는 {user}/{테스트}/{무작위}.jpg", async () => {
    const f = await ready();
    expect((await cardsOf(f)).photo).toBe(true);
    expect((await upload(f, 1, JPEG(), { "content-type": "image/png" })).status).toBe(415);
    const notJpeg = JPEG(); notJpeg[0] = 0x89;
    expect((await upload(f, 1, notJpeg)).status).toBe(415);
    expect((await upload(f, 1, JPEG(), { "content-length": String(PHOTO_RULES.serverMax + 1) })).status).toBe(413);
    expect((await upload(f, 1, JPEG(PHOTO_RULES.serverMax + 1))).status).toBe(413);
    for (const bad of [0, 4, "x"]) expect((await upload(f, bad, JPEG())).status).toBe(400);
    expect(f.moderate).not.toHaveBeenCalled();
    const r = await upload(f, 1, JPEG(PHOTO_RULES.serverMax));
    expect(r.status).toBe(200);
    expect(f.moderate).toHaveBeenCalledTimes(1);
    const path = [...f.files.keys()][0];
    // 시험 계정 id는 「u-1」 — 운영 id(uuid)로 바꾸면 저장소 경로 꼴(migration 검사와 같은 식)에 맞는다.
    expect(path).toMatch(/^u-1\/1\/[A-Za-z0-9_-]{22}\.jpg$/);
    expect(path.replace("u-1", "00000000-0000-4000-8000-000000000001")).toMatch(PHOTO_PATH_RE);
    expect((await r.json()).card).toEqual({ line: null, mode: "photo", photo: { url: `https://storage.test/sign/${path}?token=t`, crop: DEFAULT_CROP, check: "pass" } });
    expect(f.cards.get(1)).toMatchObject({ mode: "photo", photoPath: path, check: "pass" });
    // 다른 테스트는 그대로(테스트마다 따로).
    expect((await cardsOf(f)).cards[2]).toEqual({ line: null, mode: "cover", photo: null });
  });
  it("하루 3번(칸마다): 폭주 제한 칸 photo:own(사람 · 테스트) — 4번째는 「하루에 세 번까지 올릴 수 있어요」(MAIN-06.1 [5]) · 검사 · 저장 없음", async () => {
    const f = await ready();
    f.rate.hits = 3;
    expect((await upload(f, 2, JPEG())).status).toBe(200);
    expect(f.rate.keys.at(-1)).toMatch(/^photo:own:[0-9a-f]{32}$/);
    f.rate.hits = 4;
    const before = f.moderate.mock.calls.length, files = f.files.size;
    const r = await upload(f, 2, JPEG());
    expect(r.status).toBe(429);
    expect(await r.json()).toEqual({ code: "PHOTO_LIMIT", error: "하루에 세 번까지 올릴 수 있어요" });
    expect([f.moderate.mock.calls.length, f.files.size]).toEqual([before, files]);
    // 칸이 다르면 다른 칸으로 센다 · 내리기는 횟수 제한이 없다.
    const k2 = f.rate.keys.at(-1); f.rate.hits = 1;
    expect((await upload(f, 3, JPEG())).status).toBe(200);
    expect(f.rate.keys.at(-1)).not.toBe(k2);
    const keys = f.rate.keys.length;
    for (let i = 0; i < 5; i++) expect((await photoPost(f, "share-photo-remove", { test: 3 })).status).toBe(200);
    expect(f.rate.keys.length).toBe(keys);
  });
  it("검사에 걸리면 「이 사진은 쓸 수 없어요」(422) · 저장하지 않고 그 칸은 그대로(있던 사진도 그대로)", async () => {
    const f = await ready();
    expect((await upload(f, 1, JPEG())).status).toBe(200);
    const kept = f.cards.get(1)!.photoPath!;
    f.moderate.mockResolvedValueOnce("block");
    const r = await upload(f, 1, JPEG());
    expect(r.status).toBe(422);
    expect(await r.json()).toEqual({ code: "PHOTO_BLOCKED", error: PHOTO_BLOCKED });
    expect(PHOTO_BLOCKED).toBe("이 사진은 쓸 수 없어요");
    expect([...f.files.keys()]).toEqual([kept]);
    expect(f.cards.get(1)!.photoPath).toBe(kept);
  });
  it("검사 실패 · 5초 넘김(error)이면 카드에는 쓰고(pending) 친구 첫 화면은 표지 — 다음에 시트를 열 때 다시 검사: 통과면 pass, 걸리면 지우고 표지 + blocked", async () => {
    const f = await ready();
    f.moderate.mockResolvedValueOnce("error");
    expect((await (await upload(f, 1, JPEG())).json()).card.photo.check).toBe("pending");
    f.moderate.mockResolvedValueOnce("error");
    expect((await upload(f, 2, JPEG())).status).toBe(200);
    expect([f.cards.get(1)!.check, f.cards.get(2)!.check]).toEqual(["pending", "pending"]);
    // 다시 열 때: ①은 통과, ②는 걸림. 다시 검사는 pending 칸만(통과 칸은 다시 부르지 않는다).
    const p2 = f.cards.get(2)!.photoPath!;
    f.moderate.mockReset();
    f.moderate.mockResolvedValueOnce("pass").mockResolvedValueOnce("block");
    const v = await cardsOf(f);
    expect(f.moderate).toHaveBeenCalledTimes(2);
    expect(v.blocked).toEqual([2]);
    expect(v.cards[1].photo.check).toBe("pass");
    expect(v.cards[2]).toEqual({ line: null, mode: "cover", photo: null });
    expect(f.files.has(p2)).toBe(false);
    f.moderate.mockReset(); f.moderate.mockResolvedValue("pass");
    await cardsOf(f);
    expect(f.moderate).not.toHaveBeenCalled();
  });
  it("바꾸기 · 내리기(×): 새 사진을 올리면 옛 파일은 바로 지운다 · 내리기는 확인 없이 저장소에서 먼저 지우고 그 칸만 표지 · 고른 쪽 · 맞춘 자리 · 한 줄은 테스트마다 저장", async () => {
    const f = await ready();
    await upload(f, 1, JPEG()); const first = f.cards.get(1)!.photoPath!;
    await upload(f, 1, JPEG()); const second = f.cards.get(1)!.photoPath!;
    expect(second).not.toBe(first);
    expect([...f.files.keys()]).toEqual([second]);
    await upload(f, 3, JPEG());
    // 맞춘 자리 · 고른 쪽 · 한 줄(테스트마다).
    const crop = { x: 0.3, y: 0.6, zoom: 2.5 };
    expect((await photoPost(f, "share", { test: 1, showCount: true, line: "나야 나", mode: "cover", crop })).status).toBe(200);
    for (const bad of [{ x: 1.2, y: 0.5, zoom: 1 }, { x: 0.5, y: 0.5, zoom: 5 }, { x: 0.5, y: 0.5, zoom: 0.5 }, { x: "0.5", y: 0.5, zoom: 1 }]) expect((await photoPost(f, "share", { test: 1, showCount: true, crop: bad })).status).toBe(400);
    let v = await cardsOf(f);
    expect(v.cards[1]).toMatchObject({ line: "나야 나", mode: "cover", photo: { crop, check: "pass" } });
    expect(v.cards[3]).toMatchObject({ line: null, mode: "photo", photo: { crop: DEFAULT_CROP } });
    f.photoLog.length = 0;
    expect((await photoPost(f, "share-photo-remove", { test: 1 })).status).toBe(200);
    expect(f.photoLog).toEqual([`remove ${second}`]);
    v = await cardsOf(f);
    expect(v.cards[1]).toEqual({ line: "나야 나", mode: "cover", photo: null });
    expect(v.cards[3].photo).not.toBeNull();
    expect((await photoPost(f, "share-photo-remove", { test: 1 })).status).toBe(200); // 없어도 200(다시 눌러도 같다)
  });
  it("운영자 「사진 → 표지」: 그 사람 사진 파일을 모두 지우고 표지로 · 다음 접속 세션에 photoReset 한 줄 → share-notice로 끈다 · 없는 아이디는 NOT_FOUND", async () => {
    const f = await ready();
    await upload(f, 1, JPEG()); await upload(f, 2, JPEG());
    (f.store as { resolveHandle: MirrorStore["resolveHandle"] }).resolveHandle = async h => h === "minji.k" ? { status: "current", userId: "u-1" } : h === "old.id" ? { status: "moved", handle: "minji.k" } : null;
    expect(await adminResetPhotos(f.store, f.photos, "@nobody")).toEqual({ ok: false, code: "NOT_FOUND" });
    expect(await adminResetPhotos(f.store, f.photos, "@x")).toEqual({ ok: false, code: "NOT_FOUND" });
    expect(f.files.size).toBe(2);
    expect(await adminResetPhotos(f.store, f.photos, "@Old.ID")).toEqual({ ok: true, handle: "minji.k", cards: 2 });
    expect(f.files.size).toBe(0);
    expect((await cardsOf(f)).cards[1]).toEqual({ line: null, mode: "cover", photo: null });
    expect((await (await run(f, "session")).json()).photoReset).toBe(true);
    expect((await post(f, "share-notice")).status).toBe(200);
    expect((await (await run(f, "session")).json()).photoReset).toBeUndefined();
    // 저장소에서 못 지우면 표도 그대로(사진이 남은 채 표지로 바뀌지 않게).
    await upload(f, 1, JPEG());
    const down = { ...f.photos, removeUser: async () => false };
    expect(await adminResetPhotos(f.store, down, "minji.k")).toEqual({ ok: false, code: "STORAGE_UNAVAILABLE" });
    expect(f.cards.get(1)!.photoPath).not.toBeNull();
  });
  it("검사(OpenAI 모더레이션 · 가짜 fetch): 키가 없으면 null · 성적 · 폭력 · 잔인 · 자해만 막는다 · 응답 실패 · 5초 넘김은 error", async () => {
    const { createModerator, MODERATION_TIMEOUT_MS, BLOCK_CATEGORIES } = await import("../../../src/lib/mirror/photos");
    expect(createModerator({})).toBeNull();
    expect(MODERATION_TIMEOUT_MS).toBe(5000);
    expect([...BLOCK_CATEGORIES]).toEqual(["sexual", "violence", "violence/graphic", "self-harm", "self-harm/intent", "self-harm/instructions"]);
    const calls: { url: string; init: RequestInit }[] = [];
    let reply: () => Promise<Response> = async () => Response.json({ results: [{ categories: { sexual: false, harassment: true, violence: false } }] });
    const fake = (async (url: string, init: RequestInit) => { calls.push({ url, init }); return reply(); }) as unknown as typeof fetch;
    const mod = createModerator({ OPENAI_API_KEY: "sk-test" }, fake)!;
    expect(await mod(JPEG())).toBe("pass"); // 괴롭힘 글 분류는 그림 검사 대상이 아니다
    expect(calls[0].url).toBe("https://api.openai.com/v1/moderations");
    const body = JSON.parse(String(calls[0].init.body));
    expect(body.model).toBe("omni-moderation-latest");
    expect(body.input[0].image_url.url).toMatch(/^data:image\/jpeg;base64,\/9j\//);
    expect(calls[0].init.signal).toBeInstanceOf(AbortSignal);
    for (const c of BLOCK_CATEGORIES) { reply = async () => Response.json({ results: [{ categories: { [c]: true } }] }); expect(await mod(JPEG()), c).toBe("block"); }
    reply = async () => new Response("no", { status: 500 }); expect(await mod(JPEG())).toBe("error");
    reply = async () => Response.json({}); expect(await mod(JPEG())).toBe("error");
    // 5초: 신호가 끊기면(시간 초과) error — 신호는 5000ms로 만든다.
    const spy = vi.spyOn(AbortSignal, "timeout").mockImplementation(() => AbortSignal.abort(new DOMException("timeout", "TimeoutError")));
    reply = async () => { const s = calls.at(-1)!.init.signal!; if (s.aborted) throw s.reason; return Response.json({ results: [{ categories: {} }] }); };
    expect(await mod(JPEG())).toBe("error");
    expect(spy).toHaveBeenCalledWith(5000);
    spy.mockRestore();
  });
});
