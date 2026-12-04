import { paidIntroView } from "../../lib/paid/intro";
import s from "../../app/dev/book-preview/book.module.css";
import p from "./paidIntro.module.css";

/**
 * P-4a(P4-design 2절): paid 상품 소개 — 입력 0단계 맨 위, 6종 공통(FortuneIntro 자리). paid로 파는 상품(PAID_V1_PRODUCTS)에서만 쓴다.
 * 상품 이름(큰 제목) · 가격 · 한 줄 · 대표 목차(paid 명세 장 제목) · 관계 줄(궁합) · 목차 안내 줄 · 근거 · 시간 줄. 값은 src/lib/paid/intro.ts.
 * P-4b(P-4a 답 2장 e): 소개의 큰 제목은 상품 이름(h1). 「이 책의 주인공」(PaidSubjectHeading)은 입력 칸 바로 위로 내려간다(BookInput). 쪽 수 · 넘김은 그대로.
 */
export function PaidIntro({ productKey, title, year }: { productKey: string; title: string; year: number }) {
  const v = paidIntroView(productKey, year);
  if (!v) return null;
  return <section className={`${s.wide} ${p.intro}`} data-paid-intro={productKey} aria-label={`${title} 소개`}>
    <h1 className={p.title}>{title}</h1>
    <p className={p.price}>{v.price}</p>
    <p className={p.line}>{v.line}</p>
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
