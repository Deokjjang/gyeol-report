// R-1.2 C: 운명 카드 박. 3D 카드 면은 후처리(ACESFilmic → sRGB)를 역산해(tone.ts fromScreen · 셰이더 unTone) 2D 카드와 같은 색으로 보이고,
// 보라 · 금 박은 섞이지 않는 좁은 띠 둘로만 지나간다 — 띠 밖은 카드 원래 색 그대로(올리브 0). 화면 실측(기울기 캡처 셋)은 보고서 R-1.2.md C.
import { describe, expect, it } from "vitest";
import { CARD_FACE, HOLO } from "../../../../src/components/paid/v2/engine/scenes";
import { fromScreen, toScreen } from "../../../../src/lib/paid/v2/tone";
import { FREE_TOKENS, GOLD, VIOLET } from "../../../../src/lib/paid/v2/tokens";

type V = readonly [number, number, number];
const hex = (h: string): V => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)) as unknown as V;
const face = (/^rgb\((\d+),(\d+),(\d+)\)$/.exec(CARD_FACE) ?? []).slice(1).map(Number) as unknown as V;
/** 셰이더 foil()과 같은 식. */
const foil = (k: number, c: number) => { const x = (k - c) / HOLO.width; return Math.abs(x) < 1.6 ? Math.exp(-(x ** 4)) : 0; };
const center = (tx: number, ty: number) => 0.5 + tx * 0.018 - ty * 0.012;
const MAX_X = 22, MAX_Y = 18; // FateCard.tsx 기울기 끝

describe("카드 바탕 = 2D 카드 색", () => {
  it("CARD_FACE = 보라 8% + 먹 92%(2D .fateFace color-mix와 같은 값)", () => {
    const v = hex(VIOLET), k = hex(FREE_TOKENS["--ink"]);
    expect(face).toEqual(v.map((x, i) => Math.round(x * 0.08 + k[i] * 0.92)));
  });
  it("후처리 역산 → 정산: 카드 바탕 · 어두운 글자색은 화면에서 같은 8비트 색으로 돌아온다", () => {
    for (const c of [face, [10, 7, 16], [40, 32, 52], [120, 110, 140]] as V[]) expect(toScreen(fromScreen(c)), c.join(",")).toEqual(c);
  });
  it("왜(R-1.1): 예전 바탕(그림 #0A0710 × 0.62)은 화면에서 2D 카드보다 어둡고 다른 색이었다", () => {
    const old = toScreen(hex("#0A0710").map(x => (x / 255) ** 2.2 * 0.62) as unknown as V);
    expect(old).not.toEqual(face);
  });
});

describe("박 띠: 좁은 띠 둘 · 섞이지 않음 · 띠 밖 0", () => {
  for (const [tx, ty] of [[0, 0], [-MAX_X, 0], [MAX_X, 0], [MAX_X, MAX_Y], [-MAX_X, -MAX_Y]]) {
    it(`기울기 ${tx}° · ${ty}°: 보라와 금이 한 점에 같이 오지 않고, 카드 넓이 절반 넘게 박 0(원래 색)`, () => {
      const c = center(tx, ty), N = 200;
      let both = 0, none = 0;
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
        const k = ((i + 0.5) / N + (j + 0.5) / N) / 2, a = foil(k, c - HOLO.gap), b = foil(k, c + HOLO.gap);
        if (a > 0 && b > 0) both++;
        if (a === 0 && b === 0) none++;
      }
      expect(both).toBe(0);
      expect(none / (N * N)).toBeGreaterThan(0.5);
    });
  }
  it("띠 사이는 비어 있다(두 띠 끝 사이 틈 > 0) · 띠 하나 폭 ≤ 카드 대각선의 13%", () => {
    expect(2 * HOLO.gap - 2 * 1.6 * HOLO.width).toBeGreaterThan(0);
    expect(2 * 1.6 * HOLO.width).toBeLessThanOrEqual(0.13);
  });
  it("띠 가운데 박 색: 보라 · 금 각각 제 색상 쪽(올리브 = 둘을 섞은 색이 아님)", () => {
    const lin = (h: string) => hex(h).map(x => { const s = x / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
    const base = fromScreen(face), at = (c: string) => toScreen(base.map((x, i) => x + lin(c)[i] * HOLO.peak) as unknown as V);
    const hue = ([r, g, b]: V) => { const mx = Math.max(r, g, b), d = mx - Math.min(r, g, b); const h = mx === r ? 60 * (((g - b) / d) % 6) : mx === g ? 60 * ((b - r) / d + 2) : 60 * ((r - g) / d + 4); return h < 0 ? h + 360 : h; };
    expect(hue(at(GOLD))).toBeGreaterThanOrEqual(38); expect(hue(at(GOLD))).toBeLessThanOrEqual(56);
    expect(hue(at(VIOLET))).toBeGreaterThanOrEqual(255); expect(hue(at(VIOLET))).toBeLessThanOrEqual(290);
  });
});
