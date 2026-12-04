import { paidIntroView } from "../../lib/paid/intro";
import s from "../../app/dev/book-preview/book.module.css";
import p from "./paidIntro.module.css";

/**
 * P-4a(P4-design 2절): paid 상품 소개 — 입력 0단계 맨 위, 6종 공통(FortuneIntro 자리). paid로 파는 상품(PAID_V1_PRODUCTS)에서만 쓴다.
 * 한 줄 · 가격(결제 카탈로그) · 대표 목차(paid 명세 장 제목) · 근거 · 시간 줄. 값은 src/lib/paid/intro.ts.
 */
export function PaidIntro({ productKey, title, year }: { productKey: string; title: string; year: number }) {
  const v = paidIntroView(productKey, year);
  if (!v) return null;
  return <section className={`${s.wide} ${p.intro}`} data-paid-intro={productKey} aria-label={`${title} 소개`}>
    <p className={p.head}><b>{title}</b><span>{v.price}</span></p>
    <p className={p.line}>{v.line}</p>
    <h2 className={p.label}>대표 목차</h2>
    <ol className={p.toc}>{v.toc.map((t, i) => <li key={i}>{t}</li>)}</ol>
    <p className={p.note}>{v.tocNote}</p>
    <p className={p.lenses}><span>읽는 시선</span>{v.lenses.join(" · ")}</p>
    <p className={p.time}>{v.timeLine}</p>
  </section>;
}
