/**
 * 결 보고서 v2(docs/mirror/SPEC.md 「기록과 결 보고서」): 10꼭지 · 열림 단계 · 호 발행 · 근거 모두 보기 · 자동 점검. 순수 함수.
 * 글은 문장 뱅크(src/data/mirror/reportBank.ts)에서만 고르고, 숫자 · 장면은 답에서만 뽑는다. 내부 코드 · 계산식은 본문에 없다.
 */
import { WORDS } from "../../data/mirror/names";
import { FACETS, FACET_BY_ID, HIDDEN_QUESTIONS, MAIN_FACETS, questionsOf, type FacetId, type Question } from "../../data/mirror/questions";
import {
  ADAPT_TEXT, ATTACH_TEXT, BANNED, DOMAINS, DOMAIN_SELF, FACET_CMP, FOCUS_TEXT, HUMOR_TEXT, MBTI_LINE, MBTI_SIDE, NAME_LINE, SENSE_TEXT, SOLO_VERDICT, VERDICT,
  type Band3, type DomainKey,
} from "../../data/mirror/reportBank";
import { josa } from "../brief/labels";
import {
  ATTACHMENT_LABEL, attachment, CLOSENESS_LABEL, counted, differs, focusType, FOCUS_LABEL, humorStyle, mbtiCompare, MBTI_FIT_LABEL, nameOf, openState, othersScoreMap, othersScores,
  overallAgreement, people, personFacets, selfScores, wordFrequency, type Closeness, type FriendSession, type Level, type Mbti, type SelfAnswers,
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
};
export type Report = {
  /** 이 호를 쓴 내 측정 시도(다시 하기 뒤에는 새 호). */ attempt: number;
  issueNo: number; code: string; date: string; stage: Stage; people: number; answers: number; agreement: number | null;
  names: { self: string | null; others: string | null; selfNums?: string | null }; words: { self: string[]; friends: string[] };
  sections: Section[]; held: string[]; evidence: { rows: { name: string; self: number | null; others: number | null; answers: number }[]; people: number; byCloseness: { label: string; count: number }[] };
};
export type ReportInput = {
  seed: string; issueNo: number; code: string; date: string; mbti: Mbti | null; attempt?: number;
  self: SelfAnswers; selfWords: readonly number[] | null; sessions: readonly (FriendSession & { words?: readonly number[] | null })[]; prev?: Report | null;
};

const r0 = (x: number | null | undefined) => (x == null ? null : Math.round(x));
const band3 = (s: number): Band3 => (s >= 60 ? "H" : s >= 40 ? "M" : "L");
const fname = (f: FacetId) => FACET_BY_ID.get(f)!.name;
const stageOf = (st: ReturnType<typeof openState>): Stage => (st.full ? "full" : st.domains.length ? "domains" : st.words ? "words" : "solo");
const side = (q: Question, level: Level): "a" | "b" => (level >= 2 ? q.key : q.key === "a" ? "b" : "a");
const act = (q: Question, s: "a" | "b") => q.self[s];
const pickVariant = <T,>(list: readonly T[], issueNo: number): T => list[(issueNo - 1) % list.length];

/** 혼자 장면: 그 면 점수와 같은 방향으로 답한 문항, 그중 확실히(끝 점)를 먼저(지난 호에 쓴 문항은 피한다). 결론과 반대인 장면은 고르지 않는다. */
function soloScene(self: SelfAnswers, facet: FacetId, avoid: ReadonlySet<string>, score: number | null = null): { id: string; text: string } | null {
  const up = (score ?? 50) >= 50;
  const qs = questionsOf(facet).filter(q => { const l = self.get(q.id)?.level; return l != null && (score === null || (l >= 2) === up); });
  const strong = qs.filter(q => [0, 3].includes(self.get(q.id)!.level as number));
  const list = [...strong.filter(q => !avoid.has(q.id)), ...strong, ...qs.filter(q => !avoid.has(q.id)), ...qs];
  const q = list[0];
  if (!q) return null;
  const lv = self.get(q.id)!.level as Level;
  return { id: q.id, text: `"${q.self.situation.replace(/"/g, "'")}" → ${act(q, side(q, lv))} · ${lv === 0 || lv === 3 ? "확실히" : "조금"}` };
}
/** 비교 장면: 친구 답이 있는 문항 중 나와 친구 다수가 갈린 것(없으면 같은 것). 「친구 3명 중 3명」. */
function compareScene(self: SelfAnswers, sessions: readonly FriendSession[], facets: readonly FacetId[], avoid: ReadonlySet<string>, wantSplit = true): { id: string; text: string; split: boolean } | null {
  let best: { q: Question; n: number; k: number; split: boolean; theirs: "a" | "b" } | null = null;
  for (const f of facets) for (const q of questionsOf(f)) {
    const mine = self.get(q.id)?.level;
    if (mine == null) continue;
    const sides = sessions.flatMap(s => s.answers.filter(a => a.questionId === q.id && a.level !== null).map(a => side(q, a.level as Level)));
    if (!sides.length) continue;
    const a = sides.filter(x => x === "a").length, major: "a" | "b" = a * 2 >= sides.length ? "a" : "b", k = major === "a" ? a : sides.length - a;
    // 반반(동률)은 「갈렸다」고도 「같다」고도 말하지 않는다.
    if (k * 2 === sides.length) continue;
    const split = major !== side(q, mine as Level);
    // 결론과 같은 쪽 장면: 갈렸다고 말할 때는 갈린 문항, 같게 봤다고 말할 때는 같은 문항을 먼저.
    const score = (split === wantSplit ? 100 : 0) + k * 10 + sides.length - (avoid.has(q.id) ? 50 : 0);
    const bestScore = best ? (best.split === wantSplit ? 100 : 0) + best.k * 10 + best.n - (avoid.has(best.q.id) ? 50 : 0) : -Infinity;
    if (score > bestScore) best = { q, n: sides.length, k, split, theirs: major };
  }
  if (!best) return null;
  const { q, n, k, split, theirs } = best, mine = side(q, self.get(q.id)!.level as Level);
  const who = n === 1 ? "친구 1명" : `친구 ${n}명 중 ${k}명`, sit = q.self.situation.replace(/"/g, "'");
  return split
    ? { id: q.id, split, text: `"${sit}" → 나는 「${act(q, mine)}」, ${who}은 「${act(q, theirs)}」.` }
    : { id: q.id, split, text: `"${sit}" → 나와 ${who}이 「${act(q, mine)}」.` };
}

export function buildReport(input: ReportInput): Report {
  const sessions = counted(input.sessions as FriendSession[]);
  const self = selfScores(input.self), oFull = othersScores(sessions), others = othersScoreMap(oFull);
  const st = openState(sessions), stage = stageOf(st), p = people(sessions);
  const agreement = st.words ? r0(overallAgreement(input.self, sessions)) : null;
  const avoid = new Set((input.prev?.sections ?? []).flatMap(s => s.used ?? []));
  const friendWords = st.words ? wordFrequency(input.sessions.filter(s => !s.ownerDevice).map(s => ({ words: s.words ?? [] }))).slice(0, 3).map(w => WORDS[w.word]) : [];
  const selfWords = (input.selfWords ?? []).map(w => WORDS[w]);
  const names: Report["names"] = { self: nameOf(self, input.seed)?.text ?? null, others: st.full ? nameOf(others, `${input.seed}:others`)?.text ?? null : null };
  const sections: Section[] = [];
  const domainOpen = (title: string) => st.full || st.domains.includes(title);
  const othersFor = (f: FacetId) => (st.full ? others[f] ?? null : (oFull[f]?.answers ?? 0) >= 3 ? others[f] ?? null : null);

  // 가장 크게 갈린 영역(하나만 표시)
  let widest: { key: DomainKey; facet: FacetId; delta: number } | null = null;
  for (const d of DOMAINS) if (domainOpen(d.title)) for (const f of d.facets) {
    const s = self[f], o = othersFor(f);
    if (s == null || o == null) continue;
    if (!widest || Math.abs(o - s) > Math.abs(widest.delta)) widest = { key: d.key, facet: f, delta: o - s };
  }
  if (widest && Math.abs(widest.delta) < 20) widest = null;

  // 1. 요약
  {
    const nm = nameOf(self, input.seed);
    const nounWord = nm?.text.split(" ").slice(-1)[0] === "균형가" ? "균형가" : nm?.text.match(/(표정 부자|\S+)$/)?.[1] ?? "";
    const nameLine = NAME_LINE[nounWord] ?? null;
    const nameNums = nm?.noun && nm.phrase ? `(${fname(nm.noun.facet)} ${r0(self[nm.noun.facet])}% · ${fname(nm.phrase.facet)} ${r0(self[nm.phrase.facet])}%)` : null;
    const verdict = stage === "solo" ? (nameLine ?? pickVariant(SOLO_VERDICT, input.issueNo))
      : pickVariant(VERDICT[(agreement ?? 0) >= 85 ? "close" : (agreement ?? 0) >= 70 ? "mixed" : "far"], input.issueNo);
    const body = [verdict];
    if (widest) body.push(`가장 크게 갈린 곳은 ${ida(DOMAINS.find(d => d.key === widest!.key)!.title)}.`);
    if (input.prev && input.prev.agreement !== null && agreement !== null && agreement !== input.prev.agreement) body.push(`지난 호보다 일치가 ${Math.abs(agreement - input.prev.agreement)}점 ${agreement > input.prev.agreement ? "올랐어요" : "내렸어요"}.`);
    else if (input.prev && p.total > input.prev.people) body.push(`지난 호 뒤로 ${p.total - input.prev.people}명이 더 답했어요.`);
    names.selfNums = nameNums;
    sections.push({ key: "summary", title: "요약", ask: "한 줄로 나는?", body, lists: [
      ...(st.words ? [{ label: `${p.total}명의 눈`, text: agreement !== null ? `일치 ${agreement}%` : "" }] : []),
      ...(friendWords.length ? [{ label: "친구들이 고른 말", text: friendWords.join(" · ") }] : []),
      ...(selfWords.length ? [{ label: "내가 고른 말", text: selfWords.join(" · ") }] : []),
    ] });
  }

  // 2. MBTI와 비교(입력한 사람만)
  if (input.mbti) {
    const rows = mbtiCompare(input.mbti, self, st.full ? others : undefined);
    const othersOpp = rows.find(r => r.selfFit === "same" && r.othersFit === "opposite");
    const selfOpp = rows.find(r => r.selfFit === "opposite") ?? rows.find(r => r.selfFit === "slightly-opposite");
    const line = othersOpp ? MBTI_LINE.othersOpposite.replace("{글자}", othersOpp.letter).replace("{나}", `「${MBTI_SIDE[othersOpp.letter]}」`).replace("{남}", `「${MBTI_SIDE[oppositeLetter(othersOpp.letter)]}」`)
      : selfOpp ? (selfOpp.selfFit === "opposite" ? MBTI_LINE.selfOpposite : MBTI_LINE.selfSlight).replace("{글자}", selfOpp.letter) : MBTI_LINE.allSame;
    sections.push({ key: "mbti", title: `MBTI와 비교 (${input.mbti})`, ask: "내가 아는 내 유형과 맞나?", body: [josaFix(line)],
      rows: [{ cells: ["MBTI", "측정(나)", ...(st.full ? ["남이 본 나"] : [])] }, ...rows.map(r => ({ cells: [r.letter, `${fname(r.facet)} ${r0(r.self)}% · ${MBTI_FIT_LABEL[r.selfFit!]}`, ...(st.full ? [`${fname(r.facet)} ${r0(r.others)}% · ${r.othersFit ? MBTI_FIT_LABEL[r.othersFit] : "-"}`] : [])] }))] });
  }

  // 3~7. 영역
  for (const d of DOMAINS) {
    const [fa, fb] = d.facets, sa = self[fa]!, sb = self[fb]!;
    const bars: Bar[] = d.facets.map(f => ({ name: fname(f), self: r0(self[f]), others: domainOpen(d.title) ? r0(othersFor(f)) : null }));
    const text = DOMAIN_SELF[d.key][`${band3(sa)}${band3(sb)}`];
    if (!domainOpen(d.title) || bars.every(b => b.others === null)) {
      // 장면: 50에서 더 먼 면 먼저, 확실히 답한 장면이 있는 면만(없으면 한 장면만).
      const order = [...d.facets].sort((x, y) => Math.abs(self[y]! - 50) - Math.abs(self[x]! - 50));
      const found = order.map(f => soloScene(input.self, f, avoid, self[f])).filter((x): x is { id: string; text: string } => !!x);
      const scenes = [found[0], ...found.slice(1).filter(x => x.text.endsWith("확실히"))].filter(Boolean).slice(0, 2);
      sections.push({ key: d.key, title: d.title, ask: d.ask, bars, head: text.head, scenes: scenes.map(x => x.text), body: [text.strength, text.direct], tip: `알아 두면: ${text.tip}`, used: scenes.map(x => x.id) });
      continue;
    }
    // 비교: 가장 크게 갈린 면 하나만 추측 한 줄, 나머지는 사실만.
    const gaps = d.facets.map(f => ({ f, s: self[f]!, o: othersFor(f) })).filter(x => x.o !== null) as { f: FacetId; s: number; o: number }[];
    const top = [...gaps].sort((x, y) => Math.abs(y.o - y.s) - Math.abs(x.o - x.s))[0];
    const scene = compareScene(input.self, sessions, top && differs(top.s, top.o) ? [top.f] : d.facets, avoid, !!top && differs(top.s, top.o));
    const gap = !!top && differs(top.s, top.o), cmp = top ? FACET_CMP[top.f]! : null;
    // 같게 봤으면 그 면의 「같음」 문장이 결론(영역마다 다른 문장), 갈렸으면 점수 차가 결론이고 추측 한 줄이 따라온다.
    const head = gap ? `${josa(fname(top.f), "은는")} 친구들이 나보다 ${Math.round(Math.abs(top.o - top.s))}점 ${top.o > top.s ? "높게" : "낮게"} 봤어요.` : cmp?.same ?? "";
    const body = [gap ? (top.o > top.s ? cmp!.up : cmp!.down) : "", text.strength].filter(Boolean);
    const split = gaps.find(g => splitAmong(sessions, g.f));
    if (split) body.push(`${josa(fname(split.f), "은는")} 친구들 사이에서도 갈렸어요.`);
    const ob = othersFor(fa) !== null && othersFor(fb) !== null ? DOMAIN_SELF[d.key][`${band3(othersFor(fa)!)}${band3(othersFor(fb)!)}`] : null;
    const tip = ob && ob.tip !== text.tip ? `알아 두면: ${ob.tip}` : undefined;
    sections.push({ key: d.key, title: d.title, ask: d.ask, label: widest?.key === d.key ? "가장 크게 갈린 곳" : undefined, bars, head, scenes: scene ? [scene.text] : [], body, tip, used: scene ? [scene.id] : [] });
  }

  // 8. 가까운 관계
  {
    const a = attachment(self.check!, self.dist!), t = ATTACH_TEXT[a.type];
    const map: Section["map"] = [{ x: r0(self.check)!, y: r0(self.dist)!, who: "나" }];
    const body = [t.strength, t.direct];
    if (st.full && others.check != null && others.dist != null) {
      const o = attachment(others.check, others.dist);
      map.push({ x: r0(others.check)!, y: r0(others.dist)!, who: "남" });
      body.push(o.type === a.type ? "가까운 사람들도 같은 쪽으로 봤어요." : `가까운 사람들 눈에는 ${ATTACHMENT_LABEL[o.type]}에 가까워요.`);
    }
    sections.push({ key: "attach", title: "가까운 관계", ask: "가까운 사람에게 나는?", bars: [{ name: "확인", self: r0(self.check), others: st.full ? r0(others.check) : null }, { name: "거리", self: r0(self.dist), others: st.full ? r0(others.dist) : null }],
      head: a.near ? `${ATTACHMENT_LABEL[a.type]}에 가까워요. ${t.head}` : `${ATTACHMENT_LABEL[a.type]} · ${t.head}`, body, tip: `알아 두면: ${t.tip}`, map, note: a.near ? "10개 질문으로 본 경향이에요." : undefined });
  }

  // 9. 유머
  {
    const style = humorStyle(self), quiet = style === null || (self[style] ?? 0) < 50, key = quiet ? "quiet" : style!;
    const t = HUMOR_TEXT[key as keyof typeof HUMOR_TEXT];
    const scene = quiet ? null : soloScene(input.self, style!, avoid, self[style!]);
    const body = [t.strength, t.direct];
    if (st.full) {
      const os = humorStyle(others);
      if (os && os !== style && (others[os] ?? 0) >= 50) body.push(`친구들은 ${fname(os)} 쪽 웃음을 더 많이 봤어요.`);
      else if (style) body.push(FACET_CMP[style]!.same);
    }
    sections.push({ key: "humor", title: "유머", ask: "나는 어떻게 웃기나?", head: quiet ? t.head : `대표 스타일: ${fname(style!)} · ${t.head}`,
      bars: (["mood", "cope", "tease", "selfdp"] as const).map(f => ({ name: fname(f), self: r0(self[f]), others: st.full ? r0(others[f]) : null })),
      scenes: scene ? [scene.text] : [], body, used: scene ? [scene.id] : [] });
  }

  // 10. 조하리 창
  {
    const lists: { label: string; text: string }[] = [];
    const fw = new Set(friendWords), sw = new Set(selfWords);
    if (st.full) {
      const open = MAIN_FACETS.filter(f => self[f] != null && others[f] != null && !differs(self[f]!, others[f]!) && band3(self[f]!) !== "M" && band3(self[f]!) === band3(others[f]!));
      const blind = MAIN_FACETS.filter(f => self[f] != null && others[f] != null && differs(self[f]!, others[f]!));
      const unknown = MAIN_FACETS.filter(f => self[f] != null && others[f] != null && band3(self[f]!) === "M" && band3(others[f]!) === "M");
      const both = [...sw].filter(w => fw.has(w));
      lists.push({ label: "열린 나", text: [both.length ? both.join(" · ") : null, open.length ? `${joinTopic(open.slice(0, 4).map(fname))} 양쪽이 같게 봤어요.` : null].filter(Boolean).join(" ") || "양쪽이 똑같이 고른 말은 아직 없어요." });
      const onlyFriends = [...fw].filter(w => !sw.has(w));
      lists.push({ label: "나만 모르는 나", text: [onlyFriends.length ? `${onlyFriends.join(" · ")}. 친구들이 골랐는데 나는 안 골랐어요.` : null, blind.length ? `${joinTopic(blind.slice(0, 3).map(fname))} 친구들 눈에 다르게 비쳐요.` : null].filter(Boolean).join(" ") || "친구들만 본 내 모습은 아직 뚜렷하지 않아요." });
      if (unknown.length) lists.push({ label: "아직 모르는 나", text: `${joinTopic(unknown.slice(0, 3).map(fname))} 나도 친구도 아직 가운데예요.` });
    } else if (friendWords.length) {
      // 요약에 친구 단어가 이미 있으니, 여기서는 나와 겹치는지만 말한다.
      const both = friendWords.filter(w => sw.has(w)), only = friendWords.filter(w => !sw.has(w));
      if (both.length) lists.push({ label: "열린 나", text: `${joinTopic(both)} 나도 친구도 골랐어요.` });
      if (only.length) lists.push({ label: "나만 모르는 나", text: `${joinTopic(only)} 친구들만 골랐어요.` });
    }
    const hiddenDone = HIDDEN_QUESTIONS.every(q => input.self.get(q.id)?.level != null);
    if (hiddenDone) {
      const ft = focusType(self.gain!, self.guard!), sense = r0(self.sense)!;
      const onlyMe = st.words ? [...sw].filter(w => !fw.has(w)) : [];
      lists.push({ label: "나만 아는 나", text: `${FOCUS_LABEL[ft]}: ${FOCUS_TEXT[ft]} 섬세 ${sense}%. ${SENSE_TEXT[band3(sense)]}` });
      if (onlyMe.length) lists.push({ label: "나만 고른 말", text: `${joinTopic(onlyMe)} 친구들이 안 골랐어요.` });
    }
    lists.push({ label: `맞춤 ${r0(self.adapt)}%`, text: ADAPT_TEXT[band3(self.adapt!)] });
    if (st.closer) {
      const by = (c: Closeness) => othersScoreMap(othersScores(sessions.filter(s => s.closeness === c)));
      const acq = by(1), close = by(3);
      const g = MAIN_FACETS.map(f => ({ f, a: acq[f], c: close[f] })).filter(x => x.a != null && x.c != null).sort((x, y) => Math.abs(y.c! - y.a!) - Math.abs(x.c! - x.a!))[0];
      if (g && Math.abs(g.c! - g.a!) >= 20) lists.push({ label: "가까울수록 보이는 나", text: `${fname(g.f)}: 아는 사이 ${r0(g.a)}%, 가까운 사이 ${r0(g.c)}%. 가까울수록 「${g.c! > g.a! ? FACET_BY_ID.get(g.f)!.high : FACET_BY_ID.get(g.f)!.low}」 쪽이 보여요.` });
    }
    sections.push({ key: "johari", title: "조하리 창", ask: "남이 아는 나와 나만 아는 나는?", lists });
  }

  // 지난 호에 실린 문장은 다시 싣지 않는다(호마다 새 정보만). 남는 글이 없는 꼭지는 접고 「지난 호와 같음」에 이름만 남긴다.
  const held: string[] = [];
  const prevText = new Map((input.prev?.sections ?? []).map(s => [s.key, new Set(reportLines({ ...input.prev!, sections: [s] }).map(l => l.text))]));
  const finalSections = sections.flatMap(s => {
    const before = prevText.get(s.key);
    if (s.key === "summary" || !before) return [s];
    const fresh = (x?: string) => (x && !before.has(x) ? x : undefined);
    const next: Section = { ...s, head: fresh(s.head), body: (s.body ?? []).filter(x => !before.has(x)), tip: fresh(s.tip), lists: (s.lists ?? []).filter(l => !before.has(l.text)), note: fresh(s.note) };
    const anyText = next.head || next.body!.length || next.tip || next.lists!.length;
    if (!anyText) { held.push(s.title); return []; }
    return [next];
  });

  const evidenceRows = FACETS.map(f => ({ name: f.name, self: r0(self[f.id]), others: f.friend ? r0(others[f.id]) : null, answers: oFull[f.id]?.answers ?? 0 }));
  return {
    attempt: input.attempt ?? 1, issueNo: input.issueNo, code: input.code, date: input.date, stage, people: p.total, answers: st.answers, agreement, names, words: { self: selfWords, friends: friendWords },
    sections: finalSections, held,
    evidence: { rows: evidenceRows, people: p.total, byCloseness: ([1, 2, 3] as const).filter(c => p.byCloseness[c] >= 3).map(c => ({ label: CLOSENESS_LABEL[c], count: p.byCloseness[c] })) },
  };
}

/** 「친구들 사이에서도 갈렸어요」: 그 면에 3문항 이상 답한 친구가 2명 이상이고, 그들 사이가 25점 넘게 벌어졌을 때만(한두 문항 답은 흔들림이 커서 빼고 본다). */
function splitAmong(sessions: readonly FriendSession[], f: FacetId): boolean {
  const scores = sessions.map(s => personFacets(s).get(f)).filter((x): x is { score: number; n: number } => !!x && x.n >= 3).map(x => x.score);
  return scores.length >= 2 && Math.max(...scores) - Math.min(...scores) > 25;
}
const oppositeLetter = (l: string) => ({ E: "I", I: "E", N: "S", S: "N", F: "T", T: "F", J: "P", P: "J" } as Record<string, string>)[l];
/** 영문 글자 읽기 받침(엘 · 엠 · 엔 · 알)에 맞춰 조사를 고친다: 「N은」 「N이에요」 · 「P는」 「P예요」. */
const josaFix = (t: string) => t.replace(/([A-Z])는/g, (_, l: string) => `${l}${"LMNR".includes(l) ? "은" : "는"}`).replace(/([A-Z])예요/g, (_, l: string) => `${l}${"LMNR".includes(l) ? "이에요" : "예요"}`);
/** 「~이에요 / ~예요」. */
const ida = (w: string) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return `${w}${c >= 0 && c <= 11171 && c % 28 !== 0 ? "이에요" : "예요"}`; };
const joinTopic = (list: readonly string[]) => josa(list.join(" · "), "은는");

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
const sentencesOf = (t: string) => t.split(/(?<=[.?!요])\s+/).map(x => x.trim()).filter(x => x.length > 6);
export function reportProblems(r: Report, prev?: Report | null): string[] {
  const out: string[] = [], seen = new Map<string, string>();
  for (const { section, text } of reportLines(r)) {
    for (const re of BANNED) if (re.test(text)) out.push(`금지 표현(${section}): ${text}`);
    for (const sentence of sentencesOf(text)) {
      if (/^"/.test(sentence)) continue; // 문항 장면은 같은 문항이 다른 꼭지에 다시 나올 수 없다(면이 다르다)
      const was = seen.get(sentence);
      if (was && was !== section) out.push(`반복(${was} · ${section}): ${sentence}`);
      seen.set(sentence, section);
    }
  }
  for (const s of r.sections) {
    const guesses = reportLines({ ...r, sections: [s] }).reduce((n, l) => n + (l.text.match(/수 있어요/g)?.length ?? 0), 0);
    if (guesses > 1) out.push(`추측 ${guesses}번(${s.key}) — 꼭지당 한 번까지`);
  }
  if (prev) {
    const before = new Set(reportLines(prev).flatMap(l => sentencesOf(l.text)));
    for (const { section, text } of reportLines(r)) for (const sentence of sentencesOf(text)) if (section !== "summary" && before.has(sentence) && !/^"/.test(sentence)) out.push(`지난 호와 같은 문장(${section}): ${sentence}`);
  }
  return [...new Set(out)];
}

/** 사람이 읽는 원문(검토 · 시험용). 화면은 같은 Report를 그린다. */
export function reportToText(r: Report): string {
  const L: string[] = [issueHead(r) + (r.people ? ` · ${r.people}명의 눈${r.agreement !== null ? ` · 일치 ${r.agreement}%` : ""}` : ""), ""];
  if (r.names.self) L.push(`내가 본 나 — ${r.names.self}${r.names.selfNums ? ` ${r.names.selfNums}` : ""}`);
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
    for (const l of s.lists ?? []) L.push(`  - ${l.label}${l.text ? `: ${l.text}` : ""}`);
    if (s.note) L.push(`  (${s.note})`);
    L.push("");
  }
  if (r.held.length) L.push(`지난 호와 같음 · ${r.held.join(" · ")}`, "");
  L.push("근거 모두 보기", ...r.evidence.rows.map(x => `  ${x.name}  나 ${x.self ?? "-"}%  남 ${x.others ?? "-"}%  답 ${x.answers}`), `  답한 사람 ${r.evidence.people}명${r.evidence.byCloseness.length ? ` (${r.evidence.byCloseness.map(c => `${c.label} ${c.count}`).join(" · ")})` : ""}`);
  return L.join("\n");
}
