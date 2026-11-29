/**
 * 사업자 정보 · 밑줄 한 줄(SPEC 「계정과 푸터」). 로그인 첫 화면 맨 아래(작은 회색 글씨)와 계정 맨 아래에 둔다. 질문지 · 하늘 · 기록 · 친구 링크에는 없다.
 * 값은 기존 사이트 푸터와 같은 상수(GYEOL_BUSINESS_INFO)다. 개인정보처리방침은 굵게 구분한다.
 */
import { GYEOL_BUSINESS_INFO as B } from "../../lib/legal/businessInfo";
import { SUPPORT_CHAT_URL } from "../../lib/legal/socialLinks";
import f from "./social.module.css";

/** 밑줄 한 줄: 이용약관 · 개인정보처리방침(굵게) · 사업자정보 · 문의(카카오 채널). */
export function LegalLinks() {
  return <p className={f.biz} data-legal-line>
    <a href="/terms">이용약관</a>{" · "}<a href="/privacy"><b>개인정보처리방침</b></a>{" · "}<a href="/business">사업자정보</a>{" · "}<a href={SUPPORT_CHAT_URL} target="_blank" rel="noreferrer">문의</a>
  </p>;
}
export function BusinessLine({ className }: { className?: string }) {
  return <div className={className} data-business-line>
    <p className={f.biz}>
      상호 {B.businessName} · 대표자 {B.representativeKo} · {B.businessAddressKo} · {B.customerServicePhone} · 사업자등록번호 {B.businessRegistrationNumber} · 통신판매업 신고번호 {B.mailOrderSalesRegistrationNumber}
    </p>
    <LegalLinks />
  </div>;
}
