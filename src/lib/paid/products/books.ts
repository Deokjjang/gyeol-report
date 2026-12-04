/**
 * P5 상품 책 한 권의 재료(S5-B 답 2 — run.ts 상품 갈래 · 판독본이 같은 함수를 쓴다). 호출 0.
 * 명세 글: comprehensive:P4 · career:P1 · love:P2 · compat-love:P1:P2:A(받는 사람 A = 앞 사람) · annual:P2:2027 · major:P4.
 * 출력 한도: 종합 · 커리어 · 연애 · 궁합 80K, 세운 · 대운 64K(S5-C2 답 3-4 — c2 실측 출력 20K~25K, 권당 최악 약 $0.67. 그 전 127K는 C2 상한 맞춤).
 */
import type { CompatCategory } from "@/lib/compat/score";
import { assemblePerson, type PersonMaterial } from "../assemble";
import { planComprehensive, type ChapterPlan, type PlanOptions } from "../edit";
import { findPerson, type PaidPerson } from "../people";
import { buildWriterInput, PAID_DEFAULT_GUIDE, type PaidGuide, type WriterInput } from "../prompt";
import { resultSheet } from "../sheet";
import { compatBook, type CompatBook } from "./compat";
import { careerBook, loveBook } from "./person";
import { annualBook, majorBook } from "./timeline";

export type ProductKind = "comprehensive" | "career" | "love" | "compat" | "annual" | "major";
export type ProductSpec = { readonly kind: ProductKind; readonly person: string; readonly partner?: string; readonly receiver?: "A" | "B"; readonly category?: CompatCategory; readonly year?: number };
export type ProductBook = { readonly spec: ProductSpec; readonly slug: string; readonly product: string; readonly title: string; readonly m: PersonMaterial; readonly plan: readonly ChapterPlan[]; readonly input: WriterInput; readonly sheet: readonly string[]; readonly facts: readonly string[]; readonly maxTokens: number; /** 판독본 전용(작가 입력 아님) — 궁합 상담 주제 순위. */ readonly topicRank?: CompatBook["topicRank"] };

const PRODUCT_KEY: Readonly<Record<ProductKind, string>> = { comprehensive: "saju_mbti_full", career: "career_money_study", love: "love_marriage_child", compat: "saju_mbti_compatibility", annual: "annual_fortune", major: "major_fortune" };
export const MAX_TOKENS: Readonly<Record<ProductKind, number>> = { comprehensive: 80_000, career: 80_000, love: 80_000, compat: 80_000, annual: 64_000, major: 64_000 };

/** 「career:P1」 같은 명세 글 → 명세. */
/** find: 사람 찾기(기본 표준 + 경우 인물 — P-2 판독본은 도구 안 변형 인물도 넘긴다). */
export type FindPerson = (id: string) => PaidPerson | undefined;
export function parseProductSpec(s: string, find: FindPerson = findPerson): ProductSpec {
  const [k, ...rest] = s.split(":");
  const has = (id: string | undefined) => Boolean(id && find(id));
  if (k === "comprehensive" || k === "career" || k === "love" || k === "major") { if (!has(rest[0])) throw new Error(`사람 없음: ${s}`); return { kind: k, person: rest[0] }; }
  if (k === "annual") { const y = Number(rest[1]); if (!has(rest[0]) || !Number.isInteger(y)) throw new Error(`annual:P2:2027 꼴: ${s}`); return { kind: "annual", person: rest[0], year: y }; }
  if (k?.startsWith("compat-")) { const cat = k.slice(7) as CompatCategory, r = rest[2]; if (!has(rest[0]) || !has(rest[1]) || (r !== "A" && r !== "B")) throw new Error(`compat-love:P1:P2:A 꼴: ${s}`); return { kind: "compat", person: rest[0], partner: rest[1], receiver: r, category: cat }; }
  throw new Error(`상품 명세를 모름: ${s}`);
}
export const specSlug = (s: ProductSpec) => s.kind === "compat" ? `compat-${s.category}-${s.person}x${s.partner}-${s.receiver}` : s.kind === "annual" ? `annual-${s.person}-${s.year}` : `${s.kind}-${s.person}`;

/**
 * 지침 판마다 계획 규칙(edit.ts PlanOptions). v13 · v14 계획 · 입력 · 해시는 그대로.
 * - v15(7c 기록): 교차 장 단독 판정 중복 빼기 7c 규칙(P3-7b 답 2장).
 * - v16(운영 기본): P3-8 규칙(MBTI 렌즈 카드 빼고 시선 장 카드까지 비교) + 카드가 2장보다 적은 컨설팅 장에서만 G1 3곳(P3-8 답 1장 2), 그래도 적으면 카드 한도 3곳(P-4a 답 1장 2).
 */
export const planOptionsOf = (guide: PaidGuide): PlanOptions => (guide === "v15" ? { soloDedupe: "7c" } : guide === "v16" ? { soloDedupe: "lens", g1Relax: true, cardRelax: true } : {});
/** guide: 작가 지침 판(기본 PAID_DEFAULT_GUIDE — 운영 기본값). 지침 · 상품 덧붙임(세운 · 대운 UNIT_RULES)이 함께 바뀐다. 재료는 같고, 계획은 v15 · v16만 planOptionsOf대로 다르다. */
export function buildProductBook(spec: ProductSpec, asOf: string, kv: string, dims: ReadonlyMap<string, readonly string[]>, find: FindPerson = findPerson, guide: PaidGuide = PAID_DEFAULT_GUIDE): ProductBook {
  const P = (id: string) => find(id)!;
  const base = { spec, slug: specSlug(spec), product: PRODUCT_KEY[spec.kind], maxTokens: MAX_TOKENS[spec.kind] };
  const name = (id: string) => `${id} ${P(id).callName}`, po = planOptionsOf(guide);
  switch (spec.kind) {
    case "comprehensive": { const m = assemblePerson(P(spec.person), asOf, kv), plan = planComprehensive(m, dims, po); return { ...base, title: `종합 · ${name(spec.person)}`, m, plan, input: buildWriterInput(m, plan, { useDraft: false, guide }), sheet: resultSheet(m).markdown, facts: [] }; }
    case "career": { const b = careerBook(P(spec.person), asOf, kv, dims, po); return { ...base, title: `커리어 · 돈 · 공부 · ${name(spec.person)}`, m: b.m, plan: b.plan, input: buildWriterInput(b.m, b.plan, { useDraft: false, guide, addendum: b.addendum }), sheet: resultSheet(b.m).markdown, facts: [] }; }
    case "love": { const b = loveBook(P(spec.person), asOf, kv, dims, po); return { ...base, title: `연애 · 결혼 · 자녀 · ${name(spec.person)}`, m: b.m, plan: b.plan, input: buildWriterInput(b.m, b.plan, { useDraft: false, guide, addendum: b.addendum }), sheet: resultSheet(b.m).markdown, facts: [] }; }
    case "compat": { const b = compatBook(P(spec.person), P(spec.partner!), spec.receiver!, spec.category!, asOf, kv), me = spec.receiver === "A" ? spec.person : spec.partner!, other = spec.receiver === "A" ? spec.partner! : spec.person;
      return { ...base, title: `궁합(${spec.category}) · 받는 사람 ${name(me)} · 상대 ${name(other)}`, m: b.m, plan: b.plan, input: buildWriterInput(b.m, b.plan, { useDraft: false, guide, addendum: b.addendum, extra: b.extra }), sheet: resultSheet(b.m).markdown, facts: b.facts, topicRank: b.topicRank }; }
    case "annual": { const b = annualBook(P(spec.person), spec.year!, asOf, kv, guide); return { ...base, title: `세운 ${spec.year} · ${name(spec.person)}`, m: b.m, plan: b.plan, input: buildWriterInput(b.m, b.plan, { useDraft: false, guide, addendum: b.addendum }), sheet: resultSheet(b.m).markdown, facts: b.facts }; }
    case "major": { const b = majorBook(P(spec.person), asOf, kv, guide); return { ...base, title: `대운 · ${name(spec.person)}`, m: b.m, plan: b.plan, input: buildWriterInput(b.m, b.plan, { useDraft: false, guide, addendum: b.addendum }), sheet: resultSheet(b.m).markdown, facts: b.facts }; }
  }
}
/** C 단계 차례(S5-B 답 3-2): 커리어 P1 → 연애 P2 → 궁합 love(P1 받음) → 세운 P2 2027 → 대운 P4. */
export const C_STAGE: readonly string[] = ["career:P1", "love:P2", "compat-love:P1:P2:A", "annual:P2:2027", "major:P4"];
