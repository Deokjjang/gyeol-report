/**
 * ads-01 광고 클릭 식별자(MAIN-01 §12, 화면·서버 공용 — 서버 전용 모듈을 가져오지 않는다).
 * - 처음 들어온 주소(이번 페이지 로드의 주소)에서 fbclid·twclid 값만 읽는다(형식·길이 검사). 페이지 주소·다른 쿼리는 저장하지 않는다.
 * - 1st-party 쿠키 7일. 새 광고 클릭 값이 오면 그 값으로 바꾸고 7일을 새로 센다(마지막 광고 클릭).
 * - 시행일(AD_CHANGE_FROM) 뒤, 「광고 설정」에서 거부하지 않은 브라우저만 저장한다(client.rememberAdClicks). 거부하면 바로 지운다(client.setMetaChoice(false)).
 * - fbclid → Meta 서버 전송 user_data.fbc(「fb.1.<처음 본 시각 ms>.<fbclid>」, Meta 문서의 fbc 꼴). twclid → X 픽셀 창 twq('config') 값.
 */
export const AD_CLICK_COOKIE = { fbc: "gyeol-ad-fbc", twclid: "gyeol-ad-twclid" } as const;
export const AD_CLICK_DAYS = 7;
const FBCLID = /^[A-Za-z0-9_-]{8,500}$/, TWCLID = /^[A-Za-z0-9_-]{8,200}$/, FBC = /^fb\.1\.\d{13}\.[A-Za-z0-9_-]{8,500}$/;
export const validFbc = (value: unknown): value is string => typeof value === "string" && FBC.test(value);
export const validTwclid = (value: unknown): value is string => typeof value === "string" && TWCLID.test(value);

/** 주소의 검색어 → 저장할 값. 형식이 틀리거나 없으면 그 칸은 비운다. */
export function adClicksFromSearch(search: string, now: number): { fbc?: string; twclid?: string } {
  let query: URLSearchParams;
  try { query = new URLSearchParams(search); } catch { return {}; }
  const fbclid = query.get("fbclid"), twclid = query.get("twclid");
  const fbc = fbclid && FBCLID.test(fbclid) && Number.isSafeInteger(now) && now > 0 ? `fb.1.${now}.${fbclid}` : null;
  return { ...(validFbc(fbc) ? { fbc } : {}), ...(validTwclid(twclid) ? { twclid } : {}) };
}
const tail = (maxAge: number, secure: boolean) => `; Max-Age=${maxAge}; Path=/; SameSite=Lax${secure ? "; Secure" : ""}`;
/** 저장할 쿠키 문자열(document.cookie에 하나씩). 값은 [A-Za-z0-9_.-]뿐이라 따로 인코딩하지 않는다. */
export function adClickCookies(search: string, now: number, secure: boolean): string[] {
  const values = adClicksFromSearch(search, now);
  return (Object.keys(values) as (keyof typeof AD_CLICK_COOKIE)[]).map(key => `${AD_CLICK_COOKIE[key]}=${values[key]}${tail(AD_CLICK_DAYS * 86_400, secure)}`);
}
/** 지우는 쿠키 문자열(거부). */
export const adClickClearCookies = (secure: boolean): string[] => Object.values(AD_CLICK_COOKIE).map(name => `${name}=${tail(0, secure)}`);
