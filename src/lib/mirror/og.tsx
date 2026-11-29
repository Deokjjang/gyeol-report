import "server-only";
/**
 * /@아이디 링크 미리보기 이미지(1200×630, next/og) — 카카오 공유 카드 이미지도 이것. 은하는 하늘 · 공유 카드와 같은 계산(galaxySvg),
 * 글자는 공유 카드와 같은 값(cardFace). 사진은 절대 쓰지 않는다(사진은 폰 밖으로 나가지 않는다).
 * 한글은 서브셋 글꼴(src/lib/mirror/fonts, 197KB) — 없는 글자가 있을 때만 원본 글꼴을 함께 넘기고, 그래도 없으면 □.
 */
import { readFile } from "node:fs/promises";
import { ImageResponse } from "next/og";
import bookCoverage from "../book/fonts/coverage.json";
import { cardFace } from "./card";
import coverage from "./fonts/coverage.json";
import { galaxySvg } from "./galaxy";
import type { PreviewData } from "./landing";
import { mirrorTrialOrigin } from "./trial";
/** 로컬 시험 모드에서만 터널 호스트(그 밖에는 undefined → gyeolreport.com). */
const trialHost = (): string | undefined => { const o = mirrorTrialOrigin(); return o ? new URL(o).host : undefined; };

let subset: Promise<Buffer> | undefined, full: Promise<Buffer> | undefined;
const covered = (ranges: readonly number[][], c: string) => { const p = c.codePointAt(0)!; return ranges.some(([a, b]) => p >= a && p <= b); };
/** 서브셋에 없는 글자가 있는가(있으면 원본 글꼴을 함께 넘긴다). */
export const needsFullFont = (text: string) => Array.from(text).some(c => !covered(coverage, c));
/** 원본에도 없는 글자는 □(Next OG가 원격 글꼴을 부르지 않게). */
export const mirrorOgText = (text: string) => Array.from(text).map(c => covered(coverage, c) || covered(bookCoverage, c) ? c : "□").join("");

export const MIRROR_OG_HEADERS = { "Cache-Control": "public, max-age=300, s-maxage=300", "X-Robots-Tag": "noindex, nofollow, noarchive" };
const INK = "#F4F4F7", MIST = "#A9A9B1";

/** 기본 미리보기(답 받기 꺼짐 · 탈퇴 · 없는 아이디): 이름 · % · 아이디 없이 은하와 이름표만(덕짱 3 답). */
const DEFAULT_SEED = 20261130;
async function renderDefaultOg(): Promise<ImageResponse> {
  subset ??= readFile(`${process.cwd()}/src/lib/mirror/fonts/NotoSansKR-Mirror.woff`);
  const svg = galaxySvg(DEFAULT_SEED, 560);
  return new ImageResponse(<div style={{ display: "flex", width: "100%", height: "100%", background: "radial-gradient(90% 120% at 26% 50%, #0B0B16 0%, #000 72%)", color: INK, fontFamily: "Mirror", padding: "35px 64px 35px 36px", alignItems: "center", gap: 36 }}>
    <div style={{ display: "flex", width: 560, height: 560, flex: "none" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img width={560} height={560} src={`data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`} alt="" />
    </div>
    <div style={{ display: "flex", flexDirection: "column", flex: 1, gap: 18 }}>
      <span style={{ fontSize: 64, letterSpacing: -2 }}>결리포트</span>
      <span style={{ fontSize: 20, letterSpacing: 6, color: MIST }}>GYEOL REPORT</span>
      <span style={{ fontSize: 30, marginTop: 24 }}>나의 모든 결</span>
    </div>
  </div>, { width: 1200, height: 630, fonts: [{ name: "Mirror", data: await subset, weight: 700, style: "normal" }], headers: MIRROR_OG_HEADERS });
}

export async function renderMirrorOg(d: PreviewData | null): Promise<ImageResponse> {
  if (!d || !d.receiving) return renderDefaultOg();
  subset ??= readFile(`${process.cwd()}/src/lib/mirror/fonts/NotoSansKR-Mirror.woff`);
  const f = cardFace({ handle: d.handle, state: d.state, showCount: d.showCount, line: d.line, host: trialHost() });
  const T = { handle: mirrorOgText(f.handle), link: mirrorOgText(f.link), big: f.big.map(mirrorOgText), labels: f.labels, small: mirrorOgText(f.small), count: f.count ? mirrorOgText(f.count) : null, line: mirrorOgText(f.line) };
  const all = [T.handle, T.link, ...T.big, T.small, T.count ?? "", T.line, "결리포트 GYEOL REPORT 내가 본 나 남이 본 나"].join("");
  const fonts: { name: string; data: Buffer; weight: 700; style: "normal" }[] = [{ name: "Mirror", data: await subset, weight: 700, style: "normal" }];
  if (needsFullFont(all)) { full ??= readFile(`${process.cwd()}/src/lib/book/fonts/NotoSansKR-Book.woff`); fonts.push({ name: "MirrorFull", data: await full, weight: 700, style: "normal" }); }
  const svg = galaxySvg(d.galaxySeed, 560);
  const pct = T.big.length === 1 && /%$/.test(T.big[0]);
  return new ImageResponse(<div style={{ display: "flex", width: "100%", height: "100%", background: "radial-gradient(90% 120% at 26% 50%, #0B0B16 0%, #000 72%)", color: INK, fontFamily: "Mirror, MirrorFull", padding: "35px 64px 35px 36px", alignItems: "center", gap: 36 }}>
    <div style={{ display: "flex", width: 560, height: 560, flex: "none" }}>
      {/* next/og(satori)는 <img>만 그린다 — next/image를 쓸 수 없다. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img width={560} height={560} src={`data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`} alt="" />
    </div>
    <div style={{ display: "flex", flexDirection: "column", flex: 1, height: "100%", justifyContent: "space-between", padding: "20px 0" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", fontSize: 22, color: MIST }}>
        <span>{T.handle}</span>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", lineHeight: 1.1 }}><span style={{ fontSize: 24, color: INK, letterSpacing: -1 }}>결리포트</span><span style={{ fontSize: 11, letterSpacing: 2 }}>GYEOL REPORT</span></div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        {T.labels ? T.big.map((name, i) => <div key={i} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <span style={{ fontSize: 18, color: MIST }}>{T.labels![i]}</span>
          <span style={{ fontSize: name.length > 16 ? 32 : 38, lineHeight: 1.25, letterSpacing: -1.5 }}>{name}</span>
        </div>) : <div style={{ display: "flex", alignItems: "baseline", gap: 14, flexWrap: "wrap" }}>
          <span style={{ fontSize: pct ? 104 : T.big[0].length > 14 ? 40 : 48, lineHeight: 1.15, letterSpacing: pct ? -4 : -1.5 }}>{T.big[0]}</span>
          <span style={{ fontSize: 22, color: MIST }}>{T.small}</span>
        </div>}
        {T.labels && T.small ? <span style={{ fontSize: 22, color: MIST }}>{T.small}</span> : null}
        {T.count ? <span style={{ fontSize: 22, color: "#CAD7FF" }}>{T.count}</span> : null}
        <span style={{ fontSize: 30, letterSpacing: -1, marginTop: 6 }}>{T.line}</span>
      </div>
      <div style={{ display: "flex", fontSize: 20, color: MIST }}>{T.link}</div>
    </div>
  </div>, { width: 1200, height: 630, fonts, headers: MIRROR_OG_HEADERS });
}
