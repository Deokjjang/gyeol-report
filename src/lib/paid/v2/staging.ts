/**
 * 기기 등급 → 책 연출(PAID-REDESIGN-01 3.3). 등급 판단은 무료 배포 코드 src/lib/mirror/render/quality.ts를 그대로 쓴다
 * (GPU 이름 짐작 guessTier → 시작 2초 StartProbe · settleTier → 실행 중 3초 FrameMonitor(25fps) → lower, 다시 올리지 않음).
 * 책은 그 위에 「끔」 하나를 더한다: WebGL 없음(무료 webglAvailable()) · 만들기 실패 · context lost → 글 + 2D 그림.
 *
 *   등급 | quality.ts                      | 책에서
 *   상   | high: DPR 2 · 빛 번짐 전체       | 장면 전부 · 입자 전부
 *   중   | mid: DPR 1.5 · 빛 번짐 절반      | 입자 절반 · 셰이더 단순화
 *   하   | low: DPR 1 · 빛 번짐 없음 · 움직임 없음 | 장면은 멈춘 한 컷, 스크롤 연출은 CSS만
 *   끔   | (WebGL 없음 · 만들기 실패)        | 3D 없이 글 + 2D 그림
 * 「동작 줄이기」: 등급과 상관없이 움직임을 멈춘다(하와 같은 연출 — 멈춘 한 컷). 등급의 화면 배율 · 빛 번짐은 그대로 둔다.
 */
import { TIERS, type Tier } from "../../mirror/render/quality";

export type BookTier = Tier | "off";
export const BOOK_TIER_KO: Readonly<Record<BookTier, string>> = { high: "상", mid: "중", low: "하", off: "끔" };

export type Staging = {
  readonly tier: BookTier;
  /** WebGL 장면을 그리나(끔이면 2D 그림만). */
  readonly webgl: boolean;
  /** 화면 배율 상한(quality.ts TIERS.dpr). */
  readonly dpr: number;
  /** 빛 번짐(quality.ts TIERS.bloom): 1 전체 · 0.5 절반 · 0 끔. */
  readonly bloom: 0 | 0.5 | 1;
  /** 은하 입자 수(quality.ts TIERS.me — 상 60k = 전부, 중 30k = 절반, 하 12k). */
  readonly particles: number;
  /** 장면 입자 비율(은하 밖 입자: 상 1 · 중 0.5 · 하 0.35). */
  readonly density: number;
  /** 셰이더: full = 굴절 · 잔물결 · 반짝임까지, simple = 빛 · 색만. */
  readonly shader: "full" | "simple";
  /** 그리기: loop = 매 프레임, still = 장면이 바뀌거나 스크롤할 때 한 컷, none = 그리지 않음. */
  readonly render: "loop" | "still" | "none";
  /** 움직임(회전 · 반짝임 · 카메라 미끄러짐 · 숫자 올라가기 · 스프링). */
  readonly motion: boolean;
  /** 스크롤 연출을 CSS만으로(하 · 끔 · 동작 줄이기). */
  readonly cssOnly: boolean;
};

export function stagingOf(tier: BookTier, reduce = false): Staging {
  if (tier === "off") return { tier, webgl: false, dpr: 1, bloom: 0, particles: 0, density: 0, shader: "simple", render: "none", motion: !reduce, cssOnly: true };
  const spec = TIERS[tier];
  const base: Staging = {
    tier, webgl: true, dpr: spec.dpr, bloom: spec.bloom, particles: spec.me,
    density: tier === "high" ? 1 : tier === "mid" ? 0.5 : 0.35, shader: tier === "high" ? "full" : "simple",
    render: spec.motion ? "loop" : "still", motion: spec.motion, cssOnly: !spec.motion,
  };
  return reduce ? { ...base, render: "still", motion: false, cssOnly: true } : base;
}
