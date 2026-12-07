/**
 * P-4e(P-4c 답 2장 a · b · d): paid 주문서 — 「이 책의 차례」는 소개와 같은 대표 목차(궁합은 고른 관계, 세운은 고른 해) · AI 줄은 읽는 시선 줄 ·
 * 19세 미만으로 잠긴 동의 칸은 흐리게(data-consents-locked). v5 상품의 주문서(장 제목 목록 · v5 AI 줄 · 동의 칸)는 그대로.
 * 훅 대역은 p4cCheckout과 같은 꼴.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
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
import { BookCheckout } from "../../../src/components/book/BookCheckout";
import { bookInputPayload, emptyBookForm, type BookFormState } from "../../../src/lib/book/form";
import { BOOKS } from "../../../src/lib/book/product";
import { encodePlace, paidCheckoutOf } from "../../../src/lib/paid/order/screen";
import { paidAiLine, paidReceiptToc } from "../../../src/lib/paid/intro";
import { AI_WRITTEN_RECEIPT_LINE_KO } from "../../../src/lib/legal/aiNotice";
import { CHECKOUT_CONSENT_UI_VERSION } from "../../../src/lib/payment/checkoutConsent";

const book = (k: string) => BOOKS.find(b => b.productKey === k)!;
const KID = "2007-12-04", ADULT = "1990-05-10", DAY_BEFORE = "2026-12-03T14:59:59.000Z", NOW = "2026-12-05T03:00:00.000Z";
const who = (name: string, birthDate: string, gender = "FEMALE") =>
  ({ ...emptyBookForm(2027).person, name, birthDate, gender, mbtiType: "INFP", birthPlace: encodePlace({ kind: "kr", code: "11" }), calendar: "solar", paidBirthTimeMode: "exact", birthTime: "10:00" }) as BookFormState["person"];
const props = (k: string, s: BookFormState, now: string, paid: boolean) => {
  const bk = book(k), c = paidCheckoutOf(s, k === "saju_mbti_compatibility", now)!;
  return { payload: bookInputPayload(bk, s), now, internal: false, authEnabled: true, v5Book: true, onError() {}, onPublishing() {}, ...(paid ? { paid: c } : {}) };
};
const render = (p: ReturnType<typeof props>) => { hooks.index = 0; hooks.effects = []; return renderToStaticMarkup(<BookCheckout {...p} />); };
const text = (html: string) => html.replace(/<[^>]+>/g, "");
const tocOf = (html: string) => { const m = /<details[^>]*data-paid-toc="([^"]+)"[^>]*><summary>이 책의 차례<\/summary><ol>(.*?)<\/ol>/.exec(html); return m ? { key: m[1], items: [...m[2].matchAll(/<li>(.*?)<\/li>/g)].map(x => x[1]) } : null; };
beforeEach(() => { hooks.slots = []; state.session = { status: "member", profile: "complete" } as AccountSession; });

describe("P-4e 주문서 a · 「이 책의 차례」(paid) = 대표 목차", () => {
  it("1인 상품 4종 · 대운: 소개와 같은 대표 목차 + 안내 줄", () => {
    for (const k of ["saju_mbti_full", "career_money_study", "love_marriage_child", "major_fortune"]) {
      hooks.slots = [];
      const h = render(props(k, { ...emptyBookForm(2027), person: who("하늘", ADULT) }, NOW, true)), v = paidReceiptToc(k, 2027)!;
      expect(tocOf(h), k).toEqual({ key: k, items: [...v.toc] });
      if (v.note) expect(text(h), k).toContain(v.note);
    }
  });
  it("세운: 고른 해로 채운다", () => {
    const s = { ...emptyBookForm(2027), person: who("하늘", ADULT) }, p = props("annual_fortune", s, NOW, true);
    const opts = (p.payload as unknown as { productOptions: { selectedYear?: string } }).productOptions, year = Number(opts.selectedYear);
    expect(tocOf(render(p))!.items).toEqual([...paidReceiptToc("annual_fortune", year)!.toc]);
    expect(tocOf(render(p))!.items.join(" ")).toContain(String(year));
  });
  it("궁합: 고른 관계의 대표 목차(관계마다 장면 장이 다르다)", () => {
    const last: string[] = [];
    for (const category of ["love", "parentChild", "coworker"]) {
      hooks.slots = [];
      const s: BookFormState = { ...emptyBookForm(2027), category, person: who("나", ADULT), personB: who("상대", "1988-03-02", "MALE") } as BookFormState;
      const t = tocOf(render(props("saju_mbti_compatibility", s, NOW, true)))!;
      expect(t, category).toEqual({ key: category, items: [...paidReceiptToc("saju_mbti_compatibility", 2027, category)!.toc] });
      last.push(t.items.at(-1)!);
    }
    expect(new Set(last).size).toBe(3);
  });
});

describe("P-4e 주문서 b · AI 줄 · d · 잠긴 동의 칸", () => {
  it("paid AI 줄 = 읽는 시선 줄(세운 · 대운은 시선이 다르다) · v5 줄 없음", () => {
    for (const k of ["saju_mbti_full", "annual_fortune", "major_fortune"]) {
      hooks.slots = [];
      const t = text(render(props(k, { ...emptyBookForm(2027), person: who("하늘", ADULT) }, NOW, true)));
      expect(t, k).toContain(paidAiLine(k)!);
      expect(t, k).not.toContain(AI_WRITTEN_RECEIPT_LINE_KO);
    }
  });
  it("19세 미만: 동의 칸 묶음이 잠김 표시(data-consents-locked) · 칸은 모두 disabled · 성인은 표시 없음", () => {
    const kid = render(props("saju_mbti_full", { ...emptyBookForm(2027), person: who("하늘", KID) }, DAY_BEFORE, true));
    expect(kid).toMatch(/<fieldset class="[^"]+ [^"]+" data-consents-locked="">/);
    expect((kid.match(/<input type="checkbox"[^>]*disabled=""/g) ?? []).length).toBe((kid.match(/type="checkbox"/g) ?? []).length);
    hooks.slots = [];
    const adult = render(props("saju_mbti_full", { ...emptyBookForm(2027), person: who("하늘", ADULT) }, NOW, true));
    expect(adult).not.toContain("data-consents-locked");
  });
  it("v5 상품: 장 제목 목록(BookChapterList) · v5 AI 줄 · 14세 미만에도 잠김 표시 없음 · 동의 버전 그대로", () => {
    const h = render(props("saju_mbti_full", { ...emptyBookForm(2027), person: who("하늘", ADULT) }, NOW, false));
    expect(h).toContain("data-book-chapters");
    expect(h).not.toContain("data-paid-toc");
    expect(text(h)).toContain(AI_WRITTEN_RECEIPT_LINE_KO);
    hooks.slots = [];
    const young = render(props("saju_mbti_full", { ...emptyBookForm(2027), person: who("하늘", "2014-01-01") }, NOW, false));
    expect(young).not.toContain("data-consents-locked");
    expect(text(young)).toContain("만 14세 이상만 이용할 수 있어요.");
    expect(CHECKOUT_CONSENT_UI_VERSION).toBe("final4-order-refund-v2"); // 동의 문구 · 버전은 P-5까지 그대로
  });
});
