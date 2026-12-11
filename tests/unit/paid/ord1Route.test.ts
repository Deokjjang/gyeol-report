/**
 * ORD-1 4(INTERP-01 §23): 결제 요청을 만드는 서버(payment-checkout/prepare)가 화면과 같은 판정을 다시 하고, 갈래 A · B인데 그 갈래 동의가 없으면
 * 결제 요청(주문)을 만들지 않는다. 금액 · PG · 환불은 보지 않는다. 시험 주입: paid 신년운 켬(isPaidV1Product) · 미리 검사(preparePaidV1)는 받은 값만 적는다. 호출 0.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const st = vi.hoisted(() => ({ paid: null as string[] | null, orders: [] as Record<string, unknown>[], prep: [] as Record<string, unknown>[] }));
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
  return { ...m, preparePaidV1: async (a: Record<string, unknown>) => { st.prep.push(a); return { ok: true, paidV1: { ...PAID_V1, ...(a.birthTime ? { birthTime: a.birthTime } : {}) }, timing: { measureMs: 1, precheckMs: 1, totalMs: 2 } }; } };
});
import { adultCheckoutConsent } from "../../fixtures/checkoutConsent";
import { POST } from "../../../src/app/api/payment-checkout/prepare/route";
import { PAID_ADULT19_VERSION, PAID_V1_INPUT_VERSION } from "../../../src/lib/paid/order/input";
import { BIRTH_TIME_CONFIRM_CODE, BIRTH_TIME_CONFIRM_MESSAGE, BIRTH_TIME_COPY_VERSION } from "../../../src/lib/paid/order/birthTimeCopy";

const PAID_V1 = { v: PAID_V1_INPUT_VERSION, buyerId: "00000000-0000-4000-8000-0000000000b1", receiver: "A", measure: { snapshotId: "0f6d3c1e-4b6a-4c8e-9a51-1b2c3d4e5f60", schema: 2 },
  places: { A: { kind: "kr", code: "11" } }, calendars: { A: { calendar: "solar" } }, mbtiSource: "input", adult19: { version: PAID_ADULT19_VERSION, at: "2026-12-11T03:00:00.000Z" } };
const env = { SUPABASE_URL: "https://example.supabase.co", SUPABASE_ANON_KEY: "test-anon-key", NEXT_PUBLIC_TOSS_PAYMENTS_CLIENT_KEY: "test_toss_client_key", TOSS_PAYMENTS_SECRET_KEY: "test_toss_secret_key" };
const TERM_DAY = "1990-02-04", PLAIN_DAY = "1990-05-10";
const person = (birthDate: string, time = "") => ({ name: "테스트", birthDate, birthTime: time, birthTimeUnknown: !time, approximateBirthTimeSlot: "", gender: "FEMALE", mbtiType: "INFP" });
const payloadOf = (productKey: string, p: ReturnType<typeof person>) => ({ productKey, productSlug: productKey.replace(/_/g, "-"), person: p,
  userContext: { relationshipStatus: "single", jobStatus: "employee", detailJob: "기획자", focusAreas: [] }, productOptions: productKey === "annual_fortune" ? { contentVersion: "v3", selectedYear: "2027" } : {} });
const claim = { places: { A: { kind: "kr", code: "11" } }, calendars: { A: { calendar: "solar" } }, adult19: true };
const A_OK = { branch: "A", copy: BIRTH_TIME_COPY_VERSION, choice: "proceed" }, B_NOON = { branch: "B", copy: BIRTH_TIME_COPY_VERSION, choice: "noon" };
const post = (productKey: string, p: ReturnType<typeof person>, birthTime?: unknown) => POST(new Request("https://gyeolreport.com/api/payment-checkout/prepare", { method: "POST", headers: { "content-type": "application/json", origin: "https://gyeolreport.com" },
  body: JSON.stringify({ consent: adultCheckoutConsent(), provider: "toss", productType: productKey, inputSnapshot: { displayName: "ORD1", birthDate: p.birthDate, reportInputPayload: payloadOf(productKey, p) }, paid: { ...claim, ...(birthTime ? { birthTime } : {}) } }) }));
const snap = (o: Record<string, unknown>) => o.inputSnapshot as Record<string, unknown>;
type Body = { ok: boolean; error?: { code: string; message: string }; birthTime?: { version: string; people: { id: string; branch: string }[] }; tossCheckoutRequest?: unknown };

beforeEach(() => { for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v); });
afterEach(() => { vi.unstubAllEnvs(); Object.assign(st, { paid: null, orders: [], prep: [] }); });

describe("ORD-1 4 · 동의 없음 → 결제 요청을 만들지 않는다", () => {
  it("B(절기 날 · 시간 모름) 동의 없음 → 409 PAID_BIRTH_TIME_CONFIRM_REQUIRED · 판정(B) · 주문 0 · 미리 검사 0 · 결제창 없음", async () => {
    st.paid = ["annual_fortune"];
    const r = await post("annual_fortune", person(TERM_DAY)), body = await r.json() as Body;
    expect(r.status).toBe(409);
    expect(body.error).toEqual({ code: BIRTH_TIME_CONFIRM_CODE, message: BIRTH_TIME_CONFIRM_MESSAGE });
    expect(body.birthTime?.people).toMatchObject([{ id: "A", branch: "B" }]);
    expect(body.tossCheckoutRequest).toBeUndefined();
    expect([st.orders.length, st.prep.length]).toEqual([0, 0]);
  });
  it("A(보통 날 · 시간 모름) 동의 없음 · 옛 문구 판 · 다른 갈래 답 → 409 · 주문 0", async () => {
    st.paid = ["annual_fortune"];
    for (const c of [undefined, { A: { ...A_OK, copy: "ord1-old" } }, { A: B_NOON }]) {
      const r = await post("annual_fortune", person(PLAIN_DAY), c);
      expect(r.status).toBe(409);
      expect(((await r.json()) as Body).birthTime?.people).toEqual([{ id: "A", branch: "A" }]);
    }
    expect([st.orders.length, st.prep.length]).toEqual([0, 0]);
  });
  it("B에 A 동의(이대로 진행)를 보내도 409 — 임의(정오) 확인을 거쳐야 한다", async () => {
    st.paid = ["annual_fortune"];
    expect((await post("annual_fortune", person(TERM_DAY), { A: A_OK })).status).toBe(409);
    expect(st.orders).toHaveLength(0);
  });
});

describe("ORD-1 3 · 4 · 동의가 맞으면 주문 + 동의 기록(paidV1.birthTime — 입력 원본은 그대로 저장)", () => {
  it("B 「모르겠어요 → 이대로 진행」(noon) → 200 · 미리 검사에 기록 전달 · 주문 paidV1.birthTime · 주문 입력은 시간 모름 그대로", async () => {
    st.paid = ["annual_fortune"];
    const r = await post("annual_fortune", person(TERM_DAY), { A: B_NOON });
    expect(r.status).toBe(200);
    const rec = st.prep[0].birthTime as { v: number; A: Record<string, unknown> };
    expect(rec).toEqual({ v: 1, A: { branch: "B", copy: BIRTH_TIME_COPY_VERSION, choice: "noon", at: (st.prep[0].at as Date).toISOString() } });
    expect(snap(st.orders[0]).paidV1).toMatchObject({ birthTime: rec });
    expect((snap(st.orders[0]).reportInputPayload as { person: Record<string, unknown> }).person).toMatchObject({ birthTime: "", birthTimeUnknown: true });
  });
  it("A 「이대로 진행」 → 200 · 기록 A", async () => {
    st.paid = ["annual_fortune"];
    expect((await post("annual_fortune", person(PLAIN_DAY), { A: A_OK })).status).toBe(200);
    expect(st.prep[0].birthTime).toMatchObject({ v: 1, A: { branch: "A", choice: "proceed" } });
  });
});

describe("ORD-1 6 · 시간 있는 길 · 다른 상품 · paid 꺼짐은 그대로", () => {
  it("정확한 시각 → 동의 없이 200 · 기록 없음(미리 검사 birthTime null · 주문 paidV1에 칸 없음)", async () => {
    st.paid = ["annual_fortune"];
    const r = await post("annual_fortune", person(TERM_DAY, "10:00"));
    expect(r.status).toBe(200);
    expect(st.prep[0].birthTime).toBeNull();
    expect(snap(st.orders[0]).paidV1).not.toHaveProperty("birthTime");
  });
  it("paid 꺼짐(운영 PAID_V1_PRODUCTS = []) → 확인 검사를 하지 않는다: 절기 날 시간 모름은 지금처럼 400(원국 불확정 안내) · 주문 0", async () => {
    const r = await post("annual_fortune", person(TERM_DAY)), body = await r.json() as Body;
    expect(r.status).toBe(400);
    expect(body.error?.code).toBe("PAYMENT_CHECKOUT_INVALID_REQUEST");
    expect(body.error?.message).toMatch(/절기가 바뀌는 날/);
    expect(body.birthTime).toBeUndefined();
    expect(st.orders).toHaveLength(0);
  });
  it("다른 paid 상품(종합)은 확인 창 대상이 아니다 → 지금처럼 400", async () => {
    st.paid = ["saju_mbti_full"];
    const r = await post("saju_mbti_full", person(TERM_DAY));
    expect(r.status).toBe(400);
    expect(((await r.json()) as Body).error?.code).toBe("PAYMENT_CHECKOUT_INVALID_REQUEST");
    expect(st.orders).toHaveLength(0);
  });
});
