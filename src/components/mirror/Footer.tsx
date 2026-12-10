/**
 * 「남이 본 나」 작은 푸터(REDESIGN-01 5.8 · 11.1 · MAIN-03 4) — 흐린 작은 글. 두 모양만. 전체 푸터(SNS · 사업자 정보 · AI 한 줄)는 메인(MainFooter)에만 있다.
 *  - mini(기록 끝 · 친구 결과 끝 · 로그인 화면): 「이용약관 · 개인정보처리방침 · 문의」 한 줄. 문의 = 카카오톡 채팅. 로그인 화면은 문의 없이 약관 · 방침만(ask={false}).
 *  - links(설정): 「이용약관 · 개인정보처리방침 · 사업자정보 · 문의하기」 한 줄 + 그 아래 작은 「광고 설정」(R7 22.8-5 — Meta 픽셀이 켜진 곳에서만 보인다).
 *    오픈소스 고지는 이용약관의 마지막 장이다(R9 24.6 — 따로 있던 작은 줄은 뺐다).
 * 질문(5문항) · 친구 답 화면에는 두지 않는다(시작 버튼 아래 동의 한 줄만).
 */
import MetaSettingsLink from "../analytics/MetaSettingsLink";
import { SUPPORT_CHAT_URL } from "../../lib/legal/socialLinks";
import s from "./mirror.module.css";

export function Footer({ kind, ask = true }: { kind: "mini" | "links"; ask?: boolean }) {
  const sep = <span aria-hidden="true"> · </span>;
  return <footer className={s.footer} data-mirror-footer={kind}>
    <p data-legal-line>
      <a href="/terms">이용약관</a>{sep}<a href="/privacy"><b>개인정보처리방침</b></a>
      {kind === "links" ? <>{sep}<a href="/business">사업자정보</a></> : null}
      {ask ? <>{sep}<a href={SUPPORT_CHAT_URL} target="_blank" rel="noreferrer">{kind === "links" ? "문의하기" : "문의"}</a></> : null}
    </p>
    {kind === "links" ? <MetaSettingsLink className={s.footerAd} /> : null}
  </footer>;
}
