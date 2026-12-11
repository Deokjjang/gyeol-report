/**
 * P-4e(P-4c 답 2장): 먼저 작은 것 a~f · 결과지 표 읽기(sheetView — 독음 · 균형 · 빈 칸 까닭) · 궁합 상대 표(pairSheet) · 열람 쪽 차례(projectPaidV1Book).
 * 호출 0. 주문서 화면은 p4eCheckout, 열람 화면 그리기는 p4eReader.
 * 쪽 차례 행렬: 6종 × (보통 · 시간 모름 · MBTI 없음 · 친구 답 0), 궁합은 상대 측정 없음과 관계 7개를 더한다 — 원고는 계획에서 만든 가짜 원고(tools/paid/run mockManuscript → 발행과 같은 splitRawChapters · readableText).
 */
import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import TOC from "@/data/paid/intro-toc.json";
import { readableText } from "@/lib/paid/check";
import { LENS_CHAPTERS } from "@/lib/paid/edit";
import { INTRO_FACTOR_KO, INTRO_LENS_KO, objectJosa, paidAiLine, paidIntroView, paidReceiptToc } from "@/lib/paid/intro";
import { encodePlace, paidDayunSlotLabels, paidSlotChoices } from "@/lib/paid/order/screen";
import { PAID_LUNAR_INVALID_MESSAGE } from "@/lib/paid/order/calendar";
import { buildProductBook, parseProductSpec } from "@/lib/paid/products/books";
import { INTRO_RELATIONS, introRelationToc, probeFind } from "@/lib/paid/products/introToc";
import { splitRawChapters } from "@/lib/paid/publish";
import { PAID_EDITION, PAID_LENS_BANDS, paidEditionLabel, projectPaidV1Book } from "@/lib/paid/readerBook";
import { paidReaderText } from "@/lib/paid/reader";
import { PARTNER_SHEET_HEAD, pairSheet, resultSheet } from "@/lib/paid/sheet";
import { hanjaReading, readSheet, SHEET_REASONS, sheetCell, withReading } from "@/lib/paid/sheetView";
import { PAID_V1_DRAFT_VERSION, PAID_V1_PRODUCT_VERSION, type PaidV1Draft } from "@/lib/paid/snapshot";
import { validateLocalBookInput } from "@/lib/book/localReview";
import { bookInputPayload, emptyBookForm } from "@/lib/book/form";
import { BOOKS } from "@/lib/book/product";
import { dayunReadiness } from "@/lib/saju/dayunReadiness";
import { AI_WRITTEN_RECEIPT_LINE_KO } from "@/lib/legal/aiNotice";
import { writerKnowledge } from "@/lib/writer/publish";
import { mockManuscript } from "../../../tools/paid/run";

const ASOF = "2026-12-04", GENERATED = "2026-12-04T03:00:00.000Z";
const { k, version: KV } = writerKnowledge(), DIMS = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
type TocJson = { year: number; products: Record<string, { lenses: string[]; toc: string[]; varies: string[]; relations?: Record<string, string[]> }> };
const T = TOC as unknown as TocJson;
/** publish.ts PRODUCT_TITLE과 같은 말(발행본 제목). */
const PRODUCT_TITLE: Record<string, string> = { saju_mbti_full: "종합 리포트", career_money_study: "커리어 · 돈 · 공부", love_marriage_child: "연애 · 결혼 · 자녀", saju_mbti_compatibility: "궁합", annual_fortune: "세운", major_fortune: "대운" };
/** 명세 → 발행본(가짜 원고 — 발행과 같은 나누기 · 읽기 글). */
function draftOf(spec: string) {
  const b = buildProductBook(parseProductSpec(spec, probeFind), ASOF, KV, DIMS, probeFind), callName = b.m.person.callName;
  const chapters = splitRawChapters(mockManuscript(b.plan)).map(c => ({ n: c.n, id: b.plan.find(p => p.n === c.n)?.id ?? "", title: c.title, text: readableText(c.text).replace(/\n{3,}/g, "\n\n").trim() }));
  const draft: PaidV1Draft = { version: PAID_V1_DRAFT_VERSION, productType: b.product as PaidV1Draft["productType"], productVersion: PAID_V1_PRODUCT_VERSION,
    title: `${b.product === "annual_fortune" && b.spec.year ? `${b.spec.year} ` : ""}${PRODUCT_TITLE[b.product]}${callName ? ` · ${callName}님` : ""}`, callName, sheet: b.sheet, facts: b.facts, chapters };
  return { b, draft };
}

describe("a · 주문서 「이 책의 차례」 = 대표 목차(궁합은 고른 관계)", () => {
  it("6종: 주문서 목차 = 소개 목차(같은 해) · 안내 줄도 같다", () => {
    for (const [product, t] of Object.entries(T.products)) {
      const intro = paidIntroView(product, 2027)!, receipt = paidReceiptToc(product, 2027)!;
      expect(receipt.toc, product).toEqual(intro.toc);
      expect(receipt.note, product).toBe(intro.tocNote);
      expect(t.toc.length, product).toBeGreaterThan(0);
    }
    expect(paidReceiptToc("annual_fortune", 2028)!.toc.join("\n")).toContain("2028");
    expect(paidReceiptToc("saju_mbti_full", 2027, "friendship")!.toc).toEqual(T.products.saju_mbti_full.toc); // 1인 상품은 관계를 보지 않는다
    expect(paidReceiptToc("v5_unknown", 2027)).toBeNull();
  });
  it("궁합 관계 7개: JSON(intro-toc.json relations) = 계획에서 다시 만든 목차(compat-{관계}:P1:P2:A) · 주문서는 고른 관계의 목차", () => {
    const rel = T.products.saju_mbti_compatibility.relations!;
    expect(Object.keys(rel)).toEqual([...INTRO_RELATIONS]);
    for (const r of INTRO_RELATIONS) {
      expect(rel[r], r).toEqual(introRelationToc(r, `${T.year - 1}-12-04`));
      expect(paidReceiptToc("saju_mbti_compatibility", T.year, r)!.toc, r).toEqual(rel[r]);
    }
    expect(rel.love).toEqual(T.products.saju_mbti_compatibility.toc); // 대표 인물(연인 예)과 같은 목차
    expect(new Set(INTRO_RELATIONS.map(r => rel[r].at(-1))).size).toBe(7); // 관계마다 장면 장이 다르다
    expect(paidReceiptToc("saju_mbti_compatibility", T.year, "unknownRelation")!.toc).toEqual(T.products.saju_mbti_compatibility.toc);
  }, 240_000);
});

describe("b · AI 줄 「{읽는 시선}을/를 바탕으로 AI가 작성해요」", () => {
  it("6종 문장 고정 · 시선은 소개의 「읽는 시선」과 같은 값", () => {
    // P-4d(P-4e 답 2장 b): 측정 시선 이름은 「측정」.
    const four = "측정 · 명리 · 자미두수 · MBTI를 바탕으로 AI가 작성해요";
    expect(Object.fromEntries(Object.keys(T.products).map(p => [p, paidAiLine(p)]))).toEqual({
      saju_mbti_full: four, career_money_study: four, love_marriage_child: four, saju_mbti_compatibility: four,
      annual_fortune: "측정 · 명리 · 자미두수를 바탕으로 AI가 작성해요", major_fortune: "명리 · 자미두수를 바탕으로 AI가 작성해요",
    });
    for (const p of Object.keys(T.products)) expect(paidAiLine(p), p).toBe(`${paidIntroView(p, 2027)!.lenses.join(" · ")}${objectJosa(paidIntroView(p, 2027)!.lenses.at(-1)!)} 바탕으로 AI가 작성해요`);
    expect(paidAiLine("saju_mbti_full", true)).toBe("측정 · 명리 · 자미두수 · MBTI를 바탕으로 AI가 작성했어요."); // 열람 뒷장(과거형)
    expect(paidAiLine("v5_unknown")).toBeNull();
    expect(AI_WRITTEN_RECEIPT_LINE_KO).toBe("명리 계산과 MBTI 자료를 바탕으로 AI가 작성해요"); // v5 줄은 그대로
  });
  it("조사: 받침 있으면 「을」, 없으면 「를」 · 로마자는 글자 이름(L · M · N · R만 받침)", () => {
    expect(["내 답", "명리", "자미두수", "MBTI", "사람", "HTML", "KBS", "OTT", "NBA", "RPG"].map(objectJosa)).toEqual(["을", "를", "를", "를", "을", "을", "를", "를", "를", "를"]);
    expect(["XL", "PM", "SBN", "CAR"].map(objectJosa)).toEqual(["을", "을", "을", "을"]);
  });
});

describe("c · 대운 사전 확인이 되묻는 시간대 이름 = 출생지 기준 시진(값은 그대로)", () => {
  // 음력 1985-12-20(여) = 양력 1986-01-29 — 시간 모름이면 DAYUN_NEED_SLOT(p4c 시험과 같은 사례).
  const L_DATE = "1985-12-20", S_DATE = "1986-01-29", TODAY = "2026-12-05T03:00:00.000Z";
  it("부산 · 서울: 이름은 그 출생지의 paidSlotOptions(입력 칸과 같은 말) · 값 · 개수는 그대로", () => {
    const r = dayunReadiness({ birthDate: S_DATE, birthTime: "", birthTimeUnknown: true, approximateBirthTimeSlot: "", gender: "FEMALE", name: "" });
    expect(r.ok ? "ok" : r.code).toBe("DAYUN_NEED_SLOT");
    const slots = (r as Extract<typeof r, { code: "DAYUN_NEED_SLOT" }>).slots;
    const at = (code: string) => ({ birthDate: L_DATE, calendar: "lunar", birthPlace: encodePlace({ kind: "kr", code }) });
    const busan = paidDayunSlotLabels(slots, at("21"), TODAY), seoul = paidDayunSlotLabels(slots, at("11"), TODAY);
    const want = (code: string) => { const m = new Map(paidSlotChoices(at(code), TODAY).map(o => [o.value, o.labelKo])); return slots.map(s => m.get(s.value)); };
    expect(busan).toEqual(want("21"));
    expect(seoul).toEqual(want("11"));
    expect(busan.length).toBe(slots.length);
    expect(busan).not.toEqual(seoul); // 출생지마다 경계 시각이 다르다
    expect(busan).not.toEqual(slots.map(s => s.label)); // v5 고정 이름이 아니다
    expect(paidDayunSlotLabels([{ value: "NOPE", label: "모르는 값" }], at("21"), TODAY)).toEqual(["모르는 값"]);
  });
});

describe("e · 쓰이지 않던 까닭 말 people 지움", () => {
  it("INTRO_FACTOR_KO에 people 없음 · 「결」을 쓰지 않음", () => {
    expect(Object.keys(INTRO_FACTOR_KO)).not.toContain("people");
    expect(Object.values(INTRO_FACTOR_KO).join(" ")).not.toMatch(/결(?!과)/); // 「결과」 밖의 「결」 없음
    expect(Object.values(T.products).flatMap(p => p.varies)).not.toContain("people");
  });
});

describe("f · /dev/book-flow/api 사전 확인도 calendars를 받는다", () => {
  const FULL = BOOKS.find(b => b.productKey === "saju_mbti_full")!;
  const payload = (birthDate: string) => bookInputPayload(FULL, { ...emptyBookForm(2027), person: { ...emptyBookForm(2027).person, name: "하늘", birthDate, gender: "FEMALE", mbtiType: "INFP", birthTime: "10:00" } });
  it("음력 1990-02-30: 양력으로 보면 없는 날 → calendars 없이 거절, 음력 calendars면 통과 · 없는 음력 날짜는 운영과 같은 말", () => {
    expect(validateLocalBookInput(payload("1990-02-30")).ok).toBe(false);
    expect(validateLocalBookInput(payload("1990-02-30"), undefined, { calendars: { A: { calendar: "lunar", leapMonth: false } } })).toEqual({ ok: true });
    expect(validateLocalBookInput(payload("1990-02-31"), undefined, { calendars: { A: { calendar: "lunar", leapMonth: false } } })).toEqual({ ok: false, error: PAID_LUNAR_INVALID_MESSAGE });
    expect(validateLocalBookInput(payload("1990-05-10"), undefined, { calendars: { A: { calendar: "solar" } } })).toEqual({ ok: true });
    expect(validateLocalBookInput(payload("1990-05-10"))).toEqual({ ok: true }); // v5 몸통(paid 없음)은 그대로
  });
});

describe("결과지 표 읽기(sheetView) — 독음 · 균형 · 빈 칸 까닭", () => {
  it("독음: 지지 「戌(술)」 · 간지 「己卯(기묘)」 · 십성 「偏財(편재)」 · 명궁(戌) → 명궁 戌(술) · 괄호가 이미 있으면 그대로 · 모르는 한자는 그대로", () => {
    expect(withReading("戌")).toBe("戌(술)");
    expect(withReading("원국 己卯 丁卯 乙丑")).toBe("원국 己卯(기묘) 丁卯(정묘) 乙丑(을축)");
    expect(withReading("偏財")).toBe("偏財(편재)");
    expect(withReading("명궁(戌) · 天機")).toBe("명궁 戌(술) · 天機");
    expect(withReading("乙(을)")).toBe("乙(을)");
    expect(hanjaReading("甲子")).toBe("갑자");
    expect(hanjaReading("命宮")).toBeNull();
  });
  it("균형: 측정 41~59의 「가운데」는 보일 때 「균형」(저장된 줄은 그대로) · 「—」는 빈 칸", () => {
    expect(sheetCell("53%(가운데)")).toBe("53%(균형)");
    expect(sheetCell("53%(가운데)")).toBe(paidReaderText("53%(가운데)"));
    expect(sheetCell("—")).toBe("");
    const lines = ["## 1. 결과지 (코드 표)", "", "### 측정 (나 · 남)", "", "| 면 | 나 | 남 |", "| --- | --- | --- |", "| 감정 | 53%(가운데) | 48%(가운데) |"];
    const m = readSheet(lines).people[0].blocks.find(b => b.key === "measure")!;
    expect(m.table!.rows[0]).toEqual(["감정", "53%(균형)", "48%(균형)"]);
    expect(lines[6]).toContain("가운데");
  });
  const view = (spec: string) => { const b = buildProductBook(parseProductSpec(spec, probeFind), ASOF, KV, DIMS, probeFind); return readSheet(b.sheet, spec.startsWith("compat")); };
  const reasons = (spec: string) => view(spec).people.map(p => p.blocks.flatMap(b => b.reasons));
  const keys = (spec: string) => view(spec).people.map(p => p.blocks.map(b => b.key));
  it("보통(P1): 요약 · 만세력 · 명반 · 측정 · MBTI 한 번씩, 까닭 없음 · 저장된 줄에 없는 값은 만들지 않음", () => {
    expect(keys("comprehensive:P1")).toEqual([["summary", "manse", "ziwei", "measure", "mbti"]]);
    expect(reasons("comprehensive:P1")).toEqual([[]]);
    const b = buildProductBook(parseProductSpec("comprehensive:P1", probeFind), ASOF, KV, DIMS, probeFind), cellsOf = JSON.stringify(readSheet(b.sheet));
    for (const hz of cellsOf.match(/[㐀-鿿]+/g) ?? []) expect(b.sheet.join("\n"), hz).toContain(hz); // 한자는 모두 저장된 줄에 있던 것
  }, 120_000);
  it("시간 모름(P1t0): 시주 칸 비움 + 까닭 · 명반 자리 + 까닭", () => {
    const v = view("comprehensive:P1t0").people[0], manse = v.blocks.find(b => b.key === "manse")!;
    expect(manse.table!.rows.find(r => r[0] === "천간")!.at(-1)).toBe("");
    expect(manse.reasons).toEqual([SHEET_REASONS.hour]);
    expect(v.blocks.find(b => b.key === "ziwei")).toMatchObject({ table: null, reasons: [SHEET_REASONS.ziwei] });
  }, 120_000);
  it("친구 답 0(P1f0): 측정 표의 남 칸 비움 + 까닭 · MBTI 없음(P1nm): 내 답으로 계산한 MBTI 표가 있어 까닭 없음", () => {
    expect(view("comprehensive:P1f0").people[0].blocks.find(b => b.key === "measure")!.reasons).toEqual([SHEET_REASONS.friends]);
    expect(reasons("comprehensive:P1nm")).toEqual([[]]);
    expect(view("comprehensive:P1nm").people[0].blocks.find(b => b.key === "mbti")!.title).toContain("내 답으로 계산한 유형");
  }, 120_000);
  it("친구는 있고 면마다 답이 모자람(「답 부족」): 칸이 까닭을 말하므로 「친구 답이 아직 없어」를 달지 않는다", () => {
    const head = ["### 측정 20면 (내가 본 나 / 남이 본 나)", "", "| 면 | 0% 쪽 | 100% 쪽 | 나 | 남 |", "| --- | --- | --- | --- | --- |"];
    const few = readSheet(["## 1. 결과지 (코드 표)", ...head, "| 사교 | 혼자서 충전 | 사람 속에서 충전 | 74% | 답 부족 |", "| 얻기 | 지금으로 충분 | 더 나아질 기회를 좇음 | 93% | (나만) |"]).people[0];
    expect(few.blocks.find(b => b.key === "measure")!.reasons).toEqual([]);
    const none = readSheet(["## 1. 결과지 (코드 표)", ...head, "| 사교 | 혼자서 충전 | 사람 속에서 충전 | 74% | — |", "| 얻기 | 지금으로 충분 | 더 나아질 기회를 좇음 | 93% | (나만) |"]).people[0];
    expect(none.blocks.find(b => b.key === "measure")!.reasons).toEqual([SHEET_REASONS.friends]);
  });
  it("MBTI도 측정도 없는 사람: MBTI 자리 + 「입력하지 않아」 까닭", () => {
    const v = readSheet(["## 1. 결과지 (코드 표)", "", "| | |", "| --- | --- |", "| MBTI | 입력 없음 |"]).people[0];
    expect(v.blocks.find(b => b.key === "mbti")!.reasons).toEqual([SHEET_REASONS.mbtiNone]);
  });
});

describe("궁합 결과지 「나」 · 「상대」(덕짱 12-07: 발행 때 상대 표도 저장)", () => {
  it("pairSheet = 받는 사람 표 + 「## 2. 상대 결과지」 + 상대 표(같은 resultSheet) · 작가 입력 해시는 그대로", () => {
    const b = buildProductBook(parseProductSpec("compat-love:P1:P2:A", probeFind), ASOF, KV, DIMS, probeFind);
    const mine = resultSheet(b.m).markdown, theirs = resultSheet(b.m.partner!, b.m.asOf).markdown;
    expect(b.sheet).toEqual([...mine, PARTNER_SHEET_HEAD, ...theirs.slice(1)]);
    expect(pairSheet({ ...b.m, partner: undefined } as typeof b.m)).toEqual(mine);
    expect(b.input.user).not.toContain(PARTNER_SHEET_HEAD);
    const v = readSheet(b.sheet, true);
    expect(v.people.map(p => p.role)).toEqual(["나", "상대"]);
    expect(v.people.map(p => p.blocks.map(x => x.key))).toEqual([["summary", "manse", "ziwei", "measure", "mbti"], ["summary", "manse", "ziwei", "measure", "mbti"]]);
  }, 120_000);
  it("상대 측정 없음(P2nm · K1nm): 상대 측정 자리 + 「상대는 측정하지 않아」 까닭 · 「남이 본 나」 줄은 그리지 않음", () => {
    for (const spec of ["compat-love:P1:P2nm:A", "compat-parentChild:K1nm:P1:B"]) {
      const b = buildProductBook(parseProductSpec(spec, probeFind), ASOF, KV, DIMS, probeFind), they = readSheet(b.sheet, true).people[1];
      expect(they.role, spec).toBe("상대");
      expect(they.blocks.find(x => x.key === "measure"), spec).toMatchObject({ table: null, reasons: [SHEET_REASONS.measurePartner] });
      expect(they.blocks.find(x => x.key === "summary")!.table!.rows.map(r => r[0]).join(" "), spec).not.toContain("남이 본 나");
      // P-4d(P-4e 답 1장 1): 측정 자리 한 줄이 측정 표들을 함께 말한다 — 상대 MBTI(입력)는 있으니 빈 「MBTI」 머리는 없다. 저장된 줄에도 「남이 본 나」가 없다(sheet.ts).
      expect(they.blocks.some(x => x.key === "mbti"), spec).toBe(false);
      expect(they.blocks.flatMap(x => x.reasons), spec).toEqual([SHEET_REASONS.measurePartner]);
      expect(b.sheet.slice(b.sheet.indexOf("## 2. 상대 결과지 (코드 표)")).some(l => l.startsWith("| 남이 본 나 |")), spec).toBe(false);
    }
  }, 120_000);
});

describe("열람 쪽 차례(projectPaidV1Book): 표지 → 결과지 표 → 장 → 뒷장", () => {
  const PEOPLE = ["P1", "P1t0", "P1nm", "P1f0"];
  const SPECS = [
    ...["comprehensive", "career", "love", "major"].flatMap(k => PEOPLE.map(p => `${k}:${p}`)),
    ...PEOPLE.map(p => `annual:${p}:2027`),
    ...PEOPLE.map(p => `compat-love:${p}:P2:A`), "compat-love:P1:P2nm:A",
    ...INTRO_RELATIONS.filter(r => r !== "love").map(r => `compat-${r}:P1:P2:A`),
  ];
  it(`${SPECS.length}권: 쪽 종류 · 장 차례 · 시선 띠 · 1장 결론 줄 · 판 표시 · 뒷장 AI 줄 · 차례 칸`, () => {
    const seen: Record<string, number> = {};
    for (const spec of SPECS) {
      const { b, draft } = draftOf(spec), d = projectPaidV1Book(draft, { generatedAt: GENERATED })!;
      seen[b.product] = (seen[b.product] ?? 0) + 1;
      expect(d.pages.map(p => p.kind), spec).toEqual(["cover", "paidSheet", ...b.plan.map(() => "narrative"), "back"]);
      const narr = d.pages.filter(p => p.kind === "narrative");
      expect(narr.map(p => p.id), spec).toEqual(b.plan.map(c => `chapter-${c.n}`));
      expect(narr.map(p => p.band ?? null), spec).toEqual(b.plan.map(c => (LENS_CHAPTERS.has(c.id) ? INTRO_LENS_KO[c.id] : null)));
      expect(narr[0].lead, spec).toBe("가짜 원고의 한 줄 결론이에요.");
      expect(narr[0].paragraphs.some(p => p.text === narr[0].lead), spec).toBe(false); // 결론 줄은 본문에서 한 번만
      expect(narr.slice(1).every(p => p.lead === undefined), spec).toBe(true);
      const cover = d.pages[0], sheet = d.pages[1], back = d.pages.at(-1)!;
      expect(cover.kind === "cover" && cover.headline, spec).toBe(narr[0].lead);
      expect(sheet.kind === "paidSheet" && [sheet.pair, sheet.lines.length === b.sheet.length], spec).toEqual([b.product === "saju_mbti_compatibility", true]);
      expect(back.kind === "back" && back.aiNotice, spec).toBe(paidAiLine(b.product, true));
      expect(d.edition, spec).toBe("제7판 · 2026년 12월 4일 발행");
      expect(d.contents!.map(c => c.targetId), spec).toEqual(["paid-sheet", ...b.plan.map(c => `chapter-${c.n}`)]);
      expect(JSON.stringify(d), spec).not.toMatch(/\[[cj]:|\[결론\]/);
    }
    expect(seen).toEqual({ saju_mbti_full: 4, career_money_study: 4, love_marriage_child: 4, major_fortune: 4, annual_fortune: 4, saju_mbti_compatibility: 11 });
  }, 600_000);
  it("시선 띠 이름 = 소개 「읽는 시선」 · 띠 장 = 계획의 엔진별 장(LENS_CHAPTERS)", () => {
    expect(Object.keys(PAID_LENS_BANDS).sort()).toEqual([...LENS_CHAPTERS].sort());
    for (const [id, name] of Object.entries(PAID_LENS_BANDS)) expect(name).toBe(INTRO_LENS_KO[id]);
    expect(paidEditionLabel("2026-12-04T15:30:00.000Z")).toBe(`${PAID_EDITION} · 2026년 12월 5일 발행`); // 서울 날짜
  });
  it("표지 · 쪽 막대 제목 = 진열대 제목(세운은 그 해) · 이름은 호칭 · 「###」 → 소제목", () => {
    const annual = projectPaidV1Book(draftOf("annual:P1:2027").draft, { generatedAt: GENERATED })!;
    expect(annual.title).toContain("2027");
    const full = draftOf("comprehensive:P1"), d = projectPaidV1Book(full.draft, { generatedAt: GENERATED })!;
    expect(d.names).toBe(full.draft.callName);
    const ch2 = d.pages.find(p => p.kind === "narrative" && p.id === "chapter-2");
    expect(ch2?.kind === "narrative" && ch2.paragraphs[0].heading).toBe("가짜 소제목");
    expect(projectPaidV1Book({ ...full.draft, chapters: [] }, { generatedAt: GENERATED })).toBeNull();
    expect(projectPaidV1Book({ ...full.draft, sheet: [] }, { generatedAt: GENERATED })!.pages.map(p => p.kind)).not.toContain("paidSheet");
  }, 120_000);
});
