/**
 * INT-3 1 · 2 — 신년운 시안 책의 명리 2027 값(지금 10년 대운 · 세운 × 대운 합 · 충 · 형 · 채움 판정)을 한 번 계산해 책 값으로 남긴다(호출 0 · 결정론 · 엔진 읽기만).
 *  1. 대운 출처 대조: 책의 결과지(draft.sheet 「- 대운:」 줄)와 엔진 재계산(결과지와 같은 길 — resolvePaidBirthTime → 서울 시각 입력 → calculateCustomerDayun → 결과지 표기 cycleSpanSheet)이 같은지.
 *     결과지를 만든 함수(sheet.ts dayunOf)의 대운 목록과도 같은지 본다(같은 길인지). 다르면 값을 쓰지 않고 멈춘다(종료 코드 2 · 다른 줄 목록).
 *  2. 같으면 엔진 selectCustomerDayun(그해)로 그해 대운을 고르고(그해 안 전환이면 전환 전 · 뒤 · 엔진이 못 정하면 uncertain), 원국(결과지 만세력 — 시간 모름이면 6자)으로
 *     조후 · 오행 판정 · 채움 판정 · 개수 규칙 대조 → .cache/paid/v2/<책>-myeongri.json(자미 값 · 운명 카드 뽑기와 같은 자리).
 *     이미 파일이 있으면 다시 쓰지 않는다 — 재계산 값과 같은지만 본다(다르면 종료 코드 3).
 *  3. INT-3.1(판 2 — 채움 판정 판 2.3 · 고리) · INT-4(판 3 — 같은 길 고리): --upgrade면 판 1 · 판 2 파일을 다시 고정한다(판 2 → 판 3은 채움 줄 · 고리 묶음이 같고 본문 자리만 바뀔 때만 — 판 2 파일은 <책>-myeongri.v2.json).
 *     판 1: 채움 밖 칸(해 · 원국 · 조후 · 오행 판정 · 대운 · 세운 × 대운 · 개수 규칙)이 재계산과 같고
 *     판 1 채움 줄 = 판 2 줄의 판 2.2 갈래일 때만(myeongriUpgradeDiff — 엔진 값은 그대로, 규칙만 넓힘). 판 1 파일은 <책>-myeongri.v1.json으로 남긴다(전후 대조). 다르면 쓰지 않고 종료 코드 3.
 * 실행: NODE_PATH=tools/llm/shim pnpm exec tsx --import ./tools/paid/server-only-stub.mjs tools/paid/v2-myeongri-fix.ts [--check | --upgrade] [P1 P2 P1t0]
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { calculateCustomerDayun, selectCustomerDayun } from "@/lib/saju/customerDayun";
import { resolvePaidBirthTime } from "@/lib/paid/time/resolve";
import { cycleSpanSheet, dayunOf, type DayunCycleLite } from "@/lib/paid/sheet";
import type { PersonMaterial } from "@/lib/paid/assemble";
import { natalOf, type AnnualBookLike } from "@/lib/paid/v2/annualView";
import { annualDayunOf, annualMyeongriDiff, annualMyeongriOf, isAnnualMyeongri, myeongriUpgradeDiff, sheetDayunRows, ANNUAL_MYEONGRI_V1, ANNUAL_MYEONGRI_V2, ELEMENT_KO, type AnnualMyeongri, type DayunPick } from "@/lib/paid/v2/myeongri";
import { ANNUAL_FIXTURES, personOf, type AnnualFixtureId } from "./v2-annual-fixtures";

export const MYEONGRI_FIX_BY = "tools/paid/v2-myeongri-fix.ts(엔진 calculateCustomerDayun · selectCustomerDayun · analyzeClimate · judgeElementBalance · detectRelations)";

/** 그 순간의 서울 법정 시각(sheet.ts seoulCivil과 같은 꼴 — 결과지 대운과 같은 입력). */
function seoulCivil(utcMs: number): { date: string; time: string } {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
  const p = Object.fromEntries(f.formatToParts(new Date(utcMs)).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

export type EngineDayun = { readonly cycles: readonly DayunCycleLite[] | null; readonly pick: DayunPick; readonly sheetPath: readonly string[] | null; readonly error: string | null };
/** 엔진 대운(결과지와 같은 길). cycles = 결과지 표기용 목록 · pick = 그해 선택 · sheetPath = sheet.ts dayunOf가 낸 목록(같은 길 확인). */
export function engineDayunOf(id: AnnualFixtureId, year: number): EngineDayun {
  const f = ANNUAL_FIXTURES[id], book = JSON.parse(readFileSync(f.book, "utf8")) as AnnualBookLike, person = personOf(id);
  const asOf = book.evidencePacket.fixture?.asOf;
  if (!asOf) throw new Error(`기준일 없음: ${f.book}`);
  const t = resolvePaidBirthTime(person.birth);
  const civil = t.clock === null ? { date: t.solarDate, time: null } : t.input.place.kind === "abroad" ? seoulCivil(Date.parse(t.context.range.startKst)) : { date: t.clock.date, time: t.clock.time };
  const r = calculateCustomerDayun({ birthDate: civil.date, ...(civil.time ? { birthTime: civil.time } : {}), birthTimeUnknown: civil.time === null, gender: person.gender } as never);
  const viaSheet = dayunOf({ time: t, person } as unknown as PersonMaterial, asOf);
  const sheetPath = viaSheet.ok ? viaSheet.cycles.map(c => `${c.ganji} ${cycleSpanSheet(viaSheet.cycles, c)}`) : null;
  if (!r.ok) return { cycles: null, pick: { ok: false, error: r.error }, sheetPath, error: r.error };
  const cycles: DayunCycleLite[] = r.value.cycles.map(c => ({ ganji: c.ganji, startYear: c.startYear, endYear: c.endYear, startKst: c.startSolarKst ?? null, startRange: c.startSolarKst ? null : { earliestKst: c.startSolarRange.earliestKst, latestKst: c.startSolarRange.latestKst } }));
  const sel = selectCustomerDayun(r.value, year);
  return { cycles, pick: sel.ok ? { ok: true, value: sel.value } : { ok: false, error: sel.error }, sheetPath, error: null };
}

/**
 * 합성 표본(브리프 퍼짐 · 돈 표지 도구)의 명리 값: 서울 시각 출생 그대로 엔진 calculateCustomerDayun → selectCustomerDayun(그해) → annualMyeongriOf(원국 = 그 사람 calculateSaju 기둥).
 *  시안 책 값(fixAnnualMyeongri)과 같은 함수 · 같은 대운표 표기(cycleSpanSheet). 계산 시각은 by · now로 고정(결정론).
 */
export function myeongriOfBirth(b: { readonly date: string; readonly time: string | null; readonly gender: "MALE" | "FEMALE" }, natal: Parameters<typeof annualMyeongriOf>[0], year: number, by: string, now: () => Date): AnnualMyeongri {
  const r = calculateCustomerDayun({ birthDate: b.date, ...(b.time ? { birthTime: b.time } : {}), birthTimeUnknown: b.time === null, gender: b.gender } as never);
  if (!r.ok) return annualMyeongriOf(natal, year, annualDayunOf(natal.day.stem, { ok: false, error: r.error }, []), by, now);
  const cycles: DayunCycleLite[] = r.value.cycles.map(c => ({ ganji: c.ganji, startYear: c.startYear, endYear: c.endYear, startKst: c.startSolarKst ?? null, startRange: c.startSolarKst ? null : { earliestKst: c.startSolarRange.earliestKst, latestKst: c.startSolarRange.latestKst } }));
  const sel = selectCustomerDayun(r.value, year);
  return annualMyeongriOf(natal, year, annualDayunOf(natal.day.stem, sel.ok ? { ok: true, value: sel.value } : { ok: false, error: sel.error }, cycles.map(c => ({ ganji: c.ganji, span: cycleSpanSheet(cycles, c) }))), by, now);
}

/** 결과지 대운 줄 ↔ 엔진(다른 줄 목록 — 빈 목록 = 같음). */
export function sheetDayunProblems(sheet: readonly string[], e: EngineDayun): string[] {
  const rows = sheetDayunRows(sheet), out: string[] = [];
  const engine = e.cycles ? e.cycles.map(c => `${c.ganji} ${cycleSpanSheet(e.cycles!, c)}`) : null;
  if (!rows && !engine) return [];
  if (!rows) return [`결과지에 대운 줄 없음 · 엔진 ${engine!.length}개`];
  if (!engine) return [`엔진 대운 계산 안 됨(${e.error}) · 결과지 ${rows.length}개`];
  const sheetRows = rows.map(r => `${r.ganji} ${r.span}`);
  if (sheetRows.length !== engine.length) out.push(`대운 수 결과지 ${sheetRows.length} ≠ 엔진 ${engine.length}`);
  sheetRows.forEach((s, i) => { if (s !== engine[i]) out.push(`${i + 1}번째: 결과지 「${s}」 ≠ 엔진 「${engine[i] ?? "없음"}」`); });
  if (e.sheetPath && e.sheetPath.join(" · ") !== engine.join(" · ")) out.push(`결과지 함수(dayunOf) 목록 ≠ 엔진 재계산 — 같은 길이 아님`);
  return out;
}

/** 판 1 파일을 남기는 자리(전후 대조 · fill.md 「이전」). */
export const v1PathOf = (p: string): string => p.replace(/\.json$/, ".v1.json");
/** 판 2 파일을 남기는 자리(INT-4 — 같은 길 전후 대조). */
export const v2PathOf = (p: string): string => p.replace(/\.json$/, ".v2.json");
export function fixAnnualMyeongri(id: AnnualFixtureId, check: boolean, upgrade = false): { readonly sheet: readonly string[]; readonly value: AnnualMyeongri | null; readonly wrote: boolean; readonly diff: readonly string[]; readonly upgraded?: string } {
  const f = ANNUAL_FIXTURES[id], book = JSON.parse(readFileSync(f.book, "utf8")) as AnnualBookLike;
  const year = Number(/:(\d{4})$/.exec(book.evidencePacket.fixture?.spec ?? "")?.[1]);
  const e = engineDayunOf(id, year), sheet = sheetDayunProblems(book.draft.sheet, e);
  if (sheet.length) return { sheet, value: null, wrote: false, diff: [] };
  const natal = natalOf(book.draft.sheet);
  const table = (e.cycles ?? []).map(c => ({ ganji: c.ganji, span: cycleSpanSheet(e.cycles!, c) }));
  const fresh = annualMyeongriOf(natal, year, annualDayunOf(natal.day.stem, e.pick, table), MYEONGRI_FIX_BY);
  if (existsSync(f.myeongri)) {
    const stored = JSON.parse(readFileSync(f.myeongri, "utf8")) as unknown;
    const ver = (stored as { version?: string } | null)?.version;
    if (ver === ANNUAL_MYEONGRI_V1 || ver === ANNUAL_MYEONGRI_V2) {
      const from = ver === ANNUAL_MYEONGRI_V1 ? "판 1(INT-3)" : "판 2(INT-3.1)";
      if (!upgrade) return { sheet, value: fresh, wrote: false, diff: [`저장된 파일이 ${from} — --upgrade로 다시 고정`] };
      const d = myeongriUpgradeDiff(stored, fresh);
      if (d.length) return { sheet, value: fresh, wrote: false, diff: d.map(x => `${from} → 판 3 다시 고정 안 됨: ${x}`) };
      const keep = ver === ANNUAL_MYEONGRI_V1 ? v1PathOf(f.myeongri) : v2PathOf(f.myeongri);
      // 옛 판 파일은 남긴다(전후 대조). 판 1 파일이 이미 있으면(INT-3.1에서 남긴 것) 덮지 않는다.
      if (!check) { if (!existsSync(keep)) writeFileSync(keep, readFileSync(f.myeongri, "utf8")); writeFileSync(f.myeongri, `${JSON.stringify(fresh, null, 1)}\n`); }
      return { sheet, value: fresh, wrote: !check, diff: [], upgraded: ver };
    }
    if (!isAnnualMyeongri(stored)) return { sheet, value: fresh, wrote: false, diff: ["저장된 파일 꼴이 아님"] };
    return { sheet, value: stored, wrote: false, diff: annualMyeongriDiff(stored, fresh) };
  }
  if (!check) writeFileSync(f.myeongri, `${JSON.stringify(fresh, null, 1)}\n`);
  return { sheet, value: fresh, wrote: !check, diff: [] };
}

export function myeongriSummary(id: AnnualFixtureId, v: AnnualMyeongri): string {
  const d = v.dayun, c = d.cycle;
  const dy = d.state === "uncertain" ? `대운 하나로 안 정해짐(${d.error})` : `${d.state === "transition" ? `전환(${d.before?.ganji ?? "첫 대운 전"} → ` : ""}${c!.ganji} ${c!.startYear}~${c!.endYear}${d.state === "transition" ? `, ${d.at ?? `${d.range!.earliestKst.slice(0, 10)}~${d.range!.latestKst.slice(0, 10)}`})` : ""} · ${c!.stemGod}/${c!.branchGod}`;
  const fill = v.fill.map(x => `${x.kind} ${ELEMENT_KO[x.element]}${x.flow ? `(${ELEMENT_KO[x.flow.from]}→)` : ""}(${x.by} ${x.char})`).join(" · ") || "없음";
  const rings = v.plan.rings.map(r => `${r.source} ${r.char}[${r.kinds.join("·")}]${r.body === "echo" ? "(같은 길 — 한마디)" : r.body ? `(본문 ${r.body})` : ""}`).join(" · ") || "없음(판의 결이 크게 바뀌지 않는 해)";
  return `${id}: 결과지 대운 = 엔진 · ${v.year} ${v.yearPillar.stem}${v.yearPillar.branch} · 원국 ${v.hasHour ? "8자" : "6자(시간 모름)"} · 대운 ${dy} · 세운×대운 ${v.yearDayun.map(t => t.name).join(" · ") || "없음"} · 조후 ${v.climate.featureKey} ${v.climate.level} · 채움 판정 ${fill} · 고리 ${rings} · 개수 규칙과 다름 ${v.countRule.diffs.length}`;
}

if (process.argv[1]?.endsWith("v2-myeongri-fix.ts")) {
  const args = process.argv.slice(2), check = args.includes("--check"), upgrade = args.includes("--upgrade");
  const ids = args.filter(a => !a.startsWith("--")) as AnnualFixtureId[];
  let code = 0;
  for (const id of ids.length ? ids : (Object.keys(ANNUAL_FIXTURES) as AnnualFixtureId[])) {
    if (!existsSync(ANNUAL_FIXTURES[id].book)) { console.log(`${id}: 책 없음 ${ANNUAL_FIXTURES[id].book}`); code = Math.max(code, 1); continue; }
    const r = fixAnnualMyeongri(id, check, upgrade);
    if (r.sheet.length) { console.log(`${id}: 결과지 대운 ≠ 엔진 — 멈춤\n  ${r.sheet.join("\n  ")}`); code = 2; continue; }
    if (r.diff.length) { console.log(`${id}: 저장된 값 ≠ 재계산 — ${r.diff.join(" · ")}`); code = Math.max(code, 3); continue; }
    console.log(`${myeongriSummary(id, r.value!)} · ${r.upgraded ? (r.wrote ? `${r.upgraded === ANNUAL_MYEONGRI_V1 ? "판 1" : "판 2"} → 판 3 다시 고정(옛 판은 ${(r.upgraded === ANNUAL_MYEONGRI_V1 ? v1PathOf : v2PathOf)(ANNUAL_FIXTURES[id].myeongri)})` : "옛 판 → 판 3 다시 고정 가능(확인만)") : r.wrote ? "썼음" : check ? "확인만" : "있던 값과 같음"} ${ANNUAL_FIXTURES[id].myeongri}`);
    for (const x of r.value!.countRule.diffs) console.log(`    개수 규칙 ↔ 엔진: ${x}`);
  }
  process.exit(code);
}
