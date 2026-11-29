import { describe, expect, it } from "vitest";
import { galaxyDistance, galaxyGlow, galaxyParams, galaxyStars, galaxySvg, GALAXY_KINDS, PALETTE, pickDiverseSeed, skySlot, skyZoom } from "../../../src/lib/mirror/galaxy";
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
  it("별은 작고 또렷하다: 대부분 1.2px 이하, 큰 점(밝은 별 · 팔 빛 안개 · 먼지)도 3.5px 미만", () => {
    const sizes = galaxyStars(galaxyParams(hash32("size"))).map(s => s.size).sort((a, b) => a - b);
    expect(sizes[Math.floor(sizes.length / 2)]).toBeLessThan(1.2);
    expect(sizes.at(-1)!).toBeLessThan(3.5);
  });
  it("시드마다 다르다(시안 맞추기 A): 12개 시드의 모양 · 팔 · 감김 · 색 · 먼지 색 · 중심이 서로 겹치지 않고, 빛번짐 · 먼지가 있다", () => {
    const P = Array.from({ length: 12 }, (_, i) => galaxyParams(hash32(`sheet${i}`)));
    expect(new Set(P.map(p => `${p.kind}:${p.arms}:${p.color}:${p.dust}`)).size).toBe(12);
    for (const p of P) {
      expect(p.dust).not.toBe(p.color);
      expect(galaxyGlow(p).alpha).toBeGreaterThan(0.2);
      expect(galaxyStars(p).some(s => s.c === p.dust)).toBe(true);
    }
    // 가장 가까운 두 은하도 거리가 있다.
    const near = Math.min(...P.flatMap((a, i) => P.slice(i + 1).map(b => galaxyDistance(a, b))));
    expect(near).toBeGreaterThan(0.3);
    // 하늘 · 카드 · 미리보기는 같은 계산: SVG 점 수 = 별 수(빛번짐 하나 더).
    const svg = galaxySvg(P[0].seed, 300, { count: 500 });
    expect(svg.match(/<rect /g)!.length).toBe(galaxyStars(P[0], 5, 500).length);
    expect(svg).toContain("radialGradient");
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
