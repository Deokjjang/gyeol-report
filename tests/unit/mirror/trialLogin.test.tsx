// 시험 서버 로그인 화면(SPEC D8): 터널 주소에서는 카카오 · Google을 흐리게(누를 수 없음) 두고 시험 계정 안내를 위에. 그 밖의 주소는 그대로.
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { LoginScreen } from "../../../src/components/mirror/screens";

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
  it("인앱 브라우저로 터널 주소를 열어도 「브라우저로 열기」 대신 시험 계정(로그인이 필요 없다)", () => {
    const html = at("quiet-river-1234.trycloudflare.com", `${IPHONE} KAKAOTALK 10.0.0`);
    expect(html).not.toContain("data-in-app");
    expect(html).toContain("시험 서버예요");
  });
  it("운영 · 로컬 주소: 안내 없음, 버튼 그대로", () => {
    for (const host of ["gyeolreport.com", "localhost"]) {
      const html = at(host);
      expect(html).not.toContain("시험 서버예요");
      expect(html).not.toContain("aria-disabled");
    }
    expect(at("gyeolreport.com", `${IPHONE} KAKAOTALK 10.0.0`)).toContain('data-in-app="kakaotalk"');
  });
});
