/**
 * 공유 카드 9:16(1080×1920) — 위 줄(친구 수 · 로고), 아래 글자 블록(맨 아래 주소), 표지 또는 내 사진(MAIN-01 §5 · MAIN-02 · MAIN-06 [1]).
 *  - 표지 카드: 그 테스트(① ② ③) 표지 그림(비율 880:1300 — ②는 질감 원본에서 뽑은 card.jpg)을 카드 폭에 맞춰 위 줄 아래에 놓고 나머지는 검정. AI 표기는 카드에 넣지 않는다(MAIN-01 §13).
 *    그림을 못 받으면 검정 바탕만.
 *  - 위 줄: 왼쪽은 「친구 수 보이기」가 켜져 있을 때만 친구 수(아이디는 넣지 않는다 — 주소에 있다), 오른쪽 로고(결리포트 46 · GYEOL REPORT 17).
 *  - 글자: cardText(src/lib/mirror/card.ts)가 정한 블록. 1080 폭 기준 왼쪽 72 · 아래 96 · 글 칸 너비 CARD_TEXT_W(표지 「ME!」 앞에서 끊음 — 넘치는 이름은 두 줄, MAIN-06.1 [1]).
 *    맨 아래 주소 줄만 전체 너비(표지 아래 검정 바탕).
 *  - 글자 뒤 그림자(MAIN-06 [1]): 어두운 그라데이션은 글자 줄 밑에만 — 세로 띠마다 그 띠에 걸린 가장 위 줄부터 진해지고, 줄이 끝난 오른쪽은 비스듬히 내려가
 *    표지 오른쪽 아래 「ME!」는 어둡게 하지 않는다.
 *  - 사진 카드(MAIN-01 §12): 내 사진(맞춘 자리 — PhotoCrop) 위에 「ANSWER ME!」 스티커와 테이프 라벨. 테이프는 표지 카드와 같은 자리(MAIN-06 [1]).
 *  - 테이프 라벨: 그 테스트의 한 줄(비면 그 테스트 질문 — tapeText). 연필(고치기)은 화면이 tape 자리 위에 따로 띄운다(저장 그림에는 없다).
 */
import { CARD_MARGIN, CARD_TEXT_W, type CardBlock, type CardText, type CardTone, type PhotoCrop } from "../../../lib/mirror/card";

export const CARD_W = 1080, CARD_H = 1920;
/** 표지 그림 자리: 카드 폭에 맞춰 위 줄(로고 · GYEOL REPORT) 아래부터. */
export const COVER_TOP = CARD_MARGIN.top + 96;
/** 표지 그림 비율(880:1300)일 때 카드 위 높이 — 사진 카드 테이프도 이 표지 기준 자리에 둔다. */
export const COVER_H = Math.round(1300 * CARD_W / 880);
/** 사진: 원본 그림 + 맞춘 자리(가운데 점 · 확대). */
export type CardPhoto = { image: CanvasImageSource; width: number; height: number; crop: PhotoCrop };
export type CardInput = {
  text: CardText; photo?: CardPhoto | null; font?: string;
  /** 표지 그림(880×1300 비율). 없으면 검정 바탕. */ cover?: { image: CanvasImageSource; width: number; height: number } | null;
  /** 스티커: 「ANSWER ME!」 글꼴(Archivo Black — next/font 이름) · 글자 색(그 테스트 강조색 — 없으면 ① 연두, 사진 카드만) · 테이프 라벨 글(표지 · 사진 카드 둘 다). */ sticker?: { font: string; label: string; color?: string } | null;
};
/** 테이프가 그려진 자리(카드 픽셀, 돌리기 전 가운데 · 크기 · 각도) — 화면이 연필을 그 위에 띄운다. */
export type TapeBox = { cx: number; cy: number; w: number; h: number; angle: number };
const FONT = '-apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif';
/** 디자인 토큰(5.5): 글자 · 보조 · 흐림. */
const TONE: Record<CardTone, string> = { main: "#F2F2F2", sub: "rgba(255,255,255,0.62)", dim: "rgba(255,255,255,0.38)" };
const X = CARD_MARGIN.side;
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/**
 * 사진을 상자(W×H)에 꽉 채우는 크기 × zoom, 맞춘 점(crop.x · crop.y)이 상자 가운데에 오게 — 사진이 상자 밖으로 비지 않게 막는다.
 * 카드(1080×1920) · 친구 첫 화면 · 카톡 그림이 같은 crop으로 같은 자리를 보인다.
 */
export function photoRect(p: { width: number; height: number; crop: PhotoCrop }, W = CARD_W, H = CARD_H) {
  const scale = Math.max(W / p.width, H / p.height) * clamp(p.crop.zoom, 1, 4), w = p.width * scale, h = p.height * scale;
  const x = clamp(W / 2 - p.crop.x * w, W - w, 0), y = clamp(H / 2 - p.crop.y * h, H - h, 0);
  return { x, y, w, h };
}
/** 끌기 · 확대 뒤 새 맞춘 점: 상자 가운데가 가리키는 사진 위 점(0~1). photoRect가 막은 자리 그대로 저장한다. */
export function cropAt(p: { width: number; height: number }, rect: { x: number; y: number; w: number; h: number }, zoom: number, W = CARD_W, H = CARD_H): PhotoCrop {
  const round = (n: number) => Math.round(n * 10000) / 10000;
  return { x: round(clamp((W / 2 - rect.x) / rect.w, 0, 1)), y: round(clamp((H / 2 - rect.y) / rect.h, 0, 1)), zoom: round(clamp(zoom, 1, 4)) };
}
/** 끌기(dx · dy 카드 픽셀) · 확대(zoom) 뒤 맞춘 점 — 사진이 카드 밖으로 비지 않게 막은 자리로. */
export function moveCrop(p: { width: number; height: number }, crop: PhotoCrop, dx: number, dy: number, zoom = crop.zoom): PhotoCrop {
  const z = clamp(zoom, 1, 4), r = photoRect({ ...p, crop: { ...crop, zoom: z } });
  return cropAt(p, { ...r, x: clamp(r.x + dx, CARD_W - r.w, 0), y: clamp(r.y + dy, CARD_H - r.h, 0) }, z);
}
/** 글자 밑 그림자 진하기(0~1) — 사진 아래 45% 평균 밝기 → 밝을수록 진하게(0.55~0.9). */
export const gradientAlpha = (luma: number) => clamp(0.55 + 0.4 * luma, 0.55, 0.9);
/** 카톡 사진 그림(MAIN-06 [4]): 카드에 맞춘 자리의 가운데 띠를 2:1로 — 800×400(카톡 피드 권장). 사진만(글자 · 스티커 없음). */
export const KAKAO_W = 800, KAKAO_H = 400;
export function drawKakaoPhoto(ctx: CanvasRenderingContext2D, photo: CardPhoto) {
  const r = photoRect(photo), s = KAKAO_W / CARD_W, bandTop = (CARD_H - CARD_W / 2) / 2;
  ctx.fillStyle = "#000"; ctx.fillRect(0, 0, KAKAO_W, KAKAO_H);
  ctx.drawImage(photo.image, r.x * s, (r.y - bandTop) * s, r.w * s, r.h * s);
}

/** 친구 첫 화면 표지 자리(880×1300 비율, MAIN-06 [3]): 검사를 통과한 사진(맞춘 자리) + 「ANSWER ME!」 스티커. 테이프는 화면(HTML)이 얹는다. */
export function drawLandingPhoto(ctx: CanvasRenderingContext2D, photo: CardPhoto, W: number, H: number, sticker: { font: string; color?: string }) {
  const r = photoRect(photo, W, H);
  ctx.save();
  ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
  ctx.drawImage(photo.image, r.x, r.y, r.w, r.h);
  ctx.scale(W / CARD_W, W / CARD_W); ctx.translate(0, -COVER_TOP + 40);
  answerSticker(ctx, sticker.font, sticker.color ?? LIME);
  ctx.restore();
}

type Laid = { b: CardBlock; rows: string[]; lh: number };
export type ShadeRow = { top: number; bottom: number; right: number };

export function drawCard(ctx: CanvasRenderingContext2D, o: CardInput): { luma: number | null; tape: TapeBox | null } {
  const W = CARD_W, H = CARD_H, font = o.font ?? FONT;
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  // 아래 글자 블록: 줄을 먼저 나눠 높이 · 줄 끝을 잰다(그림자가 줄을 따라 깔린다). 글 칸 = CARD_TEXT_W, 주소 줄만 전체 너비.
  const laid: Laid[] = o.text.blocks.map(b => {
    const room = (b.role === "link" ? W - 2 * X : CARD_TEXT_W) - (b.prefix ? prefixWidth(ctx, b, font) : 0) - (b.suffix ? suffixWidth(ctx, b, font) : 0);
    ctx.font = `${b.weight} ${b.size}px ${font}`;
    return { b, rows: fit(ctx, b.text, room, b.lines), lh: Math.round(b.size * (b.size >= 80 ? 1.0 : 1.32)) };
  });
  const total = laid.reduce((s, l, i) => s + l.rows.length * l.lh + (i < laid.length - 1 ? l.b.gap : 0), 0);
  const startY = H - CARD_MARGIN.bottom - total, rows: ShadeRow[] = [];
  { let y = startY;
    for (const l of laid) {
      for (const row of l.rows) {
        const pre = l.b.prefix ? prefixWidth(ctx, l.b, font) : 0;
        ctx.font = `${l.b.weight} ${l.b.size}px ${font}`;
        const w = ctx.measureText(row).width, suf = l.b.suffix ? suffixWidth(ctx, l.b, font) : 0;
        rows.push({ top: y, bottom: y + l.lh, right: X + pre + w + suf });
        y += l.lh;
      }
      y += l.b.gap;
    } }

  let luma: number | null = null, tapeBox: TapeBox | null = null;
  ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
  if (o.photo) {
    const r = photoRect(o.photo);
    ctx.drawImage(o.photo.image, r.x, r.y, r.w, r.h);
    luma = regionLuma(ctx, 0, Math.round(H * 0.55), W, Math.round(H * 0.45));
    textShade(ctx, rows, gradientAlpha(luma ?? 0.5), SHADE_FADE_PHOTO);
    const top = ctx.createLinearGradient(0, 0, 0, 260); top.addColorStop(0, "rgba(0,0,0,.45)"); top.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = top; ctx.fillRect(0, 0, W, 260);
    if (o.sticker) { answerSticker(ctx, o.sticker.font, o.sticker.color ?? LIME); tapeBox = tape(ctx, o.sticker.label, font, TAPE_Y); }
  } else if (o.cover) {
    // 표지: 카드 폭에 맞춰 위 줄 아래부터(위 줄 글자가 표지 글자 위에 겹치지 않게), 남는 아래는 검정 — 글자 블록이 그 위에.
    const coverH = Math.round(o.cover.height * (W / o.cover.width));
    ctx.drawImage(o.cover.image, 0, COVER_TOP, W, coverH);
    textShade(ctx, rows, 0.88);
    if (o.sticker) tapeBox = tape(ctx, o.sticker.label, font, tapeYOnCover(coverH));
  } else if (o.sticker) tapeBox = tape(ctx, o.sticker.label, font, TAPE_Y);

  ctx.textBaseline = "alphabetic";
  shadow(ctx, !!o.photo || !!o.cover);
  // 위: 친구 수(켰을 때만, 30) · 로고(46 · 17).
  const top = CARD_MARGIN.top;
  if (o.text.count) { ctx.font = `500 30px ${font}`; ctx.textAlign = "left"; ctx.fillStyle = TONE.sub; ctx.fillText(o.text.count, X, top + 32); }
  ctx.textAlign = "right"; ctx.fillStyle = TONE.main; ctx.font = `800 46px ${font}`; ctx.fillText("결리포트", W - X, top + 38);
  ctx.font = `500 17px ${font}`; ctx.fillStyle = TONE.sub; letterSpaced(ctx, "GYEOL REPORT", W - X, top + 70, 4, "right");

  ctx.textAlign = "left";
  let y = startY;
  for (const l of laid) {
    const b = l.b;
    for (const [i, row] of l.rows.entries()) {
      const base = y + Math.round(l.lh * (b.size >= 80 ? 0.86 : 0.8));
      let x = X;
      // 이름표(「내가 본 나」)는 첫 줄에만 — 둘째 줄은 이름표 뒤 자리에 맞춘다.
      if (b.prefix) { ctx.font = `400 ${b.prefix.size}px ${font}`; ctx.fillStyle = TONE[b.prefix.tone]; if (i === 0) ctx.fillText(b.prefix.text, x, base); x += ctx.measureText(b.prefix.text).width + 14; }
      ctx.font = `${b.weight} ${b.size}px ${font}`; ctx.fillStyle = TONE[b.tone]; ctx.fillText(row, b.role === "sync" ? x - b.size * 0.04 : x, base);
      if (b.suffix) { const w = ctx.measureText(row).width; ctx.font = `400 ${b.suffix.size}px ${font}`; ctx.fillStyle = TONE[b.suffix.tone]; ctx.fillText(b.suffix.text, x + w + 16, base); }
      y += l.lh;
    }
    y += b.gap;
  }
  ctx.restore();
  return { luma, tape: tapeBox };
}

/**
 * 글자 밑 그림자 띠(폭 SHADE_STRIP): 띠마다 그 위치에 걸친 줄 가운데 가장 위 줄부터 아래로 진해진다(위 SHADE_FEATHER는 부드럽게).
 *  - 짧은 줄(「내가 본 나」 같은 작은 이름표) 옆은 위 끝이 1px당 SHADE_SLOPE만큼 완만히 내려가 세로 선이 생기지 않는다.
 *  - 글자 덩어리 오른쪽 끝(가장 긴 줄 끝 + SHADE_PAD, 글 칸 끝 SHADE_END를 넘지 않음 — 긴 이름 · 주소 줄이 끝을 「ME!」 쪽으로 밀지 않게) 뒤는 같은 높이에서 옆으로 옅어진다
 *    (표지 SHADE_FADE — 오른쪽 아래 「ME!」는 어둡게 하지 않는다, 사진 SHADE_FADE_PHOTO — 「ME!」가 위 스티커라 넓게).
 */
export const SHADE_STRIP = 4, SHADE_PAD = 40, SHADE_FEATHER = 140, SHADE_SLOPE = 1.2, SHADE_FADE = 80, SHADE_FADE_PHOTO = 260, SHADE_END = CARD_MARGIN.side + CARD_TEXT_W;
/** 띠 x의 그림자: top = 진해지기 시작하는 높이(위로 SHADE_FEATHER만큼 부드럽게), weight = 0~1(글자 덩어리 끝 뒤 옆으로 옅어짐). */
export function shadeAt(rows: readonly ShadeRow[], x: number, fade = SHADE_FADE): { top: number; weight: number } {
  if (!rows.length) return { top: CARD_H, weight: 0 };
  const end = Math.min(SHADE_END, Math.max(...rows.map(r => r.right + SHADE_PAD))), at = Math.min(x, end);
  let top = CARD_H;
  for (const r of rows) top = Math.min(top, r.top + Math.max(0, at - (r.right + SHADE_PAD)) * SHADE_SLOPE);
  return { top, weight: x <= end ? 1 : clamp(1 - (x - end) / fade, 0, 1) };
}
function textShade(ctx: CanvasRenderingContext2D, rows: readonly ShadeRow[], a: number, fade = SHADE_FADE) {
  for (let x = 0; x < CARD_W; x += SHADE_STRIP) {
    const { top, weight } = shadeAt(rows, x + SHADE_STRIP / 2, fade), w = a * weight;
    if (top >= CARD_H || w <= 0.004) continue;
    const from = top - SHADE_FEATHER, g = ctx.createLinearGradient(0, from, 0, CARD_H);
    const k = clamp(SHADE_FEATHER / Math.max(1, CARD_H - from), 0, 1);
    g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(k, `rgba(0,0,0,${(w * 0.85).toFixed(3)})`); g.addColorStop(1, `rgba(0,0,0,${w.toFixed(3)})`);
    ctx.fillStyle = g; ctx.fillRect(x, from, SHADE_STRIP, CARD_H - from);
  }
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
/** 테이프 라벨 세로 자리(가운데, 카드 픽셀): 메인 표지 .tag처럼 표지 그림 60% 높이(아래 글자 블록보다 위). 사진 카드도 같은 자리(MAIN-06 [1]). */
export const tapeYOnCover = (coverH: number) => Math.round(COVER_TOP + coverH * 0.6);
export const TAPE_Y = tapeYOnCover(COVER_H);
/** 테이프 라벨(메인 표지 .tag와 같은 꼴 — 종이 · 검은 글자 900 · 5도 · 각진 그림자 · 위 양쪽 테이프 조각): 오른쪽, 넘치면 글자를 줄인다. */
function tape(ctx: CanvasRenderingContext2D, label: string, font: string, y: number): TapeBox {
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0)";
  let size = 46;
  ctx.font = `900 ${size}px ${font}`;
  while (size > 30 && ctx.measureText(label).width > CARD_W - 2 * X - 80) { size -= 2; ctx.font = `900 ${size}px ${font}`; }
  const [text] = fit(ctx, label, CARD_W - 2 * X - 80, 1);
  const padX = 30, padY = 20, w = ctx.measureText(text).width + padX * 2, h = size + padY * 2, cx = CARD_W - X - w / 2 - 8;
  ctx.translate(cx, y); ctx.rotate(5 * Math.PI / 180);
  ctx.fillStyle = "rgba(0,0,0,.55)"; ctx.fillRect(-w / 2 + 8, -h / 2 + 11, w, h);
  ctx.fillStyle = TAPE; ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.fillStyle = "#111"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(text, 0, 2);
  ctx.fillStyle = TAPE_BIT;
  for (const [x, a] of [[-w / 2, -22], [w / 2, 18]] as const) { ctx.save(); ctx.translate(x, -h / 2); ctx.rotate(a * Math.PI / 180); ctx.fillRect(-36, -18, 72, 36); ctx.restore(); }
  ctx.restore();
  return { cx, cy: y, w, h, angle: 5 };
}
function prefixWidth(ctx: CanvasRenderingContext2D, b: CardBlock, font: string) { ctx.font = `400 ${b.prefix!.size}px ${font}`; return ctx.measureText(b.prefix!.text).width + 14; }
function suffixWidth(ctx: CanvasRenderingContext2D, b: CardBlock, font: string) { ctx.font = `400 ${b.suffix!.size}px ${font}`; return ctx.measureText(b.suffix!.text).width + 16; }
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
