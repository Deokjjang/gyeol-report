"use client";
/**
 * 하늘 그리기(스프라이트): 은하마다 한 번만 별을 그려 둔 그림(오프스크린 캔버스)을 놓고, 카메라(위치 · 배율)만 움직인다.
 * 은하 100개까지 그려도 한 프레임에 drawImage 100번이라 중간 폰에서도 60fps를 노린다. 100 이상은 가운데 블랙홀과 빛 고리(밝기만 오른다).
 * 스프라이트 굽기는 프레임마다 BAKE_MS까지만(D8 측정: 120명 하늘을 한 프레임에 다 구우면 CPU 4배 느린 폰에서 217ms 멈춤). 화면 밖 은하는 굽지 않고,
 * 늦게 구운 은하는 0.4초에 걸쳐 나타난다. 가운데(주인) · 혼자 보이는 은하는 바로 굽는다.
 * 같은 배치를 동작 줄이기에서는 정지로 그린다(움직임 없음, 기능 같음).
 */
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import { galaxyParams, galaxyStars, innerHalo, paintGlow, paintStars, skySlot, skyZoom, SKY_DRAW_MAX } from "../../../lib/mirror/galaxy";
import { hash32, seededRandom } from "../../../lib/mirror/hash";
import s from "../mirror.module.css";

/** 은하 하나. slot: -1 = 가운데(주인), 0.. = 나선 자리. stage 1~5. */
export type FieldGalaxy = { key: string; seed: number; stage: number; slot: number; halo?: boolean };
export type FieldHandle = {
  /** 이 은하가 from(화면 가운데 크게)에서 제자리로 날아가 앉는다(ms). */ settle(key: string, ms: number, onDone?: () => void): void;
  /** 마지막 방문 뒤 온 은하들: 0.3초 간격 · 최대 5개만 날아온다. */ arrive(keys: readonly string[]): void;
  /** 카메라를 이 은하로 다가가게(기록 열기). */ focus(key: string | null, ms?: number): void;
};
type Props = {
  galaxies: readonly FieldGalaxy[]; total?: number; /** 하늘에 달린 친구 수(100 이상이면 블랙홀) */
  /** 처음부터 이 은하만 화면 가운데 크게(친구가 모은 빛, 정착 전). */ solo?: string | null;
  onTap?: (key: string) => void; dim?: boolean;
};
/** at = 첫 프레임 뒤에 구웠으면 그 시각(나타나기 연출), 첫 프레임에 구웠으면 0. */
type Sprite = { canvas: HTMLCanvasElement; size: number; at: number };
type Anim = { from: { x: number; y: number; z: number }; start: number; ms: number; onDone?: () => void };

const SPRITE_R = 60; // 스프라이트 반지름(px, 배율 1 · dpr 1 기준)
const UNIT = 46; // 세계 좌표 1 = 화면 46px(배율 1)
const CENTER_SCALE = 1.9; // 가운데(주인) 은하는 크게
const BAKE_MS = 6; // 한 프레임에 스프라이트를 굽는 시간 예산
const FADE_MS = 400; // 늦게 구운 은하가 나타나는 시간

export const SkyField = forwardRef<FieldHandle, Props>(function SkyField({ galaxies, total, solo = null, onTap, dim = false }, ref) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const field = useMemo(() => { const r = seededRandom(hash32("mirror-field")); return Array.from({ length: 260 }, () => ({ x: r(), y: r(), a: 0.15 + r() * 0.5, w: r() < 0.08 ? 1.2 : 0.7, tw: r() * 6.28, d: 0.3 + r() * 0.7 })); }, []);
  const drawn = useMemo(() => galaxies.filter(g => g.slot < SKY_DRAW_MAX), [galaxies]);
  const friends = total ?? galaxies.filter(g => g.slot >= 0).length;
  const zoomLevel = skyZoom(friends);
  const st = useRef({ cam: { x: 0, y: 0, z: 1 }, target: { x: 0, y: 0, z: 1 }, anims: new Map<string, Anim>(), hidden: new Set<string>(), solo, focus: null as string | null });
  const sprites = useRef(new Map<string, Sprite>());
  const reduce = typeof window !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  // 카메라: 친구 수에 따라 물러난다(이웃 크게 → 은하군 → 은하단 화면 가득).
  const baseZoom = [1.1, 0.72, 0.42, 0.34][zoomLevel];
  useEffect(() => { const k = st.current; k.solo = solo; if (!k.focus) k.target = solo ? { x: 0, y: 0, z: 2.6 } : { x: 0, y: 0, z: baseZoom }; if (reduce) k.cam = { ...k.target }; }, [solo, baseZoom, reduce]);

  /** until = 이번 프레임 굽기 예산 끝(performance.now 기준), null = 예산 없이 바로. 예산을 다 썼으면 null(다음 프레임에). first = 첫 프레임. */
  const spriteOf = (g: FieldGalaxy, until: number | null, first: boolean): Sprite | null => {
    // 가운데 은하는 크게 그려지므로 그 크기로 따로 구워 둔다(별 점이 커지지 않게, 별 수도 늘림).
    const big = g.slot < 0 ? CENTER_SCALE : 1, id = `${g.seed}:${g.stage}:${g.halo ? 1 : 0}:${big}`;
    let sp = sprites.current.get(id);
    if (!sp) {
      if (until !== null && performance.now() > until) return null;
      const d = Math.min(2, devicePixelRatio || 1) * 2, size = Math.ceil(SPRITE_R * 2.4 * d * big), c = document.createElement("canvas");
      c.width = c.height = size;
      const ctx = c.getContext("2d")!, p = galaxyParams(g.seed);
      paintStars(ctx, galaxyStars(p, g.stage, big > 1 ? 1800 : 900), p.color, { x: size / 2, y: size / 2, radius: SPRITE_R * d * big, dpr: d * (g.stage <= 2 ? 1.5 : 1) });
      // 중심 빛번짐(은하 계산 하나 — 카드 · 미리보기와 같은 값). 단계가 낮으면 약하게.
      paintGlow(ctx, p, { x: size / 2, y: size / 2, radius: SPRITE_R * d * big, alpha: g.stage >= 4 ? 1 : g.stage * 0.2 });
      if (g.halo) paintStars(ctx, innerHalo(p, 420), p.color, { x: size / 2, y: size / 2, radius: SPRITE_R * d * big, dpr: d * 0.9 });
      sp = { canvas: c, size, at: first ? 0 : performance.now() }; sprites.current.set(id, sp);
    }
    return sp;
  };
  const worldOf = (g: FieldGalaxy) => (g.slot < 0 ? { x: 0, y: 0 } : skySlot(g.slot));

  useImperativeHandle(ref, () => ({
    settle: (key, ms, onDone) => {
      const k = st.current;
      if (reduce) { k.solo = null; k.target = { x: 0, y: 0, z: baseZoom }; k.cam = { ...k.target }; onDone?.(); return; }
      // 지금 화면 가운데(카메라 기준)에서 크게 보이던 자리에서 출발한다.
      k.anims.set(key, { from: { x: k.cam.x, y: k.cam.y, z: k.cam.z / baseZoom }, start: performance.now(), ms, onDone });
      k.solo = null; k.target = { x: 0, y: 0, z: baseZoom };
    },
    arrive: keys => {
      const k = st.current, list = keys.slice(-5), now = performance.now();
      if (reduce) return;
      list.forEach((key, i) => {
        const a = (hash32(key) / 4294967296) * Math.PI * 2;
        k.anims.set(key, { from: { x: Math.cos(a) * 40, y: Math.sin(a) * 40, z: 1 }, start: now + i * 300, ms: 1000 });
      });
    },
    focus: (key, ms = 800) => {
      const k = st.current, g = key ? galaxies.find(x => x.key === key) : null;
      k.focus = key;
      k.target = g ? { ...worldOf(g), z: 2.2 } : { x: 0, y: 0, z: baseZoom };
      if (reduce || ms === 0) k.cam = { ...k.target };
    },
  }), [galaxies, baseZoom, reduce]);

  useEffect(() => {
    const el = canvas.current!, ctx = el.getContext("2d")!;
    let raf = 0, last = performance.now(), alive = true, frames = 0;
    const resize = () => { const d = Math.min(2, devicePixelRatio || 1); el.width = el.clientWidth * d; el.height = el.clientHeight * d; ctx.setTransform(d, 0, 0, d, 0, 0); };
    resize(); addEventListener("resize", resize);
    const frame = (now: number) => {
      const k = st.current, dt = Math.min(64, now - last), until = performance.now() + BAKE_MS, first = frames++ === 0; last = now;
      const W = el.clientWidth, H = el.clientHeight, cx = W / 2, cy = H * 0.44;
      const e = reduce ? 1 : Math.min(1, dt / 420); // 천천히 멈추는 카메라
      k.cam.x += (k.target.x - k.cam.x) * e; k.cam.y += (k.target.y - k.cam.y) * e; k.cam.z += (k.target.z - k.cam.z) * e;
      ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
      for (const f of field) {
        ctx.globalAlpha = f.a * (reduce ? 1 : 0.8 + 0.2 * Math.sin(now / 1500 + f.tw)) * (dim ? 0.5 : 1);
        ctx.fillStyle = "#fff"; ctx.fillRect(((f.x * W - cx) * (1 + (k.cam.z - 1) * f.d * 0.08) + cx), ((f.y * H - cy) * (1 + (k.cam.z - 1) * f.d * 0.08) + cy), f.w, f.w);
      }
      const z = k.cam.z, toScreen = (x: number, y: number) => [cx + (x - k.cam.x) * UNIT * z, cy + (y - k.cam.y) * UNIT * z] as const;
      // 100 이상: 가운데 블랙홀과 빛 고리(작은 점으로, 친구 수만큼 밝기만 오른다)
      if (zoomLevel === 3) {
        const [hx, hy] = toScreen(0, 0), ring = UNIT * z * 3.2, glow = Math.min(1, 0.35 + (friends - 100) / 400);
        for (let i = 0; i < 520; i++) { const a = (i / 520) * Math.PI * 2, rr = ring * (1 + 0.04 * Math.sin(i * 7.3)); ctx.globalAlpha = glow * (0.4 + 0.6 * ((i * 37) % 11) / 11); ctx.fillStyle = "#FFE9D2"; ctx.fillRect(hx + Math.cos(a) * rr, hy + Math.sin(a) * rr * 0.42, 1.1, 1.1); }
      }
      for (const g of drawn) {
        if (k.solo && g.key !== k.solo) continue;
        const a = k.anims.get(g.key), w = worldOf(g);
        let x = w.x, y = w.y, scale = g.slot < 0 ? CENTER_SCALE : 1, alpha = dim ? 0.55 : 1;
        if (a) {
          const t = Math.max(0, Math.min(1, (now - a.start) / a.ms)), q = 1 - Math.pow(1 - t, 3);
          if (now < a.start) alpha = 0;
          x = a.from.x + (w.x - a.from.x) * q; y = a.from.y + (w.y - a.from.y) * q; scale = a.from.z + (scale - a.from.z) * q;
          if (t >= 1) { k.anims.delete(g.key); a.onDone?.(); }
        }
        const size = (SPRITE_R * 2.4 * z * scale) / 1, [sx, sy] = toScreen(x, y);
        if (sx < -size || sx > W + size || sy < -size || sy > H + size) continue;
        // 동작 줄이기: 0.4초마다 한 번 그리므로 예산 없이 한 번에(움직임이 없어 한 번 멈춤은 보이지 않는다).
        const sp = spriteOf(g, reduce || g.slot < 0 || g.key === k.solo ? null : until, first || reduce);
        if (!sp) continue;
        if (sp.at) alpha *= Math.max(0, Math.min(1, (performance.now() - sp.at) / FADE_MS));
        ctx.globalAlpha = alpha; ctx.drawImage(sp.canvas, sx - size / 2, sy - size / 2, size, size);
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
      for (const g of drawn) {
        const w = worldOf(g), sx = W / 2 + (w.x - k.cam.x) * UNIT * z, sy = H * 0.44 + (w.y - k.cam.y) * UNIT * z, d = Math.hypot(ev.clientX - r.left - sx, ev.clientY - r.top - sy);
        if (d < Math.max(28, SPRITE_R * z * 0.8) && d < bestD) { best = g.key; bestD = d; }
      }
      if (best) onTap(best);
    };
    el.addEventListener("pointerup", tap);
    return () => { alive = false; cancelAnimationFrame(raf); clearInterval(still); removeEventListener("resize", resize); el.removeEventListener("pointerup", tap); };
  }, [drawn, field, zoomLevel, friends, dim, onTap, reduce]);

  return <canvas ref={canvas} className={s.gl} aria-hidden="true" data-sky-field={drawn.length} data-sky-zoom={zoomLevel} style={onTap ? { pointerEvents: "auto" } : undefined} />;
});
