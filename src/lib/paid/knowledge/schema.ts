/**
 * paid v1 지식 보충(유료 전용 — S2 답 보충 ①~③, 2026-11-30). v5 스키마 · knowledge-v5 파일은 고치지 않고, 기존 id에 붙는 보충 파일을
 * src/data/paid/knowledge/에 따로 둔다(v5 지식 해시 writerKnowledge()는 knowledge-v5 폴더만 센다 → 영향 없음).
 * 문장 꼴은 v5 원시 스키마(Para · Line · Meaning · ScenesSchema)를 그대로 쓴다(가져다 쓰기만, 고치지 않음).
 */
import { z } from "zod";
import { Para, ScenesSchema, SceneSchemaText } from "./v5primitives";

const Source = z.object({ draft: z.string(), generatedAt: z.string(), model: z.string(), importedAt: z.string(), note: z.string() }).strict();

/** 합충 짝(v5 myeongri relation features[].variants[]의 key)에 붙는 강점 · 장면. */
export const RelationPairSupplementSchema = z.object({
  featureId: z.string().regex(/^relation:[A-Z_]+$/), key: z.string().min(2).max(4), name: z.string().min(2).max(12),
  strengths: z.array(Para).min(2).max(6), scenes: ScenesSchema,
}).strict();

/** 대운 · 세운 십성 층(v5 timeline/ten-god-period entries[].tenGod)에 붙는 그림자 · 영역 장면 — 기존 year.scenes와 겹치지 않게 period* 이름(②). */
const PeriodLayer = z.object({ periodShadow: Para, periodScenes: ScenesSchema }).strict();
export const PeriodSupplementSchema = z.object({ tenGod: z.enum(["比肩", "劫財", "食神", "傷官", "偏財", "正財", "偏官", "正官", "偏印", "正印"]), major: PeriodLayer, annual: PeriodLayer }).strict();

/** 십성 그룹 「없음」 새 상태(③): 그 그룹이 원국에 0개일 때만 카드 층이 붙인다(WEAK의 forYou.none과 섞지 않음). */
export const GroupNoneSchema = z.object({
  id: z.string().regex(/^paid:tenGodBalance:(PEER|OUTPUT|WEALTH|OFFICER|RESOURCE):NONE$/), group: z.enum(["PEER", "OUTPUT", "WEALTH", "OFFICER", "RESOURCE"]),
  name: z.string().min(2).max(30), oneLiner: z.string().min(6).max(90), meaning: z.string().min(40).max(280), none: Para,
  strengths: z.array(z.string().min(10).max(220)).min(2).max(6), shadow: Para, life: SceneSchemaText,
}).strict();

/** MBTI 강점 칸(v5 MbtiProfile에 없는 칸). */
export const MbtiStrengthsSchema = z.object({ type: z.string().regex(/^[EI][NS][FT][JP]$/), strengths: z.array(Para).min(3).max(6) }).strict();

export const SupplementFileSchema = <T extends z.ZodTypeAny>(item: T) => z.object({ version: z.literal("paid-knowledge-v1"), source: Source, items: z.array(item) }).strict();
