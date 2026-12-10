"use client";
/** /@아이디가 없을 때(404, REDESIGN-01 8.2 · 9.1): 검정 바탕에 문구 한 줄 + 할 일 버튼 하나(MAIN-02 — 하늘 그림은 뺐다). 사이트 공통 푸터는 숨긴다. */
import { useHideSiteFooter } from "./client";
import { StateView } from "./screens";
import s from "./mirror.module.css";

export function MirrorNotFound({ appPath }: { appPath: "/" | "/start" }) {
  useHideSiteFooter();
  return <div className={s.root} data-mirror-friend="404">
    <section className={s.scene} data-mirror-screen="404"><div className={`${s.wrap} ${s.center}`}>
      <StateView name="404" line="없는 주소입니다" action={{ label: "결리포트 열기", href: appPath }} />
    </div></section>
  </div>;
}
