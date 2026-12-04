/**
 * 측정 하고 돌아오기(REDESIGN-01 21.14 — 유료 P-4): 무료 시작 주소(/start · /)가 ?next=로 받는 「돌아갈 곳」. 서버(넘김 주소) · 브라우저(돌아가기)가 같이 쓴다.
 * 우리 사이트 안 경로만 받는다 — 열린 이동(open redirect) 막기:
 *  - "/"로 시작하고 "//" · "/\"(브라우저가 바깥 주소로 읽는다)가 아니다. 제어 문자 · 공백 · 역슬래시가 없다(주소 해석기가 탭 · 줄바꿈을 지워 "//"가 되는 꼴).
 *  - 주소로 풀어 정리한 뒤에도 같은 출처 · 다시 "//"로 시작하지 않는다("/..//바깥"은 정리하면 "//바깥"이 된다).
 *  - API · 로그인 · 개발 경로(열기만 해도 일이 생기는 GET)는 받지 않는다.
 * 아니면 null(돌아가기 없음 — 평소 흐름).
 */
const BASE = "https://gyeol.invalid";
const SAME_SITE = /^\/(?![/\\])/;
export const RETURN_PATH_MAX = 512;

export function safeReturnPath(value: unknown): string | null {
  if (typeof value !== "string" || value.length > RETURN_PATH_MAX || !SAME_SITE.test(value) || /[\u0000- \u007f\\]/.test(value)) return null;
  let u: URL;
  try { u = new URL(value, BASE); } catch { return null; }
  const out = u.pathname + u.search + u.hash;
  if (u.origin !== BASE || !SAME_SITE.test(out) || /^\/(?:api|auth|dev)(?:\/|$)/i.test(u.pathname)) return null;
  return out;
}
