import { describe, expect, it } from "vitest";
import { CENTER_TINT, dustCount, ELL_TINT, fillParticles, galaxyDistance, galaxyGlow, galaxyParams, galaxyStars, galaxySvg, FINAL_KINDS, lightCount, makeParticles, paintStars, PALETTE, PALETTE_C, PALETTE_L, PK, pickDiverseSeed, preGalaxy, preGalaxyCrosses } from "../../../src/lib/mirror/galaxy";
import { DISTANT_COLORS, SPIKE_BRIGHT, SPIKE_COUNT } from "../../../src/lib/mirror/render/starfield";
import { hash32 } from "../../../src/lib/mirror/hash";

describe("절차적 은하", () => {
  it("고정 랜덤: 같은 시드면 같은 은하 · 같은 별", () => {
    expect(galaxyParams(42)).toEqual(galaxyParams(42));
    expect(galaxyStars(galaxyParams(42))).toEqual(galaxyStars(galaxyParams(42)));
    expect(galaxyParams(42)).not.toEqual(galaxyParams(43));
  });
  it("완성 은하(85)는 은하로 읽히는 4종이 다 나오고 불규칙은 없다(R6 21.2 h — 비율은 넷의 비율 그대로), 단계가 오를수록 별이 많다", () => {
    const all = Array.from({ length: 2000 }, (_, i) => galaxyParams(hash32(`k${i}`)).kind), kinds = new Set(all);
    expect([...kinds].sort()).toEqual([...FINAL_KINDS].sort());
    const share = (k: string) => all.filter(x => x === k).length / all.length;
    expect(share("spiral")).toBeGreaterThan(0.38); expect(share("spiral")).toBeLessThan(0.52);
    expect(share("elliptical")).toBeGreaterThan(0.06); expect(share("elliptical")).toBeLessThan(0.14);
    const p = galaxyParams(7), counts = [1, 2, 3, 4, 5].map(s => galaxyStars(p, s).length);
    for (let i = 1; i < counts.length; i++) expect(counts[i]).toBeGreaterThan(counts[i - 1]);
  });
  it("팔레트 12색은 밝기가 고르다(상대 휘도 차 0.12 이하) · 형광 없음(채널 하나만 튀지 않음)", () => {
    const lum = PALETTE.map(([r, g, b]) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255);
    expect(Math.max(...lum) - Math.min(...lum)).toBeLessThan(0.12);
    expect(PALETTE).toHaveLength(12);
  });
  it("R7 22.5: 팔레트 진하기 0.12(R6 0.09) — 밝기 0.80 그대로, sRGB 밖 색상은 들어가는 데까지만 · 중심 물듦은 CENTER_TINT만큼 더", () => {
    // sRGB → OKLab 밝기 · 진하기(반올림 오차 여유).
    const okLC = ([r, g, b]: readonly number[]) => {
      const [R, G, B] = [r, g, b].map(v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
      const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B), s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
      const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
      return [L, Math.hypot(a, bb)];
    };
    const lc = PALETTE.map(okLC);
    for (const [L, C] of lc) { expect(L).toBeCloseTo(PALETTE_L, 1); expect(C).toBeLessThanOrEqual(PALETTE_C + 0.005); expect(C).toBeGreaterThan(0.09); }
    expect(lc.filter(([, C]) => C > PALETTE_C - 0.005).length).toBeGreaterThanOrEqual(8); // 대부분 0.12 그대로, 파랑 · 보라 쪽만 줄임
    const spiral = galaxyParams(Array.from({ length: 200 }, (_, i) => hash32(`tint${i}`)).find(s => galaxyParams(s).kind === "spiral")!);
    expect(spiral.tone).toBeLessThanOrEqual(0.15); // 모양 값(색조)은 R6 그대로 — 물듦은 그릴 때만 더한다
    const w = [255, 246, 232], want = w.map((v, i) => Math.round(v + (PALETTE[spiral.color][i] - v) * (CENTER_TINT + spiral.tone)));
    expect(galaxyGlow(spiral).rgb).toEqual(want);
    expect(ELL_TINT).toBeGreaterThan(0.12);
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
    // 하늘 · 카드 · 미리보기는 같은 계산: SVG 원 수 = 별 수(빛번짐 타원은 따로). 별은 원 + 원형 그라데이션(색마다 defs 하나 공용), 네모 없음(3장).
    const svg = galaxySvg(P[0].seed, 300, { count: 500 });
    expect(svg.match(/<circle /g)!.length).toBe(galaxyStars(P[0], 5, 500).length);
    expect(svg).not.toContain("<rect ");
    const grads = svg.match(/<radialGradient id="c\d+"/g)!.length, fills = new Set(svg.match(/url\(#c\d+\)/g));
    expect(grads).toBe(fills.size);
    expect(grads).toBeLessThan(80);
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
    for (const kind of FINAL_KINDS) {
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

describe("1 · 2단계 그림 · 타원 금색 · 배경 색(REDESIGN-01 7.3 · 7.4 · 7.5)", () => {
  const seeds = Array.from({ length: 40 }, (_, i) => hash32(`pre${i}`));
  it("1단계 「별」: 가운데 흰 심(입자 0) + 흰빛 + 팔레트 주색 후광, 반짝임 4~7초, 십자 하나(전체 길이 = 은하 지름 2)", () => {
    for (const seed of seeds) {
      const p = galaxyParams(seed), n = lightCount(3500, 1), b = makeParticles(n), pre = preGalaxy(p);
      fillParticles(p, b, 0, n, { stage: 1 });
      expect([b.pos[0], b.pos[1], b.pos[2]]).toEqual([0, 0, 0]);
      expect([b.col[0], b.col[1], b.col[2]].every(c => c === b.col[0])).toBe(true); // 흰 심
      expect(pre.period).toBeGreaterThanOrEqual(4); expect(pre.period).toBeLessThanOrEqual(7);
      let r = 0; for (let i = 0; i < n; i++) r = Math.max(r, Math.hypot(b.pos[i * 3], b.pos[i * 3 + 1], b.pos[i * 3 + 2]));
      expect(r).toBeLessThan(0.8); // 빛은 가운데, 끝까지 닿는 것은 십자
      const c = preGalaxyCrosses(p, 1);
      expect(c).toHaveLength(1); expect(c[0]).toMatchObject({ x: 0, y: 0, z: 0, size: 2, period: pre.period });
    }
  });
  it("2단계 「성단」: 별 40~80개(반지름 고르게 = 밀도 r⁻²) + 밝은 심 + 빛무리, 작은 십자 2~4개는 그 별 입자 자리", () => {
    for (const seed of seeds) {
      const p = galaxyParams(seed), pre = preGalaxy(p), n = lightCount(3500, 2), b = makeParticles(n);
      fillParticles(p, b, 0, n, { stage: 2 });
      expect(pre.stars).toBeGreaterThanOrEqual(40); expect(pre.stars).toBeLessThanOrEqual(80);
      const rad = Array.from({ length: pre.stars }, (_, k) => { const j = (k + 1) * 3; return Math.hypot(b.pos[j], b.pos[j + 1], b.pos[j + 2]); });
      expect(Math.max(...rad)).toBeLessThanOrEqual(0.85 + 1e-6);
      for (let k = 1; k <= pre.stars; k++) expect(b.meta[k * 3 + 2]).toBe(1); // 밝은 별(개수 보정 없이 또렷하게)
      const c = preGalaxyCrosses(p, 2);
      expect(c.length).toBeGreaterThanOrEqual(2); expect(c.length).toBeLessThanOrEqual(4);
      c.forEach((x, k) => { const j = (k + 1) * 3; expect([x.x, x.y, x.z]).toEqual([b.pos[j], b.pos[j + 1], b.pos[j + 2]]); expect(x.size).toBeLessThan(0.5); });
    }
    // 반지름이 고르게(r⁻² 밀도): 별 반지름 평균이 0.85의 절반 안팎.
    const all = seeds.flatMap(seed => { const p = galaxyParams(seed), pre = preGalaxy(p), b = makeParticles(pre.stars + 1); fillParticles(p, b, 0, pre.stars + 1, { stage: 2 }); return Array.from({ length: pre.stars }, (_, k) => Math.hypot(b.pos[(k + 1) * 3], b.pos[(k + 1) * 3 + 1], b.pos[(k + 1) * 3 + 2])); });
    expect(all.reduce((s, x) => s + x, 0) / all.length).toBeGreaterThan(0.38); expect(all.reduce((s, x) => s + x, 0) / all.length).toBeLessThan(0.5);
    expect(preGalaxyCrosses(galaxyParams(seeds[0]), 3)).toEqual([]);
  });
  it("타원은 금색(3,800~4,500K, 가운데만 흰 쪽): 몸통 입자 색이 빨강 ≥ 초록 ≥ 파랑, 분홍(파랑 > 초록) 없음, 빛번짐도 금색", () => {
    const E = Array.from({ length: 400 }, (_, i) => galaxyParams(hash32(`ell${i}`))).filter(p => p.kind === "elliptical").slice(0, 8);
    expect(E.length).toBeGreaterThan(3);
    for (const p of E) {
      const b = makeParticles(2000); fillParticles(p, b, 0, 2000);
      for (let i = 0; i < 2000; i++) { const [r, g, bl] = [b.col[i * 3], b.col[i * 3 + 1], b.col[i * 3 + 2]]; if (b.meta[i * 3 + 2] > 0) continue; expect(r).toBeGreaterThanOrEqual(g * 0.97); expect(g).toBeGreaterThanOrEqual(bl * 0.97); }
      const glow = galaxyGlow(p).rgb; expect(glow[0]).toBeGreaterThan(glow[2] + 40);
    }
  });
  it("배경(7.4): 먼 은하 색은 채도 0.35 이하 · 빨강~노랑 색상만(청록 · 초록 · 분홍 · 보라 없음), 장식 십자 4개 · 밝기 상한 0.85(친구 별 1.5의 60% 아래)", () => {
    for (const [r, g, b] of DISTANT_COLORS) {
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = mx ? (mx - mn) / mx : 0;
      expect(sat).toBeLessThanOrEqual(0.35);
      if (sat > 0.02) { expect(r).toBe(mx); expect(b).toBe(mn); } // 색상 0~60도(빨강 → 노랑)
    }
    expect(SPIKE_COUNT).toBe(4); expect(SPIKE_BRIGHT).toBeLessThan(0.6 * 1.5);
    expect(preGalaxyCrosses(galaxyParams(seeds[0]), 1)[0].gain).toBe(1.5);
  });
});
