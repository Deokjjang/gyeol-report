/**
 * INT-5.1 — 고객 간 같은 첫 문장 비율(10장 영역 칸 · 호출 0 · 엔진만). INT-5(a9359719)와 지금 코드에서 같은 파일을 그대로 돌려 전후를 잰다.
 *  사람마다 한 권(int5-audit 첫 줄과 같은 렌즈 — 기록 없음 · MBTI 있음) × 영역 6 칸. 칸 열쇠 = 첫머리 틀 | 영역 | 틀이 쓰는 값(영역 세기 · 운 이름 · 좋은 달) | 첫 운 쓰는 법 재료 id.
 *  브리프에 첫머리 틀(forms)이 없으면(INT-5 — 여섯 칸 모두 「○은 올해 ○한 영역이라,」) 틀은 area.
 *  shared = 다른 사람 칸과 열쇠가 같은 칸 비율 · sameGivenUnit = 같은 영역 · 같은 첫 재료를 쓴 두 사람 짝 가운데 첫 문장 열쇠까지 같은 짝 비율 · sameUnit = 다른 사람과 같은 영역 · 같은 첫 재료인 칸 비율(재료 돌림 몫).
 * 실행: NODE_PATH=tools/llm/shim pnpm exec tsx --import ./tools/paid/server-only-stub.mjs tools/paid/int51-firstline.ts [--n 320] [--seed 20261212] [--out <json>]
 */
import { writeFileSync } from "node:fs";
import { UncertainBirthTimeError } from "@/lib/saju/birthTimePrecision";
import { buildAnnualBrief, HOW_ROWS } from "@/lib/paid/v2/annualBrief";
import { TAROT_DRAW_VERSION, type TarotDraw } from "@/lib/paid/v2/tarot";
import { MBTI_TYPES } from "@/lib/paid/measure/snapshot";
import { baseOf, syntheticLens } from "./int5-audit";
import { syntheticPeople } from "./fill-empty-rate";

const YEAR = 2027, AS_OF = "2026-12-09";
function mulberry32(a: number) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 1000) / 10}%` : "—");

type Brief = ReturnType<typeof buildAnnualBrief>;
export function keysOf(br: Brief): string[] {
  const forms = (br as unknown as { forms?: readonly { area: string; opening: string }[] }).forms;
  return br.calc.areas.map(a => {
    const u = br.slots.find(s => s.path === `use.areas.${a.id}`)?.units.find(x => x.kind === "쓰는 법" && !HOW_ROWS.has(x.row));
    const o = forms?.find(f => f.area === a.id)?.opening ?? "area";
    const v = o === "area" ? a.level : o === "luck" ? (a.lucks.join("·") || "바탕") : o === "month" ? a.bestMonths.join("·") : "";
    return `${o}|${a.id}|${v}|${u?.id ?? "-"}`;
  });
}

export function statsOf(perPerson: readonly (readonly string[])[]) {
  const who = new Map<string, Set<number>>(), unitWho = new Map<string, Set<number>>();
  perPerson.forEach((ks, i) => { for (const k of ks) { who.set(k, new Set([...(who.get(k) ?? []), i])); const [, area, , unit] = k.split("|"); unitWho.set(`${area}|${unit}`, new Set([...(unitWho.get(`${area}|${unit}`) ?? []), i])); } });
  let slots = 0, shared = 0, sameUnit = 0;
  perPerson.forEach(ks => { for (const k of ks) { slots++; if ((who.get(k)?.size ?? 0) > 1) shared++; const [, area, , unit] = k.split("|"); if ((unitWho.get(`${area}|${unit}`)?.size ?? 0) > 1) sameUnit++; } });
  const byUnit = new Map<string, string[]>();
  perPerson.forEach(ks => { for (const k of ks) { const [, area, , unit] = k.split("|"); if (unit === "-") continue; byUnit.set(`${area}|${unit}`, [...(byUnit.get(`${area}|${unit}`) ?? []), k]); } });
  let pairs = 0, samePairs = 0;
  for (const ks of byUnit.values()) for (let a = 0; a < ks.length; a++) for (let b = a + 1; b < ks.length; b++) { pairs++; if (ks[a] === ks[b]) samePairs++; }
  // 책 안: 같은 첫머리 틀이 셋 이상인 책.
  const over = perPerson.filter(ks => { const n = new Map<string, number>(); for (const k of ks) { const o = k.split("|")[0]; n.set(o, (n.get(o) ?? 0) + 1); } return Math.max(0, ...n.values()) > 2; }).length;
  return { people: perPerson.length, slots, shared, sharedPct: pct(shared, slots), sameUnit, sameUnitPct: pct(sameUnit, slots), pairs, samePairs, sameGivenUnit: pct(samePairs, pairs), booksOpeningOver2: over, booksOpeningOver2Pct: pct(over, perPerson.length) };
}

function main() {
  const a = process.argv.slice(2), arg = (f: string) => (a.includes(f) ? a[a.indexOf(f) + 1] : null);
  const n = Number(arg("--n") ?? 320), seed = Number(arg("--seed") ?? 20261212);
  const per: string[][] = [];
  syntheticPeople(n, seed).forEach((p, i) => {
    let base: ReturnType<typeof baseOf>;
    try { base = baseOf(p, i); } catch (e) { if (e instanceof UncertainBirthTimeError) return; throw e; }
    const type = MBTI_TYPES[Math.floor(i / 2) % MBTI_TYPES.length];
    const lens = syntheticLens("none", type, mulberry32(seed + i * 7919 + 0 * 131 + 17));
    const tarot: TarotDraw = { version: TAROT_DRAW_VERSION, n: i % 22, reversed: i % 2 === 1, drawnAt: `${AS_OF}T00:00:00.000Z`, by: "int51-firstline" };
    const br = buildAnnualBrief({ key: `annual:I${i + 1}:${YEAR}`, callName: `I${i + 1}`, fortune: base.fortune, situation: base.parsed.situation, measure: [], lens, tarot, line: base.parsed.line, ziwei: base.ziwei, myeongri: base.myeongri });
    per.push(keysOf(br));
  });
  const st = statsOf(per);
  const out = arg("--out");
  if (out) writeFileSync(out, JSON.stringify({ n, seed, stats: st, keys: per }, null, 1) + "\n");
  console.log(`int51-firstline: 사람 ${st.people} · 칸 ${st.slots} · 같은 첫 문장 열쇠 ${st.sharedPct}(${st.shared}) · 같은 재료 칸 ${st.sameUnitPct}(${st.sameUnit}) · 같은 재료 짝 ${st.pairs} 가운데 첫 문장까지 같음 ${st.sameGivenUnit}(${st.samePairs}) · 같은 첫머리 셋 이상 책 ${st.booksOpeningOver2Pct}(${st.booksOpeningOver2})`);
}
if (process.argv[1]?.endsWith("int51-firstline.ts")) main();
