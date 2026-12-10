/**
 * 「남이 본 나」 로컬 시험 모드(pnpm mirror:trial): 맥 로컬 배포 빌드(next start)를 Cloudflare 빠른 터널 + 앱 밖 기본 인증(Caddy)으로 열어 맥 · 폰에서 써 본다.
 * 세 조건이 모두 참일 때만 켜진다 — (a) MIRROR_LOCAL_TRIAL=1 (b) Supabase 주소가 로컬(127.0.0.1 · localhost) (c) Vercel 위가 아님(VERCEL · VERCEL_ENV 없음).
 * 켜졌을 때만: 두 공개 관문 열기(gate.ts) · 검수용 로그인(/dev/v5-login) · 터널 주소 한 개를 출처로 받기(account/origin.ts · ops/origin.ts) · 링크 · 카드 주소를 터널 주소로.
 * Vercel(Production · Preview)은 VERCEL을 늘 넣고 Supabase가 운영 주소라 어떤 값을 넣어도 켜지지 않는다(tests/unit/mirror/trial.test.ts).
 */
type Env = Readonly<Record<string, string | undefined>>;
const LOCAL_SUPABASE = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/;
/** 터널 주소는 Cloudflare 빠른 터널 꼴 하나만(https, 하위 도메인 한 단계). */
const TUNNEL_ORIGIN = /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/;

export function mirrorTrialMode(env: Env = process.env): boolean {
  return env.MIRROR_LOCAL_TRIAL === "1" && LOCAL_SUPABASE.test(env.NEXT_PUBLIC_SUPABASE_URL ?? "") && env.VERCEL === undefined && env.VERCEL_ENV === undefined;
}
/** 시험 모드일 때 받을 터널 주소(MIRROR_TRIAL_ORIGIN). 꺼져 있거나 꼴이 다르면 null. */
export function mirrorTrialOrigin(env: Env = process.env): string | null {
  const origin = env.MIRROR_TRIAL_ORIGIN ?? "";
  return mirrorTrialMode(env) && TUNNEL_ORIGIN.test(origin) ? origin : null;
}
/**
 * 이 요청이 터널 주소로 들어왔으면 그 주소. next start는 request.url을 묶인 주소(localhost)로 만들므로 Host 헤더(터널 → Caddy가 그대로 넘김)로 본다.
 * 브라우저 Origin과의 비교는 부르는 쪽(기존 같은 출처 검사)이 그대로 한다.
 */
export function mirrorTrialRequestOrigin(request: Request, env: Env = process.env): string | null {
  const origin = mirrorTrialOrigin(env);
  return origin && request.headers.get("host") === new URL(origin).host ? origin : null;
}

/**
 * 링크 미리보기 og:image 절대 주소의 출처(REDESIGN-01 3장): 늘 「그 요청이 들어온 주소」 — 운영은 gyeolreport.com(www 포함), 시험 서버는 터널 주소, 로컬 확인은 localhost · 127.0.0.1.
 * 예전에는 루트 layout의 metadataBase(https://gyeolreport.com)가 붙어, 시험 서버 링크의 미리보기가 운영(관문 닫힘 → 404)을 가리켜 카카오에 빈 회색 그림이 떴다(now-10).
 * 그 밖의 Host(알 수 없는 주소)는 받지 않고 운영 주소로 둔다(Host 헤더로 다른 곳을 가리키게 하지 못하게).
 */
export function mirrorRequestOrigin(host: string | null, proto: string | null, env: Env = process.env): string {
  const h = (host ?? "").toLowerCase();
  if (/^(www\.)?gyeolreport\.com$/.test(h)) return `https://${h}`;
  const trial = mirrorTrialOrigin(env);
  if (trial && h === new URL(trial).host) return trial;
  if ((env.NODE_ENV === "development" || mirrorTrialMode(env)) && /^(localhost|127\.0\.0\.1)(:\d{2,5})?$/.test(h)) return `${proto === "https" ? "https" : "http"}://${h}`;
  return "https://gyeolreport.com";
}

/** 로그인 화면의 시험 계정 고르기(시험 모드 주소에서만 보인다). as는 /dev/v5-login?as= 값(p6e-<as>@gyeol.local), "new"는 매번 새 계정. next가 있으면 그리로(기존 회원은 내 계정 → 서재). */
export const MIRROR_TRIAL_ACCOUNTS: readonly { as: string; label: string; next?: string }[] = [
  { as: "new", label: "새 계정으로 처음부터" },
  { as: "t0", label: "친구 0명" },
  { as: "t5", label: "친구 5명" },
  { as: "t40", label: "친구 40명" },
  { as: "t100", label: "친구 100명" },
  { as: "cust", label: "책 있는 기존 회원(아이디 없음)", next: "/me" },
];
/** 브라우저: 시험 모드 터널 주소에서 열렸는가(고르기 화면을 보일지). 실제 허용은 서버(/dev/v5-login)가 정한다. */
export const onTrialHost = (hostname: string): boolean => hostname.endsWith(".trycloudflare.com");

/**
 * 시험 서버 비밀번호(Caddy 기본 인증)를 건너뛰는 친구 쪽 경로(덕짱 5 답 2): 친구 화면(/@아이디 · 다시 쓴 /u/아이디), 친구 답 API, 링크 미리보기 그림,
 * 화면에 필요한 빌드 정적 파일 · 공용 그림. 인앱 브라우저에서 비밀번호 창이 안 뜨거나 친구가 포기하면 시험 데이터가 모이지 않는다.
 * 로그인 · 계정 · 관리자 · /dev 검수 로그인은 그대로 비밀번호를 거친다(R9부터 첫 화면 「/」와 로그인 전 질문 API는 열림 — 아래). 남용 제한(B2)은 앱이 그대로 건다.
 * Caddy path 매처 꼴(끝 *만). 친구 API 이름은 src/lib/mirror/friend.ts FRIEND_ROUTES(friend · friend-*)와 같아야 한다(tests/unit/mirror/trial.test.ts).
 */
export const MIRROR_TRIAL_OPEN_PATHS: readonly string[] = [
  "/@*", "/u/*", "/api/mirror/friend", "/api/mirror/friend-*", "/api/mirror/og/*", "/_next/static/*",
  // 친구 화면이 같이 부르는 것(배포 빌드에서 기록, 11-30): 공용 그림 · 아이콘 · 방문 퍼널 기록 · Vercel 분석 스크립트(Vercel 밖은 404). 401이면 브라우저가 비밀번호 창을 띄울 수 있다.
  "/brand/*", "/favicon.ico", "/icon.svg", "/apple-icon.png", "/api/funnel", "/_vercel/insights/*",
  // 기록 링크(R8 23.1): 받은 사람이 카톡 · 인스타 인앱에서 비밀번호 없이 연다(친구 경로와 같음). 주인 쪽 주소(/api/mirror/record-link 등)는 그대로 비밀번호.
  "/rec/*", "/api/mirror/record-view",
  // 로그인 전 흐름(R9 24.1 · 24.8-5): 광고로 온 사람이 인앱에서 비밀번호 없이 예시 기록 → 질문 → 내 기록 → 로그인 안내(넘김)까지.
  //  API 이름은 api.ts GUEST_OPEN_ACTIONS와 같아야 한다(tests/unit/mirror/trial.test.ts). 로그인(/auth/* · /dev/v5-login)과 로그인 뒤 붙이기(guest-claim)는 그대로 비밀번호 — 기본 브라우저에서 묻는다.
  "/", "/start", "/mind", "/covers/*", "/og/*", "/api/mirror/session", "/api/mirror/example", "/api/mirror/handoff",
  "/api/mirror/guest-start", "/api/mirror/guest-answer", "/api/mirror/guest-complete", "/api/mirror/guest-words", "/api/mirror/guest-record",
];
/**
 * 시험 서버 프록시 설정(scripts/dev/mirror-trial.ts가 임시 파일로 쓴다). hash = caddy hash-password 결과(bcrypt).
 * tool: 단계 건너뛰기 도구(16.4, scripts/dev의 작은 서버 — 앱 밖)의 포트 · 경로. 그 경로만 도구로 보낸다. 주인 쪽이라 기본 인증을 거친다.
 * 경로는 스크립트가 넘긴다 — 앱 코드(src)에는 도구 주소조차 없다.
 * tool.diag(기기 진단 기록 21.1, 선택): 그 경로는 비밀번호 없이(친구 인앱 화면도 기록이 오게) 도구로, 화면 요청(GET · Accept text/html)은 도구를 거쳐
 * 앱으로 간다(도구가 HTML에 기록기를 넣는다). 없으면 예전 설정 그대로.
 */
export function mirrorTrialCaddyfile(o: { port: number; appPort: number; tool: { port: number; path: string; diag?: string }; user: string; hash: string; origin: string }): string {
  const open = [...MIRROR_TRIAL_OPEN_PATHS, ...(o.tool.diag ? [`${o.tool.diag}*`] : [])];
  const page = o.tool.diag ? `\t@page {
\t\tmethod GET
\t\theader Accept *text/html*
\t}
\thandle @page {
\t\treverse_proxy 127.0.0.1:${o.tool.port}
\t}
` : "";
  return `{
\tadmin off
\tauto_https off
\tpersist_config off
}
http://:${o.port} {
\tbind 127.0.0.1
\t@owner not path ${open.join(" ")}
\tbasic_auth @owner {
\t\t${o.user} ${o.hash}
\t}
\thandle ${o.tool.path}* {
\t\treverse_proxy 127.0.0.1:${o.tool.port}
\t}
${page}\thandle {
\t\treverse_proxy 127.0.0.1:${o.appPort} {
\t\t\theader_up X-Forwarded-Proto http
\t\t\theader_down Location "^https?://(localhost|127\\.0\\.0\\.1):${o.appPort}" "${o.origin}"
\t\t}
\t}
}
`;
}
