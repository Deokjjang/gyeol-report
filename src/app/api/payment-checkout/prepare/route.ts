import { consentLayoutMatchesBuyer, createCheckoutConsentEvidence, getCheckoutAgeGateStatus, type CheckoutConsentEvidence } from "../../../../lib/payment/checkoutConsent";
import { createAnnualCommerceAcceptance } from "../../../../lib/payment/annualPurchasePolicy";
import { normalizeReportInputPayload } from "../../../../lib/report-generation/reportInputAdapter";
import { birthTimeUncertaintyNotice } from "../../../../lib/saju/birthTimeUncertaintyNotice";
import { randomUUID } from "node:crypto";

import { NextRequest, NextResponse } from "next/server";
import { accountPublicEnabled } from "../../../../lib/account/gate";
import { isPublicSameOrigin } from "../../../../lib/account/origin";
import { bookExperiencePublicEnabled } from "../../../../lib/book/publicGate";
import { productOnSale, SALES_CLOSED_CODE, SALES_CLOSED_MESSAGE, SALES_PAUSED_CODE } from "../../../../lib/ops/config";
import { salesPauseNotice } from "../../../../lib/ops/salesPause";
import { isPaidV1Product, PAID_V1_BINDING } from "../../../../lib/paid/flags";
import { PAID_LUNAR_INVALID_MESSAGE, solarPayloadOf } from "../../../../lib/paid/order/calendar";
import { BIRTH_TIME_CONFIRM_CODE, BIRTH_TIME_CONFIRM_MESSAGE, birthConfirmProduct } from "../../../../lib/paid/order/birthTimeCopy";

import type { PaymentCheckoutSessionDraft } from "../../../../lib/payment/paymentCheckoutSessionTypes";
import { preparePaymentCheckoutSession } from "../../../../lib/payment/paymentCheckoutSessionBoundary";
import { createPaymentOrderDraft } from "../../../../lib/payment/paymentOrderBoundary";
import type { PaymentOrderRecord } from "../../../../lib/payment/paymentOrderPersistenceTypes";
import { createPaymentOrderPersistenceRuntime } from "../../../../lib/payment/paymentOrderRuntime";
import type { TossCheckoutRequestDraft } from "../../../../lib/payment/tossCheckoutRequestTypes";
import { prepareTossCheckoutRequest } from "../../../../lib/payment/tossCheckoutRequestAdapter";

type ReadyPaymentOrderView = {
  readonly paymentOrderId: PaymentOrderRecord["paymentOrderId"];
  readonly productType: PaymentOrderRecord["productType"];
  readonly provider: PaymentOrderRecord["provider"];
  readonly amount: PaymentOrderRecord["amount"];
  readonly currency: PaymentOrderRecord["currency"];
  readonly status: "ready";
  readonly providerOrderId: PaymentOrderRecord["providerOrderId"];
  readonly createdAt: PaymentOrderRecord["createdAt"];
  readonly updatedAt: PaymentOrderRecord["updatedAt"];
};

type CheckoutPrepareRouteErrorCode =
  | "PAYMENT_CHECKOUT_INVALID_REQUEST"
  | "PAYMENT_CHECKOUT_UNAVAILABLE"
  | typeof SALES_CLOSED_CODE
  | typeof SALES_PAUSED_CODE
  | "PROFILE_REQUIRED"
  | "LOGIN_REQUIRED";

const tossClientKeyEnv = "NEXT_PUBLIC_TOSS_PAYMENTS_CLIENT_KEY";
const tossSecretKeyEnv = "TOSS_PAYMENTS_SECRET_KEY";
const tossConfirmApiEnabledEnv = "TOSS_CONFIRM_API_ENABLED";
const tossAllowLocalhostRedirectsEnv = "TOSS_ALLOW_LOCALHOST_REDIRECTS";
const defaultProductType = "saju_mbti_full";
const invalidRequestMessage = "결제 요청 정보가 올바르지 않습니다.";
const createFailedMessage =
  "결제창을 시작하지 못했습니다. 잠시 후 다시 시도해 주세요.";
const tossCheckoutConfigMissingMessage =
  "결제창을 시작하지 못했습니다. 잠시 후 다시 시도해 주세요.";
const jsonResponseHeaders = {
  "content-type": "application/json; charset=utf-8",
} as const;

function createErrorResponse(
  code: CheckoutPrepareRouteErrorCode,
  message: string,
  status: number,
  extra?: Record<string, unknown>,
): NextResponse {
  return NextResponse.json(
    {
      ok: false,
      error: {
        code,
        message,
      },
      ...extra,
    },
    {
      status,
      headers: jsonResponseHeaders,
    },
  );
}

function isJsonObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isClientInputError(code: string): boolean {
  return (
    code === "PAYMENT_PRODUCT_UNSUPPORTED" ||
    code === "PAYMENT_PRODUCT_NOT_PURCHASABLE" ||
    code === "PAYMENT_ORDER_INVALID_PROVIDER" ||
    code === "PAYMENT_ORDER_INVALID_INPUT"
  );
}

function isProductionCheckoutAvailable(provider?: unknown): boolean {
  if (process.env.NODE_ENV !== "production") return true;

  const infrastructureReady =
    process.env.PAID_REPORT_RELIABILITY_ENABLED === "1" &&
    isNonEmptyString(process.env.SUPABASE_SERVICE_ROLE_KEY) &&
    isNonEmptyString(process.env.CRON_SECRET) &&
    isNonEmptyString(process.env.REPORT_ADMIN_SECRET);
  const providerReady =
    provider !== "toss" || process.env[tossConfirmApiEnabledEnv] === "1";

  return infrastructureReady && providerReady;
}

function createProviderOrderId(): string {
  return `provider_order_${randomUUID()}`;
}

function mapRecordToReadyOrderView(record: PaymentOrderRecord): ReadyPaymentOrderView {
  return {
    paymentOrderId: record.paymentOrderId,
    productType: record.productType,
    provider: record.provider,
    amount: record.amount,
    currency: record.currency,
    status: "ready",
    providerOrderId: record.providerOrderId,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

function createReadyPaymentOrderRecord(input: {
  readonly productType: unknown;
  readonly provider: unknown;
  readonly inputSnapshot: unknown;
  readonly providerOrderId: string;
  readonly acceptedAt: Date;
}):
  | {
      readonly ok: true;
      readonly record: PaymentOrderRecord;
    }
  | {
      readonly ok: false;
      readonly code: string;
    } {
  const draftResult = createPaymentOrderDraft({
    productType: input.productType,
    provider: input.provider,
    inputSnapshot: input.inputSnapshot,
    nowIso: input.acceptedAt.toISOString(),
  });

  if (!draftResult.ok) {
    return {
      ok: false,
      code: draftResult.error.code,
    };
  }

  const createdAt = draftResult.order.createdAt;

  return {
    ok: true,
    record: {
      ...draftResult.order,
      providerPaymentId: null,
      providerOrderId: input.providerOrderId,
      reportId: null,
      reportGenerationStatus: "not_started",
      updatedAt: createdAt,
      requestedAt: createdAt,
      paidAt: null,
      failedAt: null,
      canceledAt: null,
      refundedAt: null,
      deletedAt: null,
    },
  };
}

function mapReadyOrderForResponse(order: ReadyPaymentOrderView): ReadyPaymentOrderView {
  return {
    paymentOrderId: order.paymentOrderId,
    productType: order.productType,
    provider: order.provider,
    amount: order.amount,
    currency: order.currency,
    status: order.status,
    providerOrderId: order.providerOrderId,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
}

function mapProviderPayloadForResponse(
  payload: PaymentCheckoutSessionDraft["providerPayload"],
): PaymentCheckoutSessionDraft["providerPayload"] {
  if (payload.provider === "toss") {
    return {
      provider: payload.provider,
      orderId: payload.orderId,
      orderName: payload.orderName,
      amount: payload.amount,
      currency: payload.currency,
      customerNameLabel: payload.customerNameLabel,
    };
  }

  return {
    provider: payload.provider,
    partnerOrderId: payload.partnerOrderId,
    itemName: payload.itemName,
    quantity: payload.quantity,
    totalAmount: payload.totalAmount,
    currency: payload.currency,
  };
}

function mapCheckoutSessionForResponse(
  session: PaymentCheckoutSessionDraft,
): PaymentCheckoutSessionDraft {
  return {
    paymentOrderId: session.paymentOrderId,
    providerOrderId: session.providerOrderId,
    productType: session.productType,
    productLabelKo: session.productLabelKo,
    provider: session.provider,
    amount: session.amount,
    currency: session.currency,
    status: session.status,
    checkoutMode: session.checkoutMode,
    providerPayload: mapProviderPayloadForResponse(session.providerPayload),
  };
}

function createSuccessBody(
  order: ReadyPaymentOrderView,
  session: PaymentCheckoutSessionDraft,
  tossCheckoutRequest?: TossCheckoutRequestDraft,
): {
  readonly ok: true;
  readonly paymentOrder: ReadyPaymentOrderView;
  readonly checkoutSession: PaymentCheckoutSessionDraft;
  readonly tossCheckoutRequest?: TossCheckoutRequestDraft;
} {
  const body: {
    readonly ok: true;
    readonly paymentOrder: ReadyPaymentOrderView;
    readonly checkoutSession: PaymentCheckoutSessionDraft;
  } = {
    ok: true,
    paymentOrder: mapReadyOrderForResponse(order),
    checkoutSession: mapCheckoutSessionForResponse(session),
  };

  if (tossCheckoutRequest === undefined) {
    return body;
  }

  return {
    ...body,
    tossCheckoutRequest,
  };
}

function createOptionalTossCheckoutRequest(
  session: PaymentCheckoutSessionDraft,
  requestUrl: string,
  verifiedOrderAmount?: number,
):
  | {
      readonly ok: true;
      readonly draft?: TossCheckoutRequestDraft;
    }
  | {
      readonly ok: false;
      readonly response: NextResponse;
    } {
  if (session.provider !== "toss") {
    return { ok: true };
  }

  const clientKey = process.env[tossClientKeyEnv];
  const secretKey = process.env[tossSecretKeyEnv];
  const requestOrigin = new URL(requestUrl).origin;
  const successUrl = new URL("/payments/toss/success", requestOrigin).toString();
  const failUrl = new URL("/payments/toss/fail", requestOrigin).toString();
  const requestHostname = new URL(requestOrigin).hostname;
  const isLocalhostRedirect =
    requestHostname === "localhost" || requestHostname === "127.0.0.1";

  if (
    !isNonEmptyString(clientKey) ||
    !isNonEmptyString(secretKey)
  ) {
    return {
      ok: false,
      response: createErrorResponse(
        "PAYMENT_CHECKOUT_UNAVAILABLE",
        tossCheckoutConfigMissingMessage,
        500,
      ),
    };
  }

  const tossResult = prepareTossCheckoutRequest({
    checkoutSession: session,
    clientKey,
    successUrl,
    failUrl,
    allowLocalhostRedirects:
      isLocalhostRedirect || process.env[tossAllowLocalhostRedirectsEnv] === "1",
  }, verifiedOrderAmount);

  if (!tossResult.ok) {
    return {
      ok: false,
      response: createErrorResponse(
        "PAYMENT_CHECKOUT_UNAVAILABLE",
        tossCheckoutConfigMissingMessage,
        500,
      ),
    };
  }

  return {
    ok: true,
    draft: tossResult.draft,
  };
}

export async function POST(request: Request): Promise<NextResponse> {
  if (accountPublicEnabled() && !isPublicSameOrigin(request)) return new NextResponse(null, { status: 403 });
  if (!isProductionCheckoutAvailable()) {
    return createErrorResponse("PAYMENT_CHECKOUT_UNAVAILABLE", "현재 결제를 준비 중입니다. 잠시 후 다시 확인해 주세요.", 503);
  }
  let json: unknown;

  try {
    json = await request.json();
  } catch {
    return createErrorResponse(
      "PAYMENT_CHECKOUT_INVALID_REQUEST",
      invalidRequestMessage,
      400,
    );
  }

  if (!isJsonObject(json)) {
    return createErrorResponse(
      "PAYMENT_CHECKOUT_INVALID_REQUEST",
      invalidRequestMessage,
      400,
    );
  }

  if (typeof json.provider !== "string") {
    return createErrorResponse(
      "PAYMENT_CHECKOUT_INVALID_REQUEST",
      invalidRequestMessage,
      400,
    );
  }

  if (!isProductionCheckoutAvailable(json.provider)) {
    return createErrorResponse(
      "PAYMENT_CHECKOUT_UNAVAILABLE",
      "현재 결제를 준비 중입니다. 잠시 후 다시 확인해 주세요.",
      503,
    );
  }

  // P6d-ops 1 → AM2-14 5부: 판매 시작 전(대운·세운, 코드 상수 시각)이면 결제를 시작하지 않는다.
  if (!productOnSale(json.productType ?? defaultProductType)) {
    return createErrorResponse(SALES_CLOSED_CODE, SALES_CLOSED_MESSAGE, 409);
  }
  // W3 P0: 4종 판매 중지(DB 스위치) — 결제를 시작하지 않는다. 못 읽으면 판매를 계속한다.
  // W4 Q0: 문구는 멈춘 이유대로(AI 장애·연결 오류 = 「AI 서버 점검」, 그 밖 = 기존 문구).
  const pausedNotice = await salesPauseNotice();
  if (pausedNotice) {
    return createErrorResponse(SALES_PAUSED_CODE, pausedNotice, 409);
  }

  if (!isJsonObject(json.inputSnapshot)) {
    return createErrorResponse(
      "PAYMENT_CHECKOUT_INVALID_REQUEST",
      invalidRequestMessage,
      400,
    );
  }

  // One server clock for validation and durable acceptance, even across midnight.
  const acceptedAt = new Date();
  const inputSnapshot = { ...json.inputSnapshot };
  delete inputSnapshot.annualCommerceAcceptance;
  delete inputSnapshot.consentEvidence;
  // Fulfillment version is server-owned, frozen with the purchase, and cannot
  // be selected by a query, cookie or caller-provided snapshot field.
  delete inputSnapshot.bookGeneration;
  if (bookExperiencePublicEnabled()) inputSnapshot.bookGeneration = { version: "v4", evaluatedAt: acceptedAt.toISOString() };
  // P3-4: paid v1 상품(코드 상수 PAID_V1_PRODUCTS — 지금 빈 배열이라 운영에서는 늘 false)만 아래 paid 갈래를 지난다.
  const paidV1Product = isPaidV1Product(String(json.productType ?? defaultProductType));
  const paidClaim = paidV1Product && isJsonObject(json.paid) ? json.paid : null;
  // P-4c(P-4b 답 1장 4): paid는 json.paid.calendars로 양력으로 바꾼 날짜를 앞쪽 검사(아래 normalizeReportInputPayload · 나이)에 쓴다. 주문에는 입력 그대로(음력 날짜) 저장한다.
  const solarView = paidClaim ? solarPayloadOf(inputSnapshot.reportInputPayload, paidClaim) : null;
  if (solarView && !solarView.ok) return createErrorResponse("PAID_LUNAR_DATE_INVALID" as CheckoutPrepareRouteErrorCode, PAID_LUNAR_INVALID_MESSAGE, 400);
  // ORD-1 4(INTERP-01 §23): 출생 시간 확인 — paid 신년운은 화면과 같은 판정(order/birthTime.ts)을 다시 하고, 갈래 A · B인데 그 갈래 동의가 없으면
  // 결제 요청(주문)을 만들지 않는다(409 · 확인 창을 다시 띄울 판정). 지나면 동의 기록은 paidV1.birthTime으로 주문에 남고, 절기 날 사람은 v5 앞쪽 검사를 정오 사본으로 본다.
  let birthTimeRecord: import("../../../../lib/paid/order/birthTime").PaidBirthTimeRecord | null = null;
  let checked: unknown = solarView?.ok ? solarView.payload : inputSnapshot.reportInputPayload;
  if (paidClaim && birthConfirmProduct(String(json.productType ?? defaultProductType))) {
    const { gateBirthTime, judgeBirthTimes, noonValidationPayload } = await import("../../../../lib/paid/order/birthTime");
    const judged = await judgeBirthTimes(inputSnapshot.reportInputPayload, paidClaim);
    if (judged) {
      const gate = gateBirthTime(judged, paidClaim.birthTime, acceptedAt);
      if (!gate.ok) return createErrorResponse(BIRTH_TIME_CONFIRM_CODE as CheckoutPrepareRouteErrorCode, BIRTH_TIME_CONFIRM_MESSAGE, 409, { birthTime: gate.view });
      birthTimeRecord = gate.record; checked = noonValidationPayload(checked, gate.swap);
    }
  }
  // Production must reject unfulfillable inputs before any payment is launched.
  {
    const normalized = normalizeReportInputPayload(checked, { now: () => acceptedAt });
    if (!normalized.ok || normalized.value.productKey !== (json.productType ?? defaultProductType)) {
      const message = !normalized.ok && normalized.birthTimeContext
        ? birthTimeUncertaintyNotice(normalized.birthTimeContext)?.message ?? "출생시간 범위에 따라 원국이 달라집니다. 시간을 더 구체적으로 확인해 주세요."
        : "출생시간을 포함한 리포트 입력 정보를 확인해 주세요.";
      return createErrorResponse("PAYMENT_CHECKOUT_INVALID_REQUEST", message, 400);
    }
    // Age follows the existing UI's purchaser basis: person / compatibility person A.
    // P-4c(P-4b 답 2장 a): paid도 결제하는 사람 = A(양력으로 바꾼 날) 기준. paid 상품은 만 19세 미만이면 여기서 막는다(법정대리인 길 없음 — 입력 검사가 결제일로 다시 센다).
    const birthDate = normalized.value.kind === "compatibility" ? normalized.value.personA.birthDate : normalized.value.person.birthDate;
    if (paidV1Product && getCheckoutAgeGateStatus(birthDate, acceptedAt) !== "adult") {
      const { PAID_INPUT_MESSAGES } = await import("../../../../lib/paid/order/input");
      return createErrorResponse("PAID_ADULT_ONLY" as CheckoutPrepareRouteErrorCode, PAID_INPUT_MESSAGES.PAID_ADULT_ONLY, 400);
    }
    const consentEvidence = createCheckoutConsentEvidence(json.consent, birthDate, acceptedAt);
    if (!consentEvidence) return createErrorResponse("PAYMENT_CHECKOUT_INVALID_REQUEST", "필수 항목을 확인해 주세요.", 400);
    inputSnapshot.consentEvidence = consentEvidence;
    if (normalized.value.kind === "annualFortune") {
      inputSnapshot.annualCommerceAcceptance = createAnnualCommerceAcceptance(
        Number(normalized.value.productOptions.selectedYear), acceptedAt,
      );
    }
  }

  const readyOrderRecordResult = createReadyPaymentOrderRecord({
    productType: json.productType ?? defaultProductType,
    provider: json.provider,
    inputSnapshot,
    acceptedAt,
    providerOrderId: createProviderOrderId(),
  });

  if (!readyOrderRecordResult.ok) {
    const isInvalidRequest = isClientInputError(readyOrderRecordResult.code);

    return createErrorResponse(
      isInvalidRequest
        ? "PAYMENT_CHECKOUT_INVALID_REQUEST"
        : "PAYMENT_CHECKOUT_UNAVAILABLE",
      isInvalidRequest ? invalidRequestMessage : createFailedMessage,
      isInvalidRequest ? 400 : 500,
    );
  }

  // P6d-ops 2·3: 구매자. 입력 검증 뒤, 주문을 쓰기 전에 확인한다. 회원은 가입 정보가 있어야 한다(없으면 정보 화면). P 추가 A: 비회원 결제 없음(LOGIN_REQUIRED 401).
  const opsModule = await import("../../../../lib/ops/store");
  const ops = opsModule.createOpsStores();
  let buyer: import("../../../../lib/ops/orders/buyer").Buyer;
  {
    const { resolveBuyer, accountPortFor } = await import("../../../../lib/ops/orders/buyer");
    const { createAccountPort } = await import("../../../../lib/account/supabase");
    const resolved = await resolveBuyer(request, json.buyer, { port: accountPublicEnabled() ? accountPortFor(request, createAccountPort) : null, account: ops.account });
    if (!resolved.ok) return createErrorResponse(resolved.code as CheckoutPrepareRouteErrorCode, resolved.message, resolved.status);
    buyer = resolved.buyer;
  }
  // 배포 명령 0-3: 회원 배치 주문서(약관·개인정보 = 가입 동의, 주문서 칸 없음)인데 서버가 본 구매자가 회원이 아니면 받지 않는다(주문 쓰기 전).
  if (!consentLayoutMatchesBuyer(inputSnapshot.consentEvidence as CheckoutConsentEvidence, buyer.userId !== null)) {
    return createErrorResponse("PAYMENT_CHECKOUT_INVALID_REQUEST", "필수 항목을 확인해 주세요.", 400);
  }

  // AM2-14 4부 세운 → 대운 반값(가격은 여기 서버에서만): 회원 계정에 안 쓴 자격(결제된 · 환불 없는 세운 2027 주문 1건마다 1회)이 있으면 저장 금액 = 대운 정가 × 0.5.
  // 화면이 보낸 금액은 쓰지 않는다. 예약하지 않는다 — 자격은 승인 직전 문(confirm salesGate)에서 원자로 소진한다(majorDiscount.ts).
  // 화면이 반값을 보여 주고 보낸 주문(discountFrom)인데 지금 자격이 없으면 정가로 바꾸지 않고 알린다(화면 금액과 다른 결제창을 열지 않는다).
  let discountAmount: number | undefined;
  let orderRecord = readyOrderRecordResult.record;
  // P3-4 paid v1: 측정 · 출생지 · 초대 · 만 19세 · 미리 검사(답 5, 호출 0)를 지나야 주문을 쓴다. 주문 묶음은 서버가 정한다(bookGeneration "paid-v1" + paidV1).
  let paidV1Input: import("../../../../lib/paid/order/input").PaidV1Input | null = null;
  if (paidV1Product) {
    const { preparePaidV1 } = await import("../../../../lib/paid/order/prepare");
    const r = await preparePaidV1({ claim: paidClaim, payload: inputSnapshot.reportInputPayload as import("../../../../lib/report-generation/reportInputTypes").ReportInputPayload, buyerId: buyer.userId, at: acceptedAt, db: ops.db, birthTime: birthTimeRecord });
    if (!r.ok) return createErrorResponse(r.code as CheckoutPrepareRouteErrorCode, r.message, r.status);
    paidV1Input = r.paidV1;
    orderRecord = { ...orderRecord, inputSnapshot: { ...orderRecord.inputSnapshot, paidV1: r.paidV1, bookGeneration: { version: PAID_V1_BINDING, evaluatedAt: acceptedAt.toISOString() } } };
  }
  if ((json.productType ?? defaultProductType) === "major_fortune" && buyer.userId) {
    const { createHalfPort, quoteHalf } = await import("../../../../lib/payment/majorDiscount");
    const q = await quoteHalf(createHalfPort(ops.db), { userId: buyer.userId, from: typeof json.discountFrom === "string" ? json.discountFrom : null });
    if (q.ok) { orderRecord = { ...orderRecord, amount: q.amount }; discountAmount = q.amount; }
    else if (typeof json.discountFrom === "string" && json.discountFrom) return createErrorResponse("MAJOR_DISCOUNT_UNAVAILABLE" as CheckoutPrepareRouteErrorCode, q.message, 409);
  }

  const orderRuntime = createPaymentOrderPersistenceRuntime();
  const createOrderResult = await orderRuntime.create(
    orderRecord,
  );

  if (!createOrderResult.ok) {
    return createErrorResponse(
      "PAYMENT_CHECKOUT_UNAVAILABLE",
      createFailedMessage,
      500,
    );
  }

  // P3-4 paid v1 궁합: 초대를 이 주문에 묶는다(used). 묶지 못하면 결제창을 열지 않는다(주문은 결제 전 상태로 남는다).
  if (paidV1Input?.partner) {
    const { bindPaidInvite, PAID_INVITE_MESSAGE } = await import("../../../../lib/paid/order/prepare");
    const bound = await bindPaidInvite(ops.db, { input: paidV1Input, paymentOrderId: createOrderResult.value.paymentOrderId });
    if (!bound.ok) return createErrorResponse(bound.code as CheckoutPrepareRouteErrorCode, PAID_INVITE_MESSAGE, 409);
  }

  const readyOrder = mapRecordToReadyOrderView(createOrderResult.value);
  const checkoutResult = preparePaymentCheckoutSession(readyOrder, discountAmount);

  if (!checkoutResult.ok) {
    return createErrorResponse(
      "PAYMENT_CHECKOUT_UNAVAILABLE",
      createFailedMessage,
      500,
    );
  }

  const tossCheckoutRequestResult = createOptionalTossCheckoutRequest(
    checkoutResult.session,
    request.url,
    discountAmount,
  );

  if (!tossCheckoutRequestResult.ok) {
    return tossCheckoutRequestResult.response;
  }

  // P6d-ops 3: 주문 기록(계정·구매자·결제 전 고지 버전)과 짧은 주문코드. 토스 요청에 구매자·주문코드를 싣는다.
  const { CHECKOUT_NOTICE_VERSION } = await import("../../../../lib/ops/orders/buyer");
  const attached = await ops.order.call("attach", { paymentOrderId: readyOrder.paymentOrderId, userId: buyer.userId, name: buyer.name, email: buyer.email, phone: buyer.phone, noticeVersion: CHECKOUT_NOTICE_VERSION });
  if (!attached.ok || typeof attached.orderCode !== "string") {
    return createErrorResponse("PAYMENT_CHECKOUT_UNAVAILABLE", createFailedMessage, 503);
  }
  const orderCode = attached.orderCode;
  const draft = tossCheckoutRequestResult.draft ? { ...tossCheckoutRequestResult.draft, requestPayment: { ...tossCheckoutRequestResult.draft.requestPayment,
    orderName: `${tossCheckoutRequestResult.draft.requestPayment.orderName} ${orderCode}`, customerName: buyer.name, customerEmail: buyer.email,
    ...(buyer.phone ? { customerMobilePhone: buyer.phone } : {}) } } : undefined;

  const response = NextResponse.json(
    { ...createSuccessBody(
      readyOrder,
      checkoutResult.session,
      draft,
    ), orderCode },
    {
      status: 200,
      headers: jsonResponseHeaders,
    },
  );
  // Default OFF. No auth/ownership DB calls or checkout behavior changes until
  // separately approved activation + reviewed migration prerequisites.
  if (accountPublicEnabled()) {
    try {
      const { createAccountPort } = await import("../../../../lib/account/supabase");
      const { createLibraryPort } = await import("../../../../lib/library/supabase");
      const { bindCheckout } = await import("../../../../lib/library/server");
      const req = new NextRequest(request.url, { headers: request.headers }), auth = createAccountPort(req);
      const bound = auth ? await bindCheckout(req, response, readyOrder.paymentOrderId, inputSnapshot.reportInputPayload, auth, createLibraryPort()) : null;
      return bound ?? createErrorResponse("PAYMENT_CHECKOUT_UNAVAILABLE", createFailedMessage, 503);
    } catch { return createErrorResponse("PAYMENT_CHECKOUT_UNAVAILABLE", createFailedMessage, 503); }
  }
  return response;
}
