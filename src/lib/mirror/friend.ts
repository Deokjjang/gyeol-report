/**
 * 「남이 본 나」 v2 친구 흐름 서버(SPEC 「친구 흐름」): 로그인 없이 링크 하나로 한 묶음씩(MAIN-03 8 — 20 · 20 · 20, 주인이 25를 했으면 마지막 25). 브라우저는 기기 쿠키로 기억하고, 로그인한 친구는 기기를 바꿔도 이어진다.
 * 친구에게 보내는 것: 주인 이름 · 문항 문장 · 일치율 하나(5단위) · 남은 개수. 주인이 무엇을 골랐는지는 보내지 않는다. 하늘 · 은하 그림 값은 MAIN-02에서 뺐다(그리는 화면이 없다).
 * 남용 방지는 남에게 피해 가는 것만: 폭주(기기 · IP · 주인별 횟수)와 사람이 불가능한 속도(무효 세션). 부풀리기는 막지 않는다.
 * 감사 01(2026-11-30) 반영: 서버가 낸 문항만 받기 · 일치율은 실제 답 12개부터 · 다시 하기 하루 3번 · 무효는 답 저장 때 · 하늘 한 줄은 3문항부터 방향만.
 */
import { createHmac } from "node:crypto";
import type { NextResponse } from "next/server";
import type { FunnelStep } from "../analytics/funnelModel";
import { QUESTION_BY_ID, type FacetId } from "../../data/mirror/questions";
import { hash32 } from "./hash";
import { finishedFriends, type ReflectedFriend } from "./report";
import {
  answerCounts, canAskMore, friendFacets, friendStage, nextRoundSize, openState, overallAgreement, personAgreement, pickRound, remainingToFull, roundsFor, roundTooFast, validWords,
  type Answer, type Closeness, type FriendSession, type Level, type SelfAnswers,
} from "./measure";
import { friendSentence } from "./text";

/** roundAt = 지금 묶음을 낸 시각(ms, 세션 updated_at — 회차를 끝낼 때까지 다른 쓰기가 없다). 회차 속도 판정의 기준. */
export type FriendRow = { id: string; closeness: Closeness; galaxySeed: number; words: number[] | null; endedAt: string | null; round: string[] | null; roundAt: number | null; answers: (Answer & { at: number })[] };
/** rounds = 끝낸 회차 수(끝낼 때 저장, 다시 하기면 0) — 결과지 반영본은 끝낸 회차의 답만 쓴다. */
export type BoardSession = FriendSession & { galaxySeed: number; words: number[] | null; endedAt: string | null; asked: number; rounds?: number };
export type OwnerRow = { userId: string; name: string; handle: string; receiving: boolean; galaxySeed: number };
export type FriendStore = {
  ownerByHandle(handle: string): Promise<OwnerRow | null>;
  deviceOwnedBy(deviceHash: string, userId: string): Promise<boolean>;
  friendSession(ownerId: string, deviceHash: string, linkedUserId: string | null): Promise<FriendRow | null>;
  createFriendSession(ownerId: string, closeness: Closeness, deviceHash: string, linkedUserId: string | null, galaxySeed: number): Promise<string | null>;
  /** 서버가 낸 한 묶음의 문항 id를 세션에 남긴다. 친구 답은 이 문항과 이미 받은 문항만 받는다. */
  setRound(sessionId: string, questionIds: string[]): Promise<boolean>;
  /**
   * 끝낸 한 묶음의 답을 한꺼번에 저장한다(at = 답한 시각 ms — 서버가 묶음을 낸 시각부터 지금 사이에 맞춘 값). R4 답 3: 끝내지 않은 답은 기기에만 둔다.
   * voided = 너무 빠른 묶음(MAIN-03 9): 답은 남기되(이미 물은 문항) 주인 계산 · 문항 통계에서 뺀다.
   */
  saveFriendRound(sessionId: string, answers: readonly (Answer & { at: number })[], voided?: boolean): Promise<boolean>;
  /** words = null이면 받은 단어를 건드리지 않는다(19.5 — 묶음을 마치면 단어 없이도 센다). */
  finishFriendSession(sessionId: string, words: number[] | null, rounds: number): Promise<boolean>;
  /** 다시 하기: 답 · 단어 · 끝낸 시각만 지운다. 무효 표시는 남는다. */
  resetFriendSession(sessionId: string, closeness: Closeness): Promise<boolean>;
  /** 주인에게 온 세션(무효 세션 · 무효 묶음의 답 제외 · 주인 기기 표시 포함), 도착 순. */
  board(ownerId: string): Promise<BoardSession[]>;
  /** 비교용 주인 답(마지막으로 끝낸 시도). */
  ownerSelf(ownerId: string): Promise<SelfAnswers>;
  /** 마지막 결과지의 반영본 친구(19.6 친구 화면 하늘 — 읽기만, 주인 하늘과 같은 반영 계산의 입력). 없으면 null. */
  ownerReflection?(ownerId: string): Promise<ReflectedFriend[] | null>;
  /** 그 창에서 몇 번째인지. 저장소 오류면 제한을 넘은 것으로 본다(감사 R5). */
  rateHit(key: string, windowSeconds: number): Promise<number>;
};
export type FriendCtx = {
  body: Record<string, unknown>; query: URLSearchParams; deviceHash: string; ip: string | null; userId: string | null;
  store: FriendStore; json: (body: object, status?: number) => NextResponse; withDevice: (r: NextResponse) => NextResponse;
  /** 지금 시각(ms) — 시험용. 없으면 Date.now. */ now?: () => number;
  /** 서버가 세는 단계(R9 24.4 「첫 친구 답」) — 라우트가 넘긴다(api.ts MirrorFunnel). */
  funnel?: (steps: readonly FunnelStep[], userId: string | null, o?: { direct?: boolean }) => void;
};
/**
 * 주소(R4 답 3): 답 하나씩 저장하던 friend-answer는 없앴다. 친구 답은 한 묶음을 끝낼 때 friend-finish로 한꺼번에 온다 —
 * 끝내지 않은 답은 그 기기(브라우저 저장소)에만 있고, 같은 브라우저로 돌아오면 이어서 답한다.
 */
export const FRIEND_ROUTES: Readonly<Record<string, "GET" | "POST">> = {
  friend: "GET", "friend-start": "POST", "friend-round": "POST", "friend-finish": "POST", "friend-reset": "POST",
};
/**
 * 폭주 제한(기기 · IP, 창 1시간). start = 새 세션 · 다시 하기, finish = 한 묶음 끝내기(20 · 25문항 — 예전 답 하나씩 600 · 6000의 1/17쯤에서 그대로), view = 랜딩 열기.
 * 사람이 친구 여럿에게 답하는 정도는 넉넉히 통과한다.
 */
export const RATE = { start: { dev: 30, ip: 400 }, finish: { dev: 40, ip: 400 }, view: { dev: 300, ip: 3000 } } as const;
/** 새 세션 상한(감사 B2, 시험 서버에서 조정): 같은 IP → 같은 주인 1시간 10개 · 주인 한 명에게 1시간 60개. 한 기기는 한 주인에게 세션 1개(유일 색인). */
export const NEW_SESSION_LIMIT = { ipOwner: 10, owner: 60 } as const;
/** 친구 다시 하기: 세션당 하루 3번(감사 B1). 하루는 한국 시간 자정에 새로 센다(R7 22.8-9 — SQL mirror_rate_hit의 86400초 칸이 한국 자정에 시작). */
export const RESET_PER_DAY = 3;
/** 친구에게 일치율을 보내는 최소 답 수(감사 B1 — 옛 빈 답은 세지 않는다). */
export const AGREEMENT_MIN_ANSWERS = 12;
/** 친구 화면의 일치율은 5단위(68 → 70). 주인 화면(하늘 · 기록 · 보고서)은 정확한 값. */
export const FRIEND_AGREEMENT_STEP = 5;
export const LIMITED_MESSAGE = "잠시 뒤에 다시 해 주세요.";

const isClose = (v: unknown): v is Closeness => v === 1 || v === 2 || v === 3;
/** 친구 답은 네 칸 중 하나(R6 21.2 d — 「잘 모르겠어요」 없음): 빈 값(null)은 받지 않는다. 이미 저장된 빈 값(시험 데이터)은 읽을 때 그대로 건너뛴다. */
const isLevel = (v: unknown): v is Level => v === 0 || v === 1 || v === 2 || v === 3;
/**
 * 끝낸 한 번의 답(friend-finish body.answers): 낸 문항 중 아직 받지 않은 것(pending)을 빠짐없이 한 번씩. t = 그 회차를 처음 본 뒤 답한 때(ms, 기기 시계 — 없으면 고르게).
 * 버전이 다르거나 · 빠지거나 · 남는 문항이 있거나 · 빈 답(null)이 있으면 null.
 */
export function roundAnswers(raw: unknown, pending: readonly string[]): (Answer & { t: number | null })[] | null {
  if (!Array.isArray(raw) || raw.length !== pending.length) return null;
  const want = new Set(pending), seen = new Set<string>(), out: (Answer & { t: number | null })[] = [];
  for (const x of raw as Record<string, unknown>[]) {
    const q = x && typeof x.questionId === "string" ? QUESTION_BY_ID.get(x.questionId) : undefined;
    if (!q || !q.friend || !want.has(q.id) || seen.has(q.id) || x.version !== q.version || !isLevel(x.level)) return null;
    const t = typeof x.t === "number" && Number.isFinite(x.t) && x.t >= 0 && x.t <= 4e9 ? Math.round(x.t) : null;
    seen.add(q.id); out.push({ questionId: q.id, version: q.version, level: x.level as Level, t });
  }
  return out;
}
/**
 * 답 시각 맞추기: 서버가 묶음을 낸 시각(from)과 받은 시각(now) 사이로. 기기가 보낸 간격(t)은 그 창보다 길면 줄여 맞추고(속도 판정을 속일 수 없게),
 * 없으면 고르게 나눈다. 너무 빠른 묶음(문항당 평균 0.5초 미만 — roundTooFast)은 창이 그보다 짧으면 어떤 t를 보내도 그대로 잡힌다.
 */
export function stampRound<A extends { t: number | null }>(list: readonly A[], from: number, now: number): (Omit<A, "t"> & { at: number })[] {
  const span = Math.max(0, now - from), ts = list.map((x, i) => x.t ?? ((i + 1) / list.length) * span), max = Math.max(0, ...ts), k = max > span ? span / Math.max(1, max) : 1;
  return list.map((x, i) => { const o: Record<string, unknown> = { ...x, at: from + Math.round(ts[i] * k) }; delete o.t; return o as Omit<A, "t"> & { at: number }; });
}
/** 서버 비밀값에서 용도 이름으로 파생한 HMAC(감사 R1 — IP · 기기 값을 되돌릴 수 없게). 새 env 없이 REPORT_ADMIN_SECRET(없으면 service_role 키)에서 만든다. */
export function keyedHex(label: string, value: string, env: Readonly<Record<string, string | undefined>> = process.env): string {
  const secret = env.REPORT_ADMIN_SECRET || env.SUPABASE_SERVICE_ROLE_KEY || "gyeol-mirror-local";
  const key = createHmac("sha256", secret).update(`gyeol-mirror-${label}-v1`).digest();
  return createHmac("sha256", key).update(value).digest("hex").slice(0, 32);
}
export const rateKey = (kind: string, who: "dev" | "ip" | "io" | "own" | "ses", value: string) => `${kind}:${who}:${keyedHex("rate", `${kind}:${who}:${value}`)}`;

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
/** 새 묶음(열린 면 — friendFacets)을 뽑아 세션에 남긴다. */
async function issueRound(ctx: FriendCtx, owner: OwnerRow, sessionId: string, asked: ReadonlySet<string>, sessions: readonly FriendSession[], open: readonly FacetId[]) {
  const ids = pickRound({ asked, counts: answerCounts(sessions), seed: sessionId, facets: open }).map(q => q.id);
  return (await ctx.store.setRound(sessionId, ids)) ? ids.map(id => questionView(owner, id)) : null;
}
/** 친구 세션 시드(저장 칸 galaxy_seed): 주인 · 기기마다 고정된 32비트 값 — 예전 은하 시드와 같은 범위(hash32). */
export const sessionSeed = (ownerId: string, deviceHash: string): number => hash32(`${ownerId}:${deviceHash}:0`);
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
  if (!owner) return json({ code: "NOT_FOUND", error: "없는 주소입니다." }, 404);
  const ownerDevice = (ctx.userId !== null && ctx.userId === owner.userId) || await store.deviceOwnedBy(ctx.deviceHash, owner.userId);
  const [board, row, self] = await Promise.all([store.board(owner.userId), store.friendSession(owner.userId, ctx.deviceHash, ctx.userId), store.ownerSelf(owner.userId)]);
  // MAIN-03 8: 친구는 주인이 지금 판으로 다 답한 면만 — 필수 12면, 유머 · 맞춤 25는 주인이 다 했을 때만.
  const open = friendFacets(self);
  const counted = board.filter(s => !s.ownerDevice);
  const remaining = remainingToFull(counted, open), full = openState(counted, open).full;
  const base = { name: owner.name, ownerDevice, receiving: owner.receiving, remaining, full };
  const mine = (r: FriendRow | null) => r ? {
    closeness: r.closeness, galaxySeed: r.galaxySeed, asked: r.answers.length, stage: friendStage(r.answers.length), words: r.words, ended: !!r.endedAt,
    canMore: canAskMore(new Set(r.answers.map(a => a.questionId)), open),
    /** 다음 묶음 크기(「20개 더 답하기」 · 「25개 더 답하기」). */ next: nextRoundSize(new Set(r.answers.map(a => a.questionId)), open),
  } : null;

  if (action === "friend") {
    // 회차를 마치고 나갔다가 다시 온 친구(19.5): 선택 화면부터 — 그 화면의 싱크로율을 함께 준다(이 기기의 내 몫만).
    const agreement = row && row.answers.length ? friendAgreement(self, { id: row.id, closeness: row.closeness, answers: row.answers }) : null;
    return ctx.withDevice(json({ ...base, session: mine(row), agreement }));
  }
  // 주인 기기 · 답 받기 꺼짐: 답을 받지 않는다(화면은 「내 페이지예요」 · 「지금은 답을 받지 않고 있어요」).
  if (ownerDevice) return json({ code: "OWNER_DEVICE", ...base }, 409);
  if (!owner.receiving) return json({ code: "NOT_RECEIVING", ...base }, 409);

  if (action === "friend-start") {
    if (!isClose(ctx.body.closeness)) return json({ code: "INPUT_INVALID", error: "다시 골라 주세요." }, 400);
    // 한 기기는 한 주인에게 세션 하나: 이미 있으면 그 세션(새로 하려면 다시 하기). 첫 회차를 끝내기 전(받은 답 0)이면 다시 고른 관계로 바꾸고 새 한 번을 낸다
    //  — 관계만 고르고 나갔다가 돌아와 다시 고른 사람의 관계가 조용히 무시되지 않게. 다시 하기 횟수는 세지 않는다(지울 답이 없다).
    if (row) {
      if (row.answers.length || row.closeness === ctx.body.closeness) return json({ ...base, session: mine(row) });
      if (!await store.resetFriendSession(row.id, ctx.body.closeness)) return json({ code: "STORAGE_UNAVAILABLE", error: "잠시 후 다시 시도해 주세요." }, 503);
      const round = await issueRound(ctx, owner, row.id, new Set(), counted.filter(s => s.id !== row.id), open);
      const fresh = await store.friendSession(owner.userId, ctx.deviceHash, ctx.userId);
      return round ? json({ ...base, session: mine(fresh), round }) : json({ code: "STORAGE_UNAVAILABLE", error: "잠시 후 다시 시도해 주세요." }, 503);
    }
    if (await limited(ctx, "start") || await newSessionCapped(ctx, owner.userId)) return busy();
    // 세션 시드(저장 칸 galaxy_seed 그대로 — 문항 · 단어 순서를 섞는 데 쓴다): 주인 · 기기마다 고정. 은하 모양 고르기는 MAIN-02에서 뺐다.
    const seed = sessionSeed(owner.userId, ctx.deviceHash);
    const id = await store.createFriendSession(owner.userId, ctx.body.closeness, ctx.deviceHash, ctx.userId, seed);
    const round = id ? await issueRound(ctx, owner, id, new Set(), counted, open) : null;
    if (!id || !round) return json({ code: "STORAGE_UNAVAILABLE", error: "잠시 후 다시 시도해 주세요." }, 503);
    const fresh = await store.friendSession(owner.userId, ctx.deviceHash, ctx.userId);
    return ctx.withDevice(json({ ...base, session: mine(fresh), round }));
  }
  if (!row) return json({ code: "NO_SESSION", error: "처음부터 다시 시작해 주세요." }, 409);
  const asked = new Set(row.answers.map(a => a.questionId));

  if (action === "friend-round") {
    if (!canAskMore(asked, open)) return json({ code: "ROUND_DONE", ...base, session: mine(row), round: [] });
    // 이어서 하기: 낸 한 번에 아직 답하지 않은 문항이 있으면 그것부터(새로 고쳐도 같은 문항).
    const pending = (row.round ?? []).filter(id => !asked.has(id) && QUESTION_BY_ID.has(id));
    if (pending.length) return json({ ...base, session: mine(row), round: pending.map(id => questionView(owner, id)) });
    const round = await issueRound(ctx, owner, row.id, asked, counted, open);
    return round ? json({ ...base, session: mine(row), round }) : json({ code: "STORAGE_UNAVAILABLE", error: "잠시 후 다시 시도해 주세요." }, 503);
  }
  if (action === "friend-finish") {
    // 한 묶음 끝내기(19.5): 마친 묶음은 그때 받아 센다(단어 없이도). 단어 3개는 첫 묶음 끝에 한 번(MAIN-03 8) — 남은 문항 없이 단어만 보내도 되고, 이미 받았으면 처음 것 그대로.
    const words = ctx.body.words, given = Array.isArray(words) && validWords(words as number[]) ? [...words as number[]] : null;
    if (words !== undefined && words !== null && !given) return json({ code: "WORDS_INVALID", error: "3개를 골라 주세요." }, 400);
    const pending = (row.round ?? []).filter(id => !asked.has(id) && QUESTION_BY_ID.has(id));
    // 첫 친구 답(R9 24.4)인지는 저장하기 전에 본다(저장 뒤 board를 다시 읽는 저장소에서도 같은 판정).
    const firstFriend = !finishedFriends(counted).length;
    let answers = row.answers;
    // 주인 쪽에 세는 이 친구 답(무효 묶음 제외 — board가 이미 뺀 것에 이번 묶음을 더한다).
    let countedMine: readonly Answer[] = counted.find(s => s.id === row.id)?.answers ?? [];
    // 단어만 보냄(「여기까지」 · 마지막 묶음 뒤): 남은 문항이 있어도 답 없이 끝낸다(이미 센 묶음 그대로).
    const sent = Array.isArray(ctx.body.answers) && ctx.body.answers.length > 0;
    if (pending.length && sent) {
      const list = roundAnswers(ctx.body.answers, pending);
      if (!list) return json({ code: "ANSWER_INVALID", error: "문항이 바뀌었습니다. 화면을 새로 고쳐 주세요." }, 400);
      if (await limited(ctx, "finish")) return busy();
      const now = (ctx.now ?? Date.now)(), from = Math.min(row.roundAt ?? now, now), stamped = stampRound(list, from, now);
      // 너무 빠른 묶음(MAIN-03 9): 그 묶음만 무효 — 답은 남기고(이미 물은 문항) 주인 계산 · 통계에서 뺀다. 화면은 그대로 이어진다(친구에게 알리지 않는다).
      const voided = roundTooFast(stamped.map(a => a.at), from);
      if (!await store.saveFriendRound(row.id, stamped, voided)) return json({ code: "STORAGE_UNAVAILABLE", error: "저장하지 못했습니다. 다시 시도해 주세요." }, 503);
      answers = [...row.answers, ...stamped];
      if (!voided) countedMine = [...countedMine, ...stamped];
    } else if (!row.answers.length) return json({ code: "NO_ANSWERS", error: "먼저 답해 주세요." }, 409);
    // 남은 문항이 없으면(같은 끝내기를 다시 보냄 · 네트워크 재시도) 저장된 답 그대로 끝낸다.
    const finalWords = row.words ?? given;
    if (!await store.finishFriendSession(row.id, finalWords, roundsFor(answers.length))) return json({ code: "STORAGE_UNAVAILABLE", error: "저장하지 못했습니다. 다시 시도해 주세요." }, 503);
    // 첫 친구 답(R9 24.4): 이 주인에게 끝낸 친구 답이 하나도 없다가 처음 생긴 때 한 번(무효 묶음은 세지 않는다). 요청은 친구 브라우저라 유입은 direct로 센다(주인 유입을 모른다).
    if (firstFriend && countedMine.length) ctx.funnel?.(["m_friend_first"], owner.userId, { direct: true });
    // 친구 화면의 싱크로율은 이 친구가 보낸 답 그대로(무효 여부를 드러내지 않는다).
    const session: FriendSession = { id: row.id, closeness: row.closeness, answers };
    const after = [...counted.filter(s => s.id !== row.id), { ...session, answers: countedMine }];
    return json({
      ...base, remaining: remainingToFull(after, open), full: openState(after, open).full, session: { ...mine({ ...row, answers })!, words: finalWords, ended: true },
      agreement: friendAgreement(self, session),
    });
  }
  // friend-reset: 다시 하기 — 이 브라우저의 이전 답 · 단어를 지우고 같은 은하(시드)로 처음부터. 친밀도도 다시 고른다. 시작 폭주 제한 + 세션당 하루 3번.
  if (!isClose(ctx.body.closeness)) return json({ code: "INPUT_INVALID", error: "다시 골라 주세요." }, 400);
  if (await limited(ctx, "start") || await store.rateHit(rateKey("reset", "ses", row.id), 86_400) > RESET_PER_DAY) return busy();
  if (!await store.resetFriendSession(row.id, ctx.body.closeness)) return json({ code: "STORAGE_UNAVAILABLE", error: "잠시 후 다시 시도해 주세요." }, 503);
  const round = await issueRound(ctx, owner, row.id, new Set(), counted.filter(s => s.id !== row.id), open);
  const fresh = await store.friendSession(owner.userId, ctx.deviceHash, ctx.userId);
  return round ? json({ ...base, session: mine(fresh), round }) : json({ code: "STORAGE_UNAVAILABLE", error: "잠시 후 다시 시도해 주세요." }, 503);
}

/** 주인 쪽 전체 일치율(하늘 · 기록 · 카드에서 쓴다): 주인 기기 · 무효 제외. */
export const ownerAgreement = (self: SelfAnswers, board: readonly BoardSession[]): number | null => overallAgreement(self, board);
