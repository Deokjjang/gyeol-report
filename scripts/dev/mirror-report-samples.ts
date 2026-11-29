// 결 보고서 품질 관문: 답 패턴 20개로 보고서 원문 + 자동 점검을 만든다. pnpm exec tsx scripts/dev/mirror-report-samples.ts ~/Desktop/gyeol-review/mirror-01/v2/reports-20
import { mkdirSync, writeFileSync } from "node:fs";
import { QUESTIONS, type FacetId } from "../../src/data/mirror/questions";
import { hash32, seededRandom } from "../../src/lib/mirror/hash";
import { answerCounts, pickRound, type Answer, type Closeness, type FriendSession, type Level, type Mbti } from "../../src/lib/mirror/measure";
import { C_FIX, C_UNREVIEWED } from "../../src/data/mirror/reportBank";
import { buildReport, reportProblems, reportToText, slotPath, type Report } from "../../src/lib/mirror/report";

const OUT = process.argv[2];
mkdirSync(OUT, { recursive: true });
type P = Partial<Record<FacetId, number>>;
const lvl = (t: number, r: () => number, noise = 1.1): Level => Math.max(0, Math.min(3, Math.round((t / 100) * 3 + (r() - 0.5) * noise))) as Level;
const selfOf = (p: P, seed: string, hidden = true, noise = 1.1) => {
  const r = seededRandom(hash32(seed));
  return new Map(QUESTIONS.filter(q => hidden || q.friend).map(q => [q.id, { questionId: q.id, version: q.version, level: lvl(p[q.facet] ?? 50, r, noise) } as Answer]));
};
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

type Case = { id: string; what: string; mbti: Mbti | null; self: Map<string, Answer>; sessions: (FriendSession & { words: number[] })[]; prev?: Report; issueNo?: number };
const D = "2026-11-30T03:00:00Z";
const cases: Case[] = [];
const add = (c: Case) => cases.push(c);
add({ id: "01-solo-mbti-15", what: "혼자 완료 · MBTI INFP · 15문항 함", mbti: "INFP", self: selfOf(base, "s1"), sessions: [] });
add({ id: "02-solo-nombti-no15", what: "혼자 완료 · MBTI 없음 · 15문항 안 함", mbti: null, self: selfOf(base, "s2", false), sessions: [] });
add({ id: "03-stage17", what: "친구 1명이 17개(한 번)", mbti: "INFP", self: selfOf(base, "s3"), sessions: friends(1, 1, seenBy, "f3") });
add({ id: "04-stage51", what: "친구 3명이 한 번씩(51개)", mbti: "INFP", self: selfOf(base, "s4"), sessions: friends(3, 1, seenBy, "f4") });
add({ id: "05-full-one85", what: "한 사람이 85개(다섯 번)", mbti: "INFP", self: selfOf(base, "s5"), sessions: friends(1, 5, seenBy, "f5", 3) });
add({ id: "06-full-nine", what: "아홉 명이 한 번씩 나눠서", mbti: "INFP", self: selfOf(base, "s6"), sessions: friends(9, 1, seenBy, "f6", "mix", 0.08) });
add({ id: "07-all-middle", what: "모든 면이 중간인 사람(균형가)", mbti: "ISFJ", self: selfOf(mid, "s7", true, 0.2), sessions: friends(6, 2, mid, "f7") });
add({ id: "08-extreme", what: "극단적인 사람", mbti: "ENFJ", self: selfOf(extreme, "s8", true, 0.1), sessions: friends(5, 2, extreme, "f8") });
add({ id: "09-opposite", what: "나와 친구가 정반대", mbti: "INFP", self: selfOf(base, "s9"), sessions: friends(5, 2, flip(base), "f9") });
add({ id: "10-mbti-full", what: "MBTI 있음 · 비교 분석 열림", mbti: "ENTJ", self: selfOf(flip(base), "s10"), sessions: friends(4, 2, flip(base), "f10") });
add({ id: "11-nombti-full", what: "MBTI 없음 · 비교 분석 열림", mbti: null, self: selfOf(base, "s11"), sessions: friends(4, 2, seenBy, "f11") });
add({ id: "12-15-full", what: "15문항 함 · 비교 분석 열림", mbti: "INFP", self: selfOf(base, "s12"), sessions: friends(5, 1, seenBy, "f12") });
add({ id: "13-no15-full", what: "15문항 안 함 · 비교 분석 열림", mbti: "INFP", self: selfOf(base, "s13", false), sessions: friends(5, 1, seenBy, "f13") });
add({ id: "14-acq-only", what: "아는 사이만 3명 답함", mbti: "INFP", self: selfOf(base, "s14"), sessions: friends(3, 1, seenBy, "f14", 1) });
add({ id: "15-closer", what: "아는 사이 3 · 가까운 사이 3(가까울수록 보이는 나)", mbti: "INFP", self: selfOf(base, "s15"),
  sessions: [...friends(3, 1, { ...seenBy, emo: 30 }, "f15a", 1), ...friends(3, 1, { ...seenBy, emo: 90 }, "f15b", 3)] });
const r16a = buildReport({ seed: "p16", issueNo: 1, code: "7KQ4P", date: D, mbti: "INFP", self: selfOf(base, "s16"), selfWords: [0, 4, 1], sessions: [] });
add({ id: "16-issue2-after1", what: "2호(1호 뒤 친구 17개)", mbti: "INFP", self: selfOf(base, "s16"), sessions: friends(1, 1, seenBy, "f16"), prev: r16a, issueNo: 2 });
const s17 = friends(3, 1, seenBy, "f17");
const r17b = buildReport({ seed: "p17", issueNo: 2, code: "7KQ4P", date: D, mbti: "INFP", self: selfOf(base, "s17"), selfWords: [0, 4, 1], sessions: s17 });
add({ id: "17-issue3-full", what: "3호(51 → 85, 지난 호 대비)", mbti: "INFP", self: selfOf(base, "s17"), sessions: friends(2, 1, seenBy, "f17b", 3, 0, s17), prev: r17b, issueNo: 3 });
add({ id: "18-quiet-humor", what: "유머 4면이 다 낮은 사람", mbti: "ISTJ", self: selfOf(quietHumor, "s18"), sessions: friends(5, 1, quietHumor, "f18") });
add({ id: "19-friends-split", what: "친구들끼리 갈림(한쪽은 높게 · 한쪽은 낮게)", mbti: "ENFP", self: selfOf(base, "s19"), sessions: [...friends(3, 1, { ...base, soc: 95 }, "f19a"), ...friends(3, 1, { ...base, soc: 5 }, "f19b")] });
add({ id: "20-near-attach", what: "가까운 관계가 가운데(「~에 가까워요」)", mbti: "INTP", self: selfOf(nearAttach, "s20"), sessions: [] });

const summary: string[] = ["# 결 보고서 품질 관문 — 답 패턴 20개", "", "자동 점검: 금지 표현 · 같은 보고서 안 반복 · 꼭지당 추측 2번 이상 · 본문 숫자 · 한 꼭지 안 구간 섞임 · 40~59 단정 문장 · 잠긴 단계의 남 수치 · 단어 목록 조사 · 같은 극인데 차이 칸 · 40~59인데 일치 극 문장 · 열쇠가 같은데 다시 실림 · 강점·직설 핵심어 겹침. 자동 점검 통과는 판매 품질이 아니다(사람이 읽는 관문).", "", "| # | 패턴 | 단계 | 사람 | 답 | 일치 | 문제 |", "| --- | --- | --- | --- | --- | --- | --- |"];
let totalProblems = 0;
const unreviewed = new Set(C_UNREVIEWED), usedUnreviewed = new Map<string, string[]>(), usedFix = new Map<string, Set<string>>();
for (const c of cases) {
  const r = buildReport({ seed: `p${c.id}`, issueNo: c.issueNo ?? 1, code: "7KQ4P", date: D, mbti: c.mbti, self: c.self, selfWords: [0, 4, 26], sessions: c.sessions, prev: c.prev ?? null });
  const problems = reportProblems(r, c.prev);
  totalProblems += problems.length;
  writeFileSync(`${OUT}/${c.id}.txt`, `[패턴] ${c.what}\n\n${reportToText(r)}\n\n[자동 점검] ${problems.length ? problems.join("\n") : "문제 0"}\n`);
  summary.push(`| ${c.id} | ${c.what} | ${r.stage} | ${r.people} | ${r.answers} | ${r.agreement ?? "-"} | ${problems.length} |`);
  // 「미정비」 칸(C 창이 정비하지 못해 원문 그대로 · 지금 규칙으로만 거름)을 쓴 곳
  for (const p of r.sections.flatMap(s => s.picks ?? [])) { const path = slotPath(p.replace(/#\d+$/, ""))?.join("."); if (path && unreviewed.has(path)) usedUnreviewed.set(path, [...(usedUnreviewed.get(path) ?? []), c.id.slice(0, 2)]); }
  for (const p of r.sections.flatMap(s => s.picks ?? [])) { const path = slotPath(p.replace(/#\d+$/, ""))?.join("."); const key = `${path}#${p.split("#")[1]}`; if (!usedFix.has(key)) usedFix.set(key, new Set()); usedFix.get(key)!.add(c.id); }
}
summary.push("", `문제 합계: ${totalProblems}`);
summary.push("", `## 「미정비」 칸 — 뱅크 전체 ${unreviewed.size}칸 중 이 20개에서 쓴 ${usedUnreviewed.size}칸`, "",
  ...(unreviewed.size ? ["원문 그대로 · 지금 규칙(친구 답 전제 · 「이 사람」 · 자리표 거르기)으로만 썼다.", "", ...[...usedUnreviewed].sort().map(([path, ids]) => `- ${path} — ${[...new Set(ids)].join(" · ")}`)] : ["없음(C 창 작업 6에서 모두 정비)."]));
summary.push("", `## 덮어쓰기 표(C_FIX) — ${C_FIX.length}개`, "", ...C_FIX.map(f => {
  const ids = cases.filter(c => usedFix.get(`${f.path}#${f.n}`)?.has(c.id)).map(c => c.id.slice(0, 2));
  return `- ${f.path} ${f.n}번: 「${f.from}」 → 「${f.to}」 — 이 20개에서 ${ids.length ? ids.join(" · ") : "나온 곳 없음"}`;
}));
writeFileSync(`${OUT}/_checks.md`, summary.join("\n") + "\n");
console.log(summary.join("\n"));
