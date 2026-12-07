/**
 * P-4a(P4-design 2절): paid 상품 소개(입력 0단계 맨 위, 6종 공통) — 화면 묶음에 들어가는 가벼운 모듈(계획 · 지식 코드를 부르지 않는다).
 * - 장 목록: src/data/paid/intro-toc.json(paid 명세에서 만든 대표 목차 — products/introToc.ts · tools/paid/intro-toc.ts).
 * - 가격: 결제 카탈로그(reportProductCatalog REPORT_PRICE_TABLE_KRW) — 대운은 세운을 산 분 반값도.
 * P-4b(P-4a 답 1장 1 · 2장 c · d):
 * - 한 줄 소개 6개 · 시간 줄은 설계 · 검수 창이 정한 글 그대로.
 * - 목차 안내 줄은 상품마다 — 계획에서 뽑은 「장이 바뀌는 까닭」(intro-toc.json varies)으로만 문장을 만든다. 까닭이 없으면(세운) 머리를 「목차」로 두고 안내 줄을 달지 않는다.
 * - 궁합: 목차 머리에 「(연인 예)」(대표 인물이 연애 궁합), 관계 줄 하나(관계를 고르면 장면이 바뀜 — varies relation).
 * P-4c(P-4b 답 1장 7): 안내 줄은 까닭을 쉼표로 잇고, 궁합 까닭 말은 「상대도 측정했는지」 · 「두 사람 결과」(「결」을 쓰지 않는다) —
 *   「대표 목차예요. 태어난 시간, 상대도 측정했는지, 두 사람 결과에 따라 장이 조금 달라져요.」
 * P-4e(P-4c 답 2장 a · b · e):
 * - 주문서 「이 책의 차례」도 이 대표 목차를 쓴다(paidReceiptToc). 궁합은 고른 관계의 대표 목차(intro-toc.json relations — 관계 7개).
 * - AI 줄(paidAiLine): 「{읽는 시선}을/를 바탕으로 AI가 작성해요」 — 시선은 소개의 「읽는 시선」과 같은 값, 조사는 마지막 말의 받침(로마자는 글자 이름 「아이」 · 「엠」으로 읽는다).
 *   주문서는 「작성해요」, 열람 뒷장은 「작성했어요.」(덕짱 12-07: 뒷장 고지도 같은 시선 줄). v5 상품의 줄은 그대로(aiNotice.ts).
 * - 쓰이지 않던 까닭 말 people(「사람마다의 결」)을 지웠다.
 */
import TOC from "@/data/paid/intro-toc.json";
import { formatKrw, majorHalfPriceKrw, reportPriceKrw } from "@/lib/payment/reportProductCatalog";
import type { ReportProductType } from "@/lib/payment/reportProductTypes";

export const PAID_INTRO_TIME_LINE = "책은 보통 8~11분 걸려요 · 30분 안에 못 드리면 결제는 자동으로 취소돼요";
/** 읽는 시선 이름(소개 「읽는 시선」 · AI 줄 · 열람 띠). P-4d(P-4e 답 2장 b): 측정 시선은 「측정」 — 결과지 행 「내가 본 나(측정)」 · 「남이 본 나」는 요소 이름으로 그대로. */
export const INTRO_LENS_KO: Readonly<Record<string, string>> = { measure: "측정", myeongri: "명리", ziwei: "자미두수", mbti: "MBTI" };
/** 무엇을 보는 책인지 한 줄(P-4a 답 1장 1 — 설계 · 검수 창 글). {year}는 세운 판매 연도. */
export const INTRO_LINES: Readonly<Record<string, string>> = {
  saju_mbti_full: "여러 시선이 같이 가리키는 나와 다르게 보는 나를 읽고, 일 · 돈 · 사랑 · 관계 · 마음에서 쓰는 법까지 담았어요.",
  career_money_study: "나에게 맞는 일 · 역할 · 돈 버는 방식을 여러 시선으로 읽고, 일터에서 바로 쓰는 법까지 담았어요.",
  love_marriage_child: "내가 끌리는 사람과 사랑하는 방식을 읽고, 끌림부터 함께 살기 · 아이까지 이어서 담았어요.",
  saju_mbti_compatibility: "두 사람이 어디서 잘 맞고 어디서 부딪히는지 읽고, 그 관계의 장면마다 맞추는 법을 담았어요.",
  major_fortune: "지금 10년과 다음 10년의 큰 흐름, 그 사이 해마다의 변화를 읽고 10년 계획으로 정리했어요.",
  annual_fortune: "{year}년 한 해를 달마다 나눠 읽고, 달마다 해 볼 일 하나씩 담았어요.",
};
/** 장이 바뀌는 까닭 → 안내 줄 말(products/introToc.ts INTRO_FACTORS). relation은 따로 한 줄(INTRO_RELATION_LINE). */
export const INTRO_FACTOR_KO: Readonly<Record<string, string>> = {
  time: "태어난 시간", friends: "친구 답", mbti: "MBTI", place: "태어난 곳", partnerMeasure: "상대도 측정했는지", pair: "두 사람 결과",
};
export const INTRO_RELATION_LINE = "관계를 고르면 그 관계의 장면으로 바뀌어요.";
/** 궁합 대표 목차 머리의 예(대표 인물 compat-love — introToc.ts INTRO_FROM). */
export const INTRO_TOC_EXAMPLE: Readonly<Record<string, string>> = { saju_mbti_compatibility: "연인" };
/** 안내 줄: 까닭(relation 뺀)이 있으면 「대표 목차예요. ○, ○에 따라 장이 조금 달라져요.」, 없으면 null. */
export function introTocNote(varies: readonly string[]): string | null {
  const ws = varies.filter(v => v !== "relation").map(v => INTRO_FACTOR_KO[v] ?? v);
  return ws.length ? `대표 목차예요. ${ws.join(", ")}에 따라 장이 조금 달라져요.` : null;
}
export type PaidIntroView = {
  readonly line: string; readonly price: string; readonly tocLabel: string; readonly toc: readonly string[];
  readonly relationLine: string | null; readonly tocNote: string | null; readonly lenses: readonly string[]; readonly timeLine: string;
};
type TocData = { readonly products: Readonly<Record<string, { readonly lenses: readonly string[]; readonly toc: readonly string[]; readonly varies: readonly string[]; readonly relations?: Readonly<Record<string, readonly string[]>> }>> };
const fillYear = (s: string, year: number) => s.replaceAll("{year}", String(year)).replaceAll("{next}", String(year + 1));
/** 상품 키 → 소개 화면 값. 6종 밖이면 null. */
export function paidIntroView(productKey: string, year: number): PaidIntroView | null {
  const t = (TOC as TocData).products[productKey], line = INTRO_LINES[productKey];
  if (!t || !line) return null;
  const fill = (s: string) => fillYear(s, year);
  const price = productKey === "major_fortune" ? `${formatKrw(reportPriceKrw("major_fortune"))} · 세운을 산 분은 ${formatKrw(majorHalfPriceKrw())}` : formatKrw(reportPriceKrw(productKey as ReportProductType));
  const note = introTocNote(t.varies), ex = INTRO_TOC_EXAMPLE[productKey];
  const tocLabel = note || t.varies.includes("relation") ? `대표 목차${ex ? `(${ex} 예)` : ""}` : "목차";
  return { line: fill(line), price, tocLabel, toc: t.toc.map(fill), relationLine: t.varies.includes("relation") ? INTRO_RELATION_LINE : null, tocNote: note, lenses: t.lenses.map(l => INTRO_LENS_KO[l] ?? l), timeLine: PAID_INTRO_TIME_LINE };
}
/**
 * 주문서 「이 책의 차례」(P-4c 답 1장 2 · 2장 a): 소개와 같은 대표 목차. 궁합은 고른 관계의 대표 목차(relations), 세운은 고른 해로 채운다.
 * note: 소개와 같은 안내 줄(관계는 이미 골랐으니 관계 줄은 없다). 6종 밖이면 null.
 */
export function paidReceiptToc(productKey: string, year: number, relation?: string): { readonly toc: readonly string[]; readonly note: string | null } | null {
  const t = (TOC as TocData).products[productKey];
  if (!t) return null;
  const toc = (relation ? t.relations?.[relation] : undefined) ?? t.toc;
  return { toc: toc.map(x => fillYear(x, year)), note: introTocNote(t.varies) };
}
/** 로마자 글자 이름의 받침(L 엘 · M 엠 · N 엔 · R 알만 받침이 있다). */
const LATIN_BATCHIM = new Set(["L", "M", "N", "R"]);
/** 「을/를」: 마지막 말이 한글이면 마지막 음절 받침, 로마자(MBTI)면 마지막 글자 이름으로 읽는다. */
export function objectJosa(word: string): "을" | "를" {
  const w = word.trim(), last = w.slice(-1);
  if (/[가-힣]/.test(last)) return (last.charCodeAt(0) - 0xac00) % 28 === 0 ? "를" : "을";
  return /[A-Za-z]/.test(last) && LATIN_BATCHIM.has(last.toUpperCase()) ? "을" : "를";
}
/** AI 작성 줄(P-4c 답 2장 b): 읽는 시선 + 조사. past = 열람 뒷장(「작성했어요.」). 6종 밖이면 null. */
export function paidAiLine(productKey: string, past = false): string | null {
  const t = (TOC as TocData).products[productKey];
  if (!t) return null;
  const lenses = t.lenses.map(l => INTRO_LENS_KO[l] ?? l).join(" · ");
  return `${lenses}${objectJosa(lenses)} 바탕으로 AI가 ${past ? "작성했어요." : "작성해요"}`;
}
