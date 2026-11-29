/**
 * 결 보고서 v2(docs/mirror/SPEC.md 「기록과 결 보고서」): 10꼭지 · 열림 단계 · 호 발행 · 근거 모두 보기 · 자동 점검. 순수 함수.
 * 글은 문장 뱅크(주 출처 C 창 뱅크 · src/data/mirror/reportBank.ts)에서만 고르고, 장면은 답에서만 뽑는다. 숫자는 막대 · 근거 표에만.
 * 판정(차이 20 · 5구간 · 가운데 40~59)은 모두 화면에 보이는 반올림 정수로 한다.
 * 한 꼭지는 한 눈으로만 말한다: 혼자 = 그 면의 내 구간 칸, 차이 있음 = 차이 칸만, 차이 없음 = 일치 칸 + 내 구간 칸. 구간을 섞지 않는다.
 */
import { WORDS } from "../../data/mirror/names";
import { FACETS, FACET_BY_ID, HUMOR_FACETS, MAIN_FACETS, QUESTION_BY_ID, questionsOf, type FacetId, type Question } from "../../data/mirror/questions";
import { BANNED, C, C_DROPPED, DOMAINS, HUMOR_QUIET, MIDDLE_LINE, NAME_LINE, SOLO_VERDICT, VERDICT, type Band5, type DomainKey, type Variant } from "../../data/mirror/reportBank";
import type { CardState, SceneShare } from "./card";
import { hash32 } from "./hash";
import {
  ATTACHMENT_LABEL, attachment, CLOSENESS_LABEL, counted, focusType, FOCUS_LABEL, friendsSplitAmong, humorStyle, MBTI_AXIS, nameOf, openState, othersScoreMap, othersScores,
  overallAgreement, people, personFacets, selfScores, wordFrequency, type Closeness, type FocusType, type FriendSession, type Level, type Mbti, type SelfAnswers,
} from "./measure";

export type Stage = "solo" | "words" | "domains" | "full";
export const STAGE_RANK: Readonly<Record<Stage, number>> = { solo: 0, words: 1, domains: 2, full: 3 };
export const ISSUE_GAP_DAYS = 7;
export type Bar = { name: string; self: number | null; others: number | null };
export type Section = {
  key: string; title: string; ask?: string; label?: string;
  bars?: Bar[]; head?: string; scenes?: string[]; body?: string[]; tip?: string; note?: string;
  rows?: { cells: string[] }[]; map?: { x: number; y: number; who: "나" | "남" }[]; lists?: { label: string; text: string }[];
  /** 이번 호에 쓴 장면 문항(다음 호에서 다른 장면을 고르려고 남긴다). */ used?: string[];
  /** 이번 꼭지에 쓴 뱅크 칸(자동 점검: 구간 섞임 · 가운데 단정). */ slots?: string[];
  /** 고른 변형 「칸#번호(1부터)」(다음 호의 겹침 피하기 · 자동 점검). */ picks?: string[];
  /** 이 꼭지 장면을 카드로 공유할 때(친구 쪽 선택이 2명 이상 답한 문항일 때만, 3명 원칙). */ share?: SceneShare;
};
export type Report = {
  /** 이 호를 쓴 내 측정 시도(다시 하기 뒤에는 새 호). */ attempt: number;
  issueNo: number; code: string; date: string; stage: Stage; people: number; answers: number; agreement: number | null;
  names: { self: string | null; others: string | null }; words: { self: string[]; friends: string[] };
  /** 남 수치가 열린 면 이름(근거 표 · 막대의 「남」은 여기 있는 면만). */ open: string[];
  /** 꼭지별 판정 열쇠(면별 구간 + 차이/일치 칸). 지난 호와 같으면 그 꼭지는 접는다. */ judges?: Record<string, string>;
  sections: Section[]; held: string[]; evidence: { rows: { name: string; self: number | null; others: number | null; answers: number }[]; people: number; byCloseness: { label: string; count: number }[] };
};
export type ReportInput = {
  seed: string; issueNo: number; code: string; date: string; mbti: Mbti | null; attempt?: number;
  self: SelfAnswers; selfWords: readonly number[] | null; sessions: readonly (FriendSession & { words?: readonly number[] | null })[]; prev?: Report | null;
};

const r0 = (x: number | null | undefined) => (x == null ? null : Math.round(x));
export const band5 = (s: number): Band5 => (s < 20 ? "0-19" : s < 40 ? "20-39" : s < 60 ? "40-59" : s < 80 ? "60-79" : "80-100");
export const isMid = (s: number) => s >= 40 && s <= 59;
const DIFF = 20;
const fname = (f: FacetId) => FACET_BY_ID.get(f)!.name;
const stageOf = (st: ReturnType<typeof openState>): Stage => (st.full ? "full" : st.domains.length ? "domains" : st.words ? "words" : "solo");
const side = (q: Question, level: Level): "a" | "b" => (level >= 2 ? q.key : q.key === "a" ? "b" : "a");
const act = (q: Question, s: "a" | "b") => q.self[s];
const FOCUS_KEY: Readonly<Record<FocusType, keyof typeof C.focus>> = { attack: "aggressive", defend: "defensive", allround: "allround", easy: "easygoing" };
const sentencesOf = (t: string) => t.split(/(?<=[.?!요])\s+/).map(x => x.trim()).filter(x => x.length > 6);
const guesses = (t: string) => t.match(/수 있어요/g)?.length ?? 0;
/** 문항 버전이 바뀌어 내 점수가 없는 면의 꼭지(감사 F3): 글 대신 이 한 줄. */
export const STALE_LINE = "바뀐 질문에 다시 답하면 열려요.";
/** 장면에 친구 쪽 선택을 쓰는 최소 사람 수: 그 영역에 답한 친구(감사 F1 · 친밀도 묶음 숨김과 같은 3명 원칙). */
export const SCENE_MIN_PEOPLE = 3;
/** 친구 답을 말하는 문장(혼자 단계에서는 쓰지 않는다). 「친구는 서운할 수 있어요」 같은 일반 친구는 괜찮다. */
const FRIEND_REF = /친구들|친구 (한 명의 )?눈|친구 답|친구 \{|친구가 본/;

type Cand = { i: number; text: string; flags: Variant["flags"] };
/**
 * 뱅크 고르기: 사람마다 고정 시드 · 지난 호 문장 피함 · 혼자 단계에서 친구 답을 전제한 문장(FRIEND_REF) 거름 · 「이 사람」 거름 · 꼭지당 추측 1번 · 자리표 채움.
 * v2 flags(2026-11-30): opp = 한쪽이 가운데(40~59)인 차이에서는 고르지 않는다 · dup = 같은 칸에서 뜻이 겹치는 변형은 한 사람에게 함께 내지 않는다(이번 호 · 지난 호).
 *  friends 표시는 일반적인 친구 언급까지 잡아서 거르는 데 쓰지 않는다(덕짱 2-3 보충). 「미정비」 칸(flags null)은 지금 규칙으로만 거른다.
 */
class Picker {
  constructor(private seed: string, private avoid: ReadonlySet<string>, private friendStage: boolean, private prevPicks: ReadonlyMap<string, ReadonlySet<number>> = new Map()) {}
  guessed = false;
  slots: string[] = [];
  picks: string[] = [];
  private used = new Map<string, Set<number>>();
  reset() { this.guessed = false; const out = { slots: this.slots, picks: this.picks }; this.slots = []; this.picks = []; return out; }
  pick(slot: string, list: readonly (string | Variant)[] | undefined, vars: Record<string, string> = {}, reject?: (t: string) => boolean, opts: { noOpp?: boolean } = {}): string | null {
    if (!list?.length || C_DROPPED.has(slot)) return null;
    const fill = (t: string) => Object.entries(vars).reduce((x, [k, v]) => x.split(`{${k}}`).join(v), t).replace(/\s*\{장면\}\s*/g, " ").trim();
    const items: Cand[] = list.map((v, i) => (typeof v === "string" ? { i, text: v, flags: null } : { i, text: v.text, flags: v.flags }));
    const start = hash32(`${this.seed}:${slot}`) % items.length;
    const ordered = items.map((_, k) => items[(start + k) % items.length]).map(c => ({ ...c, text: fill(c.text) })).filter(c => !/\{[^}]+\}/.test(c.text));
    const pool = opts.noOpp ? ordered.filter(c => !c.flags?.opp) : ordered;
    const solo = pool.filter(c => this.friendStage || !FRIEND_REF.test(c.text));
    // 겹침: 이번 호에 이 칸에서 이미 쓴 변형, 이번 호 · 지난 호에 쓴 변형과 dup로 묶인 변형은 뺀다(다 빠지면 그대로).
    //  지난 호와 똑같은 변형은 dup가 아니다(판정이 바뀐 꼭지는 같은 줄이 다시 나와도 된다, 결정 55). 겹치는 다른 변형보다 그것을 다시 쓴다.
    const usedNow = this.used.get(slot) ?? new Set<number>(), usedAll = [...usedNow, ...(this.prevPicks.get(slot) ?? [])];
    const dupOf = (i: number) => (items[i]?.flags?.dup ?? []).map(n => n - 1);
    const clash = (c: Cand) => usedNow.has(c.i) || usedAll.some(j => j !== c.i && (dupOf(c.i).includes(j) || dupOf(j).includes(c.i)));
    const fresh = solo.filter(c => !clash(c)), cands = fresh.length ? fresh : solo;
    const ok = (c: Cand, strict: number) => (strict < 1 || !c.text.includes("이 사람")) && guesses(c.text) <= (this.guessed ? 0 : 1) && (strict < 2 || !sentencesOf(c.text).some(x => this.avoid.has(x)));
    const find = (f: (c: Cand) => boolean) => cands.find(f);
    const c = (reject ? find(x => ok(x, 2) && !reject(x.text)) ?? find(x => ok(x, 0) && !reject(x.text)) : undefined) ?? find(x => ok(x, 2)) ?? find(x => ok(x, 1)) ?? find(x => ok(x, 0));
    if (!c) return null;
    const out = secondPerson(c.text);
    if (guesses(out)) this.guessed = true;
    this.slots.push(slot);
    this.picks.push(`${slot}#${c.i + 1}`);
    if (!this.used.has(slot)) this.used.set(slot, new Set());
    this.used.get(slot)!.add(c.i);
    return out;
  }
}
/** 「이 사람」 → 2인칭(남은 것만; 고를 때 먼저 거른다). */
const secondPerson = (t: string) => t.replace(/이 사람 덕에/g, "덕분에").replace(/이 사람이 온 뒤로/g, "내가 온 뒤로").replace(/이 사람의 /g, "내 ").replace(/이 사람이 /g, "내가 ").replace(/이 사람은 /g, "나는 ").replace(/이 사람을 /g, "나를 ").replace(/이 사람에게/g, "나에게").replace(/이 사람 /g, "");

/** 혼자 장면: 그 면 점수와 같은 방향으로 답한 문항, 그중 확실히(끝 점)를 먼저(지난 호에 쓴 문항은 피한다). */
function soloScene(self: SelfAnswers, facet: FacetId, avoid: ReadonlySet<string>, score: number | null): { id: string; text: string } | null {
  const up = (score ?? 50) >= 50;
  const qs = questionsOf(facet).filter(q => { const a = self.get(q.id), l = a?.level; return l != null && a!.version === q.version && (score === null || (l >= 2) === up); });
  const strong = qs.filter(q => [0, 3].includes(self.get(q.id)!.level as number));
  const q = [...strong.filter(q => !avoid.has(q.id)), ...strong, ...qs.filter(q => !avoid.has(q.id)), ...qs][0];
  if (!q) return null;
  const lv = self.get(q.id)!.level as Level;
  return { id: q.id, text: `"${q.self.situation.replace(/"/g, "'")}" → ${act(q, side(q, lv))} · ${lv === 0 || lv === 3 ? "확실히" : "조금"}` };
}
/** 그 영역(면 묶음)에 실제 답을 한 친구 수. */
const areaPeople = (sessions: readonly FriendSession[], area: readonly FacetId[]) =>
  sessions.filter(s => s.answers.some(a => a.level !== null && area.includes(QUESTION_BY_ID.get(a.questionId)?.facet as FacetId))).length;
/**
 * 비교 장면: 결론과 같은 쪽(갈렸다 → 갈린 문항, 같다 → 같은 문항)만. 반반은 쓰지 않는다.
 * 친구 쪽 선택은 그 영역에 답한 친구가 3명 이상일 때만 쓴다: 그 문항 답이 2개 이상이면 「친구 n명 중 m명은」, 1개면 「친구 중에는 …를 고른 사람도 있었어요」.
 * 3명 미만이면 내 쪽 답만(혼자 장면과 같은 꼴). 친구 한 명의 한 문항 답이 그대로 드러나지 않게(감사 F1).
 */
function compareScene(self: SelfAnswers, sessions: readonly FriendSession[], facet: FacetId, avoid: ReadonlySet<string>, wantSplit: boolean, area: readonly FacetId[], score: number | null): { id: string; text: string; share?: SceneShare } | null {
  if (areaPeople(sessions, area) < SCENE_MIN_PEOPLE) return soloScene(self, facet, avoid, score);
  let best: { q: Question; n: number; k: number; theirs: "a" | "b"; score: number } | null = null;
  for (const q of questionsOf(facet)) {
    const mine = self.get(q.id)?.level;
    if (mine == null) continue;
    const sides = sessions.flatMap(s => s.answers.filter(a => a.questionId === q.id && a.level !== null).map(a => side(q, a.level as Level)));
    if (!sides.length) continue;
    const a = sides.filter(x => x === "a").length, major: "a" | "b" = a * 2 >= sides.length ? "a" : "b", k = major === "a" ? a : sides.length - a;
    if (k * 2 === sides.length || (major !== side(q, mine as Level)) !== wantSplit) continue;
    const rank = (sides.length >= 2 ? 1000 : 0) + k * 10 + sides.length - (avoid.has(q.id) ? 50 : 0);
    if (!best || rank > best.score) best = { q, n: sides.length, k, theirs: major, score: rank };
  }
  if (!best) return null;
  const { q, n, k, theirs } = best, mine = act(q, side(q, self.get(q.id)!.level as Level));
  const sit = `"${q.self.situation.replace(/"/g, "'")}" →`, share: SceneShare | undefined = n >= 2 ? { q: q.id, side: theirs, n, k } : undefined;
  if (wantSplit) return { id: q.id, share, text: n >= 2 ? `${sit} 나는 「${mine}」, 친구 ${n}명 중 ${k}명은 「${act(q, theirs)}」.` : `${sit} 나는 「${mine}」. 친구 중에는 「${act(q, theirs)}」를 고른 사람도 있었어요.` };
  return { id: q.id, share, text: n >= 2 ? `${sit} 나와 친구 ${n}명 중 ${k}명이 「${mine}」.` : `${sit} 나는 「${mine}」. 친구 중에도 「${mine}」를 고른 사람이 있었어요.` };
}
/** 그 면에 답한 친구 수 · 나와 같은 쪽(50 기준)으로 본 친구 수(일치 칸 {n명} · {m명}). */
function agreeCount(sessions: readonly FriendSession[], f: FacetId, high: boolean): { n: number; m: number } {
  const xs = sessions.map(s => personFacets(s).get(f)?.score).filter((x): x is number => x != null);
  return { n: xs.length, m: xs.filter(x => (Math.round(x) >= 50) === high).length };
}

/**
 * 공유 카드 · 링크 미리보기의 숫자 · 이름(src/lib/mirror/card.ts): 보고서 머리와 같은 계산(일치는 친구 답 17개부터 · 남이 본 나 이름은 비교 분석이 열린 뒤).
 * 친구 수는 실제 답이 있는 사람(주인 기기 제외).
 */
export function cardState(self: SelfAnswers, all: readonly FriendSession[], seed: string): CardState {
  const sessions = counted(all), st = openState(sessions);
  return {
    selfName: nameOf(selfScores(self), seed)?.text ?? null,
    othersName: st.full ? nameOf(othersScoreMap(othersScores(sessions)), `${seed}:others`)?.text ?? null : null,
    agreement: st.words ? r0(overallAgreement(self, sessions)) : null,
    friends: people(sessions).total,
  };
}

export function buildReport(input: ReportInput): Report {
  const sessions = counted(input.sessions as FriendSession[]);
  const selfRaw = selfScores(input.self), oFull = othersScores(sessions), othersRaw = othersScoreMap(oFull);
  const st = openState(sessions), stage = stageOf(st), p = people(sessions);
  const card = cardState(input.self, sessions, input.seed), agreement = card.agreement;
  // 판정은 화면 정수로.
  const S: Partial<Record<FacetId, number>> = Object.fromEntries(FACETS.flatMap(f => (selfRaw[f.id] == null ? [] : [[f.id, Math.round(selfRaw[f.id]!)]])));
  const domainOpen = (title: string) => st.full || st.domains.includes(title);
  const openFacets = new Set<FacetId>(st.full ? FACETS.filter(f => f.friend && othersRaw[f.id] != null).map(f => f.id)
    : DOMAINS.filter(d => domainOpen(d.title)).flatMap(d => d.facets.filter(f => (oFull[f]?.answers ?? 0) >= 3 && othersRaw[f] != null)));
  const O: Partial<Record<FacetId, number>> = Object.fromEntries([...openFacets].map(f => [f, Math.round(othersRaw[f]!)]));
  const avoidScenes = new Set((input.prev?.sections ?? []).flatMap(s => s.used ?? []));
  const avoidText = new Set(input.prev ? reportLines(input.prev).flatMap(l => sentencesOf(l.text)) : []);
  const prevPicks = new Map<string, Set<number>>();
  for (const x of (input.prev?.sections ?? []).flatMap(s => s.picks ?? [])) { const m = /^(.*)#(\d+)/.exec(x); if (m) { if (!prevPicks.has(m[1])) prevPicks.set(m[1], new Set()); prevPicks.get(m[1])!.add(Number(m[2]) - 1); } }
  const P = new Picker(input.seed, avoidText, st.words, prevPicks);
  const wf = st.words ? wordFrequency(input.sessions.filter(s => !s.ownerDevice).map(s => ({ words: s.words ?? [] }))) : [];
  const friendWords = wf.slice(0, 3).map(w => WORDS[w.word]);
  const wordCount = new Map<string, number>(wf.map(w => [WORDS[w.word], w.count]));
  const selfWords = (input.selfWords ?? []).map(w => WORDS[w]);
  const names: Report["names"] = { self: card.selfName, others: card.othersName };
  const sections: Section[] = [];
  const judges: Record<string, string> = {};
  const push = (s: Section, judge: string) => { judges[s.key] = judge; const { slots, picks } = P.reset(); sections.push({ ...s, slots, picks }); };
  const delta = (f: FacetId) => (S[f] != null && O[f] != null ? O[f]! - S[f]! : null);
  /** 두 값의 관계(화면 정수): 차이(서로 다른 쪽) · 같은 극(차이 20 이상) · 일치(같은 극, 20 미만) · 가까움(20 미만, 하나라도 40~59). */
  const rel = (f: FacetId): Rel | null => (delta(f) === null ? null : relOf(S[f]!, O[f]!));
  const judgeOf = (f: FacetId) => S[f] == null ? `${f}:-` : `${f}:${band5(S[f]!)}${O[f] != null ? `/${band5(O[f]!)}:${rel(f)}${rel(f) === "gap" ? (delta(f)! > 0 ? "+" : "-") + (Math.abs(delta(f)!) >= 40 ? "40" : "20") : ""}` : ""}`;
  const gapKey = (d: number) => (Math.abs(d) >= 40 ? "40+" : "20-39") as "40+" | "20-39";
  const gName = (d: number) => (Math.abs(d) >= 40 ? "g40" : "g20");
  /** 차이 칸: 결론 · 해석 · 알아 두면(같은 방향 · 크기). 떨어진 칸은 같은 방향의 다른 크기로. 「이 면에서」 → 면 이름. */
  const gapCell = (f: FacetId, d: number, part: "conclusion" | "interpret" | "tip") => {
    const dir = d > 0 ? "higher" : "lower", cell = C.facets[f].gap?.[dir];
    // 한쪽이 가운데(40~59)면 「반대쪽」을 전제한 변형(opp)은 쓰지 않는다.
    const noOpp = isMid(S[f]!) || isMid(O[f]!);
    const t = P.pick(`facet:${f}:gap.${dir}.${gName(d)}.${part}`, cell?.[gapKey(d)][part], {}, undefined, { noOpp }) ?? P.pick(`facet:${f}:gap.${dir}.${gName(d) === "g40" ? "g20" : "g40"}.${part}`, cell?.[gapKey(d) === "40+" ? "20-39" : "40+"][part], {}, undefined, { noOpp });
    return t && t.replace(/이 면에서/g, `${fname(f)}에서`);
  };
  const bandCell = (f: FacetId, part: "conclusion" | "strength" | "direct" | "tip", reject?: (t: string) => boolean) => { const b = band5(S[f]!); return P.pick(`facet:${f}:band.${b}.${part}`, C.facets[f].bands[b][part], {}, reject); };
  /** 강점 + 직설: 같은 장면 · 핵심어를 쓰는 직설은 피한다. */
  const strengthDirect = (f: FacetId): string[] => {
    const s = bandCell(f, "strength"), d = bandCell(f, "direct", t => !!s && overlap(s, t).length > 0);
    return [s, d].filter((x): x is string => !!x);
  };
  const agreeCell = (f: FacetId) => {
    const s = S[f]!, high = s >= 60, { n, m } = agreeCount(sessions, f, high);
    // 「n명 중 m명」은 n이 2 이상일 때만(감사 F1). 없으면 그 자리표가 든 변형은 빠진다.
    return P.pick(`facet:${f}:agree.${high ? "high" : "low"}`, C.facets[f].agree?.[high ? "high" : "low"], n >= 2 && m * 2 > n ? { "n명": `${n}명`, "m명": `${m}명` } : {});
  };
  /** 같은 극인데 20점 이상 벌어짐: 차이 칸 대신 이 틀. */
  const samePoleLine = (f: FacetId) => { const s = S[f]!, o = O[f]!, fc = FACET_BY_ID.get(f)!; return `${josa(fc.name, "은는")} 나도 친구들도 「${s >= 60 ? fc.high : fc.low}」 쪽으로 봤어요. 친구들이 나보다 ${Math.abs(o - 50) > Math.abs(s - 50) ? "더" : "덜"} 그렇게 봤어요.`; };
  const nearLine = (f: FacetId) => `${josa(fname(f), "은는")} 친구들도 크게 다르지 않게 봤어요.`;
  /** 비교된 면 하나로 꼭지 글: 관계마다 한 눈. */
  const compareFacet = (f: FacetId, area: readonly FacetId[]) => {
    const r = rel(f)!, dt = delta(f)!;
    if (r === "gap") {
      const scene = compareScene(input.self, sessions, f, avoidScenes, true, area, S[f]!);
      return { head: gapCell(f, dt, "conclusion"), scene, body: [gapCell(f, dt, "interpret")].filter((x): x is string => !!x), tip: gapCell(f, dt, "tip") };
    }
    const scene = compareScene(input.self, sessions, f, avoidScenes, false, area, S[f]!);
    const head = r === "samePole" ? samePoleLine(f) : r === "agree" ? agreeCell(f) ?? bandCell(f, "conclusion") : bandCell(f, "conclusion");
    return { head, scene, body: [...(r === "near" ? [nearLine(f)] : []), ...strengthDirect(f)], tip: bandCell(f, "tip") };
  };

  // 가장 크게 갈린 영역(하나만 표시): 서로 다른 쪽으로 20점 이상.
  let widest: { key: DomainKey; d: number } | null = null;
  for (const d of DOMAINS) for (const f of d.facets) { const x = delta(f); if (x !== null && rel(f) === "gap" && (!widest || Math.abs(x) > Math.abs(widest.d))) widest = { key: d.key, d: x }; }

  // 1. 요약: 일치 85 이상이면 일치 문장부터. 이름이 갈렸다는 틀은 85 미만일 때만.
  {
    const nm = nameOf(selfRaw, input.seed);
    const nounWord = nm?.text.split(" ").slice(-1)[0] === "균형가" ? "균형가" : nm?.text.match(/(표정 부자|\S+)$/)?.[1] ?? "";
    const twoNames = names.self && names.others && names.self !== names.others && (agreement ?? 0) < 85;
    const verdict = stage === "solo" ? (NAME_LINE[nounWord] ?? SOLO_VERDICT[(input.issueNo - 1) % 2])
      : twoNames ? P.pick("verdict", C.verdict, { "내 이름": names.self!, "남 이름": names.others! })!
        : VERDICT[(agreement ?? 0) >= 85 ? "close" : (agreement ?? 0) >= 70 ? "mixed" : "far"][(input.issueNo - 1) % 2];
    const body = [verdict];
    if (widest) body.push(`가장 크게 갈린 곳은 ${ida(DOMAINS.find(d => d.key === widest!.key)!.title)}.`);
    if (input.prev && input.prev.agreement !== null && agreement !== null && agreement !== input.prev.agreement) body.push(`지난 호보다 일치가 ${agreement > input.prev.agreement ? "올랐어요" : "내렸어요"}.`);
    else if (input.prev && p.total > input.prev.people) body.push("지난 호 뒤로 답한 친구가 늘었어요.");
    push({ key: "summary", title: "요약", ask: "한 줄로 나는?", body, lists: [
      ...(friendWords.length ? [{ label: "친구들이 고른 말", text: quoteList(friendWords) }] : []),
      ...(selfWords.length ? [{ label: "내가 고른 말", text: quoteList(selfWords) }] : []),
    ] }, "summary");
  }

  // 2. MBTI와 비교(입력한 사람만)
  if (input.mbti) {
    type Fit = "same" | "slight-same" | "center" | "slight-opp" | "opp";
    const FIT_LABEL: Record<Fit, string> = { same: "같은 방향", "slight-same": "살짝 같은 방향", center: "가운데", "slight-opp": "살짝 반대", opp: "반대" };
    const fit = (letter: string, x: number): Fit => { if (x === 50) return "center"; const toward = MBTI_AXIS[letter][1] ? x > 50 : x < 50; return toward ? (isMid(x) ? "slight-same" : "same") : isMid(x) ? "slight-opp" : "opp"; };
    const AX: Record<string, keyof typeof C.mbti> = { E: "EI", I: "EI", S: "SN", N: "SN", T: "TF", F: "TF", J: "JP", P: "JP" };
    const rows = [...input.mbti].map(letter => { const f = MBTI_AXIS[letter][0], s = S[f] ?? null, o = st.full ? O[f] ?? null : null; return { letter, f, s, o, sf: s === null ? null : fit(letter, s), of: o === null ? null : fit(letter, o) }; });
    const known = rows.filter(r => r.s !== null);
    const pickLine = (): string | null => {
      if (!known.length) return null;
      const rows = known;
      const r1 = rows.find(r => r.of === "opp"); if (r1) return P.pick(`mbti:${AX[r1.letter]}:opposite.others`, C.mbti[AX[r1.letter]].opposite.others);
      const r2 = rows.find(r => r.sf === "opp"); if (r2) return P.pick(`mbti:${AX[r2.letter]}:opposite.self`, C.mbti[AX[r2.letter]].opposite.self);
      const r3 = rows.find(r => r.sf === "slight-opp"); if (r3) return P.pick(`mbti:${AX[r3.letter]}:slight.self`, C.mbti[AX[r3.letter]].slight.self);
      const r4 = rows.find(r => r.of === "slight-opp"); if (r4) return P.pick(`mbti:${AX[r4.letter]}:slight.others`, C.mbti[AX[r4.letter]].slight.others);
      const r5 = rows.find(r => r.sf === "same") ?? rows[0]; return P.pick(`mbti:${AX[r5.letter]}:same.${st.full ? "others" : "self"}`, C.mbti[AX[r5.letter]].same[st.full ? "others" : "self"]);
    };
    const line = pickLine();
    push({ key: "mbti", title: `MBTI와 비교 (${input.mbti})`, ask: "내가 아는 내 유형과 맞나?", body: line ? [line] : [],
      rows: [{ cells: ["MBTI", "측정(나)", ...(st.full ? ["남이 본 나"] : [])] }, ...rows.map(r => ({ cells: [r.letter, r.s === null ? `${fname(r.f)} -` : `${fname(r.f)} ${r.s}% · ${FIT_LABEL[r.sf!]}`, ...(st.full ? [r.o === null ? "-" : `${fname(r.f)} ${r.o}% · ${FIT_LABEL[r.of!]}`] : [])] }))] },
      `${input.mbti}:${rows.map(r => `${r.sf ?? "-"}/${r.of ?? "-"}`).join(",")}`);
  }

  // 3~7. 영역: 면 × 5구간 칸. 머리 → 장면 → 강점·직설 → 알아 두면.
  for (const d of DOMAINS) {
    const [fa, fb] = d.facets;
    const bars: Bar[] = d.facets.map(f => ({ name: fname(f), self: S[f] ?? null, others: O[f] ?? null }));
    const label = widest?.key === d.key ? "가장 크게 갈린 곳" : undefined;
    if (S[fa] == null || S[fb] == null) { push({ key: d.key, title: d.title, ask: d.ask, bars, head: STALE_LINE }, `stale:${judgeOf(fa)}:${judgeOf(fb)}`); continue; }
    const far = Math.abs(S[fb]! - 50) > Math.abs(S[fa]! - 50) ? fb : fa;
    const compared = d.facets.filter(f => O[f] != null);
    if (!compared.length) {
      const combo = `${S[fa]! >= 50 ? "H" : "L"}${S[fb]! >= 50 ? "H" : "L"}` as "HH" | "HL" | "LH" | "LL", poles = !isMid(S[fa]!) && !isMid(S[fb]!);
      const head = poles ? P.pick(`area:${d.area}:${combo}`, C.areas[d.area].combos[combo]) : bandCell(far, "conclusion");
      const scene = soloScene(input.self, far, avoidScenes, S[far]!);
      push({ key: d.key, title: d.title, ask: d.ask, bars, head: head ?? undefined, scenes: scene ? [scene.text] : [], body: strengthDirect(far), tip: tipOf(bandCell(far, "tip")), used: scene ? [scene.id] : [] },
        `${poles ? combo : "-"}:${judgeOf(fa)}:${judgeOf(fb)}:${far}`);
      continue;
    }
    // 차이(서로 다른 쪽)가 있으면 그중 큰 면, 아니면 50에서 더 먼 면.
    const gaps = compared.filter(f => rel(f) === "gap").sort((x, y) => Math.abs(delta(y)!) - Math.abs(delta(x)!));
    const f = gaps[0] ?? (compared.includes(far) ? far : compared[0]);
    const c = compareFacet(f, d.facets);
    const split = compared.find(g => friendsSplitAmong(sessions, g));
    const body = [...c.body, ...(split ? [`${josa(fname(split), "은는")} 친구들 사이에서도 갈렸어요.`] : [])];
    push({ key: d.key, title: d.title, ask: d.ask, label, bars, head: c.head ?? undefined, scenes: c.scene ? [c.scene.text] : [], share: c.scene?.share, body, tip: tipOf(c.tip), used: c.scene ? [c.scene.id] : [] },
      `${f}:${judgeOf(fa)}:${judgeOf(fb)}:${split ?? "-"}`);
  }

  // 8. 가까운 관계: 둘 다 가운데 = 유형 없이 한 줄 · 하나만 가운데 = 「~에 가까워요」만 · 아니면 유형 + 문장. 85에서는 친구 쪽 한 줄.
  if (S.check == null || S.dist == null) push({ key: "attach", title: "가까운 관계", ask: "가까운 사람에게 나는?", head: STALE_LINE }, "stale");
  else {
    const c = S.check, ds = S.dist, a = attachment(c, ds), t = C.attach[a.type];
    const map: Section["map"] = [{ x: c, y: ds, who: "나" }];
    const selfState = isMid(c) && isMid(ds) ? "mid" : isMid(c) || isMid(ds) ? `near-${a.type}` : a.type;
    let head: string, note: string | undefined;
    const body: string[] = [];
    if (selfState === "mid") { head = MIDDLE_LINE.attach; note = "10개 질문으로 본 경향이에요."; }
    else if (selfState.startsWith("near")) { head = `${ATTACHMENT_LABEL[a.type]}에 가까워요.`; note = "10개 질문으로 본 경향이에요."; }
    else { head = ida(ATTACHMENT_LABEL[a.type]) + "."; const x = P.pick(`attach:${a.type}:self`, t.self); if (x) body.push(x); }
    let otherState = "-";
    if (st.full && O.check != null && O.dist != null) {
      const oc = O.check, od = O.dist, ot = attachment(oc, od).type;
      map.push({ x: oc, y: od, who: "남" });
      otherState = isMid(oc) && isMid(od) ? "mid" : isMid(oc) || isMid(od) ? `near-${ot}` : ot;
      const line = otherState === "mid" ? MIDDLE_LINE.attachOthers
        : otherState.startsWith("near") ? `친구들 눈에는 ${ATTACHMENT_LABEL[ot]}에 가까워요.`
          : ot === a.type && !selfState.startsWith("near") && selfState !== "mid" ? P.pick(`attach:${ot}:others`, C.attach[ot].others)
            : selfState === a.type ? P.pick(`attach:${a.type}:differ`, t.differ) : `친구들 눈에는 ${ida(ATTACHMENT_LABEL[ot])}.`;
      if (line) body.push(line);
    }
    push({ key: "attach", title: "가까운 관계", ask: "가까운 사람에게 나는?", bars: [{ name: "확인", self: c, others: O.check ?? null }, { name: "거리", self: ds, others: O.dist ?? null }], head, body, map, note }, `${selfState}:${otherState}`);
  }

  // 9. 유머: 서로 다른 쪽으로 20점 이상 갈린 면이 있으면 그 차이 칸, 아니면 대표 스타일. 85에서 친구 쪽 대표 스타일이 다르면 한 줄.
  if (HUMOR_FACETS.some(f => S[f] == null)) push({ key: "humor", title: "유머", ask: "나는 어떻게 웃기나?", head: STALE_LINE }, "stale");
  else {
    const style = humorStyle(S), quiet = style === null || S[style]! < 50;
    const hf = (["mood", "cope", "tease", "selfdp"] as const);
    const bars = hf.map(f => ({ name: fname(f), self: S[f] ?? null, others: O[f] ?? null }));
    const gapF = hf.filter(f => rel(f) === "gap").sort((x, y) => Math.abs(delta(y)!) - Math.abs(delta(x)!))[0];
    const os = st.full && hf.every(f => O[f] != null) ? humorStyle(O) : null;
    const osLine = os && os !== style && O[os]! >= 50 ? `친구들은 ${fname(os)} 쪽 웃음을 더 많이 봤어요.` : null;
    const judge = `${quiet ? "quiet" : style}:${gapF ? judgeOf(gapF) : "-"}:${os ?? "-"}`;
    if (gapF) {
      const c = compareFacet(gapF, HUMOR_FACETS);
      push({ key: "humor", title: "유머", ask: "나는 어떻게 웃기나?", bars, head: c.head ?? undefined, scenes: c.scene ? [c.scene.text] : [], share: c.scene?.share, body: [...c.body, ...(osLine ? [osLine] : [])], tip: tipOf(c.tip), used: c.scene ? [c.scene.id] : [] }, judge);
    } else if (quiet) {
      push({ key: "humor", title: "유머", ask: "나는 어떻게 웃기나?", bars, head: HUMOR_QUIET.head, body: [HUMOR_QUIET.strength, HUMOR_QUIET.direct, ...(osLine ? [osLine] : [])] }, judge);
    } else {
      const scene = soloScene(input.self, style!, avoidScenes, S[style!]!);
      const r = rel(style!), extra = r === "agree" ? agreeCell(style!) : r === "samePole" ? samePoleLine(style!) : r === "near" ? nearLine(style!) : null;
      push({ key: "humor", title: "유머", ask: "나는 어떻게 웃기나?", bars, head: `대표 스타일은 ${ida(fname(style!))}.`, scenes: scene ? [scene.text] : [], body: [P.pick(`humor:${style}`, C.humor[style as keyof typeof C.humor]), extra, osLine].filter((x): x is string => !!x), used: scene ? [scene.id] : [] }, judge);
    }
  }

  // 10. 조하리 창
  {
    const lists: { label: string; text: string }[] = [];
    const fw = new Set(friendWords), sw = new Set(selfWords);
    const both = [...sw].filter(w => fw.has(w)), onlyFriends = friendWords.filter(w => !sw.has(w)), onlyMe = st.words ? [...sw].filter(w => !fw.has(w)) : [];
    const wordVars = (ws: string[]) => ({ "단어": ws.join("」 · 「"), ...(ws.length === 1 && wordCount.get(ws[0]) && p.total >= 2 ? { "n명": `${p.total}명`, "m명": `${wordCount.get(ws[0])}명` } : {}) });
    const blind = st.full ? MAIN_FACETS.filter(f => rel(f) === "gap").sort((x, y) => Math.abs(delta(y)!) - Math.abs(delta(x)!)) : [];
    // 「나만 아는 나」(얻기·지키기 + 감각)를 먼저 고른다: 감각 칸은 추측 없는 변형이 적어서, 앞 줄이 꼭지당 추측 1번을 먼저 쓰면 통째로 빠진다.
    //  보이는 순서는 그대로(열린 나 → 나만 모르는 나 → … → 나만 아는 나).
    const hiddenDone = S.gain != null && S.guard != null && S.sense != null;
    let focusJudge = "-", knownOnly: string | null = null;
    if (hiddenDone) {
      const g = S.gain!, k = S.guard!, ft = focusType(g, k);
      focusJudge = isMid(g) && isMid(k) ? "mid" : isMid(g) || isMid(k) ? `near-${ft}` : ft;
      const sense = P.pick(`sense:${band5(S.sense!)}`, C.sense[band5(S.sense!)]);
      const focus = focusJudge === "mid" ? MIDDLE_LINE.focus
        : focusJudge.startsWith("near") ? P.pick("focus-near", [`속마음은 ${FOCUS_LABEL[ft]}에 가까워요.`, `얻기와 지키기로 보면 ${FOCUS_LABEL[ft]} 쪽에 가까워요.`, `잃을 것과 얻을 것 사이에서는 ${FOCUS_LABEL[ft]}에 가까운 편이에요.`])
          : [P.pick("focus-head", [`속마음은 ${ida(FOCUS_LABEL[ft])}.`, `얻기와 지키기로 보면 ${ida(FOCUS_LABEL[ft])}.`]), P.pick(`focus:${FOCUS_KEY[ft]}`, C.focus[FOCUS_KEY[ft]].variants)].filter(Boolean).join(" ");
      knownOnly = [focus, sense].filter(Boolean).join(" ");
    }
    if (st.full) {
      const open = MAIN_FACETS.filter(f => rel(f) === "agree");
      const unknown = MAIN_FACETS.filter(f => S[f] != null && O[f] != null && isMid(S[f]!) && isMid(O[f]!));
      lists.push({ label: "열린 나", text: [both.length ? P.pick("johari:open", C.johari.open, wordVars(both)) : null, open.length ? `${joinTopic(open.slice(0, 4).map(fname))} 양쪽이 같게 봤어요.` : null].filter(Boolean).join(" ") || "양쪽이 똑같이 고른 말은 아직 없어요." });
      lists.push({ label: "나만 모르는 나", text: [onlyFriends.length ? P.pick("johari:blind", C.johari.blind, wordVars(onlyFriends)) : null, blind.length ? `${joinTopic(blind.slice(0, 3).map(fname))} 친구들 눈에 다르게 비쳐요.` : null].filter(Boolean).join(" ") || "친구들만 본 내 모습은 아직 뚜렷하지 않아요." });
      if (unknown.length) lists.push({ label: "아직 모르는 나", text: `${joinTopic(unknown.slice(0, 3).map(fname))} 나도 친구도 아직 가운데예요.` });
    } else if (friendWords.length) {
      if (both.length) { const x = P.pick("johari:open", C.johari.open, wordVars(both)); if (x) lists.push({ label: "열린 나", text: x }); }
      if (onlyFriends.length) { const x = P.pick("johari:blind", C.johari.blind, wordVars(onlyFriends)); if (x) lists.push({ label: "나만 모르는 나", text: x }); }
    }
    if (knownOnly !== null) {
      lists.push({ label: "나만 아는 나", text: knownOnly });
      if (onlyMe.length) { const x = P.pick("johari:hidden", C.johari.hidden, wordVars(onlyMe)); if (x) lists.push({ label: "나만 고른 말", text: x }); }
    }
    // 맞춤: 85에서는 나와 남을 비교(관계마다 한 눈). 내 점수가 없으면(문항 버전이 바뀜) 뺀다.
    if (S.adapt != null) {
      const s = S.adapt, r = rel("adapt"), dt = delta("adapt");
      const text = r === "gap" ? [gapCell("adapt", dt!, "conclusion"), gapCell("adapt", dt!, "interpret")].filter(Boolean).join(" ")
        : r === "samePole" ? [samePoleLine("adapt"), bandCell("adapt", "conclusion")].filter(Boolean).join(" ")
          : r === "agree" ? agreeCell("adapt")
            : r === "near" ? [bandCell("adapt", "conclusion"), nearLine("adapt")].filter(Boolean).join(" ")
              : isMid(s) ? bandCell("adapt", "conclusion") : P.pick(`adapt:${s >= 50 ? "high" : "low"}`, C.adapt[s >= 50 ? "high" : "low"]);
      if (text) lists.push({ label: "맞춤", text });
    }
    let closerJudge = "-";
    if (st.closer) {
      const by = (c: Closeness) => othersScoreMap(othersScores(sessions.filter(s => s.closeness === c)));
      const acq = by(1), close = by(3);
      const g = MAIN_FACETS.map(f => ({ f, a: r0(acq[f]), c: r0(close[f]) })).filter(x => x.a != null && x.c != null).sort((x, y) => Math.abs(y.c! - y.a!) - Math.abs(x.c! - x.a!))[0];
      if (g && Math.abs(g.c! - g.a!) >= DIFF) { closerJudge = `${g.f}:${g.c! > g.a!}`; lists.push({ label: "가까울수록 보이는 나", text: `${josa(fname(g.f), "은는")} 가까운 사이일수록 「${g.c! > g.a! ? FACET_BY_ID.get(g.f)!.high : FACET_BY_ID.get(g.f)!.low}」 쪽으로 보여요.` }); }
    }
    push({ key: "johari", title: "조하리 창", ask: "남이 아는 나와 나만 아는 나는?", lists },
      [both, onlyFriends, onlyMe].map(x => x.join("+")).join("|") + `:${blind.slice(0, 3).join("+")}:${focusJudge}:${band5(S.sense ?? 0)}:${judgeOf("adapt")}:${closerJudge}`);
  }

  // 마무리: 친구 1명이면 「친구들」 → 「친구」 · 낫표 뒤 조사 맞춤.
  const fix = (t: string) => fixQuoteJosa(p.total === 1 ? oneFriend(t) : t);
  const fixed = sections.map(s => ({ ...s, head: s.head && fix(s.head), scenes: s.scenes?.map(fix), body: s.body?.map(fix), tip: s.tip && fix(s.tip), lists: s.lists?.map(l => ({ ...l, label: p.total === 1 ? oneFriend(l.label) : l.label, text: fix(l.text) })) }));

  // 호마다 새 글: 꼭지의 판정 열쇠가 지난 호와 같으면 꼭지 전체를 접는다(요약 · 가장 크게 갈린 곳은 접지 않는다). 열쇠가 바뀐 꼭지만 새로 쓴다.
  const held: string[] = [];
  const finalSections = fixed.filter(s => {
    if (s.key === "summary" || s.label || !input.prev?.judges || input.prev.judges[s.key] !== judges[s.key]) return true;
    held.push(s.title);
    return false;
  });

  const evidenceRows = FACETS.map(f => ({ name: f.name, self: S[f.id] ?? null, others: O[f.id] ?? null, answers: openFacets.has(f.id) ? oFull[f.id]?.answers ?? 0 : 0 }));
  return {
    attempt: input.attempt ?? 1, issueNo: input.issueNo, code: input.code, date: input.date, stage, people: p.total, answers: st.answers, agreement, names, words: { self: selfWords, friends: friendWords },
    open: [...openFacets].map(fname), judges, sections: finalSections, held,
    evidence: { rows: evidenceRows, people: p.total, byCloseness: ([1, 2, 3] as const).filter(c => p.byCloseness[c] >= 3).map(c => ({ label: CLOSENESS_LABEL[c], count: p.byCloseness[c] })) },
  };
}

export type Rel = "gap" | "samePole" | "agree" | "near";
const poleOf = (x: number) => (x >= 60 ? "high" : x <= 39 ? "low" : null);
/** 두 값(화면 정수)의 관계. 극 = 60 이상 또는 39 이하. */
export function relOf(s: number, o: number): Rel {
  const same = poleOf(s) !== null && poleOf(s) === poleOf(o);
  return Math.abs(o - s) >= DIFF ? (same ? "samePole" : "gap") : same ? "agree" : "near";
}
const STOP = new Set(["친구", "친구들", "사람", "사람이", "그래서", "다만", "그런데", "있어요", "쪽이에요", "편이에요", "많아요", "때가", "때도", "그게", "그걸", "이건", "그냥", "먼저", "정말", "조금", "훨씬", "하는", "있는", "없는", "같은", "다른", "보다", "모습", "마음", "생각", "얘기", "자리", "시간", "한번", "한마디", "하나", "누가", "모두", "다들", "그만큼", "덕분에", "대신", "가끔은", "가끔", "오히려", "속으로", "있을", "보면"]);
/** 핵심어: 2글자 이상 낱말(끝 조사 떼고), 흔한 말 빼고. */
const keyWords = (t: string) => new Set(t.split(/[\s.,!?'"「」·]+/).map(w => w.replace(/(에서는|에서|으로|에게|까지|부터|처럼|보다|이라|이랑|은|는|이|가|을|를|에|도|의|로|와|과|만|엔|요)$/, "")).filter(w => w.length >= 2 && !STOP.has(w)));
export const overlap = (a: string, b: string) => { const A = keyWords(a); return [...keyWords(b)].filter(w => A.has(w)); };

const tipOf = (t: string | null) => (t ? `알아 두면: ${t}` : undefined);
const hasBatchim = (w: string) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c <= 11171 && c % 28 !== 0; };
function josa(word: string, pair: "은는" | "이가" | "을를" | "과와"): string { return word + (hasBatchim(word) ? pair[0] : pair[1]); }
/** 「~이에요 / ~예요」. */
const ida = (w: string) => `${w}${hasBatchim(w) ? "이에요" : "예요"}`;
const joinTopic = (list: readonly string[]) => josa(list.join(" · "), "은는");
/** 단어 목록은 낫표로 묶는다: 「밝은」 · 「재치 있는」. */
const quoteList = (ws: readonly string[]) => ws.map(w => `「${w}」`).join(" · ");
const JOSA_PAIRS: readonly [string, string][] = [["이에요", "예요"], ["은", "는"], ["이", "가"], ["을", "를"], ["과", "와"]];
/** 낫표 뒤 조사를 낫표 안 마지막 글자 받침에 맞춘다(받침 있으면 은 · 없으면 는). */
export function fixQuoteJosa(t: string): string {
  return t.replace(/「([^」]+)」(이에요|예요|은|는|이|가|을|를|과|와)(?=[\s.,!?]|$)/g, (_, w: string, j: string) => {
    const pair = JOSA_PAIRS.find(([a, b]) => a === j || b === j)!;
    return `「${w}」${hasBatchim(w) ? pair[0] : pair[1]}`;
  });
}
const oneFriend = (t: string) => t.replace(/친구들이/g, "친구가").replace(/친구들은/g, "친구는").replace(/친구들을/g, "친구를").replace(/친구들과/g, "친구와").replace(/친구들/g, "친구");

// ── 호 발행 ─────────────────────────────────────────────

/** 다음 호를 낼 때인가: 1호는 85를 끝내고 단어까지 고른 즉시, 다시 하기를 끝냈을 때, 열림 단계를 넘을 때, 아니면 새 답이 있을 때 주 1회. */
export function issueDue(last: { stage: Stage; answers: number; issuedAt: string; attempt?: number } | null, cur: { stage: Stage; answers: number; attempt?: number }, now: Date): boolean {
  if (!last) return true;
  if ((cur.attempt ?? 1) > (last.attempt ?? 1)) return true;
  if (STAGE_RANK[cur.stage] > STAGE_RANK[last.stage]) return true;
  return cur.answers > last.answers && now.getTime() - Date.parse(last.issuedAt) >= ISSUE_GAP_DAYS * 86_400_000;
}
/** 호 머리: 「결 보고서 3호 · No. 7KQ4P · 2026.12.07」(KST 날짜). */
export function issueHead(r: Pick<Report, "issueNo" | "code" | "date">): string {
  const d = new Date(Date.parse(r.date) + 9 * 3_600_000);
  return `결 보고서 ${r.issueNo}호 · No. ${r.code} · ${d.getUTCFullYear()}.${String(d.getUTCMonth() + 1).padStart(2, "0")}.${String(d.getUTCDate()).padStart(2, "0")}`;
}


// ── 자동 점검(판매 품질의 대신이 아니다 — 사람이 읽는 관문 앞의 거름망) ─────────────

export function reportLines(r: Report): { section: string; text: string }[] {
  const out: { section: string; text: string }[] = [];
  for (const s of r.sections) for (const t of [s.head, ...(s.scenes ?? []), ...(s.body ?? []), s.tip, s.note, ...(s.lists ?? []).map(l => l.text)]) if (t) out.push({ section: s.key, text: t });
  return out;
}
const esc = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export function reportProblems(r: Report, prev?: Report | null): string[] {
  const out: string[] = [], seen = new Map<string, string>();
  for (const { section, text } of reportLines(r)) {
    for (const re of BANNED) if (re.test(text)) out.push(`금지 표현(${section}): ${text}`);
    if (/undefined|NaN|null%/.test(text)) out.push(`깨진 값(${section}): ${text}`);
    if (section !== "mbti" && /\d+\s?%|\d+점/.test(text) && !/^"/.test(text)) out.push(`본문 숫자(${section}): ${text}`);
    // 목록 끝 관형형 + 은/는(낫표 없이) · 낫표 뒤 조사 받침 틀림
    for (const w of WORDS) {
      if (new RegExp(`(?<!「)${esc(w)}[은는](?=[\\s.,]|$)`).test(text)) out.push(`단어 조사(${section}): ${w} — ${text}`);
      const m = text.match(new RegExp(`「${esc(w)}」([은는])(?=[\\s.,]|$)`));
      if (m && m[1] !== (hasBatchim(w) ? "은" : "는")) out.push(`단어 조사(${section}): 「${w}」${m[1]}`);
    }
    for (const sentence of sentencesOf(text)) {
      if (/^"/.test(sentence) || sentence === STALE_LINE) continue; // 장면 · 「바뀐 질문」 안내는 꼭지마다 같아도 된다
      const was = seen.get(sentence);
      if (was && was !== section) out.push(`반복(${was} · ${section}): ${sentence}`);
      seen.set(sentence, section);
    }
  }
  const selfOf = (name: string) => r.evidence.rows.find(x => x.name === name)?.self ?? null;
  for (const s of r.sections) {
    const g = reportLines({ ...r, sections: [s] }).reduce((n, l) => n + guesses(l.text), 0);
    if (g > 1) out.push(`추측 ${g}번(${s.key}) — 꼭지당 한 번까지`);
    // 한 꼭지 안 구간 섞임: 내 구간 칸은 한 면 한 구간만, 차이 칸과 내 구간 칸은 같이 쓰지 않는다.
    const slots = s.slots ?? [];
    const bands = new Set(slots.filter(x => x.includes(":band.")).map(x => x.split(".").slice(0, 2).join(".")));
    if (bands.size > 1) out.push(`구간 섞임(${s.key}): ${[...bands].join(" · ")}`);
    if (bands.size && slots.some(x => x.includes(":gap."))) out.push(`구간 섞임(${s.key}): 차이 칸 + 내 구간 칸`);
    // 40~59 단정 문장: 가까운 관계 · 얻기·지키기 유형 문장은 두 값이 다 가운데 밖일 때만.
    const mid = (n: string) => { const v = selfOf(n); return v !== null && isMid(v); };
    if (slots.some(x => x.startsWith("attach:")) && (mid("확인") || mid("거리"))) out.push(`가운데 단정(${s.key}): 가까운 관계`);
    if (slots.some(x => x.startsWith("focus:")) && (mid("얻기") || mid("지키기"))) out.push(`가운데 단정(${s.key}): 얻기·지키기`);
    // 같은 극인데 차이 칸 · 40~59인데 일치 극 문장
    const valOf = (id: string) => { const n = FACET_BY_ID.get(id as FacetId)?.name; const row = r.evidence.rows.find(x => x.name === n); return row ? { s: row.self, o: row.others } : null; };
    for (const x of slots) {
      const m = x.match(/^facet:(\w+):(gap|agree)\./); if (!m) continue;
      const v = valOf(m[1]); if (!v || v.s === null || v.o === null) continue;
      if (m[2] === "gap" && relOf(v.s, v.o) !== "gap") out.push(`같은 극인데 차이 칸(${s.key}): ${m[1]}`);
      if (m[2] === "agree" && (isMid(v.s) || isMid(v.o))) out.push(`가운데인데 일치 극 문장(${s.key}): ${m[1]}`);
    }
    // 한 꼭지 안 강점 · 직설 핵심어 겹침
    const sd = slots.filter(x => /:band\.[^.]+\.(strength|direct)$/.test(x));
    if (sd.length === 2 && s.body) { const [a, b] = s.body.filter(x => !/크게 다르지 않게|사이에서도 갈렸어요/.test(x)).slice(0, 2); const w = a && b ? overlap(a, b) : []; if (w.length) out.push(`강점·직설 겹침(${s.key}): ${w.join(" · ")}`); }
    // 열쇠가 같은데 다시 실림
    if (prev?.judges && r.judges && s.key !== "summary" && !s.label && prev.judges[s.key] === r.judges[s.key]) out.push(`열쇠 같은데 다시 실림(${s.key})`);
    // 잠긴 단계의 남 수치(막대)
    for (const b of s.bars ?? []) if (b.others !== null && !r.open.includes(b.name)) out.push(`잠긴 남 수치(${s.key}): ${b.name}`);
  }
  for (const x of r.evidence.rows) if (x.others !== null && !r.open.includes(x.name)) out.push(`잠긴 남 수치(근거): ${x.name}`);
  // v2 flags 규칙: 가운데가 낀 차이의 반대 전제 · 같은 칸 겹침 변형(이번 호 안, 지난 호와). 혼자 단계의 친구 답 전제는 FRIEND_REF로 본다.
  if (r.stage === "solo") for (const l of reportLines(r)) if (!l.text.startsWith('"') && FRIEND_REF.test(l.text)) out.push(`혼자 단계 친구 답 전제(${l.section}): ${l.text}`);
  const picksOf = (x: Report | null | undefined) => (x?.sections ?? []).flatMap(s => (s.picks ?? []).map(p => ({ section: s.key, ...parsePick(p) })));
  const now = picksOf(r), before = picksOf(prev);
  for (const p of now) {
    const v = variantAt(p.slot, p.n);
    const g = /^facet:(\w+):gap\./.exec(p.slot);
    if (g && v?.flags?.opp) { const row = r.evidence.rows.find(x => x.name === FACET_BY_ID.get(g[1] as FacetId)?.name); if (row && row.self !== null && row.others !== null && (isMid(row.self) || isMid(row.others))) out.push(`가운데인데 반대 전제(${p.section}): ${p.slot}#${p.n}`); }
    for (const q of [...now, ...before]) if (q !== p && q.slot === p.slot && dupLinked(p.slot, p.n, q.n)) out.push(`겹침 변형(${p.section}): ${p.slot}#${p.n} · #${q.n}`);
  }
  for (const s of r.sections) {
    for (const row of s.rows ?? []) for (const c of row.cells) if (/undefined|NaN|null%/.test(c)) out.push(`깨진 값(${s.key} 표): ${c}`);
    for (const b of s.bars ?? []) if (Number.isNaN(b.self) || Number.isNaN(b.others)) out.push(`깨진 값(${s.key} 막대): ${b.name}`);
  }
  if (STAGE_RANK[r.stage] < STAGE_RANK.domains && r.open.length) out.push(`잠긴 남 수치: ${r.stage} 단계에 열린 면 ${r.open.length}개`);
  // 지난 호와의 비교는 문장이 아니라 판정 열쇠로 한다(위 「열쇠 같은데 다시 실림」). 열쇠가 바뀐 꼭지는 같은 줄이 다시 나와도 새 판정이다.
  return [...new Set(out)];
}

/** 「칸#번호」 풀기. */
function parsePick(p: string) { const m = /^(.*)#(\d+)$/.exec(p)!; return { slot: m[1], n: Number(m[2]) }; }
/** 고르기 칸 이름 → bank-v2 경로(facet:soc:band.0-19.tip → facets.soc.bands.0-19.tip). 뱅크 밖 칸이면 null. */
export function slotPath(slot: string): string[] | null {
  let m: RegExpExecArray | null;
  if ((m = /^facet:(\w+):band\.([\d-]+)\.(\w+)$/.exec(slot))) return ["facets", m[1], "bands", m[2], m[3]];
  if ((m = /^facet:(\w+):gap\.(higher|lower)\.(g20|g40)\.(\w+)$/.exec(slot))) return ["facets", m[1], "gap", m[2], m[3] === "g40" ? "40+" : "20-39", m[4]];
  if ((m = /^facet:(\w+):agree\.(high|low)$/.exec(slot))) return ["facets", m[1], "agree", m[2]];
  if ((m = /^area:(\w+):(HH|HL|LH|LL)$/.exec(slot))) return ["areas", m[1], "combos", m[2]];
  if ((m = /^attach:(\w+):(self|others|differ)$/.exec(slot))) return ["attach", m[1], m[2]];
  if ((m = /^focus:(\w+)$/.exec(slot))) return ["focus", m[1], "variants"];
  if ((m = /^mbti:(\w+):(same|opposite|slight)\.(self|others)$/.exec(slot))) return ["mbti", m[1], m[2], m[3]];
  if ((m = /^(humor|adapt|sense|johari):([\w-]+)$/.exec(slot))) return [m[1], m[2]];
  return slot === "verdict" ? ["verdict"] : null;
}
const variantAt = (slot: string, n: number): Variant | null => {
  const path = slotPath(slot);
  const list = path ? path.reduce<unknown>((x, k) => (x as Record<string, unknown> | undefined)?.[k], C) : null;
  return Array.isArray(list) && list[n - 1] && typeof list[n - 1] === "object" ? list[n - 1] as Variant : null;
};
const dupLinked = (slot: string, a: number, b: number) => a !== b && (!!variantAt(slot, a)?.flags?.dup.includes(b) || !!variantAt(slot, b)?.flags?.dup.includes(a));

/** 사람이 읽는 원문(검토 · 시험용). 화면은 같은 Report를 그린다. */
export function reportToText(r: Report): string {
  const L: string[] = [issueHead(r) + (r.people ? ` · ${r.people}명의 눈${r.agreement !== null ? ` · 일치 ${r.agreement}%` : ""}` : ""), ""];
  if (r.names.self) L.push(`내가 본 나 — ${r.names.self}`);
  L.push(`남이 본 나 — ${r.names.others ?? "친구 답이 85개 모이면 열려요."}`);
  L.push("");
  for (const s of r.sections) {
    L.push(`■ ${s.title}${s.label ? ` (${s.label})` : ""}${s.ask ? ` — ${s.ask}` : ""}`);
    if (s.bars) L.push("  " + s.bars.map(b => `${b.name} ○ 나 ${b.self ?? "-"}%${b.others !== null ? ` · ● 남 ${b.others}%` : ""}`).join("   "));
    if (s.head) L.push(`  ${s.head}`);
    for (const x of s.scenes ?? []) L.push(`  ${x}`);
    for (const x of s.body ?? []) L.push(`  ${x}`);
    if (s.tip) L.push(`  ${s.tip}`);
    for (const row of s.rows ?? []) L.push(`  | ${row.cells.join(" | ")} |`);
    for (const l of s.lists ?? []) L.push(`  - ${l.label} — ${l.text}`);
    if (s.note) L.push(`  (${s.note})`);
    L.push("");
  }
  if (r.held.length) L.push(`지난 호와 같음 · ${r.held.join(" · ")}`, "");
  L.push("근거 모두 보기", ...r.evidence.rows.map(x => `  ${x.name}  나 ${x.self ?? "-"}%  남 ${x.others === null ? "–" : `${x.others}%`}  답 ${x.answers}`), `  답한 사람 ${r.evidence.people}명${r.evidence.byCloseness.length ? ` (${r.evidence.byCloseness.map(c => `${c.label} ${c.count}`).join(" · ")})` : ""}`);
  return L.join("\n");
}
