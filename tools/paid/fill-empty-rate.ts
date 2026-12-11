/**
 * INT-3.1(INTERP-01 판 2.3 §4) — 2장 「올해 기운이 내 판에 하는 일」 빈 단계 비율(호출 0 · 엔진만). INT-4에서 다시 쓴다.
 *  합성 출생 N명(기본 1,000 · 1960~2005 · 절반은 출생 시간 있음 · 고정 씨앗) → 엔진 calculateSaju 기둥 → myeongriOfBirth(시안 책 값과 같은 함수)
 *  → 채움 줄(fill) · 고리(plan). 옛 규칙(판 2.2 — 채움 · 더함 · 빈칸 채움 · 넘침)과 판 2.3(+ 보탬 · 흘림)의 고리 0 비율 · 고리 종류 분포를 잰다.
 * 실행: NODE_PATH=tools/llm/shim pnpm exec tsx --import ./tools/paid/server-only-stub.mjs tools/paid/fill-empty-rate.ts <출력 md> [--n 1000] [--seed 20261211] [--json <출력 json>]
 */
import { writeFileSync } from "node:fs";
import { calculateSaju } from "@/lib/saju/calculateSaju";
import { UncertainBirthTimeError } from "@/lib/saju/birthTimePrecision";
import { fillPlanOf, FILL_KINDS_V22, FILL_GOOD_ORDER, type AnnualMyeongri, type FillKind, type FillPlan } from "@/lib/paid/v2/myeongri";
import { myeongriOfBirth } from "./v2-myeongri-fix";

const YEAR = 2027, FROM_YEAR = 1960, TO_YEAR = 2005;
/** 계산 시각 고정(결정론 — 다른 합성 표본 도구와 같은 날). */
const AS_OF = "2026-12-09";
const ALL_KINDS: readonly FillKind[] = [...FILL_GOOD_ORDER, "넘침"];

function mulberry32(a: number) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export type Person = { readonly date: string; readonly time: string | null; readonly gender: "MALE" | "FEMALE" };
/** 합성 출생: 날짜 고르게(1960-01-01 ~ 2005-12-31) · 짝수 번째는 시간 있음(분까지) · 홀수 번째는 시간 모름 · 성별 반반(씨앗 고정). */
export function syntheticPeople(n: number, seed: number): Person[] {
  const rnd = mulberry32(seed), from = Date.UTC(FROM_YEAR, 0, 1), to = Date.UTC(TO_YEAR, 11, 31), pad = (x: number) => String(x).padStart(2, "0");
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(from + Math.floor(rnd() * ((to - from) / 86400000 + 1)) * 86400000);
    const date = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
    const hh = Math.floor(rnd() * 24), mm = Math.floor(rnd() * 60), gender = rnd() < 0.5 ? "MALE" as const : "FEMALE" as const;
    return { date, time: i % 2 === 0 ? `${pad(hh)}:${pad(mm)}` : null, gender };
  });
}
export function myeongriOfPerson(p: Person): AnnualMyeongri {
  const r = calculateSaju({ birthDate: p.date, ...(p.time ? { birthTime: p.time } : {}), birthTimeUnknown: p.time === null, calendarType: "SOLAR", timezone: "Asia/Seoul", gender: p.gender } as never);
  const natal = { year: r.pillars.year, month: r.pillars.month, day: r.pillars.day, hour: p.time ? r.pillars.hour ?? null : null };
  return myeongriOfBirth(p, natal, YEAR, "fill-empty-rate", () => new Date(`${AS_OF}T00:00:00.000Z`));
}

type Row = { readonly time: boolean; readonly dayun: string; readonly old: FillPlan; readonly now: FillPlan };
const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(1)}%` : "—");
const bodyMain = (p: FillPlan, i: number) => { const r = p.rings[i]; return r.body === "over" ? "넘침" : r.kinds[0]; };

/** 시간 모름 · 절기가 바뀌는 날이면 엔진이 원국을 정하지 않는다(UncertainBirthTimeError — 만세력 정책) → 비율에서 빼고 수만 센다(지어내지 않음). */
export function measure(n: number, seed: number): { readonly rows: Row[]; readonly refused: readonly Person[] } {
  const rows: Row[] = [], refused: Person[] = [];
  for (const p of syntheticPeople(n, seed)) {
    let m: AnnualMyeongri;
    try { m = myeongriOfPerson(p); } catch (e) { if (e instanceof UncertainBirthTimeError) { refused.push(p); continue; } throw e; }
    rows.push({ time: p.time !== null, dayun: m.dayun.state, old: fillPlanOf(m.fill, FILL_KINDS_V22), now: fillPlanOf(m.fill, ALL_KINDS) });
  }
  return { rows, refused };
}

export function report(rows: readonly Row[], n: number, seed: number, refused: readonly Person[] = []): string {
  const L: string[] = [];
  const groups: readonly [string, readonly Row[]][] = [["전체", rows], ["시간 있음", rows.filter(r => r.time)], ["시간 모름", rows.filter(r => !r.time)]];
  L.push("# 2장 「올해 기운이 내 판에 하는 일」 빈 단계 비율 — 판 2.2 → 판 2.3(INT-3.1 · 호출 0 · 엔진만)", "",
    `- 표본: 합성 출생 ${n}명 · ${FROM_YEAR}~${TO_YEAR}년 날짜 고르게 · 짝수 번째 시간 있음(${rows.filter(r => r.time).length}) / 홀수 번째 시간 모름(${rows.filter(r => !r.time).length}) · 성별 반반 · 씨앗 ${seed} · 그해 ${YEAR}(丁未) · 계산 시각 ${AS_OF}`,
    "- 길: 엔진 calculateSaju 기둥 → `myeongriOfBirth`(엔진 calculateCustomerDayun · selectCustomerDayun · analyzeClimate · judgeElementBalance — 시안 책 값과 같은 함수) → `fillPlanOf`",
    "- 옛 규칙 = 판 2.2 줄 종류(채움 · 더함 · 빈칸 채움 · 넘침)만으로 고리를 묶은 것 · 판 2.3 = + 보탬(부족한 기운이 옴) · 흘림(많음이 낳는 기운이 옴 — 받는 기운이 많음이면 넘침)",
    "- 고리 = 같은 글자(출처 · 층)에 걸린 판정 묶음 · 본문 고리 = 좋은 고리 2(채움 · 빈칸 채움 · 흘림 · 보탬 · 더함 차례) + 넘침 1",
    `- 엔진이 원국을 정하지 않은 사람(시간 모름 · 절기 바뀌는 날 — UncertainBirthTimeError): ${refused.length}명 — 아래 비율에서 뺌${refused.length ? `(${refused.map(p => p.date).join(" · ")})` : ""}`, "");
  L.push("## 고리 0(빈 단계) 비율", "", "| 표본 | 사람 | 판 2.2 고리 0 | 판 2.3 고리 0 | 줄어든 몫 |", "| --- | --- | --- | --- | --- |");
  for (const [k, rs] of groups) {
    const a = rs.filter(r => r.old.quiet).length, b = rs.filter(r => r.now.quiet).length;
    L.push(`| ${k} | ${rs.length} | ${a} (${pct(a, rs.length)}) | ${b} (${pct(b, rs.length)}) | ${a - b} |`);
  }
  const goodless = (p: FillPlan) => !p.quiet && p.body.every(i => p.rings[i].body === "over");
  L.push("", "## 좋은 고리 없이 넘침만 남는 책", "", "| 표본 | 판 2.2 | 판 2.3 |", "| --- | --- | --- |");
  for (const [k, rs] of groups) L.push(`| ${k} | ${rs.filter(r => goodless(r.old)).length} (${pct(rs.filter(r => goodless(r.old)).length, rs.length)}) | ${rs.filter(r => goodless(r.now)).length} (${pct(rs.filter(r => goodless(r.now)).length, rs.length)}) |`);
  // 책마다 그 종류가 든 고리가 하나라도 있는가(판 2.3).
  L.push("", "## 고리 종류 분포 — 그 판정이 든 고리가 있는 책(판 2.3 · 한 책이 여러 종류)", "", "| 종류 | 전체 | 시간 있음 | 시간 모름 | 판 2.2(같은 종류) |", "| --- | --- | --- | --- | --- |");
  for (const k of ALL_KINDS) {
    const has = (p: FillPlan) => p.rings.some(r => r.kinds.includes(k));
    const c = groups.map(([, rs]) => rs.filter(r => has(r.now)).length);
    L.push(`| ${k} | ${c[0]} (${pct(c[0], rows.length)}) | ${c[1]} (${pct(c[1], groups[1][1].length)}) | ${c[2]} (${pct(c[2], groups[2][1].length)}) | ${(FILL_KINDS_V22 as readonly string[]).includes(k) ? `${rows.filter(r => has(r.old)).length} (${pct(rows.filter(r => has(r.old)).length, rows.length)})` : "—(새 판정)"} |`);
  }
  L.push("", "## 본문 고리의 으뜸 판정(판 2.3 — 본문 고리 하나마다 · 넘침만 고리는 「넘침」)", "", "| 으뜸 판정 | 본문 고리 수 | 몫 |", "| --- | --- | --- |");
  const mains = rows.flatMap(r => r.now.body.map(i => bodyMain(r.now, i))), mc = new Map<string, number>();
  for (const k of mains) mc.set(k, (mc.get(k) ?? 0) + 1);
  for (const k of ALL_KINDS) L.push(`| ${k} | ${mc.get(k) ?? 0} | ${pct(mc.get(k) ?? 0, mains.length)} |`);
  L.push("", "## 책마다 고리 수 · 본문 고리 수(판 2.3)", "", "| 수 | 고리(전체) 책 | 본문 고리 책 | 판 2.2 고리 책 |", "| --- | --- | --- | --- |");
  const max = Math.max(...rows.map(r => Math.max(r.now.rings.length, r.old.rings.length)));
  for (let i = 0; i <= max; i++) L.push(`| ${i} | ${rows.filter(r => r.now.rings.length === i).length} | ${rows.filter(r => r.now.body.length === i).length} | ${rows.filter(r => r.old.rings.length === i).length} |`);
  L.push("", "## 고리 출처(판 2.3 — 고리 하나마다)", "", "| 출처 | 고리 | 본문 고리 |", "| --- | --- | --- |");
  for (const s of ["세운", "대운", "전환 전 대운"] as const) L.push(`| ${s} | ${rows.reduce((n, r) => n + r.now.rings.filter(x => x.source === s).length, 0)} | ${rows.reduce((n, r) => n + r.now.body.filter(i => r.now.rings[i].source === s).length, 0)} |`);
  L.push("", "## 대운 상태(엔진 selectCustomerDayun)", "", "| 상태 | 시간 있음 | 시간 모름 |", "| --- | --- | --- |");
  for (const s of ["known", "transition", "uncertain"]) L.push(`| ${s} | ${groups[1][1].filter(r => r.dayun === s).length} | ${groups[2][1].filter(r => r.dayun === s).length} |`);
  L.push("");
  return L.join("\n");
}

function main() {
  const a = process.argv.slice(2), opt = (k: string) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : undefined; };
  const out = a[0];
  if (!out || out.startsWith("--")) throw new Error("출력 md 경로를 주세요");
  const n = Number(opt("--n") ?? "1000"), seed = Number(opt("--seed") ?? "20261211");
  const { rows, refused } = measure(n, seed);
  writeFileSync(out, report(rows, n, seed, refused));
  const j = opt("--json");
  if (j) writeFileSync(j, JSON.stringify({ n, seed, year: YEAR, refused: refused.length, old: rows.filter(r => r.old.quiet).length, now: rows.filter(r => r.now.quiet).length, rows: rows.map(r => ({ time: r.time, dayun: r.dayun, old: r.old.rings.map(x => x.kinds), now: r.now.rings.map(x => x.kinds), body: r.now.body })) }, null, 1) + "\n");
  console.log(`고리 0: 판 2.2 ${rows.filter(r => r.old.quiet).length}/${rows.length} → 판 2.3 ${rows.filter(r => r.now.quiet).length}/${rows.length} (엔진 원국 미정 ${refused.length}) → ${out}`);
}
if (process.argv[1]?.endsWith("fill-empty-rate.ts")) main();
