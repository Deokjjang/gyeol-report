// 결 리포트 결과지 품질 관문(REDESIGN-03 7장): 답 패턴 20개로 결과지 글 출력 + 자동 점검을 만든다.
// pnpm exec tsx scripts/dev/mirror-report-samples.ts ~/Desktop/gyeol-review/mirror-01/v2/redesign/R4/reports-20
import { mkdirSync, writeFileSync } from "node:fs";
import { QUESTIONS, questionsOf, type FacetId } from "../../src/data/mirror/questions";
import { hash32, seededRandom } from "../../src/lib/mirror/hash";
import { answerCounts, ATTACHMENT_LABEL, attachment, FOCUS_LABEL, focusType, humorLabel, mapTypeLabel, pickRound, type Answer, type Closeness, type FriendSession, type Level, type Mbti } from "../../src/lib/mirror/measure";
import { buildResultSheet, reflectFriends, sheetProblems, sheetToText, type ReflectedFriend } from "../../src/lib/mirror/report";

const OUT = process.argv[2];
if (!OUT) throw new Error("출력 폴더를 주세요");
mkdirSync(OUT, { recursive: true });
type P = Partial<Record<FacetId, number>>;
const lvl = (t: number, r: () => number, noise = 1.1): Level => Math.max(0, Math.min(3, Math.round((t / 100) * 3 + (r() - 0.5) * noise))) as Level;
const selfOf = (p: P, seed: string, hidden = true, noise = 1.1) => {
  const r = seededRandom(hash32(seed));
  return new Map(QUESTIONS.filter(q => hidden || q.friend).map(q => [q.id, { questionId: q.id, version: q.version, level: lvl(p[q.facet] ?? 50, r, noise) } as Answer]));
};
/** 그 면 5문항의 레벨을 그대로 정한다(경계값 사례). */
const setFacet = (m: Map<string, Answer>, f: FacetId, levels: readonly Level[]) => { questionsOf(f).forEach((q, i) => m.set(q.id, { questionId: q.id, version: q.version, level: levels[i] })); return m; };
function friends(n: number, rounds: number, truth: P, seed: string, closeness: Closeness | "mix" = 2, skip = 0, prior: (FriendSession & { words: number[] })[] = []) {
  const out = [...prior];
  for (let i = 0; i < n; i++) {
    const r = seededRandom(hash32(`${seed}:${i}`)), id = `${seed}-${i}`, asked = new Set<string>(), answers: Answer[] = [];
    for (let k = 0; k < rounds; k++) for (const q of pickRound({ asked, counts: answerCounts([...out, { id, closeness: 2, answers }]), seed: id })) {
      asked.add(q.id); answers.push({ questionId: q.id, version: q.version, level: r() < skip ? null : lvl(truth[q.facet] ?? 50, r) });
    }
    const c = closeness === "mix" ? ([1, 2, 3][i % 3] as Closeness) : closeness;
    const w = new Set<number>(); while (w.size < 3) w.add(Math.floor(r() * 12) * 3 % 40);
    out.push({ id, closeness: c, answers, words: [...w] });
  }
  return out;
}
const base: P = { soc: 41, lead: 35, emp: 80, trust: 62, plan: 58, drive: 40, imag: 92, inq: 10, emo: 35, worry: 55, check: 48, dist: 52, mood: 40, cope: 60, tease: 25, selfdp: 75, adapt: 72, gain: 55, guard: 70, sense: 81 };
const seenBy: P = { ...base, soc: 88, plan: 15, emo: 72, imag: 80, emp: 78, selfdp: 80 };
const mid: P = Object.fromEntries(Object.keys(base).map(k => [k, 50]));
const extreme: P = { soc: 100, lead: 0, emp: 100, trust: 0, plan: 100, drive: 0, imag: 100, inq: 0, emo: 100, worry: 0, check: 100, dist: 100, mood: 100, cope: 0, tease: 100, selfdp: 0, adapt: 100, gain: 100, guard: 0, sense: 100 };
const flip = (p: P): P => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, 100 - v!]));
const quietHumor: P = { ...base, mood: 10, cope: 20, tease: 10, selfdp: 15 };
const nearAttach: P = { ...base, check: 52, dist: 46 };

type Case = { id: string; what: string; mbti: Mbti | null; self: Map<string, Answer>; sessions: (FriendSession & { words: number[] })[]; pending?: number };
const D = "2026-12-02T03:00:00Z";
const cases: Case[] = [];
const add = (c: Case) => cases.push(c);
add({ id: "01-solo-mbti-15", what: "혼자 완료 · MBTI INFP · 15문항 함", mbti: "INFP", self: selfOf(base, "s1"), sessions: [] });
add({ id: "02-solo-nombti-no15", what: "혼자 완료 · MBTI 없음 · 15문항 안 함", mbti: null, self: selfOf(base, "s2", false), sessions: [] });
add({ id: "03-stage17", what: "친구 1명이 17개(한 번)", mbti: "INFP", self: selfOf(base, "s3"), sessions: friends(1, 1, seenBy, "f3") });
add({ id: "04-stage51", what: "친구 3명이 한 번씩(51개)", mbti: "INFP", self: selfOf(base, "s4"), sessions: friends(3, 1, seenBy, "f4") });
add({ id: "05-full-one85", what: "한 사람이 85개(다섯 번) — 문항마다 1명이라 분포 0개", mbti: "INFP", self: selfOf(base, "s5"), sessions: friends(1, 5, seenBy, "f5", 3) });
add({ id: "06-full-nine", what: "아홉 명이 한 번씩 나눠서(잘 모르겠어요 8%)", mbti: "INFP", self: selfOf(base, "s6"), sessions: friends(9, 1, seenBy, "f6", "mix", 0.08) });
add({ id: "07-all-middle", what: "모든 면이 중간인 사람(균형가)", mbti: "ISFJ", self: selfOf(mid, "s7", true, 0.2), sessions: friends(6, 2, mid, "f7") });
add({ id: "08-extreme", what: "극단적인 사람", mbti: "ENFJ", self: selfOf(extreme, "s8", true, 0.1), sessions: friends(5, 2, extreme, "f8") });
add({ id: "09-opposite", what: "나와 친구가 정반대", mbti: "INFP", self: selfOf(base, "s9"), sessions: friends(5, 2, flip(base), "f9") });
add({ id: "10-mbti-full", what: "MBTI 있음 · 비교 분석 열림", mbti: "ENTJ", self: selfOf(flip(base), "s10"), sessions: friends(4, 2, flip(base), "f10") });
add({ id: "11-nombti-full", what: "MBTI 없음 · 비교 분석 열림", mbti: null, self: selfOf(base, "s11"), sessions: friends(4, 2, seenBy, "f11") });
add({ id: "12-15-full", what: "15문항 함 · 비교 분석 열림(친구 5명)", mbti: "INFP", self: selfOf(base, "s12"), sessions: friends(5, 1, seenBy, "f12") });
add({ id: "13-no15-full", what: "15문항 안 함 · 비교 분석 열림", mbti: "INFP", self: selfOf(base, "s13", false), sessions: friends(5, 1, seenBy, "f13") });
add({ id: "14-stage51-thin", what: "51 단계 · 문항마다 1명(분포 대신 「3명부터」)", mbti: "INFP", self: selfOf(base, "s14"), sessions: friends(1, 3, seenBy, "f14", 1) });
add({ id: "15-stage34", what: "친구 2명(34개) — 17 단계 · 3번째 친구 답이 반영을 기다림(대기 줄)", mbti: "ESTP", self: selfOf(flip(base), "s15"), sessions: friends(2, 1, seenBy, "f15", 2), pending: 1 });
add({ id: "16-focus-near", what: "얻기 53 · 지키기 80(「수비형에 가까움」, 2.2 예시)", mbti: "INFJ", self: setFacet(setFacet(selfOf(base, "s16"), "gain", [3, 3, 1, 1, 0]), "guard", [3, 3, 3, 2, 1]), sessions: [] });
add({ id: "17-attach-edge", what: "확인 39 · 거리 60(경계 — 회피형, L · H)", mbti: "INTP", self: setFacet(setFacet(selfOf(base, "s17"), "check", [3, 1, 1, 1, 0]), "dist", [3, 2, 2, 1, 1]), sessions: friends(3, 1, seenBy, "f17") });
add({ id: "18-quiet-humor", what: "유머 4면이 다 낮은 사람(「골고루」)", mbti: "ISTJ", self: selfOf(quietHumor, "s18"), sessions: friends(5, 1, quietHumor, "f18") });
add({ id: "19-friends-split", what: "친구들끼리 갈림(한쪽은 높게 · 한쪽은 낮게)", mbti: "ENFP", self: selfOf(base, "s19"), sessions: [...friends(3, 1, { ...base, soc: 95 }, "f19a"), ...friends(3, 1, { ...base, soc: 5 }, "f19b")] });
add({ id: "20-near-attach", what: "가까운 관계가 가운데(확인 · 거리 둘 다 40~59)", mbti: "INTP", self: selfOf(nearAttach, "s20"), sessions: [] });

// 2.2 경계값 표(39 · 40 · 59 · 60): 규칙 함수가 표와 같은가.
const T = (x: number, y: number) => [x, y] as const;
const ATTACH_TABLE: readonly [readonly [number, number], string][] = [
  [T(39, 39), "안정형"], [T(60, 39), "불안형"], [T(39, 60), "회피형"], [T(60, 60), "불안-회피형"], [T(40, 59), "가운데"], [T(59, 40), "가운데"],
  [T(33, 40), "안정형에 가까움"], [T(70, 55), "불안형에 가까움"], [T(39, 40), "안정형에 가까움"], [T(39, 59), "안정형에 가까움"], [T(59, 39), "안정형에 가까움"], [T(40, 39), "안정형에 가까움"],
  [T(60, 59), "불안형에 가까움"], [T(60, 40), "불안형에 가까움"], [T(40, 60), "회피형에 가까움"], [T(59, 60), "회피형에 가까움"],
];
const FOCUS_TABLE: readonly [readonly [number, number], string][] = [
  [T(60, 39), "공격형"], [T(39, 60), "수비형"], [T(60, 60), "전천후"], [T(39, 39), "유유자적"], [T(40, 59), "가운데"], [T(53, 80), "수비형에 가까움"], [T(30, 50), "유유자적에 가까움"],
  [T(59, 39), "유유자적에 가까움"], [T(39, 40), "유유자적에 가까움"], [T(60, 40), "공격형에 가까움"], [T(60, 59), "공격형에 가까움"], [T(40, 60), "수비형에 가까움"], [T(59, 60), "수비형에 가까움"],
];
const HUMOR_TABLE: readonly [P, string][] = [[{ mood: 60, cope: 59, tease: 10, selfdp: 0 }, "분위기형"], [{ mood: 59, cope: 59, tease: 59, selfdp: 59 }, "골고루"], [{ mood: 10, cope: 10, tease: 10, selfdp: 60 }, "자학형"], [{ mood: 40, cope: 70, tease: 70, selfdp: 10 }, "회복형"]];
const ruleRows: string[] = [];
let ruleFails = 0;
for (const [[x, y], want] of ATTACH_TABLE) { const got = mapTypeLabel(attachment(x, y), ATTACHMENT_LABEL); if (got !== want) ruleFails++; ruleRows.push(`| 가까운 관계 | 확인 ${x} · 거리 ${y} | ${want} | ${got} | ${got === want ? "PASS" : "FAIL"} |`); }
for (const [[x, y], want] of FOCUS_TABLE) { const got = mapTypeLabel(focusType(x, y), FOCUS_LABEL); if (got !== want) ruleFails++; ruleRows.push(`| 나만 아는 나 | 얻기 ${x} · 지키기 ${y} | ${want} | ${got} | ${got === want ? "PASS" : "FAIL"} |`); }
for (const [p, want] of HUMOR_TABLE) { const got = humorLabel(p); if (got !== want) ruleFails++; ruleRows.push(`| 유머 | ${Object.entries(p).map(([k, v]) => `${k} ${v}`).join(" · ")} | ${want} | ${got} | ${got === want ? "PASS" : "FAIL"} |`); }

const summary: string[] = [
  "# 결 리포트 결과지 품질 관문 — 답 패턴 20개(REDESIGN-03 7장)", "",
  "자동 점검(새로): 원점수에 %를 붙인 표기 · 3명 미만 문항의 분포 노출 · 해설 칸(장면 · interpret · strength · direct · tip) 노출 · MBTI 주석 · 2.2 유형 규칙(결과지 유형 글자 = 규칙 함수) · 단계별 노출(4장 표).",
  "그 밖: 깨진 값 · 금지 표현 · 한 줄 뜻 2줄 · 한 줄 뜻에 숫자 · 지표당 추측 1번 · 같은 결과지 안 반복 · 친구 값이 안 보이는 면의 친구 문장 · MBTI 「같은 방향 · 반대」 문장. 자동 점검 통과는 판매 품질이 아니다(사람이 읽는 관문).", "",
  "| # | 패턴 | 단계 | 친구 | 친구 답 | 싱크로율 | 내 답 | 분포 보임/숨김 | 문제 |", "| --- | --- | --- | --- | --- | --- | --- | --- | --- |",
];
let totalProblems = 0;
for (const c of cases) {
  const s = buildResultSheet({ seed: `p${c.id}`, name: "민지", date: D, mbti: c.mbti, self: c.self, selfWords: [0, 4, 26], sessions: c.sessions, pending: c.pending });
  const problems = sheetProblems(s);
  totalProblems += problems.length;
  const items = s.indicators.flatMap(x => x.friends ?? []), shown = items.filter(i => i.dist).length, held = items.filter(i => !i.dist && i.answered > 0).length;
  writeFileSync(`${OUT}/${c.id}.txt`, `[패턴] ${c.what}\n\n${sheetToText(s)}\n\n[자동 점검] ${problems.length ? problems.join("\n") : "문제 0"}\n`);
  summary.push(`| ${c.id} | ${c.what} | ${s.stage} | ${s.head.friends} | ${s.head.answers} | ${s.head.agreement ?? "-"} | ${s.head.selfAnswers} | ${shown}/${held} | ${problems.length} |`);
}
summary.push("", `문제 합계: ${totalProblems}`, "", `## 2.2 유형 규칙 경계값(39 · 40 · 59 · 60) — ${ruleRows.length}줄 중 FAIL ${ruleFails}`, "", "| 지도 | 값 | 표 | 함수 | 판정 |", "| --- | --- | --- | --- | --- |", ...ruleRows);

// 반영 규칙(5장 v3) 순서 시험: 친구가 회차를 끝낼 때마다 결과지를 연다고 치고, 반영본 · 대기 수가 규칙대로인가.
const F = (id: string, rounds: number, wiped = false): ReflectedFriend | null => (wiped ? null : { id, closeness: 2, words: [1, 2, 3], a: Array.from({ length: rounds * 17 }, (_, i) => [`${id}${i}`, 1, 2] as [string, number, Level]) });
const steps: [string, Record<string, number | "wiped">, string[], number][] = [
  ["A 첫 회차(답한 친구 1명)", { A: 1 }, ["A1"], 0],
  ["A 두 번째 회차(여전히 1명)", { A: 2 }, ["A2"], 0],
  ["B 첫 회차(2번째 친구)", { A: 2, B: 1 }, ["A2"], 1],
  ["같은 상태로 다시 열기(시간이 지나도)", { A: 2, B: 1 }, ["A2"], 1],
  ["C 첫 회차(3번째 친구)", { A: 2, B: 1, C: 1 }, ["A2", "B1", "C1"], 0],
  ["A 새 회차(친구 2명 이상 · 한 명)", { A: 3, B: 1, C: 1 }, ["A2", "B1", "C1"], 1],
  ["B 새 회차(서로 다른 2명)", { A: 3, B: 2, C: 1 }, ["A3", "B2", "C1"], 0],
  ["C 다시 하기(답 지움, 한 명)", { A: 3, B: 2, C: "wiped" }, ["A3", "B2", "C1"], 1],
];
let prev: ReflectedFriend[] | null = null, ruleFails2 = 0;
const ruleRows2: string[] = [];
for (const [what, state, want, wantPending] of steps) {
  const cur = Object.entries(state).map(([id, v]) => (v === "wiped" ? null : F(id, v))).filter((x): x is ReflectedFriend => !!x);
  const r = reflectFriends(prev, cur), got = r.friends.map(f => `${f.id}${f.a.length / 17}`);
  const ok = JSON.stringify(got) === JSON.stringify(want) && r.pending === wantPending;
  if (!ok) ruleFails2++;
  ruleRows2.push(`| ${what} | ${want.join(" · ")} · 대기 ${wantPending} | ${got.join(" · ")} · 대기 ${r.pending} | ${ok ? "PASS" : "FAIL"} |`);
  prev = r.friends;
}
summary.push("", `## 반영 규칙(5장 v3) 순서 시험 — ${ruleRows2.length}단계 중 FAIL ${ruleFails2}`, "", "| 일어난 일 | 기대(반영본 · 대기) | 결과 | 판정 |", "| --- | --- | --- | --- |", ...ruleRows2);
writeFileSync(`${OUT}/_checks.md`, summary.join("\n") + "\n");
console.log(summary.join("\n"));
