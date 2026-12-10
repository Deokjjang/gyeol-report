"use client";

/**
 * 단어 별하늘(MAIN-03 11): 검정 별하늘 위에 리퀴드 글래스 낱말 — 화면에 들어오면 낱말이 아래에서 떠올라 자리 잡고, 별이 반짝이고,
 * 싱크로율 숫자가 그 위에서 0부터 세어 올라간다. 친구 결과 · 친구 마지막 화면 · 주인 기록의 낱말 칸이 같이 쓴다.
 * 별은 Canvas2D 한 장(three.js 없음) — 화면 밖 · 탭 숨김이면 멈추고, 초당 30장. 움직임 줄이기면 별 · 낱말 · 숫자 모두 정지(처음부터 다 보임).
 * 서버 그림(SSR) · 스크립트 전에는 숫자 · 낱말이 다 보이는 정지 상태 — 움직임은 붙은 뒤(layout effect)에만 건다:
 * data-motion="armed"(화면 밖: 낱말 · 숫자 숨김) → 화면에 35% 들어오면 "on"(떠오름 · 세기). 이 속성은 React가 그리지 않는다(효과가 직접 단다).
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import s from "./mirror.module.css";

export type SkyWord = { label: string; count?: number };
export type SkyGroup = { key: string; title?: string; words: readonly SkyWord[] };

const RISE_GAP_MS = 140, COUNT_MS = 1200, FRAME_MS = 1000 / 30, MAX_STARS = 260;
const reduced = () => typeof window !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** 같은 seed면 같은 별자리(캡처 비교가 흔들리지 않게). */
function stars(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const rnd = () => { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return Array.from({ length: MAX_STARS }, () => {
    const big = rnd() < 0.08;
    return { x: rnd(), y: rnd(), r: big ? 1.1 + rnd() * 0.7 : 0.35 + rnd() * 0.6, a: big ? 0.75 + rnd() * 0.25 : 0.25 + rnd() * 0.5, sp: 0.6 + rnd() * 1.8, ph: rnd() * Math.PI * 2, big };
  });
}

function useStars(ref: React.RefObject<HTMLCanvasElement | null>, seed: string) {
  useEffect(() => {
    const cv = ref.current, ctx = cv?.getContext("2d");
    if (!cv || !ctx) return;
    const list = stars(seed), still = reduced();
    let w = 0, h = 0, n = 0, raf = 0, last = 0, seen = false;
    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < n; i++) {
        const p = list[i], a = still ? p.a : p.a * (0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t / 1000 * p.sp + p.ph)));
        if (p.big) { ctx.fillStyle = `rgba(200,220,255,${a * 0.18})`; ctx.beginPath(); ctx.arc(p.x * w, p.y * h, p.r * 3.2, 0, Math.PI * 2); ctx.fill(); }
        ctx.fillStyle = `rgba(255,255,255,${a})`; ctx.beginPath(); ctx.arc(p.x * w, p.y * h, p.r, 0, Math.PI * 2); ctx.fill();
      }
    };
    const size = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = cv.clientWidth; h = cv.clientHeight;
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      n = Math.max(40, Math.min(MAX_STARS, Math.round(w * h / 1400)));
      draw(performance.now());
    };
    const tick = (t: number) => { raf = 0; if (t - last >= FRAME_MS) { last = t; draw(t); } loop(); };
    const loop = () => { if (!still && seen && !document.hidden && !raf) raf = requestAnimationFrame(tick); };
    const stop = () => { if (raf) cancelAnimationFrame(raf); raf = 0; };
    const ro = new ResizeObserver(size); ro.observe(cv);
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) loop(); else stop(); });
    io.observe(cv);
    const vis = () => (document.hidden ? stop() : loop());
    document.addEventListener("visibilitychange", vis);
    size();
    return () => { stop(); ro.disconnect(); io.disconnect(); document.removeEventListener("visibilitychange", vis); };
  }, [ref, seed]);
}

/** 화면에 처음 들어올 때 0 → 값(끝으로 갈수록 느리게). 돌기 전 · 끝난 뒤는 값 그대로. */
function useCount(to: number | null, run: boolean): number | null {
  const [v, setV] = useState<number | null>(null), [done, setDone] = useState(false);
  useEffect(() => {
    if (!run || to === null) return;
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / COUNT_MS);
      if (p >= 1) { setDone(true); return; }
      setV(Math.round(to * (1 - (1 - p) ** 3)));
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to, run]);
  return run && !done ? v ?? 0 : to;
}

export function WordSky({ groups, agree, label, seed }: { groups: readonly SkyGroup[]; agree: number | null; label: string; seed: string }) {
  const box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null);
  const [on, setOn] = useState(false);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || reduced()) return;
    el.dataset.motion = "armed";
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { el.dataset.motion = "on"; setOn(true); io.disconnect(); } }, { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useStars(cv, seed);
  const shown = useCount(agree, on);
  let i = 0;
  return <div ref={box} className={s.sky} data-word-sky>
    <canvas ref={cv} className={s.skyStars} aria-hidden="true" />
    {agree !== null ? <p className={s.skyNum} data-agreement={agree}>
      <small>{label}</small>
      <b aria-hidden="true">{shown}<small>%</small></b>
      <span className={s.srOnly}>{agree}%</span>
    </p> : null}
    {groups.map(g => <div key={g.key} className={s.skyGroup} data-sky-group={g.key}>
      {g.title ? <h4>{g.title}</h4> : null}
      <div className={s.skyWords}>{g.words.length
        ? g.words.map(w => <span key={w.label} className={s.glass} style={{ ["--d" as string]: `${200 + RISE_GAP_MS * i++}ms` }}>{w.label}{w.count ? <small>×{w.count}</small> : null}</span>)
        : <span className={s.skyNone}>없음</span>}</div>
    </div>)}
  </div>;
}
