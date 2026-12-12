"use client";
/**
 * 살아 있는 표지 공통 틀(MAIN-01 §9 · §11 · MAIN-02 1 · MAIN-05 1): 시안(covers-v2/site/index.html)의 Living()과 같은 꼴.
 * 표지마다 모듈(covers/{answerme,leader,humor,solo,y2027}.ts — setup · resize · frame · text · hit)을 따로 받고(첫 화면 JS를 가볍게), 이 틀이
 * 크기 · 화면 안/밖 · 시간 · 기울임 · 누름(드롭 · 글리치 · 진동) · 정지 그림을 맡는다.
 *  - 처음에는 정지 그림(static.webp — 첫 장면을 그대로 찍은 그림)을 보이고, WebGL이 첫 장면을 그리면 바꾼다.
 *    WebGL이 없거나 실패하거나 움직임 줄이기면 정지 그림 그대로(누르면 반응 없이 이동만).
 *  - active=false(포스터 벽의 옆 표지)면 정지 그림만 — WebGL 맥락을 만들지 않고, 있던 것은 바로 돌려준다(벽에서 도는 맥락은 하나).
 *  - 기기 픽셀 비율 최대 2 · 캔버스 폭 최대 1000. 캔버스 크기는 레이아웃 크기로 잰다(벽 카드의 기울임 · 축소와 무관).
 *  - start="near"는 화면에 들어오기 시작할 때 그림을 받고 시작한다. 움직임 그림(텍스처)은 그 표지의 정지 그림을 다 받은 뒤에 받는다(LCP와 다투지 않게).
 *    near 표지는 정지 그림부터 첫 표지(eager — LCP) 정지 그림이 다 온 뒤에 받는다(문 gate · 못 열리면 3초 뒤) — 벽 옆 장 · ④가 화면에 걸쳐 있어도 대역폭을 나눠 쓰지 않게.
 *  - 라벨(테이프) · 「2027」 · ④ 제목 「JUST ME?」는 HTML이다(④ 화면 구석 「CH 04」만 셰이더). 표지 안에 한글 · 결리포트 로고는 넣지 않는다.
 *  - 표지 모듈이 fx를 주면(④ 지지직 — MAIN-05.1) 장면마다 겉 칸에 data-fx(on · shift)를 붙인다 — HTML 제목이 그림과 같은 장면에 어긋나게.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { anton, archivo } from "./coverFonts";
import { LETTERS, type CoverDef, type Frame } from "./covers/gl";
import s from "./main.module.css";

export type CoverKind = "answerme" | "leader" | "humor" | "solo" | "y2027";
const BASE = "/covers";
type Meta = {
  ratio: string; h: number; bg: string; vib: readonly number[]; dropDecay: number;
  /** 저절로 오는 글리치(① · 2027만): 처음 ms · 세기. */
  glitch?: { first: number; level: number };
  /** ANSWER · ME! 글자 그림을 쓰는가(① ② ③). */
  letters?: boolean;
  /** 누를 때 겉 칸에 잠깐 붙는 반응(2027 = 깃발 글자 튐). */
  press?: { cls: string; ms: number };
  load: () => Promise<{ default: CoverDef<unknown> }>;
};
/** 표지 종류마다: 비율 · 정지 그림 높이(폭 880) · 바탕 · 진동 · 드롭 감쇠 · 글리치 · 글자 · 모듈(따로 받는다 — dynamic import). */
const COVERS: Record<CoverKind, Meta> = {
  answerme: { ratio: "983 / 1452", h: 1300, bg: s.covAm, vib: [14, 40, 20], dropDecay: 2.6, glitch: { first: 4500, level: 0.6 }, letters: true, load: () => import("./covers/answerme") },
  leader: { ratio: "983 / 1452", h: 1300, bg: s.covAm, vib: [14, 40, 20], dropDecay: 2.6, letters: true, load: () => import("./covers/leader") },
  humor: { ratio: "983 / 1452", h: 1300, bg: s.covAm, vib: [14, 40, 20], dropDecay: 2.6, letters: true, load: () => import("./covers/humor") },
  solo: { ratio: "983 / 1452", h: 1300, bg: s.covAm, vib: [10, 30, 10], dropDecay: 2.6, load: () => import("./covers/solo") },
  y2027: { ratio: "983 / 1302", h: 1165, bg: s.cov27, vib: [18, 40, 18, 40, 30], dropDecay: 2.4, glitch: { first: 4200, level: 0.7 }, press: { cls: s.drop, ms: 260 }, load: () => import("./covers/y2027") },
};
/** 첫 표지 정지 그림이 오면 열리는 문(페이지에 하나). near 표지는 열린 뒤에 정지 그림 · 움직임 그림을 받는다. */
let openGate: () => void = () => undefined;
const gate = new Promise<void>(r => { openGate = r; });
const vibrate = (p: readonly number[]) => { try { navigator.vibrate?.([...p]); } catch { /* 지원 안 함 */ } };
const load = (src: string) => new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.decoding = "async"; i.onload = () => res(i); i.onerror = rej; i.src = src; });
/** 받은 텍스처는 페이지 안에서 다시 쓴다(벽에서 표지를 오가도 다시 받지 않게). */
const images = new Map<CoverKind, Promise<HTMLImageElement[]>>();
const loadAll = (kind: CoverKind, files: readonly string[], still: HTMLImageElement | null) => {
  let p = images.get(kind);
  // webp를 못 받으면 같은 이름의 jpg로(있는 표지만 — ② ③ ④). 정지 그림이 곧 텍스처면(④) 이미 받은 그림을 그대로 쓴다(두 번 받지 않게).
  if (!p) { p = Promise.all(files.map(f => { const u = `${BASE}/${kind}/${f}`; if (f.startsWith("static.") && still?.complete && still.naturalWidth) return Promise.resolve(still); return load(u).catch(e => (u.endsWith(".webp") ? load(u.replace(/\.webp$/, ".jpg")) : Promise.reject(e))); })); p.catch(() => images.delete(kind)); images.set(kind, p); }
  return p;
};

/** 글자 그림(1024×1536, 이미지 좌표): 「ANSWER」 빨강 채널 · 「ME!」 초록 채널(시안 drawText 그대로 — ① ② ③ 같은 그림). 글자가 없는 표지는 비움(2027 · ④). */
function drawText(letters: boolean, c: HTMLCanvasElement, family: string) {
  const x = c.getContext("2d"); if (!x) return;
  x.clearRect(0, 0, 1024, 1536);
  if (!letters) return;
  x.globalCompositeOperation = "lighter";
  x.font = `400 ${LETTERS.size}px ${family}, "Arial Black", Impact, sans-serif`;
  // 「ANSWER」 빨강 채널 · 「ME!」 초록 채널.
  for (const [key, fill] of [["answer", "rgb(255,0,0)"], ["me", "rgb(0,255,0)"]] as const) {
    const g = LETTERS[key];
    x.fillStyle = fill; x.save(); x.translate(g.x, g.y); x.scale(g.sx, g.sy); x.textAlign = g.align; x.fillText(g.text, 0, 0); x.restore();
  }
}

type Props = {
  kind: CoverKind;
  /** "eager" = 바로 그림을 받는다(첫 표지 — LCP) · "near" = 화면에 가까워질 때. */
  start?: "eager" | "near";
  /** false = 정지 그림만(포스터 벽의 옆 표지). */
  active?: boolean;
  className?: string;
  label: string;
  /** 누름: 효과(드롭 · 글리치 · 진동 · 표지 반응)를 낸 뒤 부른다. react=false면 효과 없이 부르기만(벽의 옆 표지 → 가운데로). */
  onPress?: () => void;
  react?: boolean;
  children?: ReactNode;
  alt: string;
};

export function LivingCover({ kind, start = "eager", active = true, className, label, onPress, react = true, children, alt }: Props) {
  const meta = COVERS[kind];
  const cov = useRef<HTMLDivElement>(null), glc = useRef<HTMLCanvasElement>(null), still = useRef<HTMLImageElement>(null);
  /** live = WebGL이 첫 장면을 그림(정지 그림을 감춘다). gen = 캔버스 차례(돌려준 맥락은 다시 못 쓰므로 다시 켤 때 새 칸). */
  const [live, setLive] = useState(false), [pressing, setPressing] = useState(false), [gen, setGen] = useState(0), [armed, setArmed] = useState(start === "eager");
  const hitRef = useRef<() => void>(() => undefined), pressTimer = useRef(0);

  useEffect(() => () => clearTimeout(pressTimer.current), []);
  // 첫 표지: 정지 그림이 오면(실패해도) 문을 연다. near 표지: 문이 열리면(못 열리면 3초 뒤) 정지 그림을 단다.
  useEffect(() => {
    if (start === "eager") {
      const im = still.current;
      if (!im || im.complete) { openGate(); return; }
      im.addEventListener("load", openGate, { once: true }); im.addEventListener("error", openGate, { once: true });
      return () => { im.removeEventListener("load", openGate); im.removeEventListener("error", openGate); };
    }
    let on = true; const late = window.setTimeout(openGate, 3000);
    void gate.then(() => { if (on) setArmed(true); });
    return () => { on = false; clearTimeout(late); };
  }, [start]);
  useEffect(() => {
    const el = cov.current, canvas = glc.current;
    if (!active || !armed || !el || !canvas) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return; // 움직임 줄이기: 정지 그림 그대로
    let gl: WebGLRenderingContext | null = null, def: CoverDef<unknown> | null = null, st: unknown = null, raf = 0, dead = false, visible = false, began = false;
    const txt = document.createElement("canvas"); txt.width = 1024; txt.height = 1536;
    let px = 0, py = 0, cx = 0, cy = 0, lastMove = -1e9, boxW = 0, boxH = 0;
    let drop = 0, glitch = 0, glitchAt = performance.now() + (meta.glitch?.first ?? 0), fx = "";
    let last = performance.now();

    const sizeGL = () => {
      if (!gl || !def || !boxW) return;
      const d = Math.min(2, devicePixelRatio || 1), w = Math.min(1000, Math.round(boxW * d)), hh = Math.round(w * boxH / boxW);
      if (canvas.width !== w || canvas.height !== hh || !began) { canvas.width = w; canvas.height = hh; def.resize(gl, st, w, hh); }
    };
    const frame = (now: number) => {
      raf = 0;
      if (dead || !gl || !def) return;
      const t = now / 1000, dt = Math.min(0.05, (now - last) / 1000); last = now;
      const idle = now - lastMove > 1600;
      const wx = idle ? Math.sin(t * 0.45) * 0.5 : px, wy = idle ? Math.cos(t * 0.33) * 0.3 : py;
      cx += (wx - cx) * Math.min(1, dt * 3.5); cy += (wy - cy) * Math.min(1, dt * 3.5);
      if (meta.glitch && now > glitchAt) { glitch = meta.glitch.level; glitchAt = now + 5200 + Math.random() * 3800; }
      glitch *= Math.exp(-dt * 14); drop *= Math.exp(-dt * meta.dropDecay);
      const f: Frame = { t, now, dt, cx, cy, drop, glitch, w: canvas.width, h: canvas.height };
      def.frame(gl, st, f);
      if (def.fx) { const v = def.fx(st) ?? ""; if (v !== fx) { fx = v; if (v) el.dataset.fx = v; else delete el.dataset.fx; } }
      if (!began) { began = true; setLive(true); }
      if (visible && !document.hidden) raf = requestAnimationFrame(frame);
    };
    const run = () => { if (!raf && gl && visible && !document.hidden && !dead) { last = performance.now(); raf = requestAnimationFrame(frame); } };
    const stop = () => { if (raf) cancelAnimationFrame(raf); raf = 0; };

    const init = (d: CoverDef<unknown>, imgs: HTMLImageElement[]) => {
      const g = canvas.getContext("webgl", { antialias: false, premultipliedAlpha: false });
      if (!g) return;
      const family = archivo.style.fontFamily, letters = !!meta.letters;
      drawText(letters, txt, family);
      st = d.setup(g, imgs, txt); def = d; gl = g; sizeGL();
      if (letters && d.text) {
        // 글꼴이 늦게 오면 글자 그림을 다시 그린다(시안과 같음).
        document.fonts?.load(`400 100px ${family}`).then(() => {
          if (!gl || dead) return;
          drawText(letters, txt, family); d.text?.(gl, st, txt);
        }).catch(() => undefined);
      }
      run();
    };
    // 정지 그림을 받은 뒤(실패해도) 텍스처를 받는다.
    const stillReady = () => new Promise<void>(res => {
      const im = still.current;
      if (!im || im.complete) { res(); return; }
      im.addEventListener("load", () => res(), { once: true }); im.addEventListener("error", () => res(), { once: true });
    });
    const begin = () => {
      // WebGL이 없으면 움직임 그림을 받지 않는다(정지 그림 그대로 — 쓸모없는 전송 없음). 같은 속성으로 다시 부르면 같은 맥락이 돌아온다(init).
      if (!canvas.getContext("webgl", { antialias: false, premultipliedAlpha: false })) return;
      Promise.all([meta.load(), stillReady()]).then(([m]) => dead ? null : loadAll(kind, m.default.files, still.current).then(imgs => [m.default, imgs] as const)).then(r => {
        if (!r || dead) return;
        try { init(r[0], r[1]); } catch { gl = null; def = null; }
      }).catch(() => undefined);
    };

    const onMove = (e: PointerEvent) => { const r = el.getBoundingClientRect(); px = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - 0.5) * 2)); py = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height - 0.5) * 2)); lastMove = performance.now(); };
    const onLost = (e: Event) => { e.preventDefault(); stop(); gl = null; def = null; setLive(false); };
    const onVis = () => { if (document.hidden) stop(); else run(); };
    el.addEventListener("pointermove", onMove);
    canvas.addEventListener("webglcontextlost", onLost);
    document.addEventListener("visibilitychange", onVis);
    const ro = new ResizeObserver(es => { const r = es[es.length - 1].contentRect; if (r.width) { boxW = r.width; boxH = r.height; sizeGL(); } }); ro.observe(el);
    // 화면 밖이면 멈춘다(시안 IntersectionObserver). start="near"는 화면에 들어오기 시작하면 그림을 받는다.
    let begun = false;
    if (start === "eager") { begun = true; begin(); }
    const io = new IntersectionObserver(es => {
      const near = es.some(e => e.isIntersecting);
      if (near && !begun) { begun = true; begin(); }
    });
    const seen = new IntersectionObserver(es => { visible = es.some(e => e.isIntersecting); if (visible) run(); else stop(); });
    io.observe(el); seen.observe(el);
    hitRef.current = () => { drop = 1; glitch = 1; if (def) def.hit?.(st, performance.now()); vibrate(meta.vib); };

    return () => {
      dead = true; stop(); io.disconnect(); seen.disconnect(); ro.disconnect();
      el.removeEventListener("pointermove", onMove); canvas.removeEventListener("webglcontextlost", onLost); document.removeEventListener("visibilitychange", onVis);
      hitRef.current = () => undefined; delete el.dataset.fx;
      // 그래픽 메모리를 바로 돌려준다(벽에서 표지를 바꾸거나 페이지를 떠나면). 이 차례에 만든 맥락만 — 돌려준 캔버스는 다시 켤 때 새 칸으로 바꾼다.
      if (gl) { try { (gl as WebGLRenderingContext).getExtension("WEBGL_lose_context")?.loseContext(); } catch { /* 없음 */ } setLive(false); setGen(n => n + 1); }
    };
  }, [kind, start, active, armed, meta]);

  const press = () => {
    if (react) {
      hitRef.current();
      const p = meta.press;
      if (p) { setPressing(false); requestAnimationFrame(() => setPressing(true)); clearTimeout(pressTimer.current); pressTimer.current = window.setTimeout(() => setPressing(false), p.ms); }
    }
    onPress?.();
  };
  const show = live && active;
  return <div ref={cov} className={`${s.cov} ${meta.bg} ${pressing && meta.press ? meta.press.cls : ""} ${className ?? ""} ${archivo.className}`} style={{ aspectRatio: meta.ratio }}
    role="button" tabIndex={0} aria-label={label} data-cover={kind} data-cover-live={show ? "1" : "0"}
    onClick={press} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); press(); } }}>
    <picture>
      <source srcSet={armed ? `${BASE}/${kind}/static.webp` : undefined} type="image/webp" />
      <img ref={still} className={s.still} src={armed ? `${BASE}/${kind}/static.jpg` : undefined} alt={alt} width={880} height={meta.h}
        fetchPriority={start === "eager" ? "high" : "low"} loading={start === "eager" ? "eager" : "lazy"} decoding="async" hidden={show || !armed} />
    </picture>
    {active ? <canvas key={gen} ref={glc} className={s.gl} hidden={!show} aria-hidden="true" /> : null}
    {kind === "y2027" ? <div className={s.ttl} aria-hidden="true"><b className={anton.className}>{[..."2027"].map((ch, i) => <span key={i} style={{ ["--i" as string]: i }}>{ch}</span>)}</b></div> : null}
    {children}
  </div>;
}
