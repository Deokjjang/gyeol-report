/**
 * MAT-3 4 — 책 사이 측정(SELECT-01 §7, 글 없이 고르기만). 합성 출생 200명(v2-fortune-spread와 같은 씨앗 · 1985~2005년 · 엔진 calculateSaju) × 2027에
 * 상황(일 상태 6 × 연애 상태 3)을 고정 씨앗으로 고르게 돌려 주고, 측정 면 12개 · 운명 카드도 고정 씨앗으로 정해 브리프(src/lib/paid/v2/annualBrief.ts)를 만든다. 호출 0.
 * 잰다: 빈 칸 · 같은 단위 · 조건 어긋남(모두 0이어야) · 옛 장면 비율 · 조용한 영역 수 · 두 책이 함께 쓴 단위 비율(무작위 쌍 평균 · 같은 일간 쌍 평균 · 상위 5%).
 * 목표는 정하지 않는다(값을 보고 설계 창이 정한다). 상황 모름(일 · 연애 모두 모름)은 따로 돌려 참고로만 낸다.
 * 함께 쓴 비율(한 쌍) = 두 책이 함께 쓴 단위 수 ÷ 두 책 단위 수의 평균(= 2|A∩B| / (|A| + |B|)). 운명 카드(T1)는 카드가 같을 때만 겹치므로 「T1 빼고」도 함께 낸다.
 * 실행: NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/v2-brief-spread.ts <출력 폴더> [--year 2027] [--n 200]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { calculateSaju } from "@/lib/saju/calculateSaju";
import { computeFortune, fortuneInputOf, AREAS } from "@/lib/paid/v2/fortune";
import { buildAnnualBrief, briefProblems, SITUATION_KO, type AnnualBrief, type BriefJob, type BriefLove, type BriefSituation } from "@/lib/paid/v2/annualBrief";
import { GROUP_FACETS, type MeasureRow } from "@/lib/paid/v2/annualView";
import { TAROT_DRAW_VERSION, type TarotDraw } from "@/lib/paid/v2/tarot";

const args = process.argv.slice(2);
const out = args[0];
if (!out) throw new Error("출력 폴더를 주세요");
const opt = (k: string, d: string) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const YEAR = Number(opt("--year", "2027")), N = Number(opt("--n", "200")), SEED = Number(opt("--seed", "20261208"));

/** mulberry32 — 고정 씨앗 의사 난수(사람 데이터 아님, 시험용 표본 만들기). */
function mulberry32(a: number) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const JOBS: BriefJob[] = ["employee", "job_seeker", "student", "business", "freelancer", "other"];
const LOVES: BriefLove[] = ["single", "dating", "married"];
const FACETS = [...new Set(Object.values(GROUP_FACETS).flat())];

type Person = { id: number; birth: string; natal: string; dayStem: string; sit: BriefSituation; brief: AnnualBrief; unknown: AnnualBrief; ids: Set<string>; idsNoT1: Set<string> };

function main() {
  const rnd = mulberry32(SEED), from = Date.UTC(1985, 0, 1), to = Date.UTC(2005, 11, 31);
  const pad = (n: number) => String(n).padStart(2, "0");
  // 상황은 18가지를 고르게: 0..N-1에 (i mod 18)을 주고 씨앗으로 섞는다.
  const combos = JOBS.flatMap(job => LOVES.map(love => ({ job, love })));
  const sitRnd = mulberry32(SEED + 1), order = Array.from({ length: N }, (_, i) => combos[i % combos.length]);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(sitRnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const mRnd = mulberry32(SEED + 2);
  const people: Person[] = [];
  for (let i = 0; i < N; i++) {
    const d = new Date(from + Math.floor(rnd() * ((to - from) / 86400000 + 1)) * 86400000);
    const date = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`, time = `${pad(Math.floor(rnd() * 24))}:${pad(Math.floor(rnd() * 60))}`;
    const r = calculateSaju({ birthDate: date, birthTime: time, birthTimeUnknown: false, calendarType: "SOLAR", timezone: "Asia/Seoul", gender: rnd() < 0.5 ? "MALE" : "FEMALE" });
    const natal = { year: r.pillars.year, month: r.pillars.month, day: r.pillars.day, hour: r.pillars.hour ?? null };
    const fortune = computeFortune(fortuneInputOf(natal, YEAR));
    const measure: MeasureRow[] = FACETS.map(facet => ({ facet, me: 5 + Math.floor(mRnd() * 91), friend: null }));
    const tarot: TarotDraw = { version: TAROT_DRAW_VERSION, n: Math.floor(mRnd() * 22), reversed: mRnd() < 0.5, drawnAt: "2026-12-09T00:00:00.000Z", by: "spread-seed" };
    const key = `annual:S${i + 1}:${YEAR}`, sit = order[i];
    const brief = buildAnnualBrief({ key, callName: `S${i + 1}`, fortune, situation: sit, measure, tarot });
    const unknown = buildAnnualBrief({ key, callName: `S${i + 1}`, fortune, situation: { job: null, love: null }, measure, tarot });
    const us = brief.slots.flatMap(s => s.units);
    people.push({ id: i + 1, birth: `${date} ${time}`, natal: [natal.year, natal.month, natal.day, natal.hour].map(p => (p ? `${p.stem}${p.branch}` : "—")).join(" "), dayStem: natal.day.stem, sit, brief, unknown,
      ids: new Set(us.map(u => u.id)), idsNoT1: new Set(us.filter(u => u.row !== "T1").map(u => u.id)) });
  }

  // ---- 책마다 ----
  const probs = people.map(p => briefProblems(p.brief)), probsU = people.map(p => briefProblems(p.unknown));
  const kinds = ["빈 칸", "같은 단위", "조건 어긋남", "쓰는 법 둘", "같은 신호 같은 영역 · 종류"] as const;
  const count = (ps: ReturnType<typeof briefProblems>[], k: string) => ps.flat().filter(x => x.kind === k).length;
  const units = people.map(p => p.brief.slots.flatMap(s => s.units));
  const legacyShare = units.map(us => us.filter(u => u.legacy).length / us.length);
  const quiet = people.map(p => p.brief.calc.areas.filter(a => a.n === 0).length);
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
  const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

  // ---- 쌍 ----
  const dice = (a: Set<string>, b: Set<string>) => { let n = 0; for (const x of a) if (b.has(x)) n++; return (2 * n) / (a.size + b.size); };
  const pairs: { a: number; b: number; all: number; noT1: number; sameStem: boolean; sameSit: boolean }[] = [];
  for (let i = 0; i < people.length; i++) for (let j = i + 1; j < people.length; j++) {
    const A = people[i], B = people[j];
    pairs.push({ a: A.id, b: B.id, all: dice(A.ids, B.ids), noT1: dice(A.idsNoT1, B.idsNoT1), sameStem: A.dayStem === B.dayStem, sameSit: A.sit.job === B.sit.job && A.sit.love === B.sit.love });
  }
  const top5 = (xs: number[]) => { const s = [...xs].sort((x, y) => y - x), k = Math.max(1, Math.ceil(s.length * 0.05)); return { cut: s[k - 1], mean: avg(s.slice(0, k)), max: s[0] }; };
  const row = (name: string, ps: typeof pairs) => {
    const t = top5(ps.map(p => p.all)), u = top5(ps.map(p => p.noT1));
    return `| ${name} | ${ps.length} | ${pct(avg(ps.map(p => p.all)))} | ${pct(t.cut)} · ${pct(t.mean)} | ${pct(t.max)} | ${pct(avg(ps.map(p => p.noT1)))} | ${pct(u.cut)} · ${pct(u.mean)} | ${pct(u.max)} |`;
  };
  const sameStem = pairs.filter(p => p.sameStem), sameStemSit = sameStem.filter(p => p.sameSit);
  const topPairs = [...pairs].sort((x, y) => y.noT1 - x.noT1).slice(0, 5);

  const L: string[] = [];
  L.push(`# 책 사이 측정 — 브리프 고르기만(MAT-3 4) · 합성 ${N}명 × ${YEAR}`, "",
    `- 표본: 씨앗 ${SEED} · 1985~2005년 출생(시 앎) · 엔진 calculateSaju — v2-fortune-spread와 같은 사람들`,
    `- 상황: 일 상태 6 × 연애 상태 3 = 18가지를 고르게(씨앗 ${SEED + 1}로 섞음) · 측정 면 12개 내 값 5~95(씨앗 ${SEED + 2}) · 운명 카드 22장 × 방향(같은 씨앗)`,
    `- 책 열쇠 annual:S<번호>:${YEAR} · 목표는 정하지 않음(설계 창이 정한다)`, "",
    "## 1. 0이어야 하는 것", "", "| 잰 것 | 상황 앎(200권) | 참고: 상황 모름(200권) |", "| --- | --- | --- |",
    ...kinds.map(k => `| ${k} | ${count(probs, k)} | ${count(probsU, k)} |`), "");
  const emptyU = new Map<string, number>();
  for (const p of probsU.flat().filter(x => x.kind === "빈 칸")) emptyU.set(p.path, (emptyU.get(p.path) ?? 0) + 1);
  L.push(`- 상황 모름의 빈 칸 자리: ${[...emptyU].map(([k, v]) => `${k} ${v}권`).join(" · ") || "없음"}`, "");
  L.push("## 2. 옛 장면(knowledge-v5) 비율 · 조용한 영역 수", "",
    `- 옛 장면을 쓴 책: ${units.filter(us => us.some(u => u.legacy)).length}/${N}권 · 책마다 옛 장면 비율 평균 ${pct(avg(legacyShare))} · 최대 ${pct(Math.max(...legacyShare))} · 옛 장면 단위 합 ${units.flat().filter(u => u.legacy).length}/${units.flat().length}`,
    `- 책마다 단위 수: 평균 ${avg(units.map(u => u.length)).toFixed(1)} · 최소 ${Math.min(...units.map(u => u.length))} · 최대 ${Math.max(...units.map(u => u.length))}`,
    `- 조용한 영역(올해 점수 0) 수: ${[0, 1, 2, 3, 4, 5, 6].map(n => `${n}개 ${quiet.filter(q => q === n).length}권`).join(" · ")} · 평균 ${avg(quiet).toFixed(2)}`,
    `- 영역마다 조용한 책: ${AREAS.map(a => `${a.name} ${people.filter(p => p.brief.calc.areas.find(x => x.id === a.id)!.n === 0).length}`).join(" · ")}`, "");
  L.push("## 3. 두 책이 함께 쓴 단위 비율", "",
    "| 쌍 | 쌍 수 | 평균 | 상위 5% 경계 · 평균 | 최대 | T1 빼고 평균 | T1 빼고 상위 5% 경계 · 평균 | T1 빼고 최대 |", "| --- | --- | --- | --- | --- | --- | --- | --- |",
    row("무작위 쌍(모든 쌍)", pairs), row("같은 일간 쌍", sameStem), row("같은 일간 · 같은 상황 쌍", sameStemSit), row("같은 상황 쌍", pairs.filter(p => p.sameSit)), "",
    "- 가장 많이 겹친 쌍(T1 빼고) 5:", ...topPairs.map(p => { const A = people[p.a - 1], B = people[p.b - 1]; return `  - S${p.a}(${A.natal} · ${SITUATION_KO.job[A.sit.job!]} · ${SITUATION_KO.love[A.sit.love!]}) × S${p.b}(${B.natal} · ${SITUATION_KO.job[B.sit.job!]} · ${SITUATION_KO.love[B.sit.love!]}) — ${pct(p.noT1)}`; }), "");
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "brief-spread.md"), L.join("\n"));
  const csv = (rows: (string | number)[][]) => "﻿" + rows.map(r => r.map(v => { const s = String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(",")).join("\n") + "\n";
  writeFileSync(join(out, "brief-spread-people.csv"), csv([["id", "birth", "natal", "job", "love", "units", "legacy", "quietAreas", "problems", "problemsUnknown"],
    ...people.map((p, i) => [p.id, p.birth, p.natal, p.sit.job!, p.sit.love!, units[i].length, units[i].filter(u => u.legacy).length, quiet[i], probs[i].length, probsU[i].length])]));
  console.log(L.join("\n"));
}
main();
