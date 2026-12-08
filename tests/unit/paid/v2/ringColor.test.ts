// R-1.1 E: 3D 고리 % 호 색 사슬. 무료 후처리 값(post.ts BLOOM · CAP)을 그대로 읽어, 같은 사슬(밝기 상한 → three ACESFilmic(노출 1) → sRGB)을 CPU로 계산한다.
// 빛 번짐(UnrealBloom)은 Rec.709 밝기가 문턱(BLOOM.threshold)을 넘는 픽셀만 번지게 하므로, 호 · 빛 띠 · 친구 점이 문턱 아래면 호 색은 번짐에 덮이지 않는다.
// 비네트(가장자리 −8%)는 밝기만 조금 낮추므로 뺀다. 화면 실측(캡처)은 보고서 R-1.1.md E 표.
import { describe, expect, it } from "vitest";
import { BLOOM, CAP } from "../../../../src/lib/mirror/render/post";
import { GOLD, RING_DOT_HDR, RING_GOLD_HDR } from "../../../../src/lib/paid/v2/tokens";
import { readFileSync } from "node:fs";
import { GLASS_CAP } from "../../../../src/components/paid/v2/engine/scenes";

type V = readonly [number, number, number];
const lum = (c: V) => 0.2126729 * c[0] + 0.7151522 * c[1] + 0.072175 * c[2];
const mul = (M: readonly V[], v: V): V => [0, 1, 2].map(i => M[i][0] * v[0] + M[i][1] * v[1] + M[i][2] * v[2]) as unknown as V;
const ACES_IN: readonly V[] = [[0.59719, 0.35458, 0.04823], [0.076, 0.90834, 0.01566], [0.0284, 0.13383, 0.83777]];
const ACES_OUT: readonly V[] = [[1.60475, -0.53108, -0.07367], [-0.10208, 1.10813, -0.00605], [-0.00327, -0.07276, 1.07602]];
const fit = (x: number) => (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.432951) + 0.238081);
function cap(c: V): V {
  const m = Math.max(...c);
  if (m <= CAP.knee) return c;
  const span = CAP.max - CAP.knee, s = (CAP.knee + span * (1 - Math.exp(-(m - CAP.knee) / span))) / m;
  return c.map(x => x * s) as unknown as V;
}
const aces = (c: V): V => mul(ACES_OUT, mul(ACES_IN, c.map(x => x / 0.6) as unknown as V).map(fit) as unknown as V).map(x => Math.min(1, Math.max(0, x))) as unknown as V;
const srgb = (x: number) => (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);
const toLin = (x: number) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
/** HDR 선형 → 화면 8비트. */
const screen = (c: V): V => aces(cap(c)).map(x => Math.round(srgb(x) * 255)) as unknown as V;
function hsv([r, g, b]: V) {
  const R = r / 255, G = g / 255, B = b / 255, mx = Math.max(R, G, B), d = mx - Math.min(R, G, B);
  let h = !d ? 0 : mx === R ? 60 * (((G - B) / d) % 6) : mx === G ? 60 * ((B - R) / d + 2) : 60 * ((R - G) / d + 4);
  if (h < 0) h += 360;
  return { h, s: mx ? d / mx : 0, v: mx };
}
const scale = (c: V, k: number): V => c.map(x => x * k) as unknown as V;
const goldLin: V = [1, 3, 5].map(i => toLin(parseInt(GOLD.slice(i, i + 2), 16) / 255)) as unknown as V;
const goldHex: V = [1, 3, 5].map(i => parseInt(GOLD.slice(i, i + 2), 16)) as unknown as V;

describe("호(셰이더 배율 0.86~1.0 = 면 방향 · 지나가는 띠)", () => {
  for (const k of [0.86, 0.9, 0.96, 1]) {
    it(`×${k}: 문턱 아래 · 색상 40~55° · 채도 ≥ 0.55 · 금색(${GOLD})에 가깝다`, () => {
      const c = scale(RING_GOLD_HDR, k), o = screen(c), { h, s } = hsv(o);
      expect(lum(c)).toBeLessThan(BLOOM.threshold);
      expect(h).toBeGreaterThanOrEqual(40); expect(h).toBeLessThanOrEqual(55);
      expect(s).toBeGreaterThanOrEqual(0.55);
      expect(Math.hypot(o[0] - goldHex[0], o[1] - goldHex[1], o[2] - goldHex[2]), `화면 ${o.join(",")}`).toBeLessThan(36);
    });
  }
  it("배율 1.0 = 화면 rgb(230,196,60)", () => expect(screen(RING_GOLD_HDR)).toEqual([230, 196, 60]));
  it("왜(R-1): 금색을 그대로 앞뒷면 두 번(0.42 × 2) + 지나가는 띠(0.7)로 더하면 문턱을 넘어 번진다", () => {
    expect(lum(scale(goldLin, 0.84 + 0.7))).toBeGreaterThan(BLOOM.threshold);
  });
});

describe("빛 띠 · 친구 점", () => {
  it("빛 띠는 토큰 금색 × 0.03~0.16: 옅은 끝까지 색상 40~55°(주황으로 가지 않음) · 문턱 아래", () => {
    for (const k of [0.03, 0.06, 0.1, 0.16]) {
      const c = scale(goldLin, k), { h } = hsv(screen(c));
      expect(lum(c)).toBeLessThan(BLOOM.threshold);
      expect(h, `×${k}`).toBeGreaterThanOrEqual(40); expect(h).toBeLessThanOrEqual(55);
    }
  });
  it("호의 HDR 금색을 옅게 쓰면 주황(40° 아래)으로 간다 — 그래서 빛 띠는 토큰 금색", () => {
    expect(hsv(screen(scale(RING_GOLD_HDR, 0.08))).h).toBeLessThan(40);
  });
  it("친구 점(회색) 문턱 아래", () => expect(lum([RING_DOT_HDR, RING_DOT_HDR, RING_DOT_HDR])).toBeLessThan(BLOOM.threshold));
});

describe("만세력 유리 기둥(R-1.2 F)", () => {
  it("한 면 밝기 상한 × 앞뒤 두 면 < 빛 번짐 문턱 — 판 바탕이 투명해도 기둥 빛이 칸 위아래 글자로 번지지 않는다", () => {
    expect(2 * GLASS_CAP).toBeLessThan(BLOOM.threshold);
    const src = readFileSync("src/components/paid/v2/engine/scenes.ts", "utf8"), fs = src.slice(src.indexOf("const GLASS_FS"), src.indexOf("const HWA_COLOR"));
    expect(fs).toMatch(/col \*= min\(1\.0, \$\{GLASS_CAP\.toFixed\(2\)\} \/ max\(dot\(col, vec3\(0\.2126, 0\.7152, 0\.0722\)\), 1e-4\)\);/);
    expect(fs).toMatch(/gl_FragColor = vec4\(col, 1\.0\)/);
  });
});
