/**
 * P-4b(P4-design 3절 ③): 시진 고르기 12칸 표시 — 입력 화면 묶음에 들어가는 가벼운 모듈(time/resolve.ts에서 옮김, 셈은 그대로).
 * 엔진(resolveBirthTimeCalculation · 음력 변환 · 간지)을 부르지 않는다. resolve.ts가 slotCenterClock에 같은 solarMinuteToWall을 쓴다.
 */
import { BIRTH_TIME_SLOT_DEFINITIONS, type ApproximateBirthTimeSlot } from "@/lib/saju/birthTimePrecisionTypes";
import type { SajuTimePolicy } from "@/lib/saju/calcPolicy";
import { utcFromSolarWallClockMs, utcOffsetMinutesAt } from "@/lib/saju/solarTime";
import { paidPolicy, type BirthPlace } from "./policy";

const MIN = 60_000;
/** 생일(양력)의 태양 자정 기준 분(子는 -60 — 시진 끝이 그날) → 출생지 시계 순간(epoch, getUTC*로 읽는 벽시계). up: 분 올림(태양시가 그 분보다 앞서지 않게). */
export function solarMinuteToWall(solarDate: string, minute: number, policy: SajuTimePolicy, up: boolean): number {
  const utc = utcFromSolarWallClockMs(Date.parse(`${solarDate}T00:00:00Z`) + minute * MIN, policy);
  const wall = utc + utcOffsetMinutesAt(utc, policy.zone) * MIN;
  return (up ? Math.ceil(wall / MIN) : Math.floor(wall / MIN)) * MIN;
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
