/**
 * PKG-1 02 §1 — 타로 카드 그림을 화면 자리(public/paid/tarot)에 놓는다(호출 0 · 이미지 생성 0).
 *  - 앞면 00~21.webp(1000×1714): tarot-final/card에서 바이트 그대로 복사(화질 그대로).
 *  - 뒷면 back.webp: tarot-raw/back-raw.png(1024×1536, 덕짱 제작)에서 만든다.
 *    1) 가운데 별(메달리온 중심 — 원본 757행)에서 위 절반을 180° 돌려 아래 절반을 만든다(정확한 점대칭 — 역방향이 뒤에서 티 나지 않게).
 *    2) 1000×1714로 덮어 맞추고(가운데 자르기) 앞면과 같은 금 두 줄 틀(#D6B268 · 바깥 3px · 안 1px · 여백 26 · 40 — tarot-final/build-cards.py)을 씌운다.
 *    3) 마지막으로 완성 그림의 위 절반을 180° 돌려 아래 절반에 덮는다(크기 맞추기 · 틀 선의 한 픽셀 어긋남까지 없앤다).
 *    4) 채널마다 5비트(32단계)로 줄인 뒤 무손실 WebP — 손실 압축은 블록이 회전 대칭이 아니라 픽셀 차이가 남는다. 5비트는 무손실 크기를 1.9MB → 약 0.7MB로 줄인다.
 *  - 끝에 확인: 뒷면을 180° 돌린 그림과 픽셀 차이 0, 앞면 22장 바이트 같음.
 *
 *   pnpm exec tsx tools/paid/build-tarot-cards.ts [--src ~/Desktop/gyeol-review/paid-01] [--out public/paid/tarot]
 * sharp는 Next가 이미 깐 것을 쓴다(새 패키지 없음).
 */
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { join } from "node:path";

type Sharp = (input: Buffer | string | { create: { width: number; height: number; channels: 3 | 4; background: string } }, o?: { raw: { width: number; height: number; channels: 1 | 2 | 3 | 4 } }) => SharpChain;
type SharpChain = {
  metadata(): Promise<{ width?: number; height?: number }>;
  removeAlpha(): SharpChain; extract(r: { left: number; top: number; width: number; height: number }): SharpChain; rotate(a: number): SharpChain;
  resize(w: number, h: number, o: { fit: "fill"; kernel: "lanczos3" }): SharpChain; composite(l: { input: Buffer; left?: number; top?: number }[]): SharpChain;
  png(): SharpChain; webp(o: { lossless: boolean; effort: number }): SharpChain; raw(): SharpChain;
  toBuffer(): Promise<Buffer>; toBuffer(o: { resolveWithObject: true }): Promise<{ data: Buffer; info: { width: number; height: number; channels: 1 | 2 | 3 | 4 } }>; toFile(p: string): Promise<unknown>;
};
const sharp = createRequire(createRequire(import.meta.url).resolve("next/package.json"))("sharp") as Sharp;

export const CARD_W = 1000, CARD_H = 1714, BACK_SPLIT_ROW = 757, GOLD = "#D6B268";
const arg = (k: string, d: string) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : d; };
const SRC = arg("--src", join(homedir(), "Desktop/gyeol-review/paid-01")), OUT = arg("--out", "public/paid/tarot");

/** 위 절반을 180° 돌려 아래 절반에 덮는다(짝수 높이 · 제자리). */
export function mirrorHalf(px: Buffer, w: number, h: number, ch: number): Buffer {
  for (let y = h / 2; y < h; y++) for (let x = 0; x < w; x++) {
    const d = (y * w + x) * ch, s = ((h - 1 - y) * w + (w - 1 - x)) * ch;
    for (let c = 0; c < ch; c++) px[d + c] = px[s + c];
  }
  return px;
}

/** 그림과 그 그림을 180° 돌린 것의 다른 바이트 수(0이면 정확한 점대칭). */
export async function rotationDiff(file: string): Promise<number> {
  const a = await sharp(file).raw().toBuffer(), b = await sharp(file).rotate(180).raw().toBuffer();
  let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++;
  return n;
}

async function buildBack(src: string, out: string): Promise<void> {
  const { width: rw = 0 } = await sharp(src).metadata();
  const top = await sharp(src).removeAlpha().extract({ left: 0, top: 0, width: rw, height: BACK_SPLIT_ROW }).toBuffer();
  const sym = await sharp({ create: { width: rw, height: BACK_SPLIT_ROW * 2, channels: 3, background: "#000" } })
    .composite([{ input: top, left: 0, top: 0 }, { input: await sharp(top).rotate(180).toBuffer(), left: 0, top: BACK_SPLIT_ROW }]).png().toBuffer();
  let sw = Math.round((rw * CARD_H) / (BACK_SPLIT_ROW * 2)); if ((sw - CARD_W) % 2) sw++;
  const cover = await sharp(sym).resize(sw, CARD_H, { fit: "fill", kernel: "lanczos3" }).extract({ left: (sw - CARD_W) / 2, top: 0, width: CARD_W, height: CARD_H }).toBuffer();
  const frame = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_W}" height="${CARD_H}"><rect x="27.5" y="27.5" width="${CARD_W - 55}" height="${CARD_H - 55}" fill="none" stroke="${GOLD}" stroke-width="3"/><rect x="40.5" y="40.5" width="${CARD_W - 81}" height="${CARD_H - 81}" fill="none" stroke="${GOLD}" stroke-width="1"/></svg>`);
  const { data, info } = await sharp(cover).composite([{ input: frame }]).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i++) data[i] &= 0xf8;
  await sharp(mirrorHalf(data, CARD_W, CARD_H, info.channels), { raw: { width: CARD_W, height: CARD_H, channels: info.channels } }).webp({ lossless: true, effort: 6 }).toFile(out);
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const sha = (p: string) => createHash("sha256").update(readFileSync(p)).digest("hex");
  let bytes = 0, same = 0;
  for (let n = 0; n < 22; n++) {
    const f = `${String(n).padStart(2, "0")}.webp`, from = join(SRC, "tarot-final/card", f), to = join(OUT, f);
    copyFileSync(from, to); bytes += statSync(to).size; if (sha(from) === sha(to)) same++;
  }
  const back = join(OUT, "back.webp");
  await buildBack(join(SRC, "tarot-raw/back-raw.png"), back);
  const m = await sharp(back).metadata(), diff = await rotationDiff(back);
  console.log(`앞면 22장 · 바이트 같음 ${same}/22 · 합 ${(bytes / 1024).toFixed(0)}KB(장당 평균 ${(bytes / 22 / 1024).toFixed(0)}KB)`);
  console.log(`뒷면 ${m.width}×${m.height} · ${(statSync(back).size / 1024).toFixed(0)}KB · 180° 돌린 그림과 픽셀 차이 ${diff}`);
  if (same !== 22 || diff !== 0 || m.width !== CARD_W || m.height !== CARD_H) process.exit(1);
}
if (process.argv[1]?.endsWith("build-tarot-cards.ts")) void main();
