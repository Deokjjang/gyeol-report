"use client";
/**
 * 없는 주소(/@아이디 · /rec/토큰 404, REDESIGN-01 8.2 · 9.1): 검정 바탕에 문구 한 줄 + 할 일 버튼 하나(MAIN-02 — 하늘 그림은 뺐다). 사이트 공통 푸터는 숨긴다.
 * MAIN-05.1 [4]: 막다른 화면이라 문구 아래 · 바닥에 2027 배너(퍼널 m_friend_annual) — 문구는 남는 높이의 가운데.
 */
import { useHideSiteFooter } from "./client";
import { StateView } from "./screens";
import { AnnualCard } from "./record/AnnualCard";
import s from "./mirror.module.css";

export function MirrorNotFound({ appPath }: { appPath: "/" | "/start" }) {
  useHideSiteFooter();
  return <div className={s.root} data-mirror-friend="404">
    <section className={`${s.scene} ${s.scroll}`} data-mirror-screen="404"><div className={`${s.wrap} ${s.center} ${s.bottomed}`}>
      <div className={s.bottomedBody}><StateView name="404" line="없는 주소입니다" action={{ label: "결리포트 열기", href: appPath }} /></div>
      <div className={s.friendAnnual}><AnnualCard step="m_friend_annual" /></div>
    </div></section>
  </div>;
}
