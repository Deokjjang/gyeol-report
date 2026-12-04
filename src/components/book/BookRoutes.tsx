import "server-only";
import { Suspense } from "react";
import { BookHomePresentation, BookInputPresentation, BookFooterPresentation, BookLegalPresentation } from "./BookEntry";
import { accountPublicEnabled } from "../../lib/account/gate";
import { ticketShopEnabled } from "../../lib/tickets/shopGate";
import { annualProductYear, closedSaleProducts, giftEventConfig } from "../../lib/ops/config";
import { writerV5Products } from "../../lib/writer/flags";
import { PAID_V1_PRODUCTS } from "../../lib/paid/flags";

// The server gate selects these wrappers. Client dynamic boundaries keep the
// Book presentation implementation out of the default-OFF initial bundle.
// AM2-14 1부: 홈의 세운 표지는 신년판 연도(「나의 2027」) — 달력 해(11월이면 2026)가 아니다.
export async function BookHomeRoute({ internal = false }: { internal?: boolean }) {
  return <BookHomePresentation inputPath={internal ? "/dev/book-flow/input" : "/report/new"} year={annualProductYear()} authEnabled={internal || accountPublicEnabled()} closed={closedSaleProducts()} />;
}
/** paidProducts: 운영은 PAID_V1_PRODUCTS(P-6까지 빈 배열). 넘기는 곳은 개발 화면(/dev/paid-intro)뿐이다. */
export async function BookInputRoute({ internal = false, paidProducts = PAID_V1_PRODUCTS }: { internal?: boolean; paidProducts?: readonly string[] }) {
  return <Suspense fallback={<p>입력 준비 중</p>}><BookInputPresentation internal={internal} authEnabled={internal || accountPublicEnabled()} ticketShopEnabled={internal || ticketShopEnabled()} now={new Date().toISOString()} closed={closedSaleProducts()} v5Products={writerV5Products()} giftEventProducts={giftEventProductsNow()} paidProducts={paidProducts} /></Suspense>;
}
/** 최종 A 16: 지금(서버 시각) 1+1 이벤트가 걸린 상품 — 영수증 한 줄에만 쓴다. 이벤트 기간 밖이면 빈 배열. */
function giftEventProductsNow(): readonly string[] { const cfg = giftEventConfig(); return cfg.active ? cfg.products : []; }
export async function BookFooterRoute() {
  return <BookFooterPresentation />;
}
export async function BookLegalRoute({ index }: { index: number }) {
  return <BookLegalPresentation index={index} />;
}
