"use client";
/**
 * 살아 있는 표지(MAIN-01 §9 · §11 · MAIN-02 1): 확인된 시안(assets/{answerme,y2027}/reference.html)의 셰이더 · 시간 · 누름 · 깜빡임(answerme만) · 박자(y2027) ·
 * 화면 밖이면 멈춤 · 움직임 줄이기를 그대로 옮긴다.
 *  - 처음에는 정지 그림(static.webp — 애시드 처리된 그림, 생 사진은 보이지 않는다)을 보이고, WebGL이 첫 장면을 그리면 바꾼다.
 *    WebGL이 없거나 실패하거나 움직임 줄이기면 정지 그림 그대로(누르면 이동만).
 *  - 기기 픽셀 비율 최대 2 · 캔버스 폭 최대 1000(시안과 같음). start="near"는 화면에 들어오기 시작할 때 그림을 받고 시작한다(두 번째 표지 — 첫 화면 바로 아래라 여유를 두면 처음부터 받는다).
 *  - 움직임 그림(텍스처)은 그 표지의 정지 그림을 다 받은 뒤에 받는다 — 첫 화면의 가장 큰 그림(LCP = 첫 표지 정지 그림)과 전송을 다투지 않게.
 *  - 라벨(「나 회피형이야?」)과 「2027」 글자는 HTML이다. 표지 안에 결리포트 로고는 넣지 않는다.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { anton, archivo } from "./coverFonts";
import { ANSWERME_FS, VERTEX, Y2027_FS } from "./coverShaders";
import s from "./main.module.css";


export type CoverKind = "answerme" | "y2027";
const BASE = "/covers";
/** 시안의 창(win)과 비율 — README(assets) 그대로. */
const SPEC = {
  answerme: { win: [0.02, 0.03, 0.96, 0.945] as const, ratio: "983 / 1452", files: ["cover.webp", "eyes.png", "maps.png", "paper.webp"], vib: [14, 40, 20], glitchFirst: 4500, glitchLevel: 0.6, dropDecay: 2.6 },
  y2027: { win: [0.02, 0.127, 0.96, 0.848] as const, ratio: "983 / 1302", files: ["cover.webp", "maps.png"], vib: [18, 40, 18, 40, 30], glitchFirst: 4200, glitchLevel: 0.7, dropDecay: 2.4 },
} as const;
const BPS = 118 / 60;
const vibrate = (p: readonly number[]) => { try { navigator.vibrate?.([...p]); } catch { /* 지원 안 함 */ } };
const load = (src: string) => new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.decoding = "async"; i.onload = () => res(i); i.onerror = rej; i.src = src; });

/** 글자 그림(1024×1536, 이미지 좌표): answerme = 「ANSWER」 빨강 채널 · 「ME!」 초록 채널(시안 drawText 그대로). y2027 = 비움(시안과 같음 — 「2027」은 HTML). */
function drawText(kind: CoverKind, c: HTMLCanvasElement, family: string) {
  const x = c.getContext("2d"); if (!x) return;
  x.clearRect(0, 0, 1024, 1536);
  if (kind !== "answerme") return;
  x.globalCompositeOperation = "lighter"; x.textAlign = "center";
  x.font = `400 300px ${family}, "Arial Black", Impact, sans-serif`;
  x.fillStyle = "rgb(255,0,0)"; x.save(); x.translate(512, 392); x.scale(0.68, 1.5); x.fillText("ANSWER", 0, 0); x.restore();
  x.fillStyle = "rgb(0,255,0)"; x.save(); x.translate(990, 1462); x.scale(0.8, 1.25); x.textAlign = "right"; x.fillText("ME!", 0, 0); x.restore();
}

type Props = {
  kind: CoverKind;
  /** "eager" = 바로 그림을 받는다(첫 표지) · "near" = 화면에 가까워질 때(두 번째 표지). */
  start?: "eager" | "near";
  label: string;
  /** 누름: 효과(드롭 · 글리치 · 진동)를 낸 뒤 부른다. */
  onPress?: () => void;
  children?: ReactNode;
  alt: string;
};

export function LivingCover({ kind, start = "eager", label, onPress, children, alt }: Props) {
  const spec = SPEC[kind];
  const cov = useRef<HTMLDivElement>(null), glc = useRef<HTMLCanvasElement>(null), still = useRef<HTMLImageElement>(null);
  /** live = WebGL이 첫 장면을 그림(정지 그림을 감춘다). */
  const [live, setLive] = useState(false), [dropping, setDropping] = useState(false);
  const hitRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    const el = cov.current, canvas = glc.current;
    if (!el || !canvas) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return; // 움직임 줄이기: 정지 그림 그대로
    let gl: WebGLRenderingContext | null = null, raf = 0, dead = false, visible = false, began = false;
    const U: Record<string, WebGLUniformLocation | null> = {};
    const txt = document.createElement("canvas"); txt.width = 1024; txt.height = 1536;
    let txTex: WebGLTexture | null = null;
    let px = 0, py = 0, cx = 0, cy = 0, lastMove = -1e9;
    let drop = 0, glitch = 0, glitchAt = performance.now() + spec.glitchFirst;
    let blinkAt = performance.now() + 1500, blinkStart = -1;
    let last = performance.now();

    const blink = (now: number) => {
      if (kind !== "answerme") return 0;
      if (blinkStart < 0 && now > blinkAt) blinkStart = now;
      if (blinkStart < 0) return 0;
      const e = now - blinkStart; const c = e < 75 ? e / 75 : e < 115 ? 1 : e < 225 ? 1 - (e - 115) / 110 : 0;
      if (e >= 225) { blinkStart = -1; blinkAt = now + 2600 + Math.random() * 2400; }
      return c * c * (3 - 2 * c);
    };
    const sizeGL = () => {
      if (!gl) return; const r = el.getBoundingClientRect(); if (!r.width) return;
      const d = Math.min(2, devicePixelRatio || 1), w = Math.min(1000, Math.round(r.width * d)), hh = Math.round(w * r.height / r.width);
      if (canvas.width !== w || canvas.height !== hh) { canvas.width = w; canvas.height = hh; gl.viewport(0, 0, w, hh); }
      const win = spec.win, wa = win[2] * 1024 / (win[3] * 1536), ca = w / hh;
      if (ca < wa) { const sc = win[2] * ca / wa; gl.uniform4f(U.uFit, sc, win[3], win[0] + (win[2] - sc) / 2, win[1]); }
      else if (kind === "answerme") { const sc = win[3] * wa / ca; gl.uniform4f(U.uFit, win[2], sc, win[0], win[1]); }
      else { const sc = win[3] * wa / ca; gl.uniform4f(U.uFit, win[2], sc, win[0], win[1] + (win[3] - sc) * 0.4); }
    };
    const frame = (now: number) => {
      raf = 0;
      if (dead || !gl) return;
      const t = now / 1000, dt = Math.min(0.05, (now - last) / 1000); last = now;
      const idle = now - lastMove > 1600;
      const wx = idle ? Math.sin(t * 0.45) * 0.5 : px, wy = idle ? Math.cos(t * 0.33) * 0.3 : py;
      cx += (wx - cx) * Math.min(1, dt * 3.5); cy += (wy - cy) * Math.min(1, dt * 3.5);
      if (now > glitchAt) { glitch = spec.glitchLevel; glitchAt = now + 5200 + Math.random() * 3800; }
      glitch *= Math.exp(-dt * 14); drop *= Math.exp(-dt * spec.dropDecay);
      gl.uniform2f(U.uRes, canvas.width, canvas.height); gl.uniform2f(U.uPar, cx, cy); gl.uniform1f(U.uT, t);
      gl.uniform1f(U.uDrop, drop); gl.uniform1f(U.uGlitch, glitch);
      if (kind === "answerme") { gl.uniform1f(U.uBlink, blink(now)); gl.uniform1f(U.uBoil, Math.floor(t * 8)); }
      else gl.uniform1f(U.uBeat, Math.pow(1 - ((t * BPS) % 1), 3));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (!began) { began = true; setLive(true); }
      if (visible && !document.hidden) raf = requestAnimationFrame(frame);
    };
    const run = () => { if (!raf && gl && visible && !document.hidden && !dead) { last = performance.now(); raf = requestAnimationFrame(frame); } };
    const stop = () => { if (raf) cancelAnimationFrame(raf); raf = 0; };

    const init = (imgs: HTMLImageElement[]) => {
      const g = canvas.getContext("webgl", { antialias: false, premultipliedAlpha: false });
      if (!g) return;
      const mk = (ty: number, src: string) => { const sh = g.createShader(ty)!; g.shaderSource(sh, src); g.compileShader(sh); if (!g.getShaderParameter(sh, g.COMPILE_STATUS)) throw new Error("shader"); return sh; };
      const pr = g.createProgram()!; g.attachShader(pr, mk(g.VERTEX_SHADER, VERTEX)); g.attachShader(pr, mk(g.FRAGMENT_SHADER, kind === "answerme" ? ANSWERME_FS : Y2027_FS)); g.linkProgram(pr);
      if (!g.getProgramParameter(pr, g.LINK_STATUS)) throw new Error("link");
      g.useProgram(pr);
      g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), g.STATIC_DRAW);
      const loc = g.getAttribLocation(pr, "p"); g.enableVertexAttribArray(loc); g.vertexAttribPointer(loc, 2, g.FLOAT, false, 0, 0);
      const tex = (i: number, src: TexImageSource) => {
        const t = g.createTexture(); g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, src);
        for (const [k, val] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]] as const) g.texParameteri(g.TEXTURE_2D, k, val);
        return t;
      };
      imgs.forEach((im, i) => tex(i, im));
      drawText(kind, txt, archivo.style.fontFamily); txTex = tex(imgs.length, txt);
      const names = kind === "answerme"
        ? ["uImg", "uEye", "uMap", "uPaper", "uTxt", "uRes", "uPar", "uFit", "uT", "uBlink", "uDrop", "uGlitch", "uBoil"]
        : ["uImg", "uMap", "uTxt", "uRes", "uPar", "uFit", "uT", "uBeat", "uDrop", "uGlitch"];
      for (const n of names) U[n] = g.getUniformLocation(pr, n);
      (kind === "answerme" ? ["uImg", "uEye", "uMap", "uPaper", "uTxt"] : ["uImg", "uMap", "uTxt"]).forEach((n, i) => g.uniform1i(U[n], i));
      gl = g; sizeGL();
      if (kind === "answerme") {
        // 글꼴이 늦게 오면 글자 그림을 다시 그린다(시안과 같음).
        document.fonts?.load(`400 100px ${archivo.style.fontFamily}`).then(() => {
          if (!gl || dead) return;
          drawText(kind, txt, archivo.style.fontFamily); gl.activeTexture(gl.TEXTURE0 + imgs.length); gl.bindTexture(gl.TEXTURE_2D, txTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, txt);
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
      stillReady().then(() => dead ? [] : Promise.all(spec.files.map(f => load(`${BASE}/${kind}/${f}`)))).then(imgs => {
        if (!imgs.length) return;
        if (dead) return;
        try { init(imgs); } catch { gl = null; }
      }).catch(() => undefined);
    };

    const onMove = (e: PointerEvent) => { const r = el.getBoundingClientRect(); px = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - 0.5) * 2)); py = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height - 0.5) * 2)); lastMove = performance.now(); };
    const onLost = (e: Event) => { e.preventDefault(); stop(); gl = null; setLive(false); };
    const onVis = () => { if (document.hidden) stop(); else run(); };
    el.addEventListener("pointermove", onMove);
    canvas.addEventListener("webglcontextlost", onLost);
    document.addEventListener("visibilitychange", onVis);
    const ro = new ResizeObserver(sizeGL); ro.observe(el);
    // 화면 밖이면 멈춘다(시안 IntersectionObserver). 두 번째 표지는 화면에 들어오기 시작하면 그림을 받는다.
    let begun = false;
    if (start === "eager") { begun = true; begin(); }
    const io = new IntersectionObserver(es => {
      const near = es.some(e => e.isIntersecting);
      if (near && !begun) { begun = true; begin(); }
    });
    const seen = new IntersectionObserver(es => { visible = es.some(e => e.isIntersecting); if (visible) run(); else stop(); });
    io.observe(el); seen.observe(el);
    hitRef.current = () => { drop = 1; glitch = 1; vibrate(spec.vib); };

    return () => {
      dead = true; stop(); io.disconnect(); seen.disconnect(); ro.disconnect();
      el.removeEventListener("pointermove", onMove); canvas.removeEventListener("webglcontextlost", onLost); document.removeEventListener("visibilitychange", onVis);
      hitRef.current = () => undefined;
      // 그래픽 메모리를 바로 돌려준다(페이지를 오가도 표지 2개 이상이 남지 않게).
      try { (gl as WebGLRenderingContext | null)?.getExtension("WEBGL_lose_context")?.loseContext(); } catch { /* 없음 */ }
    };
  }, [kind, start, spec]);

  const press = () => {
    hitRef.current();
    if (kind === "y2027") { setDropping(true); window.setTimeout(() => setDropping(false), 260); }
    onPress?.();
  };
  return <div ref={cov} className={`${s.cov} ${kind === "y2027" ? s.cov27 : s.covAm} ${dropping ? s.drop : ""} ${archivo.className}`} style={{ aspectRatio: spec.ratio }}
    role="button" tabIndex={0} aria-label={label} data-cover={kind} data-cover-live={live ? "1" : "0"}
    onClick={press} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); press(); } }}>
    <picture>
      <source srcSet={`${BASE}/${kind}/static.webp`} type="image/webp" />
      <img ref={still} className={s.still} src={`${BASE}/${kind}/static.jpg`} alt={alt} width={880} height={kind === "answerme" ? 1300 : 1165}
        fetchPriority={start === "eager" ? "high" : "low"} loading={start === "eager" ? "eager" : "lazy"} decoding="async" hidden={live} />
    </picture>
    <canvas ref={glc} className={s.gl} hidden={!live} aria-hidden="true" />
    {kind === "y2027" ? <div className={s.ttl} aria-hidden="true"><b className={anton.className}>{[..."2027"].map((ch, i) => <span key={i} style={{ ["--i" as string]: i }}>{ch}</span>)}</b></div> : null}
    {children}
  </div>;
}
