"use client";
/**
 * 뒤 별(MAIN-05 [4] — 메인 MainHub에서 뺀 공용 부품): y2027 시안의 별 120개 · 같은 씨앗. 은하 없음.
 * 메인과 검은 바탕 mirror 화면(소개 · 질문 · 단어 · 기록 · 친구 흐름 · 로그인)에 화면마다 하나. 화면이 숨으면 멈추고, 움직임 줄이기면 한 번만 그린다.
 * 크기는 캔버스 자신의 칸(className이 정한다 — 메인은 화면 고정, mirror는 뿌리 칸을 덮음).
 * dim = 글 많은 화면(기록 · 결과 · 소개 · 질문 · 단어 — MAIN-05.1 [4])은 밝기 50%(캔버스 불투명도만 — 그리는 별은 같다).
 */
import { useEffect, useRef } from "react";

export function Stars({ className, dim = false }: { className: string; dim?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current, x = c?.getContext("2d");
    if (!c || !x) return;
    let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const stars = Array.from({ length: 120 }, () => ({ x: rnd(), y: rnd(), r: rnd() * 1.1 + 0.2, p: rnd() * 6.3, s: 0.4 + rnd() * 1.5 }));
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0, W = 0, H = 0;
    const size = () => { const d = Math.min(2, devicePixelRatio || 1); W = c.clientWidth || innerWidth; H = c.clientHeight || innerHeight; c.width = W * d; c.height = H * d; x.setTransform(d, 0, 0, d, 0, 0); };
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
  return <canvas ref={ref} className={className} style={{ opacity: dim ? 0.5 : 1, transition: "opacity .4s" }} aria-hidden="true" data-stars data-stars-dim={dim ? "" : undefined} />;
}
