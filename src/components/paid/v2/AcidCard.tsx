/**
 * 애시드 운명 카드(SELECT-03 §5-3) — 22장 모두 코드로 그린다(그림 파일 · 이미지 생성 0). 서버에서 SVG로 그려 책 JS에 들어가지 않는다.
 *  - 접힌 검은 종이(접힌 금 · 그늘) · 망점(마젠타 · 빨강) · 흰 스티커 테두리 · 마젠타 · 빨강 · 크림(tokens.ts ACID · ANNUAL_ACCENT).
 *  - 앞면: 큰 로마 숫자(Anton) · 가운데 상징 · 아래 스티커 이름표(한국어 이름 · 영어 원명).
 *  - 상징은 카드마다 단순한 우리 도형이다(원 · 선 · 다각형 몇 개). 기존 타로 덱 그림을 옮기지 않는다.
 *  - 역방향은 카드 전체를 거꾸로 보인다(뽑기 · 뜻 · 풀이는 그대로 — tarot.ts).
 *  - 패턴 id가 한 쪽에 겹치지 않게 uid를 받는다(책 카드 · 공유 카드 · 22장 모음이 한 쪽에 같이 있다).
 */
import { anton } from "../../main/coverFonts";
import { ACID, ANNUAL_ACCENT } from "../../../lib/paid/v2/tokens";

const M = ANNUAL_ACCENT, R = ACID.red, C = ACID.cream, K = ACID.paper, W = ACID.sticker;

/** 상징 한 조각: 채운 도형(fill) 또는 선(stroke · w). tr = SVG transform. */
type Piece = { readonly d: string; readonly fill?: string; readonly stroke?: string; readonly w?: number; readonly tr?: string };
const f2 = (n: number) => +n.toFixed(2);
const circle = (cx: number, cy: number, r: number) => `M ${f2(cx - r)} ${f2(cy)} a ${r} ${r} 0 1 0 ${2 * r} 0 a ${r} ${r} 0 1 0 ${-2 * r} 0 Z`;
const ellipse = (cx: number, cy: number, rx: number, ry: number) => `M ${f2(cx - rx)} ${f2(cy)} a ${rx} ${ry} 0 1 0 ${2 * rx} 0 a ${rx} ${ry} 0 1 0 ${-2 * rx} 0 Z`;
const poly = (...p: readonly (readonly [number, number])[]) => `M ${p.map(([x, y]) => `${f2(x)} ${f2(y)}`).join(" L ")} Z`;
/** 꼭짓점 n개 별(바깥 R · 안 r). */
const star = (cx: number, cy: number, n: number, ro: number, ri: number) =>
  poly(...Array.from({ length: n * 2 }, (_, i) => { const a = (Math.PI * i) / n - Math.PI / 2, rr = i % 2 ? ri : ro; return [cx + rr * Math.cos(a), cy + rr * Math.sin(a)] as const; }));
/** 가운데에서 바깥으로 뻗는 선 n개(r0 → r1). */
const rays = (n: number, r0: number, r1: number, off = 0) =>
  Array.from({ length: n }, (_, i) => { const a = (2 * Math.PI * i) / n + off; return `M ${f2(r0 * Math.cos(a))} ${f2(r0 * Math.sin(a))} L ${f2(r1 * Math.cos(a))} ${f2(r1 * Math.sin(a))}`; }).join(" ");

/** 카드 번호(0~21) → 상징(가운데 (0,0) · 대략 ±34). */
export const ACID_SYMBOLS: Readonly<Record<number, readonly Piece[]>> = {
  0: [ // 바보: 해 하나 · 벼랑 끝 · 건너뛰는 화살
    { d: circle(-10, -12, 10), fill: C },
    { d: "M -32 18 L 8 18 L 8 32", stroke: M, w: 5 },
    { d: "M -6 2 Q 10 -22 26 -10", stroke: R, w: 4 },
    { d: poly([28, -8.5], [18.6, -9.3], [24.6, -17.3]), fill: R },
  ],
  1: [ // 마법사: 지팡이 · 불꽃 별
    { d: "M -22 26 L 14 -10", stroke: M, w: 7 },
    { d: star(18, -14, 4, 13, 4), fill: C },
    { d: star(-18, -18, 4, 6, 2), fill: C },
    { d: circle(22, 16, 4), fill: R },
  ],
  2: [ // 여사제: 초승달 · 진주 · 기둥
    { d: "M 2.39 -23.87 A 24 24 0 1 0 21.53 10.57 A 20 20 0 1 1 2.39 -23.87 Z", fill: C },
    { d: circle(14, 0, 5), fill: M },
    { d: "M -32 -26 L -32 26", stroke: R, w: 4 },
  ],
  3: [ // 여황제: 꽃잎 다섯
    ...Array.from({ length: 5 }, (_, i) => ({ d: ellipse(0, -14, 8, 13), fill: i % 2 ? R : M, tr: `rotate(${i * 72})` })),
    { d: circle(0, 0, 7), fill: C },
  ],
  4: [ // 황제: 쌓인 상자
    { d: poly([0, -26], [22, -13], [0, 0], [-22, -13]), fill: C },
    { d: poly([-22, -13], [0, 0], [0, 26], [-22, 13]), fill: M },
    { d: poly([22, -13], [0, 0], [0, 26], [22, 13]), fill: R },
  ],
  5: [ // 교황: 열쇠
    { d: circle(-16, 0, 11), stroke: C, w: 6 },
    { d: "M -5 0 L 30 0", stroke: C, w: 6 },
    { d: "M 20 0 L 20 11 M 28 0 L 28 9", stroke: C, w: 5 },
    { d: circle(-16, 0, 4), fill: R },
  ],
  6: [ // 연인: 겹친 원 둘
    { d: circle(-10, 0, 17), fill: M },
    { d: circle(10, 0, 17), stroke: R, w: 5 },
  ],
  7: [ // 전차: 앞으로 가는 꺾쇠 둘 · 길
    { d: poly([-26, -20], [-8, 0], [-26, 20], [-16, 20], [2, 0], [-16, -20]), fill: M },
    { d: poly([-4, -20], [14, 0], [-4, 20], [6, 20], [24, 0], [6, -20]), fill: R },
    { d: "M -30 28 L 30 28", stroke: C, w: 4 },
  ],
  8: [ // 힘: 고리 안 위로 미는 화살
    { d: circle(0, 0, 25), stroke: C, w: 5 },
    { d: poly([0, -18], [13, -2], [5, -2], [5, 16], [-5, 16], [-5, -2], [-13, -2]), fill: M },
  ],
  9: [ // 은둔자: 매달린 등불
    { d: "M 0 -34 L 0 -20", stroke: C, w: 4 },
    { d: poly([0, -20], [14, 0], [0, 20], [-14, 0]), fill: R },
    { d: star(0, 0, 4, 7, 2.5), fill: C },
    { d: circle(-22, 10, 3), fill: M },
    { d: circle(22, -6, 2.5), fill: M },
  ],
  10: [ // 운명의 수레바퀴: 바퀴살 여덟
    { d: circle(0, 0, 24), stroke: M, w: 6 },
    { d: rays(8, 0, 24), stroke: C, w: 3 },
    { d: circle(0, 0, 6), fill: R },
  ],
  11: [ // 정의: 저울
    { d: "M 0 -26 L 0 26 M -12 26 L 12 26", stroke: C, w: 4 },
    { d: "M -26 -16 L 26 -16", stroke: M, w: 4 },
    { d: "M -26 -16 L -30 2 M -26 -16 L -18 2 M 26 -16 L 22 2 M 26 -16 L 30 2", stroke: C, w: 1.5 },
    { d: "M -33 2 A 9 9 0 0 0 -15 2 Z", fill: R },
    { d: "M 15 2 A 9 9 0 0 0 33 2 Z", fill: R },
  ],
  12: [ // 매달린 사람: 막대에 거꾸로 매달린 세모
    { d: "M -26 -26 L 26 -26", stroke: C, w: 5 },
    { d: "M 0 -26 L 0 -10", stroke: C, w: 3 },
    { d: poly([-15, -10], [15, -10], [0, 16]), fill: M },
    { d: circle(0, 25, 5), fill: R },
  ],
  13: [ // 죽음(끝과 시작): 지는 해 · 물에 비친 줄
    { d: "M -18 8 A 18 18 0 0 1 18 8 Z", fill: R },
    { d: "M -32 8 L 32 8", stroke: C, w: 4 },
    { d: "M -14 16 L 14 16 M -9 23 L 9 23 M -4 30 L 4 30", stroke: M, w: 4 },
  ],
  14: [ // 절제: 두 잔 · 오가는 물줄기
    { d: poly([-30, -24], [-12, -24], [-15, -6], [-27, -6]), fill: M },
    { d: poly([12, 6], [30, 6], [27, 24], [15, 24]), fill: R },
    { d: "M -14 -10 C 4 -10 -4 14 14 12", stroke: C, w: 4 },
  ],
  15: [ // 악마: 맞물린 고리 둘
    { d: ellipse(-9, -6, 15, 9), stroke: M, w: 6, tr: "rotate(-35 -9 -6)" },
    { d: ellipse(9, 6, 15, 9), stroke: R, w: 6, tr: "rotate(-35 9 6)" },
  ],
  16: [ // 탑: 성탑 · 번개
    { d: poly([-11, -22], [-11, 30], [11, 30], [11, -22], [7, -22], [7, -28], [2, -28], [2, -22], [-2, -22], [-2, -28], [-7, -28], [-7, -22]), fill: C },
    { d: "M -4 -8 h 8 v 8 h -8 Z M -4 8 h 8 v 8 h -8 Z", fill: M },
    { d: poly([10, -34], [-6, -4], [4, -4], [-10, 28], [14, -12], [4, -12]), fill: R },
  ],
  17: [ // 별: 여덟 꼭짓점 별 · 작은 별 둘
    { d: star(0, 0, 8, 26, 11), fill: M },
    { d: star(24, -22, 4, 7, 2.5), fill: C },
    { d: star(-24, 20, 4, 5, 2), fill: C },
  ],
  18: [ // 달: 둥근 달 · 물결 둘
    { d: circle(0, -8, 18), fill: C },
    { d: "M -28 20 Q -21 14 -14 20 T 0 20 T 14 20 T 28 20", stroke: M, w: 4 },
    { d: "M -20 29 Q -13 23 -6 29 T 8 29 T 22 29", stroke: R, w: 4 },
  ],
  19: [ // 태양: 햇살 열둘
    { d: rays(12, 19, 31, Math.PI / 12), stroke: C, w: 4 },
    { d: circle(0, 0, 15), fill: R },
    { d: circle(0, 0, 7), fill: M },
  ],
  20: [ // 심판: 한 점에서 퍼지는 소리 물결
    { d: circle(-24, 0, 6), fill: C },
    { d: "M -13.28 -9 A 14 14 0 0 1 -13.28 9", stroke: M, w: 4 },
    { d: "M -4.08 -16.71 A 26 26 0 0 1 -4.08 16.71", stroke: R, w: 4 },
    { d: "M 5.11 -24.43 A 38 38 0 0 1 5.11 24.43", stroke: C, w: 4 },
  ],
  21: [ // 세계: 둥근 고리 · 네 모서리 점
    { d: ellipse(0, 0, 20, 28), stroke: M, w: 7 },
    { d: circle(0, 0, 6), fill: C },
    { d: [circle(-28, -26, 4), circle(28, -26, 4), circle(-28, 26, 4), circle(28, 26, 4)].join(" "), fill: R },
  ],
};

/** 상징: 먼저 흰 스티커 테두리(두꺼운 흰 선 · 채운 도형은 흰 채움), 그 위에 색. */
function Glyph({ n }: { n: number }) {
  const ps = ACID_SYMBOLS[n] ?? [];
  const at = (p: Piece, sticker: boolean, i: number) => (
    <path key={`${sticker ? "w" : "c"}${i}`} d={p.d} transform={p.tr}
      fill={p.fill ? (sticker ? W : p.fill) : "none"}
      stroke={sticker ? W : p.stroke ?? "none"} strokeWidth={sticker ? (p.w ?? 0) + 7 : p.w} />
  );
  return (
    <g strokeLinecap="round" strokeLinejoin="round" data-symbol={n}>
      {ps.map((p, i) => at(p, true, i))}
      {ps.map((p, i) => at(p, false, i))}
    </g>
  );
}

/** 종이 · 접힌 금 · 망점(앞 · 뒷면 같은 바탕). */
function Paper({ uid, back }: { uid: string; back?: boolean }) {
  return (
    <>
      <defs>
        <pattern id={`${uid}-hm`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(28)"><circle cx="3" cy="3" r="1.6" fill={M} /></pattern>
        <pattern id={`${uid}-hr`} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(-18)"><circle cx="2.5" cy="2.5" r="1.2" fill={R} /></pattern>
        <linearGradient id={`${uid}-fold`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.07" /><stop offset="0.5" stopColor="#FFFFFF" stopOpacity="0" />
          <stop offset="0.5" stopColor="#000000" stopOpacity="0.28" /><stop offset="1" stopColor="#FFFFFF" stopOpacity="0.04" />
        </linearGradient>
      </defs>
      <rect width="168" height="252" rx="12" fill={K} />
      <rect width="168" height="252" rx="12" fill={`url(#${uid}-fold)`} />
      {back ? <circle cx="84" cy="126" r="92" fill={`url(#${uid}-hm)`} opacity="0.5" /> : <>
        <circle cx="128" cy="78" r="56" fill={`url(#${uid}-hm)`} opacity="0.85" />
        <circle cx="34" cy="196" r="44" fill={`url(#${uid}-hr)`} opacity="0.8" />
      </>}
      <path d="M 84 0 V 252 M 0 126 H 168" stroke="#FFFFFF" strokeOpacity="0.07" strokeWidth="1" />
    </>
  );
}

export type AcidCardInfo = { readonly n: number; readonly roman: string; readonly ko: string; readonly en: string };

/** 앞면(역방향이면 거꾸로). */
export function AcidCardFace({ card, reversed = false, uid, className }: { card: AcidCardInfo; reversed?: boolean; uid: string; className?: string }) {
  const display = anton.style.fontFamily, long = card.en.length > 15;
  return (
    <svg className={className} viewBox="0 0 168 252" role="img" aria-label={`${card.ko} ${card.roman} ${card.en}${reversed ? " 역방향" : ""}`} data-acid-card={card.n} data-reversed={reversed ? "" : undefined}>
      <g transform={reversed ? "rotate(180 84 126)" : undefined}>
        <Paper uid={uid} />
        <g textAnchor="middle" fontSize="46" style={{ fontFamily: display }}>
          <text x="86.5" y="65" fill={M}>{card.roman}</text>
          <text x="82.5" y="61" fill={ACID.cyan}>{card.roman}</text>
          <text x="84" y="62" fill={C}>{card.roman}</text>
        </g>
        <g transform="translate(84 130) scale(1.08)"><Glyph n={card.n} /></g>
        <g transform="rotate(-3 84 206)">
          <rect x="22" y="186" width="124" height="40" rx="5" fill={C} stroke={W} strokeWidth="4" />
          <text x="84" y="207" textAnchor="middle" fontSize="15" fontWeight="800" fill={K} style={{ fontFamily: "var(--font)" }}>{card.ko}</text>
          <text x="84" y="219.5" textAnchor="middle" fontSize="7" fontWeight="700" letterSpacing="1.4" fill={ACID.redText} style={{ fontFamily: "var(--font)" }}
            {...(long ? { textLength: 112, lengthAdjust: "spacingAndGlyphs" } : {})}>{card.en}</text>
        </g>
        <rect x="2.5" y="2.5" width="163" height="247" rx="11" fill="none" stroke={W} strokeWidth="5" />
      </g>
    </svg>
  );
}

/** 뒷면: 망점 바탕 · 가운데 스티커 원 · 「2027」. */
export function AcidCardBack({ uid, year, className }: { uid: string; year: number; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 168 252" aria-hidden="true" data-acid-back="">
      <Paper uid={uid} back />
      <circle cx="84" cy="118" r="32" fill={C} stroke={W} strokeWidth="5" />
      <path d={star(84, 118, 4, 20, 6)} fill={M} />
      <text x="84" y="214" textAnchor="middle" fontSize="34" fill={M} transform="rotate(-7 84 204)" style={{ fontFamily: anton.style.fontFamily }}>{year}</text>
      <rect x="2.5" y="2.5" width="163" height="247" rx="11" fill="none" stroke={W} strokeWidth="5" />
    </svg>
  );
}
