import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
// ads-01(MAIN-01 §12) 브라우저 쪽: 무료 이벤트(퍼널 이름표 → 픽셀 창) · 광고 클릭 식별자 쿠키 저장/삭제.
// [꺼짐/켜짐(서버 GET 응답 ad — 시행 뒤 모두, ads-01.1: 공지일부터 신규)] × [동의 · 기록 없음 · 거부 · 서버 답 전] × [시험 브라우저] — Meta·X 네트워크 없음(픽셀 창은 가짜 postMessage).
// 신규·기존 판정과 서버까지 이은 표는 adsCohort.test.ts.
const storage = () => { const values = new Map<string, string>(); return { getItem: (k: string) => values.get(k) ?? null, setItem: (k: string, v: string) => void values.set(k, v), removeItem: (k: string) => void values.delete(k), clear: () => values.clear() }; };
const LANDING = "?utm_source=meta&fbclid=IwAR_valid-click_123&twclid=tw_valid-click_123&email=private";
let cookies: string[] = [], steps: unknown[] = [];
beforeEach(() => {
  vi.resetModules(); cookies = []; steps = [];
  vi.stubEnv("NODE_ENV", "production");
  const session = storage(), local = storage();
  vi.stubGlobal("sessionStorage", session); vi.stubGlobal("localStorage", local);
  vi.stubGlobal("window", { location: { origin: "https://www.gyeolreport.com", protocol: "https:", hostname: "www.gyeolreport.com", pathname: "/mind", search: LANDING, hash: "" },
    sessionStorage: session, localStorage: local, dispatchEvent: (e: CustomEvent) => { steps.push(e.detail); return true; } });
  vi.stubGlobal("document", { set cookie(value: string) { cookies.push(value); }, get cookie() { return ""; } });
  vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({}) })));
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

type Choice = "동의" | "기록 없음" | "거부" | "서버 답 전";
/** MetaPixel이 서버 답을 받은 뒤 하는 순서 그대로: setMetaChoice → setAdChange → rememberAdClicks(처음 주소). 서버 답 전은 아무것도 부르지 않는다. */
async function boot(after: boolean, choice: Choice, tester: boolean) {
  if (tester) localStorage.setItem("gyeol-test-browser-v1", "1");
  const client = await import("../../../src/lib/analytics/client");
  const frame = { postMessage: vi.fn() };
  if (choice !== "서버 답 전") {
    client.setMetaChoice(choice === "동의" ? true : choice === "거부" ? false : null, true);
    client.setAdChange(after); client.rememberAdClicks(LANDING);
  }
  client.setMetaFrame(frame as unknown as Window);
  const free = () => frame.postMessage.mock.calls.map(([m]) => m).filter(m => String(m.event).startsWith("Free"));
  return { client, frame, free };
}
const SAVED = ["gyeol-ad-fbc=fb.1.", "gyeol-ad-twclid=tw_valid-click_123; Max-Age=604800; Path=/; SameSite=Lax; Secure"];
const CLEARED = ["gyeol-ad-fbc=; Max-Age=0; Path=/; SameSite=Lax; Secure", "gyeol-ad-twclid=; Max-Age=0; Path=/; SameSite=Lax; Secure"];

describe("[날짜 전/후] × [동의 · 기록 없음 · 거부 · 서버 답 전] × [시험 브라우저]: 무료 이벤트 · 클릭 식별자 저장", () => {
  for (const after of [false, true]) for (const choice of ["동의", "기록 없음", "거부", "서버 답 전"] as const) for (const tester of [false, true]) {
    const sends = after && (choice === "동의" || choice === "기록 없음") && !tester;
    it(`${after ? "날짜 후" : "날짜 전"} · ${choice} · ${tester ? "시험 브라우저" : "보통 브라우저"} → ${sends ? "보냄·저장" : "없음"}`, async () => {
      const { client, free } = await boot(after, choice, tester);
      for (const step of ["m_q_first", "m_q_first", "m_q_core", "m_share_first", "m_share_first", "land", "m_q_seventeen"]) client.freeStep(step);
      expect(free().map(m => m.event)).toEqual(sends ? ["FreeStart", "FreeCoreDone", "FreeShare"] : []);
      for (const m of free()) { expect(m).toEqual({ type: "gyeol:pixel", event: m.event, params: {}, eventId: expect.stringMatching(/^[a-f0-9-]{36}$/) }); }
      // 저장: 시행일 뒤·보낼 수 있는 브라우저만. 거부는 저장 대신 바로 지운다(시행 전에도 — 지울 것이 없으면 빈 지움).
      const saved = cookies.filter(c => !c.includes("Max-Age=0"));
      if (sends) { expect(saved).toHaveLength(2); expect(saved[0]).toMatch(/^gyeol-ad-fbc=fb\.1\.\d{13}\.IwAR_valid-click_123; Max-Age=604800; Path=\/; SameSite=Lax; Secure$/); expect(saved[1]).toBe(SAVED[1]); }
      else expect(saved).toEqual([]);
      expect(cookies.filter(c => c.includes("Max-Age=0"))).toEqual(choice === "거부" ? CLEARED : []);
      for (const c of cookies) for (const word of ["utm_", "email", "private"]) expect(c).not.toContain(word);
    });
  }
});

describe("무료 이벤트·클릭 식별자: 경계와 지움", () => {
  it("서버 답 전에 온 단계는 표시를 남기지 않는다 — 답을 받은 뒤 같은 세션의 다음 단계는 보낸다(답 전 단계를 나중에 몰아 보내지는 않음)", async () => {
    const { client, free } = await boot(true, "서버 답 전", false);
    client.freeStep("m_q_first"); expect(free()).toEqual([]); expect(sessionStorage.getItem("gyeol-ad-free:FreeStart")).toBeNull();
    client.setMetaChoice(null, true); client.setAdChange(true); client.freeStep("m_q_first");
    expect(free().map(m => m.event)).toEqual(["FreeStart"]);
  });
  it("브라우저 세션당 1번: 새로 연 화면(모듈 새로 읽기)에서도 같은 세션이면 다시 보내지 않는다", async () => {
    const first = await boot(true, "기록 없음", false); first.client.freeStep("m_share_first");
    vi.resetModules(); const second = await boot(true, "기록 없음", false); second.client.freeStep("m_share_first");
    expect(first.free()).toHaveLength(1); expect(second.free()).toHaveLength(0);
  });
  it("동의했다가 거부하면 그 자리에서 쿠키 둘을 지우고 그 뒤로는 저장·무료 이벤트 없음", async () => {
    const { client, free } = await boot(true, "동의", false);
    expect(cookies.filter(c => !c.includes("Max-Age=0"))).toHaveLength(2);
    client.setMetaChoice(false, true);
    expect(cookies.slice(-2)).toEqual(CLEARED);
    cookies = []; client.rememberAdClicks(LANDING); client.freeStep("m_q_first");
    expect(cookies).toEqual([]); expect(free()).toEqual([]);
  });
  it("미리보기·개발 주소에서는 아무것도 하지 않는다(운영 주소만)", async () => {
    Object.assign(window, { location: { origin: "https://gyeol-preview.vercel.app", protocol: "https:", hostname: "gyeol-preview.vercel.app", pathname: "/", search: LANDING, hash: "" } });
    const { client, free } = await boot(true, "동의", false); client.freeStep("m_q_first");
    expect(free()).toEqual([]); expect(cookies).toEqual([]);
  });
  it("ads-01.1 꺼진 브라우저(기존 이용자, 시행 전)는 남아 있는 클릭 식별자만 지운다 — 없으면 아무것도 쓰지 않는다", async () => {
    const client = await import("../../../src/lib/analytics/client");
    client.clearAdClicks(true); expect(cookies).toEqual([]);
    vi.stubGlobal("document", { set cookie(value: string) { cookies.push(value); }, get cookie() { return "a=1; gyeol-ad-twclid=tw_valid-click_123"; } });
    client.clearAdClicks(true); expect(cookies).toEqual(CLEARED);
  });
  it("클릭 식별자가 없거나 꼴이 틀리면 쿠키를 쓰지 않는다(예전 값을 지우지도 않음)", async () => {
    const client = await import("../../../src/lib/analytics/client");
    client.setMetaChoice(true, true); client.setAdChange(true);
    for (const search of ["", "?utm_source=x", "?fbclid=short&twclid=%3Cscript%3E"]) client.rememberAdClicks(search);
    expect(cookies).toEqual([]);
  });
});

describe("퍼널 신호: funnel()이 단계 이름표만 알린다(퍼널 저장 규칙 그대로)", () => {
  it("보통 브라우저는 단계마다 신호, 시험 브라우저·서버 단계는 신호 없음. /api/funnel 전송은 예전 그대로", async () => {
    const { funnel, FUNNEL_STEP_EVENT } = await import("../../../src/lib/analytics/funnel");
    expect(FUNNEL_STEP_EVENT).toBe("gyeol:funnel-step");
    funnel("m_q_first"); funnel("m_q_first");
    expect(steps).toEqual(["m_q_first", "m_q_first"]); // 1번 거르기는 받는 쪽(freeStep) 몫
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(1);
    const body = String(vi.mocked(fetch).mock.calls[0][1]?.body);
    expect(JSON.parse(body).step).toBe("m_q_first"); for (const word of ["fbclid", "twclid", "IwAR", "tw_valid"]) expect(body).not.toContain(word);
    localStorage.setItem("gyeol-test-browser-v1", "1"); steps = [];
    funnel("m_share_first"); expect(steps).toEqual([]);
  });
});
