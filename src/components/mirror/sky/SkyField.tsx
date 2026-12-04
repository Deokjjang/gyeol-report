"use client";
/**
 * 하늘의 2D 대체(WebGL이 없거나 컨텍스트가 끊겼을 때 — SkyCanvas가 고른다). 배치는 WebGL과 같은 render/layout.ts(무리 · 결정론),
 * 은하는 한 번 구운 스프라이트(둥근 점)를 카메라(위치 · 배율)로만 옮긴다. 깊이(z)는 크기 · 밝기로만 흉내 낸다.
 * 스프라이트 굽기는 프레임마다 BAKE_MS까지만, 화면 밖 은하는 굽지 않고, 늦게 구운 은하는 0.4초에 걸쳐 나타난다(D8).
 * 동작 줄이기에서는 같은 배치를 정지로 그린다.
 */
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import { galaxyParams, innerHalo, paintGlow, paintStars, SKY_DRAW_MAX } from "../../../lib/mirror/galaxy";
import { growthGlowAlpha, growthStars, stageN, withPalette, type Palette } from "../../../lib/mirror/growth";
import { hash32, seededRandom } from "../../../lib/mirror/hash";
import { ME_RADIUS, SKY_AREA, SKY_MIN_D, skyFrame, skyLayout } from "../../../lib/mirror/render/layout";
import s from "../mirror.module.css";

/** 은하 하나. center = 가운데(주인), 그 밖은 도착 순서. stage 1~5. group · agree = 무리 배치(layout.ts). */
export type FieldGalaxy = { key: string; seed: number; stage: number; center?: boolean; halo?: boolean; group?: number | null; agree?: number | null; answered?: number | null; /** 자라는 몫의 사다리 n(15.1). */ n?: number; /** 답 색(19.3). */ palette?: Palette | null; /** 순위(19.6 친구 화면). */ rank?: number | null };
export type FieldHandle = {
  /** 이 은하가 화면 가운데 크게에서 제자리로 날아가 앉는다(ms). */ settle(key: string, ms: number, onDone?: () => void): void;
  /** 마지막 방문 뒤 온 은하들: 0.3초 간격 · 최대 5개만 날아온다. */ arrive(keys: readonly string[]): void;
  /** 카메라를 이 은하로 다가가게(기록 열기 · 은하 탭). */ focus(key: string | null, ms?: number): void;
};
type Props = { galaxies: readonly FieldGalaxy[]; solo?: string | null; onTap?: (key: string) => void; /** 은하가 아닌 곳을 탭(19.6). */ onMiss?: () => void; dim?: boolean };
type Sprite = { canvas: HTMLCanvasElement; size: number; at: number };
type Anim = { from: { x: number; y: number; z: number }; start: number; ms: number; onDone?: () => void };

const SPRITE_R = 60, BAKE_MS = 6, FADE_MS = 400;

export const SkyField = forwardRef<FieldHandle, Props>(function SkyField({ galaxies, solo = null, onTap, onMiss, dim = false }, ref) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const field = useMemo(() => { const r = seededRandom(hash32("mirror-field")); return Array.from({ length: 260 }, () => ({ x: r(), y: r(), a: 0.15 + r() * 0.5, w: r() < 0.08 ? 1.2 : 0.7, tw: r() * 6.28 })); }, []);
  const center = galaxies.find(g => g.center) ?? null;
  const friends = useMemo(() => galaxies.filter(g => !g.center).slice(0, SKY_DRAW_MAX), [galaxies]);
  const layout = useMemo(() => skyLayout(center?.seed ?? 0, friends), [center?.seed, friends]);
  // 같은 구도(19.6 · R6 21.10): WebGL 하늘과 같은 skyFrame(하늘 영역 · 여백 8% · 내 은하 ≥ 폭 22%, 넘치는 바깥 친구는 화면 밖). 화면 크기마다 한 번.
  const fitCache = useRef<{ layout: typeof layout | null; key: string; v: { s: number; coreY: number } }>({ layout: null, key: "", v: { s: 1, coreY: 0.4 } });
  const fitOf = (W: number, H: number) => {
    const key = `${W}x${H}`, fitc = fitCache.current;
    if (fitc.layout !== layout || fitc.key !== key) Object.assign(fitc, { layout, key, v: skyFrame(layout.friends.map(f => ({ x: f.x, y: f.y, r: Math.max(f.r, f.slot.r) })), W, H, { ...SKY_AREA, minD: SKY_MIN_D }) });
    return fitc.v;
  };
  const places = useMemo(() => {
    const L = layout;
    return new Map<string, { x: number; y: number; z: number; r: number }>([[center?.key ?? "center", { x: 0, y: 0, z: 0, r: ME_RADIUS }], ...friends.map((f, i) => [f.key, L.friends[i]] as const)]);
  }, [layout, center?.key, friends]);
  const st = useRef({ cam: { x: 0, y: 0, z: 40 }, target: { x: 0, y: 0, z: 40 }, anims: new Map<string, Anim>(), solo, focus: null as string | null });
  const sprites = useRef(new Map<string, Sprite>());
  const reduce = typeof window !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  /** 카메라 목표: 이 은하(없으면 하늘 전체 — 내 은하 지름이 화면 짧은 변의 42%). z = px / 세계 단위. */
  const frameOf = (key: string | null, W: number, H: number) => {
    const p = key ? places.get(key) : null, unit = Math.min(W, H);
    return p ? { x: p.x, y: p.y, z: (unit * 0.27) / p.r } : { x: 0, y: 0, z: fitOf(W, H).s };
  };
  useEffect(() => {
    const k = st.current, el = canvas.current; k.solo = solo;
    if (!k.focus) k.target = frameOf(solo, el?.clientWidth ?? 390, el?.clientHeight ?? 844);
    if (reduce) k.cam = { ...k.target };
  }, [solo, places, reduce]); // eslint-disable-line react-hooks/exhaustive-deps

  const spriteOf = (g: FieldGalaxy, until: number | null, first: boolean): Sprite | null => {
    const big = g.center ? 1.9 : 1, n = Math.round(g.n ?? stageN(g.stage)), pal = g.palette, id = `${g.seed}:${n}:${g.halo ? 1 : 0}:${big}:${pal ? `${pal.color}.${pal.dust}.${pal.accent}` : ""}`;
    let sp = sprites.current.get(id);
    if (!sp) {
      if (until !== null && performance.now() > until) return null;
      const d = Math.min(2, devicePixelRatio || 1) * 2, size = Math.ceil(SPRITE_R * 2.4 * d * big), c = document.createElement("canvas");
      c.width = c.height = size;
      const ctx = c.getContext("2d")!, p = withPalette(galaxyParams(g.seed), pal);
      paintStars(ctx, growthStars(p, n, big > 1 ? 1800 : 900), { x: size / 2, y: size / 2, radius: SPRITE_R * d * big, dpr: d * (n < 51 ? 1.5 : 1) });
      paintGlow(ctx, p, { x: size / 2, y: size / 2, radius: SPRITE_R * d * big, alpha: growthGlowAlpha(n) });
      if (g.halo) paintStars(ctx, innerHalo(p, 420), { x: size / 2, y: size / 2, radius: SPRITE_R * d * big, dpr: d * 0.9 });
      sp = { canvas: c, size, at: first ? 0 : performance.now() }; sprites.current.set(id, sp);
    }
    return sp;
  };

  useImperativeHandle(ref, () => ({
    settle: (key, ms, onDone) => {
      const k = st.current, el = canvas.current!, home = frameOf(null, el.clientWidth, el.clientHeight);
      if (reduce) { k.solo = null; k.target = home; k.cam = { ...home }; onDone?.(); return; }
      k.anims.set(key, { from: { x: k.cam.x, y: k.cam.y, z: k.cam.z / home.z }, start: performance.now(), ms, onDone });
      k.solo = null; k.target = home;
    },
    arrive: keys => {
      const k = st.current, now = performance.now();
      if (reduce) return;
      keys.slice(-5).forEach((key, i) => { const a = (hash32(key) / 4294967296) * Math.PI * 2; k.anims.set(key, { from: { x: Math.cos(a) * 30, y: Math.sin(a) * 30, z: 1 }, start: now + i * 300, ms: 1000 }); });
    },
    focus: (key, ms = 800) => {
      const k = st.current, el = canvas.current!, W = el.clientWidth, H = el.clientHeight; k.focus = key;
      const home = frameOf(null, W, H);
      k.target = key === "me" ? { ...home, z: home.z * 2.2 } : key ? frameOf(key, W, H) : home;
      if (reduce || ms === 0) k.cam = { ...k.target };
    },
  }), [places, reduce]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const el = canvas.current!, ctx = el.getContext("2d")!;
    let raf = 0, last = performance.now(), alive = true, frames = 0;
    const resize = () => { const d = Math.min(2, devicePixelRatio || 1); el.width = el.clientWidth * d; el.height = el.clientHeight * d; ctx.setTransform(d, 0, 0, d, 0, 0); const k = st.current; if (!k.focus) { k.target = frameOf(k.solo, el.clientWidth, el.clientHeight); if (frames === 0) k.cam = { ...k.target }; } };
    resize(); addEventListener("resize", resize);
    const all = [...(center ? [center] : []), ...friends];
    const frame = (now: number) => {
      const k = st.current, dt = Math.min(64, now - last), until = performance.now() + BAKE_MS, first = frames++ === 0; last = now;
      const W = el.clientWidth, H = el.clientHeight, cx = W / 2, cy = H * fitOf(W, H).coreY;
      const e = reduce ? 1 : Math.min(1, dt / 420);
      k.cam.x += (k.target.x - k.cam.x) * e; k.cam.y += (k.target.y - k.cam.y) * e; k.cam.z += (k.target.z - k.cam.z) * e;
      ctx.globalAlpha = 1; ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H); ctx.fillStyle = "#fff";
      for (const f of field) { ctx.globalAlpha = f.a * (reduce ? 1 : 0.8 + 0.2 * Math.sin(now / 1500 + f.tw)) * (dim ? 0.5 : 1); ctx.beginPath(); ctx.arc(f.x * W, f.y * H, f.w / 2, 0, Math.PI * 2); ctx.fill(); }
      const z = k.cam.z;
      for (const g of all) {
        if (k.solo && g.key !== k.solo) continue;
        const a = k.anims.get(g.key), w = places.get(g.key) ?? { x: 0, y: 0, z: 0, r: ME_RADIUS };
        // 깊이 흉내: 앞(z+)일수록 조금 크고 밝게.
        const depth = 1 + w.z * 0.06;
        let x = w.x, y = w.y, scale = depth, alpha = dim ? 0.55 : 1;
        if (a) {
          const t = Math.max(0, Math.min(1, (now - a.start) / a.ms)), q = 1 - Math.pow(1 - t, 3);
          if (now < a.start) alpha = 0;
          x = a.from.x + (w.x - a.from.x) * q; y = a.from.y + (w.y - a.from.y) * q; scale = a.from.z + (depth - a.from.z) * q;
          if (t >= 1) { k.anims.delete(g.key); a.onDone?.(); }
        }
        const size = w.r * 2 * 1.2 * z * scale, sx = cx + (x - k.cam.x) * z, sy = cy - (y - k.cam.y) * z;
        if (sx < -size || sx > W + size || sy < -size || sy > H + size) continue;
        const sp = spriteOf(g, reduce || g.center || g.key === k.solo ? null : until, first || reduce);
        if (!sp) continue;
        if (sp.at) alpha *= Math.max(0, Math.min(1, (performance.now() - sp.at) / FADE_MS));
        ctx.globalAlpha = alpha * Math.max(0.45, Math.min(1, depth)); ctx.drawImage(sp.canvas, sx - size / 2, sy - size / 2, size, size);
      }
      ctx.globalAlpha = 1;
      if (alive && !reduce) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    const still = reduce ? window.setInterval(() => frame(performance.now()), 400) : 0;
    const tap = (ev: PointerEvent) => {
      if (!onTap) return;
      const r = el.getBoundingClientRect(), k = st.current, W = el.clientWidth, H = el.clientHeight, z = k.cam.z;
      let best: string | null = null, bestD = Infinity;
      for (const g of all) {
        const w = places.get(g.key)!, sx = W / 2 + (w.x - k.cam.x) * z, sy = H * fitOf(W, H).coreY - (w.y - k.cam.y) * z, d = Math.hypot(ev.clientX - r.left - sx, ev.clientY - r.top - sy);
        if (d < Math.max(28, w.r * z) && d < bestD) { best = g.center ? "me" : g.key; bestD = d; }
      }
      if (best) onTap(best); else onMiss?.();
    };
    el.addEventListener("pointerup", tap);
    return () => { alive = false; cancelAnimationFrame(raf); clearInterval(still); removeEventListener("resize", resize); el.removeEventListener("pointerup", tap); };
  }, [friends, center, places, field, dim, onTap, onMiss, reduce, layout]); // eslint-disable-line react-hooks/exhaustive-deps

  return <canvas ref={canvas} className={s.gl} aria-hidden="true" data-sky-field={friends.length} style={onTap ? { pointerEvents: "auto" } : undefined} />;
});
