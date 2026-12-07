import type { ReactNode } from "react";
import { paidIntroView, paidReceiptToc } from "../../lib/paid/intro";
import s from "../../app/dev/book-preview/book.module.css";
import p from "./paidIntro.module.css";

/**
 * P-4a(P4-design 2절): paid 상품 소개 — 입력 0단계 맨 위, 6종 공통(FortuneIntro 자리). paid로 파는 상품(PAID_V1_PRODUCTS)에서만 쓴다.
 * 상품 이름(큰 제목) · 가격 · 한 줄 · 대표 목차(paid 명세 장 제목) · 관계 줄(궁합) · 목차 안내 줄 · 근거 · 시간 줄. 값은 src/lib/paid/intro.ts.
 * P-4b(P-4a 답 2장 e): 소개의 큰 제목은 상품 이름(h1). 「이 책의 주인공」(PaidSubjectHeading)은 입력 칸 바로 위로 내려간다(BookInput). 쪽 수 · 넘김은 그대로.
 * P-4c(P-4b 답 1장 5): gate — 측정이 없을 때의 안내 카드(또는 확인 중 줄)를 가격 · 한 줄 소개 바로 아래, 목차보다 위에 둔다(아이폰 첫 화면에 단추가 보이게).
 */
export function PaidIntro({ productKey, title, year, gate }: { productKey: string; title: string; year: number; gate?: ReactNode }) {
  const v = paidIntroView(productKey, year);
  if (!v) return null;
  return <section className={`${s.wide} ${p.intro}`} data-paid-intro={productKey} aria-label={`${title} 소개`}>
    <h1 className={p.title}>{title}</h1>
    <p className={p.price}>{v.price}</p>
    <p className={p.line}>{v.line}</p>
    {gate}
    <h2 className={p.label}>{v.tocLabel}</h2>
    <ol className={p.toc}>{v.toc.map((t, i) => <li key={i}>{t}</li>)}</ol>
    {v.relationLine ? <p className={p.note} data-paid-intro-relation>{v.relationLine}</p> : null}
    {v.tocNote ? <p className={p.note} data-paid-intro-note>{v.tocNote}</p> : null}
    <p className={p.lenses}><span>읽는 시선</span>{v.lenses.join(" · ")}</p>
    <p className={p.time}>{v.timeLine}</p>
  </section>;
}
/** 입력 칸 바로 위의 제목(paid 0단계 — 소개 아래). */
export function PaidSubjectHeading() {
  return <h2 className={p.subject}>이 책의 주인공</h2>;
}
/**
 * P-4e(P-4c 답 2장 a): 주문서 「이 책의 차례」(paid) — v5 장 제목(BOOK_CHAPTER_TITLES) 대신 소개와 같은 대표 목차. 궁합은 고른 관계의 목차, 세운은 고른 해.
 * 접힘 · 자리는 v5 목록(BookChapterList)과 같다. 대표 목차라 장 수는 적지 않고, 소개와 같은 안내 줄을 단다.
 */
export function PaidReceiptToc({ productKey, year, relation }: { productKey: string; year: number; relation?: string }) {
  const v = paidReceiptToc(productKey, year, relation);
  if (!v) return null;
  return <details className={`${s.receiptNote} ${s.receiptChapters}`} data-book-chapters data-paid-toc={relation ?? productKey}><summary>이 책의 차례</summary><ol>{v.toc.map((t, i) => <li key={i}>{t}</li>)}</ol>
    {v.note ? <p data-paid-toc-note>{v.note}</p> : null}</details>;
}
