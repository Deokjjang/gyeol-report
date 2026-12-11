import { NextResponse, type NextRequest } from "next/server";
import { devRoutesBlocked, isDevPath } from "./lib/devRouteGate";
import { mindForward, mirrorRootEnabled, mirrorRoutesEnabled } from "./lib/mirror/gate";
import { safeReturnPath } from "./lib/mirror/returnPath";
import { mirrorTrialMode } from "./lib/mirror/trial";

/** 「남이 본 나」 링크 gyeolreport.com/@아이디 → 내부 주소 /u/아이디(Next 폴더 이름 @는 병렬 라우트라 쓰지 않는다). 아이디에 마침표가 있어도(@minji.k) 정적 파일로 보지 않는다. */
export function mirrorHandleFromPath(pathname: string): string | null {
  const m = /^\/@([A-Za-z0-9._]{3,20})$/.exec(pathname);
  return m ? m[1] : null;
}
/** 테스트 친구 링크(MEASURE-01 6): /@아이디/1 · 2 · 3 → 그 테스트로 바로. 테스트 번호 없는 /@아이디는 mirrorHandleFromPath. */
export function mirrorFriendTestFromPath(pathname: string): { handle: string; test: 1 | 2 | 3 } | null {
  const m = /^\/@([A-Za-z0-9._]{3,20})\/([1-3])$/.exec(pathname);
  return m ? { handle: m[1], test: Number(m[2]) as 1 | 2 | 3 } : null;
}

// v5 최종3: 배포 빌드에서는 /dev/* 를 404로 막는다(라우트·서버 함수 실행 전). matcher에 없는 주소에는 이 proxy가 돌지 않는다.
// 「남이 본 나」(명령 1/3): /@아이디는 공개 관문이 열려 있을 때만 /u/아이디로 넘긴다(닫혀 있으면 그대로 → 404, 지금과 같다).
export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  // 로컬 시험 모드(next start + 로컬 Supabase, Vercel 아님)에서만 검수용 로그인 하나를 연다.
  if (devRoutesBlocked() && isDevPath(path) && !(path === "/dev/v5-login" && mirrorTrialMode())) {
    return new NextResponse(null, { status: 404, headers: { "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" } });
  }
  // MAIN-02: 정식 공개 "/"는 정적 새 메인 그대로 두고, 예전 "/"로 오던 테스트 표시만 /mind로 넘긴다(matcher가 그 쿼리가 있을 때만 이 proxy를 부른다).
  //  같은 호스트로 가는 주소라 Next가 Location을 상대 주소로 바꾼다(시험 터널 · 운영 호스트 그대로).
  if (path === "/" && mirrorRootEnabled()) {
    const q = request.nextUrl.searchParams, params: Record<string, string | string[]> = {};
    for (const k of new Set(q.keys())) { const v = q.getAll(k); params[k] = v.length > 1 ? v : v[0]; }
    const to = mindForward(params, safeReturnPath);
    if (to) return NextResponse.redirect(new URL(to, request.url), 307);
  }
  const handle = mirrorHandleFromPath(path), byTest = handle ? null : mirrorFriendTestFromPath(path);
  if ((handle || byTest) && mirrorRoutesEnabled()) {
    const url = request.nextUrl.clone();
    url.pathname = `/u/${handle ?? byTest!.handle}`;
    if (byTest) url.searchParams.set("test", String(byTest.test));
    return NextResponse.rewrite(url);
  }
  return NextResponse.next();
}

// 주의(명령 2/3): "/@:path*"는 Next 안의 path-to-regexp가 "앞뒤 구분자 없이 반복 불가"로 거부해 proxy 전체가 등록되지 않았다(/dev 차단 포함).
// 아이디 규칙(3~20자, 영문 · 숫자 · . · _)을 그대로 패턴으로 둔다 — tests/unit/mirror/routes.test.ts가 Next의 path-to-regexp로 컴파일을 확인한다.
// MEASURE-01 6: 테스트 친구 링크 /@아이디/1 · 2 · 3(→ /u/아이디?test=N).
// MAIN-02: "/"는 넘길 표시(ask · h · handoff · login · next — gate.ts mindForward)가 쿼리에 있을 때만 — 일반 "/" 방문은 proxy 없이 정적 새 메인. 값은 상수여야 한다(Next가 빌드 때 읽는다).
export const config = {
  matcher: [
    "/dev/:path*", "/@:handle([A-Za-z0-9._]{3,20})", "/@:handle([A-Za-z0-9._]{3,20})/:test([1-3])",
    { source: "/", has: [{ type: "query", key: "ask" }] },
    { source: "/", has: [{ type: "query", key: "h" }] },
    { source: "/", has: [{ type: "query", key: "handoff" }] },
    { source: "/", has: [{ type: "query", key: "login" }] },
    { source: "/", has: [{ type: "query", key: "next" }] },
  ],
};
