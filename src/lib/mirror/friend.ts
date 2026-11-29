/**
 * 「남이 본 나」 v2 친구 흐름 서버(SPEC 「친구 흐름」): 로그인 없이 링크 하나로 17문항씩. 브라우저는 기기 쿠키로 기억하고, 로그인한 친구는 기기를 바꿔도 이어진다.
 * 친구에게 보내는 것: 주인 이름 · 문항 문장 · 내 은하 · 일치율 하나 · 남은 개수 · 주인 하늘의 다른 은하 모양(익명 · 시각 없음). 주인이 무엇을 골랐는지는 보내지 않는다.
 * 남용 방지는 남에게 피해 가는 것만: 폭주(기기 · IP 횟수)와 사람이 불가능한 속도(무효 세션). 부풀리기는 막지 않는다.
 */
import type { NextResponse } from "next/server";
import { FACET_BY_ID, MAIN_FACETS, QUESTION_BY_ID, type FacetId } from "../../data/mirror/questions";
import { josa } from "../brief/labels";
import { hash32 } from "./hash";
import { pickDiverseSeed } from "./galaxy";
import {
  answerCounts, canAskMore, FRIEND_STAGES, personFacets, selfScores, friendStage, openState, overallAgreement, personAgreement, pickRound, remainingToFull, ROUND_SIZE, SELF_MAIN_COUNT, validWords,
  type Answer, type Closeness, type FriendSession, type Level, type SelfAnswers,
} from "./measure";
import { friendSentence } from "./text";

export type FriendRow = { id: string; closeness: Closeness; galaxySeed: number; words: number[] | null; endedAt: string | null; answers: (Answer & { at: number })[] };
export type BoardSession = FriendSession & { galaxySeed: number; words: number[] | null; endedAt: string | null; asked: number };
export type OwnerRow = { userId: string; name: string; handle: string; receiving: boolean; galaxySeed: number };
export type FriendStore = {
  ownerByHandle(handle: string): Promise<OwnerRow | null>;
  deviceOwnedBy(deviceHash: string, userId: string): Promise<boolean>;
  friendSession(ownerId: string, deviceHash: string, linkedUserId: string | null): Promise<FriendRow | null>;
  createFriendSession(ownerId: string, closeness: Closeness, deviceHash: string, linkedUserId: string | null, galaxySeed: number): Promise<string | null>;
  saveFriendAnswer(sessionId: string, questionId: string, version: number, level: Level | null): Promise<boolean>;
  finishFriendSession(sessionId: string, words: number[], rounds: number): Promise<boolean>;
  resetFriendSession(sessionId: string, closeness: Closeness): Promise<boolean>;
  voidSession(sessionId: string): Promise<void>;
  /** 주인에게 온 세션(무효 세션 제외 · 주인 기기 표시 포함), 도착 순. */
  board(ownerId: string): Promise<BoardSession[]>;
  ownerSelf(ownerId: string): Promise<SelfAnswers>;
  rateHit(key: string, windowSeconds: number): Promise<number>;
};
export type FriendCtx = {
  body: Record<string, unknown>; query: URLSearchParams; deviceHash: string; ip: string | null; userId: string | null;
  store: FriendStore; json: (body: object, status?: number) => NextResponse; withDevice: (r: NextResponse) => NextResponse;
};
export const FRIEND_ROUTES: Readonly<Record<string, "GET" | "POST">> = {
  friend: "GET", "friend-start": "POST", "friend-round": "POST", "friend-answer": "POST", "friend-finish": "POST", "friend-reset": "POST",
};
/** 폭주 제한(기기 · IP, 창 1시간). 사람이 친구 여럿에게 답하는 정도는 넉넉히 통과한다. */
export const RATE = { start: { dev: 30, ip: 400 }, answer: { dev: 600, ip: 6000 } } as const;
/** 사람이 불가능한 속도: 한 번(17문항)을 이 시간 안에 끝내면 무효(계산에서 뺀다). */
export const TOO_FAST_ROUND_MS = 8_000;

const isClose = (v: unknown): v is Closeness => v === 1 || v === 2 || v === 3;
const isLevelOrSkip = (v: unknown): v is Level | null => v === null || v === 0 || v === 1 || v === 2 || v === 3;
export const rateKey = (kind: string, who: "dev" | "ip", value: string) => `${kind}:${who}:${hash32(value).toString(16).padStart(8, "0").repeat(4)}`;

async function limited(ctx: FriendCtx, kind: keyof typeof RATE): Promise<boolean> {
  const n = await ctx.store.rateHit(rateKey(kind, "dev", ctx.deviceHash), 3600);
  if (n > RATE[kind].dev) return true;
  if (ctx.ip && await ctx.store.rateHit(rateKey(kind, "ip", ctx.ip), 3600) > RATE[kind].ip) return true;
  return false;
}

/** 친구에게 보일 한 번(17문항): 문장은 주인 이름으로 채우고, 순서는 그대로. */
function roundView(owner: OwnerRow, asked: ReadonlySet<string>, sessions: readonly FriendSession[], seed: string) {
  return pickRound({ asked, counts: answerCounts(sessions), seed }).map(q => ({ id: q.id, version: q.version, ...friendSentence(q, owner.name)! }));
}
/** 주인 하늘의 다른 은하(익명 · 시각 없음): 도착 순 시드와 단계만. */
const skyOf = (board: readonly BoardSession[], except: string | null) =>
  board.filter(s => !s.ownerDevice && s.id !== except && s.asked > 0).map(s => ({ seed: s.galaxySeed, stage: friendStage(s.asked) }));

export async function handleFriend(ctx: FriendCtx, action: string): Promise<NextResponse> {
  const { store, json } = ctx;
  const handle = typeof ctx.body.handle === "string" ? ctx.body.handle : ctx.query.get("handle") ?? "";
  const owner = /^[a-z0-9._]{3,20}$/.test(handle) ? await store.ownerByHandle(handle) : null;
  if (!owner) return json({ code: "NOT_FOUND", error: "없는 주소예요." }, 404);
  const ownerDevice = (ctx.userId !== null && ctx.userId === owner.userId) || await store.deviceOwnedBy(ctx.deviceHash, owner.userId);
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
    if (row) return json({ ...base, session: mine(row) });
    if (await limited(ctx, "start")) return json({ code: "RATE_LIMITED", error: "잠시 후 다시 해 주세요." }, 429);
    // 은하 모양은 이 하늘에 이미 있는 은하들과 가장 다른 쪽으로 뽑아 저장한다(다시 그려도 같다).
    const seed = pickDiverseSeed(`${owner.userId}:${ctx.deviceHash}`, [owner.galaxySeed, ...board.map(s => s.galaxySeed)], [owner.galaxySeed, ...board.slice(-2).map(s => s.galaxySeed)]);
    const id = await store.createFriendSession(owner.userId, ctx.body.closeness, ctx.deviceHash, ctx.userId, seed);
    if (!id) return json({ code: "STORAGE_UNAVAILABLE", error: "잠시 후 다시 시도해 주세요." }, 503);
    const fresh = await store.friendSession(owner.userId, ctx.deviceHash, ctx.userId);
    return ctx.withDevice(json({ ...base, session: mine(fresh), round: roundView(owner, new Set(), counted, id) }));
  }
  if (!row) return json({ code: "NO_SESSION", error: "처음부터 다시 시작해 주세요." }, 409);
  const asked = new Set(row.answers.map(a => a.questionId));

  if (action === "friend-round") {
    if (!canAskMore(asked)) return json({ code: "ROUND_DONE", ...base, session: mine(row), round: [] });
    return json({ ...base, session: mine(row), round: roundView(owner, asked, counted, row.id) });
  }
  if (action === "friend-answer") {
    const q = typeof ctx.body.questionId === "string" ? QUESTION_BY_ID.get(ctx.body.questionId) : undefined;
    if (!q || !q.friend || ctx.body.version !== q.version || !isLevelOrSkip(ctx.body.level)) return json({ code: "ANSWER_INVALID", error: "문항이 바뀌었어요. 화면을 새로 고쳐 주세요." }, 400);
    // 이미 받은 문항을 고치는 건(← 뒤로) 괜찮고, 새 문항은 한 사람 85개까지.
    if (!asked.has(q.id) && asked.size >= SELF_MAIN_COUNT) return json({ code: "ROUND_DONE", error: "85개를 다 답했어요." }, 409);
    if (await limited(ctx, "answer")) return json({ code: "RATE_LIMITED", error: "잠시 후 다시 해 주세요." }, 429);
    return await store.saveFriendAnswer(row.id, q.id, q.version, ctx.body.level) ? json({ ok: true }) : json({ code: "STORAGE_UNAVAILABLE", error: "저장하지 못했어요. 다시 눌러 주세요." }, 503);
  }
  if (action === "friend-finish") {
    const words = ctx.body.words;
    if (!Array.isArray(words) || !validWords(words as number[])) return json({ code: "WORDS_INVALID", error: "3개를 골라 주세요." }, 400);
    if (!row.answers.length) return json({ code: "NO_ANSWERS", error: "먼저 답해 주세요." }, 409);
    // 사람이 불가능한 속도로 한 번을 끝낸 세션은 무효(계산 · 하늘에서 뺀다). 화면은 그대로 끝난다.
    const times = row.answers.map(a => a.at).sort((a, b) => a - b);
    for (let i = 0; i + ROUND_SIZE - 1 < times.length; i += ROUND_SIZE) if (times[i + ROUND_SIZE - 1] - times[i] < TOO_FAST_ROUND_MS) { await store.voidSession(row.id); break; }
    if (!await store.finishFriendSession(row.id, words as number[], Math.ceil(row.answers.length / ROUND_SIZE))) return json({ code: "STORAGE_UNAVAILABLE", error: "저장하지 못했어요. 다시 시도해 주세요." }, 503);
    const self = await store.ownerSelf(owner.userId);
    const session: FriendSession = { id: row.id, closeness: row.closeness, answers: row.answers };
    const agree = personAgreement(self, session);
    const after = [...counted.filter(s => s.id !== row.id), session];
    return json({
      ...base, remaining: remainingToFull(after), full: openState(after).full, session: { ...mine(row)!, words, ended: true },
      agreement: agree ? Math.round(agree.rate) : null, sky: { owner: owner.galaxySeed, others: skyOf(board, row.id) },
    });
  }
  // friend-reset: 다시 하기 — 이 브라우저의 이전 답 · 단어를 지우고 같은 은하(시드)로 처음부터. 친밀도도 다시 고른다.
  if (!isClose(ctx.body.closeness)) return json({ code: "INPUT_INVALID", error: "다시 골라 주세요." }, 400);
  if (!await store.resetFriendSession(row.id, ctx.body.closeness)) return json({ code: "STORAGE_UNAVAILABLE", error: "잠시 후 다시 시도해 주세요." }, 503);
  const fresh = await store.friendSession(owner.userId, ctx.deviceHash, ctx.userId);
  return json({ ...base, session: mine(fresh), round: roundView(owner, new Set(), counted.filter(s => s.id !== row.id), row.id) });
}

/** 주인 쪽 전체 일치율(하늘 · 기록 · 카드에서 쓴다): 주인 기기 · 무효 제외. */
export const ownerAgreement = (self: SelfAnswers, board: readonly BoardSession[]): number | null => overallAgreement(self, board);
/** 하늘 안내 한 줄(SPEC 「하늘」 표). */
export function skyGuide(receiving: boolean, answers: number, remaining: number): string {
  if (!receiving) return "지금은 답을 받지 않고 있어요.";
  if (answers === 0) return "가까운 사람 2~3명이면 충분해요. 85개가 모이면 비교 분석이 열려요.";
  return remaining > 0 ? `비교 분석까지 ${remaining}개` : "많이 받을수록 더 정확해져요.";
}

/** 친구 은하를 눌렀을 때 한 줄: 가장 다르게 본 면(20점 미만이면 없음). 「사교를 나보다 47점 높게 봤어요」 */
export function diffLine(self: SelfAnswers, session: FriendSession): string | null {
  const mine = selfScores(self), theirs = personFacets(session);
  let best: { facet: FacetId; delta: number } | null = null;
  for (const f of MAIN_FACETS) {
    const m = mine[f], o = theirs.get(f)?.score;
    if (m == null || o == null) continue;
    const delta = Math.round(o - m);
    if (!best || Math.abs(delta) > Math.abs(best.delta)) best = { facet: f, delta };
  }
  if (!best || Math.abs(best.delta) < 20) return null;
  return `${josa(FACET_BY_ID.get(best.facet)!.name, "을를")} 나보다 ${Math.abs(best.delta)}점 ${best.delta > 0 ? "높게" : "낮게"} 봤어요`;
}

export type SkyFriend = { key: string; seed: number; stage: number; stageName: string; agree: number | null; line: string | null; arrived: boolean };
/**
 * 주인의 하늘(SPEC 「하늘」): 친구 은하는 도착 순서대로 나선 자리에. 이름 · 시각 · 친밀도는 보내지 않는다.
 * arrived = 마지막으로 하늘을 본 뒤에 끝낸 은하(다음에 열 때 날아와 앉는다). key는 세션 id를 그대로 보내지 않는 해시.
 */
export function skyView(self: SelfAnswers, board: readonly BoardSession[], seenAt: string | null, receiving: boolean) {
  const counted = board.filter(s => !s.ownerDevice);
  const friends: SkyFriend[] = counted.filter(s => s.asked > 0).map(s => {
    const a = personAgreement(self, s), stage = Math.max(1, friendStage(s.asked));
    return {
      key: hash32(`sky:${s.id}`).toString(36), seed: s.galaxySeed, stage, stageName: FRIEND_STAGES[stage], agree: a ? Math.round(a.rate) : null,
      line: diffLine(self, s), arrived: !!seenAt && !!s.endedAt && Date.parse(s.endedAt) > Date.parse(seenAt),
    };
  });
  const st = openState(counted);
  return { friends, answers: st.answers, remaining: st.remaining, full: st.full, agreement: (() => { const x = overallAgreement(self, counted); return x === null ? null : Math.round(x); })(), guide: skyGuide(receiving, st.answers, st.remaining) };
}
export type SkyView = ReturnType<typeof skyView>;
