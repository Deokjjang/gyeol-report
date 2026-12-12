/**
 * 유료 책 v2 토큰 — 한 파일(PAID-REDESIGN-01 3.4). 책 뿌리 요소의 style로 넣고, CSS(book.module.css)는 var(--이름)만 쓴다.
 *  - 무료 토큰(FREE): src/components/mirror/mirror.module.css `.root`의 5.5 토큰과 이름 · 값이 같아야 한다(tests/unit/paid/v2/tokens.test.ts).
 *    무료 .root는 화면 고정(position: fixed · overflow hidden)이라 긴 책의 뿌리로 쓸 수 없어서, 값을 옮겨 적고 시험으로 묶는다.
 *  - 책에서만 더하는 색(BOOK): 상품 포인트(PRODUCT_TOKENS — 종합 금색 · 신년운 마젠타) · 오행 5(결과지 · 만세력 · 오행 구슬에만) · 시선 4(점 · 선 · 빛줄기에만) · 운명 카드 보라 1.
 *    오행 · 시선 색은 캔버스(redesign/canvas) 값이다. 무지개 그라데이션 · 이모지 · 기본 아이콘은 쓰지 않는다.
 *  - 글자: 무료 단계 13 / 15 / 17 / 22 / 28 / 40 / 72(11은 각주만), 본문 15px · 줄 간격 1.7(긴 글이라 무료 1.6에서 이것만 바꿈).
 */
import type { Sight } from "./confidence";

export const FREE_TOKENS = {
  "--ink": "#000000", "--surface": "#0B0B0D", "--line": "rgba(255, 255, 255, 0.12)",
  "--pearl": "#F2F2F2", "--mist": "rgba(255, 255, 255, 0.62)", "--faint": "rgba(255, 255, 255, 0.5)",
  "--r-card": "20px", "--r-input": "16px", "--r-btn": "999px", "--side": "24px", "--max": "440px",
  "--chip": "rgba(11, 11, 13, 0.85)", "--glass": "rgba(0, 0, 0, 0.35)",
  "--font": 'var(--font-geist-sans), -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif',
  "--ease": "cubic-bezier(.2, .75, .1, 1)",
} as const;

export type Element = "wood" | "fire" | "earth" | "metal" | "water";
export const ELEMENTS: readonly Element[] = ["wood", "fire", "earth", "metal", "water"];
export const ELEMENT_KO: Readonly<Record<Element, string>> = { wood: "목", fire: "화", earth: "토", metal: "금", water: "수" };
/** 오행 색(캔버스 Sheet · Read): 글자 색 · 구슬 · 막대. */
export const ELEMENT_COLOR: Readonly<Record<Element, string>> = { wood: "#5FE0A2", fire: "#FF8577", earth: "#F2C14E", metal: "#E9EDF2", water: "#7FA8FF" };
/** 시선 색(캔버스 Main · Read 일치표). */
export const SIGHT_COLOR: Readonly<Record<Sight, string>> = { measure: "#7FB2FF", myeongri: "#FF8A5C", ziwei: "#C59BFF", mbti: "#5FD3A8" };
export const GOLD = "#F4D13D";
export const VIOLET = "#C59BFF";
/**
 * 3D 고리 % 호의 HDR 금색(선형 RGB, R-1.1 E). 후처리 사슬(무료 post.ts: 빛 번짐 문턱 0.62 · 밝기 상한 CAP · ACES · sRGB)을 지나
 * 화면에서 GOLD 쪽 금빛(rgb 230,196,60 · 색상 48° · 채도 0.74)으로 읽히게 미리 맞춘 값. 밝기(Rec.709) 0.559 < 문턱 0.62라 호 자체는 번지지 않고,
 * 빛은 호 바깥 띠(halo)로만 둔다. GOLD를 그대로 넣고 더하기로 겹치면 문턱을 넘어 번지고 ACES가 흰색 쪽으로 민다(R-1 캡처: 채도 0.32~0.53).
 * 시험: tests/unit/paid/v2/ringColor.test.ts(무료 BLOOM · CAP 값을 읽어 같은 사슬을 CPU로 계산).
 */
export const RING_GOLD_HDR = [0.98, 0.49, 0.0] as const;
/** 고리 친구 점(선형 회색): 문턱 아래라 번져 호를 희게 덮지 않는다(화면 약 rgb 203). */
export const RING_DOT_HDR = 0.56;

export const BOOK_TOKENS = {
  "--gold": GOLD, "--violet": VIOLET,
  "--el-wood": ELEMENT_COLOR.wood, "--el-fire": ELEMENT_COLOR.fire, "--el-earth": ELEMENT_COLOR.earth, "--el-metal": ELEMENT_COLOR.metal, "--el-water": ELEMENT_COLOR.water,
  "--sight-measure": SIGHT_COLOR.measure, "--sight-myeongri": SIGHT_COLOR.myeongri, "--sight-ziwei": SIGHT_COLOR.ziwei, "--sight-mbti": SIGHT_COLOR.mbti,
  "--t-foot": "11px", "--t-13": "13px", "--t-15": "15px", "--t-17": "17px", "--t-22": "22px", "--t-28": "28px", "--t-40": "40px", "--t-72": "72px",
  "--lh-body": "1.7",
} as const;

/**
 * 상품 포인트 색(SELECT-03 §5-2): CSS는 --accent(장 번호 · 세기 점 · 칩 · 히트맵 · 좋은 달 표시) · --rest(쉬어 갈 달) · --fate(종합 운명 카드)만 쓴다.
 *  PKG-1 02: 애시드 값(ACID · --acid-*)은 지웠다(신년운 애시드 카드 · 공유 카드가 없어짐). 운명 카드 보라(--fate · --violet)는 종합 책 FateCard · 자미 선이 써서 남긴다.
 *  - 신년운(PKG-1 03 §1): 강조색은 2027 마젠타 #E8247C 하나(검정 위 대비 약 5:1). 쉬어 갈 달은 강조색이 아닌 무채 회색,
 *    공용 CSS가 쓰는 보라(--violet — 원국 표 「충」 칩)도 신년 책 뿌리에서는 마젠타로 덮는다(오행 색 밖 강조색은 마젠타 하나). 금 #D6B268은 타로 테두리 · 숫자에만(tarot.module.css).
 *    메인 화면 「2027」 깃발 글자(#FF3D8B)는 무료 쪽이라 그대로 둔다(HOLD).
 *  - 다른 상품(종합 등)은 지금 노랑 · 보라 그대로(각자 표지가 정해질 때 바꾼다).
 *  글자 대비(WCAG AA 4.5): 마젠타 · 회색은 검정(--ink) 위 글자로, 그 색 바탕 위 글자는 검정으로만 쓴다(tests/unit/paid/v2/mat32Cover.test.ts · book03.test.ts).
 */
export const ANNUAL_ACCENT = "#E8247C";
export const REST_QUIET = "#9A9A9A";
export type ProductTone = "default" | "annual";
export const PRODUCT_TOKENS: Readonly<Record<ProductTone, Readonly<Record<"--accent" | "--rest" | "--fate", string> & Partial<Record<"--violet", string>>>>> = {
  default: { "--accent": GOLD, "--rest": VIOLET, "--fate": VIOLET },
  annual: { "--accent": ANNUAL_ACCENT, "--rest": REST_QUIET, "--fate": ANNUAL_ACCENT, "--violet": ANNUAL_ACCENT },
};

/** 책 뿌리 style(무료 토큰 + 책 토큰 + 상품 포인트 색). */
export const rootStyleOf = (tone: ProductTone): Readonly<Record<string, string>> => ({ ...FREE_TOKENS, ...BOOK_TOKENS, ...PRODUCT_TOKENS[tone] });
export const ROOT_STYLE: Readonly<Record<string, string>> = rootStyleOf("default");

/** 글자 단계(3.4) — 시험이 CSS에 이 값 밖의 px 글자 크기가 없는지 본다. */
export const TYPE_SCALE = [11, 13, 15, 17, 22, 28, 40, 72] as const;
