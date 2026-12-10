"use client";
/**
 * 새 내 계정 /me — 설정(REDESIGN-01 11.4 · 19.11): 1 프로필(이름 · @아이디 · MBTI → 프로필 편집) · 2 질문 다시 하기(→ 하위 화면: 필수 60문항 다시 하기 · 나만 아는 나 15문항) · 3 내 리포트(늘 — 서재).
 *  푸터(links)는 화면 맨 아래에 붙는다. 혜택 알림은 어디에도 없다(11.3 — 쓰기만 멈춤, DB 칸은 그대로).
 *  프로필 편집(11.5): 이름 · @아이디 · MBTI(4글자) · 답 받기 · 로그인 계정(로고) · 로그아웃 · 탈퇴 — 계정 일은 전부 여기.
 *  안쪽 화면은 주소 끝(#edit · #library · #retake)으로 나눠 뒤로 가기가 된다.
 * 무료 화면에는 v5 상품으로 가는 입구를 두지 않는다(19.10, 덕짱 결정): 「로그인 없이 둘러보기」 · 가입 이용권 팝업 · 서재의 「더 깊이 알아보기」를 뺐고, 위 「‹ 결리포트」는 앱(appPath)으로 간다.
 *  유료가 열리면(paid 스위치) 리포트 배너를 상품 화면으로 잇는다.
 * 가입 정보(이름 · 이메일 · 휴대폰) 칸은 설정에서 뺐다. 결제 · 이용권 사용은 가입 정보가 있어야 하고(PROFILE_REQUIRED), 결제 화면은 그때 「가입 정보 입력하기 → /account」로
 *  보낸다 — /account는 관문이 열리면 /me#library로 온다. 그래서 서재 화면에서만, 가입 정보가 아직 없을 때 기존 부품(ProfileForm, 어두운 모양)을 보인다(결제 코드는 그대로).
 * 서재(#library)는 산 책이 있으면 기존 서재 그대로(LibraryHome · /auth/library-home — 책 주소 · 권한 · 스냅샷 변경 0, v5 Book 부품이라 모양도 그대로), 비어 있으면 리포트 배너(19.10).
 * 기존 /account가 하던 일(동의 · 카카오 채널 안내 · 탈퇴 · 로그아웃 · 이용권)은 같은 부품을 그대로 쓴다.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ACCOUNT_POLICY_VERSIONS } from "../../../lib/account/policy";
import { HIDDEN_QUESTIONS } from "../../../data/mirror/questions";
import { handleProblem, HANDLE_MESSAGES, nameProblem, normalizeHandle, normalizeName } from "../../../lib/mirror/profileRules";
import { announceAccountChange, useAccountSession } from "../../account/AccountSession";
import { LOGIN_CHANNEL_NOTE, pendingCheckoutPath, pendingGiftPath } from "../../account/AccountScreen";
import { LibraryHome, startLibraryHome } from "../../account/LibraryHome";
import { KakaoChannelPrompt } from "../../account/KakaoChannelPrompt";
import { ProfileForm, WithdrawPanel } from "../../ops/AccountOps";
import { Footer } from "../Footer";
import { displayLink, mirrorApi, useHideSiteFooter, useKeyboardFocus, type SessionView } from "../client";
import { ComingSoonBanner } from "../record/Record";
import { BackIcon, CheckField, LoginScreen, MBTI_ERROR, mbtiInput } from "../screens";
import { SkyCanvas } from "../sky/SkyCanvas";
import type { SkyGalaxy } from "../../../lib/mirror/render/scene";
import s from "../mirror.module.css";
import m from "./me.module.css";

/** reports = 설정의 「내 리포트」(21.8 — 가입 정보 칸 없이 바로 서재), library = 결제 · 선물 화면의 「가입 정보 입력하기」(/account → /me#library — 가입 정보가 없으면 그 칸). */
export type View = "main" | "reports" | "library" | "edit" | "retake";
type Member = Extract<SessionView, { account: "needs_consent" | "member" }>;
const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
const mdLabel = (iso: string) => { const d = new Date(iso); return `${d.getMonth() + 1}월 ${d.getDate()}일`; };
/** #reports = 「내 리포트」 · #library = 결제 · 선물에서 온 서재(21.8), #settings는 첫 화면으로(설정 항목이 첫 화면에 있다). */
export const viewOf = (hash: string): View => { const h = hash.replace(/^#/, ""); return h === "library" ? "library" : h === "reports" ? "reports" : h === "edit" ? "edit" : h === "retake" ? "retake" : "main"; };
/** 서재 위 가입 정보 칸(21.8): 결제 · 선물에서 온 길(#library)에서만, 가입 정보가 아직 없을 때. 무료 회원의 「내 리포트」(#reports)는 바로 서재(비면 배너). */
export const contactFormOn = (view: View, profile: string | null | undefined): boolean => view === "library" && profile === "required";
/** 로그인 계정 줄(11.5): 이메일 글자 대신 로고 24px + 「카카오 계정」 · 「Google 계정」. 로고는 두 회사의 공식 리소스(카카오: 개발자 사이트 카카오톡 공유 버튼 리소스 public/brand/kakao-talk-share.svg, Google: 로그인 브랜딩 가이드의 G). */
const PROVIDER = { kakao: "카카오 계정", google: "Google 계정" } as const;
const GOOGLE_G = <svg width="24" height="24" viewBox="0 0 18 18" aria-hidden="true"><path fill="#4285F4" d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615Z" /><path fill="#34A853" d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18Z" /><path fill="#FBBC05" d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332Z" /><path fill="#EA4335" d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58Z" /></svg>;
// 공식 리소스 파일 그대로(24px 작은 그림이라 next/image 최적화가 필요 없다).
// eslint-disable-next-line @next/next/no-img-element
const providerLogo = (p: "kakao" | "google") => p === "kakao" ? <img src="/brand/kakao-talk-share.svg" width={24} height={24} alt="" aria-hidden="true" /> : GOOGLE_G;

export default function MeApp({ appPath, ticketShop }: { appPath: "/mind"; ticketShop: boolean }) {
  useHideSiteFooter(); useKeyboardFocus();
  // 서재 묶음 조회는 로그인 확인과 동시에 출발시킨다(기존 /account와 같다 — 회원이 아니면 401로 끝나고 버린다).
  useEffect(() => { void startLibraryHome(); }, []);
  const { session: acct, loaded, error, refresh, verifying } = useAccountSession(false);
  const [mirror, setMirror] = useState<Member | null>(null), [view, setView] = useState<View>("main"), [toast, setToast] = useState<string | null>(null);
  // 산 책이 있는지(없으면 서재 자리에 리포트 배너 — 19.11). null = 아직 모름 → 서재 부품이 불러오는 중 · 오류를 그대로 보인다. 동의 전에 받은 401이면 회원이 된 뒤 새로 받는다.
  const [books, setBooks] = useState<boolean | null>(null);
  useEffect(() => {
    if (!loaded || acct.status !== "member") return;
    let live = true;
    void startLibraryHome().then(x => (x.status === 401 ? startLibraryHome(true) : x)).then(x => { if (live) setBooks(x.data ? x.data.books.length > 0 : null); });
    return () => { live = false; };
  }, [loaded, acct.status]);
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

  // 가입 정보 저장 뒤(기존 /account와 같은 순서): 돌아갈 곳(서버 next · 선물 · 결제하려던 상품) → 새로고침. 가입 이용권 팝업은 무료 화면에서 뺐다(19.10 — 상품 입구).
  const saved = (next?: string) => {
    const to = next ?? pendingGiftPath() ?? pendingCheckoutPath();
    if (to) { window.location.assign(to); return; }
    announceAccountChange(); void refresh();
  };

  let body: ReactNode;
  if (!loaded) body = <Page title="설정" onBack={null}><p className={s.loading} role="status" data-me-loading>불러오는 중</p></Page>;
  // 로그인 전: 기존 /account처럼 카카오 채널 안내 한 줄(상품 목록으로 가는 「로그인 없이 둘러보기」는 뺐다 — 19.10).
  else if (acct.status === "guest") return <div className={s.root} data-me="guest"><LoginScreen next="/me" extra={<>
    <p className={s.fine} data-login-channel-note>{LOGIN_CHANNEL_NOTE}</p>
    {error ? <p className={s.error} role="alert">로그인 상태를 확인하지 못했습니다. 다시 시도해 주세요.</p> : null}
  </>} /></div>;
  else if (acct.status === "needs_consent") body = <Consent compWaiting={acct.compWaiting === true} name={acct.displayName ?? ""} onDone={() => { announceAccountChange(); void refresh(); }} />;
  else if (view === "library" || view === "reports") body = <Library books={books} ticketShop={ticketShop} contactRequired={contactFormOn(view, acct.profile)} onSaved={saved} onBack={back} />;
  else if (view === "edit" && mirror) body = <Edit mirror={mirror} onBack={back} onView={setMirror} say={say} onSaved={v => { setMirror(v); say("저장했어요"); back(); }} />;
  else if (view === "retake" && mirror?.profile && mirror.self.everCompleted) body = <Retake mirror={mirror} appPath={appPath} onBack={back} say={say} />;
  else {
    const p = mirror?.profile, name = p?.name ?? mirror?.who.name ?? acct.displayName ?? "";
    // 위 왼쪽은 늘 앱으로(상품 목록 아님 — 19.10). 결과지가 있으면 「기록」(MAIN-02 — 하늘을 뺐다), 아니면 「결리포트」.
    body = <Page title="설정" onBack={null} home={appPath} homeLabel={p && mirror?.self.everCompleted ? "기록" : "결리포트"} foot>
      <div className={s.list} data-me-list>
        <button type="button" className={s.row} onClick={() => go("edit")} disabled={!mirror} data-me-profile={p ? "mirror" : "account"} data-me-edit>
          <span className={m.who}><span className={s.avatar} aria-hidden="true">{[...name][0] ?? "나"}</span><span><b>{name || "회원"}</b>{p ? <span className={s.rowSub}>@{p.handle} · {p.mbti ?? "MBTI 모름"}</span> : null}</span></span>
          <small>›</small>
        </button>
        {mirror && !p ? <a className={s.row} href={appPath} data-me-make-star><span>ANSWER ME! 인터뷰</span><small>필수 60문항 · 약 8분 ›</small></a> : null}
        {/* 질문 다시 하기(19.11): 하위 화면으로 — 필수 60문항 다시 하기 · 나만 아는 나 15문항. */}
        {p && mirror?.self.everCompleted ? <button type="button" className={s.row} onClick={() => go("retake")} data-me-row="retake"><span>질문 다시 하기</span><small>›</small></button> : null}
        {/* 내 리포트(19.11): 늘 둔다 → 서재(산 책). 비어 있으면 서재 자리에 리포트 배너. */}
        <button type="button" className={s.row} onClick={() => go("reports")} data-me-row="library"><span>내 리포트</span><small>›</small></button>
      </div>
      <Footer kind="links" />
    </Page>;
  }

  // 9.1: 설정 · 프로필 편집 · 서재 뒤에 내 하늘을 밝기 0.3으로(화면 판이 검정 .7로 덮는다) — 0.6초 뒤 그리기를 멈추고 마지막 프레임을 둔다(배터리).
  const sky = mirror?.profile ? { seed: mirror.profile.galaxySeed, halo: HIDDEN_QUESTIONS.every(q => mirror.self.answers[q.id] !== undefined), friends: (mirror.sky?.friends ?? []).map((f): SkyGalaxy => ({ key: f.key, seed: f.seed, stage: f.stage, group: f.group, agree: f.agree, answered: f.answered })) } : null;
  return <div className={cx(s.root, m.root)} data-me={view}>
    {sky ? <SkyCanvas mode="sky" phase="home" center={{ seed: sky.seed, halo: sky.halo }} answered={85} friends={sky.friends} freeze /> : null}
    {body}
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

/* ---------- 질문 다시 하기(19.11 하위 화면 — 「남이 본 나」 결과지가 있을 때): 필수 60문항 다시 하기 · 나만 아는 나 15문항 ---------- */
/** 다시 하기 확인(덕짱 4 답 4). 지난 시도 · 호 · 친구 답은 지우지 않는다(SPEC 「다시 하기」). */
const RETAKE_CONFIRM = "필수 60개를 처음부터 다시 답해요. 지난 결과와 친구들 답은 그대로 남아요.";
function Retake({ mirror, appPath, onBack, say }: { mirror: Member; appPath: string; onBack: () => void; say: (t: string) => void }) {
  const self = mirror.self, [busy, setBusy] = useState(false), [confirm, setConfirm] = useState(false);
  const hiddenDone = HIDDEN_QUESTIONS.every(q => self.answers[q.id] !== undefined);
  async function startRetake() {
    setBusy(true);
    const r = await mirrorApi<SessionView>("retake", { method: "POST", body: {} });
    if (r.ok) { location.assign(appPath); return; }
    setBusy(false); say(r.data.error ?? "시작하지 못했습니다. 다시 시도해 주세요.");
  }
  return <Page title="질문 다시 하기" onBack={onBack}>
    <div className={s.list} data-retake-menu>
      {/* 필수 60문항: 새로 답하는 동안 기록이 닫혀 한 번 더 묻는다. 진행 중이면 이어서. */}
      {!self.mainCompletedAt ? <a className={s.row} href={appPath} data-me-row="retake-85" data-retake="continue"><span>필수 60문항 다시 하기</span><small>이어서 하기 ›</small></a>
        : confirm ? <div className={cx(s.row, s.rowStatic, m.confirm)} data-me-retake-confirm><span>{RETAKE_CONFIRM}</span>
          <span className={m.confirmBtns}><button type="button" className={cx(s.btn2, m.small)} disabled={busy} onClick={() => void startRetake()} data-me-retake-start>시작</button><button type="button" className={s.link} onClick={() => setConfirm(false)}>취소</button></span></div>
        : <button type="button" className={s.row} onClick={() => setConfirm(true)} data-me-row="retake-85"><span>필수 60문항 다시 하기</span><small>›</small></button>}
      {/* 15문항: 안 했으면 「하기」, 했으면 「다시 하기」 — 둘 다 같은 주소(다 답했으면 처음부터 다시). 필수 60문항을 다시 하는 중에는 두지 않는다. */}
      {self.mainCompletedAt ? <a className={s.row} href={`${appPath}?test=hidden`} data-me-row="hidden" data-hidden-done={hiddenDone ? "1" : "0"}><span>나만 아는 나 15문항</span><small>{hiddenDone ? "다시 하기" : "하기"} ›</small></a> : null}
    </div>
  </Page>;
}

/* ---------- 서재: 산 책이 있으면 기존 서재 그대로(책 원본 · 주소 · 권한 · 스냅샷 변경 0) · 이용권 / 비어 있으면 리포트 배너(19.11) ---------- */
function Library({ books, ticketShop, contactRequired, onSaved, onBack }: { books: boolean | null; ticketShop: boolean; contactRequired: boolean; onSaved: (next?: string) => void; onBack: () => void }) {
  return <Page title="내 리포트" onBack={onBack}>
    {/* 결제 · 이용권 사용 전 가입 정보(주문 확인 · 환불 안내용, 기존 부품 그대로 — 결제 · 선물 화면의 「가입 정보 입력하기」가 이리로(#library) 온다). 「내 리포트」(#reports)에는 없다(21.8). */}
    {contactRequired ? <div data-me-contact-required><ProfileForm tone="ink" onSaved={onSaved} /></div> : null}
    {/* 목록 화면은 검정(토큰) — 기존 서재 부품의 어두운 모양(tone="ink"). 책 표지 색 · 유료 책 본문 화면은 그대로(11.4).
        책이 없으면 서재 부품(빈 목록의 「책 고르기」 → 상품)을 그리지 않고 배너를 둔다. 아직 모르면(null) 서재 부품이 불러오는 중 · 오류를 보인다. */}
    <div className={m.library} data-me-library={books === false ? "empty" : "books"}>
      {books === false ? <ComingSoonBanner /> : <LibraryHome tone="ink" />}
      {ticketShop ? <p className={m.paperLink}><a href="/account/tickets">내 이용권 ›</a></p> : null}
    </div>
  </Page>;
}

/* ---------- 프로필 편집(11.5): 이름 · @아이디(30일에 한 번) · MBTI(4글자) · 답 받기 · 로그인 계정(로고) · 로그아웃 · 탈퇴(맨 아래, 흐린 작은 글) ---------- */
const MIRROR_WITHDRAW = [
  "「남이 본 나」: 내 답(질문 85 · 나만 아는 나 15)과 다시 하기 기록, 친구들이 나에 대해 남긴 답 · 단어, 결과지 기록을 바로 지웁니다. @아이디는 다른 사람도 다시 쓸 수 없습니다.",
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
    setError(r.ok ? "저장하지 못했습니다." : r.data.error ?? "저장하지 못했습니다. 다시 시도해 주세요.");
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
    if (r.ok && r.data.account !== "guest") onView(r.data as Member); else say(r.ok ? "저장하지 못했습니다." : r.data.error ?? "저장하지 못했습니다. 다시 시도해 주세요.");
  }
  return <SwitchRow label="답 받기" sub={p.receiving ? "친구가 내 링크로 답할 수 있어요" : "지금은 답을 받지 않아요"} on={p.receiving} busy={busy} onChange={v => void receiving(v)} data={{ "data-me-receiving": p.receiving ? "on" : "off" }} />;
}
/** 로그아웃(텍스트 버튼) · 탈퇴(맨 아래, 흐린 작은 텍스트 버튼). 탈퇴는 기존 계정 탈퇴 그대로 + 「남이 본 나」 데이터 처리 안내. */
function Leave({ hasMirror, say }: { hasMirror: boolean; say: (t: string) => void }) {
  const [withdraw, setWithdraw] = useState(false);
  async function logout() {
    const r = await fetch("/auth/logout", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }).catch(() => null);
    if (r?.ok) { announceAccountChange(); location.replace("/"); } else say("로그아웃하지 못했습니다. 다시 시도해 주세요.");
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
    } catch { setError("요청을 완료하지 못했습니다. 다시 시도해 주세요."); } finally { setBusy(false); }
  }
  // 체크 칸 없음(11.2): 버튼 바로 아래 클릭랩 고지 — 누르면 기존 동의 기록(/auth/consent)에 남는다.
  return <Page title="시작하기 전에" onBack={null}>
    {compWaiting ? <p className={s.lead} data-comp-waiting>업그레이드 기념 이용권이 내 리포트에서 기다리고 있어요</p> : null}
    <p className={s.sub}>{name ? `${name}님, ` : ""}이용약관과 개인정보처리방침을 확인해 주세요.</p>
    <div className={s.actions} data-me-consent>
      <button className={cx(s.cta, s.press)} type="button" disabled={busy} onClick={() => void submit()} data-me-consent-ok>동의하고 계속하기</button>
      <p className={s.clickwrap}>누르면 <a href="/terms" target="_blank" rel="noreferrer">이용약관</a>과 <a href="/privacy" target="_blank" rel="noreferrer">개인정보처리방침</a>에 동의하고, 만 14세 이상임을 확인한 것으로 봅니다.</p>
      {error ? <p className={s.error} role="alert">{error}</p> : null}
      <button className={s.link} type="button" disabled={busy} onClick={() => void fetch("/auth/logout", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }).then(r => { if (r.ok) { announceAccountChange(); location.replace("/"); } })} data-me-consent-logout>로그아웃</button>
    </div>
  </Page>;
}
