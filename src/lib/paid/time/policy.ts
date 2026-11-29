/**
 * paid v1 출생지 태양시 정책(docs/paid/SPEC.md §3, S1 결정 2026-11-30). 새 파이프라인 전용 — 운영 명리 엔진(calculateSaju ·
 * DEFAULT_SAJU_TIME_POLICY)은 그대로 두고, 정책을 받는 하위 함수(resolveBirthTimeCalculation · createSajuCalendarContext)에 넘긴다.
 * - 출생지 경도 보정 켬(기본). 출생지 모름 → 운영 기본 정책(127.5°, 기존 책과 같은 기준).
 * - 균시차 끔(기본). 켠 값은 「보는 방식에 따라」 안내를 정할 때만 계산한다.
 * - 해외: 도시 경도 + 그 나라 IANA 시간대(서머타임 포함). 통자시(태양시 23:00에 날이 바뀜)는 운영과 같다.
 */
import { DEFAULT_SAJU_TIME_POLICY, type SajuTimePolicy } from "@/lib/saju/calcPolicy";

/** 국내 시·군(특별·광역시는 시 하나) · 해외 도시 · 모름. 경도는 동경 +, 서경 −. */
export type BirthPlace =
  | { readonly kind: "kr"; readonly code: string; readonly sido: string; readonly name: string; readonly lon: number; readonly lat: number }
  | { readonly kind: "abroad"; readonly id: number; readonly country: string; readonly name: string; readonly lon: number; readonly lat: number; readonly zone: string }
  | { readonly kind: "unknown" };

/** 입력 연도 하한(S1 결정 6 — 1908~1911 UTC+8:30 시기 회피). */
export const PAID_MIN_YEAR = 1930;
export const PAID_MAX_YEAR = 2050;

export class PaidBirthYearError extends Error {
  constructor(year: number) {
    super(`태어난 해는 ${PAID_MIN_YEAR}~${PAID_MAX_YEAR}년만 받습니다(입력 ${year}).`);
    this.name = "PaidBirthYearError";
  }
}

/**
 * 운영 정책 형식(zone이 "Asia/Seoul" 고정 타입)에 해외 시간대를 실어 보낸다. 하위 함수는 zone을 IANA 이름으로만 쓴다
 * (solarTime.ts civilToUtc · utcOffsetMinutesAt). withBirthLongitude(124~132° 검사)는 거치지 않는다 — 입력에 birthLongitude를 넣지 않는다.
 */
export function paidPolicy(place: BirthPlace, opts: { readonly equationOfTime?: boolean } = {}): SajuTimePolicy {
  const equationOfTime = opts.equationOfTime === true;
  if (place.kind === "unknown") return equationOfTime ? { ...DEFAULT_SAJU_TIME_POLICY, equationOfTime } : DEFAULT_SAJU_TIME_POLICY;
  if (!Number.isFinite(place.lon) || place.lon < -180 || place.lon > 180) throw new Error("출생지 경도를 확인해 주세요.");
  const zone = place.kind === "kr" ? "Asia/Seoul" : place.zone;
  return Object.freeze({
    ...DEFAULT_SAJU_TIME_POLICY,
    zone: zone as SajuTimePolicy["zone"],
    longitude: place.lon,
    longitudeSource: "birthplace" as const,
    equationOfTime,
  });
}

/** 운영 엔진이 읽던 방식(기존 책 기준): 시간대 Asia/Seoul · 127.5° · 균시차 끔. 해외 출생도 한국 시각으로 읽었다. */
export const EXISTING_BOOK_POLICY: SajuTimePolicy = DEFAULT_SAJU_TIME_POLICY;
