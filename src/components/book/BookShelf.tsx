"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Cover } from "../../app/dev/book-preview/BookPages";
import { createCoverflowAuto } from "../../app/dev/book-preview/coverflowAuto";
import { coverOffset, wrapBook } from "../../app/dev/book-preview/model";
import { BOOKS, readerTitle } from "../../lib/book/product";
import s from "../../app/dev/book-preview/book.module.css";
import { AccountEntry } from "../account/AccountSession";
import { interaction } from "../../lib/analytics/client";
import { webEvent } from "../../lib/analytics/web";
import { GiftEventCountdown } from "../growth/GiftEventCountdown";
import { EventPopupHost } from "../event/EventPopup";
import { FORTUNE_REOPEN_LINE } from "../../lib/ops/config";
import { useSalesPaused } from "./useSalesPaused";
import { ShelfDoneWatch } from "./BookDoneNotice";

export function BookShelf({ inputPath, year, authEnabled = false, closed = [] }: { inputPath: string; year: number; authEnabled?: boolean; closed?: readonly string[] }) {
  const [current, setCurrent] = useState(0);
  const auto = useRef<ReturnType<typeof createCoverflowAuto> | null>(null);
  const hovering = useRef(false), dragged = useRef(false), gesture = useRef<{ x: number; y: number; pointerId: number; vertical: boolean } | null>(null);
  const refresh = useRef<() => void>(() => {});
  useEffect(() => {
    // The rotating shelf is the home presentation itself: it is not gated on prefers-reduced-motion (manual arrows/swipe/keys stay).
    const hover = matchMedia("(hover: hover) and (pointer: fine)");
    auto.current = createCoverflowAuto(() => setCurrent(c => wrapBook(c + 1)));
    refresh.current = () => {
      if (document.hidden || !hover.matches) hovering.current = false;
      if (document.hidden) gesture.current = null;
      auto.current?.setActive(!document.hidden && !(hover.matches && hovering.current) && !gesture.current);
    };
    // A touch that ends outside this section (or is taken over by the browser) must never leave the auto-rotation paused.
    const release = () => { if (gesture.current) { gesture.current = null; refresh.current(); } };
    const events = ["pointerup", "pointercancel", "touchend", "touchcancel", "blur", "pagehide"] as const;
    refresh.current(); document.addEventListener("visibilitychange", refresh.current); hover.addEventListener("change", refresh.current);
    events.forEach(name => window.addEventListener(name, release));
    window.addEventListener("pageshow", refresh.current);
    const update = refresh.current;
    return () => { auto.current?.dispose(); document.removeEventListener("visibilitychange", update); hover.removeEventListener("change", update); events.forEach(name => window.removeEventListener(name, release)); window.removeEventListener("pageshow", update); auto.current = null; };
  }, []);
  const select = (n: number) => { auto.current?.interact(); setCurrent(wrapBook(n)); interaction("book_selected", BOOKS[wrapBook(n)].productKey); };
  // W3 P0: 4종 판매 중지면 맨 위 한 줄 + 판매 중인 책 표지에 「잠시 쉬는 중」(닫힌 대운·세운은 원래 안내).
  const paused = useSalesPaused();
  const notice = (key: string) => closed.includes(key) ? FORTUNE_REOPEN_LINE : paused ? "잠시 쉬는 중" : null;
  return <main className={s.root} data-book-home><header className={s.header}><Link href="/" className={s.wordmark}><b>결리포트</b><span>GYEOL REPORT</span></Link>{authEnabled ? <AccountEntry local={inputPath === "/dev/book-flow/input"} /> : <span className={s.login} aria-label="로그인 준비 중">로그인</span>}</header>
    {paused ? <p className={s.salesPausedLine} role="status" data-sales-paused>{paused}</p> : null}
    <GiftEventCountdown signupStrip={authEnabled && inputPath !== "/dev/book-flow/input"} />
    {inputPath === "/dev/book-flow/input" ? null : <EventPopupHost />}
    <ShelfDoneWatch />
    <section className={s.home} aria-label="여섯 권의 책 고르기" tabIndex={0}
      onKeyDown={e => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); select(current + (e.key === "ArrowRight" ? 1 : -1)); } }}
      onPointerEnter={e => { if (e.pointerType === "mouse" && matchMedia("(hover: hover) and (pointer: fine)").matches) { hovering.current = true; refresh.current(); } }} onPointerLeave={e => { hovering.current = false; if (e.pointerType === "mouse") { gesture.current = null; dragged.current = true; } refresh.current(); }}
      onPointerDown={e => {
        dragged.current = false;
        if (!e.isPrimary) { gesture.current = null; refresh.current(); return; }
        if (e.pointerType !== "mouse") hovering.current = false;
        gesture.current = { x: e.clientX, y: e.clientY, pointerId: e.pointerId, vertical: false }; auto.current?.interact(); refresh.current();
      }} onPointerMove={e => {
        const p = gesture.current;
        if (p?.pointerId === e.pointerId && Math.abs(e.clientY - p.y) > 12 && Math.abs(e.clientY - p.y) > Math.abs(e.clientX - p.x)) p.vertical = true;
      }} onPointerCancel={() => { gesture.current = null; dragged.current = true; refresh.current(); }}
      onPointerUp={e => {
        const p = gesture.current; gesture.current = null;
        if (p?.pointerId === e.pointerId) {
          dragged.current = p.vertical || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 12;
          if (!p.vertical && Math.abs(e.clientX - p.x) > 45 && Math.abs(e.clientX - p.x) > Math.abs(e.clientY - p.y) * 1.5) select(current + (e.clientX < p.x ? 1 : -1));
        }
        refresh.current();
      }} onClickCapture={e => { if (e.detail && dragged.current) { e.preventDefault(); e.stopPropagation(); } }}>
      <h1 className={s.srOnly}>나에 관한 한 권을 고르세요</h1><div className={s.coverflow} role="group" aria-label="책 표지" aria-roledescription="회전 책장">
        {BOOKS.map((book, i) => { const offset = coverOffset(i, current), title = readerTitle(book, String(year)); return <button key={book.id} className={s.bookSlot} style={{ "--offset": offset, "--distance": Math.abs(offset), zIndex: 10 - Math.abs(offset) } as CSSProperties} data-center={current === i} data-closed={notice(book.productKey) ? "true" : undefined} aria-current={current === i ? "true" : undefined} aria-label={`${title}${notice(book.productKey) ? ` · ${notice(book.productKey)}` : ""} ${current === i ? "펼치기" : "선택"}`} tabIndex={Math.abs(offset) < 3 ? 0 : -1} onClick={() => { if (dragged.current) return; if (i !== current) select(i); else { auto.current?.interact(); webEvent("cover_open", { product: book.productKey }); window.location.assign(`${inputPath}?product=${book.slug}`); } }}><Cover book={book} title={book.id === "annual" ? `나의\n${year}` : undefined} />{notice(book.productKey) ? <span className={s.coverNotice} aria-hidden="true">{notice(book.productKey)}</span> : null}</button>; })}
      </div><div className={s.carouselControls}><button aria-label="이전 책" onClick={() => select(current - 1)}>←</button><span className={s.micro} aria-live="polite">{BOOKS[current].issue} / 06</span><button aria-label="다음 책" onClick={() => select(current + 1)}>→</button></div>
    </section></main>;
}
