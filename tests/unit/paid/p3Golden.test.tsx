// P3-5 v5 골든(설계 「v5 저장 · 열람이 바뀌지 않는다는 것」 2): v5 4종(p6bUi 경로 createV5Snapshot) · v4 3종 저장본을
// storedBook · validateBookPublication · StoredBookReport(props) · BookReading(HTML) · 모든 쪽 BookReader(HTML)에 넣은 출력을 고치기 전 HEAD(aa65a6cf)에서 떠 둔 해시와 바이트 단위로 비교한다.
// 다시 뜨기: P3_GOLDEN_WRITE=1 pnpm exec vitest run tests/unit/paid/p3Golden.test.tsx (열람 갈래를 고치기 전에만).
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { buildBrief, loadKnowledge } from "@/lib/brief";
import { assembleV5Book, createV5Snapshot } from "@/lib/writer/book";
import { buildWriterPrompt } from "@/lib/writer/prompt";
import { applySafetyNet } from "@/lib/writer/safety";
import { storedBook, StoredBookReport, validateBookPublication } from "@/lib/book/storedReport";
import { BookReading } from "@/components/book/BookReading";
import { readerBook } from "@/app/dev/book-preview/readerLayout";
import { BookReader } from "@/app/dev/book-preview/BookReader";
import type { ProductPreviewSnapshot } from "@/lib/report-generation/productPreviewSnapshot";
import { PEOPLE } from "../../../tools/p35/people";

const GOLDEN = "tests/unit/paid/__golden__/p3-v5-stored.json";
const k = loadKnowledge(join(process.cwd(), "src/data/knowledge-v5"));
const BASE = "2026-11-03";
type Product = "major_fortune" | "annual_fortune" | "saju_mbti_full" | "saju_mbti_compatibility";
const v4 = (name: string) => JSON.parse(gunzipSync(readFileSync(`tests/fixtures/production-version-combos/${name}.json.gz`)).toString("utf8"));
const PEOPLE_TABLES = { single: () => storedBook(v4("saju_mbti_full-v4"))!.data.people, pair: () => storedBook(v4("saju_mbti_compatibility-v4"))!.data.people };
function v5(product: Product) {
  const pair = product === "saju_mbti_compatibility";
  const brief = buildBrief({ product, baseDate: BASE, person: PEOPLE.c1, ...(pair ? { partner: PEOPLE.c2, relationshipType: "love" as const } : {}), ...(product === "annual_fortune" ? { selectedYear: 2026 } : {}) }, k);
  const plan = buildWriterPrompt(brief).chapters;
  const { chapters, report } = applySafetyNet(brief, plan, new Map());
  const payload = (pair ? { productKey: product, personA: PEOPLE.c1, personB: PEOPLE.c2 } : { productKey: product, person: PEOPLE.c1 }) as never;
  const b = assembleV5Book({ brief, plan, finals: chapters, report, payload, generatedAt: `${BASE}T03:00:00.000Z`, people: PEOPLE_TABLES[pair ? "pair" : "single"](), writer: null, calls: [], tokens: { input: 0, cachedInput: 0, output: 0 }, costUsd: 0, durationMs: 0, briefHash: "", knowledgeVersion: "", promptVersion: "", recovered: false });
  return createV5Snapshot({ reportId: `report_p3g${product.replace(/_/g, "")}`.slice(0, 40), createdAtIso: `${BASE}T03:00:00.000Z`, draft: b.draft, evidence: b.evidence });
}
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
function outputs() {
  const cases: [string, ProductPreviewSnapshot][] = [
    ...(["saju_mbti_full", "saju_mbti_compatibility", "major_fortune", "annual_fortune"] as const).map((p): [string, ProductPreviewSnapshot] => [`v5:${p}`, v5(p)]),
    ...["saju_mbti_full-v4", "saju_mbti_compatibility-v4", "major_fortune-v4"].map((n): [string, ProductPreviewSnapshot] => [`v4:${n}`, v4(n) as ProductPreviewSnapshot]),
  ];
  const out: Record<string, { stored: string; storedLen: number; valid: string; html: string; htmlLen: number; pages: number; pagesHtml: string; pagesLen: number }> = {};
  for (const [name, s] of cases) {
    const stored = JSON.stringify(storedBook(s, null, BASE)), valid = JSON.stringify(validateBookPublication(s.productType as never, s.draft, s.evidencePacket));
    // StoredBookReport는 BookReadingPresentation(dynamic — 서버 렌더 빈 값)에 storedBook 결과를 그대로 넘긴다 → 그 props와 BookReading HTML을 본다.
    const el = StoredBookReport({ snapshot: s, shareUrl: null }) as { props: Record<string, unknown> };
    expect(JSON.stringify(el.props)).toBe(JSON.stringify(storedBook(s, null))); // 화면은 읽는 날(today 기본값)로 같은 함수를 부른다
    const html = renderToStaticMarkup(<BookReading {...storedBook(s, null, BASE)!} />);
    const data = readerBook(storedBook(s, null, BASE)!.data);
    const pagesHtml = data.pages.map(page => renderToStaticMarkup(<BookReader data={data} page={page} onNote={() => {}} onShare={() => {}} onPage={() => {}} />)).join("\n");
    out[name] = { stored: sha(stored), storedLen: stored.length, valid, html: sha(html), htmlLen: html.length, pages: data.pages.length, pagesHtml: sha(pagesHtml), pagesLen: pagesHtml.length };
  }
  return out;
}

describe("P3-5 v5 · v4 열람 골든", () => {
  it("storedBook · validateBookPublication · StoredBookReport 출력이 HEAD와 바이트 단위로 같다", () => {
    const now = outputs();
    if (process.env.P3_GOLDEN_WRITE === "1" || !existsSync(GOLDEN)) { writeFileSync(GOLDEN, `${JSON.stringify(now, null, 2)}\n`); if (process.env.P3_GOLDEN_WRITE !== "1") throw new Error("GOLDEN_MISSING — 고치기 전 HEAD에서 P3_GOLDEN_WRITE=1로 뜬다"); }
    expect(now).toEqual(JSON.parse(readFileSync(GOLDEN, "utf8")));
    for (const o of Object.values(now)) { expect(o.storedLen).toBeGreaterThan(1000); expect(o.htmlLen).toBeGreaterThan(1000); expect(o.pagesLen).toBeGreaterThan(20_000); expect(JSON.parse(o.valid)).toMatchObject({ ok: true }); }
  }, 120_000);
});
