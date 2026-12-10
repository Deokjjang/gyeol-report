"use client";
/**
 * 「남이 본 나」 화면들(v2 → MAIN-02 /mind): 로그인 · 가입 · 소개(ANSWER ME!) · 5문항 화면(성향 하나 · 성향 바 · 도장) · 내 단어 · 「진행할까요?」 · 친구 질문 · 상태(오류 · 빈 상태).
 * 모양은 디자인 토큰(mirror.module.css, REDESIGN-01 5.5 집 스타일) + 연두 포인트만 쓴다. 한 화면에 큰 버튼은 하나.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { inAppBrowser } from "../../lib/account/inAppBrowser";
import { WORDS } from "../../data/mirror/names";
import { FACETS, FACET_BY_ID, type FacetId, type Question } from "../../data/mirror/questions";
import { archivo } from "../main/coverFonts";
import { levelOf, MBTI_TYPES, optionOrder, pickOf, wordOrder, type Level, type Mbti } from "../../lib/mirror/measure";
import { handleProblem, HANDLE_MESSAGES, nameProblem, normalizeHandle, normalizeName } from "../../lib/mirror/profileRules";
import { mirrorApi, type Member, type SessionView } from "./client";
import { MIRROR_TRIAL_ACCOUNTS, onTrialHost } from "../../lib/mirror/trial";
import { Footer } from "./Footer";
import s from "./mirror.module.css";
import { webEvent } from "../../lib/analytics/web";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
import { Wordmark } from "./Wordmark";
export { Wordmark };
export const BackIcon = () => <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M11 3L5 9l6 6" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>;
const GoogleMark = () => <svg viewBox="0 0 18 18" aria-hidden="true"><path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62Z" /><path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18Z" /><path fill="#FBBC05" d="M3.97 10.72A5.4 5.4 0 0 1 3.68 9c0-.6.1-1.18.29-1.72V4.95H.96A9 9 0 0 0 0 9c0 1.45.35 2.83.96 4.05l3.01-2.33Z" /><path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58Z" /></svg>;

/** 상태 화면(8.2): 문구 한 줄 + 할 일 버튼 하나(오류 · 빈 상태 · 404 · 닫힌 링크). */
export function StateView({ line, action, name }: { line: string; action?: { label: string; href?: string; onClick?: () => void }; name: string }) {
  return <div className={s.state} data-state={name}>
    <p>{line}</p>
    {action ? action.href ? <a className={cx(s.cta, s.press)} href={action.href} data-state-action>{action.label}</a>
      : <button className={cx(s.cta, s.press)} type="button" onClick={action.onClick} data-state-action>{action.label}</button> : null}
  </div>;
}

/* ---------- 로그인 ---------- */
let relogin: boolean | null = null;
/**
 * 인앱 → 기본 브라우저 넘김이 같은 IP 조건에 걸려 잇지 못했는지(서버가 ?handoff=login을 붙인다, src/lib/mirror/api.ts HANDOFF_RELOGIN).
 * 처음 부를 때 주소에서 지우고 값은 기억한다(로그인 화면이 세션 확인 뒤에 그려져도 안내가 남게).
 */
export function takeRelogin(): boolean {
  if (relogin === null) {
    const u = new URL(location.href);
    relogin = u.searchParams.get("handoff") === "login";
    if (u.searchParams.has("handoff")) { u.searchParams.delete("handoff"); history.replaceState(null, "", u); }
  }
  return relogin;
}
/** 동의 고지(REDESIGN-01 13.1): 가입 1단계 「다음」 바로 아래 11px 흐림 · 두 줄까지 — 약관 · 처리방침은 링크. 로그인 화면에는 두지 않는다. */
/** 친구 시작 카드 고지(REDESIGN-01 20.3): 「시작하기」 바로 아래 13px 흐림 한 줄 — 약관 · 처리방침은 링크. 친구는 로그인하지 않으므로 동의 기록은 남기지 않는다. */
export const FriendStartNote = () => <p className={cx(s.clickwrap, s.startNote)} data-friend-consent-note>시작하면 <a href="/terms" target="_blank" rel="noreferrer">이용약관</a>과 <a href="/privacy" target="_blank" rel="noreferrer">개인정보처리방침</a>에 동의하고, 만 14세 이상임을 확인한 것으로 봅니다.</p>;
/**
 * 로그인 전 질문 시작(R9 24.3 · 덕짱 답 12-08 「친구와 같은 고지 + 7일 줄」): 친구 시작과 같은 동의 고지 한 줄 + 「로그인 전에는 답이 7일 동안 임시로 보관돼요」(방침 링크).
 */
export const GUEST_KEEP_LINE = "로그인 전에는 답이 7일 동안 임시로 보관돼요";
export const GuestStartNote = () => <div data-guest-note>
  <p className={s.clickwrap}>시작하면 <a href="/terms" target="_blank" rel="noreferrer">이용약관</a>과 <a href="/privacy" target="_blank" rel="noreferrer">개인정보처리방침</a>에 동의하고, 만 14세 이상임을 확인한 것으로 봅니다.</p>
  <p className={s.clickwrap}><a href="/privacy" target="_blank" rel="noreferrer" data-guest-keep>{GUEST_KEEP_LINE}</a></p>
</div>;
/** 로그인 안내(R9 24.1 4): 로그인 전 기록 맨 위 · 공유 · 친구에게 묻기 · 기록 링크 · 계정 단추가 모두 이 말로 이어진다. */
export const LOGIN_ASK = "공유하거나 친구 답을 받으려면 로그인이 필요해요";
export const LOGIN_ASK_SUB = "지금까지 답한 것은 그대로 이어져요";
export function LoginAsk({ onLogin, onClose }: { onLogin: () => void; onClose: () => void }) {
  return <div className={s.askBack} onClick={onClose} role="presentation" data-login-ask>
    <section className={s.askSheet} role="dialog" aria-modal="true" aria-label="로그인 안내" onClick={e => e.stopPropagation()}>
      <h2>{LOGIN_ASK}</h2>
      <p className={s.sub}>{LOGIN_ASK_SUB}</p>
      <button className={cx(s.cta, s.press)} type="button" onClick={onLogin} data-login-ask-go>로그인하기</button>
      <button className={s.link} type="button" onClick={onClose} data-login-ask-later>나중에</button>
    </section>
  </div>;
}
export const ConsentNote = () => <p className={s.clickwrap} data-consent-note>다음을 누르면 <a href="/terms" target="_blank" rel="noreferrer">이용약관</a>과 <a href="/privacy" target="_blank" rel="noreferrer">개인정보처리방침</a>에 동의하고, 만 14세 이상임을 확인한 것으로 봅니다.</p>;
/**
 * next: 로그인 뒤 돌아올 곳(이 서비스 시작 주소 또는 /me). 큰 버튼은 카카오 하나, Google은 보조 버튼. 동의 고지는 가입 1단계에만(13.1).
 * 인앱(21.4): 주인 화면은 입구 관문(BrowserGate)이 기본 브라우저로 넘기므로 이 화면은 인앱에서 뜨지 않는다 — 그래도 인앱이면 Google은 감춘다(인앱에서 막힌다).
 * 푸터 없음(MAIN-03 4): 버튼 아래 작은 「이용약관 · 개인정보처리방침」 한 줄만. 동의는 지금처럼 가입 1단계 「다음」에서 기록하므로 여기에는 동의 문장을 쓰지 않는다.
 * 왜 로그인하는지 한 줄(§13): LOGIN_WHY.
 */
export const LOGIN_WHY = "기록을 저장하고 친구에게 물어보려면 로그인해 주세요.";
export function LoginScreen({ next = "/mind", extra }: { next?: "/mind" | "/me"; extra?: ReactNode }) {
  // 이 화면은 브라우저에서만 그려진다(MirrorEntry ssr:false) — 첫 그림에서 바로 판별한다.
  const [inApp] = useState(() => !!inAppBrowser(navigator.userAgent));
  const [again] = useState(takeRelogin);
  // 시험 서버(터널 주소): 카카오 · Google 로그인은 등록된 주소가 아니라 쓰지 않는다 — 버튼을 흐리게 두고 시험 계정으로 안내한다(SPEC D8).
  const [trial] = useState(() => onTrialHost(location.hostname));
  const [busy, setBusy] = useState(false), [message, setMessage] = useState("");
  async function start(provider: "kakao" | "google") {
    if (busy) return; setBusy(true); setMessage("");
    try {
      const r = await fetch("/auth/start", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ provider, next }) });
      const data = await r.json().catch(() => ({}));
      if (r.ok && typeof data.url === "string") { location.assign(data.url); return; }
      setMessage(data.error ?? "로그인을 시작하지 못했습니다. 다시 시도해 주세요.");
    } catch { setMessage("로그인을 시작하지 못했습니다. 다시 시도해 주세요."); }
    setBusy(false);
  }
  const trialMain = MIRROR_TRIAL_ACCOUNTS.find(a => a.as === "new");
  const kakaoIcon = <svg viewBox="0 0 24 24" aria-hidden="true" width="20" height="20" fill="currentColor"><path d="M12 3C6.5 3 2 6.5 2 10.8c0 2.7 1.8 5 4.5 6.5L5.4 21l4.4-2.5c.7.1 1.4.2 2.2.2 5.5 0 10-3.5 10-7.9S17.5 3 12 3Z" /></svg>;
  return <section className={cx(s.scene, s.loginScene)} data-mirror-screen="login"><div className={s.wrap}>
    <div className={s.loginMain}>
      <div className={s.logoIn}><Wordmark size="lg" sweep /></div>
      <p className={s.tagline}>나의 모든 결</p>
      <p className={s.loginWhy} data-login-why>{LOGIN_WHY}</p>
      <div className={s.auth}>
        {again ? <div className={s.authNote} role="status" data-handoff-relogin><p><b>로그인해서 이어 하기</b></p><p>이 브라우저로는 바로 이어지지 않았어요. 같은 계정으로 로그인하면 그대로 이어져요.</p></div> : null}
        {trial && trialMain ? <>
          <div className={s.authNote} data-trial-login><p><b>시험 서버예요</b></p><p>카카오 · Google 로그인은 여기서 쓰지 않아요.</p>
            <p className={s.trialMore}>{MIRROR_TRIAL_ACCOUNTS.filter(a => a.as !== "new").map((a, i) => <span key={a.as}>{i ? " · " : ""}<a href={`/dev/v5-login?as=${a.as}&next=${encodeURIComponent(a.next ?? next)}`} data-trial-as={a.as}>{a.label}</a></span>)}</p>
          </div>
          <a className={cx(s.cta, s.press)} href={`/dev/v5-login?as=${trialMain.as}&next=${encodeURIComponent(trialMain.next ?? next)}`} data-trial-as={trialMain.as}>{trialMain.label}</a>
          <button className={cx(s.btn2, s.press)} type="button" disabled aria-disabled data-login="kakao">{kakaoIcon}카카오로 시작하기</button>
        </> : <button className={cx(s.kakao, s.press)} type="button" disabled={busy} onClick={() => start("kakao")} data-login="kakao" data-token-skip="brand">{kakaoIcon}카카오로 시작하기</button>}
        {inApp ? null : <button className={cx(s.btn2, s.google, s.press)} type="button" disabled={busy || trial} aria-disabled={trial || undefined} onClick={() => start("google")} data-login="google"><GoogleMark />Google로 시작하기</button>}
        {message ? <p className={s.error} role="status">{message}</p> : null}
        {extra}
        {process.env.NODE_ENV === "development" ? <p className={s.fine}><a href={`/dev/v5-login?next=${encodeURIComponent(next)}`} data-dev-login>로컬 검수 계정으로 들어가기</a></p> : null}
      </div>
    </div>
    <Footer kind="mini" ask={false} />
  </div></section>;
}

/* ---------- 가입(11.2 · 13.1 · 13.2): 질문지처럼 한 칸씩 — 이름 → 아이디 → MBTI. 동의는 1단계 「다음」 아래 고지(체크 칸 0) · 「다음」을 누른 순간 기록, 혜택 알림 없음(11.3) ---------- */
/** 확인 표시(11.2): 입력 칸 오른쪽 안 16px 아이콘(SVG) — 성공 파랑 동그라미 체크, 오류 빨강 동그라미 느낌표. */
export const OkIcon = () => <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7.25" fill="none" stroke="currentColor" strokeWidth="1.5" /><path d="M4.8 8.2l2.1 2.1 4.3-4.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>;
export const BadIcon = () => <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7.25" fill="none" stroke="currentColor" strokeWidth="1.5" /><path d="M8 4.4v4.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /><circle cx="8" cy="11.3" r="1" fill="currentColor" /></svg>;
/** MBTI 4글자(11.2): 대소문자 상관없이 받아 대문자로. 칸마다 E/I · N/S · T/F · J/P. */
const MBTI_SLOTS = ["EI", "NS", "TF", "JP"] as const;
export const MBTI_ERROR = "E/I · N/S · T/F · J/P 순서로 4글자예요";
export function mbtiInput(value: string): { text: string; mbti: Mbti | null; bad: boolean } {
  const text = value.replace(/[^a-zA-Z]/g, "").toUpperCase().slice(0, 4);
  const bad = [...text].some((ch, i) => !MBTI_SLOTS[i].includes(ch));
  const mbti = !bad && text.length === 4 && /^[EI][NS][TF][JP]$/i.test(text) && (MBTI_TYPES as readonly string[]).includes(text) ? text as Mbti : null;
  return { text, mbti, bad };
}
/** 칸 하나 + 확인 표시(입력 칸 테두리 · 아이콘 · 한 줄이 같은 색). */
export function CheckField({ state, message, children, prefix }: { state: "ok" | "bad" | null; message?: string | null; children: ReactNode; prefix?: string }) {
  return <div className={s.field}>
    <div className={cx(s.checkBox, state === "ok" && s.isOk, state === "bad" && s.isBad)} data-check={state ?? "none"}>
      {prefix ? <b>{prefix}</b> : null}{children}
      {state ? <i className={s.checkIcon} data-check-icon={state}>{state === "ok" ? <OkIcon /> : <BadIcon />}</i> : null}
    </div>
    <small className={cx(s.checkMsg, state === "ok" && s.okText, state === "bad" && s.badText)} aria-live="polite" data-check-message>{message ?? ""}</small>
  </div>;
}
/** 키보드가 올라오면 화면을 보이는 영역(visualViewport) 높이로 — 입력 칸 · 「다음」이 키보드 바로 위에 붙는다. */
function useVisualBox(): { top: number; height: number } | null {
  const [box, setBox] = useState<{ top: number; height: number } | null>(null);
  useEffect(() => {
    const vv = window.visualViewport; if (!vv) return;
    const on = () => setBox(Math.abs(vv.height - innerHeight) < 1 && vv.offsetTop === 0 ? null : { top: vv.offsetTop, height: vv.height });
    vv.addEventListener("resize", on); vv.addEventListener("scroll", on); on();
    return () => { vv.removeEventListener("resize", on); vv.removeEventListener("scroll", on); };
  }, []);
  return box;
}
/** 아이디 칸 확인(11.2 · 13.2): 규칙은 바로, 쓸 수 있는지는 입력 뒤 300ms에 서버로. state · 한 줄은 칸 테두리 · 아이콘과 같은 색. */
function useHandleCheck(handle: string) {
  const [check, setCheck] = useState<{ handle: string; available: boolean; message?: string } | null>(null);
  const h = normalizeHandle(handle), localProblem = h ? handleProblem(h) : null;
  useEffect(() => {
    if (!h || localProblem) return;
    const timer = window.setTimeout(async () => {
      const r = await mirrorApi<{ handle: string; available: boolean; message?: string }>("handle", { query: `?value=${encodeURIComponent(h)}` });
      if (r.ok) setCheck(r.data);
    }, 300);
    return () => clearTimeout(timer);
  }, [h, localProblem]);
  const checked = !!h && !localProblem && check?.handle === h;
  const state: "ok" | "bad" | null = !h ? null : localProblem ? "bad" : checked ? (check!.available ? "ok" : "bad") : null;
  const message = !h ? null : localProblem ? HANDLE_MESSAGES[localProblem] : checked ? (check!.available ? "쓸 수 있는 아이디예요" : check!.message ?? HANDLE_MESSAGES.taken) : null;
  return { h, state, message, taken: () => setCheck({ handle: h, available: false, message: HANDLE_MESSAGES.taken }) };
}
/** 동의 기록(13.1): 기존 동의 기록 경로(/auth/consent → record_account_consent) 그대로. 성공이면 null, 아니면 화면에 띄울 한 줄. */
async function recordConsent(requestId: string, versions: Member["policy"]): Promise<string | null> {
  try {
    const r = await fetch("/auth/consent", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ requestId, terms: true, privacy: true, versions }) });
    if (r.ok) return null;
    const data = await r.json().catch(() => ({}));
    return data.error ?? "동의를 저장하지 못했습니다. 다시 시도해 주세요.";
  } catch { return "동의를 저장하지 못했습니다. 다시 시도해 주세요."; }
}
/**
 * 가입 화면 고르기(R4 답 2). 새 회원 = 한 칸씩 3단계(1단계 「다음」에서 동의 기록). 기존 회원은 이미 있는 값을 다시 묻지 않는다:
 *  - 이 서비스 프로필이 있는데 약관이 바뀜 → 「약관이 바뀌었어요」 한 화면(고지 + 「다음」).
 *  - 가입 정보까지 있는 결리포트 회원(v5, returning)인데 이 서비스 프로필이 없음 → (약관이 바뀌었으면 그 한 화면 다음에) 빠진 필수 칸만 한 화면 —
 *    아이디는 늘, 이름은 가입 정보 이름이 이름 규칙(2~10자)에 맞지 않을 때만. MBTI는 필수가 아니라 묻지 않는다(프로필 편집에서 넣는다).
 * 할 것이 없으면 null.
 */
export type Entry = { kind: "signup" } | { kind: "update"; terms: boolean; fields: ("name" | "handle")[] };
export function entryOf(view: Pick<Member, "account" | "profile" | "returning" | "prefillName">): Entry | null {
  const terms = view.account === "needs_consent";
  if (view.profile) return terms ? { kind: "update", terms, fields: [] } : null;
  if (!view.returning) return { kind: "signup" };
  const n = normalizeName(view.prefillName ?? "");
  return { kind: "update", terms, fields: [...(n && !nameProblem(n) ? [] : ["name" as const]), "handle"] };
}
export const TERMS_TITLE = "약관이 바뀌었어요";
export const TERMS_LINE = "결리포트를 계속 쓰려면 바뀐 이용약관과 개인정보처리방침에 동의해야 합니다.";
/** 약관 화면 없이 빠진 칸만 물을 때(이미 동의한 회원): 이 서비스 프로필을 만들 때 받는 만 14세 확인. */
export const AgeNote = () => <p className={s.clickwrap} data-age-note>다음을 누르면 만 14세 이상임을 확인한 것으로 봅니다.</p>;
type Step = 0 | 1 | 2;
const STEP_TITLE = ["어떻게 불러 드릴까요?", "아이디를 정해 주세요", "MBTI를 알면 적어 주세요"] as const;
/** 가입 · 다시 동의 · 빠진 칸(R4 답 2 — entryOf가 고른다). */
export function SignupScreen({ session, onSaved }: { session: Member; onSaved: (next: SessionView) => void }) {
  const entry = entryOf(session);
  return entry?.kind === "update" ? <UpdateScreen session={session} entry={entry} onSaved={onSaved} /> : <NewSignup session={session} onSaved={onSaved} />;
}
/** 이름 2~10자(DB 제약 — 덕짱 결정 128, 설계서 11.2의 1~12자 대신) · 아이디(지금 규칙) · MBTI(선택, 4×4 판 없음). 쓴 값은 ‹로 돌아가도 남는다. */
function NewSignup({ session, onSaved }: { session: Member; onSaved: (next: SessionView) => void }) {
  const [step, setStep] = useState<Step>(0), [name, setName] = useState(session.prefillName ?? ""), [handle, setHandle] = useState(""), [mbtiText, setMbtiText] = useState("");
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const requestId = useRef(""), box = useVisualBox(), input = useRef<HTMLInputElement>(null);
  /** 13.1: 동의 기록이 없으면(needs_consent) 1단계 「다음」을 누른 순간 기존 동의 기록(/auth/consent → record_account_consent)에 남긴다. 기록 전에는 계정이 완료되지 않는다. */
  const [consented, setConsented] = useState(session.account !== "needs_consent");
  const { h, state: handleState, message: handleMsg, taken } = useHandleCheck(handle);
  useEffect(() => { input.current?.focus({ preventScroll: true }); }, [step]);
  const n = normalizeName(name), nameBad = n && nameProblem(n) ? "이름은 2~10자예요" : null;
  const mb = mbtiInput(mbtiText);
  const can = step === 0 ? !!n && !nameBad : step === 1 ? handleState === "ok" : !!mb.mbti;
  async function submit(mbti: Mbti | null) {
    if (busy) return; setBusy(true); setError("");
    if (!requestId.current) requestId.current = crypto.randomUUID();
    // 만 14세는 1단계 고지로 확인했다(age14 = 그 확인). 약관 동의는 1단계 「다음」에서 이미 기록했다.
    const r = await mirrorApi<SessionView & { ok: true }>("profile", { method: "POST", body: { name: n, handle: h, mbti, age14: true } });
    setBusy(false);
    if (!r.ok) {
      setError(r.data.error ?? "저장하지 못했습니다. 다시 시도해 주세요.");
      // 동의 기록이 사라졌거나 새 판이면 1단계로 돌아가 고지와 함께 다시 받는다.
      if (r.data.code === "CONSENT_REQUIRED") { setConsented(false); setStep(0); return; }
      if (r.data.code === "HANDLE_TAKEN") { taken(); setError(""); setStep(1); }
      return;
    }
    webEvent("mirror_signup"); // 새 프로필(가입 완료) — 지표 16.3
    onSaved(r.data);
  }
  async function consent(): Promise<boolean> {
    if (!requestId.current) requestId.current = crypto.randomUUID();
    const err = await recordConsent(requestId.current, session.policy);
    if (err) setError(err);
    return !err;
  }
  const next = async () => {
    if (!can || busy) return;
    if (step === 0 && !consented) { setBusy(true); setError(""); const ok = await consent(); setBusy(false); if (!ok) return; setConsented(true); }
    if (step < 2) { setError(""); setStep((step + 1) as Step); } else void submit(mb.mbti);
  };
  const style = box ? { top: box.top, height: box.height, bottom: "auto" } : undefined;
  return <section className={cx(s.scene, s.signup)} style={style} data-mirror-screen="profile" data-signup-step={step + 1}><div className={cx(s.wrap, s.quizWrap)}>
    <div className={s.qhead}>
      <button className={cx(s.backIcon, step === 0 && s.hide)} type="button" onClick={() => setStep(x => Math.max(0, x - 1) as Step)} disabled={step === 0 || busy} aria-label="뒤로" data-signup-back><BackIcon /></button>
      <div className={s.steps} aria-label={`3단계 중 ${step + 1}단계`}>{[0, 1, 2].map(i => <i key={i} className={cx(i <= step && s.stepOn)} />)}</div>
      <span className={s.qspace} aria-hidden="true" />
    </div>
    <div className={s.space} />
    <form className={s.signForm} key={step} onSubmit={e => { e.preventDefault(); void next(); }}>
      <h1 className={s.qtitle}>{STEP_TITLE[step]}</h1>
      {step === 0 ? <CheckField state={nameBad ? "bad" : null} message={nameBad ?? "친구들에게 보여요"}>
        <input ref={input} className={s.input} value={name} onChange={e => setName(e.target.value)} maxLength={10} autoComplete="nickname" enterKeyHint="next" name="name" aria-label="이름" placeholder="이름 또는 닉네임" />
      </CheckField> : step === 1 ? <><CheckField state={handleState} message={handleMsg} prefix="@">
        <input ref={input} className={s.input} value={handle} onChange={e => setHandle(e.target.value.replace(/\s/g, ""))} maxLength={21} autoCapitalize="none" autoCorrect="off" spellCheck={false} inputMode="email" enterKeyHint="next" name="handle" aria-label="아이디" />
      </CheckField><p className={s.linkHint} data-handle-link>gyeolreport.com/@{h || "아이디"} 으로 친구들이 찾아와요</p></> : <CheckField state={mb.bad || (mb.text.length === 4 && !mb.mbti) ? "bad" : mb.mbti ? "ok" : null} message={mb.bad || (mb.text.length === 4 && !mb.mbti) ? MBTI_ERROR : null}>
        <input ref={input} className={s.input} value={mb.text} onChange={e => setMbtiText(mbtiInput(e.target.value).text)} maxLength={4} autoCapitalize="characters" autoCorrect="off" spellCheck={false} enterKeyHint="done" name="mbti" aria-label="MBTI" placeholder="INFP" />
      </CheckField>}
      {error ? <p className={s.error} role="alert">{error}</p> : null}
      <button className={cx(s.cta, s.press)} type="submit" disabled={!can || busy} data-signup-next>다음</button>
      {step === 2 ? <button className={s.link} type="button" disabled={busy} onClick={() => void submit(null)} data-signup-skip>건너뛰기</button> : null}
      {step === 0 && !consented ? <ConsentNote /> : null}
    </form>
  </div></section>;
}

/**
 * 기존 회원(R4 답 2, entryOf): 「약관이 바뀌었어요」 한 화면(고지 + 「다음」 — 누른 순간 동의 기록, 그 전에는 기록 0) → 빠진 필수 칸이 있으면 그 칸만 한 화면 → phaseFor(하늘 등).
 * 이름 · 아이디 · MBTI 가운데 이미 있는 값은 다시 묻지 않는다.
 */
function UpdateScreen({ session, entry, onSaved }: { session: Member; entry: Extract<Entry, { kind: "update" }>; onSaved: (next: SessionView) => void }) {
  const [step, setStep] = useState<"terms" | "fields">(entry.terms ? "terms" : "fields");
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [name, setName] = useState(""), [handle, setHandle] = useState("");
  const requestId = useRef(""), box = useVisualBox(), first = useRef<HTMLInputElement>(null);
  const { h, state: handleState, message: handleMsg, taken } = useHandleCheck(handle);
  const askName = entry.fields.includes("name");
  const n = normalizeName(askName ? name : session.prefillName ?? ""), nameBad = askName && n && nameProblem(n) ? "이름은 2~10자예요" : null;
  useEffect(() => { if (step === "fields") first.current?.focus({ preventScroll: true }); }, [step]);
  async function agree() {
    if (busy) return; setBusy(true); setError("");
    if (!requestId.current) requestId.current = crypto.randomUUID();
    const err = await recordConsent(requestId.current, session.policy);
    if (err) { setBusy(false); setError(err); return; }
    if (entry.fields.length) { setBusy(false); setStep("fields"); return; }
    const r = await mirrorApi<SessionView>("session");
    setBusy(false);
    if (!r.ok) { setError(r.data.error ?? "잠시 후 다시 시도해 주세요."); return; }
    onSaved(r.data);
  }
  async function save() {
    if (busy || handleState !== "ok" || !n || nameBad) return; setBusy(true); setError("");
    const r = await mirrorApi<SessionView & { ok: true }>("profile", { method: "POST", body: { name: n, handle: h, mbti: null, age14: true } });
    setBusy(false);
    if (!r.ok) {
      if (r.data.code === "CONSENT_REQUIRED") { setStep("terms"); setError(r.data.error ?? ""); return; }
      if (r.data.code === "HANDLE_TAKEN") { taken(); return; }
      setError(r.data.error ?? "저장하지 못했습니다. 다시 시도해 주세요."); return;
    }
    onSaved(r.data);
  }
  const style = box ? { top: box.top, height: box.height, bottom: "auto" } : undefined;
  if (step === "terms") return <section className={cx(s.scene, s.signup)} data-mirror-screen="terms"><div className={cx(s.wrap, s.quizWrap)}>
    <div className={s.space} />
    <div className={s.signForm}>
      <h1 className={s.qtitle} data-terms-title>{TERMS_TITLE}</h1>
      <p className={s.sub}>{TERMS_LINE}</p>
      {error ? <p className={s.error} role="alert">{error}</p> : null}
      <button className={cx(s.cta, s.press)} type="button" disabled={busy} onClick={() => void agree()} data-terms-next>다음</button>
      <ConsentNote />
    </div>
  </div></section>;
  const can = handleState === "ok" && !!n && !nameBad;
  return <section className={cx(s.scene, s.signup)} style={style} data-mirror-screen="profile-fields" data-fields={entry.fields.join(",")}><div className={cx(s.wrap, s.quizWrap)}>
    <div className={s.space} />
    <form className={s.signForm} onSubmit={e => { e.preventDefault(); void save(); }}>
      <h1 className={s.qtitle}>{askName ? "이름과 아이디를 정해 주세요" : STEP_TITLE[1]}</h1>
      {askName ? <CheckField state={nameBad ? "bad" : null} message={nameBad ?? "친구들에게 보여요"}>
        <input ref={first} className={s.input} value={name} onChange={e => setName(e.target.value)} maxLength={10} autoComplete="nickname" enterKeyHint="next" name="name" aria-label="이름" placeholder="이름 또는 닉네임" />
      </CheckField> : null}
      <CheckField state={handleState} message={handleMsg} prefix="@">
        <input ref={askName ? undefined : first} className={s.input} value={handle} onChange={e => setHandle(e.target.value.replace(/\s/g, ""))} maxLength={21} autoCapitalize="none" autoCorrect="off" spellCheck={false} inputMode="email" enterKeyHint="done" name="handle" aria-label="아이디" />
      </CheckField>
      <p className={s.linkHint} data-handle-link>gyeolreport.com/@{h || "아이디"} 으로 친구들이 찾아와요</p>
      {error ? <p className={s.error} role="alert">{error}</p> : null}
      <button className={cx(s.cta, s.press)} type="submit" disabled={!can || busy} data-fields-next>다음</button>
      {entry.terms ? null : <AgeNote />}
    </form>
  </div></section>;
}

/* ---------- 소개(MAIN-01 §13 · MAIN-03 5): 소개만 니다체(무게). 질문 · 버튼 · 결과는 해요체 그대로(인터뷰 말투). ---------- */
export const MIND_INTRO = {
  title: "ANSWER ME!", sub: "나에 대한 인터뷰",
  lines: [
    "성격 5요인 — 성격 심리학에서 가장 널리 쓰는 틀로 성향을 봅니다.",
    "성인 애착 — 가까운 사이에서 기대고 거리를 두는 방식을 봅니다.",
    "내가 본 나 × 친구가 본 나 — 걱정처럼 속에서 일어나는 모습은 내가, 똑똑함처럼 평가가 걸린 모습은 친구가 더 정확하게 본다는 연구가 있습니다(Vazire, 2010).",
  ],
  fine: "이 질문들은 위 연구의 개념을 바탕으로 결리포트가 새로 만든 문항입니다. 표준화된 심리검사나 진단이 아닙니다.", start: "인터뷰 시작",
} as const;
/**
 * /mind 첫 화면(MAIN-01 §3 · §12): 위쪽에만 애시드 순간(표지 정지 그림 한 띠가 한 번 번쩍 — 움직임 줄이기면 그대로) · 제목 · 부제 · 근거 세 줄 · 고지 · 「인터뷰 시작」.
 * 광고 안내 카드는 이 화면에서 보인다(5문항 화면에서만 잠시 숨긴다).
 */
export function MindIntro({ answered, onStart, busy, note }: { answered: number; onStart: () => void; busy?: boolean; /** 로그인 전(R9): 동의 고지 · 7일 보관 줄. */ note?: ReactNode }) {
  return <section className={cx(s.scene, s.scroll, s.mindIntro)} data-mirror-screen="intro"><div className={s.wrap}>
    <div className={s.acid} aria-hidden="true" data-acid>
      <picture><source srcSet="/covers/answerme/static.webp" type="image/webp" /><img src="/covers/answerme/static.jpg" alt="" width={983} height={1452} decoding="async" /></picture>
    </div>
    <h1 className={cx(s.mindTitle, archivo.className)} data-intro-title>{MIND_INTRO.title}</h1>
    <p className={s.mindSub}>{MIND_INTRO.sub}</p>
    <ul className={s.mindLines}>{MIND_INTRO.lines.map(line => { const [head, ...rest] = line.split(" — "); return <li key={head}><b>{head}</b><span>{rest.join(" — ")}</span></li>; })}</ul>
    <p className={s.fine} data-intro-fine>{MIND_INTRO.fine}</p>
    <div className={s.space} />
    <button className={cx(s.cta, s.press)} type="button" disabled={busy} onClick={onStart} data-start>{answered > 0 ? "이어서 하기" : MIND_INTRO.start}</button>
    {note}
  </div></section>;
}

/* ---------- 바뀐 질문 다시(감사 F3) ---------- */
/** kind "fix": 문항 버전이 바뀌어 지금 버전 답이 없는 질문만 다시(감사 F3). */
export function IntroScreen({ kind, answered, onStart, count = 0, note }: { kind: "main" | "hidden" | "fix"; answered: number; onStart: () => void; count?: number; /** 로그인 전(R9): 동의 고지 · 7일 보관 줄. */ note?: ReactNode }) {
  return <section className={s.scene} data-mirror-screen={kind === "fix" ? "fix" : "intro"}><div className={cx(s.wrap, s.intro)}>
    <div className={s.space} />
    <div className={s.textBlock}>
      <h1 className={s.qtitle}>{kind === "main" ? "나에 대한 질문 60개 · 약 8분" : kind === "fix" ? `바뀐 질문 ${count}개` : "나만 아는 나 · 15문항 · 약 2분"}</h1>
      <p className={s.sub}>둘 다 좋은 답이에요. 끌리는 쪽으로, 끌리는 만큼 누르세요.</p>
      <button className={cx(s.cta, s.press)} type="button" onClick={onStart} data-start>{answered > 0 ? "이어서 하기" : "시작"}</button>
      {note}
    </div>
  </div></section>;
}

/* ---------- 질문(4단계 점, 5.1) ---------- */
/**
 * 위 줄: ‹ 뒤로 · 진행 막대 · 「10 / 85」(오른쪽, 13px, 숫자 고정폭). 상황 하나 · 둘 다 괜찮은 행동 두 개는 동그라미 줄 바로 위 왼쪽 · 오른쪽에 나란히(같은 크기, 같은 세로 위치).
 * 동그라미 4개(큰 · 작은 · 작은 · 큰): 왼쪽 행동 확실히 · 조금 · 오른쪽 행동 조금 · 확실히. 가운데 없음. 면 이름은 보이지 않고 두 행동의 좌우는 문항마다 섞는다.
 */
/** 15문항 끝(9.3): 15번째 빛 고리와 함께. */
export const HIDDEN_OPENED = "나만 아는 나가 열렸어요";
export function QuizScreen({ q, seed, done, total, label = "", picked, milestone, busy, onPick, onBack, canBack, canNext, onNext, sentence, head }: {
  q: Question; seed: string; /** 진행 숫자 = 답한 개수(19.2) — 「답 12 / 85」 · 「3 / 15」 · 「5 / 17」. */ done: number; total: number; /** 숫자 앞 말(주인 85만 「답 」). */ label?: string;
  picked: Level | undefined; milestone: string | null; busy: boolean; canBack: boolean;
  /** 뒤로 가 있는 동안(현재 자리 = 아직 답하지 않은 첫 문항보다 앞): 「다음」으로 한 문항씩 앞으로(19.2). */ canNext?: boolean; onNext?: () => void;
  onPick: (level: Level, el: HTMLElement) => void; onBack: () => void; sentence?: { situation: string; a: string; b: string };
  /** 친구 화면: 문항 위 한 줄(「민지에 대한 질문」). */ head?: string;
}) {
  const [left, right] = optionOrder(seed, q.id), text = sentence ?? q.self;
  const pick = picked === undefined ? null : pickOf(q, picked);
  // 누른 동그라미(9.2): 그 프레임에 0.12초 눌림(0.92배) + 빛 고리 한 번(0.3초). 입력은 막지 않는다.
  const [pressed, setPress] = useState<{ q: string; i: number; k: number; down: boolean } | null>(null), pressTimer = useRef(0);
  const press = pressed?.q === q.id ? pressed : null; // 문항이 바뀌면 눌림 · 고리는 그 문항에서 끝난다
  useEffect(() => () => clearTimeout(pressTimer.current), []);
  const dots: { side: "a" | "b"; strong: boolean }[] = [{ side: left, strong: true }, { side: left, strong: false }, { side: right, strong: false }, { side: right, strong: true }];
  return <section className={s.scene} data-mirror-screen="quiz"><div className={cx(s.wrap, s.quizWrap)}>
    <div className={s.qhead}>
      <button className={cx(s.backIcon, !canBack && s.hide)} type="button" onClick={onBack} disabled={!canBack || busy} aria-label="뒤로" data-quiz-back><BackIcon /></button>
      <div className={s.qline} aria-hidden="true"><i style={{ transform: `scaleX(${done / total})` }} /></div>
      <span className={s.qcount} data-quiz-count={done}>{label}<span key={done} className={s.roll}>{done}</span> / {total}</span>
    </div>
    <div className={s.space} />
    <p className={cx(s.mile, milestone && s.mileOn)} aria-live="polite">{milestone ?? ""}</p>
    <div className={s.qin} key={q.id} data-question={q.id}>
      {head ? <p className={s.lab} data-quiz-head>{head}</p> : null}
      <h2 className={s.qtitle}>{text.situation}</h2>
      <div className={s.scale}>
        <div className={s.ends}><p>{left === "a" ? text.a : text.b}</p><p>{right === "a" ? text.a : text.b}</p></div>
        <div className={s.dots} role="radiogroup" aria-label="얼마나 가까운가요">
          {dots.map((d, i) => <button key={i} type="button" role="radio" disabled={busy} aria-checked={!!pick && pick.side === d.side && pick.strong === d.strong}
            aria-label={`${d.side === left ? "왼쪽" : "오른쪽"} 행동에 ${d.strong ? "확실히" : "조금"}`} className={cx(s.dot, d.strong ? s.dotBig : s.dotSmall, pick && pick.side === d.side && pick.strong === d.strong && s.dotOn, press?.i === i && press.down && s.dotPress)}
            data-level={levelOf(q, d.side, d.strong)} onClick={e => { const k = performance.now(); setPress({ q: q.id, i, k, down: true }); clearTimeout(pressTimer.current); pressTimer.current = window.setTimeout(() => setPress(p => p?.k === k ? { ...p, down: false } : p), 120); onPick(levelOf(q, d.side, d.strong), e.currentTarget); }}>
            <i />{press?.i === i ? <b key={press.k} className={s.ring} aria-hidden="true" /> : null}</button>)}
        </div>
      </div>
    </div>
    <div className={s.qfoot}>{canNext ? <button className={cx(s.qnext, s.press)} type="button" onClick={onNext} disabled={busy} data-quiz-next>다음</button> : null}</div>
  </div></section>;
}

/* ---------- 5문항 화면(MAIN-01 §3): 「성향: 사교」만(양쪽 설명 숨김) · 위에 20칸 성향 바 · 성향 하나를 마치면 짧은 도장 ---------- */
/** 성향 바 칸 상태: 다 답함(연두) · 지금 · 아직. */
export type TraitCell = "done" | "now" | "todo";
export function TraitBar({ cells }: { cells: Readonly<Record<FacetId, TraitCell>> }) {
  const done = FACETS.filter(f => cells[f.id] === "done").length;
  return <div className={s.traits} role="img" aria-label={`성향 20개 중 ${done}개 끝`} data-trait-bar={done}>
    {FACETS.map(f => <i key={f.id} className={cx(cells[f.id] === "done" && s.traitDone, cells[f.id] === "now" && s.traitNow)} data-cell={f.id} data-state={cells[f.id]} />)}
  </div>;
}
/**
 * 한 화면 = 성향 하나의 5문항(문항마다 상황 · 두 행동 · 동그라미 4개 — 둘 다 좋은 답, 끌리는 쪽으로 끌리는 만큼). 위 줄: ‹ 앞 성향 · 성향 바 · 「12 / 60」.
 * 처음 다섯 번째 답을 하면 도장(0.7초) 뒤 다음 성향으로. 끝낸 성향으로 돌아왔으면 「다음」으로 넘어간다. 답은 누를 때마다 저장(부르는 쪽).
 */
export function FacetPage({ facet, qs, seed, answers, done, total, cells, stamp, busy, canBack, canNext, onPick, onBack, onNext }: {
  facet: FacetId; qs: readonly Question[]; seed: string; answers: Readonly<Record<string, Level>>; done: number; total: number; cells: Readonly<Record<FacetId, TraitCell>>;
  /** 도장 중인 성향(이 화면을 방금 끝냄). */ stamp: boolean; busy: boolean; canBack: boolean; canNext: boolean;
  onPick: (q: Question, level: Level) => void; onBack: () => void; onNext: () => void;
}) {
  const name = FACET_BY_ID.get(facet)!.name, rows = useRef<(HTMLDivElement | null)[]>([]);
  const [pressed, setPress] = useState<{ id: string; i: number; k: number } | null>(null), taps = useRef(0);
  function choose(q: Question, i: number, level: Level, at: number) {
    taps.current += 1; setPress({ id: q.id, i, k: taps.current });
    const first = answers[q.id] === undefined;
    onPick(q, level);
    // 다음 빈 문항을 화면 가운데로(움직임 줄이기면 바로).
    if (!first) return;
    const next = qs.findIndex((x, j) => j > at && answers[x.id] === undefined);
    const el = next >= 0 ? rows.current[next] : null;
    if (el) window.setTimeout(() => el.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }), 120);
  }
  return <section className={cx(s.scene, s.scroll, s.facetScene)} data-mirror-screen="quiz" data-facet={facet}><div className={cx(s.wrap, s.facetWrap)}>
    <div className={s.facetHead}>
      <div className={s.qhead}>
        <button className={cx(s.backIcon, !canBack && s.hide)} type="button" onClick={onBack} disabled={!canBack || busy} aria-label="앞 성향" data-quiz-back><BackIcon /></button>
        <TraitBar cells={cells} />
        <span className={s.qcount} data-quiz-count={done}><span key={done} className={s.roll}>{done}</span> / {total}</span>
      </div>
      <p className={s.facetLab} data-facet-label={facet}>성향: <b>{name}</b></p>
    </div>
    {qs.map((q, at) => {
      const [left, right] = optionOrder(seed, q.id), picked = answers[q.id], pick = picked === undefined ? null : pickOf(q, picked);
      const dots: { side: "a" | "b"; strong: boolean }[] = [{ side: left, strong: true }, { side: left, strong: false }, { side: right, strong: false }, { side: right, strong: true }];
      return <div key={q.id} ref={el => { rows.current[at] = el; }} className={cx(s.fq, pick && s.fqDone)} data-question={q.id} data-answered={pick ? "1" : "0"}>
        <p className={s.fqTitle}>{q.self.situation}</p>
        <div className={s.ends}><p>{left === "a" ? q.self.a : q.self.b}</p><p>{right === "a" ? q.self.a : q.self.b}</p></div>
        <div className={cx(s.dots, s.fdots)} role="radiogroup" aria-label={q.self.situation}>
          {dots.map((d, i) => { const on = !!pick && pick.side === d.side && pick.strong === d.strong, level = levelOf(q, d.side, d.strong);
            return <button key={i} type="button" role="radio" disabled={busy} aria-checked={on} aria-label={`${d.side === left ? "왼쪽" : "오른쪽"} 행동에 ${d.strong ? "확실히" : "조금"}`}
              className={cx(s.dot, d.strong ? s.dotBig : s.dotSmall, on && s.dotOn)} data-level={level} onClick={() => choose(q, i, level, at)}>
              <i />{pressed?.id === q.id && pressed.i === i ? <b key={pressed.k} className={s.ring} aria-hidden="true" /> : null}</button>; })}
        </div>
      </div>;
    })}
    <div className={s.qfoot}>{canNext ? <button className={cx(s.qnext, s.press)} type="button" onClick={onNext} disabled={busy} data-quiz-next>다음</button> : null}</div>
    {stamp ? <div className={s.stamp} role="status" data-stamp={facet}><b>{name}</b><small>끝</small></div> : null}
  </div></section>;
}

/* ---------- 단어 3개(4장 · 11.8 — 주인 · 친구 같은 규칙): 제목 + 「2 / 3」, 3개면 나머지는 흐리게, 고른 말을 다시 누르면 빠진다. 3개일 때만 버튼이 켜진다 ----------
 * 글자가 먼저: 칩은 0.2초 안에 나타나고 칩마다 표면색 바탕(#0B0B0D · 알파 .85). 은하는 0.8초 뒤 위 20% 띠에 0.6배 · 밝기 0.35로(scene.ts BAND.words) — 칩 영역은 그 띠 아래에서 시작한다. */
/**
 * glow = 친구 별 색(9.4): 고른 칩이 그 색으로 0.2초 빛난다. onFull = 3개를 다 골랐을 때(별이 한 번 맥동).
 */
export function WordsScreen({ title, seed, initial, button, busy, onSubmit, glow, onFull }: { title: string; seed: string; initial?: readonly number[] | null; button: string; busy: boolean; onSubmit: (words: number[]) => void; glow?: string; onFull?: () => void }) {
  const order = useMemo(() => wordOrder(seed), [seed]), [picked, setPicked] = useState<number[]>(() => [...(initial ?? [])]);
  const [lit, setLit] = useState<number | null>(null);
  const toggle = (w: number) => {
    const on = picked.includes(w), next = on ? picked.filter(x => x !== w) : picked.length >= 3 ? picked : [...picked, w];
    setPicked(next);
    if (!on && next.length > picked.length) { setLit(w); if (next.length === 3) onFull?.(); }
  };
  const full = picked.length >= 3;
  return <section className={cx(s.scene, s.scroll, s.wordsScene)} data-mirror-screen="words"><div className={s.wrap}>
    <div className={s.wordHead}><h1 className={s.qtitle}>{title}</h1><p className={s.wordCount} aria-live="polite" data-word-count>{picked.length} / 3</p></div>
    <div className={s.words} data-word-area style={glow ? { ["--glow" as string]: glow } : undefined}>{order.map(w => { const on = picked.includes(w); return <button key={w} type="button" aria-pressed={on} aria-disabled={full && !on} className={cx(s.chip, s.word, on && s.chipOn, full && !on && s.wordDim, glow && on && lit === w && s.wordGlow)} onClick={() => toggle(w)} onAnimationEnd={() => setLit(null)} data-word={w}>{WORDS[w]}</button>; })}</div>
    <div className={s.space} />
    <button className={cx(s.cta, s.press, s.sticky)} type="button" disabled={!full || busy} onClick={() => onSubmit(picked)} data-words-submit>{button}</button>
  </div></section>;
}

/* ---------- 필수 뒤 나머지(MAIN-01 §3 · §13): 하나씩 — 무엇이 열리는지 한 줄(유머 · 맞춤 = 친구에게도 열림, 나만 아는 나 = 나만 봄) ---------- */
export type MorePart = "extra" | "hidden";
export const MORE_PART: Readonly<Record<MorePart, { name: string; count: number; line: string }>> = {
  extra: { name: "유머 · 맞춤", count: 25, line: "답하면 친구에게도 이 25문항이 열려 결과를 더 볼 수 있어요." },
  hidden: { name: "나만 아는 나", count: 15, line: "친구에게는 열리지 않는, 나만 보는 결과예요." },
};
export const moreTitle = (part: MorePart) => `다음은 ${MORE_PART[part].name} ${MORE_PART[part].count}문항이에요.`;
export function MoreOffer({ part, onYes, onLater }: { part: MorePart; onYes: () => void; onLater: () => void }) {
  return <section className={s.scene} data-mirror-screen="more" data-more={part}><div className={cx(s.wrap, s.intro)}>
    <div className={s.space} />
    <h1 className={s.qtitle}>{moreTitle(part)}</h1>
    <p className={s.sub}>{MORE_PART[part].line}</p>
    <div className={s.actions}>
      <button className={cx(s.cta, s.press)} type="button" onClick={onYes} data-more-yes>진행할게요</button>
      <button className={s.link} type="button" onClick={onLater} data-more-later>나중에</button>
    </div>
  </div></section>;
}

/** 측정 하고 돌아오기(REDESIGN-01 21.14): ?next=로 들어온 사람이 인터뷰를 끝내면(이미 끝냈으면 들어오자마자) — 「돌아가기」(받은 사이트 안 경로로) · 「내 기록 먼저 보기」. */
export function ReturnScreen({ onGo, onStay }: { onGo: () => void; onStay: () => void }) {
  return <section className={s.scene} data-mirror-screen="return"><div className={cx(s.wrap, s.intro)}>
    <div className={s.space} />
    <h1 className={s.qtitle}>인터뷰를 마쳤어요</h1>
    <p className={s.sub}>보던 화면으로 돌아가 이어서 볼 수 있어요</p>
    <div className={s.actions}>
      <button className={cx(s.cta, s.press)} type="button" onClick={onGo} data-return-go>돌아가기</button>
      <button className={s.link} type="button" onClick={onStay} data-return-stay>내 기록 먼저 보기</button>
    </div>
  </div></section>;
}

/** 기록 층의 틀: 왼쪽 위 닫기(‹)(맨 위 내 은하 띠는 11.10에서 뺐다) · 오른쪽 위 단추 하나(action — 기록은 공유, R7 22.7). */
export function Layer({ label, onClose, action, children }: { label: string; onClose: () => void; action?: ReactNode; children?: ReactNode }) {
  return <section className={s.page} aria-label={label} data-mirror-layer={label}>
    <div className={s.pg}>
      <div className={s.pghead}><button className={cx(s.backIcon, s.press)} type="button" onClick={onClose} aria-label="닫기"><BackIcon /></button>{action}</div>
      {children}
    </div>
  </section>;
}

