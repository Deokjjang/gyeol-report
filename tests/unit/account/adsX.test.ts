import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
// ads-01(MAIN-01 §12): X 픽셀 · 무료 이벤트 · 광고 클릭 식별자 — 같은 때 함께 켠다. 운영 DB·로그인·Meta·X 네트워크는 모두 가짜.
// ads-01.1: 시행일(AD_CHANGE_FROM) 전에는 기존 이용자에게 꺼져 있고 공지일(AD_NOTICE_FROM)부터 신규 이용자에게 켜진다 — 신규·기존 판정 표는 adsCohort.test.ts.
const fake = vi.hoisted(() => ({
  ids: {} as Record<string, string>, real: {} as Record<string, string>,
  row: null as null | { agreed: boolean; version: string },
  rpc: vi.fn(async () => ({ data: null as unknown, error: null })),
  currentUser: vi.fn(async (): Promise<{ id: string } | null> => null),
}));
vi.mock("../../../src/lib/db/supabaseServer", () => ({ createSupabaseServerClient: () => ({
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: fake.row, error: null }) }) }) }), rpc: () => fake.rpc() }) }));
vi.mock("../../../src/lib/account/supabase", () => ({ createAccountPort: () => ({ currentUser: fake.currentUser, finish: (r: unknown) => r }) }));
// X 이벤트 ID(2026-12-10 덕짱님이 만든 4개)는 실제 값으로 시작한다. 시험은 같은 객체를 바꿔 「ID가 비거나 꼴이 틀릴 때」도 본다(끝나면 실제 값으로 되돌림).
vi.mock("../../../src/lib/analytics/metaConsent", async importOriginal => {
  const real = await importOriginal<typeof import("../../../src/lib/analytics/metaConsent")>();
  Object.assign(fake.real, real.X_EVENT_IDS); Object.assign(fake.ids, real.X_EVENT_IDS);
  return { ...real, X_EVENT_IDS: fake.ids };
});
import { GET as PIXEL } from "../../../src/app/api/analytics/meta/pixel/route";
import { GET, POST } from "../../../src/app/api/analytics/meta/route";
import { transmitMeta } from "../../../src/lib/analytics/metaDelivery";
import { AD_CHANGE_FROM, AD_CHANGE_FROM_DAY_KO, AD_NOTICE_FROM, META_CONSENT_COOKIE, META_CONSENT_VERSION, META_NOTICE_VERSION, X_EVENT_OF, X_PIXEL_ID,
  adBehaviorRows, adCardNotice, adChangeOn, adChangeRows, adNewCardNotice, adTrackingNotice, freeAdEvent, xEventId, xTransferNotice } from "../../../src/lib/analytics/metaConsent";
import { AD_CLICK_COOKIE, adClickClearCookies, adClickCookies, adClicksFromSearch, validFbc } from "../../../src/lib/analytics/adClick";
import { privacyPolicyCookieRows, privacyPolicySections } from "../../../src/lib/legal/privacyPolicy";
import { POLICY_HISTORY } from "../../../src/lib/legal/policyVersions";
import { sanitizeAnalyticsUrl } from "../../../src/lib/analytics/web";

// PRE = 공지 직전, NOTICE = 공지일 0시, BEFORE = 시행 직전(공지 기간 끝), AFTER = 시행일 0시.
const PRE = "2026-12-11T23:59:59.999+09:00", NOTICE = "2026-12-12T00:00:00+09:00", BEFORE = "2027-01-11T23:59:59.999+09:00", AFTER = "2027-01-12T00:00:00+09:00";
// 판정 표시(쿠키): 신규 = 공지일 뒤 처음 온 브라우저, 기존 = 예전 안내 카드 기록이 있는 브라우저(그 밖의 기존 증거는 adsCohort.test.ts).
const NEW = "gyeol_ad_cohort=new.notice-20261212-x.20261212", OLD_CARD = "gyeol_meta_card_seen=notice-20261109-optout";
const RID = "11111111-1111-4111-8111-111111111111", VISITOR = "33333333-3333-4333-8333-333333333333";
const YES = `${META_CONSENT_COOKIE}=${META_CONSENT_VERSION}:yes:${VISITOR}`, NO = `${META_CONSENT_COOKIE}=${META_CONSENT_VERSION}:no:${VISITOR}`, TESTER = "gyeol-test-browser=1";
const FBC = "fb.1.1768143600000.IwAR_valid-click_123", TWCLID = "tw_valid-click_123";
const ready = () => { vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("VERCEL", "1"); vi.stubEnv("VERCEL_ENV", "production"); vi.stubEnv("META_MEASUREMENT_APPROVED", META_CONSENT_VERSION);
  vi.stubEnv("NEXT_PUBLIC_META_PIXEL_ID", "1912751453433745"); vi.stubEnv("META_CONVERSIONS_ACCESS_TOKEN", "isolated-nonsecret-test-token"); vi.stubEnv("META_GRAPH_API_VERSION", "v99.0");
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ events_received: 1 }) }))); };
const clock = (iso: string) => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(iso)); };
const req = (path: string, { cookie, body, method = "GET" }: { cookie?: string; body?: object; method?: string } = {}) => new NextRequest(`https://www.gyeolreport.com${path}`, { method,
  headers: { origin: "https://www.gyeolreport.com", "content-type": "application/json", "x-vercel-forwarded-for": "192.0.2.10", "user-agent": "isolated-agent", "x-request-id": RID, ...(cookie ? { cookie } : {}) },
  ...(body ? { body: JSON.stringify(body) } : {}) });
const sent = () => vi.mocked(fetch).mock.calls.filter(([url]) => String(url).startsWith("https://graph.facebook.com/")).map(([, init]) => JSON.parse(String(init?.body)).data[0]);
/** 격리 창 스크립트를 가짜 창에서 돌린다(네트워크·실제 SDK 없음). */
function runFrame(html: string) {
  const script = html.match(/<script nonce="[^"]+">([\s\S]*?)<\/script>/)![1];
  let receive: (event: object) => void = () => {};
  const appended: Array<{ src?: string; referrerPolicy?: string; onload?: () => void; onerror?: () => void }> = [];
  const parent = { postMessage: vi.fn() }, window: Record<string, unknown> = {};
  const document = { createElement: vi.fn(() => ({})), head: { appendChild: vi.fn((el: (typeof appended)[number]) => { appended.push(el); }) } };
  runInNewContext(script, { window, parent, document, addEventListener: (_type: string, fn: typeof receive) => { receive = fn; } });
  const send = (data: object, origin = "https://www.gyeolreport.com", source: object = parent) => receive({ source, origin, data: { type: "gyeol:pixel", ...data } });
  const queue = (name: "fbq" | "twq") => window[name] ? (window[name] as { queue: ArrayLike<unknown>[] }).queue.map(args => JSON.parse(JSON.stringify(Array.from(args)))) : null;
  return { send, appended, parent, fbq: () => queue("fbq")!, twq: () => queue("twq") };
}
const UUID = (n: number) => `${String(n).repeat(8).slice(0, 8)}-1111-4111-8111-111111111111`;
const PURCHASE = { event: "Purchase", eventId: "purchase_" + "c".repeat(32), params: { content_ids: ["saju_mbti_full"], content_type: "product", value: 3900, currency: "KRW", num_items: 1 } };

afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); fake.row = null; Object.assign(fake.ids, fake.real); fake.rpc.mockClear(); fake.currentUser.mockClear(); });

describe("ads-01 날짜: 공지일(배포일) + 31일 0시 KST에 기존 이용자에게도 X·무료 이벤트·광고 클릭 식별자가 함께 켜진다", () => {
  it("AD_CHANGE_FROM = AD_NOTICE_FROM + 31일 00:00 KST(처리방침 16번 「불리한 변경은 30일 전 공지」), 그 직전까지 꺼짐", () => {
    expect(AD_NOTICE_FROM).toBe("2026-12-12");
    expect(Date.parse(AD_CHANGE_FROM)).toBe(Date.parse(`${AD_NOTICE_FROM}T00:00:00+09:00`) + 31 * 86_400_000);
    expect(AD_CHANGE_FROM).toBe(AFTER);
    expect(adChangeOn(Date.parse(BEFORE))).toBe(false); expect(adChangeOn(Date.parse(AFTER))).toBe(true);
    expect(AD_CHANGE_FROM_DAY_KO).toBe("2027년 1월 12일(화)");
  });
  it("X 이벤트 ID 4개(X 이벤트 관리자, 2026-12-10): 시작 rmvfn · 필수 완료 rmvfx · 공유 rmvfr · 결제 rmvfu — 모두 꼴이 맞다", async () => {
    const { X_EVENT_IDS: ids } = await vi.importActual<typeof import("../../../src/lib/analytics/metaConsent")>("../../../src/lib/analytics/metaConsent");
    expect(ids).toEqual({ start: "tw-ri334-rmvfn", core: "tw-ri334-rmvfx", share: "tw-ri334-rmvfr", purchase: "tw-ri334-rmvfu" });
    for (const id of Object.values(ids)) expect(xEventId(id)).toBe(id);
  });
  it("X 픽셀 ri334 · 이벤트 ID는 꼴이 맞는 것만(비면 그 이벤트만 안 보냄) · 무료 이벤트는 퍼널 이름표 세 개만", () => {
    expect(X_PIXEL_ID).toBe("ri334");
    expect(xEventId("tw-ri334-abcde")).toBe("tw-ri334-abcde");
    for (const bad of ["", "tw-other-abcde", "tw-ri334-<b>", "tw-ri334-abcde'", 1, null]) expect(xEventId(bad)).toBeNull();
    expect(["m_q_first", "m_q_core", "m_share_first"].map(freeAdEvent)).toEqual(["FreeStart", "FreeCoreDone", "FreeShare"]);
    for (const other of ["land", "m_q_seventeen", "m_q_all", "toString", "__proto__", 1, undefined]) expect(freeAdEvent(other)).toBeNull();
    expect(X_EVENT_OF).toEqual({ FreeStart: "start", FreeCoreDone: "core", FreeShare: "share", Purchase: "purchase" });
  });
  it("안내 판은 올리고 동의 판·쿠키 이름은 그대로(올리면 기존 동의·거부 기록이 풀린다)", () => {
    expect(META_CONSENT_VERSION).toBe("meta-20261020-v2"); expect(META_CONSENT_COOKIE).toBe("__Host-gyeol-meta-consent");
    expect(META_NOTICE_VERSION).not.toBe("notice-20261109-optout");
  });
});

describe("격리 창(/api/analytics/meta/pixel): [공지 전 · 공지~시행 · 시행 뒤] × [신규 · 기존] × [동의 · 기록 없음 · 거부] × [시험 브라우저] — X 코드 포함 여부", () => {
  const cases = [["동의", YES, true], ["기록 없음", undefined, true], ["거부", NO, false]] as const;
  for (const [when, iso] of [["공지 전", PRE], ["공지일", NOTICE], ["시행 직전", BEFORE], ["시행 뒤", AFTER]] as const) for (const [group, mark] of [["신규", NEW], ["기존", OLD_CARD]] as const) for (const [label, consent, opens] of cases) for (const tester of [false, true]) {
    const x = iso === AFTER || (iso !== PRE && group === "신규");
    it(`${when} · ${group} · ${label} · ${tester ? "시험 브라우저" : "보통 브라우저"} → ${!opens || tester ? "404(창 없음)" : x ? "Meta + X" : "Meta만"}`, async () => {
      ready(); clock(iso); if (consent === YES) fake.row = { agreed: true, version: META_CONSENT_VERSION };
      const cookie = [consent, mark, tester ? TESTER : undefined, `${AD_CLICK_COOKIE.twclid}=${TWCLID}`].filter(Boolean).join("; ");
      const response = await PIXEL(req("/api/analytics/meta/pixel", { cookie }));
      if (!opens || tester) { expect(response.status).toBe(404); return; }
      expect(response.status).toBe(200);
      const html = await response.text(), csp = response.headers.get("content-security-policy")!;
      expect(html.includes("static.ads-twitter.com")).toBe(x); expect(html.includes("twq")).toBe(x); expect(html.includes(TWCLID)).toBe(x);
      expect(csp.includes("https://static.ads-twitter.com")).toBe(x); expect(csp.includes("https://t.co https://analytics.twitter.com")).toBe(x);
      if (!x) for (const word of ["twq", "twitter", "uwt", "ri334", "Free", "sent=", ", ad="]) expect(html).not.toContain(word); // 꺼진 브라우저에는 X 코드가 아예 없다
      expect(csp).toContain("sandbox allow-scripts;"); expect(csp).not.toContain("allow-same-origin"); expect(csp).toContain("img-src https://www.facebook.com;");
      const frame = runFrame(html);
      expect(frame.twq()).toEqual(x ? [["config", "ri334", { twclid: TWCLID, tw_clid_src: 1 }]] : null);
      // 스크립트는 Meta 먼저, X는 Meta가 뜬 뒤(또는 실패해도) — X 주소는 켜진 브라우저에만.
      expect(frame.appended.map(s => s.src)).toEqual(["https://connect.facebook.net/en_US/fbevents.js"]);
      frame.appended[0].onload!();
      expect(frame.parent.postMessage).toHaveBeenCalledWith({ type: "gyeol:pixel-ready" }, "*");
      expect(frame.appended.map(s => s.src)).toEqual(["https://connect.facebook.net/en_US/fbevents.js", ...(x ? ["https://static.ads-twitter.com/uwt.js"] : [])]);
      for (const s of frame.appended) expect(s.referrerPolicy).toBe("no-referrer");
    });
  }
  it("미리보기 주소·쿼리 붙은 주소·Meta 설정이 없으면 날짜 뒤에도 창 없음(X도 같은 문)", async () => {
    ready(); clock(AFTER);
    expect((await PIXEL(new NextRequest("https://preview.vercel.app/api/analytics/meta/pixel"))).status).toBe(404);
    expect((await PIXEL(req("/api/analytics/meta/pixel?twclid=" + TWCLID))).status).toBe(404);
    vi.stubEnv("META_MEASUREMENT_APPROVED", ""); expect((await PIXEL(req("/api/analytics/meta/pixel"))).status).toBe(404);
  });
  it("twclid는 꼴이 맞는 1st-party 쿠키 값만 config로(틀리면 클릭 식별자 없이)", async () => {
    ready(); clock(AFTER);
    for (const bad of ["short", "has space here", "a".repeat(201), "<script>x</script>"]) {
      const html = await (await PIXEL(req("/api/analytics/meta/pixel", { cookie: `${AD_CLICK_COOKIE.twclid}=${encodeURIComponent(bad)}` }))).text();
      expect(runFrame(html).twq()).toEqual([["config", "ri334", {}]]); expect(html).not.toContain("<script>x");
    }
  });
});

describe("격리 창 메시지 검사(켜진 창): 무료 이벤트 허용 목록 · event id 꼴 · 이름당 1번 · 100개 한도, X 이벤트는 ID가 있을 때만", () => {
  it("실제 ID 4개: 시작·필수 완료·공유는 값 없이, 결제는 서버 사실(purchase_ id)의 금액·통화만 — 공지일의 신규 브라우저에서도 같다", async () => {
    for (const [iso, cookie] of [[AFTER, undefined], [NOTICE, NEW]] as const) {
      ready(); clock(iso);
      const frame = runFrame(await (await PIXEL(req("/api/analytics/meta/pixel", { cookie }))).text());
      frame.send({ event: "PageView", eventId: UUID(1), params: {} });
      for (const [event, n] of [["FreeStart", 2], ["FreeCoreDone", 3], ["FreeShare", 4], ["FreeStart", 5]] as const) frame.send({ event, eventId: UUID(n), params: {} });
      frame.send({ event: "Purchase", eventId: UUID(6), params: PURCHASE.params }); // 무작위 id 결제(서버 사실 아님)는 버린다
      frame.send(PURCHASE);
      expect(frame.twq(), iso).toEqual([["config", "ri334", {}], ["event", "tw-ri334-rmvfn", {}], ["event", "tw-ri334-rmvfx", {}], ["event", "tw-ri334-rmvfr", {}], ["event", "tw-ri334-rmvfu", { value: 3900, currency: "KRW" }]]);
      vi.useRealTimers(); vi.unstubAllGlobals();
    }
  });
  it("ID가 비어 있으면 X 이벤트는 0(기본 코드만), Meta 사용자 지정 이벤트는 값 없이 이름당 1번", async () => {
    ready(); clock(AFTER); Object.assign(fake.ids, { start: "", core: "", share: "", purchase: "" });
    const frame = runFrame(await (await PIXEL(req("/api/analytics/meta/pixel"))).text());
    frame.send({ event: "FreeStart", eventId: UUID(2), params: {} }); frame.send({ event: "FreeStart", eventId: UUID(3), params: {} });
    frame.send({ event: "FreeCoreDone", eventId: UUID(4), params: { answer: "private" } }); // 값이 있으면 버린다(답·결과 불가)
    frame.send({ event: "FreeShare", eventId: "purchase_" + "d".repeat(32), params: {} }); // 무료 이벤트 id는 무작위 UUID만
    frame.send({ event: "FreeShare", eventId: UUID(5), params: {} }, "https://evil.com");
    frame.send({ event: "FreeShare", eventId: UUID(5), params: {} }, "https://www.gyeolreport.com", {});
    frame.send({ event: "FreeResult", eventId: UUID(6), params: {} });
    frame.send(PURCHASE);
    expect(frame.fbq().filter(a => String(a[0]).startsWith("track"))).toEqual([
      ["trackSingleCustom", "1912751453433745", "FreeStart", {}, { eventID: UUID(2) }],
      ["trackSingle", "1912751453433745", "Purchase", PURCHASE.params, { eventID: PURCHASE.eventId }]]);
    expect(frame.twq()).toEqual([["config", "ri334", {}]]);
  });
  it("ID가 있으면: 시작·필수 완료·공유는 값 없이, 결제는 서버 사실(purchase_ id)의 금액·통화만. 방문·상품 조회·결제 시작·가입 완료는 X로 안 감. 꼴이 틀린 ID는 무시", async () => {
    ready(); clock(AFTER); Object.assign(fake.ids, { start: "tw-ri334-start", core: "", share: "tw-ri334-<b>", purchase: "tw-ri334-pay01" });
    const html = await (await PIXEL(req("/api/analytics/meta/pixel"))).text(); expect(html).not.toContain("<b>");
    const frame = runFrame(html);
    frame.send({ event: "PageView", eventId: UUID(1), params: {} });
    frame.send({ event: "ViewContent", eventId: UUID(7), params: { content_ids: ["saju_mbti_full"], content_type: "product", value: 3900, currency: "KRW" } });
    frame.send({ event: "CompleteRegistration", eventId: "registration_" + "a".repeat(32), params: {} });
    for (const [event, n] of [["FreeStart", 2], ["FreeCoreDone", 3], ["FreeShare", 4]] as const) frame.send({ event, eventId: UUID(n), params: {} });
    frame.send(PURCHASE); frame.send({ ...PURCHASE, params: { ...PURCHASE.params, value: 0 } });
    expect(frame.twq()).toEqual([["config", "ri334", {}], ["event", "tw-ri334-start", {}], ["event", "tw-ri334-pay01", { value: 3900, currency: "KRW" }]]);
    expect(frame.fbq().filter(a => a[0] === "trackSingleCustom").map(a => a[2])).toEqual(["FreeStart", "FreeCoreDone", "FreeShare"]);
  });
  it("꺼진 창(공지 전 모두, 시행 전 기존 이용자)은 무료 이벤트를 받지 않는다(Meta에도 안 감) — 기존 Meta 허용 목록 그대로", async () => {
    for (const [iso, cookie] of [[PRE, undefined], [PRE, NEW], [BEFORE, OLD_CARD]] as const) {
      ready(); clock(iso);
      const frame = runFrame(await (await PIXEL(req("/api/analytics/meta/pixel", { cookie }))).text());
      frame.send({ event: "FreeStart", eventId: UUID(2), params: {} }); frame.send({ event: "PageView", eventId: UUID(1), params: {} });
      expect(frame.fbq().filter(a => String(a[0]).startsWith("track")), `${iso} ${cookie}`).toEqual([["trackSingle", "1912751453433745", "PageView", {}, { eventID: UUID(1) }]]);
      vi.useRealTimers(); vi.unstubAllGlobals();
    }
  });
  it("중복 한도: 같은 id는 한 번, 창 하나에 100개까지", async () => {
    ready(); clock(AFTER);
    const frame = runFrame(await (await PIXEL(req("/api/analytics/meta/pixel"))).text());
    for (let i = 0; i < 120; i++) frame.send({ event: "PageView", eventId: `${String(i).padStart(8, "0")}-1111-4111-8111-111111111111`, params: {} });
    frame.send({ event: "FreeStart", eventId: UUID(9), params: {} });
    expect(frame.fbq().filter(a => String(a[0]).startsWith("track"))).toHaveLength(100);
  });
});

describe("GET /api/analytics/meta: ad·cohort 칸(서버 시계·판정) — 공지일부터 싣고, 그 전 응답은 예전 그대로", () => {
  it("공지 전 {choice, ready, optout} 그대로(표시 쿠키도 안 씀) · 공지~시행 신규만 ad:true · 시행 뒤 모두 ad:true(시험 브라우저도 tester와 함께 — 창은 어차피 404)", async () => {
    ready(); clock(PRE);
    for (const cookie of [undefined, NEW, OLD_CARD, NO]) {
      const response = await GET(req("/api/analytics/meta", { cookie }));
      expect(await response.json()).toEqual({ choice: cookie === NO ? false : null, ready: true, optout: true }); expect(response.headers.get("set-cookie")).toBeNull();
    }
    vi.setSystemTime(new Date(BEFORE));
    expect(await (await GET(req("/api/analytics/meta"))).json()).toEqual({ choice: null, ready: true, optout: true, ad: true, cohort: "new" });
    expect(await (await GET(req("/api/analytics/meta", { cookie: OLD_CARD }))).json()).toEqual({ choice: null, ready: true, optout: true, cohort: "existing" });
    expect(await (await GET(req("/api/analytics/meta", { cookie: `${NO}; ${NEW}` }))).json()).toEqual({ choice: false, ready: true, optout: true, ad: true, cohort: "new" });
    vi.setSystemTime(new Date(AFTER));
    expect(await (await GET(req("/api/analytics/meta"))).json()).toEqual({ choice: null, ready: true, optout: true, ad: true, cohort: "new" });
    expect(await (await GET(req("/api/analytics/meta", { cookie: NO }))).json()).toEqual({ choice: false, ready: true, optout: true, ad: true, cohort: "existing" });
    expect(await (await GET(req("/api/analytics/meta", { cookie: TESTER }))).json()).toEqual({ choice: null, ready: false, optout: true, tester: true, ad: true, cohort: "new" });
  });
});

describe("Meta 서버 전송 fbc: 켜진 브라우저(시행 뒤 모두, 공지일부터 신규) · 거부하지 않은 브라우저의 1st-party 쿠키 값(꼴 검사)만", () => {
  const send = async (cookie?: string) => POST(req("/api/analytics/meta", { method: "POST", cookie, body: { event: "PageView", requestId: RID } }));
  it("[공지 전 · 공지~시행 · 시행 뒤] × [신규 · 기존] × [기록 없음 · 동의 · 거부 · 시험 브라우저]", async () => {
    ready();
    for (const [iso, label, consent, status, fbc] of [
      [PRE, "기록 없음", "", 200, false], [PRE, "신규 표시", NEW, 200, false],
      [NOTICE, "신규 · 기록 없음", "", 200, true], [BEFORE, "신규 · 동의", `${YES}; ${NEW}`, 200, true], [BEFORE, "신규 · 거부", `${NO}; ${NEW}`, 202, false],
      [BEFORE, "기존(예전 카드) · 기록 없음", OLD_CARD, 200, false], [BEFORE, "기존(예전 동의 쿠키)", YES, 200, false],
      [AFTER, "기록 없음", "", 200, true], [AFTER, "동의", YES, 200, true], [AFTER, "기존(예전 카드)", OLD_CARD, 200, true],
      [AFTER, "거부", NO, 202, false], [AFTER, "시험 브라우저", TESTER, 202, false], [BEFORE, "시험 브라우저(신규)", `${TESTER}; ${NEW}`, 202, false],
    ] as const) {
      vi.mocked(fetch).mockClear(); clock(iso); fake.row = consent.includes(YES) ? { agreed: true, version: META_CONSENT_VERSION } : null;
      const response = await send([consent, `${AD_CLICK_COOKIE.fbc}=${FBC}`].filter(Boolean).join("; "));
      expect(response.status, label).toBe(status);
      const events = sent(); expect(events, label).toHaveLength(status === 200 ? 1 : 0);
      if (events[0]) expect(events[0].user_data.fbc, `${iso} ${label}`).toBe(fbc ? FBC : undefined);
      vi.useRealTimers();
    }
  });
  it("꼴이 틀린 fbc는 버리고, 마지막 전송 함수도 공지 전에는 fbc를 붙이지 않는다(대기표 결제·가입 완료에는 fbc 칸 없음)", async () => {
    ready(); clock(AFTER);
    for (const bad of ["fb.1.123.short", "fb.2.1768143600000.IwAR_valid-click_123", "IwAR_valid-click_123"]) {
      vi.mocked(fetch).mockClear(); await send(`${AD_CLICK_COOKIE.fbc}=${bad}`); expect(sent()[0].user_data).toEqual({ client_ip_address: "192.0.2.10", client_user_agent: "isolated-agent" });
    }
    const event = { event_name: "PageView" as const, event_id: RID, event_time: 1, user_data: { client_ip_address: "192.0.2.1", client_user_agent: "isolated", fbc: FBC } };
    vi.mocked(fetch).mockClear(); await transmitMeta(event); vi.setSystemTime(new Date(NOTICE)); await transmitMeta(event); vi.setSystemTime(new Date(PRE)); await transmitMeta(event);
    expect(sent().map(e => e.user_data.fbc)).toEqual([FBC, FBC, undefined]);
  });
});

describe("광고 클릭 식별자 꼴: fbclid·twclid 값만, 7일, 거부하면 지움", () => {
  it("처음 들어온 주소에서 값만 읽고 형식·길이를 검사한다", () => {
    const now = 1768143600000;
    expect(adClicksFromSearch("?utm_source=meta&fbclid=IwAR_valid-click_123&twclid=tw_valid-click_123&email=private", now)).toEqual({ fbc: FBC, twclid: TWCLID });
    for (const search of ["", "?fbclid=short&twclid=short", "?fbclid=has%20space%20inside&twclid=%3Cscript%3E", `?fbclid=${"a".repeat(501)}&twclid=${"b".repeat(201)}`, "?FBCLID=IwAR_valid-click_123"]) expect(adClicksFromSearch(search, now)).toEqual({});
    expect(validFbc(FBC)).toBe(true); expect(validFbc("fb.1.1.x")).toBe(false);
    expect(adClickCookies("?twclid=tw_valid-click_123", now, true)).toEqual([`gyeol-ad-twclid=${TWCLID}; Max-Age=604800; Path=/; SameSite=Lax; Secure`]);
    expect(adClickClearCookies(true)).toEqual(["gyeol-ad-fbc=; Max-Age=0; Path=/; SameSite=Lax; Secure", "gyeol-ad-twclid=; Max-Age=0; Path=/; SameSite=Lax; Secure"]);
  });
  it("Vercel Web Analytics beforeSend는 fbclid·twclid를 지운다(from=share만 남김)", () => {
    expect(sanitizeAnalyticsUrl("https://www.gyeolreport.com/mind?fbclid=IwAR_valid-click_123&twclid=tw_valid-click_123&utm_source=x")).toBe("https://www.gyeolreport.com/mind");
    expect(sanitizeAnalyticsUrl("/r/gr_token?twclid=tw_valid-click_123&from=share")).toBe("/r/[token]?from=share");
  });
});

describe("공지 · 처리방침 · 화면", () => {
  const s13 = () => privacyPolicySections.find(s => s.titleKo.startsWith("13. "))!;
  it("13번: X 받는 자 두 회사·이전 안내, 보내는 항목(테스트 시작·필수 완료·공유 여부와 시각, 광고 클릭 식별자 7일), 보내지 않는 정보(답·결과·애착 이름)", () => {
    expect(s13().titleKo).toBe("13. 행태정보와 광고 성과 측정(Meta · X)");
    const rows = Object.fromEntries(adBehaviorRows);
    expect(rows["받는 자"]).toBe("Meta Platforms, Inc.(미국), X Corp.(미국)·X Asia Pacific Internet Pte. Ltd.(싱가포르) — 아래 이전 안내");
    for (const item of ["심리·성향 테스트 시작·필수 완료·공유 여부와 시각", "광고 클릭 식별자", "브라우저 7일 보관"]) expect(rows["보내는 행태정보"]).toContain(item);
    expect(rows["보내지 않는 정보"]).toContain("심리·성향 테스트의 답·결과·애착 이름");
    expect(rows["선택 동의"]).toContain("X에는 보내지 않습니다.");
    // X-PRIVACY-CHECK.md(2026-12-10 원문 열람)의 「확인」 칸 그대로. 「확인 안 됨」(국내대리인·픽셀 데이터만의 기간·나라 목록)은 쓰지 않는다.
    for (const part of [
      "이전받는 자: X Corp.(미국 — X 개인정보처리방침에서 한국 이용자 정보를 책임지는 회사), X Asia Pacific Internet Pte. Ltd.(싱가포르 — X 한국 광고 약관의 계약 상대)",
      "국가: 미국·싱가포르, 그리고 X가 데이터를 처리하는 그 밖의 국가",
      "연락처: X Corp., Attn: Privacy Policy Inquiry, 800 W Cesar Chavez St., Austin, TX 78701 및 X 개인정보 문의 양식(https://help.x.com/forms/privacy)",
      "목적: X 한국 광고 약관에 적힌 쓰임 — 전환 측정·보고, 맞춤 오디언스, 광고 타게팅·게재 최적화, X 제품 개발",
      "X 보유 기간: X 개인정보처리방침에 따름 — 광고주가 보낸 정보·광고 상호작용 최대 12개월, 쿠키 최대 13개월",
      "HTTPS로 직접", "「광고 설정」에서 언제든 거부"]) expect(xTransferNotice).toContain(part);
    for (const gone of ["865 FM 1209", "Bastrop", "국내대리인", "국내 대리인", "아일랜드", "X 서비스 개선"]) expect(xTransferNotice).not.toContain(gone);
    expect(adTrackingNotice).toContain("심리·성향 테스트의 답·결과·애착 이름은 보내지 않습니다");
    expect(adChangeRows.map(([k]) => k)).toEqual(["시행일", "적용 대상", "바뀌는 점", "더하는 항목", "보내지 않는 정보", "받는 자", "거부 방법"]);
    expect(adChangeRows[0][1]).toBe("2027년 1월 12일(화) 0시(한국 시간)부터. 2026년 12월 12일부터 미리 알립니다.");
    expect(adChangeRows[1][1]).toBe("새 방침 게시 뒤 처음 이용하는 분에게는 게시일(2026년 12월 12일)부터, 그 전부터 이용하던 분(새 방침 게시(2026년 12월 12일) 전에 이 사이트를 방문했거나 가입한 적이 있는 이용자 — 이 브라우저에 게시 전 광고 안내·광고 설정(동의·거부) 기록이 있거나, 게시 전에 가입한 계정으로 로그인한 경우)에게는 시행일(2027년 1월 12일)부터 적용합니다.");
    const text = JSON.stringify(s13().blocks);
    for (const part of ["[2027년 1월 12일부터] ", "[2027년 1월 12일부터 · X 제공·국외 이전] 이전받는 자: X Corp.", "광고 성과 측정 변경 안내(2027년 1월 12일 시행)"]) expect(text).toContain(part);
  });
  it("10번 쿠키(광고 클릭 식별자 7일, 처음 온 브라우저 표시) · 16번 두 시행일과 적용 대상 · 변경 이력 첫 줄(공지일·시행일, 동의 버전 그대로)", () => {
    expect(privacyPolicyCookieRows.find(([kind]) => kind === "광고 클릭 식별자")?.[2]).toBe("7일");
    // ads-01.1: 신규 브라우저는 공지일부터 — 요약 문장(3·6번)과 쿠키 줄도 같은 두 날짜를 적는다.
    expect(privacyPolicyCookieRows.find(([kind]) => kind === "광고 클릭 식별자")?.[1]).toContain("새 방침 게시 뒤 처음 온 브라우저는 2026년 12월 12일부터, 그 전부터 이용하던 브라우저는 2027년 1월 12일부터.");
    expect(JSON.stringify(privacyPolicySections)).toContain("Meta에(2027년 1월 12일부터는 X에도 — 새 방침 게시 뒤 처음 이용하는 분은 2026년 12월 12일부터)");
    expect(JSON.stringify(privacyPolicySections)).toContain("광고 성과 측정(Meta, 2027년 1월 12일부터 X도 — 새 방침 게시 뒤 처음 이용하는 분은 2026년 12월 12일부터)");
    expect(privacyPolicyCookieRows.find(([kind]) => kind === "광고 설정 기록")?.[1]).toContain("새 방침 게시(2026년 12월 12일) 뒤 처음 온 브라우저인지(아래 13번 변경을 언제부터 적용할지 — 값은 안내 판·날짜뿐, 식별자 아님)");
    // mirror/02 합치기: 「남이 본 나」 장이 16번에 들어가 「방침의 변경과 시행일」은 17번 — 번호 대신 장 이름으로 찾는다(단언 내용은 그대로).
    const s16 = privacyPolicySections.find(s => s.titleKo.endsWith(". 방침의 변경과 시행일"))!;
    expect(JSON.stringify(s16.blocks)).toContain("(2026년 12월 10일, 2027년 1월 12일)부터 시행합니다. 2027년 1월 12일 변경은 새 방침 게시 뒤 처음 이용하는 분에게는 게시일(2026년 12월 12일)부터, 그 전부터 이용하던 분(새 방침 게시(2026년 12월 12일) 전에 이 사이트를 방문했거나 가입한 적이 있는 이용자");
    expect(JSON.stringify(s13().blocks)).toContain("그 전부터 이용하던 분에게는 2027년 1월 11일까지 위 「2026년 12월 10일부터」대로 Meta에만 보내고");
    expect(POLICY_HISTORY.privacy[0]).toMatch(/^2027년 1월 12일 시행\(2026년 12월 12일부터 공지, 문서 개정 — 동의 버전 2026-11-06\.1 그대로/);
  });
  it("안내 카드 두 갈래(신규: 지금 보내는 곳 Meta · X / 기존: 지금 안내 + 「{날짜}부터 X …」), 버튼은 거부 · 자세히 · 확인. 광고 설정 창은 「Meta · X」", () => {
    const source = readFileSync("src/components/analytics/MetaPixel.tsx", "utf8");
    const card = source.slice(source.indexOf('data-meta-card="notice"'));
    expect(card).toContain('{ad ? <p>{adNewCardNotice}</p> : <><p>광고 성과를 재려고 방문·상품 조회·결제 여부 같은 행동 정보를 Meta에 보냅니다.');
    expect(card).toContain("<p>{adCardNotice}</p></>}");
    expect(adNewCardNotice).toBe("광고 성과를 재려고 방문·상품 조회·결제 여부, 심리·성향 테스트 시작·완료·공유 여부 같은 행동 정보와 광고 클릭 식별자(브라우저 7일 보관)를 Meta와 X에 보냅니다. 이름·이메일·전화번호는 보내지 않습니다. 원하지 않으면 거부를 누르세요. 거부해도 이용에 영향이 없고, 개인정보처리방침 맨 위 ‘광고 설정’에서 언제든 바꿀 수 있습니다.");
    expect(card.match(/<button[^>]*>[^<]+<\/button>/g)!.map(b => b.replace(/^.*>([^<]+)<\/button>$/, "$1"))).toEqual(["거부", "자세히", "확인"]);
    expect(adCardNotice).toBe("2027년 1월 12일(화)부터는 X에도 보내고, 심리·성향 테스트 시작·완료·공유 여부와 광고 클릭 식별자(브라우저 7일 보관)를 더해 보냅니다.");
    const panel = source.slice(source.indexOf(": open ?"), source.indexOf(": showCard && !optout ?"));
    expect(panel).toContain("<summary>Meta · X 제공·국외 이전 상세 고지</summary>"); expect(panel).not.toContain("<summary>Meta 제공·국외 이전 상세 고지</summary>");
    expect(panel).toContain("{ad ? adTrackingNotice : metaTrackingNotice}"); expect(panel).toContain("adChangeRows.map");
    // 서버 답을 받은 뒤: 설정 반영 → 켜짐 여부·신규/기존 → (켜졌고 보낼 수 있을 때만) 처음 주소의 클릭 식별자 저장, 꺼졌으면 남은 것을 지움. 무료 이벤트는 퍼널 단계 신호를 받는다.
    expect(source).toContain("setAdChange(result.ad === true); setAd(result.ad === true); setCohort(group);\n      if (result.ad === true) rememberAdClicks(landing); else if (group) clearAdClicks(true);");
    expect(source.indexOf("setMetaChoice(result.ready === true ? known : false, effective)")).toBeLessThan(source.indexOf("rememberAdClicks(landing)"));
    // 예전 카드 기록(localStorage)은 서버에 묻기 전에 표시 쿠키로 옮긴다.
    expect(source.indexOf("rememberOldCard();")).toBeLessThan(source.indexOf('void fetch("/api/analytics/meta", { cache: "no-store"'));
    expect(source).toContain("window.addEventListener(FUNNEL_STEP_EVENT, step);");
  });
});
