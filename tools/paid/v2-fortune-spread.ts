/**
 * MAT-2a 1 변별 검사 — 합성 출생 200명(고정 씨앗 · 1985~2005년 · 엔진 calculateSaju)으로 2027 신년운 운 계산(src/lib/paid/v2/fortune.ts)을 돌려 표를 낸다. 호출 0.
 *  - 영역별 「보통 이상」 · 「뚜렷」 · 「조용」인 달의 비율(13달, 사람마다 낸 비율의 평균 · 최소 · 최대). MAT-2a.1부터 영역 세기는 영역 기준선(areaLevelOf) — 모듈에 없으면(MAT-2a 판) levelOf.
 *  - 가장 좋은 달 · 쉬어 갈 달: MAT-2a.1부터 목록(비기면 모두, 최대 3) — 모듈이 한 달(string | null)을 내면 한 칸 목록으로 본다. 비긴 달 수(0 · 1 · 2 · 3 · 4+)를 함께 낸다.
 *  - 사람들의 1위 운(세운 들어오는 운 첫째) 분포
 *  - MAT-3: 영역마다 「가장 큰 점수인 달 수」(자르기 전 비김 — 0점뿐이면 0) 분포 0 · 1 · 2 · 3 · 4+ (돈 규칙 ⑫ 전 → 뒤 비교)
 *  - 목표(MAT-2a): 사랑·인연 「보통 이상」 달 평균 40% 이하 · 한 운이 1위인 사람 40% 이하. 못 미치면 억지로 맞추지 않고 원인과 함께 보고한다.
 * 실행: NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/v2-fortune-spread.ts <출력 폴더> [--module <운 계산 모듈 경로>] [--year 2027] [--n 200]
 *  --module은 비교용(예: R-1.3 판 사본)이다. 기본은 지금 fortune.ts.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { calculateSaju } from "@/lib/saju/calculateSaju";
import * as current from "@/lib/paid/v2/fortune";

const args = process.argv.slice(2);
const out = args[0];
if (!out) throw new Error("출력 폴더를 주세요");
const opt = (k: string, d: string) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const YEAR = Number(opt("--year", "2027")), N = Number(opt("--n", "200")), SEED = Number(opt("--seed", "20261208"));

/** mulberry32 — 고정 씨앗 의사 난수(사람 데이터 아님, 시험용 표본 만들기). */
function mulberry32(a: number) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

async function main() {
  const mod: typeof current = args.includes("--module") ? await import(resolve(opt("--module", ""))) : current;
  const { computeFortune, fortuneInputOf, levelOf, AREAS } = mod;
  const areaLevel = (id: (typeof AREAS)[number]["id"], n: number) => ((mod as Partial<typeof current>).areaLevelOf ?? ((_: unknown, x: number) => levelOf(x)))(id, n);
  const list = (x: unknown): string[] => (Array.isArray(x) ? x : typeof x === "string" ? [x] : []);
  const rnd = mulberry32(SEED), from = Date.UTC(1985, 0, 1), to = Date.UTC(2005, 11, 31);
  const pad = (n: number) => String(n).padStart(2, "0");
  const people: { id: number; birth: string; natal: string; top: string; topN: number; areas: Record<string, number>; strong: Record<string, number>; quiet: Record<string, number>; yearAreas: Record<string, number>; best: string[]; rest: string[]; areaBest: Record<string, string[]>; areaTie: Record<string, number> }[] = [];
  for (let i = 0; i < N; i++) {
    const d = new Date(from + Math.floor(rnd() * ((to - from) / 86400000 + 1)) * 86400000);
    const date = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`, time = `${pad(Math.floor(rnd() * 24))}:${pad(Math.floor(rnd() * 60))}`;
    const r = calculateSaju({ birthDate: date, birthTime: time, birthTimeUnknown: false, calendarType: "SOLAR", timezone: "Asia/Seoul", gender: rnd() < 0.5 ? "MALE" : "FEMALE" });
    const natal = { year: r.pillars.year, month: r.pillars.month, day: r.pillars.day, hour: r.pillars.hour ?? null };
    const f = computeFortune(fortuneInputOf(natal, YEAR));
    const areas: Record<string, number> = {}, strong: Record<string, number> = {}, quiet: Record<string, number> = {}, yearAreas: Record<string, number> = {}, areaBest: Record<string, string[]> = {}, areaTie: Record<string, number> = {};
    for (const a of AREAS) {
      areas[a.id] = f.months.filter(m => areaLevel(a.id, m.areas[a.id]) >= 2).length / f.months.length;
      strong[a.id] = f.months.filter(m => areaLevel(a.id, m.areas[a.id]) >= 3).length / f.months.length;
      quiet[a.id] = f.months.filter(m => areaLevel(a.id, m.areas[a.id]) === 0).length / f.months.length;
      yearAreas[a.id] = areaLevel(a.id, f.yearUnit.areas[a.id]);
      const ar = f.areas.find(x => x.id === a.id) as unknown as { bestMonth?: string | null; bestMonths?: string[] };
      areaBest[a.id] = list(ar.bestMonths ?? ar.bestMonth);
      const top = Math.max(...f.months.map(m => m.areas[a.id]));
      areaTie[a.id] = top > 0 ? f.months.filter(m => m.areas[a.id] === top).length : 0;
    }
    people.push({ id: i + 1, birth: `${date} ${time}`, natal: [natal.year, natal.month, natal.day, natal.hour].map(p => (p ? `${p.stem}${p.branch}` : "—")).join(" "),
      top: f.lucks[0]?.name ?? "(1위 운 없음)", topN: f.lucks[0]?.n ?? 0, areas, strong, quiet, yearAreas, best: list(f.best), rest: list(f.rest), areaBest, areaTie });
  }
  mkdirSync(out, { recursive: true });
  const csv = (rows: (string | number)[][]) => "﻿" + rows.map(r => r.map(v => { const s = String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(",")).join("\n") + "\n";
  const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const areaRows = AREAS.map(a => {
    const xs = people.map(p => p.areas[a.id]);
    const yl = [0, 1, 2, 3].map(l => people.filter(p => p.yearAreas[a.id] === l).length);
    return [a.name, avg(xs).toFixed(3), Math.min(...xs).toFixed(3), Math.max(...xs).toFixed(3), avg(people.map(p => p.strong[a.id])).toFixed(3), avg(people.map(p => p.quiet[a.id])).toFixed(3), ...yl];
  });
  writeFileSync(join(out, "spread-areas.csv"), csv([["영역", "보통 이상 달 비율 평균", "최소", "최대", "뚜렷 달 비율 평균", "조용 달 비율 평균", "세운 조용(0점)", "세운 은은", "세운 보통", "세운 뚜렷"], ...areaRows]));
  const tops = new Map<string, number>();
  for (const p of people) tops.set(p.top, (tops.get(p.top) ?? 0) + 1);
  const topRows = [...tops.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, v, (v / N).toFixed(3)]);
  writeFileSync(join(out, "spread-top-luck.csv"), csv([["1위 운", "사람", "비율"], ...topRows]));
  /** 달 키마다 그 달이 목록에 든 사람 수(비기면 한 사람이 여러 달에 든다). */
  const KEYS = Array.from({ length: 13 }, (_, i) => `m${i}`);
  const inList = (get: (p: (typeof people)[number]) => string[], k: string) => people.filter(p => get(p).includes(k)).length;
  const tieDist = (id: string) => [0, 1, 2, 3].map(n => people.filter(p => p.areaTie[id] === n).length).concat(people.filter(p => p.areaTie[id] > 3).length);
  const lenDist = (get: (p: (typeof people)[number]) => string[]) => [0, 1, 2, 3].map(n => people.filter(p => get(p).length === n).length).concat(people.filter(p => get(p).length > 3).length);
  writeFileSync(join(out, "spread-best-rest.csv"), csv([["달 키", "가장 좋은 달(사람)", "쉬어 갈 달(사람)", ...AREAS.map(a => `${a.name} ${a.best}(사람)`)], ...KEYS.map(k => [k, inList(p => p.best, k), inList(p => p.rest, k), ...AREAS.map(a => inList(p => p.areaBest[a.id], k))]),
    ["목록 길이 0 · 1 · 2 · 3 · 4+", lenDist(p => p.best).join(" · "), lenDist(p => p.rest).join(" · "), ...AREAS.map(a => lenDist(p => p.areaBest[a.id]).join(" · "))],
    ["가장 큰 점수인 달 수(자르기 전) 0 · 1 · 2 · 3 · 4+", "", "", ...AREAS.map(a => tieDist(a.id).join(" · "))]]));
  writeFileSync(join(out, "spread-people.csv"), csv([["#", "출생(양력 · KST)", "원국", "1위 운", "1위 점수", ...AREAS.map(a => `${a.name} 보통 이상 달 비율`), "가장 좋은 달", "쉬어 갈 달"], ...people.map(p => [p.id, p.birth, p.natal, p.top, p.topN, ...AREAS.map(a => p.areas[a.id].toFixed(3)), p.best.join(" · "), p.rest.join(" · ")])]));
  const love = Number(areaRows.find(r => r[0] === "사랑·인연")![1]), topShare = Number(topRows[0][2]);
  const summary = { year: YEAR, n: N, seed: SEED, loveAvg: love, loveOk: love <= 0.4, topLuck: topRows[0][0], topShare, topOk: topShare <= 0.4, areas: Object.fromEntries(areaRows.map(r => [r[0], { mid: Number(r[1]), strong: Number(r[4]), quiet: Number(r[5]) }])),
    areaTieRaw: Object.fromEntries(AREAS.map(a => [a.name, tieDist(a.id)])), bestLen: lenDist(p => p.best), restLen: lenDist(p => p.rest), bestEmptyMonths: KEYS.filter(k => inList(p => p.best, k) === 0), restEmptyMonths: KEYS.filter(k => inList(p => p.rest, k) === 0) };
  writeFileSync(join(out, "spread-summary.json"), JSON.stringify(summary, null, 1));
  console.log(JSON.stringify(summary));
}
main();
