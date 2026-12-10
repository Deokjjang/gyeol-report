/**
 * 「남이 본 나」 v2 측정 엔진(docs/mirror/SPEC.md 「측정 설계」 · 「친구 흐름」 · 「기록과 결 보고서」 · 「이름 사전」). 순수 함수만 둔다.
 * 답은 레벨 0~3(그 면 100% 쪽으로 기운 정도)으로 저장한다. 점수 = 0 · 33 · 67 · 100. null = 옛 「잘 모르겠어요」(R6에서 없앰 — 남은 시험 데이터만, 어디에도 넣지 않는다).
 */
import { BALANCED_NAME, NAME_AVOID, NAME_DICT, WORDS, WORD_PICK } from "../../data/mirror/names";
import {
  BASE_FACETS, CORE_FACETS, EXTRA_FACETS, FACETS, FACET_BY_ID, friendCurrent, HIDDEN_QUESTIONS, HUMOR_FACETS, MAIN_FACETS, QUESTIONS, QUESTION_BY_ID, questionsOf, selfCurrent,
  type FacetId, type Question,
} from "../../data/mirror/questions";
import { hash32, seededShuffle } from "./hash";

export type Level = 0 | 1 | 2 | 3;
export const LEVEL_SCORE: readonly number[] = [0, 33, 67, 100];
export type Closeness = 1 | 2 | 3;
export const CLOSENESS_LABEL: Readonly<Record<Closeness, string>> = { 1: "아는 사이", 2: "친구", 3: "가까운 사이" };

export const PER_FACET = 5;
export const ROUND_SIZE = MAIN_FACETS.length; // 17
export const MAX_ROUNDS = PER_FACET; // 한 친구 최대 85
export const SELF_MAIN_COUNT = MAIN_FACETS.length * PER_FACET; // 85
export const OPEN_STEPS = { words: 17, domains: 51, full: 85 } as const;
export const DIFF_POINTS = 20;
export const SPLIT_POINTS = 25;
export const GROUP_MIN_PEOPLE = 3;
export const DOMAIN_MIN_ANSWERS = 6;

/** 답 하나. version이 지금 문항 버전과 다르면 계산에서 빠진다(옛 답은 보관만). */
export type Answer = { questionId: string; version: number; level: Level | null };
/** 내 답: 문항 id → 답(최신 시도만). */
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

/** 내 면 점수: 그 면 5문항이 다 있을 때 평균(0~100), 아니면 null. */
export function selfScores(self: SelfAnswers): Record<FacetId, number | null> {
  const out = {} as Record<FacetId, number | null>;
  for (const f of FACETS) {
    const levels = questionsOf(f.id).map(q => self.get(q.id)).filter((a): a is Answer & { level: Level } => !!a && selfScored(a)).map(a => LEVEL_SCORE[a.level]);
    out[f.id] = levels.length === PER_FACET ? mean(levels) : null;
  }
  return out;
}
export const selfMainDone = (self: SelfAnswers): boolean => MAIN_FACETS.every(f => questionsOf(f).every(q => { const a = self.get(q.id); return !!a && selfScored(a); }));
export const selfHiddenDone = (self: SelfAnswers): boolean => HIDDEN_QUESTIONS.every(q => { const a = self.get(q.id); return !!a && selfScored(a); });
/** MAIN-02: 이 면들의 문항을 지금 판으로 다 답했나. 필수(끝내기 · 결과) = 12면 60문항, 나머지 25(유머 · 맞춤)는 따로. 점수 계산은 그대로(selfScores — 덜 답한 면은 null). */
export const selfFacetsDone = (self: SelfAnswers, facets: readonly FacetId[]): boolean => facets.every(f => questionsOf(f).every(q => { const a = self.get(q.id); return !!a && selfScored(a); }));
export const selfCoreDone = (self: SelfAnswers): boolean => selfFacetsDone(self, CORE_FACETS);
export const selfExtraDone = (self: SelfAnswers): boolean => selfFacetsDone(self, EXTRA_FACETS);
/**
 * MAIN-02 답 고정: 필수 60은 그 시도를 끝내면 고정(이름 · 결과가 그 답으로 선다). 나머지 25는 그 부분을 다 답하면 고정 — 5문항 화면 안에서는 고칠 수 있게.
 * 고정된 문항에 지금 판 답이 이미 있으면 true(SELF_DONE). 나만 아는 15는 고정하지 않는다(지금처럼 언제든 다시).
 */
export function selfAnswerLocked(q: Pick<Question, "id" | "facet" | "friend">, completed: boolean, answers: readonly Answer[]): boolean {
  if (!q.friend || !completed || !answers.some(a => a.questionId === q.id && selfCurrent(q.id, a.version))) return false;
  return CORE_FACETS.includes(q.facet) || selfExtraDone(new Map(answers.map(a => [a.questionId, a])));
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
/** 비교 분석까지 남은 개수: 17면 각각 5개까지 모자란 답의 합. 0이면 열림. */
export function remainingToFull(sessions: readonly FriendSession[]): number {
  const c = facetAnswerCounts(sessions);
  return MAIN_FACETS.reduce((s, f) => s + Math.max(0, PER_FACET - c[f]), 0);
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
  words: boolean; // 17: 친구별 일치율 · 친구 단어
  domains: string[]; // 51: 「남이 본 나」가 열린 영역(면 2개 합쳐 답 6개 이상)
  full: boolean; // 85(17면 각각 5개): 면별 전체 비교 · 남이 본 나 이름 · 유머 · 맞춤 · 조하리 · 가까운 관계
  closenessGroups: Closeness[]; // 3명 이상인 친밀도 묶음
  closer: boolean; // 「가까울수록 보이는 나」: 아는 사이 · 가까운 사이 둘 다 3명 이상
};
export function openState(sessions: readonly FriendSession[]): OpenState {
  const answers = friendAnswerTotal(sessions), remaining = remainingToFull(sessions), fc = facetAnswerCounts(sessions);
  // 51 영역은 기본 5영역(에너지 · 관계 · 일 · 생각 · 마음)만. 가까운 관계는 85와 함께 열린다(감사 R9).
  const groups = [...new Set(BASE_FACETS.map(f => FACET_BY_ID.get(f)!.group))];
  const domains = answers >= OPEN_STEPS.domains
    ? groups.filter(g => { const fs = FACETS.filter(f => f.group === g); return fs.reduce((s, f) => s + fc[f.id], 0) >= DOMAIN_MIN_ANSWERS; })
    : [];
  const by = people(sessions).byCloseness;
  const closenessGroups = ([1, 2, 3] as const).filter(c => by[c] >= GROUP_MIN_PEOPLE);
  return { answers, remaining, words: answers >= OPEN_STEPS.words, domains, full: remaining === 0, closenessGroups, closer: by[1] >= GROUP_MIN_PEOPLE && by[3] >= GROUP_MIN_PEOPLE };
}

// ── 문항 배정 · 순서 ─────────────────────────────────────

const groupOf = (q: Question): string => FACET_BY_ID.get(q.facet)!.group;
/** 같은 영역이 연달아 나오지 않게 놓는다(남은 게 가장 많은 영역부터, 같으면 섞은 순서). prev = 바로 앞 문항의 영역. */
function spread(list: readonly Question[], seed: string, prev: string | null = null): Question[] {
  const left = seededShuffle(list, seed), out: Question[] = [];
  let last = prev;
  while (left.length) {
    const count = new Map<string, number>();
    for (const q of left) count.set(groupOf(q), (count.get(groupOf(q)) ?? 0) + 1);
    let best = -1;
    for (let i = 0; i < left.length; i++) {
      if (groupOf(left[i]) === last && left.some(q => groupOf(q) !== last)) continue;
      if (best < 0 || count.get(groupOf(left[i]))! > count.get(groupOf(left[best]))!) best = i;
    }
    const [q] = left.splice(best, 1);
    out.push(q);
    last = groupOf(q);
  }
  return out;
}

/** 내 85문항 순서: 17문항씩 다섯 바퀴(바퀴마다 면 1문항씩). 같은 사람은 늘 같은 순서. */
export function selfOrder(seed: string): Question[] {
  const out: Question[] = [];
  for (let r = 0; r < PER_FACET; r++) {
    const batch = MAIN_FACETS.map(f => questionsOf(f)[r]);
    out.push(...spread(batch, `${seed}:self:${r}`, out.length ? groupOf(out[out.length - 1]) : null));
  }
  return out;
}
/** 나만 아는 나 15문항 순서(면을 번갈아). */
export function hiddenOrder(seed: string): Question[] {
  return [0, 1, 2, 3, 4].flatMap(r => seededShuffle(HIDDEN_QUESTIONS.filter(q => questionsOf(q.facet)[r] === q), `${seed}:hidden:${r}`));
}
/** 위아래 순서(a 먼저 / b 먼저). 문항마다 섞고 같은 사람에게는 늘 같다. */
export const optionOrder = (seed: string, questionId: string): readonly ["a", "b"] | readonly ["b", "a"] => (hash32(`${seed}:opt:${questionId}`) & 1 ? ["b", "a"] : ["a", "b"]);

/**
 * 친구 한 번(17문항): 면마다 1문항, 그 면에서 주인에게 답이 가장 적게 모인 문항부터(같으면 시드 순).
 * asked = 이 친구가 지금 세션에서 이미 받은 문항(답 · 잘 모르겠어요 모두). 그 면을 다 받았으면 빠진다. 같은 영역이 연달아 나오지 않게 섞는다.
 */
export function pickRound(opts: { asked: ReadonlySet<string>; counts: ReadonlyMap<string, number>; seed: string }): Question[] {
  const picked = MAIN_FACETS.flatMap(f => {
    const left = questionsOf(f).filter(q => !opts.asked.has(q.id));
    if (!left.length) return [];
    const key = (q: Question) => [opts.counts.get(q.id) ?? 0, hash32(`${opts.seed}:pick:${q.id}`)] as const;
    return [left.reduce((best, q) => { const a = key(q), b = key(best); return a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]) ? q : best; })];
  });
  return spread(picked, `${opts.seed}:round:${opts.asked.size}`);
}
/** 친구에게 더 낼 문항이 남았나(최대 85). */
export const canAskMore = (asked: ReadonlySet<string>): boolean => asked.size < SELF_MAIN_COUNT;

// ── 단계 이름 ────────────────────────────────────────────

/** 내 측정 중 17문항마다(19.3 사다리 — 실제 우주가 생긴 순서, 친구와 같은 말): 1 성운 · 2 별 · 3 별 무리 · 4 은하 · 5 거대 은하. 0은 아직(빅뱅 뒤 흩어진 빛). */
export const SELF_STAGES = ["", "성운", "별", "별 무리", "은하", "거대 은하"] as const;
export const selfStage = (answered: number): number => Math.min(5, Math.floor(answered / ROUND_SIZE));
/** 친구 몫 단계 이름(REDESIGN-01 19.3 사다리 — 15.1 · 7.3을 대신함, growth.ts LADDER와 같은 말): 17 성운 · 34 별 · 51 별 무리 · 68 은하 · 85 거대 은하. */
export const FRIEND_STAGES = ["", "성운", "별", "별 무리", "은하", "거대 은하"] as const;
export const friendStage = (asked: number): number => Math.min(5, Math.floor(asked / ROUND_SIZE));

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

/** 칩 순서(사람마다 섞음, 같은 사람은 늘 같음). 값은 WORDS 번호. */
export const wordOrder = (seed: string): number[] => seededShuffle(WORDS.map((_, i) => i), `${seed}:words`);
export const validWords = (picks: readonly number[]): boolean =>
  picks.length === WORD_PICK && new Set(picks).size === WORD_PICK && picks.every(i => Number.isInteger(i) && i >= 0 && i < WORDS.length);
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
export function buildSnapshot(input: {
  userId: string; attempt: number; measuredAt: string; self: SelfAnswers; sessions: readonly FriendSession[];
  selfWords: readonly number[]; friendWords: readonly { ownerDevice?: boolean; words: readonly number[] }[]; mbti: Mbti | null;
}): MeasureSnapshot {
  const others = othersScores(input.sessions), p = people(input.sessions);
  const spread: MeasureSnapshot["spread"] = {}, split: MeasureSnapshot["split"] = {};
  for (const [f, o] of Object.entries(others) as [FacetId, OthersFacet][]) { spread[f] = o.spread; split[f] = friendsSplitAmong(input.sessions, f); }
  return {
    schema: SNAPSHOT_SCHEMA, userId: input.userId, attempt: input.attempt, measuredAt: input.measuredAt,
    itemVersions: Object.fromEntries(QUESTIONS.map(q => [q.id, q.version])),
    self: selfScores(input.self), others: othersScoreMap(others), answersByFacet: facetAnswerCounts(input.sessions),
    people: p.total, peopleByCloseness: p.byCloseness, selfWords: [...input.selfWords], friendWords: wordFrequency(input.friendWords), mbti: input.mbti, spread, split,
  };
}

/** 은하 시드: 내 은하는 사용자, 친구 은하는 그 세션 고유값. 다시 그려도 같다. */
export const galaxySeed = (key: string): number => hash32(`mirror-galaxy:${key}`);
