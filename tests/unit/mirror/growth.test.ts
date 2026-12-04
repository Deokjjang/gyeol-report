import { describe, expect, it } from "vitest";
import { fillParticles, galaxyParams, makeParticles } from "../../../src/lib/mirror/galaxy";
import { BANG_MS, CORE, fillGrowth, gasCount, GROWTH_SHAPES, growthCross, growthDraw, growthGlowAlpha, growthKnots, growthPoint, growthStars, growthState, LADDER, ladderAt, makeGrowth, stageN, STEP_DRIFT } from "../../../src/lib/mirror/growth";
import { FRIEND_STAGES } from "../../../src/lib/mirror/measure";

const SEEDS = [11, 2024, 77777, 123456789, 4242];

describe("즉시 보상 사다리 growth(seed, n) (19.3 — 실제 우주가 생긴 순서)", () => {
  it("사다리 표: 빅뱅(첫 문항 직전 1.5초) → 17 성운 · 34 별 · 51 별 무리 · 68 은하 · 85 거대 은하, 큰 순간 1.2초(마지막 1.4초)", () => {
    expect(LADDER.map(x => [x.at, x.shape, x.moment, x.ms])).toEqual([[17, "성운", "nebula", 1200], [34, "별", "ignite", 1200], [51, "별 무리", "cluster", 1200], [68, "은하", "arms", 1200], [85, "거대 은하", "final", 1400]]);
    expect(BANG_MS).toBe(1500);
    expect(ladderAt(17)?.moment).toBe("nebula"); expect(ladderAt(34)?.moment).toBe("ignite"); expect(ladderAt(18)).toBeNull();
    expect(stageN(1)).toBe(17); expect(stageN(5)).toBe(85); expect(stageN(9)).toBe(85);
    // 하늘 단계 이름(측정 쪽)과 사다리 이름이 같다 — 「성단」은 없다.
    expect([...FRIEND_STAGES]).toEqual([...GROWTH_SHAPES]);
  });
  it("단계 값: 16까지 성운 없음(b = 0) · 17에 성운(b = 1) · 33까지 별 없음(f = 0) · 34에 첫 별(f = 1) · 단계마다 0 → 1", () => {
    expect(growthState(16).b).toBe(0); expect(growthState(17).b).toBe(1);
    expect(growthState(33).f).toBe(0); expect(growthState(34).f).toBe(1);
    const st = (n: number) => { const x = growthState(n); return [x.e, x.s, x.m, x.a, x.g]; };
    expect(st(0)).toEqual([0, 0, 0, 0, 0]); expect(st(17)).toEqual([1, 0, 0, 0, 0]); expect(st(51)).toEqual([1, 1, 1, 0, 0]); expect(st(85)).toEqual([1, 1, 1, 1, 1]);
  });
  it("계단식(R6 21.2 g): 단계 안 16개 답은 STEP_DRIFT(20%)만 자라고(한 걸음씩) · 나머지 80%는 마지막 한 칸(17k−1 → 17k)에서 바뀐다", () => {
    for (const [from, key] of [[17, "m"], [34, "s"], [51, "a"], [68, "g"]] as const) {
      const v = (n: number) => growthState(n)[key];
      expect(v(from)).toBe(0); expect(v(from + 16)).toBeCloseTo(STEP_DRIFT, 9); expect(v(from + 17)).toBe(1);
      for (let n = from; n < from + 16; n++) { expect(v(n + 1)).toBeGreaterThan(v(n)); expect(v(n + 1) - v(n)).toBeLessThan(0.02); }
      expect(v(from + 16.5)).toBeGreaterThan(0.5); expect(v(from + 16.5)).toBeLessThan(0.7);
    }
  });
  it("그리는 입자 수: 흩어진 빛 · 성운 = 심 + 가스, 첫 별(34)부터 전부", () => {
    const N = 20000, gas = CORE + gasCount(N);
    expect(growthDraw(0, N)).toBe(gas); expect(growthDraw(5, N)).toBe(gas); expect(growthDraw(17, N)).toBe(gas); expect(growthDraw(33, N)).toBe(gas);
    expect(growthDraw(34, N)).toBe(N); expect(growthDraw(51, N)).toBe(N); expect(growthDraw(85, N, 5000)).toBe(5000);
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
  it("모양이 단계마다 바뀐다: 흩어진 빛(0)이 답마다 모이고(16) · 17에 성운으로 피어 34까지 짙게 퍼지며 · 69~85 은하가 커진다", () => {
    for (const seed of SEEDS) {
      const p = galaxyParams(seed), spread = (n: number) => { const s = growthStars(p, n, 1500), cx = s.reduce((a, x) => a + x.x, 0) / s.length, cy = s.reduce((a, x) => a + x.y, 0) / s.length; return Math.sqrt(s.reduce((a, x) => a + x.alpha * ((x.x - cx) ** 2 + (x.y - cy) ** 2), 0) / s.reduce((a, x) => a + x.alpha, 0)); };
      expect(spread(0)).toBeGreaterThan(spread(5)); expect(spread(5)).toBeGreaterThan(spread(16) * 3);
      expect(spread(17)).toBeGreaterThan(spread(16)); expect(spread(34)).toBeGreaterThan(spread(17) * 1.4); // R6 21.2 g: 성운 부풀기 0.55 → 0.35(34 눈부심) — 잰 값 1.45~1.75배
      expect(spread(85)).toBeGreaterThan(spread(68) * 1.1);
    }
  });
  it("십자는 34(첫 별 점화)부터 · 별 무리(51)가 되면 사라지고, 빛번짐은 성운부터 → 완성 1", () => {
    const p = galaxyParams(SEEDS[3]);
    // R6: 십자는 34(첫 별) 하나 — 51(별 무리)로 넘어가며 여러 별로 갈라지므로 사라진다.
    expect(growthCross(p, 33)).toBeNull(); expect(growthCross(p, 34)?.len).toBeCloseTo(0.7, 5); expect(growthCross(p, 50)?.alpha).toBeCloseTo(1, 5); expect(growthCross(p, 51)).toBeNull(); expect(growthCross(p, 85)).toBeNull();
    expect(growthGlowAlpha(16)).toBe(0); expect(growthGlowAlpha(34)).toBeGreaterThan(0.15); expect(growthGlowAlpha(34)).toBeLessThan(0.3); expect(growthGlowAlpha(85)).toBe(1);
  });
  it("모양으로 구별(R6 21.2 g): 34 = 십자 별 하나(매듭 별 없음) · 51 = 매듭 5~8개마다 밝은 별(십자 없음) · 85는 68보다 넓다", () => {
    for (const seed of SEEDS) {
      const p = galaxyParams(seed), N = 4000, gp = makeGrowth(N); fillGrowth(p, gp, 0, N);
      const K = growthKnots(p), lead = (n: number) => K.map((_, k) => growthPoint(gp, CORE + gasCount(N) + k, growthState(n), 1).alpha);
      expect(K.length).toBeGreaterThanOrEqual(5); expect(K.length).toBeLessThanOrEqual(8);
      expect(Math.max(...lead(34))).toBeLessThan(0.05); expect(Math.min(...lead(51))).toBeGreaterThan(0.9);
      expect(growthCross(p, 34)).not.toBeNull(); expect(growthCross(p, 51)).toBeNull();
    }
  });
  it("n = 0(빅뱅 뒤): 가운데 흰 심(순백보다 낮춤, 19.4) 하나 + 흩어진 빛 알갱이", () => {
    for (const seed of [1001, 1002, 1009]) {
      const dots = growthStars(galaxyParams(seed), 0, 900), heart = dots.filter(d => Math.hypot(d.x, d.y, d.z) < 1e-9);
      expect(heart).toHaveLength(1);
      expect(heart[0].css).not.toBe("rgb(255,255,255)");
      expect(dots.filter(d => Math.hypot(d.x, d.y) > 0.5).length).toBeGreaterThan(30);
    }
  });
});
