/**
 * ORD-1(INTERP-01 §23 「출생 시간 확인」 — 덕짱 12-11 「시간을 필수로 받지 말고 결제 전에 한 번 확인」): 결제 전 확인 창의 글 · 판 · 주고받는 꼴.
 * 화면 묶음에도 들어가는 가벼운 모듈이다 — 엔진(사주 계산)을 부르지 않는다. 갈래 판정은 서버(order/birthTime.ts)가 엔진으로 한다.
 *  - 갈래: known = 출생 시간 있음(정확 · 엔진이 정하는 대략 시진) · A = 시간 모름(엔진이 원국을 정함 — 6자) · B = 시간 모름(또는 그 시진으로도) + 엔진이 원국을 못 정함(절기 바뀌는 날).
 *  - 이번 판은 신년운(annual_fortune)만 확인 창을 띄운다(BIRTH_CONFIRM_PRODUCTS). 다른 paid 상품은 지금 그대로(B는 사전 확인이 막는다).
 *  - 문구 판(BIRTH_TIME_COPY_VERSION)이 바뀌면 그 전 판으로 받은 동의는 결제 준비가 받지 않는다(다시 묻는다).
 */
export const BIRTH_TIME_COPY_VERSION = "ord1-2026-12-11" as const;
/** 결제 전 확인 창을 띄우는 상품(서버 결제 준비 · 사전 확인과 같은 목록). */
export const BIRTH_CONFIRM_PRODUCTS: readonly string[] = ["annual_fortune"];
export const birthConfirmProduct = (productKey: string): boolean => BIRTH_CONFIRM_PRODUCTS.includes(productKey);
/** 임의 기준 시각(그날 정오 — 출생지 시계). 기둥을 정하는 데만 쓰고 시주는 만들지 않는다. */
export const NOON_CLOCK = "12:00" as const;

export const BIRTH_TIME_COPY = {
  title: "결제 전 확인",
  a: "출생 시간을 넣지 않으면 태어난 시(시주)와 자미두수의 별 자리 없이 풀어요. 그 부분은 일반적인 설명으로 바뀌어요. 이대로 진행할까요?",
  bSlot: "태어난 날이 절기가 바뀌는 날이에요. 대략 몇 시쯤인지 고르면 더 정확해요.",
  /** 임의 확인 글 — 「임의」는 화면이 굵고 조금 크게(가운데 조각). 이어 붙이면 덕짱 문구 그대로. */
  bNoon: ["태어난 날이 절기가 바뀌는 날이라, 출생 시간이 없으면 원국을 ", "임의", " 기준(그날 정오)으로 정해 계산해요. 실제 원국과 다를 수 있어요. 이대로 진행할까요?"] as const,
  slotLabel: "대략적인 시간대",
  slotPlaceholder: "시간대 선택",
  /** 엔진이 그 시진으로도 정하지 못하는 칸(시진 안에서 절기가 바뀜) — 고를 수 없게 하고 이름 뒤에 붙인다. */
  slotBoundary: " (이 시간대 안에서 절기가 바뀌어요)",
  slotHint: "절기가 바뀌는 시간대는 정확한 시각이 있어야 정해져요.",
  enterTime: "출생 시간 넣기",
  proceed: "이대로 진행",
  slotProceed: "이 시간대로 진행",
  unknown: "모르겠어요",
  close: "확인 창 닫기",
} as const;
/** 결제 준비가 동의 기록이 없어서(또는 판이 달라서) 결제 요청을 만들지 않았을 때(PAID_BIRTH_TIME_CONFIRM_REQUIRED — 화면에 그대로 보인다). */
export const BIRTH_TIME_CONFIRM_MESSAGE = "출생 시간 확인이 다시 필요해요. 결제는 진행되지 않았어요. 결제하기를 다시 눌러 주세요.";
export const BIRTH_TIME_CONFIRM_CODE = "PAID_BIRTH_TIME_CONFIRM_REQUIRED" as const;

export type BirthBranch = "known" | "A" | "B";
/** 사람 하나의 판정(서버 → 화면). B만 시진 칸(출생지 · 그날 시계 이름 · 엔진이 그 시진으로 정하는지)과 입력한 시진(대략인데 못 정할 때). */
export type BirthPersonView =
  | { readonly id: "A" | "B"; readonly branch: "known" }
  | { readonly id: "A" | "B"; readonly branch: "A" }
  | { readonly id: "A" | "B"; readonly branch: "B"; readonly slots: readonly { readonly value: string; readonly labelKo: string; readonly decides: boolean }[]; readonly inputSlot: string | null };
export type BirthTimeView = { readonly version: typeof BIRTH_TIME_COPY_VERSION; readonly people: readonly BirthPersonView[] };
/** 화면 → 결제 준비(json.paid.birthTime). choice: A = proceed · B = noon(임의 정오) 또는 slot(고른 시진 — 그 시진으로 주문 입력이 바뀐다). */
export type BirthConsentClaim = { readonly branch: "A" | "B"; readonly copy: string; readonly choice: "proceed" | "noon" | "slot"; readonly slot?: string };
export type BirthConsentClaims = Partial<Record<"A" | "B", BirthConsentClaim>>;
/** validate-input 답 birthTime 꼴 확인(화면 — 모르는 꼴이면 판정 없음으로 본다). */
export function isBirthTimeView(v: unknown): v is BirthTimeView {
  if (!v || typeof v !== "object") return false;
  const x = v as { version?: unknown; people?: unknown };
  return x.version === BIRTH_TIME_COPY_VERSION && Array.isArray(x.people) && x.people.every(p => !!p && typeof p === "object" && ((p as { id?: unknown }).id === "A" || (p as { id?: unknown }).id === "B")
    && (["known", "A"].includes(String((p as { branch?: unknown }).branch)) || ((p as { branch?: unknown }).branch === "B" && Array.isArray((p as { slots?: unknown }).slots))));
}
/** 확인이 필요한 사람(A · B 갈래). */
export const askedPeople = (v: BirthTimeView | null | undefined): readonly Extract<BirthPersonView, { branch: "A" | "B" }>[] =>
  (v?.people ?? []).filter((p): p is Extract<BirthPersonView, { branch: "A" | "B" }> => p.branch !== "known");

/** 결과지(코드 표) 원국 아래 줄 · 13장 만든 방법 · 2장 표시(임의 기준 책). 결과지 줄은 해요체, 13장은 니다체. */
export const NOON_LINES = {
  /** 결과지 만세력 아래 계산 기준 줄(time chartLines — 「계산 기준: 」 꼴). */
  chart: "계산 기준: 그날 정오(임의 기준) — 출생 시간이 없어 기둥만 정오로 정했어요(시주 없음)",
  /** 결과지 둘째 줄: 절기 날 · 대운 · 채움 가정. */
  note: "태어난 날이 절기가 바뀌는 날이라, 실제 원국과 다를 수 있어요. 대운 · 채움도 이 기준으로 셈한 가정이에요.",
  /** 13장 만든 방법(니다체 — 덕짱 문구 그대로). */
  made: "출생 시간이 없어 그날 정오를 기준으로 원국을 정했습니다. 이날은 절기가 바뀌는 날이라 실제와 다를 수 있습니다.",
  /** 13장 명리 기준 줄 뒤에 붙는 한 문장(니다체). */
  madeMyeongri: "이 책의 대운과 채움은 그 기준으로 계산한 가정입니다.",
  /** 2장 단계 옆 낱말 · 근거 접기 줄. */
  meta: "정오 가정",
  why: "가정 — 출생 시간이 없어 그날 정오를 기준으로 정한 원국 · 대운입니다",
  /** 브리프 계산 값 꼬리(작가에게 주는 사실). */
  brief: "가정 — 출생 시간이 없어 그날 정오 기준 원국",
} as const;
/** 저장된 결과지가 임의 기준(정오) 책인지 — 결과지 줄 하나로 정한다(화면 · 검사 · 브리프가 같은 판정). */
export const isNoonSheet = (sheet: readonly string[]): boolean => sheet.includes(`> ${NOON_LINES.chart}`);
