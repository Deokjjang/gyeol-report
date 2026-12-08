"use client";
/**
 * 하늘 캔버스 하나(REDESIGN-01 1.1): 앱(주인 MirrorApp · 친구 FriendApp)에 한 번 놓고 모든 화면 뒤에 상주한다. 화면 전환은 이 장면의 카메라로.
 * WebGL이 되면 three 장면(src/lib/mirror/render/scene.ts — three는 여기서만 동적 import), 안 되면 같은 배치를 2D로(Sky · SkyField, 둥근 점).
 * WebGL 컨텍스트가 끊기면 그동안 2D를 덮어 보여 주고, 되살아나면 장면을 다시 만든다(예전 mirror/01 Sky.tsx 방식). ?sky=2d로 2D를 직접 볼 수 있다.
 */
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import type { Band, SceneInput, ShotFrame, SkyGalaxy, SkyScene } from "../../../lib/mirror/render/scene";
import type { AvoidRect } from "../../../lib/mirror/render/starfield";
import type { Palette } from "../../../lib/mirror/growth";
import { Sky, type SkyHandle, type SkyPhase } from "./Sky";
import { SkyField, type FieldGalaxy, type FieldHandle } from "./SkyField";
import s from "../mirror.module.css";

export type SkyCanvasHandle = SkyHandle & Omit<FieldHandle, "settle"> & {
  /** 하늘 열기(먼 곳에서 1.6초 dolly-in, 친구 은하는 거리 순으로). */ open(): void;
  /**
   * 답 한 번의 빛 알갱이(9.2 · 19.3): 누른 보기 버튼(화면 CSS px)에서 자라는 은하로. 색 = 그 문항의 면 색(facet · side), 「확실히」(strong)는 「조금」의 약 2배.
   * spark = 면 하나를 다 답함(18.1), small = 지나간 문항의 답 바꾸기(알갱이 하나 · 자라지 않음). 돌려주는 값 = 닿을 때까지 ms(진동 시각, 없으면 0).
   */ emit(x: number, y: number, o: { strong: boolean; side?: "a" | "b" | null; facet?: number | null; gold?: boolean; spark?: boolean; small?: boolean }): number;
  /** 첫 문항 직전 빅뱅(19.3) — 빛이 사방으로 흩어진다. 기다릴 ms(동작 줄이기 · 2D 없음이면 0). */ bang(): number;
  /** 단어 3개를 다 고름 — 별이 한 번 맥동(9.4). */ beat(): void;
  /** 날아가 박히기(15.4) — onText = 결과 글자를 띄울 때. 2D 대체는 예전 자리 잡기. */ embed(key: string, o: { fly: boolean; onText: () => void }): void;
  /** 박히기를 끝으로(탭). */ skipEmbed(): void;
  /** 그 은하의 화면 자리(CSS px)와 반지름. */ where(key: string): { x: number; y: number; r: number } | null;
  /** 같은 장면을 카메라만 바꿔 그린 그림(공유 카드 · 미리보기 · 내 은하만). avoid = 금지 구역(출력 px). WebGL이 없으면 null. */
  shot(frame: ShotFrame, width: number, height: number, o?: { avoid?: readonly AvoidRect[] }): HTMLCanvasElement | null;
};
type Props = {
  mode: "self" | "sky"; phase: SkyPhase; center: { seed: number; halo: boolean } | null; answered: number; total?: number;
  friends?: readonly SkyGalaxy[]; solo?: string | null; dim?: boolean; onTap?: (key: string) => void; /** 은하가 아닌 곳을 탭(19.6 — 카드 바깥 탭으로 닫기). */ onMiss?: () => void;
  /** 화면 띠(11.8 단어 · 11.9 친구 결과) — scene.ts BAND. */ band?: Band | null;
  /** 가운데 은하의 답 색(19.3) — 없으면 시드 색. */ palette?: Palette | null;
} & Pick<SceneInput, "drift" | "freeze" | "keepSky" | "coreGlow">;

const nextFrame = () => new Promise<void>(r => requestAnimationFrame(() => r()));
export function webglAvailable(): boolean {
  try { const c = document.createElement("canvas"); return Boolean(c.getContext("webgl2") ?? c.getContext("webgl")); } catch { return false; }
}

/**
 * three 조각을 못 받았을 때 페이지를 새로 고쳐 다시 받을지(R9 24.7): 이 탭에서 연속 한 번만(3D가 뜨면 표시를 지운다) · 페이지를 연 지 10초 안 · 글자를 입력하는 중이 아닐 때.
 * 그 밖에는 2D. 로그인 전 · 뒤 답은 답마다 서버에 있어 새로 고쳐도 그 자리부터 이어진다.
 */
const THREE_RELOAD_KEY = "gyeol-mirror-three-reload";
function threeReload(): boolean {
  try {
    const typing = document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLTextAreaElement;
    if (performance.now() > 10_000 || typing || sessionStorage.getItem(THREE_RELOAD_KEY) === "1") return false;
    sessionStorage.setItem(THREE_RELOAD_KEY, "1");
    return true;
  } catch { return false; }
}

export const SkyCanvas = forwardRef<SkyCanvasHandle, Props>(function SkyCanvas(p, ref) {
  const canvas = useRef<HTMLCanvasElement>(null), scene = useRef<SkyScene | null>(null);
  const flatSky = useRef<SkyHandle>(null), flatField = useRef<FieldHandle>(null);
  const [mode, setMode] = useState<"pending" | "3d" | "2d">("pending"), [lost, setLost] = useState(false), [gen, setGen] = useState(0);
  const latest = useRef(p); latest.current = p;
  const input = (x: Props): SceneInput => ({ mode: x.mode, phase: x.phase, center: x.center, answered: x.answered, total: x.total ?? 85, friends: x.friends ?? [], solo: x.solo ?? null, dim: !!x.dim, band: x.band ?? null, palette: x.palette ?? null,
    drift: x.drift, freeze: x.freeze, keepSky: x.keepSky, coreGlow: x.coreGlow });

  useEffect(() => {
    let cancelled = false;
    const q = new URLSearchParams(location.search);
    if (q.get("sky") === "2d" || !webglAvailable()) { setMode("2d"); return; }
    const el = canvas.current!, reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const onLost = (e: Event) => { e.preventDefault(); setLost(true); }, onRestored = () => { setLost(false); setGen(g => g + 1); };
    el.addEventListener("webglcontextlost", onLost); el.addEventListener("webglcontextrestored", onRestored);
    (async () => {
      try {
        // three 조각 받기(R9 24.7 · R8 제안 1): 받다가 끊기면(느린 망 · 인앱) 한 번 다시 받고, 그래도 안 되면 2D.
        //  번들러(Turbopack)는 한 번 실패한 조각을 같은 페이지에서 다시 받지 않는다(import를 다시 불러도 같은 실패 — R9 증거 24.7) → 「다시 받기」 = 페이지 새로 고침 한 번.
        let loaded;
        try {
          loaded = await Promise.all([import("three"), import("../../../lib/mirror/render/scene"), import("../../../lib/mirror/render/post")]);
        } catch (err) {
          if (cancelled) return;
          if (threeReload()) { console.warn("[mirror sky] three 조각을 받지 못해 페이지를 한 번 새로 고쳐요.", err); location.reload(); return; }
          throw err;
        }
        const [THREE, { SkyScene }, { loadPost }] = loaded;
        const lib = await loadPost();
        try { sessionStorage.removeItem(THREE_RELOAD_KEY); } catch { /* 없음 */ }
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
        sc.onTap = k => latest.current.onTap?.(k); sc.onMiss = () => latest.current.onMiss?.();
        time("set", () => sc.set(input(latest.current)));
        setMode("3d");
        await nextFrame();
        if (cancelled) return;
        void time("warm", () => sc.warm());
        // 검사(?probe) · 기기 진단(21.1 — 시험 서버 프록시가 넣는 기록기가 __mirrorProbe를 켠다, 앱에는 기록기가 없다).
        if (q.has("probe") || (window as unknown as { __mirrorProbe?: unknown }).__mirrorProbe) (window as unknown as { __mirrorSky?: unknown }).__mirrorSky = sc;
      } catch (err) { console.error("[mirror sky] WebGL 장면을 만들지 못해 2D로 그려요.", err); if (!cancelled) setMode("2d"); }
    })();
    return () => { cancelled = true; el.removeEventListener("webglcontextlost", onLost); el.removeEventListener("webglcontextrestored", onRestored); scene.current?.dispose(); scene.current = null; };
  }, [gen]);

  useEffect(() => { scene.current?.set(input(p)); }, [p.mode, p.phase, p.center?.seed, p.center?.halo, p.answered, p.total, p.friends, p.solo, p.dim, p.band, p.drift, p.freeze, p.keepSky, p.coreGlow, p.palette, mode]); // eslint-disable-line react-hooks/exhaustive-deps

  // 금지 구역(7.4): 하늘 위 글자 · 버튼([data-sky-avoid], 보이는 것만)의 사각형을 장면에 준다 — 크기가 바뀔 때와 1초마다(글자가 바뀌어도 따라가게).
  useEffect(() => {
    if (mode !== "3d" || p.mode !== "sky") { scene.current?.setAvoid([]); return; }
    let last = "";
    const measure = () => {
      const c = canvas.current?.getBoundingClientRect(); if (!c || !scene.current) return;
      const rects = [...document.querySelectorAll<HTMLElement>("[data-sky-avoid]")].filter(el => el.offsetParent !== null && getComputedStyle(el).visibility !== "hidden")
        .map(el => { const r = el.getBoundingClientRect(); return [r.left - c.left, r.top - c.top, r.right - c.left, r.bottom - c.top].map(Math.round) as unknown as AvoidRect; }).filter(r => r[2] > r[0] && r[3] > r[1]);
      const key = JSON.stringify(rects); if (key !== last) { last = key; scene.current.setAvoid(rects); }
    };
    const id = setInterval(measure, 1000), raf = requestAnimationFrame(measure);
    addEventListener("resize", measure);
    return () => { clearInterval(id); cancelAnimationFrame(raf); removeEventListener("resize", measure); };
  }, [mode, p.mode]);

  // 실기기 측정(7.8): 주소에 ?fps=1 — 오른쪽 위 작은 글자(1초 평균 fps · 가장 긴 프레임 · 품질 단계 · DPR). 저장하지 않는다. 운영에서도 동작.
  const [meter, setMeter] = useState<string | null>(null);
  useEffect(() => {
    if (new URLSearchParams(location.search).get("fps") !== "1") return;
    const id = setInterval(() => {
      const m = scene.current?.meter();
      setMeter(m ? `${m.fps} fps · 최장 ${m.max}ms · ${m.tier} · DPR ${+m.dpr.toFixed(2)}/${+m.device.toFixed(2)}` : `2D · DPR ${devicePixelRatio || 1}`);
    }, 1000);
    return () => clearInterval(id);
  }, [mode]);

  const flat = mode === "2d" || lost;
  useImperativeHandle(ref, () => ({
    pulse: strong => { scene.current?.pulse(strong); flatSky.current?.pulse(strong); },
    unpulse: () => { scene.current?.unpulse(); flatSky.current?.unpulse(); },
    birth: (short, onDone) => { if (scene.current && !flat) scene.current.birth(short, onDone); else if (flatSky.current) flatSky.current.birth(short, onDone); else onDone(); },
    skip: () => { scene.current?.skip(); flatSky.current?.skip(); },
    core: () => (!flat && scene.current ? scene.current.core() : flatSky.current?.core() ?? [innerWidth / 2, innerHeight * 0.4]),
    emit: (x, y, o) => (!flat && scene.current ? scene.current.emit(x, y, o) : 0),
    bang: () => (!flat && scene.current ? scene.current.bang() : flatSky.current?.bang() ?? 0),
    beat: () => { if (!flat) scene.current?.beat(); },
    embed: (key, o) => { if (scene.current && !flat) scene.current.embed(key, o); else if (flatField.current) flatField.current.settle(key, 2600, o.onText); else o.onText(); },
    skipEmbed: () => { if (!flat) scene.current?.skipEmbed(); },
    where: key => (!flat && scene.current ? scene.current.where(key) : null),
    arrive: keys => { scene.current?.arrive(keys); flatField.current?.arrive(keys); },
    focus: (key, ms) => { scene.current?.focus(key, ms); flatField.current?.focus(key, ms); },
    open: () => { scene.current?.open(); },
    shot: (frame, w, h, o) => (!flat && scene.current ? scene.current.shot(frame, w, h, o) : null),
  }), [flat]);

  const galaxies: FieldGalaxy[] = p.center ? [{ key: "center", seed: p.center.seed, stage: 5, center: true, halo: p.center.halo, palette: p.palette }, ...(p.friends ?? []).map(f => ({ ...f }))] : [];
  return <>
    <canvas ref={canvas} className={s.gl} aria-hidden="true" data-sky-mode={flat ? "2d" : mode} data-sky-phase={p.mode === "sky" ? "sky" : p.phase} data-sky-field={p.mode === "sky" ? (p.friends ?? []).length : undefined}
      style={{ ...(mode === "2d" ? { display: "none" } : null), ...(p.onTap && p.mode === "sky" ? { pointerEvents: "auto" } : null) }} />
    {flat ? (p.mode === "sky"
      ? <div className={s.fieldIn}><SkyField ref={flatField} galaxies={galaxies} solo={p.solo ?? null} onTap={p.onTap} onMiss={p.onMiss} dim={p.dim} /></div>
      : <Sky ref={flatSky} phase={p.phase} seed={p.center?.seed ?? 0} answered={p.answered} total={p.total} halo={!!p.center?.halo} palette={p.palette} />) : null}
    {meter ? <div className={s.fpsMeter} aria-hidden="true" data-fps-meter>{meter}</div> : null}
  </>;
});
