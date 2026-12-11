/**
 * 결 리포트 결과지(REDESIGN-03, 무료): 숫자 · 근거 사실 · 짧은 유형 이름. 순수 함수.
 * 측정 계산 · 열림 단계(첫 묶음 → 싱크로율 · 성향 친구 답 6 → 성향별 비교, MEASURE-01) · 3명 규칙은 measure.ts 그대로다. 이 파일은 보이는 꼴(leanLabel) · 유형 칩 · 단계별 노출 · 글 출력 · 자동 점검만 정한다.
 * 문장은 뱅크의 결론 칸(facets.*.bands.*.conclusion · facets.*.gap.*.conclusion)만 쓴다. 해설 칸(장면 · interpret · strength · direct · tip)은 0개(유료 재료).
 * 같은 모델(ResultSheet)을 화면(Record.tsx)과 글 출력(sheetToText · reports-20)이 그린다. 판정은 모두 화면에 보이는 반올림 정수로 한다.
 */
import { NAME_DICT, WORD_LIST } from "../../data/mirror/names";
import { FACETS, FACET_BY_ID, FACET_TEST, FRIEND_TEST_IDS, HUMOR_FACETS, firstRoundSize, friendCurrent, questionsOf, selfCurrent, testOf, type FacetId, type Question, type TestId } from "../../data/mirror/questions";
import { BANNED, C, C_DROPPED, NAME_ADDON, NAME_LINE, NAME_LINE_AVOID, type Band5, type Variant } from "../../data/mirror/reportBank";
import type { CardState } from "./card";
import { hash32 } from "./hash";
import {
  ATTACHMENT_LABEL, attachment, counted, facetAnswerCounts, FACET_OPEN_ANSWERS, FOCUS_LABEL, focusType, friendFacets, humorLabel, mapTypeLabel, MBTI_FACET_OF_ROW, MBTI_ROWS, mbtiFromFacets, mbtiLetter, nameOf, openState,
  band, leanOf, othersScoreMap, othersScores, overallAgreement, people, poleOf, selfScores, testWords, wordFrequency, type Closeness, type FriendSession, type GyeolName, type Level, type Mbti, type SelfAnswers,
} from "./measure";

export type Stage = "solo" | "words" | "domains" | "full";
export const STAGE_RANK: Readonly<Record<Stage, number>> = { solo: 0, words: 1, domains: 2, full: 3 };
/** 단계 이름은 저장 칸(mirror_report_issues.stage) 그대로: domains = 성향별 비교가 하나라도 열림(MEASURE-01 — 예전 영역 60). */
const stageOf = (st: ReturnType<typeof openState>): Stage => (st.full ? "full" : st.facets.length ? "domains" : st.words ? "words" : "solo");

/**
 * 뱅크 5구간 칸(measure.ts band — 구간 함수 leanOf 하나, REDESIGN-03 v4 1장). 칸 이름은 뱅크 키 그대로지만 범위는 거울 구간이다:
 * "0-19" = 0~20 · "20-39" = 21~40 · "40-59" = 41~59 · "60-79" = 60~79 · "80-100" = 80~100.
 */
const BAND5_KEYS: readonly Band5[] = ["0-19", "20-39", "40-59", "60-79", "80-100"];
export const band5 = (s: number): Band5 => BAND5_KEYS[band(s)];
/** 「균형」 = 기운 쪽 % 50~59(반올림 값 41~59, leanOf). */
export const isMid = (s: number): boolean => leanOf(s).band === "balance";
const DIFF = 20;
const fname = (f: FacetId) => FACET_BY_ID.get(f)!.name;

// ── 1장 표기 · 2.1 유형 칩 ─────────────────────────────────

export type Lean = { text: string; balanced: boolean; high: boolean; pct: number };
/** 기운 쪽 + %: v ≥ 50 → 높은 쪽 이름 v%, v < 50 → 낮은 쪽 이름 (100−v)%. 기운 쪽 % 50~59는 balanced(leanOf). */
export function lean(f: FacetId, v: number): Lean {
  const l = leanOf(v), facet = FACET_BY_ID.get(f)!;
  return { text: `${l.high ? facet.high : facet.low} ${l.pct}%`, balanced: l.band === "balance", high: l.high, pct: l.pct };
}
/** 화면 · 카드 · 결과지의 유일한 숫자 표기(REDESIGN-03 1장): 「사람 속에서 충전 74%」 · 「균형 · 사람 속에서 충전 53%」. */
export const leanLabel = (f: FacetId, v: number): string => { const l = lean(f, v); return l.balanced ? `균형 · ${l.text}` : l.text; };

/** 면마다 극 이름(2.1, 설계자 제안). 확인 · 거리 · 유머 4면 · 얻기 · 지키기는 지도 유형(2.2)으로만 말한다. */
export const TYPE_NAME: Readonly<Partial<Record<FacetId, readonly [string, string]>>> = {
  soc: ["사교형", "혼자 충전형"], lead: ["리더형", "조력형"], emp: ["공감형", "해결형"], trust: ["믿음형", "확인형"], plan: ["계획형", "즉흥형"], drive: ["추진형", "여유형"],
  imag: ["상상형", "현실형"], inq: ["탐구형", "실전형"], emo: ["표현형", "차분형"], worry: ["대비형", "돌파형"], adapt: ["카멜레온형", "한결형"], sense: ["섬세형", "무던형"],
};
/** 유형 칩(leanOf): 기운 쪽 % 60 이상이면 그 쪽 이름(60 이상 높은 쪽 · 40 이하 낮은 쪽) · 41~59 「균형」. 이름이 없는 면은 null. */
export function typeChip(f: FacetId, v: number): string | null {
  const n = TYPE_NAME[f];
  if (!n) return null;
  const l = leanOf(v);
  return l.band === "balance" ? "균형" : l.high ? n[0] : n[1];
}

// ── 결과지 모델 ────────────────────────────────────────────

export const MBTI_NOTE = "내 답 · 친구 답 유형은 결리포트 문항의 네 면으로 계산한 거예요. 공식 MBTI 검사 결과는 아니에요.";
/**
 * 19.10 리포트 배너(H 다리 카드를 대신함): 결과지 맨 아래 하나(설정 「내 리포트」가 비었을 때도). 누르면 준비 중인 갈래 시트.
 * 상품 · 결제 화면으로 가지 않고 알림 신청도 없다(유료가 열리면 상품 화면으로 잇도록 바꾼다).
 */
/**
 * 리포트 배너(21.7 — 19.10을 대신한다): 누르는 동작 · 시트 없음, 우리 책 표지 모양. 지금 본 결과(내가 본 나 · 남이 본 나)까지 묶어 한 권으로 읽는 책이
 * 곧 나온다는 것과 여러 권이 나온다는 것을 함께 보인다(눈도장). 시안은 A(표지 한 권)로 정했다(R7 22.8-17).
 */
export const COMING_SOON = {
  tag: "COMING SOON", title: "나의 모든 결, 한 권으로",
  line: "지금 본 결과(내가 본 나 · 남이 본 나)에 사주 · 자미두수 · MBTI를 더해 한 권으로 읽는 책",
  more: "여러 권이 곧 나와요",
} as const;
/** 문항 버전이 바뀌어 내 점수가 없는 면(감사 F3). */
export const STALE_LINE = "바뀐 질문에 다시 답하면 열려요.";
/** 아직 끝내지 않은 테스트의 성향(MEASURE-01 — 테스트마다 따로 한다). 기록 화면은 끝낸 테스트만 보여서 저장용 전체 결과지에만 나온다. */
export const NOT_YET_LINE = "아직 답하지 않았어요. 이 테스트를 하면 열려요.";
export const HIDDEN_LOCKED = "「나만 아는 나」를 하면 열려요.";
/** ①만 끝냈을 때 표지 줄 아래 한 줄(FREE-01 §13). ②를 하면 사라진다. MAIN-05 [7]: 기호(②) 대신 ② 테스트 이름으로. */
export const PAIR_LINE = `「${testOf(2).title}」까지 하면 결 이름 · MBTI 비교가 열려요`;
/** 반영을 기다리는 친구 답이 있을 때 A 숫자 칸 아래 한 줄(4.1). 반영 규칙상 기다리는 친구는 늘 1명이다. */
export const PENDING_LINE = "1명이 새로 답했어요 · 1명 더 오면 함께 보여요";
/** 기록 링크(R8 23.1): 반영된 친구가 3명 전이면 친구 부분 자리에 이 한 줄(싱크로율 · 친구가 본 대표 결 · 나/친구 비교 · 친구만 고른 단어를 숨김). */
export const FRIENDS_HIDDEN_LINE = "친구 답이 3명 모이면 보여요";
/** 문항별 친구 분포를 보이는 최소 인원(REDESIGN-03 5장). */
export const ITEM_MIN_PEOPLE = 3;
/** 친구 사실 줄(「친구 답 n개 중 m개가 '…' 쪽」)을 쓰는 최소 인원 — 그 면에 답한 친구 수(5장 v4). */
export const FACT_MIN_PEOPLE = 3;

/** 근거 4칸 차례(19.9). 칸 번호 = 이 배열의 자리. */
export const CELL_LABELS = ["확실히 A", "조금 A", "조금 B", "확실히 B"] as const;
export type Cell = 0 | 1 | 2 | 3;
/** 내 답 한 문항: cell = 4칸 중 내 칸(근거 한 칸에서 친구 문항과 id로 맞춘다). */
export type MineItem = { id: string; situation: string; a: string; b: string; cell: Cell };
/** 친구 문항 하나: 4칸 = [확실히 A, 조금 A, 조금 B, 확실히 B]. 답한 친구가 3명 미만이면 dist = null(분포를 저장하지도 않는다). */
export type FriendItem = { id: string; situation: string; a: string; b: string; answered: number; dist: readonly [number, number, number, number] | null };
export type Indicator = {
  facet: FacetId; name: string; group: string; low: string; high: string;
  self: number | null; others: number | null;
  selfLabel: string | null; othersLabel: string | null; selfBalanced: boolean; othersBalanced: boolean;
  chip: string | null; othersChip: string | null;
  /** 한 줄 뜻(뱅크 결론 칸) + 20점 이상 차이면 차이 결론 한 줄. 최대 2줄. 내 점수가 없으면 안내 한 줄. */ lines: string[];
  mine: MineItem[]; mineFact: string | null;
  /** 친구 값이 열린 면만. friendFact는 그 면에 답한 친구가 3명 이상일 때만(5장 v4 — 1~2명이면 막대만). friendPeople = 그 면에 답한 친구 수(친구 값이 열린 면만). */
  friends: FriendItem[] | null; friendFact: string | null; friendPeople: number | null;
  /** 고른 뱅크 칸 「칸#번호」(자동 점검). */ picks: string[];
};
export type Chip = { label: string; count?: number; mine?: boolean };
export type Pair = { facet: FacetId; name: string; self: string; others: string; diff: number };
export type TypeChip = { label: string; value: string };
export type MapAxis = { facet: FacetId; name: string; low: string; high: string };
export type MapView = { x: MapAxis; y: MapAxis; self: { x: number; y: number } | null; others: { x: number; y: number } | null; selfType: string | null; othersType: string | null; cells: { LL: string; HL: string; LH: string; HH: string } };
export type MbtiCell = { letter: string; pct: number; weak: boolean };
export type ResultSheet = {
  kind: "sheet"; v: 1;
  /** MEASURE-01: scope = 이 결과지가 보이는 테스트(없으면 전체 — 저장용). tests = 끝낸 테스트. pair = ① · ② 둘 다 끝남(결 이름 · MBTI 비교가 열린다). */
  scope?: TestId; tests?: TestId[]; pair?: boolean;
  /** 이 결과지를 쓴 내 측정 시도. date = 그린 시각(내부 기록용, 화면에는 날짜를 쓰지 않는다 — 4.1). */ attempt: number; stage: Stage; date: string;
  /** 친구 값이 열린 면(4장 · 지금 열림 규칙). */ open: FacetId[];
  /** friends · answers · agreement · stage는 반영된 친구 답으로 센다(4.1). pending = 반영을 기다리는 친구 수(0 또는 1). */
  head: { name: string; agreement: number | null; friends: number; answers: number; selfAnswers: number; pending: number };
  summary: {
    top: Chip[]; topOthers: Chip[] | null; types: TypeChip[];
    words: Chip[] | null; split: Pair[] | null; same: Pair[] | null;
    /** selfLine · othersLine = 이름 아래 한 줄(R7 22.2b — nameLine). */ names: { self: string | null; others: string | null; selfLine: string | null; othersLine: string | null };
  };
  indicators: Indicator[];
  /** shown = 이 결과지에 MBTI 비교를 보이나(① · ② 둘 다 끝냈고 그 테스트 보기 — 저장용 전체는 늘). 나온 칸만 채우고 빈 칸은 null 그대로. */
  mbti: { rows: { axis: string; input: string | null; self: MbtiCell | null; others: MbtiCell | null }[]; input: string | null; self: string | null; others: string | null; friendsOpen: boolean; note: string; shown?: boolean };
  maps: { attach: MapView | null; focus: MapView | null };
  humor: { bars: { facet: FacetId; name: string; low: string; high: string; self: number | null; others: number | null }[]; style: string | null; othersStyle: string | null };
  /** 단어 칸(21.6): open = 같이 고른 단어(나와 친구) · blind = 친구들만 고른 단어 · hidden = 나만 고른 단어. 아무도 안 고른 단어 칸은 없앴다. */
  johari?: { open: Chip[]; blind: Chip[]; hidden: Chip[] };
  /**
   * 다음에 열리는 것(G). at · left = 친구 답 수(열림 조건 그대로 — measure.ts openState). people · leftPeople = 화면 · 글에 쓰는 사람 수(MAIN-05 [7]):
   * 칸마다 「친구 n명」(그 칸이 열리려면 몇 명이 답해야 하나), leftPeople = 다음 칸까지 더 답해야 하는 친구 수.
   */
  next?: { top: boolean; steps: { at: number; people: number; label: string; open: boolean }[]; left: number; leftPeople: number };
};
export type SheetInput = {
  seed: string; name: string; date: string; mbti: Mbti | null; attempt?: number; pending?: number;
  self: SelfAnswers; selfWords: readonly number[] | null; sessions: readonly (FriendSession & { words?: readonly number[] | null })[];
  /** MEASURE-01: scope = 이 테스트만 그린다(기록 화면). tests = 끝낸 테스트(없으면 내 답으로 센다). */
  scope?: TestId; tests?: readonly TestId[];
};
export const isSheet = (x: unknown): x is ResultSheet => !!x && typeof x === "object" && (x as { kind?: unknown }).kind === "sheet";

/** 친구 답을 말하는 문장: 그 면의 친구 값이 안 보일 때는 쓰지 않는다. 「친구는 서운할 수 있어요」 같은 일반 친구는 괜찮다. */
const FRIEND_REF = /친구들|친구 (한 명의 )?눈|친구 답|친구 \{|친구가 본/;
const guesses = (t: string) => t.match(/수 있어요/g)?.length ?? 0;
/** 「이 사람」 → 2인칭(남은 것만; 고를 때 먼저 거른다). */
const secondPerson = (t: string) => t.replace(/이 사람 덕에/g, "덕분에").replace(/이 사람이 온 뒤로/g, "내가 온 뒤로").replace(/이 사람의 /g, "내 ").replace(/이 사람이 /g, "내가 ").replace(/이 사람은 /g, "나는 ").replace(/이 사람을 /g, "나를 ").replace(/이 사람에게/g, "나에게").replace(/이 사람 /g, "");
const oneFriend = (t: string) => t.replace(/친구들이/g, "친구가").replace(/친구들은/g, "친구는").replace(/친구들을/g, "친구를").replace(/친구들과/g, "친구와").replace(/친구들/g, "친구");

/**
 * 뱅크 결론 고르기: 사람마다 고정 시드(같은 구간이면 늘 같은 줄) · 친구 값이 안 보이는 면은 친구 답 전제 문장(FRIEND_REF) 거름 · 「이 사람」 거름 ·
 * 지표당 추측(「수 있어요」) 1번 · opp(반대쪽 전제) 변형은 두 값이 서로 반대 극일 때만.
 */
class Picker {
  picks: string[] = [];
  private guessed = false;
  constructor(private seed: string) {}
  reset() { const out = this.picks; this.picks = []; this.guessed = false; return out; }
  pick(slot: string, list: readonly (string | Variant)[] | undefined, opts: { noOpp?: boolean; friends: boolean }): string | null {
    if (!list?.length || C_DROPPED.has(slot)) return null;
    const items = list.map((v, i) => (typeof v === "string" ? { i, text: v, flags: null } : { i, text: v.text, flags: v.flags }));
    const start = hash32(`${this.seed}:${slot}`) % items.length;
    const ordered = items.map((_, k) => items[(start + k) % items.length]).map(c => ({ ...c, text: c.text.replace(/\s*\{장면\}\s*/g, " ").trim() })).filter(c => !/\{[^}]+\}/.test(c.text));
    const pool = (opts.noOpp ? ordered.filter(c => !c.flags?.opp) : ordered).filter(c => opts.friends || !FRIEND_REF.test(c.text));
    const ok = (c: { text: string }) => !c.text.includes("이 사람") && guesses(c.text) <= (this.guessed ? 0 : 1);
    const c = pool.find(ok) ?? pool.find(x => !x.text.includes("이 사람")) ?? pool[0];
    if (!c) return null;
    if (guesses(c.text)) this.guessed = true;
    this.picks.push(`${slot}#${c.i + 1}`);
    return secondPerson(c.text);
  }
}

const sideOf = (q: Question, level: Level): "a" | "b" => (level >= 2 ? q.key : q.key === "a" ? "b" : "a");
const strongOf = (level: Level) => level === 0 || level === 3;
const cellOf = (q: Question, level: Level): Cell => (sideOf(q, level) === "a" ? (strongOf(level) ? 0 : 1) : strongOf(level) ? 3 : 2);
const sit = (t: string) => t.replace(/"/g, "'");
const ko = (a: string, b: string) => a.localeCompare(b, "ko");

/**
 * 이름 아래 한 줄(R7 22.2b): 명사 문장(NAME_LINE)의 첫 문장 + 구절과 같은 면 · 같은 쪽의 덧붙임(NAME_ADDON) — 360가지, 모두 두 문장.
 * 어색한 짝(NAME_LINE_AVOID)은 덧붙임 대신 명사 문장의 둘째 문장으로 돌린다(NAME_AVOID와 같은 방법). 균형가는 지금 한 줄 그대로. 이름이 없으면 null.
 */
export function nameLine(n: GyeolName | null): string | null {
  if (!n) return null;
  if (!n.noun || !n.phrase) return NAME_LINE["균형가"] ?? null;
  const { noun, phrase } = n, whole = NAME_LINE[NAME_DICT[noun.facet]![noun.side].noun]!;
  const [, first, second] = /^(.+?[.!?])\s+(.+)$/.exec(whole) ?? [whole, whole, ""];
  const avoid = NAME_LINE_AVOID.some(a => a.addon[0] === phrase.facet && a.addon[1] === phrase.side && a.noun[0] === noun.facet && a.noun[1] === noun.side);
  return `${first} ${avoid ? second : NAME_ADDON[phrase.facet]![phrase.side]}`;
}

/**
 * 공유 카드 · 링크 미리보기의 숫자 · 이름(src/lib/mirror/card.ts): 결과지 머리와 같은 계산(싱크로율은 친구 답 20개부터 · 남이 본 나 이름은 전체가 열린 뒤).
 * 친구 수는 실제 답이 있는 사람(주인 기기 제외).
 */
export function cardState(self: SelfAnswers, all: readonly FriendSession[], seed: string, live?: readonly FriendSession[]): CardState {
  const sessions = counted(all), st = openState(sessions, friendFacets(self));
  const a = st.words ? overallAgreement(self, sessions) : null;
  return {
    selfName: nameOf(selfScores(self), seed)?.text ?? null,
    othersName: st.full ? nameOf(othersScoreMap(othersScores(sessions)), `${seed}:others`)?.text ?? null : null,
    agreement: a === null ? null : Math.round(a),
    // R4 답 4: 친구 수는 지금 값(live — 하늘의 은하 수와 같게), 싱크로율 · 남이 본 나 이름은 반영본(all).
    friends: people(counted(live ?? all)).total,
  };
}

/** 끝낸 테스트(입력이 없으면 내 답 · 단어로 센다 — measure.ts testsDone과 같은 규칙). */
const doneTests = (self: SelfAnswers, words: readonly number[] | null, given?: readonly TestId[]): TestId[] =>
  given ? [...given] : ([1, 2, 3, 4] as const).filter(t => testOf(t).facets.every(f => selfScores(self)[f] !== null) && (t === 4 || testWords(words, t).length === 3));
const inScope = (scope: TestId | undefined) => (f: FacetId) => scope === undefined || FACET_TEST[f] === scope;

export function buildResultSheet(input: SheetInput): ResultSheet {
  const scope = input.scope, within = inScope(scope), tests = doneTests(input.self, input.selfWords, input.tests), pair = tests.includes(1) && tests.includes(2);
  // 테스트 하나만 그릴 때(MEASURE-01 · FREE-01 §13): 친구 답 · 단어는 그 테스트 것만 — 싱크로율 · 친구 수 · 열림 · 단어 칸이 모두 그 테스트 기준.
  const all = counted(input.sessions as FriendSession[]);
  const sessions = scope === undefined ? all : all.map(x => ({ ...x, answers: x.answers.filter(a => within(facetOfId(a.questionId))), words: testWords((x as { words?: readonly number[] | null }).words, scope) }));
  const myWords = scope === undefined ? input.selfWords : testWords(input.selfWords, scope);
  const selfRaw = selfScores(input.self), oFull = othersScores(sessions), othersRaw = othersScoreMap(oFull);
  const st = openState(sessions, friendFacets(input.self).filter(within)), stage = stageOf(st), p = people(sessions);
  // 이름(내가 본 나 · 남이 본 나)은 기본 10면(① · ②)에서 — 테스트 하나 보기에서도 전체 친구 답으로 센다. 싱크로율은 그 테스트 답으로.
  const card = cardState(input.self, all, input.seed), agreement = scope === undefined ? card.agreement : st.words ? roundOrNull(overallAgreement(input.self, sessions)) : null;
  const S: Partial<Record<FacetId, number>> = Object.fromEntries(FACETS.flatMap(f => (selfRaw[f.id] == null ? [] : [[f.id, Math.round(selfRaw[f.id]!)]])));
  // 친구 값이 열린 면: 전체가 열리면 친구 답이 있는 면 전부, 아니면 친구 답 6개 이상인 면(성향별 비교 — FREE-01 §4).
  const open: FacetId[] = st.full ? FACETS.filter(f => f.friend && within(f.id) && othersRaw[f.id] != null).map(f => f.id)
    : st.facets.filter(f => othersRaw[f] != null);
  const O: Partial<Record<FacetId, number>> = Object.fromEntries(open.map(f => [f, Math.round(othersRaw[f]!)]));
  const P = new Picker(input.seed);
  const selfAnswers = [...input.self.values()].filter(a => a.level !== null && selfCurrent(a.questionId, a.version) && within(facetOfId(a.questionId))).length;
  const names = pair && (scope === undefined || scope <= 2);

  // ── C. 지표(테스트 하나 보기면 그 테스트 성향만) ──
  const indicators: Indicator[] = FACETS.filter(f => within(f.id)).map(f => {
    const s = S[f.id] ?? null, o = O[f.id] ?? null, lines: string[] = [];
    const mine: MineItem[] = [], mineLevels: Level[] = [];
    for (const q of questionsOf(f.id)) {
      const a = input.self.get(q.id);
      if (!a || a.level === null || !selfCurrent(q.id, a.version)) continue;
      mine.push({ id: q.id, situation: sit(q.self.situation), a: q.self.a, b: q.self.b, cell: cellOf(q, a.level) });
      mineLevels.push(a.level);
    }
    if (s === null) lines.push(!f.friend ? HIDDEN_LOCKED : questionsOf(f.id).some(q => input.self.get(q.id)) ? STALE_LINE : NOT_YET_LINE);
    else {
      // 새 성향(갈등 · 기준 · 시선 — MEASURE-01)은 뱅크 결론 칸이 아직 없다: 한 줄 뜻 없이 표기 · 근거만(남은 문제로 보고).
      const b = band5(s), t = P.pick(`facet:${f.id}:band.${b}.conclusion`, C.facets[f.id]?.bands[b]?.conclusion, { friends: o !== null });
      if (t) lines.push(t);
    }
    if (s !== null && o !== null && Math.abs(o - s) >= DIFF) {
      const d = o - s, dir = d > 0 ? "higher" : "lower", cell = C.facets[f.id]?.gap?.[dir];
      const opposite = (poleOf(s) === "H" && poleOf(o) === "L") || (poleOf(s) === "L" && poleOf(o) === "H");
      const [k1, k2] = Math.abs(d) >= 40 ? (["40+", "20-39"] as const) : (["20-39", "40+"] as const), g = (k: string) => (k === "40+" ? "g40" : "g20");
      const t = P.pick(`facet:${f.id}:gap.${dir}.${g(k1)}.conclusion`, cell?.[k1].conclusion, { noOpp: !opposite, friends: true })
        ?? P.pick(`facet:${f.id}:gap.${dir}.${g(k2)}.conclusion`, cell?.[k2].conclusion, { noOpp: !opposite, friends: true });
      if (t) lines.push(t.replace(/이 면에서/g, `${f.name}에서`));
    }
    let mineFact: string | null = null;
    if (s !== null && mine.length) {
      const high = s >= 50, toward = mineLevels.filter(l => (l >= 2) === high), k = toward.length, strong = toward.filter(strongOf).length;
      mineFact = `${mine.length}문항 ${k === mine.length ? "모두" : `중 ${k}문항에서`} '${high ? f.high : f.low}' 쪽${strong ? `, 그중 ${strong}문항은 '확실히'` : ""}`;
    }
    let friends: FriendItem[] | null = null, friendFact: string | null = null;
    if (o !== null) {
      let total = 0, toward = 0;
      friends = questionsOf(f.id).map(q => {
        const levels = sessions.flatMap(x => x.answers.filter(a => a.questionId === q.id && a.level !== null && friendCurrent(q.id, a.version)).map(a => a.level as Level));
        total += levels.length; toward += levels.filter(l => (l >= 2) === (o >= 50)).length;
        let dist: FriendItem["dist"] = null;
        if (levels.length >= ITEM_MIN_PEOPLE) {
          const c = [0, 0, 0, 0];
          for (const l of levels) c[cellOf(q, l)]++;
          dist = [c[0], c[1], c[2], c[3]];
        }
        return { id: q.id, situation: sit(q.self.situation), a: q.self.a, b: q.self.b, answered: levels.length, dist };
      });
      // 친구 사실 줄도 3명 규칙(5장 v4): 1~2명이면 다 같은 쪽일 때 문항별 답이 그대로 드러나 분포의 3명 규칙을 우회한다 — 막대만 둔다.
      if ((oFull[f.id]?.people ?? 0) >= FACT_MIN_PEOPLE) friendFact = `친구 답 ${total}개 중 ${toward}개가 '${o >= 50 ? f.high : f.low}' 쪽`;
    }
    const single = (oFull[f.id]?.people ?? 0) === 1;
    const lv = (x: number | null) => (x === null ? null : leanLabel(f.id, x));
    return {
      facet: f.id, name: f.name, group: f.group, low: f.low, high: f.high, self: s, others: o,
      selfLabel: lv(s), othersLabel: lv(o), selfBalanced: s !== null && isMid(s), othersBalanced: o !== null && isMid(o),
      chip: s === null ? null : typeChip(f.id, s), othersChip: o === null ? null : typeChip(f.id, o),
      lines: (single ? lines.map(oneFriend) : lines).slice(0, 2), mine, mineFact, friends, friendFact, friendPeople: o === null ? null : oFull[f.id]?.people ?? 0, picks: P.reset(),
    };
  });

  // ── B. 요약 ──
  const named = FACETS.filter(f => TYPE_NAME[f.id] && within(f.id)).map(f => f.id);
  const topOf = (vals: Partial<Record<FacetId, number>>, among: readonly FacetId[]): Chip[] | null => {
    const have = among.filter(f => vals[f] != null);
    if (!have.length) return null;
    const far = have.filter(f => !isMid(vals[f]!)).sort((a, b) => Math.abs(vals[b]! - 50) - Math.abs(vals[a]! - 50) || named.indexOf(a) - named.indexOf(b)).slice(0, 5);
    return far.length ? far.map(f => ({ label: typeChip(f, vals[f]!)! })) : [{ label: "균형" }];
  };
  const types: TypeChip[] = [];
  if (within("check") && S.check != null && S.dist != null) types.push({ label: "가까운 관계", value: mapTypeLabel(attachment(S.check, S.dist), ATTACHMENT_LABEL) });
  if (within("gain") && S.gain != null && S.guard != null) types.push({ label: "나만 아는 나", value: mapTypeLabel(focusType(S.gain, S.guard), FOCUS_LABEL) });
  const hl = within("mood") ? humorLabel(S) : null;
  if (hl) types.push({ label: "유머", value: hl });
  const selfWords = new Set(myWords ?? []);
  const freq = st.words ? wordFrequency(sessions.map(x => ({ words: (x as { words?: readonly number[] | null }).words ?? [] }))).sort((a, b) => b.count - a.count || ko(WORD_LIST[a.word], WORD_LIST[b.word])) : [];
  const pairs = open.filter(f => S[f] != null).map(f => ({ facet: f, name: fname(f), self: leanLabel(f, S[f]!), others: leanLabel(f, O[f]!), diff: Math.abs(O[f]! - S[f]!) }));
  const order = (f: FacetId) => FACETS.findIndex(x => x.id === f);
  const summary: ResultSheet["summary"] = {
    top: topOf(S, named) ?? [],
    topOthers: STAGE_RANK[stage] >= 2 ? topOf(O, named.filter(f => open.includes(f))) : null,
    types,
    words: st.words ? freq.slice(0, 3).map(w => ({ label: WORD_LIST[w.word], count: w.count, mine: selfWords.has(w.word) })) : null,
    split: STAGE_RANK[stage] >= 2 ? pairs.filter(x => x.diff >= DIFF).sort((a, b) => b.diff - a.diff || order(a.facet) - order(b.facet)).slice(0, 3) : null,
    same: STAGE_RANK[stage] >= 2 ? pairs.filter(x => x.diff < DIFF).sort((a, b) => a.diff - b.diff || order(a.facet) - order(b.facet)).slice(0, 3) : null,
    // 결 이름은 ① · ② 둘 다 끝냈을 때 그 두 테스트 보기에서만(③ · ④ 보기에는 없다). 남이 본 나 이름은 전체 열림(cardState)일 때.
    names: names ? {
      self: card.selfName, others: card.othersName,
      selfLine: nameLine(nameOf(selfScores(input.self), input.seed)), othersLine: card.othersName ? nameLine(nameOf(othersScoreMap(othersScores(all)), `${input.seed}:others`)) : null,
    } : { self: null, others: null, selfLine: null, othersLine: null },
  };

  // ── D. MBTI ──
  const cell = (row: number, v: number | undefined): MbtiCell | null => (v == null ? null : { letter: mbtiLetter(row, v), pct: lean(MBTI_FACET_OF_ROW[row], v).pct, weak: isMid(v) });
  // MBTI 비교는 ① · ② 넷 면(사교 · 상상 · 계획 · 공감)을 함께 본다: 테스트 하나 보기에서도 내 칸이 전체 내 답이듯, 친구 칸도 전체 친구 답의 열린 면으로
  // (그 테스트 면만 쓰면 친구 유형이 끝내 안 나온다). 이 보기 친구 값이 아직 닫혀 있으면(단계 < 2) 친구 칸 없음 그대로.
  const MO: Partial<Record<FacetId, number>> = scope === undefined ? O : STAGE_RANK[stage] < 2 ? {} : (() => {
    const stAll = openState(all, friendFacets(input.self)), raw = othersScoreMap(othersScores(all));
    const ok = stAll.full ? FACETS.filter(f => f.friend && raw[f.id] != null).map(f => f.id) : stAll.facets.filter(f => raw[f] != null);
    return Object.fromEntries(ok.map(f => [f, Math.round(raw[f]!)]));
  })();
  const mbtiRows = MBTI_ROWS.map(([x, y], i) => ({ axis: `${x}/${y}`, input: input.mbti ? [...input.mbti].find(c => c === x || c === y) ?? null : null, self: cell(i, S[MBTI_FACET_OF_ROW[i]]), others: cell(i, MO[MBTI_FACET_OF_ROW[i]]) }));
  const mbti: ResultSheet["mbti"] = { rows: mbtiRows, input: input.mbti, self: mbtiFromFacets(S), others: mbtiFromFacets(MO), friendsOpen: mbtiRows.some(r => r.others), note: MBTI_NOTE, shown: scope === undefined || names };

  // ── E. 지도 · 유머 ──
  const axis = (f: FacetId): MapAxis => { const x = FACET_BY_ID.get(f)!; return { facet: f, name: x.name, low: x.low, high: x.high }; };
  const pt = (vals: Partial<Record<FacetId, number>>, a: FacetId, b: FacetId) => (vals[a] != null && vals[b] != null ? { x: vals[a]!, y: vals[b]! } : null);
  const attachSelf = within("check") ? pt(S, "check", "dist") : null, attachOthers = within("check") ? pt(O, "check", "dist") : null, focusSelf = within("gain") ? pt(S, "gain", "guard") : null;
  const maps: ResultSheet["maps"] = {
    attach: attachSelf || attachOthers ? {
      x: axis("check"), y: axis("dist"), self: attachSelf, others: attachOthers,
      selfType: attachSelf ? mapTypeLabel(attachment(attachSelf.x, attachSelf.y), ATTACHMENT_LABEL) : null,
      othersType: attachOthers ? mapTypeLabel(attachment(attachOthers.x, attachOthers.y), ATTACHMENT_LABEL) : null,
      cells: { LL: ATTACHMENT_LABEL.secure, HL: ATTACHMENT_LABEL.anxious, LH: ATTACHMENT_LABEL.avoidant, HH: ATTACHMENT_LABEL.fearful },
    } : null,
    focus: focusSelf ? {
      x: axis("gain"), y: axis("guard"), self: focusSelf, others: null, selfType: mapTypeLabel(focusType(focusSelf.x, focusSelf.y), FOCUS_LABEL), othersType: null,
      cells: { LL: FOCUS_LABEL.easy, HL: FOCUS_LABEL.attack, LH: FOCUS_LABEL.defend, HH: FOCUS_LABEL.allround },
    } : null,
  };
  const humor: ResultSheet["humor"] = {
    bars: HUMOR_FACETS.filter(within).map(f => { const x = FACET_BY_ID.get(f)!; return { facet: f, name: x.name, low: x.low, high: x.high, self: S[f] ?? null, others: O[f] ?? null }; }),
    style: hl, othersStyle: within("mood") && HUMOR_FACETS.every(f => O[f] != null) ? humorLabel(O) : null,
  };

  // ── F. 조하리(첫 묶음부터 — 테스트 하나 보기면 그 테스트 단어만) ──
  let johari: ResultSheet["johari"];
  if (st.words) {
    const fc = new Map(freq.map(w => [w.word, w.count]));
    const byKo = (a: number, b: number) => ko(WORD_LIST[a], WORD_LIST[b]);
    johari = {
      open: [...selfWords].filter(w => fc.has(w)).sort(byKo).map(w => ({ label: WORD_LIST[w], count: fc.get(w) })),
      blind: freq.filter(w => !selfWords.has(w.word)).map(w => ({ label: WORD_LIST[w.word], count: w.count })),
      hidden: [...selfWords].filter(w => !fc.has(w)).sort(byKo).map(w => ({ label: WORD_LIST[w] })),
    };
  }

  // ── G. 다음에 열리는 것(친구가 답하는 테스트 · 전체가 열리기 전까지) ──
  // 싱크로율 = 친구 첫 묶음(① 32 · ② 24 · ③ 25), 성향별 비교 = 성향마다 친구 답 6개(FREE-01 §4). 전체 = 열린 성향이 모두 6개.
  let next: ResultSheet["next"];
  const friendTests = FRIEND_TEST_IDS.filter(t => (scope === undefined || t === scope) && testOf(t).facets.some(f => friendFacets(input.self).includes(f)));
  if (!st.full && friendTests.length) {
    const first = Math.min(...friendTests.map(firstRoundSize));
    // 사람 수(MAIN-05 [7] — 조건은 그대로, 보이는 말만 「친구 n명」): 친구 한 명이 한 성향에 내는 답 = 그 성향 문항 수(① ② 8 · ③ 5).
    //  싱크로율 = 한 명이 첫 묶음을 끝내면(한 명의 첫 묶음 = 첫 묶음 크기) → 1명. 성향별 비교 = 성향마다 ⌈6 ÷ 문항 수⌉명(① ② 1 · ③ 2) 중 가장 많은 것.
    //  다음 칸까지 = 싱크로율 전이면 1명, 그 뒤는 아직 6개가 안 된 성향마다 ⌈모자란 답 ÷ 문항 수⌉명 중 가장 많은 것.
    const facets = friendFacets(input.self).filter(within), fc = facetAnswerCounts(sessions), need = (n: number, f: FacetId) => Math.ceil(n / questionsOf(f).length);
    next = {
      top: stage === "solo",
      steps: [
        { at: first, people: 1, label: "싱크로율", open: st.words },
        { at: st.fullAt, people: Math.max(1, ...facets.map(f => need(FACET_OPEN_ANSWERS, f))), label: "성향별 비교", open: st.facets.length > 0 },
      ],
      left: !st.words ? Math.max(0, first - st.answers) : st.remaining,
      leftPeople: !st.words ? 1 : Math.max(0, ...facets.map(f => need(Math.max(0, FACET_OPEN_ANSWERS - fc[f]), f))),
    };
  }

  return {
    kind: "sheet", v: 1, ...(scope !== undefined ? { scope } : {}), tests, pair, attempt: input.attempt ?? 1, stage, date: input.date, open,
    head: { name: input.name, agreement, friends: p.total, answers: st.answers, selfAnswers, pending: input.pending ?? 0 },
    summary, indicators, mbti, maps, humor, ...(johari ? { johari } : {}), ...(next ? { next } : {}),
  };
}
/** 문항 id(「면-번호」) → 면. */
const facetOfId = (questionId: string): FacetId => questionId.slice(0, questionId.lastIndexOf("-")) as FacetId;
const roundOrNull = (x: number | null): number | null => (x === null ? null : Math.round(x));

// ── 반영(4.1 · 5장 v3) ─────────────────────────────────────

/**
 * 반영본 친구 한 명: 끝낸 회차의 답만(a = [문항 id, 버전, 답]). 내부 기록(결과지 행)에만 남기고 화면 · 응답에는 보내지 않는다.
 * 결과지의 친구 쪽 값(싱크로율 · 친구 값 · 문항 분포 · 친구 말 · 조하리 · 열림 단계 · 숫자 칸)은 이 반영본으로만 그린다.
 */
export type ReflectedFriend = { id: string; closeness: Closeness; words: number[] | null; a: [string, number, Level | null][] };
export type Reflection = { v: 1; friends: ReflectedFriend[] };
/** 내부 기록에 남기는 꼴: 결과지 + 그때의 반영본. */
export type StoredSheet = ResultSheet & { reflection?: Reflection };
type BoardLike = FriendSession & { words?: readonly number[] | null; rounds?: number };

/**
 * 지금 친구 답(반영 후보): 주인 기기 · 무효 세션 · 무효 묶음은 빼고, 끝낸 묶음의 답만. 답은 묶음을 끝낼 때 한꺼번에 저장되므로(R4 답 3)
 * 끝낸 묶음이 있으면(rounds > 0) 저장된 답 전부다 — MEASURE-01에서 묶음 크기가 테스트마다 달라져 「앞에서 n개」 자르기를 없앴다.
 * 19.5: 마친 묶음은 단어를 안 골랐어도 센다(R4의 「단어까지 보낸 회차만」을 바꿈). 끝낸 묶음도 단어도 없는 세션은 뺀다.
 */
export function finishedFriends(board: readonly BoardLike[]): ReflectedFriend[] {
  return counted(board).flatMap(raw => {
    const s = raw as BoardLike;
    const n = s.rounds === undefined || s.rounds > 0 ? s.answers.length : 0;
    if (!n && !s.words?.length) return [];
    return [{ id: s.id, closeness: s.closeness, words: s.words?.length ? [...s.words] : null, a: s.answers.slice(0, n).map(x => [x.questionId, x.version, x.level] as [string, number, Level | null]) }];
  });
}
const friendKey = (f: ReflectedFriend) => JSON.stringify([f.closeness, f.words, f.a]);
/**
 * 반영 규칙(5장 v3): 지금까지 답한 친구가 1명뿐이면 바로 반영한다. 그 밖에는 마지막 반영 뒤 바뀐(새 회차 · 다시 하기 · 무효) 친구가
 * 서로 다른 2명 이상이면 지금 값을 한꺼번에 반영하고, 1명이면 반영본을 그대로 둔다(대기 1명). 시간이 지나도 1명의 대기 답은 혼자 반영하지 않는다.
 * prev = null(반영본 없음 · R4 전 기록) → 모두 새 답으로 본다.
 */
export function reflectFriends(prev: readonly ReflectedFriend[] | null, cur: readonly ReflectedFriend[]): { friends: ReflectedFriend[]; reflected: boolean; pending: number } {
  const before = new Map((prev ?? []).map(f => [f.id, friendKey(f)])), now = new Map(cur.map(f => [f.id, friendKey(f)]));
  const changed = new Set<string>();
  for (const [id, k] of now) if (before.get(id) !== k) changed.add(id);
  for (const id of before.keys()) if (!now.has(id)) changed.add(id);
  if (!changed.size) return { friends: [...(prev ?? [])], reflected: false, pending: 0 };
  const everyone = new Set([...before.keys(), ...now.keys()]).size;
  if (everyone <= 1 || changed.size >= 2) return { friends: [...cur], reflected: true, pending: 0 };
  return { friends: [...(prev ?? [])], reflected: false, pending: changed.size };
}
/** 반영본 → 결과지 · 스냅샷 입력 세션. */
export const reflectedSessions = (friends: readonly ReflectedFriend[]): (FriendSession & { words: number[] | null })[] =>
  friends.map(f => ({ id: f.id, closeness: f.closeness, words: f.words, answers: f.a.map(([questionId, version, level]) => ({ questionId, version, level })) }));
/** 새 내부 기록이 필요한가: 기록 없음 · 결과지 꼴이 아님 · 반영본 없음 · 친구 반영 · 내 답이 바뀜(다시 하기 · 15문항 · MBTI 입력). */
export function recordDue(last: StoredSheet | null, sheet: ResultSheet, friendsReflected: boolean): boolean {
  if (!last || !last.reflection || friendsReflected) return true;
  return last.attempt !== sheet.attempt || last.head.selfAnswers !== sheet.head.selfAnswers || last.mbti.input !== sheet.mbti.input;
}
/** A 작은 글자(4.1): 날짜는 쓰지 않는다. */
/** 머리 한 줄: ④(친구에게 묻지 않는 테스트) 보기는 친구 수 대신 그 사실. */
export const headLine = (s: ResultSheet): string => s.scope === 4 ? `내 답 ${s.head.selfAnswers}문항 · 친구에게 묻지 않는 테스트` : `내 답 ${s.head.selfAnswers}문항 · 친구 ${s.head.friends}명 반영`;
/**
 * 표지 질문의 답(MAIN-05 [7] — 한 테스트 결과지 맨 위에 크게): 결과지에 이미 있는 값만(새 유형 이름 없음).
 * ① 가까운 관계 유형 · ② 주도 칩(리더형 · 조력형 · 균형) · ③ 유머 방식 · ④ 나만 아는 나 유형. others = 친구들이 본 같은 값(이미 열린 때만 — 지도 · 칩 · 유머와 같은 값).
 * 테스트 하나 보기가 아니거나 내 값이 없으면 null(그리지 않는다).
 */
export function coverAnswer(s: ResultSheet): { self: string; others: string | null } | null {
  if (!s.scope) return null;
  const lead = s.indicators.find(x => x.facet === "lead");
  const [self, others] = s.scope === 1 ? [s.maps.attach?.selfType, s.maps.attach?.othersType] : s.scope === 2 ? [lead?.chip, lead?.othersChip]
    : s.scope === 3 ? [s.humor.style, s.humor.othersStyle] : [s.maps.focus?.selfType, null];
  return self ? { self, others: others ?? null } : null;
}
export const COVER_OTHERS = "친구들이 본 나";
export const mbtiCellText = (c: MbtiCell): string => `${c.letter} ${c.pct}%${c.weak ? " · 약함" : ""}`;
/**
 * 근거 한 칸(19.9): 문항마다 하나 — 문항 · A/B 보기 · 4칸. mine = 내 칸(이 문항에 답하지 않았으면 null).
 * friends = 친구 값이 열린 면만(아니면 null — 지금 안 보이는 것은 그대로 안 보인다). 칸 숫자(dist)는 그 문항에 3명 이상일 때만. 화면 · 글 출력이 같이 쓴다.
 */
export type EvidenceRow = { id: string; situation: string; a: string; b: string; mine: Cell | null; friends: { answered: number; dist: FriendItem["dist"] } | null };
export function evidenceRows(x: Pick<Indicator, "mine" | "friends">): EvidenceRow[] {
  if (!x.friends) return x.mine.map(m => ({ id: m.id, situation: m.situation, a: m.a, b: m.b, mine: m.cell, friends: null }));
  const mine = new Map(x.mine.map(m => [m.id, m.cell]));
  return x.friends.map(f => ({ id: f.id, situation: f.situation, a: f.a, b: f.b, mine: mine.get(f.id) ?? null, friends: { answered: f.answered, dist: f.dist } }));
}
/** 칸 숫자 대신 쓰는 한 줄: 3명 미만이면 「친구 n명 답함 · 3명부터 보여요」. 친구 값이 안 열린 면 · 숫자가 보이는 문항은 null. */
export const heldText = (e: EvidenceRow): string | null =>
  !e.friends || e.friends.dist ? null : e.friends.answered ? `친구 ${e.friends.answered}명 답함 · ${ITEM_MIN_PEOPLE}명부터 보여요` : "아직 답한 친구가 없어요";
/** 사다리 한 칸의 조건(MAIN-05 [7] — 답 수 대신 사람 수): 「친구 1명」. */
export const stepText = (x: NonNullable<ResultSheet["next"]>["steps"][number]): string => `친구 ${x.people}명`;
/** 사다리 아래 한 줄: 싱크로율 전 「친구 1명이 답하면 다음 칸이 열려요」 · 그 뒤 「친구 n명이 더 답하면 다음 칸이 열려요」(칸이 다 켜졌으면 「… 다 열려요」). */
export const nextLeftText = (n: NonNullable<ResultSheet["next"]>): string => {
  if (n.leftPeople <= 0) return "곧 열려요";
  return `친구 ${n.leftPeople}명이 ${n.steps[0]?.open ? "더 " : ""}답하면 ${n.steps.every(x => x.open) ? "다 열려요" : "다음 칸이 열려요"}`;
};
export const chipText = (c: Chip): string => `${c.label}${c.count ? ` ×${c.count}` : ""}${c.mine ? " ●" : ""}`;
export const NEXT_TITLE = "친구가 답하면 비교 분석이 열려요";
/** 싱크로율 자리 글(첫 묶음 전 — 예전 「친구 답 20개면 열려요」 → 「친구가 첫 묶음을 답하면 열려요」 → MAIN-05 [7] 사람 수). 친구 한 명이 첫 묶음을 끝내면 열린다. */
export const SYNC_LOCKED = "친구 1명이 답하면 열려요";

// ── 글 출력(검토 · reports-20). 화면은 같은 ResultSheet를 그린다. ─────────

export function sheetToText(s: ResultSheet): string {
  const L: string[] = [];
  const h = s.head;
  // ④ 보기는 친구 숫자 칸 줄이 없다(화면 Record와 같게 — 친구에게 묻지 않는 테스트).
  // 표지 질문의 답(MAIN-05 [7] — 화면은 테스트 이름 바로 아래 크게): 「나 리더형이야? → 리더형 (친구들이 본 나 — 조력형)」.
  const ans = coverAnswer(s), ansLine = ans && s.scope ? [`${testOf(s.scope).title} → ${ans.self}${ans.others ? ` (${COVER_OTHERS} — ${ans.others})` : ""}`] : [];
  L.push(`${h.name}의 결 리포트${s.scope ? ` · ${testOf(s.scope).title}` : ""}`, ...ansLine, ...(s.scope === 4 ? [] : [`[싱크로율 ${h.agreement !== null ? `${h.agreement}%` : SYNC_LOCKED}] [친구 ${h.friends}명] [친구 답 ${h.answers}개]`]), headLine(s), ...(h.pending ? [PENDING_LINE] : []), "");
  if (s.tests?.includes(1) && !s.tests.includes(2) && (s.scope === undefined || s.scope === 1)) L.push(PAIR_LINE, "");
  const next = () => {
    if (!s.next) return;
    L.push("■ 다음에 열리는 것", `  ${NEXT_TITLE}`);
    // MAIN-05 [7]: 칸 조건은 사람 수 · 사다리 안 「공유하기」 단추는 뺐다(공유는 머리 아이콘 · 큰 단추는 「친구에게 물어보기」 하나).
    L.push("  " + s.next.steps.map(x => `${x.open ? "●" : "○"} ${stepText(x)} → ${x.label}`).join("   "), `  ${nextLeftText(s.next)}`, "");
  };
  if (s.next?.top) next();
  const sm = s.summary;
  L.push("■ 요약", `  대표 결 5 — ${sm.top.map(chipText).join(" · ") || "-"}`);
  if (sm.topOthers) L.push(`  친구들이 본 대표 결 5 — ${sm.topOthers.map(chipText).join(" · ")}`);
  if (sm.types.length) L.push(`  유형 — ${sm.types.map(t => `${t.label} ${t.value}`).join(" · ")}`);
  if (sm.words) L.push(`  친구들이 가장 많이 고른 말 — ${sm.words.map(chipText).join(" · ") || "-"}`);
  const pair = (x: Pair) => `${x.name}(나 ${x.self} / 친구 ${x.others})`;
  if (sm.split) L.push(`  가장 크게 갈린 3 — ${sm.split.map(pair).join(" · ") || "없음"}`);
  if (sm.same) L.push(`  가장 같게 본 3 — ${sm.same.map(pair).join(" · ") || "없음"}`);
  if (sm.names.self) L.push(`  내가 본 나 — ${sm.names.self}`, ...(sm.names.selfLine ? [`    ${sm.names.selfLine}`] : []));
  if (sm.names.others) L.push(`  남이 본 나 — ${sm.names.others}`, ...(sm.names.othersLine ? [`    ${sm.names.othersLine}`] : []));
  L.push("", `■ 지표 ${s.indicators.length}개`);
  let group = "";
  for (const x of s.indicators) {
    if (x.group !== group) { group = x.group; L.push(`  [${group}]`); }
    // 「균형」은 표기 앞 칩으로 한 번만(유형 칩 「균형」은 겹치니 뺀다 — 화면과 같음).
    const me = x.selfLabel ? `○ 나 ${x.selfLabel}${x.chip && !x.selfBalanced ? ` [${x.chip}]` : ""}` : "○ 나 -";
    const them = x.othersLabel ? ` · ● 친구 ${x.othersLabel}${x.othersChip && !x.othersBalanced ? ` [${x.othersChip}]` : ""}` : "";
    L.push(`  ${x.name}  (${x.low} ↔ ${x.high})  ${me}${them}`);
    for (const t of x.lines) L.push(`    ${t}`);
    const rows = evidenceRows(x);
    if (!rows.length) continue;
    // 근거 한 칸(19.9): [ ] = 내 답 칸(화면은 테두리) · 숫자는 그 문항에 친구 3명 이상일 때만.
    L.push("    근거 보기 ([ ] = 내 답)");
    for (const e of rows) {
      const cells = CELL_LABELS.map((k, i) => { const t = e.friends?.dist ? `${k} ${e.friends.dist[i]}` : k; return e.mine === i ? `[${t}]` : t; }).join(" · "), held = heldText(e);
      L.push(`      "${e.situation}" (A ${e.a} / B ${e.b})`, `        ${cells}${held ? ` — ${held}` : ""}`);
    }
    if (x.mineFact) L.push(`      사실: ${x.mineFact}`);
    if (x.friendFact) L.push(`      사실: ${x.friendFact}`);
  }
  // MBTI 표(FREE-01 §5): 나온 칸만, 빈 칸은 빈 대로(— · - 를 넣지 않는다). ① · ② 둘 다 끝냈을 때 그 두 테스트 보기에서만.
  if (s.mbti.shown !== false) {
    L.push("", "■ MBTI 비교", `  | | 입력 | 내 답 |${s.mbti.friendsOpen ? " 친구 답 |" : ""}`);
    for (const r of s.mbti.rows) L.push(`  | ${r.axis} | ${r.input ?? ""} | ${r.self ? mbtiCellText(r.self) : ""} |${s.mbti.friendsOpen ? ` ${r.others ? mbtiCellText(r.others) : ""} |` : ""}`);
    L.push(`  ${[s.mbti.input ? `입력 ${s.mbti.input}` : "", s.mbti.self ? `내 답 ${s.mbti.self}` : "", s.mbti.others ? `친구 ${s.mbti.others}` : ""].filter(Boolean).join(" · ")}`, `  (${s.mbti.note})`);
  }
  L.push("", "■ 지도 · 유머");
  const map = (title: string, m: MapView | null) => {
    if (!m) { L.push(`  ${title} — ${HIDDEN_LOCKED}`); return; }
    L.push(`  ${title} — ${m.self ? `○ 나 ${m.selfType}` : "○ 나 -"}${m.others ? ` · ● 친구 ${m.othersType}` : ""}`);
    if (m.self) L.push(`    나: ${leanLabel(m.x.facet, m.self.x)} · ${leanLabel(m.y.facet, m.self.y)}`);
    if (m.others) L.push(`    친구: ${leanLabel(m.x.facet, m.others.x)} · ${leanLabel(m.y.facet, m.others.y)}`);
  };
  // 테스트 하나 보기: 그 테스트의 지도 · 유머만(① 가까운 관계 · ③ 유머 · ④ 나만 아는 나).
  if (!s.scope || s.scope === 1) map("가까운 관계 지도", s.maps.attach);
  if (!s.scope || s.scope === 4) map("나만 아는 나 지도", s.maps.focus);
  if (!s.scope || s.scope === 3) {
    L.push(`  유머 — 대표 스타일 ${s.humor.style ?? "-"}${s.humor.othersStyle ? ` · 친구 ${s.humor.othersStyle}` : ""}`);
    for (const b of s.humor.bars) L.push(`    ${b.name}  ○ 나 ${b.self === null ? "-" : leanLabel(b.facet, b.self)}${b.others !== null ? ` · ● 친구 ${leanLabel(b.facet, b.others)}` : ""}`);
  }
  L.push("");
  if (s.johari) {
    const j = s.johari;
    L.push("■ 단어", `  같이 고른 단어 — ${j.open.map(chipText).join(" · ") || "-"}`, `  친구들만 고른 단어 — ${j.blind.map(chipText).join(" · ") || "-"}`, `  나만 고른 단어 — ${j.hidden.map(chipText).join(" · ") || "-"}`, "");
  }
  if (s.next && !s.next.top) next();
  L.push(`■ ${COMING_SOON.tag} — ${COMING_SOON.title}`, `  ${COMING_SOON.line}`, `  ${COMING_SOON.more}`);
  return L.join("\n");
}

// ── 자동 점검(REDESIGN-03 7장 — 판매 품질의 대신이 아니다, 사람이 읽는 관문 앞의 거름망) ─────────

const POLES = FACETS.flatMap(f => [f.low, f.high]).sort((a, b) => b.length - a.length);
const NAME_PHRASES = Object.values(NAME_DICT).flatMap(x => [...x!.high.phrases, ...x!.low.phrases]).filter(x => /%/.test(x));
const esc = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const ALLOWED_PCT = new RegExp([
  `(?:${POLES.map(esc).join("|")})\\s\\d{1,3}%`, // 1장 표기
  "싱크로율\\s\\d{1,3}%", "\\d{1,3}%\\s싱크로율", "\\b[EINSTFJP]\\s\\d{1,3}%", // 싱크로율 · MBTI 칸
  ...NAME_PHRASES.map(esc), // 이름 구절 「칭찬은 100% 믿는」
].join("|"), "g");
/** 원점수에 %를 붙인 표기(「사교 26%」 · 「○ 74%」): 허용 꼴(1장 표기 · 싱크로율 · MBTI 칸 · 이름 구절)을 지우고도 남은 %가 있는 줄. 앱 전체 화면 글자에도 같은 함수를 쓴다. */
export function rawPercent(text: string): string[] {
  return text.split("\n").filter(l => /\d\s?%/.test(l.replace(ALLOWED_PCT, "")));
}
const COMMENTARY: ReadonlySet<string> = (() => {
  const out = new Set<string>();
  const add = (list: unknown) => { if (Array.isArray(list)) for (const v of list) { const t = typeof v === "string" ? v : (v as Variant)?.text; if (t) { out.add(t); out.add(secondPerson(t)); } } };
  for (const f of Object.values(C.facets)) {
    for (const b of Object.values(f.bands)) { add(b.strength); add(b.direct); add(b.tip); }
    for (const dir of Object.values(f.gap ?? {})) for (const g of Object.values(dir)) { add(g.interpret); add(g.tip); }
    for (const a of Object.values(f.agree ?? {})) add(a);
  }
  for (const a of Object.values(C.areas)) for (const l of Object.values(a.combos)) add(l);
  for (const a of Object.values(C.attach)) { add(a.self); add(a.others); add(a.differ); }
  for (const l of Object.values(C.humor)) add(l);
  for (const l of Object.values(C.adapt)) add(l);
  for (const l of Object.values(C.focus)) add(l.variants);
  for (const l of Object.values(C.sense)) add(l);
  for (const r of Object.values(C.mbti)) for (const x of Object.values(r)) { add(x.self); add(x.others); }
  add(C.verdict);
  for (const l of Object.values(C.johari)) add(l);
  return out;
})();
const PICK_OK = /^facet:\w+:(band\.[\d-]+|gap\.(higher|lower)\.(g20|g40))\.conclusion#\d+$/;

/** 4장 표: 단계별로 보여야 하는 것 · 보이면 안 되는 것. */
export function stageProblems(s: ResultSheet): string[] {
  const out: string[] = [], r = STAGE_RANK[s.stage], sm = s.summary;
  const friendCols = s.indicators.filter(x => x.others !== null || x.friends !== null).map(x => x.name);
  if (r < 1) {
    if (s.head.agreement !== null) out.push("혼자 단계에 싱크로율");
    if (sm.words) out.push("혼자 단계에 친구들이 고른 말");
    if (s.johari) out.push("혼자 단계에 조하리");
  } else {
    if (!sm.words) out.push(`${s.stage} 단계에 친구들이 고른 말 없음`);
    if (!s.johari) out.push(`${s.stage} 단계에 조하리 없음`);
  }
  if (r < 2) {
    if (friendCols.length) out.push(`${s.stage} 단계에 친구 값: ${friendCols.join(" · ")}`);
    if (s.mbti.friendsOpen || s.mbti.others) out.push(`${s.stage} 단계에 MBTI 친구 열`);
    if (s.maps.attach?.others || s.humor.bars.some(b => b.others !== null)) out.push(`${s.stage} 단계에 지도 · 유머 친구 값`);
    if (sm.split || sm.same || sm.topOthers) out.push(`${s.stage} 단계에 갈린 · 같은 3개 / 친구 대표 결`);
  } else {
    if (!sm.split || !sm.same) out.push(`${s.stage} 단계에 갈린 · 같은 3개 없음`);
    if (!s.open.length) out.push(`${s.stage} 단계에 열린 면 0개`);
  }
  if (r < 3) {
    if (sm.names.others) out.push(`${s.stage} 단계에 남이 본 나 이름`);
    // 친구에게 묻는 테스트가 없는 결과지(④ 보기 · ④만 끝낸 주인의 전체)는 다음 사다리가 없는 게 맞다.
    const asks = s.scope !== 4 && (s.tests === undefined || s.tests.some(t => t !== 4));
    if (!s.next && asks) out.push(`${s.stage} 단계에 다음에 열리는 것 없음`);
    // 지도 · 유머 친구 값은 그 성향들이 모두 열렸을 때만(MEASURE-01 — 성향별 비교가 6개씩 따로 열린다; 예전 「전체 열림에만」을 바꿈).
    const opened = new Set(s.open);
    if (s.maps.attach?.others && !(opened.has("check") && opened.has("dist"))) out.push(`${s.stage} 단계에 가까운 관계 친구 값(확인 · 거리가 열리기 전)`);
    if (s.humor.othersStyle && !HUMOR_FACETS.every(f => opened.has(f))) out.push(`${s.stage} 단계에 유머 친구 값(유머 4성향이 열리기 전)`);
  } else {
    if (s.next) out.push("전체 열림에 다음에 열리는 것");
    // 친구에게 열린 면(friendFacets와 같은 규칙 — 내가 끝낸 친구 테스트의 면)만 친구 값이 있어야 한다.
    const mine = new Set(s.indicators.filter(x => x.self !== null).map(x => x.facet));
    const asked = FRIEND_TEST_IDS.filter(t => testOf(t).facets.every(f => mine.has(f))).flatMap(t => testOf(t).facets);
    const missing = s.indicators.filter(x => asked.includes(x.facet) && x.others === null).map(x => x.name);
    if (missing.length) out.push(`전체 열림인데 친구 값 없음: ${missing.join(" · ")}`);
  }
  if (s.next && s.next.top !== (s.stage === "solo")) out.push(`다음에 열리는 것 자리(${s.stage}: ${s.next.top ? "위" : "아래"})`);
  // 테스트 하나 보기(MEASURE-01): 다른 테스트 성향 · 결 이름 · MBTI가 섞이지 않는다.
  if (s.scope) {
    for (const x of s.indicators) if (FACET_TEST[x.facet] !== s.scope) out.push(`다른 테스트 성향: ${x.name}`);
    if ((sm.names.self || sm.names.others) && !(s.pair && s.scope <= 2)) out.push("결 이름(① · ② 둘 다 끝내기 전 · ③ · ④ 보기)");
    if (s.mbti.shown && !(s.pair && s.scope <= 2)) out.push("MBTI 비교(① · ② 둘 다 끝내기 전 · ③ · ④ 보기)");
  }
  for (const x of s.indicators) if ((x.others !== null || x.friends !== null) && !s.open.includes(x.facet)) out.push(`잠긴 면의 친구 값: ${x.name}`);
  for (const x of s.indicators) if (!FACET_BY_ID.get(x.facet)!.friend && (x.others !== null || x.friends !== null)) out.push(`나만 아는 면에 친구 값: ${x.name}`);
  return out;
}

export const ISSUE_MARK = /\d+\s?호(?![가-힣])|발행|No\.\s?[A-Z0-9]{5}|\d{4}\.\d{2}\.\d{2}/;
export function sheetProblems(s: ResultSheet): string[] {
  const out: string[] = [];
  const text = sheetToText(s);
  for (const l of rawPercent(text)) out.push(`원점수 %: ${l.trim()}`);
  for (const l of text.split("\n")) if (/undefined|NaN|null|\{[^}]*\}/.test(l)) out.push(`깨진 값: ${l.trim()}`);
  for (const x of s.indicators) {
    for (const it of x.friends ?? []) {
      if (it.dist && it.answered < ITEM_MIN_PEOPLE) out.push(`3명 미만 분포(${x.name}): ${it.situation}`);
      if (it.dist && it.dist.reduce((a, b) => a + b, 0) !== it.answered) out.push(`분포 합 틀림(${x.name}): ${it.situation}`);
    }
    if (x.friendFact && (x.friendPeople ?? 0) < FACT_MIN_PEOPLE) out.push(`3명 미만 친구 사실 줄(${x.name}): ${x.friendPeople}명`);
    for (const p of x.picks) if (!PICK_OK.test(p)) out.push(`해설 칸(${x.name}): ${p}`);
    for (const t of x.lines) {
      if (COMMENTARY.has(t)) out.push(`해설 문장(${x.name}): ${t}`);
      for (const re of BANNED) if (re.test(t)) out.push(`금지 표현(${x.name}): ${t}`);
      if (/\d\s?%|\d+점/.test(t)) out.push(`한 줄 뜻에 숫자(${x.name}): ${t}`);
    }
    if (x.lines.length > 2) out.push(`한 줄 뜻 ${x.lines.length}줄(${x.name})`);
    if (x.lines.reduce((n, t) => n + guesses(t), 0) > 1) out.push(`추측 2번(${x.name})`);
    if (x.self !== null && x.chip !== typeChip(x.facet, x.self)) out.push(`유형 칩 틀림(${x.name})`);
    if (x.others === null && x.lines.some(t => FRIEND_REF.test(t))) out.push(`친구 값 없는데 친구 문장(${x.name}): ${x.lines.join(" / ")}`);
  }
  const seen = new Map<string, string>();
  for (const x of s.indicators) for (const t of x.lines) { if (t === STALE_LINE || t === HIDDEN_LOCKED || t === NOT_YET_LINE) continue; const was = seen.get(t); if (was) out.push(`반복(${was} · ${x.name}): ${t}`); seen.set(t, x.name); }
  if (s.mbti.note !== MBTI_NOTE) out.push("MBTI 주석 없음");
  // 실시간 현황판(4.1): 호 · 발행일 · 날짜 · 보고서 번호는 어디에도 없다.
  for (const l of text.split("\n")) if (ISSUE_MARK.test(l)) out.push(`호 · 발행일 노출: ${l.trim()}`);
  const mbtiPart = text.split("■ MBTI 비교")[1]?.split("■")[0] ?? "";
  if (/같은 방향|반대/.test(mbtiPart)) out.push("MBTI 문장(같은 방향 · 반대)");
  // 2.2 유형: 결과지의 유형 글자 = 규칙 함수 결과(요약 칩 · 지도).
  const val = (f: FacetId) => s.indicators.find(x => x.facet === f)?.self ?? null;
  const c = val("check"), d = val("dist"), g = val("gain"), k = val("guard");
  const t = (label: string) => s.summary.types.find(x => x.label === label)?.value ?? null;
  if (c !== null && d !== null && (t("가까운 관계") !== mapTypeLabel(attachment(c, d), ATTACHMENT_LABEL) || s.maps.attach?.selfType !== t("가까운 관계"))) out.push("가까운 관계 유형 틀림");
  if (g !== null && k !== null && (t("나만 아는 나") !== mapTypeLabel(focusType(g, k), FOCUS_LABEL) || s.maps.focus?.selfType !== t("나만 아는 나"))) out.push("나만 아는 나 유형 틀림");
  out.push(...stageProblems(s));
  return [...new Set(out)];
}
