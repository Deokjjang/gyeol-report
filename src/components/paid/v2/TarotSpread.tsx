"use client";
/**
 * PKG-1 02 — 읽는 중 두 번 뽑는 타로(① 올해의 카드 4장 · 세 장 / ② 답의 카드 11장 · 한 장). 클라이언트.
 *  - 정직한 뽑기: 부채에는 그 책에서 아직 안 뽑힌 장수만큼 엎어진 뒷면만 놓인다(어느 뒷면에도 미리 정해 둔 카드가 없다).
 *    고르는 순간 서버가 남은 카드에서 무작위로 정해 저장하고(tarotStore — crypto), 그 값을 받아 뒤집는다. 다시 열면 놓인 그대로(연출 없음).
 *  - 390px: 부채를 옆으로 밀어 돌리고(가운데 카드가 들린다), 가운데 카드를 누르면 고른다. 옆 카드를 누르면 가운데로 온다. 화살표 키도 같다.
 *  - 연출(transform · opacity만): 섞기(두 갈래로 갈라졌다 합쳐짐) → 펼치기(숨 쉬듯) → 고르기(들림 · 금빛 테두리 · 자리로 날아감) →
 *    뒤집기(3D · 자개 · 금박 빛 한 번) → 역방향은 천천히 180° → 이름 → 해석. 움직임 줄이기면 바로 결과. 안드로이드는 고를 때 짧은 진동.
 *  - 그림은 뽑힌 카드만 불러온다(뒷면 한 장 · 지연 불러오기).
 *  - 이 파일은 TarotSpot(감싸개)이 import()로 따로 나뉜 조각으로 불러온다 — 같은 주소를 쓰는 종합 책 JS에 섞이지 않게. 뽑기 상태는 tarotContext.
 *  - 해석은 작가 없이 재료로 조립(tarotSpread.readingOf — 자리 틀 → 뜻 → 「올해」 · 영역 칸 → 계산 다리 → ②만 조언). ①은 세 장을 잇는 한 문단.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type PointerEvent, type Ref } from "react";
import t from "./tarot.module.css";
import {
  CARD_BACK, DECK_SIZE, SLOT_NAME, SPOT_SLOTS, cardImage, nextSlot, pickAt, readingOf, yearLink,
  type ReadingCtx, type ShownPick, type TarotPick, type TarotSpot,
} from "../../../lib/paid/v2/tarotSpread";
import { TAROT } from "../../../lib/paid/v2/tarot";
import { useTarot } from "./tarotContext";

const EASE = "cubic-bezier(.2, .75, .1, 1)";
const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
const REDUCE_Q = "(prefers-reduced-motion: reduce)";
const reduceNow = () => window.matchMedia?.(REDUCE_Q).matches === true;
const reduceSub = (cb: () => void) => { const m = window.matchMedia?.(REDUCE_Q); m?.addEventListener("change", cb); return () => m?.removeEventListener("change", cb); };
/** 움직임 줄이기 설정(서버 그림은 false — 연출 없는 놓인 모양은 같다). */
const useReducedMotion = () => useSyncExternalStore(reduceSub, reduceNow, () => false);
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number; readonly rot: number };
type Reveal = { readonly slot: number; readonly from: Rect | null; readonly result: ShownPick | null };

/** 부채 모양(폭에 따라): 카드 폭 · 반지름 · 한 장 각도 · 보이는 각도. */
function fanGeom(w: number, n: number) {
  const cardW = w >= 520 ? 72 : 58, cardH = Math.round(cardW * 1.714), R = cardH * 3.2, arm = R + cardH;
  const half = Math.max(12, w / 2 - cardW / 2 - 4), maxA = (Math.asin(Math.min(0.95, half / arm)) * 180) / Math.PI;
  const step = clamp(n > 1 ? (2 * maxA) / (n - 1) : 0, 6, 9);
  const drop = arm * (1 - Math.cos((maxA * Math.PI) / 180));
  return { cardW, cardH, arm, maxA, step, perCard: (R + cardH / 2) * ((step * Math.PI) / 180), height: Math.ceil(cardH + drop + 34) };
}

/** 뒷면 한 장(같은 그림 한 번만 불러온다 · 지연 불러오기). face = 고를 때 날아갈 자리를 재는 표시. */
const BackFace = ({ face }: { face?: boolean }) => (
  <span className={`${t.face} ${t.back}`} data-face={face ? "" : undefined}>
    {/* eslint-disable-next-line @next/next/no-img-element -- 카드 그림은 그대로 낸다(뒷면은 무손실 · 위아래 정확한 대칭 — 다시 인코딩하지 않는다) */}
    <img src={CARD_BACK} alt="" loading="lazy" decoding="async" draggable={false} />
  </span>
);

/** 카드 한 장(뒷면 · 앞면). 앞면은 받은 카드만(src 없으면 그리지 않는다). */
function Faces({ card, reversed, sheenRef }: { card: number | null; reversed?: boolean; sheenRef?: Ref<HTMLSpanElement> }) {
  return (
    <>
      <BackFace />
      {card !== null ? (
        <span className={`${t.face} ${t.front}`}>
          {/* eslint-disable-next-line @next/next/no-img-element -- 카드 그림 원본 그대로(뽑힌 카드만 불러온다) */}
          <img src={cardImage(card)} alt={`${TAROT[card].ko} 카드${reversed ? "(역방향)" : ""}`} loading="lazy" decoding="async" draggable={false} />
          <span className={t.sheen} ref={sheenRef} aria-hidden="true" />
        </span>
      ) : null}
    </>
  );
}

/** 자리에 놓인 카드(앞면 · 역방향은 180°) — 다시 열기와 연출 끝이 같은 모양. */
const Placed = ({ p }: { p: TarotPick }) => (
  <span className={t.turn} data-rev={p.reversed ? "" : undefined}><span className={t.flip} data-shown=""><Faces card={p.card} reversed={p.reversed} /></span></span>
);

/** 고른 카드: 부채 자리에서 날아와(FLIP) 받은 값으로 뒤집힌다 → 역방향이면 천천히 180° → onDone. */
function RevealCard({ from, result, reduce, onDone }: { from: Rect | null; result: ShownPick | null; reduce: boolean; onDone: () => void }) {
  const box = useRef<HTMLSpanElement>(null), flip = useRef<HTMLSpanElement>(null), turn = useRef<HTMLSpanElement>(null), sheen = useRef<HTMLSpanElement>(null);
  const [landed, setLanded] = useState(reduce || !from);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || reduce || !from || typeof el.animate !== "function") { setLanded(true); return; }
    const to = el.getBoundingClientRect();
    const dx = from.x + from.w / 2 - (to.left + to.width / 2), dy = from.y + from.h / 2 - (to.top + to.height / 2), sc = from.w / Math.max(1, to.width);
    const a = el.animate([{ transform: `translate(${dx}px, ${dy}px) rotate(${from.rot}deg) scale(${sc})` }, { transform: "translate(0, -10px) scale(1.04)", offset: 0.82 }, { transform: "none" }], { duration: 620, easing: EASE });
    a.finished.then(() => setLanded(true), () => setLanded(true));
    return () => a.cancel();
  }, [from, reduce]);
  const done = useRef(false);
  useEffect(() => {
    if (!landed || !result || done.current) return;
    let dead = false;
    (async () => {
      const img = new Image();
      img.src = cardImage(result.pick.card);
      await Promise.race([img.decode().catch(() => {}), wait(2500)]);
      if (dead) return;
      const f = flip.current, z = turn.current, sh = sheen.current;
      if (!reduce && f && typeof f.animate === "function") {
        sh?.animate([{ opacity: 0, transform: "translateX(-120%) rotate(18deg)" }, { opacity: 0.95, transform: "translateX(0) rotate(18deg)", offset: 0.5 }, { opacity: 0, transform: "translateX(120%) rotate(18deg)" }], { duration: 900, delay: 380, easing: "ease-out", fill: "both" });
        // 앞면은 90°를 넘는 순간에만 켠다(같은 시간 · 같은 곡선의 계단) — 뒷면 가림(backface-visibility)이 안 먹는 WebKit에서도 날아오는 동안 앞면이 비치지 않게.
        f.querySelector<HTMLElement>(`.${t.front}`)?.animate([{ opacity: 0 }, { opacity: 0, offset: 0.5 }, { opacity: 1, offset: 0.5 }, { opacity: 1 }], { duration: 780, easing: EASE, fill: "forwards" });
        await f.animate([{ transform: "rotateY(0deg)" }, { transform: "rotateY(90deg) scale(1.06)", offset: 0.5 }, { transform: "rotateY(180deg)" }], { duration: 780, easing: EASE, fill: "forwards" }).finished.catch(() => {});
        if (dead) return;
        if (result.pick.reversed && z) { await wait(260); await z.animate([{ transform: "rotate(0deg)" }, { transform: "rotate(180deg)" }], { duration: 1200, easing: "ease-in-out", fill: "forwards" }).finished.catch(() => {}); }
        await wait(160);
      }
      if (dead) return;
      done.current = true;
      onDone();
    })();
    return () => { dead = true; };
  }, [landed, result, reduce, onDone]);
  return (
    <span ref={box} className={t.reveal} data-landed={landed ? "" : undefined}>
      <span ref={turn} className={t.turn}><span ref={flip} className={t.flip}><Faces card={result?.pick.card ?? null} reversed={result?.pick.reversed} sheenRef={sheen} /></span></span>
    </span>
  );
}

/** 섞기: 더미가 두 갈래로 갈라졌다 촤르륵 합쳐짐(두 번). */
async function shuffle(deck: HTMLElement): Promise<void> {
  const cards = [...deck.querySelectorAll<HTMLElement>("[data-deck]")];
  if (!cards.length || typeof cards[0].animate !== "function") return;
  for (let round = 0; round < 2; round++) {
    const split = cards.map((c, k) => { const side = k % 2 ? 1 : -1; return c.animate([{ transform: "none" }, { transform: `translateX(${side * 54}px) rotate(${side * 7}deg) translateY(${-4 + (k % 3)}px)` }], { duration: 300, easing: EASE, fill: "forwards" }); });
    await Promise.all(split.map(a => a.finished.catch(() => {})));
    const merge = cards.map((c, k) => { const side = k % 2 ? 1 : -1; return c.animate([{ transform: `translateX(${side * 54}px) rotate(${side * 7}deg)` }, { transform: "none" }], { duration: 260, delay: k * 38, easing: "ease-in", fill: "forwards" }); });
    await Promise.all(merge.map(a => a.finished.catch(() => {})));
  }
}

const DECK_SHOWN = 10;

export function TarotSpread({ spot, ctx }: { spot: TarotSpot; ctx: ReadingCtx }) {
  const { picks, draw, add } = useTarot();
  const all = useMemo(() => picks.map(p => p.pick), [picks]);
  const total = SPOT_SLOTS[spot];
  const mine = picks.filter(p => p.pick.spot === spot);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [fresh, setFresh] = useState<readonly number[]>([]);
  const [stage, setStage] = useState<"stack" | "shuffle" | "fan">(mine.length ? "fan" : "stack");
  const [err, setErr] = useState(false);
  const reduce = useReducedMotion();
  const [w, setW] = useState(342);
  const root = useRef<HTMLDivElement>(null), deck = useRef<HTMLDivElement>(null), fan = useRef<HTMLDivElement>(null);
  const left = DECK_SIZE - picks.length - (reveal && !reveal.result ? 1 : 0);
  const full = nextSlot(all, spot) === null && !reveal;
  const g = fanGeom(w, left);
  const [focusRaw, setFocus] = useState(() => Math.floor((DECK_SIZE - picks.length - 1) / 2));
  /** 부채 가운데(남은 장수가 줄면 범위 안으로). 움직임 줄이기면 섞기 없이 바로 펼친다. */
  const focus = clamp(focusRaw, 0, Math.max(0, left - 1)), view = reduce && stage !== "fan" ? "fan" : stage;
  const [drag, setDrag] = useState(false);
  const [enter, setEnter] = useState(false);
  const d0 = useRef<{ x: number; f: number; id: number; moved: boolean } | null>(null);
  const moved = useRef(false);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // 처음 보이면 섞고 펼친다(이미 뽑은 자리 · 움직임 줄이기면 바로 펼침).
  // 섞기 끝은 마운트 동안만 본다 — stage가 shuffle로 바뀌며 이 효과가 정리돼도 섞던 것은 끝까지 가서 펼친다(정리에 묶으면 섞기에서 멈춘다).
  const alive = useRef(false);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    if (stage !== "stack" || full || reduce) return;
    const el = deck.current;
    let dead = false;
    if (!el || typeof IntersectionObserver === "undefined") { const k = setTimeout(() => setStage("fan"), 0); return () => clearTimeout(k); }
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting || dead) return;
      io.disconnect();
      setStage("shuffle");
      shuffle(el).then(() => { if (alive.current) { setEnter(true); setStage("fan"); } });
    }, { threshold: 0.6 });
    io.observe(el);
    return () => { dead = true; io.disconnect(); };
  }, [stage, full, reduce]);

  const pick = useCallback((i: number) => {
    if (!draw || reveal) return;
    const slot = nextSlot(all, spot);
    if (slot === null) return;
    const el = fan.current?.querySelector<HTMLElement>(`[data-i="${i}"] [data-face]`);
    const r = el?.getBoundingClientRect();
    const rot = (i - focus) * g.step;
    try { navigator.vibrate?.(12); } catch { /* 진동 없음 */ }
    setErr(false);
    setReveal({ slot, from: r ? { x: r.left, y: r.top, w: r.width, h: r.height, rot } : null, result: null });
    draw(spot, slot).then(res => {
      if (!res.ok) { setReveal(null); setErr(true); return; }
      const sp: ShownPick = { pick: res.pick, side: res.side };
      add(sp);
      setReveal(cur => (cur && cur.slot === slot ? { ...cur, result: sp } : cur));
    }, () => { setReveal(null); setErr(true); });
  }, [draw, reveal, all, spot, focus, g.step, add]);
  const revealSlot = useRef<number | null>(null);
  useEffect(() => { revealSlot.current = reveal?.slot ?? null; }, [reveal]);
  const onRevealDone = useCallback(() => {
    const s = revealSlot.current;
    if (s !== null) setFresh(f => (f.includes(s) ? f : [...f, s]));
    setReveal(null);
  }, []);

  const center = Math.round(focus);
  const onDown = (e: PointerEvent<HTMLDivElement>) => { d0.current = { x: e.clientX, f: focus, id: e.pointerId, moved: false }; moved.current = false; };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = d0.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x;
    if (!d.moved && Math.abs(dx) > 6) { d.moved = true; moved.current = true; setDrag(true); try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* 없음 */ } }
    if (d.moved) setFocus(clamp(d.f - dx / g.perCard, 0, Math.max(0, left - 1)));
  };
  const onUp = () => { if (d0.current?.moved) setFocus(f => Math.round(f)); d0.current = null; setDrag(false); };
  const onCard = (i: number) => { if (moved.current) { moved.current = false; return; } if (i === center) pick(i); else setFocus(i); };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowLeft") { e.preventDefault(); setFocus(f => clamp(Math.round(f) - 1, 0, left - 1)); }
    if (e.key === "ArrowRight") { e.preventDefault(); setFocus(f => clamp(Math.round(f) + 1, 0, left - 1)); }
  };

  const slots = Array.from({ length: total }, (_, i) => i);
  const placed = slots.map(i => (reveal?.slot === i ? null : pickAt(all, spot, i)));
  const readings = slots.map(i => {
    const p = placed[i], sp = p ? picks.find(x => x.pick === p) : null;
    return sp ? readingOf(sp.pick, sp.side, ctx) : null;
  });
  const link = spot === "year" && readings.every(Boolean) ? yearLink(all) : null;

  return (
    <div ref={root} className={t.spread} data-tarot={spot} data-block="figure" data-stage={full ? "done" : view} style={{ "--cw": `${g.cardW}px`, "--ch": `${g.cardH}px` } as CSSProperties}>
      <div className={t.slots} data-n={total}>
        {slots.map(i => (
          <div key={i} className={t.slot} data-slot={i} data-filled={placed[i] ? "" : undefined}>
            <span className={t.slotCard}>
              {reveal?.slot === i ? <RevealCard from={reveal.from} result={reveal.result} reduce={reduce} onDone={onRevealDone} /> : placed[i] ? <Placed p={placed[i]!} /> : <span className={t.slotEmpty} aria-hidden="true" />}
            </span>
            <span className={t.slotName}>{SLOT_NAME[spot][i]}</span>
          </div>
        ))}
      </div>

      {!full ? (
        <div className={t.table}>
          {view !== "fan" ? (
            <div ref={deck} className={t.deck} aria-hidden="true">
              {Array.from({ length: DECK_SHOWN }, (_, k) => (
                <span key={k} className={t.deckCard} data-deck="" style={{ "--k": k } as CSSProperties}><BackFace /></span>
              ))}
            </div>
          ) : (
            <div ref={fan} className={t.fan} role="group" aria-label={`엎어 둔 카드 ${left}장 — 가운데 카드를 누르면 골라요`} tabIndex={0} onKeyDown={onKey}
              onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} data-drag={drag ? "" : undefined} data-enter={enter ? "" : undefined} style={{ height: g.height }}>
              {Array.from({ length: left }, (_, i) => {
                const a = (i - focus) * g.step, hidden = Math.abs(a) > g.maxA + g.step * 0.6;
                return (
                  <button key={i} type="button" className={t.fanCard} data-i={i} data-center={i === center && !reveal ? "" : undefined} tabIndex={hidden ? -1 : 0}
                    aria-label={i === center ? "가운데 카드 — 눌러서 고르기" : "엎어 둔 카드 — 가운데로 가져오기"} aria-hidden={hidden || undefined}
                    style={{ transform: `translateX(-50%) rotate(${a}deg)`, transformOrigin: `50% ${g.arm}px`, opacity: hidden ? 0 : 1, pointerEvents: hidden ? "none" : undefined, zIndex: 100 - Math.abs(i - center), "--k": i } as CSSProperties}
                    onClick={() => onCard(i)} disabled={!draw || !!reveal}>
                    <span className={t.lift}><span className={t.breath}><BackFace face /></span></span>
                  </button>
                );
              })}
            </div>
          )}
          <p className={t.hint}>
            <span>남은 카드 {left}장</span>
            {draw ? <span>{left > 7 ? "옆으로 밀어 돌리고, " : ""}가운데 카드를 눌러 골라요. 지금 뽑지 않아도 엎어 둔 채로 기다려요.</span> : null}
          </p>
          {err ? <p className={t.err} role="status">지금은 카드를 뽑을 수 없어요. 잠시 뒤 다시 눌러 주세요.</p> : null}
        </div>
      ) : null}

      <div className={t.readings} aria-live="polite">
        {readings.map((r, i) => (r ? (
          <article key={i} className={t.reading} data-reading={i} data-fresh={fresh.includes(i) ? "" : undefined} data-rev={r.reversed ? "" : undefined}>
            <h3 className={t.readingHead}>
              <span className={t.readingSlot}>{r.slotName}</span>
              <span className={t.readingName}><span className={t.roman}>{r.roman}</span> {r.ko}<span className={t.readingEn}>{r.en}</span>{r.reversed ? <span className={t.badge}>역방향</span> : null}</span>
            </h3>
            <div className={t.readingBody}>
              <p className={t.art}>{r.art}</p>
              <p className={t.para} data-block="text">{r.frame} {r.meaning}</p>
              <p className={t.para} data-block="text">{r.field}{r.bridge ? ` ${r.bridge}` : ""}</p>
              {r.advice ? <p className={t.para} data-block="text">{r.advice}</p> : null}
            </div>
          </article>
        ) : null))}
        {link ? <p className={`${t.para} ${t.link}`} data-block="text" data-tarot-link="" data-fresh={fresh.length ? "" : undefined}>{link}</p> : null}
      </div>
    </div>
  );
}
