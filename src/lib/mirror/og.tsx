import "server-only";
/**
 * /@아이디 링크 미리보기 이미지(1200×630, next/og로 PNG) — 카카오 공유 카드 이미지도 이것(REDESIGN-01 3장).
 *  - 답 받는 주인: 「내 하늘」 그림 — 내 은하 + 친구 은하(1.7 배치 그대로 — 하늘 · 카드와 같은 skyLayout, 작은 흐린 타원 · 1단계는 십자 별) + 배경 별 · 먼 은하.
 *    같은 경계 상자를 여백 8%로(7.7). 글자는 넣지 않는다 — 이름 · 한마디는 og:title · og:description(랜딩 메타)이 싣는다.
 *  - 기본(답 받기 꺼짐 · 탈퇴 · 없는 아이디): 이름 · % · 아이디 없이 기본 은하와 이름표만.
 *  별은 <circle> + 원형 그라데이션(색마다 defs 하나 공용, SvgPaint) — 네모 없음. 요소 6,000개 이하. 사진은 절대 쓰지 않는다.
 * 한글(기본 그림의 이름표)은 서브셋 글꼴(src/lib/mirror/fonts, 197KB).
 */
import { readFile } from "node:fs/promises";
import { ImageResponse } from "next/og";
import bookCoverage from "../book/fonts/coverage.json";
import coverage from "./fonts/coverage.json";
import { galaxySvg } from "./galaxy";
import type { PreviewData } from "./landing";
import { skySvg } from "./ogSky";
export type { OgFriend } from "./ogSky";

let subset: Promise<Buffer> | undefined;
const covered = (ranges: readonly number[][], c: string) => { const p = c.codePointAt(0)!; return ranges.some(([a, b]) => p >= a && p <= b); };
/** 서브셋에 없는 글자가 있는가(있으면 원본 글꼴을 함께 넘긴다). */
export const needsFullFont = (text: string) => Array.from(text).some(c => !covered(coverage, c));
/** 원본에도 없는 글자는 □(Next OG가 원격 글꼴을 부르지 않게). */
export const mirrorOgText = (text: string) => Array.from(text).map(c => covered(coverage, c) || covered(bookCoverage, c) ? c : "□").join("");

/** 응답 기준(3장): image/png · 1200×630 · 400KB 이하 · 1초 안 · Cache-Control public, max-age=86400(주소 ?v=가 내용 해시라 바뀌면 주소도 바뀐다). */
export const MIRROR_OG_HEADERS = { "Cache-Control": "public, max-age=86400", "X-Robots-Tag": "noindex, nofollow, noarchive" };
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
  const { svg } = skySvg({ galaxySeed: d.galaxySeed, palette: d.palette, friends: d.friends });
  // next/og(satori)는 <img>만 그린다 — next/image를 쓸 수 없다. 배경 사각형 하나는 그림 바탕(별이 아님).
  // eslint-disable-next-line @next/next/no-img-element
  return new ImageResponse(<div style={{ display: "flex", width: "100%", height: "100%", background: "#000" }}><img width={1200} height={630} src={`data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`} alt="" /></div>,
    { width: 1200, height: 630, headers: MIRROR_OG_HEADERS });
}
