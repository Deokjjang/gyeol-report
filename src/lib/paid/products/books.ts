/**
 * P5 상품 책 한 권의 재료(S5-B 답 2 — run.ts 상품 갈래 · 판독본이 같은 함수를 쓴다). 호출 0.
 * 명세 글: comprehensive:P4 · career:P1 · love:P2 · compat-love:P1:P2:A(받는 사람 A = 앞 사람) · annual:P2:2027 · major:P4.
 * 출력 한도: 종합 · 커리어 · 연애 · 궁합 80K, 세운 · 대운 127K(S4-r4 답 3장 C는 128K — C2 단계 상한 $3.48 안에 들게 1K 낮춤, 덕짱 AskUserQuestion 답 2026-12-02. 실측해서 다음 한도를 정한다).
 */
import type { CompatCategory } from "@/lib/compat/score";
import { assemblePerson, type PersonMaterial } from "../assemble";
import { planComprehensive, type ChapterPlan } from "../edit";
import { STANDARD_PEOPLE } from "../people";
import { buildWriterInput, type WriterInput } from "../prompt";
import { resultSheet } from "../sheet";
import { compatBook } from "./compat";
import { careerBook, loveBook } from "./person";
import { annualBook, majorBook } from "./timeline";

export type ProductKind = "comprehensive" | "career" | "love" | "compat" | "annual" | "major";
export type ProductSpec = { readonly kind: ProductKind; readonly person: string; readonly partner?: string; readonly receiver?: "A" | "B"; readonly category?: CompatCategory; readonly year?: number };
export type ProductBook = { readonly spec: ProductSpec; readonly slug: string; readonly product: string; readonly title: string; readonly m: PersonMaterial; readonly plan: readonly ChapterPlan[]; readonly input: WriterInput; readonly sheet: readonly string[]; readonly facts: readonly string[]; readonly maxTokens: number };

const PRODUCT_KEY: Readonly<Record<ProductKind, string>> = { comprehensive: "saju_mbti_full", career: "career_money_study", love: "love_marriage_child", compat: "saju_mbti_compatibility", annual: "annual_fortune", major: "major_fortune" };
export const MAX_TOKENS: Readonly<Record<ProductKind, number>> = { comprehensive: 80_000, career: 80_000, love: 80_000, compat: 80_000, annual: 127_000, major: 127_000 };

/** 「career:P1」 같은 명세 글 → 명세. */
export function parseProductSpec(s: string): ProductSpec {
  const [k, ...rest] = s.split(":");
  const has = (id: string | undefined) => Boolean(id && STANDARD_PEOPLE.some(p => p.id === id));
  if (k === "comprehensive" || k === "career" || k === "love" || k === "major") { if (!has(rest[0])) throw new Error(`사람 없음: ${s}`); return { kind: k, person: rest[0] }; }
  if (k === "annual") { const y = Number(rest[1]); if (!has(rest[0]) || !Number.isInteger(y)) throw new Error(`annual:P2:2027 꼴: ${s}`); return { kind: "annual", person: rest[0], year: y }; }
  if (k?.startsWith("compat-")) { const cat = k.slice(7) as CompatCategory, r = rest[2]; if (!has(rest[0]) || !has(rest[1]) || (r !== "A" && r !== "B")) throw new Error(`compat-love:P1:P2:A 꼴: ${s}`); return { kind: "compat", person: rest[0], partner: rest[1], receiver: r, category: cat }; }
  throw new Error(`상품 명세를 모름: ${s}`);
}
export const specSlug = (s: ProductSpec) => s.kind === "compat" ? `compat-${s.category}-${s.person}x${s.partner}-${s.receiver}` : s.kind === "annual" ? `annual-${s.person}-${s.year}` : `${s.kind}-${s.person}`;

export function buildProductBook(spec: ProductSpec, asOf: string, kv: string, dims: ReadonlyMap<string, readonly string[]>): ProductBook {
  const P = (id: string) => STANDARD_PEOPLE.find(p => p.id === id)!;
  const base = { spec, slug: specSlug(spec), product: PRODUCT_KEY[spec.kind], maxTokens: MAX_TOKENS[spec.kind] };
  const name = (id: string) => `${id} ${P(id).callName}`;
  switch (spec.kind) {
    case "comprehensive": { const m = assemblePerson(P(spec.person), asOf, kv), plan = planComprehensive(m, dims); return { ...base, title: `종합 · ${name(spec.person)}`, m, plan, input: buildWriterInput(m, plan, { useDraft: false }), sheet: resultSheet(m).markdown, facts: [] }; }
    case "career": { const b = careerBook(P(spec.person), asOf, kv, dims); return { ...base, title: `커리어 · 돈 · 공부 · ${name(spec.person)}`, m: b.m, plan: b.plan, input: buildWriterInput(b.m, b.plan, { useDraft: false, addendum: b.addendum }), sheet: resultSheet(b.m).markdown, facts: [] }; }
    case "love": { const b = loveBook(P(spec.person), asOf, kv, dims); return { ...base, title: `연애 · 결혼 · 자녀 · ${name(spec.person)}`, m: b.m, plan: b.plan, input: buildWriterInput(b.m, b.plan, { useDraft: false, addendum: b.addendum }), sheet: resultSheet(b.m).markdown, facts: [] }; }
    case "compat": { const b = compatBook(P(spec.person), P(spec.partner!), spec.receiver!, spec.category!, asOf, kv), me = spec.receiver === "A" ? spec.person : spec.partner!, other = spec.receiver === "A" ? spec.partner! : spec.person;
      return { ...base, title: `궁합(${spec.category}) · 받는 사람 ${name(me)} · 상대 ${name(other)}`, m: b.m, plan: b.plan, input: buildWriterInput(b.m, b.plan, { useDraft: false, addendum: b.addendum, extra: b.extra }), sheet: resultSheet(b.m).markdown, facts: b.facts }; }
    case "annual": { const b = annualBook(P(spec.person), spec.year!, asOf, kv); return { ...base, title: `세운 ${spec.year} · ${name(spec.person)}`, m: b.m, plan: b.plan, input: buildWriterInput(b.m, b.plan, { useDraft: false, addendum: b.addendum }), sheet: resultSheet(b.m).markdown, facts: b.facts }; }
    case "major": { const b = majorBook(P(spec.person), asOf, kv); return { ...base, title: `대운 · ${name(spec.person)}`, m: b.m, plan: b.plan, input: buildWriterInput(b.m, b.plan, { useDraft: false, addendum: b.addendum }), sheet: resultSheet(b.m).markdown, facts: b.facts }; }
  }
}
/** C 단계 차례(S5-B 답 3-2): 커리어 P1 → 연애 P2 → 궁합 love(P1 받음) → 세운 P2 2027 → 대운 P4. */
export const C_STAGE: readonly string[] = ["career:P1", "love:P2", "compat-love:P1:P2:A", "annual:P2:2027", "major:P4"];
