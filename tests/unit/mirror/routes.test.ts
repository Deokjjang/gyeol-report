// 「남이 본 나」 주소 · 관문(명령 3: routes · root 두 개): /@아이디(마침표 포함) → /u/아이디, 배포 빌드에서는 상수로만 연다(지금은 둘 다 닫힘 — 배포 전 정지).
import { readFileSync } from "node:fs";
import { NextRequest, NextResponse } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { config, mirrorFriendTestFromPath, mirrorHandleFromPath, proxy } from "../../../src/proxy";
import { ACCOUNT_MOVED_TO_ME, MIRROR_ROOT_LIVE, MIRROR_ROUTES_LIVE, accountMovedToMe, mindForward, mirrorAppPath, mirrorMainPath, mirrorRootEnabled, mirrorRoutesEnabled } from "../../../src/lib/mirror/gate";
import { safeReturnPath } from "../../../src/lib/mirror/returnPath";
import { safeAccountNext } from "../../../src/lib/account/policy";
import { maskEmail, safeMirrorNext } from "../../../src/lib/mirror/api";
import { handleAccount, type AccountPort } from "../../../src/lib/account/handler";
import { ACCOUNT_POLICY_VERSIONS } from "../../../src/lib/account/policy";

afterEach(() => { vi.unstubAllEnvs(); });

describe("공개 관문 두 개(routes · root)", () => {
  it("배포 전 정지: 두 배포 상수는 꺼져 있다(숨은 공개 · 정식 공개는 덕짱님 지시 뒤 상수 커밋으로만)", () => {
    expect(MIRROR_ROUTES_LIVE).toBe(false);
    expect(MIRROR_ROOT_LIVE).toBe(false);
  });
  it("로컬 개발(next dev)에서는 둘 다 열리고, 배포 빌드 · 시험에서는 상수(꺼짐)를 따른다", () => {
    // MAIN-02: 새 메인은 root 공개면 "/", 숨은 공개면 /start. 테스트는 늘 /mind.
    vi.stubEnv("NODE_ENV", "development"); expect([mirrorRoutesEnabled(), mirrorRootEnabled(), mirrorMainPath(), mirrorAppPath()]).toEqual([true, true, "/", "/mind"]);
    vi.stubEnv("NODE_ENV", "production"); expect([mirrorRoutesEnabled(), mirrorRootEnabled(), mirrorMainPath(), mirrorAppPath()]).toEqual([false, false, "/start", "/mind"]);
    vi.stubEnv("NODE_ENV", "test"); expect([mirrorRoutesEnabled(), mirrorRootEnabled()]).toEqual([false, false]);
  });
  it("root는 routes가 열려 있을 때만 · /account → /me는 대조 완료 + root가 열려 있을 때만", () => {
    const src = readFileSync("src/lib/mirror/gate.ts", "utf8");
    expect(src).toMatch(/return dev\(\) \|\| \(MIRROR_ROUTES_LIVE && MIRROR_ROOT_LIVE\);/);
    expect(src).toMatch(/ACCOUNT_MOVED_TO_ME && mirrorRootEnabled\(\)/);
    expect(ACCOUNT_MOVED_TO_ME).toBe(true);
    vi.stubEnv("NODE_ENV", "production"); expect(accountMovedToMe()).toBe(false);
    vi.stubEnv("NODE_ENV", "development"); expect(accountMovedToMe()).toBe(true);
  });
  it("관문은 요청 값 · 환경 변수로 열 수 없다(소스에 NODE_ENV 비교 하나뿐)", () => {
    const src = readFileSync("src/lib/mirror/gate.ts", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    expect(src.match(/process\.env\.[A-Z_]+/g)).toEqual(["process.env.NODE_ENV"]);
  });
  it("새 주소(API · 랜딩 · 미리보기 · /start · /mind · /me · 문항 통계)는 routes 관문 뒤, \"/\" 전환은 root 관문 뒤 — 탈퇴 정리만 관문과 상관없이 늘(R6 20.4)", () => {
    const read = (p: string) => readFileSync(p, "utf8");
    expect(read("src/app/api/mirror/[action]/route.ts")).toMatch(/if \(!mirrorRoutesEnabled\(\)\) return new NextResponse\(null, \{ status: 404 \}\)/);
    expect(read("src/app/u/[handle]/page.tsx")).toMatch(/if \(!mirrorRoutesEnabled\(\)\) notFound\(\)/);
    // /start: 관문 → 예전 표시는 /mind로 넘김 → 정식 공개면 "/"(새 메인) → 숨은 공개의 새 메인.
    expect(read("src/app/start/page.tsx")).toMatch(/if \(!mirrorRoutesEnabled\(\)\) notFound\(\);\s+const to = mindForward\(await searchParams, safeReturnPath\);\s+if \(to\) redirect\(to\);\s+if \(mirrorRootEnabled\(\)\) redirect\("\/"\);\s+return <MainHub \/>;/);
    expect(read("src/app/mind/page.tsx")).toMatch(/if \(!mirrorRoutesEnabled\(\)\) notFound\(\);\s+return <MirrorEntry appPath="\/mind" \/>;/);
    expect(read("src/app/me/page.tsx")).toMatch(/if \(!mirrorRoutesEnabled\(\)\) notFound\(\)/);
    // 20.4: 관문을 닫은 뒤에 탈퇴해도 지워지도록 탈퇴 정리는 관문 검사 없이 붙는다(행 0은 migration.test).
    expect(read("src/app/auth/[action]/route.ts")).toMatch(/\.mirrorWithdrawDep\(\),/);
    expect(read("src/app/auth/[action]/route.ts")).not.toMatch(/if \(!mirrorRoutesEnabled\(\)\) return \{\};/);
    const home = read("src/app/page.tsx");
    expect(home.indexOf("mirrorRootEnabled()")).toBeGreaterThan(-1);
    expect(home.indexOf("mirrorRootEnabled()")).toBeLessThan(home.indexOf("bookExperiencePublicEnabled()"));
    // MAIN-02: "/"는 검색 값을 읽지 않는다(정적 새 메인) — 예전 표시는 proxy가 넘긴다(아래 「proxy matcher」).
    expect(home).toMatch(/if \(mirrorRootEnabled\(\)\) return <MainHub \/>;/);
    expect(home).not.toMatch(/searchParams|redirect\(/);
    expect(read("src/app/account/page.tsx")).toMatch(/if \(accountMovedToMe\(\)\) redirect\("\/me#library"\)/);
  });
  it("친구 링크 탭 제목(R6 20.9): 뿌리 꼴(「%s | 결리포트」)을 건너뛰는 title.absolute — 「… · 결리포트 | 결리포트」 겹침 없음", () => {
    expect(readFileSync("src/app/layout.tsx", "utf8")).toContain('template: "%s | 결리포트"');
    expect(readFileSync("src/app/u/[handle]/page.tsx", "utf8")).toMatch(/title: \{ absolute: on \? `\$\{title\} · 결리포트` : title \}/);
  });
  it("로그인 콜백: 테스트 주소(/mind)로 시작한 로그인만 동의 · 프로필을 그 화면이 받는다(routes 관문) — 새 메인(\"/\" · /start) · 상품 · 결제 · 책 · /me는 계정 화면을 거친다", () => {
    expect(readFileSync("src/app/auth/[action]/route.ts", "utf8")).toMatch(/const mirrorFlow = \(next: string\) => next === "\/mind" && mirrorRoutesEnabled\(\);/);
  });
  it("돌아갈 곳: /start · /mind · /me · /products 허용(관문이 닫히면 그 주소가 404), 이 서비스 넘김은 /mind · /me만(친구 주소는 넘기지 않는다)", () => {
    expect(["/start", "/mind", "/me", "/products", "/report/new?product=saju-mbti-full", "/reports/report_abcdefghijklm"].map(v => safeAccountNext(v))).toEqual(["/start", "/mind", "/me", "/products", "/report/new?product=saju-mbti-full", "/reports/report_abcdefghijklm"]);
    expect(["/start", "/me", "/@minji.k", "/u/minji.k", "/", "/products", "https://x.com", "/me/x"].map(safeMirrorNext)).toEqual(["/mind", "/me", "/mind", "/mind", "/mind", "/mind", "/mind", "/mind"]);
  });
  it("MAIN-02: 예전 \"/\" · /start로 오던 표시(?ask=1 · ?h= · ?handoff= · ?login=1 · ?next=)는 /mind로 그대로 넘기고, 없으면 새 메인", () => {
    const fw = (p: Record<string, string | string[] | undefined>) => mindForward(p, safeReturnPath);
    expect(fw({})).toBeNull();
    expect(fw({ utm_source: "x", fbclid: "y" })).toBeNull();
    expect(fw({ ask: "1" })).toBe("/mind?ask=1");
    expect(fw({ h: "minji.k" })).toBe("/mind?h=minji.k");
    expect(fw({ handoff: "login" })).toBe("/mind?handoff=login");
    expect(fw({ login: "1" })).toBe("/mind?login=1");
    expect(fw({ next: "/reports/r1" })).toBe("/mind?next=%2Freports%2Fr1");
    expect(fw({ next: "//evil.example" })).toBeNull();
    expect(fw({ ask: ["1", "2"] })).toBeNull();
    // 넘길 때만 처음 유입(utm_*)도 같이 — 그 밖의 값(fbclid 등)은 싣지 않는다.
    expect(fw({ ask: "1", utm_source: "insta", utm_campaign: "w1", utm_content: "v2", fbclid: "y" })).toBe("/mind?ask=1&utm_source=insta&utm_campaign=w1&utm_content=v2");
  });
  it("MAIN-02 · MAIN-05 첫 화면 속도: 표지 모듈은 따로 받고 · 움직임 그림(텍스처)은 그 표지 정지 그림을 받은 뒤 · 벽 첫 장만 바로(high) · 나머지는 화면에 들어올 때(low + lazy) · 벽은 가운데 한 장만 WebGL", () => {
    const src = readFileSync("src/components/main/LivingCover.tsx", "utf8");
    expect(src).toMatch(/Promise\.all\(\[meta\.load\(\), stillReady\(\)\]\)\.then\(\(\[m\]\) => dead \? null : loadAll\(kind, m\.default\.files, still\.current\)/);
    // 정지 그림이 곧 텍스처인 표지(④ — MAIN-05.1)는 받은 정지 그림을 그대로 쓴다(같은 그림을 두 번 받지 않게).
    expect(src).toContain('if (f.startsWith("static.") && still?.complete && still.naturalWidth) return Promise.resolve(still);');
    for (const k of ["answerme", "leader", "humor", "solo", "y2027"]) expect(src).toContain(`load: () => import("./covers/${k}")`);
    expect(src).not.toContain('rootMargin: "100% 0px"');
    // WebGL이 없으면 텍스처를 받지 않는다(정지 그림 그대로).
    expect(src).toMatch(/const begin = \(\) => \{[^]*?if \(!canvas\.getContext\("webgl", \{ antialias: false, premultipliedAlpha: false \}\)\) return;\s+Promise\.all\(\[meta\.load\(\), stillReady\(\)\]\)/);
    expect(src).toContain('fetchPriority={start === "eager" ? "high" : "low"} loading={start === "eager" ? "eager" : "lazy"}');
    // 옆 장(active=false)은 캔버스 없이 정지 그림만 · 떠나면 맥락을 돌려준다.
    expect(src).toContain("{active ? <canvas key={gen}");
    expect(src).toContain('getExtension("WEBGL_lose_context")?.loseContext()');
    const hub = readFileSync("src/components/main/MainHub.tsx", "utf8");
    expect(hub).toContain('start={k === 0 ? "eager" : "near"} active={k === live}');
    expect(hub).toMatch(/\{ kind: "answerme", test: 1,[^}]*\},\s+\{ kind: "leader", test: 2,[^}]*\},\s+\{ kind: "humor", test: 3,/);
    expect(hub).toMatch(/<LivingCover kind="solo" start="near"/);
    expect(hub).toMatch(/<LivingCover kind="y2027" start="near"/);
  });
  it("가린 이메일: 앞 세 글자(짧으면 한 글자)만", () => {
    expect([maskEmail("minji99@kakao.com"), maskEmail("ab@x.com"), maskEmail(null), maskEmail("not-an-email")]).toEqual(["min***@kakao.com", "a***@x.com", null, null]);
  });
});

describe("/@아이디 주소", () => {
  it("아이디 규칙의 글자(마침표 · 밑줄 포함)만 잡는다", () => {
    expect(["/@minji.k", "/@seo_a.lee", "/@Minji.K", "/@abc"].map(mirrorHandleFromPath)).toEqual(["minji.k", "seo_a.lee", "Minji.K", "abc"]);
    expect(["/@ab", "/@minji/x", "/minji.k", "/@minji.k.png/", "/@" + "a".repeat(21), "/@한글"].map(mirrorHandleFromPath)).toEqual([null, null, null, null, null, null]);
  });
  it("개발: /@minji.k는 정적 파일이 아니라 /u/minji.k로 넘긴다 · 배포 빌드: 넘기지 않는다(그대로 404)", () => {
    expect(config.matcher).toContain("/@:handle([A-Za-z0-9._]{3,20})");
    vi.stubEnv("NODE_ENV", "development");
    const dev = proxy(new NextRequest("http://localhost:3100/@minji.k"));
    expect(dev.headers.get("x-middleware-rewrite")).toBe("http://localhost:3100/u/minji.k");
    vi.stubEnv("NODE_ENV", "production");
    const prod = proxy(new NextRequest("https://www.gyeolreport.com/@minji.k"));
    expect(prod.headers.get("x-middleware-rewrite")).toBeNull();
    expect(prod.headers.get("x-middleware-next")).toBe("1");
  });
  it("테스트 친구 링크(MEASURE-01 6): /@아이디/1 · 2 · 3만 그 테스트로(/u/아이디?test=N) — 4(나만 아는 나) · 0 · 두 자리 · 다른 글자는 잡지 않는다 · 배포 빌드는 그대로", () => {
    expect(["/@minji.k/1", "/@seo_a.lee/2", "/@abc/3"].map(mirrorFriendTestFromPath)).toEqual([{ handle: "minji.k", test: 1 }, { handle: "seo_a.lee", test: 2 }, { handle: "abc", test: 3 }]);
    expect(["/@minji.k", "/@minji.k/4", "/@minji.k/0", "/@minji.k/12", "/@minji.k/x", "/@minji.k/1/", "/@ab/1", "/minji.k/1"].map(mirrorFriendTestFromPath)).toEqual([null, null, null, null, null, null, null, null]);
    // 번호 붙은 주소는 번호 없는 규칙에 걸리지 않는다(둘이 겹치지 않는다).
    expect(mirrorHandleFromPath("/@minji.k/2")).toBeNull();
    expect(config.matcher).toContain("/@:handle([A-Za-z0-9._]{3,20})/:test([1-3])");
    vi.stubEnv("NODE_ENV", "development");
    expect(proxy(new NextRequest("http://localhost:3100/@minji.k/2")).headers.get("x-middleware-rewrite")).toBe("http://localhost:3100/u/minji.k?test=2");
    // 주소창 쿼리가 따로 와도 번호가 이긴다(?test=3을 붙여도 /2 → test=2).
    expect(proxy(new NextRequest("http://localhost:3100/@minji.k/2?test=3")).headers.get("x-middleware-rewrite")).toBe("http://localhost:3100/u/minji.k?test=2");
    vi.stubEnv("NODE_ENV", "production");
    const prod = proxy(new NextRequest("https://www.gyeolreport.com/@minji.k/1"));
    expect(prod.headers.get("x-middleware-rewrite")).toBeNull();
    expect(prod.headers.get("x-middleware-next")).toBe("1");
  });
});

describe("proxy matcher", () => {
  it("모든 matcher가 Next의 path-to-regexp로 컴파일된다(하나라도 실패하면 proxy 전체가 빠진다) · /@아이디만 잡는다", async () => {
    // @ts-expect-error -- Next가 안에 넣은 path-to-regexp는 타입 선언이 없다(typecheck:all만 tests를 본다).
    const { pathToRegexp } = await import("next/dist/compiled/path-to-regexp") as { pathToRegexp: (p: string, k: unknown[], o: object) => RegExp };
    const paths = config.matcher.filter((m): m is string => typeof m === "string");
    const res = paths.map(m => pathToRegexp(m, [], {}));
    const hits = (path: string) => res.some(r => r.test(path));
    expect(["/@minji.k", "/@seo_a.lee", "/@abc", "/@minji.k/1", "/@minji.k/3", "/dev/v5-login", "/dev"].every(hits)).toBe(true);
    expect(["/@ab", "/@minji/x", "/@minji.k/4", "/@minji.k/0", "/@minji.k/12", "/minji.k", "/", "/reports/x", "/api/mirror/session", "/u/minji.k"].some(hits)).toBe(false);
    // MAIN-02: "/"는 넘길 표시가 쿼리에 있을 때만(has) — 키는 mindForward가 넘기는 것과 같다. 쿼리 없는 "/"는 proxy가 돌지 않는다(정적 새 메인).
    const roots = config.matcher.filter(m => typeof m !== "string");
    expect(roots.every(m => m.source === "/" && m.has.length === 1 && m.has[0].type === "query" && pathToRegexp(m.source, [], {}).test("/"))).toBe(true);
    expect(roots.map(m => m.has[0].key)).toEqual(["ask", "h", "handoff", "login", "next"]);
    for (const k of ["ask", "h", "handoff", "login"]) expect(mindForward({ [k]: "1" }, safeReturnPath), k).not.toBeNull();
    expect(mindForward({ next: "/x" }, safeReturnPath)).not.toBeNull();
  });
  it("MAIN-02: proxy — 정식 공개 \"/\"의 예전 표시는 /mind로 307(같은 표시 · 유입만) · 넘길 것이 없으면 그대로 · 공개 전에는 넘기지 않는다", () => {
    vi.stubEnv("NODE_ENV", "development");
    const go = (q: string) => proxy(new NextRequest(`http://localhost:3100/${q}`));
    const r = go("?ask=1&utm_source=insta&fbclid=y");
    expect(r.status).toBe(307);
    expect(r.headers.get("location")).toBe("http://localhost:3100/mind?ask=1&utm_source=insta");
    expect(go("?h=minji.k").headers.get("location")).toBe("http://localhost:3100/mind?h=minji.k");
    expect(go("?next=%2Freports%2Fr1").headers.get("location")).toBe("http://localhost:3100/mind?next=%2Freports%2Fr1");
    expect(go("?next=%2F%2Fevil.example").headers.get("x-middleware-next")).toBe("1");
    expect(go("?ask=1&ask=2").headers.get("x-middleware-next")).toBe("1");
    vi.stubEnv("NODE_ENV", "production");
    expect(go("?ask=1").headers.get("x-middleware-next")).toBe("1");
  });
});

describe("로그인 콜백 → 이 서비스", () => {
  const port = (): AccountPort => ({
    authorizationOrigin: "http://127.0.0.1:54321",
    currentUser: async () => ({ id: "u", provider: "kakao", displayName: "민지" }),
    // 동의는 했지만 가입 정보(이름 · 이메일)가 없는 회원 = 지금은 /account로 보낸다.
    read: async () => ({ profile: { id: "u", provider: "kakao", displayName: "민지" }, consents: Object.entries(ACCOUNT_POLICY_VERSIONS).map(([t, v]) => ({ consent_type: t as "terms", document_version: v, is_agreed: true, required: true, recorded_at: "x" })), contact: null }),
    exchange: async () => true, start: async () => null, logout: async () => true, consent: async () => true, finish: (r: NextResponse) => r,
  });
  const callback = (mirrorFlow?: (next: string) => boolean) => {
    const state = "a".repeat(64);
    const request = new NextRequest(`http://localhost:3100/auth/callback?flow=${state}&code=c`, { headers: { cookie: `gyeol-auth-flow=${encodeURIComponent(JSON.stringify({ state, next: "/", expires: Date.now() + 60_000 }))}` } });
    vi.stubEnv("NODE_ENV", "development"); vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
    return handleAccount(request, "callback", port(), false, mirrorFlow ? { mirrorFlow } : {});
  };
  it("관문이 닫혀 있으면(mirrorFlow 없음) 지금처럼 /account, 열려 있으면 \"/\"로 바로 돌아간다", async () => {
    expect(new URL((await callback()).headers.get("location")!).pathname).toBe("/account");
    expect(new URL((await callback(next => next === "/")).headers.get("location")!).pathname).toBe("/");
  });
});
