/**
 * 공유 카드 9:16(1080×1920) — 폰에서 2D 캔버스로 직접 그린다(SPEC 「만드는 방식」). 3D · 하늘 화면을 캡처하지 않는다.
 * 은하는 하늘 · 링크 미리보기와 같은 계산(galaxyStars · paintStars). 글자는 cardFace(src/lib/mirror/card.ts)가 정한 값 그대로.
 * 내 사진은 이 기기 안에서만 합성한다(서버로 보내지 않는다). 아래 45%에 검은 그라데이션, 그 자리가 밝을수록 진하게. 글자는 흰색 + 엷은 그림자.
 */
import type { CardFace } from "../../../lib/mirror/card";
import { galaxyParams, galaxyStars, innerHalo, paintGlow, paintStars } from "../../../lib/mirror/galaxy";
import { seededRandom } from "../../../lib/mirror/hash";

export const CARD_W = 1080, CARD_H = 1920;
/** 사진 위치: 카드 가운데 기준 이동(카드 픽셀) · 확대(1 = 카드를 꽉 채우는 크기). */
export type CardPhoto = { image: CanvasImageSource; width: number; height: number; dx: number; dy: number; zoom: number };
export type CardInput = { face: CardFace; seed: number; halo: boolean; photo?: CardPhoto | null; font?: string };
/** 한마디가 그려진 자리(카드 픽셀) — 화면이 ✎ 고치기 칸을 그 위에 띄운다. */
export type CardBox = { x: number; y: number; w: number; h: number };

const FONT = '-apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif';
const PEARL = "#F4F4F7", MIST = "#C9C9D0", BLUE = "#CAD7FF", X = 72;
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/** 사진을 카드에 꽉 채우는 기본 크기 × zoom, 가운데 + 이동. 이동은 사진이 카드 밖으로 비지 않게 막는다. */
export function photoRect(p: Pick<CardPhoto, "width" | "height" | "dx" | "dy" | "zoom">, W = CARD_W, H = CARD_H) {
  const cover = Math.max(W / p.width, H / p.height) * Math.max(1, p.zoom), w = p.width * cover, h = p.height * cover;
  const mx = (w - W) / 2, my = (h - H) / 2;
  const dx = clamp(p.dx, -mx, mx), dy = clamp(p.dy, -my, my);
  return { x: (W - w) / 2 + dx, y: (H - h) / 2 + dy, w, h, dx, dy };
}
/** 아래 45% 평균 밝기(0~1) → 그라데이션 진하기. 밝은 사진일수록 진하게(0.55~0.9). */
export const gradientAlpha = (luma: number) => clamp(0.55 + 0.4 * luma, 0.55, 0.9);

const starCache = new Map<string, ReturnType<typeof galaxyStars>>();
function stars(seed: number, halo: boolean) {
  const key = `${seed}:${halo}`;
  if (!starCache.has(key)) { const p = galaxyParams(seed); starCache.set(key, [...galaxyStars(p, 5, 3600), ...(halo ? innerHalo(p, 420) : [])]); }
  return starCache.get(key)!;
}

export function drawCard(ctx: CanvasRenderingContext2D, o: CardInput): { luma: number | null; line: CardBox | null } {
  const W = CARD_W, H = CARD_H, font = o.font ?? FONT, f = o.face, color = galaxyParams(o.seed).color;
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  let luma: number | null = null;
  if (o.photo) {
    const r = photoRect(o.photo);
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
    ctx.drawImage(o.photo.image, r.x, r.y, r.w, r.h);
    luma = regionLuma(ctx, 0, Math.round(H * 0.55), W, Math.round(H * 0.45));
    const a = gradientAlpha(luma ?? 0.5), g = ctx.createLinearGradient(0, H * 0.55, 0, H);
    g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(0.35, `rgba(0,0,0,${(a * 0.7).toFixed(3)})`); g.addColorStop(1, `rgba(0,0,0,${a.toFixed(3)})`);
    ctx.fillStyle = g; ctx.fillRect(0, H * 0.55, W, H * 0.45);
    const top = ctx.createLinearGradient(0, 0, 0, 260); top.addColorStop(0, "rgba(0,0,0,.45)"); top.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = top; ctx.fillRect(0, 0, W, 260);
    // 작은 은하(위 오른쪽): 밝은 사진 위에서도 보이게 뒤에 옅은 어둠.
    const cx = W - 230, cy = 470, rad = 170, d = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad * 1.3);
    d.addColorStop(0, "rgba(0,0,0,.55)"); d.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = d; ctx.beginPath(); ctx.arc(cx, cy, rad * 1.3, 0, Math.PI * 2); ctx.fill();
    paintStars(ctx, stars(o.seed, o.halo), color, { x: cx, y: cy, radius: rad, dpr: 1.6 });
    paintGlow(ctx, galaxyParams(o.seed), { x: cx, y: cy, radius: rad });
  } else {
    const bg = ctx.createRadialGradient(W / 2, H * 0.36, 0, W / 2, H * 0.36, H * 0.75);
    bg.addColorStop(0, "#0B0B16"); bg.addColorStop(1, "#000"); ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    field(ctx, W, H);
    paintStars(ctx, stars(o.seed, o.halo), color, { x: W / 2, y: H * 0.36, radius: W * 0.44, dpr: 2.6 });
    paintGlow(ctx, galaxyParams(o.seed), { x: W / 2, y: H * 0.36, radius: W * 0.44 });
  }

  ctx.textBaseline = "alphabetic";
  shadow(ctx, !!o.photo);
  // 위: @아이디 · 로고
  ctx.font = `500 40px ${font}`; ctx.textAlign = "left"; ctx.fillStyle = "#D9D9E0"; ctx.fillText(f.handle, X, 150);
  ctx.textAlign = "right"; ctx.fillStyle = PEARL; ctx.font = `800 46px ${font}`; ctx.fillText("결리포트", W - X, 140);
  ctx.font = `500 22px ${font}`; ctx.fillStyle = MIST; letterSpaced(ctx, "GYEOL REPORT", W - X, 176, 4.2, "right");

  // 아래(밑에서 위로 쌓는다): 주소 → 한마디 → 친구 수 → 단계별 내용. 장면 카드는 주소 → 장면 문장 → 근거 줄.
  ctx.textAlign = "left";
  const maxW = W - 2 * X;
  ctx.font = `400 34px ${font}`; ctx.fillStyle = MIST; ctx.fillText(f.link, X, H - 120);
  let y = H - 120 - 96, line: CardBox | null = null;
  if (f.scene) {
    ctx.font = `500 62px ${font}`; ctx.fillStyle = PEARL;
    const lines = wrap(ctx, f.scene.text, maxW).slice(0, 5);
    for (let i = lines.length - 1; i >= 0; i--) { ctx.fillText(lines[i], X, y); y -= 86; }
    ctx.font = `500 42px ${font}`; ctx.fillStyle = BLUE; ctx.fillText(f.scene.count, X, y - 4);
    ctx.restore();
    return { luma, line: null };
  }
  ctx.font = `500 58px ${font}`; ctx.fillStyle = PEARL;
  const lineRows = wrap(ctx, f.line, maxW).slice(0, 2);
  line = { x: X - 12, y: y - 58 - (lineRows.length - 1) * 80 - 14, w: maxW + 24, h: 58 + (lineRows.length - 1) * 80 + 34 };
  for (let i = lineRows.length - 1; i >= 0; i--) { ctx.fillText(lineRows[i], X, y); y -= 80; }
  y -= 22;
  if (f.count) { ctx.font = `400 40px ${font}`; ctx.fillStyle = BLUE; ctx.fillText(f.count, X, y); y -= 84; }
  if (f.labels) {
    // 이름 두 줄(비교 분석 열린 뒤): 각 이름 위에 작은 이름표, 맨 아래 「68% 일치」.
    if (f.small) { ctx.font = `400 40px ${font}`; ctx.fillStyle = MIST; ctx.fillText(f.small, X, y); y -= 92; }
    for (let k = f.big.length - 1; k >= 0; k--) {
      ctx.font = `500 70px ${font}`; ctx.fillStyle = PEARL;
      const rows = wrap(ctx, f.big[k], maxW).slice(0, 2);
      for (let i = rows.length - 1; i >= 0; i--) { ctx.fillText(rows[i], X, y); y -= 88; }
      ctx.font = `400 34px ${font}`; ctx.fillStyle = MIST; ctx.fillText(f.labels[k], X, y + 4); y -= 84;
    }
  } else if (/%$/.test(f.big[0])) {
    // 일치율: 큰 숫자 + 옆에 「일치」.
    ctx.font = `300 200px ${font}`; ctx.fillStyle = PEARL;
    const w = ctx.measureText(f.big[0]).width; ctx.fillText(f.big[0], X - 8, y - 10);
    ctx.font = `400 44px ${font}`; ctx.fillStyle = MIST; ctx.fillText(f.small, X + w + 18, y - 20);
  } else {
    // 친구 답 전: 내가 본 나 이름(두 줄까지) + 위에 「내가 본 나」.
    ctx.font = `500 76px ${font}`; ctx.fillStyle = PEARL;
    const rows = wrap(ctx, f.big[0], maxW).slice(0, 2);
    for (let i = rows.length - 1; i >= 0; i--) { ctx.fillText(rows[i], X, y); y -= 96; }
    ctx.font = `400 38px ${font}`; ctx.fillStyle = MIST; ctx.fillText(f.small, X, y + 6);
  }
  ctx.restore();
  return { luma, line };
}

function shadow(ctx: CanvasRenderingContext2D, on: boolean) { ctx.shadowColor = on ? "rgba(0,0,0,.45)" : "rgba(0,0,0,0)"; ctx.shadowBlur = on ? 18 : 0; ctx.shadowOffsetY = on ? 2 : 0; }
function letterSpaced(ctx: CanvasRenderingContext2D, t: string, x: number, y: number, sp: number, align: "left" | "right") {
  const chars = [...t], w = chars.reduce((s, c) => s + ctx.measureText(c).width + sp, -sp);
  let cx = align === "right" ? x - w : x;
  ctx.textAlign = "left";
  for (const c of chars) { ctx.fillText(c, cx, y); cx += ctx.measureText(c).width + sp; }
  ctx.textAlign = align;
}
/** 한국어 줄바꿈: 띄어쓰기 단위로, 한 낱말이 너무 길면 글자 단위. */
export function wrap(ctx: Pick<CanvasRenderingContext2D, "measureText">, text: string, max: number): string[] {
  const out: string[] = []; let cur = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = cur ? `${cur} ${word}` : word;
    if (ctx.measureText(next).width <= max) { cur = next; continue; }
    if (cur) out.push(cur);
    if (ctx.measureText(word).width <= max) { cur = word; continue; }
    cur = "";
    for (const ch of word) { if (ctx.measureText(cur + ch).width > max && cur) { out.push(cur); cur = ch; } else cur += ch; }
  }
  if (cur) out.push(cur);
  return out;
}
function regionLuma(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): number | null {
  try {
    const d = ctx.getImageData(x, y, w, h).data; let sum = 0, n = 0;
    for (let i = 0; i < d.length; i += 4 * 37) { sum += (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255; n++; }
    return n ? sum / n : null;
  } catch { return null; }
}
/** 배경 별(작은 사각 점, 하늘과 같은 결). */
function field(ctx: CanvasRenderingContext2D, W: number, H: number) {
  const r = seededRandom(20261127);
  for (let i = 0; i < 260; i++) {
    const x = r() * W, y = r() * H, w = r() < 0.08 ? 3 : 1.8, o = 0.15 + 0.5 * Math.pow(r(), 2);
    ctx.fillStyle = `rgba(255,255,255,${o.toFixed(2)})`; ctx.fillRect(x, y, w, w);
  }
}
