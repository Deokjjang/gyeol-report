/**
 * P-4d(P-4e 답 1 · 2 · 3장): 결과지 까닭 줄 · 저장 줄(sheet.ts) · 사실 줄 · 표지 머리말 · 뒷장 · 시선 「측정」 · 구분점 /
 * 대기 문구 · 단계 · 책 판 / 「결과지 먼저 보기」(주인 확인 · 기다림만 · 발행본과 같은 줄) / 서재 카드 · 완성 알림 셈.
 * 호출 0. 「먼저 보기 = 발행본」은 PGlite(결제 큐 · 감독 · 주문 SQL 실물 + paid-v1 마이그레이션)에서 6종 + 궁합 상대를 대역 작가로 발행해 맞댄다.
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { BookReader } from "@/app/dev/book-preview/BookReader";
import type { BookData, BookPage } from "@/app/dev/book-preview/bookTypes";
import { freshMaking, liveLabel, MAKING_REMEMBER_MS } from "@/components/book/BookDoneNotice";
import { PaidResultSheet } from "@/components/paid/PaidResultSheet";
import paidStyle from "@/components/paid/paidReader.module.css";
import { describeProgress, PAID_WAITING_COPY, stageOf, waitingCopy, type GenerationProgress } from "@/components/report/generationProgress";
import { readGenerationProgress, readWaitingSheet, type RowReader } from "@/components/report/generationProgressServer";
import type { StreamCompletionInput, StreamCompletionResult } from "@/lib/llm";
import { runPublicPaidReportJob } from "@/lib/book/paidRuntime";
import type { PaidJobOps } from "@/lib/ops/generation/paidJob";
import { readableText } from "@/lib/paid/check";
import { PAID_V1_BINDING } from "@/lib/paid/flags";
import { INTRO_LENS_KO, paidAiLine } from "@/lib/paid/intro";
import { normalizePaidV1Input, paidPeopleOf, type PaidV1Input } from "@/lib/paid/order/input";
import { loadPaidV1Records } from "@/lib/paid/order/job";
import { bindPaidInvite } from "@/lib/paid/order/prepare";
import { paidSheetPreview } from "@/lib/paid/order/sheetPreview";
import { findPerson } from "@/lib/paid/people";
import { buildProductBook, parseProductSpec } from "@/lib/paid/products/books";
import { probeFind } from "@/lib/paid/products/introToc";
import { PAID_DEFAULT_GUIDE } from "@/lib/paid/prompt";
import { splitRawChapters } from "@/lib/paid/publish";
import { PAID_LENS_BANDS, projectPaidV1Book } from "@/lib/paid/readerBook";
import { resultSheet } from "@/lib/paid/sheet";
import { FACT_TITLES, keepDot, readFacts, readSheet, SHEET_REASONS } from "@/lib/paid/sheetView";
import { PAID_V1_DRAFT_VERSION, PAID_V1_PRODUCT_VERSION, type PaidV1Draft } from "@/lib/paid/snapshot";
import { createAnnualCommerceAcceptance } from "@/lib/payment/annualPurchasePolicy";
import type { ReportInputPayload } from "@/lib/report-generation/reportInputTypes";
import { WRITER_DISABLED_RUNTIME as runtime } from "@/lib/report-generation/writerDisabled";
import { writerKnowledge } from "@/lib/writer/publish";
import { opsSql } from "../../helpers/opsSql";
import { mockManuscript } from "../../../tools/paid/run";

const ASOF = "2026-12-04", POLICY = "2026-12-04T03:00:00.000Z", AT = new Date(POLICY);
const { k, version: KV } = writerKnowledge(), DIMS = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
const bookOf = (spec: string) => buildProductBook(parseProductSpec(spec, probeFind), ASOF, KV, DIMS, probeFind);
const TITLE: Record<string, string> = { saju_mbti_full: "종합 리포트", career_money_study: "커리어 · 돈 · 공부", love_marriage_child: "연애 · 결혼 · 자녀", saju_mbti_compatibility: "궁합", annual_fortune: "세운", major_fortune: "대운" };
function draftOf(spec: string): PaidV1Draft {
  const b = bookOf(spec), callName = b.m.person.callName;
  const chapters = splitRawChapters(mockManuscript(b.plan)).map(c => ({ n: c.n, id: b.plan.find(p => p.n === c.n)?.id ?? "", title: c.title, text: readableText(c.text).replace(/\n{3,}/g, "\n\n").trim() }));
  return { version: PAID_V1_DRAFT_VERSION, productType: b.product as PaidV1Draft["productType"], productVersion: PAID_V1_PRODUCT_VERSION,
    title: `${b.product === "annual_fortune" && b.spec.year ? `${b.spec.year} ` : ""}${TITLE[b.product]}${callName ? ` · ${callName}님` : ""}`, callName, sheet: b.sheet, facts: b.facts, chapters };
}
const pageHtml = (data: BookData, page: BookPage) => renderToStaticMarkup(<BookReader data={data} page={page} onNote={() => {}} onShare={() => {}} onPage={() => {}} />);
const text = (h: string) => h.replace(/<[^>]+>/g, "");

describe("1장 1 · 2 — 까닭 줄은 원인 하나에 한 줄(책을 만든 때 기준) · 저장 줄도 같은 말", () => {
  it("까닭 줄 6개 = 답 1장 1의 글", () => {
    expect(SHEET_REASONS).toEqual({
      hour: "태어난 시간을 몰라 시주는 비워 두었어요.", ziwei: "태어난 시간을 몰라 자미두수 명반은 비워 두었어요.",
      measurePartner: "상대는 측정하지 않아 측정 표들은 비워 두었어요.", measureSelf: "측정 기록이 없어 측정 칸은 비워 두었어요.",
      friends: "책을 만들 때 친구 답이 없어 남이 본 나 칸은 비워 두었어요.", mbtiNone: "MBTI를 입력하지 않아 MBTI 칸은 비워 두었어요.",
    });
    expect(JSON.stringify(SHEET_REASONS)).not.toContain("아직");
  });
  it("저장 줄(sheet.ts 102 · 104): 친구 0 「친구 답 없음」 · 답 부족 「친구 n명 · 면마다 답이 5개가 안 돼 비교하지 않음」 · 시간 모름 명반 「태어난 시간을 몰라 비움」 · 측정 없는 사람은 「남이 본 나」 줄 없음", () => {
    expect(bookOf("comprehensive:P1f0").sheet).toContain("| 남이 본 나 | 친구 답 없음 |");
    const p1 = bookOf("comprehensive:P1"), m = p1.m;
    const few = resultSheet({ ...m, measure: { ...m.measure!, people: 2, facets: Object.fromEntries(Object.entries(m.measure!.facets).map(([id, f]) => [id, { ...f, others: null }])) } } as typeof m).markdown;
    expect(few).toContain("| 남이 본 나 | 친구 2명 · 면마다 답이 5개가 안 돼 비교하지 않음 |");
    expect(p1.sheet.find(l => l.startsWith("| 남이 본 나 |"))).toMatch(/^\| 남이 본 나 \| 친구 \d+명 \|$/); // 보통은 그대로
    expect(bookOf("comprehensive:P1t0").sheet).toContain("| 자미두수 | 태어난 시간을 몰라 비움 |");
    const pair = bookOf("compat-love:P1:P2nm:A").sheet, partner = pair.slice(pair.indexOf("## 2. 상대 결과지 (코드 표)"));
    expect(partner.some(l => l.startsWith("| 남이 본 나 |"))).toBe(false);
    expect(pair.join("\n")).not.toMatch(/아직 (친구 )?답 없음|답 없음\(아직\)/);
  }, 120_000);
  it("예전 저장본(「남이 본 나 · 친구 0명 · 아직 답 없음」 줄이 있는 상대 표)은 읽을 때 숨긴다(sheetView 그대로)", () => {
    const old = ["## 1. 결과지 (코드 표)", "", "| | |", "| --- | --- |", "| MBTI | ISTJ |", "", "## 2. 상대 결과지 (코드 표)", "", "| | |", "| --- | --- |", "| MBTI | ISTJ |", "| 남이 본 나 | 친구 0명 · 아직 답 없음 |"];
    const they = readSheet(old, true).people[1];
    expect(they.blocks.find(b => b.key === "summary")!.table!.rows.map(r => r[0])).not.toContain("남이 본 나");
  });
});

describe("1장 3 — 결과지 쪽 사실 줄은 표만(대운 「14년 흐름」 · 세운 「달마다」 · 궁합 「궁합 점수」)", () => {
  const SPECS = ["major:P1", "annual:P1:2027", "compat-love:P1:P2:A", "comprehensive:P1", "career:P1", "love:P1"];
  it("블록 이름 · 점 줄은 그리지 않음 · 궁합만 「기본 40점에…」 한 줄", () => {
    for (const spec of SPECS) {
      const b = bookOf(spec), blocks = readFacts(b.facts, b.product);
      if (!FACT_TITLES[b.product]) { expect(blocks, spec).toEqual([]); continue; }
      expect(blocks.map(x => [x.key, x.title, x.items.length, x.reasons.length]), spec).toEqual([["facts", FACT_TITLES[b.product], 0, 0]]);
      expect(blocks[0].table!.rows.length, spec).toBeGreaterThan(0);
      expect(blocks[0].notes, spec).toEqual(b.product === "saju_mbti_compatibility" ? ["기본 40점에 일곱 항목(60점 만점)의 점수를 더했어요."] : []);
      const html = renderToStaticMarkup(<PaidResultSheet lines={b.sheet} pair={b.product === "saju_mbti_compatibility"} facts={b.facts} product={b.product} />), shown = text(html);
      expect(html, spec).toContain("data-sheet-facts");
      for (const l of b.facts.filter(x => x.trim().startsWith("- "))) {
        const body = l.trim().slice(2).trim();
        if (b.product === "saju_mbti_compatibility" && body.includes("기본 40점에")) continue;
        expect(shown, `${spec} 점 줄이 보임: ${body}`).not.toContain(body.slice(0, 24));
      }
      expect(shown, spec).not.toContain("**");
    }
  }, 300_000);
  it("굵은 행(**합계** 등)은 표시만 굵게(data-strong) · 저장 줄은 그대로", () => {
    const facts = ["| 항목 | 점수 |", "| --- | --- |", "| 일간 | 8 |", "| **합계** | **72** |", "- 기본 40점에 일곱 항목(60점 만점)의 점수를 더했어요."];
    const [blk] = readFacts(facts, "saju_mbti_compatibility");
    expect(blk.table).toMatchObject({ rows: [["일간", "8"], ["합계", "72"]], strong: [1] });
    expect(renderToStaticMarkup(<PaidResultSheet lines={[]} facts={facts} product="saju_mbti_compatibility" />)).toMatch(/<tr data-strong="">/);
  });
});

describe("1장 4 · 2장 a · c — 표지 머리말 · 뒷장 · 구분점", () => {
  const paid = projectPaidV1Book(draftOf("career:P1"), { generatedAt: POLICY })!;
  it("paid 표지 머리말은 coverHeadline(아이폰 24 · 데스크톱 26, 굵기 그대로)", () => {
    expect(pageHtml(paid, paid.pages[0])).toContain(`class="${paidStyle.coverHeadline}"`);
    const css = readFileSync("src/components/paid/paidReader.module.css", "utf8");
    expect(css).toMatch(/\.coverHeadline\.coverHeadline \{ font-size: 26px; \}/);
    expect(css).toMatch(/@media \(max-width: 767px\) \{ \.coverHeadline\.coverHeadline \{ font-size: 24px; \} \}/);
    expect(css).not.toMatch(/coverHeadline[^}]*font-weight/);
  });
  it("paid 뒷장: 마지막 문장 칸 없음 · 제목 → 문의 → AI 줄 → 판 표시 → END OF BOOK / v5 뒷장은 그대로(finalLine 칸)", () => {
    const back = paid.pages.at(-1)!;
    expect(back).toEqual({ kind: "back", title: paid.title, aiNotice: paidAiLine("career_money_study", true) });
    const h = renderToStaticMarkup(<BookReader data={paid} page={back} onNote={() => {}} onShare={() => {}} onPage={() => {}} shareActions={false} backAction={<p data-paid-support>문의</p>} />);
    expect(h).not.toContain("data-final-line");
    const order = ["<h1>", "data-paid-support", "data-ai-notice", paid.edition!, "END OF BOOK"].map(x => h.indexOf(x));
    expect(order.every(i => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    const v5Back: BookPage = { kind: "back", title: "이 책 공유하기", finalLine: "끝 문장입니다." };
    const v5Html = renderToStaticMarkup(<BookReader data={{ ...paid, pages: [v5Back] }} page={v5Back} onNote={() => {}} onShare={() => {}} onPage={() => {}} />);
    expect(v5Html).toContain("data-final-line");
    expect(text(v5Html)).toContain("끝 문장입니다.");
  });
  it("구분점: 장 제목 · 표지 머리말 · 결과지 칸에서 「 · 」의 앞 칸은 줄바꿈 없는 칸(표시만 — 저장 줄 · 작가 글은 그대로)", () => {
    expect(keepDot("커리어 · 돈 · 공부")).toBe("커리어 · 돈 · 공부");
    const d = draftOf("career:P1"), view = projectPaidV1Book(d, { generatedAt: POLICY })!;
    const titles = view.pages.flatMap(p => (p.kind === "narrative" ? [p.title] : []));
    expect(titles.some(t => t.includes(" ·"))).toBe(true);
    expect(titles.every(t => !/ ·/.test(t))).toBe(true);
    expect(d.chapters.some(c => c.title.includes(" · "))).toBe(true); // 저장된 제목은 그대로
    const cells = JSON.stringify(readSheet(d.sheet).people);
    expect(cells).not.toMatch(/ ·/);
    expect(d.sheet.join("\n")).toMatch(/ · /);
  }, 120_000);
});

describe("2장 b — 시선 이름 「측정」(소개 · AI 줄 · 시선 띠), 결과지 행 이름은 그대로", () => {
  it("INTRO_LENS_KO.measure = 측정 · 띠 · AI 줄 6종", () => {
    expect(INTRO_LENS_KO.measure).toBe("측정");
    expect(PAID_LENS_BANDS.measure).toBe("측정");
    expect(paidAiLine("saju_mbti_full")).toBe("측정 · 명리 · 자미두수 · MBTI를 바탕으로 AI가 작성해요");
    expect(paidAiLine("annual_fortune")).toBe("측정 · 명리 · 자미두수를 바탕으로 AI가 작성해요");
    expect(paidAiLine("saju_mbti_full", true)).toBe("측정 · 명리 · 자미두수 · MBTI를 바탕으로 AI가 작성했어요.");
    expect(paidAiLine("major_fortune")).not.toContain("측정"); // 대운은 측정 시선이 없다(그대로)
    const rows = readSheet(bookOf("comprehensive:P1").sheet).people[0].blocks.find(b => b.key === "summary")!.table!.rows.map(r => r[0]);
    expect(rows).toContain("남이 본 나");
    expect(rows.some(r => r.startsWith("내가 본 나"))).toBe(true);
  }, 120_000);
});

describe("3장 — 대기 문구 · 단계(paid-v1만)", () => {
  const M = 60_000, base = { state: "making", origin: "paid", attempt: 1, book: "paid-v1" } as const;
  const line = (c: { title: string; body: string }) => `${c.title}. ${c.body}`;
  it("P3-8 답 6 그대로: 시작 · 12분 · 20분 · 이어 쓰기 · 30분은 결론 확인(그대로)", () => {
    expect(line(waitingCopy(base, 0))).toBe("책을 쓰고 있어요. 보통 8~11분 걸려요. 창을 닫아도 계속 쓰고, 다 되면 내 서재에 들어가요.");
    expect(waitingCopy(base, 12 * M - 1).tone).toBe("start");
    expect(line(waitingCopy(base, 12 * M))).toBe("평소보다 조금 더 걸리고 있어요. 다 쓰면 바로 알려 드릴게요.");
    expect(waitingCopy(base, 20 * M - 1).tone).toBe("delay");
    expect(line(waitingCopy(base, 20 * M))).toBe("늦어져서 죄송해요. 30분 안에 책을 드리지 못하면 결제는 자동으로 취소돼요. 따로 신청하지 않아도 돼요.");
    expect(waitingCopy(base, 20 * M).support).toBe(true);
    const resume = { ...base, attempt: 2, chapters: { done: 6, total: 11, firstReady: false } } as const;
    expect(waitingCopy(resume, 2 * M).body.startsWith(PAID_WAITING_COPY.resume)).toBe(true);
    expect(PAID_WAITING_COPY.resume).toBe("쓰던 장 다음부터 이어 쓰고 있어요.");
    expect(waitingCopy({ ...resume, chapters: { done: 0, total: null, firstReady: false } }, 2 * M).body).not.toContain(PAID_WAITING_COPY.resume);
    expect(waitingCopy(base, 30 * M).tone).toBe("concluding");
  });
  it("v5는 그대로(책 판을 넘겨도 · 안 넘겨도 같은 문구)", () => {
    for (const attempt of [1, 2] as const) for (const min of [0, 4, 5, 9, 10, 29, 30]) {
      const v5 = { state: "making", origin: "paid", attempt } as const;
      expect(waitingCopy({ ...v5, book: "v5" }, min * M)).toEqual(waitingCopy(v5, min * M));
    }
    expect(waitingCopy({ state: "making", origin: "paid", attempt: 1 }, 0).body).toBe("보통 3분 안팎 걸려요. 창을 닫아도 계속 만들고, 다 되면 내 서재에 들어가요.");
  });
  it("단계: paid-v1 0장은 「책 쓰기」 · v5 0장은 「명식 계산」 그대로", () => {
    expect(stageOf("making", { done: 0, total: null, firstReady: false }, "paid-v1")).toBe("writing");
    expect(stageOf("making", null, "paid-v1")).toBe("writing");
    expect(stageOf("making", { done: 0, total: null, firstReady: false })).toBe("compute");
    expect(stageOf("making", null, "v5")).toBe("compute");
  });
});

describe("3장 — 서재 카드 「n/{장 수}장」 · 진열대 기억(순수 셈)", () => {
  const p = (o: Partial<GenerationProgress>) => ({ book: "paid-v1", state: "making", chapters: { done: 5, total: 11, firstReady: false }, ...o }) as GenerationProgress;
  it("paid-v1 · 만드는 중 · 전체를 알 때만", () => {
    expect(liveLabel(p({}))).toBe("5/11장");
    expect(liveLabel(p({ chapters: { done: 0, total: null, firstReady: false } }))).toBeNull(); // 첫 장 저장 전엔 전체를 모른다
    expect(liveLabel(p({ book: "v5" }))).toBeNull();
    expect(liveLabel(p({ state: "ready" }))).toBeNull();
    expect(liveLabel(p({ chapters: { done: 13, total: 11, firstReady: false } }))).toBe("11/11장");
  });
  it("기억한 책 id: 40분 안 · 주소 꼴만", () => {
    const now = Date.parse("2026-12-07T03:00:00Z"), ok = "report_abcdefghijklm01";
    expect(freshMaking({ [ok]: now - 5 * 60_000, report_old000000000001: now - MAKING_REMEMBER_MS, "../x": now }, now)).toEqual([ok]);
  });
});

// ── PGlite: 결과지 먼저 보기 = 발행본 결과지(6종 + 궁합 상대) · 주인 확인 · 기다림만 ──
const MIGRATION = readFileSync("supabase/migrations/20261204100000_paid_v1_core.sql", "utf8");
type H = Awaited<ReturnType<typeof opsSql>>;
let h: H;
const BUYER = "99999999-7777-4777-8777-777777777771", PARTNER = "99999999-7777-4777-8777-777777777772", OTHER = "99999999-7777-4777-8777-777777777773";
const S_SELF = "99999999-8888-4888-8888-888888888881", S_PARTNER = "99999999-8888-4888-8888-888888888882";
const P1 = findPerson("P1")!, P2 = findPerson("P2")!, SCHEMA = P1.snapshot!.data.schema;
const person = (name: string, birthDate: string, birthTime: string, gender: string, mbtiType: string) => ({ name, birthDate, birthTime, birthTimeUnknown: false, approximateBirthTimeSlot: "", gender, mbtiType });
const yuna = person("유나", "1999-03-14", "08:20", "FEMALE", "ENFP"), minjae = person("민재", "2001-11-02", "23:40", "MALE", "ISTJ");
const ctx = { relationshipStatus: "single", jobStatus: "employee", detailJob: "기획자", focusAreas: [] };
const single = (productKey: string, productSlug: string, productOptions: Record<string, string> = {}) => ({ productKey, productSlug, person: yuna, userContext: ctx, productOptions }) as unknown as ReportInputPayload;
const PAYLOADS: Record<string, ReportInputPayload> = {
  saju_mbti_full: single("saju_mbti_full", "saju-mbti-full"), career_money_study: single("career_money_study", "career-money-study"),
  love_marriage_child: single("love_marriage_child", "love-marriage-child"), major_fortune: single("major_fortune", "major-fortune"),
  annual_fortune: single("annual_fortune", "annual-fortune", { selectedYear: "2027" }),
  saju_mbti_compatibility: { productKey: "saju_mbti_compatibility", productSlug: "compatibility", relationshipType: "love", personA: yuna, personB: minjae } as unknown as ReportInputPayload,
};
const claimOf = (compat: boolean) => ({ places: { A: { kind: "kr", code: "11" }, ...(compat ? { B: { kind: "kr", code: "11" } } : {}) }, calendars: { A: { calendar: "solar" }, ...(compat ? { B: { calendar: "solar" } } : {}) }, adult19: true, ...(compat ? { receiver: "A" } : {}) });
async function inputOf(product: string, partner?: { inviteId: string }) {
  const n = await normalizePaidV1Input({ claim: claimOf(product === "saju_mbti_compatibility"), payload: PAYLOADS[product], buyerId: BUYER, measure: { snapshotId: S_SELF, schema: SCHEMA },
    partner: partner ? { inviteId: partner.inviteId, snapshotId: S_PARTNER, schema: SCHEMA } : null, at: AT });
  if (!n.ok) throw new Error(`${product} ${n.code}`);
  return n.value;
}

/** 서비스 롤 DB 대역(PGlite) — p3Job과 같은 꼴: select · eq · limit · maybeSingle · update, rpc. */
function pgDb() {
  return {
    from(table: string) {
      const q = { eqs: [] as [string, unknown][], order: null as string | null, lim: null as number | null, patch: null as Record<string, unknown> | null };
      const run = async (single: boolean) => {
        const where = q.eqs.map(([c], i) => `${c}=$${i + 1 + (q.patch ? Object.keys(q.patch).length : 0)}`).join(" and ");
        const sql = q.patch ? `update ${table} set ${Object.keys(q.patch).map((c, i) => `${c}=$${i + 1}`).join(",")} where ${where} returning *`
          : `select * from ${table} where ${where}${q.order ? ` order by ${q.order} desc` : ""}${q.lim ? ` limit ${q.lim}` : ""}`;
        try { const rows = (await h.db.query(sql, [...(q.patch ? Object.values(q.patch) : []), ...q.eqs.map(e => e[1])])).rows; return { data: single ? rows[0] ?? null : rows, error: null }; }
        catch (e) { return { data: null, error: { message: String(e) } }; }
      };
      const b = {
        select: () => q.patch ? run(false) : b, eq: (c: string, v: unknown) => { q.eqs.push([c, v]); return b; }, order: (c: string) => { q.order = c; return b; },
        limit: (n: number) => { q.lim = n; return run(false); }, maybeSingle: () => run(true), update: (p: Record<string, unknown>) => { q.patch = p; return b; },
      };
      return b;
    },
    async rpc(fn: string, a: { p_action: string; p_data: Record<string, unknown> }) { return { data: await h.rpc(fn, a.p_action, a.p_data), error: null }; },
  } as never;
}
const rows: RowReader = async (table, columns, [column, value]) => {
  await h.db.exec("reset role");
  try { return (await h.db.query<Record<string, unknown>>(`select ${columns} from public.${table} where ${column}=$1 limit 1`, [value])).rows[0] ?? null; }
  finally { await h.db.exec("set role service_role"); }
};
const exec = async (sql: string, p?: unknown[]) => { await h.db.exec("reset role"); try { if (p) await h.db.query(sql, p); else await h.db.exec(sql); } finally { await h.db.exec("set role service_role"); } };
const one = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => { await h.db.exec("reset role"); try { return (await h.db.query(sql, p)).rows[0] as T; } finally { await h.db.exec("set role service_role"); } };

/** 대역 작가: 원고를 400자씩 흘린다(외부 호출 0). */
function fake(text: string) {
  return async (i: StreamCompletionInput): Promise<StreamCompletionResult> => {
    for (let p = 0; p < text.length; p += 400) { i.onText?.(text.slice(p, p + 400)); await new Promise(r => setTimeout(r, 0)); }
    return { text, finishReason: "complete", usage: { inputTokens: 1000, cachedInputTokens: 0, outputTokens: text.length }, costUsd: 0.01, requestId: "req-fake",
      observed: { stop: "end_turn", sent: { maxTokens: i.maxOutputTokens, thinking: "adaptive", effort: "high" }, blocks: { text: { n: 1, chars: text.length } }, firstTextMs: 1 } };
  };
}
function injected(stream: ReturnType<typeof fake>) {
  const call = (fn: string) => ({ call: (a: string, d: Record<string, unknown> = {}) => h.rpc(fn, a, d) });
  const ops: PaidJobOps = { generation: call("ops_generation"), order: call("ops_order"), db: pgDb(), audit: async () => true, refundNow: async () => null, concluded: async () => null };
  const env = { openAiKey: null, deps: { stream, fetchImpl: (async () => { throw new Error("NO_NETWORK"); }) as typeof fetch, sleep: async () => undefined, people: async () => [], apiKey: "test-key" } } as never;
  return { paidV1: { ops, env, notify: async () => true, codeSha: "test" } };
}
async function createOrder(id: string, product: string, paidV1: PaidV1Input) {
  const r = await h.paid.call("create_order", { paymentOrderId: id, providerOrderId: id, productType: product, provider: "toss", amount: 1290,
    inputSnapshot: { reportInputPayload: PAYLOADS[product], bookGeneration: { version: PAID_V1_BINDING, evaluatedAt: POLICY }, paidV1,
      ...(product === "annual_fortune" ? { annualCommerceAcceptance: createAnnualCommerceAcceptance(2027, AT) } : {}) } }); // 세운은 주문서가 해 확인을 함께 저장한다
  if (!r.ok) throw new Error(`create_order ${String(r.code)}`);
}
async function pay(id: string) {
  const c = await h.paid.call("confirm_claim", { orderId: id, paymentKey: `k-${id}`, amount: 1290 });
  const done = await h.paid.call("confirm_finish", { orderId: id, paymentKey: `k-${id}`, token: c.token });
  if (!done.ok) throw new Error("confirm");
  return String(done.reportId);
}
/** 발행: 워커와 같은 재료로 계획을 세워 대역 원고를 만들고, 결제 워커를 한 번 돌린다. */
async function publish(id: string, paidV1: PaidV1Input, product: string) {
  const records = await loadPaidV1Records(pgDb(), paidV1, id);
  if (!records.self || records.loadError) throw new Error(`records ${records.loadError}`);
  const { spec, find } = paidPeopleOf(PAYLOADS[product], paidV1, { self: records.self, partner: records.partner });
  const plan = buildProductBook(spec, ASOF, KV, DIMS, find, PAID_DEFAULT_GUIDE).plan;
  return runPublicPaidReportJob(h.paid, runtime, injected(fake(mockManuscript(plan))));
}
const stored = (reportId: string) => one<{ status: string; s: { draft: PaidV1Draft } | null }>("select status, snapshot_json s from paid_report_snapshots where report_id=$1", [reportId]);
const NOW = () => Date.parse("2026-12-04T03:05:00Z");

beforeAll(async () => {
  h = await opsSql();
  await exec(MIGRATION);
  await exec("insert into auth.users(id) values($1),($2),($3) on conflict do nothing", [BUYER, PARTNER, OTHER]);
  await exec("create table public.mirror_snapshots(id uuid primary key, user_id uuid not null, schema_version int not null, data jsonb not null, created_at timestamptz not null default now()); grant select on public.mirror_snapshots to service_role");
  await exec("insert into public.mirror_snapshots(id,user_id,schema_version,data) values($1,$2,$3,$4::jsonb),($5,$6,$7,$8::jsonb)",
    [S_SELF, BUYER, SCHEMA, JSON.stringify(P1.snapshot!.data), S_PARTNER, PARTNER, P2.snapshot!.data.schema, JSON.stringify(P2.snapshot!.data)]);
}, 120_000);
afterAll(async () => { await h?.db.close(); });

describe("3장 — 결과지 먼저 보기(PGlite · 호출 0)", () => {
  const PRODUCTS = ["saju_mbti_full", "career_money_study", "love_marriage_child", "major_fortune", "annual_fortune", "saju_mbti_compatibility"];
  it.each(PRODUCTS)("%s: 결제 직후 먼저 보기(주인) = 발행본 결과지 줄 · 사실 줄 · 발행 뒤엔 먼저 보기 없음", async product => {
    const id = `po_p4d_${product.slice(0, 12)}`, paidV1 = await inputOf(product);
    await createOrder(id, product, paidV1);
    const reportId = await pay(id);
    const owner = vi.fn(async () => true);
    const progress = await readGenerationProgress(reportId, { deps: { rows, progress: { call: async () => ({ ok: true, done: 0, total: null }) }, now: NOW } });
    expect([progress.book, progress.state, progress.stage]).toEqual(["paid-v1", "making", "writing"]);
    const before = await readWaitingSheet(reportId, { rows, owner, db: pgDb(), now: NOW });
    expect(owner).toHaveBeenCalledWith(reportId);
    expect(before?.lines.length).toBeGreaterThan(0);
    expect(await publish(id, paidV1, product)).toMatchObject({ ok: true, status: "COMPLETED" });
    const { status, s } = await stored(reportId);
    expect(status).toBe("COMPLETED");
    expect(before).toEqual({ lines: s!.draft.sheet, facts: s!.draft.facts, pair: product === "saju_mbti_compatibility", product });
    owner.mockClear();
    expect(await readWaitingSheet(reportId, { rows, owner, db: pgDb(), now: NOW })).toBeNull();
    expect(owner).not.toHaveBeenCalled();
  }, 300_000);

  it("궁합 상대(초대): 확인 전(accepted) 기다림만 → 이 주문에 묶이면 상대 측정까지 · 발행본과 같음", async () => {
    const tok = randomUUID().replaceAll("-", "") + randomUUID().replaceAll("-", "");
    const c = await h.rpc("paid_invite", "create", { tokenHash: tok, inviterId: BUYER, relation: "love", inviterRole: "A" });
    expect(await h.rpc("paid_invite", "accept", { tokenHash: tok, inviteeId: PARTNER, snapshotId: S_PARTNER })).toMatchObject({ ok: true });
    const id = "po_p4d_pair", paidV1 = await inputOf("saju_mbti_compatibility", { inviteId: String(c.inviteId) });
    await createOrder(id, "saju_mbti_compatibility", paidV1);
    expect(await paidSheetPreview(pgDb(), id, NOW())).toBeNull(); // 초대 확인 전 → 표 없이 기다림만
    expect(await bindPaidInvite(pgDb(), { input: paidV1, paymentOrderId: id })).toEqual({ ok: true });
    const reportId = await pay(id);
    const before = await readWaitingSheet(reportId, { rows, owner: async () => true, db: pgDb(), now: NOW });
    expect(before?.pair).toBe(true);
    const partner = before!.lines.slice(before!.lines.indexOf("## 2. 상대 결과지 (코드 표)"));
    expect(partner.some(l => l.startsWith("| 남이 본 나 | 친구 "))).toBe(true); // 상대도 측정함
    expect(await publish(id, paidV1, "saju_mbti_compatibility")).toMatchObject({ ok: true, status: "COMPLETED" });
    const { s } = await stored(reportId);
    expect(before).toEqual({ lines: s!.draft.sheet, facts: s!.draft.facts, pair: true, product: "saju_mbti_compatibility" });
  }, 300_000);

  it("주인 확인이 먼저: 주인이 아니면 주문 입력 · 측정을 읽지 않는다 · 이용권 책 · 못 읽는 주소는 묻지도 않는다", async () => {
    const id = "po_p4d_gate", paidV1 = await inputOf("saju_mbti_full");
    await createOrder(id, "saju_mbti_full", paidV1);
    const reportId = await pay(id);
    const touched: string[] = [];
    const spyDb = new Proxy({}, { get: (_t, k) => { touched.push(String(k)); return () => { throw new Error("읽으면 안 됨"); }; } }) as never;
    expect(await readWaitingSheet(reportId, { rows, owner: async () => false, db: spyDb, now: NOW })).toBeNull();
    expect(touched).toEqual([]);
    const owner = vi.fn(async () => true);
    const ticketRows: RowReader = async t => (t === "paid_report_snapshots" ? { status: "QUEUED", order_id: null, ticket_redemption_id: "00000000-0000-4000-8000-000000000001", expires_at: null } : null);
    expect(await readWaitingSheet(reportId, { rows: ticketRows, owner, db: spyDb, now: NOW })).toBeNull();
    expect(await readWaitingSheet("report_../x", { rows, owner, db: spyDb, now: NOW })).toBeNull();
    expect(await readWaitingSheet("report_none000000000001", { rows, owner, db: spyDb, now: NOW })).toBeNull();
    expect(owner).not.toHaveBeenCalled();
    expect(touched).toEqual([]);
    // 주인이면 같은 주문의 표(아직 발행 전)
    expect((await readWaitingSheet(reportId, { rows, owner, db: pgDb(), now: NOW }))?.product).toBe("saju_mbti_full");
  }, 120_000);

  it("기다림만: 입력 기한이 지남 · 측정을 못 읽음(없음 · 주인 다름) · paid-v1 묶음이 아님", async () => {
    const id = "po_p4d_gate";
    const { e } = await one<{ e: Date }>("select expires_at e from report_input_snapshots where order_id=$1", [id]);
    const until = new Date(e).getTime();
    expect(Number.isFinite(until)).toBe(true);
    expect(await paidSheetPreview(pgDb(), id, until - 1000)).not.toBeNull();
    expect(await paidSheetPreview(pgDb(), id, until + 1000)).toBeNull();
    const base = await inputOf("saju_mbti_full");
    await createOrder("po_p4d_nomeasure", "saju_mbti_full", { ...base, measure: { snapshotId: randomUUID(), schema: SCHEMA } });
    expect(await paidSheetPreview(pgDb(), "po_p4d_nomeasure", NOW())).toBeNull();
    await createOrder("po_p4d_owner", "saju_mbti_full", { ...base, buyerId: OTHER });
    expect(await paidSheetPreview(pgDb(), "po_p4d_owner", NOW())).toBeNull();
    await h.paid.call("create_order", { paymentOrderId: "po_p4d_v5", providerOrderId: "po_p4d_v5", productType: "saju_mbti_full", provider: "toss", amount: 1290, inputSnapshot: { reportInputPayload: PAYLOADS.saju_mbti_full, bookGeneration: { version: "v5", evaluatedAt: POLICY } } });
    expect(await paidSheetPreview(pgDb(), "po_p4d_v5", NOW())).toBeNull();
    expect(await paidSheetPreview(pgDb(), "po_none", NOW())).toBeNull();
    expect(await paidSheetPreview(null, "po_p4d_gate", NOW())).toBeNull();
  }, 120_000);

  it("진행 조회는 책 판만 더한다(v5 주문은 v5 — 문구 · 단계 그대로)", async () => {
    await h.paid.call("create_order", { paymentOrderId: "po_p4d_v5b", providerOrderId: "po_p4d_v5b", productType: "saju_mbti_full", provider: "toss", amount: 1290, inputSnapshot: { reportInputPayload: PAYLOADS.saju_mbti_full, bookGeneration: { version: "v5", evaluatedAt: POLICY } } });
    const reportId = await pay("po_p4d_v5b");
    const p = await readGenerationProgress(reportId, { deps: { rows, progress: { call: async () => ({ ok: true, done: 0, total: null }) }, now: NOW } });
    expect([p.book, p.stage]).toEqual(["v5", "compute"]);
    expect(describeProgress({ facts: null, now: NOW() }).book).toBe("v5");
  }, 120_000);
});
