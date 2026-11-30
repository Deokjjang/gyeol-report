"use client";
/**
 * 하늘 캔버스 하나(REDESIGN-01 1.1): 앱(주인 MirrorApp · 친구 FriendApp)에 한 번 놓고 모든 화면 뒤에 상주한다. 화면 전환은 이 장면의 카메라로.
 * WebGL이 되면 three 장면(src/lib/mirror/render/scene.ts — three는 여기서만 동적 import), 안 되면 같은 배치를 2D로(Sky · SkyField, 둥근 점).
 * WebGL 컨텍스트가 끊기면 그동안 2D를 덮어 보여 주고, 되살아나면 장면을 다시 만든다(예전 mirror/01 Sky.tsx 방식). ?sky=2d로 2D를 직접 볼 수 있다.
 */
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import type { SceneInput, ShotFrame, SkyGalaxy, SkyScene } from "../../../lib/mirror/render/scene";
import { Sky, type SkyHandle, type SkyPhase } from "./Sky";
import { SkyField, type FieldGalaxy, type FieldHandle } from "./SkyField";
import s from "../mirror.module.css";

export type SkyCanvasHandle = SkyHandle & FieldHandle & {
  /** 하늘 열기(먼 곳에서 1.6초 dolly-in, 친구 은하는 거리 순으로). */ open(): void;
  /** 같은 장면을 카메라만 바꿔 그린 그림(공유 카드 · 미리보기 · 내 은하만). WebGL이 없으면 null. */ shot(frame: ShotFrame, width: number, height: number): HTMLCanvasElement | null;
};
type Props = {
  mode: "self" | "sky"; phase: SkyPhase; center: { seed: number; halo: boolean } | null; answered: number; total?: number;
  friends?: readonly SkyGalaxy[]; solo?: string | null; dim?: boolean; onTap?: (key: string) => void;
};

const nextFrame = () => new Promise<void>(r => requestAnimationFrame(() => r()));
export function webglAvailable(): boolean {
  try { const c = document.createElement("canvas"); return Boolean(c.getContext("webgl2") ?? c.getContext("webgl")); } catch { return false; }
}

export const SkyCanvas = forwardRef<SkyCanvasHandle, Props>(function SkyCanvas(p, ref) {
  const canvas = useRef<HTMLCanvasElement>(null), scene = useRef<SkyScene | null>(null);
  const flatSky = useRef<SkyHandle>(null), flatField = useRef<FieldHandle>(null);
  const [mode, setMode] = useState<"pending" | "3d" | "2d">("pending"), [lost, setLost] = useState(false), [gen, setGen] = useState(0);
  const latest = useRef(p); latest.current = p;
  const input = (x: Props): SceneInput => ({ mode: x.mode, phase: x.phase, center: x.center, answered: x.answered, total: x.total ?? 85, friends: x.friends ?? [], solo: x.solo ?? null, dim: !!x.dim });

  useEffect(() => {
    let cancelled = false;
    const q = new URLSearchParams(location.search);
    if (q.get("sky") === "2d" || !webglAvailable()) { setMode("2d"); return; }
    const el = canvas.current!, reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const onLost = (e: Event) => { e.preventDefault(); setLost(true); }, onRestored = () => { setLost(false); setGen(g => g + 1); };
    el.addEventListener("webglcontextlost", onLost); el.addEventListener("webglcontextrestored", onRestored);
    (async () => {
      try {
        const [THREE, { SkyScene }, { loadPost }] = await Promise.all([import("three"), import("../../../lib/mirror/render/scene"), import("../../../lib/mirror/render/post")]);
        const lib = await loadPost();
        // 만들기를 프레임 사이로 나눈다(감속 폰에서 한 작업이 50ms를 넘지 않게): 장면 → 첫 상태 → 셰이더 굽기.
        const marks: { step: string; ms: number }[] = [], time = <R,>(step: string, f: () => R): R => { const t = performance.now(), r = f(); marks.push({ step, ms: Math.round(performance.now() - t) }); return r; };
        if (q.has("probe")) (window as unknown as { __skyInit?: unknown }).__skyInit = marks;
        await nextFrame();
        if (cancelled) return;
        const sc = time("scene", () => new SkyScene(THREE, lib, el, { reduce }));
        scene.current = sc;
        await nextFrame();
        if (cancelled) return;
        time("field", () => sc.addField());
        await nextFrame();
        if (cancelled) return;
        sc.onTap = k => latest.current.onTap?.(k);
        time("set", () => sc.set(input(latest.current)));
        setMode("3d");
        await nextFrame();
        if (cancelled) return;
        void time("warm", () => sc.warm());
        if (q.has("probe")) (window as unknown as { __mirrorSky?: unknown }).__mirrorSky = sc;
      } catch (err) { console.error("[mirror sky] WebGL 장면을 만들지 못해 2D로 그려요.", err); if (!cancelled) setMode("2d"); }
    })();
    return () => { cancelled = true; el.removeEventListener("webglcontextlost", onLost); el.removeEventListener("webglcontextrestored", onRestored); scene.current?.dispose(); scene.current = null; };
  }, [gen]);

  useEffect(() => { scene.current?.set(input(p)); }, [p.mode, p.phase, p.center?.seed, p.center?.halo, p.answered, p.total, p.friends, p.solo, p.dim, mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const flat = mode === "2d" || lost;
  useImperativeHandle(ref, () => ({
    pulse: strong => { scene.current?.pulse(strong); flatSky.current?.pulse(strong); },
    unpulse: () => { scene.current?.unpulse(); flatSky.current?.unpulse(); },
    birth: (short, onDone) => { if (scene.current && !flat) scene.current.birth(short, onDone); else if (flatSky.current) flatSky.current.birth(short, onDone); else onDone(); },
    skip: () => { scene.current?.skip(); flatSky.current?.skip(); },
    core: () => (!flat && scene.current ? scene.current.core() : flatSky.current?.core() ?? [innerWidth / 2, innerHeight * 0.4]),
    settle: (key, ms, onDone) => { if (scene.current && !flat) scene.current.settle(key, ms, onDone); else if (flatField.current) flatField.current.settle(key, ms, onDone); else onDone?.(); },
    arrive: keys => { scene.current?.arrive(keys); flatField.current?.arrive(keys); },
    focus: (key, ms) => { scene.current?.focus(key, ms); flatField.current?.focus(key, ms); },
    open: () => { scene.current?.open(); },
    shot: (frame, w, h) => (!flat && scene.current ? scene.current.shot(frame, w, h) : null),
  }), [flat]);

  const galaxies: FieldGalaxy[] = p.center ? [{ key: "center", seed: p.center.seed, stage: 5, center: true, halo: p.center.halo }, ...(p.friends ?? []).map(f => ({ ...f }))] : [];
  return <>
    <canvas ref={canvas} className={s.gl} aria-hidden="true" data-sky-mode={flat ? "2d" : mode} data-sky-phase={p.mode === "sky" ? "sky" : p.phase} data-sky-field={p.mode === "sky" ? (p.friends ?? []).length : undefined}
      style={{ ...(mode === "2d" ? { display: "none" } : null), ...(p.onTap && p.mode === "sky" ? { pointerEvents: "auto" } : null) }} />
    {flat ? (p.mode === "sky"
      ? <div className={s.fieldIn}><SkyField ref={flatField} galaxies={galaxies} solo={p.solo ?? null} onTap={p.onTap} dim={p.dim} /></div>
      : <Sky ref={flatSky} phase={p.phase} seed={p.center?.seed ?? 0} answered={p.answered} total={p.total} halo={!!p.center?.halo} />) : null}
  </>;
});
