/**
 * ORD-1(INTERP-01 §23 「출생 시간 확인」 — 덕짱 12-11 「시간을 필수로 받지 말고 결제 전에 한 번 확인」): 결제 전 확인 창의 글 · 판 · 주고받는 꼴.
 * 화면 묶음에도 들어가는 가벼운 모듈이다 — 엔진(사주 계산)을 부르지 않는다. 갈래 판정은 서버(order/birthTime.ts)가 엔진으로 한다.
 *  - 갈래: known = 확인 창 없음(출생 시간 있음 — 정확 · 대략 시진) · A = 시간 모름(엔진이 원국을 정함 — 6자) · B = 시간 모름 + 엔진이 원국을 못 정함(절기 바뀌는 날).
 *  - INT-4.1(INTERP-01 §25 12-12 바로잡음): 창은 한 번 — 출생 시간이 빈 주문에만 묻는다. B의 시진 고르기 단계는 없다(주문서에 정확 · 대략 시간 칸이 이미 있음 — [시간 넣기]로 돌아간다).
 *  - 이번 판은 신년운(annual_fortune)만 확인 창을 띄운다(BIRTH_CONFIRM_PRODUCTS). 다른 paid 상품은 지금 그대로(B는 사전 확인이 막는다).
 *  - 문구 판(BIRTH_TIME_COPY_VERSION)은 동의 기록에 남기기만 한다. 결제 준비는 갈래와 그 갈래 문구의 뜻 판(BIRTH_TIME_COPY_MEANING)만 본다 —
 *    뜻이 같은 판으로 받은 동의는 문구가 바뀐 뒤에도 유효(배포 순간 409 고리 없음). 뜻이 바뀌는 판만 그 갈래 뜻 판을 올린다(그때만 다시 묻는다).
 */
export const BIRTH_TIME_COPY_VERSION = "int41-2026-12-12" as const;
/**
 * 문구 판 → 갈래마다 뜻 판(INT-4.1 · INTERP-01 §25 결정 4). 지난 판도 지우지 않는다(그 판으로 받은 동의를 읽어야 함).
 *  - ord1-2026-12-11: A 6자 안내 · B 시진 고르기 → 임의(정오) 안내.
 *  - int41-2026-12-12: 창 한 번 · 글 다듬음(A 「시주와 자미두수 별 자리 없이」 · B 「임의 기준(그날 정오)」) — 뜻은 같다(A 6자로 풂 · B 정오 임의 기준).
 * 문구 뜻을 바꾸면 새 판을 더하고 그 갈래 숫자를 올린다(예: B를 다른 기준 시각으로 → B: 2).
 */
export const BIRTH_TIME_COPY_MEANING: Readonly<Record<string, Readonly<Record<"A" | "B", number>>>> = {
  "ord1-2026-12-11": { A: 1, B: 1 },
  [BIRTH_TIME_COPY_VERSION]: { A: 1, B: 1 },
};
/** 받은 동의의 문구 판이 지금 판과 그 갈래 뜻이 같은지(모르는 판 = 아님 — 다시 묻는다). */
export const sameBirthCopyMeaning = (copy: unknown, branch: "A" | "B"): boolean =>
  typeof copy === "string" && Object.hasOwn(BIRTH_TIME_COPY_MEANING, copy) && BIRTH_TIME_COPY_MEANING[copy][branch] === BIRTH_TIME_COPY_MEANING[BIRTH_TIME_COPY_VERSION][branch];
/** 판정 답(validate-input · 409 몸통 birthTime)의 꼴 판 — 문구 판과 따로(문구만 바뀌면 그대로). B에 시진 칸이 빠진 INT-4.1 꼴 = 2. */
export const BIRTH_TIME_VIEW_VERSION = 2 as const;
/** 결제 전 확인 창을 띄우는 상품(서버 결제 준비 · 사전 확인과 같은 목록). */
export const BIRTH_CONFIRM_PRODUCTS: readonly string[] = ["annual_fortune"];
export const birthConfirmProduct = (productKey: string): boolean => BIRTH_CONFIRM_PRODUCTS.includes(productKey);
/** 임의 기준 시각(그날 정오 — 출생지 시계). 기둥을 정하는 데만 쓰고 시주는 만들지 않는다. */
export const NOON_CLOCK = "12:00" as const;

export const BIRTH_TIME_COPY = {
  title: "결제 전 확인",
  /** 덕짱 문구 그대로(INTERP-01 §25 12-12). */
  a: "출생 시간이 없어 시주와 자미두수 별 자리 없이 풀어요. 진행할까요?",
  /** 임의 확인 글 — 「임의」는 화면이 굵고 조금 크게(가운데 조각). 이어 붙이면 덕짱 문구 그대로(INTERP-01 §25 12-12). */
  bNoon: ["출생 시간이 없어 원국을 ", "임의", " 기준(그날 정오)으로 계산해요. 실제와 다를 수 있어요. 진행할까요?"] as const,
  enterTime: "시간 넣기",
  proceed: "진행",
  close: "확인 창 닫기",
} as const;
/** 결제 준비가 동의 기록이 없어서(또는 뜻 판이 달라서) 결제 요청을 만들지 않았을 때(PAID_BIRTH_TIME_CONFIRM_REQUIRED — 화면에 그대로 보인다). */
export const BIRTH_TIME_CONFIRM_MESSAGE = "출생 시간 확인이 다시 필요해요. 결제는 진행되지 않았어요. 결제하기를 다시 눌러 주세요.";
export const BIRTH_TIME_CONFIRM_CODE = "PAID_BIRTH_TIME_CONFIRM_REQUIRED" as const;

export type BirthBranch = "known" | "A" | "B";
/** 사람 하나의 판정(서버 → 화면). 확인 창은 A · B만 — 글 한 번 · [시간 넣기] [진행]. */
export type BirthPersonView = { readonly id: "A" | "B"; readonly branch: BirthBranch };
export type BirthTimeView = { readonly version: typeof BIRTH_TIME_VIEW_VERSION; readonly people: readonly BirthPersonView[] };
/** 화면 → 결제 준비(json.paid.birthTime). copy = 화면이 보여 준 문구 판(기록만). choice: A = proceed · B = noon(임의 기준 정오). */
export type BirthConsentClaim = { readonly branch: "A" | "B"; readonly copy: string; readonly choice: "proceed" | "noon" };
export type BirthConsentClaims = Partial<Record<"A" | "B", BirthConsentClaim>>;
/** validate-input 답 birthTime 꼴 확인(화면 — 모르는 꼴이면 판정 없음으로 본다). */
export function isBirthTimeView(v: unknown): v is BirthTimeView {
  if (!v || typeof v !== "object") return false;
  const x = v as { version?: unknown; people?: unknown };
  return x.version === BIRTH_TIME_VIEW_VERSION && Array.isArray(x.people) && x.people.every(p => !!p && typeof p === "object" && ((p as { id?: unknown }).id === "A" || (p as { id?: unknown }).id === "B")
    && ["known", "A", "B"].includes(String((p as { branch?: unknown }).branch)));
}
/** 확인이 필요한 사람(A · B 갈래). */
export const askedPeople = (v: BirthTimeView | null | undefined): readonly (BirthPersonView & { readonly branch: "A" | "B" })[] =>
  (v?.people ?? []).filter((p): p is BirthPersonView & { readonly branch: "A" | "B" } => p.branch !== "known");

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
