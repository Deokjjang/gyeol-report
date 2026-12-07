/**
 * 링크 미리보기 「내 하늘」 SVG(REDESIGN-01 3장 · 7.7): 순수 함수(서버 og.tsx가 PNG로 굽는다 · 시험이 요소 수를 잰다).
 * 내 은하 + 친구 은하 전부(1.7 · 19.6 배치 — 하늘 · 카드와 같은 skyLayout, 같은 틀 skyFrame) + 배경 별 · 먼 은하. 별은 <circle> + 원형 그라데이션(색마다 defs 하나, SvgPaint).
 * 색은 답 색(19.3 — 주인 · 반영된 친구), 친구 몫 모양은 19.3 사다리(1 성운 · 2 별 · 3 별 무리 · 4 은하 · 5 거대 은하).
 */
import { galaxyGlow, galaxyParams, preGalaxy, SKY_DRAW_MAX, SvgPaint } from "./galaxy";
import { withPalette, type Palette } from "./growth";
import { hash32, seededRandom } from "./hash";
import { C_MIN_PX, ME_RADIUS, skyFrame, skyLayout, type LayoutFriend } from "./render/layout";

/** 친구 은하 하나(미리보기 그림): 시드 · 단계 · 무리 · 싱크로율 · 답한 개수(배치 입력 — 이름 · 시각 없음) · 답 색(반영본). */
export type OgFriend = LayoutFriend & { stage: number; palette?: Palette | null };
/** 먼 별 색(7.4와 같은 4색: 흰색 · 연노랑 · 주황 · 적갈). */
const FAR = ["rgb(255,255,255)", "rgb(255,243,205)", "rgb(255,214,170)", "rgb(214,160,140)"] as const;
const css = (c: readonly number[]) => `rgb(${c.map(v => Math.round(Math.max(0, Math.min(255, v)))).join(",")})`;
const enc = (c: number) => Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055));

/**
 * 「내 하늘」 SVG(1200×630): 내 은하 + 친구 은하 전부(배치 skyLayout) + 배경. 틀 = 하늘 · 공유 카드와 같은 skyFrame(19.6 — 화면 전체, 여백 8%,
 * 친구 크기 그대로, 최소 지름 = 14 CSS px × 2(메신저 큰 미리보기 600px 기준 — scene.ts shot("preview")와 같은 값)). 요소 수(별 원 · 타원)를 함께 돌려준다(기준 6,000 이하).
 */
export function skySvg(o: { galaxySeed: number; halo?: boolean; palette?: Palette | null; friends: readonly OgFriend[]; width?: number; height?: number }): { svg: string; elements: number } {
  const W = o.width ?? 1200, H = o.height ?? 630, paint = new SvgPaint(), parts: string[] = [];
  const list = o.friends.slice(0, SKY_DRAW_MAX), L = skyLayout(o.galaxySeed, list), minPx = C_MIN_PX * (W / 600);
  const fr = skyFrame(L.friends.map(f => ({ x: f.x, y: f.y, r: Math.max(f.r, f.slot.r) })), W, H, { minPx }), s = fr.s, ox = W / 2, oy = fr.coreY * H;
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
  // 친구 몫(뒤 → 앞, 깊이 순, 19.3 사다리): 1 성운 = 색 가스 빛무리 + 흐린 심, 2 별 = 성운 + 흰 심 + 십자(가는 타원 네 개), 3 별 무리 = 빛무리 + 작은 별 여럿,
  //  4 · 5 은하 = 흐린 타원 + 심(5는 조금 더 밝게). 색은 답 색(반영본, 없으면 시드 색).
  const order = L.friends.map((f, i) => ({ f, g: list[i] })).sort((a, c) => a.f.z - c.f.z);
  for (const { f, g } of order) {
    const p = withPalette(galaxyParams(g.seed), g.palette), x = +(ox + f.x * s).toFixed(1), y = +(oy - f.y * s).toFixed(1), R = Math.max(f.r * s, minPx / 2);
    const gl = galaxyGlow(p), vivid = css(preGalaxy(p).vivid.map(enc));
    if (g.stage <= 2) {
      const star = g.stage === 2;
      parts.push(`<circle cx="${x}" cy="${y}" r="${(R * 0.9).toFixed(1)}" fill="url(#${paint.grad(css(gl.rgb), true)})" opacity="${star ? 0.4 : 0.55}"/><circle cx="${(+x + R * 0.2).toFixed(1)}" cy="${(+y - R * 0.12).toFixed(1)}" r="${(R * 0.5).toFixed(1)}" fill="url(#${paint.grad(vivid, true)})" opacity="${star ? 0.4 : 0.55}"/>`); elements += 2;
      if (star) {
        for (const [deg, len, w] of [[90, 1, 1], [30, 1, 1], [150, 1, 1], [0, 0.42, 0.85]] as const) parts.push(`<ellipse cx="${x}" cy="${y}" rx="${(R * len).toFixed(1)}" ry="${(1.2 * w).toFixed(2)}" fill="url(#${paint.grad("rgb(240,244,255)", true)})" opacity="0.85" transform="rotate(${deg} ${x} ${y})"/>`);
        parts.push(`<circle cx="${x}" cy="${y}" r="${Math.max(1.6, R * 0.11).toFixed(1)}" fill="url(#${paint.grad("rgb(255,252,248)")})"/>`); elements += 5;
      } else { parts.push(`<circle cx="${x}" cy="${y}" r="${Math.max(1.2, R * 0.08).toFixed(1)}" fill="url(#${paint.grad("rgb(255,250,240)")})" opacity="0.7"/>`); elements++; }
    } else if (g.stage === 3) {
      const r = seededRandom(hash32(`og-cluster:${g.seed}`));
      parts.push(`<circle cx="${x}" cy="${y}" r="${(R * 0.85).toFixed(1)}" fill="url(#${paint.grad(css(gl.rgb), true)})" opacity="0.4"/>`); elements++;
      for (let k = 0; k < 7; k++) { const a = r() * Math.PI * 2, d = R * 0.5 * Math.sqrt(r()); parts.push(`<circle cx="${(+x + Math.cos(a) * d).toFixed(1)}" cy="${(+y + Math.sin(a) * d).toFixed(1)}" r="${Math.max(1, R * (0.04 + r() * 0.04)).toFixed(1)}" fill="url(#${paint.grad(k % 3 ? "rgb(255,250,240)" : vivid)})"/>`); elements++; }
    } else {
      const rx = +(R * 0.95).toFixed(1), ry = +(rx * Math.max(0.3, gl.axis)).toFixed(1), deg = +(p.pa * 180 / Math.PI).toFixed(1);
      parts.push(`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#${paint.grad(css(gl.rgb), true)})" opacity="${g.stage >= 5 ? 0.82 : 0.72}" transform="rotate(${deg} ${x} ${y})"/><circle cx="${x}" cy="${y}" r="${Math.max(1.2, R * 0.12).toFixed(1)}" fill="url(#${paint.grad("rgb(255,244,226)")})"/>`); elements += 2;
    }
  }
  // 내 은하(맨 앞, 가운데 빛번짐 포함). 별 수는 요소 기준 안에서.
  // 미리보기는 메신저에서 400px 안팎으로 보인다 — 별 1,200개면 충분하고, 굽기 시간(기준 1초 안)이 요소 수 · 칠하는 넓이에 비례한다.
  const count = Math.max(800, Math.min(1200, 5600 - elements - 40));
  const me = paint.galaxy(withPalette(galaxyParams(o.galaxySeed), o.palette), +ox.toFixed(1), +oy.toFixed(1), ME_RADIUS * s, { count, halo: o.halo });
  elements += (me.match(/<(circle|ellipse) /g) ?? []).length;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${paint.defs.join("")}<radialGradient id="bg" cx="50%" cy="48%" r="75%"><stop offset="0" stop-color="#0B0B16"/><stop offset="1" stop-color="#000000"/></radialGradient></defs><rect width="${W}" height="${H}" fill="url(#bg)"/>${parts.join("")}${me}</svg>`;
  return { svg, elements };
}

