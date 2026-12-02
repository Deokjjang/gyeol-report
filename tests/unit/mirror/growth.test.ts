import { describe, expect, it } from "vitest";
import { fillParticles, galaxyParams, makeParticles } from "../../../src/lib/mirror/galaxy";
import { CORE, DEMO_SKY, fillGrowth, gasCount, GROWTH_SHAPES, growthCross, growthDraw, growthGlowAlpha, growthPoint, growthStars, growthState, LADDER, ladderAt, makeGrowth, nextLabel, stageN, startLine } from "../../../src/lib/mirror/growth";
import { FRIEND_STAGES } from "../../../src/lib/mirror/measure";

const SEEDS = [11, 2024, 77777, 123456789, 4242];

describe("즉시 보상 사다리 growth(seed, n) (15.1)", () => {
  it("사다리 표: 17 · 34 · 51 · 68 · 85, 큰 순간 길이(ms)는 표 그대로", () => {
    expect(LADDER.map(x => [x.at, x.shape, x.moment, x.ms])).toEqual([[17, "별", "bigbang", 1200], [34, "큰 별", "pulse", 800], [51, "성운", "bloom", 1000], [68, "은하", "arms", 1000], [85, "거대 은하", "final", 1400]]);
    expect(ladderAt(17)?.moment).toBe("bigbang"); expect(ladderAt(18)).toBeNull();
    expect(stageN(1)).toBe(17); expect(stageN(5)).toBe(85); expect(stageN(9)).toBe(85);
    // 하늘 단계 이름(측정 쪽)과 사다리 이름이 같다 — 「성단」은 없다.
    expect([...FRIEND_STAGES]).toEqual([...GROWTH_SHAPES]);
  });
  it("라운드 시작 줄 · 결과 「다음: …」", () => {
    expect(startLine(0)).toBe("17개 답하면 별이 태어나요");
    expect(startLine(17)).toBe("17개 더 답하면 별이 더 커져요");
    expect(startLine(34)).toBe("17개 더 답하면 성운이 생겨요");
    expect(startLine(40)).toBe("11개 더 답하면 성운이 생겨요");
    expect(startLine(85)).toBeNull();
    expect(nextLabel(34)).toBe("다음: 성운"); expect(nextLabel(68)).toBe("다음: 거대 은하"); expect(nextLabel(85)).toBeNull();
  });
  it("단계 값: 16까지 별 없음(b = 0) · 17에 별(b = 1) · 단계마다 0 → 1", () => {
    expect(growthState(16).b).toBe(0); expect(growthState(17).b).toBe(1);
    const st = (n: number) => { const x = growthState(n); return [x.e, x.s, x.m, x.a, x.g]; };
    expect(st(0)).toEqual([0, 0, 0, 0, 0]); expect(st(17)).toEqual([1, 0, 0, 0, 0]); expect(st(51)).toEqual([1, 1, 1, 0, 0]); expect(st(85)).toEqual([1, 1, 1, 1, 1]);
  });
  it("그리는 입자 수: 기운 = 심 + 가스 · 별 = 심 · 성운 = 심 + 가스 · 은하부터 전부", () => {
    const N = 20000, gas = CORE + gasCount(N);
    expect(growthDraw(5, N)).toBe(gas); expect(growthDraw(17, N)).toBe(CORE); expect(growthDraw(33, N)).toBe(CORE);
    expect(growthDraw(34, N)).toBe(gas); expect(growthDraw(51, N)).toBe(N); expect(growthDraw(85, N, 5000)).toBe(5000);
  });
  it("같은 시드 · 같은 n이면 같은 그림, 시드가 다르면 다르다", () => {
    for (const n of [5, 17, 40, 60, 85]) expect(growthStars(galaxyParams(SEEDS[0]), n, 600)).toEqual(growthStars(galaxyParams(SEEDS[0]), n, 600));
    expect(growthStars(galaxyParams(SEEDS[0]), 60, 600)).not.toEqual(growthStars(galaxyParams(SEEDS[1]), 60, 600));
  });
  it("앞 k개만 채워도 같은 입자(나눠 채우기 · 품질 단계)", () => {
    const p = galaxyParams(SEEDS[2]), a = makeGrowth(3000), b = makeGrowth(3000);
    fillGrowth(p, a, 0, 3000); fillGrowth(p, b, 0, 1200); fillGrowth(p, b, 1200, 3000);
    expect(Array.from(b.cloud)).toEqual(Array.from(a.cloud)); expect(Array.from(b.role)).toEqual(Array.from(a.role));
  });
  it("n = 85는 완성 은하와 같은 자리 · 같은 색(탄생으로 그대로 이어진다)", () => {
    for (const seed of SEEDS) {
      const p = galaxyParams(seed), N = 2500, gp = makeGrowth(N), ref = makeParticles(N), st = growthState(85);
      fillGrowth(p, gp, 0, N); fillParticles(p, ref, 0, N, { stage: 5 });
      for (const i of [0, 1, CORE - 1, CORE + 3, 900, N - 1]) {
        const q = growthPoint(gp, i, st, 1);
        expect(q.x).toBeCloseTo(ref.pos[i * 3], 5); expect(q.y).toBeCloseTo(ref.pos[i * 3 + 1], 5); expect(q.z).toBeCloseTo(ref.pos[i * 3 + 2], 5);
        expect(q.alpha).toBeCloseTo(1, 5);
      }
    }
  });
  it("모양이 단계마다 바뀐다: 별(17)은 한 점에 모이고, 은하(85)는 넓게 퍼진다 · 성운(51)은 별보다 넓다", () => {
    for (const seed of SEEDS) {
      const p = galaxyParams(seed), spread = (n: number) => { const s = growthStars(p, n, 1500), cx = s.reduce((a, x) => a + x.x, 0) / s.length, cy = s.reduce((a, x) => a + x.y, 0) / s.length; return Math.sqrt(s.reduce((a, x) => a + x.alpha * ((x.x - cx) ** 2 + (x.y - cy) ** 2), 0) / s.reduce((a, x) => a + x.alpha, 0)); };
      const [star, neb, gal] = [spread(17), spread(51), spread(85)];
      expect(neb).toBeGreaterThan(star * 1.3); expect(gal).toBeGreaterThan(star * 1.3);
    }
  });
  it("십자는 17부터 · 은하 팔이 생기면 사라지고, 빛번짐은 성운부터 → 완성 1", () => {
    const p = galaxyParams(SEEDS[3]);
    expect(growthCross(p, 16)).toBeNull(); expect(growthCross(p, 17)?.len).toBeCloseTo(0.7, 5); expect(growthCross(p, 34)?.len).toBeCloseTo(1, 5); expect(growthCross(p, 85)).toBeNull();
    expect(growthGlowAlpha(17)).toBe(0); expect(growthGlowAlpha(51)).toBeGreaterThan(0.3); expect(growthGlowAlpha(85)).toBe(1);
  });
  it("데모 하늘은 만든 값 16개(별 · 큰 별 · 성운 14 + 은하 2), 답 수 = 단계 × 17", () => {
    expect(DEMO_SKY.friends).toHaveLength(16);
    expect(DEMO_SKY.friends.filter(f => f.stage <= 3)).toHaveLength(14);
    for (const f of DEMO_SKY.friends) expect(f.answered).toBe(stageN(f.stage));
  });
});
