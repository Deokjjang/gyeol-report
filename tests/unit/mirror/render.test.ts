import { describe, expect, it } from "vitest";
import { hash32, seededRandom } from "../../../src/lib/mirror/hash";
import {
  C_MIN_PX, clusterCenters, FRAME, friendRanks, GAP, GROUP_GAP_A, ME_GLOW, ME_RADIUS, mergeGroups, minGap, NEAR_MIN, nnCV, REF_PX,
  shrinkFloor, SKY_AREA, skyFrame, skyLayout, slotRadius, SLOT_EARLY, SLOT_LATE_MAX, SLOT_LATE_MIN, TIER_SIZE, TIER_Z, tierDepth, DEPTH_SEP, type LayoutFriend,
} from "../../../src/lib/mirror/render/layout";
import { FrameMonitor, guessTier, settleTier, StartProbe, TIERS } from "../../../src/lib/mirror/render/quality";
import { cardText, friendsLine } from "../../../src/lib/mirror/card";

/** 시험 하늘: 친밀도 · 싱크로율 · 답한 개수(17개씩)를 섞은 친구 n명(도착 순서). */
function sky(owner: number, n: number): LayoutFriend[] {
  const r = seededRandom(hash32(`sky:${owner}:${n}`));
  const close = Array.from({ length: n }, () => (r() < 0.3 ? 1 : r() < 0.6 ? 2 : 3) as 1 | 2 | 3), groups = mergeGroups(close);
  return Array.from({ length: n }, (_, i) => ({ key: `f${i}`, seed: hash32(`${owner}:${i}`), group: groups[i], agree: r() < 0.2 ? null : Math.round(40 + r() * 55), answered: 17 * (1 + Math.floor(Math.pow(r(), 3) * 5)) }));
}

describe("하늘 배치(REDESIGN-01 1.7 · 7.1 · 7.2 · 7.10 · 19.6)", () => {
  it("무리 방향(19.6): 늘 3개, 서로 GROUP_GAP_A(막히면 0.9배) 이상 벌어진 방향(세로 쏠림) · 고리 없음, 깊이 쏠림 0~1, 주인 시드로 고정", () => {
    const gap = (a: number, b: number) => { const d = Math.abs(a - b) % (2 * Math.PI); return Math.min(d, 2 * Math.PI - d); };
    for (let o = 0; o < 40; o++) {
      const c = clusterCenters(hash32(`o${o}`));
      expect(c).toHaveLength(3);
      for (const p of c) { expect(p.depth).toBeGreaterThanOrEqual(0); expect(p.depth).toBeLessThanOrEqual(1); expect(Math.atan2(p.y, p.x)).toBeCloseTo(p.a, 9); }
      for (let i = 0; i < 3; i++) for (let j = 0; j < i; j++) expect(gap(c[i].a, c[j].a)).toBeGreaterThanOrEqual(0.9 * GROUP_GAP_A - 1e-9); // 막히면 10%씩 푼다(재 본 2000명 중 최소 0.9배)
      expect(clusterCenters(hash32(`o${o}`))).toEqual(c);
    }
  });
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
  it("크기 등급(7.1 · 11.0 · 19.6): 5명 이하 전원 S 0.4~0.5·D, 아니면 상위 3명 A 0.4~0.5 · 4~15위 B · 나머지 C(등급 비율 그대로 1.25배) — 겹치면 max(14px, 하한 × 0.6)까지 줄어듦, A는 앞 · C는 뒤", () => {
    for (const n of [3, 5]) for (const p of skyLayout(7, sky(7, n)).friends) { expect(p.tier).toBe("S"); expect(p.ratio).toBeLessThanOrEqual(0.5); expect(p.ratio).toBeGreaterThanOrEqual(shrinkFloor("S") / ME_RADIUS - 1e-9); }
    expect(TIER_SIZE.A).toEqual([0.4, 0.5]); expect(TIER_SIZE.S).toEqual([0.4, 0.5]); expect(TIER_SIZE.B[0] / 0.15).toBeCloseTo(1.25, 9); expect(TIER_SIZE.C[1] / 0.11).toBeCloseTo(1.25, 9);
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
  it("내 은하 = 가장 큰 친구 몫의 2~2.5배(19.6) — 1 · 3 · 5 · 6 · 10 · 40 · 100 · 120명, 자리를 옮기지 않고 크기만으로", () => {
    for (const n of [1, 3, 5, 6, 10, 40, 100, 120]) for (let o = 0; o < 40; o++) {
      const L = skyLayout(hash32(`d${o}`), sky(o + 500, n)), big = Math.max(...L.friends.map(p => p.r));
      expect(ME_RADIUS / big).toBeGreaterThanOrEqual(2 - 1e-9); expect(ME_RADIUS / big).toBeLessThanOrEqual(2.5 + 1e-9);
      expect(L.friends.filter(p => p.top)).toHaveLength(1);
    }
  });
  it("간격(7.2 · 19.6, 3D): 자리 잡을 때 고정 자리 크기로 1.1 × 반지름 합(그리고 중심끼리 A 하한 × NEAR_MIN 이상), 그린 크기가 커져 겹치면 작은 쪽이 DEPTH_SEP 이상 뒤 — 내 은하와는 빛 둘레까지", () => {
    expect(minGap(0.5, 1, 0.2, -0.5)).toBeCloseTo(0.5 + 0.2 - 0.6 * 0.2, 9);
    expect(minGap(0.5, 1, 0.2, 0.2)).toBeCloseTo(1.1 * 0.7, 9);
    let glowMiss = 0, pairs = 0;
    for (let o = 0; o < 12; o++) for (const n of [5, 40, 100]) {
      const f = sky(o, n), L = skyLayout(hash32(`g${o}`), f);
      expect(skyLayout(hash32(`g${o}`), f)).toEqual(L);
      L.friends.forEach((a, i) => {
        const d0 = Math.hypot(a.x, a.y);
        expect(d0).toBeGreaterThanOrEqual(GAP * (a.slot.r + ME_RADIUS) - 1e-9);
        if (d0 < GAP * (a.slot.r + ME_GLOW * ME_RADIUS) - 1e-9) glowMiss++;
        expect(a.slot.z).toBe(0);
        for (let j = 0; j < i; j++) {
          const b = L.friends[j], d = Math.hypot(a.x - b.x, a.y - b.y); pairs++;
          expect(d).toBeGreaterThanOrEqual(Math.max(GAP * (a.slot.r + b.slot.r), NEAR_MIN * TIER_SIZE.A[0] * ME_RADIUS) - 1e-9);
          if (d < GAP * (a.r + b.r)) expect(Math.abs(a.z - b.z)).toBeGreaterThanOrEqual(DEPTH_SEP - 1e-9);
        }
      });
    }
    expect(pairs).toBeGreaterThan(0);
    expect(glowMiss).toBeLessThanOrEqual(3); // 하늘이 꽉 찼을 때만 내 은하 반지름까지로 푼다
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
  it("자리 크기(7.10): 도착 1~5번째 SLOT_EARLY, 그 뒤 시드로 SLOT_LATE 범위 — 등급과 무관", () => {
    for (let k = 0; k < 5; k++) expect(slotRadius(k, Math.random())).toBeCloseTo(SLOT_EARLY * ME_RADIUS, 9);
    expect(slotRadius(5, 0)).toBeCloseTo(SLOT_LATE_MIN * ME_RADIUS, 9);
    expect(slotRadius(9, 1)).toBeCloseTo(SLOT_LATE_MAX * ME_RADIUS, 9);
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
  it("자연스러운 흩어짐(19.6): 고리가 아니라 가운데에서 멀어질수록 드문드문 — 40 · 100명 하늘의 반지름 띠별 밀도가 가장 붐비는 띠 바깥으로 줄어든다", () => {
    for (const n of [40, 100]) {
      const bins = new Array(10).fill(0);
      for (let o = 0; o < 30; o++) for (const p of skyLayout(hash32(`r${o}`), sky(o, n)).friends) bins[Math.min(9, Math.floor(Math.hypot(p.x, p.y)))]++;
      const dens = bins.map((b, i) => b / (Math.PI * ((i + 1) ** 2 - i ** 2))), peak = dens.indexOf(Math.max(...dens));
      for (let i = peak + 1; i < 8; i++) expect(dens[i]).toBeLessThanOrEqual(dens[i - 1] + 1e-9);
      expect(peak).toBeLessThanOrEqual(3);
    }
  });
  it("새 친구가 와도 기존 은하 자리 · 자리 크기는 그대로(새 은하만 빈 자리를 찾는다) — 지금 크기 · 깊이(등급)만 바뀔 수 있다", () => {
    const f = sky(22, 60), a = skyLayout(22, f.slice(0, 40)), b = skyLayout(22, f);
    b.friends.slice(0, 40).forEach((p, i) => { const q = a.friends[i]; expect([p.x, p.y, p.slot]).toEqual([q.x, q.y, q.slot]); });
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
  it("최근접 이웃 거리 변동계수(CV, 내 은하 면 = 기본 틀 화면 자리) 중앙값 5 · 40명 ≥ 0.45 · 120명 ≥ 0.4(그리는 건 100), 보겔 나선은 약 0.1", () => {
    const vogel = Array.from({ length: 101 }, (_, i) => { const k = i, a = k * 2.39996323, rad = 2.9 * Math.sqrt(k) + (k ? 2.9 * 0.55 : 0); return { x: Math.cos(a) * rad, y: Math.sin(a) * rad * 0.82 }; });
    expect(nnCV(vogel)).toBeLessThan(0.25);
    // 19.6(2~2.5배 · 중심 최소 거리) 뒤 잰 값(R5 보고서): 5 · 40명 중앙값 0.48 · 0.54, 120명(그리는 100)은 중앙값 0.43~0.48이고 하늘 절반 남짓이 0.45 아래 — PARTIAL로 보고.
    for (const [n, med, miss] of [[5, 0.45, 12], [40, 0.45, 15], [120, 0.4, 36]] as const) {
      const cvs = Array.from({ length: 60 }, (_, o) => { const L = skyLayout(hash32(`cv${o}`), sky(o, n).slice(0, 100)); return nnCV([L.me, ...L.friends]); }).sort((x, y) => x - y);
      expect(cvs[30]).toBeGreaterThanOrEqual(med);
      expect(cvs.filter(x => x < 0.45).length).toBeLessThanOrEqual(miss);
    }
  });
  it("싱크로율은 자리에 들어가지 않는다(7.10) — 같은 등급 안 깊이만 앞으로(1.7)", () => {
    const f = sky(3, 30), a = skyLayout(5, f), b = skyLayout(5, f.map(x => ({ ...x, agree: null })));
    a.friends.forEach((p, i) => expect([p.x, p.y]).toEqual([b.friends[i].x, b.friends[i].y]));
    expect(tierDepth("C", 0.5, 95, 0.5)).toBeGreaterThan(tierDepth("C", 0.5, null, 0.5));
  });
});

describe("성능 단계(REDESIGN-01 1.9)", () => {
  it("단계별 값: DPR 상한 2 · 1.5 · 1, 블룸 전체 · 절반 · 끔, 내 은하 60k · 30k · 12k, 가까운 친구 8k · 4k · 2k, impostor 256 · 192 · 128", () => {
    expect([TIERS.high.dpr, TIERS.mid.dpr, TIERS.low.dpr]).toEqual([2, 1.5, 1]);
    expect([TIERS.high.bloom, TIERS.mid.bloom, TIERS.low.bloom]).toEqual([1, 0.5, 0]);
    expect([TIERS.high.me, TIERS.mid.me, TIERS.low.me]).toEqual([60000, 30000, 12000]);
    expect([TIERS.high.near, TIERS.mid.near, TIERS.low.near]).toEqual([8000, 4000, 2000]);
    expect([TIERS.high.tile, TIERS.mid.tile, TIERS.low.tile]).toEqual([256, 192, 128]);
    expect(TIERS.low.motion).toBe(false);
  });
  it("처음 단계: GPU 짐작 + 2초 평균(20ms 넘으면 한 단계, 33ms 넘으면 두 단계 내림, 올리지 않음)", () => {
    expect(guessTier("Google SwiftShader")).toBe("low");
    expect(guessTier("ANGLE (Apple, ANGLE Metal Renderer: Apple M5 Pro)")).toBe("high");
    expect(guessTier("Apple GPU", { mobile: true })).toBe("mid");
    expect(settleTier("high", 16.7)).toBe("high");
    expect(settleTier("high", 25)).toBe("mid");
    expect(settleTier("high", 40)).toBe("low");
    expect(settleTier("mid", 10)).toBe("mid");
    const p = new StartProbe();
    let got: number | null = null;
    for (let i = 0; i < 200 && got === null; i++) got = p.push(16);
    expect(got).toBeCloseTo(16, 5);
  });
  it("실행 중: 3초 이동 평균이 50fps 아래면 한 번 내림 신호, 60fps에서는 없음", () => {
    const m = new FrameMonitor();
    expect(Array.from({ length: 400 }, () => m.push(16.7)).some(Boolean)).toBe(false);
    const slow = new FrameMonitor(), hits = Array.from({ length: 200 }, () => slow.push(25));
    expect(hits.filter(Boolean).length).toBeGreaterThanOrEqual(1);
    expect(hits.findIndex(Boolean)).toBeGreaterThanOrEqual(115);
  });
});

describe("공유 카드 글자(REDESIGN-01 2장)", () => {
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
