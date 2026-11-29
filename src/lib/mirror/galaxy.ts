/**
 * 절차적 은하(docs/mirror/SPEC.md 「하늘」 · 「연출」). 순수 함수: 같은 시드면 늘 같은 은하. 하늘 · 공유 카드 · 링크 미리보기가 같은 계산을 쓴다.
 *  - 모양 종류 5(나선 · 막대나선 · 타원 · 불규칙 · 고리) × 팔 수 × 감김 × 색(밝기 · 진하기를 맞춘 12색) × 기울기.
 *  - 새 은하는 그 하늘의 은하들과 가장 멀어지는 후보 시드를 고른다(pickDiverseSeed). 고른 시드를 저장해 두면 다시 그려도 같다.
 *  - 별은 작고 또렷하게: 점 크기 0.6~1.8px, 번진 큰 빛 덩어리는 쓰지 않는다(중심도 작은 점들의 밀도로).
 */
import { hash32, seededRandom } from "./hash";

export const GALAXY_KINDS = ["spiral", "barred", "elliptical", "irregular", "ring"] as const;
export type GalaxyKind = typeof GALAXY_KINDS[number];
export type GalaxyParams = { seed: number; kind: GalaxyKind; arms: number; wind: number; color: number; tilt: number; spin: number; spread: number };

/** 팔레트 12색: OKLCH 밝기 0.80 · 진하기 0.09에서 색상만 30도씩(형광색 없음, 서로 튀지 않게). */
export const PALETTE: readonly (readonly [number, number, number])[] = Array.from({ length: 12 }, (_, i) => oklchToRgb(0.8, 0.09, 15 + i * 30));
export const paletteCss = (i: number, a = 1): string => { const [r, g, b] = PALETTE[((i % 12) + 12) % 12]; return `rgba(${r},${g},${b},${a})`; };

export function galaxyParams(seed: number): GalaxyParams {
  const r = seededRandom(seed >>> 0);
  const kind = GALAXY_KINDS[Math.floor(r() * GALAXY_KINDS.length)];
  return {
    seed: seed >>> 0, kind,
    arms: kind === "elliptical" || kind === "irregular" ? 0 : kind === "ring" ? 1 : 2 + Math.floor(r() * 3),
    wind: 0.35 + r() * 0.9, color: Math.floor(r() * 12), tilt: r() * 1.15, spin: r() * Math.PI * 2, spread: 0.18 + r() * 0.22,
  };
}

/** 두 은하가 얼마나 다른가(0~5 근처): 모양 · 팔 · 감김 · 색(원형 거리) · 기울기. */
export function galaxyDistance(a: GalaxyParams, b: GalaxyParams): number {
  const hue = Math.min(Math.abs(a.color - b.color), 12 - Math.abs(a.color - b.color)) / 6;
  return (a.kind === b.kind ? 0 : 1.4) + Math.abs(a.arms - b.arms) / 4 + Math.abs(a.wind - b.wind) / 0.9 + hue * 1.6 + Math.abs(a.tilt - b.tilt) / 1.15;
}

/**
 * 하늘에 새로 들어갈 은하 시드: base에서 후보 32개를 만들고, 기존 은하들과의 최소 거리가 가장 큰 것. 바로 옆(neighbors)과 같은 색은 피한다.
 * 결정론: base와 existing이 같으면 늘 같은 시드.
 */
export function pickDiverseSeed(base: string, existing: readonly number[], neighbors: readonly number[] = existing.slice(-2)): number {
  const others = existing.map(galaxyParams), near = new Set(neighbors.map(s => galaxyParams(s).color));
  let best = hash32(`${base}:0`), bestScore = -Infinity;
  for (let k = 0; k < 32; k++) {
    const seed = hash32(`${base}:${k}`), p = galaxyParams(seed);
    const score = (others.length ? Math.min(...others.map(o => galaxyDistance(p, o))) : 0) - (near.has(p.color) ? 10 : 0);
    if (score > bestScore) { best = seed; bestScore = score; }
  }
  return best;
}

export type Star = { x: number; y: number; size: number; alpha: number; tint: number; cx: number; cy: number };
/**
 * 은하 별 목록(단위 원 [-1, 1], 기울기 · 회전 반영). stage: 1 별 · 2 성단 · 3 성운 · 4 은하 · 5 완성 은하(또렷한 팔 + 은은한 빛무리).
 * cx · cy = 뭉치기 전 구름 위치(탄생 연출이 구름 → 제자리로 옮긴다). tint 0 = 흰빛, 1 = 은하 색.
 */
export function galaxyStars(p: GalaxyParams, stage = 5, count = 900): Star[] {
  const r = seededRandom(hash32(`stars:${p.seed}`)), out: Star[] = [];
  const n = stage <= 1 ? Math.round(count * 0.1) : stage === 2 ? Math.round(count * 0.18) : stage === 3 ? Math.round(count * 0.45) : stage === 4 ? Math.round(count * 0.75) : count;
  const gauss = () => { let u = 0; for (let i = 0; i < 4; i++) u += r(); return (u - 2) / 2; };
  const cosT = Math.cos(p.tilt), cs = Math.cos(p.spin), sn = Math.sin(p.spin);
  const armSharp = stage >= 5 ? 1 : stage === 4 ? 0.6 : 0;
  for (let i = 0; i < n; i++) {
    let x: number, y: number;
    const roll = r();
    if (stage <= 2) {
      // 별 · 성단: 가운데 작은 덩어리
      const rad = Math.abs(gauss()) * (stage === 1 ? 0.2 : 0.34), a = r() * Math.PI * 2;
      x = Math.cos(a) * rad; y = Math.sin(a) * rad;
    } else if (p.kind === "elliptical" || (stage === 3 && roll < 0.7)) {
      const rad = Math.pow(r(), 1.6) * 0.95, a = r() * Math.PI * 2;
      x = Math.cos(a) * rad * 1.15; y = Math.sin(a) * rad * 0.8;
    } else if (p.kind === "irregular") {
      // 불규칙: 휘어진 띠를 따라 작은 별 무리 5~7개 + 흩어진 별(두 덩어리로 갈라 보이지 않게)
      const lobes = 5 + (p.seed % 3), lobe = Math.floor(r() * lobes), u = lobe / (lobes - 1) - 0.5;
      const bend = (hash32(`${p.seed}:bend`) / 4294967296 - 0.5) * 1.6, jitterL = hash32(`${p.seed}:lobe:${lobe}`) / 4294967296 - 0.5;
      const lx = u * 1.3, ly = bend * (u * u - 0.08) + jitterL * 0.25;
      if (roll < 0.35) { x = gauss() * 0.46; y = gauss() * 0.34; }
      else { x = lx + gauss() * 0.16; y = ly + gauss() * 0.14; }
    } else if (p.kind === "ring") {
      if (roll < 0.25) { const rad = Math.abs(gauss()) * 0.18, a = r() * Math.PI * 2; x = Math.cos(a) * rad; y = Math.sin(a) * rad; }
      else { const a = r() * Math.PI * 2, rad = 0.72 + gauss() * 0.07; x = Math.cos(a) * rad; y = Math.sin(a) * rad; }
    } else {
      // 나선 · 막대나선: 로그 나선 팔 + 중심 팽대부
      if (roll < 0.22) { const rad = Math.abs(gauss()) * 0.16, a = r() * Math.PI * 2; x = Math.cos(a) * rad * (p.kind === "barred" ? 1.8 : 1); y = Math.sin(a) * rad; }
      else {
        const t = Math.pow(r(), 0.85), rad = 0.12 + t * 0.85, arm = Math.floor(r() * p.arms);
        const barStart = p.kind === "barred" ? 0.22 : 0;
        const a = arm * (Math.PI * 2 / p.arms) + Math.log(1 + rad * 6) * p.wind * 2.2 + (1 - armSharp) * (r() - 0.5) * 3;
        const jitter = gauss() * p.spread * (0.4 + rad);
        x = Math.cos(a) * (rad + barStart) + Math.cos(a + Math.PI / 2) * jitter; y = Math.sin(a) * (rad + barStart) + Math.sin(a + Math.PI / 2) * jitter;
      }
    }
    // 회전 → 기울기(위아래 눌림)
    const rx = x * cs - y * sn, ry = (x * sn + y * cs) * cosT;
    const d = Math.hypot(x, y), core = Math.max(0, 1 - d * 2.2);
    const ca = r() * Math.PI * 2, cr = Math.sqrt(r()) * 1.1;
    out.push({ x: rx, y: ry, size: 0.6 + Math.pow(r(), 6) * 1.0 + core * 0.3, alpha: 0.45 + r() * 0.5 + core * 0.2, tint: Math.min(1, d * 1.4 + r() * 0.2), cx: Math.cos(ca) * cr, cy: Math.sin(ca) * cr });
  }
  // 완성 은하: 은은한 빛무리(아주 작은 흐린 점)
  if (stage >= 5) for (let i = 0; i < count * 0.25; i++) {
    const a = r() * Math.PI * 2, rad = 0.2 + Math.pow(r(), 0.7) * 1.05;
    const x = Math.cos(a) * rad, y = Math.sin(a) * rad;
    out.push({ x: x * cs - y * sn, y: (x * sn + y * cs) * cosT, size: 0.5, alpha: 0.12 + r() * 0.12, tint: 1, cx: Math.cos(a) * 1.1, cy: Math.sin(a) * 1.1 });
  }
  return out;
}

/** 나만 아는 나 15문항을 끝내면 생기는 안쪽 빛무리 층(엷은 점 고리). */
export function innerHalo(p: GalaxyParams, count = 260): Star[] {
  const r = seededRandom(hash32(`halo:${p.seed}`)), cosT = Math.cos(p.tilt), out: Star[] = [];
  for (let i = 0; i < count; i++) {
    const a = r() * Math.PI * 2, rad = 0.26 + (r() - 0.5) * 0.12;
    out.push({ x: Math.cos(a) * rad, y: Math.sin(a) * rad * cosT, size: 0.55, alpha: 0.25 + r() * 0.2, tint: 0.3, cx: 0, cy: 0 });
  }
  return out;
}

type Ctx2D = Pick<CanvasRenderingContext2D, "fillStyle" | "fillRect" | "globalAlpha">;
/**
 * 별을 그린다(브라우저 캔버스 · 서버 캔버스 공용). 작은 사각 점이라 또렷하고 빠르다. t = 0 구름 → 1 제자리(탄생 연출).
 */
export function paintStars(ctx: Ctx2D, stars: readonly Star[], color: number, at: { x: number; y: number; radius: number; t?: number; alpha?: number; dpr?: number }) {
  const [cr, cg, cb] = PALETTE[color % 12], t = at.t ?? 1, e = t >= 1 ? 1 : 1 - Math.pow(1 - t, 3), A = at.alpha ?? 1, px = at.dpr ?? 1;
  for (const s of stars) {
    const x = at.x + (s.cx + (s.x - s.cx) * e) * at.radius, y = at.y + (s.cy + (s.y - s.cy) * e) * at.radius;
    const w = s.size * px, tint = s.tint;
    ctx.globalAlpha = Math.min(1, s.alpha * A);
    ctx.fillStyle = `rgb(${Math.round(255 + (cr - 255) * tint)},${Math.round(255 + (cg - 255) * tint)},${Math.round(255 + (cb - 255) * tint)})`;
    ctx.fillRect(x - w / 2, y - w / 2, w, w);
  }
  ctx.globalAlpha = 1;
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
 * 링크 미리보기용 은하 SVG(서버 next/og가 그린다): paintStars와 같은 별 · 같은 색 계산을 작은 사각형으로. 사진은 쓰지 않는다.
 * px = 별 크기 배율(카드 · 미리보기는 하늘보다 크게 그려 별도 그만큼 키운다).
 */
export function galaxySvg(seed: number, size: number, opts: { count?: number; px?: number } = {}): string {
  const p = galaxyParams(seed), [cr, cg, cb] = PALETTE[p.color % 12], half = size / 2, radius = half * 0.9, px = opts.px ?? size / 400;
  const rects = galaxyStars(p, 5, opts.count ?? 1400).map(s => {
    const w = +(s.size * px).toFixed(2), x = +(half + s.x * radius - w / 2).toFixed(1), y = +(half + s.y * radius - w / 2).toFixed(1);
    const c = `rgb(${Math.round(255 + (cr - 255) * s.tint)},${Math.round(255 + (cg - 255) * s.tint)},${Math.round(255 + (cb - 255) * s.tint)})`;
    return `<rect x="${x}" y="${y}" width="${w}" height="${w}" fill="${c}" fill-opacity="${Math.min(1, s.alpha).toFixed(2)}"/>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${rects.join("")}</svg>`;
}
