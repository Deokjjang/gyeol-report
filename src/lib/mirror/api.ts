/**
 * 「남이 본 나」 v2 서버 라우트 본체(/api/mirror/*). 로그인 · 동의는 기존 계정 포트(createAccountPort)를 그대로 쓰고, 이 기능의 표는 MirrorStore(service_role)로만 읽고 쓴다.
 * 공개 관문이 닫혀 있으면 모든 주소가 404다. 브라우저 POST는 같은 출처만 받는다(CSRF).
 * 내 답은 본인에게만 돌려주고, 점수 · 이름 계산은 같은 순수 함수(measure.ts)를 화면이 쓴다.
 */
import { createHash, randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { QUESTION_BY_ID } from "../../data/mirror/questions";
import type { AccountPort } from "../account/handler";
import { publicRequestOrigin } from "../account/origin";
import { ACCOUNT_POLICY_VERSIONS, accountSession, validConsentSubmission } from "../account/policy";
import { FRIEND_ROUTES, handleFriend, keyedHex, skyView, type BoardSession, type FriendStore } from "./friend";
import type { CardState } from "./card";
import { buildReport, cardState, issueDue, type Report, type Stage } from "./report";
import { hash32 } from "./hash";
import { buildSnapshot, MBTI_TYPES, selfMainDone, validWords, type Answer, type Level, type Mbti, type MeasureSnapshot } from "./measure";
import { charCount, handleChangeAllowedAt, handleProblem, HANDLE_MESSAGES, LINE_MAX, lineProblem, nameProblem, normalizeHandle, normalizeLine, normalizeName } from "./profileRules";

export type MirrorProfile = {
  name: string; handle: string; handleChangedAt: string | null; mbti: Mbti | null; receiving: boolean; shareLine: string | null; shareShowCount: boolean;
  galaxySeed: number; reportCode: string; skySeenAt: string | null; birthDate: string | null; birthTime: string | null;
};
export type SaveProfileResult = { ok: true } | { ok: false; code: "HANDLE_TAKEN" | "HANDLE_COOLDOWN" | "AGE_REQUIRED" | "INPUT_INVALID" | "STORAGE_UNAVAILABLE"; until?: string };
/**
 * 내 측정 상태: 지금 시도 번호(0 = 프로필 없음) · 85 완료 시각 · 내 단어 · 답(85는 지금 시도, 15는 가장 최근).
 * done = 비교용(85 + 단어까지 끝낸 가장 최근 시도). 하늘 · 친구 결과 · 기록 수치 · 호 · 스냅샷은 이것을 쓴다(다시 하기 중에도 그대로, 감사 F2).
 */
export type SelfState = { attempt: number; mainCompletedAt: string | null; words: number[] | null; answers: Answer[]; everCompleted: boolean; done: { attempt: number; words: number[]; answers: Answer[] } | null };
export type MirrorStore = {
  profile(userId: string): Promise<MirrorProfile | null>;
  /** /@아이디: 지금 아이디면 current, 예전 아이디면 지금 아이디로 moved, 없으면 null. */
  resolveHandle(handle: string): Promise<{ status: "current"; userId: string } | { status: "moved"; handle: string } | null>;
  handleTaken(handle: string, userId: string | null): Promise<boolean>;
  saveProfile(userId: string, input: { name: string; handle: string; mbti: Mbti | null; age14: boolean }): Promise<SaveProfileResult>;
  selfState(userId: string): Promise<SelfState>;
  saveSelfAnswer(userId: string, attemptNo: number, questionId: string, version: number, level: Level): Promise<boolean>;
  completeMain(userId: string, attemptNo: number): Promise<boolean>;
  saveWords(userId: string, attemptNo: number, words: number[]): Promise<boolean>;
  newAttempt(userId: string): Promise<number | null>;
  touchDevice(deviceHash: string, userId: string): Promise<void>;
  contactName(userId: string): Promise<string | null>;
  /** 일회용 넘김 토큰: 해시 · 발급한 기기 해시 · 발급 IP 열쇠만 둔다. */
  mintHandoff(tokenHash: string, deviceHash: string, ipKey: string | null, next: string, expiresAt: string): Promise<boolean>;
  /** 한 번만(행을 지우며 읽는다) · 안 지난 것만. */
  redeemHandoff(tokenHash: string, nowIso: string): Promise<{ deviceHash: string; ipKey: string | null; next: string } | null>;
  withdraw(userId: string): Promise<boolean>;
  /** 하늘을 본 시각(그 뒤에 온 은하만 다음에 도착 연출). */
  touchSkySeen(userId: string, at: string): Promise<void>;
  /** 공유 카드 한마디(null = 기본 문장) · 친구 수 스위치. */
  saveShare(userId: string, line: string | null, showCount: boolean): Promise<boolean>;
  /** 답 받기 스위치(끄면 링크로 답을 받지 않는다 — 비상 장치, 감사 R3). */
  setReceiving(userId: string, on: boolean): Promise<boolean>;
  /** 결 보고서 호(번호 순). */
  issues(userId: string): Promise<{ issueNo: number; issuedAt: string; stage: Stage; report: Report }[]>;
  /** 호와 측정 스냅샷을 한 트랜잭션에서 낸다(번호가 차례가 아니면 false). */
  publishIssue(userId: string, issueNo: number, stage: Stage, report: Report, snapshot: MeasureSnapshot): Promise<boolean>;
} & FriendStore;
export type MirrorDeps = { enabled: boolean; account: AccountPort | null; store: MirrorStore | null; ip?: string | null; now?: () => Date; dev?: boolean };
/** 요청 IP: Vercel이 덮어쓰는 머리글만 믿는다(호출자가 보낸 forwarded-for는 쓰지 않는다). 로컬은 없음. */
export const requestIp = (request: NextRequest): string | null => process.env.VERCEL === "1" ? request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() || null : null;

export const DEVICE_COOKIE = "gyeol-mirror-device";
/** 넘김을 받은 브라우저에 잠깐 두는 「발급한 기기 해시」: 이 브라우저에서 로그인하면 그 기기를 내 기기로 남기고 지운다. */
export const HANDOFF_FROM_COOKIE = "gyeol-mirror-from";
const DEVICE_RE = /^[A-Za-z0-9_-]{43}$/, HEX64 = /^[0-9a-f]{64}$/;
/** 넘김 토큰 만료(감사 F5 — 짧게). 인앱 메뉴의 「외부 브라우저로 열기」를 찾는 시간까지만. */
export const HANDOFF_SECONDS = 180;
const noStore = { "Cache-Control": "private, no-store, max-age=0", Vary: "Cookie" };
export const deviceHash = (token: string): string => createHash("sha256").update(`mirror-device:${token}`).digest("hex");
export const handoffHash = (token: string): string => createHash("sha256").update(`mirror-handoff:${token}`).digest("hex");
const newToken = () => randomBytes(32).toString("base64url");
/** 질문 순서 · 보기 순서 · 이름 구절 · 단어 순서 시드(계정 id를 그대로 보내지 않는다). */
export const personSeed = (userId: string): string => hash32(`mirror-seed:${userId}`).toString(36);
/** 「min***@kakao.com」: 앞 세 글자(세 글자 이하면 한 글자)만 남기고 가린다. */
export function maskEmail(email: string | null): string | null {
  const m = typeof email === "string" ? /^([^@\s]+)@([^@\s]+)$/.exec(email.trim()) : null;
  if (!m) return null;
  const keep = m[1].length > 3 ? 3 : 1;
  return `${m[1].slice(0, keep)}***@${m[2]}`;
}
/** 다른 브라우저로 넘어간 뒤 돌아갈 곳: 주인 화면(/ · /start · /me)만. 친구 흐름은 넘기지 않는다(인앱에서 끝내고, 다른 브라우저는 새 세션 — 덕짱 2-4 답). */
export function safeMirrorNext(value: unknown): string {
  // ?ask=1 = 공유 시트를 열어 둔 채로(인앱 공유 시트의 「브라우저로 열기」, REDESIGN-01 3장). 그 밖의 쿼리는 받지 않는다.
  return typeof value === "string" && /^\/(?:start|me)?$|^\/(?:start)?\?ask=1$/.test(value) ? value : "/";
}
/** 넘김이 같은 IP 조건에 걸렸을 때 돌아간 주소에 붙는 표시(?handoff=login): 로그인 화면이 「로그인해서 이어 하기」를 띄운다(조용히 실패하지 않는다). */
export const HANDOFF_RELOGIN = ["handoff", "login"] as const;
const isMbti = (v: unknown): v is Mbti => typeof v === "string" && (MBTI_TYPES as readonly string[]).includes(v);
const isLevel = (v: unknown): v is Level => v === 0 || v === 1 || v === 2 || v === 3;

function expectedOrigin(request: NextRequest, dev: boolean): string | null {
  if (dev) { const host = request.headers.get("host"); return host ? `${new URL(request.url).protocol}//${host}` : null; }
  return publicRequestOrigin(request);
}

export const CORE_ROUTES: Readonly<Record<string, "GET" | "POST">> = {
  session: "GET", handle: "GET", prefill: "GET", profile: "POST", answer: "POST", complete: "POST", words: "POST", retake: "POST", "sky-seen": "POST", record: "GET", share: "POST", receiving: "POST",
};

/** 비교용 내 답 지도(마지막으로 끝낸 시도). 없으면 빈 지도. */
export const compareSelf = (self: SelfState): Map<string, Answer> => new Map((self.done?.answers ?? []).map(a => [a.questionId, a]));

/**
 * 호 발행(SPEC 「호 발행」): 1호는 85 + 단어를 마친 즉시, 그 뒤는 열림 단계를 넘을 때 · 다시 하기를 끝냈을 때, 아니면 새 답이 있을 때 주 1회.
 * 글과 스냅샷은 비교용 시도(85 + 단어를 끝낸 가장 최근 시도)로 만든다. 발행할 때마다 측정 스냅샷(친구 합산 포함)을 호와 한 트랜잭션에서 남긴다.
 */
export async function maybeIssue(store: MirrorStore, userId: string, profile: MirrorProfile, self: SelfState, board: readonly BoardSession[], now: Date) {
  const issues = await store.issues(userId);
  const done = self.done;
  if (!done) return issues;
  const last = issues.at(-1) ?? null;
  const answers = compareSelf(self);
  const draft = buildReport({ seed: personSeed(userId), attempt: done.attempt, issueNo: (last?.issueNo ?? 0) + 1, code: profile.reportCode, date: now.toISOString(), mbti: profile.mbti, self: answers, selfWords: done.words, sessions: board, prev: last && last.report.attempt === done.attempt ? last.report : null });
  if (!issueDue(last ? { stage: last.stage, answers: last.report.answers, issuedAt: last.issuedAt, attempt: last.report.attempt } : null, { stage: draft.stage, answers: draft.answers, attempt: done.attempt }, now)) return issues;
  const snapshot = buildSnapshot({
    userId, attempt: done.attempt, measuredAt: now.toISOString(), self: answers, sessions: board, selfWords: done.words,
    friendWords: board.filter(s => !s.ownerDevice).map(s => ({ words: s.words ?? [] })), mbti: profile.mbti,
  });
  if (await store.publishIssue(userId, draft.issueNo, draft.stage, draft, snapshot)) return [...issues, { issueNo: draft.issueNo, issuedAt: now.toISOString(), stage: draft.stage, report: draft }];
  // 동시에 두 요청이 같은 호를 내려 하면 DB가 하나만 받는다(번호 차례, 진 쪽은 스냅샷도 남지 않는다). 진 쪽은 다시 읽어 이긴 쪽의 호를 보인다.
  return store.issues(userId);
}

export async function handleMirror(request: NextRequest, action: string, deps: MirrorDeps): Promise<NextResponse> {
  if (!deps.enabled) return new NextResponse(null, { status: 404 });
  const dev = deps.dev ?? process.env.NODE_ENV === "development", now = (deps.now ?? (() => new Date()))();
  const { account, store } = deps;
  const finish = (response: NextResponse) => { for (const [k, v] of Object.entries(noStore)) response.headers.set(k, v); return account ? account.finish(response) : response; };
  const json = (body: object, status = 200) => finish(NextResponse.json(body, { status }));
  if (!account || !store) return json({ code: "MIRROR_UNAVAILABLE", error: "준비 중이에요. 잠시 후 다시 시도해 주세요." }, 503);
  const routes: Record<string, "GET" | "POST"> = { ...CORE_ROUTES, ...FRIEND_ROUTES, handoff: request.method === "GET" ? "GET" : "POST" };
  if (!routes[action]) return json({ code: "NOT_FOUND" }, 404);
  if (request.method !== routes[action]) return json({ code: "METHOD_NOT_ALLOWED" }, 405);
  if (request.method === "POST") {
    const origin = expectedOrigin(request, dev);
    if (!origin || request.headers.get("origin") !== origin) return json({ code: "CSRF_DENIED", error: "요청을 다시 확인해 주세요." }, 403);
  }
  const cookieOptions = { httpOnly: true, sameSite: "lax" as const, secure: !dev, path: "/", maxAge: 400 * 86_400 };
  const existingDevice = request.cookies.get(DEVICE_COOKIE)?.value;
  const device = existingDevice && DEVICE_RE.test(existingDevice) ? existingDevice : newToken();
  const withDevice = (response: NextResponse) => { if (device !== existingDevice) response.cookies.set(DEVICE_COOKIE, device, cookieOptions); return response; };

  const ip = deps.ip !== undefined ? deps.ip : requestIp(request);
  const ipKey = ip ? keyedHex("handoff-ip", ip) : null;
  try {
    // 인앱 → 기본 브라우저(감사 F5 · R4): 기기 쿠키는 옮기지 않는다. 발급한 기기 해시만 잠깐 남겨, 이 브라우저에서 로그인하면 그 기기를 내 기기로 기록한다.
    //  토큰은 해시로만 · 한 번 쓰면 행을 지움 · 3분 · 발급 때와 같은 IP에서만(같은 폰의 인앱 · 기본 브라우저).
    //  IP가 다르면 잇지 않고 돌아갈 화면에 ?handoff=login을 붙인다(「로그인해서 이어 하기」). 지난 · 쓴 · 이상한 토큰은 첫 화면.
    if (action === "handoff" && request.method === "GET") {
      const token = request.nextUrl.searchParams.get("t") ?? "";
      const done = DEVICE_RE.test(token) ? await store.redeemHandoff(handoffHash(token), now.toISOString()) : null;
      const real = !!done && HEX64.test(done.deviceHash), ok = real && done!.ipKey === ipKey;
      const target = new URL(real ? safeMirrorNext(done!.next) : "/", request.url);
      if (real && !ok) target.searchParams.set(...HANDOFF_RELOGIN);
      if (dev && request.headers.get("host")) target.host = request.headers.get("host")!;
      const response = finish(NextResponse.redirect(target, 303));
      if (ok) response.cookies.set(HANDOFF_FROM_COOKIE, done!.deviceHash, { ...cookieOptions, maxAge: 30 * 60 });
      return response;
    }
    let body: Record<string, unknown> = {};
    if (request.method === "POST") {
      const raw = await request.text();
      if (raw.length > 4096) return json({ code: "INPUT_TOO_LARGE" }, 413);
      try { body = JSON.parse(raw || "{}"); } catch { return json({ code: "INPUT_INVALID", error: "입력을 확인해 주세요." }, 400); }
      if (!body || typeof body !== "object" || Array.isArray(body)) return json({ code: "INPUT_INVALID", error: "입력을 확인해 주세요." }, 400);
    }
    if (action === "handoff") {
      const token = newToken(), next = safeMirrorNext(body.next);
      const ok = await store.mintHandoff(handoffHash(token), deviceHash(device), ipKey, next, new Date(now.getTime() + HANDOFF_SECONDS * 1000).toISOString());
      return withDevice(ok ? json({ path: `/api/mirror/handoff?t=${token}` }) : json({ code: "STORAGE_UNAVAILABLE", error: "잠시 후 다시 시도해 주세요." }, 503));
    }
    if (action === "handle") {
      const handle = normalizeHandle(request.nextUrl.searchParams.get("value") ?? "");
      const problem = handleProblem(handle);
      if (problem) return json({ handle, available: false, message: HANDLE_MESSAGES[problem] });
      const user = await account.currentUser();
      const taken = await store.handleTaken(handle, user?.id ?? null);
      return json({ handle, available: !taken, ...(taken ? { message: HANDLE_MESSAGES.taken } : {}) });
    }

    const user = await account.currentUser();
    // 친구 흐름: 로그인 없이(로그인한 친구는 계정으로 이어진다).
    if (FRIEND_ROUTES[action]) {
      return await handleFriend({ body, query: request.nextUrl.searchParams, deviceHash: deviceHash(device), ip, userId: user?.id ?? null, store, json, withDevice }, action);
    }
    if (!user) return withDevice(action === "session" ? json({ account: "guest" }) : json({ code: "LOGIN_REQUIRED", error: "로그인이 만료됐어요. 다시 로그인해 주세요." }, 401));
    // 유료 연결부 2: 책 입력 화면이 프로필의 출생 정보로 미리 채운다(무료 가입에서는 비어 있다).
    if (action === "prefill") { const p = await store.profile(user.id); return json({ birthDate: p?.birthDate ?? null, birthTime: p?.birthTime ?? null }); }
    const snapshot = await account.read(user);
    if (!snapshot) return json({ code: "ACCOUNT_UNAVAILABLE", error: "로그인 상태를 확인하지 못했어요." }, 503);
    let status = accountSession(user, snapshot).status;

    const sessionView = async () => {
      const [profile, self] = await Promise.all([store.profile(user.id), store.selfState(user.id)]);
      const prefill = profile ? null : (await store.contactName(user.id)) ?? snapshot.profile?.displayName ?? user.displayName;
      // 하늘: 85를 한 번이라도 끝낸 뒤에만(친구 은하 · 일치 · 안내 한 줄). 친구 답 원본 · 세션 id · 시각은 보내지 않는다.
      const board = profile && self.everCompleted ? await store.board(user.id) : null;
      const sky = profile && board ? skyView(compareSelf(self), board, profile.skySeenAt, profile.receiving, profile.galaxySeed) : null;
      // 공유 카드 숫자 · 이름: 보고서와 같은 계산(비교용 시도 기준). 링크 미리보기도 같은 함수(landing.ts).
      const card: CardState | null = board && self.done ? cardState(compareSelf(self), board, personSeed(user.id)) : null;
      return {
        account: status, provider: user.provider, policy: ACCOUNT_POLICY_VERSIONS,
        ...(prefill ? { prefillName: [...normalizeName(prefill)].slice(0, 10).join("") } : {}),
        profile: profile ? {
          name: profile.name, handle: profile.handle, mbti: profile.mbti, receiving: profile.receiving, reportCode: profile.reportCode, galaxySeed: profile.galaxySeed,
          share: { line: profile.shareLine, showCount: profile.shareShowCount }, handleChangeAllowedAt: handleChangeAllowedAt(profile.handleChangedAt),
        } : null,
        self: {
          attempt: self.attempt, mainCompletedAt: self.mainCompletedAt, everCompleted: self.everCompleted, words: self.words, seed: personSeed(user.id),
          answers: Object.fromEntries(self.answers.filter(a => QUESTION_BY_ID.get(a.questionId)?.version === a.version).map(a => [a.questionId, a.level])),
        },
        sky, card,
        who: { name: snapshot.contact?.name ?? snapshot.profile?.displayName ?? user.displayName, email: maskEmail(snapshot.contact?.email ?? user.email ?? null) },
      };
    };

    if (action === "session") {
      await store.touchDevice(deviceHash(device), user.id).catch(() => undefined);
      // 인앱에서 넘어와 로그인했으면 그 인앱 기기도 내 기기로(주인 기기 답 제외). 쿠키는 한 번 쓰고 지운다.
      const from = request.cookies.get(HANDOFF_FROM_COOKIE)?.value;
      if (from && HEX64.test(from)) await store.touchDevice(from, user.id).catch(() => undefined);
      const response = withDevice(json(await sessionView()));
      if (from !== undefined) response.cookies.set(HANDOFF_FROM_COOKIE, "", { ...cookieOptions, maxAge: 0 });
      return response;
    }

    if (action === "profile") {
      const name = normalizeName(typeof body.name === "string" ? body.name : ""), handle = normalizeHandle(typeof body.handle === "string" ? body.handle : "");
      const mbti = body.mbti === null || body.mbti === undefined ? null : isMbti(body.mbti) ? body.mbti : undefined;
      if (mbti === undefined) return json({ code: "PROFILE_INVALID", error: "입력을 확인해 주세요." }, 400);
      const problem = nameProblem(name) ?? (handleProblem(handle) ? HANDLE_MESSAGES[handleProblem(handle)!] : null);
      if (problem) return json({ code: "PROFILE_INVALID", error: problem }, 400);
      const existing = await store.profile(user.id);
      if (!existing && body.age14 !== true) return json({ code: "AGE_REQUIRED", error: "만 14세 이상만 쓸 수 있어요." }, 400);
      if (status === "needs_consent") {
        // 기존 가입 처리(record_account_consent)를 그대로 쓴다. 이미 동의한 회원(member)에게는 다시 묻지 않는다.
        if (!validConsentSubmission(body.consent)) return json({ code: "CONSENT_REQUIRED", error: "이용약관과 개인정보처리방침에 동의해 주세요.", policy: ACCOUNT_POLICY_VERSIONS }, 400);
        if (!await account.consent(user, body.consent.requestId, snapshot.profile ? "reconsent" : "first_login")) return json({ code: "CONSENT_FAILED", error: "동의를 저장하지 못했어요. 다시 시도해 주세요." }, 503);
        status = "member";
      }
      const saved = await store.saveProfile(user.id, { name, handle, mbti, age14: body.age14 === true });
      if (!saved.ok) {
        if (saved.code === "HANDLE_TAKEN") return json({ code: saved.code, error: HANDLE_MESSAGES.taken }, 409);
        if (saved.code === "HANDLE_COOLDOWN") return json({ code: saved.code, error: HANDLE_MESSAGES.cooldown, until: saved.until }, 409);
        if (saved.code === "AGE_REQUIRED") return json({ code: saved.code, error: "만 14세 이상만 쓸 수 있어요." }, 400);
        return json({ code: saved.code, error: "저장하지 못했어요. 다시 시도해 주세요." }, saved.code === "INPUT_INVALID" ? 400 : 503);
      }
      return json({ ok: true, ...(await sessionView()) });
    }

    if (status !== "member") return json({ code: "CONSENT_REQUIRED", error: "약관 동의를 먼저 마쳐 주세요." }, 401);
    const profile = await store.profile(user.id);
    if (!profile) return json({ code: "PROFILE_REQUIRED", error: "프로필을 먼저 만들어 주세요." }, 409);
    const self = await store.selfState(user.id);

    if (action === "sky-seen") { await store.touchSkySeen(user.id, now.toISOString()); return json({ ok: true }); }
    // 답 받기 스위치(SPEC 「계정과 푸터」 · 감사 R3): 끄면 친구 시작 · 답 · 끝내기가 막히고(NOT_RECEIVING), 링크 미리보기는 이름 · % 없는 기본 그림.
    if (action === "receiving") {
      if (typeof body.on !== "boolean") return json({ code: "INPUT_INVALID", error: "입력을 확인해 주세요." }, 400);
      if (!await store.setReceiving(user.id, body.on)) return json({ code: "STORAGE_UNAVAILABLE", error: "저장하지 못했어요. 다시 시도해 주세요." }, 503);
      return json({ ok: true, ...(await sessionView()) });
    }
    // 공유 카드 한마디 · 친구 수 스위치(SPEC 「공유」). 한마디는 친구 랜딩 제목 · 링크 미리보기에 보이므로 같은 거르기를 서버가 한 번 더.
    if (action === "share") {
      const line = typeof body.line === "string" ? normalizeLine(body.line) : body.line === null ? "" : null;
      if (line === null || typeof body.showCount !== "boolean") return json({ code: "INPUT_INVALID", error: "입력을 확인해 주세요." }, 400);
      if (charCount(line) > LINE_MAX) return json({ code: "LINE_INVALID", error: `${LINE_MAX}자까지 쓸 수 있어요.` }, 400);
      const problem = line ? lineProblem(line) : null;
      if (problem) return json({ code: "LINE_INVALID", error: problem }, 400);
      if (!await store.saveShare(user.id, line || null, body.showCount)) return json({ code: "STORAGE_UNAVAILABLE", error: "저장하지 못했어요. 다시 시도해 주세요." }, 503);
      return json({ share: { line: line || null, showCount: body.showCount } });
    }
    // 기록: 호 목록 · 고른 호(기본 최신) · 지금 수치(바로 바뀐다). 친구 답 원본은 보내지 않는다.
    if (action === "record") {
      const board = await store.board(user.id);
      const issues = await maybeIssue(store, user.id, profile, self, board, now);
      const no = Number(request.nextUrl.searchParams.get("no") ?? 0), pick = issues.find(i => i.issueNo === no) ?? issues.at(-1) ?? null;
      const live = skyView(compareSelf(self), board, profile.skySeenAt, profile.receiving, profile.galaxySeed);
      return json({ issues: issues.map(i => ({ no: i.issueNo, date: i.issuedAt, stage: i.stage })).reverse(), report: pick?.report ?? null, live: { remaining: live.remaining, full: live.full, answers: live.answers, agreement: live.agreement, people: live.friends.length } });
    }
    if (action === "answer") {
      const q = typeof body.questionId === "string" ? QUESTION_BY_ID.get(body.questionId) : undefined;
      if (!q || body.version !== q.version || !isLevel(body.level)) return json({ code: "ANSWER_INVALID", error: "문항이 바뀌었어요. 화면을 새로 고쳐 주세요." }, 400);
      // 85문항은 그 시도를 끝내면 고정(이름 · 은하가 그 답으로 선다). 단 문항 버전이 바뀌어 지금 버전 답이 없는 문항은 다시 받는다(감사 F3).
      // 15문항은 85를 끝낸 적이 있어야 하고 언제든 다시 답할 수 있다.
      if (q.friend && self.mainCompletedAt && self.answers.some(a => a.questionId === q.id && a.version === q.version)) return json({ code: "SELF_DONE", error: "이미 질문을 다 답했어요." }, 409);
      if (!q.friend && !self.everCompleted) return json({ code: "SELF_ORDER", error: "85문항을 먼저 끝내 주세요." }, 409);
      return await store.saveSelfAnswer(user.id, self.attempt, q.id, q.version, body.level) ? json({ ok: true }) : json({ code: "STORAGE_UNAVAILABLE", error: "저장하지 못했어요. 다시 눌러 주세요." }, 503);
    }
    if (action === "complete") {
      if (!self.mainCompletedAt) {
        const answers = new Map(self.answers.map(a => [a.questionId, a]));
        if (!selfMainDone(answers)) return json({ code: "SELF_INCOMPLETE", error: "아직 답하지 않은 질문이 있어요." }, 409);
        if (!await store.completeMain(user.id, self.attempt)) return json({ code: "STORAGE_UNAVAILABLE", error: "저장하지 못했어요. 다시 시도해 주세요." }, 503);
      }
      return json({ ok: true, ...(await sessionView()) });
    }
    if (action === "words") {
      const words = Array.isArray(body.words) ? body.words : [];
      if (!validWords(words as number[])) return json({ code: "WORDS_INVALID", error: "3개를 골라 주세요." }, 400);
      if (!self.mainCompletedAt) return json({ code: "SELF_INCOMPLETE", error: "아직 답하지 않은 질문이 있어요." }, 409);
      if (!await store.saveWords(user.id, self.attempt, words as number[])) return json({ code: "STORAGE_UNAVAILABLE", error: "저장하지 못했어요. 다시 시도해 주세요." }, 503);
      // 측정 스냅샷(유료 연결부 1): 85 + 단어가 다 갖춰진 순간 한 장. 친구 답 합산은 호 발행 때 새 스냅샷으로 남긴다.
      // 1호(혼자 끝낸 즉시) · 다시 하기 뒤 새 호: 측정 스냅샷과 함께.
      const fresh = await store.selfState(user.id);
      await maybeIssue(store, user.id, profile, fresh, await store.board(user.id), now);
      return json({ ok: true, ...(await sessionView()) });
    }
    // retake: 다시 하기 — 새 시도(이전 답은 보관). 은하 모양은 그대로(시드는 사람 고정).
    if (!self.mainCompletedAt) return json({ ok: true, ...(await sessionView()) });
    if (await store.newAttempt(user.id) === null) return json({ code: "STORAGE_UNAVAILABLE", error: "잠시 후 다시 시도해 주세요." }, 503);
    return json({ ok: true, ...(await sessionView()) });
  } catch {
    return json({ code: "REQUEST_FAILED", error: "요청을 완료하지 못했어요. 다시 시도해 주세요." }, 503);
  }
}
