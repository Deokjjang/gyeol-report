/**
 * P-4c(P-4b 답 2장 a · b · e · 1장 8): 주문서(BookCheckout) — paid는 결제하는 사람 A(양력 생년월일) · 결제일(주문서 시각) 기준 만 19세.
 * 19세 미만이면 결제 단추 대신 막는 말, 이상이면 「만 19세 이상입니다」 칸 → json.paid adult19: true. 법정대리인 칸은 paid에서 숨김.
 * 사람 줄(출생지 · 음력(윤달) · 출생지 기준 시진) · 안내 줄(소개와 같은 시간 줄). v5 상품(paid 없음)의 주문서 · 법정대리인 길은 그대로.
 * 훅 대역은 final4/checkoutReceipt.test.tsx와 같은 꼴(useState · useRef는 차례 칸, useEffect는 모아 두기).
 */
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AccountSession } from "../../../src/lib/account/policy";
const state = vi.hoisted(() => ({ session: { status: "member", profile: "complete" } as AccountSession }));
const hooks = vi.hoisted(() => ({ slots: [] as unknown[], index: 0, effects: [] as (() => void | (() => void))[] }));
vi.mock("react", async original => ({ ...await original<typeof import("react")>(),
  useState: (initial: unknown) => { const i = hooks.index++; if (!(i in hooks.slots)) hooks.slots[i] = typeof initial === "function" ? initial() : initial; return [hooks.slots[i], (v: unknown) => { hooks.slots[i] = typeof v === "function" ? v(hooks.slots[i]) : v; }]; },
  useRef: (initial: unknown) => { const i = hooks.index++; if (!(i in hooks.slots)) hooks.slots[i] = { current: initial }; return hooks.slots[i]; },
  useEffect: (fn: () => void | (() => void)) => { hooks.effects.push(fn); },
}));
vi.mock("../../../src/components/account/AccountSession", () => ({ useAccountSession: () => ({ session: state.session, loaded: true, error: false, refresh: vi.fn() }) }));
vi.mock("../../../src/components/book/useTicketPublication", () => ({ checkoutReturnKey: () => "return", useTicketPublication: () => ({ pending: false, loaded: true, message: "", retryable: false, revision: 0, submitting: false, completedUrl: null, submit: vi.fn() }) }));
vi.mock("../../../src/lib/analytics/client", () => ({ interaction: vi.fn(), syncLocalFacts: vi.fn() }));
const launch = vi.hoisted(() => vi.fn(async () => ({ ok: true as const, status: "redirect_requested" as const })));
vi.mock("../../../src/components/payment/DevTossCheckoutLauncher", async original => ({ ...await original<typeof import("../../../src/components/payment/DevTossCheckoutLauncher")>(), runDevTossCheckout: launch }));
import { BookCheckout } from "../../../src/components/book/BookCheckout";
import { DetailSheet } from "../../../src/app/dev/book-preview/BookLegal";
import { bookInputPayload, emptyBookForm, type BookFormState } from "../../../src/lib/book/form";
import { BOOKS } from "../../../src/lib/book/product";
import { encodePlace, paidCheckoutOf, PAID_SCREEN_COPY, type PlaceChoice } from "../../../src/lib/paid/order/screen";
import { PAID_INPUT_MESSAGES } from "../../../src/lib/paid/order/input";
import { PAID_INTRO_TIME_LINE } from "../../../src/lib/paid/intro";

const FULL = BOOKS.find(b => b.productKey === "saju_mbti_full")!, COMPAT = BOOKS.find(b => b.productKey === "saju_mbti_compatibility")!;
// 2007-12-04생: 2026-12-03(서울) 만 18세 · 12-04 만 19세. 주문서 시각(now) = 결제일.
const KID = "2007-12-04", PARENT = "1972-06-18", CHILD = "2015-03-02";
const DAY_BEFORE = "2026-12-03T14:59:59.000Z", BIRTHDAY = "2026-12-03T15:00:00.000Z", DAY_AFTER = "2026-12-05T03:00:00.000Z";
const who = (name: string, birthDate: string, o: { cal?: string; gender?: string; place?: PlaceChoice } = {}) =>
  ({ ...emptyBookForm(2027).person, name, birthDate, gender: o.gender ?? "FEMALE", mbtiType: "INFP", birthPlace: encodePlace(o.place ?? { kind: "kr", code: "11" }), calendar: o.cal ?? "solar", paidBirthTimeMode: "exact", birthTime: "10:00" }) as BookFormState["person"];
const one = (p: BookFormState["person"]): BookFormState => ({ ...emptyBookForm(2027), person: p });
const two = (A: BookFormState["person"], B: BookFormState["person"]): BookFormState => ({ ...emptyBookForm(2027), category: "parentChild", person: A, personB: B });
const props = (bk: (typeof BOOKS)[number], s: BookFormState, now: string, paid: boolean, receiver?: "A" | "B") => {
  const c = paidCheckoutOf(s, bk.productKey === "saju_mbti_compatibility", now)!;
  return { payload: bookInputPayload(bk, s), now, internal: false, authEnabled: true, v5Book: true, onError() {}, onPublishing() {}, ...(paid ? { paid: receiver ? { ...c, claim: { ...c.claim, receiver } } : c } : {}) };
};
const render = (p: ReturnType<typeof props>) => { hooks.index = 0; hooks.effects = []; return renderToStaticMarkup(<BookCheckout {...p} />); };
const text = (html: string) => html.replace(/<[^>]+>/g, "");
const LEGAL = "미성년자 법정대리인 동의";
beforeEach(() => { hooks.slots = []; state.session = { status: "member", profile: "complete" } as AccountSession; launch.mockClear(); });
afterEach(() => { vi.unstubAllGlobals(); });

describe("P-4c 주문서 — 만 19세(A · 결제일)", () => {
  it("1인 상품 경계: 생일 전날은 막는 말(결제 단추 없음) · 당일 · 다음 날은 「만 19세 이상입니다」 칸 + 결제 단추 — 법정대리인 칸은 어느 쪽도 없다", () => {
    const rows = [DAY_BEFORE, BIRTHDAY, DAY_AFTER].map(now => { hooks.slots = []; const h = render(props(FULL, one(who("하늘", KID)), now, true)); return [h.includes("data-paid-adult-block"), h.includes("data-paid-adult19"), text(h).includes("결제하기"), h.includes(LEGAL)]; });
    expect(rows).toEqual([[true, true, false, false], [false, true, true, false], [false, true, true, false]]);
    hooks.slots = [];
    const blocked = render(props(FULL, one(who("하늘", KID)), DAY_BEFORE, true));
    expect(text(blocked)).toContain(PAID_SCREEN_COPY.adultOnly);
    expect(PAID_SCREEN_COPY.adultOnly).toBe(PAID_INPUT_MESSAGES.PAID_ADULT_ONLY); // 화면 · 서버 같은 말
    expect(blocked).not.toContain("만 14세 이상만 이용할 수 있어요");
    expect((blocked.match(/<input type="checkbox"[^>]*disabled=""/g) ?? []).length).toBe((blocked.match(/type="checkbox"/g) ?? []).length); // 막히면 칸도 잠김
  });
  it("궁합: A 미성년 + 받는 사람 B → 막힘 · A 성인 + B 미성년(받는 사람 B) → 결제 단추", () => {
    const blocked = render(props(COMPAT, two(who("나", KID), who("상대", PARENT, { gender: "MALE" })), DAY_BEFORE, true, "B"));
    expect([blocked.includes("data-paid-adult-block"), text(blocked).includes("결제하기")]).toEqual([true, false]);
    hooks.slots = [];
    const ok = render(props(COMPAT, two(who("나", PARENT), who("상대", CHILD, { gender: "MALE" })), DAY_BEFORE, true, "B"));
    expect([ok.includes("data-paid-adult-block"), text(ok).includes("결제하기"), ok.includes(LEGAL)]).toEqual([false, true, false]);
  });
  it("음력 A는 양력으로 바꾼 날(solarA)로 센다: 음력 2007-10-25 = 양력 2007-12-04 → 전날 막힘", () => {
    const s = one(who("하늘", "2007-10-25", { cal: "lunar" }));
    expect(render(props(FULL, s, DAY_BEFORE, true))).toContain("data-paid-adult-block");
    hooks.slots = [];
    expect(render(props(FULL, s, BIRTHDAY, true))).not.toContain("data-paid-adult-block");
  });
  it("사람 줄(출생지 · 음력(윤달) · 시진) · 안내 줄(소개와 같은 시간 줄)", () => {
    const s = two(who("나", "1990-05-10", { cal: "leap", place: { kind: "kr", code: "21" } }), who("상대", "1990-02-30", { cal: "lunar", gender: "MALE", place: { kind: "unknown" } }));
    const t = text(render(props(COMPAT, s, DAY_AFTER, true)));
    expect(t).toContain("나1990-05-10 음력(윤달) · 부산광역시 · 10:00 · INFP");
    expect(t).toContain("상대1990-02-30 음력 · 태어난 곳 모름 · 10:00 · INFP");
    expect(t).toContain(PAID_INTRO_TIME_LINE);
    expect(t).not.toContain("결제 후 보통 몇 분 안에");
  });
  it("결제: 전체 동의가 「만 19세 이상입니다」까지 체크 → 결제 준비 몸통 paid.adult19 = true · 칸을 빼면 단추가 잠긴다", async () => {
    vi.stubGlobal("document", { hidden: false });
    vi.stubGlobal("window", { addEventListener() {}, removeEventListener() {} });
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ wallet: { usable: 0, usableExpiresAt: null } })));
    const p = props(FULL, one(who("하늘", PARENT)), DAY_AFTER, true);
    type P = Record<string, unknown> & { children?: ReactNode };
    const els = (n: ReactNode): ReactElement<P>[] => Array.isArray(n) ? n.flatMap(els) : isValidElement<P>(n) ? [n, ...els(n.props.children)] : [];
    const label = (el: ReactElement<P>) => ([] as unknown[]).concat(el.props.children).join("");
    const receipt = () => { hooks.index = 0; const outer = BookCheckout(p) as ReactElement<P>; return els((outer.type as (q: P) => ReactNode)(outer.props)); };
    receipt();
    const cleanups = hooks.effects.map(fx => fx());
    await new Promise(r => setTimeout(r, 0));
    try {
      const allBox = () => els(receipt().find(el => el.type === "label" && label(el).endsWith("전체 동의"))!.props.children).find(el => el.type === "input")!;
      const adultBox = () => els(receipt().find(el => el.props["data-paid-adult19"])!.props.children).find(el => el.type === "input")!;
      const order = () => receipt().find(el => el.type === "button" && label(el).startsWith("결제하기"))!;
      expect(order().props.disabled).toBe(true);
      (allBox().props.onChange as (e: unknown) => void)({ target: { checked: true } });
      expect(adultBox().props.checked).toBe(true);
      expect(order().props.disabled).toBe(false);
      (adultBox().props.onChange as (e: unknown) => void)({ target: { checked: false } });
      expect(order().props.disabled).toBe(true); // 19세 칸 없이 결제 못 함
      (adultBox().props.onChange as (e: unknown) => void)({ target: { checked: true } });
      await (order().props.onClick as () => Promise<void>)();
      const sheet = receipt().find(el => el.type === DetailSheet && el.props.title === "결제수단 선택")!;
      await (els(sheet.props.children).filter(el => el.type === "button")[0].props.onClick as () => Promise<void>)();
      expect(launch).toHaveBeenCalledTimes(1);
      const [snapshot, , , opts] = launch.mock.calls[0] as unknown as [{ birthDate: string }, unknown, unknown, { paid: Record<string, unknown> }];
      expect(opts.paid).toEqual({ ...p.paid!.claim, adult19: true });
      expect(snapshot.birthDate).toBe(PARENT);
    } finally { for (const c of cleanups) if (typeof c === "function") c(); }
  });
});

describe("P-4c 주문서 — v5 상품은 그대로(답 2장 e)", () => {
  it("v5 만 14~18세: 법정대리인 칸이 보이고 결제 단추 그대로 · 19세 칸 · 막는 말 · paid 사람 줄 없음", () => {
    const h = render(props(FULL, one(who("하늘", KID)), DAY_BEFORE, false)), t = text(h);
    expect(t).toContain(`[필수] ${LEGAL}`);
    expect(t).toContain("[필수] 만 14세 이상");
    expect(t).toContain("결제하기");
    for (const gone of ["data-paid-adult19", "data-paid-adult-block", "data-paid-people", "data-paid-time-line"]) expect(h).not.toContain(gone);
    expect(t).toContain("결제 후 보통 몇 분 안에 · 30분 안에 못 만들면 자동 전액 환불");
  });
  it("v5 만 14세 미만: 지금처럼 「만 14세 이상만 이용할 수 있어요.」", () => {
    expect(text(render(props(FULL, one(who("하늘", "2014-01-01")), DAY_BEFORE, false)))).toContain("만 14세 이상만 이용할 수 있어요.");
  });
  it("v5 성인: 법정대리인 칸 없음 · 결제 몸통에 paid 칸 없음", async () => {
    vi.stubGlobal("document", { hidden: false });
    vi.stubGlobal("window", { addEventListener() {}, removeEventListener() {} });
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ wallet: { usable: 0, usableExpiresAt: null } })));
    const p = props(FULL, one(who("하늘", PARENT)), DAY_AFTER, false);
    expect(render(p)).not.toContain(LEGAL);
    type P = Record<string, unknown> & { children?: ReactNode };
    const els = (n: ReactNode): ReactElement<P>[] => Array.isArray(n) ? n.flatMap(els) : isValidElement<P>(n) ? [n, ...els(n.props.children)] : [];
    const label = (el: ReactElement<P>) => ([] as unknown[]).concat(el.props.children).join("");
    hooks.slots = [];
    const receipt = () => { hooks.index = 0; const outer = BookCheckout(p) as ReactElement<P>; return els((outer.type as (q: P) => ReactNode)(outer.props)); };
    receipt();
    const cleanups = hooks.effects.map(fx => fx());
    await new Promise(r => setTimeout(r, 0));
    try {
      (els(receipt().find(el => el.type === "label" && label(el).endsWith("전체 동의"))!.props.children).find(el => el.type === "input")!.props.onChange as (e: unknown) => void)({ target: { checked: true } });
      await (receipt().find(el => el.type === "button" && label(el).startsWith("결제하기"))!.props.onClick as () => Promise<void>)();
      const sheet = receipt().find(el => el.type === DetailSheet && el.props.title === "결제수단 선택")!;
      await (els(sheet.props.children).filter(el => el.type === "button")[0].props.onClick as () => Promise<void>)();
      expect(launch).toHaveBeenCalledTimes(1);
      expect((launch.mock.calls[0] as unknown[])[3]).not.toHaveProperty("paid");
    } finally { for (const c of cleanups) if (typeof c === "function") c(); }
  });
});
