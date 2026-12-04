/**
 * P-4a(P4-design 2절): 상품 소개의 「대표 목차」 — paid 명세(계획)에서 장 제목을 가져온다. 호출 0.
 * 표준 인물 한 사람의 계획(buildProductBook, 운영 기본 지침)을 그대로 쓰고, 사람마다 다른 말만 일반 꼴로 바꾼다:
 * - 달 · 해 장(month-* · year-*)이 이어지면 한 줄(「1월 ~ {next}년 1월 · 달마다 한 장(13장)」 · 「해마다 한 장(지금 대운 · 다음 대운의 해)」).
 * - 같은 꼬리(「: 강점 쓰는 법 · …」)를 가진 장이 이어지면 앞말만 모아 한 줄(「일 · 돈 · …: 강점 쓰는 법 · …」).
 * - 대운 장 제목의 간지(「지금 대운 기미」)는 뺀다. 세운 연도는 {year} · {next}로 둔다(소개 화면이 판매 연도로 채운다).
 * 결과는 src/data/paid/intro-toc.json(화면 묶음에 계획 코드를 넣지 않으려고 — v5 BOOK_CHAPTER_TITLES와 같은 방식). tests/unit/paid/p4a.test.ts가 이 함수 결과와 같은지 본다.
 * 다시 만들기: NODE_PATH=tools/llm/shim pnpm exec tsx --import ./tools/paid/server-only-stub.mjs tools/paid/intro-toc.ts
 */
import { writerKnowledge } from "@/lib/writer/publish";
import type { ChapterPlan } from "../edit";
import { buildProductBook, parseProductSpec } from "./books";

export const INTRO_TOC_VERSION = "paid-intro-toc-v1";
/** 대표 인물(products/books.ts 명세 꼴). 세운은 판매 연도를 끼운다. */
export const INTRO_FROM: Readonly<Record<string, string>> = {
  saju_mbti_full: "comprehensive:P1", career_money_study: "career:P1", love_marriage_child: "love:P1",
  saju_mbti_compatibility: "compat-love:P1:P2:A", annual_fortune: "annual:P2:{year}", major_fortune: "major:P4",
};
export const INTRO_LENSES = ["measure", "myeongri", "ziwei", "mbti"] as const;
export type IntroLens = (typeof INTRO_LENSES)[number];
export type IntroToc = { readonly version: string; readonly year: number; readonly products: Readonly<Record<string, { readonly from: string; readonly lenses: readonly IntroLens[]; readonly toc: readonly string[] }>> };

const UNIT = /^(month|year)-/;
const lensOf = (l: string): IntroLens | null => (l === "measureSelf" || l === "measureOthers" ? "measure" : (INTRO_LENSES as readonly string[]).includes(l) ? (l as IntroLens) : null);
/** 계획 → 대표 목차 줄. year: 세운 연도(그 숫자를 {year} · {next}로). */
export function introTocOf(plan: readonly ChapterPlan[], year: number | null): string[] {
  const yearOut = (t: string) => (year ? t.replaceAll(`${year + 1}년`, "{next}년").replaceAll(`${year}년`, "{year}년") : t);
  const lines: { text: string; head?: string; tail?: string }[] = [];
  for (let i = 0; i < plan.length; i++) {
    const ch = plan[i];
    if (UNIT.test(ch.id)) {
      let j = i; while (j + 1 < plan.length && UNIT.test(plan[j + 1].id) && plan[j + 1].id.split("-")[0] === ch.id.split("-")[0]) j++;
      const month = ch.id.startsWith("month-"), n = j - i + 1, cut = (t: string) => t.replace(/ · [가-힣]{2}월$/, "");
      // 책의 첫 달 제목은 달만 쓴다(「1월」) — 소개 한 줄에서는 끝 달(「2028년 1월」)과 짝이 맞게 연도를 붙인다.
      const from = year && /^\d+월$/.test(cut(ch.title)) ? `${year}년 ${cut(ch.title)}` : cut(ch.title);
      lines.push({ text: month ? yearOut(`${from} ~ ${cut(plan[j].title)} · 달마다 한 장(${n}장)`) : "해마다 한 장(지금 대운 · 다음 대운의 해)" });
      i = j; continue;
    }
    const title = ch.id === "dayun-current" || ch.id === "dayun-next" ? ch.title.replace(/ [가-힣]{2}$/, "") : yearOut(ch.title);
    const at = title.indexOf(": ");
    lines.push(at > 0 ? { text: title, head: title.slice(0, at), tail: title.slice(at + 2) } : { text: title });
  }
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (!l.tail) { out.push(l.text); continue; }
    let j = i; while (j + 1 < lines.length && lines[j + 1].tail === l.tail) j++;
    out.push(j > i ? `${lines.slice(i, j + 1).map(x => x.head).join(" · ")}: ${l.tail}` : l.text);
    i = j;
  }
  return out;
}
/** 상품 6종 대표 목차(운영 기본 지침의 계획). asOf는 계획 기준일 — 장 제목은 기준일과 무관하지만 세운 · 대운 재료가 필요로 한다. */
export function paidIntroToc(year: number, asOf = `${year - 1}-12-04`): IntroToc {
  const { k, version } = writerKnowledge(), dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
  const products = Object.fromEntries(Object.entries(INTRO_FROM).map(([product, from]) => {
    const spec = from.replace("{year}", String(year)), b = buildProductBook(parseProductSpec(spec), asOf, version, dims);
    const byId = new Map(b.m.cards.map(c => [c.id, c.lens as string]));
    const used = new Set(b.plan.flatMap(ch => ch.parts.map(p => lensOf(byId.get(p.card) ?? ""))).filter((x): x is IntroLens => Boolean(x)));
    return [product, { from, lenses: INTRO_LENSES.filter(l => used.has(l)), toc: introTocOf(b.plan, product === "annual_fortune" ? year : null) }];
  }));
  return { version: INTRO_TOC_VERSION, year, products };
}
