/**
 * F1(S5-B 답): 글 만드는 조사 함수 — 앞말의 마지막 한글 음절 받침으로 고른다(괄호 · 기호 · 공백은 건너뛴다).
 * 「천간 정는」(정 = 받침 ㅇ → 은) · 「대운 기미은」(미 = 받침 없음 → 은 아님)처럼 고정 조사를 붙이던 곳을 모두 이 함수로 바꾼다. 엔진 계산과는 상관없다.
 */
export type JosaPair = "은/는" | "이/가" | "을/를" | "과/와" | "으로/로" | "이에요/예요";
const PAIRS: Readonly<Record<JosaPair, readonly [string, string]>> = { "은/는": ["은", "는"], "이/가": ["이", "가"], "을/를": ["을", "를"], "과/와": ["과", "와"], "으로/로": ["으로", "로"], "이에요/예요": ["이에요", "예요"] };

/** 마지막 한글 음절(괄호 안은 건너뜀 — 「신(본기)」의 「신」). 한글이 없으면 null. */
export function lastSyllable(word: string): string | null {
  const s = word.replace(/\([^()]*\)\s*$/, "").replace(/[^가-힣]+$/, "");
  const ch = s.slice(-1);
  return /[가-힣]/.test(ch) ? ch : null;
}
/** 받침: 0 = 없음, 8 = ㄹ, 그 밖 = 있음. 한글 아님 → null. */
export function batchim(word: string): number | null {
  const ch = lastSyllable(word);
  return ch === null ? null : (ch.charCodeAt(0) - 0xac00) % 28;
}
/** 조사만. 한글이 아니면 앞 것(받침 있는 쪽)을 쓴다. */
export function josa(word: string, pair: JosaPair): string {
  const b = batchim(word), [withB, noB] = PAIRS[pair];
  if (b === null) return withB;
  if (pair === "으로/로") return b === 0 || b === 8 ? noB : withB;
  return b === 0 ? noB : withB;
}
/** 말 + 조사. */
export const withJosa = (word: string, pair: JosaPair) => `${word}${josa(word, pair)}`;
