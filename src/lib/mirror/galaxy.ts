/**
 * 절차적 은하(docs/mirror/SPEC.md 「하늘」 · 「연출」 · 「공유」). 순수 함수: 같은 시드면 늘 같은 은하. 하늘 · 공유 카드 · 링크 미리보기가 이 계산 하나를 쓴다.
 *  - 시드마다 다르게(덕짱 3 답 · 시안 맞추기 A): 모양 5종(나선 · 막대나선 · 고리 · 타원 · 불규칙) × 팔 수(2~4) · 감김 · 팔 폭 · 매듭(별 무리) 수 ×
 *    별빛 색과 먼지 색(밝기 · 진하기를 맞춘 12색 중 서로 다른 둘) × 중심 크기 · 빛번짐 세기 × 밀도(팔 · 원반 · 먼지 비율) × 바깥 헤일로.
 *  - 보는 방향(덕짱 4 답 6): 모든 모양이 기울기(정면 ~ 비스듬, 약 66도까지)와 화면 위 회전각을 시드로 가진다. 원반 안 회전(spin)은 팔 위치만 바꾼다.
 *  - 타원(덕짱 4 답 6): 하늘에서 12개 중 1개 꼴(KIND_ROLL — 고르기가 모양 비율을 바꾸지 않게 pickDiverseSeed는 모양을 시드 그대로 둔다).
 *    타원끼리도 납작함(flat) · 색조(tone: 중심 · 빛번짐이 은하 색으로 물드는 정도) · 바깥 헤일로(halo: 넓이 · 밀도 · 색 빛무리)가 다르다.
 *  - 밝은 중심의 빛번짐은 별 목록과 따로(galaxyGlow) — 캔버스는 paintGlow, 미리보기 SVG는 원형 그라데이션으로 같은 값을 그린다.
 *  - 새 은하는 그 하늘의 은하들과 가장 멀어지는 후보 시드를 고른다(pickDiverseSeed). 고른 시드를 저장해 두면 다시 그려도 같다.
 */
import { hash32, seededRandom } from "./hash";

export const GALAXY_KINDS = ["spiral", "barred", "elliptical", "irregular", "ring"] as const;
export type GalaxyKind = typeof GALAXY_KINDS[number];
export type GalaxyParams = {
  seed: number; kind: GalaxyKind; arms: number; wind: number; color: number; dust: number;
  /** 기울기(0 정면 ~ 약 1.15 비스듬). */ tilt: number; /** 원반 안 회전(팔 위치). */ spin: number; /** 화면 위 회전각(기운 은하의 긴 축 방향). */ pa: number;
  /** 타원의 납작함(짧은 축 / 긴 축, 그 밖은 1). */ flat: number; /** 색조: 중심 · 빛번짐이 은하 색으로 물드는 정도 0~1. */ tone: number; /** 바깥 헤일로 넓이 · 밀도 0~1. */ halo: number;
  /** 팔 폭. */ spread: number; /** 중심(팽대부) 크기. */ core: number; /** 빛번짐 세기 0~1. */ glow: number; /** 팔 위 별 무리 수. */ knots: number;
  /** 별 · 먼지 비율(밀도 차): 원반에 흩어진 별, 먼지. */ disk: number; dustiness: number;
};

/** 팔레트 12색: OKLCH 밝기 0.80 · 진하기 0.09에서 색상만 30도씩(형광색 없음, 서로 튀지 않게). */
export const PALETTE: readonly (readonly [number, number, number])[] = Array.from({ length: 12 }, (_, i) => oklchToRgb(0.8, 0.09, 15 + i * 30));
export const paletteCss = (i: number, a = 1): string => { const [r, g, b] = PALETTE[((i % 12) + 12) % 12]; return `rgba(${r},${g},${b},${a})`; };
/** 중심 별빛(따뜻한 흰색) — 팔레트 45도(살구) 쪽. */
const WARM = 1;
/** 모양 비율(누적): 나선 38% · 막대나선 25% · 고리 13% · 타원 8.3%(12개 중 1개) · 불규칙 15.7%. */
const KIND_ROLL: readonly [GalaxyKind, number][] = [["spiral", 0.38], ["barred", 0.63], ["ring", 0.76], ["elliptical", 0.843], ["irregular", 1]];
const WARM_RGB = [255, 246, 232] as const;

export function galaxyParams(seed: number): GalaxyParams {
  const r = seededRandom(seed >>> 0), roll = r();
  const kind = KIND_ROLL.find(([, at]) => roll < at)![0], color = Math.floor(r() * 12), ell = kind === "elliptical";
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

/** 별 하나. c = 이 별만의 팔레트 색(먼지 · 중심), 없으면 은하 색. tint 0 = 흰빛, 1 = 그 색. */
export type Star = { x: number; y: number; size: number; alpha: number; tint: number; cx: number; cy: number; c?: number };
/**
 * 은하 별 목록(단위 원 [-1, 1], 기울기 · 회전 반영). stage: 1 별 · 2 성단 · 3 성운 · 4 은하 · 5 완성 은하(또렷한 팔 · 매듭 · 색 먼지 · 빛무리).
 * cx · cy = 뭉치기 전 구름 위치(탄생 연출이 구름 → 제자리로 옮긴다). count = 별 수(먼지 · 빛무리는 그 비율만큼 더한다).
 */
export function galaxyStars(p: GalaxyParams, stage = 5, count = 900): Star[] {
  const r = seededRandom(hash32(`stars:${p.seed}`)), out: Star[] = [];
  const n = stage <= 1 ? Math.round(count * 0.1) : stage === 2 ? Math.round(count * 0.18) : stage === 3 ? Math.round(count * 0.45) : stage === 4 ? Math.round(count * 0.75) : count;
  const gauss = () => { let u = 0; for (let i = 0; i < 4; i++) u += r(); return (u - 2) / 2; };
  const cosT = Math.cos(p.tilt), cs = Math.cos(p.spin), sn = Math.sin(p.spin), cp = Math.cos(p.pa), sp = Math.sin(p.pa), ell = p.kind === "elliptical";
  const sharp = stage >= 5 ? 1 : stage === 4 ? 0.65 : 0;
  // 팔 위 매듭(별 무리) 자리: 팔 번호 · 반지름(시드 고정).
  const knotAt = Array.from({ length: p.knots }, (_, i) => ({ arm: i % Math.max(1, p.arms), rad: 0.25 + (hash32(`${p.seed}:knot:${i}`) / 4294967296) * 0.65 }));
  const armAngle = (arm: number, rad: number) => arm * (Math.PI * 2 / p.arms) + Math.log(1 + rad * 5) * p.wind * 2.4;
  const push = (x: number, y: number, o: Omit<Star, "x" | "y" | "cx" | "cy">) => {
    const ca = r() * Math.PI * 2, cr = Math.sqrt(r()) * 1.1;
    // 원반 안 회전(spin) → 기울기(짧은 축 cos) → 화면 위 회전(pa).
    const u = x * cs - y * sn, v = (x * sn + y * cs) * cosT;
    out.push({ x: u * cp - v * sp, y: u * sp + v * cp, cx: Math.cos(ca) * cr, cy: Math.sin(ca) * cr, ...o });
  };
  const starSize = (core: number) => 0.55 + Math.pow(r(), 7) * 1.25 + core * 0.35;
  for (let i = 0; i < n; i++) {
    const roll = r();
    let x: number, y: number, inCore = false, tint: number;
    if (stage <= 2) {
      // 별 · 성단: 가운데 작은 덩어리
      const rad = Math.abs(gauss()) * (stage === 1 ? 0.2 : 0.34), a = r() * Math.PI * 2;
      x = Math.cos(a) * rad; y = Math.sin(a) * rad; inCore = true; tint = 0.1;
    } else if (stage === 3 && roll < 0.6) {
      const rad = Math.pow(r(), 1.5) * 0.9, a = r() * Math.PI * 2;
      x = Math.cos(a) * rad * 1.1; y = Math.sin(a) * rad * 0.85; tint = 0.5;
    } else if (roll < 0.12 + p.core * 0.9) {
      // 중심(팽대부): 작은 별이 빽빽하게. 막대나선은 막대처럼 길게.
      const rad = Math.abs(gauss()) * p.core * 1.6, a = r() * Math.PI * 2;
      x = Math.cos(a) * rad * (p.kind === "barred" ? 2.4 : 1); y = Math.sin(a) * rad * (p.kind === "barred" ? 0.7 : 1); inCore = true; tint = 0.15;
    } else if (ell) {
      // 타원: 납작함(flat)대로, 헤일로가 넓을수록 바깥까지 퍼진다(밀도가 덜 몰림). 별빛은 색조만큼 은하 색.
      const rad = Math.pow(r(), 2.6 - p.halo * 1.1) * (0.8 + p.halo * 0.25), a = r() * Math.PI * 2;
      x = Math.cos(a) * rad; y = Math.sin(a) * rad * p.flat; tint = p.tone * 0.6 + rad * 0.5;
    } else if (p.kind === "irregular") {
      // 불규칙: 휘어진 띠를 따라 별 무리 5~7개 + 흩어진 별
      const lobes = 5 + (p.seed % 3), lobe = Math.floor(r() * lobes), u = lobe / (lobes - 1) - 0.5;
      const bend = (hash32(`${p.seed}:bend`) / 4294967296 - 0.5) * 1.6, jl = hash32(`${p.seed}:lobe:${lobe}`) / 4294967296 - 0.5;
      if (roll < 0.4) { x = gauss() * 0.5; y = gauss() * 0.42; } else { x = u * 1.2 + gauss() * 0.14; y = bend * (u * u - 0.08) * 1.4 + jl * 0.4 + gauss() * 0.13; }
      tint = 0.45 + r() * 0.4;
    } else if (roll < 0.12 + p.core * 0.9 + p.disk) {
      // 원반에 흩어진 별(밀도 차의 바탕)
      const rad = Math.pow(r(), 0.7) * 0.95, a = r() * Math.PI * 2;
      x = Math.cos(a) * rad; y = Math.sin(a) * rad; tint = 0.5 + rad * 0.3;
    } else if (p.kind === "ring") {
      const a = r() * Math.PI * 2, rad = 0.68 + gauss() * p.spread * 0.9;
      x = Math.cos(a) * rad; y = Math.sin(a) * rad; tint = 0.55 + r() * 0.35;
    } else {
      // 나선 · 막대나선: 로그 나선 팔. 일부는 팔 위 매듭에 모인다.
      const knot = r() < 0.28 ? knotAt[Math.floor(r() * knotAt.length)] : null;
      const start = p.kind === "barred" ? 0.22 : 0, reach = 0.86 - start;
      const arm = knot ? knot.arm : Math.floor(r() * p.arms), rad = knot ? knot.rad * reach + gauss() * 0.04 : 0.1 + Math.pow(r(), 0.85) * reach;
      const a = armAngle(arm, rad) + (1 - sharp) * (r() - 0.5) * 3;
      const w = gauss() * p.spread * (0.4 + rad) * (knot ? 0.45 : 1) * (sharp ? 1 : 2.5);
      x = Math.cos(a) * (rad + start) + Math.cos(a + Math.PI / 2) * w; y = Math.sin(a) * (rad + start) + Math.sin(a + Math.PI / 2) * w;
      tint = 0.3 + rad * 0.5;
      // 팔의 빛 안개: 조금 큰 흐린 점(팔이 두껍고 밝게 보이게).
      if (!knot && r() < 0.3) { push(x, y, { size: 1.6 + r() * 1.2, alpha: 0.07 + r() * 0.1, tint }); continue; }
    }
    const d = Math.hypot(x, y), core = Math.max(0, 1 - d / Math.max(0.1, p.core * 2.2));
    const bright = r() < 0.012;
    // 중심 별: 따뜻한 흰빛. 색조가 있으면(타원) 그만큼 은하 색으로 물든다.
    const warm = ell ? { c: p.color, tint: p.tone * (0.45 + r() * 0.35) } : { c: WARM, tint: 0.12 + r() * 0.1 };
    push(x, y, { size: bright ? 1.9 + r() * 0.9 : starSize(core), alpha: bright ? 1 : Math.min(1, 0.32 + r() * 0.5 + core * 0.35), tint: Math.min(1, tint + r() * 0.15), ...(inCore || core > 0.5 ? warm : {}) });
  }
  if (stage >= 4) {
    // 색 먼지: 팔 안쪽(나선) · 고리 · 띠를 따라 큰 흐린 점, 은하 색과 다른 색.
    const m = Math.round(count * p.dustiness * (stage >= 5 ? 1 : 0.5));
    for (let i = 0; i < m; i++) {
      let x: number, y: number;
      if (p.arms >= 2) { const arm = Math.floor(r() * p.arms), rad = 0.18 + Math.pow(r(), 0.8) * 0.8, a = armAngle(arm, rad) - 0.28 + gauss() * 0.12; x = Math.cos(a) * rad; y = Math.sin(a) * rad; }
      else if (p.kind === "ring") { const a = r() * Math.PI * 2, rad = 0.6 + gauss() * 0.12; x = Math.cos(a) * rad; y = Math.sin(a) * rad; }
      else { const a = r() * Math.PI * 2, rad = 0.15 + Math.pow(r(), 0.8) * 0.8; x = Math.cos(a) * rad * 1.1; y = Math.sin(a) * rad * (ell ? p.flat : 0.8); }
      push(x, y, { size: 1.5 + r() * 1.8, alpha: 0.07 + r() * 0.14, tint: 1, c: r() < 0.7 ? p.dust : p.color });
    }
  }
  // 완성 은하: 바깥 헤일로(아주 작은 흐린 점) — 넓이 · 밀도는 시드(halo)마다. 타원은 헤일로 색을 먼지 색으로도 섞는다.
  if (stage >= 5) for (let i = 0; i < count * (0.08 + p.halo * 0.22); i++) {
    const a = r() * Math.PI * 2, rad = 0.2 + Math.pow(r(), 0.7) * (0.78 + p.halo * 0.3);
    push(Math.cos(a) * rad, Math.sin(a) * rad * (ell ? p.flat : 1), { size: 0.5, alpha: 0.1 + r() * 0.12, tint: 1, ...(ell && r() < p.halo * 0.6 ? { c: p.dust } : {}) });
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
  const ell = p.kind === "elliptical", k = ell ? 1.9 : p.kind === "irregular" ? 0.7 : 1;
  return {
    radius: Math.min(0.9, p.core * 2.6 * k), alpha: p.glow * (p.kind === "irregular" ? 0.55 : 0.9), rgb: mixRgb(WARM_RGB, PALETTE[p.color], p.tone),
    axis: Math.max(0.3, Math.cos(p.tilt) * p.flat),
    outer: ell ? { radius: 0.72 + p.halo * 0.3, alpha: 0.05 + p.halo * 0.13, rgb: mixRgb(WARM_RGB, PALETTE[p.dust], 0.6) } : null,
  };
}

/** 나만 아는 나 15문항을 끝내면 생기는 안쪽 빛무리 층(엷은 점 고리). */
export function innerHalo(p: GalaxyParams, count = 260): Star[] {
  const r = seededRandom(hash32(`halo:${p.seed}`)), cosT = Math.cos(p.tilt), cp = Math.cos(p.pa), sp = Math.sin(p.pa), out: Star[] = [];
  for (let i = 0; i < count; i++) {
    const a = r() * Math.PI * 2, rad = 0.26 + (r() - 0.5) * 0.12, u = Math.cos(a) * rad, v = Math.sin(a) * rad * cosT * p.flat;
    out.push({ x: u * cp - v * sp, y: u * sp + v * cp, size: 0.55, alpha: 0.25 + r() * 0.2, tint: 0.3, cx: 0, cy: 0 });
  }
  return out;
}

/** 별 색(css): 흰빛 → 그 별의 색(c) 또는 은하 색. */
export const starRgb = (s: Pick<Star, "tint" | "c">, color: number): string => {
  const [cr, cg, cb] = PALETTE[(s.c ?? color) % 12], t = s.tint;
  return `rgb(${Math.round(255 + (cr - 255) * t)},${Math.round(255 + (cg - 255) * t)},${Math.round(255 + (cb - 255) * t)})`;
};

type Ctx2D = Pick<CanvasRenderingContext2D, "fillStyle" | "fillRect" | "globalAlpha">;
/**
 * 별을 그린다(브라우저 캔버스 공용). 작은 사각 점이라 또렷하고 빠르다. t = 0 구름 → 1 제자리(탄생 연출).
 */
export function paintStars(ctx: Ctx2D, stars: readonly Star[], color: number, at: { x: number; y: number; radius: number; t?: number; alpha?: number; dpr?: number }) {
  const t = at.t ?? 1, e = t >= 1 ? 1 : 1 - Math.pow(1 - t, 3), A = at.alpha ?? 1, px = at.dpr ?? 1;
  for (const s of stars) {
    const x = at.x + (s.cx + (s.x - s.cx) * e) * at.radius, y = at.y + (s.cy + (s.y - s.cy) * e) * at.radius;
    const w = s.size * px;
    ctx.globalAlpha = Math.min(1, s.alpha * A);
    ctx.fillStyle = starRgb(s, color);
    ctx.fillRect(x - w / 2, y - w / 2, w, w);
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

/** 하늘 배치: 내 은하는 가운데(0, 0), 친구 은하는 도착 순서대로 나선(보겔 나선)을 따라 바깥으로. 반지름 1 단위의 은하가 겹치지 않는 간격. */
export function skySlot(index: number, gap = 2.9): { x: number; y: number } {
  const k = index + 1, a = k * 2.39996323, rad = gap * Math.sqrt(k) + gap * 0.55;
  return { x: Math.cos(a) * rad, y: Math.sin(a) * rad * 0.82 };
}
/** 친구 수 → 카메라 단계: 0 이웃(1~9) · 1 은하군(10~29) · 2 은하단(30~99) · 3 블랙홀(100 이상). 그리는 건 100개까지. */
export const SKY_DRAW_MAX = 100;
export const skyZoom = (friends: number): 0 | 1 | 2 | 3 => (friends >= 100 ? 3 : friends >= 30 ? 2 : friends >= 10 ? 1 : 0);

function oklchToRgb(L: number, C: number, hDeg: number): [number, number, number] {
  const h = (hDeg * Math.PI) / 180, a = C * Math.cos(h), b = C * Math.sin(h);
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b, m_ = L - 0.1055613458 * a - 0.0638541728 * b, s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ ** 3, m = m_ ** 3, s = s_ ** 3;
  const lin = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  return lin.map(v => { const c = Math.max(0, Math.min(1, v)); return Math.round((c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055) * 255); }) as [number, number, number];
}

/**
 * 링크 미리보기 · 모아 보기용 은하 SVG(서버 next/og가 그린다): 같은 별 · 같은 색 · 같은 빛번짐을 작은 사각형과 원형 그라데이션으로. 사진은 쓰지 않는다.
 * px = 별 크기 배율(카드 · 미리보기는 하늘보다 크게 그려 별도 그만큼 키운다).
 */
export function galaxySvg(seed: number, size: number, opts: { count?: number; px?: number } = {}): string {
  const p = galaxyParams(seed), half = size / 2, radius = half * 0.9, px = opts.px ?? size / 300, g = galaxyGlow(p);
  const rects = galaxyStars(p, 5, opts.count ?? 2800).map(s => {
    const w = +(s.size * px).toFixed(2), x = +(half + s.x * radius - w / 2).toFixed(1), y = +(half + s.y * radius - w / 2).toFixed(1);
    return `<rect x="${x}" y="${y}" width="${w}" height="${w}" fill="${starRgb(s, p.color)}" fill-opacity="${Math.min(1, s.alpha).toFixed(2)}"/>`;
  });
  const deg = +(p.pa * 180 / Math.PI).toFixed(1), defs: string[] = [], ellipses: string[] = [];
  for (const [id, layer, stops] of [["o", g.outer, OUTER_STOPS], ["g", g, GLOW_STOPS]] as const) {
    if (!layer) continue;
    const [r0, g0, b0] = layer.rgb, R = +(layer.radius * radius).toFixed(1), ry = +(R * g.axis).toFixed(1);
    defs.push(`<radialGradient id="${id}">${stops.map(([o, k]) => `<stop offset="${o}" stop-color="rgb(${r0},${g0},${b0})" stop-opacity="${(layer.alpha * k).toFixed(3)}"/>`).join("")}</radialGradient>`);
    ellipses.push(`<ellipse cx="${half}" cy="${half}" rx="${R}" ry="${ry}" fill="url(#${id})" transform="rotate(${deg} ${half} ${half})"/>`);
  }
  // 바깥 헤일로는 별 아래, 중심 빛은 별 위(캔버스는 둘 다 밝게 겹치기라 순서 차이가 작다).
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><defs>${defs.join("")}</defs>${g.outer ? ellipses[0] : ""}${rects.join("")}${ellipses[ellipses.length - 1]}</svg>`;
}
