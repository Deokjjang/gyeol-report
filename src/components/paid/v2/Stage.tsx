"use client";
/**
 * 책 무대(클라이언트 섬 하나): 글은 서버가 다 그려 두고, 여기서는 움직임 · 3D · 진단만 붙인다.
 *  - 등장(.rv → data-in, 스프링) · 장 목차 표시 · 숫자 올라가기 · 하이라이트 깊이(--d) · 표지 열림(--open). 「동작 줄이기」면 하나도 켜지 않는다.
 *  - 3D: 첫 글(performance mark 'book-first-text') 뒤 한가할 때 engine(과 three)을 동적 import. ?tier=high|mid|low|off 로 등급 고정.
 *    지금 장면 + 다음 장면만 엔진에 알린다(data-scene 구역). 20초 입력 없음 · 탭 숨김이면 멈춘다.
 *  - gl={false}(신년운 — MAT-3.2 결정: 표지 WebGL 하나만): 3D 엔진 · three를 불러오지 않는다(등급 off · 「3D 없음」). 등장 · 목차 · 진단은 그대로.
 *  - 진단: window.__bookV2(등급 · fps · DPR · 장면 · 첫 글 ms · three 불러오기 ms · 등급 내림 기록). ?diag=1이면 화면 구석에 미터.
 *    책 시험 서버(pnpm paid:trial)는 같은 값을 .cache/paid/v2/diag/에 남긴다(scripts/dev/paid-trial-lib.ts의 기록 스크립트가 이 객체를 읽는다).
 */
import { useEffect, useState } from "react";
import s from "./book.module.css";
import { diagText, IDLE_MS, pickScenes, type BookDiag } from "../../../lib/paid/v2/stage";
import type { Tier } from "../../../lib/mirror/render/quality";
import type { Engine } from "./engine/engine";
import type { LiveKey } from "./engine/scenes";

declare global { interface Window { __bookV2?: BookDiag } }

const LIVE_ATTR: Readonly<Record<LiveKey, string>> = { s3: "data-gl-s3", s4: "data-gl-s4", s6: "data-gl-s6" };
const easeOut = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

/** fate = 3D 무대의 운명 카드 이름(종합 BookV2만 — 3D 없는 신년운(gl={false})은 넘기지 않는다). */
export function Stage({ seed, fate, gl = true }: { seed: number; fate?: { name: string; numeral: string }; gl?: boolean }) {
  const [diag, setDiag] = useState<string | null>(null);
  const name = fate?.name ?? "", numeral = fate?.numeral ?? "";

  useEffect(() => {
    const root = document.querySelector<HTMLElement>("[data-book]");
    const canvas = root?.querySelector<HTMLCanvasElement>("#book-gl");
    if (!root || (gl && !canvas)) return; // 3D 없는 책(gl={false})은 캔버스를 두지 않는다
    const q = new URLSearchParams(location.search);
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tq = q.get("tier");
    const forced: Tier | null = tq === "high" || tq === "mid" || tq === "low" ? tq : null;
    const t0 = performance.now();
    const ft = performance.getEntriesByName("book-first-text")[0];
    const D: BookDiag = { tier: "off", webgl: false, fps: 0, dpr: Math.round((devicePixelRatio || 1) * 100) / 100, scene: "-", firstText: ft ? Math.round(ft.startTime) : null, threeLoad: null, drops: [], paused: false, reduce, off: null, ua: navigator.userAgent };
    window.__bookV2 = D;
    let engine: Engine | null = null, dead = false;
    const cleanup: (() => void)[] = [];
    const on = <K extends keyof WindowEventMap>(t: EventTarget, k: K | string, f: (e: Event) => void, o?: AddEventListenerOptions) => { t.addEventListener(k, f, o); cleanup.push(() => t.removeEventListener(k, f, o)); };

    /* 등장 · 숫자 · 목차 */
    const rvSel = `.${CSS.escape(s.rv)}`;
    const countUp = (el: Element) => {
      for (const c of el.querySelectorAll<HTMLElement>("[data-count]")) {
        const n = Number(c.dataset.count), start = performance.now();
        const step = (now: number) => { const k = easeOut((now - start) / 1100); c.textContent = String(Math.round(n * k)); if (k < 1) requestAnimationFrame(step); };
        c.textContent = "0"; requestAnimationFrame(step);
      }
    };
    if (!reduce) {
      const rvs = [...root.querySelectorAll<HTMLElement>(rvSel)];
      // data-rv: 등장 연출을 받는 틀 표시(3D가 「틀이 보일 때」만 그리게 — scenes.ts frameShown).
      for (const el of rvs) { el.dataset.rv = ""; const r = el.getBoundingClientRect(); if (r.top < innerHeight && r.bottom > 0) el.dataset.in = ""; }
      root.dataset.motion = "on"; root.dataset.scrub = "on";
      const io = new IntersectionObserver(es => es.forEach(e => {
        if (!e.isIntersecting) return;
        const el = e.target as HTMLElement; el.dataset.in = ""; countUp(el); io.unobserve(el);
        settle(); // 틀이 미끄러져 들어오는 동안(1.1초) 멈춘 한 컷 등급도 3D를 틀 자리에 맞춰 다시 그린다(R-1.1 D).
      }), { rootMargin: "0px 0px -8% 0px" });
      rvs.forEach(el => { if (!("in" in el.dataset)) io.observe(el); });
      cleanup.push(() => io.disconnect());
    }
    const nav = root.querySelector<HTMLElement>("nav");
    const navIo = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting || !nav) return;
      const n = (e.target as HTMLElement).dataset.ch;
      nav.querySelectorAll<HTMLElement>("[data-nav]").forEach(a => { if (a.dataset.nav === n) { a.dataset.on = ""; nav.scrollTo({ left: a.offsetLeft - 16, behavior: reduce ? "auto" : "smooth" }); } else delete a.dataset.on; });
    }), { rootMargin: "-45% 0px -50% 0px" });
    root.querySelectorAll("[data-ch]").forEach(el => navIo.observe(el));
    cleanup.push(() => navIo.disconnect());

    /* 스크롤: 표지 열림 · 하이라이트 깊이 · 장면 */
    const cover = root.querySelector<HTMLElement>("[data-cover]");
    const hls = [...root.querySelectorAll<HTMLElement>('[data-gl="s2-card"]')];
    const zones = [...root.querySelectorAll<HTMLElement>("[data-scene]")];
    let raf = 0;
    const frame = () => {
      raf = 0;
      const H = innerHeight;
      if (!reduce) {
        if (cover) cover.style.setProperty("--open", Math.min(1, Math.max(0, scrollY / (H * 0.7))).toFixed(3));
        for (const el of hls) {
          const r = el.getBoundingClientRect();
          if (r.bottom < -H || r.top > 2 * H) continue;
          el.style.setProperty("--d", Math.min(1, Math.max(-1, (r.top + r.height / 2 - H / 2) / (H / 2))).toFixed(3));
        }
      }
      const { cur, next } = pickScenes(zones.map(z => { const r = z.getBoundingClientRect(); return { scene: z.dataset.scene ?? "", top: r.top, bottom: r.bottom }; }), H / 2);
      D.scene = cur ?? (next ? `- → ${next}` : "-");
      engine?.setScenes(cur, next);
      engine?.invalidate();
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
    frame();

    /* 쉼(20초 · 탭 숨김) */
    let last = performance.now();
    const wake = () => { last = performance.now(); if (D.paused && !document.hidden) { D.paused = false; engine?.setActive(true); } engine?.invalidate(); };
    // 잠깐 매 프레임 다시 그리기(클릭 · 등장 연출 · 3D 시작 직후). 이어서 불리면 끝만 늘린다(줄 하나).
    let settleUntil = 0, settling = false;
    const settle = () => {
      settleUntil = performance.now() + 1300;
      if (settling) return;
      settling = true;
      const step = () => { engine?.invalidate(); if (!dead && performance.now() < settleUntil) requestAnimationFrame(step); else settling = false; };
      requestAnimationFrame(step);
    };
    on(window, "scroll", () => { wake(); kick(); }, { passive: true });
    on(window, "resize", () => { wake(); kick(); });
    for (const k of ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"]) on(window, k, wake, { passive: true });
    on(window, "click", () => { wake(); settle(); });
    on(window, "pointerup", () => { wake(); settle(); });
    on(root, "book-input", wake);
    on(document, "visibilitychange", () => {
      if (document.hidden) { D.paused = true; engine?.setActive(false); } else wake();
    });
    const idle = setInterval(() => { if (!D.paused && performance.now() - last > IDLE_MS) { D.paused = true; engine?.setActive(false); } }, 1000);
    cleanup.push(() => clearInterval(idle));

    /* 3D */
    const live = (k: LiveKey, onoff: boolean) => { const a = LIVE_ATTR[k]; if (onoff ? root.getAttribute(a) !== "live" : root.hasAttribute(a)) { if (onoff) root.setAttribute(a, "live"); else root.removeAttribute(a); } };
    const off = (why: string) => {
      D.tier = "off"; D.webgl = false; D.off = why; D.drops.push({ t: (performance.now() - t0) / 1000, to: "off", why });
      root.dataset.gl = "off"; (Object.keys(LIVE_ATTR) as LiveKey[]).forEach(k => live(k, false)); engine = null;
    };
    const start = async () => {
      if (dead) return;
      if (!gl) { off("3D 없음(신년운 — 표지 WebGL 하나만)"); return; }
      if (tq === "off") { off("?tier=off"); return; }
      const a = performance.now();
      try {
        const { startEngine } = await import("./engine/engine");
        const e = await startEngine({
          canvas: canvas!, root, seed, reduce, forced, fate: { name, numeral },
          hooks: {
            onTier: (t, why) => { D.tier = t; D.drops.push({ t: (performance.now() - t0) / 1000, to: t, why }); },
            onLive: live,
            onFps: f => { D.fps = f; },
            onOff: off,
            onFirstFrame: () => { root.dataset.gl = "on"; D.webgl = true; },
          },
        });
        D.threeLoad = Math.round(performance.now() - a);
        if (!e) return;
        if (dead) { e.dispose(); return; }
        engine = e; D.dpr = e.dpr;
        frame(); settle();
      } catch (err) { off(`불러오기 실패 ${(err as Error).message}`); }
    };
    const ric = (window as Window & { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    requestAnimationFrame(() => { if (ric) ric(() => void start(), { timeout: 1200 }); else setTimeout(() => void start(), 300); });

    /* 진단 미터 */
    if (q.get("diag") === "1") {
      const tick = setInterval(() => { if (engine) D.dpr = engine.dpr; setDiag(diagText(D)); }, 500);
      cleanup.push(() => clearInterval(tick));
    }

    return () => {
      dead = true; cancelAnimationFrame(raf); cleanup.forEach(f => f());
      engine?.dispose(); engine = null;
    };
  }, [seed, name, numeral, gl]);

  return diag ? <div className={s.diag} aria-hidden="true">{diag}</div> : null;
}
