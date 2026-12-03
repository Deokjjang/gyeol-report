// P3-4 배관: 결제 준비 라우트의 paid 갈래(판매 스위치 빈 배열이면 지나지 않음 · 켜면 미리 검사 → 주문 묶음 paid-v1 · 실패면 주문 없음 · 궁합 초대 묶기)와
// 결제 워커의 묶음 갈래(v4 · 묶음 없음 → v5 작업 그대로, paid-v1 → paid 작업, 깨진 묶음 → PURCHASE_CONTEXT_INVALID). 호출 0.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const st = vi.hoisted(() => ({
  paid: null as string[] | null, orders: [] as Record<string, unknown>[],
  prep: [] as Record<string, unknown>[], prepResult: null as unknown, bind: [] as Record<string, unknown>[], bindResult: { ok: true } as unknown,
  v5: [] as Record<string, unknown>[], v1: [] as unknown[][],
}));
vi.mock("../../../src/lib/account/supabase", async () => (await import("../../helpers/opsStoreStub")).memberAccountModule);
vi.mock("../../../src/lib/library/supabase", () => ({ createLibraryPort: () => ({ bind: async () => true }) }));
vi.mock("../../../src/lib/ops/store", async () => (await import("../../helpers/opsStoreStub")).opsStoreModule);
vi.mock("../../../src/lib/payment/paymentOrderRuntime", () => ({ createPaymentOrderPersistenceRuntime: () => ({ create: async (order: Record<string, unknown>) => { st.orders.push(order); return { ok: true, value: order }; } }) }));
vi.mock("../../../src/lib/paid/flags", async orig => {
  const m = await orig<typeof import("../../../src/lib/paid/flags")>();
  return { ...m, isPaidV1Product: (p: string) => st.paid ? st.paid.includes(p) : m.isPaidV1Product(p) };
});
vi.mock("../../../src/lib/paid/order/prepare", async orig => {
  const m = await orig<typeof import("../../../src/lib/paid/order/prepare")>();
  return { ...m, preparePaidV1: async (a: Record<string, unknown>) => { st.prep.push(a); return st.prepResult; }, bindPaidInvite: async (_db: unknown, a: Record<string, unknown>) => { st.bind.push(a); return st.bindResult; } };
});
vi.mock("../../../src/lib/ops/generation/paidJob", async orig => {
  const m = await orig<typeof import("../../../src/lib/ops/generation/paidJob")>();
  return { ...m, runPaidV5Job: async (job: Record<string, unknown>) => { st.v5.push(job); return { ok: true, status: "V5" }; } };
});
vi.mock("../../../src/lib/paid/order/job", () => ({ runPaidV1Job: async (...a: unknown[]) => { st.v1.push(a); return { ok: true, status: "PAID_V1" }; } }));
import { adultCheckoutConsent } from "../../fixtures/checkoutConsent";
import { POST } from "../../../src/app/api/payment-checkout/prepare/route";
import { runPublicPaidReportJob } from "../../../src/lib/book/paidRuntime";
import { PAID_V1_BINDING, PAID_V1_PRODUCTS } from "../../../src/lib/paid/flags";
import { PAID_ADULT19_VERSION, PAID_V1_INPUT_VERSION, type PaidV1Input } from "../../../src/lib/paid/order/input";
import { PAID_INVITE_MESSAGE, PAID_PRECHECK_MESSAGE } from "../../../src/lib/paid/order/prepare";
import { WRITER_DISABLED_RUNTIME } from "../../../src/lib/report-generation/writerDisabled";

const env = { SUPABASE_URL: "https://example.supabase.co", SUPABASE_ANON_KEY: "test-anon-key", NEXT_PUBLIC_TOSS_PAYMENTS_CLIENT_KEY: "test_toss_client_key", TOSS_PAYMENTS_SECRET_KEY: "test_toss_secret_key" };
const person = { name: "테스트", birthDate: "1996-12-06", birthTime: "09:30", birthTimeUnknown: false, approximateBirthTimeSlot: "", gender: "MALE", mbtiType: "ENTJ" };
const full = { displayName: "P3_WIRE", birthDate: "1996-12-06", reportInputPayload: { productKey: "saju_mbti_full", productSlug: "saju-mbti-full", person, userContext: { relationshipStatus: "single", jobStatus: "employee", detailJob: "기획자", focusAreas: [] }, productOptions: {} } };
const claim = { places: { A: { kind: "kr", code: "11" } }, calendars: { A: { calendar: "solar" } }, adult19: true };
const paidV1: PaidV1Input = { v: PAID_V1_INPUT_VERSION, buyerId: "00000000-0000-4000-8000-0000000000b1", receiver: "A", measure: { snapshotId: "0f6d3c1e-4b6a-4c8e-9a51-1b2c3d4e5f60", schema: 1 },
  places: { A: { kind: "kr", code: "11" } } as unknown as PaidV1Input["places"], calendars: { A: { calendar: "solar" } }, mbtiSource: "input", adult19: { version: PAID_ADULT19_VERSION, at: "2026-12-04T02:59:00.000Z" } };
const post = (body: Record<string, unknown>) => POST(new Request("https://gyeolreport.com/api/payment-checkout/prepare", { method: "POST", headers: { "content-type": "application/json", origin: "https://gyeolreport.com" }, body: JSON.stringify({ consent: adultCheckoutConsent(), provider: "toss", productType: "saju_mbti_full", inputSnapshot: full, ...body }) }));
const snap = (o: Record<string, unknown>) => o.inputSnapshot as Record<string, unknown>;

beforeEach(() => { for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v); });
afterEach(() => { vi.unstubAllEnvs(); Object.assign(st, { paid: null, orders: [], prep: [], prepResult: null, bind: [], bindResult: { ok: true }, v5: [], v1: [] }); });

describe("P3-4 결제 준비 — paid 갈래", () => {
  it("판매 스위치는 빈 배열 그대로 → paid 몸통(paid)을 보내도 지금 주문(v4 묶음)과 같다 · 미리 검사 부르지 않음", async () => {
    expect(PAID_V1_PRODUCTS).toEqual([]);
    const r = await post({ paid: claim });
    expect(r.status).toBe(200);
    expect(st.prep).toHaveLength(0);
    expect(st.orders).toHaveLength(1);
    expect(snap(st.orders[0]).bookGeneration).toMatchObject({ version: "v4" });
    expect(snap(st.orders[0])).not.toHaveProperty("paidV1");
  });
  it("상품을 켜면(시험 주입) 미리 검사를 지나야 주문을 쓴다 → 묶음 paid-v1 + paidV1(서버 값) · 같은 기준 시각", async () => {
    st.paid = ["saju_mbti_full"]; st.prepResult = { ok: true, paidV1, timing: { measureMs: 1, precheckMs: 2, totalMs: 3 } };
    const r = await post({ paid: claim });
    expect(r.status).toBe(200);
    expect(st.prep).toHaveLength(1);
    expect(st.prep[0]).toMatchObject({ claim, buyerId: "00000000-0000-4000-8000-0000000000b1" });
    const s = snap(st.orders[0]);
    expect(s.paidV1).toEqual(paidV1);
    expect(s.bookGeneration).toEqual({ version: PAID_V1_BINDING, evaluatedAt: (st.prep[0].at as Date).toISOString() });
    expect(st.bind).toHaveLength(0); // 궁합 상대 없음 → 묶지 않음
  });
  it("미리 검사가 걸리면(답 5) 주문을 쓰지 않고 409 · 결제창 없음", async () => {
    st.paid = ["saju_mbti_full"]; st.prepResult = { ok: false, code: "PAID_INPUT_CHECK", message: PAID_PRECHECK_MESSAGE, status: 409 };
    const r = await post({ paid: claim });
    const body = await r.json() as { ok: boolean; error: { code: string; message: string }; tossCheckoutRequest?: unknown };
    expect(r.status).toBe(409);
    expect(body).toMatchObject({ ok: false, error: { code: "PAID_INPUT_CHECK", message: PAID_PRECHECK_MESSAGE } });
    expect(body.tossCheckoutRequest).toBeUndefined();
    expect(st.orders).toHaveLength(0);
  });
  it("로그인 · 만 19세 · 측정 없음 같은 입력 거절도 주문 없이 그대로 돌려준다", async () => {
    st.paid = ["saju_mbti_full"]; st.prepResult = { ok: false, code: "PAID_ADULT_REQUIRED", message: "만 19세", status: 400 };
    const r = await post({ paid: { ...claim, adult19: false } });
    expect(r.status).toBe(400);
    expect(st.orders).toHaveLength(0);
  });
  it("궁합: 주문을 쓴 뒤 초대를 그 주문에 묶는다 · 못 묶으면 409(결제창 없음)", async () => {
    st.paid = ["saju_mbti_full"];
    const withPartner = { ...paidV1, partner: { inviteId: "11111111-1111-4111-8111-111111111111", snapshotId: "22222222-2222-4222-8222-222222222222", schema: 2 } } as unknown as PaidV1Input;
    st.prepResult = { ok: true, paidV1: withPartner, timing: { measureMs: 1, precheckMs: 1, totalMs: 2 } };
    expect((await post({ paid: claim })).status).toBe(200);
    expect(st.bind[0]).toEqual({ input: withPartner, paymentOrderId: st.orders[0].paymentOrderId });
    st.bindResult = { ok: false, code: "INVITE_SNAPSHOT_CHANGED" };
    const r = await post({ paid: claim });
    expect(r.status).toBe(409);
    expect(await r.json()).toMatchObject({ ok: false, error: { code: "INVITE_SNAPSHOT_CHANGED", message: PAID_INVITE_MESSAGE } });
  });
});

describe("P3-4 결제 워커 — 묶음 갈래", () => {
  const job = { job_id: "j1", lease_token: "t1", order_id: "po1", report_id: "r1", product_type: "saju_mbti_full", attempt_count: 1, created_at: "2026-12-04T03:00:00.000Z", payload: { productKey: "saju_mbti_full" } };
  const storeOf = (inputSnapshot: Record<string, unknown>) => {
    const calls: [string, Record<string, unknown> | undefined][] = [];
    return { calls, async call(action: string, data?: Record<string, unknown>) {
      calls.push([action, data]);
      if (action === "claim_job") return { ok: true, job };
      if (action === "find_order") return { ok: true, order: { status: "paid", payment_order_id: "po1", report_id: "r1", product_type: "saju_mbti_full", input_snapshot: inputSnapshot } };
      return { ok: true, status: "FINISHED", action };
    } };
  };
  const at = "2026-12-04T02:59:00.000Z";
  it("묶음 없음 · v4 묶음 → v5 작업 그대로(paid 작업 안 부름)", async () => {
    for (const s of [{}, { bookGeneration: { version: "v4", evaluatedAt: at } }]) {
      st.v5 = []; st.v1 = [];
      expect(await runPublicPaidReportJob(storeOf(s), WRITER_DISABLED_RUNTIME)).toEqual({ ok: true, status: "V5" });
      expect(st.v5).toHaveLength(1); expect(st.v1).toHaveLength(0);
    }
    expect(st.v5[0].policyAt).toBe(at);
  });
  it("paid-v1 묶음 → paid 작업(기준 시각 = 묶음 evaluatedAt · 주입은 그대로 넘김) · v5 작업 안 부름", async () => {
    const inject = { paidV1: { notify: async () => true } };
    expect(await runPublicPaidReportJob(storeOf({ bookGeneration: { version: PAID_V1_BINDING, evaluatedAt: at }, paidV1 }), WRITER_DISABLED_RUNTIME, inject)).toEqual({ ok: true, status: "PAID_V1" });
    expect(st.v5).toHaveLength(0);
    expect(st.v1).toHaveLength(1);
    const [j, input, finish, opts] = st.v1[0] as [Record<string, unknown>, PaidV1Input, unknown, unknown];
    expect(j).toMatchObject({ report_id: "r1", order_id: "po1", job_id: "j1", lease_token: "t1", policyAt: at, budgetMs: 680_000 });
    expect(input).toEqual(paidV1);
    expect(typeof finish).toBe("function");
    expect(opts).toBe(inject.paidV1);
  });
  it("깨진 묶음(모르는 판 · paid-v1인데 paidV1 없음 · 날짜 아님) → PURCHASE_CONTEXT_INVALID, 아무 작업도 안 부름", async () => {
    for (const s of [{ bookGeneration: { version: "v9", evaluatedAt: at } }, { bookGeneration: { version: PAID_V1_BINDING, evaluatedAt: at } }, { bookGeneration: { version: PAID_V1_BINDING, evaluatedAt: at }, paidV1: { ...paidV1, buyerId: 3 } }, { bookGeneration: { version: PAID_V1_BINDING, evaluatedAt: "x" }, paidV1 }]) {
      const store = storeOf(s);
      expect(await runPublicPaidReportJob(store, WRITER_DISABLED_RUNTIME)).toEqual({ ok: false, code: "PURCHASE_CONTEXT_INVALID" });
      expect(store.calls.map(c => c[0])).toEqual(["claim_job", "find_order"]);
    }
    expect(st.v5).toHaveLength(0); expect(st.v1).toHaveLength(0);
  });
  it("paid-v1인데 payload가 객체가 아니면 부르지 않고 검증 실패로 끝낸다", async () => {
    const store = storeOf({ bookGeneration: { version: PAID_V1_BINDING, evaluatedAt: at }, paidV1 });
    const orig = job.payload; (job as Record<string, unknown>).payload = "x";
    try {
      expect(await runPublicPaidReportJob(store, WRITER_DISABLED_RUNTIME)).toMatchObject({ ok: true, action: "finish_job" });
    } finally { (job as Record<string, unknown>).payload = orig; }
    expect(store.calls.at(-1)).toEqual(["finish_job", expect.objectContaining({ success: false, code: "PAID_V1_PAYLOAD_INVALID" })]);
    expect(st.v1).toHaveLength(0);
  });
});
