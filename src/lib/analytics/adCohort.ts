/**
 * ads-01.1 신규·기존 판정(덕짱님 결정 2026-12-10, MAIN-01 §12 끝 줄). 화면·서버 공용 — 서버 전용 모듈을 가져오지 않는다.
 *
 * - 신규 이용자 = 공지일(AD_NOTICE_FROM) 뒤 처음 온 브라우저: 공지일부터 X 픽셀·무료 이벤트·광고 클릭 식별자를 보낸다(동의 규칙은 Meta와 같다).
 * - 기존 이용자 = 아래 하나라도 있는 브라우저: 시행일(AD_CHANGE_FROM)부터.
 *     예전 안내 카드 기록(localStorage `gyeol-meta-card-seen:<예전 판>` 또는 쿠키 `gyeol_meta_card_seen=<예전 판>`) ·
 *     예전 동의·거부 쿠키(`__Host-gyeol-meta-consent`, 로컬 `gyeol-local-meta-consent`) · 공지일 전에 가입한 계정으로 로그인.
 * - 판정 결과는 1st-party 쿠키 `gyeol_ad_cohort`(1년, 값은 「new|old.안내 판.날짜」뿐 — 식별자 아님)에 남긴다.
 *     new 표시는 그 뒤에도 신규로 유지한다(신규가 고른 동의·거부 쿠키는 같은 이름이라 기존 증거로 치지 않는다).
 *     예외 하나: 신규로 보던 브라우저가 공지일 전 가입 계정으로 로그인하면 old로 바꾼다(그 브라우저의 클릭 식별자 쿠키도 지운다).
 * - 쓰는 곳: 서버 GET /api/analytics/meta(쿠키 + 로그인 계정 가입일로 판정하고 표시를 쓴다), 픽셀 창·Meta 서버 전송(쿠키로만 판정),
 *     화면 MetaPixel(localStorage에만 있는 예전 카드 기록을 GET 전에 표시 쿠키로 옮긴다 — 서버가 읽게).
 * - 공지일 전에는 판정하지 않는다(모두 기존 · 표시를 쓰지 않음). 시행일 뒤에는 모두 같은 규칙이라 표시를 새로 쓰지 않는다(동의한 브라우저에 카드를 띄울지만 판정을 쓴다 — 카드 글은 서버 답 ad로 고른다).
 */
import { AD_CHANGE_FROM, AD_NOTICE_FROM, META_CONSENT_COOKIE, META_NOTICE_VERSION, adChangeOn } from "./metaConsent";

export const AD_COHORT_COOKIE = "gyeol_ad_cohort";
export const AD_COHORT_MAX_AGE = 60 * 60 * 24 * 365;
/** 안내 카드를 봤다는 쿠키(MetaPixel이 쓴다, 값 = 안내 판). */
export const META_CARD_SEEN_COOKIE = "gyeol_meta_card_seen";
/**
 * 공지 전 안내 카드의 판. notice-20261109-optout(2026-11-09 ~ 공지 전, 지시에 적힌 것)과 그보다 앞 판 meta-20261020-v2(2026-10-20 ~ 11-09, 그때 카드 키가 동의 판 이름이었다).
 * 둘 다 공지 전 방문이 분명한 기록이라 기존으로 본다(앞 판을 더한 것은 기존 쪽으로 넓히는 것 — 보고서에 적음).
 */
export const OLD_NOTICE_VERSIONS = ["notice-20261109-optout", "meta-20261020-v2"] as const;
export const OLD_CARD_SEEN_KEYS = OLD_NOTICE_VERSIONS.map(version => `gyeol-meta-card-seen:${version}`);
const CONSENT_COOKIES = [META_CONSENT_COOKIE, "gyeol-local-meta-consent"];

export const AD_NOTICE_START = Date.parse(`${AD_NOTICE_FROM}T00:00:00+09:00`);
/** 공지일 0시(KST)부터 true(서버 시계). */
export const adNoticeOn = (now = Date.now()) => now >= AD_NOTICE_START;
/** 공지일 ~ 시행일 전: 신규·기존이 갈리는 기간(표시를 쓰고, 로그인 계정 가입일을 보는 기간). */
export const adCohortWindow = (now = Date.now()) => adNoticeOn(now) && !adChangeOn(now, AD_CHANGE_FROM);

export type AdCohort = "new" | "existing";
/** 판정 재료. mark = 쿠키 gyeol_ad_cohort 값, oldCard = 예전 카드 기록, consent = 예전 동의·거부 쿠키, oldAccount = 공지일 전 가입 계정으로 로그인. */
export type AdEvidence = { mark?: string | null; oldCard?: boolean; consent?: boolean; oldAccount?: boolean };

const kstDate = (now: number) => new Date(now + 9 * 3600e3).toISOString().slice(0, 10).replace(/-/g, "");
/** 표시 값: 「new.notice-20261212-x.20261215」(종류·안내 판·처음 판정한 날, 식별자 아님). */
export const adCohortMark = (kind: "new" | "old", now = Date.now()) => `${kind}.${META_NOTICE_VERSION}.${kstDate(now)}`;
/** 이번 안내 판의 표시만 읽는다(다른 판·꼴이 틀린 값은 없는 것으로 본다). */
export function adCohortMarkKind(mark: unknown): "new" | "old" | null {
  if (typeof mark !== "string") return null;
  const match = /^(new|old)\.([a-z0-9-]{1,40})\.(\d{8})$/.exec(mark);
  return match && match[2] === META_NOTICE_VERSION ? match[1] as "new" | "old" : null;
}

/**
 * 판정 함수(하나). 반환 mark = 새로 쓸 표시(바꿀 것이 없으면 null).
 * 순서: 옛 계정 로그인 → 기존(표시를 old로) · 표시가 있으면 그대로 · 공지 전이면 기존 · 예전 카드·동의/거부 쿠키가 있으면 기존(old 표시) · 그 밖은 신규(new 표시).
 */
export function adCohort(evidence: AdEvidence, now = Date.now()): { cohort: AdCohort; mark: string | null } {
  if (!adNoticeOn(now)) return { cohort: "existing", mark: null };
  const kind = adCohortMarkKind(evidence.mark), write = adCohortWindow(now);
  if (evidence.oldAccount) return { cohort: "existing", mark: write && kind !== "old" ? adCohortMark("old", now) : null };
  if (kind) return { cohort: kind === "new" ? "new" : "existing", mark: null };
  const existing = evidence.oldCard === true || evidence.consent === true;
  return { cohort: existing ? "existing" : "new", mark: write ? adCohortMark(existing ? "old" : "new", now) : null };
}
/** 이 브라우저에 X·무료 이벤트·광고 클릭 식별자를 켜는지(서버 시계). 시행일 뒤 모두, 공지일부터는 신규만. 동의·시험 브라우저·운영 주소 규칙은 Meta와 같이 따로 본다. */
export const adOnFor = (cohort: AdCohort, now = Date.now()) => adChangeOn(now, AD_CHANGE_FROM) || (adNoticeOn(now) && cohort === "new");

/** 서버: 요청 쿠키에서 판정 재료를 읽는다(로그인 계정은 GET만 따로 본다). */
export function adCookieEvidence(cookie: (name: string) => string | undefined): AdEvidence {
  const card = cookie(META_CARD_SEEN_COOKIE);
  return { mark: cookie(AD_COHORT_COOKIE) ?? null, oldCard: (OLD_NOTICE_VERSIONS as readonly string[]).includes(card ?? ""), consent: CONSENT_COOKIES.some(name => Boolean(cookie(name))) };
}
/** 로그인 계정이 공지일 전에 가입했는가. 가입일을 모르면(읽지 못함) 기존으로 본다 — 안전한 쪽. */
export const accountBeforeNotice = (createdAt: unknown) => typeof createdAt !== "string" || !Number.isFinite(Date.parse(createdAt)) || Date.parse(createdAt) < AD_NOTICE_START;

/**
 * 화면: localStorage에만 있는 예전 안내 카드 기록을 표시 쿠키로 옮길 문자열(쓸 것이 없으면 null). 판정은 adCohort 그대로 —
 * 이미 표시가 있으면(신규 표시 포함) 그대로 두고, 공지 기간이 아니면 쓰지 않는다. 신규 판정은 서버 몫(동의·거부 쿠키는 화면이 읽을 수 없다).
 */
export function oldCardCookie(hasOldCard: boolean, cookieHeader: string, secure: boolean, now = Date.now()): string | null {
  if (!hasOldCard) return null;
  const kept = cookieHeader.split("; ").find(c => c.startsWith(`${AD_COHORT_COOKIE}=`))?.slice(AD_COHORT_COOKIE.length + 1) ?? null;
  const { cohort, mark } = adCohort({ mark: kept, oldCard: true }, now);
  return cohort === "existing" && mark ? `${AD_COHORT_COOKIE}=${mark}; Max-Age=${AD_COHORT_MAX_AGE}; Path=/; SameSite=Lax${secure ? "; Secure" : ""}` : null;
}
/** 안내 카드: 기록 없음은 누구나(첫 방문), 동의한 기존 이용자도 한 번(30일 공지). 거부한 사람·동의한 신규에게는 띄우지 않는다. */
export const adCardFor = (choice: boolean | null | undefined, cohort: AdCohort | undefined) => choice === null || (choice === true && cohort === "existing");
