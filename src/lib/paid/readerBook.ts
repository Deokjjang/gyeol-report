/**
 * P-4e(P4-design 6절 · P-4c 답 2장 「P-4e 열람」): paid-v1 발행본 → v5 열람 틀(BookReading · BookReader)이 그리는 BookData. projectV5Book과 같은 자리다.
 * 차례: 표지 → 결과지 표(paidSheet) → 장마다 한 쪽 → 뒷장.
 * - 엔진별 장(LENS_CHAPTERS — 측정 · 명리 · 자미두수 · MBTI)은 장 머리에 시선 이름 띠(소개의 「읽는 시선」과 같은 말).
 * - 꼴만 바꾼다: 「### 」 → 소제목, 빈 줄 → 문단. 1장(summary)의 결론 줄(발행 때 「[결론]」 표지를 뗀 첫 문단)은 결론 줄로 크게. 장 본문(작가 글)은 바꾸지 않는다.
 * - 표지: 진열대 표지(BOOKS 색 · 제목), 머리말은 1장 결론 줄. 판 표시 「제7판 · {발행일} 발행」(덕짱 12-07).
 * - 뒷장: AI 작성 고지는 주문서 AI 줄과 같은 시선 줄(과거형, 덕짱 12-07). 서재 저장 · 문의 링크는 열람 화면(storedReport)이 붙이고, 공유 자리는 P-4g까지 비운다.
 * - 저장된 값만 쓴다. 다시 계산하지 않는다(결과지 표도 저장된 줄 그대로 — sheetView.ts).
 * P-4d(P-4e 답 1장 3 · 4 · 2장 a · c):
 * - 결과지 쪽에 사실 줄(궁합 · 세운 · 대운 표)도 넘긴다. 표지 머리말은 한 단계 작게(paid 표시).
 * - 뒷장에 마지막 문장 칸을 두지 않는다 — 끝 문장은 바로 앞 행동 제안을 받는 맺음말이라 떼어 놓으면 뜻이 끊긴다. 제목 → 문의 → AI 줄 → 판 표시 → END OF BOOK.
 * - 장 제목 · 표지 머리말의 「 · 」은 구분점이 줄 머리에 오지 않게 보인다(keepDot, 표시만).
 */
import type { BookData, BookPage, BookParagraph } from "@/app/dev/book-preview/bookTypes";
import { BOOKS, readerTitle } from "@/lib/book/product";
import { koreanDate } from "@/lib/book/readerCopy";
import { INTRO_LENS_KO, paidAiLine } from "./intro";
import { paidReaderText } from "./reader";
import { keepDot } from "./sheetView";
import type { PaidV1Draft } from "./snapshot";

/** 엔진별 장 id → 시선 이름(edit.ts LENS_CHAPTERS와 같은 넷 — 화면 묶음에 계획 코드를 넣지 않으려고 이름만 둔다, 시험이 맞댄다). */
export const PAID_LENS_BANDS: Readonly<Record<string, string>> = { measure: INTRO_LENS_KO.measure, myeongri: INTRO_LENS_KO.myeongri, ziwei: INTRO_LENS_KO.ziwei, mbti: INTRO_LENS_KO.mbti };
export const PAID_EDITION = "제7판";
/** 판 표시(표지 · 뒷장): 「제7판 · 2026년 12월 4일 발행」. 발행 시각은 서울 날짜로. */
export const paidEditionLabel = (generatedAt: string) => `${PAID_EDITION} · ${koreanDate(generatedAt)} 발행`;
export const PAID_SHEET_TITLE = "결과지";

type Block = { readonly kind: "h3" | "p"; readonly text: string };
/** 장 본문 → 소제목 · 문단(P3-5 임시 보기의 paidV1Blocks와 같은 규칙). */
export function paidV1Blocks(text: string): Block[] {
  const out: Block[] = [];
  for (const chunk of text.split(/\n{2,}/)) {
    const lines = chunk.split("\n").map(l => l.trim()).filter(Boolean);
    let para: string[] = [];
    const flush = () => { if (para.length) out.push({ kind: "p", text: para.join("\n") }); para = []; };
    for (const l of lines) { if (l.startsWith("### ")) { flush(); out.push({ kind: "h3", text: l.slice(4).trim() }); } else para.push(l); }
    flush();
  }
  return out;
}
/** 소제목은 다음 문단의 머리(BookParagraph.heading)로. 뒤에 문단이 없는 소제목은 빈 문단 하나로 남긴다. */
export function paidV1Paragraphs(text: string): BookParagraph[] {
  const out: BookParagraph[] = [];
  let heading: string | undefined;
  for (const b of paidV1Blocks(text)) {
    if (b.kind === "h3") { if (heading !== undefined) out.push({ text: "", notes: [], heading }); heading = b.text; continue; }
    out.push({ text: b.text, notes: [], ...(heading !== undefined ? { heading } : {}) }); heading = undefined;
  }
  if (heading !== undefined) out.push({ text: "", notes: [], heading });
  return out;
}

export type PaidReaderOptions = { readonly generatedAt: string };
/** 발행본 → 열람 쪽. 상품 표(BOOKS)에 없는 상품이면 null. */
export function projectPaidV1Book(draft: PaidV1Draft, o: PaidReaderOptions): BookData | null {
  const book = BOOKS.find(b => b.productKey === draft.productType);
  if (!book || !draft.chapters.length) return null;
  const [first, ...rest] = draft.chapters;
  const firstBlocks = paidV1Paragraphs(first.text), conclusion = firstBlocks.find(p => p.text)?.text ?? "";
  // 표지 · 쪽 막대 · 뒷장 제목은 진열대 제목(v5와 같은 readerTitle — 세운은 발행본 제목 앞의 연도), 이름은 호칭.
  const title = readerTitle(book, /^(\d{4}) /.exec(draft.title)?.[1] ?? ""), names = draft.callName || draft.title, pair = draft.productType === "saju_mbti_compatibility";
  const pages: BookPage[] = [{ kind: "cover", title, names, headline: keepDot(conclusion), paid: true }];
  if (draft.sheet.length) pages.push({ kind: "paidSheet", id: "paid-sheet", title: PAID_SHEET_TITLE, lines: [...draft.sheet], pair, facts: [...draft.facts], product: draft.productType });
  const chapterPage = (c: PaidV1Draft["chapters"][number], lead?: string, paragraphs?: BookParagraph[]): BookPage => ({
    kind: "narrative", id: `chapter-${c.n}`, title: keepDot(paidReaderText(c.title)), notes: [], paragraphs: paragraphs ?? paidV1Paragraphs(c.text),
    ...(PAID_LENS_BANDS[c.id] ? { band: PAID_LENS_BANDS[c.id] } : {}), ...(lead ? { lead } : {}),
  });
  pages.push(chapterPage(first, conclusion, firstBlocks.filter(p => p.text !== conclusion || p.heading)));
  for (const c of rest) pages.push(chapterPage(c));
  pages.push({ kind: "back", title, aiNotice: paidAiLine(draft.productType, true) ?? undefined });
  const contents = pages.flatMap((p, i) => (p.kind === "paidSheet" || p.kind === "narrative") && p.id ? [{ title: p.title, targetId: p.id, page: i }] : []);
  return { bookId: book.id, title, names, people: [], context: [], pages, contents, edition: paidEditionLabel(o.generatedAt),
    readingDate: o.generatedAt.slice(0, 10), share: { title: `${names} · ${title}`, description: conclusion } };
}
