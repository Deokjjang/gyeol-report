/**
 * MBTI 유형의 기본 결(S4-r4 답 K4, 2026-12-02): 글자 축이 없는 차원에서 MBTI 렌즈는 규칙(fusion · mbtiLinks · 자미 MBTI)이 정한다.
 * 그 규칙이 유형의 일반적인 해석과 반대 극을 가리키면(예: 병화 × ENTJ 공명 → 감정 표현 +) 판정에 쓰지 않는다 — v5 지식 파일은 고치지 않고 유료 층에서 거른다.
 * 기본 결은 기능 순서(주기능 · 열등 기능)로 정했고 덕짱 검수 전이다(점검표 ~/Desktop/gyeol-review/paid-01/S5-A/K4-mbti-check.md). 0 = 유형만으로는 한쪽이라 하기 어려움(거르지 않음).
 * 공감(empathyResponse)은 측정 면 공감의 MBTI 글자 축(F/T)이라 규칙이 끼지 않는다 — 표에 넣지 않는다.
 */
export type BaselineDim = "emotionalExpression" | "directness";
type Pole = 1 | -1 | 0;
const T = (xs: string) => xs.split(" ");
const table = (plus: string, minus: string): Readonly<Record<string, Pole>> => Object.fromEntries([...T(plus).map(t => [t, 1 as Pole]), ...T(minus).map(t => [t, -1 as Pole])]);

export const MBTI_BASELINE: Readonly<Record<BaselineDim, Readonly<Record<string, Pole>>>> = {
  // 감정 표현 +(겉으로 드러냄): 외향 감정형(ESFP · ENFP 주 · 부 Fi지만 Ne/Se로 바로 드러남, ESFJ · ENFJ 주기능 Fe). −(속에 담아 둠): 내향 사고형 넷, 주기능 Te(열등 Fi) 둘.
  emotionalExpression: table("ESFP ENFP ESFJ ENFJ", "ISTJ INTJ ISTP INTP ENTJ ESTJ"),
  // 직설성 +(바로 말함): 판단 사고형 넷(Te 주 · 부), 외향 Ti 부기능 둘(ENTP · ESTP). −(돌려 말함): Fe 주 · 부 넷(조화 먼저), 내향 Fi 주기능 둘.
  directness: table("ENTJ ESTJ INTJ ISTJ ENTP ESTP", "INFJ ISFJ ENFJ ESFJ INFP ISFP"),
};
export const BASELINE_WHY: Readonly<Record<BaselineDim, string>> = {
  emotionalExpression: "+ 외향 감정형(Fe 주기능 · Fi+외향 지각) / − 내향 사고형 · Te 주기능(열등 Fi) / 0 그 밖",
  directness: "+ 판단 사고형(Te) · 외향 Ti 부기능 / − Fe 주 · 부기능 · 내향 Fi 주기능 / 0 그 밖",
};
export const isBaselineDim = (d: string): d is BaselineDim => d === "emotionalExpression" || d === "directness";
/** 규칙이 가리키는 MBTI 극(1 · −1)이 그 유형 기본 결과 반대인가. */
export function againstBaseline(type: string, dim: string, pole: 1 | -1): boolean {
  if (!isBaselineDim(dim)) return false;
  const b = MBTI_BASELINE[dim][type] ?? 0;
  return b !== 0 && b !== pole;
}
