/**
 * 「남이 본 나」 v2 친구 흐름 서버(SPEC 「친구 흐름」): 로그인 없이 링크 하나로 17문항씩. 브라우저는 기기 쿠키로 기억하고, 로그인한 친구는 기기를 바꿔도 이어진다.
 * 친구에게 보내는 것: 주인 이름 · 문항 문장 · 내 은하 · 일치율 하나(5단위) · 남은 개수 · 주인 하늘의 다른 은하 모양(익명 · 시각 없음). 주인이 무엇을 골랐는지는 보내지 않는다.
 * 남용 방지는 남에게 피해 가는 것만: 폭주(기기 · IP · 주인별 횟수)와 사람이 불가능한 속도(무효 세션). 부풀리기는 막지 않는다.
 * 감사 01(2026-11-30) 반영: 서버가 낸 문항만 받기 · 일치율은 실제 답 12개부터 · 다시 하기 하루 3번 · 무효는 답 저장 때 · 하늘 한 줄은 3문항부터 방향만.
 */
import { createHmac } from "node:crypto";
import type { NextResponse } from "next/server";
import { FACET_BY_ID, MAIN_FACETS, QUESTION_BY_ID, type FacetId } from "../../data/mirror/questions";
import { josa } from "../brief/labels";
import { hash32, seededShuffle } from "./hash";
import { pickDiverseSeed } from "./galaxy";
import { mergeGroups } from "./render/layout";
import {
  answerCounts, canAskMore, FRIEND_STAGES, personFacets, selfScores, friendStage, openState, overallAgreement, personAgreement, pickRound, remainingToFull, ROUND_SIZE, SELF_MAIN_COUNT, validWords,
  type Answer, type Closeness, type FriendSession, type Level, type SelfAnswers,
} from "./measure";
import { friendSentence } from "./text";

export type FriendRow = { id: string; closeness: Closeness; galaxySeed: number; words: number[] | null; endedAt: string | null; round: string[] | null; answers: (Answer & { at: number })[] };
/** rounds = 끝낸 회차 수(끝낼 때 저장, 다시 하기면 0) — 결과지 반영본은 끝낸 회차의 답만 쓴다. */
export type BoardSession = FriendSession & { galaxySeed: number; words: number[] | null; endedAt: string | null; asked: number; rounds?: number };
export type OwnerRow = { userId: string; name: string; handle: string; receiving: boolean; galaxySeed: number };
export type FriendStore = {
  ownerByHandle(handle: string): Promise<OwnerRow | null>;
  deviceOwnedBy(deviceHash: string, userId: string): Promise<boolean>;
  friendSession(ownerId: string, deviceHash: string, linkedUserId: string | null): Promise<FriendRow | null>;
  createFriendSession(ownerId: string, closeness: Closeness, deviceHash: string, linkedUserId: string | null, galaxySeed: number): Promise<string | null>;
  /** 서버가 낸 한 번(17문항)의 문항 id를 세션에 남긴다. 친구 답은 이 문항과 이미 받은 문항만 받는다. */
  setRound(sessionId: string, questionIds: string[]): Promise<boolean>;
  /** 저장한 시각(ms)을 돌려준다. 실패면 null. */
  saveFriendAnswer(sessionId: string, questionId: string, version: number, level: Level | null): Promise<number | null>;
  /** 그 세션의 실제 답(잘 모르겠어요 제외) 중 가장 최근 n개의 시각(ms). 저장한 뒤 다시 읽어 동시에 보낸 답도 잡는다. */
  recentAnswerTimes(sessionId: string, n: number): Promise<number[]>;
  finishFriendSession(sessionId: string, words: number[], rounds: number): Promise<boolean>;
  /** 다시 하기: 답 · 단어 · 끝낸 시각만 지운다. 무효 표시는 남는다. */
  resetFriendSession(sessionId: string, closeness: Closeness): Promise<boolean>;
  voidSession(sessionId: string): Promise<void>;
  /** 주인에게 온 세션(무효 세션 제외 · 주인 기기 표시 포함), 도착 순. */
  board(ownerId: string): Promise<BoardSession[]>;
  /** 비교용 주인 답(마지막으로 끝낸 시도). */
  ownerSelf(ownerId: string): Promise<SelfAnswers>;
  /** 그 창에서 몇 번째인지. 저장소 오류면 제한을 넘은 것으로 본다(감사 R5). */
  rateHit(key: string, windowSeconds: number): Promise<number>;
};
export type FriendCtx = {
  body: Record<string, unknown>; query: URLSearchParams; deviceHash: string; ip: string | null; userId: string | null;
  store: FriendStore; json: (body: object, status?: number) => NextResponse; withDevice: (r: NextResponse) => NextResponse;
};
export const FRIEND_ROUTES: Readonly<Record<string, "GET" | "POST">> = {
  friend: "GET", "friend-start": "POST", "friend-round": "POST", "friend-answer": "POST", "friend-finish": "POST", "friend-reset": "POST",
};
/** 폭주 제한(기기 · IP, 창 1시간). start = 새 세션 · 다시 하기, view = 랜딩 열기. 사람이 친구 여럿에게 답하는 정도는 넉넉히 통과한다. */
export const RATE = { start: { dev: 30, ip: 400 }, answer: { dev: 600, ip: 6000 }, view: { dev: 300, ip: 3000 } } as const;
/** 새 세션 상한(감사 B2, 시험 서버에서 조정): 같은 IP → 같은 주인 1시간 10개 · 주인 한 명에게 1시간 60개. 한 기기는 한 주인에게 세션 1개(유일 색인). */
export const NEW_SESSION_LIMIT = { ipOwner: 10, owner: 60 } as const;
/** 친구 다시 하기: 세션당 하루 3번(감사 B1). */
export const RESET_PER_DAY = 3;
/** 친구에게 일치율을 보내는 최소 실제 답 수(잘 모르겠어요 제외, 감사 B1). */
export const AGREEMENT_MIN_ANSWERS = 12;
/** 친구 화면의 일치율은 5단위(68 → 70). 주인 화면(하늘 · 기록 · 보고서)은 정확한 값. */
export const FRIEND_AGREEMENT_STEP = 5;
/** 하늘 친구 은하 한 줄: 그 친구가 그 면에 이만큼 답했을 때만, 점수 없이 방향만(감사 F1 · 3명 원칙). */
export const LINE_MIN_ANSWERS = 3;
/** 사람이 불가능한 속도: 실제 답 17개가 이 시간 안에 몰리면 무효(계산 · 하늘에서 뺀다). */
export const TOO_FAST_ROUND_MS = 8_000;
export const LIMITED_MESSAGE = "잠시 뒤에 다시 해 주세요.";

const isClose = (v: unknown): v is Closeness => v === 1 || v === 2 || v === 3;
const isLevelOrSkip = (v: unknown): v is Level | null => v === null || v === 0 || v === 1 || v === 2 || v === 3;
/** 서버 비밀값에서 용도 이름으로 파생한 HMAC(감사 R1 — IP · 기기 값을 되돌릴 수 없게). 새 env 없이 REPORT_ADMIN_SECRET(없으면 service_role 키)에서 만든다. */
export function keyedHex(label: string, value: string, env: Readonly<Record<string, string | undefined>> = process.env): string {
  const secret = env.REPORT_ADMIN_SECRET || env.SUPABASE_SERVICE_ROLE_KEY || "gyeol-mirror-local";
  const key = createHmac("sha256", secret).update(`gyeol-mirror-${label}-v1`).digest();
  return createHmac("sha256", key).update(value).digest("hex").slice(0, 32);
}
export const rateKey = (kind: string, who: "dev" | "ip" | "io" | "own" | "ses", value: string) => `${kind}:${who}:${keyedHex("rate", `${kind}:${who}:${value}`)}`;
/** 실제 답(잘 모르겠어요 제외)의 시각 중 17개가 한 창(8초) 안에 몰렸나. */
export function tooFast(times: readonly number[]): boolean {
  const t = [...times].sort((a, b) => a - b);
  for (let i = 0; i + ROUND_SIZE - 1 < t.length; i++) if (t[i + ROUND_SIZE - 1] - t[i] < TOO_FAST_ROUND_MS) return true;
  return false;
}
const hasReal = (s: FriendSession) => s.answers.some(a => a.level !== null);

async function limited(ctx: FriendCtx, kind: keyof typeof RATE): Promise<boolean> {
  if (await ctx.store.rateHit(rateKey(kind, "dev", ctx.deviceHash), 3600) > RATE[kind].dev) return true;
  return !!ctx.ip && await ctx.store.rateHit(rateKey(kind, "ip", ctx.ip), 3600) > RATE[kind].ip;
}
/** 새 세션 상한: 같은 IP → 같은 주인, 그다음 주인 한 명 전체(앞에서 막히면 뒤 칸은 세지 않는다). */
async function newSessionCapped(ctx: FriendCtx, ownerId: string): Promise<boolean> {
  if (ctx.ip && await ctx.store.rateHit(rateKey("new", "io", `${ctx.ip}|${ownerId}`), 3600) > NEW_SESSION_LIMIT.ipOwner) return true;
  return await ctx.store.rateHit(rateKey("new", "own", ownerId), 3600) > NEW_SESSION_LIMIT.owner;
}

/** 친구에게 보일 문항: 문장은 주인 이름으로 채운다. */
const questionView = (owner: OwnerRow, id: string) => { const q = QUESTION_BY_ID.get(id)!; return { id: q.id, version: q.version, ...friendSentence(q, owner.name)! }; };
/** 새 한 번(17문항)을 뽑아 세션에 남긴다. */
async function issueRound(ctx: FriendCtx, owner: OwnerRow, sessionId: string, asked: ReadonlySet<string>, sessions: readonly FriendSession[]) {
  const ids = pickRound({ asked, counts: answerCounts(sessions), seed: sessionId }).map(q => q.id);
  return (await ctx.store.setRound(sessionId, ids)) ? ids.map(id => questionView(owner, id)) : null;
}
/** 주인 하늘의 다른 은하(익명 · 시각 없음): 도착 순 시드와 단계만. 실제 답이 하나도 없는 세션은 뺀다(감사 R8). */
const skyOf = (board: readonly BoardSession[], except: string | null) =>
  board.filter(s => !s.ownerDevice && s.id !== except && hasReal(s)).map(s => ({ seed: s.galaxySeed, stage: friendStage(s.asked) }));
/** 친구 화면의 일치율: 실제 답 12개 이상일 때만, 5단위. */
export function friendAgreement(self: SelfAnswers, session: FriendSession): number | null {
  const a = personAgreement(self, session);
  return a && a.n >= AGREEMENT_MIN_ANSWERS ? Math.round(a.rate / FRIEND_AGREEMENT_STEP) * FRIEND_AGREEMENT_STEP : null;
}

export async function handleFriend(ctx: FriendCtx, action: string): Promise<NextResponse> {
  const { store, json } = ctx;
  const busy = () => json({ code: "RATE_LIMITED", error: LIMITED_MESSAGE }, 429);
  if (action === "friend" && await limited(ctx, "view")) return busy();
  const handle = typeof ctx.body.handle === "string" ? ctx.body.handle : ctx.query.get("handle") ?? "";
  const owner = /^[a-z0-9._]{3,20}$/.test(handle) ? await store.ownerByHandle(handle) : null;
  if (!owner) return json({ code: "NOT_FOUND", error: "없는 주소예요." }, 404);
  const ownerDevice = (ctx.userId !== null && ctx.userId === owner.userId) || await store.deviceOwnedBy(ctx.deviceHash, owner.userId);
  // 감사 R6: 답 하나 저장은 주인에게 온 세션 전체(board)를 읽지 않는다 — 이 기기의 세션 하나만 읽고 쓴다.
  if (action === "friend-answer") return answerOne(ctx, owner, ownerDevice);
  const [board, row] = await Promise.all([store.board(owner.userId), store.friendSession(owner.userId, ctx.deviceHash, ctx.userId)]);
  const counted = board.filter(s => !s.ownerDevice);
  const remaining = remainingToFull(counted), full = openState(counted).full;
  const base = { name: owner.name, ownerDevice, receiving: owner.receiving, remaining, full };
  const mine = (r: FriendRow | null) => r ? {
    closeness: r.closeness, galaxySeed: r.galaxySeed, asked: r.answers.length, stage: friendStage(r.answers.length), words: r.words, ended: !!r.endedAt,
    canMore: canAskMore(new Set(r.answers.map(a => a.questionId))),
  } : null;

  if (action === "friend") return ctx.withDevice(json({ ...base, session: mine(row), sky: { owner: owner.galaxySeed, others: skyOf(board, row?.id ?? null) } }));
  // 주인 기기 · 답 받기 꺼짐: 답을 받지 않는다(화면은 「내 페이지예요」 · 「지금은 답을 받지 않고 있어요」).
  if (ownerDevice) return json({ code: "OWNER_DEVICE", ...base }, 409);
  if (!owner.receiving) return json({ code: "NOT_RECEIVING", ...base }, 409);

  if (action === "friend-start") {
    if (!isClose(ctx.body.closeness)) return json({ code: "INPUT_INVALID", error: "다시 골라 주세요." }, 400);
    // 한 기기는 한 주인에게 세션 하나: 이미 있으면 그 세션(새로 하려면 다시 하기).
    if (row) return json({ ...base, session: mine(row) });
    if (await limited(ctx, "start") || await newSessionCapped(ctx, owner.userId)) return busy();
    // 은하 모양은 이 하늘에 이미 있는 은하들과 가장 다른 쪽으로 뽑아 저장한다(다시 그려도 같다).
    const seed = pickDiverseSeed(`${owner.userId}:${ctx.deviceHash}`, [owner.galaxySeed, ...board.map(s => s.galaxySeed)], [owner.galaxySeed, ...board.slice(-2).map(s => s.galaxySeed)]);
    const id = await store.createFriendSession(owner.userId, ctx.body.closeness, ctx.deviceHash, ctx.userId, seed);
    const round = id ? await issueRound(ctx, owner, id, new Set(), counted) : null;
    if (!id || !round) return json({ code: "STORAGE_UNAVAILABLE", error: "잠시 후 다시 시도해 주세요." }, 503);
    const fresh = await store.friendSession(owner.userId, ctx.deviceHash, ctx.userId);
    return ctx.withDevice(json({ ...base, session: mine(fresh), round }));
  }
  if (!row) return json({ code: "NO_SESSION", error: "처음부터 다시 시작해 주세요." }, 409);
  const asked = new Set(row.answers.map(a => a.questionId));

  if (action === "friend-round") {
    if (!canAskMore(asked)) return json({ code: "ROUND_DONE", ...base, session: mine(row), round: [] });
    // 이어서 하기: 낸 한 번에 아직 답하지 않은 문항이 있으면 그것부터(새로 고쳐도 같은 문항).
    const pending = (row.round ?? []).filter(id => !asked.has(id) && QUESTION_BY_ID.has(id));
    if (pending.length) return json({ ...base, session: mine(row), round: pending.map(id => questionView(owner, id)) });
    const round = await issueRound(ctx, owner, row.id, asked, counted);
    return round ? json({ ...base, session: mine(row), round }) : json({ code: "STORAGE_UNAVAILABLE", error: "잠시 후 다시 시도해 주세요." }, 503);
  }
  if (action === "friend-finish") {
    const words = ctx.body.words;
    if (!Array.isArray(words) || !validWords(words as number[])) return json({ code: "WORDS_INVALID", error: "3개를 골라 주세요." }, 400);
    if (!row.answers.length) return json({ code: "NO_ANSWERS", error: "먼저 답해 주세요." }, 409);
    if (tooFast(row.answers.filter(a => a.level !== null).map(a => a.at))) await store.voidSession(row.id);
    if (!await store.finishFriendSession(row.id, words as number[], Math.ceil(row.answers.length / ROUND_SIZE))) return json({ code: "STORAGE_UNAVAILABLE", error: "저장하지 못했어요. 다시 시도해 주세요." }, 503);
    const self = await store.ownerSelf(owner.userId);
    const session: FriendSession = { id: row.id, closeness: row.closeness, answers: row.answers };
    const after = [...counted.filter(s => s.id !== row.id), session];
    return json({
      ...base, remaining: remainingToFull(after), full: openState(after).full, session: { ...mine(row)!, words, ended: true },
      agreement: friendAgreement(self, session), sky: { owner: owner.galaxySeed, others: skyOf(board, row.id) },
    });
  }
  // friend-reset: 다시 하기 — 이 브라우저의 이전 답 · 단어를 지우고 같은 은하(시드)로 처음부터. 친밀도도 다시 고른다. 시작 폭주 제한 + 세션당 하루 3번.
  if (!isClose(ctx.body.closeness)) return json({ code: "INPUT_INVALID", error: "다시 골라 주세요." }, 400);
  if (await limited(ctx, "start") || await store.rateHit(rateKey("reset", "ses", row.id), 86_400) > RESET_PER_DAY) return busy();
  if (!await store.resetFriendSession(row.id, ctx.body.closeness)) return json({ code: "STORAGE_UNAVAILABLE", error: "잠시 후 다시 시도해 주세요." }, 503);
  const round = await issueRound(ctx, owner, row.id, new Set(), counted.filter(s => s.id !== row.id));
  const fresh = await store.friendSession(owner.userId, ctx.deviceHash, ctx.userId);
  return round ? json({ ...base, session: mine(fresh), round }) : json({ code: "STORAGE_UNAVAILABLE", error: "잠시 후 다시 시도해 주세요." }, 503);
}

/**
 * 답 하나 저장(friend-answer). 읽는 것: 주인 행(이미 읽음) · 이 기기의 세션 하나 · 제한 칸 · 저장 뒤 이 세션의 최근 답 시각 17개. 주인 하늘 전체는 읽지 않는다(감사 R6).
 * 응답은 { ok } 하나 — 남은 개수 · 하늘은 한 번(17문항)이 끝날 때 화면이 「friend」로 새로 받는다.
 */
async function answerOne(ctx: FriendCtx, owner: OwnerRow, ownerDevice: boolean): Promise<NextResponse> {
  const { store, json } = ctx;
  if (ownerDevice) return json({ code: "OWNER_DEVICE", error: "내 페이지라 답할 수 없어요." }, 409);
  if (!owner.receiving) return json({ code: "NOT_RECEIVING", error: "지금은 답을 받지 않고 있어요." }, 409);
  const q = typeof ctx.body.questionId === "string" ? QUESTION_BY_ID.get(ctx.body.questionId) : undefined;
  if (!q || !q.friend || ctx.body.version !== q.version || !isLevelOrSkip(ctx.body.level)) return json({ code: "ANSWER_INVALID", error: "문항이 바뀌었어요. 화면을 새로 고쳐 주세요." }, 400);
  const row = await store.friendSession(owner.userId, ctx.deviceHash, ctx.userId);
  if (!row) return json({ code: "NO_SESSION", error: "처음부터 다시 시작해 주세요." }, 409);
  const asked = new Set(row.answers.map(a => a.questionId));
  // 서버가 낸 한 번의 문항 · 이미 받은 문항(← 고치기)만. 한 사람 85개까지.
  if (!asked.has(q.id) && !(row.round ?? []).includes(q.id)) return json({ code: "ANSWER_INVALID", error: "문항이 바뀌었어요. 화면을 새로 고쳐 주세요." }, 400);
  if (!asked.has(q.id) && asked.size >= SELF_MAIN_COUNT) return json({ code: "ROUND_DONE", error: "85개를 다 답했어요." }, 409);
  if (await limited(ctx, "answer")) return json({ code: "RATE_LIMITED", error: LIMITED_MESSAGE }, 429);
  const at = await store.saveFriendAnswer(row.id, q.id, q.version, ctx.body.level);
  if (at === null) return json({ code: "STORAGE_UNAVAILABLE", error: "저장하지 못했어요. 다시 눌러 주세요." }, 503);
  // 무효는 답을 저장할 때 판정한다(끝내기를 안 불러도). 동시에 보낸 답도 잡히게 저장한 뒤 최근 17개 시각을 다시 읽는다. 화면은 그대로 이어진다.
  if (ctx.body.level !== null && tooFast(await store.recentAnswerTimes(row.id, ROUND_SIZE))) await store.voidSession(row.id);
  return json({ ok: true });
}

/** 주인 쪽 전체 일치율(하늘 · 기록 · 카드에서 쓴다): 주인 기기 · 무효 제외. */
export const ownerAgreement = (self: SelfAnswers, board: readonly BoardSession[]): number | null => overallAgreement(self, board);
/** 하늘 아래 안내 한 줄(REDESIGN-01 5.4): 「많이 받을수록 더 정확해져요」는 친구 답 17개 전까지만(그 뒤에는 없음). 답 받기를 껐으면 그 상태 한 줄. */
export function skyGuide(receiving: boolean, answers: number): string | null {
  if (!receiving) return "지금은 답을 받지 않고 있어요.";
  return answers < ROUND_SIZE ? "많이 받을수록 더 정확해져요" : null;
}

/**
 * 친구 은하를 눌렀을 때 한 줄: 그 친구가 3문항 이상 답한 면 중 가장 다르게 본 면(20점 미만이면 없음), 점수 없이 방향만.
 * 「사교를 나보다 높게 봤어요」(감사 F1 — 한 문항 답이 그대로 드러나지 않게).
 */
export function diffLine(self: SelfAnswers, session: FriendSession): string | null {
  const mine = selfScores(self), theirs = personFacets(session);
  let best: { facet: FacetId; delta: number } | null = null;
  for (const f of MAIN_FACETS) {
    const m = mine[f], o = theirs.get(f);
    if (m == null || !o || o.n < LINE_MIN_ANSWERS) continue;
    const delta = Math.round(o.score - m);
    if (!best || Math.abs(delta) > Math.abs(best.delta)) best = { facet: f, delta };
  }
  if (!best || Math.abs(best.delta) < 20) return null;
  return `${josa(FACET_BY_ID.get(best.facet)!.name, "을를")} 나보다 ${best.delta > 0 ? "높게" : "낮게"} 봤어요`;
}

export type SkyFriend = {
  key: string; seed: number; stage: number; stageName: string; agree: number | null; line: string | null; arrived: boolean; /** 무리(0~2, 하늘 배치용 — 3명 미만 친밀도 묶음은 합친 값). */ group: number;
  /** 답한 개수(하늘 크기 등급의 순위 — REDESIGN-01 7.1). 단계(17개마다)보다 조금 더 자세할 뿐 이름 · 시각은 없다. */ answered: number;
};
/**
 * 주인의 하늘(SPEC 「하늘」 · REDESIGN-01 1.7): 친구 은하는 도착 순서대로, 무리(group)로 모여 놓인다(render/layout.ts). 이름 · 시각은 보내지 않는다.
 * group은 친밀도 묶음 번호지만 3명 미만인 묶음은 가장 가까운 무리에 합친 값이라(mergeGroups), 한 사람의 친밀도가 드러나지 않는다(3명 원칙).
 * arrived = 마지막으로 하늘을 본 뒤에 끝낸 은하(다음에 열 때 날아와 앉는다). key는 세션 id를 그대로 보내지 않는 해시. 실제 답이 없는 세션은 뺀다.
 */
export function skyView(self: SelfAnswers, board: readonly BoardSession[], seenAt: string | null, receiving: boolean, salt = 0) {
  const counted = board.filter(s => !s.ownerDevice);
  // 무리 번호는 주인마다 섞어 보낸다(번호만 보고 어느 친밀도인지 알 수 없게).
  const real = counted.filter(hasReal), perm = seededShuffle([0, 1, 2], `sky-group:${salt}`), groups = mergeGroups(real.map(s => s.closeness)).map(g => perm[g]);
  const friends: SkyFriend[] = real.map((s, i) => {
    // 친구 은하별 일치: 그 친구의 실제 답이 12개 이상일 때만(친구 화면 규칙과 같은 시점, 주인 화면은 정확한 값 — 덕짱 3 답).
    const a = personAgreement(self, s), stage = Math.max(1, friendStage(s.asked));
    return {
      key: hash32(`sky:${s.id}`).toString(36), seed: s.galaxySeed, stage, stageName: FRIEND_STAGES[stage], agree: a && a.n >= AGREEMENT_MIN_ANSWERS ? Math.round(a.rate) : null,
      line: diffLine(self, s), arrived: !!seenAt && !!s.endedAt && Date.parse(s.endedAt) > Date.parse(seenAt), group: groups[i], answered: s.asked,
    };
  });
  const st = openState(counted);
  // 전체 일치: 친구 답 17개부터(공유 카드 · 보고서와 같은 시점).
  const agreement = st.words ? overallAgreement(self, counted) : null;
  return { friends, answers: st.answers, remaining: st.remaining, full: st.full, agreement: agreement === null ? null : Math.round(agreement), guide: skyGuide(receiving, st.answers) };
}
export type SkyView = ReturnType<typeof skyView>;
