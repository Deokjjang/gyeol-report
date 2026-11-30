import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { LOCAL_DEV_ACCOUNT, localDevAuthAllowed } from "../../../lib/account/localDevAccount";
import { mirrorTrialMode } from "../../../lib/mirror/trial";

// 로컬 개발 전용(P3 G): next dev + 로컬 Supabase일 때만 테스트 계정으로 로그인해 쿠키를 심고 next 경로로 보낸다. 그 밖에는 404.
// 사용: http://localhost:3100/dev/v5-login?next=/reports/<reportId>
// P6e-ops: ?as=<이름>이면 로컬 검수 계정 p6e-<이름>@gyeol.local(tools/p6e/accounts.ts가 만든다)로 로그인한다(선물 링크 등 여러 사람 화면 시험용).
// 「남이 본 나」 로컬 시험 모드(src/lib/mirror/trial.ts — 로컬 next start, Vercel에서는 꺼짐)에서도 열린다. ?as=new는 매번 새 로컬 계정(동의 · 프로필 없음, 카카오 가입처럼)을 만들어 첫 경험을 다시 본다.
// 운영자(ops, 「남이 본 나」 시험 서버의 문항 통계 관리자 — scripts/dev/mirror-trial.ts가 ADMIN_USER_IDS로 정한다): 주소만으로는 로그인하지 않는다(덕짱 5 답 3).
//   ?as=ops는 비밀번호 칸만 보이고, POST로 받은 비밀번호로 실제 로그인(signInWithPassword)한다. 비밀번호는 시험 서버를 켤 때마다 새로 정해 터미널에만 나온다.
//   문항 통계 화면은 운영과 같은 관리자 확인(로그인 세션 + ADMIN_USER_IDS + 마지막 로그인 12시간 이내)을 그대로 거친다.
const OPS_AS = "ops";
const OPS_EMAIL = `p6e-${OPS_AS}@gyeol.local`;
const allowed = () => localDevAuthAllowed() || mirrorTrialMode();
const safeNext = (next: unknown): string => (typeof next === "string" && /^\/(?!\/)/.test(next) ? next : "/");
/** 로그인 쿠키를 이 응답에 심는 Supabase 클라이언트. */
const authFor = (request: NextRequest, response: NextResponse) => createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
  cookies: { getAll: () => request.cookies.getAll(), setAll: cs => { for (const c of cs) response.cookies.set(c.name, c.value, { ...c.options, secure: false }); } },
});

export async function GET(request: NextRequest) {
  if (!allowed()) return new NextResponse(null, { status: 404 });
  const next = safeNext(request.nextUrl.searchParams.get("next"));
  const as = request.nextUrl.searchParams.get("as");
  if (as === OPS_AS) return opsForm(next, null, 200);
  const response = NextResponse.redirect(new URL(next, request.url));
  const auth = authFor(request, response);
  const fresh = as === "new" ? await freshAccount() : null;
  if (as === "new" && !fresh) return NextResponse.json({ ok: false, error: "LOCAL_DEV_SIGNUP_FAILED" }, { status: 503 });
  const account = fresh ?? (as && /^[a-z0-9-]{2,20}$/.test(as) ? { email: `p6e-${as}@gyeol.local`, password: LOCAL_DEV_ACCOUNT.password } : LOCAL_DEV_ACCOUNT);
  const { error } = await auth.auth.signInWithPassword(account);
  return error ? NextResponse.json({ ok: false, error: "LOCAL_DEV_LOGIN_FAILED" }, { status: 503 }) : response;
}

/** 운영자 로그인(비밀번호 칸에서 보낸 것). 틀리면 같은 칸을 다시(조금 늦게 — 빠른 대입을 늦춘다). */
export async function POST(request: NextRequest) {
  if (!allowed()) return new NextResponse(null, { status: 404 });
  const form = await request.formData().catch(() => null), password = form?.get("password"), next = safeNext(form?.get("next"));
  if (typeof password !== "string" || !password || password.length > 200) return opsForm(next, "비밀번호를 넣어 주세요.", 400);
  const response = NextResponse.redirect(new URL(next, request.url), 303);
  const { error } = await authFor(request, response).auth.signInWithPassword({ email: OPS_EMAIL, password });
  if (!error) return response;
  await new Promise(r => setTimeout(r, 600));
  return opsForm(next, "비밀번호가 맞지 않아요.", 401);
}

const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
function opsForm(next: string, error: string | null, status: number): NextResponse {
  const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>운영자 로그인</title>
<style>body{margin:0;min-height:100dvh;display:grid;place-items:center;background:#000;color:#F4F4F7;font:15px/1.6 -apple-system,system-ui,sans-serif}form{display:grid;gap:12px;width:min(320px,86vw)}h1{font-size:17px;margin:0}p{margin:0;color:#A9A9B1;font-size:13px}input{height:46px;padding:0 14px;border-radius:12px;border:1px solid rgba(255,255,255,.22);background:#0B0B10;color:#F4F4F7;font-size:16px}button{height:46px;border:0;border-radius:999px;background:#F4F4F7;color:#000;font-size:15px}.err{color:#FF9B8A}</style></head>
<body><form method="post" action="/dev/v5-login" data-ops-login><h1>운영자 로그인</h1><p>시험 서버를 켤 때 터미널에 나온 운영자 비밀번호를 넣어 주세요.</p>
<input type="hidden" name="next" value="${esc(next)}"><input type="password" name="password" autocomplete="current-password" required autofocus aria-label="운영자 비밀번호">
${error ? `<p class="err" role="alert">${esc(error)}</p>` : ""}<button type="submit">들어가기</button></form></body></html>`;
  return new NextResponse(html, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" } });
}

/** 새 로컬 계정(scripts/dev/mirror-seed.ts --new-owner와 같은 꼴): 로컬 Supabase 관리 API로만 만든다. */
async function freshAccount(): Promise<{ email: string; password: string } | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "", key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/.test(url) || !key) return null;
  const name = `new-${Date.now().toString(36)}${randomBytes(2).toString("hex")}`, email = `p6e-${name}@gyeol.local`;
  const headers = { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" };
  const created = await fetch(`${url.replace(/\/$/, "")}/auth/v1/admin/users`, { method: "POST", headers, body: JSON.stringify({
    email, password: LOCAL_DEV_ACCOUNT.password, email_confirm: true, user_metadata: { full_name: "새 회원" }, app_metadata: { provider: "kakao", providers: ["kakao"] } }) });
  return created.ok ? { email, password: LOCAL_DEV_ACCOUNT.password } : null;
}
