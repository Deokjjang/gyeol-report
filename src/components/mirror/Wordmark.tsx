/** 원래 로고(결리포트 / GYEOL REPORT) — 「남이 본 나」 화면 · 새 메인이 같이 쓴다(가벼운 파일로 따로 둔다 — 메인이 질문 데이터를 받지 않게). */
import s from "./mirror.module.css";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
export function Wordmark({ size, sweep = false }: { size: "sm" | "lg"; sweep?: boolean }) {
  return <div className={cx(s.wordmark, s[size])} aria-label="결리포트 GYEOL REPORT" data-token-skip="logo"><b className={sweep ? s.sweep : undefined}>결리포트</b><span className={sweep ? s.sweep : undefined}>GYEOL REPORT</span></div>;
}
