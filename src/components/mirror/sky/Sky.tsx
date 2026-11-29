"use client";
/**
 * 하늘 한 장(공통 틀 캔버스): 모든 화면 뒤에 하나만 두고, 화면 전환은 이 캔버스의 상태 변화(카메라)로 만든다(SPEC 「연출」).
 * D2: 어둠 → 첫 빛 → 답마다 빛이 모임 → 17문항마다 단계(구름 · 빅뱅 섬광 · 첫 별들 · 성운) → 은하 탄생 → 하늘. 나만 아는 나 빛무리 층.
 * 별은 작은 사각 점(또렷하게), 번진 큰 빛 덩어리는 없다. 동작 줄이기면 움직임 없이 같은 그림을 정지로 그린다.
 */
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import { galaxyParams, galaxyStars, innerHalo, paintGlow, starRgb, type Star } from "../../../lib/mirror/galaxy";
import { hash32, seededRandom } from "../../../lib/mirror/hash";
import s from "../mirror.module.css";

export type SkyPhase = "dark" | "light" | "build" | "birth" | "home";
export type SkyHandle = {
  /** 답 하나: 빛 한 줄기가 모인 순간(strong = 끝 점). */ pulse(strong: boolean): void;
  /** ← 뒤로: 방금 모인 빛이 빠져나감. */ unpulse(): void;
  /** 은하 탄생(짧게 = 두 번째부터). 끝나면 onDone. */ birth(short: boolean, onDone: () => void): void;
  /** 탄생 연출을 바로 끝낸다(누르면 건너뛰기). */ skip(): void;
  /** 모이는 곳(화면 좌표). */ core(): [number, number];
};
type Props = { phase: SkyPhase; seed: number; answered: number; total?: number; halo: boolean };
type Dot = Star & { css: string };


export const Sky = forwardRef<SkyHandle, Props>(function Sky({ phase, seed, answered, total = 85, halo }, ref) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const params = useMemo(() => galaxyParams(seed), [seed]);
  const stars = useMemo<Dot[]>(() => galaxyStars(params, 5, 1100).map(x => ({ ...x, css: starRgb(x, params.color) })), [params]);
  const haloDots = useMemo<Dot[]>(() => innerHalo(params).map(x => ({ ...x, css: starRgb(x, params.color) })), [params]);
  const field = useMemo(() => { const r = seededRandom(hash32("mirror-field")); return Array.from({ length: 260 }, () => ({ x: r(), y: r(), a: 0.15 + r() * 0.5, w: r() < 0.08 ? 1.2 : 0.7, tw: r() * 6.28 })); }, []);
  const st = useRef({ phase, answered, total, halo, pulse: 0, born: phase === "home" ? 1 : 0, birthStart: 0, birthDur: 3600, onBorn: null as null | (() => void), haloA: halo ? 1 : 0, light: phase === "dark" ? 0 : 1, flash: 0, lastStage: Math.floor(answered / 17) });
  const reduce = typeof window !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    const k = st.current, stage = Math.floor(answered / 17);
    // 34문항 = 빅뱅: 짧은 섬광 한 번(앞으로 갈 때만).
    if (stage === 2 && k.lastStage === 1 && phase === "build") k.flash = 1;
    Object.assign(k, { phase, answered, total, halo, lastStage: stage });
    if (phase === "home") k.born = 1;
    // 어둠(첫 그림)에서 곧바로 은하가 있는 화면으로 오면(계정 → 15문항 · 바뀐 질문) 빛을 켠다 — 없으면 은하가 안 그려진다.
    if ((phase === "light" || phase === "home") && k.light === 0) k.light = 0.0001;
  }, [phase, answered, total, halo]);

  useImperativeHandle(ref, () => ({
    pulse: strong => { st.current.pulse = Math.max(st.current.pulse, strong ? 1 : 0.55); },
    unpulse: () => { st.current.pulse = -0.6; },
    birth: (short, onDone) => {
      const k = st.current;
      if (reduce) { k.born = 1; onDone(); return; }
      k.birthStart = performance.now(); k.birthDur = short ? 1400 : 3600; k.onBorn = onDone;
    },
    skip: () => { const k = st.current; if (k.onBorn) { k.born = 1; k.birthStart = 0; const f = k.onBorn; k.onBorn = null; f(); } },
    core: () => { const el = canvas.current; return el ? [el.clientWidth / 2, el.clientHeight * coreY(st.current.phase)] : [innerWidth / 2, innerHeight * 0.4]; },
  }), [reduce]);

  useEffect(() => {
    const el = canvas.current!, ctx = el.getContext("2d")!;
    let raf = 0, last = performance.now(), alive = true;
    const resize = () => { const d = Math.min(2, devicePixelRatio || 1); el.width = el.clientWidth * d; el.height = el.clientHeight * d; ctx.setTransform(d, 0, 0, d, 0, 0); };
    resize(); addEventListener("resize", resize);
    const frame = (now: number) => {
      const k = st.current, dt = Math.min(64, now - last); last = now;
      const W = el.clientWidth, H = el.clientHeight;
      // 상태 진행(천천히 멈추는 움직임)
      if (k.light > 0 && k.light < 1) k.light = Math.min(1, k.light + dt / 1500);
      k.pulse += (0 - k.pulse) * Math.min(1, dt / 260);
      k.flash = Math.max(0, k.flash - dt / 420);
      k.haloA += ((k.halo ? 1 : 0) - k.haloA) * Math.min(1, dt / 900);
      if (k.onBorn && k.birthStart) {
        k.born = Math.min(1, (now - k.birthStart) / k.birthDur);
        if (k.born >= 1) { const f = k.onBorn; k.onBorn = null; k.birthStart = 0; f(); }
      }
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
      // 먼 별(배경): 작고 또렷하게, 아주 천천히 반짝임
      const fieldA = k.phase === "dark" ? 0.25 : 1;
      for (const f of field) { ctx.globalAlpha = f.a * fieldA * (reduce ? 1 : 0.8 + 0.2 * Math.sin(now / 1400 + f.tw)); ctx.fillStyle = "#fff"; ctx.fillRect(f.x * W, f.y * H, f.w, f.w); }
      ctx.globalAlpha = 1;
      if (k.light > 0) drawGalaxy(ctx, k, W, H, now);
      if (k.flash > 0) { ctx.globalAlpha = k.flash * 0.35; ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
      if (alive && !reduce) raf = requestAnimationFrame(frame);
    };
    const drawGalaxy = (c: CanvasRenderingContext2D, k: typeof st.current, W: number, H: number, now: number) => {
      const cx = W / 2, cy = H * coreY(k.phase), unit = Math.min(W, H);
      const done = Math.min(1, k.answered / k.total), born = k.phase === "home" ? 1 : k.born;
      const stage = Math.floor(k.answered / 17);
      // 모인 빛의 양: 지금까지 답한 만큼의 별(탄생 뒤에는 전부)
      const n = born > 0 ? stars.length : Math.max(6, Math.round(stars.length * done));
      // 구름 → 제자리: 51 첫 별들 0.2, 68 성운 0.4, 탄생 0.4 → 1
      const pre = stage >= 4 ? 0.4 : stage >= 3 ? 0.2 : 0;
      const t = born > 0 ? pre + (1 - pre) * easeInOut(born) : pre;
      const swirl = (1 - t) * 2.2 + (reduce ? 0 : now / 90000);
      const radius = unit * (k.phase === "home" ? 0.27 : 0.12 + 0.12 * done + 0.06 * born) * (1 + Math.max(0, k.pulse) * 0.04);
      const glow = 0.75 + Math.max(-0.3, k.pulse) * 0.35 * (k.phase === "build" ? 1 : 0);
      const cs = Math.cos(swirl), sn = Math.sin(swirl);
      for (let i = 0; i < n; i++) {
        const p = stars[i];
        const x0 = p.cx + (p.x - p.cx) * t, y0 = p.cy + (p.y - p.cy) * t;
        const x = cx + (x0 * cs - y0 * sn) * radius, y = cy + (x0 * sn + y0 * cs) * radius;
        c.globalAlpha = Math.min(1, p.alpha * glow * k.light); c.fillStyle = t < 0.3 ? "#fff" : p.css;
        c.fillRect(x - p.size / 2, y - p.size / 2, p.size, p.size);
      }
      // 밝은 중심의 빛번짐: 탄생과 함께 켜진다(은하 계산 하나 — 카드 · 미리보기와 같은 값).
      if (born > 0) paintGlow(c, params, { x: cx, y: cy, radius, alpha: easeInOut(born) * k.light });
      if (k.haloA > 0.01) for (const p of haloDots) { c.globalAlpha = p.alpha * k.haloA; c.fillStyle = p.css; c.fillRect(cx + p.x * radius - 0.3, cy + p.y * radius - 0.3, p.size, p.size); }
      // 첫 빛 · 모이는 곳: 작은 점 몇 개의 밀도로(번진 덩어리 없음)
      if (born < 1) for (let j = 0; j < 14; j++) {
        const a = j * 2.4 + now / 2400, rr = (j % 5) * 0.9;
        c.globalAlpha = (0.9 - j * 0.05) * k.light; c.fillStyle = "#fff"; c.fillRect(cx + Math.cos(a) * rr - 0.7, cy + Math.sin(a) * rr - 0.7, 1.4, 1.4);
      }
      c.globalAlpha = 1;
    };
    raf = requestAnimationFrame(frame);
    // 동작 줄이기: 상태가 바뀔 때만 다시 그린다.
    const redraw = reduce ? window.setInterval(() => frame(performance.now()), 500) : 0;
    return () => { alive = false; cancelAnimationFrame(raf); clearInterval(redraw); removeEventListener("resize", resize); };
  }, [stars, haloDots, field, reduce, params]);

  return <canvas ref={canvas} className={s.gl} aria-hidden="true" data-sky-phase={phase} />;
});

const coreY = (phase: SkyPhase) => (phase === "home" ? 0.42 : phase === "build" ? 0.3 : 0.4);
const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
