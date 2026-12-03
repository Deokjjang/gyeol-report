"use client";
/**
 * 내 측정 하늘의 2D 대체(WebGL이 없거나 컨텍스트가 끊겼을 때 — SkyCanvas가 고른다. 보통은 render/scene.ts가 같은 연출을 3D로).
 * 어둠 → 첫 빛 → 빅뱅 → 답마다 빛이 모임 → 17문항마다 단계(19.3: 성운 · 첫 별 · 별 무리 · 은하 · 거대 은하) → 은하 탄생 → 하늘. 나만 아는 나 빛무리 층.
 * 섬광(19.4)은 은하 자리의 둥근 빛 한 번(화면 전체를 덮지 않음) · 동작 줄이기면 없다. 색은 답 색(19.3, withPalette).
 * 별은 둥근 점(arc, 네모 점 없음 — REDESIGN-01 0장 1번). 동작 줄이기면 움직임 없이 같은 그림을 정지로 그린다.
 */
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import { galaxyParams, innerHalo, paintGlow, type Star } from "../../../lib/mirror/galaxy";
import { growthCross, growthGlowAlpha, growthStars, withPalette, type Palette } from "../../../lib/mirror/growth";
import { hash32, seededRandom } from "../../../lib/mirror/hash";
import s from "../mirror.module.css";

export type SkyPhase = "dark" | "light" | "build" | "birth" | "home";
export type SkyHandle = {
  /** 답 하나: 빛 한 줄기가 모인 순간(strong = 끝 점). */ pulse(strong: boolean): void;
  /** ← 뒤로: 방금 모인 빛이 빠져나감. */ unpulse(): void;
  /** 은하 탄생(짧게 = 두 번째부터). 끝나면 onDone. */ birth(short: boolean, onDone: () => void): void;
  /** 탄생 연출을 바로 끝낸다(누르면 건너뛰기). */ skip(): void;
  /** 모이는 곳(화면 좌표). */ core(): [number, number];
  /** 첫 문항 직전 빅뱅(19.3) — 은하 자리에 둥근 빛 한 번. 기다릴 ms(동작 줄이기면 0). */ bang(): number;
};
type Props = { phase: SkyPhase; seed: number; answered: number; total?: number; halo: boolean; palette?: Palette | null };
type Dot = Star;


export const Sky = forwardRef<SkyHandle, Props>(function Sky({ phase, seed, answered, total = 85, halo, palette }, ref) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const pc = palette?.color, pd = palette?.dust, pa = palette?.accent;
  const params = useMemo(() => withPalette(galaxyParams(seed), pc === undefined || pd === undefined || pa === undefined ? null : { color: pc, dust: pd, accent: pa }), [seed, pc, pd, pa]);
  // 사다리(15.1): 지금 답 수 n의 모습 그대로(WebGL과 같은 입자 · 같은 식). 내 측정 밖에서는 완성(85).
  const n = phase === "build" || phase === "light" ? Math.min(85, answered) : 85;
  const stars = useMemo<Dot[]>(() => growthStars(params, n, 1100), [params, n]);
  const haloDots = useMemo<Dot[]>(() => innerHalo(params), [params]);
  const field = useMemo(() => { const r = seededRandom(hash32("mirror-field")); return Array.from({ length: 260 }, () => ({ x: r(), y: r(), a: 0.15 + r() * 0.5, w: r() < 0.08 ? 1.2 : 0.7, tw: r() * 6.28 })); }, []);
  const st = useRef({ phase, answered, total, halo, pulse: 0, born: phase === "home" ? 1 : 0, birthStart: 0, birthDur: 3600, onBorn: null as null | (() => void), haloA: halo ? 1 : 0, light: phase === "dark" || (phase === "light" && answered === 0) ? 0 : 1, flash: 0 });
  const reduce = typeof window !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    const k = st.current, crossed = (at: number) => k.answered < at && answered >= at && answered - k.answered <= 2;
    // 첫 별 점화(34) · 거대 은하(85)(19.3): 은하 자리 둥근 빛 한 번(앞으로 갈 때만, 동작 줄이기면 없음).
    if (phase === "build" && !reduce && (crossed(34) || crossed(85))) k.flash = 0.8;
    Object.assign(k, { phase, answered, total, halo });
    if (phase === "home") k.born = 1;
    // 기운이 보이는 때(18.4, scene.ts와 같음): 내 첫 문항(build)에서 가운데 흰 점이 생긴다 — 첫 빛 · 시작 화면은 이어서 하기(답 1개 이상)일 때만.
    //  어둠(첫 그림)에서 곧바로 은하가 있는 화면으로 와도(계정 → 15문항 · 바뀐 질문) 켜진다.
    if ((phase === "build" || phase === "home" || (phase === "light" && answered > 0)) && k.light === 0) k.light = 0.0001;
  }, [phase, answered, total, halo, reduce]);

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
    bang: () => { if (reduce) return 0; st.current.flash = 1; return 600; },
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
      for (const f of field) { ctx.globalAlpha = f.a * fieldA * (reduce ? 1 : 0.8 + 0.2 * Math.sin(now / 1400 + f.tw)); ctx.fillStyle = "#fff"; dot(ctx, f.x * W, f.y * H, f.w); }
      ctx.globalAlpha = 1;
      if (k.light > 0) drawGalaxy(ctx, k, W, H, now);
      // 섬광(19.4): 은하 자리 둥근 빛(짧은 변의 45%까지) — 화면 전체를 덮지 않는다.
      if (k.flash > 0) {
        const cx = W / 2, cy = H * coreY(k.phase), R = Math.min(W, H) * 0.45, g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
        g.addColorStop(0, `rgba(255,248,236,${0.35 * k.flash})`); g.addColorStop(1, "rgba(255,248,236,0)");
        ctx.globalCompositeOperation = "lighter"; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill(); ctx.globalCompositeOperation = "source-over";
      }
      if (alive && !reduce) raf = requestAnimationFrame(frame);
    };
    const drawGalaxy = (c: CanvasRenderingContext2D, k: typeof st.current, W: number, H: number, now: number) => {
      const cx = W / 2, cy = H * coreY(k.phase), unit = Math.min(W, H), born = k.phase === "home" ? 1 : k.born;
      // 내 측정 중(15.3 · 18.4): 화면 가운데 배경 밝기 0.7. 탄생은 다가갔다가 돌아온다.
      const back = k.phase === "build" || k.phase === "light" ? 0.7 : 1, spin = reduce ? 0 : now / 90000;
      const radius = unit * (k.phase === "home" ? 0.27 : k.phase === "birth" ? 0.3 + 0.12 * Math.sin(Math.PI * born) : 0.3) * (1 + Math.max(0, k.pulse) * 0.04);
      const cs = Math.cos(spin), sn = Math.sin(spin), grain = n < 51 ? 1.5 : 1;
      // 18.4: WebGL처럼 빛을 더해 그린다(겹칠수록 밝게) — 덮어 그리면 은하(68~85)의 가운데가 흐려진다. 점 크기는 SkyField(친구 하늘 2D)와 같은 배율.
      c.globalCompositeOperation = "lighter";
      for (const p of stars) {
        c.globalAlpha = Math.min(1, p.alpha * back * k.light); c.fillStyle = p.css;
        dot(c, cx + (p.x * cs - p.y * sn) * radius, cy + (p.x * sn + p.y * cs) * radius, p.size * grain);
      }
      c.globalCompositeOperation = "source-over";
      paintGlow(c, params, { x: cx, y: cy, radius, alpha: growthGlowAlpha(n) * back * k.light });
      // 별 단계(17~51, 15.1): 흰 심 + 색 빛무리 + 회절 십자 — WebGL 십자(growthCross)와 같은 값.
      const x = growthCross(params, n);
      if (x) {
        const a = x.alpha * back * k.light, col = x.col.map(v => Math.round(255 * Math.min(1, Math.pow(Math.min(1, v), 1 / 2.2)))).join(","), R = radius * 0.16 * x.len;
        const g = c.createRadialGradient(cx, cy, 0, cx, cy, R); g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(0.25, `rgba(${col},${a * 0.6})`); g.addColorStop(1, `rgba(${col},0)`);
        c.globalAlpha = 1; c.fillStyle = g; c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.fill();
        c.strokeStyle = `rgba(255,255,255,${a * 0.8})`; c.lineWidth = 1.2; c.lineCap = "round";
        for (const deg of [90, 30, 150]) { const t = (deg * Math.PI) / 180, L = radius * 0.42 * x.len; c.beginPath(); c.moveTo(cx - Math.cos(t) * L, cy - Math.sin(t) * L); c.lineTo(cx + Math.cos(t) * L, cy + Math.sin(t) * L); c.stroke(); }
      }
      if (k.haloA > 0.01) for (const p of haloDots) { c.globalAlpha = p.alpha * k.haloA; c.fillStyle = p.css; dot(c, cx + p.x * radius, cy + p.y * radius, p.size); }
      c.globalAlpha = 1;
    };
    raf = requestAnimationFrame(frame);
    // 동작 줄이기: 상태가 바뀔 때만 다시 그린다.
    const redraw = reduce ? window.setInterval(() => frame(performance.now()), 500) : 0;
    return () => { alive = false; cancelAnimationFrame(raf); clearInterval(redraw); removeEventListener("resize", resize); };
  }, [stars, haloDots, field, reduce, params, n]);

  return <canvas ref={canvas} className={s.gl} aria-hidden="true" data-sky-phase={phase} />;
});

/** 둥근 점 하나(지름 d). */
const dot = (c: CanvasRenderingContext2D, x: number, y: number, d: number) => { c.beginPath(); c.arc(x, y, Math.max(0.35, d / 2), 0, Math.PI * 2); c.fill(); };
const coreY = (phase: SkyPhase) => (phase === "home" || phase === "birth" ? 0.42 : 0.5);
