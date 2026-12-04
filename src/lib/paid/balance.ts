/**
 * P3-8 답 2장(덕짱 12-04): 측정 41~59 표기 「가운데」 → 「균형」. 꼬리표 꼴만 바꾼다 — 「~ 가운데 가장」(여럿 중) · 「한가운데」 · 「가운데 글자」 같은 다른 뜻은 그대로.
 * 출처: 판정 sides 「가운데(53)」(prompt judgementFor) · 측정 카드 where 「53%(가운데)」(assemble · cards/build) · 지도 카드 이름 「지도: 가운데」 · where 「(둘 다 가운데)」「(하나가 가운데 — …)」 ·
 * 궁합 「누가 어느 쪽」 줄 「53%(가운데)」 · 「당신 가운데(확인 …)」(products/compat) · careful 「(스스로 53%, 가운데)」 · why 「측정 가운데」(edit carefulTopics).
 * 쓰는 곳 둘: 작가 입력(prompt.ts inputFixV16 — v16만) · 열람 경계(paid/reader.ts — 결과지 · 사실 줄 · 카드 글, P-4a 답 2장 b). 재료 코드 글은 그대로 둔다(v13~v15 해시 고정).
 * 화면 묶음에도 들어가므로 아무것도 import하지 않는다.
 */
export const MID_TO_BALANCE: readonly (readonly [RegExp, string])[] = [
  [/가운데\(/g, "균형("], [/%\(가운데\)/g, "%(균형)"], [/, 가운데\)/g, ", 균형)"], [/측정 가운데/g, "측정 균형"],
  [/\(둘 다 가운데\)/g, "(둘 다 균형)"], [/\(하나가 가운데 /g, "(하나가 균형 "], [/(지도(?:\(친구들\))?: )가운데/g, "$1균형"],
];
export const midToBalance = (s: string): string => MID_TO_BALANCE.reduce((a, [re, to]) => a.replace(re, to), s);
