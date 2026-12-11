/**
 * P-4b(P4-design 3절 ①~⑤): paid 입력 화면 ↔ 결제 준비 몸통 json.paid(order/input.ts normalizePaidV1Input이 받는 꼴).
 * 화면 묶음에 들어간다 — server-only · 큰 표(해외 6,030도시)를 부르지 않는다. 해외 도시는 조회(/api/paid/places)로 찾고, 국내 167곳 표(18KB)만 바로 읽는다.
 * - 출생지(②): 칸 값 「kr|코드」 · 「abroad|id|경도|시간대|나라|이름」 · 「unknown」. json.paid에는 코드 · id · 모름만 보낸다(좌표 · 시간대는 서버가 표에서 채움).
 *   해외의 경도 · 시간대는 시진 칸 표시에만 쓴다.
 * - 양음력(④): 칸 값 「solar」 · 「lunar」 · 「leap」(음력 윤달). 날짜 칸은 입력한 달력의 날짜 그대로(음력이면 음력 날짜) — 서버가 KASI 음력으로 바꾼다.
 * - 시진 12칸(③): 출생지 · 그날 시계로 본 시작~끝 시각(time/slots.ts paidSlotOptions). 음력이면 양력으로 바꾼 날로 센다.
 * - 측정 확인(①) · MBTI 없음 줄(⑤): 측정 상태 조회(/api/paid/measure-status) 값으로.
 * - 만 19세(adult19)는 주문서 「만 19세 이상입니다」 칸이 채운다(P-4c — BookCheckout). 이 모듈은 false로 묶어 넘기고 주문서가 칸 값으로 바꿔 보낸다.
 * P-4c(P-4b 답 1장 3 · 4 · 8 · 2장 a · h):
 * - 음력 날짜 검사 · 양력 바꾸기는 calendar.ts(서버와 같은 셈 · 같은 말). 화면 검사는 음력이면 양력으로 바꾼 날로 v5 검사(날짜 · 나이)를 본다.
 * - 주문서 표시: 출생지 이름 · 「음력」/「음력(윤달)」 · 출생지 기준 시진(paidReceiptLine). 나이(만 19세)는 A(결제하는 사람)의 양력 생년월일(solarA).
 */
import KR from "@/data/paid/places-kr.json";
import { personErrors, type BookFormState } from "@/lib/book/form";
import type { PersonInputState } from "@/lib/report-generation/reportInputPresentation";
import { PAID_MAX_YEAR, PAID_MIN_YEAR, type BirthPlace } from "../time/policy";
import { paidSlotOptions } from "../time/slots";
import { PAID_LUNAR_INVALID_MESSAGE, solarDateOf, type CalendarClaim } from "./calendar";
import type { BirthTimeView } from "./birthTimeCopy";
export type { CalendarClaim } from "./calendar";

type KrRow = { readonly code: string; readonly sido: string; readonly name: string; readonly lon: number; readonly lat: number };
const KR_ROWS: readonly KrRow[] = (KR as { places: KrRow[] }).places;
/** 국내 시 · 도(표 차례 그대로) → 그 안의 시 · 군. 특별 · 광역시는 한 곳뿐이다. */
export const KR_SIDOS: readonly string[] = [...new Set(KR_ROWS.map(r => r.sido))];
export const krPlacesOf = (sido: string): readonly { readonly code: string; readonly name: string }[] => KR_ROWS.filter(r => r.sido === sido).map(r => ({ code: r.code, name: r.name }));
export const krSidoOf = (code: string): string | null => KR_ROWS.find(r => r.code === code)?.sido ?? null;

export type PlaceChoice =
  | { readonly kind: "kr"; readonly code: string }
  | { readonly kind: "abroad"; readonly id: number; readonly lon: number; readonly zone: string; readonly country: string; readonly name: string }
  | { readonly kind: "unknown" };
export type PlaceClaim = { readonly kind: "kr"; readonly code: string } | { readonly kind: "abroad"; readonly id: number } | { readonly kind: "unknown" };
/** json.paid(P3 설계 2절 · order/input.ts). partnerInviteId는 궁합 초대(P-4f)가 채운다. */
export type PaidClaim = {
  readonly places: { readonly A: PlaceClaim; readonly B?: PlaceClaim };
  readonly calendars: { readonly A: CalendarClaim; readonly B?: CalendarClaim };
  readonly receiver: "A" | "B";
  readonly adult19: boolean;
  readonly partnerInviteId?: string;
};

export function encodePlace(c: PlaceChoice): string {
  return c.kind === "kr" ? `kr|${c.code}` : c.kind === "abroad" ? ["abroad", c.id, c.lon, c.zone, c.country, c.name].join("|") : "unknown";
}
export function decodePlace(v: string | undefined): PlaceChoice | null {
  if (!v) return null;
  if (v === "unknown") return { kind: "unknown" };
  const [k, ...r] = v.split("|");
  if (k === "kr" && r.length === 1 && KR_ROWS.some(x => x.code === r[0])) return { kind: "kr", code: r[0] };
  if (k === "abroad" && r.length >= 5) {
    const id = Number(r[0]), lon = Number(r[1]);
    if (Number.isInteger(id) && Number.isFinite(lon) && lon >= -180 && lon <= 180 && r[2]) return { kind: "abroad", id, lon, zone: r[2], country: r[3], name: r.slice(4).join("|") };
  }
  return null;
}
export const placeClaimOf = (c: PlaceChoice): PlaceClaim => (c.kind === "kr" ? { kind: "kr", code: c.code } : c.kind === "abroad" ? { kind: "abroad", id: c.id } : { kind: "unknown" });
/** 시진 칸 표시용 출생지(좌표 · 시간대). 국내는 표, 해외는 조회 때 받은 값. */
export function placeForSlots(c: PlaceChoice | null): BirthPlace {
  if (!c || c.kind === "unknown") return { kind: "unknown" };
  if (c.kind === "abroad") return { kind: "abroad", id: c.id, country: c.country, name: c.name, lon: c.lon, lat: 0, zone: c.zone };
  const r = KR_ROWS.find(x => x.code === c.code)!;
  return { kind: "kr", code: r.code, sido: r.sido, name: r.name, lon: r.lon, lat: r.lat };
}
export const placeLabel = (c: PlaceChoice | null): string => (!c ? "" : c.kind === "unknown" ? "모름" : c.kind === "abroad" ? c.name : KR_ROWS.find(x => x.code === c.code)?.name ?? "");

export type CalendarValue = "solar" | "lunar" | "leap";
export const CALENDAR_CHOICES: readonly (readonly [CalendarValue, string])[] = [["solar", "양력"], ["lunar", "음력"], ["leap", "음력 윤달"]];
export const calendarValueOf = (v: string | undefined): CalendarValue => (v === "lunar" || v === "leap" ? v : "solar");
export const calendarClaimOf = (v: string | undefined): CalendarClaim => { const c = calendarValueOf(v); return c === "solar" ? { calendar: "solar" } : { calendar: "lunar", leapMonth: c === "leap" }; };
/** 입력 날짜 → 양력 날짜(음력은 KASI 한국 음력 — calendar.ts solarDateOf, 서버와 같은 셈). 없는 날짜면 null. */
export const paidSolarDate = (date: string, calendar: string | undefined): string | null => solarDateOf(date, calendarClaimOf(calendar));
/** 양력에 있는 날짜인지(음력 → 양력으로 칸을 바꿀 때 「1990-02-30」 같은 값을 비운다). */
export function isSolarDate(date: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3]);
}
/** 대략 시각의 12칸(값은 v5와 같은 시진 값 — 표시만 출생지 · 그날 시계로). 날짜를 아직 못 읽으면 오늘로 센다. */
export function paidSlotChoices(p: Pick<PersonInputState, "birthDate" | "birthPlace" | "calendar">, today: string): readonly { readonly value: string; readonly labelKo: string }[] {
  const solar = paidSolarDate(p.birthDate, p.calendar) ?? today.slice(0, 10);
  return paidSlotOptions(solar, placeForSlots(decodePlace(p.birthPlace))).map(o => ({ value: o.slot, labelKo: o.labelKo }));
}
/**
 * P-4e(P-4c 답 1장 3 · 2장 c): 대운 사전 확인(dayun-readiness)이 되묻는 시간대 이름 — 값(12시진)은 그대로, 이름만 출생지 기준 시진 표시(paidSlotOptions — 입력 칸과 같은 말).
 * 모르는 값이면 받은 이름 그대로.
 */
export function paidDayunSlotLabels(slots: readonly { readonly value: string; readonly label: string }[], p: Pick<PersonInputState, "birthDate" | "birthPlace" | "calendar">, today: string): string[] {
  const byValue = new Map(paidSlotChoices(p, today).map(o => [o.value, o.labelKo] as const));
  return slots.map(x => byValue.get(x.value) ?? x.label);
}

/** 화면 문구(P4-design 3절 — 글은 설계 · 검수 창이 정한다. 측정 안내 본문은 설계안 글 그대로). */
export const PAID_SCREEN_COPY = {
  measureBody: "내 답 85문항을 먼저 끝내면 책이 만들어져요. 친구 답은 없어도 돼요.",
  measureButton: "내 답 하러 가기",
  measureLoading: "측정 기록을 확인하고 있어요.",
  measureError: "측정 기록을 확인하지 못했어요. 잠시 뒤 다시 열어 주세요.",
  placeUnknown: "태어난 곳을 모르면 한국 기준 경도(127.5°)의 태양 시각으로 계산해요.",
  placeAbroadHint: "도시 이름(한글 · 영문)으로 찾아요.",
  slotHint: "시각은 태어난 곳 · 그날의 시계 기준이에요.",
  /** P-4b 답 2장 h: A(나) 칸 제목 아래 — 책은 내 답(측정)과 A의 생년월일로 만든다(결정 3: 남의 책은 만들지 않음). */
  selfNote: "내 답과 함께 읽으니 내 정보를 넣어 주세요",
  /** P-4b 답 2장 a: 결제하는 사람(A)이 만 19세 미만이면 결제 단추 대신. 확인 칸 글. */
  adultOnly: "만 19세 이상만 구매할 수 있어요.", // 서버 PAID_INPUT_MESSAGES.PAID_ADULT_ONLY와 같은 말(시험이 맞댄다)
  adultConfirm: "만 19세 이상입니다",
} as const;
export const PAID_ERRORS = {
  birthPlace: "태어난 곳을 골라 주세요(모르면 「모르겠어요」).",
  year: `태어난 해는 ${PAID_MIN_YEAR}~${PAID_MAX_YEAR}년만 받아요.`,
  lunar: PAID_LUNAR_INVALID_MESSAGE,
  gender: "성별을 골라 주세요.",
} as const;
/** ⑤ MBTI 「모름」 아래 한 줄. 계산 유형을 모르면(측정 상태를 아직 못 읽음) 괄호를 뺀다. */
export const paidMbtiNote = (computed: string | null): string => `모르면 내 답으로 계산한 유형${computed ? `(${computed})` : ""}을 쓰고, 책에 그렇게 적어요.`;

/**
 * paid 입력 칸 검사: v5 검사(이름 · 생년월일 · 시각) + 성별 필수(모든 사람) · 연도 1930~2050 · 없는 음력 날짜 · 출생지. 서버(normalizePaidV1Input)와 같은 기준.
 * P-4c: 음력 · 윤달이면 양력으로 바꾼 날로 v5 검사를 본다(음력 2월 30일은 양력 칸 검사로는 「없는 날」이다). 없는 음력 날짜는 생년월일 칸 아래에 서버와 같은 말로.
 */
export function paidPersonErrors(person: PersonInputState, now: string): Record<string, string> {
  const lunar = calendarValueOf(person.calendar) !== "solar", whole = /^\d{4}-\d{2}-\d{2}$/.test(person.birthDate), solar = paidSolarDate(person.birthDate, person.calendar);
  const e = personErrors(lunar && solar ? { ...person, birthDate: solar } : person, now, true);
  if (e.gender) e.gender = PAID_ERRORS.gender;
  const y = Number(person.birthDate.slice(0, 4));
  if (whole && !(y >= PAID_MIN_YEAR && y <= PAID_MAX_YEAR)) e.birthDate = PAID_ERRORS.year;
  else if (whole && lunar && !solar) e.birthDate = PAID_ERRORS.lunar;
  if (!decodePlace(person.birthPlace)) e.birthPlace = PAID_ERRORS.birthPlace;
  return e;
}
/**
 * 화면 상태 → json.paid. 출생지를 못 읽으면 null(검사가 먼저 막는다). receiver: 사람 책은 「A」, 궁합은 받는 사람(관계 화면 P-4f 전까지 「A」).
 * adult19: P-4c 주문서 「만 19세 이상입니다」 칸 값(그 전까지 false).
 */
export function paidClaimOf(state: BookFormState, pair: boolean, o: { readonly adult19: boolean; readonly receiver?: "A" | "B"; readonly partnerInviteId?: string }): PaidClaim | null {
  const a = decodePlace(state.person.birthPlace), b = pair ? decodePlace(state.personB.birthPlace) : null;
  if (!a || (pair && !b)) return null;
  return {
    places: { A: placeClaimOf(a), ...(b ? { B: placeClaimOf(b) } : {}) },
    calendars: { A: calendarClaimOf(state.person.calendar), ...(pair ? { B: calendarClaimOf(state.personB.calendar) } : {}) },
    receiver: pair ? o.receiver ?? "A" : "A",
    adult19: o.adult19,
    ...(pair && o.partnerInviteId ? { partnerInviteId: o.partnerInviteId } : {}),
  };
}

/** v5 사전 확인(dayun-readiness · validate-input)에 함께 보내는 달력(json.paid.calendars와 같은 꼴). */
export const paidCalendarsOf = (state: BookFormState, pair: boolean): PaidClaim["calendars"] => ({ A: calendarClaimOf(state.person.calendar), ...(pair ? { B: calendarClaimOf(state.personB.calendar) } : {}) });
/** ORD-1 1: validate-input 몸통 paid — 달력 + 출생지(서버가 출생 시간 갈래를 판정해 답 birthTime으로 돌려준다). 출생지를 못 읽으면 달력만(지금 그대로). */
export function paidCheckClaimOf(state: BookFormState, pair: boolean): { readonly calendars: PaidClaim["calendars"]; readonly places?: PaidClaim["places"] } {
  const claim = paidClaimOf(state, pair, { adult19: false });
  return { calendars: paidCalendarsOf(state, pair), ...(claim ? { places: claim.places } : {}) };
}

/** 주문서 사람 줄(P-4b 답 1장 8): 날짜(「음력」 · 「음력(윤달)」) · 출생지 이름 · 시각(대략은 출생지 · 그날 시계 시진) · MBTI. */
export function paidReceiptLine(p: PersonInputState, now: string): string {
  const cal = calendarValueOf(p.calendar), place = decodePlace(p.birthPlace);
  const date = `${p.birthDate}${cal === "lunar" ? " 음력" : cal === "leap" ? " 음력(윤달)" : ""}`;
  const where = !place ? "" : place.kind === "unknown" ? "태어난 곳 모름" : placeLabel(place);
  const time = p.paidBirthTimeMode === "exact" ? p.birthTime : p.paidBirthTimeMode === "approximate" ? `대략 · ${paidSlotChoices(p, now).find(o => o.value === p.timeBranch)?.labelKo ?? "미확인"}` : "시간 모름";
  return [date, where, time, p.mbtiType || "MBTI 모름"].filter(Boolean).join(" · ");
}
/**
 * 주문서에 넘기는 paid 묶음: claim(json.paid — adult19는 주문서 칸이 채운다) · 사람 줄 · solarA(결제하는 사람 A의 양력 생년월일 — 만 19세 · 동의 기록 나이).
 * 출생지를 못 읽으면 null(입력 검사가 먼저 막는다).
 */
export type PaidCheckout = { readonly claim: PaidClaim; readonly people: readonly { readonly name: string; readonly line: string }[]; readonly solarA: string | null;
  /** ORD-1 2: 출생 시간 갈래 판정(validate-input 답) — 갈래 A · B 사람이 있으면 결제하기 뒤 확인 창. 없으면(판정 전 · 다른 상품) 창 없음. */
  readonly birth?: BirthTimeView | null };
export function paidCheckoutOf(state: BookFormState, pair: boolean, now: string): PaidCheckout | null {
  const claim = paidClaimOf(state, pair, { adult19: false });
  if (!claim) return null;
  return { claim, people: (pair ? [state.person, state.personB] : [state.person]).map(p => ({ name: p.name.trim(), line: paidReceiptLine(p, now) })), solarA: paidSolarDate(state.person.birthDate, state.person.calendar) };
}

/**
 * ① 측정 다녀오기: 무료 측정 시작 주소 + next(이 상품 입력으로 돌아올 길). next 칸은 무료 R6가 만든다(P-4a 답 3장) — paid는 그 칸이 있다고 보고 짠다.
 * appPath: 무료 시작 주소(mirror/02 gate.ts mirrorAppPath — 정식 공개 뒤 「/」, 그 전 「/start」). paid를 올릴 때(P4-design 7절) mirrorAppPath()를 넘긴다.
 */
export const paidMeasureHref = (productSlug: string, appPath: "/" | "/start" = "/start"): string => `${appPath}?next=${encodeURIComponent(`/report/new?product=${productSlug}`)}`;

/** 측정 상태(조회 /api/paid/measure-status 응답 → 화면). login: 비로그인(주문서에서 로그인으로 — 로그인 뒤 다시 묻는다). */
export type PaidMeasureState = { readonly state: "loading" } | { readonly state: "login" } | { readonly state: "none" } | { readonly state: "ready"; readonly mbti: string | null } | { readonly state: "error" };
export function measureStateOf(body: unknown): PaidMeasureState {
  if (!body || typeof body !== "object") return { state: "error" };
  const b = body as { ok?: unknown; login?: unknown; measured?: unknown; mbti?: unknown };
  if (b.ok !== true) return { state: "error" };
  if (b.login !== true) return { state: "login" };
  if (b.measured !== true) return { state: "none" };
  return { state: "ready", mbti: typeof b.mbti === "string" && /^[EI][NS][TF][JP]$/.test(b.mbti) ? b.mbti : null };
}
