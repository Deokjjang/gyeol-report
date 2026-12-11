/**
 * 「남이 본 나」 v2 서버 라우트 본체(/api/mirror/*). 로그인 · 동의는 기존 계정 포트(createAccountPort)를 그대로 쓰고, 이 기능의 표는 MirrorStore(service_role)로만 읽고 쓴다.
 * 공개 관문이 닫혀 있으면 모든 주소가 404다. 브라우저 POST는 같은 출처만 받는다(CSRF).
 * 내 답은 본인에게만 돌려주고, 점수 · 이름 계산은 같은 순수 함수(measure.ts)를 화면이 쓴다.
 */
import { createHash, randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { FACET_TEST, isTestId, QUESTION_BY_ID, selfCurrent, TEST_IDS, testOf, type TestId } from "../../data/mirror/questions";
import { funnelTag, type FunnelStep } from "../analytics/funnelModel";
import type { AccountPort } from "../account/handler";
import { publicRequestOrigin } from "../account/origin";
import { ACCOUNT_POLICY_VERSIONS, accountSession, validConsentSubmission } from "../account/policy";
import { FRIEND_ROUTES, handleFriend, keyedHex, LIMITED_MESSAGE, RATE, rateKey, type BoardSession, type FriendStore } from "./friend";
import type { CardState } from "./card";
import { buildResultSheet, cardState, finishedFriends, isSheet, recordDue, reflectedSessions, reflectFriends, type ResultSheet, type Stage, type StoredSheet } from "./report";
import { hash32 } from "./hash";
import { safeReturnPath } from "./returnPath";
import { buildSnapshot, MBTI_TYPES, mergeDone, selfAnswerLocked, selfTestAnswered, testsDone, validWords, withTestWords, type Answer, type DoneState, type Level, type Mbti, type MeasureSnapshot } from "./measure";
import { charCount, handleChangeAllowedAt, handleProblem, HANDLE_MESSAGES, LINE_MAX, lineProblem, nameProblem, normalizeHandle, normalizeLine, normalizeName } from "./profileRules";

export type MirrorProfile = {
  name: string; handle: string; handleChangedAt: string | null; mbti: Mbti | null; receiving: boolean; shareLine: string | null; shareShowCount: boolean;
  galaxySeed: number; reportCode: string; skySeenAt: string | null; birthDate: string | null; birthTime: string | null;
  /** 마지막으로 공유한 테스트(MEASURE-01 6 — /@아이디가 여는 테스트). 칸이 없는 DB(migration 전) · 공유 전이면 null. */
  shareTest?: TestId | null;
  /** 질문 · 보기 순서와 이름 구절 씨앗(R9 24.3): 로그인 전 측정을 붙인 새 계정만 그 씨앗, 아니면 null(계정 id에서 — personSeed). */
  personSeed?: string | null;
};
export type SaveProfileResult = { ok: true } | { ok: false; code: "HANDLE_TAKEN" | "HANDLE_COOLDOWN" | "AGE_REQUIRED" | "INPUT_INVALID" | "STORAGE_UNAVAILABLE"; until?: string };
/**
 * 내 측정 상태: 지금 시도 번호(0 = 프로필 없음) · 처음 테스트를 끝낸 시각(로그인 · 공유 — 예전 85 완료) · 내 단어(테스트마다 3개씩 이어 붙임) · 답(① ② ③은 지금 시도, ④는 가장 최근).
 * done = 비교용(테스트마다 그 테스트를 끝낸 가장 최근 시도 — measure.ts mergeDone). 친구 결과 · 기록 수치 · 스냅샷은 이것을 쓴다(다시 하기 중에도 그대로, 감사 F2).
 */
export type SelfState = { attempt: number; mainCompletedAt: string | null; words: number[] | null; answers: Answer[]; everCompleted: boolean; done: DoneState | null };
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
  saveShare(userId: string, line: string | null, showCount: boolean, test?: TestId | null): Promise<boolean>;
  /** 답 받기 스위치(끄면 링크로 답을 받지 않는다 — 비상 장치, 감사 R3). */
  setReceiving(userId: string, on: boolean): Promise<boolean>;
  /** 가장 최근 내부 기록 한 장(결과지 + 반영본, 반영할 때마다 한 줄). R4 전 행은 옛 보고서 꼴이라 isSheet로 가린다. */
  lastIssue(userId: string): Promise<StoredIssue | null>;
  /** 결과지와 측정 스냅샷을 한 트랜잭션에서 낸다(번호가 차례가 아니면 false). */
  publishIssue(userId: string, issueNo: number, stage: Stage, report: StoredSheet, snapshot: MeasureSnapshot): Promise<boolean>;
  /** 기록 링크(R8 23.1): 이미 있으면 그 토큰, 없으면 받은 후보(candidate)를 넣고 그것을 — 주인마다 하나 · 늘 같은 링크. 프로필이 없거나 저장 실패면 null. */
  recordLink(userId: string, candidate: string): Promise<string | null>;
  /** 기록 링크 토큰 → 주인 계정 id(서버만 푼다). 없으면 null(탈퇴하면 행이 함께 지워져 null). */
  ownerByRecordToken(token: string): Promise<string | null>;
  /** 로그인 전 답(R9 24.3): 익명 표시(기기 해시)의 답 한 묶음. 없으면 null(7일 지난 것은 부르는 쪽이 guestLive로 거른다). */
  guestDraft(deviceHash: string): Promise<GuestDraft | null>;
  /** 처음 시작: 씨앗 두 개로 빈 묶음을 만든다(이미 있으면 그대로). 7일 지난 묶음은 지우고 새로. */
  guestStart(deviceHash: string, personSeed: string, galaxySeed: number, staleBefore: string): Promise<boolean>;
  guestAnswer(deviceHash: string, questionId: string, version: number, level: Level): Promise<boolean>;
  guestComplete(deviceHash: string): Promise<boolean>;
  guestWords(deviceHash: string, words: number[]): Promise<boolean>;
  /** 넘김(인앱 → 기본 브라우저): 보낸 기기의 묶음을 받는 기기로(받는 쪽에 있던 것은 지운다). */
  guestMove(fromHash: string, toHash: string): Promise<boolean>;
  /** 로그인 뒤 붙이기(SQL mirror_guest_claim, 한 트랜잭션). 프로필이 없거나 저장 실패면 null. */
  guestClaim(userId: string, deviceHash: string, ttlSeconds: number): Promise<GuestClaim | null>;
} & FriendStore;
/** 로그인 전 답 한 묶음(R9 24.3). answers = 네 테스트 모두(문항마다 마지막 답). words = 테스트마다 3개씩 이어 붙임. mainCompletedAt = 처음 테스트를 끝낸 때. */
export type GuestDraft = { personSeed: string; galaxySeed: number; mainCompletedAt: string | null; words: number[] | null; updatedAt: string; answers: Answer[] };
export type GuestClaim = { claimed: boolean; main?: boolean; words?: boolean; fresh?: boolean };
/** 로그인 전 답 보관 기간(24.3): 마지막으로 답한 때부터 7일. */
export const GUEST_TTL_DAYS = 7;
export const GUEST_TTL_SECONDS = GUEST_TTL_DAYS * 86_400;
/** 7일 안의 묶음만(지난 것은 없는 것으로 본다 — 행은 하루 한 번 정리가 지운다). */
export const guestLive = (d: GuestDraft | null, now: Date): GuestDraft | null => d && Date.parse(d.updatedAt) > now.getTime() - GUEST_TTL_SECONDS * 1000 ? d : null;
/** 로그인 전 화면에 주는 값: 씨앗(질문 순서 · 이름) · 은하 씨앗 · 처음 끝낸 때 · 단어 · 지금 버전 답 · 끝낸 테스트. */
export type GuestView = { seed: string; galaxySeed: number; mainCompletedAt: string | null; words: number[] | null; answers: Record<string, Level>; tests: TestId[] };
const draftAnswers = (d: GuestDraft) => new Map(d.answers.map(a => [a.questionId, a]));
export const guestView = (d: GuestDraft): GuestView => ({
  seed: d.personSeed, galaxySeed: d.galaxySeed, mainCompletedAt: d.mainCompletedAt, words: d.words,
  answers: Object.fromEntries(d.answers.flatMap(a => a.level !== null && selfCurrent(a.questionId, a.version) ? [[a.questionId, a.level]] : [])),
  tests: testsDone(draftAnswers(d), d.words),
});
/** 로그인 전 결과지(24.1 3): 친구 칸은 「친구 답이 모이면 …」 상태(혼자 결과지). 이름 자리는 「나」. */
export const GUEST_NAME = "나";
export function guestSheet(d: GuestDraft, now: Date): ResultSheet | null {
  return guestRecord(d, now)?.sheet ?? null;
}
/** 로그인 전 기록: 끝낸 테스트만 모은 답으로(로그인한 기록과 같은 꼴 — 테스트마다 결과지). 끝낸 테스트가 없으면 null. */
export function guestRecord(d: GuestDraft, now: Date): RecordSheets | null {
  const done = mergeDone([{ attempt: 1, words: d.words, answers: d.answers }], d.answers.filter(a => QUESTION_BY_ID.get(a.questionId)?.friend === null));
  if (!done || !d.mainCompletedAt) return null;
  return recordSheets({ seed: d.personSeed, name: GUEST_NAME, attempt: 1, date: now.toISOString(), mbti: null, pending: 0, self: new Map(done.answers.map(a => [a.questionId, a])), selfWords: done.words, sessions: [] }, done);
}
/**
 * 기록 화면 값(MEASURE-01 8 · FREE-01 §13): sheet = 전체 결과지(내부 기록 · 스냅샷과 같은 값), tests = 끝낸 테스트마다 그 테스트만 그린 결과지,
 * done = 끝낸 테스트, last = 가장 최근에 끝낸 테스트(기록 첫 보기). 안 한 테스트의 결과지는 없다(빈 칸 · 「하러 가기」 칸을 따로 두지 않는다).
 */
export type RecordSheets = { sheet: ResultSheet; tests: Partial<Record<TestId, ResultSheet>>; done: TestId[]; last: TestId | null };
export function recordSheets(input: Parameters<typeof buildResultSheet>[0], done: Pick<DoneState, "tests" | "last">, sheet = buildResultSheet({ ...input, tests: done.tests })): RecordSheets {
  const tests: RecordSheets["tests"] = {};
  for (const t of TEST_IDS) if (done.tests.includes(t)) tests[t] = buildResultSheet({ ...input, tests: done.tests, scope: t });
  return { sheet, tests, done: [...done.tests], last: done.last };
}
/** 저장된 기록 한 줄. report는 R4 뒤 결과지(+ 반영본), 그 전은 옛 보고서(attempt만 읽는다). issueNo는 내부 순번(화면에 쓰지 않는다). */
export type StoredIssue = { issueNo: number; issuedAt: string; stage: Stage; report: StoredSheet | { kind?: undefined; attempt?: number } };
/**
 * funnel(R9 24.4): 서버가 세는 단계(로그인 완료 · 첫 친구 답)를 「날짜 × 단계 × 유입」 +1. 라우트가 funnelServer(응답 뒤 after)를 넘긴다 — 시험은 없음.
 * userId는 시험 계정인지 보는 데만 쓴다. direct = 그 요청의 유입 쿠키 대신 direct로(첫 친구 답 — 요청이 친구 브라우저라 주인 유입을 모른다).
 */
export type MirrorFunnel = (steps: readonly FunnelStep[], userId: string | null, o?: { direct?: boolean }) => void;
export type MirrorDeps = { enabled: boolean; account: AccountPort | null; store: MirrorStore | null; ip?: string | null; now?: () => Date; dev?: boolean; funnel?: MirrorFunnel };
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
/** 이 계정의 씨앗: 로그인 전 측정을 붙인 새 계정은 그때 씨앗(이름 · 은하가 로그인 전과 같게, R9 24.3), 아니면 계정 id에서. */
export const seedOf = (userId: string, profile: Pick<MirrorProfile, "personSeed"> | null): string => profile?.personSeed ?? personSeed(userId);
/** 「min***@kakao.com」: 앞 세 글자(세 글자 이하면 한 글자)만 남기고 가린다. */
export function maskEmail(email: string | null): string | null {
  const m = typeof email === "string" ? /^([^@\s]+)@([^@\s]+)$/.exec(email.trim()) : null;
  if (!m) return null;
  const keep = m[1].length > 3 ? 3 : 1;
  return `${m[1].slice(0, keep)}***@${m[2]}`;
}
/**
 * 다른 브라우저로 넘어간 뒤 돌아갈 곳: 주인 화면(테스트 /mind · 내 계정 /me)만. 친구 흐름은 넘기지 않는다(인앱에서 끝내고, 다른 브라우저는 새 세션 — 덕짱 2-4 답).
 * 예전 시작 주소("/" · /start — MAIN-02 전에 만든 넘김)는 /mind로 읽는다(새 메인이 아니라 테스트로 돌아간다).
 */
export function safeMirrorNext(value: unknown): string {
  if (value === "/me") return value;
  // ?ask=1 = 공유 시트를 열어 둔 채로(인앱 공유 시트의 「브라우저로 열기」, REDESIGN-01 3장).
  // ?login=1 = 로그인 안내에서 「로그인」을 누름(R9 24.1 4 — 인앱이면 넘긴 뒤 기본 브라우저에서 로그인 화면부터, 로그인 전 답을 붙인다).
  const plain = typeof value === "string" ? /^\/(?:start|mind)?(\?(?:ask|login)=1)?$/.exec(value) : null;
  if (plain) return `${MIND}${plain[1] ?? ""}`;
  // ?next= = 측정 하고 돌아오기(21.14): 돌아갈 곳은 사이트 안 경로만(safeReturnPath). 넘김 행 칸(next_path 200자)을 넘으면 테스트 주소만. 그 밖의 쿼리는 받지 않는다.
  const m = typeof value === "string" ? /^\/(?:start|mind)?\?next=([^&#]*)$/.exec(value) : null;
  if (!m) return MIND;
  let back: string | null = null;
  try { back = safeReturnPath(decodeURIComponent(m[1])); } catch { /* 잘못된 % */ }
  const out = back ? `${MIND}?next=${encodeURIComponent(back)}` : MIND;
  return out.length <= 200 ? out : MIND;
}
const MIND = "/mind";
/** 넘김에 실린 처음 유입(MAIN-02 — 유입 표시 쿠키 값: utm_source · utm_campaign · utm_content, 식별자 아님): 돌아갈 주소에 붙여
 *  기본 브라우저의 captureUtm이 같은 값으로 받게 한다. DB에는 두지 않는다(주소로만). 직접 유입 · 이상한 값이면 붙이지 않는다. */
export function carryUtm(from: URLSearchParams, to: URL): void {
  const source = funnelTag(from.get("utm_source"));
  if (source === "-" || source === "direct") return;
  to.searchParams.set("utm_source", source);
  for (const k of ["utm_campaign", "utm_content"] as const) { const v = funnelTag(from.get(k), 64); if (v !== "-") to.searchParams.set(k, v); }
}
/** 넘김이 같은 IP 조건에 걸렸을 때 돌아간 주소에 붙는 표시(?handoff=login): 로그인 화면이 「로그인해서 이어 하기」를 띄운다(조용히 실패하지 않는다). */
export const HANDOFF_RELOGIN = ["handoff", "login"] as const;
const isMbti = (v: unknown): v is Mbti => typeof v === "string" && (MBTI_TYPES as readonly string[]).includes(v);
const isLevel = (v: unknown): v is Level => v === 0 || v === 1 || v === 2 || v === 3;

/** 스크립트 도구 User-Agent(16.3) — 사람이 쓰는 브라우저 · 앱 안 브라우저에는 없는 이름만. */
const SCRIPT_UA = /\b(curl|wget|python-requests|python-urllib|aiohttp|httpx|go-http-client|okhttp|java\/|libwww|scrapy|node-fetch|undici|axios|postman)/i;
export function browserLike(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site"), ua = request.headers.get("user-agent") ?? "";
  if (site && site !== "same-origin") return false;
  return !!ua && !SCRIPT_UA.test(ua);
}
function expectedOrigin(request: NextRequest, dev: boolean): string | null {
  if (dev) { const host = request.headers.get("host"); return host ? `${new URL(request.url).protocol}//${host}` : null; }
  return publicRequestOrigin(request);
}

export const CORE_ROUTES: Readonly<Record<string, "GET" | "POST">> = {
  session: "GET", handle: "GET", prefill: "GET", profile: "POST", answer: "POST", complete: "POST", words: "POST", retake: "POST", "sky-seen": "POST", record: "GET", share: "POST", receiving: "POST",
  // 기록 링크(R8 23.1): record-link = 주인이 링크를 받는다(처음이면 만든다), record-view = 링크를 받은 사람이 로그인 없이 본다.
  "record-link": "POST", "record-view": "GET",
  // 로그인 전 측정(R9 24.1 · 24.3): guest-* = 로그인하지 않은 브라우저만(익명 표시 = 기기 해시), guest-claim = 로그인한 뒤 그 답을 계정에 붙인다.
  "guest-start": "POST", "guest-answer": "POST", "guest-complete": "POST", "guest-words": "POST", "guest-record": "GET", "guest-claim": "POST",
};
/** 로그인하지 않은 브라우저만 쓰는 주소(시험 서버 비밀번호 없는 경로 — trial.ts와 같아야 한다). */
export const GUEST_ROUTES: readonly string[] = ["guest-start", "guest-answer", "guest-complete", "guest-words", "guest-record"];
/** 시험 서버에서 비밀번호 없이 여는 「남이 본 나」 API(로그인 전 흐름 — 24.8 5): 세션 · 로그인 전 답 · 넘김. trial.ts가 이 목록과 같다(trial.test). 예시 기록은 MAIN-02에서 뺐다. */
export const GUEST_OPEN_ACTIONS: readonly string[] = ["session", "handoff", ...GUEST_ROUTES];
/**
 * 로그인 전 폭주 제한(24.3 — 친구 링크와 같은 수준, 창 1시간): start = 새로 시작(친구 새 세션과 같은 값), save = 답 하나 · 완료 · 단어(친구 답을 하나씩 받던 때의 값).
 */
export const GUEST_RATE = { start: RATE.start, save: { dev: 600, ip: 6000 } } as const;
const seed32 = () => randomBytes(4).readUInt32BE(0);

/**
 * 기록 링크(R8 23.1 — 덕짱 결정 「기록 링크 · 켜고 끄기 없음 · 탈퇴하면 지움」): 추측할 수 없는 서버 토큰(rl_ + 24바이트 무작위 base64url 32자).
 * 주소는 /rec/토큰. 기록은 /@아이디로는 열리지 않는다. 토큰 → 주인은 서버만 푼다(mirror_record_links, service_role).
 */
export const RECORD_TOKEN_RE = /^rl_[A-Za-z0-9_-]{32}$/;
export const newRecordToken = (): string => `rl_${randomBytes(24).toString("base64url")}`;
export const recordPath = (token: string): string => `/rec/${token}`;
/** 친구 부분(친구가 본 대표 결 · 나/친구 비교 · 친구만 고른 단어 · 싱크로율)을 링크로 보이는 최소 친구 수(23.1 — 3명 원칙). */
export const RECORD_FRIENDS_MIN = 3;
export type RecordView = { name: string; handle: string; receiving: boolean; /** 친구 3명 전: 친구 부분을 빼고 그린 결과지(그 자리에 「친구 답이 3명 모이면 보여요」). */ friendsHidden: boolean } & RecordSheets;
/**
 * 기록 링크로 보는 결과지: 주인 기록과 같은 값(지금 반영본 — 스냅샷이 아니다). 주인 전용(다음 단계 사다리 · 반영 대기 줄)은 뺀다.
 * 반영된 친구가 3명 전이면 친구 답 없이 다시 그린 결과지(혼자 결과지)를 준다 — 친구 답에서 나온 글 · 수가 한 글자도 섞이지 않게.
 * ④(나만 아는 나)는 주인만 본다(MAIN-05 [7]): ④ 답을 빼고 그린다 — 테스트 목록 · 마지막 테스트 · 전체 결과지(성향 · 지도 · 유형 · 내 답 수)에도 ④가 없다.
 *   ④만 끝낸 주인의 링크는 보여 줄 결과가 없어 404(없는 주소).
 */
export async function recordView(store: MirrorStore, token: string, now: Date): Promise<RecordView | null> {
  if (!RECORD_TOKEN_RE.test(token)) return null;
  const userId = await store.ownerByRecordToken(token);
  if (!userId) return null;
  const [profile, self, board] = await Promise.all([store.profile(userId), store.selfState(userId), store.board(userId)]);
  if (!profile || !self.done) return null;
  const shown: TestId[] = self.done.tests.filter(t => t !== 4);
  if (!shown.length) return null;
  const rv = await reflectNow(store, userId, profile, self, board, now);
  if (!rv) return null;
  const hidden = rv.sheet.head.friends < RECORD_FRIENDS_MIN;
  // 마지막에 끝낸 테스트가 ④면 남은 테스트 중 첫 테스트(표 순서)부터 보인다.
  const done = { tests: shown, last: self.done.last !== null && shown.includes(self.done.last) ? self.done.last : shown[0] };
  const mine = new Map([...compareSelf(self)].filter(([id]) => { const q = QUESTION_BY_ID.get(id); return !q || FACET_TEST[q.facet] !== 4; }));
  const base = recordSheets({
    seed: seedOf(userId, profile), name: profile.name, attempt: self.done.attempt, date: now.toISOString(), mbti: profile.mbti, pending: 0,
    self: mine, selfWords: self.done.words, sessions: hidden ? [] : rv.sessions,
  }, done);
  const strip = (x: ResultSheet): ResultSheet => { const out: ResultSheet = { ...withoutHidden(x), head: { ...x.head, pending: 0 } }; delete out.next; return out; };
  const tests: RecordSheets["tests"] = Object.fromEntries(Object.entries(base.tests).map(([t, x]) => [t, strip(x!)]));
  return { name: profile.name, handle: profile.handle, receiving: profile.receiving, friendsHidden: hidden, sheet: strip(base.sheet), tests, done: base.done, last: base.last };
}

/**
 * 결과지에서 ④(나만 아는 나 — 주인만 보는 테스트) 칸을 뺀다(기록 링크 · MAIN-05 [7]): ④ 성향 지표 · 나만 아는 나 지도 · 유형 칩 · 끝낸 테스트 목록의 ④.
 * ④ 답을 뺀 입력으로 그린 결과지에 한 번 더 거는 거름망이다(④ 성향 줄 「「나만 아는 나」를 하면 열려요.」까지 남지 않게).
 */
export function withoutHidden(x: ResultSheet): ResultSheet {
  return {
    ...x, ...(x.tests ? { tests: x.tests.filter(t => t !== 4) } : {}),
    indicators: x.indicators.filter(i => FACET_TEST[i.facet] !== 4), maps: { ...x.maps, focus: null },
    summary: { ...x.summary, types: x.summary.types.filter(t => t.label !== testOf(4).title) },
  };
}

/** 비교용 내 답 지도(테스트마다 그 테스트를 끝낸 가장 최근 시도). 없으면 빈 지도. */
export const compareSelf = (self: SelfState): Map<string, Answer> => new Map((self.done?.answers ?? []).map(a => [a.questionId, a]));

/**
 * 결과지(REDESIGN-03 v3 4.1 실시간 현황판): 열 때마다 지금 반영된 값으로 그린다. 호 · 주 1회 규칙은 없다.
 * 내 답(비교용 시도 = 85 + 단어를 끝낸 가장 최근 시도, 나만 아는 15 = 가장 최근)은 바로 쓰고, 친구 답은 반영 규칙(5장)을 거친 반영본만 쓴다.
 * 반영이 일어날 때마다(친구 반영 · 내 답이 바뀜) 내부 기록(결과지 + 반영본)과 측정 스냅샷(schema 2, 반영본 기준)을 같은 트랜잭션에서 남긴다.
 * 문항별 친구 분포는 스냅샷이 아니라 결과지 안에만 둔다(3명 이상 문항만) — 스냅샷 schema는 그대로다(REDESIGN-03 6장).
 * 돌려주는 결과지에는 반영본(친구별 답)을 넣지 않는다.
 */
export async function reflectSheet(store: MirrorStore, userId: string, profile: MirrorProfile, self: SelfState, board: readonly BoardSession[], now: Date): Promise<ResultSheet | null> {
  return (await reflectNow(store, userId, profile, self, board, now))?.sheet ?? null;
}
/**
 * 반영(4.1 · 5장)을 한 곳에서: 결과지 · 하늘 · 공유 카드 · 링크 미리보기가 모두 이 반영본을 쓴다(R4 답 4 — 싱크로율처럼 친구 답에서 나온 값은 어디서든 같은 값).
 * 어느 화면이 먼저 열려도 반영이 일어나면 그때 기록해 둔다 — 기록 없이 화면마다 따로 셈하면, 기록 전에 한 친구가 더 와서 그 한 명의 몫이 따로 드러날 수 있다.
 * sessions = 반영본 친구 세션(친구별 답, 응답에는 넣지 않는다).
 */
export async function reflectNow(store: MirrorStore, userId: string, profile: MirrorProfile, self: SelfState, board: readonly BoardSession[], now: Date): Promise<{ sheet: ResultSheet; sessions: ReturnType<typeof reflectedSessions>; pending: number } | null> {
  const done = self.done;
  if (!done) return null;
  const last = await store.lastIssue(userId), lastSheet = last && isSheet(last.report) ? (last.report as StoredSheet) : null;
  const r = reflectFriends(lastSheet?.reflection?.friends ?? null, finishedFriends(board)), sessions = reflectedSessions(r.friends);
  const sheet = buildResultSheet({
    seed: seedOf(userId, profile), name: profile.name, attempt: done.attempt, date: now.toISOString(), mbti: profile.mbti, pending: r.pending,
    self: compareSelf(self), selfWords: done.words, sessions, tests: done.tests,
  });
  if (!recordDue(lastSheet, sheet, r.reflected)) return { sheet, sessions, pending: r.pending };
  const snapshot = buildSnapshot({
    userId, attempt: done.attempt, measuredAt: now.toISOString(), self: compareSelf(self), sessions, selfWords: done.words,
    friendWords: sessions.map(x => ({ words: x.words ?? [] })), mbti: profile.mbti, tests: done.tests,
  });
  // 동시에 두 요청이 같은 번호를 내려 하면 DB가 하나만 받는다(번호 차례, 진 쪽은 스냅샷도 남지 않는다). 두 쪽 결과지는 같은 값이다.
  await store.publishIssue(userId, (last?.issueNo ?? 0) + 1, sheet.stage, { ...sheet, reflection: { v: 1, friends: r.friends } }, snapshot);
  return { sheet, sessions, pending: r.pending };
}

type GuestCtx = { store: MirrorStore; body: Record<string, unknown>; ip: string | null; now: Date; deviceHash: string; json: (body: object, status?: number) => NextResponse };
/**
 * 로그인 전 측정(R9 24.3). 규칙은 로그인한 답(answer · complete · words)과 같다: 테스트마다 끝내면(답 + 단어) 고정(바뀐 문항만 다시), ④는 언제든.
 * 묶음이 없거나 7일이 지났으면 guest-start부터(GUEST_EXPIRED). 폭주 제한은 친구 링크와 같은 수준(GUEST_RATE).
 */
async function guestAction(action: string, c: GuestCtx): Promise<NextResponse> {
  const { store, json } = c;
  const limited = async (kind: keyof typeof GUEST_RATE) => await store.rateHit(rateKey(kind === "start" ? "gstart" : "gsave", "dev", c.deviceHash), 3600) > GUEST_RATE[kind].dev
    || (!!c.ip && await store.rateHit(rateKey(kind === "start" ? "gstart" : "gsave", "ip", c.ip), 3600) > GUEST_RATE[kind].ip);
  const busy = () => json({ code: "RATE_LIMITED", error: LIMITED_MESSAGE }, 429);
  const expired = () => json({ code: "GUEST_EXPIRED", error: `답을 보관하는 ${GUEST_TTL_DAYS}일이 지나 처음부터 다시 시작해요.` }, 409);
  const current = async () => guestLive(await store.guestDraft(c.deviceHash), c.now);
  if (action === "guest-start") {
    const have = await current();
    if (have) return json({ ok: true, account: "guest", guest: guestView(have) });
    if (await limited("start")) return busy();
    const stale = new Date(c.now.getTime() - GUEST_TTL_SECONDS * 1000).toISOString();
    if (!await store.guestStart(c.deviceHash, seed32().toString(36), seed32(), stale)) return json({ code: "STORAGE_UNAVAILABLE", error: "잠시 후 다시 시도해 주세요." }, 503);
    const made = await current();
    return made ? json({ ok: true, account: "guest", guest: guestView(made) }) : json({ code: "STORAGE_UNAVAILABLE", error: "잠시 후 다시 시도해 주세요." }, 503);
  }
  const draft = await current();
  if (action === "guest-record") { if (!draft) return expired(); const rec = guestRecord(draft, c.now); return json(rec ?? { sheet: null }); }
  if (!draft) return expired();
  if (await limited("save")) return busy();
  if (action === "guest-answer") {
    const q = typeof c.body.questionId === "string" ? QUESTION_BY_ID.get(c.body.questionId) : undefined;
    if (!q || c.body.version !== q.version || !isLevel(c.body.level)) return json({ code: "ANSWER_INVALID", error: "문항이 바뀌었습니다. 화면을 새로 고쳐 주세요." }, 400);
    // MEASURE-01: 테스트마다 끝내면(답 + 단어) 고정(selfAnswerLocked). 순서는 자유 — ④도 먼저 할 수 있다(예전 SELF_ORDER 없앰).
    if (selfAnswerLocked(q, draft.answers, draft.words)) return json({ code: "SELF_DONE", error: "이미 질문을 다 답했습니다." }, 409);
    return await store.guestAnswer(c.deviceHash, q.id, q.version, c.body.level) ? json({ ok: true }) : json({ code: "STORAGE_UNAVAILABLE", error: "저장하지 못했습니다. 다시 눌러 주세요." }, 503);
  }
  const test = c.body.test;
  if (!isTestId(test)) return json({ code: "INPUT_INVALID", error: "입력을 확인해 주세요." }, 400);
  if (action === "guest-complete") {
    // 테스트 하나 끝내기(MEASURE-01): 그 테스트 문항을 지금 판으로 다 답했어야 한다. 처음 끝낸 테스트면 그때가 「처음 끝낸 때」(로그인 안내).
    if (!selfTestAnswered(draftAnswers(draft), test)) return json({ code: "SELF_INCOMPLETE", error: "아직 답하지 않은 질문이 있습니다." }, 409);
    if (!draft.mainCompletedAt && !await store.guestComplete(c.deviceHash)) return json({ code: "STORAGE_UNAVAILABLE", error: "저장하지 못했습니다. 다시 시도해 주세요." }, 503);
    const now2 = await current();
    return now2 ? json({ ok: true, account: "guest", guest: guestView(now2) }) : expired();
  }
  // guest-words: 그 테스트 묶음 단어 3개(다른 테스트 단어는 그대로).
  const words = Array.isArray(c.body.words) ? c.body.words : [];
  if (!validWords(words as number[], test)) return json({ code: "WORDS_INVALID", error: "3개를 골라 주세요." }, 400);
  if (!draft.mainCompletedAt || !selfTestAnswered(draftAnswers(draft), test)) return json({ code: "SELF_INCOMPLETE", error: "아직 답하지 않은 질문이 있습니다." }, 409);
  if (!await store.guestWords(c.deviceHash, withTestWords(draft.words, test, words as number[]))) return json({ code: "STORAGE_UNAVAILABLE", error: "저장하지 못했습니다. 다시 시도해 주세요." }, 503);
  const now3 = await current();
  return now3 ? json({ ok: true, account: "guest", guest: guestView(now3) }) : expired();
}

export async function handleMirror(request: NextRequest, action: string, deps: MirrorDeps): Promise<NextResponse> {
  if (!deps.enabled) return new NextResponse(null, { status: 404 });
  const dev = deps.dev ?? process.env.NODE_ENV === "development", now = (deps.now ?? (() => new Date()))();
  const { account, store } = deps;
  const finish = (response: NextResponse) => { for (const [k, v] of Object.entries(noStore)) response.headers.set(k, v); return account ? account.finish(response) : response; };
  const json = (body: object, status = 200) => finish(NextResponse.json(body, { status }));
  if (!account || !store) return json({ code: "MIRROR_UNAVAILABLE", error: "준비 중입니다. 잠시 후 다시 시도해 주세요." }, 503);
  const routes: Record<string, "GET" | "POST"> = { ...CORE_ROUTES, ...FRIEND_ROUTES, handoff: request.method === "GET" ? "GET" : "POST" };
  if (!routes[action]) return json({ code: "NOT_FOUND" }, 404);
  if (request.method !== routes[action]) return json({ code: "METHOD_NOT_ALLOWED" }, 405);
  if (request.method === "POST") {
    const origin = expectedOrigin(request, dev);
    if (!origin || request.headers.get("origin") !== origin) return json({ code: "CSRF_DENIED", error: "요청을 다시 확인해 주세요." }, 403);
    // 보이지 않는 봇 막기(16.3, 되는 범위에서): 친구 답 쓰기는 브라우저가 같은 사이트에서 보낸 것만 — 브라우저가 붙이는 Sec-Fetch-Site가 있으면
    // same-origin이어야 하고(옛 브라우저는 없어도 통과), 스크립트 도구 이름이 보이는 User-Agent는 받지 않는다. 화면에는 아무것도 묻지 않는다.
    if (FRIEND_ROUTES[action] && !browserLike(request)) return json({ code: "BOT_DENIED", error: "요청을 다시 확인해 주세요." }, 403);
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
      // 로그인 전 답(R9 24.3): 넘김을 받으면 보낸 기기의 답을 이 브라우저의 익명 표시로 옮긴다 — IP가 달라도(덕짱 답 12-08 「답만 옮김」). 기기를 내 기기로 남기는 것은 같은 IP일 때만(아래 쿠키).
      const moved = real ? await store.guestMove(done!.deviceHash, deviceHash(device)).catch(() => false) : false;
      // 쓴 · 지난 · 이상한 토큰은 테스트 첫 화면(/mind) — 숨은 공개에서 "/"는 책 홈이라 넘김에서 빠진 사람이 엉뚱한 곳에 닿지 않게(MAIN-02).
      const target = new URL(real ? safeMirrorNext(done!.next) : MIND, request.url);
      if (real && !ok && !moved) target.searchParams.set(...HANDOFF_RELOGIN);
      carryUtm(request.nextUrl.searchParams, target);
      if (dev && request.headers.get("host")) target.host = request.headers.get("host")!;
      const response = finish(NextResponse.redirect(target, 303));
      if (ok) response.cookies.set(HANDOFF_FROM_COOKIE, done!.deviceHash, { ...cookieOptions, maxAge: 30 * 60 });
      return withDevice(response);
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

    // 기록 링크로 보기(R8 23.1): 로그인 없이 · 인앱 그대로. 폭주 제한은 친구 링크 열기(view)와 같은 값을 따로 센다. 틀리거나 없는 토큰 · 탈퇴한 주인은 404.
    if (action === "record-view") {
      const busy = await store.rateHit(rateKey("record", "dev", deviceHash(device)), 3600) > RATE.view.dev || (!!ip && await store.rateHit(rateKey("record", "ip", ip), 3600) > RATE.view.ip);
      if (busy) return withDevice(json({ code: "RATE_LIMITED", error: LIMITED_MESSAGE }, 429));
      const view = await recordView(store, request.nextUrl.searchParams.get("t") ?? "", now);
      return withDevice(view ? json(view) : json({ code: "NOT_FOUND", error: "없는 주소입니다." }, 404));
    }
    const user = await account.currentUser();
    // 친구 흐름: 로그인 없이(로그인한 친구는 계정으로 이어진다).
    if (FRIEND_ROUTES[action]) {
      return await handleFriend({ body, query: request.nextUrl.searchParams, deviceHash: deviceHash(device), ip, userId: user?.id ?? null, store, json, withDevice, funnel: deps.funnel }, action);
    }
    // 로그인 전 측정(R9 24.1 · 24.3): 로그인 없이 · 인앱 그대로. 로그인한 브라우저는 쓰지 않는다(로그인 뒤에는 guest-claim이 붙인다).
    if (GUEST_ROUTES.includes(action)) {
      if (user) return json({ code: "LOGGED_IN", error: "이미 로그인했어요. 화면을 새로 고쳐 주세요." }, 409);
      return withDevice(await guestAction(action, { store, body, ip, now, json, deviceHash: deviceHash(device) }));
    }
    if (!user) {
      if (action !== "session") return withDevice(json({ code: "LOGIN_REQUIRED", error: "로그인이 만료되었습니다. 다시 로그인해 주세요." }, 401));
      // 로그인 전 화면: 이 브라우저(익명 표시)의 로그인 전 답이 7일 안이면 이어서(없으면 null — 예시 기록부터).
      const draft = guestLive(await store.guestDraft(deviceHash(device)), now);
      return withDevice(json({ account: "guest", guest: draft ? guestView(draft) : null }));
    }
    // 유료 연결부 2: 책 입력 화면이 프로필의 출생 정보로 미리 채운다(무료 가입에서는 비어 있다).
    if (action === "prefill") { const p = await store.profile(user.id); return json({ birthDate: p?.birthDate ?? null, birthTime: p?.birthTime ?? null }); }
    const snapshot = await account.read(user);
    if (!snapshot) return json({ code: "ACCOUNT_UNAVAILABLE", error: "로그인 상태를 확인하지 못했습니다." }, 503);
    let status = accountSession(user, snapshot).status;

    const sessionView = async () => {
      const [profile, self] = await Promise.all([store.profile(user.id), store.selfState(user.id)]);
      const prefill = profile ? null : (await store.contactName(user.id)) ?? snapshot.profile?.displayName ?? user.displayName;
      // 친구 답(공유 카드 숫자): 인터뷰를 한 번이라도 끝낸 뒤에만. 친구 답 원본 · 세션 id · 시각은 보내지 않는다. 하늘 · 은하 값(sky)은 MAIN-02에서 뺐다.
      const board = profile && self.everCompleted ? await store.board(user.id) : null;
      // 싱크로율 · 열림 단계 · 남이 본 나 이름은 결과지와 같은 반영본(R4 답 4). 친구 수는 지금 값.
      const rv = profile && board && self.done ? await reflectNow(store, user.id, profile, self, board, now) : null;
      // 공유 카드 숫자 · 이름: 보고서와 같은 계산(비교용 시도 기준). 링크 미리보기도 같은 함수(landing.ts).
      const card: CardState | null = board && rv ? cardState(compareSelf(self), rv.sessions, seedOf(user.id, profile), board) : null;
      return {
        // returning = 가입 정보(이름 · 이메일)까지 있는 기존 결리포트 회원(v5 회원). 이 서비스 프로필이 없으면 새 가입 3단계 대신 빠진 칸(아이디)만 묻는다(R4 답 2).
        // 가입 1단계에서 동의만 하고 나간 새 회원은 가입 정보가 없어 그대로 3단계다.
        account: status, provider: user.provider, policy: ACCOUNT_POLICY_VERSIONS, returning: !!snapshot.profile && !!snapshot.contact,
        ...(prefill ? { prefillName: [...normalizeName(prefill)].slice(0, 10).join("") } : {}),
        profile: profile ? {
          name: profile.name, handle: profile.handle, mbti: profile.mbti, receiving: profile.receiving, reportCode: profile.reportCode, galaxySeed: profile.galaxySeed,
          share: { line: profile.shareLine, showCount: profile.shareShowCount, test: profile.shareTest ?? null }, handleChangeAllowedAt: handleChangeAllowedAt(profile.handleChangedAt),
        } : null,
        self: {
          attempt: self.attempt, mainCompletedAt: self.mainCompletedAt, everCompleted: self.everCompleted, words: self.words, seed: seedOf(user.id, profile),
          // 끝낸 테스트(비교용 — 표지 줄 · 친구 링크) · 지금 시도에서 끝낸 테스트(이어 하기 · 고정) · 가장 최근에 끝낸 테스트.
          tests: self.done?.tests ?? [], current: testsDone(new Map(self.answers.map(a => [a.questionId, a])), self.words), last: self.done?.last ?? null,
          answers: Object.fromEntries(self.answers.filter(a => selfCurrent(a.questionId, a.version)).map(a => [a.questionId, a.level])),
        },
        card,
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
      if (!existing && body.age14 !== true) return json({ code: "AGE_REQUIRED", error: "만 14세 이상만 쓸 수 있습니다." }, 400);
      if (status === "needs_consent") {
        // 기존 가입 처리(record_account_consent)를 그대로 쓴다. 이미 동의한 회원(member)에게는 다시 묻지 않는다.
        if (!validConsentSubmission(body.consent)) return json({ code: "CONSENT_REQUIRED", error: "이용약관과 개인정보처리방침에 동의해 주세요.", policy: ACCOUNT_POLICY_VERSIONS }, 400);
        if (!await account.consent(user, body.consent.requestId, snapshot.profile ? "reconsent" : "first_login")) return json({ code: "CONSENT_FAILED", error: "동의를 저장하지 못했습니다. 다시 시도해 주세요." }, 503);
        status = "member";
      }
      const saved = await store.saveProfile(user.id, { name, handle, mbti, age14: body.age14 === true });
      if (!saved.ok) {
        if (saved.code === "HANDLE_TAKEN") return json({ code: saved.code, error: HANDLE_MESSAGES.taken }, 409);
        if (saved.code === "HANDLE_COOLDOWN") return json({ code: saved.code, error: HANDLE_MESSAGES.cooldown, until: saved.until }, 409);
        if (saved.code === "AGE_REQUIRED") return json({ code: saved.code, error: "만 14세 이상만 쓸 수 있습니다." }, 400);
        return json({ code: saved.code, error: "저장하지 못했습니다. 다시 시도해 주세요." }, saved.code === "INPUT_INVALID" ? 400 : 503);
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
      if (!await store.setReceiving(user.id, body.on)) return json({ code: "STORAGE_UNAVAILABLE", error: "저장하지 못했습니다. 다시 시도해 주세요." }, 503);
      return json({ ok: true, ...(await sessionView()) });
    }
    // 공유 카드 한마디 · 친구 수 스위치(SPEC 「공유」). 한마디는 친구 랜딩 제목 · 링크 미리보기에 보이므로 같은 거르기를 서버가 한 번 더.
    if (action === "share") {
      const line = typeof body.line === "string" ? normalizeLine(body.line) : body.line === null ? "" : null;
      // test = 지금 공유한 테스트(MEASURE-01 6 — 그냥 /@아이디가 이 테스트로). 없으면 그대로 둔다. 친구가 답하는 테스트(① · ② · ③)만.
      const test = body.test === undefined ? undefined : body.test === 1 || body.test === 2 || body.test === 3 ? body.test : null;
      if (line === null || typeof body.showCount !== "boolean" || test === null) return json({ code: "INPUT_INVALID", error: "입력을 확인해 주세요." }, 400);
      if (charCount(line) > LINE_MAX) return json({ code: "LINE_INVALID", error: `${LINE_MAX}자까지 쓸 수 있어요.` }, 400);
      const problem = line ? lineProblem(line) : null;
      if (problem) return json({ code: "LINE_INVALID", error: problem }, 400);
      if (!await store.saveShare(user.id, line || null, body.showCount, test)) return json({ code: "STORAGE_UNAVAILABLE", error: "저장하지 못했습니다. 다시 시도해 주세요." }, 503);
      return json({ share: { line: line || null, showCount: body.showCount, test: test ?? profile.shareTest ?? null } });
    }
    // 기록 = 결과지(REDESIGN-03): 가장 최근 결과지 하나. 지난 기록 목록 · 호 고르기는 없다(내부 기록). 친구 답 원본은 보내지 않는다(문항별 분포는 3명 이상만).
    //  발행에 실패해 최근 기록이 옛 보고서 꼴이면 지금 값으로 그린 결과지를 그대로 보인다(저장하지 않음).
    if (action === "record") {
      const rv = await reflectNow(store, user.id, profile, self, await store.board(user.id), now);
      if (!rv || !self.done) return json({ sheet: null, tests: {}, done: [], last: null });
      // 테스트마다 그 테스트만 그린 결과지(FREE-01 §13) — 친구 답은 같은 반영본.
      return json(recordSheets({
        seed: seedOf(user.id, profile), name: profile.name, attempt: self.done.attempt, date: now.toISOString(), mbti: profile.mbti, pending: rv.pending,
        self: compareSelf(self), selfWords: self.done.words, sessions: rv.sessions,
      }, self.done, rv.sheet));
    }
    // 기록 링크(R8 23.1 · R9 24.7): 처음 부를 때(기록을 열 때 미리) 한 번 만들고, 그 뒤로는 같은 링크. 결과지가 없으면(85 + 단어 전) 만들지 않는다.
    if (action === "record-link") {
      if (!self.done) return json({ code: "RECORD_EMPTY", error: "내 질문을 다 답하면 결과지가 열려요." }, 409);
      const token = await store.recordLink(user.id, newRecordToken());
      return token && RECORD_TOKEN_RE.test(token) ? json({ path: recordPath(token) }) : json({ code: "STORAGE_UNAVAILABLE", error: "잠시 후 다시 시도해 주세요." }, 503);
    }
    // 로그인 전 답 붙이기(R9 24.3): 로그인 안내에서 로그인한 화면만 부른다(같은 기기의 남의 답이 우연히 붙지 않게). 끝낸 측정이 없는 계정 = 지금 시도,
    //  있는 계정 = 새 시도(다시 하기 규칙). 85 + 단어까지 있으면 결과지 · 스냅샷을 그때 한 장(words와 같음). 붙였으면 「로그인 완료」를 센다(24.4).
    if (action === "guest-claim") {
      const r = await store.guestClaim(user.id, deviceHash(device), GUEST_TTL_SECONDS);
      if (!r) return json({ code: "STORAGE_UNAVAILABLE", error: "잠시 후 다시 시도해 주세요." }, 503);
      if (r.claimed) {
        deps.funnel?.(["m_login_done"], user.id);
        // 붙인 답으로 끝낸 테스트가 있으면 결과지 · 스냅샷을 그때 한 장(words와 같음).
        const [p2, s2] = await Promise.all([store.profile(user.id), store.selfState(user.id)]);
        if (p2 && s2.done) await reflectSheet(store, user.id, p2, s2, await store.board(user.id), now);
      }
      return json({ ok: true, claimed: r.claimed, ...(await sessionView()) });
    }
    if (action === "answer") {
      const q = typeof body.questionId === "string" ? QUESTION_BY_ID.get(body.questionId) : undefined;
      if (!q || body.version !== q.version || !isLevel(body.level)) return json({ code: "ANSWER_INVALID", error: "문항이 바뀌었습니다. 화면을 새로 고쳐 주세요." }, 400);
      // 테스트마다 그 시도에서 끝내면(답 + 단어) 고정(MEASURE-01). 문항 버전이 바뀌어 지금 버전 답이 없는 문항은 다시 받는다(감사 F3). ④는 언제든 다시.
      if (selfAnswerLocked(q, self.answers, self.words)) return json({ code: "SELF_DONE", error: "이미 질문을 다 답했습니다." }, 409);
      return await store.saveSelfAnswer(user.id, self.attempt, q.id, q.version, body.level) ? json({ ok: true }) : json({ code: "STORAGE_UNAVAILABLE", error: "저장하지 못했습니다. 다시 눌러 주세요." }, 503);
    }
    if (action === "complete" || action === "words") {
      const test = body.test, answers = new Map(self.answers.map(a => [a.questionId, a]));
      if (!isTestId(test)) return json({ code: "INPUT_INVALID", error: "입력을 확인해 주세요." }, 400);
      if (!selfTestAnswered(answers, test)) return json({ code: "SELF_INCOMPLETE", error: "아직 답하지 않은 질문이 있습니다." }, 409);
      if (action === "complete") {
        // 테스트 하나 끝내기(MEASURE-01): 처음 끝낸 테스트면 그 시도의 「처음 끝낸 때」를 남긴다(예전 85 완료 칸 — 로그인 · 공유).
        if (!self.mainCompletedAt && !await store.completeMain(user.id, self.attempt)) return json({ code: "STORAGE_UNAVAILABLE", error: "저장하지 못했습니다. 다시 시도해 주세요." }, 503);
        // ④(단어 없음)는 끝내기가 곧 테스트 끝 — 결과지 · 스냅샷을 그때 한 장.
        if (test === 4) { const fresh = await store.selfState(user.id); if (fresh.done) await reflectSheet(store, user.id, profile, fresh, await store.board(user.id), now); }
        return json({ ok: true, ...(await sessionView()) });
      }
      const words = Array.isArray(body.words) ? body.words : [];
      if (!validWords(words as number[], test)) return json({ code: "WORDS_INVALID", error: "3개를 골라 주세요." }, 400);
      if (!self.mainCompletedAt) return json({ code: "SELF_INCOMPLETE", error: "아직 답하지 않은 질문이 있습니다." }, 409);
      if (!await store.saveWords(user.id, self.attempt, withTestWords(self.words, test, words as number[]))) return json({ code: "STORAGE_UNAVAILABLE", error: "저장하지 못했습니다. 다시 시도해 주세요." }, 503);
      // 측정 스냅샷(유료 연결부 1): 테스트를 끝낸 순간(답 + 단어) 내부 기록과 함께 한 장. 그 뒤는 반영할 때마다.
      const fresh = await store.selfState(user.id);
      await reflectSheet(store, user.id, profile, fresh, await store.board(user.id), now);
      return json({ ok: true, ...(await sessionView()) });
    }
    // retake: 다시 하기 — 새 시도(이전 답은 보관). 은하 모양은 그대로(시드는 사람 고정).
    if (!self.mainCompletedAt) return json({ ok: true, ...(await sessionView()) });
    if (await store.newAttempt(user.id) === null) return json({ code: "STORAGE_UNAVAILABLE", error: "잠시 후 다시 시도해 주세요." }, 503);
    return json({ ok: true, ...(await sessionView()) });
  } catch {
    return json({ code: "REQUEST_FAILED", error: "요청을 완료하지 못했습니다. 다시 시도해 주세요." }, 503);
  }
}
