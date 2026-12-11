/**
 * INT-2 1 — 신년운 시안 책의 자미 2027 값을 한 번 계산해 책 값으로 남긴다(호출 0 · 결정론 · 엔진 읽기만).
 *  1. 명반 출처 대조: 책의 결과지(draft.sheet 「명반」 표)와 엔진 재계산(assemblePerson과 같은 길 — paidBirthTimeOf → time.clock → computeZiweiChart(같은 기준일 · 정책))이 같은지.
 *     다르면 값을 쓰지 않고 멈춘다(종료 코드 2 · 다른 줄 목록).
 *  2. 같으면 엔진 annualFlow(chart, 해)로 사화 4(별 · 궁) · 유년 명궁 · 그해 대한 → .cache/paid/v2/<책>-ziwei.json(운명 카드 뽑기와 같은 자리).
 *     이미 파일이 있으면 다시 쓰지 않는다 — 재계산 값과 같은지만 본다(다르면 종료 코드 3).
 *  출생 시간 없음 책(명반 없음)은 사화 별 4개만(궁 값 없음).
 * 실행: NODE_PATH=tools/llm/shim pnpm exec tsx --import ./tools/paid/server-only-stub.mjs tools/paid/v2-ziwei-fix.ts [--check] [P1 P2 P1t]
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { computeZiweiChart } from "@/lib/ziwei/chart";
import { paidBirthTimeOf } from "@/lib/paid/noonBasis";
import type { ZiweiChart } from "@/lib/ziwei/types";
import { annualZiweiDiff, annualZiweiOf, isAnnualZiwei, sheetChartProblems, type AnnualZiwei } from "@/lib/paid/v2/ziwei";
import type { AnnualBookLike } from "@/lib/paid/v2/annualView";
import { ANNUAL_FIXTURES, personOf } from "./v2-annual-fixtures";

export const ZIWEI_FIX_BY = "tools/paid/v2-ziwei-fix.ts(엔진 annualFlow)";

/** 책 한 권의 명반(엔진 재계산 — assemblePerson과 같은 길). 시간 없음이면 null. */
export function engineChartOf(id: keyof typeof ANNUAL_FIXTURES): ZiweiChart | null {
  const f = ANNUAL_FIXTURES[id], book = JSON.parse(readFileSync(f.book, "utf8")) as AnnualBookLike, person = personOf(id);
  const asOf = book.evidencePacket.fixture?.asOf;
  if (!asOf) throw new Error(`기준일 없음: ${f.book}`);
  const time = paidBirthTimeOf(person); // ORD-1: 임의 기준(정오) 책은 clock = null → 명반 없음(발행과 같은 길)
  return time.clock ? computeZiweiChart({ birthDate: time.clock.date, birthTime: time.clock.time, birthTimeUnknown: false, gender: person.gender }, asOf, time.policy) : null;
}

export function fixAnnualZiwei(id: keyof typeof ANNUAL_FIXTURES, check: boolean): { readonly sheet: readonly string[]; readonly value: AnnualZiwei | null; readonly wrote: boolean; readonly diff: readonly string[] } {
  const f = ANNUAL_FIXTURES[id], book = JSON.parse(readFileSync(f.book, "utf8")) as AnnualBookLike;
  const year = Number(/:(\d{4})$/.exec(book.evidencePacket.fixture?.spec ?? "")?.[1]);
  const chart = engineChartOf(id), sheet = sheetChartProblems(book.draft.sheet, chart);
  if (sheet.length) return { sheet, value: null, wrote: false, diff: [] };
  const fresh = annualZiweiOf(chart, year, ZIWEI_FIX_BY);
  if (existsSync(f.ziwei)) {
    const stored = JSON.parse(readFileSync(f.ziwei, "utf8")) as unknown;
    if (!isAnnualZiwei(stored)) return { sheet, value: fresh, wrote: false, diff: ["저장된 파일 꼴이 아님"] };
    return { sheet, value: stored, wrote: false, diff: annualZiweiDiff(stored, fresh) };
  }
  if (!check) writeFileSync(f.ziwei, `${JSON.stringify(fresh, null, 1)}\n`);
  return { sheet, value: fresh, wrote: !check, diff: [] };
}

if (process.argv[1]?.endsWith("v2-ziwei-fix.ts")) {
  const args = process.argv.slice(2), check = args.includes("--check");
  const ids = (args.filter(a => !a.startsWith("--")) as (keyof typeof ANNUAL_FIXTURES)[]);
  let code = 0;
  for (const id of ids.length ? ids : (Object.keys(ANNUAL_FIXTURES) as (keyof typeof ANNUAL_FIXTURES)[])) {
    if (!existsSync(ANNUAL_FIXTURES[id].book)) { console.log(`${id}: 책 없음 ${ANNUAL_FIXTURES[id].book}`); code = Math.max(code, 1); continue; }
    const r = fixAnnualZiwei(id, check);
    if (r.sheet.length) { console.log(`${id}: 결과지 명반 ≠ 엔진 — 멈춤\n  ${r.sheet.join("\n  ")}`); code = 2; continue; }
    if (r.diff.length) { console.log(`${id}: 저장된 값 ≠ 재계산 — ${r.diff.join(" · ")}`); code = Math.max(code, 3); continue; }
    const v = r.value!;
    console.log(`${id}: 결과지 명반 = 엔진 · ${v.year} ${v.stem}${v.branch} · ${v.hasChart ? "명반 있음" : "명반 없음(시간 없음)"} · ${v.mutagens.map(m => `${m.mutagen}=${m.star}@${m.palace ?? "-"}`).join(" ")}${v.chart ? ` · 유년 명궁 ${v.chart.lifePalace}(${v.chart.lifeBranch}) · 대한 ${v.chart.decadal ? `${v.chart.decadal.palace} ${v.chart.decadal.startYear}~${v.chart.decadal.endYear}` : "없음"}` : ""} · ${r.wrote ? "썼음" : check ? "확인만" : "있던 값과 같음"} ${ANNUAL_FIXTURES[id].ziwei}`);
  }
  process.exit(code);
}
