/**
 * 공유 카드 9:16(1080×1920) = 「내 하늘」 사진(REDESIGN-01 2장).
 *  - 배경: 하늘 장면(render/scene.ts shot("card"))을 카메라만 바꿔 오프스크린으로 그린 그림 — 내 은하 가운데, 친구 은하 전부(배치 그대로) · 배경 별 · 먼 은하.
 *    WebGL이 없으면 내 은하만 2D(둥근 점)로 그린다.
 *  - 글자: cardText(src/lib/mirror/card.ts)가 정한 블록을 렌더 그림 위에 따로 그린다(셰이더에 넣지 않음). 1080 폭 기준 좌우 72 · 아래 96.
 *  - 글자 블록 뒤(7.7): 카드 아래 45%에 검정 그라데이션(위 0% → 아래 70%).
 *  - 사진 카드(7.7): 내 사진 위 오른쪽 위에 내 은하만 작게(카드 폭의 22%, 오른쪽 여백 72 · 위 줄 아래 72). shot("galaxy")는 투명 바탕이고
 *    screen으로 합성한다 — 어떤 사진 위에서도 은하 자리가 원래 사진보다 어두워지지 않는다(예전 어두운 테 없앰). 글자 블록은 같다.
 *    사진은 이 기기 밖으로 나가지 않는다. 아래 45% 그라데이션은 그 자리가 밝을수록 진하게. 글자는 흰색 + 엷은 그림자.
 */
import { CARD_MARGIN, type CardBlock, type CardText, type CardTone } from "../../../lib/mirror/card";
import { galaxyParams, galaxyStars, innerHalo, paintGlow, paintStars } from "../../../lib/mirror/galaxy";
import { seededRandom } from "../../../lib/mirror/hash";
import { GALAXY_FILL } from "../../../lib/mirror/render/layout";

export const CARD_W = 1080, CARD_H = 1920;
/** 사진 위치: 카드 가운데 기준 이동(카드 픽셀) · 확대(1 = 카드를 꽉 채우는 크기). */
export type CardPhoto = { image: CanvasImageSource; width: number; height: number; dx: number; dy: number; zoom: number };
export type CardInput = {
  text: CardText; seed: number; halo: boolean; photo?: CardPhoto | null; font?: string;
  /** 하늘 렌더(1080×1920). 없으면 2D 대체. */ sky?: CanvasImageSource | null;
  /** 내 은하만(정사각, 검은 바탕) — 사진 카드 오른쪽 위. 없으면 2D 대체. */ galaxy?: CanvasImageSource | null;
  /** 한마디 줄 오른쪽에 비워 둘 폭(카드 픽셀) — 시트가 그 자리에 「친구 수」 칩을 띄운다(11.6). */ lineReserve?: number;
};
/** 한마디가 그려진 자리(카드 픽셀) — 화면이 고치기 칸을 그 위에 띄운다. endX · endY = 마지막 줄 글자 끝(✎는 그 바로 오른쪽, 11.6). */
export type CardBox = { x: number; y: number; w: number; h: number; endX: number; endY: number };
/** 사진 카드의 내 은하(7.7): 지름 = 카드 폭 × 0.22, 오른쪽 여백 72, 위 줄(로고) 아래 72. */
export const PHOTO_GALAXY = { d: CARD_W * 0.22, right: 72, top: CARD_MARGIN.top + 62 + 72 } as const;
/**
 * 카드 금지 구역(7.4, 카드 픽셀 x0 · y0 · x1 · y1): 위 줄(@아이디 · 로고)과 글자 블록. 글자 블록은 하늘 영역 아래(66%)부터 아래 여백까지 —
 * 한마디를 고쳐 블록이 커져도 그 안이다(카드 하늘은 시트를 열 때 한 번만 그린다). 장면이 24px 넓혀 밝은 별 · 십자를 지운다.
 */
export const CARD_AVOID: readonly (readonly [number, number, number, number])[] = [
  [CARD_MARGIN.side, CARD_MARGIN.top - 6, CARD_W - CARD_MARGIN.side, CARD_MARGIN.top + 66],
  [CARD_MARGIN.side, Math.round(CARD_H * 0.66), CARD_W - CARD_MARGIN.side, CARD_H - CARD_MARGIN.bottom],
];

const FONT = '-apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif';
/** 디자인 토큰(5.5): 글자 · 보조 · 흐림. */
const TONE: Record<CardTone, string> = { main: "#F2F2F2", sub: "rgba(255,255,255,0.62)", dim: "rgba(255,255,255,0.38)" };
const X = CARD_MARGIN.side;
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
  const W = CARD_W, H = CARD_H, font = o.font ?? FONT;
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  let luma: number | null = null;
  if (o.photo) {
    const r = photoRect(o.photo);
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
    ctx.drawImage(o.photo.image, r.x, r.y, r.w, r.h);
    luma = regionLuma(ctx, 0, Math.round(H * 0.55), W, Math.round(H * 0.45));
    shade(ctx, gradientAlpha(luma ?? 0.5));
    const top = ctx.createLinearGradient(0, 0, 0, 260); top.addColorStop(0, "rgba(0,0,0,.45)"); top.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = top; ctx.fillRect(0, 0, W, 260);
    photoGalaxy(ctx, o);
  } else if (o.sky) {
    ctx.drawImage(o.sky, 0, 0, W, H);
    // 글자 블록 뒤(7.7): 아래 45%에 검정 그라데이션, 위 0% → 아래 70%.
    shade(ctx, 0.7, true);
  } else {
    const bg = ctx.createRadialGradient(W / 2, H * 0.36, 0, W / 2, H * 0.36, H * 0.75);
    bg.addColorStop(0, "#0B0B16"); bg.addColorStop(1, "#000"); ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    field(ctx, W, H);
    paintStars(ctx, stars(o.seed, o.halo), { x: W / 2, y: H * 0.38, radius: W * 0.4, dpr: 2.6 });
    paintGlow(ctx, galaxyParams(o.seed), { x: W / 2, y: H * 0.38, radius: W * 0.4 });
  }

  ctx.textBaseline = "alphabetic";
  shadow(ctx, !!o.photo);
  // 위: @아이디(30) · 로고.
  const top = CARD_MARGIN.top;
  ctx.font = `500 30px ${font}`; ctx.textAlign = "left"; ctx.fillStyle = TONE.sub; ctx.fillText(o.text.handle, X, top + 30);
  ctx.textAlign = "right"; ctx.fillStyle = TONE.main; ctx.font = `800 40px ${font}`; ctx.fillText("결리포트", W - X, top + 34);
  ctx.font = `500 15px ${font}`; ctx.fillStyle = TONE.sub; letterSpaced(ctx, "GYEOL REPORT", W - X, top + 62, 3.6, "right");

  // 아래 글자 블록: 줄을 먼저 나눠 높이를 잰 뒤, 아래 여백 96에 맞춰 위에서부터 그린다.
  ctx.textAlign = "left";
  const maxW = W - 2 * X;
  type Laid = { b: CardBlock; rows: string[]; lh: number };
  const laid: Laid[] = o.text.blocks.map(b => {
    ctx.font = `${b.weight} ${b.size}px ${font}`;
    const room = maxW - (b.prefix ? prefixWidth(ctx, b, font) : 0) - (b.suffix ? suffixWidth(ctx, b, font) : 0) - (b.role === "line" ? o.lineReserve ?? 0 : 0);
    ctx.font = `${b.weight} ${b.size}px ${font}`;
    return { b, rows: fit(ctx, b.text, room, b.lines), lh: Math.round(b.size * (b.size >= 80 ? 1.0 : 1.32)) };
  });
  const total = laid.reduce((s, l, i) => s + l.rows.length * l.lh + (i < laid.length - 1 ? l.b.gap : 0), 0);
  let y = H - CARD_MARGIN.bottom - total, line: CardBox | null = null;
  for (const l of laid) {
    const b = l.b, top0 = y;
    let endX = X, endY = y;
    for (const row of l.rows) {
      const base = y + Math.round(l.lh * (b.size >= 80 ? 0.86 : 0.8));
      let x = X;
      if (b.prefix) { ctx.font = `400 ${b.prefix.size}px ${font}`; ctx.fillStyle = TONE[b.prefix.tone]; ctx.fillText(b.prefix.text, x, base); x += ctx.measureText(b.prefix.text).width + 14; }
      ctx.font = `${b.weight} ${b.size}px ${font}`; ctx.fillStyle = TONE[b.tone]; ctx.fillText(row, b.role === "sync" ? x - b.size * 0.04 : x, base);
      if (b.role === "line") { endX = x + ctx.measureText(row).width; endY = y + l.lh / 2; }
      if (b.suffix) { const w = ctx.measureText(row).width; ctx.font = `400 ${b.suffix.size}px ${font}`; ctx.fillStyle = TONE[b.suffix.tone]; ctx.fillText(b.suffix.text, x + w + 16, base); }
      y += l.lh;
    }
    if (b.role === "line") line = { x: X - 12, y: top0 - 10, w: maxW + 24, h: y - top0 + 20, endX, endY };
    y += b.gap;
  }
  ctx.restore();
  return { luma, line };
}

/**
 * 사진 카드의 내 은하: 투명 바탕 그림(shot("galaxy") — 은하 지름 = 그림 폭 × GALAXY_FILL)을 screen으로. WebGL이 없으면 2D 별을 검은 바탕에 그려 같은 식으로.
 * screen = 1 − (1 − 사진)(1 − 은하) ≥ 사진 — 은하 자리가 원래 사진보다 어두워지지 않는다(7.7 시험).
 */
export function photoGalaxy(ctx: CanvasRenderingContext2D, o: Pick<CardInput, "galaxy" | "seed" | "halo">) {
  const d = PHOTO_GALAXY.d, cx = CARD_W - PHOTO_GALAXY.right - d / 2, cy = PHOTO_GALAXY.top + d / 2, size = d / GALAXY_FILL;
  let img: CanvasImageSource | null = o.galaxy ?? null;
  if (!img && typeof document !== "undefined") {
    const c = document.createElement("canvas"); c.width = c.height = Math.round(size);
    const g = c.getContext("2d")!; g.fillStyle = "#000"; g.fillRect(0, 0, c.width, c.height);
    paintStars(g, stars(o.seed, o.halo), { x: size / 2, y: size / 2, radius: d / 2, dpr: 1.6 }); paintGlow(g, galaxyParams(o.seed), { x: size / 2, y: size / 2, radius: d / 2 });
    img = c;
  }
  if (!img) return;
  const prev = ctx.globalCompositeOperation; ctx.globalCompositeOperation = "screen";
  ctx.drawImage(img, cx - size / 2, cy - size / 2, size, size);
  ctx.globalCompositeOperation = prev;
}
function prefixWidth(ctx: CanvasRenderingContext2D, b: CardBlock, font: string) { ctx.font = `400 ${b.prefix!.size}px ${font}`; return ctx.measureText(b.prefix!.text).width + 14; }
function suffixWidth(ctx: CanvasRenderingContext2D, b: CardBlock, font: string) { ctx.font = `400 ${b.suffix!.size}px ${font}`; return ctx.measureText(b.suffix!.text).width + 16; }
/** 아래 45%에 검은 그라데이션(linear = 위 0% → 아래 a 직선, 아니면 사진용 — 가운데쯤 빨리 진해지는 꼴). */
function shade(ctx: CanvasRenderingContext2D, a: number, linear = false) {
  const W = CARD_W, H = CARD_H, g = ctx.createLinearGradient(0, H * 0.55, 0, H);
  g.addColorStop(0, "rgba(0,0,0,0)"); if (!linear) g.addColorStop(0.35, `rgba(0,0,0,${(a * 0.7).toFixed(3)})`); g.addColorStop(1, `rgba(0,0,0,${a.toFixed(3)})`);
  ctx.fillStyle = g; ctx.fillRect(0, H * 0.55, W, H * 0.45);
}
function shadow(ctx: CanvasRenderingContext2D, on: boolean) { ctx.shadowColor = on ? "rgba(0,0,0,.45)" : "rgba(0,0,0,0)"; ctx.shadowBlur = on ? 18 : 0; ctx.shadowOffsetY = on ? 2 : 0; }
function letterSpaced(ctx: CanvasRenderingContext2D, t: string, x: number, y: number, sp: number, align: "left" | "right") {
  const chars = [...t], w = chars.reduce((s, c) => s + ctx.measureText(c).width + sp, -sp);
  let cx = align === "right" ? x - w : x;
  ctx.textAlign = "left";
  for (const c of chars) { ctx.fillText(c, cx, y); cx += ctx.measureText(c).width + sp; }
  ctx.textAlign = align;
}
/** 줄 나누기 + 최대 줄 수(넘치면 마지막 줄 말줄임). */
function fit(ctx: Pick<CanvasRenderingContext2D, "measureText">, text: string, max: number, lines: number): string[] {
  const rows = wrap(ctx, text, max);
  if (rows.length <= lines) return rows;
  const out = rows.slice(0, lines);
  let last = `${out[lines - 1]}…`;
  while (last.length > 1 && ctx.measureText(last).width > max) last = `${last.slice(0, -2)}…`;
  out[lines - 1] = last;
  return out;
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
/** 배경 별(2D 대체: 둥근 점). */
function field(ctx: CanvasRenderingContext2D, W: number, H: number) {
  const r = seededRandom(20261127);
  for (let i = 0; i < 260; i++) {
    const x = r() * W, y = r() * H, w = r() < 0.08 ? 3 : 1.8, o = 0.15 + 0.5 * Math.pow(r(), 2);
    ctx.fillStyle = `rgba(255,255,255,${o.toFixed(2)})`; ctx.beginPath(); ctx.arc(x, y, w / 2, 0, Math.PI * 2); ctx.fill();
  }
}
