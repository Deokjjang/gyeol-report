/**
 * INT-4(INTERP-01 §10 조합 감사 — 이번은 명리 × 자미 몫) — 합성 1,000명에서 결합 판정(cross.ts) · 브리프 결합 칸을 잰다. 호출 0 · 엔진만.
 *  표본 = fill-empty-rate와 같은 합성 출생(1960~2005 · 짝수 번째 시간 있음 · 고정 씨앗) → 엔진 calculateSaju 기둥 · computeZiweiChart 명반(시간 있음만) ·
 *  myeongriOfBirth(시안 책 값과 같은 함수) → computeFortune · annualZiweiOf · annualCrossOf → buildAnnualBrief(상황 · 측정 · 카드 · 나의 한 줄은 고정 씨앗 — 결합 판정에는 닿지 않음).
 * 잰다: 결합 있는 책 비율(시간 있음) · 영역별 겹침 · 엇갈림 분포(한 영역 쏠림 40% 넘으면 표시) · 1장 한 줄이 있는 책 비율 · 충돌(같은 영역에 1장 · 3장 · 5장 · 7장이 반대 결론) 0 ·
 *  한 영역에 겹침 · 엇갈림 감이 함께인 영역(mixed) · 결합 칸 사전 모습(고름 · 빈칸 · 다 쓰임 — 남은 빈칸 · 모자란 칸을 많이 쓰이는 순으로) · 같은 길 고리(INT-3.1 후속).
 * INT-5: 운 × 성향 · MBTI 갈래는 이 도구에 lens를 더해 이어 쓴다(지금은 명리 × 자미만 — LENSES).
 * 실행: NODE_PATH=tools/llm/shim pnpm exec tsx --import ./tools/paid/server-only-stub.mjs tools/paid/combo-audit.ts <출력 md> [--n 1000] [--seed 20261211] [--json <출력 json>] [--places <사전 칸 빈도 json>]
 *       NODE_PATH=tools/llm/shim pnpm exec tsx --import ./tools/paid/server-only-stub.mjs tools/paid/combo-audit.ts books <출력 md>   (시안 세 권 결합 판정 표)
 */
import { readFileSync, writeFileSync } from "node:fs";
import { calculateSaju } from "@/lib/saju/calculateSaju";
import { UncertainBirthTimeError } from "@/lib/saju/birthTimePrecision";
import { computeZiweiChart } from "@/lib/ziwei/chart";
import { AREAS, computeFortune, fortuneInputOf, type AreaId } from "@/lib/paid/v2/fortune";
import { annualZiweiOf, PALACE_AREA, type AnnualZiwei } from "@/lib/paid/v2/ziwei";
import { annualCrossOf, CROSS_PHRASE, type AnnualCross, type CrossKind } from "@/lib/paid/v2/cross";
import { buildAnnualBrief, briefProblems, type AnnualBrief, type BriefJob, type BriefLove, type CrossLookFrom } from "@/lib/paid/v2/annualBrief";
import { parseAnnualInput } from "@/lib/paid/v2/annualInput";
import { GROUP_FACETS, type MeasureRow } from "@/lib/paid/v2/annualView";
import { TAROT_DRAW_VERSION, type TarotDraw } from "@/lib/paid/v2/tarot";
import type { AnnualMyeongri } from "@/lib/paid/v2/myeongri";
import { myeongriOfBirth } from "./v2-myeongri-fix";
import { syntheticPeople, type Person } from "./fill-empty-rate";
import { MAT31_BOOKS, readZiwei } from "./v2-brief";
import { natalOf, type AnnualBookLike } from "@/lib/paid/v2/annualView";
import { annualTexts, type AnnualSlots } from "@/lib/paid/v2/annualSlots";
import { isCrossPath } from "@/lib/paid/v2/cross";
import { LEVEL_KO } from "@/lib/paid/v2/fortune";
import { PALACE_NAMES, STAR_NAMES } from "@/lib/ziwei/ids";

const YEAR = 2027;
/** 계산 시각 · 명반 기준일 고정(결정론 — fill-empty-rate · v2-brief-spread와 같은 날). */
const AS_OF = "2026-12-09";
/** 감사 갈래(INT-5에서 성향 · MBTI를 더한다). */
export const LENSES = ["명리 × 자미"] as const;
/** 한 영역 쏠림 표시 기준(INT-4 지시 — 40% 넘으면). */
export const SKEW = 0.4;
const KINDS: readonly CrossKind[] = ["overlap", "bigMind", "quietEase"];
const KIND_KO: Readonly<Record<CrossKind, string>> = { overlap: "겹침", bigMind: "엇갈림(뚜렷 + 화기)", quietEase: "엇갈림(조용 · 은은 + 화록)" };

function mulberry32(a: number) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const JOBS: readonly BriefJob[] = ["employee", "job_seeker", "student", "business", "freelancer", "other"];
const LOVES: readonly BriefLove[] = ["single", "dating", "married"];
const RAW_JOB: Readonly<Record<BriefJob, string>> = { employee: "employee", job_seeker: "job_seeker", student: "student", business: "self_employed", freelancer: "freelancer", other: "other" };
const LINES: Readonly<Record<AreaId, readonly [string, string]>> = {
  work: ["올해 이직해도 될까요?", "자격증 공부를 끝내고 싶어요"], money: ["월급만으로 생활이 빠듯해요", "올해는 목돈을 모으고 싶어요"],
  love: ["소개팅이 잘 안 돼요", "좋은 인연을 만나고 싶어요"], people: ["직장 동료와 사이가 불편해요", "친구들과 더 가까워지고 싶어요"],
  condition: ["번아웃이 온 것 같아요", "운동을 꾸준히 하고 싶어요"], change: ["올해 이사를 가도 될까요?", "해외로 떠나 보고 싶어요"],
};
const FACETS = [...new Set(Object.values(GROUP_FACETS).flat())];

export type ComboRow = { readonly i: number; readonly time: boolean; readonly ziwei: AnnualZiwei; readonly myeongri: AnnualMyeongri; readonly cross: AnnualCross; readonly brief: AnnualBrief };

/** 표본 한 사람 → 책 값 · 결합 판정 · 브리프. 시간 모름 · 절기 바뀌는 날로 엔진이 원국을 정하지 않으면 null(지어내지 않음 — fill-empty-rate와 같은 길). */
function rowOf(p: Person, i: number, seed: number): ComboRow | null {
  let r: ReturnType<typeof calculateSaju>;
  try { r = calculateSaju({ birthDate: p.date, ...(p.time ? { birthTime: p.time } : {}), birthTimeUnknown: p.time === null, calendarType: "SOLAR", timezone: "Asia/Seoul", gender: p.gender } as never); }
  catch (e) { if (e instanceof UncertainBirthTimeError) return null; throw e; }
  const natal = { year: r.pillars.year, month: r.pillars.month, day: r.pillars.day, hour: p.time ? r.pillars.hour ?? null : null };
  const now = () => new Date(`${AS_OF}T00:00:00.000Z`);
  const myeongri = myeongriOfBirth(p, natal, YEAR, "combo-audit", now);
  const chart = p.time ? computeZiweiChart({ birthDate: p.date, birthTime: p.time, birthTimeUnknown: false, gender: p.gender }, AS_OF) : null;
  const ziwei = annualZiweiOf(chart, YEAR, "combo-audit", now);
  const fortune = computeFortune(fortuneInputOf(natal, YEAR));
  // 결합 판정에 닿지 않는 입력(상황 · 측정 · 카드 · 나의 한 줄)은 고정 씨앗으로 고르게.
  const rnd = mulberry32(seed + i * 7919);
  const job = JOBS[i % JOBS.length], love = LOVES[Math.floor(i / JOBS.length) % LOVES.length], area = AREAS[i % AREAS.length].id, kind = rnd() < 0.5 ? 0 : 1;
  const parsed = parseAnnualInput({ jobStatus: RAW_JOB[job], relationshipStatus: love, line: { kind: kind ? "소망" : "고민", text: LINES[area][kind] } });
  if (!parsed.ok) throw new Error(`합성 입력 오류 ${i}: ${parsed.errors.map(e => e.field).join(",")}`);
  const measure: MeasureRow[] = FACETS.map(facet => ({ facet, me: 5 + Math.floor(rnd() * 91), friend: null }));
  const tarot: TarotDraw = { version: TAROT_DRAW_VERSION, n: Math.floor(rnd() * 22), reversed: rnd() < 0.5, drawnAt: `${AS_OF}T00:00:00.000Z`, by: "combo-audit" };
  const brief = buildAnnualBrief({ key: `annual:C${i + 1}:${YEAR}`, callName: `C${i + 1}`, fortune, situation: parsed.input.situation, measure, tarot, line: parsed.input.line, ziwei, myeongri });
  return { i, time: p.time !== null, ziwei, myeongri, cross: annualCrossOf(fortune, ziwei), brief };
}

export function measureCombo(n: number, seed: number): { readonly rows: ComboRow[]; readonly refused: number } {
  const rows: ComboRow[] = [];
  let refused = 0;
  syntheticPeople(n, seed).forEach((p, i) => { const r = rowOf(p, i, seed); if (r) rows.push(r); else refused++; });
  return { rows, refused };
}

/** 충돌(같은 영역에 반대 결론) — 책 하나마다 까닭 목록(0이어야). 판정 · 브리프 · 3장 값이 서로 다른 길로 같은 영역을 말하는지 대조한다. */
export function conflictsOf(r: ComboRow): string[] {
  const out: string[] = [], c = r.cross, b = r.brief, cc = b.calc.cross;
  const areaName = (id: AreaId) => AREAS.find(a => a.id === id)!.name;
  // 시간 없음: 결합 · 결합 칸 0.
  if (!r.ziwei.hasChart && (c.areas.length || cc.pairs.length || b.slots.some(s => /^(glance|areas\.[a-z]+)\.cross$/.test(s.path)))) out.push("시간 없음 책에 결합");
  // 1장 ↔ 5장: 1장 「함께 가리키는 곳」 영역의 5장 관계가 겹침이 아니면 반대 결론.
  if (c.glance && c.areas.find(a => a.area === c.glance)?.relation !== "겹침") out.push(`1장 ${areaName(c.glance)} 겹침 ↔ 5장 엇갈림`);
  // 한 영역 = 한 결론(겹침 · 엇갈림이 함께 서지 않음).
  if (new Set(c.areas.map(a => a.area)).size !== c.areas.length) out.push("한 영역에 결합 둘");
  for (const a of c.areas) {
    // 5장 영역 세기(브리프 계산 값) ↔ 관계: 겹침 = 보통 · 뚜렷 · 뚜렷 + 화기 = 뚜렷 · 조용 · 은은 + 화록.
    const lv = b.calc.areas.find(x => x.id === a.area)!.level;
    const want = a.kind === "overlap" ? ["보통", "뚜렷"] : a.kind === "bigMind" ? ["뚜렷"] : ["조용", "은은"];
    if (!want.includes(lv)) out.push(`5장 ${a.name} 세기 ${lv} ↔ ${a.relation}`);
    // 3장 ↔ 5장: 결합을 만든 사화가 3장 줄에서 같은 영역에 앉아 있어야(다른 영역이라 말하면 반대 결론).
    for (const s of a.stars) {
      const z = b.calc.ziwei.rows.find(x => x.mutagen === s.mutagen);
      if (!z || z.areaName !== a.name || PALACE_AREA[s.palace] !== a.area) out.push(`3장 ${s.mutagenKo} ${z?.areaName ?? "영역 없음"} ↔ 5장 ${a.name}`);
    }
    // 화기를 겹침 근거로 쓰지 않는다(겹침 + 화기 = mixed — 화기는 gi, 5장이 함께 말함).
    if (a.kind === "overlap" && a.stars.some(s => s.mutagen === "gi")) out.push(`${a.name} 겹침 근거에 화기`);
    // INT-4.1: 겹침 + 화기(mixed) ↔ 그 영역 궁의 화기 · 5장 브리프 칸이 화기를 함께 말하라고 함.
    const giHere = r.ziwei.mutagens.some(m => m.mutagen === "gi" && m.palace && PALACE_AREA[m.palace] === a.area);
    if (a.kind === "overlap" && a.mixed !== giHere) out.push(`${a.name} mixed ${a.mixed} ↔ 영역 궁 화기 ${giHere}`);
    const pr = cc.pairs.find(p => p.area === a.area);
    if (a.mixed && pr && pr.gi.length !== a.gi.length) out.push(`브리프 ${a.name} 함께 말할 화기 ${pr?.gi.length ?? 0} ↔ 판정 ${a.gi.length}`);
  }
  // INT-4.1: 1장 한 줄은 mixed 영역이 아니다(겹침 + 화기는 1장 고르기에서 뺌).
  if (c.glance && c.areas.find(a => a.area === c.glance)?.mixed) out.push(`1장 ${areaName(c.glance)} = 겹침 + 화기(mixed)`);
  // 7장 ↔ 1장: 나의 한 줄 영역이 조용(「크게 움직이는 해는 아니에요」)인데 1장이 그 영역을 「함께 가리키는 곳」이라 하면 반대 결론.
  if (c.glance && b.calc.line.area === c.glance && b.calc.line.quiet) out.push(`7장 ${areaName(c.glance)} 조용 ↔ 1장 겹침`);
  // 브리프 결합 칸 검사(칸 = 판정 · 근거 둘 · 1장 계산 값만).
  for (const p of briefProblems(b).filter(x => x.kind === "결합 칸")) out.push(`브리프 ${p.path} ${p.detail}`);
  return out;
}

const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(1)}%` : "—");
const sum = (rs: readonly ComboRow[], f: (r: ComboRow) => number): number => rs.reduce((t, r) => t + f(r), 0);

export function reportCombo(rows: readonly ComboRow[], n: number, seed: number, refused: number): string {
  const L: string[] = [];
  const timed = rows.filter(r => r.time), untimed = rows.filter(r => !r.time);
  const withGlance = timed.filter(r => r.cross.glance);
  const pairs = timed.flatMap(r => r.cross.areas);
  L.push(`# 조합 감사 — ${LENSES.join(" · ")}(INT-4 · INTERP-01 §10 · 호출 0 · 엔진만)`, "",
    `- 표본: 합성 출생 ${n}명(fill-empty-rate와 같은 표본 · 1960~2005 · 짝수 번째 시간 있음 · 성별 반반 · 씨앗 ${seed}) · 그해 ${YEAR}(丁未) · 계산 시각 · 명반 기준일 ${AS_OF}`,
    "- 길: 엔진 calculateSaju 기둥 · computeZiweiChart 명반(시간 있음만 — 기본 시각 정책) → myeongriOfBirth · computeFortune · annualZiweiOf → `annualCrossOf`(cross.ts) → `buildAnnualBrief`",
    "- 상황 · 측정 면 · 운명 카드 · 나의 한 줄은 고정 씨앗(결합 판정에는 닿지 않음 — 브리프 앞 칸이 쓰는 사전 모습에만 닿는다)",
    `- 엔진이 원국을 정하지 않은 사람(시간 모름 · 절기 바뀌는 날): ${refused}명 — 뺌 · 남은 ${rows.length}명 = 시간 있음 ${timed.length} · 시간 모름 ${untimed.length}`, "");

  L.push("## 1. 결합이 있는 책 · 1장 한 줄이 있는 책", "", "| 표본 | 책 | 결합 있음(1영역 이상) | 1장 한 줄 있음 | 겹침 있음 | 엇갈림 있음 | 결합 영역 수 평균 |", "| --- | --- | --- | --- | --- | --- | --- |");
  for (const [k, rs] of [["시간 있음", timed], ["시간 모름", untimed]] as const) {
    const a = rs.filter(r => r.cross.areas.length).length, g = rs.filter(r => r.cross.glance).length;
    const o = rs.filter(r => r.cross.areas.some(x => x.relation === "겹침")).length, x = rs.filter(r => r.cross.areas.some(y => y.relation === "엇갈림")).length;
    L.push(`| ${k} | ${rs.length} | ${a} (${pct(a, rs.length)}) | ${g} (${pct(g, rs.length)}) | ${o} (${pct(o, rs.length)}) | ${x} (${pct(x, rs.length)}) | ${(sum(rs, r => r.cross.areas.length) / Math.max(1, rs.length)).toFixed(2)} |`);
  }
  L.push("", "| 결합 영역 수(시간 있음) | 책 |", "| --- | --- |");
  for (let k = 0; k <= Math.max(0, ...timed.map(r => r.cross.areas.length)); k++) L.push(`| ${k} | ${timed.filter(r => r.cross.areas.length === k).length} |`);

  L.push("", `## 2. 영역별 겹침 · 엇갈림 분포(시간 있음 · 결합 ${pairs.length}개 · 한 영역이 ${SKEW * 100}% 넘으면 ⚠)`, "",
    `| 영역 | 겹침 | 엇갈림(뚜렷 + 화기) | 엇갈림(조용 · 은은 + 화록) | 합 | 결합 중 몫 | 1장 한 줄 | 1장 중 몫 |`, "| --- | --- | --- | --- | --- | --- | --- | --- |");
  const skewed: string[] = [];
  for (const a of AREAS) {
    const ps = pairs.filter(p => p.area === a.id), k = (x: CrossKind) => ps.filter(p => p.kind === x).length, g = withGlance.filter(r => r.cross.glance === a.id).length;
    const s1 = ps.length / Math.max(1, pairs.length), s2 = g / Math.max(1, withGlance.length);
    if (s1 > SKEW) skewed.push(`결합 ${a.name} ${pct(ps.length, pairs.length)}`);
    if (s2 > SKEW) skewed.push(`1장 ${a.name} ${pct(g, withGlance.length)}`);
    L.push(`| ${a.name} | ${k("overlap")} | ${k("bigMind")} | ${k("quietEase")} | ${ps.length} | ${pct(ps.length, pairs.length)}${s1 > SKEW ? " ⚠" : ""} | ${g} | ${pct(g, withGlance.length)}${s2 > SKEW ? " ⚠" : ""} |`);
  }
  L.push(`| 합 | ${KINDS.map(x => pairs.filter(p => p.kind === x).length).join(" | ")} | ${pairs.length} | 100% | ${withGlance.length} | 100% |`, "");
  for (const x of KINDS) {
    const ps = pairs.filter(p => p.kind === x);
    for (const a of AREAS) { const m = ps.filter(p => p.area === a.id).length; if (ps.length >= 10 && m / ps.length > SKEW) skewed.push(`${KIND_KO[x]} 안에서 ${a.name} ${pct(m, ps.length)}`); }
  }
  L.push(`- 쏠림(${SKEW * 100}% 넘음): ${skewed.length ? skewed.map(s => `⚠ ${s}`).join(" · ") : "없음"}`);
  L.push("- 관계마다 사화(결합을 만든 첫 사화):", "");
  L.push("| 관계 | 화록 | 화권 | 화과 | 화기 |", "| --- | --- | --- | --- | --- |");
  for (const x of KINDS) { const ps = pairs.filter(p => p.kind === x); L.push(`| ${KIND_KO[x]} | ${(["rok", "gwon", "gwa", "gi"] as const).map(m => ps.filter(p => p.lead === m).length).join(" | ")} |`); }
  L.push("", "- 사람 영역(노복 · 형제 두 궁)에서 사화 둘을 한 영역으로 묶은 결합: " + pairs.filter(p => p.area === "people" && new Set(p.stars.map(s => s.palace)).size > 1).length + "개");

  L.push("", "## 3. 충돌(같은 영역에 1장 · 3장 · 5장 · 7장이 반대 결론) — 0이어야", "");
  const conf = rows.map(r => ({ r, c: conflictsOf(r) })).filter(x => x.c.length);
  L.push(`- 충돌 있는 책: ${conf.length} / ${rows.length}${conf.length ? "" : " ✓"}`);
  L.push("- 대조한 것: 1장 한 줄 영역의 5장 관계 = 겹침 · 한 영역 한 결론 · 5장 영역 세기(브리프 계산 값) ↔ 관계 · 결합을 만든 사화의 3장 영역 = 5장 영역 · 겹침 근거에 화기 없음 · 겹침 + 화기(mixed) = 영역 궁 화기 · 1장 한 줄 ≠ mixed(INT-4.1) · 7장 나의 한 줄 조용 영역 ≠ 1장 겹침 영역 · 브리프 결합 칸 검사 · 시간 없음 책 결합 0");
  for (const x of conf.slice(0, 20)) L.push(`  - C${x.r.i + 1}: ${x.c.join(" · ")}`);
  const mixed = pairs.filter(p => p.mixed), mixedGlance = withGlance.filter(r => r.cross.areas.find(a => a.area === r.cross.glance)!.mixed);
  const mixedOnly = rows.filter(r => r.ziwei.hasChart && !r.cross.glance && r.cross.areas.some(a => a.mixed));
  L.push("", `- 겹침 + 화기(mixed — INT-4.1: 1장 한 줄에서 뺌 · 5장은 겹침 그대로 화기도 함께): ${mixed.length}개(보통 ${mixed.filter(p => p.myeongri.level === 2).length} · 뚜렷 ${mixed.filter(p => p.myeongri.level === 3).length}) · 1장 한 줄 영역이 mixed ${mixedGlance.length}권${mixedGlance.length ? "" : " ✓"} · mixed 때문에 1장 한 줄이 없는 책 ${mixedOnly.filter(r => r.cross.areas.every(a => a.kind !== "overlap" || a.mixed)).length}권`);
  const gwanOthers = pairs.filter(p => p.others.length);
  L.push(`- 결합 영역 궁에 관계를 만들지 않은 사화가 함께(others — 결합 문장에 안 씀 · 3장 몫): ${gwanOthers.length}개 · 사화 ${(["rok", "gwon", "gwa", "gi"] as const).map(m => `${CROSS_KO[m]} ${gwanOthers.filter(p => p.others.some(o => o.mutagen === m)).length}`).join(" · ")}`);

  // 4. 결합 칸 사전 모습(브리프).
  const slots = timed.flatMap(r => r.brief.calc.cross.pairs.map(p => ({ r, p })));
  L.push("", `## 4. 결합 칸(5장) 사전 모습 — 결합 칸 ${slots.length}개(시간 있음)`, "", "| 쪽 | 고름 | 조용(닿은 신호 없음) | 빈칸(찾은 곳 모두 모습 0) | 다 쓰임(앞 칸에서 씀) |", "| --- | --- | --- | --- | --- |");
  for (const k of ["mr", "zw"] as const) { const w = (x: CrossLookFrom["why"]) => slots.filter(s => s.p.looks[k].why === x).length; L.push(`| ${k === "mr" ? "명리" : "자미"} | ${w("고름")} (${pct(w("고름"), slots.length)}) | ${w("조용")} (${pct(w("조용"), slots.length)}) | ${w("빈칸")} (${pct(w("빈칸"), slots.length)}) | ${w("다 쓰임")} (${pct(w("다 쓰임"), slots.length)}) |`); }
  const both = slots.filter(s => s.p.looks.mr.got && s.p.looks.zw.got).length, none = slots.filter(s => !s.p.looks.mr.got && !s.p.looks.zw.got).length;
  L.push("", `- 양쪽 모습 다 있음 ${both} (${pct(both, slots.length)}) · 한쪽만 ${slots.length - both - none} · 둘 다 없음(계산 값만) ${none} (${pct(none, slots.length)})`);
  // 찾은 곳 빈도: 빈칸(모습 0) · 모자란 칸(모습은 있으나 그때 남은 것 0) — 많이 쓰이는 순.
  for (const k of ["mr", "zw"] as const) {
    const all = placeTally(rows, k).map(x => [x.id, x] as const);
    const empties = all.filter(([, x]) => x.looks === 0), spent = all.filter(([, x]) => x.looks > 0 && x.spent > 0).sort((a, b) => b[1].spent - a[1].spent || a[0].localeCompare(b[0]));
    L.push("", `### ${k === "mr" ? "명리" : "자미"} — 남은 빈칸(모습 0) ${empties.length}곳 · 많이 찾는 순 위 20`, "", "| 사전 칸 | 찾은 결합 칸 수 | 꼴 |", "| --- | --- | --- |");
    for (const [id, x] of empties.slice(0, 20)) L.push(`| ${id} | ${x.asked} | ${gapShape(id)} |`);
    L.push("", `### ${k === "mr" ? "명리" : "자미"} — 모자란 칸(모습은 있으나 앞 칸에서 다 씀) · 다 쓰인 횟수 순 위 20`, "", "| 사전 칸 | 모습 수 | 다 쓰인 횟수 | 찾은 수 |", "| --- | --- | --- | --- |");
    for (const [id, x] of spent.slice(0, 20)) L.push(`| ${id} | ${x.looks} | ${x.spent} | ${x.asked} |`);
  }

  L.push("", "## 5. 같은 길 고리(INT-3.1 후속 — 첫 고리와 같은 판정 · 같은 기운 · 본문 자리 없이 한마디)", "", "| 표본 | 책 | 같은 길 있는 책 | 같은 길 고리 수 |", "| --- | --- | --- | --- |");
  for (const [k, rs] of [["시간 있음", timed], ["시간 모름", untimed], ["전체", rows]] as const) L.push(`| ${k} | ${rs.length} | ${rs.filter(r => r.myeongri.plan.echo.length).length} (${pct(rs.filter(r => r.myeongri.plan.echo.length).length, rs.length)}) | ${sum(rs, r => r.myeongri.plan.echo.length)} |`);
  L.push("", `- 관계 꼴: ${KINDS.map(x => `${KIND_KO[x]} = 「${CROSS_PHRASE[x]}」`).join(" · ")}`, "");
  return L.join("\n");
}
/**
 * 결합 칸이 찾은 사전 칸 빈도(시간 있음 · 많이 찾는 순): asked = 찾은 결합 칸 수 · empty = 모습 0 · spent = 모습은 있으나 그때 남은 것 0 · got = 거기서 고름.
 *  INT-4.1 명리 모습 보충 차례(사전 칸 사용 빈도 높은 순)가 이 표를 쓴다(--places).
 */
export function placeTally(rows: readonly ComboRow[], k: "mr" | "zw"): { readonly id: string; readonly asked: number; readonly empty: number; readonly spent: number; readonly got: number; readonly looks: number }[] {
  const tally = new Map<string, { id: string; asked: number; empty: number; spent: number; got: number; looks: number }>();
  for (const r of rows) if (r.time) for (const p of r.brief.calc.cross.pairs) for (const t of p.looks[k].tried) {
    const x = tally.get(t.id) ?? { id: t.id, asked: 0, empty: 0, spent: 0, got: 0, looks: t.looks };
    x.asked++; if (t.looks === 0) x.empty++; else if (t.left === 0) x.spent++;
    tally.set(t.id, x);
  }
  for (const r of rows) if (r.time) for (const p of r.brief.calc.cross.pairs) { const g = p.looks[k].got, t = g ? p.looks[k].tried.find(x => x.left > 0) : null; if (t) tally.get(t.id)!.got++; }
  return [...tally.values()].sort((a, b) => b.asked - a.asked || a.id.localeCompare(b.id));
}
const CROSS_KO = { rok: "화록", gwon: "화권", gwa: "화과", gi: "화기" } as const;
/** 빈칸의 꼴: 사전 꼴이라 비어 있는 곳(관계 항목 · 궁 항목)과 채울 수 있는 빈칸(별 × 궁 칸 · 항목 없음)을 나눠 적는다. */
const gapShape = (id: string): string =>
  id.startsWith("relation:") ? "관계 항목(모습은 자리 칸 — 관계 × 자리에 둠 · 사전 꼴)" : id.startsWith("palace:") ? "궁 항목(모습 열 없음 — 13궁 모두 · 사전 꼴)"
    : id.endsWith("(항목 없음)") ? "사전 항목 없음(식상생재 등 — 2장과 같음)" : id.startsWith("cell:") ? "별 × 궁 칸 모습 0(채울 수 있는 빈칸)" : "모습 0";

export function summaryOf(rows: readonly ComboRow[]): { readonly timed: number; readonly cross: number; readonly glance: number; readonly conflicts: number; readonly pairs: number } {
  const timed = rows.filter(r => r.time);
  return { timed: timed.length, cross: timed.filter(r => r.cross.areas.length).length, glance: timed.filter(r => r.cross.glance).length, conflicts: rows.filter(r => conflictsOf(r).length).length, pairs: timed.reduce((s, r) => s + r.cross.areas.length, 0) };
}

/**
 * 시안 세 권 결합 판정 표(보고용): 영역마다 명리 세기 · 점수 · 운 · 그 영역 궁의 올해 사화 · 판정 · 관계 꼴 · 1장 한 줄 · 시안 칸 글.
 *  값 = 책에 고정한 값(.cache — 자미 v2-ziwei-fix · 운 computeFortune) · 칸 = 시안 칸 파일.
 */
export function bookTables(): string {
  const L: string[] = ["# 결합 판정 표 — 시안 세 권(INT-4 · cross.ts · 호출 0)", "",
    "- 규칙: 겹침 = 명리 보통 · 뚜렷 + 그 영역 궁의 화록 · 화권 · 화과 · 엇갈림 = 뚜렷 + 화기 / 조용 · 은은 + 화록 · 그 밖 = 결합 없음 · 출생 시간 없음 = 결합 없음 · 1장 한 줄 = 가장 센 겹침(세기 → 화록 > 화권 > 화과)", ""];
  for (const p of ["P1", "P2", "P1t0"] as const) {
    const f = MAT31_BOOKS[p], book = JSON.parse(readFileSync(f.book, "utf8")) as AnnualBookLike, slots = JSON.parse(readFileSync(f.slots, "utf8")) as AnnualSlots;
    const F = computeFortune(fortuneInputOf(natalOf(book.draft.sheet), YEAR)), Z = readZiwei(f.ziwei), c = annualCrossOf(F, Z);
    L.push(`## ${p} ${book.draft.callName}${p === "P1t0" ? "(출생 시간 없음)" : ""} — 결합 ${c.areas.length} · 1장 한 줄 ${c.glance ? AREAS.find(a => a.id === c.glance)!.name : "없음"}`, "");
    L.push(`- 올해 사화(책 값): ${Z.mutagens.map(m => `${CROSS_KO[m.mutagen]} ${STAR_NAMES[m.star].ko}${m.palace ? ` · ${PALACE_NAMES[m.palace].ko}${PALACE_AREA[m.palace] ? `(${AREAS.find(a => a.id === PALACE_AREA[m.palace!])!.name})` : "(영역 없음)"}` : " · 궁 모름"}`).join(" / ")}`, "");
    L.push("| 영역 | 명리 세기(점수) | 그 영역 운 | 그 영역 궁의 올해 사화 | 판정 | 관계 꼴 | 1장 |", "| --- | --- | --- | --- | --- | --- | --- |");
    for (const a of AREAS) {
      const r = F.areas.find(x => x.id === a.id)!, j = c.areas.find(x => x.area === a.id);
      const here = Z.hasChart ? Z.mutagens.filter(m => m.palace && PALACE_AREA[m.palace] === a.id).map(m => `${CROSS_KO[m.mutagen]} ${STAR_NAMES[m.star].ko}(${PALACE_NAMES[m.palace!].ko})`) : [];
      L.push(`| ${a.name} | ${LEVEL_KO[r.level]}(${r.n}) | ${r.lucks.map(l => l.name).join(" · ") || "—"} | ${Z.hasChart ? here.join(" · ") || "—" : "궁 모름"} | ${j ? `**${j.relation}**${j.others.length ? ` (쓰지 않는 사화: ${j.others.map(o => `${o.mutagenKo} ${o.starKo}`).join(" · ")})` : ""}${j.mixed ? ` · mixed(함께 말할 화기: ${j.gi.map(o => `${o.mutagenKo} ${o.starKo}`).join(" · ")})` : ""}` : "없음"} | ${j ? `「${j.phrase}」` : "—"} | ${c.glance === a.id ? "✓" : ""} |`);
    }
    const texts = annualTexts(slots).filter(t => isCrossPath(t.path));
    L.push("", "- 시안 칸 글(source draft — 재료만으로):", ...(texts.length ? texts.map(t => `  - \`${t.path}\`: 「${t.text}」`) : ["  - 없음(결합 없음 — 칸을 그리지 않음)"]), "");
  }
  return L.join("\n");
}

function main() {
  const a = process.argv.slice(2), opt = (k: string) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : undefined; };
  if (a[0] === "books") { const o = a[1]; if (!o) throw new Error("출력 md 경로를 주세요"); writeFileSync(o, bookTables() + "\n"); console.log(`결합 판정 표 → ${o}`); return; }
  const out = a[0];
  if (!out || out.startsWith("--")) throw new Error("출력 md 경로를 주세요");
  const n = Number(opt("--n") ?? "1000"), seed = Number(opt("--seed") ?? "20261211");
  const { rows, refused } = measureCombo(n, seed);
  writeFileSync(out, reportCombo(rows, n, seed, refused));
  const s = summaryOf(rows), j = opt("--json");
  if (j) writeFileSync(j, JSON.stringify({ n, seed, year: YEAR, refused, ...s, rows: rows.map(r => ({ i: r.i, time: r.time, glance: r.cross.glance, areas: r.cross.areas.map(x => ({ area: x.area, kind: x.kind, level: x.myeongri.level, stars: x.stars.map(y => `${y.mutagen}:${y.star}@${y.palace}`), others: x.others.map(y => y.mutagen), mixed: x.mixed })), looks: r.brief.calc.cross.pairs.map(p => ({ area: p.area, mr: p.looks.mr.why, zw: p.looks.zw.why })), conflicts: conflictsOf(r) })) }, null, 1) + "\n");
  const pl = opt("--places");
  if (pl) writeFileSync(pl, JSON.stringify({ n, seed, year: YEAR, mr: placeTally(rows, "mr"), zw: placeTally(rows, "zw") }, null, 1) + "\n");
  console.log(`결합 있는 책 ${s.cross}/${s.timed}(시간 있음) · 1장 한 줄 ${s.glance}/${s.timed} · 결합 ${s.pairs}개 · 충돌 ${s.conflicts} · 원국 미정 ${refused} → ${out}`);
}
if (process.argv[1]?.endsWith("combo-audit.ts")) main();
