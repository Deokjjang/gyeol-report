/**
 * 「남이 본 나」 푸터(REDESIGN-01 5.8) — 두 모양만.
 *  - full(첫 화면 · 로그인): 사업자 정보 글(상호 · 대표자 · 주소 · 전화 · 이메일 · 사업자등록번호 · 통신판매업 신고번호) + 「이용약관 · 개인정보처리방침 · 문의」.
 *    사업자정보 링크는 넣지 않는다(이미 글로 보인다). 기본 브라우저 · 인앱이 같은 글을 쓴다.
 *  - links(설정 · 그 밖): 「이용약관 · 개인정보처리방침 · 사업자정보 · 문의하기」.
 * 값은 기존 사이트 푸터와 같은 상수(GYEOL_BUSINESS_INFO). 질문지 · 하늘 · 기록 · 친구 화면에는 두지 않는다.
 */
import { GYEOL_BUSINESS_INFO as B } from "../../lib/legal/businessInfo";
import { SUPPORT_CHAT_URL } from "../../lib/legal/socialLinks";
import s from "./mirror.module.css";

export const BUSINESS_TEXT = `상호 ${B.businessName} · 대표자 ${B.representativeKo} · 주소 ${B.businessAddressKo} · 전화 ${B.customerServicePhone} · 이메일 ${B.supportContactEmail} · 사업자등록번호 ${B.businessRegistrationNumber} · 통신판매업 신고번호 ${B.mailOrderSalesRegistrationNumber}`;

export function Footer({ kind }: { kind: "full" | "links" }) {
  const sep = <span aria-hidden="true"> · </span>;
  return <footer className={s.footer} data-mirror-footer={kind}>
    {kind === "full" ? <p className={s.footerBiz} data-business-line>{BUSINESS_TEXT}</p> : null}
    <p className={s.footerLinks} data-legal-line>
      <a href="/terms">이용약관</a>{sep}<a href="/privacy"><b>개인정보처리방침</b></a>{sep}
      {kind === "links" ? <><a href="/business">사업자정보</a>{sep}</> : null}
      <a href={SUPPORT_CHAT_URL} target="_blank" rel="noreferrer">{kind === "links" ? "문의하기" : "문의"}</a>
    </p>
  </footer>;
}
