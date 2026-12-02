"use client";
/**
 * 새 내 계정 /me — 설정(REDESIGN-01 11.4): 줄 두 개만 — 1 프로필(이름 · @아이디 · MBTI → 프로필 편집) · 2 질문 다시 하기(+ 15문항을 안 했으면 「나만 아는 나 15문항」).
 *  유료 책이 있는 사람에게만 「내 리포트」(예전 서재). 푸터(links)는 화면 맨 아래에 붙는다. 혜택 알림은 어디에도 없다(11.3 — 쓰기만 멈춤, DB 칸은 그대로).
 *  프로필 편집(11.5): 이름 · @아이디 · MBTI(4글자) · 답 받기 · 로그인 계정(로고) · 로그아웃 · 탈퇴 — 계정 일은 전부 여기.
 *  안쪽 화면은 주소 끝(#edit · #library)으로 나눠 뒤로 가기가 된다.
 * 가입 정보(이름 · 이메일 · 휴대폰) 칸은 설정에서 뺐다. 결제 · 이용권 사용은 가입 정보가 있어야 하고(PROFILE_REQUIRED), 결제 화면은 그때 「가입 정보 입력하기 → /account」로
 *  보낸다 — /account는 관문이 열리면 /me#library로 온다. 그래서 서재 화면에서만, 가입 정보가 아직 없을 때 기존 부품(ProfileForm, 어두운 모양)을 보인다(결제 코드는 그대로).
 * 서재(#library)는 기존 서재 그대로(LibraryHome · /auth/library-home — 책 주소 · 권한 · 스냅샷 변경 0, v5 Book 부품이라 모양도 그대로).
 * 기존 /account가 하던 일(동의 · 가입 이용권 팝업 · 카카오 채널 안내 · 탈퇴 · 로그아웃 · 이용권)은 같은 부품을 그대로 쓴다.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ACCOUNT_POLICY_VERSIONS } from "../../../lib/account/policy";
import { HIDDEN_QUESTIONS } from "../../../data/mirror/questions";
import { handleProblem, HANDLE_MESSAGES, nameProblem, normalizeHandle, normalizeName } from "../../../lib/mirror/profileRules";
import { announceAccountChange, useAccountSession } from "../../account/AccountSession";
import { LOGIN_CHANNEL_NOTE, pendingCheckoutPath, pendingGiftPath } from "../../account/AccountScreen";
import { LibraryHome, startLibraryHome } from "../../account/LibraryHome";
import { KakaoChannelPrompt } from "../../account/KakaoChannelPrompt";
import { ProfileForm, WithdrawPanel, type ProfileSaved } from "../../ops/AccountOps";
import { EventPopup } from "../../event/EventPopup";
import { rememberPopup } from "../../../lib/ops/comp/popupSelect";
import { Footer } from "../Footer";
import { displayLink, mirrorApi, useHideSiteFooter, type SessionView } from "../client";
import { BackIcon, CheckField, LoginScreen, MBTI_ERROR, mbtiInput } from "../screens";
import { SkyCanvas } from "../sky/SkyCanvas";
import type { SkyGalaxy } from "../../../lib/mirror/render/scene";
import s from "../mirror.module.css";
import m from "./me.module.css";

type View = "main" | "library" | "edit";
type Member = Extract<SessionView, { account: "needs_consent" | "member" }>;
const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
const mdLabel = (iso: string) => { const d = new Date(iso); return `${d.getMonth() + 1}월 ${d.getDate()}일`; };
/** 예전 주소(#reports)는 서재로, #settings는 첫 화면으로(설정 항목이 첫 화면에 있다). */
const viewOf = (hash: string): View => { const h = hash.replace(/^#/, ""); return h === "library" || h === "reports" ? "library" : h === "edit" ? "edit" : "main"; };
/** 로그인 계정 줄(11.5): 이메일 글자 대신 로고 24px + 「카카오 계정」 · 「Google 계정」. 로고는 두 회사의 공식 리소스(카카오: 개발자 사이트 카카오톡 공유 버튼 리소스 public/brand/kakao-talk-share.svg, Google: 로그인 브랜딩 가이드의 G). */
const PROVIDER = { kakao: "카카오 계정", google: "Google 계정" } as const;
const GOOGLE_G = <svg width="24" height="24" viewBox="0 0 18 18" aria-hidden="true"><path fill="#4285F4" d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615Z" /><path fill="#34A853" d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18Z" /><path fill="#FBBC05" d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332Z" /><path fill="#EA4335" d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58Z" /></svg>;
// 공식 리소스 파일 그대로(24px 작은 그림이라 next/image 최적화가 필요 없다).
// eslint-disable-next-line @next/next/no-img-element
const providerLogo = (p: "kakao" | "google") => p === "kakao" ? <img src="/brand/kakao-talk-share.svg" width={24} height={24} alt="" aria-hidden="true" /> : GOOGLE_G;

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
  else if (view === "edit" && mirror) body = <Edit mirror={mirror} onBack={back} onView={setMirror} say={say} onSaved={v => { setMirror(v); say("저장했어요"); back(); }} />;
  else {
    const p = mirror?.profile, name = p?.name ?? mirror?.who.name ?? acct.displayName ?? "";
    body = <Page title="설정" onBack={null} home={p && mirror?.self.everCompleted ? appPath : "/products"} homeLabel={p && mirror?.self.everCompleted ? "하늘" : "결리포트"} foot>
      <div className={s.list} data-me-list>
        <button type="button" className={s.row} onClick={() => go("edit")} disabled={!mirror} data-me-profile={p ? "mirror" : "account"} data-me-edit>
          <span className={m.who}><span className={s.avatar} aria-hidden="true">{[...name][0] ?? "나"}</span><span><b>{name || "회원"}</b>{p ? <span className={s.rowSub}>@{p.handle} · {p.mbti ?? "MBTI 모름"}</span> : null}</span></span>
          <small>›</small>
        </button>
        {mirror && !p ? <a className={s.row} href={appPath} data-me-make-star><span>내 결 측정하기</span><small>85문항 · 약 11분 ›</small></a> : null}
        {p && mirror ? <MirrorRows mirror={mirror} appPath={appPath} say={say} /> : null}
        {/* 내 리포트(예전 서재): 유료 책이 있는 사람에게만(11.4). */}
        {hasBooks ? <button type="button" className={s.row} onClick={() => go("library")} data-me-row="library"><span>내 리포트</span><small>›</small></button> : null}
      </div>
      <Footer kind="links" />
    </Page>;
  }

  // 9.1: 설정 · 프로필 편집 · 서재 뒤에 내 하늘을 밝기 0.3으로(화면 판이 검정 .7로 덮는다) — 0.6초 뒤 그리기를 멈추고 마지막 프레임을 둔다(배터리).
  const sky = mirror?.profile ? { seed: mirror.profile.galaxySeed, halo: HIDDEN_QUESTIONS.every(q => mirror.self.answers[q.id] !== undefined), friends: (mirror.sky?.friends ?? []).map((f): SkyGalaxy => ({ key: f.key, seed: f.seed, stage: f.stage, group: f.group, agree: f.agree, answered: f.answered })) } : null;
  return <div className={cx(s.root, m.root)} data-me={view}>
    {sky ? <SkyCanvas mode="sky" phase="home" center={{ seed: sky.seed, halo: sky.halo }} answered={85} friends={sky.friends} freeze /> : null}
    {body}
    {welcome ? <EventPopup id="signup" state={{ member: true, comp: null, event: welcome.gift.event, signup: { active: true, mine: { status: "available", expiresAt: welcome.gift.expiresAt } } }}
      onDone={() => leaveWelcome(welcome.to)} onPick={() => leaveWelcome(welcome.pick)} /> : null}
    {acct.status === "member" ? <KakaoChannelPrompt session={acct} enabled={loaded && !verifying && !error} /> : null}
    <div className={`${s.toast} ${toast ? s.toastOn : ""}`} role="status" aria-live="polite">{toast}</div>
  </div>;
}

/** 화면 틀: 위 왼쪽 뒤로(안쪽 화면) 또는 「‹ 하늘 · 결리포트」(첫 화면), 제목. foot = 맨 아래 푸터 칸이 있는 화면(본문이 짧아도 푸터가 바닥에 — 11.4). */
function Page({ title, onBack, home, homeLabel, foot, children }: { title: string; onBack: (() => void) | null; home?: string; homeLabel?: string; foot?: boolean; children: ReactNode }) {
  return <section className={cx(s.page, foot && s.pageFoot)} style={{ background: "rgba(0, 0, 0, 0.7)" }} aria-label={title} data-me-page={title}><div className={cx(s.pg, foot && s.pgFoot)}>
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

/* ---------- 질문 다시 하기 · 나만 아는 나(「남이 본 나」 프로필이 있을 때) ---------- */
/** 다시 하기 확인(덕짱 4 답 4). 지난 시도 · 호 · 친구 답은 지우지 않는다(SPEC 「다시 하기」). */
const RETAKE_CONFIRM = "85개를 처음부터 다시 답해요. 지난 결과와 친구들 답은 그대로 남아요.";
function MirrorRows({ mirror, appPath, say }: { mirror: Member; appPath: string; say: (t: string) => void }) {
  const self = mirror.self, [busy, setBusy] = useState(false), [retake, setRetake] = useState(false);
  const hiddenDone = HIDDEN_QUESTIONS.every(q => self.answers[q.id] !== undefined);
  async function startRetake() {
    setBusy(true);
    const r = await mirrorApi<SessionView>("retake", { method: "POST", body: {} });
    if (r.ok) { location.assign(appPath); return; }
    setBusy(false); say(r.data.error ?? "시작하지 못했어요. 다시 시도해 주세요.");
  }
  if (!self.everCompleted) return null;
  return <>
    {/* 다시 하기는 85문항을 새로 답하는 동안 하늘이 닫혀 한 번 더 묻는다. 진행 중이면 이어서. */}
    {!self.mainCompletedAt ? <a className={s.row} href={appPath} data-me-row="retake"><span>질문 다시 하기</span><small>이어서 하기 ›</small></a>
      : retake ? <div className={cx(s.row, s.rowStatic, m.confirm)} data-me-retake-confirm><span>{RETAKE_CONFIRM}</span>
        <span className={m.confirmBtns}><button type="button" className={cx(s.btn2, m.small)} disabled={busy} onClick={() => void startRetake()} data-me-retake-start>시작</button><button type="button" className={s.link} onClick={() => setRetake(false)}>취소</button></span></div>
      : <button type="button" className={s.row} onClick={() => setRetake(true)} data-me-row="retake"><span>질문 다시 하기</span><small>85문항 ›</small></button>}
    {self.mainCompletedAt && !hiddenDone ? <a className={s.row} href={`${appPath}?test=hidden`} data-me-row="hidden"><span>나만 아는 나 15문항</span><small>›</small></a> : null}
  </>;
}

/* ---------- 서재: 기존 서재 그대로(책 원본 · 주소 · 권한 · 스냅샷 변경 0) · 이용권 · 더 깊이 알아보기 ---------- */
function Library({ ticketShop, contactRequired, onSaved, onBack }: { ticketShop: boolean; contactRequired: boolean; onSaved: (next?: string, joined?: ProfileSaved) => void; onBack: () => void }) {
  return <Page title="내 리포트" onBack={onBack}>
    {/* 결제 · 이용권 사용 전 가입 정보(주문 확인 · 환불 안내용, 기존 부품 그대로 — 결제 화면의 「가입 정보 입력하기」가 이리로 온다). */}
    {contactRequired ? <div data-me-contact-required><ProfileForm tone="ink" onSaved={onSaved} /></div> : null}
    {/* 목록 화면은 검정(토큰) — 기존 서재 부품의 어두운 모양(tone="ink"). 책 표지 색 · 유료 책 본문 화면은 그대로(11.4). */}
    <div className={m.library} data-me-library>
      <LibraryHome tone="ink" />
      {ticketShop ? <p className={m.paperLink}><a href="/account/tickets">내 이용권 ›</a></p> : null}
    </div>
    <div className={s.list}><a className={s.row} href="/products" data-me-more><span>더 깊이 알아보기<span className={s.rowSub}>사주 · 자미두수 · MBTI 심층 리포트</span></span><small>›</small></a></div>
  </Page>;
}

/* ---------- 프로필 편집(11.5): 이름 · @아이디(30일에 한 번) · MBTI(4글자) · 답 받기 · 로그인 계정(로고) · 로그아웃 · 탈퇴(맨 아래, 흐린 작은 글) ---------- */
const MIRROR_WITHDRAW = [
  "「남이 본 나」: 내 답(85 · 15)과 다시 하기 기록, 친구들이 나에 대해 남긴 답 · 단어, 결과지 기록을 바로 지웁니다. @아이디는 다른 사람도 다시 쓸 수 없어요.",
  "내가 다른 사람에게 남긴 답은 이름 없이 그 사람의 기록에 남습니다.",
] as const;
function Edit({ mirror, onBack, onSaved, onView, say }: { mirror: Member; onBack: () => void; onSaved: (v: Member) => void; onView: (v: Member) => void; say: (t: string) => void }) {
  const p = mirror.profile;
  return <Page title="프로필 편집" onBack={onBack}>
    {p ? <ProfileFields mirror={mirror} onSaved={onSaved} /> : null}
    <div className={s.list} data-me-account-list>
      {p ? <Receiving mirror={mirror} onView={onView} say={say} /> : null}
      <div className={cx(s.row, s.rowStatic)} data-me-login={mirror.provider}><span>로그인 계정</span><span className={m.provider}>{providerLogo(mirror.provider)}<span>{PROVIDER[mirror.provider]}</span></span></div>
    </div>
    <Leave hasMirror={!!p} say={say} />
  </Page>;
}
function ProfileFields({ mirror, onSaved }: { mirror: Member; onSaved: (v: Member) => void }) {
  const p = mirror.profile!;
  const [name, setName] = useState(p.name), [handle, setHandle] = useState(p.handle), [mbtiText, setMbtiText] = useState(p.mbti ?? "");
  const [check, setCheck] = useState<{ handle: string; available: boolean; message?: string } | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [locked] = useState(() => !!p.handleChangeAllowedAt && Date.parse(p.handleChangeAllowedAt) > Date.now());
  const h = normalizeHandle(handle), changed = h !== p.handle, localProblem = changed && h ? handleProblem(h) : null;
  useEffect(() => {
    if (!changed || !h || localProblem) return;
    const t = window.setTimeout(async () => { const r = await mirrorApi<{ handle: string; available: boolean; message?: string }>("handle", { query: `?value=${encodeURIComponent(h)}` }); if (r.ok) setCheck(r.data); }, 300);
    return () => clearTimeout(t);
  }, [h, changed, localProblem]);
  const n = normalizeName(name), nameErr = !n || nameProblem(n) ? "이름은 2~10자예요" : null;
  const checked = changed && !!h && !localProblem && check?.handle === h;
  const handleState: "ok" | "bad" | null = !changed ? null : !h || localProblem ? "bad" : checked ? (check!.available ? "ok" : "bad") : null;
  const handleMsg = !changed ? `내 링크가 돼요 · ${displayLink(p.handle)}` : !h || localProblem ? HANDLE_MESSAGES[localProblem ?? "length"] : checked ? (check!.available ? "쓸 수 있는 주소예요" : check!.message ?? HANDLE_MESSAGES.taken) : "확인 중";
  // MBTI: 비우면 모름. 4글자가 다 맞을 때만 저장할 수 있다.
  const mb = mbtiInput(mbtiText), mbtiBad = mb.bad || (mb.text.length > 0 && !mb.mbti);
  const dirty = n !== p.name || changed || (mb.mbti ?? null) !== (p.mbti ?? null);
  const ready = dirty && !nameErr && (!changed || handleState === "ok") && !mbtiBad && !busy;
  async function submit() {
    if (!ready) return; setBusy(true); setError("");
    const r = await mirrorApi<SessionView & { ok: true }>("profile", { method: "POST", body: { name: n, handle: h, mbti: mb.mbti } });
    setBusy(false);
    if (r.ok && r.data.account !== "guest") { onSaved(r.data as Member); return; }
    setError(r.ok ? "저장하지 못했어요." : r.data.error ?? "저장하지 못했어요. 다시 시도해 주세요.");
  }
  return <form className={s.form} onSubmit={e => { e.preventDefault(); void submit(); }} data-me-edit-form>
    <label className={s.field}><span>이름</span><CheckField state={name && nameErr ? "bad" : null} message={name && nameErr ? nameErr : "이름이나 닉네임 — 친구들에게 보여요"}>
      <input className={s.input} value={name} onChange={e => setName(e.target.value)} maxLength={10} name="name" aria-label="이름" /></CheckField></label>
    <label className={s.field}><span>아이디</span><CheckField state={handleState} message={handleMsg} prefix="@">
      <input className={s.input} value={handle} disabled={locked} onChange={e => setHandle(e.target.value.replace(/\s/g, ""))} maxLength={21} autoCapitalize="none" autoCorrect="off" spellCheck={false} inputMode="email" name="handle" aria-label="아이디" /></CheckField>
      <small>{locked ? `${mdLabel(p.handleChangeAllowedAt!)}부터 바꿀 수 있어요 · ` : ""}30일에 한 번 바꿀 수 있어요</small></label>
    <label className={s.field}><span>MBTI</span><CheckField state={mbtiBad ? "bad" : mb.mbti && mb.mbti !== p.mbti ? "ok" : null} message={mbtiBad ? MBTI_ERROR : "모르면 비워 두세요"}>
      <input className={s.input} value={mb.text} onChange={e => setMbtiText(mbtiInput(e.target.value).text)} maxLength={4} autoCapitalize="characters" autoCorrect="off" spellCheck={false} name="mbti" aria-label="MBTI" placeholder="INFP" data-me-mbti /></CheckField></label>
    {error ? <p className={s.error} role="alert">{error}</p> : null}
    <button className={cx(s.cta, s.press)} type="submit" disabled={!ready} data-me-save>저장</button>
  </form>;
}
/** 답 받기 스위치(SPEC 「계정과 푸터」 · 감사 R3): 끄면 친구 시작 · 답 · 끝내기가 막히고, 링크 미리보기는 이름 · % 없는 기본 그림. */
function Receiving({ mirror, onView, say }: { mirror: Member; onView: (v: Member) => void; say: (t: string) => void }) {
  const p = mirror.profile!, [busy, setBusy] = useState(false);
  async function receiving(on: boolean) {
    setBusy(true);
    const r = await mirrorApi<SessionView>("receiving", { method: "POST", body: { on } });
    setBusy(false);
    if (r.ok && r.data.account !== "guest") onView(r.data as Member); else say(r.ok ? "저장하지 못했어요." : r.data.error ?? "저장하지 못했어요. 다시 시도해 주세요.");
  }
  return <SwitchRow label="답 받기" sub={p.receiving ? "친구가 내 링크로 답할 수 있어요" : "지금은 답을 받지 않아요"} on={p.receiving} busy={busy} onChange={v => void receiving(v)} data={{ "data-me-receiving": p.receiving ? "on" : "off" }} />;
}
/** 로그아웃(텍스트 버튼) · 탈퇴(맨 아래, 흐린 작은 텍스트 버튼). 탈퇴는 기존 계정 탈퇴 그대로 + 「남이 본 나」 데이터 처리 안내. */
function Leave({ hasMirror, say }: { hasMirror: boolean; say: (t: string) => void }) {
  const [withdraw, setWithdraw] = useState(false);
  async function logout() {
    const r = await fetch("/auth/logout", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }).catch(() => null);
    if (r?.ok) { announceAccountChange(); location.replace("/"); } else say("로그아웃하지 못했어요. 다시 시도해 주세요.");
  }
  return <div className={m.leave}>
    <button type="button" className={s.link} onClick={() => void logout()} data-me-logout>로그아웃</button>
    <button type="button" className={m.withdrawBtn} onClick={() => setWithdraw(w => !w)} data-me-withdraw>탈퇴</button>
    {withdraw ? <div className={m.withdraw} data-me-withdraw-panel><WithdrawPanel tone="ink" openNow extra={hasMirror ? MIRROR_WITHDRAW : []} onCancel={() => setWithdraw(false)} onDone={() => { announceAccountChange(); window.location.assign("/"); }} /></div> : null}
  </div>;
}

/* ---------- 약관 동의(필수 동의가 없거나 새 판일 때 — 기존 /account와 같은 동의 기록 /auth/consent) ---------- */
function Consent({ compWaiting, name, onDone }: { compWaiting: boolean; name: string; onDone: () => void }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const requestId = useRef("");
  async function submit() {
    if (busy) return; setBusy(true); setError("");
    requestId.current ||= crypto.randomUUID();
    try {
      const r = await fetch("/auth/consent", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ requestId: requestId.current, terms: true, privacy: true, versions: ACCOUNT_POLICY_VERSIONS }) });
      const b = await r.json().catch(() => ({}));
      if (!r.ok) { setError(b.error ?? "다시 시도해 주세요."); return; }
      if (typeof b.next === "string") { window.location.assign(b.next); return; }
      onDone();
    } catch { setError("요청을 완료하지 못했어요. 다시 시도해 주세요."); } finally { setBusy(false); }
  }
  // 체크 칸 없음(11.2): 버튼 바로 아래 클릭랩 고지 — 누르면 기존 동의 기록(/auth/consent)에 남는다.
  return <Page title="시작하기 전에" onBack={null}>
    {compWaiting ? <p className={s.lead} data-comp-waiting>업그레이드 기념 이용권이 내 리포트에서 기다리고 있어요</p> : null}
    <p className={s.sub}>{name ? `${name}님, ` : ""}이용약관과 개인정보처리방침을 확인해 주세요.</p>
    <div className={s.actions} data-me-consent>
      <button className={cx(s.cta, s.press)} type="button" disabled={busy} onClick={() => void submit()} data-me-consent-ok>동의하고 계속하기</button>
      <p className={s.clickwrap}>누르면 <a href="/terms" target="_blank" rel="noreferrer">이용약관</a>에 동의하고 만 14세 이상임을 확인한 것으로 봐요 · <a href="/privacy" target="_blank" rel="noreferrer">개인정보 처리방침</a></p>
      {error ? <p className={s.error} role="alert">{error}</p> : null}
      <button className={s.link} type="button" disabled={busy} onClick={() => void fetch("/auth/logout", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }).then(r => { if (r.ok) { announceAccountChange(); location.replace("/"); } })} data-me-consent-logout>로그아웃</button>
    </div>
  </Page>;
}
