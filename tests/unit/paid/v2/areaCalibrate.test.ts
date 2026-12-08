// MAT-2a.1 영역 기준선 띠(MATERIALS-03 §3) — 맞춘 표본(씨앗 20261208)과 검증 표본(씨앗 20261209) 둘 다, 합성 200명 × 2026~2030 × 13달. 호출 0 · 결정론.
// 기준선은 fortune.ts AREA_CUTS(고정). 이 시험은 (1) 그 값이 맞추는 규칙(v2-area-calibrate.ts chooseCuts)의 결과와 같은지, (2) 띠 안 · 띠 밖 판정이 보고서와 같은지,
// (3) 검증 표본에서도 띠를 크게 벗어나지 않는지(±2%p — 표본 흔들림), (4) 사랑·인연 「보통 이상」 ≤ 40% · 1위 운 ≤ 40%(MAT-2a 목표 그대로)를 본다.
import { describe, expect, it } from "vitest";
import { BAND, CHECK_SEED_DEFAULT, FIT_SEED, YEARS, chooseCuts, samplePeople, scores, share, type Dist } from "../../../../tools/paid/v2-area-calibrate";
import { AREAS, AREA_CUTS, areaLevelOf, computeFortune, fortuneInputOf, type AreaId } from "../../../../src/lib/paid/v2/fortune";

/** 보고서(MAT-2a.1.md 기준선 표 · MAT-3에서 돈은 식상생재(⑫)를 더해 다시 맞춰 띠 안)와 같은 판정: 맞춘 표본에서 띠 안에 드는 정수가 없어 가장 가까운 값을 쓴 칸. */
const OUT_OF_BAND: Readonly<Record<AreaId, { mid: boolean; strong: boolean }>> = {
  work: { mid: false, strong: false }, money: { mid: false, strong: false }, love: { mid: true, strong: true },
  people: { mid: false, strong: false }, condition: { mid: false, strong: true }, change: { mid: false, strong: false },
};

describe("영역 기준선 띠 — 맞춘 표본 · 검증 표본(200명 × 5년 × 13달)", () => {
  let fit: Dist, check: Dist;
  it("표본 계산", () => {
    fit = scores(samplePeople(FIT_SEED, 200), YEARS);
    check = scores(samplePeople(CHECK_SEED_DEFAULT, 200), YEARS);
    expect(fit.month.work).toHaveLength(200 * 5 * 13);
  }, 180_000);
  it("AREA_CUTS = 맞추는 규칙의 결과(맞춘 표본)", () => {
    for (const a of AREAS) expect(chooseCuts(fit.month[a.id], a.id === "love").cuts, a.id).toEqual(AREA_CUTS[a.id]);
  });
  it("맞춘 표본: 띠 안 · 띠 밖이 보고서 표와 같다", () => {
    for (const a of AREAS) {
      const [, mid, strong] = AREA_CUTS[a.id], hi = a.id === "love" ? Math.min(BAND.mid[1], BAND.loveMidMax) : BAND.mid[1];
      const m = share(fit.month[a.id], mid), s = share(fit.month[a.id], strong);
      expect(!(m >= BAND.mid[0] && m <= hi), `${a.id} 보통 이상 ${m}`).toBe(OUT_OF_BAND[a.id].mid);
      expect(!(s >= BAND.strong[0] && s <= BAND.strong[1]), `${a.id} 뚜렷 ${s}`).toBe(OUT_OF_BAND[a.id].strong);
    }
  });
  it("검증 표본: 띠 안이던 칸은 띠 ±2%p 안 · 사랑·인연 보통 이상 ≤ 40%", () => {
    for (const a of AREAS) {
      const [, mid, strong] = AREA_CUTS[a.id], m = share(check.month[a.id], mid), s = share(check.month[a.id], strong);
      if (!OUT_OF_BAND[a.id].mid) expect(m >= BAND.mid[0] - 0.02 && m <= BAND.mid[1] + 0.02, `${a.id} 보통 이상 ${m}`).toBe(true);
      if (!OUT_OF_BAND[a.id].strong) expect(s >= BAND.strong[0] - 0.02 && s <= BAND.strong[1] + 0.02, `${a.id} 뚜렷 ${s}`).toBe(true);
    }
    expect(share(check.month.love, AREA_CUTS.love[1])).toBeLessThanOrEqual(BAND.loveMidMax);
    expect(share(fit.month.love, AREA_CUTS.love[1])).toBeLessThanOrEqual(BAND.loveMidMax);
  });
});

describe("MAT-2a 목표 그대로(2027 · 200명 · 씨앗 20261208): 사랑·인연 「보통 이상」 달 평균 ≤ 40% · 같은 1위 운 ≤ 40%", () => {
  it("두 목표", () => {
    const fs = samplePeople(FIT_SEED, 200).map(p => computeFortune(fortuneInputOf(p, 2027)));
    const love = fs.map(f => f.months.filter(m => areaLevelOf("love", m.areas.love) >= 2).length / f.months.length).reduce((a, b) => a + b, 0) / fs.length;
    const tops = new Map<string, number>(); for (const f of fs) tops.set(f.lucks[0]?.id ?? "", (tops.get(f.lucks[0]?.id ?? "") ?? 0) + 1);
    expect(love).toBeLessThanOrEqual(0.4);
    expect(Math.max(...tops.values()) / fs.length).toBeLessThanOrEqual(0.4);
  }, 60_000);
});
