/**
 * paid v1 결과지 · 렌즈 표(코드가 그린다 — SPEC §4 「표」 칸). 작가는 표를 다시 말하지 않는다.
 * 원국(만세력) 표 아래 설명 줄은 time.chartLines만(S2 결정 1 — 이 자리뿐).
 * 대운: 운영 calculateCustomerDayun(기본 정책 · 서울 시각 입력)을 그대로 부르되, 해외 출생은 그 순간의 서울 시각을 넣는다(대운은 절대 순간만 쓴다 — 엔진 그대로).
 */
import { calculateCustomerDayun } from "@/lib/saju/customerDayun";
import { FIVE_CLASS_INFO, PALACE_NAMES, STAR_NAMES } from "@/lib/ziwei/ids";
import type { PersonMaterial } from "./assemble";
import type { PaidTime } from "./noonBasis";
import { FACET_IDS, FACET_TEXT, HIDDEN_FACETS, type FacetId } from "./measure/snapshot";
import { poleOf } from "./measure/read";
import { bookMbti, COMPUTED_MBTI_NOTE } from "./measure/mbti";

const EL: Readonly<Record<string, string>> = { WOOD: "목", FIRE: "화", EARTH: "토", METAL: "금", WATER: "수" };
const MUT: Readonly<Record<string, string>> = { rok: "화록", gwon: "화권", gwa: "화과", gi: "화기" };
const POS = ["year", "month", "day", "hour"] as const;
const POS_KO: Readonly<Record<string, string>> = { year: "연주", month: "월주", day: "일주", hour: "시주" };

/** 그 순간의 서울 법정 시각(대운 계산 입력용). */
function seoulCivil(utcMs: number): { date: string; time: string } {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
  const p = Object.fromEntries(f.formatToParts(new Date(utcMs)).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}
/** 대운 전환이 이 기간 안에 있으면 「지금 대운의 끝 + 다음 대운」을 같은 무게로 다룬다(S4-r4 답 K5). */
export const DAYUN_TRANSITION_DAYS = 365;
export type DayunCycleLite = { readonly ganji: string; readonly startYear: number; readonly endYear: number; readonly startKst: string | null; readonly startRange: { readonly earliestKst: string; readonly latestKst: string } | null };
/**
 * S5-E 답 N4: 대운 기간 표기 — 엔진 값(startYear · endYear · 전환 시각)은 그대로, 결과지 표 · 사실 줄의 기간만 실제 전환 연 · 월로 쓴다(「己未 2017.05~2027.05」).
 * 끝 = 다음 대운의 전환(마지막 대운은 전환 + 10년 — 엔진의 대운 간격). 시간 모름이면 전환이 범위라 달도 범위(「2023.03–07」).
 */
const shiftIso = (iso: string, years: number) => `${Number(iso.slice(0, 4)) + years}${iso.slice(4)}`;
const nextOrShifted = (cycles: readonly DayunCycleLite[], c: DayunCycleLite): DayunCycleLite =>
  cycles[cycles.indexOf(c) + 1] ?? { ...c, startKst: c.startKst ? shiftIso(c.startKst, 10) : null, startRange: c.startRange ? { earliestKst: shiftIso(c.startRange.earliestKst, 10), latestKst: shiftIso(c.startRange.latestKst, 10) } : null };
const ymOf = (iso: string) => ({ y: iso.slice(0, 4), m: iso.slice(5, 7) });
export function cycleStartYm(c: DayunCycleLite): string {
  if (c.startKst) { const a = ymOf(c.startKst); return `${a.y}.${a.m}`; }
  const a = ymOf(c.startRange!.earliestKst), b = ymOf(c.startRange!.latestKst);
  return a.y === b.y && a.m === b.m ? `${a.y}.${a.m}` : a.y === b.y ? `${a.y}.${a.m}–${b.m}` : `${a.y}.${a.m}–${b.y}.${b.m}`;
}
export const cycleSpan = (cycles: readonly DayunCycleLite[], c: DayunCycleLite): string => `${cycleStartYm(c)}~${cycleStartYm(nextOrShifted(cycles, c))}`;
/** 사실 줄(작가 입력)용 — 「2017년 5월~2027년 5월」, 시간 모름이면 「2023년 3~7월 사이 시작 · 2033년 3~7월 사이 끝」. */
export function cycleStartKo(c: DayunCycleLite): string {
  if (c.startKst) { const a = ymOf(c.startKst); return `${a.y}년 ${Number(a.m)}월`; }
  return ymRangeKo(c.startRange!);
}
/** P2-A 답 8 ②: 시간 모름 전환 범위는 연 · 달까지만(「2033년 3~7월 사이」). 작가 notes · 카드 근거 줄이 같은 함수를 쓴다. */
export function ymRangeKo(r: { readonly earliestKst: string; readonly latestKst: string }): string {
  const a = ymOf(r.earliestKst), b = ymOf(r.latestKst);
  return a.y === b.y && a.m === b.m ? `${a.y}년 ${Number(a.m)}월` : a.y === b.y ? `${a.y}년 ${Number(a.m)}~${Number(b.m)}월 사이` : `${a.y}년 ${Number(a.m)}월~${b.y}년 ${Number(b.m)}월 사이`;
}
/**
 * P2-A 답 8 ②: 시간 모름이면 결과지 표의 대운 기간은 연도만(「甲午 2003~2013」 — 「2003.03–07」은 고객이 읽기 어렵다). 바뀌는 달은 표 아래 한 줄(dayunMonthLine).
 * 연도는 전환 범위의 이른 끝 연도. 범위가 해를 넘으면(12~2월) 표 아래 줄이 「12월~다음 해 2월」로 알린다.
 */
export const cycleSpanYears = (cycles: readonly DayunCycleLite[], c: DayunCycleLite): string => `${(c.startKst ?? c.startRange!.earliestKst).slice(0, 4)}~${(() => { const n = nextOrShifted(cycles, c); return (n.startKst ?? n.startRange!.earliestKst).slice(0, 4); })()}`;
/** 결과지 표 대운 칸: 시간을 알면 연 · 월, 모르면 연도만. */
export const cycleSpanSheet = (cycles: readonly DayunCycleLite[], c: DayunCycleLite): string => (c.startKst ? cycleSpan(cycles, c) : cycleSpanYears(cycles, c));
/** 시간 모름 표 아래 한 줄(P2-A 답 8 ②) — 대운 전환 범위의 달(엔진 범위 그대로, 대운마다 같은 달 폭). 시간을 알면 없음. */
export function dayunMonthLine(cycles: readonly DayunCycleLite[]): string | null {
  const r = cycles.find(c => c.startRange)?.startRange; if (!r) return null;
  const a = ymOf(r.earliestKst), b = ymOf(r.latestKst);
  const months = a.y === b.y && a.m === b.m ? `${Number(a.m)}월` : a.y === b.y ? `${Number(a.m)}~${Number(b.m)}월 사이` : `${Number(a.m)}월~다음 해 ${Number(b.m)}월 사이`;
  return `태어난 시간을 몰라 대운이 바뀌는 달은 ${months}로만 알 수 있어요.`;
}
export function cycleSpanKo(cycles: readonly DayunCycleLite[], c: DayunCycleLite): string {
  const n = nextOrShifted(cycles, c);
  return c.startKst ? `${cycleStartKo(c)}~${cycleStartKo(n)}` : `${cycleStartKo(c)} 시작 · ${cycleStartKo(n)} 끝`;
}
/**
 * 대운 목록과 「지금 대운」(K5): 엔진(calculateCustomerDayun)의 전환 시각(startSolarKst, 시간 모름이면 범위)으로 고른다 — 해(연도)만 보지 않는다.
 * 기준 시각 asOf(KST 날짜 또는 시각)에 가장 최근 시작한 대운이 지금 대운. 범위 안이면 앞 대운을 지금으로 두고 전환은 범위로 적는다.
 * transition: 다음 대운 시작까지 DAYUN_TRANSITION_DAYS 안이면 그 시각(또는 범위). 계산은 엔진 그대로, 고르기만 한다.
 */
/**
 * 대운 엔진(calculateCustomerDayun — 서울 시각 입력)에 넣는 날짜 · 시각. 시간 모름 = 날짜만, 해외 = 그 순간의 서울 시각, 그 밖 = 출생지 시계 그대로.
 * ORD-1 5: 임의 기준(정오) 책은 정오 순간의 서울 시각으로 셈한다(엔진 그대로 — 그 값에 「가정」 표시는 결과지 줄 · 2장 · 13장이 단다). v2 명리 값 도구도 이 함수를 쓴다.
 */
export function dayunCivilOf(t: PaidTime): { readonly date: string; readonly time: string | null } {
  if (t.assumed) return seoulCivil(Date.parse(t.assumed.instantKst));
  return t.clock === null ? { date: t.solarDate, time: null } : t.input.place.kind === "abroad" ? seoulCivil(Date.parse(t.context.range.startKst)) : { date: t.clock.date, time: t.clock.time };
}
/** ORD-1 5: 임의 기준 책의 결과지 대운 줄 바로 아래 한 줄(「- 대운: 」 꼴이 아니라 대운 표 읽기에 걸리지 않는다). */
export const NOON_DAYUN_LINE = "- 대운은 출생 시간을 그날 정오로 가정해 셈한 값이에요.";
export function dayunOf(m: PersonMaterial, asOf: string | number) {
  const t = m.time;
  const civil = dayunCivilOf(t);
  const r = calculateCustomerDayun({ birthDate: civil.date, ...(civil.time ? { birthTime: civil.time } : {}), birthTimeUnknown: civil.time === null, gender: m.person.gender } as never);
  if (!r.ok) return { ok: false as const, error: r.error };
  const cycles: DayunCycleLite[] = r.value.cycles.map(c => ({ ganji: c.ganji, startYear: c.startYear, endYear: c.endYear, startKst: c.startSolarKst ?? null, startRange: c.startSolarKst ? null : { earliestKst: c.startSolarRange.earliestKst, latestKst: c.startSolarRange.latestKst } }));
  const at = typeof asOf === "number" ? Date.parse(`${asOf}-07-01T12:00:00+09:00`) : Date.parse(asOf.length <= 10 ? `${asOf}T12:00:00+09:00` : asOf);
  const startMs = (c: DayunCycleLite, edge: "early" | "late") => Date.parse(c.startKst ?? (edge === "early" ? c.startRange!.earliestKst : c.startRange!.latestKst));
  const current = [...cycles].reverse().find(c => startMs(c, "late") <= at) ?? null;
  const next = current ? cycles[cycles.indexOf(current) + 1] ?? null : cycles[0] ?? null;
  const transition = next && startMs(next, "early") - at <= DAYUN_TRANSITION_DAYS * 86_400_000
    ? { next, at: next.startKst, range: next.startRange, daysLeft: Math.max(0, Math.round((startMs(next, "early") - at) / 86_400_000)) } : null;
  return { ok: true as const, cycles, current, next, transition };
}

export function resultSheet(m: PersonMaterial, asOf: string | number = m.asOf) {
  const s = m.saju, md: string[] = [];
  const pillar = (k: (typeof POS)[number]) => s.pillars[k] ? `${s.pillars[k]!.stem}${s.pillars[k]!.branch}` : "—";
  const four = POS.map(pillar).join(" ");
  const ev = s.elements.visible as Record<string, number>;
  const elements = Object.keys(EL).map(e => `${EL[e]} ${ev[e] ?? 0}`).join(" · ");
  const life = m.ziwei?.palaces.find(p => p.id === "myeong");
  const lifeStars = life ? (life.majors.length ? life.majors.map(x => STAR_NAMES[x].ko).join(" · ") : `빈 칸(맞은편 ${PALACE_NAMES[life.borrowFrom!].ko}에서 빌림)`) : null;
  const self = m.measure ? FACET_IDS.filter(f => m.measure!.facets[f].self).map(f => ({ f, pct: m.measure!.facets[f].self!.pct })).sort((a, b) => Math.abs(b.pct - 50) - Math.abs(a.pct - 50)).slice(0, 3) : [];
  const dy = dayunOf(m, asOf);
  md.push("## 1. 요약 결과지 (코드 표)", "", "| 렌즈 | 핵심 |", "| --- | --- |");
  // P3-8 답 2장(덕짱 12-04): 측정 41~59는 「균형」(무료 21.13과 같은 말).
  if (self.length) md.push(`| 내가 본 나(측정) | ${self.map(x => `${FACET_TEXT[x.f].name} ${x.pct}%(${poleOf(x.pct) === "mid" ? "균형" : poleOf(x.pct) === "+" ? FACET_TEXT[x.f].high : FACET_TEXT[x.f].low})`).join(" · ")} |`);
  // P-4e 답 1장 2(P-4d): 측정이 없는 사람(궁합 상대)은 「남이 본 나」 줄을 쓰지 않는다. 책을 만든 때 기준 — 친구 0 「친구 답 없음」, 답 부족 「… 비교하지 않음」(「아직」을 쓰지 않는다).
  if (m.measure) md.push(`| 남이 본 나 | ${m.measure.people ? `친구 ${m.measure.people}명${Object.values(m.measure.facets).some(f => f.others) ? "" : " · 면마다 답이 5개가 안 돼 비교하지 않음"}` : "친구 답 없음"} |`);
  md.push(`| 명리 | 원국 ${four} · 오행 ${elements} |`);
  md.push(`| 자미두수 | ${m.ziwei && lifeStars ? `명궁(${m.ziwei.lifePalace.branch}) ${lifeStars} · ${FIVE_CLASS_INFO[m.ziwei.fiveClass.id].ko}` : "태어난 시간을 몰라 비움"} |`);
  // P2-A 답 4 · 5: 입력 MBTI(구매자 입력 → 측정 때 입력). 입력이 없으면 계산한 유형을 그렇다고 밝혀 적는다.
  const bm = bookMbti(m.person);
  md.push(`| MBTI | ${bm.type ? (bm.computed ? `입력 없음 · 내 답으로 계산한 유형 ${bm.type}` : bm.type) : "입력 없음"} |`, "");
  md.push("### 만세력 (명리)", "", `| | ${POS.map(p => POS_KO[p]).join(" | ")} |`, "| --- | --- | --- | --- | --- |",
    `| 천간 | ${POS.map(p => s.pillars[p]?.stem ?? "—").join(" | ")} |`, `| 지지 | ${POS.map(p => s.pillars[p]?.branch ?? "—").join(" | ")} |`,
    `| 천간 십성 | ${POS.map(p => (p === "day" ? "나(일간)" : (s.tenGods.stems as Record<string, string>)[p] ?? "—")).join(" | ")} |`, "",
    `- 오행(드러난 글자): ${elements}`, `- 신살: ${[...new Set(s.shinsal.map(x => `${x.labelKo}(${x.positions.map(p => POS_KO[p]).join("·")})`))].join(" · ") || "없음"}`,
    `- 대운: ${dy.ok ? dy.cycles.map(c => `${c.ganji} ${cycleSpanSheet(dy.cycles, c)}${dy.current === c ? "(지금)" : ""}`).join(" · ") : `계산 안 됨(${dy.error})`}`,
    ...(dy.ok && dy.transition ? [`- 대운 전환: ${dy.current?.ganji ?? "첫 대운 전"} → ${dy.transition.next.ganji}, ${dy.transition.at ? `${dy.transition.at.slice(0, 16).replace("T", " ")}(엔진 계산 시각)` : ymRangeKo(dy.transition.range!)}`] : []),
    ...(dy.ok && dayunMonthLine(dy.cycles) ? [`- ${dayunMonthLine(dy.cycles)}`] : []), ...(m.time.assumed ? [NOON_DAYUN_LINE] : []), "");
  for (const line of m.time.chartLines) md.push(`> ${line}`);
  if (m.time.chartLines.length) md.push("");
  if (m.ziwei) {
    md.push("### 명반 (자미두수)", "", "| 궁 | 지지 | 주성 | 생년 사화 |", "| --- | --- | --- | --- |");
    for (const p of m.ziwei.palaces) {
      const mut = m.ziwei.mutagens.filter(x => x.palace === p.id).map(x => `${MUT[x.mutagen]}(${STAR_NAMES[x.star].ko})`).join(" · ");
      md.push(`| ${PALACE_NAMES[p.id].ko}${p.isBody ? " · 신궁" : ""} | ${p.branch} | ${p.majors.map(x => STAR_NAMES[x].ko).join(" · ") || "—"} | ${mut || "—"} |`);
    }
    md.push("");
  }
  if (m.measure) {
    md.push("### 측정 20면 (내가 본 나 / 남이 본 나)", "", "| 면 | 0% 쪽 | 100% 쪽 | 나 | 남 |", "| --- | --- | --- | --- | --- |");
    for (const f of FACET_IDS) {
      const r = m.measure.facets[f];
      const o = HIDDEN_FACETS.includes(f) ? "(나만)" : r.others ? `${r.others.pct}%` : r.othersMissing === "few-answers" ? "답 부족" : r.othersMissing === "friends-split" ? "친구들 사이에서도 갈림" : "—";
      md.push(`| ${FACET_TEXT[f].name} | ${FACET_TEXT[f].low} | ${FACET_TEXT[f].high} | ${r.self ? `${r.self.pct}%` : "—"} | ${o} |`);
    }
    md.push("");
  }
  const mbti = bm.type;
  if (mbti && m.measure) {
    const AX: Record<string, [string, boolean]> = { E: ["soc", true], I: ["soc", false], N: ["imag", true], S: ["imag", false], F: ["emp", true], T: ["emp", false], J: ["plan", true], P: ["plan", false] };
    md.push(bm.computed ? "### MBTI (내 답으로 계산한 유형)" : "### MBTI와 측정 (글자 축)", "", "| 글자 | 면 | 나 | 남 |", "| --- | --- | --- | --- |");
    for (const l of mbti) { const [f0, high] = AX[l]; const f = f0 as FacetId; const r = m.measure.facets[f]; md.push(`| ${l} | ${FACET_TEXT[f].name}(${high ? "높은 쪽" : "낮은 쪽"}) | ${r.self ? `${r.self.pct}%` : "—"} | ${r.others ? `${r.others.pct}%` : "—"} |`); }
    if (bm.computed) md.push("", `> ${COMPUTED_MBTI_NOTE}`);
    md.push("");
  }
  return { markdown: md, dayun: dy, four, elements };
}
/**
 * P-4e(덕짱 12-07): 궁합 발행본의 결과지 줄 — 받는 사람(「나」) 표 뒤에 상대 표를 「## 2. 상대 결과지 (코드 표)」 머리 아래 붙인다(열람 「나」 · 「상대」 두 사람 표).
 * 결과지 줄은 작가 입력이 아니다(작가 입력 · 해시는 그대로). 상대 표는 상대 재료(m.partner)로 같은 resultSheet를 부른다 — 측정이 없는 상대는 측정 줄이 빠진다.
 */
export const PARTNER_SHEET_HEAD = "## 2. 상대 결과지 (코드 표)";
export function pairSheet(m: PersonMaterial): string[] {
  const mine = resultSheet(m).markdown;
  if (!m.partner) return mine;
  const theirs = resultSheet(m.partner, m.asOf).markdown;
  return [...mine, PARTNER_SHEET_HEAD, ...theirs.slice(1)];
}
