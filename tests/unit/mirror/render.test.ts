import { describe, expect, it } from "vitest";
import { hash32, seededRandom } from "../../../src/lib/mirror/hash";
import {
  C_MIN_PX, CORE, FRAME, FRIEND_SCALE, friendRanks, GAP, GOLDEN_A, JITTER_A, JITTER_R, ME_GLOW, ME_RADIUS, mergeGroups, minGap, NEAR_MIN, R_100, REF_PX,
  shrinkFloor, SKY_AREA, SKY_MIN_D, skyFrame, skyLayout, skyTurn, slotRadius, SLOT_EARLY, SLOT_LATE_MAX, SLOT_LATE_MIN, STAGE_DRAW, stageDraw, sunflowerRho, TIER_SIZE, TIER_Z, tierDepth, DEPTH_SEP, type LayoutFriend,
} from "../../../src/lib/mirror/render/layout";
import { FrameMonitor, guessTier, settleTier, StartProbe, TIERS } from "../../../src/lib/mirror/render/quality";
import { cardText, friendsLine, kakaoFeed } from "../../../src/lib/mirror/card";
import * as THREE from "three";
import { Impostors } from "../../../src/lib/mirror/render/impostor";
import { minPointPx, TWINKLE } from "../../../src/lib/mirror/render/galaxyMesh";

/** 시험 하늘: 친밀도 · 싱크로율 · 답한 개수(17개씩)를 섞은 친구 n명(도착 순서). */
function sky(owner: number, n: number): LayoutFriend[] {
  const r = seededRandom(hash32(`sky:${owner}:${n}`));
  const close = Array.from({ length: n }, () => (r() < 0.3 ? 1 : r() < 0.6 ? 2 : 3) as 1 | 2 | 3), groups = mergeGroups(close);
  return Array.from({ length: n }, (_, i) => ({ key: `f${i}`, seed: hash32(`${owner}:${i}`), group: groups[i], agree: r() < 0.2 ? null : Math.round(40 + r() * 55), answered: 17 * (1 + Math.floor(Math.pow(r(), 3) * 5)) }));
}

describe("하늘 배치(REDESIGN-01 1.7 · 7.1 · 7.2 · 7.10 · 19.6 · R7 22.3 · 22.4)", () => {
  it("3명 미만 친밀도 묶음은 가장 가까운 무리에 합친다(1~2명 무리가 남지 않는다)", () => {
    expect(mergeGroups([1, 1, 1, 2, 3, 3, 3])).toEqual([0, 0, 0, 2, 2, 2, 2]); // 같은 거리면 큰 묶음 → 더 가까운 사이
    expect(mergeGroups([1, 2, 2, 2, 3])).toEqual([1, 1, 1, 1, 1]);
    expect(mergeGroups([1, 3])).toEqual([2, 2]);
    for (let s = 0; s < 200; s++) {
      const r = seededRandom(s), list = Array.from({ length: 1 + Math.floor(r() * 30) }, () => (1 + Math.floor(r() * 3)) as 1 | 2 | 3), g = mergeGroups(list);
      const sizes = [0, 1, 2].map(k => g.filter(x => x === k).length).filter(n => n > 0);
      if (list.length >= 3) for (const n of sizes) expect(n).toBeGreaterThanOrEqual(3);
      else expect(sizes).toHaveLength(1);
    }
  });
  it("순위(7.1): 답한 개수 → 싱크로율(없으면 맨 뒤) → 도착 순서", () => {
    const f = (answered: number, agree: number | null) => ({ key: "", seed: 1, answered, agree });
    expect(friendRanks([f(34, 50), f(51, null), f(34, 80), f(34, 50), f(17, 99)])).toEqual([2, 0, 1, 3, 4]);
  });
  it("크기 등급(7.1 · 11.0 · 19.6 · R7 22.4): 5명 이하 전원 S, 아니면 상위 3명 A · 4~15위 B · 나머지 C — R6 크기(A 0.4~0.5 · 7.1 비율 1.25배) × FRIEND_SCALE 1.4, 겹치면 max(14px, 하한 × 0.6)까지 줄어듦, A는 앞 · C는 뒤", () => {
    for (const n of [3, 5]) for (const p of skyLayout(7, sky(7, n)).friends) { expect(p.tier).toBe("S"); expect(p.ratio).toBeLessThanOrEqual(TIER_SIZE.S[1]); expect(p.ratio).toBeGreaterThanOrEqual(shrinkFloor("S") / ME_RADIUS - 1e-9); }
    expect(FRIEND_SCALE).toBe(1.4);
    expect(TIER_SIZE.A).toEqual([0.56, 0.7]); expect(TIER_SIZE.S).toEqual(TIER_SIZE.A);
    expect(TIER_SIZE.B[0] / (0.15 * FRIEND_SCALE)).toBeCloseTo(1.25, 3); expect(TIER_SIZE.C[1] / (0.11 * FRIEND_SCALE)).toBeCloseTo(1.25, 3);
    for (let o = 0; o < 10; o++) {
      const f = sky(o, 40), L = skyLayout(hash32(`t${o}`), f), rank = friendRanks(f);
      expect(L.friends.filter(p => p.tier === "A")).toHaveLength(3);
      expect(L.friends.filter(p => p.tier === "B")).toHaveLength(12);
      L.friends.forEach((p, i) => {
        expect(p.tier).toBe(rank[i] < 3 ? "A" : rank[i] < 15 ? "B" : "C");
        const [lo, hi] = TIER_SIZE[p.tier], [, zh] = TIER_Z[p.tier];
        expect(p.ratio).toBeGreaterThanOrEqual(Math.min(lo, shrinkFloor(p.tier) / ME_RADIUS) - 1e-9); expect(p.ratio).toBeLessThanOrEqual(hi);
        if (p.ratio < lo) expect(p.r).toBeGreaterThanOrEqual(shrinkFloor(p.tier) - 1e-9);
        expect(p.r).toBeCloseTo(Math.max(p.ratio * ME_RADIUS, p.tier === "C" ? C_MIN_PX / 2 / REF_PX : 0), 9);
        // 깊이는 등급 범위 위쪽을 넘지 않는다(겹침을 풀 때 작은 쪽을 뒤로만 민다).
        expect(p.z).toBeLessThanOrEqual(zh + 1e-9);
      });
      expect(Math.min(...L.friends.filter(p => p.tier === "A").map(p => p.z))).toBeGreaterThan(Math.max(...L.friends.filter(p => p.tier === "C").map(p => p.z)));
    }
    // 같은 등급 안에서는 큰 은하가 앞(작은 쪽이 뒤), 싱크로율이 높을수록 앞.
    expect(tierDepth("B", 0.9, 50, 0.5)).toBeGreaterThan(tierDepth("B", 0.2, 50, 0.5));
    expect(tierDepth("B", 0.5, 90, 0.5)).toBeGreaterThan(tierDepth("B", 0.5, 40, 0.5));
  });
  it("내 은하 = 가장 큰 친구 몫의 (2~2.5) ÷ FRIEND_SCALE배(19.6 · R7 22.4: 약 1.43~1.79배) — 1 · 3 · 5 · 6 · 10 · 40 · 100 · 120명, 자리를 옮기지 않고 크기만으로", () => {
    for (const n of [1, 3, 5, 6, 10, 40, 100, 120]) for (let o = 0; o < 40; o++) {
      const L = skyLayout(hash32(`d${o}`), sky(o + 500, n)), big = Math.max(...L.friends.map(p => p.r));
      expect(ME_RADIUS / big).toBeGreaterThanOrEqual(2 / FRIEND_SCALE - 1e-9); expect(ME_RADIUS / big).toBeLessThanOrEqual(2.5 / FRIEND_SCALE + 1e-9);
      expect(L.friends.filter(p => p.top)).toHaveLength(1);
    }
  });
  it("간격(7.2 · R7 22.3, 3D): 친구끼리 자리 간격 ≥ max(1.1 × 자리 반지름 합, NEAR_MIN × A 하한)(아주 드물게 0.95배까지) · 핵(반지름 × CORE)은 겹치지 않음, 그린 크기가 커져 겹치면 작은 쪽이 DEPTH_SEP 이상 뒤 — 내 은하와는 빛 둘레까지", () => {
    expect(minGap(0.5, 1, 0.2, -0.5)).toBeCloseTo(0.5 + 0.2 - 0.6 * 0.2, 9);
    expect(minGap(0.5, 1, 0.2, 0.2)).toBeCloseTo(1.1 * 0.7, 9);
    let pairs = 0;
    for (let o = 0; o < 12; o++) for (const n of [5, 40, 100, 120]) {
      const f = sky(o, n), L = skyLayout(hash32(`g${o}`), f);
      expect(skyLayout(hash32(`g${o}`), f)).toEqual(L);
      L.friends.forEach((a, i) => {
        expect(Math.hypot(a.x, a.y)).toBeGreaterThanOrEqual(GAP * (a.slot.r + ME_GLOW * ME_RADIUS) - 1e-9);
        expect(a.slot.z).toBe(0);
        for (let j = 0; j < i; j++) {
          const b = L.friends[j], d = Math.hypot(a.x - b.x, a.y - b.y); pairs++;
          expect(d).toBeGreaterThanOrEqual(0.95 * Math.max(GAP * (a.slot.r + b.slot.r), NEAR_MIN * TIER_SIZE.A[0] * ME_RADIUS));
          expect(d).toBeGreaterThanOrEqual(CORE * (a.r + b.r));
          if (d < GAP * (a.r + b.r)) expect(Math.abs(a.z - b.z)).toBeGreaterThanOrEqual(DEPTH_SEP - 1e-9);
        }
      });
    }
    expect(pairs).toBeGreaterThan(0);
  });
  it("겹침(11.0): 40 · 120명 하늘에서 작은 쪽 지름의 30% 넘게 겹치는 쌍의 중앙값 0 · 절반 넘게 가려지는 은하 0 — 최소 크기 max(14px, 등급 하한 × 0.6)", () => {
    for (const t of ["A", "B", "C", "S"] as const) expect(shrinkFloor(t)).toBeCloseTo(Math.max(TIER_SIZE[t][0] * 0.6 * ME_RADIUS, C_MIN_PX / 2 / REF_PX), 9);
    for (const n of [40, 120]) {
      const pairs: number[] = [];
      for (let o = 0; o < 40; o++) {
        const L = skyLayout(hash32(`ov${o}`), sky(o, n).slice(0, 100));
        let bad = 0;
        L.friends.forEach((a, i) => L.friends.slice(0, i).forEach(b => {
          const d = Math.hypot(a.x - b.x, a.y - b.y), small = a.r <= b.r ? a : b, big = small === a ? b : a, ov = (small.r + big.r - d) / (2 * small.r);
          if (ov > 0.3 + 1e-9) bad++;
          expect(d + small.r > big.r + 1e-9 && ov <= 0.5 + 1e-9).toBe(true);
        }));
        pairs.push(bad);
      }
      expect(pairs.sort((x, y) => x - y)[20]).toBe(0);
    }
  });
  it("자리 크기(7.10 · R7 22.4): 도착 1~5번째 SLOT_EARLY, 그 뒤 시드로 SLOT_LATE 범위 — 등급과 무관, × FRIEND_SCALE", () => {
    for (let k = 0; k < 5; k++) expect(slotRadius(k, Math.random())).toBeCloseTo(SLOT_EARLY * FRIEND_SCALE * ME_RADIUS, 9);
    expect(slotRadius(5, 0)).toBeCloseTo(SLOT_LATE_MIN * FRIEND_SCALE * ME_RADIUS, 9);
    expect(slotRadius(9, 1)).toBeCloseTo(SLOT_LATE_MAX * FRIEND_SCALE * ME_RADIUS, 9);
  });
  it("같은 구도(19.6 skyFrame): 내 은하 · 친구 몫 전부가 영역 안(여백 8%), 내 은하는 가로 가운데 — 친구가 많을수록 멀리서(배율이 작다), 5 · 40 · 120명", () => {
    const box = (fs: readonly { x: number; y: number; r: number }[], W: number, H: number, area: { top: number; bottom: number }) => {
      const f = skyFrame(fs, W, H, area), cy = f.coreY * H, m = FRAME.margin, T = area.top * H, B = area.bottom * H, top = T + m * (B - T), bot = B - m * (B - T);
      for (const p of [{ x: 0, y: 0, r: ME_RADIUS * FRAME.me / FRAME.friend }, ...fs]) {
        const r = Math.max(p.r * FRAME.friend * f.s, C_MIN_PX / 2), x = W / 2 + p.x * f.s, y = cy - p.y * f.s;
        expect(x - r).toBeGreaterThanOrEqual(m * W - 1e-6); expect(x + r).toBeLessThanOrEqual(W - m * W + 1e-6);
        expect(y - r).toBeGreaterThanOrEqual(top - 1e-6); expect(y + r).toBeLessThanOrEqual(bot + 1e-6);
      }
      return f.s;
    };
    for (let o = 0; o < 20; o++) {
      const s = [5, 40, 120].map(n => { const L = skyLayout(hash32(`b${o}`), sky(o, n).slice(0, 100)); box(L.friends, 1080, 1920, { top: 0.08, bottom: 0.66 }); return box(L.friends, 390, 844, SKY_AREA); });
      expect(s[0]).toBeGreaterThan(s[2]);
    }
    expect(skyFrame([], 390, 844, SKY_AREA).s * 2 * ME_RADIUS).toBeCloseTo(FRAME.maxD * 390, 6); // 친구 0명: 내 은하 지름 = 짧은 변의 45%
  });
  it("해바라기 자리(R7 22.3): 친구 k의 각 = 하늘 회전 + k × 황금각(137.5°) ± 12°, 거리 = ρ(k) ± 10%(ρ² = R_IN² + C · (k − 1), √k 따라 바깥으로 · 100번째 R_100) — 내 은하 빛 둘레 안이면 그 방향으로 밀어냄", () => {
    expect((GOLDEN_A * 180) / Math.PI).toBeCloseTo(137.508, 3);
    expect(sunflowerRho(100)).toBeCloseTo(R_100, 9);
    for (let k = 2; k < 150; k++) expect(sunflowerRho(k)).toBeGreaterThan(sunflowerRho(k - 1));
    // 고리 넓이가 고르게: ρ² 차이가 k에 따라 같다.
    expect(sunflowerRho(51) ** 2 - sunflowerRho(50) ** 2).toBeCloseTo(sunflowerRho(3) ** 2 - sunflowerRho(2) ** 2, 9);
    const wrap = (x: number) => Math.atan2(Math.sin(x), Math.cos(x));
    let jittered = 0, total = 0;
    for (let o = 0; o < 20; o++) {
      const owner = hash32(`sf${o}`), L = skyLayout(owner, sky(o, 120)), turn = skyTurn(owner);
      L.friends.forEach((p, i) => {
        const k = i + 1, da = wrap(Math.atan2(p.y, p.x) - (turn + k * GOLDEN_A)), rho = Math.hypot(p.x, p.y), clear = GAP * (p.slot.r + ME_GLOW * ME_RADIUS);
        expect(Math.abs(da)).toBeLessThanOrEqual(JITTER_A + 1e-9);
        if (rho > clear + 1e-9) { expect(rho).toBeGreaterThanOrEqual(sunflowerRho(k) * (1 - JITTER_R) - 1e-9); expect(rho).toBeLessThanOrEqual(sunflowerRho(k) * (1 + JITTER_R) + 1e-9); }
        else expect(rho).toBeCloseTo(clear, 9);
        total++; if (Math.abs(da) > 1e-6) jittered++;
      });
      // 100명 넘으면 같은 식으로 바깥에 이어 놓는다.
      for (const p of L.friends.slice(100)) expect(Math.hypot(p.x, p.y)).toBeGreaterThan(R_100 * (1 - JITTER_R));
    }
    expect(jittered / total).toBeGreaterThan(0.95); // 줄 맞춘 느낌 없음: 거의 모두 흔들린 자리
  });
  it("처음 화면(R6 21.10): 내 은하 지름 ≥ 화면 폭의 22% — 다 담지 못하면 바깥 친구 몇 명은 화면 밖(all = 핀치로 넓힐 끝), 내 은하는 영역 안 · 5 · 40 · 100명", () => {
    const W = 393, H = 852;
    for (let o = 0; o < 40; o++) for (const n of [5, 40, 100]) {
      const L = skyLayout(hash32(`m${o}`), sky(o, n)), f = skyFrame(L.friends.map(p => ({ x: p.x, y: p.y, r: Math.max(p.r, p.slot.r) })), W, H, { ...SKY_AREA, minD: SKY_MIN_D });
      expect((f.s * 2 * ME_RADIUS) / W).toBeGreaterThanOrEqual(0.22);
      expect(f.all).toBeLessThanOrEqual(f.s + 1e-9);
      const me = ME_RADIUS * FRAME.me * f.s, cy = f.coreY * H;
      expect(cy - me).toBeGreaterThanOrEqual(SKY_AREA.top * H - 1e-6); expect(cy + me).toBeLessThanOrEqual(SKY_AREA.bottom * H + 1e-6);
    }
  });
  it("4방향(R8 23.5 — 코드는 R7 22.3 그대로, 기준만 고침): 10~17명은 어느 방향도 0명이 아니고 한 방향 ≤ 50%, 18명 이상은 각 15~35%(18~31명은 하늘 95% 이상 — 시뮬레이션 5000개 최저 19명 96.5%, 32명부터 모두) · 평균 각 25% 안팎 · 100명 처음 화면 밖 평균 25% 이하", () => {
    const W = 393, H = 852, N = 60;
    const dirs = (fr: readonly { x: number; y: number }[]) => { const c = [0, 0, 0, 0]; for (const p of fr) c[Math.abs(p.y) >= Math.abs(p.x) ? (p.y > 0 ? 0 : 1) : p.x < 0 ? 2 : 3]++; return c.map(v => v / fr.length); };
    for (const n of [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 22, 25, 28, 31, 32, 40, 100]) {
      // 18~31명은 하늘마다 갈리는 띠라 300개로 센다(나머지는 60개).
      const M = n >= 18 && n <= 31 ? 300 : N, sum = [0, 0, 0, 0]; let off = 0, miss = 0;
      for (let o = 0; o < M; o++) {
        const L = skyLayout(hash32(`dir${o}`), sky(o, n)), d = dirs(L.friends);
        d.forEach((v, i) => { sum[i] += v / M; });
        if (n <= 17) { for (const v of d) expect(v, `${n}명`).toBeGreaterThan(0); expect(Math.max(...d), `${n}명`).toBeLessThanOrEqual(0.5); }
        else if (!d.every(v => v >= 0.15 - 1e-9 && v <= 0.35 + 1e-9)) miss++;
        if (n === 100) {
          const f = skyFrame(L.friends.map(p => ({ x: p.x, y: p.y, r: Math.max(p.r, p.slot.r) })), W, H, { ...SKY_AREA, minD: SKY_MIN_D }), cy = f.coreY * H;
          off += L.friends.filter(p => Math.abs(p.x * f.s) > W / 2 || cy - p.y * f.s < SKY_AREA.top * H || cy - p.y * f.s > H).length / 100 / N;
        }
      }
      if (n >= 32) expect(miss, `${n}명`).toBe(0); else if (n >= 18) expect(miss / M, `${n}명`).toBeLessThanOrEqual(0.05);
      for (const v of sum) { expect(v).toBeGreaterThan(0.2); expect(v).toBeLessThan(0.3); }
      if (n === 100) expect(off).toBeLessThanOrEqual(0.25); // 잰 값 약 22%(22.8-16 「약 25%면 된다」)
    }
  });
  it("34 단계 그린 크기(R8 23.3): 끝낸 단계 2만 STAGE_DRAW(0.33)배 — 자리 · 자리 크기 · 등급은 그대로, 간격 풀기가 바닥까지 다시 키우지 않는다, C 최소 14px는 지킨다", () => {
    expect(STAGE_DRAW).toEqual({ 2: 0.33 });
    for (const st of [0, 1, 3, 4, 5, null, undefined]) expect(stageDraw(st)).toBe(1);
    expect(stageDraw(2)).toBe(0.33);
    for (const n of [1, 3, 5, 12, 40, 100]) for (let o = 0; o < 4; o++) {
      const base = sky(o + 70, n), a = skyLayout(o + 70, base.map(f => ({ ...f, stage: 3 }))), b = skyLayout(o + 70, base.map((f, i) => ({ ...f, stage: i % 2 ? 3 : 2 })));
      b.friends.forEach((p, i) => {
        const q = a.friends[i];
        expect([p.x, p.y, p.slot, p.tier]).toEqual([q.x, q.y, q.slot, q.tier]);
        if (i % 2 === 0) expect(p.r).toBeLessThanOrEqual(Math.max(TIER_SIZE[p.tier][1] * 0.33 * ME_RADIUS, p.tier === "C" ? C_MIN_PX / 2 / REF_PX : 0) + 1e-9);
        if (p.tier === "C") expect(p.r).toBeGreaterThanOrEqual(C_MIN_PX / 2 / REF_PX - 1e-9);
      });
    }
    // 한 명뿐인 하늘(S 등급): 34의 배치 지름 = 내 은하의 (0.56~0.70) × 0.33 = 0.18~0.23배.
    for (let o = 0; o < 20; o++) { const r = skyLayout(o, [{ key: "a", seed: hash32(`one${o}`), answered: 34, stage: 2 }]).friends[0].r / ME_RADIUS; expect(r).toBeGreaterThanOrEqual(0.56 * 0.33 - 1e-6); expect(r).toBeLessThanOrEqual(0.7 * 0.33 + 1e-6); }
  });
  it("새 친구가 와도 기존 은하 자리 · 자리 크기는 그대로(R7 22.3: 친구를 하나씩 1 → 120명 더해도 앞 친구 자리 변화 0) — 지금 크기 · 깊이(등급)만 바뀔 수 있다", () => {
    const f = sky(22, 60), a = skyLayout(22, f.slice(0, 40)), b = skyLayout(22, f);
    b.friends.slice(0, 40).forEach((p, i) => { const q = a.friends[i]; expect([p.x, p.y, p.slot]).toEqual([q.x, q.y, q.slot]); });
    for (let o = 0; o < 3; o++) {
      const all = sky(o + 40, 120);
      let prev = skyLayout(hash32(`add${o}`), all.slice(0, 1)).friends;
      for (let n = 2; n <= 120; n++) {
        const next = skyLayout(hash32(`add${o}`), all.slice(0, n)).friends;
        prev.forEach((q, i) => expect([next[i].x, next[i].y]).toEqual([q.x, q.y]));
        prev = next;
      }
    }
  });
  it("자리 고정(7.10): 앞 친구의 답 수 · 싱크로율을 바꿔 다시 배치해도 모든 친구의 자리 이동 0 — 크기 · 깊이만 바뀐다", () => {
    for (const n of [5, 40, 120]) for (let o = 0; o < 8; o++) {
      const f = sky(o, n), base = skyLayout(hash32(`fix${o}`), f);
      const changed = f.map((x, i) => (i < 3 ? { ...x, answered: i === 0 ? 85 : 17, agree: i === 1 ? null : i === 2 ? 99 : 10 } : i === n - 1 ? { ...x, answered: 85, agree: 95 } : x));
      const after = skyLayout(hash32(`fix${o}`), changed);
      after.friends.forEach((p, i) => expect([p.x, p.y]).toEqual([base.friends[i].x, base.friends[i].y]));
      if (n > 5) expect(after.friends.some((p, i) => p.tier !== base.friends[i].tier)).toBe(true);
    }
  });
  it("싱크로율은 자리에 들어가지 않는다(7.10) — 같은 등급 안 깊이만 앞으로(1.7)", () => {
    const f = sky(3, 30), a = skyLayout(5, f), b = skyLayout(5, f.map(x => ({ ...x, agree: null })));
    a.friends.forEach((p, i) => expect([p.x, p.y]).toEqual([b.friends[i].x, b.friends[i].y]));
    expect(tierDepth("C", 0.5, 95, 0.5)).toBeGreaterThan(tierDepth("C", 0.5, null, 0.5));
  });
});

describe("성능 단계(REDESIGN-01 1.9)", () => {
  it("단계별 값: DPR 상한 2 · 1.5 · 1, 블룸 전체 · 절반 · 끔, 내 은하 60k · 30k · 12k, 가까운 친구 8k · 4k · 2k, impostor 320 · 256 · 168(R7 22.4 — 가장 큰 구운 그림 120px × 1.3 × DPR이 칸 안)", () => {
    expect([TIERS.high.dpr, TIERS.mid.dpr, TIERS.low.dpr]).toEqual([2, 1.5, 1]);
    expect([TIERS.high.bloom, TIERS.mid.bloom, TIERS.low.bloom]).toEqual([1, 0.5, 0]);
    expect([TIERS.high.me, TIERS.mid.me, TIERS.low.me]).toEqual([60000, 30000, 12000]);
    expect([TIERS.high.near, TIERS.mid.near, TIERS.low.near]).toEqual([8000, 4000, 2000]);
    expect([TIERS.high.tile, TIERS.mid.tile, TIERS.low.tile]).toEqual([320, 256, 168]);
    for (const t of [TIERS.high, TIERS.mid, TIERS.low]) expect(120 * 1.3 * t.dpr).toBeLessThanOrEqual(t.tile - 6);
    expect(TIERS.low.motion).toBe(false);
  });
  it("처음 단계(R6 21.2 f): 아이폰(Apple GPU)은 맥과 같은 high · 2초 평균 40ms(25fps) 넘으면 한 단계, 60ms 넘으면 두 단계 — 30fps(저전력 모드 33.3ms)는 내리지 않음", () => {
    expect(guessTier("Google SwiftShader")).toBe("low");
    expect(guessTier("ANGLE (Apple, ANGLE Metal Renderer: Apple M5 Pro)")).toBe("high");
    expect(guessTier("Apple GPU", { mobile: true, cores: 6, memory: undefined })).toBe("high");
    expect(guessTier("Adreno (TM) 740", { mobile: true })).toBe("mid");
    expect(settleTier("high", 16.7)).toBe("high");
    expect(settleTier("high", 33.3)).toBe("high");
    expect(settleTier("high", 45)).toBe("mid");
    expect(settleTier("high", 70)).toBe("low");
    expect(settleTier("mid", 10)).toBe("mid");
    const p = new StartProbe();
    let got: number | null = null;
    for (let i = 0; i < 200 && got === null; i++) got = p.push(16);
    expect(got).toBeCloseTo(16, 5);
  });
  it("실행 중: 3초 이동 평균이 25fps 아래면 한 번 내림 신호, 60fps · 30fps(저전력 모드)에서는 없음", () => {
    const m = new FrameMonitor();
    expect(Array.from({ length: 400 }, () => m.push(16.7)).some(Boolean)).toBe(false);
    const capped = new FrameMonitor();
    expect(Array.from({ length: 400 }, () => capped.push(33.3)).some(Boolean)).toBe(false);
    const slow = new FrameMonitor(), hits = Array.from({ length: 200 }, () => slow.push(50));
    expect(hits.filter(Boolean).length).toBeGreaterThanOrEqual(1);
    expect(hits.findIndex(Boolean)).toBeGreaterThanOrEqual(58);
  });
});

describe("같은 데이터 = 같은 모양(R6 21.2 a · c · f)", () => {
  it("구운 그림(impostor)의 n은 처음 둘 때부터 그 몫의 사다리 n — 칸 번호가 아니다(원인 표 증상 1 · 3 · 4)", () => {
    const renderer = { getRenderTarget: () => null, setRenderTarget() {}, setClearColor() {}, clear() {} } as unknown as ConstructorParameters<typeof Impostors>[1];
    const imp = new Impostors(THREE, renderer, 128, 100), ns = [85, 17, 51, 34, 68, 85, 17, 0];
    ns.forEach((n, i) => imp.set(`k${i}`, 1000 + i, n, { x: 0, y: 0, z: 0 }, 1));
    const slots = (imp as unknown as { slots: Map<string, { n: number; index: number }> }).slots;
    expect(ns.map((_, i) => slots.get(`k${i}`)!.n)).toEqual(ns);
    expect(ns.map((_, i) => slots.get(`k${i}`)!.index)).toEqual(ns.map((_, i) => i));
  });
  it("점 최소 지름은 화면 배율을 따른다(CSS 0.75px, 최소 1 버퍼 px) · 반짝임은 0.12로 작게", () => {
    expect(minPointPx(2)).toBe(1.5); expect(minPointPx(1)).toBe(1); expect(minPointPx(3)).toBe(2.25);
    expect(TWINKLE).toBeLessThanOrEqual(0.15);
  });
});

describe("공유 카드 글자(REDESIGN-01 2장)", () => {
  it("카카오톡 공유(21.5): 링크 미리보기와 같은 제목 · 설명 · 1200×630 그림, 단추 「답하러 가기」 — 카드 · 단추 모두 내 링크", () => {
    const url = "https://gyeolreport.com/@minji.k", image = "https://gyeolreport.com/api/mirror/og/minji.k?v=abc";
    const f = kakaoFeed({ name: "민지", line: null, url, image });
    expect(f.content.title).toBe("민지는 어떤 사람일까?"); expect(f.content.description).toBe("질문 17개 · 2분 · 이름은 남지 않아요");
    expect([f.content.imageUrl, f.content.imageWidth, f.content.imageHeight]).toEqual([image, 1200, 630]);
    expect(f.buttons).toEqual([{ title: "답하러 가기", link: { mobileWebUrl: url, webUrl: url } }]); expect(f.content.link.webUrl).toBe(url);
    expect(kakaoFeed({ name: "덕민", line: "  나는 어떤 사람이야?  ", url, image }).content).toMatchObject({ title: "덕민은 어떤 사람일까?", description: "나는 어떤 사람이야?" });
  });
  const base = { handle: "minji.k", showCount: true, line: null };
  it("친구 답 17개 전: 「내가 본 나」(26, 흐림) · 이름(56, 2줄) · 한마디(34) · 주소(26)", () => {
    const t = cardText({ ...base, state: { selfName: "설명은 세 줄까지만 듣는 몽상가", othersName: null, agreement: null, friends: 0 } });
    expect(t.stage).toBe("self");
    expect(t.blocks.map(b => [b.role, b.size, b.tone])).toEqual([["label", 26, "dim"], ["name", 56, "main"], ["line", 34, "main"], ["link", 26, "sub"]]);
    expect(t.blocks[1].lines).toBe(2);
    expect(t.blocks.at(-1)!.text).toBe("gyeolreport.com/@minji.k");
  });
  it("17~85개 전: 「싱크로율」(26) · 71%(168, 큰 글자 하나) · 「내가 본 나」 이름 한 줄(38) · 친구 수(30) · 한마디 · 주소", () => {
    const t = cardText({ ...base, state: { selfName: "몽상가", othersName: null, agreement: 71, friends: 100 } });
    expect(t.stage).toBe("sync");
    expect(t.blocks.map(b => [b.role, b.size])).toEqual([["label", 26], ["sync", 168], ["self", 38], ["count", 30], ["line", 34], ["link", 26]]);
    expect(t.blocks[0].text).toBe("싱크로율"); expect(t.blocks[1].text).toBe("71%"); expect(t.blocks[2].lines).toBe(1); expect(t.blocks[2].prefix?.text).toBe("내가 본 나");
    expect(t.blocks[3].text).toBe(friendsLine(100)); expect(friendsLine(100)).toBe("친구 100명이 그린 내 하늘");
    expect(t.blocks.filter(b => b.size >= 80)).toHaveLength(1);
  });
  it("85개(비교 열림): 내가 본 나 이름(44) · 남이 본 나 이름(44) · 71% 싱크로율(80) · 친구 수 · 한마디 · 주소, 스위치 끄면 친구 수 없음", () => {
    const t = cardText({ ...base, showCount: false, state: { selfName: "몽상가", othersName: "산책자", agreement: 71, friends: 3 } });
    expect(t.stage).toBe("compare");
    expect(t.blocks.map(b => [b.role, b.size, b.text])).toEqual([["label", 26, "내가 본 나"], ["name", 44, "몽상가"], ["label", 26, "남이 본 나"], ["name", 44, "산책자"], ["sync", 80, "71%"], ["line", 34, "나는 어떤 사람이야?"], ["link", 26, "gyeolreport.com/@minji.k"]]);
    expect(t.blocks[4].suffix?.text).toBe("싱크로율");
    expect(t.blocks.every(b => b.gap % 8 === 0)).toBe(true);
  });
});
