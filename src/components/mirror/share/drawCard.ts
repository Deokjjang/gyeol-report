/**
 * 공유 카드 9:16(1080×1920) — 구조(REDESIGN-01 2장: 위 줄 @아이디 · 로고, 아래 글자 블록, 내 사진 모드) 그대로, 배경만 바꿨다(MAIN-01 §5 · MAIN-02).
 *  - 표지 카드: 그 테스트(① ② ③) 표지 정지 그림(covers/{answerme,leader,humor}/static — 비율 880:1300)을 카드 폭에 맞춰 위 줄 아래에 놓고 나머지는 검정(MAIN-05.2). AI 표기는 카드에 넣지 않는다(MAIN-01 §13 — 메인 푸터 · 이용약관 한 줄).
 *    그림을 못 받으면 검정 바탕만 — 하늘 · 은하는 그리지 않는다.
 *  - 글자: cardText(src/lib/mirror/card.ts)가 정한 블록을 그 위에 따로 그린다. 1080 폭 기준 좌우 72 · 아래 96.
 *  - 글자 블록 뒤(7.7): 카드 아래 45%에 검정 그라데이션.
 *  - 사진 카드(MAIN-01 §12): 내 사진(꽉 채움) 위에 「ANSWER ME!」(표지 글자 — Archivo Black · 그 테스트 글자 색 · 흰 스티커 테두리) 스티커와
 *    테이프 라벨(그 테스트 질문 — MAIN-05.2 [1])을 얹는다. 작은 은하는 뺐다. 사진은 이 기기 밖으로 나가지 않는다.
 *  - 표지 카드에도 같은 테이프 라벨(MAIN-03 7): 메인 표지 .tag 자리처럼 표지 그림 60% 높이 · 오른쪽(표지에 이미 ANSWER ME 글자가 있어 스티커는 없음).
 *    아래 45% 그라데이션은 그 자리가 밝을수록 진하게. 글자는 흰색 + 엷은 그림자.
 */
import { CARD_MARGIN, type CardBlock, type CardText, type CardTone } from "../../../lib/mirror/card";

export const CARD_W = 1080, CARD_H = 1920;
/** 표지 그림 자리: 카드 폭에 맞춰 위 줄(로고 · GYEOL REPORT) 아래부터. */
export const COVER_TOP = CARD_MARGIN.top + 96;
/** 사진 위치: 카드 가운데 기준 이동(카드 픽셀) · 확대(1 = 카드를 꽉 채우는 크기). */
export type CardPhoto = { image: CanvasImageSource; width: number; height: number; dx: number; dy: number; zoom: number };
export type CardInput = {
  text: CardText; photo?: CardPhoto | null; font?: string;
  /** 표지 정지 그림(880×1300). 없으면 검정 바탕. */ cover?: { image: CanvasImageSource; width: number; height: number } | null;
  /** 스티커: 「ANSWER ME!」 글꼴(Archivo Black — next/font 이름) · 글자 색(그 테스트 강조색 — 없으면 ① 연두, 사진 카드만) · 테이프 라벨 글(표지 · 사진 카드 둘 다). */ sticker?: { font: string; label: string; color?: string } | null;
};
/** 한마디가 그려진 자리(카드 픽셀) — 화면이 고치기 칸을 그 위에 띄운다. endX · endY = 마지막 줄 글자 끝. */
export type CardBox = { x: number; y: number; w: number; h: number; endX: number; endY: number };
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

export function drawCard(ctx: CanvasRenderingContext2D, o: CardInput): { luma: number | null; line: CardBox | null } {
  const W = CARD_W, H = CARD_H, font = o.font ?? FONT;
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  let luma: number | null = null;
  ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
  if (o.photo) {
    const r = photoRect(o.photo);
    ctx.drawImage(o.photo.image, r.x, r.y, r.w, r.h);
    luma = regionLuma(ctx, 0, Math.round(H * 0.55), W, Math.round(H * 0.45));
    shade(ctx, gradientAlpha(luma ?? 0.5));
    const top = ctx.createLinearGradient(0, 0, 0, 260); top.addColorStop(0, "rgba(0,0,0,.45)"); top.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = top; ctx.fillRect(0, 0, W, 260);
    if (o.sticker) { answerSticker(ctx, o.sticker.font, o.sticker.color ?? LIME); tape(ctx, o.sticker.label, font, TAPE_Y_PHOTO); }
  } else if (o.cover) {
    // 표지: 카드 폭에 맞춰 위 줄 아래부터(위 줄 글자가 표지 글자 위에 겹치지 않게), 남는 아래는 검정 — 글자 블록이 그 위에.
    const coverH = Math.round(o.cover.height * (W / o.cover.width));
    ctx.drawImage(o.cover.image, 0, COVER_TOP, W, coverH);
    shade(ctx, 0.88);
    if (o.sticker) tape(ctx, o.sticker.label, font, tapeYOnCover(coverH));
  }

  ctx.textBaseline = "alphabetic";
  shadow(ctx, !!o.photo || !!o.cover);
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
    const room = maxW - (b.prefix ? prefixWidth(ctx, b, font) : 0) - (b.suffix ? suffixWidth(ctx, b, font) : 0);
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
      // 표지 카드: 주소 줄 오른쪽 끝에 AI 그림 표시(작게 · 흐리게).
      y += l.lh;
    }
    if (b.role === "line") line = { x: X - 12, y: top0 - 10, w: maxW + 24, h: y - top0 + 20, endX, endY };
    y += b.gap;
  }
  ctx.restore();
  return { luma, line };
}

/** ① 표지 연두(ANSWER ME 셰이더 lime = vec3(.8, 1, .2) — 스티커 색 기본값) · 테이프 종이 · 테이프 조각(메인 .tag와 같은 값). */
const LIME = "#CCFF33", TAPE = "#F6F3EA", TAPE_BIT = "rgba(230,230,210,.75)";
/**
 * 「ANSWER ME!」 스티커(사진 카드 · MAIN-01 §12): 위 줄 아래 왼쪽, 표지처럼 가로로 좁힌 Archivo Black 두 줄(「ME!」는 오른쪽 끝 맞춤) —
 * 흰 테두리(스티커) → 검은 그림자 → 글자(그 테스트 색) 순. 살짝 기울인다.
 */
function answerSticker(ctx: CanvasRenderingContext2D, family: string, color: string) {
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0)";
  ctx.translate(X - 6, 236); ctx.rotate(-4 * Math.PI / 180); ctx.scale(0.86, 1.22);
  ctx.font = `400 150px ${family}, "Arial Black", Impact, sans-serif`; ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";
  const w1 = ctx.measureText("ANSWER").width, w2 = ctx.measureText("ME!").width;
  const rows: [string, number, number][] = [["ANSWER", 0, 120], ["ME!", Math.max(0, w1 - w2), 262]];
  ctx.lineJoin = "round"; ctx.strokeStyle = "#fff"; ctx.lineWidth = 22;
  for (const [t, x, y] of rows) ctx.strokeText(t, x, y);
  ctx.fillStyle = "#000";
  for (const [t, x, y] of rows) ctx.fillText(t, x + 9, y + 10);
  ctx.fillStyle = color;
  for (const [t, x, y] of rows) ctx.fillText(t, x, y);
  ctx.restore();
}
/** 테이프 라벨 세로 자리(가운데, 카드 픽셀): 사진 카드는 「ANSWER ME!」 스티커 아래, 표지 카드는 메인 표지 .tag처럼 표지 그림 60% 높이(아래 글자 블록보다 위). */
export const TAPE_Y_PHOTO = 640;
export const tapeYOnCover = (coverH: number) => Math.round(COVER_TOP + coverH * 0.6);
/** 테이프 라벨(메인 표지 .tag와 같은 꼴 — 종이 · 검은 글자 900 · 5도 · 각진 그림자 · 위 양쪽 테이프 조각): 오른쪽, 넘치면 글자를 줄인다. */
function tape(ctx: CanvasRenderingContext2D, label: string, font: string, y: number) {
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0)";
  let size = 46;
  ctx.font = `900 ${size}px ${font}`;
  while (size > 30 && ctx.measureText(label).width > CARD_W - 2 * X - 80) { size -= 2; ctx.font = `900 ${size}px ${font}`; }
  const [text] = fit(ctx, label, CARD_W - 2 * X - 80, 1);
  const padX = 30, padY = 20, w = ctx.measureText(text).width + padX * 2, h = size + padY * 2;
  ctx.translate(CARD_W - X - w / 2 - 8, y); ctx.rotate(5 * Math.PI / 180);
  ctx.fillStyle = "rgba(0,0,0,.55)"; ctx.fillRect(-w / 2 + 8, -h / 2 + 11, w, h);
  ctx.fillStyle = TAPE; ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.fillStyle = "#111"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(text, 0, 2);
  ctx.fillStyle = TAPE_BIT;
  for (const [x, a] of [[-w / 2, -22], [w / 2, 18]] as const) { ctx.save(); ctx.translate(x, -h / 2); ctx.rotate(a * Math.PI / 180); ctx.fillRect(-36, -18, 72, 36); ctx.restore(); }
  ctx.restore();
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
