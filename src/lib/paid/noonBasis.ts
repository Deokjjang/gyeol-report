/**
 * ORD-1 5(INTERP-01 §23): 갈래 B · 임의 — 출생 시간 없음 + 절기가 바뀌는 날(엔진이 원국을 하나로 못 정함)에 고객이 「이대로 진행」한 책.
 * 그날 정오(출생지 시계 12:00)는 기둥(연 · 월 · 일)을 정하는 데만 쓴다. 엔진(resolvePaidBirthTime)은 부르기만 하고 고치지 않는다(보호 경로 src/lib/paid/time).
 *  - 시주는 만들지 않는다(6자) · 자미는 별 자리 없는 갈래(clock = null) · 대운은 정오 순간으로 엔진이 셈한 값에 「가정」 표시(결과지 · 2장 · 13장).
 *  - 결과지 줄(chartLines)은 NOON_LINES — 화면 · 검사 · 브리프는 그 줄 하나(isNoonSheet)로 이 책을 알아본다.
 * paidBirthTimeOf: 모든 paid 발행 길(assemblePerson · v2 자미 · 명리 값 도구)이 사람의 시간 문맥을 이 함수 하나로 얻는다.
 */
import type { BirthTimeCalculationContext } from "@/lib/saju/birthTimePrecisionTypes";
import { NOON_CLOCK, NOON_LINES } from "./order/birthTimeCopy";
import type { PaidPerson } from "./people";
import { NOTE_TIME_UNKNOWN_ZIWEI, resolvePaidBirthTime, type PaidBirthInput, type PaidBirthTime } from "./time/resolve";

/** 임의 기준(정오) 표시: 엔진에 넣은 출생지 시계 날짜 · 시각과 그 순간(KST ISO). 대운은 이 순간으로 셈한다. */
export type NoonAssumption = { readonly basis: "noon"; readonly clock: { readonly date: string; readonly time: typeof NOON_CLOCK }; readonly instantKst: string };
/** paid 시간 문맥 — 엔진 결과 그대로이거나, 임의 기준이면 assumed가 붙는다. */
export type PaidTime = PaidBirthTime & { readonly assumed?: NoonAssumption };

/** 그날 정오로 기둥만 정한다(시주 · 명반 없음). 시간이 이미 있으면 쓰지 않는다(부르는 쪽 잘못). */
export function noonBirthTime(birth: PaidBirthInput): PaidTime {
  if (birth.time !== null || birth.slot) throw new Error("임의 기준(정오)은 출생 시간이 없는 사람만");
  const at = resolvePaidBirthTime({ ...birth, time: NOON_CLOCK, slot: undefined });
  const c = at.context.confirmed, confirmed = { ...(c.year ? { year: c.year } : {}), ...(c.month ? { month: c.month } : {}), ...(c.day ? { day: c.day } : {}) };
  const context: BirthTimeCalculationContext = {
    ...at.context, birthTimePrecision: "unknown", confirmed,
    stable: { ...at.context.stable, hour: false }, candidates: { ...at.context.candidates, hour: [] },
  };
  const pillars = { year: at.pillars.year, month: at.pillars.month, day: at.pillars.day };
  return {
    input: birth, solarDate: at.solarDate, precision: "unknown", clock: null, policy: at.policy, context, pillars,
    timeVaries: false, chartLines: [NOON_LINES.chart, NOON_LINES.note], notes: [NOTE_TIME_UNKNOWN_ZIWEI],
    assumed: { basis: "noon", clock: { date: at.solarDate, time: NOON_CLOCK }, instantKst: at.context.range.startKst },
  };
}

/** 사람 → 시간 문맥. birthBasis "noon"(주문의 갈래 B 임의 동의)이면 정오 기준, 아니면 엔진 그대로. */
export function paidBirthTimeOf(person: Pick<PaidPerson, "birth" | "birthBasis">): PaidTime {
  return person.birthBasis === "noon" ? noonBirthTime(person.birth) : resolvePaidBirthTime(person.birth);
}
