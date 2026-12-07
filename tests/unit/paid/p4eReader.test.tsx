/**
 * P-4e(P-4c 답 2장 「P-4e 열람」): paid-v1 저장본 → v5 열람 틀(BookReading · BookReader). 쪽마다 그린 HTML을 본다(호출 0).
 * 표지(진열대 표지 · 1장 결론 줄 · 판 표시) · 결과지 표(PaidResultSheet — 독음 · 균형 · 빈 칸 까닭 · 궁합 「나」 · 「상대」) · 장(시선 띠 · 결론 줄 · 소제목) · 뒷장(AI 줄 · 서재 · 문의, 공유 자리 없음).
 * v4 · v5 그리기가 그대로인지는 p3Golden(바이트 비교).
 */
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { BookReader } from "@/app/dev/book-preview/BookReader";
import type { BookData, BookPage } from "@/app/dev/book-preview/bookTypes";
import { BookReading } from "@/components/book/BookReading";
import { PaidResultSheet } from "@/components/paid/PaidResultSheet";
import { paidStoredBook, readableStoredBook, StoredBookReport } from "@/lib/book/storedReport";
import { SUPPORT_CHAT_URL } from "@/lib/legal/socialLinks";
import { readableText } from "@/lib/paid/check";
import { paidAiLine } from "@/lib/paid/intro";
import { buildProductBook, parseProductSpec } from "@/lib/paid/products/books";
import { probeFind } from "@/lib/paid/products/introToc";
import { splitRawChapters } from "@/lib/paid/publish";
import { SHEET_REASONS } from "@/lib/paid/sheetView";
import { createPaidV1Snapshot, PAID_V1_DRAFT_VERSION, PAID_V1_PRODUCT_VERSION, type PaidV1Draft } from "@/lib/paid/snapshot";
import { PAID_BOOK_FORMAT } from "@/lib/paid/book";
import { writerKnowledge } from "@/lib/writer/publish";
import { mockManuscript } from "../../../tools/paid/run";

const ASOF = "2026-12-04", GENERATED = "2026-12-04T03:00:00.000Z";
const { k, version: KV } = writerKnowledge(), DIMS = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
const TITLE: Record<string, string> = { saju_mbti_full: "종합 리포트", career_money_study: "커리어 · 돈 · 공부", love_marriage_child: "연애 · 결혼 · 자녀", saju_mbti_compatibility: "궁합", annual_fortune: "세운", major_fortune: "대운" };
/** 명세 → 저장본(가짜 원고). mid: 요약 측정 칸에 예전 글 「가운데」(P-4b 전 결과지 꼴 — 41~59)를 넣은 저장본. */
function snapshotOf(spec: string, mid = false) {
  const b = buildProductBook(parseProductSpec(spec, probeFind), ASOF, KV, DIMS, probeFind), callName = b.m.person.callName;
  const chapters = splitRawChapters(mockManuscript(b.plan)).map(c => ({ n: c.n, id: b.plan.find(p => p.n === c.n)?.id ?? "", title: c.title, text: readableText(c.text).replace(/\n{3,}/g, "\n\n").trim() }));
  const draft: PaidV1Draft = { version: PAID_V1_DRAFT_VERSION, productType: b.product as PaidV1Draft["productType"], productVersion: PAID_V1_PRODUCT_VERSION,
    title: `${b.product === "annual_fortune" && b.spec.year ? `${b.spec.year} ` : ""}${TITLE[b.product]}${callName ? ` · ${callName}님` : ""}`, callName,
    sheet: mid ? b.sheet.map(l => (l.startsWith("| 내가 본 나(측정) |") ? "| 내가 본 나(측정) | 감정 53%(가운데) · 상상 93%(상상과 감성) |" : l)) : b.sheet, facts: b.facts, chapters };
  const reportId = `report_p4e_${b.slug}`;
  return { b, draft, snapshot: createPaidV1Snapshot({ reportId, createdAtIso: GENERATED, draft, evidence: { format: PAID_BOOK_FORMAT, productType: b.product, reportId, generatedAt: GENERATED } }) };
}
const pageHtml = (data: BookData, page: BookPage, extra: { backAction?: ReactNode; shareActions?: ReactNode } = {}) =>
  renderToStaticMarkup(<BookReader data={data} page={page} onNote={() => {}} onShare={() => {}} onPage={() => {}} {...extra} />);
const text = (h: string) => h.replace(/<[^>]+>/g, "");

describe("P-4e 열람 — 쪽마다 그리기", () => {
  const { b, draft, snapshot } = snapshotOf("comprehensive:P1");
  const paid = paidStoredBook(snapshot)!, data = paid.data;
  it("저장본 → 열람: readableStoredBook · 판 표시 · 공유 모델(공유 주소 없음)", () => {
    expect(readableStoredBook(snapshot)).toBe(true);
    expect(paid.edition).toBe("제7판 · 2026년 12월 4일 발행");
    expect(paid.share.shareUrl ?? null).toBeNull();
  });
  it("표지: 진열대 표지 · 머리말 = 1장 결론 줄 · 판 표시", () => {
    const h = pageHtml(data, data.pages[0]);
    expect(text(h)).toContain("가짜 원고의 한 줄 결론이에요.");
    expect(text(h)).toContain("제7판 · 2026년 12월 4일 발행");
    expect(text(h)).toContain(data.title);
  });
  it("결과지 표: 요약 · 만세력(독음) · 명반 · 측정 · MBTI 표 — 장 글을 읽지 않는다", () => {
    const h = pageHtml(data, data.pages[1]);
    expect(h).toContain("data-paid-sheet");
    expect(text(h)).toContain(`RESULT SHEET / ${data.names}`);
    expect((h.match(/data-sheet-block="/g) ?? []).length).toBe(5);
    expect(text(h)).toMatch(/[甲乙丙丁戊己庚辛壬癸]\([갑을병정무기경신임계]\)/);
    expect(text(h)).toMatch(/[子丑寅卯辰巳午未申酉戌亥]\([자축인묘진사오미신유술해]\)/);
    expect(h).not.toContain("data-sheet-reason");
    expect(text(h)).not.toContain("—");
    // 결과지 줄만 받는 꼴: 같은 줄을 PaidResultSheet에 바로 넣어도 같은 표(P-4d 대기 화면이 다시 쓴다)
    expect(h).toContain(renderToStaticMarkup(<PaidResultSheet lines={(data.pages[1] as Extract<BookPage, { kind: "paidSheet" }>).lines} pair={false} />));
  }, 120_000);
  it("장: 1장 결론 줄(크게) · 엔진별 장 시선 띠 · 컨설팅 장은 띠 없이 소제목", () => {
    const narr = data.pages.filter(p => p.kind === "narrative");
    const first = pageHtml(data, narr[0]);
    expect(first).toMatch(/<p class="[^"]*" data-paid-conclusion="true">가짜 원고의 한 줄 결론이에요.<\/p>/);
    expect(first).not.toContain("data-lens-band");
    const lens = narr.find(p => p.band === "명리")!;
    expect(pageHtml(data, lens)).toMatch(/<p class="[^"]*" data-lens-band="true">명리<\/p>/);
    const consult = narr.find((_, i) => b.plan[i].id.startsWith("consult-"))!;
    const ch = pageHtml(data, consult);
    expect(ch).not.toContain("data-lens-band");
    expect(text(ch)).toContain("가짜 소제목");
    expect(ch).not.toContain("###");
  });
  it("뒷장: AI 줄(과거형 시선 줄) · 판 표시 · 서재 · 문의 링크 · 공유 자리 없음", () => {
    const back = data.pages.at(-1)!;
    const h = pageHtml(data, back, { shareActions: false, backAction: <p data-paid-support><a href={SUPPORT_CHAT_URL}>문의</a></p> });
    expect(text(h)).toContain(paidAiLine("saju_mbti_full", true)!);
    expect(text(h)).toContain("제7판 · 2026년 12월 4일 발행");
    expect(h).toContain("data-paid-support");
    expect(h).not.toContain("이 책 공유하기");
    expect(h).not.toContain("공유할 수 없습니다");
  });
  it("StoredBookReport: 열람 틀에 shareClosed · 서재 · 문의 링크(backExtra)를 넘긴다 · BookReading 첫 쪽(표지)이 그려진다", () => {
    type P = { data: BookData; shareClosed: boolean; backExtra: ReactNode; edition: string; saveToLibrary?: unknown };
    const el = StoredBookReport({ snapshot, saveToLibrary: { reportId: "r" } }) as ReactElement<P>;
    expect(el.props.shareClosed).toBe(true);
    expect(el.props.saveToLibrary).toEqual({ reportId: "r" });
    expect(isValidElement(el.props.backExtra) && renderToStaticMarkup(el.props.backExtra as ReactElement)).toContain(SUPPORT_CHAT_URL);
    const h = renderToStaticMarkup(<BookReading data={el.props.data} edition={el.props.edition} share={paid.share} shareClosed backExtra={el.props.backExtra} />);
    expect(h).toContain('data-page="cover"');
    expect(text(h)).toContain("가짜 원고의 한 줄 결론이에요.");
    expect(draft.chapters.length + 3).toBe(data.pages.length);
  });
});

describe("P-4e 결과지 표 — 예전 저장본 · 빈 칸 · 궁합", () => {
  it("예전 저장본(결과지에 「가운데」): 보일 때만 「균형」(저장본 그대로)", () => {
    const { snapshot, draft } = snapshotOf("comprehensive:P1", true);
    expect(draft.sheet.join("\n")).toContain("(가운데)");
    const data = paidStoredBook(snapshot)!.data, h = pageHtml(data, data.pages[1]);
    expect(text(h)).toContain("(균형)");
    expect(text(h)).not.toContain("가운데");
    expect(JSON.stringify((snapshot.draft as unknown as PaidV1Draft).sheet)).toContain("(가운데)");
  }, 120_000);
  it("시간 모름 · 친구 답 0: 빈 칸 + 까닭 한 줄", () => {
    const t0 = paidStoredBook(snapshotOf("comprehensive:P1t0").snapshot)!.data, f0 = paidStoredBook(snapshotOf("comprehensive:P1f0").snapshot)!.data;
    const h0 = text(pageHtml(t0, t0.pages[1])), hf = text(pageHtml(f0, f0.pages[1]));
    expect(h0).toContain(SHEET_REASONS.hour);
    expect(h0).toContain(SHEET_REASONS.ziwei);
    expect(hf).toContain(SHEET_REASONS.friends);
  }, 120_000);
  it("궁합: 「나」 · 「상대」 두 표(머리 h2, 블록 머리 h3) · 상대 측정 없음은 까닭 한 줄", () => {
    const d = paidStoredBook(snapshotOf("compat-love:P1:P2nm:A").snapshot)!.data, h = pageHtml(d, d.pages[1]);
    expect([...h.matchAll(/data-sheet-person="([^"]+)"/g)].map(m => m[1])).toEqual(["나", "상대"]);
    expect(h).toMatch(/<h2 class="[^"]*">나<\/h2>/);
    expect(h).toMatch(/<h2 class="[^"]*">상대<\/h2>/);
    expect(h).toMatch(/<h3 class="[^"]*">만세력/);
    expect(text(h)).toContain(SHEET_REASONS.measurePartner);
  }, 120_000);
  it("6종 모두 결과지 쪽이 그려진다(세운 · 대운 포함) · 표지 · 뒷장 AI 줄은 상품마다", () => {
    for (const spec of ["career:P1", "love:P1", "annual:P1:2027", "major:P1", "compat-parentChild:K1nm:P1:B"]) {
      const { b, snapshot } = snapshotOf(spec), d = paidStoredBook(snapshot)!.data;
      expect(pageHtml(d, d.pages[1]), spec).toContain("data-paid-sheet");
      expect(text(pageHtml(d, d.pages.at(-1)!, { shareActions: false })), spec).toContain(paidAiLine(b.product, true)!);
    }
  }, 240_000);
});
