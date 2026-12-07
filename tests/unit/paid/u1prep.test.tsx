/**
 * U1 준비(P-4d 답 1장 2~4 · 2장 a · b, 호출 0): 대운 시간 모름 줄 · 세운 「원국과 관계」 아이폰 꼴 · 완성 알림 자리 · 세운 해 줄 · 「오행 글자 + 숫자」.
 */
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { toastTop } from "@/components/book/BookDoneNotice";
import { PaidResultSheet } from "@/components/paid/PaidResultSheet";
import { buildProductBook, parseProductSpec } from "@/lib/paid/products/books";
import { probeFind } from "@/lib/paid/products/introToc";
import { keepCount, readFacts, readSheet, sheetCell } from "@/lib/paid/sheetView";
import { writerKnowledge } from "@/lib/writer/knowledge";

const ASOF = "2026-12-04";
const { k, version: KV } = writerKnowledge(), DIMS = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
const bookOf = (spec: string) => buildProductBook(parseProductSpec(spec, probeFind), ASOF, KV, DIMS, probeFind);
const cellsOf = (line: string) => line.trim().replace(/^\||\|$/g, "").split("|").map(c => c.trim());
const NB = " ";

describe("2장 a — 세운 「달마다」 표 맨 위 해 줄(사실 줄만)", () => {
  for (const spec of ["annual:P2:2027", "annual:P1:2027", "annual:P3:2027"]) {
    it(`${spec}: 해 줄 = 글머리 줄(yearCard.where)과 같은 셈 · 시작 = 2월(입춘) 줄의 절입 시각 · 굵게`, () => {
      const b = bookOf(spec), year = b.spec.year!, rows = b.facts.filter(l => l.startsWith("|")).slice(2).map(cellsOf);
      const yearCard = b.m.cards.find(c => c.key === `p5:year:${year}`)!, w = /^(\d{4})년 세운 (\S+) — 일간에게 천간 \S+ (\S+), 지지 \S+\(본기\)\S? (\S+)(?: · 원국 (.+))?$/.exec(yearCard.where)!;
      expect(w, yearCard.where).not.toBeNull();
      const [label, start, ganji, tg, btg, rel] = rows[0];
      expect(label).toBe(`**${year}년 · ${w[2]}년**`);
      expect([ganji, tg, btg, rel]).toEqual([w[2], w[3], w[4], w[5] ?? "—"]);
      const feb = rows.find(r => /^2월 · /.test(r[0]))!;
      expect(start).toBe(feb[1]);
      expect(rows.slice(1).map(r => r[0])[0]).toMatch(/^1월 · /); // 1월(입춘 전)은 해 줄 다음 — 시작 칸이 해 줄보다 앞선다
      expect(Date.parse(rows[1][1].replace(" ", "T"))).toBeLessThan(Date.parse(start.replace(" ", "T")));
      const [blk] = readFacts(b.facts, b.product);
      expect(blk.table!.strong).toEqual([0]);
      expect(blk.table!.rows[0][0]).toBe(sheetCell(`${year}년 · ${w[2]}년`));
    });
  }
  it("TimelineBook.table · 카드 · addendum(작가 입력)은 그대로 — 해 줄은 사실 줄에만", () => {
    const b = bookOf("annual:P2:2027");
    expect(b.facts.filter(l => l.startsWith("|")).length).toBe(2 + 1 + 13);
    expect(b.input.user).not.toContain("2027년 · 정미년");
    expect(b.input.system).not.toContain("2027년 · 정미년");
  });
});

describe("1장 2 — 대운 시간 모름: 14년 표 밑 한 줄(궁합 「기본 40점」과 같은 꼴)", () => {
  it("시간 모름이면 그 줄 하나, 시간을 알면 없음 · 글머리 줄은 그대로 안 그림", () => {
    const unknown = bookOf("major:P3"), known = bookOf("major:P1");
    const [u] = readFacts(unknown.facts, unknown.product), [kn] = readFacts(known.facts, known.product);
    expect(u.notes).toEqual(["태어난 시간을 몰라 대운이 바뀌는 달은 3~7월 사이로만 알 수 있어요."]);
    expect(kn.notes).toEqual([]);
    const html = renderToStaticMarkup(<PaidResultSheet lines={unknown.sheet} facts={unknown.facts} product={unknown.product} />);
    const facts = html.slice(html.indexOf("data-sheet-facts"));
    expect(facts).toContain("태어난 시간을 몰라 대운이 바뀌는 달은 3~7월 사이로만 알 수 있어요.");
    expect(facts).not.toContain("다음 대운 신묘는");
    // 만세력 블록의 같은 줄(sheet.ts — 전부터 있음)도 그대로다.
    expect(readSheet(unknown.sheet).people[0].blocks.find(x => x.key === "manse")!.items.some(i => /사이로만 알 수 있어요/.test(i.values[0]))).toBe(true);
  });
});

describe("1장 3 — 세운 「원국과 관계」: 767px 이하는 행 아래 전체 폭 한 줄, 데스크톱은 그대로", () => {
  it("표 꼴: below = 「원국과 관계」 칸 · 관계가 있는 행마다 아래 줄 하나(빈 칸이면 없음) · 다른 상품은 없음", () => {
    const b = bookOf("annual:P2:2027"), [blk] = readFacts(b.facts, b.product);
    expect(blk.table!.head[blk.table!.below!]).toBe("원국과 관계");
    const html = renderToStaticMarkup(<PaidResultSheet lines={[]} facts={b.facts} product={b.product} />);
    const withRel = blk.table!.rows.filter(r => r[blk.table!.below!]).length;
    expect(html.match(/<tr[^>]*data-below/g)?.length).toBe(withRel);
    expect(html.match(/<tr[^>]*data-has-below/g)?.length).toBe(withRel);
    expect(html.match(/<t[hd][^>]*data-wide/g)?.length).toBe(1 + blk.table!.rows.length);
    expect(html).toMatch(/<tr data-strong="" data-below=""><td colSpan="5">/i);
    for (const spec of ["major:P1", "compat-love:P1:P2:A"]) { const o = bookOf(spec); expect(readFacts(o.facts, o.product)[0].table!.below, spec).toBeUndefined(); }
  });
  it("CSS: 데스크톱은 아래 줄을 감추고, 767px 이하에서만 칸을 감추고 아래 줄을 보인다", () => {
    const css = readFileSync("src/components/paid/paidReader.module.css", "utf8"), at = css.indexOf("@media (max-width: 767px) {\n");
    expect(css.slice(0, at)).toMatch(/\.table\.table tr\[data-below\] \{ display: none; \}/);
    const mobile = css.slice(at, css.indexOf("\n}", at));
    expect(mobile).toContain(".table.table [data-wide] { display: none; }");
    expect(mobile).toContain(".table.table tr[data-below] { display: table-row; }");
  });
});

describe("2장 b — 결과지 칸의 「오행 글자 + 숫자」는 한 덩어리", () => {
  it("「수 0」 · 「목 2」는 줄이 안 바뀌는 칸, 한글 낱말 뒤 숫자(「지금 2」 · 「점수 8」)는 그대로", () => {
    expect(keepCount("오행 목 2 · 화 3 · 토 2 · 금 0 · 수 1")).toBe(`오행 목${NB}2 · 화${NB}3 · 토${NB}2 · 금${NB}0 · 수${NB}1`);
    expect(keepCount("지금 2명 · 점수 8")).toBe("지금 2명 · 점수 8");
    expect(sheetCell("목 2 · 수 0")).toBe(`목${NB}2${NB}· 수${NB}0`);
    const sum = readSheet(bookOf("comprehensive:P1").sheet).people[0].blocks.find(x => x.key === "summary")!.table!.rows.find(r => r[0] === "명리")!;
    expect(sum[1]).toMatch(new RegExp(`수${NB}\\d`));
  });
});

describe("1장 4 — 완성 알림 자리는 머리 띠 바로 아래", () => {
  it("머리 띠 아래 8px · 머리 띠가 없거나 지나갔으면 CSS 기본 자리", () => {
    expect(toastTop(57.3)).toBe(65);
    expect(toastTop(64)).toBe(72);
    expect([toastTop(0), toastTop(-20), toastTop(null), toastTop(undefined)]).toEqual([null, null, null, null]);
    expect(readFileSync("src/components/book/BookDoneNotice.tsx", "utf8")).toContain('document.querySelector("main > header")');
  });
});
