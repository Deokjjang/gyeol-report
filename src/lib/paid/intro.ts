/**
 * P-4a(P4-design 2절): paid 상품 소개(입력 0단계 맨 위, 6종 공통) — 화면 묶음에 들어가는 가벼운 모듈(계획 · 지식 코드를 부르지 않는다).
 * - 장 목록: src/data/paid/intro-toc.json(paid 명세에서 만든 대표 목차 — products/introToc.ts · tools/paid/intro-toc.ts).
 * - 가격: 결제 카탈로그(reportProductCatalog REPORT_PRICE_TABLE_KRW) — 대운은 세운을 산 분 반값도.
 * - 시간 줄: P3-8 답 6(보통 8~11분 · 30분 안에 못 드리면 자동 취소).
 * 한 줄 소개(INTRO_LINES)는 초안이다 — 글은 설계 · 검수 창이 정한다(P-4a 보고 제안).
 */
import TOC from "@/data/paid/intro-toc.json";
import { formatKrw, majorHalfPriceKrw, reportPriceKrw } from "@/lib/payment/reportProductCatalog";
import type { ReportProductType } from "@/lib/payment/reportProductTypes";

export const PAID_INTRO_TIME_LINE = "책은 보통 8~11분 걸려요 · 30분 안에 못 드리면 자동 취소";
export const PAID_INTRO_TOC_NOTE = "대표 목차예요. 태어난 시간 · 측정 · 관계에 따라 장이 조금 달라져요.";
export const INTRO_LENS_KO: Readonly<Record<string, string>> = { measure: "내가 본 나", myeongri: "명리", ziwei: "자미두수", mbti: "MBTI" };
/** 무엇을 보는 책인지 한 줄(초안). {year}는 세운 판매 연도. */
export const INTRO_LINES: Readonly<Record<string, string>> = {
  saju_mbti_full: "여러 시선이 같은 곳을 가리키는 결과 갈리는 결을 읽고, 일 · 돈 · 사랑 · 관계 · 마음에서 쓰는 법으로 이어요.",
  career_money_study: "어떤 일 · 역할 · 돈 버는 방식이 맞는지 여러 시선으로 읽고, 일터에서 쓰는 법으로 이어요.",
  love_marriage_child: "어떤 사람과 어떻게 사랑하는지 여러 시선으로 읽고, 끌림부터 함께 사는 법까지 이어요.",
  saju_mbti_compatibility: "두 사람이 어디서 맞고 어디서 부딪히는지 읽고, 관계 장면마다 맞추는 법을 담아요.",
  annual_fortune: "{year}년 흐름을 해와 달로 나눠 읽고, 달마다 해 볼 것 하나를 담아요.",
  major_fortune: "지금 대운과 다음 대운, 그 사이 해마다의 흐름을 읽고 10년 설계로 정리해요.",
};
export type PaidIntroView = { readonly line: string; readonly price: string; readonly toc: readonly string[]; readonly lenses: readonly string[]; readonly timeLine: string; readonly tocNote: string };
type TocData = { readonly products: Readonly<Record<string, { readonly lenses: readonly string[]; readonly toc: readonly string[] }>> };
/** 상품 키 → 소개 화면 값. 6종 밖이면 null. */
export function paidIntroView(productKey: string, year: number): PaidIntroView | null {
  const t = (TOC as TocData).products[productKey], line = INTRO_LINES[productKey];
  if (!t || !line) return null;
  const fill = (s: string) => s.replaceAll("{year}", String(year)).replaceAll("{next}", String(year + 1));
  const price = productKey === "major_fortune" ? `${formatKrw(reportPriceKrw("major_fortune"))} · 세운을 산 분은 ${formatKrw(majorHalfPriceKrw())}` : formatKrw(reportPriceKrw(productKey as ReportProductType));
  return { line: fill(line), price, toc: t.toc.map(fill), lenses: t.lenses.map(l => INTRO_LENS_KO[l] ?? l), timeLine: PAID_INTRO_TIME_LINE, tocNote: PAID_INTRO_TOC_NOTE };
}
