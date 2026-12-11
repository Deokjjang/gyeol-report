/**
 * paid v1 주문 입력(P3 설계 2절 · 5절, P3 답 5 · 6). 지금 reportInputPayload(이름 · 생년월일 · 시각 · 성별 · MBTI · 관계)는 그대로 두고,
 * 출생지 · 음력 · 측정 · 받는 사람 · 초대 · 만 19세만 옆 열쇠 inputSnapshot.paidV1(판 1)에 붙인다. normalizeReportInputPayload는 고치지 않는다.
 * - 화면(P-4)은 출생지를 코드(국내) · id(해외) · 모름으로만 보낸다. 좌표 · 시간대는 서버가 표에서 채운다.
 * - 대략 시각(P3 답 2 · 1장 3, 2026-12-03): 시진 12칸 중 하나(approximateBirthTimeSlot)로 받는다. 계산은 time/resolve가 그 시진 가운데 시각으로 한다. 시진 이름이 표에 없으면 PAID_INPUT_INVALID.
 * - 만 19세(P3 답 6 → P-4b 답 2장 a, 2026-12-04 다시 봄): 결제하는 사람 = A(측정한 본인 — 사람 책 본인 · 궁합 personA)의 생년월일(음력이면 양력으로 바꾼 날)로
 *   결제일(at) 기준 서버가 다시 센다. 미만이면 거절, 법정대리인 길 없음. 궁합 상대(B)는 받는 사람이어도 나이로 막지 않는다(부모-자녀 등).
 * - 음력 날짜(P-4c, P-4b 답 1장 3): 그해 그 달에 없는 30일 · 없는 윤달은 화면과 같은 말로 거절한다(calendar.ts).
 * paidPeopleOf: 주문 → PaidPerson(A · B) + 상품 명세. 표준 인물과 같은 값이면 같은 작가 입력이 나온다(시험).
 */
import type { CompatCategory } from "@/lib/compat/score";
import { getCheckoutAgeGateStatus } from "@/lib/payment/checkoutConsent";
import type { ReportInputPayload, ReportPersonInputPayload } from "@/lib/report-generation/reportInputTypes";
import { BIRTH_TIME_SLOT_DEFINITIONS, type ApproximateBirthTimeSlot } from "@/lib/saju/birthTimePrecisionTypes";
import { abroadPlaceById, krPlaceByCode } from "../places";
import type { Mbti, SnapshotRecord } from "../measure/snapshot";
import type { PaidPerson } from "../people";
import type { FindPerson, ProductSpec } from "../products/books";
import { PAID_MAX_YEAR, PAID_MIN_YEAR, type BirthPlace } from "../time/policy";
import { PAID_LUNAR_INVALID_MESSAGE, solarDateOf } from "./calendar";
import type { AnnualStoredInput } from "../v2/annualInput";
import { isPaidBirthTimeRecord, type PaidBirthTimeRecord } from "./birthTime";

export const PAID_V1_INPUT_VERSION = 1 as const;
export const PAID_ADULT19_VERSION = "paid-adult19-v1";
type CalendarIn = { readonly calendar: "solar" | "lunar"; readonly leapMonth?: boolean };
export type PaidV1Input = {
  readonly v: typeof PAID_V1_INPUT_VERSION;
  /** 로그인 구매자(서버가 채움). */
  readonly buyerId: string;
  /** 구매자(받는 사람) 측정 스냅샷 — id · schema만. 사본은 발행 때 evidencePacket에. */
  readonly measure: { readonly snapshotId: string; readonly schema: number };
  /** 궁합 받는 사람(구매자) 쪽 — payload personA/personB(고정 역할) 중. 사람 책은 "A". */
  readonly receiver: "A" | "B";
  readonly places: { readonly A: BirthPlace; readonly B?: BirthPlace };
  readonly calendars: { readonly A: CalendarIn; readonly B?: CalendarIn };
  /** 받는 사람 MBTI: 화면 입력(측정 때 값을 채워 둠) · 「모름」이면 스스로 한 답으로 계산한 유형(결정 7). */
  readonly mbtiSource: "input" | "computed";
  /** 허락된 초대만(결제 준비가 bind로 묶음). 상대 측정 스냅샷. */
  readonly partner?: { readonly inviteId: string; readonly snapshotId: string; readonly schema: number };
  readonly adult19: { readonly version: typeof PAID_ADULT19_VERSION; readonly at: string };
  /** 신년운 상황 · 나의 한 줄(SELECT-03 §2 · annualInput AnnualStoredInput) — 주문서(R-3)가 거르기(lineScreen)를 지난 값만 채운다. 가림 처리 뒤 글자만. */
  readonly annual?: AnnualStoredInput;
  /** ORD-1 3(INTERP-01 §23): 결제 전 출생 시간 확인 동의(갈래 · 문구 판 · 고른 시진 · 동의 시각). 갈래 A · B 사람이 있을 때만. noon이면 그 사람은 임의 기준(그날 정오)으로 만든다. */
  readonly birthTime?: PaidBirthTimeRecord;
};
export type PaidInputCode = "PAID_LOGIN_REQUIRED" | "PAID_MEASURE_REQUIRED" | "PAID_INPUT_INVALID" | "PAID_PLACE_INVALID" | "PAID_YEAR_OUT_OF_RANGE"
  | "PAID_GENDER_REQUIRED" | "PAID_ADULT_ONLY" | "PAID_ADULT_CONFIRM_REQUIRED" | "PAID_RECEIVER_INVALID" | "PAID_LUNAR_DATE_INVALID";
export type PaidInputResult = { readonly ok: true; readonly value: PaidV1Input } | { readonly ok: false; readonly code: PaidInputCode; readonly message: string };
export const PAID_INPUT_MESSAGES: Readonly<Record<PaidInputCode, string>> = {
  PAID_LOGIN_REQUIRED: "로그인한 뒤 구매할 수 있어요.",
  PAID_MEASURE_REQUIRED: "측정을 마친 뒤 구매할 수 있어요.",
  PAID_INPUT_INVALID: "입력 정보를 확인해 주세요.",
  PAID_PLACE_INVALID: "태어난 곳을 목록에서 골라 주세요(모르면 「모름」).",
  PAID_YEAR_OUT_OF_RANGE: `태어난 해는 ${PAID_MIN_YEAR}~${PAID_MAX_YEAR}년만 받아요.`,
  PAID_GENDER_REQUIRED: "성별을 골라 주세요.",
  PAID_ADULT_ONLY: "만 19세 이상만 구매할 수 있어요.",
  PAID_ADULT_CONFIRM_REQUIRED: "「만 19세 이상입니다」를 확인해 주세요.",
  PAID_RECEIVER_INVALID: "받는 사람을 골라 주세요.",
  PAID_LUNAR_DATE_INVALID: PAID_LUNAR_INVALID_MESSAGE,
};
const fail = (code: PaidInputCode): PaidInputResult => ({ ok: false, code, message: PAID_INPUT_MESSAGES[code] });
const rec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** json.paid.places 한 칸 → 출생지(국내 표 · 해외 표 · 모름). 못 읽으면 null. ORD-1 birthTime.ts도 같은 함수로 읽는다. */
export async function placeOf(v: unknown): Promise<BirthPlace | null> {
  if (!rec(v)) return null;
  if (v.kind === "unknown") return { kind: "unknown" };
  if (v.kind === "kr" && typeof v.code === "string") return krPlaceByCode(v.code);
  if (v.kind === "abroad" && Number.isInteger(v.id)) return abroadPlaceById(Number(v.id));
  return null;
}
const calOf = (c: CalendarIn) => (c.calendar === "lunar" ? { calendar: "lunar" as const, leapMonth: c.leapMonth === true } : { calendar: "solar" as const });
const calendarOf = (v: unknown): CalendarIn | null => !rec(v) ? null : v.calendar === "solar" ? { calendar: "solar" } : v.calendar === "lunar" ? { calendar: "lunar", leapMonth: v.leapMonth === true } : null;
const personsOf = (p: ReportInputPayload): { A: ReportPersonInputPayload; B?: ReportPersonInputPayload } => ("personA" in p ? { A: p.personA, B: p.personB } : { A: p.person });
const approx = (x: ReportPersonInputPayload) => !x.birthTimeUnknown && (x.birthTimePrecision === "approximate" || (!x.birthTime && Boolean(x.approximateBirthTimeSlot)));
/** 대략 시각의 시진(표에 있는 값만). 대략이 아니거나 표에 없으면 null. */
const slotOf = (x: ReportPersonInputPayload): ApproximateBirthTimeSlot | null => (approx(x) ? BIRTH_TIME_SLOT_DEFINITIONS.find(d => d.value === x.approximateBirthTimeSlot)?.value ?? null : null);

/**
 * 결제 준비 검사(호출 0). payload는 normalizeReportInputPayload를 이미 지난 화면 입력 원본(주문에 그대로 저장되는 값).
 * measure: 서버가 찾은 구매자의 최근 측정(없으면 null). partner: 결제 준비가 peek로 확인한 허락된 초대(없으면 null).
 */
export async function normalizePaidV1Input(a: { claim: unknown; payload: ReportInputPayload; buyerId: string | null; measure: { snapshotId: string; schema: number } | null;
  partner?: { inviteId: string; snapshotId: string; schema: number } | null; at: Date; birthTime?: PaidBirthTimeRecord | null }): Promise<PaidInputResult> {
  if (!a.buyerId) return fail("PAID_LOGIN_REQUIRED");
  if (!a.measure) return fail("PAID_MEASURE_REQUIRED");
  const c = a.claim;
  if (!rec(c) || !rec(c.places) || !rec(c.calendars)) return fail("PAID_INPUT_INVALID");
  const ps = personsOf(a.payload), compat = Boolean(ps.B);
  const receiver = compat ? c.receiver : "A";
  if (receiver !== "A" && receiver !== "B") return fail("PAID_RECEIVER_INVALID");
  for (const x of [ps.A, ps.B].filter((y): y is ReportPersonInputPayload => Boolean(y))) {
    const year = Number(x.birthDate.slice(0, 4));
    if (!(year >= PAID_MIN_YEAR && year <= PAID_MAX_YEAR)) return fail("PAID_YEAR_OUT_OF_RANGE");
    if (approx(x) && (!slotOf(x) || x.birthTime)) return fail("PAID_INPUT_INVALID");
    if (x.gender !== "MALE" && x.gender !== "FEMALE") return fail("PAID_GENDER_REQUIRED");
  }
  const placeA = await placeOf(c.places.A), placeB = compat ? await placeOf(c.places.B) : null;
  if (!placeA || (compat && !placeB)) return fail("PAID_PLACE_INVALID");
  const calA = calendarOf(c.calendars.A), calB = compat ? calendarOf(c.calendars.B) : null;
  if (!calA || (compat && !calB)) return fail("PAID_INPUT_INVALID");
  // P-4c: 음력 날짜가 그해 그 달에 있는지(화면 paidPersonErrors와 같은 셈 · 같은 말).
  const solarA = solarDateOf(ps.A.birthDate, calOf(calA)), solarB = ps.B && calB ? solarDateOf(ps.B.birthDate, calOf(calB)) : null;
  if (!solarA || (compat && !solarB)) return fail("PAID_LUNAR_DATE_INVALID");
  // P-4b 답 2장 a(P3 답 6 고침): 결제하는 사람 = A 기준 만 19세(결제일). 받는 사람(receiver)이 B여도 A를 센다 — B는 나이로 막지 않는다. 화면 확인(adult19: true)과 서버 계산이 둘 다 맞아야 한다.
  if (getCheckoutAgeGateStatus(solarA, a.at) !== "adult") return fail("PAID_ADULT_ONLY");
  const me = receiver === "B" ? ps.B! : ps.A;
  if (c.adult19 !== true) return fail("PAID_ADULT_CONFIRM_REQUIRED");
  return { ok: true, value: {
    v: PAID_V1_INPUT_VERSION, buyerId: a.buyerId, measure: { snapshotId: a.measure.snapshotId, schema: a.measure.schema }, receiver,
    places: { A: placeA, ...(placeB ? { B: placeB } : {}) }, calendars: { A: calA, ...(calB ? { B: calB } : {}) },
    mbtiSource: me.mbtiType ? "input" : "computed",
    ...(compat && a.partner ? { partner: { inviteId: a.partner.inviteId, snapshotId: a.partner.snapshotId, schema: a.partner.schema } } : {}),
    adult19: { version: PAID_ADULT19_VERSION, at: a.at.toISOString() },
    ...(a.birthTime ? { birthTime: a.birthTime } : {}),
  } };
}

/** 저장된 주문 열쇠를 다시 읽는다(워커 — 모양만 확인, 값은 결제 준비가 검사했다). */
export function readPaidV1Input(v: unknown): PaidV1Input | null {
  if (!rec(v) || v.v !== PAID_V1_INPUT_VERSION || typeof v.buyerId !== "string" || !rec(v.measure) || typeof v.measure.snapshotId !== "string" || (v.receiver !== "A" && v.receiver !== "B")
    || !rec(v.places) || !rec(v.places.A) || !rec(v.calendars) || !rec(v.calendars.A) || (v.mbtiSource !== "input" && v.mbtiSource !== "computed") || !rec(v.adult19)) return null;
  if (v.partner !== undefined && (!rec(v.partner) || typeof v.partner.snapshotId !== "string" || typeof v.partner.inviteId !== "string")) return null;
  if (v.birthTime !== undefined && !isPaidBirthTimeRecord(v.birthTime)) return null;
  return v as unknown as PaidV1Input;
}

const MBTI_RE = /^[EI][NS][TF][JP]$/;
function personOf(id: "A" | "B", x: ReportPersonInputPayload, place: BirthPlace, cal: CalendarIn, snapshot: SnapshotRecord | null, noon: boolean): PaidPerson {
  const slot = slotOf(x);
  if (approx(x) && !slot) throw new Error("PAID_INPUT_INVALID");
  const typed: Mbti | null = MBTI_RE.test(x.mbtiType) ? x.mbtiType as Mbti : null;
  // 화면에서 MBTI를 비웠으면(「모름」) 측정 때 넣은 값도 쓰지 않는다 — 스스로 한 답으로 계산한 유형(bookMbti)만. 작업 사본에서만 비운다(원본 행은 그대로).
  const snap = snapshot && !typed && snapshot.data.mbti ? { ...snapshot, data: { ...snapshot.data, mbti: null } } : snapshot;
  return { id, callName: x.name.trim(), gender: x.gender as "MALE" | "FEMALE", birth: { date: x.birthDate, calendar: cal.calendar, ...(cal.calendar === "lunar" ? { leapMonth: cal.leapMonth === true } : {}),
    time: x.birthTimeUnknown || slot || !x.birthTime ? null : x.birthTime, ...(slot ? { slot } : {}), place }, snapshot: snap, ...(typed ? { mbti: typed } : {}), note: `주문 입력 ${id}`,
    // ORD-1 5: 갈래 B 「모르겠어요 → 이대로 진행」(동의 choice noon)이고 입력이 시간 모름일 때만 — 그날 정오로 기둥만 정한다(noonBasis.ts).
    ...(noon && x.birthTimeUnknown === true ? { birthBasis: "noon" as const } : {}) };
}

/** 주문 → 사람 · 명세. records.self = 받는 사람 측정(필수), records.partner = 허락된 초대의 상대 측정(없으면 null). */
export function paidPeopleOf(payload: ReportInputPayload, input: PaidV1Input, records: { self: SnapshotRecord; partner?: SnapshotRecord | null }): { people: PaidPerson[]; spec: ProductSpec; find: FindPerson } {
  const ps = personsOf(payload);
  const snapOf = (id: "A" | "B") => (id === input.receiver ? records.self : records.partner ?? null);
  const noon = (id: "A" | "B") => input.birthTime?.[id]?.choice === "noon";
  const A = personOf("A", ps.A, input.places.A, input.calendars.A, snapOf("A"), noon("A"));
  const B = ps.B ? personOf("B", ps.B, input.places.B!, input.calendars.B!, snapOf("B"), noon("B")) : null;
  const people = B ? [A, B] : [A];
  const find: FindPerson = id => people.find(p => p.id === id);
  const p = payload;
  const spec: ProductSpec = p.productKey === "saju_mbti_compatibility" ? { kind: "compat", person: "A", partner: "B", receiver: input.receiver, category: p.relationshipType as CompatCategory }
    : p.productKey === "annual_fortune" ? { kind: "annual", person: "A", year: Number((p.productOptions as { selectedYear?: string }).selectedYear) }
    : { kind: ({ saju_mbti_full: "comprehensive", career_money_study: "career", love_marriage_child: "love", major_fortune: "major" } as const)[p.productKey], person: "A" };
  return { people, spec, find };
}
