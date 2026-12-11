/**
 * ORD-1 1 · 3 · 4(INTERP-01 §23 「출생 시간 확인」, 덕짱 12-11): 출생 시간 갈래 판정 · 결제 전 동의 검사 — 엔진(resolveBirthTimeCalculation)은 부르기만 한다.
 *  - known: 출생 시간 있음 — 정확한 시각 · 대략 시진(확인 창 없음). 대략 시진이 절기 바뀌는 칸이라 원국을 못 정하면 v5 앞쪽 검사가 지금처럼 시간을 다시 묻는다(창이 아니라 주문서 안내).
 *  - A: 시간 모름 + 엔진이 원국을 정함(6자로 푼다 — 시주 · 자미 별 자리 없음).
 *  - B: 시간 모름 + 엔진이 원국을 못 정함(절기가 바뀌는 날) → 동의하면 그날 정오(임의 기준)로 정한다.
 *  INT-4.1(INTERP-01 §25 12-12 바로잡음): 확인 창은 한 번 — 출생 시간이 빈 주문(A · B)에만. B의 시진 고르기 단계는 없다(주문서 출생 시간 칸으로 돌아가 넣는다).
 * 화면(validate-input 답 birthTime)과 결제 준비(payment-checkout/prepare)가 같은 함수를 쓴다.
 * 결제 준비는 A · B인데 그 갈래 동의가 없으면 결제 요청(주문)을 만들지 않는다(409). 동의는 갈래(A · B)와 선택이 맞고 문구 판의 그 갈래 뜻 판이 지금과 같으면 지난다 —
 *  문구 판은 기록만(BIRTH_TIME_COPY_MEANING · INTERP-01 §25 결정 4). 동의 기록은 주문 inputSnapshot.paidV1.birthTime(JSON — 열 추가 없음).
 * 지금은 신년운(annual_fortune) paid 주문에만 쓴다(BIRTH_CONFIRM_PRODUCTS). paid v1은 운영에서 꺼져 있다(PAID_V1_PRODUCTS = []).
 */
import { resolveBirthTimeCalculation } from "@/lib/saju/birthTimePrecision";
import { BIRTH_TIME_SLOT_DEFINITIONS, type ApproximateBirthTimeSlot } from "@/lib/saju/birthTimePrecisionTypes";
import type { BirthTimeCalculationContext } from "@/lib/saju/birthTimePrecisionTypes";
import { paidPolicy, type BirthPlace } from "../time/policy";
import { BIRTH_TIME_VIEW_VERSION, NOON_CLOCK, sameBirthCopyMeaning, type BirthPersonView, type BirthTimeView } from "./birthTimeCopy";
import { calendarClaimFrom, solarDateOf } from "./calendar";
import { placeOf } from "./input";

const rec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** 동의 한 건(주문에 남는 꼴). at = 결제 준비 시각(서버 시계 — 화면 시계를 믿지 않는다). */
export type BirthConsentRecord = {
  readonly branch: "A" | "B";
  /** 화면이 보여 준 문구 판(BIRTH_TIME_COPY_MEANING에 있는 판 — 기록만, 결제 준비는 뜻 판을 본다). */
  readonly copy: string;
  /** A: proceed(진행) · B: noon(진행 → 임의 기준 정오). slot은 ORD-1 판(창 안 시진 고르기)으로 받은 옛 기록만 — 이제 만들지 않는다. */
  readonly choice: "proceed" | "slot" | "noon";
  readonly slot?: ApproximateBirthTimeSlot;
  readonly at: string;
};
export const PAID_BIRTH_TIME_RECORD_VERSION = 1 as const;
export type PaidBirthTimeRecord = { readonly v: typeof PAID_BIRTH_TIME_RECORD_VERSION; readonly A?: BirthConsentRecord; readonly B?: BirthConsentRecord };

type PersonIn = { readonly birthDate?: unknown; readonly birthTime?: unknown; readonly birthTimeUnknown?: unknown; readonly approximateBirthTimeSlot?: unknown; readonly birthTimePrecision?: unknown };
type Precision = "exact" | "approximate" | "unknown";
/** 판정 한 사람(서버 안 — 화면에는 view만 보낸다). dayDecided = 시간 없이도 그날 원국이 정해지는지(대략 시진은 v5 앞쪽 검사가 그 시진으로 본다). */
type Judged = { readonly view: BirthPersonView; readonly precision: Precision; readonly slot: ApproximateBirthTimeSlot | null; readonly dayDecided: boolean };

const slotValue = (v: unknown): ApproximateBirthTimeSlot | null => BIRTH_TIME_SLOT_DEFINITIONS.find(d => d.value === v)?.value ?? null;
function precisionOf(x: PersonIn): Precision {
  if (x.birthTimeUnknown === true) return "unknown";
  const time = typeof x.birthTime === "string" ? x.birthTime.trim() : "";
  return !time && slotValue(x.approximateBirthTimeSlot) ? "approximate" : "exact";
}
const decided = (c: BirthTimeCalculationContext) => Boolean(c.confirmed.year && c.confirmed.month && c.confirmed.day);
/** 엔진이 그 입력(양력 날짜 · 출생지 정책)으로 원국을 하나로 정하는지. 엔진이 입력을 받지 않으면 null(다른 검사가 막는다). */
function decides(solar: string, place: BirthPlace, t: { readonly unknown: true } | { readonly slot: ApproximateBirthTimeSlot }): boolean | null {
  try {
    return decided(resolveBirthTimeCalculation("unknown" in t ? { birthDate: solar, birthTimeUnknown: true } : { birthDate: solar, birthTimeUnknown: false, approximateBirthTimeSlot: t.slot }, paidPolicy(place)));
  } catch { return null; }
}

/** 한 사람 판정(양력 날짜 · 출생지는 부르는 쪽이 정함). 정확한 시각은 엔진을 부르지 않는다(한 순간 = 늘 정해짐). */
export function judgeBirthPerson(id: "A" | "B", x: PersonIn, solar: string, place: BirthPlace): Judged {
  const precision = precisionOf(x), slot = precision === "approximate" ? slotValue(x.approximateBirthTimeSlot) : null;
  if (precision === "exact") return { view: { id, branch: "known" }, precision, slot, dayDecided: true };
  const dayDecided = decides(solar, place, { unknown: true });
  if (dayDecided === null) return { view: { id, branch: "known" }, precision, slot, dayDecided: true };
  // 대략 시진: 시간이 있는 주문 — 창을 띄우지 않는다(그 시진이 원국을 못 정하면 v5 앞쪽 검사가 주문서에서 시간을 다시 묻는다).
  if (precision === "approximate") return { view: { id, branch: "known" }, precision, slot, dayDecided };
  return { view: { id, branch: dayDecided ? "A" : "B" }, precision, slot, dayDecided };
}
/** 임의 기준(정오)으로 볼 사람 = 갈래 B(시간 모름 + 그날 원국을 못 정함) — v5 앞쪽 검사를 정오 사본으로 본다(noonValidationPayload). */
export const birthNoonIds = (judged: readonly Judged[]): ("A" | "B")[] => judged.filter(j => j.view.branch === "B").map(j => j.view.id);

const personsOf = (p: Record<string, unknown>): { readonly A?: PersonIn; readonly B?: PersonIn } =>
  rec(p.personA) ? { A: p.personA, ...(rec(p.personB) ? { B: p.personB } : {}) } : rec(p.person) ? { A: p.person } : {};

/**
 * 화면 입력 묶음(reportInputPayload 원본 — 음력이면 음력 날짜) + json.paid(places · calendars) → 사람마다 판정.
 * 꼴이 맞지 않으면(출생지 · 달력 · 날짜를 못 읽음) null — 판정하지 않는다(다른 검사가 같은 입력을 막는다).
 */
export async function judgeBirthTimes(payload: unknown, claim: unknown): Promise<readonly Judged[] | null> {
  if (!rec(payload) || !rec(claim) || !rec(claim.places) || !rec(claim.calendars)) return null;
  const ps = personsOf(payload), out: Judged[] = [];
  for (const id of ["A", "B"] as const) {
    const x = ps[id];
    if (!x) continue;
    const place = await placeOf(claim.places[id]), cal = calendarClaimFrom(claim.calendars[id]);
    const solar = typeof x.birthDate === "string" && cal ? solarDateOf(x.birthDate, cal) : null;
    if (!place || !solar) return null;
    out.push(judgeBirthPerson(id, x, solar, place));
  }
  return out.length ? out : null;
}
export const birthTimeViewOf = (judged: readonly Judged[]): BirthTimeView => ({ version: BIRTH_TIME_VIEW_VERSION, people: judged.map(j => j.view) });

/** 화면이 보낸 동의 한 칸(json.paid.birthTime.A · B) — 꼴만 읽는다. */
function claimOf(v: unknown): { branch: unknown; copy: unknown; choice: unknown } | null {
  return rec(v) ? { branch: v.branch, copy: v.copy, choice: v.choice } : null;
}

export type BirthGate =
  | { readonly ok: true; readonly record: PaidBirthTimeRecord | null; readonly noon: readonly ("A" | "B")[]; readonly swap: readonly ("A" | "B")[] }
  | { readonly ok: false; readonly view: BirthTimeView };
/**
 * 결제 준비 검사(ORD-1 4 · INT-4.1): 화면 판정과 같은 함수로 다시 판정하고, 갈래마다 맞는 동의가 있어야 지난다.
 *  - known: 동의가 필요 없다(기록 없음).
 *  - A: { branch A · proceed } + 문구 판의 A 뜻 판이 지금과 같음.
 *  - B: { branch B · noon } + 문구 판의 B 뜻 판이 지금과 같음 → 그 사람은 임의 기준(정오)으로 만든다(noon).
 *  문구 판은 동의 기록에 그대로 남긴다(화면이 보여 준 판). 모르는 판 · 뜻이 바뀐 판 · 갈래가 다른 답이면 거절 — 화면이 확인 창을 다시 띄울 판정(view)을 돌려준다.
 *  결제 금액 · PG · 환불은 보지 않는다.
 * swap: 갈래 B 사람 — v5 앞쪽 검사는 noonValidationPayload 사본으로 본다(paid 미리 검사 precheckPaidV1이 실제 책 재료로 다시 본다).
 */
export function gateBirthTime(judged: readonly Judged[], consent: unknown, at: Date): BirthGate {
  const c = rec(consent) ? consent : {};
  const record: { A?: BirthConsentRecord; B?: BirthConsentRecord } = {}, noon: ("A" | "B")[] = [];
  const stamp = at.toISOString();
  for (const j of judged) {
    const id = j.view.id, branch = j.view.branch, got = claimOf(c[id]);
    if (branch === "known") continue;
    const choice = branch === "A" ? "proceed" : "noon";
    if (!(got?.branch === branch && got.choice === choice && sameBirthCopyMeaning(got.copy, branch))) return { ok: false, view: birthTimeViewOf(judged) };
    record[id] = { branch, copy: got.copy as string, choice, at: stamp };
    if (branch === "B") noon.push(id);
  }
  return { ok: true, record: record.A || record.B ? { v: PAID_BIRTH_TIME_RECORD_VERSION, ...record } : null, noon, swap: birthNoonIds(judged) };
}

/**
 * v5 앞쪽 검사(normalizeReportInputPayload — 결제 준비 · validate-input)용 사본: 갈래 B 사람의 시각을 그날 정오(정확)로 바꾼다.
 * v5 검사는 원국을 못 정하면 막는데, 이 사람은 임의 기준(정오)으로 만들기로 동의했다(또는 동의를 물을 차례다). 주문에는 입력 원본을 그대로 저장한다.
 */
export function noonValidationPayload(payload: unknown, ids: readonly ("A" | "B")[]): unknown {
  if (!ids.length || !rec(payload)) return payload;
  const swap = (p: unknown) => {
    if (!rec(p)) return p;
    const out: Record<string, unknown> = { ...p, birthTime: NOON_CLOCK, birthTimeUnknown: false, birthTimePrecision: "exact" };
    delete out.approximateBirthTimeSlot;
    return out;
  };
  const key = (id: "A" | "B") => ("personA" in payload ? (id === "A" ? "personA" : "personB") : id === "A" ? "person" : null);
  const out: Record<string, unknown> = { ...payload };
  for (const id of ids) { const k = key(id); if (k && k in out) out[k] = swap(out[k]); }
  return out;
}

/** 저장된 동의 기록 꼴 확인(워커 readPaidV1Input). */
export function isPaidBirthTimeRecord(v: unknown): v is PaidBirthTimeRecord {
  if (!rec(v) || v.v !== PAID_BIRTH_TIME_RECORD_VERSION) return false;
  const one = (x: unknown) => x === undefined || (rec(x) && (x.branch === "A" || x.branch === "B") && typeof x.copy === "string" && typeof x.at === "string"
    && (x.choice === "proceed" || x.choice === "slot" || x.choice === "noon") && (x.slot === undefined || slotValue(x.slot) !== null));
  return one(v.A) && one(v.B);
}
