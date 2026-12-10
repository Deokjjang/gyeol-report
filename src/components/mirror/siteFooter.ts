import { useEffect } from "react";

/** 사이트 푸터(밝은 책 푸터)를 이 화면 동안 숨긴다 — 「남이 본 나」 화면 · 친구 화면 · 새 메인은 자기 푸터(Footer)를 쓴다. 가벼운 파일로 따로 둔다(메인이 질문 데이터를 받지 않게). */
export function useHideSiteFooter() {
  useEffect(() => {
    const footers = [...document.querySelectorAll<HTMLElement>("body > footer, body footer")].filter(el => !el.closest("[data-mirror-phase],[data-mirror-friend],[data-mirror-main]") && !el.hidden);
    for (const el of footers) el.hidden = true;
    return () => { for (const el of footers) el.hidden = false; };
  }, []);
}
