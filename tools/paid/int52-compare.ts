/**
 * INT-5.2 — 세 트리 같은 잣대(호출 0 · 엔진만): INT-5(a9359719) · INT-5.1(697c4404) · INT-5.2(지금)에서 이 파일을 그대로 돌려 갈래마다 잰다.
 *  사람 · 렌즈 · 씨앗은 int5-audit와 같다(syntheticPeople · baseOf · syntheticLens · 같은 mulberry32 씨앗 식) — 세 트리 모두에 있는 함수만 쓴다.
 *  잰 것(갈래마다): 책 수 · 결합 쌍(권당) · 12장 쌍 · 12장 조심 재료 있는 책 · 9장 「기록 없음」 모습 재료 없음 · 고객 간 첫 문장 열쇠 같은 비율(int51-firstline과 같은 열쇠 —
 *  첫머리 틀 | 영역 | 틀이 쓰는 값 | 첫 운 쓰는 법 재료 id · 틀이 없는 트리(INT-5)는 area).
 * R-2.1: 「첫 문장 열쇠」(브리프 기준)는 R-2.1 준비에서 브리프 문장 틀을 뺀 뒤 뜻이 없어졌다(브리프가 첫 문장 꼴을 정하지 않음) → 참고(뜻 없음)로만 내고 비교에서 뺀다.
 *  실제 첫 문장은 작가 글로 잰다(R-2.1 [4]). --against <json>: 앞 결과와 갈래마다 맞댄다(책 수 · 결합 쌍 · 12장 쌍 · 12장 조심 · 9장 빈칸 · 조심 재료 id 분포 — 첫 문장 열쇠 빼고). 다르면 exit 1.
 * 실행: NODE_PATH=tools/llm/shim pnpm exec tsx --import ./tools/paid/server-only-stub.mjs tools/paid/int52-compare.ts --out <json> [--n 320] [--seed 20261212] [--against <앞 json>]
 */
import { readFileSync, writeFileSync } from "node:fs";
import { UncertainBirthTimeError } from "@/lib/saju/birthTimePrecision";
import { buildAnnualBrief, HOW_ROWS } from "@/lib/paid/v2/annualBrief";
import { howKnowledge, howPlanOf } from "@/lib/paid/v2/how";
import { TAROT_DRAW_VERSION, type TarotDraw } from "@/lib/paid/v2/tarot";
import { MBTI_TYPES } from "@/lib/paid/measure/snapshot";
import type { LensBranch } from "@/lib/paid/v2/lens";
import { baseOf, BRANCHES, branchKey, syntheticLens } from "./int5-audit";
import { syntheticPeople } from "./fill-empty-rate";

const YEAR = 2027, AS_OF = "2026-12-09";
const LENS_BRANCHES: readonly LensBranch[] = ["none", "self", "friends"];
function mulberry32(a: number) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : 0);

type Brief = ReturnType<typeof buildAnnualBrief>;
function keysOf(br: Brief): string[] {
  const forms = (br as unknown as { forms?: readonly { area: string; opening: string }[] }).forms;
  return br.calc.areas.map(a => {
    const u = br.slots.find(s => s.path === `use.areas.${a.id}`)?.units.find(x => x.kind === "쓰는 법" && !HOW_ROWS.has(x.row));
    const o = forms?.find(f => f.area === a.id)?.opening ?? "area";
    const v = o === "area" ? a.level : o === "luck" ? (a.lucks.join("·") || "바탕") : o === "month" ? a.bestMonths.join("·") : "";
    return `${o}|${a.id}|${v}|${u?.id ?? "-"}`;
  });
}
/** 다른 사람 칸과 열쇠가 같은 칸 비율(int51-firstline statsOf shared와 같은 셈). */
function sharedOf(perPerson: readonly (readonly string[])[]) {
  const who = new Map<string, Set<number>>();
  perPerson.forEach((ks, i) => { for (const k of ks) who.set(k, new Set([...(who.get(k) ?? []), i])); });
  let slots = 0, shared = 0;
  for (const ks of perPerson) for (const k of ks) { slots++; if ((who.get(k)?.size ?? 0) > 1) shared++; }
  return { slots, shared, pct: pct(shared, slots) };
}

export type CompareRow = { readonly key: string; readonly books: number; readonly pairsPerBook: number; readonly line: number; readonly lineMind: number; readonly noneNoLook: number; readonly firstShared: { slots: number; shared: number; pct: number }; readonly mindIds: Readonly<Record<string, number>> };

export function compare(n: number, seed: number): { rows: CompareRow[]; total: CompareRow; refused: number } {
  const K = howKnowledge();
  const acc = new Map<string, { books: number; pairs: number; line: number; lineMind: number; noneNoLook: number; keys: string[][]; mind: Map<string, number> }>();
  const get = (k: string) => { let r = acc.get(k); if (!r) acc.set(k, (r = { books: 0, pairs: 0, line: 0, lineMind: 0, noneNoLook: 0, keys: [], mind: new Map() })); return r; };
  let refused = 0;
  syntheticPeople(n, seed).forEach((p, i) => {
    let base: ReturnType<typeof baseOf>;
    try { base = baseOf(p, i); } catch (e) { if (e instanceof UncertainBirthTimeError) { refused++; return; } throw e; }
    const type = MBTI_TYPES[Math.floor(i / 2) % MBTI_TYPES.length];
    for (const lb of LENS_BRANCHES) for (const mb of [true, false]) {
      const b = { lens: lb, mbti: mb, time: p.time !== null };
      const lens = syntheticLens(lb, mb ? type : null, mulberry32(seed + i * 7919 + LENS_BRANCHES.indexOf(lb) * 131 + (mb ? 17 : 0)));
      const { fortune, ziwei, myeongri, parsed } = base, line = parsed.line;
      const tarot: TarotDraw = { version: TAROT_DRAW_VERSION, n: i % 22, reversed: i % 2 === 1, drawnAt: `${AS_OF}T00:00:00.000Z`, by: "int5-audit" };
      const br = buildAnnualBrief({ key: `annual:I${i + 1}:${YEAR}`, callName: `I${i + 1}`, fortune, situation: parsed.situation, measure: [], lens, tarot, line, ziwei, myeongri });
      const plan = howPlanOf({ lens, dayMaster: myeongri.dayMaster, ziwei, fortune, lineArea: line.crisis ? null : line.area }, K);
      const r = get(branchKey(b));
      r.books++; r.pairs += Object.keys(plan.pairs).length; r.line += plan.line ? 1 : 0;
      if (plan.line?.mind) { r.lineMind++; const g = plan.line.mind.id.replace(/^(mb|dm|zm)\.[^.]+\./, "$1.*."); r.mind.set(g, (r.mind.get(g) ?? 0) + 1); }
      r.noneNoLook += plan.traits.filter(t => t.branch === "none" && !t.look).length;
      r.keys.push(keysOf(br));
    }
  });
  const rowOf = (key: string, r: NonNullable<ReturnType<typeof acc.get>>): CompareRow => ({
    key, books: r.books, pairsPerBook: r.books ? Math.round((r.pairs / r.books) * 100) / 100 : 0, line: r.line, lineMind: r.lineMind, noneNoLook: r.noneNoLook,
    firstShared: sharedOf(r.keys), mindIds: Object.fromEntries([...r.mind.entries()].sort((a, b) => b[1] - a[1])),
  });
  const rows = BRANCHES.map(b => branchKey(b)).filter(k => acc.has(k)).map(k => rowOf(k, acc.get(k)!));
  const all = { books: 0, pairs: 0, line: 0, lineMind: 0, noneNoLook: 0, keys: [] as string[][], mind: new Map<string, number>() };
  for (const r of acc.values()) { all.books += r.books; all.pairs += r.pairs; all.line += r.line; all.lineMind += r.lineMind; all.noneNoLook += r.noneNoLook; for (const [k, v] of r.mind) all.mind.set(k, (all.mind.get(k) ?? 0) + v); }
  // 첫 문장 같은 비율은 갈래마다만 낸다(전체 칸에는 내지 않음 — 같은 사람의 여러 갈래 책이 서로 같은 열쇠로 잡히므로).
  return { rows, total: rowOf("전체", all), refused };
}

/** 참고(뜻 없음) 표시 — 비교(--against)에서 빼는 값. */
export const COMPARE_REFERENCE_ONLY = { firstShared: "참고(뜻 없음) — R-2.1 준비에서 브리프 문장 틀을 뺀 뒤 브리프가 첫 문장 꼴을 정하지 않는다. 실제 첫 문장은 작가 글로 잰다. 비교에서 뺀다." } as const;
/** 비교하는 값(첫 문장 열쇠 빼고). */
const COMPARED = ["books", "pairsPerBook", "line", "lineMind", "noneNoLook", "mindIds"] as const;
/** 앞 결과와 갈래마다 맞댄다(첫 문장 열쇠 빼고). 다른 것만 낸다. */
export function diffAgainst(prev: { rows: readonly CompareRow[]; total: CompareRow }, now: { rows: readonly CompareRow[]; total: CompareRow }): string[] {
  const out: string[] = [], byKey = (rs: readonly CompareRow[]) => new Map(rs.map(r => [r.key, r] as const));
  const P = byKey([...prev.rows, prev.total]), N = byKey([...now.rows, now.total]);
  for (const k of new Set([...P.keys(), ...N.keys()])) {
    const p = P.get(k), q = N.get(k);
    if (!p || !q) { out.push(`${k}: 갈래 ${p ? "없어짐" : "새로 생김"}`); continue; }
    for (const f of COMPARED) if (JSON.stringify(p[f]) !== JSON.stringify(q[f])) out.push(`${k}: ${f} ${JSON.stringify(p[f])} → ${JSON.stringify(q[f])}`);
  }
  return out;
}

function main() {
  const a = process.argv.slice(2), arg = (f: string) => (a.includes(f) ? a[a.indexOf(f) + 1] : null);
  const n = Number(arg("--n") ?? 320), seed = Number(arg("--seed") ?? 20261212), out = arg("--out"), against = arg("--against");
  const r = compare(n, seed);
  const s = JSON.stringify({ n, seed, referenceOnly: COMPARE_REFERENCE_ONLY, ...r }, null, 1) + "\n";
  if (out) writeFileSync(out, s);
  for (const x of r.rows) console.log(`${x.key} | 책 ${x.books} | 쌍/권 ${x.pairsPerBook} | 12장 ${x.line} | 12장 조심 ${x.lineMind} | 9장 모습 없음 ${x.noneNoLook} | 첫 문장 열쇠(참고 · 뜻 없음) ${x.firstShared.pct}%`);
  console.log(`전체 | 책 ${r.total.books} | 쌍/권 ${r.total.pairsPerBook} | 12장 ${r.total.line} | 12장 조심 ${r.total.lineMind} | 9장 모습 없음 ${r.total.noneNoLook} | 거절 ${r.refused}`);
  if (against) {
    const d = diffAgainst(JSON.parse(readFileSync(against, "utf8")) as { rows: CompareRow[]; total: CompareRow }, r);
    console.log(`맞댐(${against} — 첫 문장 열쇠 빼고 ${COMPARED.join(" · ")}): ${d.length ? `다름 ${d.length}` : "같음"}`);
    for (const x of d) console.log(`  ${x}`);
    if (d.length) process.exitCode = 1;
  }
}
if (process.argv[1]?.endsWith("int52-compare.ts")) main();
