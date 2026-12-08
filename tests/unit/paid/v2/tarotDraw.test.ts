// MAT-2a 5 운명 카드 뽑기(src/lib/paid/v2/tarotDraw.ts): 서버 난수(crypto) · 사람 데이터 씨앗 없음 · 22장 × 정/역 분포 · 시험용 난수 끼우기.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cryptoInt, drawTarot, type RandInt } from "../../../../src/lib/paid/v2/tarotDraw";
import { TAROT, isTarotDraw } from "../../../../src/lib/paid/v2/tarot";

/** 22 × 2 = 44칸 빈도의 카이제곱(기대값 같음). */
function chiSquare(counts: readonly number[]): number {
  const total = counts.reduce((a, b) => a + b, 0), e = total / counts.length;
  return counts.reduce((a, c) => a + (c - e) ** 2 / e, 0);
}
const cellOf = (n: number, reversed: boolean) => n * 2 + (reversed ? 1 : 0);

describe("운명 카드 뽑기 — 진짜 랜덤", () => {
  it("기본 난수는 crypto.randomInt이고, 뽑은 값은 저장 꼴(TarotDraw)이다", () => {
    const d = drawTarot();
    expect(isTarotDraw(d)).toBe(true);
    expect(d.by).toBe("crypto.randomInt");
    const src = readFileSync("src/lib/paid/v2/tarotDraw.ts", "utf8");
    expect(src).toMatch(/import \{ randomInt \} from "node:crypto"/);
    expect(src.startsWith('import "server-only";')).toBe(true);
  });
  it("사람 데이터로 씨앗을 만들지 않는다: 인자는 난수 함수 · 시각뿐, hash · 이름 · 생일 · 책 id를 읽지 않는다", () => {
    expect(drawTarot.length).toBeLessThanOrEqual(2);
    const src = readFileSync("src/lib/paid/v2/tarotDraw.ts", "utf8").replace(/\/\*\*[\s\S]*?\*\//g, "");
    expect(src).not.toMatch(/hash|seed|birth|book\.?id|name/i);
  });
  it("시험용 난수를 끼우면 그 값 그대로(번호 · 방향 각각 한 번씩 부른다)", () => {
    const calls: number[] = [];
    const fixed: RandInt = max => { calls.push(max); return max === 22 ? 13 : 1; };
    const d = drawTarot(fixed, () => new Date("2026-12-08T00:00:00Z"));
    expect([d.n, d.reversed, d.by, d.drawnAt]).toEqual([13, true, "test", "2026-12-08T00:00:00.000Z"]);
    expect(calls).toEqual([22, 2]);
    expect(() => drawTarot(() => 22)).toThrow();
    expect(() => drawTarot(max => (max === 2 ? 2 : 0))).toThrow();
  });
  it("분포: crypto로 44,000번 — 22장 × 정/역 44칸이 고르다(카이제곱 < 100, 자유도 43 · 거짓 실패 확률 약 백만분의 1) · 칸마다 기대 1,000의 ±20% 안", () => {
    const counts = Array(44).fill(0) as number[];
    for (let i = 0; i < 44_000; i++) { const d = drawTarot(cryptoInt); counts[cellOf(d.n, d.reversed)]++; }
    expect(chiSquare(counts)).toBeLessThan(100);
    for (const c of counts) { expect(c).toBeGreaterThan(800); expect(c).toBeLessThan(1200); }
    const rev = counts.filter((_, i) => i % 2 === 1).reduce((a, b) => a + b, 0) / 44_000;
    expect(Math.abs(rev - 0.5)).toBeLessThan(0.02);
  });
  it("카드 표 22장(라이더-웨이트 번호)", () => {
    expect(TAROT.map(c => c.n)).toEqual([...Array(22).keys()]);
    expect([TAROT[8].en, TAROT[11].en]).toEqual(["STRENGTH", "JUSTICE"]);
  });
});
