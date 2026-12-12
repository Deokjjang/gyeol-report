// MAT-3 시험: 책 안 규칙(SELECT §4) · 두 책 사이 같은 문장(§6) · 운명 카드 이름 예외(§8) · 「이 책 읽는 법」 상품별(§8 — 설명한 것 ⊆ 화면에 나온 것) · 9장 성향(LAY-1: 고리 → 비교표)
//  · 시안 두 권(로컬 .cache — 없으면 건너뜀): MAT-3.1부터 칸 v2(7장 나의 한 줄) 시안 두 권을 본다 — annualCheck 0(칸 검사 · 사실 대조 · 4층 · 책 안 규칙 · 고객 글 분리),
//    분량 4,000~6,000, 리듬, 두 책 같은 문장 0. MAT-3 칸 v1 시안은 7장 꼴이 달라 화면 · 검사에서 내렸다(MAT-3.1 「내가 정한 것」).
import { existsSync, readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AnnualV2 } from "../../../../src/components/paid/v2/AnnualV2";
import { BookV2 } from "../../../../src/components/paid/v2/BookV2";
import { buildAnnualView, type AnnualBookLike } from "../../../../src/lib/paid/v2/annualView";
import { buildBookV2View, type StoredBookLike } from "../../../../src/lib/paid/v2/view";
import { checkProphecy, checkRhythm, type AnnualSlots, type BlockKind } from "../../../../src/lib/paid/v2/annualSlots";
import type { BookSlots } from "../../../../src/lib/paid/v2/slots";
import { checkBookRules, crossBook, FIXED_TEXT, principleExempt } from "../../../../src/lib/paid/v2/bookRules";
import { isPrincipleSlot } from "../../../../src/lib/paid/v2/interpRules";
import { checkProphecyExceptTarot, maskTarotNames } from "../../../../src/lib/paid/v2/claimsCheck";
import { READING_GUIDES } from "../../../../src/lib/paid/v2/guide";
import { ANNUAL_CHAPTERS } from "../../../../src/lib/paid/v2/sections";
import { isTarotDraw, type TarotDraw } from "../../../../src/lib/paid/v2/tarot";
import { MAT31_BOOKS, readMyeongri, readZiwei } from "../../../../tools/paid/v2-brief";
import { mat31Book, MAT31_MAX_CHARS } from "../../../../tools/paid/v2-mat31-check";
import { parseAnnualInput } from "../../../../src/lib/paid/v2/annualInput";

const T = (path: string, text: string) => ({ path, text });

describe("책 안 규칙(SELECT §4)", () => {
  it("같은 첫 두 어절은 책 안에서 2번까지", () => {
    const two = [T("a", "올해는 돈이 돌아요."), T("b", "올해는 돈이 모여요.")];
    expect(checkBookRules(two)).toEqual([]);
    const three = [...two, T("c", "올해는 돈이 남아요.")];
    expect(checkBookRules(three).map(p => [p.rule, p.path])).toEqual([["첫 두 어절", "c"]]);
    // 따옴표 · 굵게 표시는 어절에 넣지 않는다.
    expect(checkBookRules([...two, T("c", "**「올해는 돈이」** 커요.")]).map(p => p.rule)).toEqual(["첫 두 어절"]);
  });
  it("같은 끝 어절이 세 문장 연달아 나오면 걸린다(칸을 넘어서도)", () => {
    expect(checkBookRules([T("a", "가는 와요. 나는 와요."), T("b", "다는 와요.")]).map(p => [p.rule, p.path])).toEqual([["끝 어절 셋", "b"]]);
    expect(checkBookRules([T("a", "가는 와요. 나는 와요. 다는 커요. 라는 와요.")])).toEqual([]);
  });
  it("고정 글(표지 제목 · 이름 · 안내 · 뒷장)은 보지 않는다 — 고객의 한 줄은 칸에 없다(MAT-3.1), 7장 생성 글(line.*)은 본다", () => {
    for (const p of ["cover.title", "cover.name", "cover.cue", "back.end", "back.title"]) expect(FIXED_TEXT.test(p), p).toBe(true);
    for (const p of ["cover.line", "line.lead", "line.body", "line.tip", "fate.lead"]) expect(FIXED_TEXT.test(p), p).toBe(false);
    expect(checkBookRules([T("cover.cue", "내려서 읽기 와요."), T("back.end", "내려서 읽기 와요."), T("back.title", "내려서 읽기 와요.")])).toEqual([]);
  });
  it("두 책 사이: 같은 문장은 문제, 비슷한 문장(0.6 이상)은 목록만, 고정 글은 빼고 본다", () => {
    const a = [T("cover.cue", "내려서 읽기"), T("x", "2월은 사람·관계 칸이 뚜렷해요. 하나는 아주 다른 문장이에요.")];
    const b = [T("cover.cue", "내려서 읽기"), T("y", "2월은 사람·관계 칸이 뚜렷해요. 3월은 사람·관계 칸이 뚜렷해요.")];
    const r = crossBook(a, b);
    expect(r.same.map(x => [x.path, x.sentence])).toEqual([["y", "2월은 사람·관계 칸이 뚜렷해요."]]);
    expect(r.similar.map(x => [x.pathA, x.pathB])).toEqual([["x", "y"]]);
    expect(r.similar[0].score).toBeGreaterThanOrEqual(0.6);
  });
});

describe("운명 카드 이름은 불안 · 예언 검사에서 뺀다(SELECT §8)", () => {
  it("카드 이름(로마 숫자 + 이름 · 「이름 카드」 · 영어)은 어디서나 가린다", () => {
    expect(checkProphecy([T("fate.lead", "올해의 카드는 XIII 죽음, 정방향이에요.")], "유나").length).toBeGreaterThan(0);
    expect(checkProphecyExceptTarot([T("fate.lead", "올해의 카드는 XIII 죽음, 정방향이에요.")], "유나")).toEqual([]);
    expect(checkProphecyExceptTarot([T("back.card", "죽음 카드 · DEATH")], "유나")).toEqual([]);
    expect(maskTarotNames("x", "XVIII 달 · THE MOON")).toBe("□카드 · □카드");
  });
  it("맨 한국어 이름은 운명 카드 칸(fate.*)에서만 가린다 — 다른 칸의 「죽음」은 그대로 걸린다", () => {
    expect(checkProphecyExceptTarot([T("fate.body", "죽음은 끝이 아니라 정리를 뜻하는 카드예요.")], "유나")).toEqual([]);
    expect(checkProphecyExceptTarot([T("flow.paras.0", "죽음은 끝이 아니라 정리예요.")], "유나").length).toBeGreaterThan(0);
    // 낱말 안의 같은 글자(「달력」 · 「별일」)는 가리지 않는다. 맨 「한 달」은 가려지지만 그 자리의 다른 예언 꼴은 그대로 걸린다.
    expect(maskTarotNames("fate.body", "달력에 별일 없이 적어요.")).toBe("달력에 별일 없이 적어요.");
    expect(checkProphecyExceptTarot([T("fate.body", "한 달 뒤 사고가 나요.")], "유나").length).toBeGreaterThan(0);
  });
  it("나머지 예언 금지(날짜 · 보장 · 지시)는 그대로 본다", () => {
    for (const bad of ["반드시 돈이 들어와요.", "이 주식 사세요.", "10월에 귀인을 만나게 돼요."]) expect(checkProphecyExceptTarot([T("fate.body", bad)], "유나").length, bad).toBeGreaterThan(0);
  });
});

/** 「이 책 읽는 법」 항목이 그 책 화면(읽는 법 장 밖)에서 어디에 나오는지. 항목을 더하면 여기에도 자리를 적어야 시험이 지나간다. */
const SHOWN: Readonly<Record<string, RegExp>> = {
  "명리(사주)": /data-gl="s4-pillar"|data-pillar="/, // 신년운(MAT-3.2)은 3D 없이 2D 기둥(data-pillar)
  "자미두수": /자미두수로 본 나/,
  "올해 네 별": /data-ziwei-star="/, // INT-3(INT-2 결정 ⑧): 신년운 읽는 법의 자미 한 줄 → 3장 네 별
  "올해 운 · 이달 운": /data-month="[^"]+"[\s\S]*?부터/,
  "20가지 성향": /data-gl="s3-ring"|data-ring="|data-trait="[^"]+"[\s\S]*?\d+%/, // 종합은 3D 고리 · 신년운(LAY-1)은 9장 성향 글의 % 값
  "23가지 성향": /data-trait="[^"]+"[\s\S]*?\d+%/, // R-2.1: 신년운은 23가지(새 성향 셋 포함 — 종합은 20가지 그대로)
  "영역 세기": /data-area="/,
  strength: /aria-label="세기 (은은|보통|뚜렷)"/,
  heat: /aria-label="달마다 영역별 신호 세기"/,
  confidence: /확신도 /,
};
/** 종합 = 용어 · 그림 항목, 신년운(LAY-1) = 접기 줄마다 그 줄이 설명하는 화면 것(key). */
type Guide = { readonly terms: readonly { readonly term: string }[]; readonly figures: readonly { readonly kind: string }[] } | { readonly lines: readonly { readonly key: string }[] };
const explained = (g: Guide) => ("lines" in g ? g.lines.map(l => l.key) : [...g.terms.map(t => t.term), ...g.figures.map(f => f.kind)]);
const notShown = (g: Guide, html: string) => explained(g).filter(k => !SHOWN[k] || !SHOWN[k].test(html));

describe("「이 책 읽는 법」 상품별(SELECT §8)", () => {
  it("신년운은 확신도 · 종합의 「자미두수로 본 나」를 설명하지 않는다(신년운 화면에 없다) — 자미는 3장 「올해 네 별」 줄로만(INT-3)", () => {
    expect(explained(READING_GUIDES.annual)).toContain("올해 네 별");
    expect(explained(READING_GUIDES.annual)).not.toContain("confidence");
    expect(explained(READING_GUIDES.annual)).not.toContain("자미두수");
    for (const k of [...explained(READING_GUIDES.annual), ...explained(READING_GUIDES.comprehensive)]) expect(SHOWN[k], k).toBeDefined();
  });
});

const P37C = ".cache/paid/reader/p37c.json", P37C_SLOTS = ".cache/paid/v2/p37c-slots.json";
describe.skipIf(!existsSync(P37C) || !existsSync(P37C_SLOTS))("종합 한 권 — 설명할 것 ⊆ 화면에 나온 것(로컬 .cache)", () => {
  it("명리 · 자미두수 · 성향 · 확신도가 종합 화면에 있다", () => {
    const v = buildBookV2View(JSON.parse(readFileSync(P37C, "utf8")) as StoredBookLike, JSON.parse(readFileSync(P37C_SLOTS, "utf8")) as BookSlots);
    expect(notShown(READING_GUIDES.comprehensive, renderToStaticMarkup(createElement(BookV2, { v })))).toEqual([]);
  });
});

const have = (p: "P1" | "P2") => [MAT31_BOOKS[p].book, MAT31_BOOKS[p].slots, MAT31_BOOKS[p].tarot, MAT31_BOOKS[p].input, MAT31_BOOKS[p].ziwei, MAT31_BOOKS[p].myeongri].every(f => existsSync(f));
for (const p of ["P1", "P2"] as const) {
  describe.skipIf(!have(p))(`시안 ${p} 2027(MAT-3.1 칸 v2, 로컬 .cache)`, () => {
    const f = MAT31_BOOKS[p];
    const book = have(p) ? (JSON.parse(readFileSync(f.book, "utf8")) as AnnualBookLike) : null;
    const slots = have(p) ? (JSON.parse(readFileSync(f.slots, "utf8")) as AnnualSlots) : null;
    const drawn = have(p) ? (JSON.parse(readFileSync(f.tarot, "utf8")) as TarotDraw) : null;
    const input = have(p) ? parseAnnualInput(JSON.parse(readFileSync(f.input, "utf8"))) : null;
    const v = book && slots && drawn && isTarotDraw(drawn) && input?.ok ? buildAnnualView(book, slots, drawn, input.input.line, readZiwei(f.ziwei), readMyeongri(f.myeongri)) : null;
    const html = v ? renderToStaticMarkup(createElement(AnnualV2, { v })) : "";
    const chapterHtml = (n: number) => { const a = html.indexOf(`id="ch${n}"`); if (a < 0) return ""; const b = html.indexOf(`id="ch`, a + 1); return html.slice(a, b < 0 ? undefined : b); };
    const x = have(p) ? mat31Book(p) : null;

    it("칸 검사(길이 · 시안 설명 말 · 예언 금지(카드 이름 뺌) · 달 카드 되풀이) 0 · 사실 대조 0 · 4층 0 · 책 안 규칙 0 · 고객 글 분리 0 · 브리프 검사 0", () => {
      expect(x!.problems).toEqual([]);
      expect(x!.brief).toEqual([]);
    });
    it(`분량 4,000~${MAT31_MAX_CHARS}자(고정 글 · 굵게 표시 빼고 — INT-2: 상한은 3장 빼고, 3장은 따로) · 해요체`, () => {
      expect(x!.chars).toBeGreaterThan(4000);
      expect(x!.charsV21).toBeLessThanOrEqual(MAT31_MAX_CHARS);
      expect(x!.zwChars).toBeGreaterThan(0);
      expect(x!.chainChars).toBeGreaterThan(0); // INT-3: 2장 해석 사슬도 상한 밖에 따로(INT-2 3장과 같은 까닭 — 상한 6,000은 그대로)
      expect(x!.charsV21 + x!.zwChars + x!.chainChars + x!.crossChars + x!.howChars).toBe(x!.chars); // INT-4: 결합 칸도 · INT-5: 10장 쓰는 법 · 12장 결합 쌍 칸도 상한 밖에 따로(상한 6,000은 그대로)
      expect(x!.texts.filter(t => !isPrincipleSlot(t.path) && /니다[.\s]?$/.test(t.text.trim()))).toEqual([]);
      for (const t of x!.texts.filter(t => isPrincipleSlot(t.path))) expect(t.text.trim(), t.path).toMatch(/니다\.?$/); // 원리 한 줄 칸만 니다체
    });
    it("리듬: 보이는 모든 장에서 그림 연속 0 · 해설 3문단 연속 0 · 그림 뒤 글 · 소제목 뒤 글", () => {
      const chapters = ANNUAL_CHAPTERS.filter(c => c.drawn).map(({ n }) => ({ n, blocks: [...chapterHtml(n).matchAll(/data-block="(\w+)"/g)].map(m => m[1] as BlockKind) }));
      expect(chapters.every(c => c.blocks.length > 0)).toBe(true);
      expect(checkRhythm(chapters)).toEqual([]);
    });
    it("9장(LAY-1): 링 게이지 · 작은 고리 없음, 친구 답이 하나라도 있으면 「성향 · 나 · 친구들」 비교표 하나, 성향마다 결론 줄 → 해설", () => {
      expect(html).not.toMatch(/data-ring=|data-mini-ring=|data-gl="s3-ring"/);
      const ch = chapterHtml(9), friends = v!.traits.some(t => t.friend !== null);
      expect(ch.match(/data-trait-table=""/g)?.length ?? 0).toBe(friends ? 1 : 0);
      expect([...ch.matchAll(/data-trait="(\w+)"/g)].map(m => m[1])).toEqual(v!.traits.map(t => t.facet));
      for (const t of v!.traits) expect(ch, t.facet).toMatch(new RegExp(`data-trait="${t.facet}"><p[^>]*data-block="lead"[^>]*>[\\s\\S]*?</p><p[^>]*data-block="text"`));
    });
    it("「이 책 읽는 법」(1장 위 접기): 설명한 것 ⊆ 화면(접기 밖)에 나온 것 · 확신도 범례 없음", () => {
      const guide = /<details[^>]*data-guide=""[\s\S]*?<\/details>/.exec(html)?.[0] ?? "";
      expect(guide).toContain(READING_GUIDES.annual.lines[0].text);
      const outside = html.replace(guide, "");
      expect(notShown(READING_GUIDES.annual, outside)).toEqual([]);
      expect(html).not.toMatch(/확신도|●●●● 높음/);
    });
    it("운명 카드는 저장된 뽑기 그대로 · 칸 글의 카드 이름 · 방향과 같다", () => {
      expect(slots!.fate.lead).toContain(`${v!.tarot.card.roman} ${v!.tarot.card.ko}`);
      expect(slots!.fate.lead).toContain(v!.tarot.reversed ? "역방향" : "정방향");
    });
  });
}

describe.skipIf(!have("P1") || !have("P2"))("두 책 사이(SELECT §6, 로컬 .cache)", () => {
  it("같은 문장 0(고정 글 빼고 — INT-3: 사전 원리 한 줄은 같은 절에 「당신에게는」이 있을 때만 뺀다)", () => {
    const a = mat31Book("P1"), b = mat31Book("P2"), ex = { a: principleExempt(a.slots, a.view.callName), b: principleExempt(b.slots, b.view.callName) };
    expect(crossBook(a.texts, b.texts, ex).same).toEqual([]);
    // 뺀 것은 원리 한 줄 칸(…why.text)뿐 — 예외 없이 대면 남는 같은 문장은 모두 두 책 다 예외인 원리 한 줄이다.
    for (const s of crossBook(a.texts, b.texts).same) { expect(isPrincipleSlot(s.path), s.path).toBe(true); expect(ex.b.has(s.path), s.path).toBe(true); }
  });
});
