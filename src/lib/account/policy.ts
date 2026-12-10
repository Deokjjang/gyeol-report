import { CHECKOUT_POLICY_VERSIONS } from "../legal/policyVersions";
import { bookForProduct } from "../book/product";

export const ACCOUNT_POLICY_VERSIONS = { terms: CHECKOUT_POLICY_VERSIONS.terms, privacy: CHECKOUT_POLICY_VERSIONS.privacy } as const;
export const ACCOUNT_PROVIDERS = ["kakao", "google"] as const;
export type AccountProvider = typeof ACCOUNT_PROVIDERS[number];
export type ConsentRecord = { consent_type: "terms" | "privacy" | "marketing"; document_version: string; is_agreed: boolean; required: boolean; recorded_at: string };
/** email·emailVerified·kakaoId: 로그인 공급자가 준 값(P6d-ops). Supabase auth의 email은 읽기만 한다. */
/** providerUserId(F): 로그인 제공자의 사용자 id(카카오 회원번호·Google sub) — 서버에서 가입 이용권 지급 기록 해시를 만들 때만 쓴다(저장·화면 전송 없음). */
export type AccountIdentity = { id: string; displayName: string; provider: AccountProvider; createdAt?: string; email?: string | null; emailVerified?: boolean; kakaoId?: string | null; lastSignInAt?: string | null; providerUserId?: string | null };
/** contact: 가입 정보(P6d-ops 2). undefined = 저장소가 모름(로컬 검수 포트), null = 아직 입력 안 함. */
export type AccountContact = { name: string; email: string; upgradeState?: "none" | "eligible" | "granted" };
export type AccountSnapshot = { profile: AccountIdentity | null; consents: ConsentRecord[]; contact?: AccountContact | null };
/** profile: 회원의 가입 정보 상태(required면 결제·이용권 사용만 막는다). upgradeState: 업그레이드 이용권 자격(지급은 P6c). */
/** tester(F): 시험 계정(관리자·누나 계정)이면 true — 브라우저가 「시험」 표시를 남겨 퍼널 집계·메타 전송에서 빠진다(계정 id는 보내지 않는다). */
export type AccountSession = { status: "guest" | "needs_consent" | "member"; displayName?: string; channelPrompt?: { scope: string; channelPublicId: string }; profile?: "complete" | "required"; upgradeState?: "none" | "eligible" | "granted"; compWaiting?: boolean; tester?: boolean };
export const GUEST_SESSION: AccountSession = { status: "guest" };

// Records arrive newest first (DB monotonic id, not a client timestamp).
export function needsRequiredReconsent(records: readonly ConsentRecord[]): boolean {
  return (Object.keys(ACCOUNT_POLICY_VERSIONS) as Array<keyof typeof ACCOUNT_POLICY_VERSIONS>).some(type => {
    const latest = records.find(r => r.consent_type === type);
    return !latest?.is_agreed || !latest.required || latest.document_version !== ACCOUNT_POLICY_VERSIONS[type];
  });
}
export function accountSession(identity: AccountIdentity | null, snapshot?: AccountSnapshot): AccountSession {
  if (!identity) return GUEST_SESSION;
  const status = !snapshot?.profile || needsRequiredReconsent(snapshot.consents) ? "needs_consent" : "member";
  const contact = snapshot?.contact;
  return { status, displayName: snapshot?.profile?.displayName ?? identity.displayName,
    ...(status === "member" && contact !== undefined ? { profile: contact ? "complete" as const : "required" as const, ...(contact?.upgradeState ? { upgradeState: contact.upgradeState } : {}) } : {}) };
}
/**
 * 산 책 열람(최종판3 1-7)·공유 링크 발급(운영 Q 추가): 약관 문서 버전이 바뀌어 재동의가 필요해도, 예전에 필수 동의(약관·개인정보)를 마친 회원은
 * 이미 산 책(결제 책·이용권 책)을 그대로 읽고 공유한다. 새 결제·이용권 사용은 지금처럼 재동의 뒤에만 된다(accountSession).
 * 각 종류의 가장 최근 기록(최신순)이 동의(필수)여야 한다 — 동의를 거둔 회원은 읽지 못한다.
 */
export function mayReadOwnedBooks(identity: AccountIdentity | null, snapshot?: AccountSnapshot | null): boolean {
  if (!identity || !snapshot?.profile) return false;
  return (Object.keys(ACCOUNT_POLICY_VERSIONS) as Array<keyof typeof ACCOUNT_POLICY_VERSIONS>).every(type => {
    const latest = snapshot.consents.find(r => r.consent_type === type);
    return !!latest?.is_agreed && latest.required;
  });
}
export function safeAccountNext(value: unknown, local = false): string {
  const fallback = local ? "/dev/account" : "/account";
  if (typeof value !== "string") return fallback;
  const inputPath = local ? "/dev/book-flow/input" : "/report/new";
  if (value.startsWith(`${inputPath}?product=`)) {
    const product = value.slice(`${inputPath}?product=`.length);
    if (bookForProduct(product)) return `${inputPath}?product=${product}`;
  }
  // 「남이 본 나」(명령 3 · MAIN-02): 새 메인 /start · 테스트 /mind · 새 내 계정 /me · 상품 목록 /products(정식 공개 뒤 기존 책 홈). 관문이 닫혀 있으면 그 주소가 404라 들어가지 못한다.
  const allowed = local ? ["/dev/account", "/dev/account/tickets", "/dev/book-flow", "/dev/book-flow/input"] : ["/account", "/account/tickets", "/", "/report/new", "/free", "/start", "/mind", "/me", "/products"];
  const report = local ? /^\/dev\/book-flow\/report\/(?:book-local-[a-f0-9-]{36}|report_[a-z0-9_-]{13,80})$/i : /^\/reports\/report_[a-z0-9_-]{13,80}$/i;
  if (report.test(value)) return value;
  // P6d-ops 6: 선물 링크(로그인 뒤 돌아와 받기).
  if (!local && /^\/gift\/[A-Za-z0-9_-]{32}$/.test(value)) return value;
  return allowed.includes(value) ? value : fallback;
}
export function safeDisplayName(value: unknown): string {
  return typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f<>]/g, "").trim().slice(0, 40) || "회원" : "회원";
}
export function validConsentSubmission(body: unknown): body is { requestId: string; terms: true; privacy: true; versions: typeof ACCOUNT_POLICY_VERSIONS } {
  if (!body || typeof body !== "object" || Array.isArray(body)) return false;
  const b = body as Record<string, unknown>, v = b.versions as Record<string, unknown> | undefined;
  return Object.keys(b).every(k => ["requestId", "terms", "privacy", "versions"].includes(k))
    && typeof b.requestId === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(b.requestId)
    && b.terms === true && b.privacy === true && !!v && Object.keys(v).length === 2
    && v.terms === ACCOUNT_POLICY_VERSIONS.terms && v.privacy === ACCOUNT_POLICY_VERSIONS.privacy;
}

// Presentation only: purchase assertions and their server validator stay intact.
// This never approves a checkbox. A member must still accept purchase/refund terms.
export function purchasePolicyLabel(session: AccountSession): string {
  return session.status === "member" ? "환불정책 동의" : "이용약관·개인정보·환불정책 동의";
}
