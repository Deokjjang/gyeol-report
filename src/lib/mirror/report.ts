/**
 * 결 보고서 v2(docs/mirror/SPEC.md 「기록과 결 보고서」): 10꼭지 · 열림 단계 · 호 발행 · 근거 모두 보기 · 자동 점검. 순수 함수.
 * 글은 문장 뱅크(주 출처 C 창 뱅크 · src/data/mirror/reportBank.ts)에서만 고르고, 장면은 답에서만 뽑는다. 숫자는 막대 · 근거 표에만.
 * 판정(차이 20 · 5구간 · 가운데 40~59)은 모두 화면에 보이는 반올림 정수로 한다.
 * 한 꼭지는 한 눈으로만 말한다: 혼자 = 그 면의 내 구간 칸, 차이 있음 = 차이 칸만, 차이 없음 = 일치 칸 + 내 구간 칸. 구간을 섞지 않는다.
 */
import { WORDS } from "../../data/mirror/names";
import { FACETS, FACET_BY_ID, HIDDEN_QUESTIONS, MAIN_FACETS, questionsOf, type FacetId, type Question } from "../../data/mirror/questions";
import { BANNED, C, C_DROPPED, DOMAINS, HUMOR_QUIET, MIDDLE_LINE, NAME_LINE, SOLO_VERDICT, VERDICT, type Band5, type DomainKey } from "../../data/mirror/reportBank";
import { hash32 } from "./hash";
import {
  ATTACHMENT_LABEL, attachment, CLOSENESS_LABEL, counted, focusType, FOCUS_LABEL, humorStyle, MBTI_AXIS, nameOf, openState, othersScoreMap, othersScores,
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
};
export type Report = {
  /** 이 호를 쓴 내 측정 시도(다시 하기 뒤에는 새 호). */ attempt: number;
  issueNo: number; code: string; date: string; stage: Stage; people: number; answers: number; agreement: number | null;
  names: { self: string | null; others: string | null }; words: { self: string[]; friends: string[] };
  /** 남 수치가 열린 면 이름(근거 표 · 막대의 「남」은 여기 있는 면만). */ open: string[];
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
/** 친구 답을 말하는 문장(혼자 단계에서는 쓰지 않는다). 「친구는 서운할 수 있어요」 같은 일반 친구는 괜찮다. */
const FRIEND_REF = /친구들|친구 (한 명의 )?눈|친구 답|친구 \{|친구가 본/;

/** 뱅크 고르기: 사람마다 고정 시드 · 지난 호 문장 피함 · 친구 단계 거름 · 「이 사람」 거름 · 꼭지당 추측 1번 · 자리표 채움. */
class Picker {
  constructor(private seed: string, private avoid: ReadonlySet<string>, private friendStage: boolean) {}
  guessed = false;
  slots: string[] = [];
  reset() { this.guessed = false; const s = this.slots; this.slots = []; return s; }
  pick(slot: string, list: readonly string[] | undefined, vars: Record<string, string> = {}): string | null {
    if (!list?.length || C_DROPPED.has(slot)) return null;
    const fill = (t: string) => Object.entries(vars).reduce((x, [k, v]) => x.split(`{${k}}`).join(v), t).replace(/\s*\{장면\}\s*/g, " ").trim();
    const start = hash32(`${this.seed}:${slot}`) % list.length;
    const ordered = list.map((_, i) => fill(list[(start + i) % list.length])).filter(t => !/\{[^}]+\}/.test(t));
    const ok = (t: string, strict: number) =>
      (this.friendStage || !FRIEND_REF.test(t)) && (strict < 1 || !t.includes("이 사람")) && guesses(t) <= (this.guessed ? 0 : 1) && (strict < 2 || !sentencesOf(t).some(s => this.avoid.has(s)));
    const t = ordered.find(x => ok(x, 2)) ?? ordered.find(x => ok(x, 1)) ?? ordered.find(x => ok(x, 0));
    if (!t) return null;
    const out = secondPerson(t);
    if (guesses(out)) this.guessed = true;
    this.slots.push(slot);
    return out;
  }
}
/** 「이 사람」 → 2인칭(남은 것만; 고를 때 먼저 거른다). */
const secondPerson = (t: string) => t.replace(/이 사람 덕에/g, "덕분에").replace(/이 사람이 온 뒤로/g, "내가 온 뒤로").replace(/이 사람의 /g, "내 ").replace(/이 사람이 /g, "내가 ").replace(/이 사람은 /g, "나는 ").replace(/이 사람을 /g, "나를 ").replace(/이 사람에게/g, "나에게").replace(/이 사람 /g, "");

/** 혼자 장면: 그 면 점수와 같은 방향으로 답한 문항, 그중 확실히(끝 점)를 먼저(지난 호에 쓴 문항은 피한다). */
function soloScene(self: SelfAnswers, facet: FacetId, avoid: ReadonlySet<string>, score: number | null): { id: string; text: string } | null {
  const up = (score ?? 50) >= 50;
  const qs = questionsOf(facet).filter(q => { const l = self.get(q.id)?.level; return l != null && (score === null || (l >= 2) === up); });
  const strong = qs.filter(q => [0, 3].includes(self.get(q.id)!.level as number));
  const q = [...strong.filter(q => !avoid.has(q.id)), ...strong, ...qs.filter(q => !avoid.has(q.id)), ...qs][0];
  if (!q) return null;
  const lv = self.get(q.id)!.level as Level;
  return { id: q.id, text: `"${q.self.situation.replace(/"/g, "'")}" → ${act(q, side(q, lv))} · ${lv === 0 || lv === 3 ? "확실히" : "조금"}` };
}
/** 비교 장면: 결론과 같은 쪽(갈렸다 → 갈린 문항, 같다 → 같은 문항)만. 「친구 3명 중 3명」. 반반은 쓰지 않는다. */
function compareScene(self: SelfAnswers, sessions: readonly FriendSession[], facet: FacetId, avoid: ReadonlySet<string>, wantSplit: boolean): { id: string; text: string } | null {
  let best: { q: Question; n: number; k: number; theirs: "a" | "b"; score: number } | null = null;
  for (const q of questionsOf(facet)) {
    const mine = self.get(q.id)?.level;
    if (mine == null) continue;
    const sides = sessions.flatMap(s => s.answers.filter(a => a.questionId === q.id && a.level !== null).map(a => side(q, a.level as Level)));
    if (!sides.length) continue;
    const a = sides.filter(x => x === "a").length, major: "a" | "b" = a * 2 >= sides.length ? "a" : "b", k = major === "a" ? a : sides.length - a;
    if (k * 2 === sides.length || (major !== side(q, mine as Level)) !== wantSplit) continue;
    const score = k * 10 + sides.length - (avoid.has(q.id) ? 50 : 0);
    if (!best || score > best.score) best = { q, n: sides.length, k, theirs: major, score };
  }
  if (!best) return null;
  const { q, n, k, theirs } = best, mine = side(q, self.get(q.id)!.level as Level);
  const who = n === 1 ? "친구 1명" : `친구 ${n}명 중 ${k}명`, sit = q.self.situation.replace(/"/g, "'");
  return wantSplit
    ? { id: q.id, text: `"${sit}" → 나는 「${act(q, mine)}」, ${who}은 「${act(q, theirs)}」.` }
    : { id: q.id, text: `"${sit}" → 나와 ${who}이 「${act(q, mine)}」.` };
}
/** 그 면에 답한 친구 수 · 나와 같은 쪽(50 기준)으로 본 친구 수(일치 칸 {n명} · {m명}). */
function agreeCount(sessions: readonly FriendSession[], f: FacetId, high: boolean): { n: number; m: number } {
  const xs = sessions.map(s => personFacets(s).get(f)?.score).filter((x): x is number => x != null);
  return { n: xs.length, m: xs.filter(x => (Math.round(x) >= 50) === high).length };
}

export function buildReport(input: ReportInput): Report {
  const sessions = counted(input.sessions as FriendSession[]);
  const selfRaw = selfScores(input.self), oFull = othersScores(sessions), othersRaw = othersScoreMap(oFull);
  const st = openState(sessions), stage = stageOf(st), p = people(sessions);
  const agreement = st.words ? r0(overallAgreement(input.self, sessions)) : null;
  // 판정은 화면 정수로.
  const S: Partial<Record<FacetId, number>> = Object.fromEntries(FACETS.flatMap(f => (selfRaw[f.id] == null ? [] : [[f.id, Math.round(selfRaw[f.id]!)]])));
  const domainOpen = (title: string) => st.full || st.domains.includes(title);
  const openFacets = new Set<FacetId>(st.full ? FACETS.filter(f => f.friend && othersRaw[f.id] != null).map(f => f.id)
    : DOMAINS.filter(d => domainOpen(d.title)).flatMap(d => d.facets.filter(f => (oFull[f]?.answers ?? 0) >= 3 && othersRaw[f] != null)));
  const O: Partial<Record<FacetId, number>> = Object.fromEntries([...openFacets].map(f => [f, Math.round(othersRaw[f]!)]));
  const avoidScenes = new Set((input.prev?.sections ?? []).flatMap(s => s.used ?? []));
  const avoidText = new Set(input.prev ? reportLines(input.prev).flatMap(l => sentencesOf(l.text)) : []);
  const P = new Picker(input.seed, avoidText, st.words);
  const wf = st.words ? wordFrequency(input.sessions.filter(s => !s.ownerDevice).map(s => ({ words: s.words ?? [] }))) : [];
  const friendWords = wf.slice(0, 3).map(w => WORDS[w.word]);
  const wordCount = new Map<string, number>(wf.map(w => [WORDS[w.word], w.count]));
  const selfWords = (input.selfWords ?? []).map(w => WORDS[w]);
  const names: Report["names"] = { self: nameOf(selfRaw, input.seed)?.text ?? null, others: st.full ? nameOf(othersRaw, `${input.seed}:others`)?.text ?? null : null };
  const sections: Section[] = [];
  const push = (s: Section) => sections.push({ ...s, slots: P.reset() });
  const delta = (f: FacetId) => (S[f] != null && O[f] != null ? O[f]! - S[f]! : null);
  const gapKey = (d: number) => (Math.abs(d) >= 40 ? "40+" : "20-39") as "40+" | "20-39";
  const gName = (d: number) => (Math.abs(d) >= 40 ? "g40" : "g20");
  /** 차이 칸: 결론 · 해석 · 알아 두면(같은 방향 · 크기). 떨어진 칸은 같은 방향의 다른 크기로. */
  const gapCell = (f: FacetId, d: number, part: "conclusion" | "interpret" | "tip") => {
    const dir = d > 0 ? "higher" : "lower", cell = C.facets[f].gap?.[dir];
    return P.pick(`facet:${f}:gap.${dir}.${gName(d)}.${part}`, cell?.[gapKey(d)][part]) ?? P.pick(`facet:${f}:gap.${dir}.${gName(d) === "g40" ? "g20" : "g40"}.${part}`, cell?.[gapKey(d) === "40+" ? "20-39" : "40+"][part]);
  };
  const bandCell = (f: FacetId, part: "conclusion" | "strength" | "direct" | "tip") => { const b = band5(S[f]!); return P.pick(`facet:${f}:band.${b}.${part}`, C.facets[f].bands[b][part]); };
  const agreeCell = (f: FacetId) => {
    const s = S[f]!, o = O[f]!;
    if ((s >= 50) !== (o >= 50) || s === 50 || o === 50) return null;
    const high = s > 50, { n, m } = agreeCount(sessions, f, high);
    return P.pick(`facet:${f}:agree.${high ? "high" : "low"}`, C.facets[f].agree?.[high ? "high" : "low"], m * 2 > n ? { "n명": `${n}명`, "m명": `${m}명` } : {});
  };

  // 가장 크게 갈린 영역(하나만 표시)
  let widest: { key: DomainKey; d: number } | null = null;
  for (const d of DOMAINS) for (const f of d.facets) { const x = delta(f); if (x !== null && Math.abs(x) >= DIFF && (!widest || Math.abs(x) > Math.abs(widest.d))) widest = { key: d.key, d: x }; }

  // 1. 요약
  {
    const nm = nameOf(selfRaw, input.seed);
    const nounWord = nm?.text.split(" ").slice(-1)[0] === "균형가" ? "균형가" : nm?.text.match(/(표정 부자|\S+)$/)?.[1] ?? "";
    const twoNames = names.self && names.others && names.self !== names.others;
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
    ] });
  }

  // 2. MBTI와 비교(입력한 사람만)
  if (input.mbti) {
    type Fit = "same" | "slight-same" | "center" | "slight-opp" | "opp";
    const FIT_LABEL: Record<Fit, string> = { same: "같은 방향", "slight-same": "살짝 같은 방향", center: "가운데", "slight-opp": "살짝 반대", opp: "반대" };
    const fit = (letter: string, x: number): Fit => { if (x === 50) return "center"; const toward = MBTI_AXIS[letter][1] ? x > 50 : x < 50; return toward ? (isMid(x) ? "slight-same" : "same") : isMid(x) ? "slight-opp" : "opp"; };
    const AX: Record<string, keyof typeof C.mbti> = { E: "EI", I: "EI", S: "SN", N: "SN", T: "TF", F: "TF", J: "JP", P: "JP" };
    const rows = [...input.mbti].map(letter => { const f = MBTI_AXIS[letter][0], s = S[f]!, o = st.full ? O[f] ?? null : null; return { letter, f, s, o, sf: fit(letter, s), of: o === null ? null : fit(letter, o) }; });
    const pickLine = (): string | null => {
      const r1 = rows.find(r => r.of === "opp"); if (r1) return P.pick(`mbti:${AX[r1.letter]}:opposite.others`, C.mbti[AX[r1.letter]].opposite.others);
      const r2 = rows.find(r => r.sf === "opp"); if (r2) return P.pick(`mbti:${AX[r2.letter]}:opposite.self`, C.mbti[AX[r2.letter]].opposite.self);
      const r3 = rows.find(r => r.sf === "slight-opp"); if (r3) return P.pick(`mbti:${AX[r3.letter]}:slight.self`, C.mbti[AX[r3.letter]].slight.self);
      const r4 = rows.find(r => r.of === "slight-opp"); if (r4) return P.pick(`mbti:${AX[r4.letter]}:slight.others`, C.mbti[AX[r4.letter]].slight.others);
      const r5 = rows.find(r => r.sf === "same") ?? rows[0]; return P.pick(`mbti:${AX[r5.letter]}:same.${st.full ? "others" : "self"}`, C.mbti[AX[r5.letter]].same[st.full ? "others" : "self"]);
    };
    const line = pickLine();
    push({ key: "mbti", title: `MBTI와 비교 (${input.mbti})`, ask: "내가 아는 내 유형과 맞나?", body: line ? [line] : [],
      rows: [{ cells: ["MBTI", "측정(나)", ...(st.full ? ["남이 본 나"] : [])] }, ...rows.map(r => ({ cells: [r.letter, `${fname(r.f)} ${r.s}% · ${FIT_LABEL[r.sf]}`, ...(st.full ? [r.o === null ? "-" : `${fname(r.f)} ${r.o}% · ${FIT_LABEL[r.of!]}`] : [])] }))] });
  }

  // 3~7. 영역: 면 × 5구간 칸. 머리 → 장면 → 강점·직설 → 알아 두면.
  for (const d of DOMAINS) {
    const [fa, fb] = d.facets;
    const bars: Bar[] = d.facets.map(f => ({ name: fname(f), self: S[f] ?? null, others: O[f] ?? null }));
    const label = widest?.key === d.key ? "가장 크게 갈린 곳" : undefined;
    const far = Math.abs(S[fb]! - 50) > Math.abs(S[fa]! - 50) ? fb : fa;
    const compared = d.facets.filter(f => O[f] != null);
    if (!compared.length) {
      const head = !isMid(S[fa]!) && !isMid(S[fb]!) ? P.pick(`area:${d.area}:${S[fa]! >= 50 ? "H" : "L"}${S[fb]! >= 50 ? "H" : "L"}`, C.areas[d.area].combos[`${S[fa]! >= 50 ? "H" : "L"}${S[fb]! >= 50 ? "H" : "L"}`]) : bandCell(far, "conclusion");
      const scene = soloScene(input.self, far, avoidScenes, S[far]!);
      push({ key: d.key, title: d.title, ask: d.ask, bars, head: head ?? undefined, scenes: scene ? [scene.text] : [], body: [bandCell(far, "strength"), bandCell(far, "direct")].filter((x): x is string => !!x), tip: tipOf(bandCell(far, "tip")), used: scene ? [scene.id] : [] });
      continue;
    }
    const top = [...compared].sort((x, y) => Math.abs(delta(y)!) - Math.abs(delta(x)!))[0], dt = delta(top)!;
    if (Math.abs(dt) >= DIFF) {
      const scene = compareScene(input.self, sessions, top, avoidScenes, true);
      const body = [gapCell(top, dt, "interpret")].filter((x): x is string => !!x);
      const split = compared.find(f => splitAmong(sessions, f));
      if (split) body.push(`${josa(fname(split), "은는")} 친구들 사이에서도 갈렸어요.`);
      push({ key: d.key, title: d.title, ask: d.ask, label, bars, head: gapCell(top, dt, "conclusion") ?? undefined, scenes: scene ? [scene.text] : [], body, tip: tipOf(gapCell(top, dt, "tip")), used: scene ? [scene.id] : [] });
    } else {
      const f = compared.includes(far) ? far : compared[0];
      const head = agreeCell(f) ?? bandCell(f, "conclusion");
      const scene = compareScene(input.self, sessions, f, avoidScenes, false);
      const body = [bandCell(f, "strength"), bandCell(f, "direct")].filter((x): x is string => !!x);
      const split = compared.find(g => splitAmong(sessions, g));
      if (split) body.push(`${josa(fname(split), "은는")} 친구들 사이에서도 갈렸어요.`);
      push({ key: d.key, title: d.title, ask: d.ask, label, bars, head: head ?? undefined, scenes: scene ? [scene.text] : [], body, tip: tipOf(bandCell(f, "tip")), used: scene ? [scene.id] : [] });
    }
  }

  // 8. 가까운 관계: 둘 다 가운데 = 유형 없이 한 줄 · 하나만 가운데 = 「~에 가까워요」만 · 아니면 유형 + 문장.
  {
    const c = S.check!, ds = S.dist!, a = attachment(c, ds), t = C.attach[a.type];
    const map: Section["map"] = [{ x: c, y: ds, who: "나" }];
    let head: string, body: string[] = [], note: string | undefined;
    if (isMid(c) && isMid(ds)) { head = MIDDLE_LINE.attach; note = "10개 질문으로 본 경향이에요."; }
    else if (isMid(c) || isMid(ds)) { head = `${ATTACHMENT_LABEL[a.type]}에 가까워요.`; note = "10개 질문으로 본 경향이에요."; }
    else {
      head = ida(ATTACHMENT_LABEL[a.type]) + ".";
      const oc = O.check, od = O.dist, gap = (oc != null && Math.abs(oc - c) >= DIFF) || (od != null && Math.abs(od - ds) >= DIFF);
      const line = st.full && oc != null && od != null
        ? gap ? P.pick(`attach:${a.type}:differ`, t.differ) : !isMid(oc) && !isMid(od) && attachment(oc, od).type === a.type ? P.pick(`attach:${a.type}:others`, t.others) : P.pick(`attach:${a.type}:self`, t.self)
        : P.pick(`attach:${a.type}:self`, t.self);
      if (line) body = [line];
    }
    if (O.check != null && O.dist != null) map.push({ x: O.check, y: O.dist, who: "남" });
    push({ key: "attach", title: "가까운 관계", ask: "가까운 사람에게 나는?", bars: [{ name: "확인", self: c, others: O.check ?? null }, { name: "거리", self: ds, others: O.dist ?? null }], head, body, map, note });
  }

  // 9. 유머: 비교 단계에서 20점 이상 갈린 면이 있으면 그 차이 칸만.
  {
    const style = humorStyle(S), quiet = style === null || S[style]! < 50;
    const hf = (["mood", "cope", "tease", "selfdp"] as const);
    const bars = hf.map(f => ({ name: fname(f), self: S[f] ?? null, others: O[f] ?? null }));
    const gapF = hf.filter(f => delta(f) !== null && Math.abs(delta(f)!) >= DIFF).sort((x, y) => Math.abs(delta(y)!) - Math.abs(delta(x)!))[0];
    if (gapF) {
      const dt = delta(gapF)!, scene = compareScene(input.self, sessions, gapF, avoidScenes, true);
      push({ key: "humor", title: "유머", ask: "나는 어떻게 웃기나?", bars, head: gapCell(gapF, dt, "conclusion") ?? undefined, scenes: scene ? [scene.text] : [], body: [gapCell(gapF, dt, "interpret")].filter((x): x is string => !!x), tip: tipOf(gapCell(gapF, dt, "tip")), used: scene ? [scene.id] : [] });
    } else if (quiet) {
      push({ key: "humor", title: "유머", ask: "나는 어떻게 웃기나?", bars, head: HUMOR_QUIET.head, body: [HUMOR_QUIET.strength, HUMOR_QUIET.direct] });
    } else {
      const scene = soloScene(input.self, style!, avoidScenes, S[style!]!);
      const extra = O[style!] != null ? agreeCell(style!) : null;
      push({ key: "humor", title: "유머", ask: "나는 어떻게 웃기나?", bars, head: `대표 스타일은 ${ida(fname(style!))}.`, scenes: scene ? [scene.text] : [], body: [P.pick(`humor:${style}`, C.humor[style as keyof typeof C.humor]), extra].filter((x): x is string => !!x), used: scene ? [scene.id] : [] });
    }
  }

  // 10. 조하리 창
  {
    const lists: { label: string; text: string }[] = [];
    const fw = new Set(friendWords), sw = new Set(selfWords);
    const both = [...sw].filter(w => fw.has(w)), onlyFriends = friendWords.filter(w => !sw.has(w)), onlyMe = st.words ? [...sw].filter(w => !fw.has(w)) : [];
    const wordVars = (ws: string[]) => ({ "단어": ws.join("」 · 「"), ...(ws.length === 1 && wordCount.get(ws[0]) ? { "n명": `${p.total}명`, "m명": `${wordCount.get(ws[0])}명` } : {}) });
    if (st.full) {
      const open = MAIN_FACETS.filter(f => S[f] != null && O[f] != null && Math.abs(O[f]! - S[f]!) < DIFF && !isMid(S[f]!) && band5(S[f]!) === band5(O[f]!));
      const blind = MAIN_FACETS.filter(f => S[f] != null && O[f] != null && Math.abs(O[f]! - S[f]!) >= DIFF).sort((x, y) => Math.abs(delta(y)!) - Math.abs(delta(x)!));
      const unknown = MAIN_FACETS.filter(f => S[f] != null && O[f] != null && isMid(S[f]!) && isMid(O[f]!));
      lists.push({ label: "열린 나", text: [both.length ? P.pick("johari:open", C.johari.open, wordVars(both)) : null, open.length ? `${joinTopic(open.slice(0, 4).map(fname))} 양쪽이 같게 봤어요.` : null].filter(Boolean).join(" ") || "양쪽이 똑같이 고른 말은 아직 없어요." });
      lists.push({ label: "나만 모르는 나", text: [onlyFriends.length ? P.pick("johari:blind", C.johari.blind, wordVars(onlyFriends)) : null, blind.length ? `${joinTopic(blind.slice(0, 3).map(fname))} 친구들 눈에 다르게 비쳐요.` : null].filter(Boolean).join(" ") || "친구들만 본 내 모습은 아직 뚜렷하지 않아요." });
      if (unknown.length) lists.push({ label: "아직 모르는 나", text: `${joinTopic(unknown.slice(0, 3).map(fname))} 나도 친구도 아직 가운데예요.` });
    } else if (friendWords.length) {
      if (both.length) { const x = P.pick("johari:open", C.johari.open, wordVars(both)); if (x) lists.push({ label: "열린 나", text: x }); }
      if (onlyFriends.length) { const x = P.pick("johari:blind", C.johari.blind, wordVars(onlyFriends)); if (x) lists.push({ label: "나만 모르는 나", text: x }); }
    }
    const hiddenDone = HIDDEN_QUESTIONS.every(q => input.self.get(q.id)?.level != null);
    if (hiddenDone) {
      const g = S.gain!, k = S.guard!, ft = focusType(g, k);
      const focus = isMid(g) && isMid(k) ? MIDDLE_LINE.focus
        : isMid(g) || isMid(k) ? P.pick("focus-near", [`속마음은 ${FOCUS_LABEL[ft]}에 가까워요.`, `얻기와 지키기로 보면 ${FOCUS_LABEL[ft]} 쪽에 가까워요.`, `잃을 것과 얻을 것 사이에서는 ${FOCUS_LABEL[ft]}에 가까운 편이에요.`])
          : [P.pick("focus-head", [`속마음은 ${ida(FOCUS_LABEL[ft])}.`, `얻기와 지키기로 보면 ${ida(FOCUS_LABEL[ft])}.`]), P.pick(`focus:${FOCUS_KEY[ft]}`, C.focus[FOCUS_KEY[ft]].variants)].filter(Boolean).join(" ");
      const sense = P.pick(`sense:${band5(S.sense!)}`, C.sense[band5(S.sense!)]);
      lists.push({ label: "나만 아는 나", text: [focus, sense].filter(Boolean).join(" ") });
      if (onlyMe.length) { const x = P.pick("johari:hidden", C.johari.hidden, wordVars(onlyMe)); if (x) lists.push({ label: "나만 고른 말", text: x }); }
    }
    // 맞춤: 85에서는 나와 남을 비교(차이 있으면 차이 칸만).
    {
      const s = S.adapt!, dt = delta("adapt");
      const text = dt !== null && Math.abs(dt) >= DIFF ? [gapCell("adapt", dt, "conclusion"), gapCell("adapt", dt, "interpret")].filter(Boolean).join(" ")
        : (dt !== null ? agreeCell("adapt") : null) ?? (isMid(s) ? bandCell("adapt", "conclusion") : P.pick(`adapt:${s >= 50 ? "high" : "low"}`, C.adapt[s >= 50 ? "high" : "low"]));
      if (text) lists.push({ label: "맞춤", text });
    }
    if (st.closer) {
      const by = (c: Closeness) => othersScoreMap(othersScores(sessions.filter(s => s.closeness === c)));
      const acq = by(1), close = by(3);
      const g = MAIN_FACETS.map(f => ({ f, a: r0(acq[f]), c: r0(close[f]) })).filter(x => x.a != null && x.c != null).sort((x, y) => Math.abs(y.c! - y.a!) - Math.abs(x.c! - x.a!))[0];
      if (g && Math.abs(g.c! - g.a!) >= DIFF) lists.push({ label: "가까울수록 보이는 나", text: `${josa(fname(g.f), "은는")} 가까운 사이일수록 「${g.c! > g.a! ? FACET_BY_ID.get(g.f)!.high : FACET_BY_ID.get(g.f)!.low}」 쪽으로 보여요.` });
    }
    push({ key: "johari", title: "조하리 창", ask: "남이 아는 나와 나만 아는 나는?", lists });
  }

  // 마무리: 친구 1명이면 「친구들」 → 「친구」 · 낫표 뒤 조사 맞춤.
  const fix = (t: string) => fixQuoteJosa(p.total === 1 ? oneFriend(t) : t);
  const fixed = sections.map(s => ({ ...s, head: s.head && fix(s.head), scenes: s.scenes?.map(fix), body: s.body?.map(fix), tip: s.tip && fix(s.tip), lists: s.lists?.map(l => ({ ...l, label: p.total === 1 ? oneFriend(l.label) : l.label, text: fix(l.text) })) }));

  // 지난 호에 실린 문장은 다시 싣지 않는다. 남는 글이 없는 꼭지는 접는다(요약 · 가장 크게 갈린 곳은 접지 않는다).
  const held: string[] = [];
  const prevText = new Map((input.prev?.sections ?? []).map(s => [s.key, new Set(reportLines({ ...input.prev!, sections: [s] }).map(l => l.text))]));
  const finalSections = fixed.flatMap(s => {
    const before = prevText.get(s.key);
    if (s.key === "summary" || s.label || !before) return [s];
    const fresh = (x?: string) => (x && !before.has(x) ? x : undefined);
    const next: Section = { ...s, head: fresh(s.head), body: (s.body ?? []).filter(x => !before.has(x)), tip: fresh(s.tip), lists: (s.lists ?? []).filter(l => !before.has(l.text)), note: fresh(s.note) };
    if (!(next.head || next.body!.length || next.tip || next.lists!.length)) { held.push(s.title); return []; }
    return [next];
  });

  const evidenceRows = FACETS.map(f => ({ name: f.name, self: S[f.id] ?? null, others: O[f.id] ?? null, answers: openFacets.has(f.id) ? oFull[f.id]?.answers ?? 0 : 0 }));
  return {
    attempt: input.attempt ?? 1, issueNo: input.issueNo, code: input.code, date: input.date, stage, people: p.total, answers: st.answers, agreement, names, words: { self: selfWords, friends: friendWords },
    open: [...openFacets].map(fname), sections: finalSections, held,
    evidence: { rows: evidenceRows, people: p.total, byCloseness: ([1, 2, 3] as const).filter(c => p.byCloseness[c] >= 3).map(c => ({ label: CLOSENESS_LABEL[c], count: p.byCloseness[c] })) },
  };
}

/** 「친구들 사이에서도 갈렸어요」: 그 면에 3문항 이상 답한 친구가 2명 이상이고, 그들 사이가 25점 넘게 벌어졌을 때만. */
function splitAmong(sessions: readonly FriendSession[], f: FacetId): boolean {
  const scores = sessions.map(s => personFacets(s).get(f)).filter((x): x is { score: number; n: number } => !!x && x.n >= 3).map(x => Math.round(x.score));
  return scores.length >= 2 && Math.max(...scores) - Math.min(...scores) > 25;
}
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
    if (section !== "mbti" && /\d+\s?%|\d+점/.test(text) && !/^"/.test(text)) out.push(`본문 숫자(${section}): ${text}`);
    // 목록 끝 관형형 + 은/는(낫표 없이) · 낫표 뒤 조사 받침 틀림
    for (const w of WORDS) {
      if (new RegExp(`(?<!「)${esc(w)}[은는](?=[\\s.,]|$)`).test(text)) out.push(`단어 조사(${section}): ${w} — ${text}`);
      const m = text.match(new RegExp(`「${esc(w)}」([은는])(?=[\\s.,]|$)`));
      if (m && m[1] !== (hasBatchim(w) ? "은" : "는")) out.push(`단어 조사(${section}): 「${w}」${m[1]}`);
    }
    for (const sentence of sentencesOf(text)) {
      if (/^"/.test(sentence)) continue;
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
    // 잠긴 단계의 남 수치(막대)
    for (const b of s.bars ?? []) if (b.others !== null && !r.open.includes(b.name)) out.push(`잠긴 남 수치(${s.key}): ${b.name}`);
  }
  for (const x of r.evidence.rows) if (x.others !== null && !r.open.includes(x.name)) out.push(`잠긴 남 수치(근거): ${x.name}`);
  if (STAGE_RANK[r.stage] < STAGE_RANK.domains && r.open.length) out.push(`잠긴 남 수치: ${r.stage} 단계에 열린 면 ${r.open.length}개`);
  if (prev) {
    const before = new Set(reportLines(prev).flatMap(l => sentencesOf(l.text)));
    for (const { section, text } of reportLines(r)) for (const sentence of sentencesOf(text)) if (section !== "summary" && before.has(sentence) && !/^"/.test(sentence)) out.push(`지난 호와 같은 문장(${section}): ${sentence}`);
  }
  return [...new Set(out)];
}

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
