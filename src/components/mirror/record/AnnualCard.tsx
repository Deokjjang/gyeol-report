"use client";
/**
 * 2027 신년운 카드(MAIN-02 — 기록 맨 아래 · MAIN-05 [5] 친구 결과 · 마지막 · 기다림 화면): 메인 2027 표지 정지 그림 · 한 줄.
 * 연결 주소(Y2027_HREF)가 비어 있으면 「곧 열려요」, 차 있으면 그 주소로(메인 표지와 같은 상수).
 * count = 퍼널 m_rec_annual(기록 → 신년운)을 센다 — 기록에서만. 친구 화면은 그 단계가 아니라 세지 않는다(새 단계는 migration이 필요해 아직 없음).
 * 기록(Record.tsx)과 따로 둔 파일: 친구 화면이 결과지 코드(report.ts · 문장 뱅크)를 함께 받지 않게.
 */
import { useState } from "react";
import { funnel } from "../../../lib/analytics/funnel";
import { SOON, Y2027_HREF, Y2027_LINE } from "../../../lib/mirror/mainLinks";
import r from "./record.module.css";

export function AnnualCard({ count = true }: { count?: boolean }) {
  const [soon, setSoon] = useState(false);
  const go = () => {
    if (count) funnel("m_rec_annual");
    if (Y2027_HREF) { location.assign(Y2027_HREF); return; }
    setSoon(true);
  };
  return <section className={r.annual} aria-label="2027 신년운" data-rec-annual data-annual-uncounted={count ? undefined : ""}>
    <button type="button" className={r.annualBtn} onClick={go} data-rec-annual-go>
      <span className={r.annualPic}>
        <picture><source srcSet="/covers/y2027/static.webp" type="image/webp" /><img src="/covers/y2027/static.jpg" alt="" loading="lazy" decoding="async" /></picture>
      </span>
      <span className={r.annualText}>
        <small className={r.annualTag}>2027</small>
        <b>{Y2027_LINE}</b>
        {soon ? <em role="status" data-rec-annual-soon>{SOON}</em> : <em>보러 가기 ›</em>}
      </span>
    </button>
  </section>;
}
