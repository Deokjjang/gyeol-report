/**
 * paid v1 지식 보충 읽기(src/data/paid/knowledge/*.json — 만드는 도구 tools/paid/import-knowledge.ts, 시험 tests/unit/paid/knowledgeSupplement.test.ts).
 * 초안(credit-1130 knowledge-gaps)에서 checkPassed이고 우리 형식 · id · 문장 검사를 통과한 것만 들어 있다. 덕짱 검수 전에는 생성에 쓰지 않는다(S2 결정 5).
 */
import RELATION from "@/data/paid/knowledge/relation-pairs.json";
import PERIOD from "@/data/paid/knowledge/period.json";
import GROUP_NONE from "@/data/paid/knowledge/ten-god-group-none.json";
import MBTI_STRENGTHS from "@/data/paid/knowledge/mbti-strengths.json";
import type { z } from "zod";
import { GroupNoneSchema, MbtiStrengthsSchema, PeriodSupplementSchema, RelationPairSupplementSchema, SupplementFileSchema } from "./schema";

type Rel = z.infer<typeof RelationPairSupplementSchema>; type Per = z.infer<typeof PeriodSupplementSchema>;
type None = z.infer<typeof GroupNoneSchema>; type Mbti = z.infer<typeof MbtiStrengthsSchema>;
export type PaidKnowledge = {
  readonly relationPairs: ReadonlyMap<string, Rel>; readonly period: ReadonlyMap<string, Per>;
  readonly groupNone: ReadonlyMap<string, None>; readonly mbtiStrengths: ReadonlyMap<string, Mbti>;
};
let cache: PaidKnowledge | null = null;
export function loadPaidKnowledge(): PaidKnowledge {
  if (cache) return cache;
  const rel = SupplementFileSchema(RelationPairSupplementSchema).parse(RELATION).items, per = SupplementFileSchema(PeriodSupplementSchema).parse(PERIOD).items;
  const none = SupplementFileSchema(GroupNoneSchema).parse(GROUP_NONE).items, mb = SupplementFileSchema(MbtiStrengthsSchema).parse(MBTI_STRENGTHS).items;
  cache = {
    relationPairs: new Map(rel.map(x => [`${x.featureId}:${x.key}`, x])), period: new Map(per.map(x => [x.tenGod, x])),
    groupNone: new Map(none.map(x => [x.group, x])), mbtiStrengths: new Map(mb.map(x => [x.type, x])),
  };
  return cache;
}
