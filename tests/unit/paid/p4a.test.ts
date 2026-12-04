// P-4a(P3-8 답 1장 2 · 2장 · 3장, 2026-12-04, 호출 0): 얇은 컨설팅 장 G1 풀기 · 「가운데」 → 「균형」(v16) · C39 후보 · paidV1Open · 상품 소개.
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import TOC from "@/data/paid/intro-toc.json";
import { BLOCKING_IDS, checkBook } from "@/lib/paid/check";
import { COMPREHENSIVE_SPEC, G1_THIN_CARDS, JUDGEMENT_CONSULT_MAX, JUDGEMENT_CONSULT_MAX_THIN, judgementConsultLimit, planPersonBook, type ChapterPlan } from "@/lib/paid/edit";
import { isPaidV1Product, PAID_V1_PRODUCTS, paidV1Open } from "@/lib/paid/flags";
import { INTRO_LINES, PAID_INTRO_TIME_LINE, paidIntroView } from "@/lib/paid/intro";
import { buildProductBook, parseProductSpec, planOptionsOf } from "@/lib/paid/products/books";
import { paidIntroToc } from "@/lib/paid/products/introToc";
import { CAREER_SPEC, LOVE_SPEC } from "@/lib/paid/products/person";
import { MID_TO_BALANCE, midToBalance, PAID_GUIDES, PAID_WRITER_SYSTEM_V15, PAID_WRITER_SYSTEM_V16, V15_MID_LINE, V16_MID_LINE } from "@/lib/paid/prompt";
import { resultSheet } from "@/lib/paid/sheet";
import { midWordHits } from "@/lib/paid/textChecks";
import { formatKrw, majorHalfPriceKrw, REPORT_PRICE_TABLE_KRW } from "@/lib/payment/reportProductCatalog";
import { reportProductTypes } from "@/lib/payment/reportProductTypes";
import { annualProductYear } from "@/lib/ops/config";
import { writerKnowledge } from "@/lib/writer/publish";
import { BookInputRoute } from "@/components/book/BookRoutes";
import { PaidIntro } from "@/components/book/PaidIntro";
import { mockManuscript } from "../../../tools/paid/run";

const { version: kv, k } = writerKnowledge(), dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
const AS_OF = "2026-12-04";
const cache = new Map<string, ReturnType<typeof buildProductBook>>();
const book = (spec: string, guide?: "v15" | "v16") => { const key = `${spec}|${guide ?? ""}`; let b = cache.get(key); if (!b) { b = buildProductBook(parseProductSpec(spec), AS_OF, kv, dims, undefined, guide); cache.set(key, b); } return b; };
const PERSONS = ["P1", "P2", "P3", "P4"];

describe("1 · 얇은 컨설팅 장만 G1 3곳(P3-8 답 1장 2)", () => {
  it("v16 계획 선택 = 시선 장 단독 규칙 + G1 풀기(+ P-4b 카드 한도 풀기) · v15는 7c 그대로", () => {
    expect(planOptionsOf("v16")).toEqual({ soloDedupe: "lens", g1Relax: true, cardRelax: true });
    expect(planOptionsOf("v15")).toEqual({ soloDedupe: "7c" });
    expect([JUDGEMENT_CONSULT_MAX, JUDGEMENT_CONSULT_MAX_THIN, G1_THIN_CARDS]).toEqual([2, 3, 2]);
  });
  it("커리어 P3 9장: 카드 1장 → 2장(m2.mind가 돌아온다), 그 장만 g1Max 3", () => {
    const b = book("career:P3"), ch = b.plan.find(c => c.n === 9)!;
    expect(ch.id).toBe("consult-mind");
    expect(ch.parts.map(p => p.ref)).toEqual(["m2.mind", "b4.mind"]);
    expect(ch.g1Max).toBe(3);
    expect(b.plan.filter(c => c.g1Max).map(c => c.n)).toEqual([9]);
  }, 120_000);
  // P-4b: v16은 카드 한도 풀기(cardRelax)도 켠다 — 여기서는 G1 풀기만 켠 계획을 견준다(카드 한도 풀기는 p4b.test.ts).
  it("P3-8 규칙(풀기 없음)과 비교: 6종 × 인물에서 G1 풀기로 바뀐 장은 커리어 P3 9장 하나", () => {
    const SPECS: [string, typeof COMPREHENSIVE_SPEC][] = [["comprehensive", COMPREHENSIVE_SPEC], ["career", CAREER_SPEC], ["love", LOVE_SPEC]];
    const changed: string[] = [];
    for (const [kind, spec] of SPECS) for (const p of [...PERSONS, "P1nm", "P1u", "P1b", "P2b"]) {
      const b = book(`${kind}:${p}`), strict = planPersonBook(b.m, dims, spec, { soloDedupe: "lens" }), g1 = planPersonBook(b.m, dims, spec, { soloDedupe: "lens", g1Relax: true });
      g1.forEach((c, i) => { if (JSON.stringify({ ...c, g1Max: undefined }) !== JSON.stringify({ ...strict[i], g1Max: undefined })) changed.push(`${kind}:${p} ${c.n}장`); });
      expect(g1.length).toBe(strict.length);
    }
    expect(changed).toEqual(["career:P3 9장"]);
    // 궁합 · 세운 · 대운 계획은 G1 풀기를 쓰지 않는다(planPersonBook 밖).
    for (const s of ["compat-love:P1:P2:A", "compat-parentChild:K1nm:P1:B", "annual:P2:2027", "major:P4"]) expect(book(s).plan.some(c => c.g1Max)).toBe(false);
  }, 600_000);
  it("계획과 검사가 같은 셈(judgementConsultLimit 하나): 푼 장(9장)을 지나는 판정만 컨설팅 3곳까지", () => {
    const b = book("career:P3"), raw0 = mockManuscript(b.plan), strict = b.plan.map(c => ({ ...c, g1Max: undefined }));
    // 9장에 돌아온 m2의 판정 = j2(8장 · 9장에 닿아 있다). 가짜 원고에서 j2를 다른 컨설팅 장에도 놓아 본다.
    const at = (raw: string, n: number) => raw.replace(`가짜 문단 1이에요. ${n}장 근거예요. [c:`, `가짜 문단 1이에요. ${n}장 근거예요. [j:j2] [c:`);
    const j2C11 = (raw: string, plan: readonly ChapterPlan[]) => checkBook(raw, b.m, plan).flags.filter(f => f.id === "C11" && f.text === "j2").map(f => f.detail);
    expect(j2C11(raw0, b.plan)).toEqual([]);
    const three = at(raw0, 6);
    expect(j2C11(three, b.plan)).toEqual([]);
    expect(j2C11(three, strict)).toEqual([expect.stringMatching(/^판정 j2\(.*\) 컨설팅 3곳 — 6장 .* \/ 8장 .* \/ 9장 /)]);
    expect(j2C11(at(three, 7), b.plan)).toEqual([expect.stringMatching(/컨설팅 4곳\(상한 3\)/)]);
    // 9장을 지나지 않는 3곳은 상한 2 그대로.
    const noNine = at(at(raw0, 6), 7).replace("[c:m2.mind]", "[c:b4.mind]");
    expect(j2C11(noNine, b.plan)).toEqual([expect.stringMatching(/^판정 j2\(.*\) 컨설팅 3곳 — 6장 .* \/ 7장 .* \/ 8장 /)]);
    const ch = (n: number) => b.plan.find(c => c.n === n)!;
    expect(judgementConsultLimit([ch(9)])).toBe(3);
    expect(judgementConsultLimit([ch(6), ch(8)])).toBe(2);
    expect(judgementConsultLimit([])).toBe(2);
  }, 120_000);
});

describe("2 · 「가운데」 → 「균형」(P3-8 답 2장, v16)", () => {
  it("v16 지침 = v15에서 두 줄만(sides 줄 + 문장 꼴 예 · careful 줄) — 뜻은 그대로", () => {
    expect(PAID_WRITER_SYSTEM_V15.split("\n")).toContain(V15_MID_LINE);
    const a = PAID_WRITER_SYSTEM_V15.split("\n"), b = PAID_WRITER_SYSTEM_V16.split("\n");
    expect(b.length).toBe(a.length);
    const diff = a.flatMap((l, i) => (l === b[i] ? [] : [[l, b[i]]]));
    expect(diff.length).toBe(2);
    expect(b).toContain(V16_MID_LINE);
    expect(V16_MID_LINE).toContain("「감정은 53%로 양쪽이 균형을 이뤄요」");
    expect(PAID_GUIDES.v16.version).toBe("paid-writer-v16");
    // 「1장 · 가운데 장 · 마지막 장」(장 순서)은 다른 뜻이라 그대로.
    expect(midWordHits(PAID_WRITER_SYSTEM_V16)).toEqual([]);
  });
  it("v16 입력: 측정 뜻 「가운데」 0 · 고침 꼴이 남지 않음 / v15 입력은 그대로(7c 기록)", () => {
    for (const s of ["comprehensive:P1", "career:P3", "love:P2", "compat-love:P1:P2:A", "annual:P2:2027", "major:P4"]) {
      const v16 = book(s, "v16").input.user;
      expect(midWordHits(v16)).toEqual([]);
      for (const [re] of MID_TO_BALANCE) expect(new RegExp(re.source).test(v16)).toBe(false);
    }
    expect(book("comprehensive:P1", "v15").input.user).toContain("가운데(");
    expect(book("comprehensive:P1", "v16").input.user).toContain("균형(");
  }, 600_000);
  it("고침표 예: sides · where · 지도 이름 · careful · why", () => {
    expect(midToBalance("감정 가운데(53)")).toBe("감정 균형(53)");
    expect(midToBalance("53%(가운데)")).toBe("53%(균형)");
    expect(midToBalance("(스스로 53%, 가운데)")).toBe("(스스로 53%, 균형)");
    expect(midToBalance("측정 가운데라")).toBe("측정 균형라");
    expect(midToBalance("지도(친구들): 가운데")).toBe("지도(친구들): 균형");
    expect(midToBalance("(둘 다 가운데)")).toBe("(둘 다 균형)");
    expect(midToBalance("천간 열 글자 가운데 하나")).toBe("천간 열 글자 가운데 하나");
  });
  it("결과지 표: 측정 41~59는 「균형」", () => {
    const m = book("comprehensive:P1").m;
    const facets = Object.fromEntries(Object.entries(m.measure!.facets).map(([id, f]) => [id, f.self ? { ...f, self: { ...f.self, pct: 53 } } : f]));
    const md = resultSheet({ ...m, measure: { ...m.measure!, facets } } as typeof m).markdown.join("\n");
    expect(md).toMatch(/\| 내가 본 나\(측정\) \|.*53%\(균형\)/);
    expect(md).not.toContain("가운데");
  }, 120_000);
});

describe("2 · C39 「가운데」 후보(차단 아님)", () => {
  it("측정 뜻만 잡는다", () => {
    expect(midWordHits("감정은 53%로 가운데예요.")).toHaveLength(1);
    expect(midWordHits("추진은 가운데라서 상황 따라 달라요.")).toHaveLength(1);
    expect(midWordHits("점수가 48%, 가운데 근처예요.")).toHaveLength(1);
    expect(midWordHits("열 글자 가운데 하나예요.")).toEqual([]);
    expect(midWordHits("무대 한가운데에 서요.")).toEqual([]);
    expect(midWordHits("그 가운데서 고르는 일")).toEqual([]);
    expect(midWordHits("이 가운데 가장 큰 것은")).toEqual([]);
    expect(midWordHits("감정은 53%로 양쪽이 균형을 이뤄요.")).toEqual([]);
  });
  it("C39는 차단 목록 밖 · 본문 문장에서 센다", () => {
    expect(BLOCKING_IDS).not.toContain("C39");
    const b = book("career:P3"), raw = mockManuscript(b.plan).replace("가짜 문단 1이에요.", "가짜 문단 1이에요. 감정은 53%로 가운데예요.");
    const c = checkBook(raw, b.m, b.plan);
    expect(c.byId.C39).toBeGreaterThan(0);
    expect(c.hard).toBe(checkBook(mockManuscript(b.plan), b.m, b.plan).hard);
  }, 120_000);
});

describe("3 · paidV1Open 스위치 · 상품 소개(P-4a)", () => {
  it("운영 상수는 빈 배열 · 비면 닫힘, 하나라도 있으면 열림", () => {
    expect(PAID_V1_PRODUCTS).toEqual([]);
    expect(paidV1Open()).toBe(false);
    expect(paidV1Open([])).toBe(false);
    expect(paidV1Open(["annual_fortune"])).toBe(true);
    expect(isPaidV1Product("annual_fortune")).toBe(false);
  });
  it("장 목록 JSON = paid 명세에서 다시 만든 값(tools/paid/intro-toc.ts)", () => {
    expect(paidIntroToc((TOC as { year: number }).year)).toEqual(TOC);
    expect(Object.keys(TOC.products).sort()).toEqual([...reportProductTypes].sort());
  }, 600_000);
  it("6종 소개: 가격은 가격표 · 연도 채움 · 시간 줄", () => {
    const y = annualProductYear();
    for (const key of reportProductTypes) {
      const v = paidIntroView(key, y)!;
      expect(v.timeLine).toBe(PAID_INTRO_TIME_LINE);
      expect(PAID_INTRO_TIME_LINE).toContain("보통 8~11분");
      expect(PAID_INTRO_TIME_LINE).toContain("30분 안에 못 드리면 결제는 자동으로 취소돼요"); // P-4b: P-4a 답 1장 1
      expect(v.price.startsWith(formatKrw(REPORT_PRICE_TABLE_KRW[key]))).toBe(true);
      expect(v.toc.length).toBeGreaterThan(3);
      expect([...v.toc, v.line].join("\n")).not.toMatch(/\{year\}|\{next\}/);
      expect(INTRO_LINES[key]).toBeTruthy();
    }
    expect(paidIntroView("major_fortune", y)!.price).toContain(formatKrw(majorHalfPriceKrw()));
    expect(paidIntroView("annual_fortune", y)!.toc[0]).toBe(`한눈에 보는 ${y}년`);
    expect(paidIntroView("nope", y)).toBeNull();
  });
  it("PaidIntro 화면: 제목 · 가격 · 대표 목차 · 시간 줄", () => {
    const html = renderToStaticMarkup(createElement(PaidIntro, { productKey: "saju_mbti_full", title: "나의 결", year: 2027 }));
    expect(html).toContain('data-paid-intro="saju_mbti_full"');
    expect(html).toContain("대표 목차");
    expect(html).toContain(formatKrw(REPORT_PRICE_TABLE_KRW.saju_mbti_full));
    expect(html).toContain("한눈에 보는 나");
    expect(html).toContain("보통 8~11분");
    expect(renderToStaticMarkup(createElement(PaidIntro, { productKey: "nope", title: "x", year: 2027 }))).toBe("");
  });
  it("입력 화면: 운영 경로는 PAID_V1_PRODUCTS(빈 배열)를 넘긴다 → 지금은 FortuneIntro 그대로", async () => {
    const route = await BookInputRoute({}) as unknown as { props: { children: { props: { paidProducts: readonly string[] } } } };
    expect(route.props.children.props.paidProducts).toEqual([]);
    const src = readFileSync("src/components/book/BookInput.tsx", "utf8");
    expect(src).toContain("paidBook={paidProducts.includes(book.productKey)}");
    expect(src).toContain("paidBook && step === 0 ? <PaidIntro"); // P-4b: 소개의 큰 제목이 상품 이름(P-4a 답 2장 e)
    expect(src).toContain("step === 0 && !paidBook ? <FortuneIntro book={book} withPrice />");
    expect(readFileSync("src/app/dev/paid-intro/page.tsx", "utf8")).toContain('process.env.NODE_ENV !== "development"');
  });
});
