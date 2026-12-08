/**
 * MAT-2a.1 영역 기준선 맞추기(MATERIALS-03 §3) — 합성 출생 200명(고정 씨앗) × 2026~2030 5년(달 간지 60개가 한 바퀴) × 13달의 영역 점수 분포에서
 * 영역마다 정수 기준선 셋(은은 · 보통 · 뚜렷이 시작하는 점수)을 고른다. 호출 0 · 결정론.
 *  - 「보통 이상」(점수 ≥ 보통 기준선) 25~45%, 35%에 가까운 쪽
 *  - 「뚜렷」(점수 ≥ 뚜렷 기준선) 5~15%, 10%에 가까운 쪽
 *  - 사랑·인연 「보통 이상」 ≤ 40%
 *  - 은은 기준선 = 1(점수 0만 「조용」, §4 「점수 0 → 조용」) — 덕짱 12-09 답
 *  - 띠 안에 드는 정수가 없으면 가장 가까운 값을 쓰고 「띠 밖」으로 적는다. 점수 규칙은 바꾸지 않는다.
 *  - 비율이 같은 두 정수(그 점수의 칸이 0)면 큰 쪽 — 실제로 나오는 점수에 선을 둔다(돈은 2점 신호만 받아 3점 칸이 없다).
 * 고른 값은 fortune.ts AREA_CUTS(규칙표 한 곳)에 손으로 옮긴다. 해마다 다시 맞추지 않는다(§3 고정). 이 스크립트는 그 값이 어디서 왔는지 남기는 기록이다.
 * 실행: NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/v2-area-calibrate.ts <출력 폴더> [--seed 20261208] [--check-seed 20261209] [--n 200]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { calculateSaju } from "@/lib/saju/calculateSaju";
import { AREAS, AREA_CUTS, computeFortune, fortuneInputOf, type AreaId, type NatalPillars } from "@/lib/paid/v2/fortune";

export const YEARS = [2026, 2027, 2028, 2029, 2030];
export const FIT_SEED = 20261208, CHECK_SEED_DEFAULT = 20261209;
export const BAND = { mid: [0.25, 0.45] as const, midTarget: 0.35, strong: [0.05, 0.15] as const, strongTarget: 0.1, loveMidMax: 0.4 };

/** mulberry32 — 고정 씨앗 의사 난수(사람 데이터 아님, 시험용 표본). v2-fortune-spread.ts와 같은 표본 꼴(1985~2005 양력 · 시각 무작위). */
function mulberry32(a: number) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function samplePeople(seed: number, n: number): NatalPillars[] {
  const rnd = mulberry32(seed), from = Date.UTC(1985, 0, 1), to = Date.UTC(2005, 11, 31), pad = (x: number) => String(x).padStart(2, "0");
  return Array.from({ length: n }, () => {
    const d = new Date(from + Math.floor(rnd() * ((to - from) / 86400000 + 1)) * 86400000);
    const date = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`, time = `${pad(Math.floor(rnd() * 24))}:${pad(Math.floor(rnd() * 60))}`;
    const r = calculateSaju({ birthDate: date, birthTime: time, birthTimeUnknown: false, calendarType: "SOLAR", timezone: "Asia/Seoul", gender: rnd() < 0.5 ? "MALE" : "FEMALE" });
    return { year: r.pillars.year, month: r.pillars.month, day: r.pillars.day, hour: r.pillars.hour ?? null };
  });
}

export type Dist = { month: Record<AreaId, number[]>; year: Record<AreaId, number[]> };
export function scores(people: readonly NatalPillars[], years: readonly number[]): Dist {
  const month = Object.fromEntries(AREAS.map(a => [a.id, [] as number[]])) as Record<AreaId, number[]>;
  const year = Object.fromEntries(AREAS.map(a => [a.id, [] as number[]])) as Record<AreaId, number[]>;
  for (const p of people) for (const y of years) {
    const f = computeFortune(fortuneInputOf(p, y));
    for (const a of AREAS) { year[a.id].push(f.yearUnit.areas[a.id]); for (const m of f.months) month[a.id].push(m.areas[a.id]); }
  }
  return { month, year };
}
export const share = (xs: readonly number[], t: number) => xs.filter(x => x >= t).length / xs.length;

/** 영역 하나의 기준선 고르기: 은은 1 고정, 보통 · 뚜렷은 띠 안에서 목표에 가장 가까운 정수(띠 안이 없으면 띠에 가장 가까운 정수). */
export function chooseCuts(xs: readonly number[], love: boolean): { cuts: readonly [number, number, number]; midIn: boolean; strongIn: boolean } {
  const max = Math.max(...xs), cand = Array.from({ length: max + 1 }, (_, i) => i + 1);
  const midHi = love ? Math.min(BAND.mid[1], BAND.loveMidMax) : BAND.mid[1];
  const dist = (v: number, lo: number, hi: number) => (v < lo ? lo - v : v > hi ? v - hi : 0);
  const pick = (ts: number[], lo: number, hi: number, target: number) =>
    [...ts].sort((a, b) => dist(share(xs, a), lo, hi) - dist(share(xs, b), lo, hi) || Math.abs(share(xs, a) - target) - Math.abs(share(xs, b) - target) || b - a)[0];
  const mid = pick(cand.filter(t => t >= 2), BAND.mid[0], midHi, BAND.midTarget);
  const strong = pick(cand.filter(t => t > mid), BAND.strong[0], BAND.strong[1], BAND.strongTarget);
  return { cuts: [1, mid, strong], midIn: dist(share(xs, mid), BAND.mid[0], midHi) === 0, strongIn: dist(share(xs, strong), BAND.strong[0], BAND.strong[1]) === 0 };
}

function main() {
  const args = process.argv.slice(2), out = args[0];
  if (!out) throw new Error("출력 폴더를 주세요");
  const opt = (k: string, d: string) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
  const SEED = Number(opt("--seed", String(FIT_SEED))), CHECK_SEED = Number(opt("--check-seed", String(CHECK_SEED_DEFAULT))), N = Number(opt("--n", "200"));
  mkdirSync(out, { recursive: true });
  const fit = scores(samplePeople(SEED, N), YEARS), check = scores(samplePeople(CHECK_SEED, N), YEARS), only27 = scores(samplePeople(SEED, N), [2027]);
  const csv = (rows: (string | number)[][]) => "﻿" + rows.map(r => r.map(v => { const s = String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(",")).join("\n") + "\n";
  const pct = (x: number) => (x * 100).toFixed(1);
  const max = Math.max(...AREAS.flatMap(a => fit.month[a.id]));
  writeFileSync(join(out, "histogram.csv"), csv([["영역", ...Array.from({ length: max + 1 }, (_, i) => `${i}점`)], ...AREAS.map(a => [a.name, ...Array.from({ length: max + 1 }, (_, i) => fit.month[a.id].filter(x => x === i).length)])]));
  const rows: (string | number)[][] = [], chosen: Record<string, unknown> = {};
  for (const a of AREAS) {
    const c = chooseCuts(fit.month[a.id], a.id === "love"), [t1, t2, t3] = c.cuts, now = AREA_CUTS[a.id];
    chosen[a.id] = { cuts: c.cuts, midIn: c.midIn, strongIn: c.strongIn, inCode: now, same: now.join() === c.cuts.join() };
    const band = (d: Dist, k: "month" | "year", cuts: readonly number[]) => [pct(1 - share(d[k][a.id], cuts[0])), pct(share(d[k][a.id], cuts[0]) - share(d[k][a.id], cuts[1])), pct(share(d[k][a.id], cuts[1])), pct(share(d[k][a.id], cuts[2]))];
    rows.push([a.name, `${t1} · ${t2} · ${t3}`, c.midIn ? "띠 안" : "띠 밖", c.strongIn ? "띠 안" : "띠 밖", `${now.join(" · ")}`, ...band(fit, "month", now), ...band(check, "month", now), ...band(only27, "month", now), ...band(fit, "year", now)]);
  }
  writeFileSync(join(out, "cuts.csv"), csv([["영역", "고른 기준선(은은 · 보통 · 뚜렷)", "보통 이상 띠", "뚜렷 띠", "코드 AREA_CUTS",
    "맞춘 표본 조용 %", "맞춘 표본 은은 %", "맞춘 표본 보통 이상 %", "맞춘 표본 뚜렷 %",
    "검증 표본 조용 %", "검증 표본 은은 %", "검증 표본 보통 이상 %", "검증 표본 뚜렷 %",
    "2027만 조용 %", "2027만 은은 %", "2027만 보통 이상 %", "2027만 뚜렷 %",
    "해 단위(세운 5년) 조용 %", "해 단위 은은 %", "해 단위 보통 이상 %", "해 단위 뚜렷 %"], ...rows]));
  const summary = { seed: SEED, checkSeed: CHECK_SEED, n: N, years: YEARS, monthsPerYear: 13, cellsPerArea: fit.month.work.length, band: BAND, chosen };
  writeFileSync(join(out, "calibrate-summary.json"), JSON.stringify(summary, null, 1));
  console.log(JSON.stringify(summary));
}
if (process.argv[1]?.endsWith("v2-area-calibrate.ts")) main();
