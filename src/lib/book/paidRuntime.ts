import "server-only";
import { bookExperiencePublicEnabled } from "./publicGate";
import { runPaidReportJob, type PaidV5Builder, type ProductGenerator } from "../payment/paidReportReliability";
import type { ReliabilityStore } from "../payment/paidReportReliabilityStore";
import type { NoWriterRuntime } from "../report-generation/writerDisabled";
import { generateProductReport } from "../report-generation/generateProductReport";
import { isRecord, validateNewProductPublication } from "../report-generation/productPublishGate";
import { getAnnualPurchasePolicyDate } from "../payment/annualPurchasePolicy";
import { writerV5Products } from "../writer/flags";
import { PAID_V1_BINDING } from "../paid/flags";
import { readPaidV1Input } from "../paid/order/input";

/**
 * v5 작가 시간 예산(결제 경로). HOTFIX-W1(추가 지시 6): 작업이 자기 lease를 15분으로 늘린 뒤(paidJob.paidWriterBudget) 680초 —
 * 1단 한도(본문 + 생각 여유 36,000)가 시간으로 깎이지 않는 값(이용권 경로 700초와 같은 여유). claim 창 45초 + 680초 + 발행 < 함수 800초.
 * lease를 못 늘리면 옛 480초(claim lease 10분 안).
 */
export const PAID_V5_WRITER_BUDGET_MS = 680_000;

// Public worker wiring only. Existing claims, leases, payment validation,
// publication and recovery stay in runPaidReportJob. Old purchases stay V3.
/** P3-4 시험 · 배관 도구 주입(운영 호출은 넘기지 않는다): paid-v1 작업의 ops · env · 알림. */
export type PublicPaidJobInject = { readonly paidV1?: import("../paid/order/job").PaidV1JobOpts };
export async function runPublicPaidReportJob(store: ReliabilityStore, runtime: NoWriterRuntime, inject: PublicPaidJobInject = {}) {
  if (!bookExperiencePublicEnabled()) return runPaidReportJob(store, runtime);
  let evaluatedAt: string | null = null;
  // P3-4: paid-v1 묶음 주문(결제 준비가 PAID_V1_PRODUCTS 상품에만 묶는다)의 입력. 있으면 paid 빌더로만 간다(옛 경로 · v5로 가지 않는다).
  let paidV1: import("../paid/order/input").PaidV1Input | null = null;
  const boundStore: ReliabilityStore = { async call(action, data) {
    const result = await store.call(action, data);
    if (action !== "claim_job" || !result.ok || !isRecord(result.job)) return result;
    const job = result.job, found = await store.call("find_order", { paymentOrderId: job.order_id });
    const order = isRecord(found.order) ? found.order : null;
    if (!found.ok || !order || order.status !== "paid" || order.payment_order_id !== job.order_id || order.report_id !== job.report_id || order.product_type !== job.product_type) return { ok: false, code: "PURCHASE_CONTEXT_UNAVAILABLE" };
    const input = isRecord(order.input_snapshot) ? order.input_snapshot : null;
    const binding = input?.bookGeneration;
    if (binding !== undefined) {
      if (!isRecord(binding) || (binding.version !== "v4" && binding.version !== PAID_V1_BINDING) || typeof binding.evaluatedAt !== "string" || !Number.isFinite(Date.parse(binding.evaluatedAt))) return { ok: false, code: "PURCHASE_CONTEXT_INVALID" };
      if (binding.version === PAID_V1_BINDING) {
        paidV1 = readPaidV1Input(input?.paidV1);
        if (!paidV1) return { ok: false, code: "PURCHASE_CONTEXT_INVALID" };
      }
      evaluatedAt = binding.evaluatedAt;
    }
    return result;
  } };
  const { generateV4ShadowReport } = await import("../interpretation-v4/runtimeShadow");
  const { validateV4Publication } = await import("../interpretation-v4/runtimeProjection");
  const generate: ProductGenerator = (payload, writer, strategy, acceptance) => {
    if (!evaluatedAt) return generateProductReport(payload, writer, strategy, acceptance);
    const policy = acceptance && getAnnualPurchasePolicyDate(acceptance, payload);
    return generateV4ShadowReport(payload, { evaluatedAt, policyDate: policy ? policy.toISOString() : evaluatedAt });
  };
  // v5 작가(P3.5 B): 플래그가 켠 상품만. 비어 있으면 v5 훅 없음 = 기존과 같다.
  const v5Products = writerV5Products();
  // P6d-ops 7 → W3 P2: 생성 감독이 Sonnet 원고만 발행하고, 아니면 2차로 미룸(paid_defer, 1번), 그래도 안 되면 포기 + 자동 환불(결제 + 30분 안).
  // 장은 결제 경로 장 저장(ops_writer_chapters)에 남아 다음 시도가 빠진 장만 쓴다. 결정론 완성(recover)은 쓰지 않는다.
  const v5: PaidV5Builder | undefined = v5Products.length ? async (job, finish) => {
    if (!v5Products.includes(job.product_type) || !isRecord(job.payload)) return null;
    const { runPaidV5Job } = await import("../ops/generation/paidJob");
    return { settled: await runPaidV5Job({ ...job, payload: job.payload, policyAt: new Date(evaluatedAt ?? job.created_at).toISOString(), budgetMs: PAID_V5_WRITER_BUDGET_MS }, finish) };
  } : undefined;
  // P3-4: paid-v1 묶음이면 paid 작업(감독 · 정산 같음, 빌더만 paid). 작가 시간 예산은 v5와 같다(lease 15분으로 늘렸을 때 680초).
  // 묶음이 없거나 v4 묶음이면 v5 훅 그대로, v5 훅이 없으면 null(= 훅 없음과 같은 옛 경로). paid 묶음은 claim 뒤에야 알므로 훅은 늘 넘긴다.
  const hook: PaidV5Builder = async (job, finish) => {
    if (!paidV1) return v5 ? v5(job, finish) : null;
    if (!isRecord(job.payload)) return { settled: await finish({ success: false, stage: "validation", code: "PAID_V1_PAYLOAD_INVALID", errors: ["PAID_V1_PAYLOAD_INVALID"] }) };
    const { runPaidV1Job } = await import("../paid/order/job");
    return { settled: await runPaidV1Job({ ...job, payload: job.payload, policyAt: new Date(evaluatedAt ?? job.created_at).toISOString(), budgetMs: PAID_V5_WRITER_BUDGET_MS }, paidV1, finish, inject.paidV1) };
  };
  return runPaidReportJob(boundStore, runtime, generate, (product, draft, evidence) =>
    evaluatedAt ? validateV4Publication(product, draft, evidence) : validateNewProductPublication(product, draft, evidence), hook);
}
