import "server-only";
/**
 * PKG-1 02 §5 · §6 — 뽑힌 카드 한 장 그 방향의 본문(서버 전용). 카드 DB(t1-tarot-1~3 — 뜻 · 올해 · 영역 · 조언)와 우리 그림 설명(tarot-art.json)을 합친다.
 *  t1-tarot의 「그림 상징」(symbols) 칸은 라이더-웨이트 그림을 설명해 화면에 쓰지 않는다 — 그 자리는 tarot-art.json(우리 그림 22장을 보고 쓴 설명)이 대신한다.
 *  화면(클라이언트)에는 뽑힌 카드 몫(CardSide)만 넘긴다 — 재료 JSON 전체를 책 JS에 싣지 않는다.
 */
import { z } from "zod";
import { ART_FILES, tarotCardV2 } from "./materials";
import type { CardSide } from "./tarotSpread";

export const ART_LENGTH = [30, 200] as const;
const artText = z.string().min(ART_LENGTH[0]).max(ART_LENGTH[1]).regex(/요\.$/, "해요체 문장 끝").refine(t => !/[A-Za-z一-鿿]/.test(t), "영문 · 한자 없음");
export const TarotArtFileSchema = z.object({
  version: z.literal("tarot-art-1"),
  note: z.string().min(10),
  cards: z.array(z.object({ n: z.number().int().min(0).max(21), upright: artText, reversed: artText }).strict()).length(22),
}).strict().refine(f => f.cards.every((c, i) => c.n === i), "카드 번호 차례 0~21");
export type TarotArtFile = z.infer<typeof TarotArtFileSchema>;

let art: TarotArtFile | null = null;
/** 그림 설명 파일(스키마로 검증해 한 번 읽는다 — 틀리면 던진다). */
export function tarotArt(): TarotArtFile {
  return (art ??= TarotArtFileSchema.parse(ART_FILES["tarot-art"]));
}

/** 카드 n 그 방향의 본문(뜻 · 그림 · 올해 · 영역 다섯 · 조언). */
export function cardSide(n: number, reversed: boolean): CardSide {
  const c = tarotCardV2(n), s = reversed ? c.reversed : c.upright, a = tarotArt().cards[n];
  return { meaning: s.meaning, art: reversed ? a.reversed : a.upright, year: s.year, advice: s.advice, work: s.work, love: s.love, relationships: s.relationships, money: s.money, condition: s.condition };
}
