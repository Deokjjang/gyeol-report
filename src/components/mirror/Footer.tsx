/**
 * 「남이 본 나」 작은 푸터(REDESIGN-01 5.8 · 11.1 · MAIN-03 4 · MAIN-05 [5]) — 흐린 작은 글. 두 모양만. 전체 푸터(SNS · 사업자 정보 펼침 · AI 한 줄)는 메인(MainFooter)에만 있다.
 *  - mini: 「이용약관 · 개인정보처리방침 · 사업자정보 · 문의」 한 줄(links와 같은 차례). 문의 = 카카오톡 채팅.
 *    두는 곳은 넷만(MAIN-05 [5]): 친구 첫 화면(다시 온 화면 포함) · 친구 결과 · 친구 마지막 화면 · 기록 맨 아래.
 *  - links(설정): 「이용약관 · 개인정보처리방침 · 사업자정보 · 문의하기」 한 줄 + 그 아래 작은 「광고 설정」(R7 22.8-5 — Meta 픽셀이 켜진 곳에서만 보인다).
 *    오픈소스 고지는 이용약관의 마지막 장이다(R9 24.6 — 따로 있던 작은 줄은 뺐다).
 * 소개 · 질문 · 단어 · 로그인 · 친구 답 화면 같은 흐름 중간에는 두지 않는다(시작 버튼 아래 동의 한 줄만 — 로그인은 가입 1단계 고지).
 */
import MetaSettingsLink from "../analytics/MetaSettingsLink";
import { SUPPORT_CHAT_URL } from "../../lib/legal/socialLinks";
import s from "./mirror.module.css";

export function Footer({ kind }: { kind: "mini" | "links" }) {
  const sep = <span aria-hidden="true"> · </span>;
  return <footer className={s.footer} data-mirror-footer={kind}>
    <p data-legal-line>
      <a href="/terms">이용약관</a>{sep}<a href="/privacy"><b>개인정보처리방침</b></a>{sep}<a href="/business">사업자정보</a>
      {sep}<a href={SUPPORT_CHAT_URL} target="_blank" rel="noreferrer">{kind === "links" ? "문의하기" : "문의"}</a>
    </p>
    {kind === "links" ? <MetaSettingsLink className={s.footerAd} /> : null}
  </footer>;
}
