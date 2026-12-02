/**
 * 링크 미리보기 「내 하늘」 SVG(REDESIGN-01 3장 · 7.7): 순수 함수(서버 og.tsx가 PNG로 굽는다 · 시험이 요소 수를 잰다).
 * 내 은하 + 친구 은하 전부(1.7 배치 — 하늘 · 카드와 같은 skyLayout) + 배경 별 · 먼 은하. 별은 <circle> + 원형 그라데이션(색마다 defs 하나, SvgPaint).
 */
import { galaxyGlow, galaxyParams, preGalaxy, SKY_DRAW_MAX, SvgPaint } from "./galaxy";
import { hash32, seededRandom } from "./hash";
import { ME_RADIUS, skyLayout, type LayoutFriend } from "./render/layout";

/** 친구 은하 하나(미리보기 그림): 시드 · 단계 · 무리 · 싱크로율 · 답한 개수(배치 입력 — 이름 · 시각 없음). */
export type OgFriend = LayoutFriend & { stage: number };
/** 먼 별 색(7.4와 같은 4색: 흰색 · 연노랑 · 주황 · 적갈). */
const FAR = ["rgb(255,255,255)", "rgb(255,243,205)", "rgb(255,214,170)", "rgb(214,160,140)"] as const;
const css = (c: readonly number[]) => `rgb(${c.map(v => Math.round(Math.max(0, Math.min(255, v)))).join(",")})`;
const enc = (c: number) => Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055));

/**
 * 「내 하늘」 SVG(1200×630): 내 은하 + 친구 은하 전부(1.7 배치) + 배경. 틀 = 내 은하(반지름 × 1.05)와 친구(등급 크기 × 1.6, 최소 11px 반지름)를 감싸는 상자를 여백 8%로.
 * 요소 수(별 원 · 타원)를 함께 돌려준다(기준 6,000 이하).
 */
export function skySvg(o: { galaxySeed: number; halo?: boolean; friends: readonly OgFriend[]; width?: number; height?: number }): { svg: string; elements: number } {
  const W = o.width ?? 1200, H = o.height ?? 630, M = 0.08, paint = new SvgPaint(), parts: string[] = [];
  const list = o.friends.slice(0, SKY_DRAW_MAX), L = skyLayout(o.galaxySeed, list), K = 1.6, MIN_R = 11;
  // 배율 s(px / 세계 단위)와 상자 가운데: 친구 크기는 배율에 비례(최소 반지름만 고정)라 이분 탐색.
  const box = (s: number) => {
    let x0 = -ME_RADIUS * 1.05 * s, x1 = -x0, y0 = x0, y1 = x1;
    for (const f of L.friends) { const r = Math.max(f.ratio * ME_RADIUS * K * s, MIN_R); x0 = Math.min(x0, f.x * s - r); x1 = Math.max(x1, f.x * s + r); y0 = Math.min(y0, -f.y * s - r); y1 = Math.max(y1, -f.y * s + r); }
    return { x0, x1, y0, y1 };
  };
  let lo = 1, hi = W;
  for (let i = 0; i < 36; i++) { const mid = Math.sqrt(lo * hi), b = box(mid); if (b.x1 - b.x0 <= W * (1 - 2 * M) && b.y1 - b.y0 <= H * (1 - 2 * M)) lo = mid; else hi = mid; }
  const s = lo, b = box(s), ox = W / 2 - (b.x0 + b.x1) / 2, oy = H / 2 - (b.y0 + b.y1) / 2;
  let elements = 0;
  // 배경: 먼 별 300 · 먼 작은 은하 40(시드 고정 — 주인 은하 시드).
  const r = seededRandom(hash32(`og-sky:${o.galaxySeed}`));
  for (let i = 0; i < 300; i++) {
    const x = +(r() * W).toFixed(1), y = +(r() * H).toFixed(1), rad = +(0.5 + Math.pow(r(), 3) * 1.6).toFixed(2), c = FAR[Math.floor(r() * 3)];
    parts.push(`<circle cx="${x}" cy="${y}" r="${rad}" fill="url(#${paint.grad(c)})" opacity="${(0.25 + Math.pow(r(), 2) * 0.6).toFixed(2)}"/>`); elements++;
  }
  for (let i = 0; i < 40; i++) {
    const x = +(r() * W).toFixed(1), y = +(r() * H).toFixed(1), rx = +(1.6 + r() * 3).toFixed(1), ry = +(rx * (0.3 + r() * 0.7)).toFixed(1), c = FAR[Math.floor(r() * 4)];
    parts.push(`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#${paint.grad(c, true)})" opacity="${(0.35 + r() * 0.35).toFixed(2)}" transform="rotate(${Math.round(r() * 180)} ${x} ${y})"/>`); elements++;
  }
  // 친구 몫(뒤 → 앞, 깊이 순, 15.1 사다리): 1 별 = 흰 심 + 색 후광 + 십자(가는 타원 네 개), 2 큰 별 = 더 큰 후광 · 더 밝게, 3 성운 = 색 가스 빛무리 + 심, 4 · 5 은하 = 흐린 타원 + 심.
  const order = L.friends.map((f, i) => ({ f, g: list[i] })).sort((a, c) => a.f.z - c.f.z);
  for (const { f, g } of order) {
    const p = galaxyParams(g.seed), x = +(ox + f.x * s).toFixed(1), y = +(oy - f.y * s).toFixed(1), R = Math.max(f.ratio * ME_RADIUS * K * s, MIN_R);
    if (g.stage <= 2) {
      const v = preGalaxy(p).vivid, c = css(v.map(enc)), big = g.stage === 2;
      parts.push(`<circle cx="${x}" cy="${y}" r="${(R * (big ? 0.56 : 0.42)).toFixed(1)}" fill="url(#${paint.grad(c, true)})" opacity="${big ? 0.7 : 0.55}"/>`);
      for (const [deg, len, w] of [[90, 1, 1], [30, 1, 1], [150, 1, 1], [0, 0.42, 0.85]] as const) parts.push(`<ellipse cx="${x}" cy="${y}" rx="${(R * len).toFixed(1)}" ry="${(1.1 * w * (big ? 1.25 : 1)).toFixed(2)}" fill="url(#${paint.grad("rgb(240,244,255)", true)})" opacity="${big ? 0.9 : 0.8}" transform="rotate(${deg} ${x} ${y})"/>`);
      parts.push(`<circle cx="${x}" cy="${y}" r="${Math.max(1.6, R * (big ? 0.12 : 0.09)).toFixed(1)}" fill="url(#${paint.grad("rgb(255,255,255)")})"/>`); elements += 6;
    } else if (g.stage === 3) {
      const gl = galaxyGlow(p), c = css(preGalaxy(p).vivid.map(enc));
      parts.push(`<circle cx="${x}" cy="${y}" r="${(R * 0.9).toFixed(1)}" fill="url(#${paint.grad(css(gl.rgb), true)})" opacity="0.5"/><circle cx="${(+x + R * 0.18).toFixed(1)}" cy="${(+y - R * 0.1).toFixed(1)}" r="${(R * 0.55).toFixed(1)}" fill="url(#${paint.grad(c, true)})" opacity="0.55"/><circle cx="${x}" cy="${y}" r="${Math.max(1.4, R * 0.1).toFixed(1)}" fill="url(#${paint.grad("rgb(255,250,240)")})"/>`); elements += 3;
    } else {
      const gl = galaxyGlow(p), rx = +(R * 0.95).toFixed(1), ry = +(rx * Math.max(0.3, gl.axis)).toFixed(1), deg = +(p.pa * 180 / Math.PI).toFixed(1);
      parts.push(`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#${paint.grad(css(gl.rgb), true)})" opacity="0.75" transform="rotate(${deg} ${x} ${y})"/><circle cx="${x}" cy="${y}" r="${Math.max(1.2, R * 0.12).toFixed(1)}" fill="url(#${paint.grad("rgb(255,244,226)")})"/>`); elements += 2;
    }
  }
  // 내 은하(맨 앞, 가운데 빛번짐 포함). 별 수는 요소 기준 안에서.
  // 미리보기는 메신저에서 400px 안팎으로 보인다 — 별 1,200개면 충분하고, 굽기 시간(기준 1초 안)이 요소 수 · 칠하는 넓이에 비례한다.
  const count = Math.max(800, Math.min(1200, 5600 - elements - 40));
  const me = paint.galaxy(galaxyParams(o.galaxySeed), +ox.toFixed(1), +oy.toFixed(1), ME_RADIUS * s, { count, halo: o.halo });
  elements += (me.match(/<(circle|ellipse) /g) ?? []).length;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${paint.defs.join("")}<radialGradient id="bg" cx="50%" cy="48%" r="75%"><stop offset="0" stop-color="#0B0B16"/><stop offset="1" stop-color="#000000"/></radialGradient></defs><rect width="${W}" height="${H}" fill="url(#bg)"/>${parts.join("")}${me}</svg>`;
  return { svg, elements };
}

