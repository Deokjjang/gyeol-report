/**
 * 무료 후처리(src/lib/mirror/render/post.ts)의 끝 사슬 — three ACESFilmic(노출 1, 안에서 ÷0.6) → sRGB — 를 앞뒤로 계산한다(R-1.2 C).
 *  - toScreen: HDR 선형 → 화면 sRGB 0~255. 밝기 상한(CAP, 0.8 넘는 채널만) · 비네트(가장자리 −8%) · 빛 번짐(문턱 넘는 픽셀만)은 빼고 본다.
 *  - fromScreen: 화면에 이 sRGB 색으로 보이려면 넣어야 할 HDR 선형(역산). 운명 카드(S6) 셰이더가 같은 식(TONE_INV_GLSL)으로
 *    카드 그림(2D 카드와 같은 색으로 그린 캔버스)을 되돌려, 박 띠 밖은 카드 원래 색 그대로 보이게 한다.
 * 행렬은 three r187 ShaderChunk/tonemapping_pars_fragment의 ACESInputMat · ACESOutputMat(GLSL은 열 우선 — 여기는 행 우선으로 옮김).
 */
type M3 = readonly (readonly [number, number, number])[];
type V3 = readonly [number, number, number];

export const ACES_IN: M3 = [[0.59719, 0.35458, 0.04823], [0.076, 0.90834, 0.01566], [0.0284, 0.13383, 0.83777]];
export const ACES_OUT: M3 = [[1.60475, -0.53108, -0.07367], [-0.10208, 1.10813, -0.00605], [-0.00327, -0.07276, 1.07602]];
const FIT = { a: 0.0245786, b: 0.000090537, c: 0.983729, d: 0.432951, e: 0.238081 } as const;

const mul = (m: M3, v: V3): V3 => [0, 1, 2].map(i => m[i][0] * v[0] + m[i][1] * v[1] + m[i][2] * v[2]) as unknown as V3;
function inv(m: M3): M3 {
  const [[a, b, c], [d, e, f], [g, h, i]] = m, A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, det = a * A + b * B + c * C;
  return [[A / det, (c * h - b * i) / det, (b * f - c * e) / det], [B / det, (a * i - c * g) / det, (c * d - a * f) / det], [C / det, (b * g - a * h) / det, (a * e - b * d) / det]];
}
const IN_INV = inv(ACES_IN), OUT_INV = inv(ACES_OUT);

/** RRT + ODT 근사(three RRTAndODTFit). */
export const fit = (x: number) => (x * (x + FIT.a) - FIT.b) / (x * (FIT.c * x + FIT.d) + FIT.e);
/** fit의 역(0 ≤ y < 1 — 1에 가까우면 0.98에서 묶는다). */
export function fitInv(y: number): number {
  const t = Math.min(0.98, Math.max(0, y)), A = FIT.c * t - 1, B = FIT.d * t - FIT.a, C = FIT.e * t + FIT.b;
  return (-B - Math.sqrt(Math.max(0, B * B - 4 * A * C))) / (2 * A);
}
export const srgbToLin = (x: number) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
export const linToSrgb = (x: number) => (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** HDR 선형 → 화면 sRGB(0~255, 반올림). */
export function toScreen(c: V3): V3 {
  const t = mul(ACES_OUT, mul(ACES_IN, c.map(x => x / 0.6) as unknown as V3).map(fit) as unknown as V3);
  return t.map(x => Math.round(linToSrgb(clamp01(x)) * 255)) as unknown as V3;
}
/** 화면 sRGB(0~255)로 보이게 할 HDR 선형. */
export function fromScreen(rgb: V3): V3 {
  const v = mul(OUT_INV, rgb.map(x => srgbToLin(x / 255)) as unknown as V3).map(x => fitInv(Math.max(0, x))) as unknown as V3;
  return mul(IN_INV, v).map(x => Math.max(0, x) * 0.6) as unknown as V3;
}

const g = (m: M3) => `mat3(${[0, 1, 2].map(col => [0, 1, 2].map(row => m[row][col].toFixed(6)).join(",")).join(",")})`;
/** 셰이더용 역산: vec3 unTone(vec3 linearScreen) — fromScreen과 같은 식(텍스처는 sRGB로 올려 GPU가 선형으로 읽는다). */
export const TONE_INV_GLSL = /* glsl */ `
const mat3 TONE_OUT_INV = ${g(OUT_INV)}; const mat3 TONE_IN_INV = ${g(IN_INV)};
float fitInv(float y) { y = clamp(y, 0.0, 0.98); float a = ${FIT.c} * y - 1.0, b = ${FIT.d} * y - ${FIT.a}, c = ${FIT.e} * y + ${FIT.b}; return (-b - sqrt(max(b * b - 4.0 * a * c, 0.0))) / (2.0 * a); }
vec3 unTone(vec3 c) { vec3 v = max(TONE_OUT_INV * c, 0.0); return max(TONE_IN_INV * vec3(fitInv(v.r), fitInv(v.g), fitInv(v.b)), 0.0) * 0.6; }`;
