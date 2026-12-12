"use client";
/**
 * 새 메인(MAIN-01 §1 · §8 · §9 · §12 · §13 · MAIN-02 2 · MAIN-03 1~4): 정식 공개 "/" · 숨은 공개 /start.
 *  - 맨 위: 원래 로고 + 메뉴(☰, 메인에만) — 스크롤하면 같이 올라가 사라진다. 칩 바(리퀴드 글래스)만 위에 붙고, 스크롤에 따라 현재 칩이 옮겨 간다.
 *  - 메뉴(§13 · MAIN-05.2 [5] — ☰ 아래 작은 목록): 묶음 셋 — 「내 기록 · 내 서재」 · 「계정 · 로그아웃」 · 「문의하기(카카오톡 채팅)」. 로그인 전에는 로그인이 있어야 하는 칸을 빼고 「로그인」 · 「문의하기」만(겹치지 않게 — 덕짱).
 *  - 순서(MAIN-05 3): 포스터 벽(① ② ③ ANSWER ME! 표지 + 테이프 라벨) → ④ 「나만 아는 나」 TV 머리 사진 표지(MAIN-05.1) → 넉넉한 여백 + 가운데 흐린 문장 → 2027 표지 → 전체 푸터(이 화면에만).
 *  - 벽 아래에는 번호 단추 · 글줄이 없다. 표지를 누르면 /mind?test=N. ④ · 2027 아래 설명 한 줄은 가운데. 표지 안에 한글 · 결리포트 로고는 넣지 않는다.
 *  - 푸터의 카카오톡은 채널(친구 추가 · 소식), 메뉴의 카카오톡은 문의 채팅(덕짱).
 *  - 배경은 검정 + 별(은하 없음). 움직임 줄이기면 별도 멈춘다.
 *  - 2027을 누르면 비트 드롭 → 연결 주소(Y2027_HREF)가 비어 있으면 「곧 열려요」, 차 있으면 그 주소로.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { LivingCover, type CoverKind } from "./LivingCover";
import { Wordmark } from "../mirror/Wordmark";
import { Stars } from "../mirror/Stars";
import { THREADS_PATH, X_PATH } from "../legal/SocialIconLinks";
import { useHideSiteFooter } from "../mirror/siteFooter";
import { MIRROR_APP_PATH } from "../../lib/mirror/gate";
import { COVER_LABELS, SOON, Y2027_HREF, Y2027_LINE } from "../../lib/mirror/mainLinks";
import { FTC_BUSINESS_INFO_URL, GYEOL_BUSINESS_INFO as B } from "../../lib/legal/businessInfo";
import { KAKAO_CHANNEL_URL, SOCIAL_LINKS, SUPPORT_CHAT_URL, safeSocialUrl } from "../../lib/legal/socialLinks";
import s from "./main.module.css";

const SECTIONS = [{ id: "mind", label: "심리·성향" }, { id: "y2027", label: "2027" }] as const;
type SectionId = typeof SECTIONS[number]["id"];
export const MAIN_BRIDGE = ["사주 · 자미두수 · 타로에 내 성향까지 더해", "나를 더 깊이 읽어 보세요"] as const;
const reduced = () => typeof window !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

export function MainHub() {
  const router = useRouter();
  useHideSiteFooter();
  const [at, setAt] = useState<SectionId>("mind"), [soon, setSoon] = useState(false), [menu, setMenu] = useState(false);
  const closeMenu = useCallback(() => setMenu(false), []);
  const bar = useRef<HTMLElement>(null), chips = useRef<Partial<Record<SectionId, HTMLButtonElement | null>>>({}), soonTimer = useRef(0);

  // 검정 바탕(스크롤 끝 튕김에도 흰 바탕이 비치지 않게) · 테스트 화면을 미리 받아 둔다.
  useEffect(() => {
    const html = document.documentElement, prev = html.style.background;
    html.style.background = "#000";
    const idle = window.setTimeout(() => router.prefetch(MIRROR_APP_PATH), 1200);
    return () => { html.style.background = prev; clearTimeout(idle); clearTimeout(soonTimer.current); };
  }, [router]);
  // 현재 칩: 화면 가운데 띠에 걸린 구역.
  useEffect(() => {
    const io = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) setAt(e.target.id as SectionId); }, { rootMargin: "-40% 0px -55% 0px" });
    for (const sec of SECTIONS) { const el = document.getElementById(sec.id); if (el) io.observe(el); }
    return () => io.disconnect();
  }, []);
  // 칩이 바 밖이면 보이게(칩이 늘어날 때를 위해 — 지금은 2개).
  useEffect(() => { const c = chips.current[at]; if (c && bar.current && bar.current.scrollWidth > bar.current.clientWidth) c.scrollIntoView({ block: "nearest", inline: "center", behavior: reduced() ? "auto" : "smooth" }); }, [at]);

  const jump = (id: SectionId) => {
    const el = document.getElementById(id); if (!el) return;
    const top = el.getBoundingClientRect().top + scrollY - (bar.current?.offsetHeight ?? 0) - 12;
    scrollTo({ top: Math.max(0, top), behavior: reduced() ? "auto" : "smooth" });
  };
  /** 표지 → 그 테스트(/mind?test=N). 누름 효과가 보이게 조금 뒤에 옮긴다. */
  const toMind = (test: 1 | 2 | 3 | 4) => { window.setTimeout(() => router.push(`${MIRROR_APP_PATH}?test=${test}`), reduced() ? 0 : 320); };
  const to2027 = () => {
    if (Y2027_HREF) { window.setTimeout(() => location.assign(Y2027_HREF), reduced() ? 0 : 320); return; }
    setSoon(true); clearTimeout(soonTimer.current); soonTimer.current = window.setTimeout(() => setSoon(false), 2000);
  };

  return <div className={s.hub} data-mirror-main>
    <Stars className={s.stars} />
    <header className={s.top}>
      <Wordmark size="sm" />
      <button type="button" className={s.acct} aria-label="메뉴" aria-haspopup="dialog" aria-expanded={menu} onClick={() => setMenu(true)} data-main-menu>
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M3 5h12M3 9h12M3 13h12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
      </button>
      {menu ? <MenuSheet onClose={closeMenu} /> : null}
    </header>
    <nav ref={bar} className={s.chap} aria-label="섹션" data-main-chips>
      {SECTIONS.map(x => <button key={x.id} ref={el => { chips.current[x.id] = el; }} type="button" className={`${s.chip} ${at === x.id ? s.chipOn : ""}`} aria-current={at === x.id ? "true" : undefined} onClick={() => jump(x.id)} data-main-chip={x.id}>{x.label}</button>)}
    </nav>
    <main className={s.body}>
      <section id="mind" className={s.sec} aria-label="심리·성향">
        <PosterWall onOpen={toMind} />
        <div className={s.solo}>
          <LivingCover kind="solo" start="near" className={s.feat} label={`${COVER_LABELS[4]} · JUST ME? 테스트 시작하기`} alt="JUST ME? — 유채꽃밭의 커다란 휴대폰 위에 선, 브라운관 TV를 머리에 쓴 정장 차림 가상 인물 표지" onPress={() => toMind(4)}>
            <JustMe />
          </LivingCover>
          <p className={s.desc} data-main-solo-line>{COVER_LABELS[4]}</p>
        </div>
      </section>
      <div className={s.kw}><i aria-hidden="true" /><p>{MAIN_BRIDGE[0]}<br />{MAIN_BRIDGE[1]}</p></div>
      <section id="y2027" className={s.sec} aria-label="2027">
        <LivingCover kind="y2027" start="near" className={s.feat} label="2027 신년운 표지" alt="2027 신년운 — 갓과 선글라스를 쓴 가상 인물과 빨간 양 캐릭터 표지" onPress={to2027}>
          {soon ? <span className={s.soon} role="status" data-y2027-soon>{SOON}</span> : null}
        </LivingCover>
        <p className={s.desc}>{Y2027_LINE}</p>
      </section>
    </main>
    <MainFooter />
  </div>;
}

/**
 * ④ 제목 「JUST ME?」(MAIN-05.1 [1]): 왼쪽 세로로 표지 높이 꽉(아래 → 위로 읽힘) · Archivo Black(표지 칸의 글꼴) · #5A74FF(MAIN-05.2 — 대비 4.5 넘게 조금 밝힘) · 사람을 가리지 않는 왼쪽 띠.
 * HTML(SVG 글자)이라 정지 그림 · 움직임 줄이기에도 그대로 있다. 지지직의 표지 전체 어긋남 장면(data-fx="shift")에는 같이 어긋나고 색이 갈라진다(CSS).
 */
const JUST = { pad: 26, size: 236, base: 214 } as const;
function JustMe() {
  return <svg className={s.just} viewBox="0 0 983 1452" aria-hidden="true" data-cover-title>
    <text x={-(1452 - JUST.pad)} y={JUST.base} transform="rotate(-90)" fontSize={JUST.size} textLength={1452 - 2 * JUST.pad} lengthAdjust="spacingAndGlyphs">JUST ME?</text>
  </svg>;
}

/** 벽의 세 장(시안 그대로: 기울기 · 테이프 자리). 라벨은 테스트 제목. */
const WALL: readonly { kind: CoverKind; test: 1 | 2 | 3; r: number; tapes: readonly ("L" | "T" | "R")[]; alt: string }[] = [
  { kind: "answerme", test: 1, r: -1.6, tapes: ["T", "R"], alt: "ANSWER ME! 마이크를 내민 가상 인물 콜라주 표지" },
  { kind: "leader", test: 2, r: 1.2, tapes: ["L", "T", "R"], alt: "ANSWER ME! 하늘에서 말을 거는 남자와 헤엄치는 붕어빵 리소 인쇄 표지" },
  { kind: "humor", test: 3, r: -0.9, tapes: ["L", "T"], alt: "ANSWER ME! 윙크하며 헤드셋 이어컵을 든 모나리자 표지" },
];
/**
 * 포스터 벽(MAIN-05 3 · 시안 the wall): 가로 스냅으로 한 장씩. 앞으로 나오는 장(on)은 넘기는 동안 가장 가까운 장을 따라가고,
 * WebGL은 스크롤이 멈춘 순간(scrollend — 없으면 140ms 조용하면) 가운데 장 하나에서만 돈다(옆 장은 정지 그림 — 맥락 하나).
 * 옆 장을 누르면 가운데로 오고, 가운데 장을 누르면 반응 뒤 그 테스트로. 좌우 화살표 키로도 넘긴다. 움직임 줄이기면 세 장 모두 정지 그림.
 */
function PosterWall({ onOpen }: { onOpen: (test: 1 | 2 | 3) => void }) {
  const track = useRef<HTMLDivElement>(null), cards = useRef<(HTMLElement | null)[]>([]);
  const [on, setOn] = useState(0), [live, setLive] = useState(0);
  const nearest = () => {
    const t = track.current; if (!t) return 0;
    const m = t.scrollLeft + t.clientWidth / 2; let b = 0, bd = Infinity;
    cards.current.forEach((c, k) => { if (!c) return; const d = Math.abs(c.offsetLeft + c.offsetWidth / 2 - m); if (d < bd) { bd = d; b = k; } });
    return b;
  };
  useEffect(() => {
    const t = track.current; if (!t) return;
    let raf = 0, quiet = 0;
    const settle = () => { clearTimeout(quiet); const k = nearest(); setOn(k); setLive(k); };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(() => { raf = 0; setOn(nearest()); });
      clearTimeout(quiet); quiet = window.setTimeout(settle, 140);
    };
    t.addEventListener("scroll", onScroll, { passive: true }); t.addEventListener("scrollend", settle);
    return () => { if (raf) cancelAnimationFrame(raf); clearTimeout(quiet); t.removeEventListener("scroll", onScroll); t.removeEventListener("scrollend", settle); };
  }, []);
  const go = (i: number) => {
    const t = track.current, c = cards.current[Math.max(0, Math.min(WALL.length - 1, i))]; if (!t || !c) return;
    t.scrollTo({ left: c.offsetLeft + c.offsetWidth / 2 - t.clientWidth / 2, behavior: reduced() ? "auto" : "smooth" });
  };
  return <div className={s.wall} data-main-wall>
    <div ref={track} className={s.track} data-wall-track
      onKeyDown={e => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); go(on + (e.key === "ArrowRight" ? 1 : -1)); } }}>
      {WALL.map((w, k) => <article key={w.kind} ref={el => { cards.current[k] = el; }} className={`${s.card} ${k === on ? s.on : ""}`} style={{ ["--r" as string]: `${w.r}deg` }} data-wall-card={w.test} data-wall-on={k === on ? "1" : "0"}>
        <LivingCover kind={w.kind} start={k === 0 ? "eager" : "near"} active={k === live} react={k === live} label={`ANSWER ME! ${COVER_LABELS[w.test]} 테스트${k === live ? " 시작하기" : ""}`} alt={w.alt}
          onPress={() => (k === live ? onOpen(w.test) : go(k))}>
          <span className={s.tag} aria-hidden="true">{COVER_LABELS[w.test]}</span>
          <i className={s.dim} aria-hidden="true" data-wall-dim />
        </LivingCover>
        {w.tapes.map(p => <i key={p} className={`${s.tape} ${s[`tape${p}`]}`} aria-hidden="true" data-wall-tape />)}
      </article>)}
    </div>
  </div>;
}

type Who = "unknown" | "guest" | "member";
type MenuItem = { label: string; data: string; href?: string; sub?: string };
/** 메뉴 묶음(§13 · 덕짱 「묶을 수 있는 것은 묶고 겹치지 않게」): 문의 = 카카오톡 채팅(SUPPORT_CHAT_URL). 로그아웃은 href 없는 칸(버튼). */
export function menuGroups(who: "guest" | "member"): MenuItem[][] {
  const ask: MenuItem[] = [{ label: "문의하기", data: "ask", href: SUPPORT_CHAT_URL, sub: "카카오톡" }];
  return who === "member"
    ? [[{ label: "내 기록", data: "record", href: MIRROR_APP_PATH }, { label: "내 서재", data: "library", href: "/me#reports" }], [{ label: "계정", data: "account", href: "/me" }, { label: "로그아웃", data: "logout" }], ask]
    : [[{ label: "로그인", data: "login", href: `${MIRROR_APP_PATH}?login=1` }], ask];
}
/**
 * 메뉴(§13 · FREE-01 §8 · MAIN-05.2 [5]): 오른쪽 위 ☰ 아래에 뜨는 작은 목록(글자 13px · 칸 40px) — 항목은 그대로. 바깥을 누르거나 Esc면 닫힌다.
 * 열 때마다 /auth/session으로 로그인 여부만 본다(메인 첫 화면에는 세션 요청 · 계정 코드를 싣지 않는다).
 * 회원 = 「내 기록 · 내 서재」 / 「계정 · 로그아웃」 / 「문의하기」, 로그인 전 = 「로그인」 / 「문의하기」(묶음 사이 가는 선).
 */
export function MenuSheet({ onClose }: { onClose: () => void }) {
  const [who, setWho] = useState<Who>("unknown"), [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let live = true;
    void fetch("/auth/session", { cache: "no-store" }).then(r => (r.ok ? r.json() : null)).then(d => { if (live) setWho(d?.status === "member" || d?.status === "needs_consent" ? "member" : "guest"); }, () => { if (live) setWho("guest"); });
    box.current?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    addEventListener("keydown", key);
    return () => { live = false; removeEventListener("keydown", key); };
  }, [onClose]);
  async function logout() {
    if (busy) return; setBusy(true);
    const r = await fetch("/auth/logout", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }).catch(() => null);
    setBusy(false);
    if (!r?.ok) return;
    if (typeof BroadcastChannel !== "undefined") { const c = new BroadcastChannel("gyeol-account"); c.postMessage("refresh"); c.close(); }
    setWho("guest");
  }
  const row = (i: MenuItem) => i.href
    ? <a key={i.data} className={s.menuRow} href={i.href} data-menu={i.data} {...(i.href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : null)}>{i.label}{i.sub ? <small>{i.sub}</small> : null}</a>
    : <button key={i.data} type="button" className={s.menuRow} disabled={busy} onClick={() => void logout()} data-menu={i.data}>{i.label}</button>;
  // 머리(.top) 안에 그린다: 목록은 ☰ 바로 아래(머리와 같이 움직여 광고 안내 카드가 위에 있어도 어긋나지 않는다), 막은 화면 전체(누르면 닫힘).
  return <>
    <div className={s.menuBack} onClick={onClose} aria-hidden="true" data-main-menu-back />
    <div ref={box} className={s.menu} role="dialog" aria-modal="true" aria-label="메뉴" tabIndex={-1} data-main-menu-sheet={who}>
      {who === "unknown" ? <div className={s.menuGroup} aria-busy="true"><span className={s.menuRow} /></div> : menuGroups(who).map(g => <div key={g[0].data} className={s.menuGroup}>{g.map(row)}</div>)}
    </div>
  </>;
}

/**
 * 사업자 정보(기존 BusinessFooter와 같은 항목 · 같은 표기 — 상호 · 주소 · 전화 · 이메일은 앞말 없이) — 펼치면 제목 없이 작은 글씨(11px)로 꽉 맞춰 이어 쓴다(MAIN-05.2 [4]). [앞말, 값].
 * 값 칸에 data-business-line(캡처에서 가린다). 한 문단 글 흐름이라 줄이 끝까지 찬다: 항목 사이 「 · 」 앞은 줄바꿈 없는 빈칸(줄 첫머리에 「·」가 오지 않게),
 * 번호 · 전화 · 이메일 같은 값은 한 덩어리(nowrap), 주소만 안에서 끊길 수 있다.
 */
const BUSINESS_ITEMS: readonly (readonly [string, string])[] = [
  ["", B.businessName], ["대표", B.representativeKo], ["사업자등록번호", B.businessRegistrationNumber], ["통신판매업 신고번호", B.mailOrderSalesRegistrationNumber],
  ["", B.businessAddressKo], ["", B.customerServicePhone], ["", B.supportContactEmail], ["호스팅서비스 제공자", B.hostingProvider],
];
const INSTAGRAM = <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1.1" fill="currentColor" stroke="none" /></svg>;
const KAKAO = <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M12 3C6.5 3 2 6.5 2 10.8c0 2.7 1.8 5 4.5 6.5L5.4 21l4.4-2.5c.7.1 1.4.2 2.2.2 5.5 0 10-3.5 10-7.9S17.5 3 12 3Z" /></svg>;
const glyph = (d: string) => <svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d={d} /></svg>;
/**
 * 메인 전체 푸터(FREE-01 §8 · MAIN-01 §15.1 · MAIN-05.2 [4]) — 이 화면에만. 글자는 11px(하한).
 *  ① 「사업자 정보 ▾」 한 줄(작은 글씨) — 펼치면 제목 없이 정보만 꽉 맞춰 이어 쓴다. MAIN-06 [6]: 법정 표시 항목(전자상거래법 제10조① · 시행령 제11조의4 · 시행규칙 제7조②)을
 *     줄 수보다 먼저 — 항목 8개(호스팅서비스 제공자 더함 — 법령 말, MAIN-06.1 [7]) + 공정위 「사업자정보 확인」 연결. 「전화 상담은 제공하지 않습니다.」는
 *     11px로는 3줄에 들어가지 않아(4줄) 여기서는 빼고 사업자 정보 화면(BusinessFooter)에만 둔다.
 *  ② 맨 아래 한 줄: 왼쪽 작게 줄인 SNS 아이콘(X · 인스타 · 스레드) + 카카오톡 채널 → 그 옆 「이용약관 · 개인정보처리방침」.
 * 「광고 설정」은 여기 없고 개인정보처리방침 맨 위 설정 칸에 있다(AdSettingsBox). AI 표기 · 결리포트 글자 · ©는 두지 않는다(AI 표기는 이용약관에).
 */
export function MainFooter() {
  const icons = [
    { key: "x", href: safeSocialUrl(SOCIAL_LINKS.x), label: "결리포트 X", icon: glyph(X_PATH) },
    { key: "instagram", href: safeSocialUrl(SOCIAL_LINKS.instagram), label: "결리포트 인스타그램", icon: INSTAGRAM },
    { key: "threads", href: safeSocialUrl(SOCIAL_LINKS.threads), label: "결리포트 스레드", icon: glyph(THREADS_PATH) },
    { key: "kakao", href: KAKAO_CHANNEL_URL, label: "결리포트 카카오톡 채널", icon: KAKAO },
  ];
  return <footer className={s.mf} data-main-footer>
    <details className={s.mfBiz} data-main-business>
      <summary>사업자 정보 <span aria-hidden="true">▾</span></summary>
      <p className={s.mfBizText}>
        {BUSINESS_ITEMS.map(([k, v], i) => <span key={v}>{i ? "\u00a0· " : null}<span className={v === B.businessAddressKo ? undefined : s.mfKeep} {...(v === B.customerServicePhone ? { "aria-label": `고객센터 ${v}` } : null)}>{k ? `${k} ` : null}<span data-business-line>{v}</span></span></span>)}
        {"\u00a0· "}<a href={FTC_BUSINESS_INFO_URL} target="_blank" rel="noopener noreferrer" className={s.mfKeep} data-ftc-link>사업자정보 확인</a>
      </p>
    </details>
    <div className={s.mfBase}>
      <nav className={s.mfIcons} aria-label="결리포트 소셜과 카카오톡 채널">
        {icons.map(i => i.href ? <a key={i.key} href={i.href} target="_blank" rel="noopener noreferrer" aria-label={i.label} className={s.mfIcon} data-social={i.key}>{i.icon}</a> : null)}
      </nav>
      <nav className={s.mfLinks} aria-label="정책 링크"><a href="/terms">이용약관</a><a href="/privacy"><b>개인정보처리방침</b></a></nav>
    </div>
  </footer>;
}
