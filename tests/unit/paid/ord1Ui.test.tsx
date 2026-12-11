/**
 * ORD-1 2(INTERP-01 §23): 주문서 「결제하기」 바로 뒤 · 결제수단 시트(결제 화면) 전의 출생 시간 확인 창.
 * A(6자 안내) · B 시진(정하는 칸만 고름 → 그대로 진행) · B 임의(「임의」 굵게 · 조금 크게) · 닫기 = 결제 없음 · 서버가 답을 받지 않으면 다시 묻기.
 * 훅 대역은 p4cCheckout.test.tsx와 같은 꼴(useState · useRef는 차례 칸, useEffect는 모아 두기). 호출 0.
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
type Launched = { ok: boolean; status?: string; messageKo?: string };
const launch = vi.hoisted(() => vi.fn<(...args: unknown[]) => Promise<Launched>>(async () => ({ ok: true, status: "redirect_requested" })));
vi.mock("../../../src/components/payment/DevTossCheckoutLauncher", async original => ({ ...await original<typeof import("../../../src/components/payment/DevTossCheckoutLauncher")>(), runDevTossCheckout: launch }));
import { BookCheckout } from "../../../src/components/book/BookCheckout";
import { BirthTimeConfirm, type BirthTimeAction } from "../../../src/components/book/BirthTimeConfirm";
import { DetailSheet } from "../../../src/app/dev/book-preview/BookLegal";
import { bookInputPayload, emptyBookForm, type BookFormState } from "../../../src/lib/book/form";
import { BOOKS } from "../../../src/lib/book/product";
import { encodePlace, paidCheckoutOf } from "../../../src/lib/paid/order/screen";
import { BIRTH_TIME_COPY as C, BIRTH_TIME_CONFIRM_MESSAGE, BIRTH_TIME_COPY_VERSION, type BirthConsentClaim, type BirthPersonView, type BirthTimeView } from "../../../src/lib/paid/order/birthTimeCopy";

type P = Record<string, unknown> & { children?: ReactNode };
const els = (n: ReactNode): ReactElement<P>[] => Array.isArray(n) ? n.flatMap(els) : isValidElement<P>(n) ? [n, ...els(n.props.children)] : [];
const label = (el: ReactElement<P>) => ([] as unknown[]).concat(el.props.children).join("");
const text = (html: string) => html.replace(/<[^>]+>/g, "");
const SLOTS = [["JINSI", "진시 07:32~09:31", true], ["SASI", "사시 09:32~11:31", false], ["OSI", "오시 11:32~13:31", true]] as const;
const A_VIEW: BirthPersonView = { id: "A", branch: "A" };
const B_VIEW: BirthPersonView = { id: "A", branch: "B", slots: SLOTS.map(([value, labelKo, decides]) => ({ value, labelKo, decides })), inputSlot: null };
beforeEach(() => { hooks.slots = []; hooks.effects = []; state.session = { status: "member", profile: "complete" } as AccountSession; launch.mockClear(); });
afterEach(() => { vi.unstubAllGlobals(); });

describe("확인 창(BirthTimeConfirm)", () => {
  const open = (person: BirthPersonView) => {
    const got = { consent: [] as BirthConsentClaim[], action: [] as BirthTimeAction[], closed: 0 };
    const props = { person: person as Extract<BirthPersonView, { branch: "A" | "B" }>, onConsent: (c: BirthConsentClaim) => got.consent.push(c), onAction: (a: BirthTimeAction) => got.action.push(a), onClose: () => { got.closed++; } };
    const tree = () => { hooks.index = 0; const sheet = BirthTimeConfirm(props) as ReactElement<P>; return { sheet, all: els(sheet.props.children) }; };
    const html = () => { hooks.index = 0; return renderToStaticMarkup(<BirthTimeConfirm {...props} />); };
    const button = (name: string) => tree().all.find(el => el.type === "button" && label(el) === name)!;
    return { got, tree, html, button };
  };
  it("A: 6자 안내 글 그대로 · [출생 시간 넣기] [이대로 진행] · 창 이름(제목) · 본문 함께 읽힘(aria-describedby) · 결제수단 시트와 같은 창(native dialog)", () => {
    const w = open(A_VIEW), h = w.html();
    expect(text(h)).toContain(C.a);
    expect(h).toMatch(/<dialog[^>]*aria-labelledby="detail-title"[^>]*aria-describedby="birth-confirm-desc"/);
    expect(h).toContain(`id="birth-confirm-desc"`);
    expect(h).toContain(`aria-label="${C.close}"`);
    expect(w.tree().sheet.type).toBe(DetailSheet);
    expect(w.tree().all.filter(el => el.type === "button").map(label)).toEqual([C.enterTime, C.proceed]);
    (w.button(C.proceed).props.onClick as () => void)();
    expect(w.got.consent).toEqual([{ branch: "A", copy: BIRTH_TIME_COPY_VERSION, choice: "proceed" }]);
    (w.button(C.enterTime).props.onClick as () => void)();
    expect(w.got.action).toEqual([{ id: "A", kind: "edit" }]);
  });
  it("B 시진: 안내 글 그대로 · 엔진이 못 정하는 시진은 고를 수 없고 이름 뒤에 까닭 · 고르기 전에는 진행 단추 잠김 → 고르면 그 시진으로 진행(임의 없음)", () => {
    const w = open(B_VIEW), h = w.html();
    expect(text(h)).toContain(C.bSlot);
    expect(h).toContain(`<option value="SASI" disabled="">사시 09:32~11:31${C.slotBoundary}</option>`);
    expect(h).toContain(`<option value="JINSI">진시 07:32~09:31</option>`);
    expect(text(h)).toContain(C.slotHint);
    expect(w.tree().all.filter(el => el.type === "button").map(label)).toEqual([C.slotProceed, C.unknown, C.enterTime]);
    expect(w.button(C.slotProceed).props.disabled).toBe(true);
    const select = w.tree().all.find(el => el.type === "select")!;
    (select.props.onChange as (e: unknown) => void)({ target: { value: "JINSI" } });
    expect(w.button(C.slotProceed).props.disabled).toBe(false);
    (w.button(C.slotProceed).props.onClick as () => void)();
    expect(w.got.action).toEqual([{ id: "A", kind: "slot", slot: "JINSI" }]);
    expect(w.got.consent).toEqual([{ branch: "B", copy: BIRTH_TIME_COPY_VERSION, choice: "slot", slot: "JINSI" }]);
  });
  it("B 「모르겠어요」 → 임의 안내(「임의」만 굵게 · 조금 크게, 초점 받는 글) → [이대로 진행] = 시간 모름 + noon 동의 · [출생 시간 넣기]", () => {
    const w = open(B_VIEW);
    (w.button(C.unknown).props.onClick as () => void)();
    const h = w.html();
    expect(text(h)).toContain(C.bNoon.join(""));
    expect(h).toMatch(/<strong class="[^"]*arbitrary[^"]*">임의<\/strong>/);
    expect(h).toMatch(/<p id="birth-confirm-desc" tabindex="-1"/);
    expect(w.tree().all.filter(el => el.type === "button").map(label)).toEqual([C.enterTime, C.proceed]);
    (w.button(C.proceed).props.onClick as () => void)();
    expect(w.got.action).toEqual([{ id: "A", kind: "unknown" }]);
    expect(w.got.consent).toEqual([{ branch: "B", copy: BIRTH_TIME_COPY_VERSION, choice: "noon" }]);
  });
  it("임의 크기 · 390px 단추 쌓기(css)", async () => {
    const { readFileSync } = await import("node:fs");
    const css = readFileSync("src/components/book/birthTime.module.css", "utf8");
    expect(css).toMatch(/\.arbitrary\.arbitrary \{ font-weight: 800; font-size: 1\.18em; \}/);
    expect(css).toMatch(/\.actions\.actions \{ display: grid;/);
  });
});

describe("주문서: 결제하기 → 확인 창 → 결제수단 시트", () => {
  const FULL = BOOKS.find(b => b.productKey === "annual_fortune")!;
  const who = (o: Partial<BookFormState["person"]>) => ({ ...emptyBookForm(2027).person, name: "하늘", birthDate: "1990-02-04", gender: "FEMALE", mbtiType: "INFP", birthPlace: encodePlace({ kind: "kr", code: "11" }), calendar: "solar", paidBirthTimeMode: "unknown", birthTime: "", birthTimeUnknown: true, ...o }) as BookFormState["person"];
  const NOW = "2026-12-11T03:00:00.000Z";
  const setup = (birth: BirthTimeView | null) => {
    vi.stubGlobal("document", { hidden: false });
    vi.stubGlobal("window", { addEventListener() {}, removeEventListener() {} });
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ wallet: { usable: 0, usableExpiresAt: null } })));
    const s: BookFormState = { ...emptyBookForm(2027), person: who({}) }, c = paidCheckoutOf(s, false, NOW)!;
    const actions: BirthTimeAction[] = [];
    const p = { payload: bookInputPayload(FULL, s), now: NOW, internal: false, authEnabled: true, v5Book: true, onError() {}, onPublishing() {}, paid: { ...c, birth }, onBirthTime: (a: BirthTimeAction) => actions.push(a) };
    const receipt = () => { hooks.index = 0; const outer = BookCheckout(p) as ReactElement<P>; return els((outer.type as (q: P) => ReactNode)(outer.props)); };
    receipt();
    const cleanups = hooks.effects.map(fx => fx());
    const allBox = () => els(receipt().find(el => el.type === "label" && label(el).endsWith("전체 동의"))!.props.children).find(el => el.type === "input")!;
    const order = () => receipt().find(el => el.type === "button" && label(el).startsWith("결제하기"))!;
    const confirm = () => receipt().find(el => el.type === BirthTimeConfirm);
    const sheet = () => receipt().find(el => el.type === DetailSheet && el.props.title === "결제수단 선택");
    const payFirst = async () => { await (els(sheet()!.props.children).filter(el => el.type === "button")[0].props.onClick as () => Promise<void>)(); };
    return { p, actions, receipt, cleanups, allBox, order, confirm, sheet, payFirst };
  };
  const view = (person: BirthPersonView): BirthTimeView => ({ version: BIRTH_TIME_COPY_VERSION, people: [person] });
  it("A: 결제하기 → 확인 창(결제수단 시트 없음) → 이대로 진행 → 결제수단 시트 → 결제 준비 몸통 paid.birthTime", async () => {
    const w = setup(view(A_VIEW));
    await new Promise(r => setTimeout(r, 0));
    try {
      (w.allBox().props.onChange as (e: unknown) => void)({ target: { checked: true } });
      await (w.order().props.onClick as () => Promise<void>)();
      expect(w.confirm()?.props.person).toEqual(A_VIEW);
      expect(w.sheet()).toBeUndefined();
      expect(launch).not.toHaveBeenCalled();
      (w.confirm()!.props.onConsent as (c: BirthConsentClaim) => void)({ branch: "A", copy: BIRTH_TIME_COPY_VERSION, choice: "proceed" });
      expect(w.confirm()).toBeUndefined();
      expect(w.sheet()).toBeDefined();
      await w.payFirst();
      expect(launch).toHaveBeenCalledTimes(1);
      const opts = launch.mock.calls[0][3] as { paid: Record<string, unknown> };
      expect(opts.paid).toEqual({ ...w.p.paid.claim, adult19: true, birthTime: { A: { branch: "A", copy: BIRTH_TIME_COPY_VERSION, choice: "proceed" } } });
    } finally { for (const c of w.cleanups) if (typeof c === "function") c(); }
  });
  it("닫기(× · Esc · 바깥) = 결제 없음 — 다시 결제하기를 누르면 다시 묻는다", async () => {
    const w = setup(view(B_VIEW));
    await new Promise(r => setTimeout(r, 0));
    try {
      (w.allBox().props.onChange as (e: unknown) => void)({ target: { checked: true } });
      await (w.order().props.onClick as () => Promise<void>)();
      (w.confirm()!.props.onClose as () => void)();
      expect([w.confirm(), w.sheet()]).toEqual([undefined, undefined]);
      expect(launch).not.toHaveBeenCalled();
      await (w.order().props.onClick as () => Promise<void>)();
      expect(w.confirm()).toBeDefined();
    } finally { for (const c of w.cleanups) if (typeof c === "function") c(); }
  });
  it("B 시진 · 임의: 창의 바꿈(시진 · 시간 모름 · 출생 시간 넣기)은 입력 폼으로 넘기고, 출생 시간 넣기는 창을 닫는다(결제 없음)", async () => {
    const w = setup(view(B_VIEW));
    await new Promise(r => setTimeout(r, 0));
    try {
      (w.allBox().props.onChange as (e: unknown) => void)({ target: { checked: true } });
      await (w.order().props.onClick as () => Promise<void>)();
      (w.confirm()!.props.onAction as (a: BirthTimeAction) => void)({ id: "A", kind: "edit" });
      expect(w.actions).toEqual([{ id: "A", kind: "edit" }]);
      expect([w.confirm(), w.sheet()]).toEqual([undefined, undefined]);
      await (w.order().props.onClick as () => Promise<void>)();
      (w.confirm()!.props.onAction as (a: BirthTimeAction) => void)({ id: "A", kind: "unknown" });
      (w.confirm()!.props.onConsent as (c: BirthConsentClaim) => void)({ branch: "B", copy: BIRTH_TIME_COPY_VERSION, choice: "noon" });
      expect(w.actions.at(-1)).toEqual({ id: "A", kind: "unknown" });
      await w.payFirst();
      expect((launch.mock.calls[0][3] as { paid: { birthTime: unknown } }).paid.birthTime).toEqual({ A: { branch: "B", copy: BIRTH_TIME_COPY_VERSION, choice: "noon" } });
    } finally { for (const c of w.cleanups) if (typeof c === "function") c(); }
  });
  it("서버가 답을 받지 않음(PAID_BIRTH_TIME_CONFIRM_REQUIRED) → 그 말 그대로 · 답을 지우고 판정을 다시 받음(recheck) → 다음 결제하기에서 다시 묻는다", async () => {
    launch.mockImplementationOnce(async () => ({ ok: false, messageKo: BIRTH_TIME_CONFIRM_MESSAGE }));
    const w = setup(view(A_VIEW));
    const errors: string[] = []; w.p.onError = ((m: string) => { errors.push(m); }) as never;
    await new Promise(r => setTimeout(r, 0));
    try {
      (w.allBox().props.onChange as (e: unknown) => void)({ target: { checked: true } });
      await (w.order().props.onClick as () => Promise<void>)();
      (w.confirm()!.props.onConsent as (c: BirthConsentClaim) => void)({ branch: "A", copy: BIRTH_TIME_COPY_VERSION, choice: "proceed" });
      await w.payFirst();
      expect(errors.at(-1)).toBe(BIRTH_TIME_CONFIRM_MESSAGE);
      expect(w.actions).toEqual([{ kind: "recheck" }]);
      await (w.order().props.onClick as () => Promise<void>)();
      expect(w.confirm()).toBeDefined();
    } finally { for (const c of w.cleanups) if (typeof c === "function") c(); }
  });
  it("known(시간 있음 · 판정 없음): 확인 창 없이 바로 결제수단 시트 · 몸통에 birthTime 칸 없음(지금 그대로)", async () => {
    for (const birth of [view({ id: "A", branch: "known" }), null]) {
      hooks.slots = []; launch.mockClear();
      const w = setup(birth);
      await new Promise(r => setTimeout(r, 0));
      try {
        (w.allBox().props.onChange as (e: unknown) => void)({ target: { checked: true } });
        await (w.order().props.onClick as () => Promise<void>)();
        expect(w.confirm()).toBeUndefined();
        await w.payFirst();
        expect((launch.mock.calls[0][3] as { paid: Record<string, unknown> }).paid).toEqual({ ...w.p.paid.claim, adult19: true });
      } finally { for (const c of w.cleanups) if (typeof c === "function") c(); }
    }
  });
});
