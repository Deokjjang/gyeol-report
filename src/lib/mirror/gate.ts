import { mirrorTrialMode } from "./trial";

/**
 * 「남이 본 나」 공개 관문 두 개(명령 3/3).
 *  - mirrorRoutesEnabled(): 새 주소를 연다 — /@아이디, 새 메인 /start, 테스트 /mind, /api/mirror/*, 새 내 계정(/me). 「숨은 공개」 = 이것만 true.
 *  - mirrorRootEnabled(): "/"를 새 메인으로 바꾼다(기존 책 홈은 /products, /start → "/", /account는 새 화면으로). 「정식 공개」 = 둘 다 true.
 * 로컬 개발(next dev, NODE_ENV=development)에서는 둘 다 열린다. 배포 빌드(Vercel Production · Preview, next start)는 아래 상수만 따른다.
 * 요청 값(쿼리 · 쿠키 · 헤더)이나 환경 변수로 열 수 없다 — 바꾸려면 상수를 고친 커밋을 배포한다.
 * 예외 하나: 로컬 시험 모드(trial.ts, 세 조건 — 시험 변수 · 로컬 Supabase · Vercel 아님)는 로컬 next start에서 둘 다 연다. Vercel에서는 켜지지 않는다.
 */
export const MIRROR_ROUTES_LIVE: boolean = false;
export const MIRROR_ROOT_LIVE: boolean = false;

const dev = () => process.env.NODE_ENV === "development" || mirrorTrialMode();
export function mirrorRoutesEnabled(): boolean {
  return dev() || MIRROR_ROUTES_LIVE;
}
/** 정식 공개는 새 주소가 열려 있을 때만 의미가 있다(root만 켜고 routes를 끄는 실수를 막는다). */
export function mirrorRootEnabled(): boolean {
  return dev() || (MIRROR_ROUTES_LIVE && MIRROR_ROOT_LIVE);
}
/**
 * 새 메인(MAIN-01 §1 · §12 — 표지 허브)의 주소: 정식 공개 뒤 "/", 그 전(숨은 공개 · 로컬 확인)은 "/start".
 * 심리 · 성향 테스트(예전 시작 주소의 화면 본체)는 두 경우 모두 /mind다 — 관문은 routes와 같다(mirrorRoutesEnabled).
 */
export const mirrorMainPath = (): "/" | "/start" => (mirrorRootEnabled() ? "/" : "/start");
export const MIRROR_APP_PATH = "/mind" as const;
export type MirrorAppPath = typeof MIRROR_APP_PATH;
/** 이 서비스(테스트)의 주소 — 로그인 뒤 돌아올 곳 · 넘김 · 친구 화면 「나도 해 보기」 · 기록 링크 「나도 해 보기」가 쓴다. */
export const mirrorAppPath = (): MirrorAppPath => MIRROR_APP_PATH;
/**
 * 예전 시작 주소("/" · /start)로 오는 테스트 표시를 /mind로 그대로 넘긴다(MAIN-01 §11 출시 차단 · MAIN-02 2):
 * 「친구에게 물어보기」 ?ask=1 · 인앱 넘김 ?h= · 넘김 실패 표시 ?handoff= · 로그인 안내 ?login=1 · 측정 하고 돌아오기 ?next=(사이트 안 경로만).
 * 넘길 것이 없으면 null(메인을 그린다).
 */
export function mindForward(params: Record<string, string | string[] | undefined>, safeNext: (v: unknown) => string | null): string | null {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if ((k === "ask" || k === "h" || k === "handoff" || k === "login") && typeof v === "string") q.set(k, v);
    if (k === "next") { const back = safeNext(v); if (back) q.set(k, back); }
  }
  if (!q.size) return null;
  // 넘길 때만 처음 유입(utm_* — 식별자 아님)도 같이 싣는다(서버 넘김이라 이 주소의 captureUtm이 돌지 않는다). utm만으로는 넘기지 않는다.
  for (const k of ["utm_source", "utm_campaign", "utm_content"]) { const v = params[k]; if (typeof v === "string" && v) q.set(k, v); }
  return `${MIRROR_APP_PATH}?${q}`;
}
/**
 * 기존 서재(/account) → 새 내 계정(/me)(명령 3 추가 지시 3). 서재 기능 대조(기능 / 기존 위치 / 새 위치 / 확인 방법)에서 빠진 것 0을 확인하고(2026-11-28, scripts/dev/mirror-launch-check.ts me · existing) true로 뒀다.
 * true여도 root 관문(정식 공개)이 열려 있을 때만 보낸다 — 숨은 공개에서는 /account가 지금 그대로다. 동의 · 가입 정보가 남은 회원도 /me가 받는다.
 */
export const ACCOUNT_MOVED_TO_ME: boolean = true;
export const accountMovedToMe = (): boolean => ACCOUNT_MOVED_TO_ME && mirrorRootEnabled();
