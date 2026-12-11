/**
 * 「남이 본 나」 v2 측정 엔진(docs/mirror/SPEC.md 「측정 설계」 · 「친구 흐름」 · 「기록과 결 보고서」 · 「이름 사전」). 순수 함수만 둔다.
 * 답은 레벨 0~3(그 면 100% 쪽으로 기운 정도)으로 저장한다. 점수 = 0 · 33 · 67 · 100. null = 옛 「잘 모르겠어요」(R6에서 없앰 — 남은 시험 데이터만, 어디에도 넣지 않는다).
 */
import { BALANCED_NAME, NAME_AVOID, NAME_DICT, WORD_LIST, WORD_PICK, WORD_TEST, WORDS } from "../../data/mirror/names";
import {
  BASE_FACETS, FACETS, FACET_TEST, firstRoundSize, friendCurrent, FRIEND_TEST_IDS, HUMOR_FACETS, MAIN_FACETS, QUESTIONS, QUESTION_BY_ID, questionsOf, selfCurrent, TEST_IDS, testOf,
  type FacetId, type Question, type TestId,
} from "../../data/mirror/questions";
import { hash32, seededShuffle } from "./hash";

export type Level = 0 | 1 | 2 | 3;
export const LEVEL_SCORE: readonly number[] = [0, 33, 67, 100];
export type Closeness = 1 | 2 | 3;
export const CLOSENESS_LABEL: Readonly<Record<Closeness, string>> = { 1: "아는 사이", 2: "친구", 3: "가까운 사이" };

/** 면 문항 수(MEASURE-01 — 예전 PER_FACET 5 대신 면마다): ① · ② 8, ③ · ④ 5. 내 면 점수는 그 면을 다 답했을 때만. */
export const facetSize = (f: FacetId): number => questionsOf(f).length;
/**
 * 친구 묶음(MEASURE-01 6 · FREE-01 §4): 테스트마다 성향 단위 — ① 4성향(32) + 3성향(24) · ② 3(24) + 3(24) · ③ 5(25 한 번에) · ④ 없음(TESTS.rounds).
 * 한 친구 최대 묶음 = 5(저장 칸 rounds ≤ 5). 너무 빠른 답 규칙(예전 문항당 0.5초)은 없앴다(FREE-01 §3 — 무효로 만들지 않는다).
 */
export const MAX_ROUNDS = FRIEND_TEST_IDS.reduce((n, t) => n + testOf(t).rounds.length, 0); // 5
/** 성향별 비교 열림(FREE-01 §4): 그 성향 친구 답 6개부터. ①② 성향은 8문항이라 첫 친구 한 명이 열고, ③ 성향은 5문항이라 친구 두 명부터 열린다. */
export const FACET_OPEN_ANSWERS = 6;
export const DIFF_POINTS = 20;
export const SPLIT_POINTS = 25;
export const GROUP_MIN_PEOPLE = 3;

/** 답 하나. version이 지금 문항 버전과 다르면 계산에서 빠진다(옛 답은 보관만). */
export type Answer = { questionId: string; version: number; level: Level | null };
/** 내 답: 문항 id → 답(테스트마다 그 테스트를 끝낸 시도 — 아래 selfView). */
export type SelfAnswers = ReadonlyMap<string, Answer>;
export type FriendSession = { id: string; closeness: Closeness; ownerDevice?: boolean; answers: readonly Answer[] };

/** 셈에 넣는 답: 빈 답이 아니고 지금 문장에 대한 답(내 답 · 친구 답을 따로 — R8 23.6). */
const selfScored = (a: Answer): a is Answer & { level: Level } => a.level !== null && selfCurrent(a.questionId, a.version);
const scored = (a: Answer): a is Answer & { level: Level } => a.level !== null && friendCurrent(a.questionId, a.version);
const facetOf = (a: Answer): FacetId => QUESTION_BY_ID.get(a.questionId)!.facet;
export const mean = (xs: readonly number[]): number | null => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);
export const round = (x: number | null): number | null => (x === null ? null : Math.round(x));

/** 화면에서 고른 점 → 레벨. side = 고른 행동(a · b), strong = 끝의 큰 점. */
export function levelOf(q: Pick<Question, "key">, side: "a" | "b", strong: boolean): Level {
  return side === q.key ? (strong ? 3 : 2) : strong ? 0 : 1;
}
/** 레벨 → 화면 점(되돌아가 보여 줄 때). */
export function pickOf(q: Pick<Question, "key">, level: Level): { side: "a" | "b"; strong: boolean } {
  const toward = level >= 2, other = q.key === "a" ? "b" : "a";
  return { side: toward ? q.key : other, strong: level === 3 || level === 0 };
}

export const counted = (sessions: readonly FriendSession[]): FriendSession[] => sessions.filter(s => !s.ownerDevice);

// ── 점수 ────────────────────────────────────────────────

/** 내 면 점수: 그 면 문항(① · ② 8 · ③ · ④ 5)이 다 있을 때 평균(0~100), 아니면 null. */
export function selfScores(self: SelfAnswers): Record<FacetId, number | null> {
  const out = {} as Record<FacetId, number | null>;
  for (const f of FACETS) {
    const levels = questionsOf(f.id).map(q => self.get(q.id)).filter((a): a is Answer & { level: Level } => !!a && selfScored(a)).map(a => LEVEL_SCORE[a.level]);
    out[f.id] = levels.length === facetSize(f.id) ? mean(levels) : null;
  }
  return out;
}
/** 이 면들의 문항을 지금 판으로 다 답했나. 점수 계산은 그대로(selfScores — 덜 답한 면은 null). */
export const selfFacetsDone = (self: SelfAnswers, facets: readonly FacetId[]): boolean => facets.every(f => questionsOf(f).every(q => { const a = self.get(q.id); return !!a && selfScored(a); }));
/** 그 테스트 문항을 지금 판으로 다 답했나(단어는 따로). */
export const selfTestAnswered = (self: SelfAnswers, t: TestId): boolean => selfFacetsDone(self, testOf(t).facets);

// ── 테스트 넷(MEASURE-01) ─────────────────────────────────

/** 저장된 단어 배열(테스트마다 3개씩 이어 붙임) → 그 테스트 단어. 묶음이 겹치지 않아 번호만 보고 나눈다(WORD_TEST). ④는 단어가 없다. */
export const testWords = (words: readonly number[] | null | undefined, t: TestId): number[] => (t === 4 ? [] : (words ?? []).filter(i => WORD_TEST[i] === t));
/** 그 테스트 단어만 바꿔 넣은 배열(다른 테스트 단어는 그대로). */
export const withTestWords = (words: readonly number[] | null | undefined, t: TestId, picks: readonly number[]): number[] => [...(words ?? []).filter(i => WORD_TEST[i] !== t), ...picks];
/** 테스트 끝 = 그 테스트 문항을 지금 판으로 다 답함 + (① · ② · ③) 그 묶음 단어 3개. ④는 문항만. */
export const testDone = (self: SelfAnswers, words: readonly number[] | null | undefined, t: TestId): boolean =>
  selfTestAnswered(self, t) && (t === 4 || testWords(words, t).length === WORD_PICK);
export const testsDone = (self: SelfAnswers, words: readonly number[] | null | undefined): TestId[] => TEST_IDS.filter(t => testDone(self, words, t));
/**
 * 답 고정(MAIN-02 규칙을 테스트마다): 그 시도에서 그 테스트를 끝내면(답 + 단어) 그 테스트 문항은 고정 — 성향 화면 · 단어 전에는 고칠 수 있다.
 * 고정된 문항에 지금 판 답이 이미 있으면 true(SELF_DONE). 나만 아는 나(④)는 고정하지 않는다(지금처럼 언제든 다시).
 */
export function selfAnswerLocked(q: Pick<Question, "id" | "facet">, answers: readonly Answer[], words: readonly number[] | null | undefined): boolean {
  const t = FACET_TEST[q.facet];
  if (t === 4 || !answers.some(a => a.questionId === q.id && selfCurrent(q.id, a.version))) return false;
  return testDone(new Map(answers.map(a => [a.questionId, a])), words, t);
}
/** 저장된 시도 하나. at = 답한 시각(ms — 가장 최근에 끝낸 테스트를 고르는 데만 쓴다). hidden 답(④)은 시도와 상관없이 가장 최근 것을 쓴다. */
export type AttemptRow = { attempt: number; words: readonly number[] | null; answers: readonly (Answer & { at?: number })[] };
export type DoneState = { attempt: number; words: number[]; answers: Answer[]; tests: TestId[]; last: TestId | null };
/**
 * 비교용 내 답(감사 F2를 테스트마다): 테스트마다 그 테스트를 끝낸 가장 최근 시도의 답 · 단어를 모은다. ④는 시도와 상관없이 가장 최근 답(예전 그대로).
 * tests = 끝낸 테스트(표 순서). last = 가장 최근에 끝낸 테스트(그 테스트 마지막 답 시각 — 기록 첫 보기). 하나도 없으면 null.
 * attempt = 모은 시도 중 가장 최근(스냅샷 · 결과지 번호).
 */
export function mergeDone(rows: readonly AttemptRow[], hidden: readonly (Answer & { at?: number })[]): DoneState | null {
  const sorted = [...rows].sort((a, b) => b.attempt - a.attempt), answers = new Map<string, Answer>(), words: number[] = [], tests: TestId[] = [];
  const when = new Map<TestId, number>(), latest = (list: readonly (Answer & { at?: number })[], ids: ReadonlySet<string>) => Math.max(0, ...list.filter(a => ids.has(a.questionId)).map(a => a.at ?? 0));
  let attempt = 0;
  for (const h of hidden) answers.set(h.questionId, { questionId: h.questionId, version: h.version, level: h.level });
  for (const t of TEST_IDS) {
    const ids = new Set(testOf(t).facets.flatMap(f => questionsOf(f).map(q => q.id)));
    if (t === 4) { if (testDone(answers, null, 4)) { tests.push(4); when.set(4, latest(hidden, ids)); } continue; }
    const row = sorted.find(r => testDone(new Map(r.answers.map(a => [a.questionId, a])), r.words, t));
    if (!row) continue;
    for (const a of row.answers) if (ids.has(a.questionId)) answers.set(a.questionId, { questionId: a.questionId, version: a.version, level: a.level });
    words.push(...testWords(row.words, t)); tests.push(t); attempt = Math.max(attempt, row.attempt); when.set(t, latest(row.answers, ids));
  }
  if (!tests.length) return null;
  const last = [...tests].sort((a, b) => (when.get(b) ?? 0) - (when.get(a) ?? 0) || b - a)[0] ?? null;
  return { attempt: attempt || (sorted[0]?.attempt ?? 1), words, answers: [...answers.values()], tests, last };
}

/** 친구 한 사람의 면 점수와 답 수(답한 문항 평균). */
export function personFacets(session: FriendSession): Map<FacetId, { score: number; n: number }> {
  const by = new Map<FacetId, number[]>();
  for (const a of session.answers) if (scored(a)) { const f = facetOf(a); by.set(f, [...(by.get(f) ?? []), LEVEL_SCORE[a.level]]); }
  return new Map([...by].map(([f, xs]) => [f, { score: mean(xs)!, n: xs.length }]));
}
const weight = (n: number): number => n / (n + 1);

export type OthersFacet = { score: number; answers: number; people: number; spread: number };
/** 남이 본 나: 사람 단위 가중 평균(가중치 n/(n+1)). 주인 기기 세션은 뺀다. */
export function othersScores(sessions: readonly FriendSession[]): Partial<Record<FacetId, OthersFacet>> {
  const acc = new Map<FacetId, { ws: number; w: number; answers: number; scores: number[] }>();
  for (const s of counted(sessions)) for (const [f, { score, n }] of personFacets(s)) {
    const cur = acc.get(f) ?? { ws: 0, w: 0, answers: 0, scores: [] };
    cur.ws += weight(n) * score; cur.w += weight(n); cur.answers += n; cur.scores.push(score);
    acc.set(f, cur);
  }
  const out: Partial<Record<FacetId, OthersFacet>> = {};
  for (const [f, c] of acc) out[f] = { score: c.ws / c.w, answers: c.answers, people: c.scores.length, spread: Math.max(...c.scores) - Math.min(...c.scores) };
  return out;
}

/** 문항 일치 = 100 − |내 점수 − 친구 점수|. */
export const itemAgreement = (self: Level, friend: Level): number => 100 - Math.abs(LEVEL_SCORE[self] - LEVEL_SCORE[friend]);

/** 친구 한 사람의 일치율: 면별 문항 일치 평균 → 면끼리 평균. 비교할 답이 없으면 null. */
export function personAgreement(self: SelfAnswers, session: FriendSession): { rate: number; n: number } | null {
  const by = new Map<FacetId, number[]>();
  let n = 0;
  for (const a of session.answers) {
    const mine = self.get(a.questionId);
    if (!scored(a) || !mine || !selfScored(mine)) continue;
    const f = facetOf(a);
    by.set(f, [...(by.get(f) ?? []), itemAgreement(mine.level, a.level)]);
    n++;
  }
  const rate = mean([...by.values()].map(xs => mean(xs)!));
  return rate === null ? null : { rate, n };
}

/** 전체 일치율: 친구별 일치율을 사람 단위 같은 가중치(n/(n+1), n = 그 사람이 비교된 답 수)로 평균. */
export function overallAgreement(self: SelfAnswers, sessions: readonly FriendSession[]): number | null {
  let ws = 0, w = 0;
  for (const s of counted(sessions)) { const p = personAgreement(self, s); if (p) { ws += weight(p.n) * p.rate; w += weight(p.n); } }
  return w ? ws / w : null;
}

// ── 개수 · 열림 단계 ─────────────────────────────────────

/** 문항별로 모인 친구 답 수(잘 모르겠어요 · 주인 기기 · 옛 버전 제외). */
export function answerCounts(sessions: readonly FriendSession[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const s of counted(sessions)) for (const a of s.answers) if (scored(a)) out.set(a.questionId, (out.get(a.questionId) ?? 0) + 1);
  return out;
}
export function facetAnswerCounts(sessions: readonly FriendSession[]): Record<FacetId, number> {
  const out = Object.fromEntries(FACETS.map(f => [f.id, 0])) as Record<FacetId, number>;
  for (const [id, n] of answerCounts(sessions)) out[QUESTION_BY_ID.get(id)!.facet] += n;
  return out;
}
export const friendAnswerTotal = (sessions: readonly FriendSession[]): number => [...answerCounts(sessions).values()].reduce((s, n) => s + n, 0);
/** 주인이 끝낸 친구 테스트(① · ② · ③): 비교용 답(mergeDone — 끝낸 테스트의 답만 모은다)에 그 테스트 문항이 지금 판으로 다 있는 것. */
export const ownerTests = (self: SelfAnswers): TestId[] => FRIEND_TEST_IDS.filter(t => selfTestAnswered(self, t));
/**
 * 친구에게 열린 면(FREE-01 §4): 주인이 끝낸 친구 테스트의 면. 묶음 · 「다 열림」 · 남은 개수가 같이 쓴다.
 * 테스트 단위다(일부만 답한 테스트는 열지 않는다). 문장이 바뀌어 주인이 지금 판으로 다 답하지 않은 테스트도 뺀다.
 */
export function friendFacets(self: SelfAnswers): readonly FacetId[] {
  return ownerTests(self).flatMap(t => testOf(t).facets);
}
/** 전체 비교까지 남은 개수: 열린 면 각각 6개(FACET_OPEN_ANSWERS)까지 모자란 답의 합. 0이면 열림. */
export function remainingToFull(sessions: readonly FriendSession[], facets: readonly FacetId[] = MAIN_FACETS): number {
  const c = facetAnswerCounts(sessions);
  return facets.reduce((s, f) => s + Math.max(0, FACET_OPEN_ANSWERS - c[f]), 0);
}
/** 답한 사람(1개 이상) 수, 친밀도별 사람 수. */
export function people(sessions: readonly FriendSession[]): { total: number; byCloseness: Record<Closeness, number> } {
  const byCloseness: Record<Closeness, number> = { 1: 0, 2: 0, 3: 0 };
  let total = 0;
  for (const s of counted(sessions)) if (s.answers.some(scored)) { total++; byCloseness[s.closeness]++; }
  return { total, byCloseness };
}

export type OpenState = {
  answers: number; remaining: number;
  words: boolean; // 첫 묶음 뒤: 싱크로율 · 친구 단어(테스트 하나라도)
  synced: TestId[]; // 첫 묶음 답이 모인 테스트(그 테스트 문항 친구 답 ≥ 첫 묶음 크기)
  facets: FacetId[]; // 성향별 비교가 열린 면(그 면 친구 답 6개 이상)
  full: boolean; // 열린 면이 모두 6개 이상: 남이 본 나 이름 · 유머 · 맞춤 · 조하리 · 가까운 관계까지
  fullAt: number; // 전체가 열리는 개수(열린 면 수 × 6)
  closenessGroups: Closeness[]; // 3명 이상인 친밀도 묶음
  closer: boolean; // 「가까울수록 보이는 나」: 아는 사이 · 가까운 사이 둘 다 3명 이상
};
/** facets = 그 주인에게 열린 면(friendFacets — 테스트 하나만 보려면 그 테스트 면만). */
export function openState(sessions: readonly FriendSession[], facets: readonly FacetId[] = MAIN_FACETS): OpenState {
  const fc = facetAnswerCounts(sessions), answers = facets.reduce((n, f) => n + fc[f], 0), remaining = remainingToFull(sessions, facets);
  const tests = FRIEND_TEST_IDS.filter(t => testOf(t).facets.some(f => facets.includes(f)));
  const synced = tests.filter(t => testOf(t).facets.filter(f => facets.includes(f)).reduce((n, f) => n + fc[f], 0) >= firstRoundSize(t));
  const by = people(sessions).byCloseness;
  const closenessGroups = ([1, 2, 3] as const).filter(c => by[c] >= GROUP_MIN_PEOPLE);
  return {
    answers, remaining, words: synced.length > 0, synced, facets: facets.filter(f => fc[f] >= FACET_OPEN_ANSWERS), full: facets.length > 0 && remaining === 0,
    fullAt: facets.length * FACET_OPEN_ANSWERS, closenessGroups, closer: by[1] >= GROUP_MIN_PEOPLE && by[3] >= GROUP_MIN_PEOPLE,
  };
}

// ── 문항 배정 · 순서 ─────────────────────────────────────

/** 위아래 순서(a 먼저 / b 먼저). 문항마다 섞고 같은 사람에게는 늘 같다. */
export const optionOrder = (seed: string, questionId: string): readonly ["a", "b"] | readonly ["b", "a"] => (hash32(`${seed}:opt:${questionId}`) & 1 ? ["b", "a"] : ["a", "b"]);
/** 한 성향 화면의 문항 순서(사람마다 고정 — 내 화면 · 친구 화면이 같이 쓴다). */
export const facetQuestions = (f: FacetId, seed: string): Question[] => seededShuffle(questionsOf(f), `${seed}:page:${f}`);

const leftIn = (f: FacetId, asked: ReadonlySet<string>) => questionsOf(f).filter(q => !asked.has(q.id));
/** 이 친구가 일부만 받은 성향(옛 친구 — 예전 면마다 5문항을 받아 새로 붙은 3문항이 남음): 다음 묶음에서 먼저 이어서 받는다. */
const started = (f: FacetId, asked: ReadonlySet<string>) => { const n = leftIn(f, asked).length; return n > 0 && n < questionsOf(f).length; };
/** 다음 묶음 성향 후보의 첫 기준: 이어서 받을 성향 먼저(0) · 처음 받을 성향(1). */
const startedFirst = (asked: ReadonlySet<string>) => (a: FacetId, b: FacetId) => Number(!started(a, asked)) - Number(!started(b, asked));
/** 이 친구가 그 테스트에서 다 받은 성향 수. */
const askedFacets = (t: TestId, asked: ReadonlySet<string>) => testOf(t).facets.filter(f => !leftIn(f, asked).length).length;
/** 묶음 끝 누적 성향 수(① [4, 7] · ② [3, 6] · ③ [5]). */
const roundEnds = (t: TestId) => testOf(t).rounds.reduce<number[]>((out, k) => [...out, (out.at(-1) ?? 0) + k], []);
/** 다음 묶음의 성향 수(0이면 그 테스트에 더 낼 문항 없음). 다 받은 성향 수가 묶음 끝과 어긋나면(문장이 바뀐 성향 등) 다음 끝까지. */
export function nextRoundFacets(t: TestId, asked: ReadonlySet<string>): number {
  const todo = testOf(t).facets.filter(f => leftIn(f, asked).length).length;
  // ④ 나만 아는 나는 친구 묶음이 없다(rounds []).
  if (!todo || !testOf(t).rounds.length) return 0;
  const d = askedFacets(t, asked), end = roundEnds(t).find(e => e > d) ?? testOf(t).facets.length;
  return Math.max(1, Math.min(todo, end - d));
}
/**
 * 친구 한 묶음(FREE-01 §4): 그 테스트에서 이 친구가 아직 안 받은 성향 중 다음 묶음 수만큼 — 성향 단위(그 성향 문항을 한 번에).
 * 고르기: 이 친구가 일부만 받은 성향(옛 친구) 먼저, 그다음 주인에게 친구 답이 덜 모인 성향부터(같으면 시드 순) — 여러 친구가 첫 묶음만 해도 성향마다 답이 고르게 모인다.
 * 화면 순서 = 표 순서(한 화면에 한 성향), 성향 안은 시드로 섞는다. asked = 이 친구가 이미 받은 문항.
 */
export function pickRound(opts: { test: TestId; asked: ReadonlySet<string>; counts: ReadonlyMap<string, number>; seed: string }): Question[] {
  const t = testOf(opts.test), k = nextRoundFacets(opts.test, opts.asked);
  const total = (f: FacetId) => questionsOf(f).reduce((s, q) => s + (opts.counts.get(q.id) ?? 0), 0), tie = (f: FacetId) => hash32(`${opts.seed}:facet:${opts.test}:${f}`);
  const chosen = t.facets.filter(f => leftIn(f, opts.asked).length).sort((a, b) => startedFirst(opts.asked)(a, b) || total(a) - total(b) || tie(a) - tie(b)).slice(0, k);
  return t.facets.filter(f => chosen.includes(f)).flatMap(f => facetQuestions(f, opts.seed).filter(q => !opts.asked.has(q.id)));
}
/**
 * 다음 묶음 문항 수(「24개 더 답하기」 글) = pickRound가 낼 성향들의 남은 문항 합. 0이면 더 낼 문항 없음.
 * 같은 무리(이어서 / 처음) 안에서 어느 성향이 뽑힐지는 주인 쪽 답 수에 달렸지만, 무리 안 남은 수는 같다(처음 = 성향 문항 전부 · 옛 친구 이어서 = 새로 붙은 3).
 */
export function nextRoundSize(t: TestId, asked: ReadonlySet<string>): number {
  const k = nextRoundFacets(t, asked);
  return testOf(t).facets.filter(f => leftIn(f, asked).length).sort(startedFirst(asked)).slice(0, k).reduce((n, f) => n + leftIn(f, asked).length, 0);
}
/** 그 테스트에서 친구에게 더 낼 문항이 남았나. */
export const canAskMore = (t: TestId, asked: ReadonlySet<string>): boolean => nextRoundFacets(t, asked) > 0;
/** 그 테스트에서 이 친구가 끝낸 묶음 수. */
export const testRounds = (t: TestId, asked: ReadonlySet<string>): number => { const d = askedFacets(t, asked); return roundEnds(t).filter(e => e <= d).length; };
/** 받은 문항 → 끝낸 묶음 수(테스트 합 — 저장 칸 rounds, 최대 5). 친구 화면 응답의 stage도 이 값. */
export const friendRounds = (asked: ReadonlySet<string>): number => FRIEND_TEST_IDS.reduce((n, t) => n + testRounds(t, asked), 0);

// ── 해석 ────────────────────────────────────────────────

/**
 * 구간 함수 하나(REDESIGN-03 v4 1장): 화면에 보이는 반올림 정수 x로 기운 쪽을 정한다 — x ≥ 50이면 높은 쪽 x%, 아니면 낮은 쪽 (100−x)%.
 * 기운 쪽 % 50~59 = 균형(balance) · 60~79 = 조금(slight) · 80~100 = 뚜렷(clear). 거울값은 거울 구간이다(leanOf(v)와 leanOf(100−v)는 쪽만 반대).
 * 균형 칩 · 유형 칩 · 2.2 H/L/M · 뱅크 5구간 · 대표 결 · MBTI 「약함」이 모두 이 함수를 쓴다.
 */
export type LeanBand = "balance" | "slight" | "clear";
export function leanOf(v: number): { high: boolean; pct: number; band: LeanBand } {
  const x = Math.round(v), high = x >= 50, pct = high ? x : 100 - x;
  return { high, pct, band: pct >= 80 ? "clear" : pct >= 60 ? "slight" : "balance" };
}
/** 5구간(leanOf로): 0 = 낮은 쪽 뚜렷(0~20) · 1 = 낮은 쪽 조금(21~40) · 2 = 균형(41~59) · 3 = 높은 쪽 조금(60~79) · 4 = 높은 쪽 뚜렷(80~100). */
export const band = (score: number): 0 | 1 | 2 | 3 | 4 => {
  const l = leanOf(score);
  return l.band === "balance" ? 2 : l.high ? (l.band === "clear" ? 4 : 3) : l.band === "clear" ? 0 : 1;
};
export const differs = (self: number, others: number): boolean => Math.abs(self - others) >= DIFF_POINTS;
/** 「친구들 사이에서도 갈렸어요」(결정 37): 그 면에 3문항 이상 답한 친구가 2명 이상이고, 그들 점수(반올림) 사이가 25점 넘게 벌어졌을 때만. */
export const SPLIT_MIN_ANSWERS = 3;
export function friendsSplitAmong(sessions: readonly FriendSession[], f: FacetId): boolean {
  const scores = counted(sessions).map(s => personFacets(s).get(f)).filter((x): x is { score: number; n: number } => !!x && x.n >= SPLIT_MIN_ANSWERS).map(x => Math.round(x.score));
  return scores.length >= 2 && Math.max(...scores) - Math.min(...scores) > SPLIT_POINTS;
}

export type AttachmentType = "secure" | "anxious" | "avoidant" | "fearful";
export const ATTACHMENT_LABEL: Readonly<Record<AttachmentType, string>> = { secure: "안정형", anxious: "불안형", avoidant: "회피형", fearful: "불안-회피형" };
/** 지도 값 구분(REDESIGN-03 v4 2.2 — leanOf 하나로, 반올림 값): H = 60 이상, L = 40 이하, M = 41~59(균형). */
export type Pole = "H" | "M" | "L";
export const poleOf = (v: number): Pole => { const l = leanOf(v); return l.band === "balance" ? "M" : l.high ? "H" : "L"; };
/**
 * 지도 유형 판정. type null = 둘 다 M(「균형」 — R6 21.13, 예전 「가운데」). near = 하나만 M.
 * alt = 하나만 M일 때 그 균형 띠에 닿은 다른 칸(M 면을 H로 센 칸) — 화면 이름 「type · alt 사이」(R7 22.1). type 값은 그대로다.
 */
export type MapType<T extends string> = { type: T | null; near: boolean; alt?: T };
type Cell = { x: boolean; y: boolean };
/**
 * 두 면 → 2×2 칸(true = 높은 쪽 H). 하나가 M이면 M은 H가 아닌 것으로 센다(REDESIGN-03 v3 2.2 · 유료 K6) — 유형은 어느 면이 H인지로 정한다.
 * alt는 그 M 면을 H로 센 이웃 칸(균형 띠를 사이에 둔 두 칸).
 * 예: 확인 33 · 거리 40 → 안정형, 확인 33 · 거리 47 → 안정형 · 회피형 사이, 확인 55 · 거리 70 → 회피형 · 불안-회피형 사이, 얻기 80 · 지키기 53 → 공격형 · 전천후 사이.
 */
function quadrant(x: number, y: number): (Cell & { near: boolean; alt: Cell | null }) | null {
  const px = poleOf(x), py = poleOf(y);
  if (px === "M" && py === "M") return null;
  const c = { x: px === "H", y: py === "H" };
  return { ...c, near: px === "M" || py === "M", alt: px === "M" ? { x: true, y: c.y } : py === "M" ? { x: c.x, y: true } : null };
}
const mapType = <T extends string>(q: ReturnType<typeof quadrant>, cell: (c: Cell) => T): MapType<T> =>
  !q ? { type: null, near: false } : q.alt ? { type: cell(q), near: true, alt: cell(q.alt) } : { type: cell(q), near: false };
/** 가까운 관계 4유형: 확인 × 거리. LL 안정 · HL 불안 · LH 회피 · HH 불안-회피. */
export function attachment(check: number, dist: number): MapType<AttachmentType> {
  return mapType(quadrant(check, dist), c => (c.x ? (c.y ? "fearful" : "anxious") : c.y ? "avoidant" : "secure"));
}
export type FocusType = "attack" | "defend" | "allround" | "easy";
export const FOCUS_LABEL: Readonly<Record<FocusType, string>> = { attack: "공격형", defend: "수비형", allround: "전천후", easy: "유유자적" };
/** 얻기 × 지키기 4칸: 얻기만 H 공격 · 지키기만 H 수비 · 둘 다 H 전천후 · 둘 다 L 유유자적. */
export function focusType(gain: number, guard: number): MapType<FocusType> {
  return mapType(quadrant(gain, guard), c => (c.x ? (c.y ? "allround" : "attack") : c.y ? "defend" : "easy"));
}
/** 지도 유형 글자(화면 이름): 「균형」(둘 다 41~59 — 띠 이름 leanOf 균형과 같은 말, R6 21.13) · 「회피형 · 불안-회피형 사이」(하나만 균형 — R7 22.1) · 「수비형」. */
export const mapTypeLabel = <T extends string>(r: MapType<T>, labels: Readonly<Record<T, string>>): string =>
  r.type === null ? "균형" : r.alt ? `${labels[r.type]} · ${labels[r.alt]} 사이` : labels[r.type];
/** 유머 대표 스타일: 4면 중 가장 높은 면(같으면 표 순서). */
export function humorStyle(scores: Partial<Record<FacetId, number | null>>): FacetId | null {
  let best: FacetId | null = null;
  for (const f of HUMOR_FACETS) { const s = scores[f]; if (s != null && (best === null || s > scores[best]!)) best = f; }
  return best;
}
export const HUMOR_LABEL: Readonly<Partial<Record<FacetId, string>>> = { mood: "분위기형", cope: "회복형", tease: "풍자형", selfdp: "자학형" };
/** 유머 대표 스타일 글자: 가장 높은 값(반올림)이 59 이하이면 「골고루」. 4면이 다 없으면 null. */
export function humorLabel(scores: Partial<Record<FacetId, number | null>>): string | null {
  if (HUMOR_FACETS.some(f => scores[f] == null)) return null;
  const best = humorStyle(scores)!;
  return Math.round(scores[best]!) <= 59 ? "골고루" : HUMOR_LABEL[best]!;
}

// ── 이름 ────────────────────────────────────────────────

export type GyeolName = { text: string; noun: { facet: FacetId; side: "high" | "low" } | null; phrase: { facet: FacetId; side: "high" | "low"; pick: 0 | 1 } | null };
/**
 * 이름: 기본 10면 중 50에서 가장 먼 면 → 명사, 두 번째로 먼 면 → 앞 구절. 모든 면이 50±15 안이면 균형가.
 * 구절 ① · ② 선택은 사람(seed)마다 고정. 같은 거리면 사람 씨앗으로 가른다(R7 22.2a — 예전 표 순서는 앞 면(사교)이 늘 이겨 명사가 기울었다).
 * 거리는 0.01 단위로 견준다 — 소수 오차 때문에 같은 거리(예: 73.4와 26.6)가 늘 한쪽(높은 쪽)으로 갈리던 것을 동점으로 본다.
 * 같은 사람 · 같은 점수면 늘 같은 이름이다. 10면이 다 없으면 null.
 */
export function nameOf(scores: Partial<Record<FacetId, number | null>>, seed: string): GyeolName | null {
  const list = BASE_FACETS.map(f => ({ f, s: scores[f], d: Math.round(Math.abs((scores[f] ?? 50) - 50) * 100), tie: hash32(`${seed}:rank:${f}`) }));
  if (list.some(x => x.s == null)) return null;
  const ranked = [...list].sort((x, y) => y.d - x.d || x.tie - y.tie || BASE_FACETS.indexOf(x.f) - BASE_FACETS.indexOf(y.f));
  if (Math.abs(ranked[0].s! - 50) <= 15) return { text: BALANCED_NAME, noun: null, phrase: null };
  const side = (s: number): "high" | "low" => (s >= 50 ? "high" : "low");
  const n = ranked[0], p = ranked[1], nSide = side(n.s!), pSide = side(p.s!);
  const hashed = (hash32(`${seed}:phrase:${p.f}:${pSide}`) & 1) as 0 | 1;
  // 어색한 3쌍(NAME_AVOID)은 같은 면 · 같은 쪽의 다른 구절로 돌린다(R4 답 1).
  const avoid = NAME_AVOID.some(a => a.phrase[0] === p.f && a.phrase[1] === pSide && a.phrase[2] === hashed && a.noun[0] === n.f && a.noun[1] === nSide);
  const pick = (avoid ? 1 - hashed : hashed) as 0 | 1;
  const text = `${NAME_DICT[p.f]![pSide].phrases[pick]} ${NAME_DICT[n.f]![nSide].noun}`;
  return { text, noun: { facet: n.f, side: nSide }, phrase: { facet: p.f, side: pSide, pick } };
}
/** 남이 본 나 점수 표(이름 · 비교용). */
export const othersScoreMap = (o: Partial<Record<FacetId, OthersFacet>>): Partial<Record<FacetId, number>> =>
  Object.fromEntries(Object.entries(o).map(([f, v]) => [f, v!.score]));

// ── MBTI 비교 ────────────────────────────────────────────

export const MBTI_TYPES = ["ISTJ", "ISFJ", "INFJ", "INTJ", "ISTP", "ISFP", "INFP", "INTP", "ESTP", "ESFP", "ENFP", "ENTP", "ESTJ", "ESFJ", "ENFJ", "ENTJ"] as const;
export type Mbti = typeof MBTI_TYPES[number];
/** 글자 → [면, 그 글자가 100% 쪽인가]. E-사교 높음, N-상상 높음, F-공감 높음, J-계획 높음. */
export const MBTI_AXIS: Readonly<Record<string, readonly [FacetId, boolean]>> = {
  E: ["soc", true], I: ["soc", false], N: ["imag", true], S: ["imag", false], F: ["emp", true], T: ["emp", false], J: ["plan", true], P: ["plan", false],
};
/** 네 면 → 네 글자(REDESIGN-03 3D). 사교 → E/I, 상상 → N/S, 공감 → F/T, 계획 → J/P. 반올림 값 50 이상이면 높은 쪽 글자. 넷 중 하나라도 없으면 null. */
export const MBTI_ROWS = [["E", "I"], ["N", "S"], ["T", "F"], ["J", "P"]] as const;
export const MBTI_FACET_OF_ROW: readonly FacetId[] = ["soc", "imag", "emp", "plan"];
export function mbtiLetter(row: number, v: number): string {
  const [x, y] = MBTI_ROWS[row], hi = MBTI_AXIS[x][1] ? x : y, lo = hi === x ? y : x;
  return Math.round(v) >= 50 ? hi : lo;
}
export function mbtiFromFacets(values: Partial<Record<FacetId, number | null | undefined>>): string | null {
  const vs = MBTI_FACET_OF_ROW.map(f => values[f]);
  return vs.every((v): v is number => v != null) ? vs.map((v, i) => mbtiLetter(i, v)).join("") : null;
}

// ── 단어 ────────────────────────────────────────────────

/** 칩 순서(그 테스트 묶음을 사람마다 섞음, 같은 사람은 늘 같음). 값은 WORD_LIST 번호. ④는 단어가 없다. */
export const wordOrder = (seed: string, t: TestId): number[] => seededShuffle(WORD_LIST.flatMap((_, i) => (WORD_TEST[i] === t ? [i] : [])), `${seed}:words:${t}`);
/** 그 테스트 묶음에서 서로 다른 3개. */
export const validWords = (picks: readonly number[], t: TestId): boolean =>
  t !== 4 && picks.length === WORD_PICK && new Set(picks).size === WORD_PICK && picks.every(i => Number.isInteger(i) && i >= 0 && i < WORD_LIST.length && WORD_TEST[i] === t);
/** 친구 단어 빈도(주인 기기 제외). 많은 순, 같으면 번호 순. */
export function wordFrequency(picks: readonly { ownerDevice?: boolean; words: readonly number[] }[]): { word: number; count: number }[] {
  const c = new Map<number, number>();
  for (const p of picks) if (!p.ownerDevice) for (const w of p.words) c.set(w, (c.get(w) ?? 0) + 1);
  return [...c].map(([word, count]) => ({ word, count })).sort((a, b) => b.count - a.count || a.word - b.word);
}

// ── 측정 스냅샷(유료 연결부 1) ─────────────────────────────

/** 2(2026-11-30, 유료 연결부 1번 변경): 면마다 친구 점수 폭(spread)과 「친구들 사이에서도 갈림」(split, 결정 37)을 더했다. 1은 readSnapshot이 그대로 읽는다. */
export const SNAPSHOT_SCHEMA = 2;
type SnapshotBody = {
  userId: string;
  attempt: number;
  measuredAt: string;
  itemVersions: Record<string, number>;
  self: Record<FacetId, number | null>;
  others: Partial<Record<FacetId, number>>;
  answersByFacet: Record<FacetId, number>;
  people: number;
  peopleByCloseness: Record<Closeness, number>;
  selfWords: number[];
  friendWords: { word: number; count: number }[];
  mbti: Mbti | null;
};
/** schema 1(2026-11-30 이전 행). */
export type MeasureSnapshotV1 = SnapshotBody & { schema: 1 };
/**
 * 유료가 읽는 측정 스냅샷. 다시 하기 · 호 발행마다 새로 만들고 이전 것은 보관한다. 유료 리포트는 발행 때 쓴 스냅샷 id를 기록한다.
 * spread: 그 면에 답한 친구들 점수의 최대 − 최소(한 명이면 0). split: 결정 37 판정. 친구 답이 없는 면은 둘 다 없다.
 */
export type MeasureSnapshot = SnapshotBody & { schema: 2; spread: Partial<Record<FacetId, number>>; split: Partial<Record<FacetId, boolean>> };
/** 저장된 스냅샷 읽기: 1 · 2 모두 받는다. 1에는 spread · split이 없어서 null로 준다. 모르는 꼴이면 null. */
export function readSnapshot(data: unknown): (SnapshotBody & { schema: 1 | 2; spread: MeasureSnapshot["spread"] | null; split: MeasureSnapshot["split"] | null }) | null {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const d = data as Record<string, unknown>;
  if ((d.schema !== 1 && d.schema !== 2) || typeof d.userId !== "string" || typeof d.attempt !== "number" || !d.self || typeof d.self !== "object") return null;
  const body = d as unknown as SnapshotBody & { schema: 1 | 2 };
  if (d.schema === 1) return { ...body, spread: null, split: null };
  const v2 = d as unknown as Partial<MeasureSnapshot>;
  return { ...body, spread: v2.spread ?? {}, split: v2.split ?? {} };
}
/**
 * MEASURE-01 테스트 표시(유료 INT-5 — docs/mirror/record-contract): schema 2 꼴은 그대로 두고 칸을 더한다(옛 리더는 모르는 칸을 읽지 않는다).
 *  - tests.done = 끝낸 테스트(1 ① · 2 ② · 3 ③ · 4 나만 아는 나). 끝내지 않은 테스트의 면은 self가 null이다.
 *  - tests.words = 테스트마다 내 단어(WORD_LIST 번호 0~46), tests.friendWords = 테스트마다 친구 단어 빈도.
 *  - selfWords · friendWords(옛 칸)는 WORDS 40개 번호(0~39)만 — 옛 리더가 WORDS[i]로 읽어도 깨지지 않게. 새 단어 7개(40~46)는 tests에만.
 */
export type SnapshotTests = { tests: { v: 1; done: TestId[]; words: Partial<Record<1 | 2 | 3, number[]>>; friendWords: Partial<Record<1 | 2 | 3, { word: number; count: number }[]>> } };
export function buildSnapshot(input: {
  userId: string; attempt: number; measuredAt: string; self: SelfAnswers; sessions: readonly FriendSession[];
  selfWords: readonly number[]; friendWords: readonly { ownerDevice?: boolean; words: readonly number[] }[]; mbti: Mbti | null; tests?: readonly TestId[];
}): MeasureSnapshot & SnapshotTests {
  const others = othersScores(input.sessions), p = people(input.sessions);
  const spread: MeasureSnapshot["spread"] = {}, split: MeasureSnapshot["split"] = {};
  for (const [f, o] of Object.entries(others) as [FacetId, OthersFacet][]) { spread[f] = o.spread; split[f] = friendsSplitAmong(input.sessions, f); }
  const done = [...(input.tests ?? testsDone(input.self, input.selfWords))].sort((a, b) => a - b), freq = wordFrequency(input.friendWords), old = (i: number) => i < WORDS.length;
  const words: SnapshotTests["tests"]["words"] = {}, friendWords: SnapshotTests["tests"]["friendWords"] = {};
  for (const t of [1, 2, 3] as const) {
    const mine = testWords(input.selfWords, t), theirs = freq.filter(w => WORD_TEST[w.word] === t);
    if (mine.length) words[t] = mine;
    if (theirs.length) friendWords[t] = theirs;
  }
  return {
    schema: SNAPSHOT_SCHEMA, userId: input.userId, attempt: input.attempt, measuredAt: input.measuredAt,
    itemVersions: Object.fromEntries(QUESTIONS.map(q => [q.id, q.version])),
    self: selfScores(input.self), others: othersScoreMap(others), answersByFacet: facetAnswerCounts(input.sessions),
    people: p.total, peopleByCloseness: p.byCloseness, selfWords: input.selfWords.filter(old), friendWords: freq.filter(w => old(w.word)), mbti: input.mbti, spread, split,
    tests: { v: 1, done, words, friendWords },
  };
}

/** 은하 시드: 내 은하는 사용자, 친구 은하는 그 세션 고유값. 다시 그려도 같다. */
export const galaxySeed = (key: string): number => hash32(`mirror-galaxy:${key}`);
