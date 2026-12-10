/**
 * 「남이 본 나」 v2 친구 흐름 서버(SPEC 「친구 흐름」): 로그인 없이 링크 하나로 17문항씩. 브라우저는 기기 쿠키로 기억하고, 로그인한 친구는 기기를 바꿔도 이어진다.
 * 친구에게 보내는 것: 주인 이름 · 문항 문장 · 내 은하 · 일치율 하나(5단위) · 남은 개수 · 주인 하늘의 다른 은하 모양(익명 · 시각 없음). 주인이 무엇을 골랐는지는 보내지 않는다.
 * 남용 방지는 남에게 피해 가는 것만: 폭주(기기 · IP · 주인별 횟수)와 사람이 불가능한 속도(무효 세션). 부풀리기는 막지 않는다.
 * 감사 01(2026-11-30) 반영: 서버가 낸 문항만 받기 · 일치율은 실제 답 12개부터 · 다시 하기 하루 3번 · 무효는 답 저장 때 · 하늘 한 줄은 3문항부터 방향만.
 */
import { createHmac } from "node:crypto";
import type { NextResponse } from "next/server";
import type { FunnelStep } from "../analytics/funnelModel";
import { FACET_BY_ID, MAIN_FACETS, MAIN_QUESTIONS, QUESTION_BY_ID, type FacetId } from "../../data/mirror/questions";
import { josa } from "../brief/labels";
import { hash32, seededShuffle } from "./hash";
import { pickDiverseSeed } from "./galaxy";
import { answerPalette, toneWeights, type Palette } from "./growth";
import { friendRanks, mergeGroups } from "./render/layout";
import { finishedFriends, reflectedSessions, reflectFriends, type ReflectedFriend } from "./report";
import {
  answerCounts, canAskMore, FRIEND_STAGES, personFacets, selfScores, friendStage, openState, overallAgreement, personAgreement, pickRound, remainingToFull, ROUND_SIZE, validWords,
  type Answer, type Closeness, type FriendSession, type Level, type SelfAnswers,
} from "./measure";
import { friendSentence } from "./text";

/** roundAt = 지금 한 번(17문항)을 낸 시각(ms, 세션 updated_at — 회차를 끝낼 때까지 다른 쓰기가 없다). 회차 속도 판정의 기준. */
export type FriendRow = { id: string; closeness: Closeness; galaxySeed: number; words: number[] | null; endedAt: string | null; round: string[] | null; roundAt: number | null; answers: (Answer & { at: number })[] };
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
  /** 끝낸 한 번의 답을 한꺼번에 저장한다(at = 답한 시각 ms — 서버가 회차를 낸 시각부터 지금 사이에 맞춘 값). R4 답 3: 끝내지 않은 답은 기기에만 둔다. */
  saveFriendRound(sessionId: string, answers: readonly (Answer & { at: number })[]): Promise<boolean>;
  /** words = null이면 받은 단어를 건드리지 않는다(19.5 — 17개를 마친 회차는 단어 없이도 센다). */
  finishFriendSession(sessionId: string, words: number[] | null, rounds: number): Promise<boolean>;
  /** 다시 하기: 답 · 단어 · 끝낸 시각만 지운다. 무효 표시는 남는다. */
  resetFriendSession(sessionId: string, closeness: Closeness): Promise<boolean>;
  voidSession(sessionId: string): Promise<void>;
  /** 주인에게 온 세션(무효 세션 제외 · 주인 기기 표시 포함), 도착 순. */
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
 * 주소(R4 답 3): 답 하나씩 저장하던 friend-answer는 없앴다. 친구 답은 한 번(17문항)을 끝낼 때 friend-finish로 한꺼번에 온다 —
 * 끝내지 않은 답은 그 기기(브라우저 저장소)에만 있고, 같은 브라우저로 돌아오면 이어서 답한다.
 */
export const FRIEND_ROUTES: Readonly<Record<string, "GET" | "POST">> = {
  friend: "GET", "friend-start": "POST", "friend-round": "POST", "friend-finish": "POST", "friend-reset": "POST",
};
/**
 * 폭주 제한(기기 · IP, 창 1시간). start = 새 세션 · 다시 하기, finish = 한 번 끝내기(17문항 묶음 — 예전 답 하나씩 600 · 6000의 1/17쯤), view = 랜딩 열기.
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
/** 하늘 친구 은하 한 줄: 그 친구가 그 면에 이만큼 답했을 때만, 점수 없이 방향만(감사 F1 · 3명 원칙). */
export const LINE_MIN_ANSWERS = 3;
/** 사람이 불가능한 속도: 실제 답 17개가 이 시간 안에 몰리면 무효(계산 · 하늘에서 뺀다). */
export const TOO_FAST_ROUND_MS = 8_000;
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
 * 답 시각 맞추기: 서버가 회차를 낸 시각(from)과 받은 시각(now) 사이로. 기기가 보낸 간격(t)은 그 창보다 길면 줄여 맞추고(속도 판정을 속일 수 없게),
 * 없으면 고르게 나눈다. 사람이 불가능한 속도(17개가 8초 안)는 창이 8초보다 짧으면 어떤 t를 보내도 그대로 잡힌다.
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
/** 답 17개가 한 창(8초) 안에 몰렸나(R6 — 「잘 모르겠어요」가 없어져 모든 답. 옛 시험 데이터의 빈 답은 저장소 규칙과 같이 부르는 쪽에서 뺀다). */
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
/**
 * MAIN-02(MAIN-01 §3): 친구는 주인이 끝낸 성향만 답한다. 주인이 아직 5문항을 다 답하지 않은 면(selfScores가 null — 필수만 끝냈으면 유머 · 맞춤)의 문항은
 * 「이미 물은 것」처럼 친다 → 한 묶음 = 끝낸 면마다 1문항(pickRound · canAskMore · 합의 계산은 그대로).
 */
export function closedFor(self: SelfAnswers): ReadonlySet<string> {
  const scores = selfScores(self);
  return new Set(MAIN_QUESTIONS.filter(q => scores[q.facet] === null).map(q => q.id));
}
const plus = (asked: ReadonlySet<string>, closed: ReadonlySet<string>): Set<string> => new Set([...asked, ...closed]);
/** 새 한 번(주인이 끝낸 면마다 1문항)을 뽑아 세션에 남긴다. */
async function issueRound(ctx: FriendCtx, owner: OwnerRow, sessionId: string, asked: ReadonlySet<string>, sessions: readonly FriendSession[]) {
  const ids = pickRound({ asked, counts: answerCounts(sessions), seed: sessionId }).map(q => q.id);
  return (await ctx.store.setRound(sessionId, ids)) ? ids.map(id => questionView(owner, id)) : null;
}
/** 주인 하늘의 다른 은하(익명 · 시각 없음): 도착 순 시드와 단계만. 실제 답이 하나도 없는 세션은 뺀다(감사 R8). */
/** 답 색(19.3): 실제 답의 면 색 × 세기 · 쪽. 답이 없으면 null(시드 색). */
export const paletteOf = (answers: readonly Answer[]): Palette | null => answerPalette(toneWeights(answers.flatMap(a => a.level === null ? [] : [[a.questionId, a.level] as const])));
/** 주인 은하 색(19.3): 85문항(친구도 답하는 면)만 — 나만 아는 나 15문항은 뺀다(주인 화면 MirrorApp과 같다). */
export const ownerPaletteOf = (self: SelfAnswers): Palette | null => paletteOf([...self.values()].filter(a => QUESTION_BY_ID.get(a.questionId)?.friend));
/**
 * 친구 화면 하늘(19.6 「같은 데이터 · 같은 배치 · 같은 구도」): 주인 하늘(skyView)과 같은 목록 · 같은 무리 번호 · 같은 크기 순위 · 같은 답 색(반영본).
 * 싱크로율 · 한 줄 · 답 수는 보내지 않는다 — 크기 등급은 순위(rank)로만. mine = 이 기기의 내 몫(주인 하늘 속 그 자리). 반영본은 주인 하늘과 같은 계산(쓰지 않고 읽기만).
 */
async function ownerSky(store: FriendStore, owner: OwnerRow, board: readonly BoardSession[], self: SelfAnswers, mineId: string | null) {
  const prev = self.size && store.ownerReflection ? await store.ownerReflection(owner.userId) : null;
  const reflected = self.size ? reflectedSessions(reflectFriends(prev, finishedFriends(board)).friends) : undefined;
  const v = skyView(self, board, null, true, owner.galaxySeed, reflected), ranks = friendRanks(v.friends), mineKey = mineId ? hash32(`sky:${mineId}`).toString(36) : null;
  return {
    owner: owner.galaxySeed, palette: ownerPaletteOf(self),
    others: v.friends.map((f, i) => ({ key: f.key, seed: f.seed, stage: f.stage, group: f.group, rank: ranks[i], palette: f.palette, ...(f.key === mineKey ? { mine: true } : null) })),
  };
}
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
  const closed = closedFor(self);
  const counted = board.filter(s => !s.ownerDevice);
  const remaining = remainingToFull(counted), full = openState(counted).full;
  const base = { name: owner.name, ownerDevice, receiving: owner.receiving, remaining, full };
  const mine = (r: FriendRow | null) => r ? {
    closeness: r.closeness, galaxySeed: r.galaxySeed, asked: r.answers.length, stage: friendStage(r.answers.length), words: r.words, ended: !!r.endedAt,
    canMore: canAskMore(plus(new Set(r.answers.map(a => a.questionId)), closed)),
    // 이 기기의 내 몫 색(19.3): 보낸 답의 면 색 무게(내가 한 답 — 이 기기에만).
    tones: toneWeights(r.answers.flatMap(a => a.level === null ? [] : [[a.questionId, a.level] as const])),
  } : null;

  if (action === "friend") {
    // 회차를 마치고 나갔다가 다시 온 친구(19.5): 선택 화면부터 — 그 화면의 싱크로율을 함께 준다(이 기기의 내 몫만).
    const agreement = row && row.answers.length ? friendAgreement(self, { id: row.id, closeness: row.closeness, answers: row.answers }) : null;
    return ctx.withDevice(json({ ...base, session: mine(row), agreement, sky: await ownerSky(store, owner, board, self, row?.id ?? null) }));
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
      const round = await issueRound(ctx, owner, row.id, closed, counted.filter(s => s.id !== row.id));
      const fresh = await store.friendSession(owner.userId, ctx.deviceHash, ctx.userId);
      return round ? json({ ...base, session: mine(fresh), round }) : json({ code: "STORAGE_UNAVAILABLE", error: "잠시 후 다시 시도해 주세요." }, 503);
    }
    if (await limited(ctx, "start") || await newSessionCapped(ctx, owner.userId)) return busy();
    // 은하 모양은 이 하늘에 이미 있는 은하들과 가장 다른 쪽으로 뽑아 저장한다(다시 그려도 같다).
    const seed = pickDiverseSeed(`${owner.userId}:${ctx.deviceHash}`, [owner.galaxySeed, ...board.map(s => s.galaxySeed)], [owner.galaxySeed, ...board.slice(-2).map(s => s.galaxySeed)]);
    const id = await store.createFriendSession(owner.userId, ctx.body.closeness, ctx.deviceHash, ctx.userId, seed);
    const round = id ? await issueRound(ctx, owner, id, closed, counted) : null;
    if (!id || !round) return json({ code: "STORAGE_UNAVAILABLE", error: "잠시 후 다시 시도해 주세요." }, 503);
    const fresh = await store.friendSession(owner.userId, ctx.deviceHash, ctx.userId);
    return ctx.withDevice(json({ ...base, session: mine(fresh), round }));
  }
  if (!row) return json({ code: "NO_SESSION", error: "처음부터 다시 시작해 주세요." }, 409);
  const asked = new Set(row.answers.map(a => a.questionId));

  if (action === "friend-round") {
    if (!canAskMore(plus(asked, closed))) return json({ code: "ROUND_DONE", ...base, session: mine(row), round: [] });
    // 이어서 하기: 낸 한 번에 아직 답하지 않은 문항이 있으면 그것부터(새로 고쳐도 같은 문항).
    const pending = (row.round ?? []).filter(id => !asked.has(id) && QUESTION_BY_ID.has(id));
    if (pending.length) return json({ ...base, session: mine(row), round: pending.map(id => questionView(owner, id)) });
    const round = await issueRound(ctx, owner, row.id, plus(asked, closed), counted);
    return round ? json({ ...base, session: mine(row), round }) : json({ code: "STORAGE_UNAVAILABLE", error: "잠시 후 다시 시도해 주세요." }, 503);
  }
  if (action === "friend-finish") {
    // 한 번 끝내기(19.5): 17개를 마친 회차는 그때 받아 센다(단어 없이도). 단어 3개는 마지막에 한 번 — 남은 문항 없이 단어만 보내도 되고, 이미 받았으면 처음 것 그대로.
    const words = ctx.body.words, given = Array.isArray(words) && validWords(words as number[]) ? [...words as number[]] : null;
    if (words !== undefined && words !== null && !given) return json({ code: "WORDS_INVALID", error: "3개를 골라 주세요." }, 400);
    const pending = (row.round ?? []).filter(id => !asked.has(id) && QUESTION_BY_ID.has(id));
    // 첫 친구 답(R9 24.4)인지는 저장하기 전에 본다(저장 뒤 board를 다시 읽는 저장소에서도 같은 판정).
    const firstFriend = !finishedFriends(counted).length;
    let answers = row.answers;
    // 단어만 보냄(마지막 한 번 — 「여기까지」 · 85 끝): 남은 문항이 있어도 답 없이 끝낸다(이미 센 회차 그대로).
    const sent = Array.isArray(ctx.body.answers) && ctx.body.answers.length > 0;
    if (pending.length && sent) {
      const list = roundAnswers(ctx.body.answers, pending);
      if (!list) return json({ code: "ANSWER_INVALID", error: "문항이 바뀌었습니다. 화면을 새로 고쳐 주세요." }, 400);
      if (await limited(ctx, "finish")) return busy();
      const now = (ctx.now ?? Date.now)(), stamped = stampRound(list, Math.min(row.roundAt ?? now, now), now);
      if (!await store.saveFriendRound(row.id, stamped)) return json({ code: "STORAGE_UNAVAILABLE", error: "저장하지 못했습니다. 다시 시도해 주세요." }, 503);
      answers = [...row.answers, ...stamped];
      // 무효(사람이 불가능한 속도)는 끝낼 때 판정한다 — 저장소(mirror_owner_board)도 같은 답 시각으로 다시 거른다. 화면은 그대로 이어진다.
      if (tooFast(answers.filter(a => a.level !== null).map(a => a.at))) await store.voidSession(row.id);
    } else if (!row.answers.length) return json({ code: "NO_ANSWERS", error: "먼저 답해 주세요." }, 409);
    // 남은 문항이 없으면(같은 끝내기를 다시 보냄 · 네트워크 재시도) 저장된 답 그대로 끝낸다.
    const finalWords = row.words ?? given;
    if (!await store.finishFriendSession(row.id, finalWords, Math.ceil(answers.length / ROUND_SIZE))) return json({ code: "STORAGE_UNAVAILABLE", error: "저장하지 못했습니다. 다시 시도해 주세요." }, 503);
    // 첫 친구 답(R9 24.4): 이 주인에게 끝낸 친구 답이 하나도 없다가 처음 생긴 때 한 번. 요청은 친구 브라우저라 유입은 direct로 센다(주인 유입을 모른다).
    if (firstFriend && answers.length) ctx.funnel?.(["m_friend_first"], owner.userId, { direct: true });
    const session: FriendSession = { id: row.id, closeness: row.closeness, answers };
    const after = [...counted.filter(s => s.id !== row.id), session];
    // 하늘(19.6): 방금 끝낸 내 몫을 넣은 주인 하늘(도착 자리 그대로 — 처음이면 맨 뒤).
    const mineBoard: BoardSession = { ...session, galaxySeed: row.galaxySeed, words: finalWords, endedAt: new Date((ctx.now ?? Date.now)()).toISOString(), asked: answers.length, rounds: Math.ceil(answers.length / ROUND_SIZE) };
    const board2 = board.some(s => s.id === row.id) ? board.map(s => (s.id === row.id ? { ...s, ...mineBoard } : s)) : [...board, mineBoard];
    return json({
      ...base, remaining: remainingToFull(after), full: openState(after).full, session: { ...mine({ ...row, answers })!, words: finalWords, ended: true },
      agreement: friendAgreement(self, session), sky: await ownerSky(store, owner, board2, self, row.id),
    });
  }
  // friend-reset: 다시 하기 — 이 브라우저의 이전 답 · 단어를 지우고 같은 은하(시드)로 처음부터. 친밀도도 다시 고른다. 시작 폭주 제한 + 세션당 하루 3번.
  if (!isClose(ctx.body.closeness)) return json({ code: "INPUT_INVALID", error: "다시 골라 주세요." }, 400);
  if (await limited(ctx, "start") || await store.rateHit(rateKey("reset", "ses", row.id), 86_400) > RESET_PER_DAY) return busy();
  if (!await store.resetFriendSession(row.id, ctx.body.closeness)) return json({ code: "STORAGE_UNAVAILABLE", error: "잠시 후 다시 시도해 주세요." }, 503);
  const round = await issueRound(ctx, owner, row.id, closed, counted.filter(s => s.id !== row.id));
  const fresh = await store.friendSession(owner.userId, ctx.deviceHash, ctx.userId);
  return round ? json({ ...base, session: mine(fresh), round }) : json({ code: "STORAGE_UNAVAILABLE", error: "잠시 후 다시 시도해 주세요." }, 503);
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
  /** 답 색(19.3) — 결과지에 반영된 친구만(반영 전은 null = 시드 색, 싱크로율 · 한 줄과 같은 규칙). */ palette: Palette | null;
};
/**
 * 주인의 하늘(SPEC 「하늘」 · REDESIGN-01 1.7): 친구 은하는 도착 순서대로, 무리(group)로 모여 놓인다(render/layout.ts). 이름 · 시각은 보내지 않는다.
 * group은 친밀도 묶음 번호지만 3명 미만인 묶음은 가장 가까운 무리에 합친 값이라(mergeGroups), 한 사람의 친밀도가 드러나지 않는다(3명 원칙).
 * arrived = 마지막으로 하늘을 본 뒤에 끝낸 은하(다음에 열 때 날아와 앉는다). key는 세션 id를 그대로 보내지 않는 해시. 실제 답이 없는 세션은 뺀다.
 */
export function skyView(self: SelfAnswers, board: readonly BoardSession[], seenAt: string | null, receiving: boolean, salt = 0, reflected?: readonly FriendSession[]) {
  const counted = board.filter(s => !s.ownerDevice);
  // R4 답 4: 은하 수 · 친구 수(누가 왔나)는 지금 값, 친구 답에서 나온 값(싱크로율 · 한 줄 · 열림 단계 · 안내)은 결과지와 같은 반영본(reflected — 없으면 지금 값).
  //  아직 반영되지 않은 친구 은하는 싱크로율 · 한 줄이 없다(그 친구 한 명의 답이 따로 드러나지 않게, REDESIGN-03 5장).
  const basis: readonly FriendSession[] = reflected ?? counted, byId = new Map(basis.map(s => [s.id, s]));
  // 무리 번호는 주인마다 섞어 보낸다(번호만 보고 어느 친밀도인지 알 수 없게).
  const real = counted.filter(hasReal), perm = seededShuffle([0, 1, 2], `sky-group:${salt}`), groups = mergeGroups(real.map(s => s.closeness)).map(g => perm[g]);
  const friends: SkyFriend[] = real.map((s, i) => {
    // 친구 은하별 일치: 그 친구의 실제 답이 12개 이상일 때만(친구 화면 규칙과 같은 시점, 주인 화면은 정확한 값 — 덕짱 3 답).
    const r = byId.get(s.id), a = r ? personAgreement(self, r) : null, stage = Math.max(1, friendStage(s.asked));
    return {
      key: hash32(`sky:${s.id}`).toString(36), seed: s.galaxySeed, stage, stageName: FRIEND_STAGES[stage], agree: a && a.n >= AGREEMENT_MIN_ANSWERS ? Math.round(a.rate) : null,
      line: r ? diffLine(self, r) : null, arrived: !!seenAt && !!s.endedAt && Date.parse(s.endedAt) > Date.parse(seenAt), group: groups[i], answered: s.asked,
      palette: r ? paletteOf(r.answers) : null,
    };
  });
  const st = openState(basis);
  // 전체 일치: 친구 답 17개부터(공유 카드 · 보고서와 같은 시점 · 같은 반영본).
  const agreement = st.words ? overallAgreement(self, basis) : null;
  return { friends, answers: st.answers, remaining: st.remaining, full: st.full, agreement: agreement === null ? null : Math.round(agreement), guide: skyGuide(receiving, st.answers) };
}
export type SkyView = ReturnType<typeof skyView>;
