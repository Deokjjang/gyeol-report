// 기기 등급 → 연출(3.3): 상 · 중 · 하는 무료 quality.ts TIERS 그대로, 끔은 WebGL 없이 글 + 2D, 동작 줄이기는 움직임만 멈춘다.
import { describe, expect, it } from "vitest";
import { TIERS } from "../../../../src/lib/mirror/render/quality";
import { stagingOf } from "../../../../src/lib/paid/v2/staging";
import { diagText, IDLE_MS, pickScenes } from "../../../../src/lib/paid/v2/stage";

describe("등급 → 연출", () => {
  it("상: DPR 2 · 빛 번짐 전체 · 입자 전부 · 셰이더 전체 · 매 프레임", () => {
    expect(stagingOf("high")).toMatchObject({ webgl: true, dpr: TIERS.high.dpr, bloom: 1, particles: TIERS.high.me, density: 1, shader: "full", render: "loop", motion: true, cssOnly: false });
  });
  it("중: 입자 절반 · 셰이더 단순화 · 빛 번짐 절반", () => {
    const m = stagingOf("mid");
    expect(m).toMatchObject({ dpr: TIERS.mid.dpr, bloom: 0.5, density: 0.5, shader: "simple", render: "loop", motion: true });
    expect(m.particles).toBe(TIERS.high.me / 2);
  });
  it("하: 멈춘 한 컷 · 스크롤 연출은 CSS만", () => {
    expect(stagingOf("low")).toMatchObject({ webgl: true, dpr: 1, bloom: 0, render: "still", motion: false, cssOnly: true });
  });
  it("끔: WebGL 없이 그리지 않는다", () => {
    expect(stagingOf("off")).toMatchObject({ webgl: false, render: "none", particles: 0, cssOnly: true });
  });
  it("동작 줄이기: 어느 등급이든 움직임만 멈추고 배율 · 빛 번짐은 그대로", () => {
    for (const t of ["high", "mid", "low"] as const) {
      const r = stagingOf(t, true);
      expect(r).toMatchObject({ render: "still", motion: false, cssOnly: true, dpr: TIERS[t].dpr, bloom: TIERS[t].bloom });
    }
    expect(stagingOf("off", true).motion).toBe(false);
  });
});

describe("장면 고르기(지금 + 다음만 살아 있다)", () => {
  const zones = [
    { scene: "S1", top: -900, bottom: -100 }, { scene: "S2", top: -100, bottom: 600 }, { scene: "S3", top: 600, bottom: 2000 },
    { scene: "S4", top: 2000, bottom: 3000 }, { scene: "S5", top: 3000, bottom: 4000 }, { scene: "S5", top: 6000, bottom: 7000 }, { scene: "S6", top: 9000, bottom: 9800 },
  ];
  it("가운데 줄이 걸친 구역 = 지금, 그 아래 첫 다른 장면 = 다음", () => {
    expect(pickScenes(zones, 422)).toEqual({ cur: "S2", next: "S3" });
  });
  it("장면 없는 장(4 · 5)에서는 지금 없음 + 아래 첫 장면", () => {
    const shifted = zones.map(z => ({ ...z, top: z.top - 4500, bottom: z.bottom - 4500 }));
    expect(pickScenes(shifted, 422)).toEqual({ cur: null, next: "S5" });
  });
  it("같은 장면이 이어지면 건너뛴다(S5 다음은 S6)", () => {
    const shifted = zones.map(z => ({ ...z, top: z.top - 6000, bottom: z.bottom - 6000 }));
    expect(pickScenes(shifted, 422)).toEqual({ cur: "S5", next: "S6" });
  });
  it("마지막 장면 뒤는 다음 없음", () => {
    const shifted = zones.map(z => ({ ...z, top: z.top - 9200, bottom: z.bottom - 9200 }));
    expect(pickScenes(shifted, 422)).toEqual({ cur: "S6", next: null });
  });
  it("쉼은 20초 · 진단 글에 등급 · fps · DPR · 장면 · 첫 글 · three · 등급 기록", () => {
    expect(IDLE_MS).toBe(20000);
    const t = diagText({ tier: "mid", webgl: true, fps: 41, dpr: 1.5, scene: "S3", firstText: 420, threeLoad: 880, drops: [{ t: 2.1, to: "mid", why: "start avg 45ms" }], paused: false, reduce: false, off: null, ua: "" });
    for (const s of ["등급 중", "fps 41", "DPR 1.5", "장면 S3", "첫 글 420ms", "three 880ms", "2.1s 중"]) expect(t).toContain(s);
  });
});
