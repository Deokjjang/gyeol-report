// P3-5 열람 갈래: paid-v1 저장본 → validateBookPublication(paid 검사기) · storedBook은 받지 않음(v4 · v5 전용) · readableStoredBook · StoredBookReport
// (P-4e: 임시 보기 대신 v5 열람 틀 — 표지 · 결과지 · 장 · 뒷장, 근거 표시 없음, 서재 담기, 공유 자리 비움) · 공유는 여전히 v4 · v5만. 호출 0. v5 · v4 출력 불변은 p3Golden. 열람 쪽 자세히는 p4eReader.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import type { StreamCompletionInput, StreamCompletionResult } from "@/lib/llm";
import { paidV1StoredDraft, readableStoredBook, storedBook, StoredBookReport, validateBookPublication } from "@/lib/book/storedReport";
import { isShareableBookVersion, loadBookShare } from "@/lib/book/shareServer";
import { paidV1Blocks } from "@/lib/paid/readerBook";
import type { BookData } from "@/app/dev/book-preview/bookTypes";
import { normalizePaidV1Input, paidPeopleOf } from "@/lib/paid/order/input";
import { findPerson } from "@/lib/paid/people";
import { buildProductBook } from "@/lib/paid/products/books";
import { buildPaidV1Snapshot } from "@/lib/paid/publish";
import type { PaidV1Draft } from "@/lib/paid/snapshot";
import type { ProductPreviewSnapshot } from "@/lib/report-generation/productPreviewSnapshot";
import type { ReportInputPayload } from "@/lib/report-generation/reportInputTypes";
import { writerKnowledge } from "@/lib/writer/publish";
import type { SavedChapter } from "@/lib/writer/runner";
import { mockManuscript } from "../../../tools/paid/run";

const POLICY = "2026-12-04T03:00:00.000Z", P1 = findPerson("P1")!;
const payload = { productKey: "saju_mbti_full", productSlug: "saju-mbti-full", person: { name: "유나", birthDate: "1999-03-14", birthTime: "08:20", birthTimeUnknown: false, approximateBirthTimeSlot: "", gender: "FEMALE", mbtiType: "ENFP" },
  userContext: { relationshipStatus: "single", jobStatus: "employee", detailJob: "기획자", focusAreas: [] }, productOptions: {} } as unknown as ReportInputPayload;
const norm = await normalizePaidV1Input({ claim: { places: { A: { kind: "kr", code: "11" } }, calendars: { A: { calendar: "solar" } }, adult19: true }, payload, buyerId: "u1", measure: { snapshotId: "0f6d3c1e-4b6a-4c8e-9a51-1b2c3d4e5f60", schema: P1.snapshot!.data.schema }, at: new Date(POLICY) });
if (!norm.ok) throw new Error(norm.code);
const { k, version } = writerKnowledge(), people = paidPeopleOf(payload, norm.value, { self: P1.snapshot! });
const plan = buildProductBook(people.spec, "2026-12-04", version, new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]])), people.find).plan;
const MS = mockManuscript(plan);
const stream = async (i: StreamCompletionInput): Promise<StreamCompletionResult> => { i.onText?.(MS); return { text: MS, finishReason: "complete", usage: { inputTokens: 1, cachedInputTokens: 0, outputTokens: 1 }, costUsd: 0, requestId: "r" }; };
const rows = new Map<number, SavedChapter>();
const built = await buildPaidV1Snapshot({ payload, reportId: "report_p3read", policyAt: POLICY, sink: { async save(c) { rows.set(c.n, c); return true; }, async load() { return [...rows.values()]; } },
  deps: { provider: "anthropic", model: "claude-sonnet-5-5", budgetMs: 600_000, stream }, order: { input: norm.value, self: P1.snapshot! } });
const snap = built.snapshot as ProductPreviewSnapshot;
const draft = snap.draft as unknown as PaidV1Draft;

describe("P3-5 paid-v1 열람 갈래", () => {
  it("검사기: paid-v1은 paid 검사기로 통과 · 장 번호가 비면 PAID_V1_CHAPTERS_INVALID · 다른 상품 이름이면 거절", () => {
    expect(snap.productVersion).toBe("paid-v1");
    expect(validateBookPublication("saju_mbti_full", snap.draft, snap.evidencePacket)).toEqual({ ok: true, errors: [] });
    const gap = { ...draft, chapters: draft.chapters.filter(c => c.n !== 3) };
    expect(validateBookPublication("saju_mbti_full", gap, snap.evidencePacket)).toEqual({ ok: false, errors: ["PAID_V1_CHAPTERS_INVALID"] });
    expect(validateBookPublication("love_marriage_child", snap.draft, snap.evidencePacket).ok).toBe(false);
  });
  it("storedBook(v4 · v5 화면)은 paid-v1을 받지 않고, 열람 화면은 readableStoredBook · paidV1StoredDraft로 연다 · 깨진 저장본은 열지 않는다", () => {
    expect(storedBook(snap)).toBeNull();
    expect(readableStoredBook(snap)).toBe(true);
    expect(paidV1StoredDraft(snap)?.chapters).toHaveLength(plan.length);
    const broken = { ...snap, draft: { ...draft, chapters: [] } } as unknown as ProductPreviewSnapshot;
    expect(readableStoredBook(broken)).toBe(false);
    expect(renderToStaticMarkup(StoredBookReport({ snapshot: broken }))).toContain("저장된 책 정보를 확인할 수 없습니다");
  });
  it("열람(P-4e — 임시 보기를 바꿈): 표지 → 결과지 → 장마다 한 쪽 → 뒷장, 근거 표시 · [결론] 없음, 공유 자리 비움 · 서재 담기 넘김", () => {
    const el = StoredBookReport({ snapshot: snap, saveToLibrary: { reportId: "report_p3read" }, shareOwner: { reportId: "report_p3read" } }) as { props: { data: BookData; shareClosed: boolean; saveToLibrary: unknown; shareOwner?: unknown } };
    expect(el.props.data.pages.map(p => p.kind)).toEqual(["cover", "paidSheet", ...draft.chapters.map(() => "narrative"), "back"]);
    expect(el.props.shareClosed).toBe(true);
    expect(el.props.saveToLibrary).toEqual({ reportId: "report_p3read" });
    expect(el.props.shareOwner).toBeUndefined();
    const json = JSON.stringify(el.props.data);
    expect(json).not.toMatch(/\[[cj]:/); expect(json).not.toContain("[결론]");
    const blocks = draft.chapters.flatMap(c => paidV1Blocks(c.text));
    expect(blocks.filter(b => b.kind === "h3").length).toBeGreaterThan(0);
    expect(blocks.every(b => b.text.length > 0 && !b.text.startsWith("### "))).toBe(true);
  });
  it("소제목 · 문단 나누기: 「### 」 줄은 소제목, 빈 줄로 문단, 문단 안 줄바꿈은 그대로", () => {
    expect(paidV1Blocks("### 가\n첫 줄\n둘째 줄\n\n셋째 문단\n### 나\n넷째")).toEqual([{ kind: "h3", text: "가" }, { kind: "p", text: "첫 줄\n둘째 줄" }, { kind: "p", text: "셋째 문단" }, { kind: "h3", text: "나" }, { kind: "p", text: "넷째" }]);
  });
  it("공유: paid-v1은 공유 책이 아니다(링크가 있어도 열지 않음 — 발급 검사기도 v4 · v5만)", async () => {
    expect(isShareableBookVersion("paid-v1")).toBe(false);
    const port = { read: async () => ({ ok: true, status: "COMPLETED", expiresAt: "2099-01-01T00:00:00.000Z", snapshot: snap }), find: async () => ({ report_id: "report_p3read", token: "gr_x", revoked_at: null }), insert: async () => true };
    expect(await loadBookShare("gr_x", port as never)).toBeNull();
  });
});
