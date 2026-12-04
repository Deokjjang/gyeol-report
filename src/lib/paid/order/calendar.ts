/**
 * P-4c(P-4b 답 1장 3 · 4): paid 입력의 달력 — 화면 · 서버가 같은 셈 · 같은 말을 쓴다(화면 묶음에도 들어가는 가벼운 모듈).
 * - 입력 날짜는 고른 달력의 날짜 그대로 저장한다(음력이면 「1990-02-30」처럼 양력에 없는 날도 있다). 양력으로 바꾼 날은 검사 · 사전 확인에만 쓴다.
 * - 음력 → 양력은 KASI 한국 음력(korean-lunar-calendar — ziwei/lunar.ts koreanLunarToSolar와 같은 라이브러리 · 같은 셈, 시험이 맞댄다).
 *   그해 그 달에 없는 30일 · 그해에 없는 윤달은 null — 화면(paidPersonErrors)과 서버(normalizePaidV1Input)가 같은 말(PAID_LUNAR_INVALID_MESSAGE)로 막는다.
 * - v5 사전 확인(dayun-readiness · validate-input · 결제 준비 앞쪽 normalizeReportInputPayload)은 json.paid.calendars를 받아 양력으로 바꾼 날짜로 본다(solarPayloadOf).
 */
import KoreanLunarCalendar from "korean-lunar-calendar";

export const PAID_LUNAR_INVALID_MESSAGE = "없는 음력 날짜예요. 날짜와 윤달 여부를 확인해 주세요.";
export type CalendarClaim = { readonly calendar: "solar" } | { readonly calendar: "lunar"; readonly leapMonth: boolean };

const rec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
/** json.paid.calendars.A · B 한 칸 → 달력(모르는 꼴이면 null). */
export const calendarClaimFrom = (v: unknown): CalendarClaim | null => (!rec(v) ? null : v.calendar === "solar" ? { calendar: "solar" } : v.calendar === "lunar" ? { calendar: "lunar", leapMonth: v.leapMonth === true } : null);

/** 입력 날짜(YYYY-MM-DD) + 달력 → 양력 날짜. 양력은 그대로(날짜가 맞는지는 v5 검사가 본다), 음력은 KASI 셈 — 없는 날이면 null. */
export function solarDateOf(date: string, cal: CalendarClaim | null | undefined): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return null;
  if (!cal || cal.calendar === "solar") return date;
  const k = new KoreanLunarCalendar();
  if (!k.setLunarDate(Number(m[1]), Number(m[2]), Number(m[3]), cal.leapMonth)) return null;
  const s = k.getSolarCalendar();
  return `${s.year}-${String(s.month).padStart(2, "0")}-${String(s.day).padStart(2, "0")}`;
}

type Person = Record<string, unknown> & { birthDate?: unknown };
/**
 * v5 사전 확인용: 화면 입력 묶음(reportInputPayload — person 또는 personA · personB)의 생년월일을 json.paid.calendars로 양력으로 바꾼 사본.
 * calendars가 없거나 그 사람 칸이 없으면 그 사람은 그대로(양력). 음력 날짜가 없는 날이면 ok:false. 원본은 바꾸지 않는다(주문에는 입력 그대로 저장).
 * solarA: 결제하는 사람(A — 사람 책 본인 · 궁합 personA)의 양력 생년월일(만 19세 · 동의 기록 나이).
 */
export function solarPayloadOf(payload: unknown, paid: unknown): { readonly ok: true; readonly payload: unknown; readonly solarA: string | null } | { readonly ok: false } {
  if (!rec(payload)) return { ok: true, payload, solarA: null };
  const cals = rec(paid) && rec(paid.calendars) ? paid.calendars : null;
  const conv = (p: unknown, key: "A" | "B"): { ok: boolean; person: unknown } => {
    if (!rec(p) || typeof (p as Person).birthDate !== "string") return { ok: true, person: p };
    const cal = cals ? calendarClaimFrom(cals[key]) : null;
    if (!cal || cal.calendar === "solar") return { ok: true, person: p };
    const solar = solarDateOf(String(p.birthDate), cal);
    return solar ? { ok: true, person: { ...p, birthDate: solar } } : { ok: false, person: p };
  };
  if ("personA" in payload) {
    const a = conv(payload.personA, "A"), b = conv(payload.personB, "B");
    if (!a.ok || !b.ok) return { ok: false };
    return { ok: true, payload: { ...payload, personA: a.person, personB: b.person }, solarA: rec(a.person) && typeof a.person.birthDate === "string" ? a.person.birthDate : null };
  }
  const a = conv(payload.person, "A");
  if (!a.ok) return { ok: false };
  return { ok: true, payload: { ...payload, person: a.person }, solarA: rec(a.person) && typeof a.person.birthDate === "string" ? a.person.birthDate : null };
}
