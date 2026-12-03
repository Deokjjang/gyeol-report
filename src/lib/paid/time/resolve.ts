/**
 * paid v1 출생 시각 → 사주 시간 문맥(새 파이프라인 전용). 운영 calculateSaju와 같은 하위 함수를 쓰되 정책만 바꾼다.
 * - 음력 입력: KASI 한국 음력 → 양력(S1 결정 5). 명리 엔진의 중국 농력 변환(lunarToSolarDate)은 쓰지 않는다.
 * - 정확한 시각만 「보는 방식」 네 가지를 같이 계산한다: 시계 그대로 · 기존 책(127.5°) · 출생지 경도 · 출생지 경도 + 균시차.
 *   네 방식 사이에서 일주 · 시주가 갈리면 결과지 안내 한 줄(timeVaries)을 붙인다(SPEC §3 — 시진 경계 안내와 한 줄로 합침).
 * - 시각 모름: 시주 없음, 일주는 입력한 날짜(운영과 같음), 자미 렌즈 뺌(S1 결정 2).
 * - 대략 시각(P3 답 2 · 1장 3, 2026-12-03): 시진 12칸 중 하나를 고른다. 계산은 그 시진 가운데 태양시를 출생지 시계 시각으로 옮겨
 *   정확한 시각과 같은 엔진에 넣는다(엔진은 그대로, 입력만 바꾼다). 자미 명궁도 같은 값. 결과지에 시진으로만 안다는 줄(LINE_APPROX_SLOT)을 붙인다.
 */
import { resolveBirthTimeCalculation } from "@/lib/saju/birthTimePrecision";
import { BIRTH_TIME_SLOT_DEFINITIONS, type ApproximateBirthTimeSlot, type BirthTimeCalculationContext } from "@/lib/saju/birthTimePrecisionTypes";
import type { SajuTimePolicy } from "@/lib/saju/calcPolicy";
import { getDayHourPillarsFromSolarTime } from "@/lib/saju/pillars";
import { civilWallClockMs, solarWallClockMs, utcFromSolarWallClockMs, utcOffsetMinutesAt } from "@/lib/saju/solarTime";
import type { Pillar } from "@/lib/saju/types";
import { koreanLunarToSolar } from "@/lib/ziwei/lunar";
import { EXISTING_BOOK_POLICY, PAID_MAX_YEAR, PAID_MIN_YEAR, PaidBirthYearError, paidPolicy, type BirthPlace } from "./policy";

export type PaidBirthInput = {
  /** 입력한 날짜(양력이면 양력, 음력이면 음력 YYYY-MM-DD). */
  readonly date: string;
  readonly calendar: "solar" | "lunar";
  readonly leapMonth?: boolean;
  /** HH:mm(출생지 법정 시각) 또는 null(모름 · 대략). */
  readonly time: string | null;
  /** 대략 시각: time이 null이고 시진을 골랐을 때(P3 답 2 · 1장 3). */
  readonly slot?: ApproximateBirthTimeSlot;
  readonly place: BirthPlace;
};

export type MethodId = "clock" | "existing" | "place" | "placeEot";
export const METHOD_LABEL: Readonly<Record<MethodId, string>> = {
  clock: "시계 그대로", existing: "기존 책(127.5°)", place: "출생지 경도", placeEot: "출생지 경도 + 균시차",
};
export type MethodReading = { readonly day: string; readonly hour: string; readonly solarDate: string; readonly solarTime: string };

export type PaidBirthTime = {
  readonly input: PaidBirthInput;
  /** 양력 날짜(음력 입력이면 KASI 변환 결과). */
  readonly solarDate: string;
  readonly precision: "exact" | "approximate" | "unknown";
  /** 엔진에 넣은 출생지 시계 날짜 · 시각. 정확 = 입력 그대로(날짜 = solarDate), 대략 = 시진 가운데 태양시를 시계로 옮긴 값(子시는 전날일 수 있다), 모름 = null. */
  readonly clock: { readonly date: string; readonly time: string } | null;
  /** 대략일 때만: 고른 시진과 그 가운데 태양시. */
  readonly approx?: { readonly slot: ApproximateBirthTimeSlot; readonly nameKo: string; readonly solarTime: string };
  /** 이 책이 쓰는 정책(출생지 경도 · 균시차 끔). */
  readonly policy: SajuTimePolicy;
  /** 운영 엔진 문맥 형식 그대로(사주 계산 · 자미 · 대운이 같은 것을 읽는다). */
  readonly context: BirthTimeCalculationContext;
  readonly pillars: { readonly year: string; readonly month: string; readonly day: string; readonly hour?: string };
  /** 정확한 시각일 때만: 보는 방식별 일주 · 시주. 해외 출생은 existing 칸이 「한국 시각으로 읽은」 옛 엔진 값이다. */
  readonly methods?: Readonly<Record<MethodId, MethodReading>>;
  /** 방식 사이에서 일주 또는 시주가 갈림(안 A, S2 결정 1). */
  readonly timeVaries: boolean;
  /** 원국(만세력) 표 아래 설명 줄(S2 결정 1 — 이 자리에만 쓴다): 계산 기준 줄(정확한 시각이면 모든 사람) + 경계 줄(안 A에 걸린 사람만). */
  readonly chartLines: readonly string[];
  /** 결과지 안내(시간 모름 → 자미 장 안내). */
  readonly notes: readonly string[];
};

/** 안내 한 줄을 정할 때 견주는 방식(S2에서 「시계 그대로」를 넣을지 확정). */
export const VARIES_METHODS: readonly MethodId[] = ["clock", "existing", "place", "placeEot"];
export const LINE_BOUNDARY_HOUR = "시(時)가 바뀌는 경계와 가까워, 계산 방식에 따라 시주가 다르게 나올 수 있어요.";
export const LINE_BOUNDARY_DAY_HOUR = "시(時)가 바뀌는 경계와 가까워, 계산 방식에 따라 일주와 시주가 다르게 나올 수 있어요.";
/** 계산 기준 줄: 출생지를 알면 「태어난 곳의 태양 시각」, 모르면 「한국 기준 경도의 태양 시각」(기본 정책 127.5°). */
export function calcLine(place: BirthPlace, solarTime: string, clock: string): string {
  return place.kind === "unknown" ? `계산 기준: 한국 기준 경도의 태양 시각 ${solarTime} (시계 ${clock})` : `계산 기준: 태어난 곳의 태양 시각 ${solarTime} (시계 ${clock})`;
}
export const NOTE_TIME_UNKNOWN_ZIWEI = "태어난 시간을 알면 자미두수 장이 더해져요.";
/** 대략 시각 결과지 줄(P3 답 2 · 1장 3 문구 그대로). */
export const LINE_APPROX_SLOT = "태어난 시각을 시진(2시간)으로만 알아서, 경계 근처면 시주 · 명궁이 다를 수 있어요.";
export function approxCalcLine(place: BirthPlace, nameKo: string, solarTime: string, clock: string, prevDay: boolean): string {
  return `계산 기준: ${nameKo}의 가운데 — ${place.kind === "unknown" ? "한국 기준 경도" : "태어난 곳"}의 태양 시각 ${solarTime} (시계 ${prevDay ? "전날 " : ""}${clock})`;
}

const MIN = 60_000;
const hhmm = (minute: number) => { const m = ((minute % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };
const slotOf = (slot: ApproximateBirthTimeSlot) => { const d = BIRTH_TIME_SLOT_DEFINITIONS.find(x => x.value === slot); if (!d) throw new Error(`시진을 모름: ${String(slot)}`); return d; };
/** 생일(양력)의 태양 자정 기준 분(子는 -60 — 시진 끝이 그날) → 출생지 시계 순간(epoch, getUTC*로 읽는 벽시계). up: 분 올림(태양시가 그 분보다 앞서지 않게). */
function solarMinuteToWall(solarDate: string, minute: number, policy: SajuTimePolicy, up: boolean): number {
  const utc = utcFromSolarWallClockMs(Date.parse(`${solarDate}T00:00:00Z`) + minute * MIN, policy);
  const wall = utc + utcOffsetMinutesAt(utc, policy.zone) * MIN;
  return (up ? Math.ceil(wall / MIN) : Math.floor(wall / MIN)) * MIN;
}
/**
 * 시진 가운데 태양시 → 출생지 시계 날짜 · 시각. 분은 올린다 — 태양시가 가운데보다 앞서지 않는다(子 가운데 = 생일 태양 0시가 전날 23시대로 밀리지 않음).
 * 통자시(태양시 23시에 날이 바뀜)라 子 가운데의 일주는 생일 날짜다. 서머타임 끝에 같은 시계 시각이 두 번이어도 엔진이 고르는 앞 순간은 가운데 − 60분이라 같은 시진이다.
 */
export function slotCenterClock(solarDate: string, slot: ApproximateBirthTimeSlot, policy: SajuTimePolicy): { readonly date: string; readonly time: string; readonly solarTime: string } {
  const d = slotOf(slot), center = (d.startMinute + d.endMinute) / 2;
  const iso = new Date(solarMinuteToWall(solarDate, center, policy, true)).toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16), solarTime: hhmm(center) };
}
/** 시진 고르기 12칸(화면 P-4): 출생지 경도 · 그날 시계(서머타임 · 옛 표준시 포함)로 본 시작~끝 시각. 시작 = 태양시가 시진에 드는 첫 분, 끝 = 마지막 분. */
export function paidSlotOptions(solarDate: string, place: BirthPlace): readonly { readonly slot: ApproximateBirthTimeSlot; readonly nameKo: string; readonly start: string; readonly end: string; readonly labelKo: string }[] {
  const policy = paidPolicy(place), day = Date.parse(`${solarDate}T00:00:00Z`);
  const fmt = (ms: number) => { const iso = new Date(ms).toISOString(), off = Math.round((Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) - day) / 86_400_000); return { t: iso.slice(11, 16), pre: off < 0 ? "전날 " : off > 0 ? "다음 날 " : "" }; };
  return BIRTH_TIME_SLOT_DEFINITIONS.map(d => {
    const a = fmt(solarMinuteToWall(solarDate, d.startMinute, policy, true)), b = fmt(solarMinuteToWall(solarDate, d.endMinute, policy, true) - MIN);
    const endPre = b.pre || (a.pre ? "당일 " : "");
    return { slot: d.value, nameKo: d.nameKo, start: `${a.pre}${a.t}`, end: `${b.pre}${b.t}`, labelKo: `${d.nameKo} ${a.pre}${a.t}~${endPre}${b.t}` };
  });
}

const pillarText = (p: Pillar | undefined) => (p ? p.stem + p.branch : undefined);

function solarDateOf(input: PaidBirthInput): string {
  const year = Number(input.date.slice(0, 4));
  if (!(year >= PAID_MIN_YEAR && year <= PAID_MAX_YEAR)) throw new PaidBirthYearError(year);
  if (input.calendar === "solar") return input.date;
  const [y, m, d] = input.date.split("-").map(Number);
  const solar = koreanLunarToSolar({ year: y, month: m, day: d, leap: input.leapMonth === true });
  if (!solar) throw new Error("없는 음력 날짜입니다.");
  return solar;
}

function contextFor(solarDate: string, time: string | null, policy: SajuTimePolicy): BirthTimeCalculationContext {
  return resolveBirthTimeCalculation(
    time === null ? { birthDate: solarDate, birthTimeUnknown: true } : { birthDate: solarDate, birthTime: time, birthTimeUnknown: false },
    policy,
  );
}

function reading(ctx: BirthTimeCalculationContext, policy: SajuTimePolicy): MethodReading {
  const utcMs = Date.parse(ctx.range.startKst);
  const r = getDayHourPillarsFromSolarTime(solarWallClockMs(utcMs, policy), policy.ziHourRule);
  return { day: r.day.stem + r.day.branch, hour: r.hour.stem + r.hour.branch, solarDate: r.solarDate, solarTime: r.solarTime };
}

export function resolvePaidBirthTime(input: PaidBirthInput): PaidBirthTime {
  const solarDate = solarDateOf(input);
  const policy = paidPolicy(input.place);
  const approx = input.time === null && input.slot ? { ...slotCenterClock(solarDate, input.slot, policy), slot: input.slot, nameKo: slotOf(input.slot).nameKo } : null;
  const context = approx ? contextFor(approx.date, approx.time, policy) : contextFor(solarDate, input.time, policy);
  const { year, month, day, hour } = context.confirmed;
  if (!year || !month || !day) throw new Error("출생 시각 범위에 따라 원국이 달라집니다(절기 경계).");
  const pillars = { year: pillarText(year)!, month: pillarText(month)!, day: pillarText(day)!, ...(hour ? { hour: pillarText(hour)! } : {}) };
  if (approx) {
    // 보는 방식 네 가지(경계 안내)는 계산하지 않는다 — 가운데는 경계에서 1시간 떨어져 있고, 시진으로만 안다는 줄이 그 안내를 대신한다.
    const chartLines = [approxCalcLine(input.place, approx.nameKo, approx.solarTime, approx.time, approx.date < solarDate), LINE_APPROX_SLOT];
    return { input, solarDate, precision: "approximate", clock: { date: approx.date, time: approx.time }, approx: { slot: approx.slot, nameKo: approx.nameKo, solarTime: approx.solarTime }, policy, context, pillars, timeVaries: false, chartLines, notes: [] };
  }
  if (input.time === null) {
    return { input, solarDate, precision: "unknown", clock: null, policy, context, pillars, timeVaries: false, chartLines: [], notes: [NOTE_TIME_UNKNOWN_ZIWEI] };
  }
  const eot = paidPolicy(input.place, { equationOfTime: true });
  const clockWall = civilWallClockMs(solarDate, input.time);
  const clockPillars = getDayHourPillarsFromSolarTime(clockWall, policy.ziHourRule);
  const existingCtx = contextFor(solarDate, input.time, EXISTING_BOOK_POLICY);
  const methods: Record<MethodId, MethodReading> = {
    clock: { day: clockPillars.day.stem + clockPillars.day.branch, hour: clockPillars.hour.stem + clockPillars.hour.branch, solarDate: clockPillars.solarDate, solarTime: clockPillars.solarTime },
    existing: reading(existingCtx, EXISTING_BOOK_POLICY),
    place: reading(context, policy),
    placeEot: reading(contextFor(solarDate, input.time, eot), eot),
  };
  // 해외 출생의 existing(한국 시각으로 읽은 옛 엔진 값)은 「보는 방식」이 아니라 옛 엔진의 한계라 안내 판단에서 뺀다(기존 책 비교에만 쓴다).
  const considered = (Object.keys(methods) as MethodId[]).filter(k => VARIES_METHODS.includes(k) && !(k === "existing" && input.place.kind === "abroad"));
  const timeVaries = new Set(considered.map(k => `${methods[k].day}|${methods[k].hour}`)).size > 1;
  const dayVaries = new Set(considered.map(k => methods[k].day)).size > 1;
  const chartLines = [calcLine(input.place, methods.place.solarTime, input.time), ...(timeVaries ? [dayVaries ? LINE_BOUNDARY_DAY_HOUR : LINE_BOUNDARY_HOUR] : [])];
  return { input, solarDate, precision: "exact", clock: { date: solarDate, time: input.time }, policy, context, pillars, methods, timeVaries, chartLines, notes: [] };
}

/** 같은 계정의 기존 책과 일주 · 시주 비교(S1 결정 4). 다르면 이유 한 줄, 같거나 기존 책이 없으면 null. */
export function existingBookNote(existing: { readonly day: string; readonly hour?: string } | null, now: PaidBirthTime): string | null {
  if (!existing) return null;
  const dayDiff = existing.day !== now.pillars.day;
  const hourDiff = existing.hour !== undefined && now.pillars.hour !== undefined && existing.hour !== now.pillars.hour;
  if (!dayDiff && !hourDiff) return null;
  const place = now.input.place;
  if (place.kind === "unknown") return null;
  const where = place.kind === "kr" ? place.name.replace(/(특별자치시|특별자치도|특별시|광역시)$/, "") : place.name;
  return place.kind === "kr"
    ? `이번에는 태어난 곳(${where})의 실제 태양 시각으로 계산했어요.`
    : `이번에는 태어난 곳(${where})의 시간대와 실제 태양 시각으로 계산했어요.`;
}
