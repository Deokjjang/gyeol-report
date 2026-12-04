// P-4c(P-4b 답 1장 2~8 · 2장 a · b · e · h, 2026-12-04, 호출 0): 얇은 마음 장 2장 · 만 19세(결제하는 사람 A · 결제일) · 음력 연 · 월 · 일(화면 = 서버 = 결제 준비) ·
// v5 사전 확인의 음력(dayun-readiness · validate-input · 결제 준비 앞쪽) · 측정 없음 안내 위치 · 주인공 위치 · 안내 줄 · 주문서 사람 줄 · A 「나」 · v5 길 그대로.
// 주문서 화면(BookCheckout) 렌더는 p4cCheckout.test.tsx(react 훅 대역이 필요해서 따로).
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import KoreanLunarCalendar from "korean-lunar-calendar";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const st = vi.hoisted(() => ({ paid: null as string[] | null, orders: [] as Record<string, unknown>[], prep: [] as Record<string, unknown>[] }));
vi.mock("../../../src/lib/account/supabase", async () => (await import("../../helpers/opsStoreStub")).memberAccountModule);
vi.mock("../../../src/lib/library/supabase", () => ({ createLibraryPort: () => ({ bind: async () => true }) }));
vi.mock("../../../src/lib/ops/store", async () => (await import("../../helpers/opsStoreStub")).opsStoreModule);
vi.mock("../../../src/lib/payment/paymentOrderRuntime", () => ({ createPaymentOrderPersistenceRuntime: () => ({ create: async (order: Record<string, unknown>) => { st.orders.push(order); return { ok: true, value: order }; } }) }));
vi.mock("../../../src/lib/paid/flags", async orig => {
  const m = await orig<typeof import("../../../src/lib/paid/flags")>();
  return { ...m, isPaidV1Product: (p: string) => (st.paid ? st.paid.includes(p) : m.isPaidV1Product(p)) };
});
// 결제 준비의 paid 미리 검사 대역: 측정 · 초대 조회(DB)만 건너뛰고, 서버 입력 검사(normalizePaidV1Input)는 진짜를 부른다.
vi.mock("../../../src/lib/paid/order/prepare", async orig => {
  const m = await orig<typeof import("../../../src/lib/paid/order/prepare")>();
  const { normalizePaidV1Input } = await import("../../../src/lib/paid/order/input");
  return {
    ...m,
    preparePaidV1: async (a: { claim: unknown; payload: never; buyerId: string | null; at: Date }) => {
      st.prep.push(a as never);
      const r = await normalizePaidV1Input({ claim: a.claim, payload: a.payload, buyerId: a.buyerId, measure: { snapshotId: "0f6d3c1e-4b6a-4c8e-9a51-1b2c3d4e5f60", schema: 2 }, at: a.at });
      return r.ok ? { ok: true, paidV1: r.value, timing: { measureMs: 0, precheckMs: 0, totalMs: 0 } } : { ok: false, code: r.code, message: r.message, status: 400 };
    },
  };
});
import { createCheckoutConsentAssertion, getCheckoutAgeGateStatus } from "@/lib/payment/checkoutConsent";
import { adultCheckoutConsent } from "../../fixtures/checkoutConsent";
import { POST as prepare } from "@/app/api/payment-checkout/prepare/route";
import { POST as validateInput } from "@/app/api/reports/validate-input/route";
import { POST as readiness } from "@/app/api/reports/dayun-readiness/route";
import { dayunReadiness } from "@/lib/saju/dayunReadiness";
import { normalizeReportInputPayload } from "@/lib/report-generation/reportInputAdapter";
import { CARD_CONSULT_MAX_THIN, G1_THIN_CARDS, planPersonBook, COMPREHENSIVE_SPEC } from "@/lib/paid/edit";
import { buildProductBook, parseProductSpec } from "@/lib/paid/products/books";
import { CAREER_SPEC, LOVE_SPEC } from "@/lib/paid/products/person";
import { writerKnowledge } from "@/lib/writer/publish";
import { normalizePaidV1Input, PAID_INPUT_MESSAGES } from "@/lib/paid/order/input";
import { PAID_LUNAR_INVALID_MESSAGE, solarDateOf, solarPayloadOf } from "@/lib/paid/order/calendar";
import { encodePlace, paidCalendarsOf, paidCheckoutOf, paidClaimOf, paidPersonErrors, paidReceiptLine, paidSlotChoices, PAID_ERRORS, PAID_SCREEN_COPY, type PlaceChoice } from "@/lib/paid/order/screen";
import { koreanLunarToSolar } from "@/lib/ziwei/lunar";
import { introTocNote, paidIntroView, PAID_INTRO_TIME_LINE } from "@/lib/paid/intro";
import { bookCheckoutSnapshot, bookInputPayload, emptyBookForm, type BookFormState } from "@/lib/book/form";
import { BOOKS } from "@/lib/book/product";
import { PaidIntro } from "@/components/book/PaidIntro";
import { PaidMeasureGate, PaidPersonFields } from "@/components/book/PaidFields";

const env = { SUPABASE_URL: "https://example.supabase.co", SUPABASE_ANON_KEY: "test-anon-key", NEXT_PUBLIC_TOSS_PAYMENTS_CLIENT_KEY: "test_toss_client_key", TOSS_PAYMENTS_SECRET_KEY: "test_toss_secret_key" };
const AS_OF = "2026-12-04", NOW = "2026-12-04T03:00:00.000Z";
const FULL = BOOKS.find(b => b.productKey === "saju_mbti_full")!, COMPAT = BOOKS.find(b => b.productKey === "saju_mbti_compatibility")!, MAJOR = BOOKS.find(b => b.productKey === "major_fortune")!;
const SEOUL: PlaceChoice = { kind: "kr", code: "11" };
type Time = "exact" | "unknown" | `slot:${string}`;
const timeOf = (t: Time) => (t === "exact" ? { paidBirthTimeMode: "exact", birthTime: "10:00", timeBranch: "", birthTimeUnknown: false } : t === "unknown" ? { paidBirthTimeMode: "unknown", birthTime: "", timeBranch: "", birthTimeUnknown: true } : { paidBirthTimeMode: "approximate", birthTime: "", timeBranch: t.slice(5), birthTimeUnknown: false });
const who = (name: string, birthDate: string, o: { cal?: string; gender?: string; time?: Time; place?: PlaceChoice; mbti?: string } = {}) =>
  ({ ...emptyBookForm(2027).person, name, birthDate, gender: o.gender ?? "FEMALE", mbtiType: o.mbti ?? "INFP", birthPlace: encodePlace(o.place ?? SEOUL), calendar: o.cal ?? "solar", ...timeOf(o.time ?? "exact") }) as BookFormState["person"];
const one = (person: BookFormState["person"]): BookFormState => ({ ...emptyBookForm(2027), person });
const two = (A: BookFormState["person"], B: BookFormState["person"], category = "parentChild"): BookFormState => ({ ...emptyBookForm(2027), category: category as BookFormState["category"], person: A, personB: B });

/** 주문서가 보내는 몸통 그대로: 입력 묶음(음력이면 음력 날짜) · 주문 묶음 생년월일 = A의 양력(BookCheckout) · json.paid(adult19 칸 체크). */
function checkoutBody(bk: (typeof BOOKS)[number], state: BookFormState, pair = false, o: { receiver?: "A" | "B"; consent?: unknown } = {}) {
  const payload = bookInputPayload(bk, state), paid = paidCheckoutOf(state, pair, NOW)!;
  const snap = bookCheckoutSnapshot(payload);
  return { consent: o.consent ?? adultCheckoutConsent(), provider: "toss", productType: bk.productKey, inputSnapshot: paid.solarA ? { ...snap, birthDate: paid.solarA } : snap, paid: { ...paid.claim, ...(o.receiver ? { receiver: o.receiver } : {}), adult19: true } };
}
const post = async (body: Record<string, unknown>) => {
  const r = await prepare(new Request("https://gyeolreport.com/api/payment-checkout/prepare", { method: "POST", headers: { "content-type": "application/json", origin: "https://gyeolreport.com" }, body: JSON.stringify(body) }));
  return { status: r.status, body: await r.json() as { ok: boolean; error?: { code: string; message: string } } };
};
const call = async (route: (r: Request) => Promise<Response>, path: string, body: unknown) => {
  const r = await route(new Request(`http://localhost${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));
  return { status: r.status, body: await r.json() as Record<string, unknown> };
};
const at = (iso: string) => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(iso)); };

beforeEach(() => { for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); Object.assign(st, { paid: null, orders: [], prep: [] }); });

// ── 1 · 얇은 마음 장: 2장까지만(답 1장 2) ─────────────────────────────
const { version: kv, k } = writerKnowledge(), dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
const cache = new Map<string, ReturnType<typeof buildProductBook>>();
const book = (spec: string) => { let b = cache.get(spec); if (!b) { b = buildProductBook(parseProductSpec(spec), AS_OF, kv, dims); cache.set(spec, b); } return b; };
const PEOPLE = ["P1", "P2", "P3", "P4", "P1nm", "P1u", "P1b", "P2b"];

describe("1 · 얇은 마음 장: 카드 2장까지만 채운다(P-4b 답 1장 2)", () => {
  it("상수: 얇은 장은 카드 2장 · 카드 한도 3곳(그대로)", () => {
    expect([G1_THIN_CARDS, CARD_CONSULT_MAX_THIN]).toEqual([2, 3]);
  });
  it("41권 중 바뀌는 장 6개(종합 5 · 연애 P3) — 모두 정확히 2장 · cardMax 3, 앞 단계 카드를 그대로 두고 빈자리 하나만 채운다", () => {
    const picks: Record<string, string[]> = {};
    for (const [kind, spec] of [["comprehensive", COMPREHENSIVE_SPEC], ["career", CAREER_SPEC], ["love", LOVE_SPEC]] as const) for (const p of PEOPLE) {
      const b = book(`${kind}:${p}`), g1 = planPersonBook(b.m, dims, spec, { soloDedupe: "lens", g1Relax: true });
      for (const c of b.plan.filter(x => x.cardMax)) {
        expect(c.cardMax).toBe(3);
        expect(c.parts, `${kind}:${p}`).toHaveLength(2);
        const before = g1.find(x => x.id === c.id)?.parts.map(x => x.ref) ?? [];
        expect(c.parts.slice(0, before.length).map(x => x.ref)).toEqual(before); // 앞 단계(G1) 카드는 그대로 앞에
        picks[`${kind}:${p} ${c.id}`] = c.parts.map(x => x.ref);
      }
    }
    expect(picks).toEqual({
      "comprehensive:P1 consult-mind": ["s1.mind", "m4.mind"], "comprehensive:P1u consult-mind": ["s1.mind", "m4.mind"], "comprehensive:P1b consult-mind": ["s1.mind", "m4.mind"],
      "comprehensive:P3 consult-mind": ["s1.mind", "m3.mind"], "comprehensive:P1nm consult-mind": ["s1.mind", "m3.mind"], "love:P3 consult-mind": ["m3.mind", "b1.mind"],
    });
  }, 600_000);
  it("고르는 차례: 마음 장면이 많은 카드 → 다른 컨설팅 장 · 판정과 덜 겹치는 카드 → 원래 차례", () => {
    for (const spec of ["comprehensive:P1", "comprehensive:P3", "comprehensive:P1nm", "love:P3"]) {
      const b = book(spec), plan = b.plan, ch = plan.find(c => c.cardMax)!, cards = b.m.cards as readonly { id: string; scenes: Record<string, readonly unknown[] | undefined> }[];
      const others = plan.filter(c => c.id.startsWith("consult-") && c.id !== ch.id);
      const uses = (id: string) => others.filter(c => c.parts.some(x => x.card === id)).length;
      const added = ch.parts.filter(x => !(planPersonBook(b.m, dims, spec.startsWith("love") ? LOVE_SPEC : COMPREHENSIVE_SPEC, { soloDedupe: "lens", g1Relax: true }).find(c => c.id === ch.id)?.parts ?? []).some(y => y.ref === x.ref));
      const scenes = (id: string) => cards.find(c => c.id === id)?.scenes.mind?.length ?? 0;
      // 더한 카드는 마음 장면이 있는 카드 중 가장 많다(같으면 덜 겹친다).
      const pool = cards.filter(c => (c.scenes.mind?.length ?? 0) > 0 && !ch.parts.slice(0, ch.parts.length - added.length).some(x => x.card === c.id) && uses(c.id) < 3);
      for (const a of added) {
        const best = Math.max(...pool.map(c => scenes(c.id)));
        expect(scenes(a.card), `${spec} ${a.ref}`).toBe(best);
        expect(uses(a.card), `${spec} ${a.ref}`).toBeLessThanOrEqual(Math.min(...pool.filter(c => scenes(c.id) === best).map(c => uses(c.id))));
      }
    }
  }, 600_000);
});

// ── 2 · 만 19세: 결제하는 사람 A · 결제일(답 2장 a) ─────────────────────
// 2007-12-04생: 2026-12-03(서울) 만 18세 · 12-04 만 19세. 서울 자정 = 15:00Z.
const DAY_BEFORE = "2026-12-03T14:59:59.000Z", BIRTHDAY = "2026-12-03T15:00:00.000Z", DAY_AFTER = "2026-12-05T03:00:00.000Z";
const KID = "2007-12-04", PARENT = "1972-06-18", CHILD = "2015-03-02";

describe("2 · 만 19세 경계(결제하는 사람 A · 결제일)", () => {
  it("서버 입력 검사(normalizePaidV1Input): 생일 전날 막힘 · 당일 · 다음 날 통과 — 1인 상품", async () => {
    const payload = bookInputPayload(FULL, one(who("하늘", KID)));
    const claim = paidClaimOf(one(who("하늘", KID)), false, { adult19: true });
    const code = async (iso: string) => { const r = await normalizePaidV1Input({ claim, payload, buyerId: "u1", measure: { snapshotId: "0f6d3c1e-4b6a-4c8e-9a51-1b2c3d4e5f60", schema: 2 }, at: new Date(iso) }); return r.ok ? "ok" : r.code; };
    expect([await code(DAY_BEFORE), await code(BIRTHDAY), await code(DAY_AFTER)]).toEqual(["PAID_ADULT_ONLY", "ok", "ok"]);
    expect([DAY_BEFORE, BIRTHDAY, DAY_AFTER].map(t => getCheckoutAgeGateStatus(KID, new Date(t)))).toEqual(["minor", "adult", "adult"]);
  });
  it("궁합: A 미성년 + 받는 사람 B → 막힘 · A 성인 + B 미성년(받는 사람 A · B 모두) → 통과 — 받는 사람이 아니라 A 기준", async () => {
    const code = async (A: string, B: string, receiver: "A" | "B", iso = DAY_BEFORE) => {
      const s = two(who("나", A), who("상대", B, { gender: "MALE" })), claim = { ...paidClaimOf(s, true, { adult19: true })!, receiver };
      const r = await normalizePaidV1Input({ claim, payload: bookInputPayload(COMPAT, s), buyerId: "u1", measure: { snapshotId: "0f6d3c1e-4b6a-4c8e-9a51-1b2c3d4e5f60", schema: 2 }, at: new Date(iso) });
      return r.ok ? "ok" : r.code;
    };
    expect(await code(KID, PARENT, "B")).toBe("PAID_ADULT_ONLY");
    expect(await code(KID, PARENT, "A")).toBe("PAID_ADULT_ONLY");
    expect(await code(KID, PARENT, "B", BIRTHDAY)).toBe("ok");
    expect(await code(PARENT, CHILD, "A")).toBe("ok");
    expect(await code(PARENT, CHILD, "B")).toBe("ok");
    expect(await code(PARENT, KID, "B")).toBe("ok");
  });
  it("음력 A는 양력으로 바꾼 날로 센다: 음력 2007-10-25(= 양력 2007-12-04) — 글자 그대로면 성인이지만 생일 전날은 막힌다", async () => {
    expect(solarDateOf("2007-10-25", { calendar: "lunar", leapMonth: false })).toBe(KID);
    const s = one(who("하늘", "2007-10-25", { cal: "lunar" })), claim = paidClaimOf(s, false, { adult19: true });
    const r = await normalizePaidV1Input({ claim, payload: bookInputPayload(FULL, s), buyerId: "u1", measure: { snapshotId: "0f6d3c1e-4b6a-4c8e-9a51-1b2c3d4e5f60", schema: 2 }, at: new Date(DAY_BEFORE) });
    expect(r).toMatchObject({ ok: false, code: "PAID_ADULT_ONLY" });
    expect(getCheckoutAgeGateStatus("2007-10-25", new Date(DAY_BEFORE))).toBe("adult");
    expect(paidCheckoutOf(s, false, DAY_BEFORE)!.solarA).toBe(KID); // 주문서도 같은 날로 센다(p4cCheckout 시험)
  });
  it("결제 준비 라우트(서버 시각 = 결제일): 1인 상품 전날 400 PAID_ADULT_ONLY(주문 · 미리 검사 없음) · 당일 · 다음 날 200", async () => {
    st.paid = ["saju_mbti_full"];
    const res: [number, string | undefined, number][] = [];
    for (const t of [DAY_BEFORE, BIRTHDAY, DAY_AFTER]) {
      at(t); Object.assign(st, { orders: [], prep: [] });
      const r = await post(checkoutBody(FULL, one(who("하늘", KID))));
      res.push([r.status, r.body.error?.code, st.orders.length]);
      if (r.status === 400) { expect(r.body.error!.message).toBe(PAID_INPUT_MESSAGES.PAID_ADULT_ONLY); expect(st.prep).toHaveLength(0); }
    }
    expect(res).toEqual([[400, "PAID_ADULT_ONLY", 0], [200, undefined, 1], [200, undefined, 1]]);
  });
  it("결제 준비 라우트 궁합: A 미성년 + 받는 사람 B → 400 · A 성인 + B 미성년 → 200(주문 묶음 받는 사람 그대로)", async () => {
    st.paid = ["saju_mbti_compatibility"]; at(DAY_BEFORE);
    const blocked = await post(checkoutBody(COMPAT, two(who("나", KID), who("상대", PARENT, { gender: "MALE" })), true, { receiver: "B" }));
    expect([blocked.status, blocked.body.error?.code, st.orders.length]).toEqual([400, "PAID_ADULT_ONLY", 0]);
    const ok = await post(checkoutBody(COMPAT, two(who("나", PARENT), who("상대", CHILD, { gender: "MALE" })), true, { receiver: "B" }));
    expect(ok.status).toBe(200);
    expect((st.orders[0].inputSnapshot as { paidV1: { receiver: string } }).paidV1.receiver).toBe("B");
  });
  it("v5 상품(paid 아님)은 지금 그대로: 만 14~18세 + 법정대리인 확인이면 결제 준비가 주문을 쓴다 · 14세 미만은 막는다", async () => {
    at(DAY_BEFORE);
    const minor = createCheckoutConsentAssertion({ inputAccuracy: true, digitalReportStart: true, refundRestriction: true, policyAgreement: true, age14OrOlder: true, minorLegalRepresentative: true });
    const v5 = (birthDate: string) => { const payload = bookInputPayload(FULL, { ...emptyBookForm(2027), person: { ...emptyBookForm(2027).person, name: "하늘", birthDate, gender: "FEMALE", birthTime: "10:00" } }); return { consent: minor, provider: "toss", productType: "saju_mbti_full", inputSnapshot: bookCheckoutSnapshot(payload) }; };
    const ok = await post(v5(KID));
    expect(ok.status).toBe(200);
    expect(st.orders).toHaveLength(1);
    expect((st.orders[0].inputSnapshot as Record<string, unknown>).paidV1).toBeUndefined();
    const young = await post(v5("2014-01-01"));
    expect(young.status).toBe(400);
  });
});

// ── 3 · 음력 날짜: 화면 = 서버 = 결제 준비 = v5 사전 확인(답 1장 3 · 4) ─────
// 1990: 1월 29일 · 2월 30일 · 윤5월(29일). 1991: 윤달 없음. 2020: 2월 29일.
const LUNAR: readonly (readonly [string, string, string, string | null])[] = [
  ["음력 2월 29일", "lunar", "1990-02-29", "1990-03-25"],
  ["음력 2월 30일", "lunar", "1990-02-30", "1990-03-26"],
  ["그해 1월에 없는 30일", "lunar", "1990-01-30", null],
  ["그해 2월에 없는 30일(2020)", "lunar", "2020-02-30", null],
  ["있는 윤달(1990 윤5월 1일)", "leap", "1990-05-01", "1990-06-23"],
  ["윤달에 없는 30일(1990 윤5월 30일)", "leap", "1990-05-30", null],
  ["없는 윤달(1991 윤5월)", "leap", "1991-05-01", null],
];

describe("3 · 음력 날짜 — 화면 · 서버 · 결제 준비 · 사전 확인이 같은 결과 · 같은 말", () => {
  it("셈: KASI 한국 음력(엔진 koreanLunarToSolar와 같다)", () => {
    for (const [label, cal, date, solar] of LUNAR) {
      expect(solarDateOf(date, { calendar: "lunar", leapMonth: cal === "leap" }), label).toBe(solar);
      if (solar) expect(koreanLunarToSolar({ year: Number(date.slice(0, 4)), month: Number(date.slice(5, 7)), day: Number(date.slice(8)), leap: cal === "leap" })).toBe(solar);
    }
    expect(PAID_ERRORS.lunar).toBe(PAID_LUNAR_INVALID_MESSAGE);
    expect(PAID_INPUT_MESSAGES.PAID_LUNAR_DATE_INVALID).toBe(PAID_LUNAR_INVALID_MESSAGE);
  });
  it("표: 화면 칸 검사 · 서버 입력 검사 · 결제 준비 라우트 · 사전 확인(validate-input · dayun-readiness) — 7경우", async () => {
    st.paid = ["saju_mbti_full"];
    const rows: string[] = [];
    for (const [label, cal, date, solar] of LUNAR) {
      const s = one(who("유나", date, { cal })), valid = solar !== null;
      // 화면
      expect(paidPersonErrors(s.person, NOW), label).toEqual(valid ? {} : { birthDate: PAID_LUNAR_INVALID_MESSAGE });
      // 서버 입력 검사
      const r = await normalizePaidV1Input({ claim: paidClaimOf(s, false, { adult19: true }), payload: bookInputPayload(FULL, s), buyerId: "u1", measure: { snapshotId: "0f6d3c1e-4b6a-4c8e-9a51-1b2c3d4e5f60", schema: 2 }, at: new Date(NOW) });
      expect(r.ok ? "ok" : [r.code, r.message], label).toEqual(valid ? "ok" : ["PAID_LUNAR_DATE_INVALID", PAID_LUNAR_INVALID_MESSAGE]);
      // 결제 준비
      Object.assign(st, { orders: [], prep: [] });
      const p = await post(checkoutBody(FULL, s));
      expect(p.status, label).toBe(valid ? 200 : 400);
      if (!valid) expect(p.body.error, label).toEqual({ code: "PAID_LUNAR_DATE_INVALID", message: PAID_LUNAR_INVALID_MESSAGE });
      else expect((st.orders[0].inputSnapshot as { reportInputPayload: { person: { birthDate: string } } }).reportInputPayload.person.birthDate, label).toBe(date); // 주문에는 입력 그대로(음력)
      // 사전 확인(대운 상품 꼴)
      const m = bookInputPayload(MAJOR, s), v = await call(validateInput, "/api/reports/validate-input", { ...m, paid: { calendars: paidCalendarsOf(s, false) } });
      const d = await call(readiness, "/api/reports/dayun-readiness", { birthDate: date, birthTime: "", birthTimeUnknown: false, approximateBirthTimeSlot: "", gender: "FEMALE", paid: { calendars: { A: paidCalendarsOf(s, false).A } } });
      if (!valid) for (const x of [v, d]) expect(x, label).toEqual({ status: 400, body: { ok: false, code: "PAID_LUNAR_DATE_INVALID", message: PAID_LUNAR_INVALID_MESSAGE } });
      else expect(v.status, label).toBe(200);
      rows.push(`${label}: ${valid ? "통과" : "막힘"}`);
    }
    expect(rows).toHaveLength(7);
  }, 120_000);
  it("궁합 B 음력: 양력으로 바꾼 날이 절기 날(1974-11-08)이고 시간 모름이면 사전 확인이 막는다 · 글자 그대로(음력 9월 25일)는 지나간다", async () => {
    const k2 = new KoreanLunarCalendar(); k2.setSolarDate(1974, 11, 8);
    expect(k2.getLunarCalendar()).toMatchObject({ year: 1974, month: 9, day: 25 });
    const s = two(who("나", "1996-12-06", { gender: "MALE" }), who("가람", "1974-09-25", { cal: "lunar", time: "unknown" }));
    const payload = bookInputPayload(COMPAT, s);
    const paid = await call(validateInput, "/api/reports/validate-input", { ...payload, paid: { calendars: paidCalendarsOf(s, true) } });
    expect(paid.status).toBe(400);
    expect(String(paid.body.message)).toContain("절기가 바뀌는 날");
    expect(await call(validateInput, "/api/reports/validate-input", payload)).toEqual({ status: 200, body: { ok: true } }); // paid 없이(v5 그대로) = 글자 그대로 양력으로 본다
  });
  it("음력 · 윤달 칸: 연(올해 ~ 1930) · 월(윤달이면 「윤○월」) · 일 1~30 — 2월 30일 · 윤5월을 고를 수 있다", () => {
    const html = (cal: string, date: string) => renderToStaticMarkup(createElement(PaidPersonFields, { person: who("유나", date, { cal }), change: () => undefined, prefix: "a", role: "나", self: true, errors: {}, now: NOW }));
    const lunar = html("lunar", "1990-02-30");
    expect(lunar).toContain('data-paid-lunar="lunar"');
    expect(lunar).toContain("생년월일(음력)");
    expect(lunar).not.toContain('type="date"');
    expect((lunar.match(/aria-label="태어난 날\(음력\)"[^]*?<\/select>/)![0].match(/<option value="\d+"/g) ?? []).length).toBe(30);
    expect(lunar).toMatch(/<option value="30" selected="">30일<\/option>/);
    expect(lunar).toMatch(/<option value="2" selected="">2월<\/option>/);
    const years = lunar.match(/aria-label="태어난 해\(음력\)"[^]*?<\/select>/)![0].match(/<option value="\d{4}"/g)!;
    expect([years.length, years[0], years.at(-1)]).toEqual([2026 - 1930 + 1, '<option value="2026"', '<option value="1930"']);
    const leap = html("leap", "1990-05-01");
    expect(leap).toContain('data-paid-lunar="leap"');
    expect(leap).toMatch(/<option value="5" selected="">윤5월<\/option>/);
    expect(html("solar", "1990-03-26")).toContain('type="date"');
    // 없는 날은 생년월일 칸 아래 같은 말.
    const bad = renderToStaticMarkup(createElement(PaidPersonFields, { person: who("유나", "1991-05-01", { cal: "leap" }), change: () => undefined, prefix: "a", role: "나", errors: { "a.birthDate": PAID_LUNAR_INVALID_MESSAGE }, now: NOW }));
    expect(bad).toMatch(/aria-label="태어난 날\(음력\)"[^]*<small id="a-birthDate-error" role="alert"[^>]*>없는 음력 날짜예요/);
  });
});

// ── 4 · v5 사전 확인의 음력: paid 대운 × 음력 × 정확 · 대략 · 시간 모름(답 1장 4) ─────
// 음력 1985-12-20(여) = 양력 1986-01-29 — 양력으로 보면 시간 모름 · 유시는 대운이 정해지지 않고, 글자 그대로(양력 1985-12-20)로 보면 정해진다.
const L_DATE = "1985-12-20", S_DATE = "1986-01-29";
describe("4 · v5 사전 확인이 달력을 받는다(dayun-readiness · validate-input · 결제 준비 앞쪽)", () => {
  const TIMES: readonly (readonly [string, Time, string])[] = [["정확 10:00", "exact", "ok"], ["대략 자시", "slot:JASI", "ok"], ["대략 유시", "slot:YUSI", "DAYUN_UNDETERMINABLE"], ["시간 모름", "unknown", "DAYUN_NEED_SLOT"]];
  it("dayun-readiness · validate-input = 양력으로 바꾼 날의 엔진 판정 · paid 없이 보내면 지금 그대로(글자 그대로)", async () => {
    expect(solarDateOf(L_DATE, { calendar: "lunar", leapMonth: false })).toBe(S_DATE);
    for (const [label, time, want] of TIMES) {
      const s = one(who("유나", L_DATE, { cal: "lunar", time })), p = s.person;
      const engine = (date: string) => dayunReadiness({ birthDate: date, birthTime: "", birthTimeUnknown: p.paidBirthTimeMode === "unknown", approximateBirthTimeSlot: p.paidBirthTimeMode === "approximate" ? p.timeBranch : "", gender: "FEMALE", name: "" });
      const body = { birthDate: p.birthDate, birthTime: "", birthTimeUnknown: p.paidBirthTimeMode === "unknown", approximateBirthTimeSlot: p.paidBirthTimeMode === "approximate" ? p.timeBranch : "", gender: "FEMALE" };
      const withPaid = await call(readiness, "/api/reports/dayun-readiness", { ...body, paid: { calendars: { A: paidCalendarsOf(s, false).A } } }), without = await call(readiness, "/api/reports/dayun-readiness", body);
      // 화면은 시간 모름 · 대략일 때만 dayun-readiness를 부른다 — 정확도 같은 셈인지 함께 본다.
      expect(withPaid.body, label).toEqual(JSON.parse(JSON.stringify(engine(S_DATE))));
      expect(without.body, label).toEqual(JSON.parse(JSON.stringify(engine(L_DATE))));
      expect(withPaid.body.ok ? "ok" : withPaid.body.code, label).toBe(want);
      expect(without.body.ok, label).toBe(true);
      // validate-input: paid + 음력 = 양력으로 바꾼 입력 묶음을 v5 그대로 보낸 것과 같은 응답. 시간 모름은 화면이 dayun-readiness(시간대 묻기)를 먼저 부르므로 여기서는 판정 불가로 끝난다(v5와 같은 셈).
      const payload = bookInputPayload(MAJOR, s), solar = solarPayloadOf(payload, { calendars: paidCalendarsOf(s, false) });
      const v = await call(validateInput, "/api/reports/validate-input", { ...payload, paid: { calendars: paidCalendarsOf(s, false) } }), vs = await call(validateInput, "/api/reports/validate-input", solar.ok ? solar.payload : null), v0 = await call(validateInput, "/api/reports/validate-input", payload);
      expect(v, label).toEqual(vs);
      expect(v.body.ok ? "ok" : v.body.code, label).toBe(want === "DAYUN_NEED_SLOT" ? "DAYUN_UNDETERMINABLE" : want);
      expect(v0.body, label).toEqual({ ok: true });
    }
  }, 120_000);
  it("결제 준비 앞쪽(normalizeReportInputPayload)도 양력으로 본다: paid 대운 시간 모름 → 400(주문 없음) · 정확 → 200 · 글자 그대로는 통과했을 입력", async () => {
    st.paid = ["major_fortune"]; at(NOW);
    for (const [time, status] of [["unknown", 400], ["slot:YUSI", 400], ["exact", 200]] as const) {
      Object.assign(st, { orders: [], prep: [] });
      const s = one(who("유나", L_DATE, { cal: "lunar", time })), r = await post(checkoutBody(MAJOR, s));
      expect([time, r.status, st.orders.length]).toEqual([time, status, status === 200 ? 1 : 0]);
      expect(normalizeReportInputPayload(bookInputPayload(MAJOR, s), { now: () => new Date(NOW) }).ok, time).toBe(true); // 글자 그대로(양력 1985-12-20)면 지나간다
      const solar = solarPayloadOf(bookInputPayload(MAJOR, s), { calendars: paidCalendarsOf(s, false) });
      expect(solar.ok && normalizeReportInputPayload(solar.payload, { now: () => new Date(NOW) }).ok, time).toBe(status === 200);
    }
  }, 120_000);
  it("화면이 보내는 몸통: dayun-readiness · validate-input 모두 paid일 때만 calendars를 싣는다(v5는 지금 몸통 그대로)", () => {
    const src = readFileSync("src/components/book/BookInput.tsx", "utf8");
    expect(src).toContain("...(paidBook ? { paid: { calendars: { A: calendarClaimOf(p.calendar) } } } : {})");
    expect(src).toContain("paidBook ? { ...payload, paid: { calendars: paidCalendarsOf(state, pair) } } : payload");
    expect(paidCalendarsOf(two(who("나", "1990-01-01"), who("상대", "1990-05-01", { cal: "leap" })), true)).toEqual({ A: { calendar: "solar" }, B: { calendar: "lunar", leapMonth: true } });
  });
});

// ── 5 · 화면: 측정 없음 안내 위치 · 주인공 위치 · 안내 줄 · A 「나」 · 주문서 사람 줄(답 1장 5~8 · 2장 b · h) ─────
describe("5 · 화면 자리 · 말", () => {
  it("측정 없음 안내 카드는 가격 · 한 줄 소개 바로 아래, 목차보다 위(gate)", () => {
    const html = renderToStaticMarkup(createElement(PaidIntro, { productKey: "saju_mbti_full", title: "나라는 사람", year: 2027, gate: createElement(PaidMeasureGate, { productSlug: "saju-mbti-full" }) }));
    const line = html.indexOf(paidIntroView("saju_mbti_full", 2027)!.line), card = html.indexOf(PAID_SCREEN_COPY.measureBody), toc = html.indexOf("목차</h2>");
    expect(line).toBeGreaterThan(html.indexOf("원"));
    expect(card).toBeGreaterThan(line);
    expect(card).toBeLessThan(toc);
    expect(html).toContain('href="/start?next=%2Freport%2Fnew%3Fproduct%3Dsaju-mbti-full"');
    expect(readFileSync("src/components/book/BookInput.tsx", "utf8")).toContain("gate={measureGate ? <PaidMeasureGate productSlug={book.slug} /> : <p role=\"status\">측정 기록을 확인하고 있어요.</p>} />");
  });
  it("궁합 「이 책의 주인공」은 관계 고르기 뒤, 사람 칸 바로 위", () => {
    const src = readFileSync("src/components/book/BookInput.tsx", "utf8");
    const rel = src.indexOf("{pair ? <label>관계 유형"), head = src.indexOf("{paidBook ? <PaidSubjectHeading />"), fields = src.indexOf("{paidBook ? <PaidPersonFields");
    expect(rel).toBeGreaterThan(0);
    expect(rel).toBeLessThan(head);
    expect(head).toBeLessThan(fields);
  });
  it("궁합 안내 줄 = 답 1장 7 글 그대로 · 「결」 없음", () => {
    const note = paidIntroView("saju_mbti_compatibility", 2027)!.tocNote;
    expect(note).toBe("대표 목차예요. 태어난 시간, 상대도 측정했는지, 두 사람 결과에 따라 장이 조금 달라져요.");
    for (const p of ["saju_mbti_full", "career_money_study", "love_marriage_child", "saju_mbti_compatibility", "major_fortune"]) expect((paidIntroView(p, 2027)!.tocNote ?? "").replaceAll("결과", ""), p).not.toContain("결"); // 「결과」는 다른 낱말
    expect(introTocNote(["time", "mbti"])).toBe("대표 목차예요. 태어난 시간, MBTI에 따라 장이 조금 달라져요.");
  });
  it("A 칸 제목 「나」 + 한 줄(답 2장 h) · 궁합 B 「상대」(한 줄 없음) · MBTI 쪽도 「나」 · 「상대」", () => {
    const a = renderToStaticMarkup(createElement(PaidPersonFields, { person: who("유나", "1990-05-10"), change: () => undefined, prefix: "a", role: "나", self: true, errors: {}, now: NOW }));
    expect(a).toMatch(/<legend>나<\/legend><p[^>]*data-paid-self-note[^>]*>내 답과 함께 읽으니 내 정보를 넣어 주세요<\/p>/);
    const b = renderToStaticMarkup(createElement(PaidPersonFields, { person: who("민재", "1992-11-02"), change: () => undefined, prefix: "b", role: "상대", errors: {}, now: NOW }));
    expect(b).toContain("<legend>상대</legend>");
    expect(b).not.toContain("data-paid-self-note");
    const src = readFileSync("src/components/book/BookInput.tsx", "utf8");
    expect(src).toContain('prefix="a" role="나" self errors={errors} now={now} />');
    expect(src).toContain('prefix="b" role="상대" errors={errors} now={now} />');
    expect(src).toContain('role={pair ? paidBook ? "나" : roles.personA : ""}');
    expect(src).toContain('role={paidBook ? "상대" : roles.personB}');
  });
  it("주문서 사람 줄(답 1장 8): 출생지 이름 · 「음력」 · 「음력(윤달)」 · 출생지 기준 시진 · 모름", () => {
    const busan: PlaceChoice = { kind: "kr", code: "21" };
    expect(paidReceiptLine(who("유나", "1990-05-10", { mbti: "INFP" }), NOW)).toBe("1990-05-10 · 서울특별시 · 10:00 · INFP");
    const leap = who("유나", "1990-05-10", { cal: "leap", place: busan, time: "slot:JINSI", mbti: "" });
    const slot = paidSlotChoices(leap, NOW).find(o => o.value === "JINSI")!.labelKo;
    expect(paidReceiptLine(leap, NOW)).toBe(`1990-05-10 음력(윤달) · 부산광역시 · 대략 · ${slot} · MBTI 모름`);
    expect(slot).not.toBe(paidSlotChoices({ ...leap, birthPlace: encodePlace(SEOUL) }, NOW).find(o => o.value === "JINSI")!.labelKo); // 출생지마다 다른 시각
    expect(paidReceiptLine(who("유나", "1990-02-30", { cal: "lunar", place: { kind: "unknown" }, time: "unknown" }), NOW)).toBe("1990-02-30 음력 · 태어난 곳 모름 · 시간 모름 · INFP");
    const s = two(who("나", "1990-02-30", { cal: "lunar" }), who("상대", "1992-11-02", { gender: "MALE" })), c = paidCheckoutOf(s, true, NOW)!;
    expect(c.people.map(p => p.name)).toEqual(["나", "상대"]);
    expect(c.solarA).toBe("1990-03-26");
    expect(c.claim.adult19).toBe(false); // 주문서 칸이 채운다
  });
  it("주문서 안내 줄(답 2장 b) = 소개의 시간 줄", () => {
    expect(PAID_INTRO_TIME_LINE).toBe("책은 보통 8~11분 걸려요 · 30분 안에 못 드리면 결제는 자동으로 취소돼요");
    expect(readFileSync("src/components/book/BookCheckout.tsx", "utf8")).toContain("<span data-paid-time-line>{PAID_INTRO_TIME_LINE}</span>");
  });
});

// ── 6 · v5 사전 확인 · 결제 준비 몸통은 paid 없이 그대로(답 2장 e) ─────
describe("6 · v5 길 그대로", () => {
  it("validate-input · dayun-readiness: paid 칸이 없으면 지금과 같은 판정(음력 날짜 글자도 양력으로 본다)", async () => {
    const v5 = (birthDate: string) => ({ productKey: "major_fortune", productSlug: "major-fortune", person: { name: "유나", birthDate, birthTime: "", birthTimeUnknown: true, approximateBirthTimeSlot: "", gender: "FEMALE", mbtiType: "INFP" }, userContext: { relationshipStatus: "single", jobStatus: "employee", detailJob: "기획", focusAreas: [] }, productOptions: {} });
    expect(await call(validateInput, "/api/reports/validate-input", v5(L_DATE))).toEqual({ status: 200, body: { ok: true } });
    const uncertain = await call(validateInput, "/api/reports/validate-input", v5(S_DATE));
    expect([uncertain.status, uncertain.body.code]).toEqual([400, "DAYUN_NEED_SLOT"]);
    expect((await call(validateInput, "/api/reports/validate-input", v5("1990-02-30"))).status).toBe(400); // 양력에 없는 날은 지금처럼 거절
    expect((await call(readiness, "/api/reports/dayun-readiness", { birthDate: S_DATE, birthTimeUnknown: true, gender: "FEMALE" })).body.code).toBe("DAYUN_NEED_SLOT");
    expect((await call(readiness, "/api/reports/dayun-readiness", { birthDate: L_DATE, birthTimeUnknown: true, gender: "FEMALE" })).body).toEqual({ ok: true });
  });
  it("solarPayloadOf: calendars가 없거나 양력이면 입력을 그대로 둔다 · 원본을 바꾸지 않는다", () => {
    const payload = bookInputPayload(FULL, one(who("유나", "1990-02-30", { cal: "lunar" })));
    const copy = JSON.parse(JSON.stringify(payload));
    expect(solarPayloadOf(payload, undefined)).toEqual({ ok: true, payload, solarA: "1990-02-30" });
    expect(solarPayloadOf(payload, { calendars: { A: { calendar: "solar" } } })).toMatchObject({ ok: true, payload });
    const r = solarPayloadOf(payload, { calendars: { A: { calendar: "lunar", leapMonth: false } } });
    expect(r.ok && (r.payload as { person: { birthDate: string } }).person.birthDate).toBe("1990-03-26");
    expect(payload).toEqual(copy);
  });
});
