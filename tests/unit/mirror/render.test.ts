import { describe, expect, it } from "vitest";
import { hash32, seededRandom } from "../../../src/lib/mirror/hash";
import { clusterCenters, CLUSTER_GAP, GAP, ME_RADIUS, mergeGroups, nnCV, RING_MAX, RING_MIN, RING_X, skyLayout, type LayoutFriend } from "../../../src/lib/mirror/render/layout";
import { FrameMonitor, guessTier, settleTier, StartProbe, TIERS } from "../../../src/lib/mirror/render/quality";
import { cardText, friendsLine } from "../../../src/lib/mirror/card";

/** 시험 하늘: 친밀도 · 싱크로율을 섞은 친구 n명(도착 순서). */
function sky(owner: number, n: number): LayoutFriend[] {
  const r = seededRandom(hash32(`sky:${owner}:${n}`));
  const close = Array.from({ length: n }, () => (r() < 0.3 ? 1 : r() < 0.6 ? 2 : 3) as 1 | 2 | 3), groups = mergeGroups(close);
  return Array.from({ length: n }, (_, i) => ({ key: `f${i}`, seed: hash32(`${owner}:${i}`), group: groups[i], agree: r() < 0.2 ? null : Math.round(40 + r() * 55) }));
}

describe("하늘 배치(REDESIGN-01 1.7 — 보겔 나선 폐기)", () => {
  it("무리 중심: 원환(가로 RING_X배) 반지름 3~7 위, 서로 2.5 이상, z −4~+2, 주인 시드로 고정", () => {
    for (let o = 0; o < 40; o++) {
      const c = clusterCenters(hash32(`o${o}`));
      expect(c).toHaveLength(3);
      for (const p of c) {
        const rad = Math.hypot(p.x / RING_X, p.y);
        expect(rad).toBeGreaterThanOrEqual(RING_MIN - 1e-9); expect(rad).toBeLessThanOrEqual(RING_MAX + 1e-9);
        expect(p.z).toBeGreaterThanOrEqual(-4); expect(p.z).toBeLessThanOrEqual(2);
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
  it("결정론 · 겹침 없음: 은하끼리 1.1 × (두 반지름 합) 이상, 내 은하와도", () => {
    for (const n of [5, 40, 100]) {
      const f = sky(11, n), L = skyLayout(11, f);
      expect(skyLayout(11, f)).toEqual(L);
      const all = [L.me, ...L.friends];
      for (let i = 0; i < all.length; i++) for (let j = 0; j < i; j++) expect(Math.hypot(all[i].x - all[j].x, all[i].y - all[j].y)).toBeGreaterThanOrEqual(GAP * (all[i].r + all[j].r) - 1e-9);
      expect(L.me).toMatchObject({ x: 0, y: 0, z: 0, r: ME_RADIUS });
      for (const p of L.friends) { expect(p.r).toBeGreaterThan(0); expect([p.x, p.y, p.z].every(Number.isFinite)).toBe(true); }
    }
  });
  it("새 친구가 와도 기존 은하는 움직이지 않는다(새 은하만 빈 자리를 찾는다)", () => {
    const f = sky(22, 60), a = skyLayout(22, f.slice(0, 40)), b = skyLayout(22, f);
    expect(b.friends.slice(0, 40)).toEqual(a.friends);
  });
  it("최근접 이웃 거리 변동계수(CV) ≥ 0.5 — 5 · 40 · 120명(그리는 건 100), 보겔 나선은 약 0.1", () => {
    const vogel = Array.from({ length: 101 }, (_, i) => { const k = i, a = k * 2.39996323, rad = 2.9 * Math.sqrt(k) + (k ? 2.9 * 0.55 : 0); return { x: Math.cos(a) * rad, y: Math.sin(a) * rad * 0.82 }; });
    expect(nnCV(vogel)).toBeLessThan(0.25);
    for (const n of [5, 40, 120]) {
      const cvs = Array.from({ length: 60 }, (_, o) => { const L = skyLayout(hash32(`cv${o}`), sky(o, n).slice(0, 100)); return nnCV([L.me, ...L.friends]); }).sort((x, y) => x - y);
      expect(cvs[30]).toBeGreaterThanOrEqual(0.6);
      expect(cvs.filter(x => x < 0.5).length).toBeLessThanOrEqual(5);
    }
  });
  it("싱크로율이 높을수록 무리 안에서 내 은하 쪽 · 앞(z+), 없으면 바깥 가장자리", () => {
    let hi = 0, lo = 0, none = 0, nh = 0, nl = 0, nn = 0, zh = 0, zl = 0;
    for (let o = 0; o < 40; o++) {
      const f = sky(o, 60), L = skyLayout(hash32(`ag${o}`), f);
      L.friends.forEach((p, i) => {
        const c = L.clusters[p.group], d = Math.hypot(p.x, p.y) - Math.hypot(c.x, c.y), a = f[i].agree;
        if (a == null) { none += d; nn++; } else if (a >= 80) { hi += d; nh++; zh += p.z - c.z; } else if (a <= 55) { lo += d; nl++; zl += p.z - c.z; }
      });
    }
    expect(hi / nh).toBeLessThan(lo / nl);
    expect(lo / nl).toBeLessThan(none / nn);
    expect(zh / nh).toBeGreaterThan(zl / nl);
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
