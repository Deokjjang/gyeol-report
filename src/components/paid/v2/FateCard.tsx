"use client";
/**
 * 운명 카드(PAID-REDESIGN-01 3.2 S6): 뒤집히는 카드 + 홀로그램 박.
 *  - 처음 화면에 들어오면 뒷면에서 앞면으로 한 번 뒤집힌다(동작 줄이기면 앞면 그대로). 누르면 다시 뒤집힌다.
 *  - 기울기: 아이폰은 카드를 누를 때 센서 허락을 묻는다(DeviceOrientationEvent.requestPermission). 허락하면 폰 기울기,
 *    거절 · 센서 없음이면 끌어서 기울인다(끌기는 늘 된다). 안드로이드는 허락 없이 센서가 오면 바로 쓴다.
 *  - 기울기는 --tx · --ty(도), 뒤집힘은 --flip(0 앞 · 1 뒤)로 .fateStage에 둔다. 3D(S6)는 [data-gl="s6-card"]의 data-tx · data-ty · data-flip을 읽는다.
 *  - 센서는 카드가 화면 근처에 있을 때만 듣는다.
 * 앞면 그림은 캔버스(Read 운명 카드)의 다리 아치와 별 34개(같은 씨앗 7)다.
 * 신년운(MAT-3.2 · SELECT-03 §5-3)은 애시드 카드: 앞 · 뒷면 그림을 서버가 그린 SVG(AcidCard.tsx)로 받고(acid), 박 띠 · 이름 글자는 그리지 않는다.
 *  뒤집는 순간에만 짧은 애시드 효과(data-flipping — 색 어긋남 · 흔들림, book.module.css)를 낸다. 동작 줄이기면 뒤집기 연출 · 효과 없이 앞면 그대로.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import s from "./book.module.css";

type Tilt = "none" | "sensor" | "drag";
type OrientationCtor = { requestPermission?: () => Promise<"granted" | "denied"> };

const STARS = (() => {
  let seed = 7;
  const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  return Array.from({ length: 34 }, () => ({ x: +(8 + rnd() * 152).toFixed(1), y: +(10 + rnd() * 120).toFixed(1), r: +(0.6 + rnd() * 1.6).toFixed(1), d: `${(rnd() * 3).toFixed(2)}s` }));
})();

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const MAX_X = 22, MAX_Y = 18;

/** 애시드 카드 뒤집기 효과 길이(ms) — book.module.css acidFlip과 같은 값. */
const ACID_FLIP_MS = 620;

export function FateCard({ name, numeral, acid }: { name: string; numeral: string; acid?: { readonly front: ReactNode; readonly back: ReactNode } }) {
  const isAcid = !!acid;
  const stage = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const [tilt, setTilt] = useState<Tilt>("none");
  const st = useRef({ tx: 0, ty: 0, gx: 0, gy: 0, flip: 0, seen: false, near: false, raf: 0, sensor: false, asked: false, drag: null as null | { x: number; y: number; moved: boolean } });

  useEffect(() => {
    const el = stage.current, c = card.current;
    if (!el || !c) return;
    const S = st.current;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let flipT = 0;
    /** 애시드 카드: 앞 · 뒤가 바뀌는 순간에만 효과(동작 줄이기면 없음). */
    const glitch = () => {
      if (!isAcid || reduce) return;
      window.clearTimeout(flipT); el.dataset.flipping = "";
      flipT = window.setTimeout(() => { delete el.dataset.flipping; }, ACID_FLIP_MS);
    };
    const write = () => {
      el.style.setProperty("--tx", S.tx.toFixed(2)); el.style.setProperty("--ty", S.ty.toFixed(2)); el.style.setProperty("--flip", String(S.flip));
      el.dataset.tx = S.tx.toFixed(2); el.dataset.ty = S.ty.toFixed(2); el.dataset.flip = String(S.flip);
    };
    const loop = () => {
      S.raf = 0;
      S.tx += (S.gx - S.tx) * 0.18; S.ty += (S.gy - S.ty) * 0.18;
      write();
      if (Math.abs(S.gx - S.tx) > 0.05 || Math.abs(S.gy - S.ty) > 0.05) S.raf = requestAnimationFrame(loop);
    };
    const kick = () => { if (!S.raf) S.raf = requestAnimationFrame(loop); };

    const onOrient = (e: DeviceOrientationEvent) => {
      if (!S.near || S.drag || e.beta == null || e.gamma == null) return;
      if (!S.sensor) { S.sensor = true; setTilt("sensor"); }
      const gx = clamp(e.gamma, -MAX_X, MAX_X), gy = clamp(-(e.beta - 45) * 0.6, -MAX_Y, MAX_Y);
      if (Math.abs(gx - S.gx) + Math.abs(gy - S.gy) > 0.3) el.dispatchEvent(new Event("book-input", { bubbles: true }));
      S.gx = gx; S.gy = gy;
      c.dataset.live = ""; kick();
    };
    const listen = () => window.addEventListener("deviceorientation", onOrient);
    const Ctor = (window as unknown as { DeviceOrientationEvent?: OrientationCtor }).DeviceOrientationEvent;
    const needsAsk = typeof Ctor?.requestPermission === "function";
    if (!reduce && Ctor && !needsAsk) listen();
    // 센서가 없는 기기(데스크톱 등)는 첫 끌기에서 「끌기」로 바뀐다(아래 move).

    const io = new IntersectionObserver(([en]) => {
      S.near = en.isIntersecting;
      if (en.isIntersecting && en.intersectionRatio >= 0.6 && !S.seen) {
        S.seen = true;
        if (!reduce) { S.flip = 0; glitch(); write(); }
      }
    }, { threshold: [0, 0.6] });
    io.observe(el);
    if (!reduce) { S.flip = 1; write(); }

    const tap = async () => {
      S.flip = S.flip ? 0 : 1; glitch(); write();
      if (needsAsk && !S.asked && !reduce) {
        S.asked = true;
        try {
          const r = await Ctor!.requestPermission!();
          if (r === "granted") listen(); else setTilt("drag");
        } catch { setTilt("drag"); }
      }
    };
    const down = (e: PointerEvent) => { S.drag = { x: e.clientX, y: e.clientY, moved: false }; el.setPointerCapture(e.pointerId); };
    const move = (e: PointerEvent) => {
      const d = S.drag;
      if (!d) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (!d.moved && Math.hypot(dx, dy) < 6) return;
      if (!d.moved) { d.moved = true; if (!S.sensor) setTilt("drag"); }
      S.gx = clamp((dx / el.clientWidth) * 2 * MAX_X, -MAX_X, MAX_X); S.gy = clamp((-dy / el.clientHeight) * 2 * MAX_Y, -MAX_Y, MAX_Y);
      c.dataset.live = ""; kick();
    };
    const up = () => {
      const d = S.drag; S.drag = null;
      if (!d) return;
      if (!d.moved) { void tap(); return; }
      delete c.dataset.live; S.gx = 0; S.gy = 0; S.tx = 0; S.ty = 0; write();
    };
    const key = (e: KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); void tap(); } };
    el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up); el.addEventListener("keydown", key);
    return () => {
      io.disconnect(); cancelAnimationFrame(S.raf); window.clearTimeout(flipT);
      window.removeEventListener("deviceorientation", onOrient);
      el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); el.removeEventListener("keydown", key);
    };
  }, [isAcid]);

  return (
    <>
      <div ref={stage} className={s.fateStage} data-gl={acid ? undefined : "s6-card"} data-acid={acid ? "" : undefined} data-tilt={tilt} data-tx="0" data-ty="0" data-flip="0"
        role="button" tabIndex={0} aria-label={`운명 카드 ${name} — 누르면 뒤집혀요`}>
        <div ref={card} className={s.fateCard}>
          {acid ? <>
            <div className={`${s.fateFace} ${s.acidFace}`}>{acid.front}</div>
            <div className={`${s.fateFace} ${s.fateBack} ${s.acidFace}`}>{acid.back}</div>
          </> : <>
          <div className={s.fateFace}>
            <svg viewBox="0 0 168 252" aria-hidden="true">
              {STARS.map((t, i) => <circle key={i} className={s.tw} cx={t.x} cy={t.y} r={t.r} fill="#E9E1FF" style={{ animationDelay: t.d }} />)}
              <path d="M24 150 Q84 70 144 150" fill="none" stroke="currentColor" strokeWidth="2" />
              <path d="M24 150 L24 176 M144 150 L144 176 M54 116 L54 176 M84 104 L84 176 M114 116 L114 176" stroke="currentColor" strokeWidth="1.2" strokeOpacity="0.6" />
              <line x1="12" y1="176" x2="156" y2="176" stroke="currentColor" strokeWidth="1.5" />
            </svg>
            <i className={s.holo} />
            <div className={s.fateName}><b>{name}</b><span>{numeral}</span></div>
          </div>
          <div className={`${s.fateFace} ${s.fateBack}`}>
            <svg viewBox="0 0 168 252" aria-hidden="true">
              <rect x="10" y="10" width="148" height="232" rx="10" fill="none" stroke="currentColor" strokeOpacity="0.5" />
              <circle cx="84" cy="126" r="34" fill="none" stroke="currentColor" strokeWidth="1.2" />
              <circle cx="84" cy="126" r="20" fill="none" stroke="currentColor" strokeOpacity="0.5" />
              <path d="M84 70 L84 92 M84 160 L84 182 M28 126 L50 126 M118 126 L140 126" stroke="currentColor" strokeOpacity="0.6" />
            </svg>
            <i className={s.holo} />
          </div>
          </>}
        </div>
      </div>
      <span className={s.fateHint}>{tilt === "sensor" ? (acid ? "폰을 기울여 보세요 · 누르면 뒤집혀요" : "폰을 기울이면 박이 빛을 받아요 · 누르면 뒤집혀요") : tilt === "drag" ? "카드를 끌어 기울여 보세요 · 누르면 뒤집혀요" : "카드를 누르거나 끌어 보세요"}</span>
    </>
  );
}
