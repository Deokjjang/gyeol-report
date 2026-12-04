// 시험 서버 로그인 화면(SPEC D8): 터널 주소에서는 카카오 · Google을 흐리게(누를 수 없음) 두고 시험 계정 안내를 위에. 그 밖의 주소는 그대로.
// + 주인 화면 인앱 관문(REDESIGN-01 21.4): 인앱이면 기본 브라우저로 넘기는 화면(카톡 자동 · 안드로이드 크롬 · 아이폰 메뉴 그림), ?h=면 넘김 주소로.
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { LoginScreen } from "../../../src/components/mirror/screens";
import OwnerGate, { handoffNext } from "../../../src/components/mirror/BrowserGate";
import { inAppBrowser, inAppPlan } from "../../../src/lib/account/inAppBrowser";
import { contactFormOn, viewOf } from "../../../src/components/mirror/account/MeApp";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const at = (hostname: string, ua = IPHONE) => {
  vi.stubGlobal("location", { hostname, href: `https://${hostname}/start`, search: "", pathname: "/start" });
  vi.stubGlobal("navigator", { userAgent: ua });
  return renderToStaticMarkup(<LoginScreen next="/start" />);
};
afterEach(() => { vi.unstubAllGlobals(); });

describe("시험 서버 로그인", () => {
  it("터널 주소: 「시험 서버예요」 안내 · 새 계정 버튼이 먼저 · 카카오 · Google은 흐리고 눌리지 않는다", () => {
    const html = at("quiet-river-1234.trycloudflare.com");
    expect(html).toContain("시험 서버예요");
    expect(html).toContain("카카오 · Google 로그인은 여기서 쓰지 않아요.");
    expect(html.indexOf('data-trial-as="new"')).toBeLessThan(html.indexOf("카카오로 시작하기"));
    for (const as of ["new", "t0", "t5", "t40", "t100", "cust"]) expect(html).toContain(`data-trial-as="${as}"`);
    expect(html).toContain('href="/dev/v5-login?as=cust&amp;next=%2Fme"');
    expect(html.match(/disabled="" aria-disabled="true"/g)).toHaveLength(2);
  });
  it("인앱 브라우저로 터널 주소의 로그인 화면이 그려져도 시험 계정 안내 그대로 · Google 없음(21.4 — 인앱에서는 Google이 막힌다)", () => {
    const html = at("quiet-river-1234.trycloudflare.com", `${IPHONE} KAKAOTALK 10.0.0`);
    expect(html).toContain("시험 서버예요");
    expect(html).not.toContain('data-login="google"');
  });
  it("운영 · 로컬 주소: 안내 없음, 버튼 그대로", () => {
    for (const host of ["gyeolreport.com", "localhost"]) {
      const html = at(host);
      expect(html).not.toContain("시험 서버예요");
      expect(html).not.toContain("aria-disabled");
    }
    // 21.4: 인앱이면 Google 단추를 그리지 않는다(기본 브라우저에서만). 카카오는 그대로.
    const inApp = at("gyeolreport.com", `${IPHONE} KAKAOTALK 10.0.0`);
    expect(inApp).not.toContain('data-login="google"'); expect(inApp).toContain('data-login="kakao"'); expect(inApp).not.toContain("브라우저로 열기");
    expect(at("gyeolreport.com")).toContain('data-login="google"');
  });
});

const ANDROID = "Mozilla/5.0 (Linux; Android 14; SM-S921N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";
describe("주인 화면 인앱 관문(REDESIGN-01 21.4)", () => {
  const gate = (ua: string, search = "") => {
    const replace = vi.fn();
    vi.stubGlobal("location", { hostname: "gyeolreport.com", href: `https://gyeolreport.com/${search}`, search, pathname: "/", origin: "https://gyeolreport.com", replace });
    vi.stubGlobal("navigator", { userAgent: ua });
    return renderToStaticMarkup(<OwnerGate next="/"><main data-owner-app /></OwnerGate>);
  };
  it("넘기는 길: 카카오톡 = 자동(스킴) · 안드로이드의 다른 앱 = 크롬 intent · 아이폰의 다른 앱 = 메뉴 그림", () => {
    const plan = (ua: string) => inAppPlan(inAppBrowser(ua)!, ua);
    expect(plan(`${IPHONE} KAKAOTALK 10.0.0`)).toBe("auto"); expect(plan(`${ANDROID} KAKAOTALK 10.0.0`)).toBe("auto");
    expect(plan(`${ANDROID} Instagram 300.0`)).toBe("intent"); expect(plan(`${ANDROID} [FB_IAB/FB4A;FBAV/400.0;]`)).toBe("intent");
    expect(plan(`${IPHONE} Instagram 300.0`)).toBe("menu"); expect(plan(`${IPHONE} [FBAN/FBIOS;FBAV/400.0]`)).toBe("menu");
  });
  it("기본 브라우저는 화면 본체 그대로 · 인앱은 본체 대신 관문(본체 — three · 하늘 — 를 받지 않는다)", () => {
    expect(gate(IPHONE)).toContain("data-owner-app"); expect(gate(ANDROID)).toContain("data-owner-app");
    for (const ua of [`${IPHONE} KAKAOTALK 10.0.0`, `${IPHONE} Instagram 300.0`, `${ANDROID} Instagram 300.0`]) {
      const html = gate(ua);
      expect(html).not.toContain("data-owner-app"); expect(html).toContain("브라우저에서 이어서 할게요");
    }
  });
  it("카카오톡: 「브라우저로 열기」(자동이 안 될 때) · 안드로이드: 「크롬으로 열기」 · 아이폰 인스타: 메뉴 그림 + 「외부 브라우저에서 열기」 + 링크 복사", () => {
    const kakao = gate(`${IPHONE} KAKAOTALK 10.0.0`);
    expect(kakao).toContain('data-gate-plan="auto"'); expect(kakao).toContain("브라우저로 열기");
    const android = gate(`${ANDROID} Instagram 300.0`);
    expect(android).toContain('data-gate-plan="intent"'); expect(android).toContain("크롬으로 열기"); expect(android).toContain("data-gate-copy");
    const insta = gate(`${IPHONE} Instagram 300.0`);
    expect(insta).toContain('data-gate-plan="menu"'); expect(insta).toContain('data-gate-pic="top"'); expect(insta).toContain("「외부 브라우저에서 열기」 누르기"); expect(insta).toContain("data-gate-copy");
    expect(insta).not.toContain("data-gate-open");
  });
  it("측정 하고 돌아오기(R6 21.14): 시작 주소의 ?next=(사이트 안 경로만)를 넘김 주소에 싣는다 — /me · 바깥 주소는 싣지 않는다", () => {
    expect(handoffNext("/start", "?next=%2Freports%2Fr1")).toBe("/start?next=%2Freports%2Fr1");
    expect(handoffNext("/", "?next=/products")).toBe("/?next=%2Fproducts");
    expect(handoffNext("/start", "")).toBe("/start");
    expect(handoffNext("/me", "?next=%2Freports%2Fr1")).toBe("/me");
    for (const q of ["?next=%2F%2Fevil.example", "?next=https://evil.example", "?next=%2F%5Cevil.example", "?next=/api/mirror/handoff"]) expect(handoffNext("/start", q)).toBe("/start");
  });
  it("기본 브라우저로 ?h=토큰(43자)을 들고 오면 본체를 그리지 않는다(넘김 주소로 보낸다) — 이상한 토큰은 무시", () => {
    expect(gate(IPHONE, `?h=${"a".repeat(43)}`)).not.toContain("data-owner-app");
    expect(gate(IPHONE, "?h=bad")).toContain("data-owner-app");
  });
});

describe("내 리포트(REDESIGN-01 21.8)", () => {
  it("설정의 「내 리포트」(#reports)는 가입 정보 칸 없이 바로 서재 · 결제 · 선물의 「가입 정보 입력하기」(/account → #library)는 지금처럼 가입 정보 칸", () => {
    expect(viewOf("#reports")).toBe("reports"); expect(viewOf("#library")).toBe("library"); expect(viewOf("#settings")).toBe("main");
    expect(contactFormOn("reports", "required")).toBe(false);
    expect(contactFormOn("library", "required")).toBe(true); expect(contactFormOn("library", "complete")).toBe(false);
  });
});
