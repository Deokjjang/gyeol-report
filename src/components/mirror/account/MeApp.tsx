"use client";
/**
 * 새 내 계정 /me — 설정(REDESIGN-01 5.3): 줄 목록 하나, 흰 카드 없음.
 *  1 프로필(이름 · @아이디 · MBTI → 편집) · 2 답 받기(스위치) · 3 혜택 알림(스위치 — 켜면 저장된 이메일로, 없으면 한 칸) ·
 *  4 다시 하기 · 나만 아는 나 15문항(안 했을 때만) · 5 서재(조건 그대로) · 6 로그인 계정 · 로그아웃 · 탈퇴 · 7 푸터(links).
 *  안쪽 화면은 주소 끝(#edit · #library)으로 나눠 뒤로 가기가 된다.
 * 가입 정보(이름 · 이메일 · 휴대폰) 칸은 설정에서 뺐다. 결제 · 이용권 사용은 가입 정보가 있어야 하고(PROFILE_REQUIRED), 결제 화면은 그때 「가입 정보 입력하기 → /account」로
 *  보낸다 — /account는 관문이 열리면 /me#library로 온다. 그래서 서재 화면에서만, 가입 정보가 아직 없을 때 기존 부품(ProfileForm, 어두운 모양)을 보인다(결제 코드는 그대로).
 * 서재(#library)는 기존 서재 그대로(LibraryHome · /auth/library-home — 책 주소 · 권한 · 스냅샷 변경 0, v5 Book 부품이라 모양도 그대로).
 * 기존 /account가 하던 일(동의 · 가입 이용권 팝업 · 카카오 채널 안내 · 탈퇴 · 로그아웃 · 이용권)은 같은 부품을 그대로 쓴다.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ACCOUNT_POLICY_VERSIONS } from "../../../lib/account/policy";
import { HIDDEN_QUESTIONS } from "../../../data/mirror/questions";
import { MBTI_TYPES, type Mbti } from "../../../lib/mirror/measure";
import { handleProblem, HANDLE_MESSAGES, nameProblem, normalizeHandle, normalizeName } from "../../../lib/mirror/profileRules";
import { announceAccountChange, useAccountSession } from "../../account/AccountSession";
import { LOGIN_CHANNEL_NOTE, pendingCheckoutPath, pendingGiftPath } from "../../account/AccountScreen";
import { LibraryHome, startLibraryHome } from "../../account/LibraryHome";
import { KakaoChannelPrompt } from "../../account/KakaoChannelPrompt";
import { ProfileForm, WithdrawPanel, type ProfileSaved } from "../../ops/AccountOps";
import { EventPopup } from "../../event/EventPopup";
import { rememberPopup } from "../../../lib/ops/comp/popupSelect";
import { Footer } from "../Footer";
import { displayLink, marketingState, mirrorApi, setMarketing, useHideSiteFooter, type MarketingState, type SessionView } from "../client";
import { BackIcon, LoginScreen } from "../screens";
import s from "../mirror.module.css";
import m from "./me.module.css";

type View = "main" | "library" | "edit";
type Member = Extract<SessionView, { account: "needs_consent" | "member" }>;
const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
const mdLabel = (iso: string) => { const d = new Date(iso); return `${d.getMonth() + 1}월 ${d.getDate()}일`; };
/** 예전 주소(#reports)는 서재로, #settings는 첫 화면으로(설정 항목이 첫 화면에 있다). */
const viewOf = (hash: string): View => { const h = hash.replace(/^#/, ""); return h === "library" || h === "reports" ? "library" : h === "edit" ? "edit" : "main"; };
const PROVIDER = { kakao: "카카오", google: "Google" } as const;

export default function MeApp({ appPath, ticketShop }: { appPath: "/" | "/start"; ticketShop: boolean }) {
  useHideSiteFooter();
  // 서재 묶음 조회는 로그인 확인과 동시에 출발시킨다(기존 /account와 같다 — 회원이 아니면 401로 끝나고 버린다).
  useEffect(() => { void startLibraryHome(); }, []);
  const { session: acct, loaded, error, refresh, verifying } = useAccountSession(false);
  const [mirror, setMirror] = useState<Member | null>(null), [view, setView] = useState<View>("main"), [toast, setToast] = useState<string | null>(null);
  const [welcome, setWelcome] = useState<{ gift: NonNullable<ProfileSaved["signupGift"]>; to: string | null; pick: string } | null>(null);
  const [hasBooks, setHasBooks] = useState(false);
  useEffect(() => { let live = true; void startLibraryHome().then(x => { if (live) setHasBooks((x.data?.books?.length ?? 0) > 0); }); return () => { live = false; }; }, []);
  const timer = useRef(0);
  const say = useCallback((t: string) => { setToast(t); clearTimeout(timer.current); timer.current = window.setTimeout(() => setToast(null), 2600); }, []);
  const loadMirror = useCallback(() => mirrorApi<SessionView>("session").then(r => { if (r.ok && r.data.account !== "guest") setMirror(r.data as Member); }), []);
  useEffect(() => { if (loaded && acct.status === "member") void loadMirror(); }, [loaded, acct.status, loadMirror]);
  useEffect(() => {
    document.documentElement.style.overflow = "hidden";
    const on = () => setView(viewOf(location.hash));
    on(); window.addEventListener("popstate", on);
    return () => { document.documentElement.style.overflow = ""; window.removeEventListener("popstate", on); };
  }, []);
  const go = (v: View) => { setView(v); history.pushState(null, "", v === "main" ? "/me" : `/me#${v}`); document.querySelector(`.${s.page}`)?.scrollTo(0, 0); };
  const back = () => (history.length > 1 && view !== "main" ? history.back() : go("main"));

  // 가입 정보 저장 뒤(기존 /account와 같은 순서): 돌아갈 곳(서버 next · 선물 · 결제하려던 상품) → 가입 이용권 팝업 → 새로고침.
  const saved = (next?: string, joined?: ProfileSaved) => {
    const to = next ?? pendingGiftPath() ?? pendingCheckoutPath();
    if (joined?.signupGift) { setWelcome({ gift: joined.signupGift, to: to ?? null, pick: pendingCheckoutPath() ?? "/products" }); return; }
    if (to) { window.location.assign(to); return; }
    announceAccountChange(); void refresh();
  };
  const leaveWelcome = (target: string | null) => {
    try { rememberPopup("signup", "close", Date.now(), window.localStorage, window.sessionStorage); } catch { /* 기억 못 해도 */ }
    setWelcome(null);
    if (target) { window.location.assign(target); return; }
    announceAccountChange(); void refresh();
  };

  let body: ReactNode;
  if (!loaded) body = <Page title="설정" onBack={null}><p className={s.loading} role="status" data-me-loading>불러오는 중</p></Page>;
  // 로그인 전: 기존 /account처럼 카카오 채널 안내 한 줄 · 「로그인 없이 둘러보기」(상품 목록).
  else if (acct.status === "guest") return <div className={s.root} data-me="guest"><LoginScreen next="/me" extra={<>
    <p className={s.fine} data-login-channel-note>{LOGIN_CHANNEL_NOTE}</p>
    {error ? <p className={s.error} role="alert">로그인 상태를 확인하지 못했어요. 다시 시도해 주세요.</p> : null}
    <p className={s.fine}><a href="/products" data-me-browse>로그인 없이 둘러보기 →</a></p>
  </>} /></div>;
  else if (acct.status === "needs_consent") body = <Consent compWaiting={acct.compWaiting === true} name={acct.displayName ?? ""} onDone={() => { announceAccountChange(); void refresh(); }} />;
  else if (view === "library") body = <Library ticketShop={ticketShop} contactRequired={acct.profile === "required"} onSaved={saved} onBack={back} />;
  else if (view === "edit" && mirror?.profile) body = <Edit mirror={mirror} onBack={back} onSaved={v => { setMirror(v); say("저장했어요"); back(); }} />;
  else {
    const p = mirror?.profile, name = p?.name ?? mirror?.who.name ?? acct.displayName ?? "";
    const login = mirror ? `${PROVIDER[mirror.provider]}${mirror.who.email ? ` · ${mirror.who.email}` : ""}` : "";
    body = <Page title="설정" onBack={null} home={p && mirror?.self.everCompleted ? appPath : "/products"} homeLabel={p && mirror?.self.everCompleted ? "하늘" : "결리포트"}>
      <div className={s.list} data-me-list>
        {p ? <button type="button" className={s.row} onClick={() => go("edit")} data-me-profile="mirror" data-me-edit>
          <span className={m.who}><span className={s.avatar} aria-hidden="true">{[...name][0] ?? "나"}</span><span><b>{name}</b><span className={s.rowSub}>@{p.handle} · {p.mbti ?? "MBTI 모름"}</span></span></span>
          <small>편집 ›</small>
        </button> : <div className={cx(s.row, s.rowStatic)} data-me-profile="account">
          <span className={m.who}><span className={s.avatar} aria-hidden="true">{[...name][0] ?? "나"}</span><span><b>{name || "회원"}</b></span></span>
        </div>}
        {mirror && !p ? <a className={s.row} href={appPath} data-me-make-star><span>내 결 측정하기</span><small>85문항 · 약 11분 ›</small></a> : null}
        {p && mirror ? <MirrorRows mirror={mirror} appPath={appPath} onView={setMirror} say={say} /> : null}
        {p ? <Marketing name={p.name} say={say} /> : null}
        {hasBooks || ticketShop ? <button type="button" className={s.row} onClick={() => go("library")} data-me-row="library"><span>서재</span><small>구매한 리포트 ›</small></button> : null}
        <Leave login={login} hasMirror={!!p} say={say} />
      </div>
      <Footer kind="links" />
    </Page>;
  }

  return <div className={cx(s.root, m.root)} data-me={view}>
    {body}
    {welcome ? <EventPopup id="signup" state={{ member: true, comp: null, event: welcome.gift.event, signup: { active: true, mine: { status: "available", expiresAt: welcome.gift.expiresAt } } }}
      onDone={() => leaveWelcome(welcome.to)} onPick={() => leaveWelcome(welcome.pick)} /> : null}
    {acct.status === "member" ? <KakaoChannelPrompt session={acct} enabled={loaded && !verifying && !error} /> : null}
    <div className={`${s.toast} ${toast ? s.toastOn : ""}`} role="status" aria-live="polite">{toast}</div>
  </div>;
}

/** 화면 틀: 위 왼쪽 뒤로(안쪽 화면) 또는 「‹ 하늘 · 결리포트」(첫 화면), 제목. */
function Page({ title, onBack, home, homeLabel, children }: { title: string; onBack: (() => void) | null; home?: string; homeLabel?: string; children: ReactNode }) {
  return <section className={s.page} aria-label={title} data-me-page={title}><div className={s.pg}>
    <div className={s.pghead}>
      {onBack ? <button className={cx(s.back, s.press)} type="button" onClick={onBack}><BackIcon />뒤로</button> : home ? <a className={cx(s.back, s.press)} href={home}><BackIcon />{homeLabel}</a> : null}
      <h2>{title}</h2>
    </div>
    {children}
  </div></section>;
}

/** 스위치 줄(답 받기 · 혜택 알림): 줄 전체가 스위치. */
function SwitchRow({ label, sub, on, busy, onChange, data }: { label: string; sub?: string; on: boolean; busy: boolean; onChange: (on: boolean) => void; data: Record<string, string> }) {
  return <label className={s.row} {...data}>
    <span>{label}{sub ? <span className={s.rowSub}>{sub}</span> : null}</span>
    <span className={s.switch}><input type="checkbox" role="switch" checked={on} disabled={busy} onChange={e => onChange(e.target.checked)} /><i aria-hidden="true" /></span>
  </label>;
}

/* ---------- 답 받기 · 다시 하기 · 나만 아는 나(「남이 본 나」 프로필이 있을 때) ---------- */
/** 다시 하기 확인(덕짱 4 답 4). 지난 시도 · 호 · 친구 답은 지우지 않는다(SPEC 「다시 하기」). */
const RETAKE_CONFIRM = "85개를 처음부터 다시 답해요. 지난 결과와 친구들 답은 그대로 남아요.";
function MirrorRows({ mirror, appPath, onView, say }: { mirror: Member; appPath: string; onView: (v: Member) => void; say: (t: string) => void }) {
  const p = mirror.profile!, self = mirror.self, [busy, setBusy] = useState(false), [retake, setRetake] = useState(false);
  const hiddenDone = HIDDEN_QUESTIONS.every(q => self.answers[q.id] !== undefined);
  async function receiving(on: boolean) {
    setBusy(true);
    const r = await mirrorApi<SessionView>("receiving", { method: "POST", body: { on } });
    setBusy(false);
    if (r.ok && r.data.account !== "guest") onView(r.data as Member); else say(r.ok ? "저장하지 못했어요." : r.data.error ?? "저장하지 못했어요. 다시 시도해 주세요.");
  }
  async function startRetake() {
    setBusy(true);
    const r = await mirrorApi<SessionView>("retake", { method: "POST", body: {} });
    if (r.ok) { location.assign(appPath); return; }
    setBusy(false); say(r.data.error ?? "시작하지 못했어요. 다시 시도해 주세요.");
  }
  return <>
    <SwitchRow label="답 받기" sub={p.receiving ? "친구가 내 링크로 답할 수 있어요" : "지금은 답을 받지 않아요"} on={p.receiving} busy={busy} onChange={v => void receiving(v)} data={{ "data-me-receiving": p.receiving ? "on" : "off" }} />
    {self.everCompleted ? <>
      {/* 다시 하기는 85문항을 새로 답하는 동안 하늘이 닫혀 한 번 더 묻는다. 진행 중이면 이어서. */}
      {!self.mainCompletedAt ? <a className={s.row} href={appPath} data-me-row="retake"><span>다시 하기</span><small>이어서 하기 ›</small></a>
        : retake ? <div className={cx(s.row, s.rowStatic, m.confirm)} data-me-retake-confirm><span>{RETAKE_CONFIRM}</span>
          <span className={m.confirmBtns}><button type="button" className={cx(s.btn2, m.small)} disabled={busy} onClick={() => void startRetake()} data-me-retake-start>시작</button><button type="button" className={s.link} onClick={() => setRetake(false)}>취소</button></span></div>
        : <button type="button" className={s.row} onClick={() => setRetake(true)} data-me-row="retake"><span>다시 하기</span><small>85문항 ›</small></button>}
      {self.mainCompletedAt && !hiddenDone ? <a className={s.row} href={`${appPath}?test=hidden`} data-me-row="hidden"><span>나만 아는 나</span><small>15문항 ›</small></a> : null}
    </> : null}
  </>;
}

/* ---------- 혜택 알림(5.3): 스위치 하나. 켜면 저장된 이메일로, 이메일이 없으면 그 아래 한 칸 ---------- */
function Marketing({ name, say }: { name: string; say: (t: string) => void }) {
  const [st, setSt] = useState<MarketingState | null>(null), [busy, setBusy] = useState(false), [ask, setAsk] = useState(false), [email, setEmail] = useState("");
  useEffect(() => { let live = true; void marketingState().then(x => { if (live) setSt(x); }); return () => { live = false; }; }, []);
  async function change(on: boolean, typed?: string) {
    if (busy) return;
    if (on && st && !st.contact && !st.emailKnown && !typed) { setAsk(true); return; }
    setBusy(true);
    const r = await setMarketing(on, { name, email: typed });
    setBusy(false);
    if (!r.ok) { if (r.needEmail) setAsk(true); say(r.error); return; }
    setAsk(false); setSt(x => ({ agreed: r.agreed, contact: !!x?.contact || r.agreed, emailKnown: x?.emailKnown ?? false }));
    say(r.agreed ? "혜택 알림을 켰어요" : "혜택 알림을 껐어요");
  }
  if (!st) return null;
  return <>
    <SwitchRow label="혜택 알림" sub="이벤트·할인 소식을 이메일로 보내 드려요" on={st.agreed || ask} busy={busy} onChange={v => { if (!v && ask && !st.agreed) { setAsk(false); return; } void change(v); }} data={{ "data-me-marketing": st.agreed ? "on" : "off" }} />
    {ask ? <form className={cx(s.row, s.rowStatic, m.emailRow)} onSubmit={e => { e.preventDefault(); void change(true, email); }} data-me-marketing-email>
      <input className={s.input} type="email" inputMode="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={email} maxLength={254} placeholder="이메일" aria-label="혜택 알림 받을 이메일" onChange={e => setEmail(e.target.value)} />
      <button type="submit" className={cx(s.btn2, m.small)} disabled={busy || !email.trim()}>저장</button>
    </form> : null}
  </>;
}

/* ---------- 서재: 기존 서재 그대로(책 원본 · 주소 · 권한 · 스냅샷 변경 0) · 이용권 · 더 깊이 알아보기 ---------- */
function Library({ ticketShop, contactRequired, onSaved, onBack }: { ticketShop: boolean; contactRequired: boolean; onSaved: (next?: string, joined?: ProfileSaved) => void; onBack: () => void }) {
  return <Page title="서재" onBack={onBack}>
    {/* 결제 · 이용권 사용 전 가입 정보(주문 확인 · 환불 안내용, 기존 부품 그대로 — 결제 화면의 「가입 정보 입력하기」가 이리로 온다). */}
    {contactRequired ? <div data-me-contact-required><ProfileForm tone="ink" onSaved={onSaved} /></div> : null}
    <div className={m.paper} data-me-library data-token-skip="v5-book">
      <LibraryHome />
      {ticketShop ? <p className={m.paperLink}><a href="/account/tickets">내 이용권 →</a></p> : null}
    </div>
    <div className={s.list}><a className={s.row} href="/products" data-me-more><span>더 깊이 알아보기<span className={s.rowSub}>사주 · 자미두수 · MBTI 심층 리포트</span></span><small>›</small></a></div>
  </Page>;
}

/* ---------- 로그인 계정 · 로그아웃 · 탈퇴. 탈퇴는 기존 계정 탈퇴 그대로 + 「남이 본 나」 데이터 처리 안내 ---------- */
const MIRROR_WITHDRAW = [
  "「남이 본 나」: 내 답(85 · 15)과 다시 하기 기록, 친구들이 나에 대해 남긴 답 · 단어, 결 보고서를 바로 지웁니다. @아이디는 다른 사람도 다시 쓸 수 없어요.",
  "내가 다른 사람에게 남긴 답은 이름 없이 그 사람의 기록에 남습니다.",
] as const;
function Leave({ login, hasMirror, say }: { login: string; hasMirror: boolean; say: (t: string) => void }) {
  const [withdraw, setWithdraw] = useState(false);
  async function logout() {
    const r = await fetch("/auth/logout", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }).catch(() => null);
    if (r?.ok) { announceAccountChange(); location.replace("/"); } else say("로그아웃하지 못했어요. 다시 시도해 주세요.");
  }
  return <>
    {login ? <div className={cx(s.row, s.rowStatic)} data-me-login><span>로그인 계정</span><small>{login}</small></div> : null}
    <button type="button" className={s.row} onClick={() => void logout()} data-me-logout><span>로그아웃</span></button>
    <button type="button" className={s.row} onClick={() => setWithdraw(w => !w)} data-me-withdraw><span className={m.quiet}>탈퇴</span></button>
    {withdraw ? <div className={m.withdraw} data-me-withdraw-panel><WithdrawPanel tone="ink" openNow extra={hasMirror ? MIRROR_WITHDRAW : []} onCancel={() => setWithdraw(false)} onDone={() => { announceAccountChange(); window.location.assign("/"); }} /></div> : null}
  </>;
}

/* ---------- 프로필 편집(5.9): 이름 · 아이디(30일에 한 번) · MBTI · 로그인 계정(읽기 전용 줄) ---------- */
function Edit({ mirror, onBack, onSaved }: { mirror: Member; onBack: () => void; onSaved: (v: Member) => void }) {
  const p = mirror.profile!;
  const [name, setName] = useState(p.name), [handle, setHandle] = useState(p.handle), [mbti, setMbti] = useState<Mbti | null>(p.mbti);
  const [check, setCheck] = useState<{ handle: string; available: boolean; message?: string } | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [locked] = useState(() => !!p.handleChangeAllowedAt && Date.parse(p.handleChangeAllowedAt) > Date.now());
  const h = normalizeHandle(handle), changed = h !== p.handle, localProblem = changed && h ? handleProblem(h) : null;
  useEffect(() => {
    if (!changed || !h || localProblem) return;
    const t = window.setTimeout(async () => { const r = await mirrorApi<{ handle: string; available: boolean; message?: string }>("handle", { query: `?value=${encodeURIComponent(h)}` }); if (r.ok) setCheck(r.data); }, 300);
    return () => clearTimeout(t);
  }, [h, changed, localProblem]);
  const nameErr = name ? nameProblem(normalizeName(name)) : "이름은 2~10자예요";
  const handleOk = !changed || (!!h && !localProblem && check?.handle === h && check.available);
  const ready = !nameErr && handleOk && !busy;
  async function submit() {
    if (!ready) return; setBusy(true); setError("");
    const r = await mirrorApi<SessionView & { ok: true }>("profile", { method: "POST", body: { name: normalizeName(name), handle: h, mbti } });
    setBusy(false);
    if (r.ok && r.data.account !== "guest") { onSaved(r.data as Member); return; }
    setError(r.ok ? "저장하지 못했어요." : r.data.error ?? "저장하지 못했어요. 다시 시도해 주세요.");
  }
  const note = !changed ? <small>내 링크가 돼요 · {displayLink(p.handle)}</small> : localProblem ? <small className={s.bad}>{HANDLE_MESSAGES[localProblem]}</small>
    : check?.handle === h ? <small className={check.available ? s.ok : s.bad}>{check.available ? "쓸 수 있어요" : check.message}</small> : <small>확인 중…</small>;
  return <Page title="편집" onBack={onBack}>
    <form className={s.form} onSubmit={e => { e.preventDefault(); void submit(); }} data-me-edit-form>
      <label className={s.field}><span>이름</span><input className={s.input} value={name} onChange={e => setName(e.target.value)} maxLength={10} name="name" />{name && nameErr ? <small className={s.bad}>{nameErr}</small> : <small>이름이나 닉네임 — 친구들에게 보여요</small>}</label>
      <label className={s.field}><span>아이디</span>
        <div className={s.handleBox}><b>@</b><input className={s.input} value={handle} disabled={locked} onChange={e => setHandle(e.target.value.replace(/\s/g, ""))} maxLength={21} autoCapitalize="none" autoCorrect="off" spellCheck={false} inputMode="email" name="handle" /></div>
        {note}<small>{locked ? `${mdLabel(p.handleChangeAllowedAt!)}부터 바꿀 수 있어요 · ` : ""}30일에 한 번 바꿀 수 있어요</small></label>
      <label className={s.field}><span>MBTI</span>
        <select className={s.input} value={mbti ?? ""} onChange={e => setMbti(e.target.value ? e.target.value as Mbti : null)} name="mbti" data-me-mbti>
          <option value="">모름</option>{MBTI_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
        </select></label>
      <div className={s.list}><div className={cx(s.row, s.rowStatic)} data-me-login-view><span>로그인 계정</span><small>{PROVIDER[mirror.provider]}{mirror.who.email ? ` · ${mirror.who.email}` : ""}</small></div></div>
      {error ? <p className={s.error} role="alert">{error}</p> : null}
      <button className={cx(s.cta, s.press)} type="submit" disabled={!ready}>저장</button>
    </form>
  </Page>;
}

/* ---------- 약관 동의(필수 동의가 없거나 새 판일 때 — 기존 /account와 같은 동의 기록 /auth/consent) ---------- */
function Consent({ compWaiting, name, onDone }: { compWaiting: boolean; name: string; onDone: () => void }) {
  const [terms, setTerms] = useState(false), [privacy, setPrivacy] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const requestId = useRef("");
  async function submit() {
    if (!terms || !privacy || busy) return; setBusy(true); setError("");
    requestId.current ||= crypto.randomUUID();
    try {
      const r = await fetch("/auth/consent", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ requestId: requestId.current, terms, privacy, versions: ACCOUNT_POLICY_VERSIONS }) });
      const b = await r.json().catch(() => ({}));
      if (!r.ok) { setError(b.error ?? "다시 시도해 주세요."); return; }
      if (typeof b.next === "string") { window.location.assign(b.next); return; }
      onDone();
    } catch { setError("요청을 완료하지 못했어요. 다시 시도해 주세요."); } finally { setBusy(false); }
  }
  return <Page title="시작하기 전에" onBack={null}>
    {compWaiting ? <p className={s.lead} data-comp-waiting>업그레이드 기념 이용권이 서재에서 기다리고 있어요</p> : null}
    <p className={s.sub}>{name ? `${name}님, ` : ""}지금 이용약관과 개인정보처리방침을 확인해 주세요.</p>
    <div className={s.consent} data-me-consent>
      {/* 기존 /account와 같은 「전체 동의」(두 필수 칸을 한 번에). */}
      <label className={cx(s.check, s.checkAll)}><input type="checkbox" checked={terms && privacy} onChange={e => { setTerms(e.target.checked); setPrivacy(e.target.checked); }} name="all" />전체 동의</label>
      <label className={s.check}><input type="checkbox" checked={terms} onChange={e => setTerms(e.target.checked)} name="terms" /><span>(필수) 이용약관 동의</span><a href="/terms" target="_blank" rel="noreferrer">보기</a></label>
      <label className={s.check}><input type="checkbox" checked={privacy} onChange={e => setPrivacy(e.target.checked)} name="privacy" /><span>(필수) 개인정보 수집·이용 동의</span><a href="/privacy" target="_blank" rel="noreferrer">보기</a></label>
    </div>
    {error ? <p className={s.error} role="alert">{error}</p> : null}
    <div className={s.actions}>
      <button className={cx(s.cta, s.press)} type="button" disabled={!terms || !privacy || busy} onClick={() => void submit()}>동의하고 계속하기</button>
      <button className={s.link} type="button" disabled={busy} onClick={() => void fetch("/auth/logout", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }).then(r => { if (r.ok) { announceAccountChange(); location.replace("/"); } })} data-me-consent-logout>로그아웃</button>
    </div>
  </Page>;
}
