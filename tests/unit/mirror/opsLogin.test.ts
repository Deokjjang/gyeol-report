// 시험 서버 운영자(ops) 로그인(덕짱 5 답 3): 주소만으로는 로그인하지 않는다 — ?as=ops는 비밀번호 칸, POST 비밀번호로 실제 로그인.
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ signIns: [] as { email: string; password: string }[], good: "ops-secret-1" }));
vi.mock("@supabase/ssr", () => ({
  createServerClient: (_u: string, _k: string, o: { cookies: { setAll: (cs: { name: string; value: string; options: object }[]) => void } }) => ({
    auth: { signInWithPassword: async (a: { email: string; password: string }) => {
      h.signIns.push(a);
      const ok = a.email === "p6e-ops@gyeol.local" ? a.password === h.good : a.password === "shared";
      if (ok) o.cookies.setAll([{ name: "sb-auth", value: "session", options: { path: "/" } }]);
      return { error: ok ? null : { message: "invalid" } };
    } },
  }),
}));
vi.mock("../../../src/lib/account/localDevAccount", () => ({ localDevAuthAllowed: () => true, LOCAL_DEV_ACCOUNT: { email: "dev@gyeol.local", password: "shared" } }));
import { GET, POST } from "../../../src/app/dev/v5-login/route";

const BASE = "http://localhost:3460";
const post = (body: Record<string, string>) => new NextRequest(`${BASE}/dev/v5-login`, { method: "POST", body: new URLSearchParams(body), headers: { "content-type": "application/x-www-form-urlencoded" } });
beforeEach(() => { h.signIns = []; vi.useFakeTimers({ toFake: ["setTimeout"] }); });
afterEach(() => { vi.useRealTimers(); });

describe("운영자(ops) 로그인", () => {
  it("?as=ops 주소는 비밀번호 칸만 보이고 로그인하지 않는다(쿠키 없음)", async () => {
    const r = await GET(new NextRequest(`${BASE}/dev/v5-login?as=ops&next=%2Fadmin%2Fmirror-items`));
    expect(r.status).toBe(200);
    const html = await r.text();
    expect(html).toContain('data-ops-login');
    expect(html).toContain('name="next" value="/admin/mirror-items"');
    expect(html).toContain('type="password"');
    expect(r.headers.get("set-cookie")).toBeNull();
    expect(h.signIns).toHaveLength(0);
  });
  it("틀린 비밀번호는 401 + 같은 칸, 쿠키 없음 · 빈 칸은 400", async () => {
    const p = POST(post({ password: "nope", next: "/admin/mirror-items" }));
    await vi.runAllTimersAsync();
    const r = await p;
    expect(r.status).toBe(401);
    expect(await r.text()).toContain("비밀번호가 맞지 않아요.");
    expect(r.headers.get("set-cookie")).toBeNull();
    expect((await POST(post({ next: "/" }))).status).toBe(400);
    expect(h.signIns).toEqual([{ email: "p6e-ops@gyeol.local", password: "nope" }]);
  });
  it("맞는 비밀번호면 ops 계정으로 로그인 세션을 심고 next로(303) · 바깥 주소 next는 / 로", async () => {
    const r = await POST(post({ password: h.good, next: "/admin/mirror-items" }));
    expect(r.status).toBe(303);
    expect(r.headers.get("location")).toBe(`${BASE}/admin/mirror-items`);
    expect(r.headers.get("set-cookie")).toContain("sb-auth=session");
    expect(new URL((await POST(post({ password: h.good, next: "//evil.example" }))).headers.get("location")!).pathname).toBe("/");
  });
  it("다른 시험 계정은 지금처럼 주소로 바로(공용 검수 비밀번호)", async () => {
    const r = await GET(new NextRequest(`${BASE}/dev/v5-login?as=t5&next=/`));
    expect(r.status).toBe(307);
    expect(h.signIns).toEqual([{ email: "p6e-t5@gyeol.local", password: "shared" }]);
  });
  it("next 값은 칸에 넣을 때 이스케이프한다", async () => {
    const html = await (await GET(new NextRequest(`${BASE}/dev/v5-login?as=ops&next=${encodeURIComponent('/a"><script>x</script>')}`))).text();
    expect(html).not.toContain("<script>x</script>");
  });
});
