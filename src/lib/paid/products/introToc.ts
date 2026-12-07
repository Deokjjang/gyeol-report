/**
 * P-4a(P4-design 2절): 상품 소개의 「대표 목차」 — paid 명세(계획)에서 장 제목을 가져온다. 호출 0.
 * 표준 인물 한 사람의 계획(buildProductBook, 운영 기본 지침)을 그대로 쓰고, 사람마다 다른 말만 일반 꼴로 바꾼다:
 * - 달 · 해 장(month-* · year-*)이 이어지면 한 줄(「1월 ~ {next}년 1월 · 달마다 한 장(13장)」 · 「해마다 한 장(지금 대운 · 다음 대운의 해)」).
 * - 같은 꼬리(「: 강점 쓰는 법 · …」)를 가진 장이 이어지면 앞말만 모아 한 줄(「일 · 돈 · …: 강점 쓰는 법 · …」).
 * - 대운 장 제목의 간지(「지금 대운 기미」)는 뺀다. 세운 연도는 {year} · {next}로 둔다(소개 화면이 판매 연도로 채운다).
 * P-4b(P-4a 답 2장 c · d): 상품마다 대표 목차가 바뀌는 까닭(varies)도 계획에서 뽑아 같이 적는다 — 소개 화면의 목차 안내 줄이 이것으로 문장을 만든다(intro.ts).
 * P-4e(P-4c 답 1장 2): 궁합은 관계 7개의 대표 목차(relations — 표준 짝 P1 × P2, 받는 사람 A)도 적는다. 주문서 「이 책의 차례」가 고른 관계의 목차를 보인다.
 * 결과는 src/data/paid/intro-toc.json(화면 묶음에 계획 코드를 넣지 않으려고 — v5 BOOK_CHAPTER_TITLES와 같은 방식). tests/unit/paid/p4a.test.ts가 이 함수 결과와 같은지 본다.
 * 다시 만들기: NODE_PATH=tools/llm/shim pnpm exec tsx --import ./tools/paid/server-only-stub.mjs tools/paid/intro-toc.ts
 */
import { writerKnowledge } from "@/lib/writer/publish";
import type { ChapterPlan } from "../edit";
import { findPerson, type PaidPerson } from "../people";
import { buildProductBook, parseProductSpec, type FindPerson } from "./books";

export const INTRO_TOC_VERSION = "paid-intro-toc-v3";
/** 대표 인물(products/books.ts 명세 꼴). 세운은 판매 연도를 끼운다. */
export const INTRO_FROM: Readonly<Record<string, string>> = {
  saju_mbti_full: "comprehensive:P1", career_money_study: "career:P1", love_marriage_child: "love:P1",
  saju_mbti_compatibility: "compat-love:P1:P2:A", annual_fortune: "annual:P2:{year}", major_fortune: "major:P4",
};
export const INTRO_LENSES = ["measure", "myeongri", "ziwei", "mbti"] as const;
export type IntroLens = (typeof INTRO_LENSES)[number];
/**
 * P-4b(P-4a 답 2장 c · d): 대표 목차가 사람마다 바뀌는 까닭 — 계획에서 뽑는다(표준 · 경우 인물을 한 가지씩만 바꿔 대표 목차 줄을 견준다).
 * time 태어난 시간(모름 — 자미 장) · friends 친구 답(0) · mbti MBTI 입력(없음) · place 태어난 곳(모름) · people 사람마다의 재료(P1 · P2 · P4) ·
 * relation 궁합 관계(7유형 — 장면) · partnerMeasure 궁합 상대의 측정(초대 허락 없음) · pair 궁합 두 사람(P1×P2 · P1×P4 · P2×P4).
 */
export const INTRO_FACTORS = ["time", "friends", "mbti", "place", "people", "relation", "partnerMeasure", "pair"] as const;
export type IntroFactor = (typeof INTRO_FACTORS)[number];
export type IntroToc = { readonly version: string; readonly year: number; readonly products: Readonly<Record<string, { readonly from: string; readonly lenses: readonly IntroLens[]; readonly toc: readonly string[]; readonly varies: readonly IntroFactor[]; readonly relations?: Readonly<Record<string, readonly string[]>> }>> };
/** 궁합 관계 7개(reportInputTypes COMPATIBILITY_RELATIONSHIP_TYPES · compat.ts COMPAT_TYPE_KO 차례). */
export const INTRO_RELATIONS = ["love", "marriage", "parentChild", "coworker", "managerReport", "businessPartner", "friendship"] as const;
/** 관계 하나의 대표 목차(compat-{관계}:P1:P2:A의 계획). */
export function introRelationToc(relation: string, asOf: string): string[] {
  const { k, version } = writerKnowledge(), dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
  return introTocOf(buildProductBook(parseProductSpec(`compat-${relation}:P1:P2:A`), asOf, version, dims).plan, null);
}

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
/** 바꿔 볼 명세(앞 = 기준, 뒤 = 한 가지만 바꾼 것). 「t0」은 그 사람의 시간만 모름으로 바꾼 사람(probeFind). 사람 책은 {k}:사람, 세운은 {k}:사람:{year}. */
const PERSON_PROBES: Readonly<Record<Exclude<IntroFactor, "relation" | "partnerMeasure" | "pair">, readonly (readonly [string, string])[]>> = {
  time: [["P1", "P1t0"], ["P2", "P2t0"], ["P4", "P4t0"]], friends: [["P1", "P1f0"], ["P1", "P1few"]], mbti: [["P1", "P1nm"]], place: [["P1", "P1u"]], people: [["P1", "P2"], ["P1", "P4"]],
};
const COMPAT_PROBES: Readonly<Record<IntroFactor, readonly (readonly [string, string])[]>> = {
  time: [["love:P1:P2", "love:P1t0:P2"], ["love:P1:P2", "love:P1:P2t0"]], friends: [["love:P1:P2", "love:P1f0:P2"]], mbti: [["love:P1:P2", "love:P1nm:P2"]], place: [["love:P1:P2", "love:P1u:P2"]], people: [],
  relation: ["marriage", "parentChild", "coworker", "managerReport", "businessPartner", "friendship"].map(c => ["love:P1:P2", `${c}:P1:P2`] as const),
  partnerMeasure: [["love:P1:P2", "love:P1:P2nm"]], pair: [["love:P1:P2", "love:P1:P4"], ["love:P1:P2", "love:P2:P4"]],
};
/** 시간만 모름으로 바꾼 사람(id + 「t0」). 나머지는 표준 · 경우 인물 그대로. */
export const probeFind: FindPerson = id => { if (!id.endsWith("t0")) return findPerson(id); const p = findPerson(id.slice(0, -2)); return p ? ({ ...p, id, birth: { ...p.birth, time: null } } as PaidPerson) : undefined; };
/** 대표 목차가 바뀌는 까닭(INTRO_FACTORS 차례). 계획을 만들 수 없는 경우(대운을 정할 수 없는 시간 모름 — 입력 단계에서 막힘)는 견주지 않는다. */
export function introVaries(product: string, year: number, asOf: string): IntroFactor[] {
  const { k, version } = writerKnowledge(), dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
  const kind = Object.entries(INTRO_FROM).find(([p]) => p === product)?.[1].split(":")[0];
  if (!kind) return [];
  const spec = (x: string) => (kind.startsWith("compat-") ? `compat-${x}:A` : kind === "annual" ? `annual:${x}:${year}` : `${kind}:${x}`);
  const tocOf = (x: string): string | null => { try { return introTocOf(buildProductBook(parseProductSpec(spec(x), probeFind), asOf, version, dims, probeFind).plan, kind === "annual" ? year : null).join("\n"); } catch { return null; } };
  const probes: Readonly<Record<string, readonly (readonly [string, string])[]>> = kind.startsWith("compat-") ? COMPAT_PROBES : PERSON_PROBES;
  return INTRO_FACTORS.filter(f => (probes[f] ?? []).some(([a, b]) => { const x = tocOf(a), y = tocOf(b); return x !== null && y !== null && x !== y; }));
}
/** 상품 6종 대표 목차(운영 기본 지침의 계획). asOf는 계획 기준일 — 장 제목은 기준일과 무관하지만 세운 · 대운 재료가 필요로 한다. */
export function paidIntroToc(year: number, asOf = `${year - 1}-12-04`): IntroToc {
  const { k, version } = writerKnowledge(), dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
  const products = Object.fromEntries(Object.entries(INTRO_FROM).map(([product, from]) => {
    const spec = from.replace("{year}", String(year)), b = buildProductBook(parseProductSpec(spec), asOf, version, dims);
    const byId = new Map(b.m.cards.map(c => [c.id, c.lens as string]));
    const used = new Set(b.plan.flatMap(ch => ch.parts.map(p => lensOf(byId.get(p.card) ?? ""))).filter((x): x is IntroLens => Boolean(x)));
    const relations = product === "saju_mbti_compatibility" ? { relations: Object.fromEntries(INTRO_RELATIONS.map(r => [r, introRelationToc(r, asOf)])) } : {};
    return [product, { from, lenses: INTRO_LENSES.filter(l => used.has(l)), toc: introTocOf(b.plan, product === "annual_fortune" ? year : null), varies: introVaries(product, year, asOf), ...relations }];
  }));
  return { version: INTRO_TOC_VERSION, year, products };
}
