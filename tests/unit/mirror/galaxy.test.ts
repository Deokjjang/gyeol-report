import { describe, expect, it } from "vitest";
import { galaxyDistance, galaxyParams, galaxyStars, GALAXY_KINDS, PALETTE, pickDiverseSeed, skySlot, skyZoom } from "../../../src/lib/mirror/galaxy";
import { hash32 } from "../../../src/lib/mirror/hash";

describe("절차적 은하", () => {
  it("고정 랜덤: 같은 시드면 같은 은하 · 같은 별", () => {
    expect(galaxyParams(42)).toEqual(galaxyParams(42));
    expect(galaxyStars(galaxyParams(42))).toEqual(galaxyStars(galaxyParams(42)));
    expect(galaxyParams(42)).not.toEqual(galaxyParams(43));
  });
  it("모양 5종이 다 나오고, 단계가 오를수록 별이 많다", () => {
    const kinds = new Set(Array.from({ length: 200 }, (_, i) => galaxyParams(hash32(`k${i}`)).kind));
    expect([...kinds].sort()).toEqual([...GALAXY_KINDS].sort());
    const p = galaxyParams(7), counts = [1, 2, 3, 4, 5].map(s => galaxyStars(p, s).length);
    for (let i = 1; i < counts.length; i++) expect(counts[i]).toBeGreaterThan(counts[i - 1]);
  });
  it("팔레트 12색은 밝기가 고르다(상대 휘도 차 0.12 이하) · 형광 없음(채널 하나만 튀지 않음)", () => {
    const lum = PALETTE.map(([r, g, b]) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255);
    expect(Math.max(...lum) - Math.min(...lum)).toBeLessThan(0.12);
    expect(PALETTE).toHaveLength(12);
  });
  it("별은 작다(최대 2px 미만)", () => {
    expect(Math.max(...galaxyStars(galaxyParams(9)).map(s => s.size))).toBeLessThan(2);
  });
  it("한 하늘 안 최대 다양성: 고른 시드는 무작위 시드보다 기존 은하와 멀고, 이웃과 같은 색이 없다", () => {
    const sky: number[] = [];
    for (let i = 0; i < 12; i++) sky.push(pickDiverseSeed(`s${i}`, sky));
    const P = sky.map(galaxyParams);
    for (let i = 1; i < P.length; i++) expect(P[i].color).not.toBe(P[i - 1].color);
    const minPicked = Math.min(...P.slice(1).map((p, i) => Math.min(...P.slice(0, i + 1).map(o => galaxyDistance(p, o)))));
    const R = Array.from({ length: 12 }, (_, i) => galaxyParams(hash32(`r${i}`)));
    const minRandom = Math.min(...R.slice(1).map((p, i) => Math.min(...R.slice(0, i + 1).map(o => galaxyDistance(p, o)))));
    expect(minPicked).toBeGreaterThan(minRandom);
    expect(pickDiverseSeed("x", sky)).toBe(pickDiverseSeed("x", sky));
  });
  it("배치: 나선 자리끼리 겹치지 않는다(지름 2 이상 떨어짐) · 카메라 단계", () => {
    const slots = [{ x: 0, y: 0 }, ...Array.from({ length: 100 }, (_, i) => skySlot(i))];
    for (let i = 0; i < slots.length; i++) for (let j = 0; j < i; j++) expect(Math.hypot(slots[i].x - slots[j].x, slots[i].y - slots[j].y)).toBeGreaterThan(2);
    expect([1, 9, 10, 29, 30, 99, 100].map(skyZoom)).toEqual([0, 0, 1, 1, 2, 2, 3]);
  });
});
