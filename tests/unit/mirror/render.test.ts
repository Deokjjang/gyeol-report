import { describe, expect, it } from "vitest";
import { hash32, seededRandom } from "../../../src/lib/mirror/hash";
import {
  BOUND_X, BOUND_Y, C_MIN_PX, cardFit, clusterCenters, CLUSTER_GAP, friendRanks, GAP, inBound, ME_GLOW, ME_RADIUS, mergeGroups, minGap, nnCV, REF_PX, RING_MAX, RING_MIN, RING_X,
  shrinkFloor, skyLayout, slotRadius, SLOT_EARLY, SLOT_LATE_MAX, SLOT_LATE_MIN, TIER_SIZE, TIER_Z, tierDepth, DEPTH_SEP, type LayoutFriend,
} from "../../../src/lib/mirror/render/layout";
import { FrameMonitor, guessTier, settleTier, StartProbe, TIERS } from "../../../src/lib/mirror/render/quality";
import { cardText, friendsLine } from "../../../src/lib/mirror/card";

/** 시험 하늘: 친밀도 · 싱크로율 · 답한 개수(17개씩)를 섞은 친구 n명(도착 순서). */
function sky(owner: number, n: number): LayoutFriend[] {
  const r = seededRandom(hash32(`sky:${owner}:${n}`));
  const close = Array.from({ length: n }, () => (r() < 0.3 ? 1 : r() < 0.6 ? 2 : 3) as 1 | 2 | 3), groups = mergeGroups(close);
  return Array.from({ length: n }, (_, i) => ({ key: `f${i}`, seed: hash32(`${owner}:${i}`), group: groups[i], agree: r() < 0.2 ? null : Math.round(40 + r() * 55), answered: 17 * (1 + Math.floor(Math.pow(r(), 3) * 5)) }));
}
const CARD_ASPECT = (0.58 * 1920) / 1080;

describe("하늘 배치(REDESIGN-01 1.7 · 7.1 · 7.2 · 7.10)", () => {
  it("무리 중심: 원환(가로 RING_X배) 반지름 RING_MIN~RING_MAX 위, 서로 CLUSTER_GAP 이상, 깊이 쏠림 0~1, 주인 시드로 고정", () => {
    for (let o = 0; o < 40; o++) {
      const c = clusterCenters(hash32(`o${o}`));
      expect(c).toHaveLength(3);
      for (const p of c) {
        const rad = Math.hypot(p.x / RING_X, p.y);
        expect(rad).toBeGreaterThanOrEqual(RING_MIN - 1e-9); expect(rad).toBeLessThanOrEqual(RING_MAX + 1e-9);
        expect(p.depth).toBeGreaterThanOrEqual(0); expect(p.depth).toBeLessThanOrEqual(1);
      }
      for (let i = 0; i < 3; i++) for (let j = 0; j < i; j++) expect(Math.hypot(c[i].x - c[j].x, c[i].y - c[j].y)).toBeGreaterThanOrEqual(CLUSTER_GAP);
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
  it("크기 등급(7.1 · 11.0): 5명 이하 전원 0.28~0.36·D, 아니면 상위 3명 A 0.32~0.40 · 4~15위 B 0.15~0.22 · 나머지 C 0.07~0.11(14px 이상) — 겹치면 max(14px, 하한 × 0.6)까지 줄어듦, A는 앞 · C는 뒤", () => {
    for (const n of [3, 5]) for (const p of skyLayout(7, sky(7, n)).friends) { expect(p.tier).toBe("S"); expect(p.ratio).toBeGreaterThanOrEqual(0.28); expect(p.ratio).toBeLessThanOrEqual(0.36); }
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
  it("간격(7.2, 3D): 자리 잡을 때 고정 자리 크기로 1.1 × 반지름 합, 그린 크기가 커져 겹치면 작은 쪽이 DEPTH_SEP 이상 뒤 — 내 은하와는 빛 둘레까지", () => {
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
          expect(d).toBeGreaterThanOrEqual(GAP * (a.slot.r + b.slot.r) - 1e-9);
          if (d < GAP * (a.r + b.r)) expect(Math.abs(a.z - b.z)).toBeGreaterThanOrEqual(DEPTH_SEP - 1e-9);
        }
      });
    }
    expect(pairs).toBeGreaterThan(0);
    expect(glowMiss).toBeLessThanOrEqual(3); // 하늘이 꽉 찼을 때만 내 은하 반지름까지로 푼다
  });
  it("겹침(11.0): 40 · 120명 하늘에서 작은 쪽 지름의 30% 넘게 겹치는 쌍의 중앙값 0 · 절반 넘게 가려지는 은하 0 — 최소 크기 max(14px, 등급 하한 × 0.6)", () => {
    expect(shrinkFloor("A")).toBeCloseTo(0.32 * 0.6 * ME_RADIUS, 9);
    expect(shrinkFloor("C")).toBeCloseTo(C_MIN_PX / 2 / REF_PX, 9);
    expect(shrinkFloor("B")).toBeCloseTo(Math.max(0.15 * 0.6 * ME_RADIUS, C_MIN_PX / 2 / REF_PX), 9);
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
  it("카드(7.7): 친구 전부가 경계 안 — 카드 하늘 영역(위 8%~66%, 여백 6%)에 내 은하 지름 28% 이상으로 다 들어간다(5 · 40 · 120명)", () => {
    for (const n of [5, 40, 120]) for (let o = 0; o < 30; o++) {
      const L = skyLayout(hash32(`b${o}`), sky(o, n).slice(0, 100));
      for (const p of L.friends) expect(inBound(p.x, p.y, p.slot.r)).toBe(true);
      expect(cardFit(L, { aspect: CARD_ASPECT, margin: 0.06 }).me).toBeGreaterThanOrEqual(0.28);
      for (const p of L.friends) { expect(Math.abs(p.x)).toBeLessThan(BOUND_X); expect(Math.abs(p.y)).toBeLessThan(BOUND_Y); }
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
  it("최근접 이웃 거리 변동계수(CV, 내 은하 면 = 기본 틀 화면 자리) ≥ 0.45 — 5 · 40 · 120명(그리는 건 100), 보겔 나선은 약 0.1", () => {
    const vogel = Array.from({ length: 101 }, (_, i) => { const k = i, a = k * 2.39996323, rad = 2.9 * Math.sqrt(k) + (k ? 2.9 * 0.55 : 0); return { x: Math.cos(a) * rad, y: Math.sin(a) * rad * 0.82 }; });
    expect(nnCV(vogel)).toBeLessThan(0.25);
    for (const [n, miss] of [[5, 4], [40, 1], [120, 1]] as const) {
      const cvs = Array.from({ length: 60 }, (_, o) => { const L = skyLayout(hash32(`cv${o}`), sky(o, n).slice(0, 100)); return nnCV([L.me, ...L.friends]); }).sort((x, y) => x - y);
      expect(cvs[30]).toBeGreaterThanOrEqual(0.5);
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
