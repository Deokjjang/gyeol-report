/**
 * 절차적 은하(docs/mirror/SPEC.md 「하늘」 · 「연출」 · 「공유」). 순수 함수: 같은 시드면 늘 같은 은하. 하늘 · 공유 카드 · 링크 미리보기가 이 계산 하나를 쓴다.
 *  - 시드마다 다르게(덕짱 3 답 · 시안 맞추기 A): 모양 5종(나선 · 막대나선 · 고리 · 타원 · 불규칙) × 팔 수(2~4) · 감김 · 팔 폭 · 매듭(별 무리) 수 ×
 *    별빛 색과 먼지 색(밝기 · 진하기를 맞춘 12색 중 서로 다른 둘) × 중심 크기 · 빛번짐 세기 × 밀도(팔 · 원반 · 먼지 비율) × 바깥 헤일로.
 *  - 보는 방향(덕짱 4 답 6): 모든 모양이 기울기(정면 ~ 비스듬, 약 66도까지)와 화면 위 회전각을 시드로 가진다. 원반 안 회전(spin)은 팔 위치만 바꾼다.
 *  - 타원(덕짱 4 답 6): 하늘에서 12개 중 1개 꼴(KIND_ROLL — 고르기가 모양 비율을 바꾸지 않게 pickDiverseSeed는 모양을 시드 그대로 둔다).
 *    타원끼리도 납작함(flat) · 색조(tone: 중심 · 빛번짐이 은하 색으로 물드는 정도) · 바깥 헤일로(halo: 넓이 · 밀도 · 색 빛무리)가 다르다.
 *  - 별은 3D 입자(fillParticles, REDESIGN-01 1.3): WebGL이 그대로 그리고, 2D 대체 · SVG는 기울기 · 회전으로 눌러 쓴다(galaxyStars).
 *  - 밝은 중심의 빛번짐은 별 목록과 따로(galaxyGlow) — 캔버스는 paintGlow, 미리보기 SVG는 원형 그라데이션으로 같은 값을 그린다.
 *  - 새 은하는 그 하늘의 은하들과 가장 멀어지는 후보 시드를 고른다(pickDiverseSeed). 고른 시드를 저장해 두면 다시 그려도 같다.
 */
import { hash32, seededRandom } from "./hash";

export const GALAXY_KINDS = ["spiral", "barred", "elliptical", "irregular", "ring"] as const;
export type GalaxyKind = typeof GALAXY_KINDS[number];
export type GalaxyParams = {
  seed: number; kind: GalaxyKind; arms: number; wind: number; color: number; dust: number; /** 답 색 셋째(19.3 — 성운 덩어리 하나, 없으면 dust). */ accent?: number;
  /** 기울기(0 정면 ~ 약 1.15 비스듬). */ tilt: number; /** 원반 안 회전(팔 위치). */ spin: number; /** 화면 위 회전각(기운 은하의 긴 축 방향). */ pa: number;
  /** 타원의 납작함(짧은 축 / 긴 축, 그 밖은 1). */ flat: number; /** 색조: 중심 · 빛번짐이 은하 색으로 물드는 정도 0~1. */ tone: number; /** 바깥 헤일로 넓이 · 밀도 0~1. */ halo: number;
  /** 팔 폭. */ spread: number; /** 중심(팽대부) 크기. */ core: number; /** 빛번짐 세기 0~1. */ glow: number; /** 팔 위 별 무리 수. */ knots: number;
  /** 별 · 먼지 비율(밀도 차): 원반에 흩어진 별, 먼지. */ disk: number; dustiness: number;
};

/**
 * 팔레트 12색: OKLCH 밝기 0.80에서 색상만 30도씩(형광색 없음, 서로 튀지 않게). R7(22.5): 진하기 0.09 → 0.12(은하끼리 색으로도 구별되게, 파스텔 밝기는 그대로).
 * sRGB 밖으로 나가는 색상(파랑 · 보라 쪽)은 그 색상에서 들어가는 가장 큰 진하기로 줄인다(잘라 내면 색상이 틀어진다).
 */
export const PALETTE_L = 0.8, PALETTE_C = 0.12;
export const PALETTE: readonly (readonly [number, number, number])[] = Array.from({ length: 12 }, (_, i) => oklchToRgb(PALETTE_L, inGamutChroma(PALETTE_L, PALETTE_C, 15 + i * 30), 15 + i * 30));
/** R7(22.5) 중심 물듦: 빛번짐 · 타원 별빛이 은하 색으로 물드는 정도 — 나선 · 막대 · 고리는 CENTER_TINT + 색조(0~0.15), 타원은 색조 × ELL_TINT(R6 0 + 색조 · 0.12). */
export const CENTER_TINT = 0.08, ELL_TINT = 0.2;
export const paletteCss = (i: number, a = 1): string => { const [r, g, b] = PALETTE[((i % 12) + 12) % 12]; return `rgba(${r},${g},${b},${a})`; };
/**
 * 모양 비율(누적): 나선 38% · 막대나선 25% · 고리 13% · 타원 8.3%(12개 중 1개) · 불규칙 15.7%.
 * R6(21.2 h): 완성 은하(85)는 늘 은하로 읽히는 넷 중 하나 — 첫 굴림이 불규칙이면 같은 시드의 둘째 굴림으로 넷의 비율(38 : 25 : 13 : 8.3)대로 다시 고른다.
 * 그래서 불규칙이 아니던 시드는 모양 · 색이 그대로다.
 */
const KIND_ROLL: readonly [GalaxyKind, number][] = [["spiral", 0.38], ["barred", 0.63], ["ring", 0.76], ["elliptical", 0.843], ["irregular", 1]];
export const FINAL_KINDS: readonly GalaxyKind[] = ["spiral", "barred", "ring", "elliptical"];
const WARM_RGB = [255, 246, 232] as const, GOLD_RGB = [255, 216, 160] as const, AMBER_RGB = [255, 196, 130] as const;

export function galaxyParams(seed: number): GalaxyParams {
  const r = seededRandom(seed >>> 0), roll = r();
  let kind = KIND_ROLL.find(([, at]) => roll < at)![0];
  if (kind === "irregular") { const again = (hash32(`kind:${seed >>> 0}`) / 4294967296) * 0.843; kind = KIND_ROLL.find(([, at]) => again < at)![0]; }
  const color = Math.floor(r() * 12), ell = kind === "elliptical";
  const arms = ell || kind === "irregular" ? 0 : kind === "ring" ? 1 : 2 + Math.floor(r() * 3);
  const wind = 0.25 + r() * 0.75, dust = (color + 3 + Math.floor(r() * 7)) % 12;
  // 기울기: cos가 0.4~1에서 고르게(무작위 방향에서 본 원반과 같은 분포, 너무 누운 것은 뺌).
  const tilt = Math.acos(1 - r() * 0.6), spin = r() * Math.PI * 2;
  const base = { spread: 0.07 + r() * 0.12, core: 0.08 + r() * 0.15, glow: 0.4 + r() * 0.6, knots: 3 + Math.floor(r() * 6), disk: 0.06 + r() * 0.2, dustiness: 0.12 + r() * 0.24 };
  const pa = r() * Math.PI, flat = 0.42 + r() * 0.58, tone = r(), halo = r();
  // 타원은 원반이 아니라 원반 안 회전이 없다(모양은 납작함 × 기울기, 방향은 pa). 색조는 타원만 크게(0.2~0.75), 나머지는 살짝(0~0.15).
  return { seed: seed >>> 0, kind, arms, wind, color, dust, tilt, spin: ell ? 0 : spin, pa, flat: ell ? flat : 1, tone: ell ? 0.2 + tone * 0.55 : tone * 0.15, halo, ...base };
}

/** 두 은하가 얼마나 다른가(0~7 근처): 모양 · 팔 · 감김 · 색 · 먼지 색(원형 거리) · 중심 · 기울기 · 회전각 · 납작함 · 색조 · 헤일로. */
export function galaxyDistance(a: GalaxyParams, b: GalaxyParams): number {
  const hue = (x: number, y: number) => Math.min(Math.abs(x - y), 12 - Math.abs(x - y)) / 6;
  const pa = Math.min(Math.abs(a.pa - b.pa), Math.PI - Math.abs(a.pa - b.pa)) / (Math.PI / 2) * Math.min(Math.sin(a.tilt), Math.sin(b.tilt));
  return (a.kind === b.kind ? 0 : 1.4) + Math.abs(a.arms - b.arms) / 4 + Math.abs(a.wind - b.wind) / 0.75 + hue(a.color, b.color) * 1.6 + hue(a.dust, b.dust) * 0.6
    + Math.abs(a.core - b.core) / 0.15 * 0.4 + Math.abs(a.tilt - b.tilt) / 1.15 + pa * 0.5 + Math.abs(a.flat - b.flat) / 0.58 * 0.6 + Math.abs(a.tone - b.tone) / 0.55 * 0.4 + Math.abs(a.halo - b.halo) * 0.4;
}

/**
 * 하늘에 새로 들어갈 은하 시드: 모양은 첫 후보(base:0)의 모양 그대로 정하고(하늘의 모양 비율 = KIND_ROLL, 드문 모양이 「달라서」 더 뽑히지 않게),
 * 같은 모양 후보(최대 64개 중) 가운데 기존 은하들과의 최소 거리가 가장 큰 것. 바로 옆(neighbors)과 같은 색은 피한다.
 * 결정론: base와 existing이 같으면 늘 같은 시드.
 */
export function pickDiverseSeed(base: string, existing: readonly number[], neighbors: readonly number[] = existing.slice(-2)): number {
  const others = existing.map(galaxyParams), near = new Set(neighbors.map(s => galaxyParams(s).color));
  let best = hash32(`${base}:0`), bestScore = -Infinity;
  const kind = galaxyParams(best).kind;
  for (let k = 0, tried = 0; k < 64 && tried < 32; k++) {
    const seed = hash32(`${base}:${k}`), p = galaxyParams(seed);
    if (p.kind !== kind) continue;
    tried++;
    const score = (others.length ? Math.min(...others.map(o => galaxyDistance(p, o))) : 0) - (near.has(p.color) ? 10 : 0);
    if (score > bestScore) { best = seed; bestScore = score; }
  }
  return best;
}


/**
 * 입자(REDESIGN-01 1.2 · 1.3): 은하 하나를 별 · 먼지 · 빛 안개 · 별무리(HII) · 팽대부 · 헤일로 입자로. WebGL(render/galaxyMesh.ts)이 그대로 버퍼에 올리고,
 * 2D 대체(galaxyStars → paintStars) · 미리보기 SVG도 같은 입자를 기울기 · 회전으로 눌러 쓴다.
 *  - 입자 i의 난수는 (시드, i)만으로 정해진다 — 앞에서부터 n개 = 같은 은하를 n개로 뽑은 것(품질 단계 · impostor · 단계별 성장),
 *    그리고 여러 프레임에 나눠 채워도 같다.
 *  - 좌표는 은하 자신의 틀: 원반 = xy, 두께 = z(원반 두께 z ~ N(0, 0.03r)), 반지름 1 ≈ 가장자리. 기울기 · 원반 안 회전 · 화면 회전각은 그리는 쪽이 건다.
 *  - 모양별 분포(1.3 표): 나선 = 로그 나선 팔 r = a·e^(bθ) + 팔마다 가우시안 폭 + 별무리 + 세르식(n 2~4) 팽대부 · 막대나선 = 길쭉한 가우시안 막대 + 막대 끝에서 시작하는 팔 2개 ·
 *    고리 = 토러스(반지름 0.6~0.8, 두께 0.08) + 중심 핵 + 고리 위 별무리 · 타원 = 3D 가우시안(축비 flat), 금색, 넓고 흐린 바깥 헤일로 · 불규칙 = 덩어리 3~6개, 덩어리마다 다른 색조.
 *  - 색(1.2): 별은 온도 띠(파랑 7,000K ↔ 노랑 4,500K)에서 고르고 은하 팔레트 색조를 20~35% 섞는다. 팽대부는 따뜻한 흰색 → 금색, 별무리는 분홍.
 */
export type V3 = readonly [number, number, number];
/** 입자 종류(WebGL · 2D 공용). */
export const PK = { star: 0, dust: 1, haze: 2, knot: 3, bulge: 4, halo: 5 } as const;
/**
 * 입자 묶음(구조 배열 — WebGL 버퍼에 그대로 올린다). pos = 은하 좌표 · cloud = 모이기 전 구름 자리(탄생 연출) · col = 선형 RGB × 밝기 ·
 * size = 기본 크기 배율 · meta = [종류, 반짝임 주기(초, 0 = 없음), 밝은 별이면 1 · 먼지면 불투명도].
 */
export type Particles = { n: number; pos: Float32Array; cloud: Float32Array; col: Float32Array; size: Float32Array; meta: Float32Array };
export const makeParticles = (n: number): Particles => ({ n, pos: new Float32Array(n * 3), cloud: new Float32Array(n * 3), col: new Float32Array(n * 3), size: new Float32Array(n), meta: new Float32Array(n * 3) });
/** 단계별 빛 입자 비율(1 별 · 2 성단 · 3 성운 · 4 은하 · 5 완성 은하). */
export const STAGE_SHARE = [0.1, 0.18, 0.45, 0.75, 1] as const;
export const lightCount = (count: number, stage = 5): number => Math.max(1, Math.round(count * STAGE_SHARE[Math.min(5, Math.max(1, stage)) - 1]));
/** 빛 입자 count개(완성 기준) 은하에 붙는 먼지 입자 수: 단계 4는 절반, 3 이하 · 타원은 없음(타원은 먼지가 거의 없어 얼룩만 생겼다). */
export const dustCount = (p: GalaxyParams, count: number, stage = 5): number =>
  stage < 4 || p.kind === "elliptical" ? 0 : Math.round(count * p.dustiness * 0.5 * (stage >= 5 ? 1 : 0.5));

const lin = (c: number) => Math.pow(c / 255, 2.2);
const LIN_PALETTE: readonly V3[] = PALETTE.map(([r, g, b]) => [lin(r), lin(g), lin(b)] as const);
const BLUE: V3 = [0.42, 0.56, 1], YELLOW: V3 = [1, 0.64, 0.32], WARM_WHITE: V3 = [1, 0.86, 0.68], GOLD: V3 = [1, 0.58, 0.2], PINK: V3 = [1, 0.3, 0.5], WHITE: V3 = [1, 1, 1];
/** 타원 금색(7.5): 흑체 색 3,800K · 4,500K · 가운데 5,500K(선형 RGB). */
const K3800: V3 = [1, 0.585, 0.343], K4500: V3 = [1, 0.693, 0.498], K5500: V3 = [1, 0.86, 0.73];
const DUST_BROWN: V3 = [0.03, 0.017, 0.01];
const mix3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** 온도 띠: 0 = 파랑(7,000K) → 1 = 노랑(4,500K). */
const temp = (t: number): V3 => mix3(BLUE, YELLOW, t);

type Part = "bulge" | "bar" | "arm" | "knot" | "disk" | "haze" | "halo" | "ring" | "ebody" | "ehalo" | "clump" | "scatter";
type Shape = {
  parts: [Part, number][]; arms: number; b: number; a0: number; bar: number; re: number; sersic: number; ringR: number;
  knots: { x: number; y: number }[]; clumps: { x: number; y: number; s: number; col: V3; pink: boolean }[]; hue: V3; dustHue: V3;
};

function shapeOf(p: GalaxyParams): Shape {
  const r = seededRandom(hash32(`shape:${p.seed}`));
  const barred = p.kind === "barred", arms = barred ? 2 : Math.max(1, p.arms);
  // 감김(wind 0.25~1) → 피치각 28도(느슨) ~ 12도(촘촘). r = a·e^(bθ)에서 b = tan(피치).
  const b = Math.tan(((28 - 16 * p.wind) * Math.PI) / 180), bar = 0.3 + r() * 0.16, a0 = barred ? bar * 0.5 : 0.06 + r() * 0.03;
  const sersic = 2 + Math.floor(r() * 3), ringR = 0.6 + r() * 0.2;
  const armAt = (arm: number, rho: number) => arm * ((Math.PI * 2) / arms) + Math.log(Math.max(rho, a0) / a0) / b;
  const knots = Array.from({ length: p.knots }, (_, k) => {
    if (p.kind === "ring") { const a = (k / p.knots) * Math.PI * 2 + r() * 0.5; return { x: Math.cos(a) * ringR, y: Math.sin(a) * ringR }; }
    const rho = a0 + (0.2 + r() * 0.7) * (1 - a0), a = armAt(k % arms, rho);
    return { x: Math.cos(a) * rho, y: Math.sin(a) * rho };
  });
  const nc = 3 + Math.floor(r() * 4);
  const clumps = Array.from({ length: nc }, (_, k) => {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 0.55;
    return { x: Math.cos(a) * d, y: Math.sin(a) * d * 0.8, s: 0.09 + r() * 0.12, col: LIN_PALETTE[(p.color + k * 3 + Math.floor(r() * 3)) % 12], pink: r() < 0.5 };
  });
  const w: [Part, number][] =
    p.kind === "elliptical" ? [["ebody", 0.78], ["ehalo", 0.1 + p.halo * 0.14]]
    : p.kind === "irregular" ? [["clump", 0.58], ["knot", 0.06], ["scatter", 0.2], ["haze", 0.1], ["halo", 0.04]]
    : p.kind === "ring" ? [["bulge", 0.12], ["ring", 0.44], ["knot", 0.06], ["disk", 0.1 + p.disk * 0.4], ["haze", 0.1], ["halo", 0.04 + p.halo * 0.04]]
    : [["bulge", 0.08 + p.core * 0.7], ["bar", barred ? 0.09 : 0], ["arm", 0.4], ["knot", 0.035], ["disk", 0.12 + p.disk], ["haze", 0.12], ["halo", 0.03 + p.halo * 0.04]];
  const total = w.reduce((s, [, x]) => s + x, 0);
  let acc = 0;
  const parts = w.filter(([, x]) => x > 0).map(([k, x]): [Part, number] => [k, (acc += x / total)]);
  parts[parts.length - 1][1] = 1;
  return { parts, arms, b, a0, bar, re: p.core * 0.9, sersic, ringR, knots, clumps, hue: LIN_PALETTE[p.color], dustHue: LIN_PALETTE[p.dust] };
}

/**
 * 입자 [from, to)를 채운다(빛 입자). dust = true면 먼지 입자(어두운 갈색, 일반 섞기로 별 앞에). stage 1~5: 1~2는 가운데 작은 덩어리,
 * 3은 구름과 반쯤, 4는 거의 제자리, 5는 완성(먼지 · 또렷한 팔).
 */
export function fillParticles(p: GalaxyParams, out: Particles, from: number, to: number, o: { stage?: number; dust?: boolean } = {}) {
  const sh = SHAPES.get(p.seed) ?? cacheShape(p), stage = o.stage ?? 5, ell = p.kind === "elliptical";
  const sharp = stage === 3 ? 0.45 : stage === 4 ? 0.82 : 1, preInfo = stage <= 2 && !o.dust ? preGalaxy(p) : null;
  const armAt = (arm: number, rho: number) => arm * ((Math.PI * 2) / sh.arms) + Math.log(Math.max(rho, sh.a0) / sh.a0) / sh.b;
  // 난수: 입자 i마다 (시드 · i · 용도)로 시작하는 mulberry32(hash.ts seededRandom과 같은 식)를, 입자마다 함수를 새로 만들지 않고(감속 폰에서 채우기가 프레임 예산 안에 들게).
  let st = 0;
  const r = () => { st = (st + 0x6d2b79f5) >>> 0; let t = st; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const g = () => (r() + r() + r() + r() - 2) * 1.7320508, salt = o.dust ? 0x2545f491 : 0x51ed270b, base = Math.imul(p.seed ^ salt, 0x9e3779b1);
  for (let i = from; i < Math.min(to, out.n); i++) {
    st = (base + Math.imul(i + 1, 0x85ebca6b)) >>> 0;
    let x = 0, y = 0, z = 0, size = 0.7 + r() * 0.5, kind: number = PK.star, twinkle = 0, flag = 0;
    let col: V3 | undefined, bright = 0.6 + r() * 0.5;
    if (o.dust) {
      // 먼지: 나선은 팔 안쪽 가장자리, 고리는 고리 안쪽, 그 밖은 덩어리 둘레 얼룩.
      kind = PK.dust; col = mix3(DUST_BROWN, [sh.dustHue[0] * 0.06, sh.dustHue[1] * 0.05, sh.dustHue[2] * 0.04], 0.35); bright = 1;
      if (p.kind === "spiral" || p.kind === "barred") {
        const arm = Math.floor(r() * sh.arms), rho = sh.a0 + (1 - Math.pow(1 - r(), 0.7)) * (0.95 - sh.a0), a = armAt(arm, rho) - 0.17 + g() * 0.05, w = g() * p.spread * 0.45 * (0.3 + rho);
        x = Math.cos(a) * rho - Math.sin(a) * w; y = Math.sin(a) * rho + Math.cos(a) * w; z = g() * 0.006;
      } else if (p.kind === "ring") {
        const a = r() * Math.PI * 2, rho = sh.ringR - 0.07 + g() * 0.03; x = Math.cos(a) * rho; y = Math.sin(a) * rho; z = g() * 0.006;
      } else {
        const c = sh.clumps[Math.floor(r() * sh.clumps.length)], k = ell ? 0.6 : 1;
        x = (c.x + g() * c.s * 1.3) * k; y = (c.y + g() * c.s * 1.3) * k * (ell ? p.flat : 1); z = g() * 0.02;
      }
      size = 4 + r() * 3; flag = 0.16 + r() * 0.22;
    } else if (stage <= 2) {
      // 1단계 「별」 · 2단계 「성단」(7.3): 은하 모양과 상관없이 그리는 모양만 — 단계 규칙은 그대로. 회절 십자는 장면이 따로(preGalaxyCrosses).
      const pre = preInfo!;
      if (stage <= 1) {
        // 밝은 별: 흰 심 + 그 둘레 흰빛 + 팔레트 주색 후광(가우시안). 심과 흰빛은 4~7초(시드)로 함께 반짝인다.
        const roll = r();
        if (i === 0) { kind = PK.star; col = WHITE; bright = 1.4; size = 2.4; flag = 1; twinkle = pre.period; }
        else if (roll < 0.25) { const q = g() * 0.03, u = r() * 2 - 1, a = r() * Math.PI * 2, s0 = Math.sqrt(1 - u * u); x = q * s0 * Math.cos(a); y = q * s0 * Math.sin(a); z = q * u; kind = PK.star; col = mix3(WHITE, pre.vivid, 0.3); bright = 0.12 + r() * 0.1; size = 1.4 + r() * 0.6; flag = 1; twinkle = pre.period; }
        else { x = g() * 0.11; y = g() * 0.11; z = g() * 0.11; kind = PK.haze; col = pre.vivid; bright = (0.012 + r() * 0.013) * (300 / out.n); size = 3 + r() * 2; }
      } else {
        // 구상성단: 별 40~80개(밀도 ∝ r⁻² — 3D에서 반지름이 고르게) + 가운데 밝은 심 + 흐린 빛무리(가운데로 몰림).
        const u = r() * 2 - 1, a = r() * Math.PI * 2, s0 = Math.sqrt(1 - u * u);
        if (i === 0) { kind = PK.star; col = mix3(WHITE, WARM_WHITE, 0.3); bright = 2.2; size = 2.6; flag = 1; }
        else if (i <= pre.stars) { const q = 0.85 * (0.04 + 0.96 * r()); x = q * s0 * Math.cos(a); y = q * s0 * Math.sin(a); z = q * u; kind = PK.star; col = mix3(temp(0.45 + r() * 0.45), pre.hue, 0.15); bright = 0.9 + r() * 0.6; size = 1.3 + r() * 0.7; flag = 1; }
        else { const q = 0.55 * r() * r(); x = q * s0 * Math.cos(a); y = q * s0 * Math.sin(a); z = q * u; kind = PK.haze; col = mix3(WARM_WHITE, pre.vivid, 0.3); bright = (0.05 + r() * 0.04) * (400 / out.n); size = 2.5 + r() * 1.5; }
      }
    } else {
      const roll = r();
      let part: Part = sh.parts[0][0];
      for (const [k, at] of sh.parts) if (roll < at) { part = k; break; }
      switch (part) {
        case "bulge": {
          // 세르식 n(2~4): 반지름 x ~ Gamma(2n) → r = re·(x/bn)^n (2D 표면 밝기 분포). 방향은 구면 고르게, z는 0.65배(납작한 타원체).
          let prod = 1; for (let k = 0; k < sh.sersic * 2; k++) prod *= 1 - r() * 0.9999;
          const bn = 2 * sh.sersic - 1 / 3, re = p.kind === "ring" ? sh.re * 0.6 : sh.re;
          let rho = re * Math.pow(-Math.log(prod) / bn, sh.sersic); if (rho > 0.85) rho = 0.85 * r();
          const u = r() * 2 - 1, a = r() * Math.PI * 2, s = Math.sqrt(1 - u * u);
          x = rho * s * Math.cos(a); y = rho * s * Math.sin(a); z = rho * u * 0.65;
          kind = PK.bulge; col = mix3(WARM_WHITE, GOLD, Math.min(1, (rho / 0.5) * 0.75 + r() * 0.2)); bright = 0.26 + r() * 0.16; size = 1.1 + r() * 0.8;
          break;
        }
        case "bar": {
          x = g() * sh.bar * 0.5; y = g() * sh.bar * 0.12; z = g() * 0.03;
          kind = PK.bulge; col = mix3(WARM_WHITE, YELLOW, 0.3 + r() * 0.4); bright = 0.4 + r() * 0.15; size = 0.9 + r() * 0.5;
          break;
        }
        case "arm": case "haze": {
          const arm = Math.floor(r() * sh.arms), rho = sh.a0 + (1 - Math.pow(1 - r(), 0.6)) * (1.02 - sh.a0);
          const a = armAt(arm, rho) + g() * 0.06, w = g() * p.spread * (0.5 + 1.0 * rho) * (part === "haze" ? 1.8 : 1);
          x = Math.cos(a) * rho - Math.sin(a) * w; y = Math.sin(a) * rho + Math.cos(a) * w; z = g() * (0.01 + 0.03 * rho);
          col = mix3(temp(0.08 + r() * 0.4), sh.hue, 0.2 + r() * 0.15);
          // 팔 빛 안개: 크고 흐린 점 — 팔이 구슬 줄이 아니라 넓은 빛 띠로 보이게.
          if (part === "haze") { kind = PK.haze; bright = 0.025 + r() * 0.025; size = 6 + r() * 4; }
          break;
        }
        case "ring": {
          const a = r() * Math.PI * 2, rho = sh.ringR + g() * 0.04;
          x = Math.cos(a) * rho; y = Math.sin(a) * rho; z = g() * 0.02;
          col = mix3(temp(0.05 + r() * 0.35), sh.hue, 0.2 + r() * 0.15); bright = 0.7 + r() * 0.5;
          break;
        }
        case "knot": {
          // 별무리(HII): 분홍, 가운데는 조금 희게.
          if (p.kind === "irregular") { const c = sh.clumps.filter(k => k.pink)[0] ?? sh.clumps[0]; x = c.x + g() * c.s * 0.5; y = c.y + g() * c.s * 0.5; }
          else { const k = sh.knots[Math.floor(r() * sh.knots.length)] ?? { x: 0.5, y: 0 }; x = k.x + g() * 0.03; y = k.y + g() * 0.03; }
          z = g() * 0.012; kind = PK.knot; col = mix3(PINK, WHITE, r() * 0.3); bright = 0.55 + r() * 0.4; size = 0.9 + r() * 0.5;
          break;
        }
        case "disk": {
          const rho = (1 - Math.pow(1 - r(), 0.5)) * 0.95, a = r() * Math.PI * 2;
          x = Math.cos(a) * rho; y = Math.sin(a) * rho; z = g() * 0.03 * Math.max(0.2, rho);
          col = mix3(temp(0.35 + r() * 0.45), sh.hue, 0.2 + r() * 0.15); bright = 0.35 + r() * 0.3;
          break;
        }
        case "halo": {
          const rho = 0.25 + (1 - Math.pow(1 - r(), 0.5)) * (0.85 + p.halo * 0.3), u = r() * 2 - 1, a = r() * Math.PI * 2, s = Math.sqrt(1 - u * u);
          x = rho * s * Math.cos(a); y = rho * s * Math.sin(a); z = rho * u * 0.7;
          kind = PK.halo; col = mix3(temp(0.3 + r() * 0.5), sh.hue, 0.3); bright = 0.06 + r() * 0.06; size = 0.6 + r() * 0.3;
          break;
        }
        case "ebody": case "ehalo": {
          // 타원: 3D 가우시안(축비 flat), 섞은 폭으로 가운데가 더 빽빽하게. 금색, 색조(tone)만큼 은하 색. 바깥 헤일로는 넓고 흐리게.
          const halo = part === "ehalo", s = halo ? 0.32 + p.halo * 0.2 : 0.26 * (0.45 + 0.55 * r());
          x = g() * s; y = g() * s * p.flat; z = g() * s * p.flat * 0.85;
          // 색(7.5): 금색 3,800~4,500K, 가운데만 흰 쪽(5,500K). 은하 색조(tone)는 아주 조금만(예전 흰분홍 대신).
          const d = Math.min(1, Math.hypot(x, y) / 0.6), gold = halo ? mix3(K4500, K3800, 0.7) : d < 0.3 ? mix3(K5500, K4500, d / 0.3) : mix3(K4500, K3800, (d - 0.3) / 0.7);
          col = mix3(gold, halo ? sh.dustHue : sh.hue, p.tone * ELL_TINT);
          // 크고 흐린 입자로 매끈하게(목표의 금빛 타원은 알갱이가 보이지 않는다).
          kind = halo ? PK.halo : PK.bulge; bright = halo ? 0.016 + r() * 0.016 : 0.04 + r() * 0.03; size = halo ? 2.8 + r() * 2 : 2.6 + r() * 1.8;
          break;
        }
        case "clump": {
          const c = sh.clumps[Math.floor(r() * sh.clumps.length)];
          x = c.x + g() * c.s; y = c.y + g() * c.s; z = g() * 0.06;
          col = mix3(temp(0.1 + r() * 0.5), c.col, 0.3 + r() * 0.2); bright = 0.6 + r() * 0.5;
          break;
        }
        case "scatter": {
          x = g() * 0.42; y = g() * 0.32; z = g() * 0.08;
          col = mix3(temp(0.2 + r() * 0.6), sh.hue, 0.25); bright = 0.3 + r() * 0.3;
          break;
        }
      }
      col ??= WHITE;
      // 밝은 별(1%): 크고 밝게, 3~7초 주기로 반짝인다(반짝임은 밝은 별만).
      if ((kind === PK.star || kind === PK.knot) && r() < 0.01) { flag = 1; bright = 1.5 + r() * 1.5; size = 1.4 + r() * 0.8; twinkle = 3 + r() * 4; col = mix3(col, WHITE, 0.4); }
    }
    // 모이기 전 구름 자리(탄생 연출: 구름 → 제자리).
    const ca = r() * Math.PI * 2, cr = Math.sqrt(r()) * 1.1, cx = Math.cos(ca) * cr, cy = Math.sin(ca) * cr, cz = g() * 0.12;
    if (stage >= 3 && stage < 5) { x = cx + (x - cx) * sharp; y = cy + (y - cy) * sharp; z = cz + (z - cz) * sharp; }
    const j = i * 3;
    out.pos[j] = x; out.pos[j + 1] = y; out.pos[j + 2] = z;
    out.cloud[j] = cx; out.cloud[j + 1] = cy; out.cloud[j + 2] = cz;
    out.col[j] = col![0] * bright; out.col[j + 1] = col![1] * bright; out.col[j + 2] = col![2] * bright;
    out.size[i] = size; out.meta[j] = kind; out.meta[j + 1] = twinkle; out.meta[j + 2] = flag;
  }
}
const SHAPES = new Map<number, Shape>();
function cacheShape(p: GalaxyParams): Shape { if (SHAPES.size > 400) SHAPES.clear(); const s = shapeOf(p); SHAPES.set(p.seed, s); return s; }

/** 1 · 2단계 값(시드): 반짝임 주기 4~7초 · 성단 별 수 40~80 · 작은 십자 수 2~4 · 주색(팔레트, 선형). */
export function preGalaxy(p: GalaxyParams): { period: number; stars: number; crosses: number; hue: V3; vivid: V3 } {
  const r = seededRandom(hash32(`pre:${p.seed}`)), hue = LIN_PALETTE[p.color], m = Math.max(...hue);
  // 후광 색: 팔레트 주색(파스텔)을 진하게 — 밝기 1로 맞춘 뒤 거듭제곱(흰빛에 묻히지 않게).
  const vivid = hue.map(c => Math.pow(c / m, 1.8)) as unknown as V3;
  return { period: 4 + r() * 3, stars: 40 + Math.floor(r() * 41), crosses: 2 + Math.floor(r() * 3), hue, vivid };
}
/**
 * 1 · 2단계의 회절 십자(7.3, 긴 4갈래 + 짧은 4갈래 · 45도 엇갈림): 은하 좌표의 자리 · 전체 길이(은하 반지름 1 기준) · 선형 색 · 세기 · 반짝임 주기.
 * 1단계 = 가운데 하나, 전체 길이 2(= 은하 지름 — 등급 지름이 십자 끝에서 끝까지). 2단계 = 성단의 별 2~4개에 작은 십자(그 별 입자와 같은 자리).
 */
export function preGalaxyCrosses(p: GalaxyParams, stage: number): { x: number; y: number; z: number; size: number; col: V3; gain: number; period: number }[] {
  if (stage > 2) return [];
  const pre = preGalaxy(p);
  if (stage <= 1) return [{ x: 0, y: 0, z: 0, size: 2, col: mix3(WHITE, pre.vivid, 0.3), gain: 1.5, period: pre.period }];
  const n = pre.crosses + 1, buf = makeParticles(n);
  fillParticles(p, buf, 0, n, { stage: 2 });
  const r = seededRandom(hash32(`cross:${p.seed}`));
  return Array.from({ length: pre.crosses }, (_, k) => { const j = (k + 1) * 3; return { x: buf.pos[j], y: buf.pos[j + 1], z: buf.pos[j + 2], size: 0.3 + r() * 0.15, col: mix3(WHITE, pre.hue, 0.2), gain: 1, period: 0 }; });
}

/** 별 하나(2D 대체 · SVG용, 기울기 · 회전을 건 화면 좌표). css = 표시 색, cx · cy = 구름 자리. */
export type Star = { x: number; y: number; z: number; size: number; alpha: number; cx: number; cy: number; css: string; dust: boolean };
const enc = (c: number) => Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055));
/** 은하 좌표 → 화면(원반 안 회전 spin → 기울기 tilt → 화면 회전각 pa). 위가 -y(캔버스). */
export function projector(p: GalaxyParams) {
  const cs = Math.cos(p.spin), sn = Math.sin(p.spin), ct = Math.cos(p.tilt), st = Math.sin(p.tilt), cp = Math.cos(p.pa), sp = Math.sin(p.pa);
  return (x: number, y: number, z: number): [number, number, number] => {
    const u = x * cs - y * sn, v0 = x * sn + y * cs, v = v0 * ct - z * st, w = v0 * st + z * ct;
    return [u * cp - v * sp, u * sp + v * cp, w];
  };
}
/**
 * 은하 별 목록(2D 대체 · 미리보기 SVG): fillParticles와 같은 입자를 화면 좌표로. stage 1~5, count = 완성 기준 빛 입자 수(먼지는 그 비율만큼 더한다).
 * 먼지는 맨 뒤(일반 섞기로 앞에 칠해 팔 사이 먼지띠).
 */
export function galaxyStars(p: GalaxyParams, stage = 5, count = 900): Star[] {
  const nl = lightCount(count, stage), nd = dustCount(p, count, stage), L = makeParticles(nl), D = makeParticles(nd), proj = projector(p), out: Star[] = [];
  fillParticles(p, L, 0, nl, { stage }); fillParticles(p, D, 0, nd, { stage, dust: true });
  for (const [buf, dust] of [[L, false], [D, true]] as const) for (let i = 0; i < buf.n; i++) {
    const j = i * 3, [x, y, z] = proj(buf.pos[j], buf.pos[j + 1], buf.pos[j + 2]), [cx, cy] = proj(buf.cloud[j], buf.cloud[j + 1], 0);
    const r = buf.col[j], g = buf.col[j + 1], b = buf.col[j + 2], m = Math.max(r, g, b, 1e-6);
    out.push({ x, y, z, cx, cy, dust, size: buf.size[i] * (dust ? 1.1 : 1), alpha: dust ? buf.meta[j + 2] : Math.min(1, m * 0.62), css: dust ? `rgb(${enc(r)},${enc(g)},${enc(b)})` : `rgb(${enc(r / m)},${enc(g / m)},${enc(b / m)})` });
  }
  return out;
}

type Rgb = readonly [number, number, number];
const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb => [0, 1, 2].map(i => Math.round(a[i] + (b[i] - a[i]) * t)) as unknown as Rgb;
export type GlowLayer = { radius: number; alpha: number; rgb: Rgb };
/**
 * 밝은 중심의 빛번짐(단위 원 기준 반지름 · 세기 · 색). 타원은 둘레까지 크게, 불규칙은 약하게. 색은 따뜻한 흰빛을 색조(tone)만큼 은하 색으로.
 * outer = 타원의 바깥 헤일로 빛무리(넓이 · 세기 = halo, 색 = 먼지 색 쪽). 그 밖의 모양은 null.
 * axis = 빛번짐 짧은 축 비율(기울기 × 납작함) — 방향은 p.pa.
 */
export function galaxyGlow(p: GalaxyParams): GlowLayer & { axis: number; outer: GlowLayer | null } {
  const ell = p.kind === "elliptical", k = ell ? 1.3 : p.kind === "irregular" ? 0.7 : 1;
  return {
    // 타원(7.5)은 금색(4,500K 쪽, 바깥 헤일로 3,800K) — 은하 색조는 조금만.
    radius: Math.min(0.9, p.core * 2.6 * k), alpha: p.glow * (p.kind === "irregular" ? 0.55 : 0.9), rgb: ell ? mixRgb(GOLD_RGB, PALETTE[p.color], p.tone * ELL_TINT) : mixRgb(WARM_RGB, PALETTE[p.color], CENTER_TINT + p.tone),
    axis: Math.max(0.3, Math.cos(p.tilt) * p.flat),
    outer: ell ? { radius: 0.72 + p.halo * 0.3, alpha: 0.05 + p.halo * 0.13, rgb: mixRgb(AMBER_RGB, PALETTE[p.dust], 0.1) } : null,
  };
}


/** 나만 아는 나 15문항을 끝내면 생기는 안쪽 빛무리 층(엷은 점 고리, 은하 좌표 반지름 0.26 둘레). */
export function innerHalo(p: GalaxyParams, count = 260): Star[] {
  const r = seededRandom(hash32(`halo:${p.seed}`)), proj = projector(p), out: Star[] = [], g = () => (r() + r() + r() + r() - 2) * 1.7320508;
  for (let i = 0; i < count; i++) {
    // 타원은 고리 대신 핵 둘레 빛무리(7.10 — 타원 은하에 점 고리가 보이면 안 된다, galaxyMesh setHalo와 같은 모양).
    if (p.kind === "elliptical") { const [x, y, z] = proj(g() * 0.13, g() * 0.13 * p.flat, 0); out.push({ x, y, z, size: 1.4, alpha: 0.08 + r() * 0.08, cx: 0, cy: 0, css: "rgb(255,232,196)", dust: false }); continue; }
    const a = r() * Math.PI * 2, rad = 0.26 + (r() - 0.5) * 0.12, [x, y, z] = proj(Math.cos(a) * rad, Math.sin(a) * rad, 0);
    out.push({ x, y, z, size: 0.55, alpha: 0.25 + r() * 0.2, cx: 0, cy: 0, css: "rgb(255,244,226)", dust: false });
  }
  return out;
}

type Ctx2D = Pick<CanvasRenderingContext2D, "fillStyle" | "globalAlpha" | "beginPath" | "arc" | "fill">;
/**
 * 별을 그린다(WebGL이 없을 때의 2D 대체 · 카드 대체). 둥근 점(arc) — 네모 점 금지(REDESIGN-01 0장 1번). t = 0 구름 → 1 제자리(탄생 연출).
 */
export function paintStars(ctx: Ctx2D, stars: readonly Star[], at: { x: number; y: number; radius: number; t?: number; alpha?: number; dpr?: number }) {
  const t = at.t ?? 1, e = t >= 1 ? 1 : 1 - Math.pow(1 - t, 3), A = at.alpha ?? 1, px = at.dpr ?? 1;
  for (const s of stars) {
    const x = at.x + (s.cx + (s.x - s.cx) * e) * at.radius, y = at.y + (s.cy + (s.y - s.cy) * e) * at.radius;
    const d = Math.max(0.7, s.size * px);
    ctx.globalAlpha = Math.min(1, s.alpha * A);
    ctx.fillStyle = s.css;
    ctx.beginPath(); ctx.arc(x, y, d / 2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
/** 중심 빛번짐을 더한다(밝게 겹치기). 같은 값으로 미리보기 SVG도 그린다. */
/** 빛번짐 색 멈춤(가운데 → 바깥): 중심 빛과 바깥 헤일로가 같은 꼴. */
const GLOW_STOPS: readonly (readonly [number, number])[] = [[0, 1], [0.18, 0.55], [0.5, 0.14], [1, 0]];
const OUTER_STOPS: readonly (readonly [number, number])[] = [[0, 1], [0.45, 0.6], [1, 0]];
export function paintGlow(ctx: CanvasRenderingContext2D, p: GalaxyParams, at: { x: number; y: number; radius: number; alpha?: number }) {
  const g = galaxyGlow(p), prev = ctx.globalCompositeOperation;
  ctx.globalCompositeOperation = "lighter";
  for (const [layer, stops] of [[g.outer, OUTER_STOPS], [g, GLOW_STOPS]] as const) {
    if (!layer) continue;
    const R = layer.radius * at.radius, a = layer.alpha * (at.alpha ?? 1), [r0, g0, b0] = layer.rgb;
    if (R <= 0 || a <= 0) continue;
    const grad = ctx.createRadialGradient(at.x, at.y, 0, at.x, at.y, R);
    for (const [o, k] of stops) grad.addColorStop(o, `rgba(${r0},${g0},${b0},${(a * k).toFixed(3)})`);
    // 원을 짧은 축(axis)으로 눌러 화면 위 회전각(pa)으로 돌린다 — 별의 기울기 · 회전과 같다.
    ctx.save(); ctx.translate(at.x, at.y); ctx.rotate(p.pa); ctx.scale(1, g.axis); ctx.translate(-at.x, -at.y);
    ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(at.x, at.y, R, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }
  ctx.globalCompositeOperation = prev;
}


/** 하늘에 그리는 친구 은하 상한(그 뒤는 그리지 않는다). 배치는 render/layout.ts(무리 · 결정론). */
export const SKY_DRAW_MAX = 100;

/**
 * 링크 미리보기 · 모아 보기용 은하 SVG(서버 next/og가 그린다): 같은 입자 · 같은 빛번짐. 사진은 쓰지 않는다.
 * px = 별 크기 배율(카드 · 미리보기는 하늘보다 크게 그려 별도 그만큼 키운다).
 */
/**
 * SVG 칠(3장 og:image · 미리보기): 별은 <circle>에 원형 그라데이션 칠, 그라데이션은 색마다 defs 하나를 같이 쓴다(색은 채널마다 SVG_STEP 단계로 묶는다). 네모 없음.
 * 같은 SvgPaint로 여러 은하 · 배경을 그리면 defs가 한 벌로 모인다.
 */
export const SVG_STEP = 24;
export class SvgPaint {
  readonly defs: string[] = [];
  private readonly ids = new Map<string, string>();
  /** css = "rgb(r,g,b)". 같은 묶음 색이면 같은 id. */
  grad(css: string, soft = false): string {
    const m = /rgb\((\d+),(\d+),(\d+)\)/.exec(css), q = (v: string) => Math.min(255, Math.round(Number(v) / SVG_STEP) * SVG_STEP);
    const key = `${m ? `${q(m[1])},${q(m[2])},${q(m[3])}` : "255,255,255"}${soft ? "s" : ""}`;
    let id = this.ids.get(key);
    if (!id) {
      id = `c${this.ids.size}`; this.ids.set(key, id);
      const c = `rgb(${key.replace(/s$/, "")})`;
      this.defs.push(soft ? `<radialGradient id="${id}"><stop offset="0" stop-color="${c}" stop-opacity="0.9"/><stop offset="0.5" stop-color="${c}" stop-opacity="0.35"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`
        : `<radialGradient id="${id}"><stop offset="0" stop-color="${c}"/><stop offset="0.3" stop-color="${c}" stop-opacity="0.75"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`);
    }
    return id;
  }
  /** 은하 하나(가운데 cx · cy, 반지름 radius px): 바깥 헤일로 → 별 · 먼지(원) → 중심 빛번짐. 요소 수 = 별 수 + 2. */
  galaxy(p: GalaxyParams, cx: number, cy: number, radius: number, o: { count?: number; px?: number; stage?: number; halo?: boolean } = {}): string {
    const px = o.px ?? radius / 135, g = galaxyGlow(p), stars = [...galaxyStars(p, o.stage ?? 5, o.count ?? 2800), ...(o.halo ? innerHalo(p) : [])];
    const circles = stars.map(st => {
      const r = +Math.max(0.6, st.size * px * 1.7).toFixed(2), x = +(cx + st.x * radius).toFixed(1), y = +(cy + st.y * radius).toFixed(1);
      return `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#${this.grad(st.css)})" opacity="${Math.min(1, st.alpha * (st.dust ? 1 : 1.15)).toFixed(2)}"/>`;
    });
    const deg = +(p.pa * 180 / Math.PI).toFixed(1), glow: string[] = [];
    for (const [layer, stops] of [[g.outer, OUTER_STOPS], [g, GLOW_STOPS]] as const) {
      if (!layer) { glow.push(""); continue; }
      const id = `g${this.defs.length}`, [r0, g0, b0] = layer.rgb, R = +(layer.radius * radius).toFixed(1), ry = +(R * g.axis).toFixed(1);
      this.defs.push(`<radialGradient id="${id}">${stops.map(([o2, k]) => `<stop offset="${o2}" stop-color="rgb(${r0},${g0},${b0})" stop-opacity="${(layer.alpha * k).toFixed(3)}"/>`).join("")}</radialGradient>`);
      glow.push(`<ellipse cx="${cx}" cy="${cy}" rx="${R}" ry="${ry}" fill="url(#${id})" transform="rotate(${deg} ${cx} ${cy})"/>`);
    }
    // 바깥 헤일로는 별 아래, 중심 빛은 별 위.
    return `${glow[0]}${circles.join("")}${glow[1]}`;
  }
}
export function galaxySvg(seed: number, size: number, opts: { count?: number; px?: number } = {}): string {
  const p = galaxyParams(seed), half = size / 2, paint = new SvgPaint();
  const body = paint.galaxy(p, half, half, half * 0.9, { count: opts.count, px: opts.px ?? size / 300 });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><defs>${paint.defs.join("")}</defs>${body}</svg>`;
}

function oklchLinear(L: number, C: number, hDeg: number): number[] {
  const h = (hDeg * Math.PI) / 180, a = C * Math.cos(h), b = C * Math.sin(h);
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b, m_ = L - 0.1055613458 * a - 0.0638541728 * b, s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ ** 3, m = m_ ** 3, s = s_ ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}
/** 그 밝기 · 색상에서 sRGB 안에 드는 진하기(C 이하, 0.0025씩 줄임). */
function inGamutChroma(L: number, C: number, hDeg: number): number {
  let c = C;
  while (c > 0 && oklchLinear(L, c, hDeg).some(v => v < 0 || v > 1)) c -= 0.0025;
  return Math.max(0, c);
}
function oklchToRgb(L: number, C: number, hDeg: number): [number, number, number] {
  const lin = oklchLinear(L, C, hDeg);
  return lin.map(v => { const c = Math.max(0, Math.min(1, v)); return Math.round((c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055) * 255); }) as [number, number, number];
}
