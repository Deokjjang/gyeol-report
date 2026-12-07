"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { cardResult, stillMaking, type ShelfBook } from "../../lib/library/shelf";
import { BookDoneToast, useBookLive } from "../book/BookDoneNotice";
import { REQUEST_COPY, SUPPORT_CHAT_LABEL, SUPPORT_CHAT_URL } from "../../lib/legal/socialLinks";
import { EVENT_TICKET_DAYS, fortuneOpenByClock } from "../../lib/ops/config";
import { MAJOR_HALF_CTA, MAJOR_HALF_CTA_CLOSED } from "../../lib/book/product";
import type { TicketWallet } from "../../lib/ops/gift/service";
import { OrderRequestForm } from "../ops/OrderParts";
import { GiftSheet } from "./GiftSheet";
import { webEvent } from "../../lib/analytics/web";
import s from "./libraryHome.module.css";
import o from "../ops/ops.module.css";

export type LibraryHomeData = { ok: true; books: ShelfBook[]; wallet: TicketWallet | null; event: { during: boolean; endsAt: string | null } };
type Result = { status: number; data: LibraryHomeData | null };

// 서재 화면을 열자마자(로그인 상태 확인과 동시에) 한 번에 받는다. 같은 화면 안에서 10초 안의 결과는 다시 쓰고, 그 뒤는 새로 받는다.
let inflight: { at: number; promise: Promise<Result> } | null = null;
export function startLibraryHome(force = false): Promise<Result> {
  if (!force && inflight && Date.now() - inflight.at < 10_000) return inflight.promise;
  const promise = fetch("/auth/library-home", { cache: "no-store" })
    .then(async r => ({ status: r.status, data: r.ok ? await r.json() as LibraryHomeData : null }))
    .catch(() => ({ status: 0, data: null }));
  inflight = { at: Date.now(), promise };
  return promise;
}

const kst = (iso: string | null, withYear = true) => {
  const ms = Date.parse(iso ?? ""); if (!Number.isFinite(ms)) return "";
  const d = new Date(ms + 9 * 3_600_000);
  return withYear ? `${d.getUTCFullYear()}년 ${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일` : `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`;
};

/** tone="ink": 「남이 본 나」 /me 「내 리포트」 목록(REDESIGN-01 11.4) — 검정 바탕 토큰 모양. 기본(흰) 모양 · 내용 · 동작은 그대로. 문의 창(ops 부품)도 같은 어두운 모양(ops .ink). */
export function LibraryHome({ tone }: { tone?: "ink" } = {}) {
  const view = <LibraryView />;
  return tone === "ink" ? <div className={`${s.ink} ${o.ink}`} data-library-tone="ink">{view}</div> : view;
}
function LibraryView() {
  const [result, setResult] = useState<Result | null>(null), [gift, setGift] = useState(false);
  const alive = useRef(true);
  // 미리 받은 결과가 회원 아님(401)이면 — 같은 화면에서 동의·로그인을 마친 뒤 — 새로 받는다.
  const load = useCallback((force = false) => { void startLibraryHome(force).then(r => r.status === 401 && !force ? startLibraryHome(true) : r).then(r => { if (alive.current) setResult(r); }); }, []);
  useEffect(() => {
    alive.current = true; load();
    // 다른 탭에서 결제·선물·가입 정보가 바뀌면(BroadcastChannel) 또는 화면으로 돌아오면 다시 받는다.
    const refresh = () => { if (!document.hidden) load(true); };
    const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("gyeol-account") : null;
    if (channel) channel.onmessage = refresh;
    document.addEventListener("visibilitychange", refresh);
    return () => { alive.current = false; channel?.close(); document.removeEventListener("visibilitychange", refresh); };
  }, [load]);
  if (!result) return <LibrarySkeleton />;
  if (!result.data) return <p role="alert" className={s.error}>서재를 불러오지 못했어요. 새로고침해 주세요.</p>;
  const { books, wallet, event } = result.data;
  return <>
    <TicketLine wallet={wallet} eventDuring={event.during} eventEndsAt={event.endsAt} onGift={() => setGift(true)} />
    <section className={s.shelfSection} aria-labelledby="shelf-title">
      <h2 id="shelf-title" className={s.shelfTitle}>만든 리포트</h2>
      {books.length ? <ul className={s.shelf} aria-label="내 책 목록">{books.map(b => <ShelfCard key={b.reportId} book={b} onChanged={() => load(true)} />)}</ul>
        : <div className={s.empty} data-library-empty><p>아직 만든 리포트가 없어요.</p><Link href="/products">책 고르기 →</Link></div>}
    </section>
    {gift && wallet ? <GiftSheet wallet={wallet} onClose={() => setGift(false)} onChanged={() => load(true)} /> : null}
  </>;
}

/** 서재 이용권 줄 아래 안내(이벤트 기간에만). 2026-11-10 정정: 「증정」 표현, 기한은 받은 날부터 30일. */
export const libraryEventNote = (until: string) => `이벤트 기간(${until}까지) 결제 1건마다 1장씩 증정해요. 받은 날부터 ${EVENT_TICKET_DAYS}일 동안 결제할 때 바로 쓰거나 친구에게 선물할 수 있어요.`;

function TicketLine({ wallet, eventDuring, eventEndsAt, onGift }: { wallet: TicketWallet | null; eventDuring: boolean; eventEndsAt: string | null; onGift: () => void }) {
  const total = wallet?.total ?? 0, until = kst(wallet?.expiresAt ?? null, false);
  return <div className={s.ticketWrap}>
    <div className={s.ticket} data-ticket-summary aria-live="polite">
      <p><b>리포트 이용권 {wallet ? `${total}장` : "확인하지 못했어요"}</b>{total > 0 && until ? <span className={s.until}> · {until}까지</span> : null}</p>
      {wallet && wallet.giftable > 0 ? <button type="button" onClick={onGift}>이용권 선물하기</button> : null}
    </div>
    {total > 0 && eventDuring ? <p className={s.ticketNote}>{libraryEventNote(kst(eventEndsAt, false))}</p> : null}
  </div>;
}

export function ShelfCard({ book, onChanged }: { book: ShelfBook; onChanged: () => void }) {
  const [ask, setAsk] = useState(false), [sent, setSent] = useState(false);
  const cover = <div className={s.cover} style={{ background: book.coverColor, color: book.ink }} data-token-skip="book-cover"><small>결리포트</small><strong>{book.title}</strong><span>{book.displayName}</span><small>PERSONAL EDITION</small></div>;
  const when = book.state === "making" ? "만드는 중" : book.state === "attention" ? "결과를 확인하고 있어요" : book.state === "refunding" ? "결제 취소 중"
    : book.state === "refunded" ? "환불된 주문" : book.state === "returned" ? "이용권을 돌려드렸어요"
    : `${kst(book.publishedAt)} 발행 · ${book.openEnded ? "언제든 다시 읽을 수 있어요" : `${kst(book.expiresAt)}까지 열람`}`;
  const label = `${book.title.replace("\n", " ")}${book.displayName ? ` ${book.displayName}` : ""} ${book.state === "ready" ? "열기" : when}`;
  const live = useBookLive(stillMaking(book) ? book.reportId : null, onChanged), body = <>{cover}<span className={s.meta}><b>{book.title.replace("\n", " ")}</b>{book.displayName ? <span>{book.displayName}</span> : null}<span data-state={book.state}>{when}{live.label ? <span data-card-chapters> · {live.label}</span> : null}</span></span></>;
  // 운영 Q 2부: 처리 결과 한 줄(7일). 열린 요청이 있으면 버튼이 「접수됨」. 환불된 주문은 문의 버튼 없이 결과만(7일 뒤 서재에서 사라진다).
  // W3 P2: 결제 취소 중·이용권 반환 카드도 이미 결론이 난 책이라 문의 버튼이 없다.
  const result = cardResult(book), open = book.request?.status === "open", concluded = book.state === "refunded" || book.state === "refunding" || book.state === "returned";
  return <li data-state={book.state} {...(ask && !open && !concluded ? { "data-asking": "" } : {})}>
    {book.href ? <Link href={book.href} className={s.card} aria-label={label} onClick={() => webEvent("book_open", { product: book.productType })}>{body}</Link> : <div className={s.card} aria-label={label}>{body}</div>}
    <div className={s.small}>
      {book.orderCode ? <span>주문코드 {book.orderCode}</span> : book.viaTicket ? <span>이용권으로 만든 책</span> : null}
      {/* AM2-14 4부: 세운 책 카드 — 대운 반값으로 이어 보기(같은 사람 입력을 미리 채움, 바꿀 수 있음). 판매가 닫혀 있으면 닫힘 문구만. */}
      {book.state === "ready" && book.productType === "annual_fortune" ? (fortuneOpenByClock() ? <Link className={s.halfLink} href={`/report/new?product=major-fortune&from=${book.reportId}`} data-major-half>{MAJOR_HALF_CTA} →</Link> : <span className={s.halfClosed} aria-disabled="true" data-major-half="closed">{MAJOR_HALF_CTA} · {MAJOR_HALF_CTA_CLOSED}</span>) : null}
      {concluded ? null : open ? <button type="button" className={s.textLink} disabled aria-disabled="true" data-request-submitted>접수됨</button>
        : !ask ? <button type="button" className={s.textLink} onClick={() => setAsk(true)}>문의·환불 요청</button> : null}
    </div>
    {/* 접수 직후: 서재를 다시 읽어 문의 창이 닫혀도 접수 안내 한 줄은 이 카드에 남긴다(새로 고치기 전까지). */}
    {sent && open ? <p className={s.result} role="status" data-request-accepted>{REQUEST_COPY.accepted}</p> : null}
    {live.done ? <BookDoneToast reportId={book.reportId} onClose={live.dismiss} /> : null}
    {result ? <p className={s.result} data-card-result={result.kind}>{result.text}{result.channel ? <a href={SUPPORT_CHAT_URL} target="_blank" rel="noopener noreferrer">{SUPPORT_CHAT_LABEL} ↗</a> : null}</p> : null}
    {ask && !open && !concluded ? <OrderRequestForm orderCode={book.orderCode ?? undefined} reportId={book.orderCode ? undefined : book.reportId} ticketBook={!book.orderCode}
      making={stillMaking(book)} startOpen onClose={() => setAsk(false)} onSubmitted={() => { setSent(true); onChanged(); }} /> : null}
  </li>;
}

export function LibrarySkeleton() {
  return <div aria-busy="true" aria-label="서재를 불러오는 중">
    <div className={`${s.ticket} ${s.bone}`} aria-hidden="true"><p>&nbsp;</p></div>
    <h2 className={s.shelfTitle}>만든 리포트</h2>
    <ul className={s.shelf} aria-hidden="true">{[0, 1, 2].map(i => <li key={i}><div className={`${s.cover} ${s.bone}`} /><span className={`${s.boneLine}`} /></li>)}</ul>
    <p role="status" className={s.srOnly}>책을 불러오는 중</p>
  </div>;
}
