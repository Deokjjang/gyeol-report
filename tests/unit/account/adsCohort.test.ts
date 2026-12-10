import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
// ads-01.1(덕짱님 결정 2026-12-10, MAIN-01 §12 끝 줄): 신규 이용자는 공지일부터 · 기존 이용자는 시행일부터.
// 서버(GET·픽셀 창·Meta 서버 전송)와 화면(client.ts 함수들, MetaPixel이 서버 답 뒤 부르는 순서 그대로)을 한 쿠키 통에서 이어 돌린다.
// 운영 DB·로그인·Meta·X 네트워크는 모두 가짜(픽셀 창은 가짜 postMessage, 서버 전송은 가짜 fetch).
const fake = vi.hoisted(() => ({
  row: null as null | { agreed: boolean; version: string },
  rpc: vi.fn(async () => ({ data: null as unknown, error: null })),
  currentUser: vi.fn(async (): Promise<{ id: string; createdAt?: string } | null> => null),
}));
vi.mock("../../../src/lib/db/supabaseServer", () => ({ createSupabaseServerClient: () => ({
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: fake.row, error: null }) }) }) }), rpc: () => fake.rpc() }) }));
vi.mock("../../../src/lib/account/supabase", () => ({ createAccountPort: () => ({ currentUser: fake.currentUser, finish: (r: unknown) => r }) }));
import { GET } from "../../../src/app/api/analytics/meta/route";
import { GET as PIXEL } from "../../../src/app/api/analytics/meta/pixel/route";
import { POST } from "../../../src/app/api/analytics/meta/route";
import { AD_COHORT_COOKIE, OLD_CARD_SEEN_KEYS, accountBeforeNotice, adCardFor, adCohort, adCohortMark, adCohortMarkKind, adNoticeOn, adOnFor, oldCardCookie } from "../../../src/lib/analytics/adCohort";
import { META_CONSENT_COOKIE, META_CONSENT_VERSION, META_NOTICE_VERSION } from "../../../src/lib/analytics/metaConsent";

const PRE = "2026-12-11T23:59:59.999+09:00", NOTICE = "2026-12-12T00:00:00+09:00", MID = "2026-12-20T15:00:00+09:00", BEFORE = "2027-01-11T23:59:59.999+09:00", AFTER = "2027-01-12T00:00:00+09:00";
const TIMES = [["공지 전", PRE], ["공지일", NOTICE], ["시행 직전", BEFORE], ["시행 뒤", AFTER]] as const;
const RID = "11111111-1111-4111-8111-111111111111", VISITOR = "33333333-3333-4333-8333-333333333333";
const YES = `${META_CONSENT_VERSION}:yes:${VISITOR}`, NO = `${META_CONSENT_VERSION}:no:${VISITOR}`;
const NEW_MARK = "new.notice-20261212-x.20261212", OLD_MARK = "old.notice-20261212-x.20261212";
const LANDING = "?utm_source=x&fbclid=IwAR_valid-click_123&twclid=tw_valid-click_123";
const FBC = "fb.1.1765465200000.IwAR_seeded-click_1", TWCLID = "tw_seeded-click_1";
const OLD_ACCOUNT = { id: "user-old", createdAt: "2026-11-20T03:00:00Z" }, NEW_ACCOUNT = { id: "user-new", createdAt: "2026-12-12T00:00:00+09:00" };

type Jar = Map<string, string>;
const header = (jar: Jar) => [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
/** 쿠키 한 줄(Set-Cookie 또는 document.cookie 쓰기)을 통에 반영한다. Max-Age=0이면 지운다. */
function write(jar: Jar, line: string) {
  const [pair] = line.split(";"), at = pair.indexOf("="), name = pair.slice(0, at).trim(), value = decodeURIComponent(pair.slice(at + 1));
  if (/;\s*max-age=0(;|$)/i.test(line) || /expires=thu, 01 jan 1970/i.test(line)) jar.delete(name); else jar.set(name, value);
}
const storage = () => { const values = new Map<string, string>(); return { getItem: (k: string) => values.get(k) ?? null, setItem: (k: string, v: string) => void values.set(k, v), removeItem: (k: string) => void values.delete(k), clear: () => values.clear() }; };
const req = (path: string, jar: Jar, init: { method?: string; body?: object } = {}) => new NextRequest(`https://www.gyeolreport.com${path}`, { method: init.method ?? "GET",
  headers: { origin: "https://www.gyeolreport.com", "content-type": "application/json", "x-vercel-forwarded-for": "192.0.2.10", "user-agent": "isolated-agent", "x-request-id": RID, ...(jar.size ? { cookie: header(jar) } : {}) },
  ...(init.body ? { body: JSON.stringify(init.body) } : {}) });
const ready = () => { vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("VERCEL", "1"); vi.stubEnv("VERCEL_ENV", "production"); vi.stubEnv("META_MEASUREMENT_APPROVED", META_CONSENT_VERSION);
  vi.stubEnv("NEXT_PUBLIC_META_PIXEL_ID", "1912751453433745"); vi.stubEnv("META_CONVERSIONS_ACCESS_TOKEN", "isolated-nonsecret-test-token"); vi.stubEnv("META_GRAPH_API_VERSION", "v99.0");
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ events_received: 1 }) }))); };
const clock = (iso: string) => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(iso)); };
/** Next가 붙이는 Expires(Max-Age와 같은 뜻)는 비교에서 뺀다. */
const setCookies = (response: Response) => response.headers.getSetCookie().map(line => line.replace(/ Expires=[^;]+;/, ""));
const sent = () => vi.mocked(fetch).mock.calls.filter(([url]) => String(url).startsWith("https://graph.facebook.com/")).map(([, init]) => JSON.parse(String(init?.body)).data[0]);

/** 이 브라우저 한 번 방문: 화면(예전 카드 옮김) → 서버 GET → 화면(설정 반영·클릭 식별자 저장/지움·무료 이벤트) → 픽셀 창. */
async function visit(jar: Jar, local: ReturnType<typeof storage>, answered = true) {
  const session = storage();
  vi.stubGlobal("window", { location: { origin: "https://www.gyeolreport.com", protocol: "https:", hostname: "www.gyeolreport.com", pathname: "/mind", search: LANDING, hash: "" },
    sessionStorage: session, localStorage: local, dispatchEvent: () => true });
  vi.stubGlobal("sessionStorage", session); vi.stubGlobal("localStorage", local);
  vi.stubGlobal("document", { get cookie() { return header(jar); }, set cookie(line: string) { write(jar, line); } });
  // MetaPixel: 서버에 묻기 전에 localStorage에만 있는 예전 카드 기록을 표시 쿠키로(같은 함수).
  const moved = oldCardCookie(OLD_CARD_SEEN_KEYS.some(key => local.getItem(key) !== null), header(jar), true);
  if (moved) write(jar, moved);
  const frame = { postMessage: vi.fn() };
  const free = () => frame.postMessage.mock.calls.map(([m]) => m.event).filter(e => String(e).startsWith("Free"));
  if (!answered) return { result: null, card: null, free, frame: null as string | null };
  const response = await GET(req("/api/analytics/meta", jar));
  for (const line of response.headers.getSetCookie()) write(jar, line);
  const result = await response.json();
  if (result.tester === true) local.setItem("gyeol-test-browser-v1", "1");
  vi.resetModules();
  const client = await import("../../../src/lib/analytics/client");
  const known = result.choice === true ? true : result.choice === false ? false : null, cohort = result.cohort;
  client.setMetaChoice(result.ready === true ? known : false, result.optout === true);
  client.setAdChange(result.ad === true);
  if (result.ad === true) client.rememberAdClicks(LANDING); else if (cohort) client.clearAdClicks(true);
  // 창은 보낼 수 있는 브라우저에만 그려진다(MetaPixel: allowed && ready).
  const drawn = result.ready === true && (known === true || known === null);
  let html: string | null = null;
  if (drawn) {
    const pixel = await PIXEL(req("/api/analytics/meta/pixel", jar));
    expect(pixel.status).toBe(200); html = await pixel.text();
    client.setMetaFrame(frame as unknown as Window);
  } else expect((await PIXEL(req("/api/analytics/meta/pixel", jar))).status).toBe(404);
  for (const step of ["m_q_first", "m_q_core", "m_share_first", "m_q_first"]) client.freeStep(step);
  // 카드 글: 서버 답 ad(이 브라우저에 X를 보내는가)로 고른다 — 신규 판 = 지금 보내는 곳 Meta · X, 기존 판 = 지금 안내 + 「시행일부터 X」.
  const card = result.ready === true && adCardFor(known, cohort) ? (result.ad === true ? "신규 판" : "기존 판") : null;
  return { result, card, free, frame: html };
}

beforeEach(() => { ready(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); fake.row = null; fake.rpc.mockClear(); fake.currentUser.mockReset(); fake.currentUser.mockImplementation(async () => null); });

describe("판정 함수 adCohort(화면·서버 공용)", () => {
  it("공지 전에는 모두 기존(표시 안 씀) · 공지 기간에는 증거로 판정하고 표시를 쓴다 · 시행 뒤에는 표시를 새로 쓰지 않는다", () => {
    const at = (iso: string) => Date.parse(iso);
    expect(adCohort({}, at(PRE))).toEqual({ cohort: "existing", mark: null });
    expect(adCohort({ mark: NEW_MARK }, at(PRE))).toEqual({ cohort: "existing", mark: null });
    expect(adCohort({}, at(NOTICE))).toEqual({ cohort: "new", mark: NEW_MARK });
    expect(adCohort({}, at(MID))).toEqual({ cohort: "new", mark: "new.notice-20261212-x.20261220" });
    for (const evidence of [{ oldCard: true }, { consent: true }, { oldAccount: true }, { mark: OLD_MARK }, { mark: OLD_MARK, consent: true }]) {
      const result = adCohort(evidence, at(BEFORE));
      expect(result.cohort, JSON.stringify(evidence)).toBe("existing");
      expect(result.mark, JSON.stringify(evidence)).toBe(evidence.mark === OLD_MARK ? null : "old.notice-20261212-x.20270111");
    }
    // 신규 표시는 그 뒤에도 신규(신규가 고른 동의·거부 쿠키, 남아 있던 카드 기록보다 앞선다). 옛 계정 로그인만 기존으로 바꾼다.
    expect(adCohort({ mark: NEW_MARK, consent: true, oldCard: true }, at(BEFORE))).toEqual({ cohort: "new", mark: null });
    expect(adCohort({ mark: NEW_MARK, oldAccount: true }, at(BEFORE))).toEqual({ cohort: "existing", mark: "old.notice-20261212-x.20270111" });
    expect(adCohort({}, at(AFTER))).toEqual({ cohort: "new", mark: null });
    expect(adCohort({ oldCard: true }, at(AFTER))).toEqual({ cohort: "existing", mark: null });
  });
  it("표시 값은 종류·안내 판·날짜(KST)뿐 — 다른 판·꼴이 틀린 표시는 없는 것으로 본다", () => {
    expect(adCohortMark("new", Date.parse("2026-12-12T23:30:00+09:00"))).toBe("new.notice-20261212-x.20261212");
    expect(adCohortMark("old", Date.parse("2026-12-12T15:30:00Z"))).toBe("old.notice-20261212-x.20261213"); // 한국 날짜
    expect(META_NOTICE_VERSION).toBe("notice-20261212-x");
    for (const bad of ["new.notice-20261109-optout.20261212", "new", "new.notice-20261212-x", "x.notice-20261212-x.20261212", "new.notice-20261212-x.2026121", undefined, 1]) expect(adCohortMarkKind(bad)).toBeNull();
    expect(adCohortMarkKind(NEW_MARK)).toBe("new"); expect(adCohortMarkKind(OLD_MARK)).toBe("old");
  });
  it("켜짐: 시행 뒤 모두, 공지일부터 신규만 · 옛 계정 판정은 공지일 전 가입(가입일을 모르면 기존 — 안전한 쪽)", () => {
    expect([PRE, NOTICE, BEFORE, AFTER].map(iso => adOnFor("new", Date.parse(iso)))).toEqual([false, true, true, true]);
    expect([PRE, NOTICE, BEFORE, AFTER].map(iso => adOnFor("existing", Date.parse(iso)))).toEqual([false, false, false, true]);
    expect([PRE, NOTICE].map(iso => adNoticeOn(Date.parse(iso)))).toEqual([false, true]);
    expect(accountBeforeNotice("2026-12-11T14:59:59.999Z")).toBe(true); expect(accountBeforeNotice("2026-12-11T15:00:00Z")).toBe(false);
    for (const unknown of [undefined, null, "", "not-a-date"]) expect(accountBeforeNotice(unknown)).toBe(true);
  });
  it("예전 카드 기록 옮기기(화면): 공지 기간에만, 표시가 없을 때만 old 표시를 쓴다", () => {
    expect(OLD_CARD_SEEN_KEYS).toEqual(["gyeol-meta-card-seen:notice-20261109-optout", "gyeol-meta-card-seen:meta-20261020-v2"]);
    const now = Date.parse(MID);
    expect(oldCardCookie(true, "", true, now)).toBe(`${AD_COHORT_COOKIE}=old.notice-20261212-x.20261220; Max-Age=31536000; Path=/; SameSite=Lax; Secure`);
    expect(oldCardCookie(false, "", true, now)).toBeNull();
    expect(oldCardCookie(true, `a=1; ${AD_COHORT_COOKIE}=${NEW_MARK}`, true, now)).toBeNull();
    expect(oldCardCookie(true, `${AD_COHORT_COOKIE}=${OLD_MARK}`, true, now)).toBeNull();
    expect(oldCardCookie(true, "", true, Date.parse(PRE))).toBeNull(); expect(oldCardCookie(true, "", true, Date.parse(AFTER))).toBeNull();
  });
  it("안내 카드: 기록 없음은 누구나 · 동의한 기존 이용자도 한 번 · 거부·동의한 신규·서버 답 전은 없음", () => {
    expect([null, true, false, undefined].map(c => adCardFor(c, "existing"))).toEqual([true, true, false, false]);
    expect([null, true, false, undefined].map(c => adCardFor(c, "new"))).toEqual([true, false, false, false]);
    expect([null, true, false].map(c => adCardFor(c, undefined))).toEqual([true, false, false]); // 공지 전(서버가 cohort를 싣지 않음) = 예전 규칙
  });
});

/**
 * 판정 표: [신규 · 기존(카드 기록 쿠키 · 카드 기록 localStorage · 동의/거부 쿠키 · 옛 계정 로그인)] × [공지 전 · 공지일 · 시행 직전 · 시행 뒤]
 *  × [동의 · 기록 없음 · 거부 · 서버 답 전] × [시험 브라우저] → X 코드 · 무료 이벤트 · 클릭 식별자 저장/삭제 · 카드.
 */
type Consent = "동의" | "기록 없음" | "거부" | "서버 답 전";
type Variant = { name: string; group: "신규" | "기존"; seed: (jar: Jar, local: ReturnType<typeof storage>, iso: string, consent: Consent) => void; skip?: (consent: Consent) => boolean; signedIn?: boolean };
const consentCookie = (jar: Jar, consent: Consent) => { if (consent === "동의") jar.set(META_CONSENT_COOKIE, YES); if (consent === "거부") jar.set(META_CONSENT_COOKIE, NO); };
const VARIANTS: Variant[] = [
  // 신규: 공지 뒤 처음 온 브라우저. 기록 없음은 첫 방문(표시 없음), 동의·거부는 신규로 판정된 뒤 고른 것(신규 표시 + 동의·거부 쿠키). 공지 전에는 표시가 있을 수 없다.
  { name: "신규", group: "신규", seed: (jar, _l, iso, consent) => { if (consent !== "기록 없음" && consent !== "서버 답 전" && iso !== PRE) jar.set(AD_COHORT_COOKIE, NEW_MARK); consentCookie(jar, consent); } },
  { name: "기존 · 예전 카드 쿠키", group: "기존", seed: (jar, _l, _i, consent) => { jar.set("gyeol_meta_card_seen", "notice-20261109-optout"); consentCookie(jar, consent); } },
  { name: "기존 · 예전 카드 localStorage만", group: "기존", seed: (jar, local, _i, consent) => { local.setItem("gyeol-meta-card-seen:notice-20261109-optout", "1765000000000"); consentCookie(jar, consent); } },
  { name: "기존 · 예전 동의/거부 쿠키", group: "기존", seed: (jar, _l, _i, consent) => consentCookie(jar, consent), skip: consent => consent === "기록 없음" || consent === "서버 답 전" },
  // 옛 계정 로그인: 신규로 보던 브라우저(신규 표시 + 그때 저장한 클릭 식별자)가 공지일 전 가입 계정으로 로그인.
  { name: "기존 · 옛 계정 로그인", group: "기존", signedIn: true, seed: (jar, _l, iso, consent) => {
    if (iso !== PRE) { jar.set(AD_COHORT_COOKIE, NEW_MARK); jar.set("gyeol-ad-fbc", FBC); jar.set("gyeol-ad-twclid", TWCLID); }
    jar.set("sb-project-auth-token", "isolated"); consentCookie(jar, consent); } },
];

describe("판정 표: 신규·기존 × 공지 전·공지일·시행 직전·시행 뒤 × 동의·기록 없음·거부·서버 답 전 × 시험 브라우저", () => {
  for (const variant of VARIANTS) for (const [when, iso] of TIMES) {
    it(`${variant.name} · ${when}`, async () => {
      const rows: string[] = [];
      for (const consent of ["동의", "기록 없음", "거부", "서버 답 전"] as const) for (const tester of [false, true]) {
        if (variant.skip?.(consent)) continue;
        clock(iso); fake.row = consent === "동의" ? { agreed: true, version: META_CONSENT_VERSION } : null;
        fake.currentUser.mockImplementation(async () => variant.signedIn ? OLD_ACCOUNT : null);
        const jar: Jar = new Map(), local = storage();
        variant.seed(jar, local, iso, consent); if (tester) jar.set("gyeol-test-browser", "1");
        const label = `${variant.name} · ${when} · ${consent} · ${tester ? "시험" : "보통"}`;
        const { result, card, free, frame } = await visit(jar, local, consent !== "서버 답 전");
        // 기대값: 켜짐 = 시행 뒤 모두, 공지일부터 신규만. 보냄 = 서버 답 뒤 · 거부 아님 · 시험 아님.
        const on = iso === AFTER || (iso !== PRE && variant.group === "신규");
        const sends = consent !== "서버 답 전" && consent !== "거부" && !tester;
        expect(frame === null ? null : frame.includes("static.ads-twitter.com"), `${label} X 코드`).toBe(sends ? on : null);
        if (frame && !on) for (const word of ["twq", "twitter", "ri334", "Free"]) expect(frame, label).not.toContain(word);
        expect(free(), `${label} 무료 이벤트`).toEqual(sends && on ? ["FreeStart", "FreeCoreDone", "FreeShare"] : []);
        // 처음 상태(서버 답 전이면 그대로 남는다): 옛 계정 변형은 신규로 보던 때 저장한 클릭 식별자·신규 표시가 있다.
        const seeded: Jar = new Map(); variant.seed(seeded, storage(), iso, consent);
        const clicks = [jar.get("gyeol-ad-fbc"), jar.get("gyeol-ad-twclid")];
        expect(clicks, `${label} 클릭 식별자`).toEqual(sends && on ? [expect.stringMatching(/^fb\.1\.\d{13}\.IwAR_valid-click_123$/), "tw_valid-click_123"]
          : consent === "서버 답 전" ? [seeded.get("gyeol-ad-fbc"), seeded.get("gyeol-ad-twclid")] : [undefined, undefined]);
        // 카드: 서버 답 뒤, 시험 아님(서버 ready), 기록 없음 = 누구나 · 동의 = 기존만(공지일부터). 신규 판 = X에 보내는 브라우저(공지일 뒤 신규 · 시행 뒤 모두).
        // 시험 브라우저는 가입일을 보지 않는다(아무것도 보내지 않고 카드도 없다) — 옛 계정 변형은 쿠키(신규 표시)대로 new.
        const cohort = iso === PRE ? undefined : variant.group === "신규" || (variant.signedIn && (iso === AFTER || tester)) || (iso === AFTER && variant.name.includes("localStorage") && consent === "기록 없음") ? "new" : "existing";
        expect(result?.cohort, `${label} cohort`).toBe(consent === "서버 답 전" ? undefined : cohort);
        const showCard = consent !== "서버 답 전" && !tester && (consent === "기록 없음" || (consent === "동의" && cohort === "existing"));
        // 시행 뒤에는 기존도 신규 판(지난 예고 대신 지금 보내는 곳).
        expect(card, `${label} 카드`).toBe(showCard ? (cohort === "new" || iso === AFTER ? "신규 판" : "기존 판") : null);
        // 판정 표시: 공지 기간에만 쓴다. 서버 답을 받은 보통 브라우저 = 신규 new · 기존 old(옛 계정은 new → old). 서버 답 전·시험 브라우저는 서버가 쓰지 않는다
        // (localStorage 카드 기록만 화면이 old로 옮김). 공지 전·시행 뒤에는 새로 쓰지 않는다.
        const mark = jar.get(AD_COHORT_COOKIE), day = iso === NOTICE ? "20261212" : "20270111";
        if (iso === NOTICE || iso === BEFORE) {
          if (consent === "서버 답 전" || tester) expect(mark, `${label} 표시`).toBe(variant.name.includes("localStorage") ? `old.notice-20261212-x.${day}` : seeded.get(AD_COHORT_COOKIE));
          else expect(mark, `${label} 표시`).toBe(variant.group === "신규" && seeded.has(AD_COHORT_COOKIE) ? NEW_MARK : `${variant.group === "신규" ? "new" : "old"}.notice-20261212-x.${day}`);
        } else expect(mark, `${label} 표시`).toBe(seeded.get(AD_COHORT_COOKIE));
        rows.push(`${consent}·${tester ? "시험" : "보통"}`);
        vi.useRealTimers(); vi.unstubAllGlobals(); ready();
      }
      expect(rows.length).toBeGreaterThanOrEqual(4);
    });
  }
});

describe("로그인으로 신규 → 기존(공지일 전 가입 계정): 그때부터 시행일까지 X · 무료 이벤트 · 클릭 식별자를 멈추고 클릭 식별자 쿠키를 지운다", () => {
  it("신규 방문(클릭 식별자 저장·X 켜짐) → 옛 계정 로그인 → 지움·꺼짐(Meta 서버 전송 fbc도 없음) → 로그아웃해도 기존 → 시행일에 다시 켜짐", async () => {
    const jar: Jar = new Map(), local = storage();
    clock(MID);
    const first = await visit(jar, local);
    expect(first.result).toEqual({ choice: null, ready: true, optout: true, ad: true, cohort: "new" });
    expect(jar.get(AD_COHORT_COOKIE)).toBe("new.notice-20261212-x.20261220"); expect(jar.get("gyeol-ad-twclid")).toBe("tw_valid-click_123"); expect(jar.has("gyeol-ad-fbc")).toBe(true);
    expect(first.frame).toContain('"twclid":"tw_valid-click_123"'); expect(first.free()).toEqual(["FreeStart", "FreeCoreDone", "FreeShare"]);
    expect(first.card).toBe("신규 판");

    // 로그인(카카오·구글 OAuth → 콜백 → 새 화면). 서버가 가입일을 보고 기존으로 바꾸며 클릭 식별자 쿠키 둘을 지운다(같은 응답).
    jar.set("sb-project-auth-token", "isolated"); fake.currentUser.mockImplementation(async () => OLD_ACCOUNT);
    const response = await GET(req("/api/analytics/meta", jar));
    const lines = setCookies(response);
    expect(lines.find(l => l.startsWith(`${AD_COHORT_COOKIE}=`))).toMatch(/^gyeol_ad_cohort=old\.notice-20261212-x\.20261220; Path=\/; Max-Age=31536000; Secure; SameSite=lax$/);
    expect(lines.filter(l => /^gyeol-ad-(fbc|twclid)=;/.test(l) && /Max-Age=0/.test(l))).toHaveLength(2);
    expect(await response.json()).toEqual({ choice: null, ready: true, optout: true, cohort: "existing" });
    expect(fake.currentUser).toHaveBeenCalledTimes(1);

    jar.delete("gyeol-ad-fbc"); jar.delete("gyeol-ad-twclid"); jar.delete(AD_COHORT_COOKIE); jar.set(AD_COHORT_COOKIE, NEW_MARK); // 같은 상태에서 화면 전체 흐름으로 다시
    jar.set("gyeol-ad-fbc", FBC); jar.set("gyeol-ad-twclid", TWCLID);
    const second = await visit(jar, local);
    expect(second.result).toEqual({ choice: null, ready: true, optout: true, cohort: "existing" });
    expect(jar.has("gyeol-ad-fbc")).toBe(false); expect(jar.has("gyeol-ad-twclid")).toBe(false); expect(adCohortMarkKind(jar.get(AD_COHORT_COOKIE))).toBe("old");
    expect(second.frame).not.toContain("twq"); expect(second.free()).toEqual([]);
    expect(second.card).toBe("기존 판");

    // Meta 서버 전송: 지워진 뒤 다시 실린 fbc 쿠키가 있어도(예: 다른 탭) 기존 브라우저에는 붙이지 않는다.
    vi.mocked(fetch).mockClear();
    const posted = await POST(req("/api/analytics/meta", new Map([...jar, ["gyeol-ad-fbc", FBC]]), { method: "POST", body: { event: "PageView", requestId: RID } }));
    expect(posted.status).toBe(200); expect(sent()[0].user_data.fbc).toBeUndefined();

    // 로그아웃해도 기존(표시 old). 가입일을 다시 보지 않는다.
    jar.delete("sb-project-auth-token"); fake.currentUser.mockClear();
    const third = await visit(jar, local);
    expect(third.result).toEqual({ choice: null, ready: true, optout: true, cohort: "existing" }); expect(fake.currentUser).not.toHaveBeenCalled();

    // 시행일: 모두 같은 규칙.
    vi.setSystemTime(new Date(AFTER));
    const fourth = await visit(jar, local);
    expect(fourth.result).toEqual({ choice: null, ready: true, optout: true, ad: true, cohort: "existing" });
    expect(fourth.frame).toContain("static.ads-twitter.com"); expect(fourth.free()).toEqual(["FreeStart", "FreeCoreDone", "FreeShare"]);
  });
  it("공지일 뒤 가입한 계정으로 로그인하면 신규 그대로(클릭 식별자 유지) · 가입일을 못 읽으면 기존으로(안전한 쪽) · 로그인 확인이 실패하면 그 방문은 신규 그대로", async () => {
    clock(MID);
    for (const [user, expected] of [[NEW_ACCOUNT, "new"], [{ id: "user-unknown" }, "existing"], [null, "new"]] as const) {
      const jar: Jar = new Map([[AD_COHORT_COOKIE, NEW_MARK], ["sb-project-auth-token", "isolated"], ["gyeol-ad-twclid", TWCLID]]);
      fake.currentUser.mockImplementation(async () => user);
      const response = await GET(req("/api/analytics/meta", jar)), body = await response.json();
      expect(body.cohort, JSON.stringify(user)).toBe(expected); expect(body.ad === true, JSON.stringify(user)).toBe(expected === "new");
      expect(response.headers.getSetCookie().some(l => l.startsWith("gyeol-ad-twclid=;")), JSON.stringify(user)).toBe(expected === "existing");
    }
  });
  it("가입일은 공지 기간 · 쿠키로 신규인 로그인 브라우저만 본다(기존으로 정해진 브라우저 · 공지 전 · 시행 뒤 · 시험 브라우저는 보지 않음)", async () => {
    fake.currentUser.mockImplementation(async () => OLD_ACCOUNT);
    const signed = (extra: [string, string][]) => new Map<string, string>([["sb-project-auth-token", "isolated"], [META_CONSENT_COOKIE, YES], ...extra]);
    fake.row = { agreed: true, version: META_CONSENT_VERSION };
    for (const [iso, jar] of [[MID, signed([[AD_COHORT_COOKIE, OLD_MARK]])], [MID, signed([])], [PRE, signed([[AD_COHORT_COOKIE, NEW_MARK]])], [AFTER, signed([[AD_COHORT_COOKIE, NEW_MARK]])], [MID, signed([[AD_COHORT_COOKIE, NEW_MARK], ["gyeol-test-browser", "1"]])]] as const) {
      clock(iso); fake.currentUser.mockClear();
      await GET(req("/api/analytics/meta", jar));
      expect(fake.currentUser, `${iso} ${header(jar)}`).not.toHaveBeenCalled();
      vi.useRealTimers();
    }
    clock(MID); fake.currentUser.mockClear();
    await GET(req("/api/analytics/meta", signed([[AD_COHORT_COOKIE, NEW_MARK]])));
    expect(fake.currentUser).toHaveBeenCalledTimes(1);
  });
});

describe("판정 표시 쿠키(서버)", () => {
  it("공지 기간에 이미 있는 표시는 서버 쿠키로 다시 써서 1년을 지킨다(브라우저가 쓴 쿠키는 Safari가 7일로 줄일 수 있음) · 시험 브라우저에는 쓰지 않는다 · 시행 뒤에는 쓰지 않는다", async () => {
    clock(MID);
    const again = setCookies(await GET(req("/api/analytics/meta", new Map([[AD_COHORT_COOKIE, OLD_MARK]]))));
    expect(again).toEqual([`${AD_COHORT_COOKIE}=${OLD_MARK}; Path=/; Max-Age=31536000; Secure; SameSite=lax`]);
    expect((await GET(req("/api/analytics/meta", new Map([["gyeol-test-browser", "1"]])))).headers.getSetCookie()).toEqual([]);
    vi.setSystemTime(new Date(AFTER));
    expect((await GET(req("/api/analytics/meta", new Map([[AD_COHORT_COOKIE, OLD_MARK]])))).headers.getSetCookie()).toEqual([]);
    expect((await GET(req("/api/analytics/meta", new Map()))).headers.getSetCookie()).toEqual([]);
  });
  it("다른 안내 판의 표시·꼴이 틀린 표시는 없는 것으로 보고 새로 판정한다", async () => {
    clock(MID);
    for (const bad of ["new.notice-20261109-optout.20261201", "new", "old.notice-20261212-x.x"]) {
      const response = await GET(req("/api/analytics/meta", new Map([[AD_COHORT_COOKIE, bad], ["gyeol_meta_card_seen", "notice-20261109-optout"]])));
      expect((await response.json()).cohort, bad).toBe("existing");
      expect(setCookies(response), bad).toEqual([`${AD_COHORT_COOKIE}=old.notice-20261212-x.20261220; Path=/; Max-Age=31536000; Secure; SameSite=lax`]);
    }
  });
  it("화면 연결: 서버에 묻기 전에 예전 카드 기록을 옮기고(같은 함수), 서버 답의 cohort로 카드를 띄울지 · ad로 카드 판을 고른다", () => {
    const source = readFileSync("src/components/analytics/MetaPixel.tsx", "utf8");
    expect(source).toContain("oldCardCookie(OLD_CARD_SEEN_KEYS.some(key => localStorage.getItem(key) !== null), document.cookie, location.protocol === \"https:\")");
    expect(source).toContain('const group = result.cohort === "new" || result.cohort === "existing" ? result.cohort as AdCohort : undefined;');
    expect(source).toContain('data-meta-card="notice" data-ad-cohort={cohort === "new" ? "new" : "existing"}');
    expect(source).toContain("{ad ? <p>{adNewCardNotice}</p> : <>");
  });
});
