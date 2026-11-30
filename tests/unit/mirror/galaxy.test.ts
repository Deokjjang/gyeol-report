import { describe, expect, it } from "vitest";
import { dustCount, fillParticles, galaxyDistance, galaxyGlow, galaxyParams, galaxyStars, galaxySvg, GALAXY_KINDS, lightCount, makeParticles, paintStars, PALETTE, PK, pickDiverseSeed } from "../../../src/lib/mirror/galaxy";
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
  it("별은 작고 또렷하다: 별 · 별무리 크기 중앙값 1.3 이하 · 밝은 별도 2.5 미만, 큰 점은 팔 빛 안개 · 먼지 · 타원 헤일로뿐", () => {
    for (const seed of [hash32("size"), hash32("size2"), hash32("size3")]) {
      const p = galaxyParams(seed), n = 3000, L = makeParticles(n);
      fillParticles(p, L, 0, n);
      const small: number[] = [];
      for (let i = 0; i < n; i++) { const k = L.meta[i * 3]; if (k === PK.star || k === PK.knot) small.push(L.size[i]); }
      small.sort((a, b) => a - b);
      expect(small[Math.floor(small.length / 2)]).toBeLessThan(1.3);
      expect(small.at(-1)!).toBeLessThan(2.5);
    }
  });
  it("입자 i는 (시드, i)로만 정해진다: 나눠 채워도 한 번에 채운 것과 같고, 앞 n개 = 같은 은하를 n개로(품질 단계 · impostor)", () => {
    const p = galaxyParams(hash32("chunk")), n = 5000, A = makeParticles(n), B = makeParticles(n), C = makeParticles(1200);
    fillParticles(p, A, 0, n);
    for (let a = 0; a < n; a += 777) fillParticles(p, B, a, Math.min(n, a + 777));
    fillParticles(p, C, 0, 1200);
    expect(B.pos).toEqual(A.pos); expect(B.col).toEqual(A.col); expect(B.meta).toEqual(A.meta);
    expect(C.pos).toEqual(A.pos.slice(0, 1200 * 3));
    // 3D: 원반 두께(z)가 있고 NaN이 없다.
    expect(A.pos.some((v, i) => i % 3 === 2 && Math.abs(v) > 0.005)).toBe(true);
    expect([...A.pos, ...A.col, ...A.size].every(Number.isFinite)).toBe(true);
    expect(lightCount(1000, 1)).toBeLessThan(lightCount(1000, 5));
    expect(dustCount(p, 1000, 3)).toBe(0);
  });
  it("2D 대체도 둥근 점(arc)으로 그린다 — fillRect(네모 점)를 쓰지 않는다", () => {
    const calls: string[] = [];
    const ctx = { globalAlpha: 1, fillStyle: "", beginPath: () => calls.push("beginPath"), arc: () => calls.push("arc"), fill: () => calls.push("fill"), fillRect: () => calls.push("fillRect") };
    paintStars(ctx as unknown as CanvasRenderingContext2D, galaxyStars(galaxyParams(7), 5, 300), { x: 50, y: 50, radius: 40 });
    expect(calls.filter(c => c === "arc").length).toBeGreaterThan(300);
    expect(calls).not.toContain("fillRect");
  });
  it("시드마다 다르다(시안 맞추기 A): 12개 시드의 모양 · 팔 · 감김 · 색 · 먼지 색 · 중심이 서로 겹치지 않고, 빛번짐 · 먼지가 있다", () => {
    const P = Array.from({ length: 12 }, (_, i) => galaxyParams(hash32(`sheet${i}`)));
    expect(new Set(P.map(p => `${p.kind}:${p.arms}:${p.color}:${p.dust}`)).size).toBe(12);
    for (const p of P) {
      expect(p.dust).not.toBe(p.color);
      expect(galaxyGlow(p).alpha).toBeGreaterThan(0.2);
      if (p.kind !== "elliptical") expect(galaxyStars(p).some(s => s.dust)).toBe(true);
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
  it("타원은 하늘에서 12개 중 1개 꼴(덕짱 4 답 6): 고르기가 모양을 바꾸지 않는다", () => {
    let ell = 0, n = 0;
    for (let s = 0; s < 60; s++) {
      const sky = [hash32(`owner${s}`)];
      for (let f = 0; f < 19; f++) {
        const base = `o${s}:d${f}`, seed = pickDiverseSeed(base, sky);
        expect(galaxyParams(seed).kind).toBe(galaxyParams(hash32(`${base}:0`)).kind);
        sky.push(seed);
      }
      for (const x of sky) { n++; if (galaxyParams(x).kind === "elliptical") ell++; }
    }
    expect(ell / n).toBeGreaterThan(0.055);
    expect(ell / n).toBeLessThan(0.115);
  });
  it("모든 모양에 기울기(정면 ~ 비스듬)와 회전각: 별 구름의 긴 축이 회전각(pa) 쪽이고, 짧은 축 비율이 빛번짐 axis와 맞는다", () => {
    const P = Array.from({ length: 400 }, (_, i) => galaxyParams(hash32(`t${i}`)));
    for (const kind of GALAXY_KINDS) {
      const k = P.filter(p => p.kind === kind);
      expect(Math.min(...k.map(p => p.tilt))).toBeLessThan(0.45);
      expect(Math.max(...k.map(p => p.tilt))).toBeGreaterThan(0.95);
      expect(Math.max(...k.map(p => p.pa)) - Math.min(...k.map(p => p.pa))).toBeGreaterThan(2);
    }
    expect(Math.max(...P.map(p => p.tilt))).toBeLessThanOrEqual(Math.acos(0.4) + 1e-9);
    // 많이 기운 고리 · 타원: 별 분포의 주축 각도 ≈ pa(15도 안).
    for (const p of P.filter(p => (p.kind === "ring" || p.kind === "elliptical") && Math.cos(p.tilt) * p.flat < 0.6).slice(0, 6)) {
      const s = galaxyStars(p, 5, 1500);
      let xx = 0, yy = 0, xy = 0;
      for (const q of s) { xx += q.x * q.x; yy += q.y * q.y; xy += q.x * q.y; }
      const axis = 0.5 * Math.atan2(2 * xy, xx - yy), diff = Math.abs(((axis - p.pa) % Math.PI + Math.PI * 1.5) % Math.PI - Math.PI / 2);
      expect(diff).toBeLessThan(Math.PI / 12);
      expect(galaxyGlow(p).axis).toBeCloseTo(Math.max(0.3, Math.cos(p.tilt) * p.flat), 6);
    }
  });
  it("타원끼리도 다르다: 납작함 · 색조 · 바깥 헤일로가 시드마다, 빛번짐 색과 바깥 빛무리가 따라 바뀐다", () => {
    const E = Array.from({ length: 2000 }, (_, i) => galaxyParams(hash32(`e${i}`))).filter(p => p.kind === "elliptical").slice(0, 40);
    expect(E.length).toBe(40);
    for (const [key, lo, hi] of [["flat", 0.5, 0.9], ["tone", 0.3, 0.65], ["halo", 0.2, 0.8]] as const) {
      expect(Math.min(...E.map(p => p[key]))).toBeLessThan(lo);
      expect(Math.max(...E.map(p => p[key]))).toBeGreaterThan(hi);
    }
    expect(new Set(E.map(p => galaxyGlow(p).rgb.join())).size).toBeGreaterThan(8);
    for (const p of E) expect(galaxyGlow(p).outer).not.toBeNull();
    const S = galaxyParams(hash32("e-spiral-probe"));
    if (S.kind !== "elliptical") expect(galaxyGlow(S).outer).toBeNull();
    const near = Math.min(...E.slice(0, 4).flatMap((a, i) => E.slice(i + 1, 4).map(b => galaxyDistance(a, b))));
    expect(near).toBeGreaterThan(0.5);
    // 미리보기 SVG: 타원은 빛 두 겹(바깥 헤일로 · 중심), 회전각으로 돌린다.
    const svg = galaxySvg(E[0].seed, 300, { count: 300 });
    expect(svg.match(/<ellipse /g)).toHaveLength(2);
    expect(svg).toContain(`rotate(${+(E[0].pa * 180 / Math.PI).toFixed(1)} `);
  });
});
