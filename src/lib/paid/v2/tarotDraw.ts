import "server-only";
/**
 * 운명 카드 뽑기(MATERIALS-01 §7 · MAT-2a 5) — 진짜 랜덤. 서버 난수(node:crypto randomInt)로 22장 중 한 장, 정방향 · 역방향을 각 1/2로 고른다.
 * 씨앗 없음: 이름 · 생일 · 책 id 같은 사람 데이터를 쓰지 않는다. 시험만 난수 함수(rand)를 바꿔 끼운다.
 * 한 번 뽑으면 저장하고 다시 뽑지 않는다 — 시안은 tools/paid/v2-tarot-draw.ts가 개발 자료(.cache)에 한 번 쓰고, 운영 배정(대기 화면 · DB)은 R-3.
 */
import { randomInt } from "node:crypto";
import { TAROT, TAROT_DRAW_VERSION, type TarotDraw } from "./tarot";

/** [0, max) 정수. 기본은 crypto.randomInt(편향 없는 거절 표본). */
export type RandInt = (maxExclusive: number) => number;
export const cryptoInt: RandInt = max => randomInt(max);

export function drawTarot(rand: RandInt = cryptoInt, now: () => Date = () => new Date()): TarotDraw {
  const n = rand(TAROT.length), r = rand(2);
  if (!Number.isInteger(n) || n < 0 || n >= TAROT.length || (r !== 0 && r !== 1)) throw new Error("난수 범위 밖");
  return { version: TAROT_DRAW_VERSION, n, reversed: r === 1, drawnAt: now().toISOString(), by: rand === cryptoInt ? "crypto.randomInt" : "test" };
}
