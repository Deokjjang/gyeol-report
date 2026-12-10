"use client";
/**
 * 새 메인(MAIN-01 §1 · §8 · §9 · §12 · MAIN-02 2): 정식 공개 "/" · 숨은 공개 /start.
 *  - 맨 위: 원래 로고 + 내 계정(메인에만) — 스크롤하면 같이 올라가 사라진다. 칩 바(리퀴드 글래스)만 위에 붙고, 스크롤에 따라 현재 칩이 옮겨 간다.
 *  - 순서: 심리 · 성향(ANSWER ME! 표지 + 테이프 라벨) → 넉넉한 여백 + 가운데 흐린 문장 → 2027 표지(「2027」 깃발 글자만) → 「모든 리포트 보기」 → 사업자 정보 · 광고 설정.
 *  - 표지마다 아래 오른쪽에 작게 「*AI 생성 이미지 · 가상인물」(§11). 표지 안에 결리포트 로고는 넣지 않는다.
 *  - 배경은 검정 + 별(은하 없음). 움직임 줄이기면 별도 멈춘다.
 *  - 2027을 누르면 비트 드롭 → 연결 주소(Y2027_HREF)가 비어 있으면 「곧 열려요」, 차 있으면 그 주소로.
 */
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { LivingCover } from "./LivingCover";
import { Wordmark } from "../mirror/Wordmark";
import { Footer } from "../mirror/Footer";
import MetaSettingsLink from "../analytics/MetaSettingsLink";
import { useHideSiteFooter } from "../mirror/siteFooter";
import { MIRROR_APP_PATH } from "../../lib/mirror/gate";
import { MIND_LINE } from "../../lib/mirror/meta";
import { Y2027_HREF } from "../../lib/mirror/mainLinks";
import s from "./main.module.css";
import m from "../mirror/mirror.module.css";

const SECTIONS = [{ id: "mind", label: "심리·성향" }, { id: "y2027", label: "2027 신년운" }] as const;
type SectionId = typeof SECTIONS[number]["id"];
export const MAIN_BRIDGE = ["사주와 자미두수, 타로와 MBTI로", "나를 더 깊이 읽어 보세요"] as const;
export const Y2027_LINE = "2027 신년운 · 한 해의 흐름을 미리 읽어 보는 리포트";
export const AI_NOTE = "*AI 생성 이미지 · 가상인물";
export const ANSWER_ME_LABEL = "나 회피형이야?";
export const SOON = "곧 열려요";
const reduced = () => typeof window !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** 뒤 별(y2027 시안의 별 120개 · 같은 씨앗). 은하 없음. 화면이 숨으면 멈추고, 움직임 줄이기면 한 번만 그린다. */
function Stars() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current, x = c?.getContext("2d");
    if (!c || !x) return;
    let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const stars = Array.from({ length: 120 }, () => ({ x: rnd(), y: rnd(), r: rnd() * 1.1 + 0.2, p: rnd() * 6.3, s: 0.4 + rnd() * 1.5 }));
    const still = reduced();
    let raf = 0, W = 0, H = 0;
    const size = () => { const d = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; c.width = W * d; c.height = H * d; x.setTransform(d, 0, 0, d, 0, 0); };
    const draw = (now: number) => {
      raf = 0; const t = now / 1000;
      x.clearRect(0, 0, W, H); x.fillStyle = "#fff";
      for (const st of stars) { x.globalAlpha = still ? 0.5 : 0.15 + 0.6 * Math.abs(Math.sin(t * st.s + st.p)); x.beginPath(); x.arc(st.x * W, st.y * H, st.r, 0, 6.29); x.fill(); }
      x.globalAlpha = 1;
      if (!still && !document.hidden) raf = requestAnimationFrame(draw);
    };
    const go = () => { if (!raf) raf = requestAnimationFrame(draw); };
    const onVis = () => { if (!document.hidden && !still) go(); };
    const onResize = () => { size(); go(); };
    size(); go();
    addEventListener("resize", onResize); document.addEventListener("visibilitychange", onVis);
    return () => { if (raf) cancelAnimationFrame(raf); removeEventListener("resize", onResize); document.removeEventListener("visibilitychange", onVis); };
  }, []);
  return <canvas ref={ref} className={s.stars} aria-hidden="true" />;
}

export function MainHub() {
  const router = useRouter();
  useHideSiteFooter();
  const [at, setAt] = useState<SectionId>("mind"), [soon, setSoon] = useState(false);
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
  const toMind = () => { window.setTimeout(() => router.push(MIRROR_APP_PATH), reduced() ? 0 : 320); };
  const to2027 = () => {
    if (Y2027_HREF) { window.setTimeout(() => location.assign(Y2027_HREF), reduced() ? 0 : 320); return; }
    setSoon(true); clearTimeout(soonTimer.current); soonTimer.current = window.setTimeout(() => setSoon(false), 2000);
  };

  return <div className={s.hub} data-mirror-main>
    <Stars />
    <header className={s.top}>
      <Wordmark size="sm" />
      <a className={s.acct} href="/me" aria-label="내 계정" data-main-account>
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="6.2" r="3.2" fill="none" stroke="currentColor" strokeWidth="1.4" /><path d="M2.8 16c.8-3.2 3.3-5 6.2-5s5.4 1.8 6.2 5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg>
      </a>
    </header>
    <nav ref={bar} className={s.chap} aria-label="섹션" data-main-chips>
      {SECTIONS.map(x => <button key={x.id} ref={el => { chips.current[x.id] = el; }} type="button" className={`${s.chip} ${at === x.id ? s.chipOn : ""}`} aria-current={at === x.id ? "true" : undefined} onClick={() => jump(x.id)} data-main-chip={x.id}>{x.label}</button>)}
    </nav>
    <main className={s.body}>
      <section id="mind" className={s.sec} aria-label="심리·성향">
        <LivingCover kind="answerme" start="eager" label="ANSWER ME! 나에 대한 인터뷰 시작하기" alt="ANSWER ME! 마이크를 내민 가상 인물 콜라주 표지" onPress={toMind}>
          <span className={s.tag} aria-hidden="true">{ANSWER_ME_LABEL}</span>
        </LivingCover>
        <p className={s.ai}>{AI_NOTE}</p>
        <p className={s.desc}>{MIND_LINE}</p>
      </section>
      <div className={s.kw}><i aria-hidden="true" /><p>{MAIN_BRIDGE[0]}<br />{MAIN_BRIDGE[1]}</p></div>
      <section id="y2027" className={s.sec} aria-label="2027 신년운">
        <LivingCover kind="y2027" start="near" label="2027 신년운 표지" alt="2027 신년운 — 갓과 선글라스를 쓴 가상 인물과 빨간 양 캐릭터 표지" onPress={to2027}>
          {soon ? <span className={s.soon} role="status" data-y2027-soon>{SOON}</span> : null}
        </LivingCover>
        <p className={s.ai}>{AI_NOTE}</p>
        <p className={s.desc}>{Y2027_LINE}</p>
      </section>
      <a className={s.all} href="/products" data-main-products>모든 리포트 보기 →</a>
    </main>
    <div className={s.foot}><Footer kind="full" /><MetaSettingsLink className={m.footerAd} /></div>
  </div>;
}
