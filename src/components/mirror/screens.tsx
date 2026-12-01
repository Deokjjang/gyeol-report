"use client";
/**
 * 「남이 본 나」 화면들(v2): 로그인 · 가입 · 첫 빛 · 내 측정(85 · 15) · 내 단어 · 은하 탄생 이름 · 15문항 제안 · 하늘 · 상태(오류 · 빈 상태).
 * 모양은 디자인 토큰(mirror.module.css, REDESIGN-01 5.5)만 쓴다. 한 화면에 큰 버튼은 하나.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { externalBrowserUrl, IN_APP_MENU_HINT, inAppBrowser, type InAppKind } from "../../lib/account/inAppBrowser";
import { WORDS } from "../../data/mirror/names";
import type { Question } from "../../data/mirror/questions";
import { levelOf, MBTI_TYPES, optionOrder, pickOf, wordOrder, type Level, type Mbti } from "../../lib/mirror/measure";
import { handleProblem, HANDLE_MESSAGES, nameProblem, normalizeHandle, normalizeName } from "../../lib/mirror/profileRules";
import { copyText, mirrorApi, setMarketing, type Member, type SessionView } from "./client";
import { MIRROR_TRIAL_ACCOUNTS, onTrialHost } from "../../lib/mirror/trial";
import { Footer } from "./Footer";
import s from "./mirror.module.css";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
export function Wordmark({ size, sweep = false }: { size: "sm" | "lg"; sweep?: boolean }) {
  return <div className={cx(s.wordmark, s[size])} aria-label="결리포트 GYEOL REPORT" data-token-skip="logo"><b className={sweep ? s.sweep : undefined}>결리포트</b><span className={sweep ? s.sweep : undefined}>GYEOL REPORT</span></div>;
}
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
/**
 * next: 로그인 뒤 돌아올 곳(이 서비스 시작 주소 또는 /me). 큰 버튼은 카카오 하나, Google은 보조 버튼(인앱이면 「브라우저로 열기」 줄).
 * 인앱 분기는 버튼 내용만 바꾸고 크기 · 여백은 같은 부품(5.7). 맨 아래 푸터 full(5.8).
 */
export function LoginScreen({ next = "/", extra }: { next?: "/" | "/start" | "/me"; extra?: ReactNode }) {
  // 이 화면은 브라우저에서만 그려진다(MirrorEntry ssr:false) — 첫 그림에서 바로 판별한다.
  const [inApp] = useState<{ kind: InAppKind; ua: string } | null>(() => { const ua = navigator.userAgent, kind = inAppBrowser(ua); return kind ? { kind, ua } : null; });
  const [again] = useState(takeRelogin);
  // 시험 서버(터널 주소): 카카오 · Google 로그인은 등록된 주소가 아니라 쓰지 않는다 — 버튼을 흐리게 두고 시험 계정으로 안내한다(SPEC D8).
  const [trial] = useState(() => onTrialHost(location.hostname));
  const [busy, setBusy] = useState(false), [message, setMessage] = useState("");
  const [handoff, setHandoff] = useState<string | null>(null), [help, setHelp] = useState(false);
  useEffect(() => {
    // 바로 넘길 수 없는 앱(아이폰 인스타 등): 메뉴의 「외부 브라우저로 열기」가 이 주소를 그대로 열므로, 일회용 토큰을 주소에 실어 둔다.
    if (inApp && !externalBrowserUrl(inApp.kind, inApp.ua, location.href)) void mint().then(p => { if (p) { const u = new URL(location.href); u.searchParams.set("h", p.token); history.replaceState(null, "", u); } });
  }, [inApp]);
  async function mint(): Promise<{ url: string; token: string } | null> {
    const r = await mirrorApi<{ path: string }>("handoff", { method: "POST", body: { next: location.pathname } });
    if (!r.ok) return null;
    const url = new URL(r.data.path, location.origin).toString(); setHandoff(url);
    return { url, token: new URL(url).searchParams.get("t") ?? "" };
  }
  async function start(provider: "kakao" | "google") {
    if (busy) return; setBusy(true); setMessage("");
    try {
      const r = await fetch("/auth/start", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ provider, next }) });
      const data = await r.json().catch(() => ({}));
      if (r.ok && typeof data.url === "string") { location.assign(data.url); return; }
      setMessage(data.error ?? "로그인을 시작하지 못했어요. 다시 시도해 주세요.");
    } catch { setMessage("로그인을 시작하지 못했어요. 다시 시도해 주세요."); }
    setBusy(false);
  }
  async function openBrowser() {
    if (!inApp) return;
    const m = handoff ? { url: handoff } : await mint();
    const target = m ? m.url : location.href, ext = externalBrowserUrl(inApp.kind, inApp.ua, target);
    if (ext) { location.href = ext; return; }
    setHelp(true);
  }
  const trialMain = MIRROR_TRIAL_ACCOUNTS.find(a => a.as === "new");
  const kakaoIcon = <svg viewBox="0 0 24 24" aria-hidden="true" width="20" height="20" fill="currentColor"><path d="M12 3C6.5 3 2 6.5 2 10.8c0 2.7 1.8 5 4.5 6.5L5.4 21l4.4-2.5c.7.1 1.4.2 2.2.2 5.5 0 10-3.5 10-7.9S17.5 3 12 3Z" /></svg>;
  return <section className={cx(s.scene, s.loginScene)} data-mirror-screen="login"><div className={s.wrap}>
    <div className={s.loginMain}>
      <div className={s.logoIn}><Wordmark size="lg" sweep /></div>
      <p className={s.tagline}>나의 모든 결</p>
      <div className={s.auth}>
        {again ? <div className={s.authNote} role="status" data-handoff-relogin><p><b>로그인해서 이어 하기</b></p><p>이 브라우저로는 바로 이어지지 않았어요. 같은 계정으로 로그인하면 그대로 이어져요.</p></div> : null}
        {trial && trialMain ? <>
          <div className={s.authNote} data-trial-login><p><b>시험 서버예요</b></p><p>카카오 · Google 로그인은 여기서 쓰지 않아요.</p>
            <p className={s.trialMore}>{MIRROR_TRIAL_ACCOUNTS.filter(a => a.as !== "new").map((a, i) => <span key={a.as}>{i ? " · " : ""}<a href={`/dev/v5-login?as=${a.as}&next=${encodeURIComponent(a.next ?? next)}`} data-trial-as={a.as}>{a.label}</a></span>)}</p>
          </div>
          <a className={cx(s.cta, s.press)} href={`/dev/v5-login?as=${trialMain.as}&next=${encodeURIComponent(trialMain.next ?? next)}`} data-trial-as={trialMain.as}>{trialMain.label}</a>
          <button className={cx(s.btn2, s.press)} type="button" disabled aria-disabled data-login="kakao">{kakaoIcon}카카오로 시작하기</button>
        </> : <button className={cx(s.kakao, s.press)} type="button" disabled={busy} onClick={() => start("kakao")} data-login="kakao" data-token-skip="brand">{kakaoIcon}카카오로 시작하기</button>}
        {inApp && !trial ? <div className={s.authNote} data-in-app={inApp.kind}>
          <p>Google은 기본 브라우저에서 열려요</p>
          <button className={cx(s.btn2, s.press)} type="button" onClick={openBrowser} data-open-browser>브라우저로 열기</button>
          {help ? <><p>{IN_APP_MENU_HINT[inApp.kind]}</p><button className={s.link} type="button" onClick={async () => setMessage(await copyText(handoff ?? location.href) ? "복사했어요" : "주소를 복사하지 못했어요")}>링크 복사</button></> : null}
        </div> : <button className={cx(s.btn2, s.google, s.press)} type="button" disabled={busy || trial} aria-disabled={trial || undefined} onClick={() => start("google")} data-login="google"><GoogleMark />Google로 시작하기</button>}
        {message ? <p className={s.error} role="status">{message}</p> : null}
        {extra}
        {process.env.NODE_ENV === "development" ? <p className={s.fine}><a href={`/dev/v5-login?next=${encodeURIComponent(next)}`} data-dev-login>로컬 검수 계정으로 들어가기</a></p> : null}
      </div>
    </div>
    <Footer kind="full" />
  </div></section>;
}

/* ---------- 가입 「어떻게 불러 드릴까요?」(5.2): 이름 · 아이디 · MBTI · 동의 묶음 한 화면 ---------- */
/** 전화번호는 받지 않는다. 이메일은 로그인에서 받은 값을 쓰고 묻지 않는다 — 혜택 알림을 켰는데 확인된 이메일이 없을 때만 그 줄 아래 한 칸. */
export function ProfileScreen({ session, onSaved }: { session: Member; onSaved: (next: SessionView) => void }) {
  const [name, setName] = useState(session.prefillName ?? ""), [handle, setHandle] = useState(""), [mbti, setMbti] = useState<Mbti | "unknown" | null>(null);
  const needsConsent = session.account === "needs_consent";
  const [c, setC] = useState({ age14: false, terms: !needsConsent, privacy: !needsConsent, marketing: false });
  const [email, setEmail] = useState(""), [needEmail, setNeedEmail] = useState(false);
  const [check, setCheck] = useState<{ handle: string; available: boolean; message?: string } | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const requestId = useRef(""), saved = useRef<SessionView | null>(null);
  const h = normalizeHandle(handle), localProblem = h ? handleProblem(h) : null;
  useEffect(() => {
    if (!h || localProblem) return;
    const timer = window.setTimeout(async () => {
      const r = await mirrorApi<{ handle: string; available: boolean; message?: string }>("handle", { query: `?value=${encodeURIComponent(h)}` });
      if (r.ok) setCheck(r.data);
    }, 280);
    return () => clearTimeout(timer);
  }, [h, localProblem]);
  const nameErr = name ? nameProblem(normalizeName(name)) : null;
  const handleOk = !!h && !localProblem && check?.handle === h && check.available;
  const required = c.age14 && c.terms && c.privacy;
  // 혜택 알림을 켰는데 로그인에서 받은 이메일이 없으면(카카오가 이메일을 안 준 경우) 그 줄 아래 한 칸.
  const showEmail = c.marketing && (needEmail || !session.who.email);
  const ready = !nameErr && !!name && handleOk && required && (!showEmail || !!email.trim()) && !busy;
  const all = required && c.marketing;
  async function submit() {
    if (!ready) return; setBusy(true); setError("");
    if (!saved.current) {
      if (!requestId.current) requestId.current = crypto.randomUUID();
      const r = await mirrorApi<SessionView & { ok: true }>("profile", { method: "POST", body: { name: normalizeName(name), handle: h, mbti: mbti && mbti !== "unknown" ? mbti : null, age14: c.age14,
        ...(needsConsent ? { consent: { requestId: requestId.current, terms: true, privacy: true, versions: session.policy } } : {}) } });
      if (!r.ok) {
        setBusy(false); setError(r.data.error ?? "저장하지 못했어요. 다시 시도해 주세요.");
        if (r.data.code === "HANDLE_TAKEN") setCheck({ handle: h, available: false, message: HANDLE_MESSAGES.taken });
        return;
      }
      saved.current = r.data;
    }
    if (c.marketing) {
      const m = await setMarketing(true, { name: normalizeName(name), email: showEmail ? email : undefined });
      if (!m.ok) { setBusy(false); if (m.needEmail) setNeedEmail(true); setError(m.error); return; }
    }
    setBusy(false); onSaved(saved.current);
  }
  const handleBad = !h ? null : localProblem ? HANDLE_MESSAGES[localProblem] : check?.handle === h && !check.available ? check.message ?? HANDLE_MESSAGES.taken : null;
  const toggle = (k: keyof typeof c) => (e: React.ChangeEvent<HTMLInputElement>) => { const on = e.target.checked; setC(x => ({ ...x, [k]: on })); };
  return <section className={cx(s.scene, s.scroll)} data-mirror-screen="profile"><div className={s.wrap}>
    <h1 className={s.title} style={{ paddingTop: 16 }}>어떻게 불러 드릴까요?</h1>
    <form className={s.form} onSubmit={e => { e.preventDefault(); void submit(); }}>
      <label className={s.field}><span>이름</span>
        <input className={s.input} value={name} onChange={e => setName(e.target.value)} maxLength={10} autoComplete="nickname" name="name" />
        <small className={nameErr ? s.bad : undefined}>{nameErr ?? "이름이나 닉네임 — 친구들에게 보여요"}</small></label>
      <label className={s.field}><span>아이디</span>
        <div className={s.handleBox}><b>gyeolreport.com/@</b><input className={s.input} value={handle} onChange={e => setHandle(e.target.value.replace(/\s/g, ""))} maxLength={21} autoCapitalize="none" autoCorrect="off" spellCheck={false} inputMode="email" name="handle" aria-label="아이디" />
          {handleOk ? <i className={s.ok} aria-label="쓸 수 있어요" data-handle-ok>✓</i> : null}</div>
        {handleBad ? <small className={s.bad} data-handle-bad>{handleBad}</small> : handleOk ? <small data-handle-free>쓸 수 있어요</small> : null}</label>
      <div className={s.field}><span>MBTI</span>
        <div className={s.chips} role="radiogroup" aria-label="MBTI">
          {[...MBTI_TYPES, "unknown" as const].map(t => <button key={t} type="button" role="radio" aria-checked={mbti === t} className={cx(s.chip, mbti === t && s.chipOn)} onClick={() => setMbti(m => m === t ? null : t)} data-mbti={t}>{t === "unknown" ? "모름" : t}</button>)}
        </div></div>
      <div className={s.consent} role="group" aria-label="동의" data-consent>
        <label className={cx(s.check, s.checkAll)}><input type="checkbox" checked={all} onChange={e => { const on = e.target.checked; setC({ age14: on, terms: on || !needsConsent, privacy: on || !needsConsent, marketing: on }); }} name="all" />전체 동의</label>
        <label className={s.check}><input type="checkbox" checked={c.age14} onChange={toggle("age14")} name="age14" />(필수) 만 14세 이상이에요</label>
        {needsConsent ? <>
          <label className={s.check}><input type="checkbox" checked={c.terms} onChange={toggle("terms")} name="terms" /><span>(필수) 이용약관 동의</span><a href="/terms" target="_blank" rel="noreferrer">보기</a></label>
          <label className={s.check}><input type="checkbox" checked={c.privacy} onChange={toggle("privacy")} name="privacy" /><span>(필수) 개인정보 수집·이용 동의</span><a href="/privacy" target="_blank" rel="noreferrer">보기</a></label>
        </> : null}
        <label className={s.check}><input type="checkbox" checked={c.marketing} onChange={toggle("marketing")} name="marketing" /><span>(선택) 혜택 알림 받기<small>이벤트·할인 소식을 이메일로 보내 드려요</small></span></label>
        {showEmail ? <div className={cx(s.field, s.checkSub)}><input className={s.input} type="email" inputMode="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={email} maxLength={254} placeholder="이메일" aria-label="혜택 알림 받을 이메일" onChange={e => setEmail(e.target.value)} name="email" /></div> : null}
      </div>
      {error ? <p className={s.error} role="alert">{error}</p> : null}
      <button className={cx(s.cta, s.press)} type="submit" disabled={!ready}>다음</button>
    </form>
  </div></section>;
}

/* ---------- 첫 빛 ---------- */
/** 어둠 속에 아이디가 주소로 새겨지고 가운데 빛 하나가 켜진다(1.5초). 하늘(Sky)이 빛을 켜고, 여기는 주소 글자만. */
export function FirstLight({ handle, onDone }: { handle: string; onDone: () => void }) {
  useEffect(() => { const t = window.setTimeout(onDone, 2100); return () => clearTimeout(t); }, [onDone]);
  return <section className={s.scene} data-mirror-screen="light" onClick={onDone}><div className={cx(s.wrap, s.center)}>
    <p className={s.engrave} aria-live="polite">{[..."gyeolreport.com/@" + handle].map((ch, i) => <span key={i} style={{ animationDelay: `${i * 34}ms` }}>{ch}</span>)}</p>
  </div></section>;
}

/* ---------- 내 측정 시작 ---------- */
/** kind "fix": 문항 버전이 바뀌어 지금 버전 답이 없는 질문만 다시(감사 F3). */
export function IntroScreen({ kind, answered, onStart, count = 0 }: { kind: "main" | "hidden" | "fix"; answered: number; onStart: () => void; count?: number }) {
  return <section className={s.scene} data-mirror-screen={kind === "fix" ? "fix" : "intro"}><div className={cx(s.wrap, s.intro)}>
    <div className={s.space} />
    <h1 className={s.qtitle}>{kind === "main" ? "나에 대한 질문 85개 · 약 11분" : kind === "fix" ? `바뀐 질문 ${count}개` : "나만 아는 나 · 15문항 · 약 2분"}</h1>
    <p className={s.sub}>둘 다 좋은 답이에요. 끌리는 쪽으로, 끌리는 만큼 누르세요.</p>
    <button className={cx(s.cta, s.press)} type="button" onClick={onStart} data-start>{answered > 0 ? "이어서 하기" : "시작"}</button>
  </div></section>;
}

/* ---------- 질문(4단계 점, 5.1) ---------- */
/**
 * 위 줄: ‹ 뒤로 · 진행 막대 · 「10 / 85」(오른쪽, 13px, 숫자 고정폭). 상황 하나 · 둘 다 괜찮은 행동 두 개는 동그라미 줄 바로 위 왼쪽 · 오른쪽에 나란히(같은 크기, 같은 세로 위치).
 * 동그라미 4개(큰 · 작은 · 작은 · 큰): 왼쪽 행동 확실히 · 조금 · 오른쪽 행동 조금 · 확실히. 가운데 없음. 면 이름은 보이지 않고 두 행동의 좌우는 문항마다 섞는다.
 */
export const MILESTONES: Readonly<Record<number, string>> = { 17: "좋아요, 계속", 51: "절반 넘었어요", 68: "거의 다 왔어요" };
export function QuizScreen({ q, seed, done, total, at, picked, milestone, busy, onPick, onBack, canBack, sentence, head }: {
  q: Question; seed: string; done: number; total: number; /** 지금 문항 번호(1부터) — 「10 / 85」. */ at: number; picked: Level | undefined; milestone: string | null; busy: boolean; canBack: boolean;
  onPick: (level: Level, el: HTMLElement) => void; onBack: () => void; sentence?: { situation: string; a: string; b: string };
  /** 친구 화면: 문항 위 한 줄(「민지에 대한 질문」). */ head?: string;
}) {
  const [left, right] = optionOrder(seed, q.id), text = sentence ?? q.self;
  const pick = picked === undefined ? null : pickOf(q, picked);
  const dots: { side: "a" | "b"; strong: boolean }[] = [{ side: left, strong: true }, { side: left, strong: false }, { side: right, strong: false }, { side: right, strong: true }];
  return <section className={s.scene} data-mirror-screen="quiz"><div className={cx(s.wrap, s.quizWrap)}>
    <div className={s.qhead}>
      <button className={cx(s.backIcon, !canBack && s.hide)} type="button" onClick={onBack} disabled={!canBack || busy} aria-label="뒤로" data-quiz-back><BackIcon /></button>
      <div className={s.qline} aria-hidden="true"><i style={{ transform: `scaleX(${done / total})` }} /></div>
      <span className={s.qcount} data-quiz-count>{at} / {total}</span>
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
            aria-label={`${d.side === left ? "왼쪽" : "오른쪽"} 행동에 ${d.strong ? "확실히" : "조금"}`} className={cx(s.dot, d.strong ? s.dotBig : s.dotSmall, pick && pick.side === d.side && pick.strong === d.strong && s.dotOn)}
            data-level={levelOf(q, d.side, d.strong)} onClick={e => onPick(levelOf(q, d.side, d.strong), e.currentTarget)}><i /></button>)}
        </div>
      </div>
    </div>
    <div className={s.qfoot} />
  </div></section>;
}

/* ---------- 단어 3개(4장): 제목 + 「2 / 3」, 3개면 나머지는 흐리게, 고른 말을 다시 누르면 빠진다. 3개일 때만 버튼이 켜진다 ---------- */
export function WordsScreen({ title, seed, initial, button, busy, onSubmit }: { title: string; seed: string; initial?: readonly number[] | null; button: string; busy: boolean; onSubmit: (words: number[]) => void }) {
  const order = useMemo(() => wordOrder(seed), [seed]), [picked, setPicked] = useState<number[]>(() => [...(initial ?? [])]);
  const toggle = (w: number) => setPicked(p => p.includes(w) ? p.filter(x => x !== w) : p.length >= 3 ? p : [...p, w]);
  const full = picked.length >= 3;
  return <section className={cx(s.scene, s.scroll)} data-mirror-screen="words"><div className={s.wrap}>
    <div className={s.wordHead}><h1 className={s.qtitle}>{title}</h1><p className={s.wordCount} aria-live="polite" data-word-count>{picked.length} / 3</p></div>
    <div className={s.words}>{order.map(w => { const on = picked.includes(w); return <button key={w} type="button" aria-pressed={on} aria-disabled={full && !on} className={cx(s.chip, s.word, on && s.chipOn, full && !on && s.wordDim)} onClick={() => toggle(w)} data-word={w}>{WORDS[w]}</button>; })}</div>
    <div className={s.space} />
    <button className={cx(s.cta, s.press, s.sticky)} type="button" disabled={!full || busy} onClick={() => onSubmit(picked)} data-words-submit>{button}</button>
  </div></section>;
}

/* ---------- 은하 탄생 이름 ---------- */
/** 「내가 본 나」 이름이 한 글자씩. 두 번째부터는 짧게, 누르면 건너뛴다. */
export function BirthName({ name, short, onDone }: { name: string; short: boolean; onDone: () => void }) {
  const step = short ? 25 : 70;
  useEffect(() => { const t = window.setTimeout(onDone, (short ? 900 : 1800) + [...name].length * step); return () => clearTimeout(t); }, [name, short, step, onDone]);
  return <section className={s.scene} data-mirror-screen="birth-name" onClick={onDone}><div className={cx(s.wrap, s.birth)}>
    <div className={s.space} />
    <p className={s.lab}>내가 본 나</p>
    <h1 className={s.gname} data-self-name>{[...name].map((ch, i) => <span key={i} style={{ animationDelay: `${i * step}ms` }}>{ch}</span>)}</h1>
  </div></section>;
}

/* ---------- 15문항 제안(한 번) ---------- */
export function HiddenOffer({ onYes, onLater }: { onYes: () => void; onLater: () => void }) {
  return <section className={s.scene} data-mirror-screen="offer"><div className={cx(s.wrap, s.intro)}>
    <div className={s.space} />
    <h1 className={s.qtitle}>나만 아는 나 · 15문항 · 약 2분</h1>
    <p className={s.sub}>남은 볼 수 없는 세 가지를 재요</p>
    <div className={s.actions}>
      <button className={cx(s.cta, s.press)} type="button" onClick={onYes} data-offer-yes>이어서 하기</button>
      <button className={s.link} type="button" onClick={onLater} data-offer-later>나중에</button>
    </div>
  </div></section>;
}

/* ---------- 하늘(메인, 5.4) ---------- */
/** 왼쪽 위 작은 로고, 오른쪽 위 계정 동그라미, 내 은하 아래 이름 한 줄 ›, 맨 아래 「물어보기」. 안내 한 줄(guide)은 친구 답 17개 전 · 답 받기를 껐을 때만 온다. */
export function SkyScreen({ initial, name, guide, covered, quiet, onAccount, onRecord, onAsk }: {
  initial: string; name: string; guide: string | null; covered?: boolean; /** 친구 은하 카드가 떠 있을 때: 이름 · 안내 줄을 감춘다(카드가 그 자리로 올라온다). */ quiet?: boolean; onAccount: () => void; onRecord: () => void; onAsk: () => void;
}) {
  return <section className={s.scene} data-mirror-screen="sky" inert={covered} style={covered ? { visibility: "hidden" } : undefined}><div className={s.wrap}>
    <div className={s.hbar}><Wordmark size="sm" /><button className={s.icon} type="button" aria-label="계정" onClick={onAccount} data-account>{initial}</button></div>
    <div className={s.skyMid} style={quiet ? { visibility: "hidden" } : undefined}><button className={s.myName} type="button" onClick={onRecord} data-my-name data-sky-avoid>{name} ›</button></div>
    {guide ? <p className={s.guide} data-guide data-sky-avoid style={quiet ? { visibility: "hidden" } : undefined}>{guide}</p> : null}
    <button className={cx(s.cta, s.press)} type="button" onClick={onAsk} data-ask data-sky-avoid>물어보기</button>
  </div></section>;
}

/** 기록 층의 틀: 왼쪽 위 닫기(‹)만. strip = 맨 위 내 은하 띠(8.3, 높이 160) — 이 칸만 투명해서 뒤 하늘(카메라가 다가간 내 은하)이 보인다. */
export function Layer({ label, onClose, strip, children }: { label: string; onClose: () => void; strip?: boolean; children?: ReactNode }) {
  return <section className={cx(s.page, strip && s.pageStrip)} aria-label={label} data-mirror-layer={label}>
    {strip ? <div className={s.strip} aria-hidden="true" data-galaxy-strip /> : null}
    <div className={cx(s.pg, strip && s.pgStrip)}>
      <div className={s.pghead}><button className={cx(s.backIcon, s.press)} type="button" onClick={onClose} aria-label="닫기"><BackIcon /></button></div>
      {children}
    </div>
  </section>;
}
