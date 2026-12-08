/**
 * 「남이 본 나」 푸터(REDESIGN-01 5.8 · 11.1) — 화면 맨 아래에 깔리는 작은 글(11px · 줄간격 1.5 · 흐림색). 두 모양만.
 *  - full(첫 화면 · 로그인): 3줄 — ① 상호 · 대표자 · 사업자등록번호 · 통신판매업 신고번호 ② 주소 · 전화 ③ 이메일 · 이용약관 · 개인정보처리방침 · 문의.
 *    이름표(「상호」 · 「대표」 …)는 붙이지 않는다(390 폭에서 3줄에 들어가게 — 덕짱 결정 2026-12-02). 값은 기존 사이트 푸터와 같은 상수(GYEOL_BUSINESS_INFO).
 *  - links(설정): 「이용약관 · 개인정보처리방침 · 사업자정보 · 문의하기」 한 줄 + 그 아래 작은 「광고 설정」(R7 22.8-5 — Meta 픽셀이 켜진 곳에서만 보인다).
 *    오픈소스 고지는 이용약관의 마지막 장이다(R9 24.6 — 따로 있던 작은 줄은 뺐다).
 * 질문지 · 하늘 · 기록 · 친구 화면에는 두지 않는다.
 */
import MetaSettingsLink from "../analytics/MetaSettingsLink";
import { GYEOL_BUSINESS_INFO as B } from "../../lib/legal/businessInfo";
import { SUPPORT_CHAT_URL } from "../../lib/legal/socialLinks";
import s from "./mirror.module.css";

export const BUSINESS_LINES = [
  `${B.businessName} · ${B.representativeKo} · ${B.businessRegistrationNumber} · ${B.mailOrderSalesRegistrationNumber}`,
  `${B.businessAddressKo} · ${B.customerServicePhone}`,
] as const;

export function Footer({ kind }: { kind: "full" | "links" }) {
  const sep = <span aria-hidden="true"> · </span>;
  return <footer className={s.footer} data-mirror-footer={kind}>
    {kind === "full" ? BUSINESS_LINES.map(l => <p key={l} data-business-line>{l}</p>) : null}
    <p data-legal-line>
      {kind === "full" ? <>{B.supportContactEmail}{sep}</> : null}
      <a href="/terms">이용약관</a>{sep}<a href="/privacy"><b>개인정보처리방침</b></a>{sep}
      {kind === "links" ? <><a href="/business">사업자정보</a>{sep}</> : null}
      <a href={SUPPORT_CHAT_URL} target="_blank" rel="noreferrer">{kind === "links" ? "문의하기" : "문의"}</a>
    </p>
    {kind === "links" ? <MetaSettingsLink className={s.footerAd} /> : null}
  </footer>;
}
