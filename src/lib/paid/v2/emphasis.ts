/**
 * 글 칸의 강조 표기(INT-1 · INTERP-01 §2) — 화면(AnnualV2 rich)과 검사(interpRules)가 같은 함수로 읽는다.
 *  - 「**글**」 = 굵게(<strong>) · 「__글__」 = 밑줄(<u>). 둘 다 겹치지 않는 한 겹 표기만 — 짝이 없는 표기는 글자 그대로 둔다.
 *  - 화면은 React 글자로만 그린다(HTML로 해석하지 않는다 — dangerouslySetInnerHTML 없음).
 *  - 그 밖의 꾸밈(기울임 · 색 글자 · 형광)은 표기가 없다(§2 「쓰지 않는다」).
 */
export type EmKind = "plain" | "bold" | "under";
export type EmPart = { readonly k: EmKind; readonly s: string };

const EM = /\*\*([^*\n]+?)\*\*|__([^_\n]+?)__/g;

/** 글 → 조각(차례 그대로). 빈 글이면 빈 배열. */
export function emphasisParts(t: string): EmPart[] {
  const out: EmPart[] = [];
  let at = 0;
  for (const m of t.matchAll(EM)) {
    if (m.index! > at) out.push({ k: "plain", s: t.slice(at, m.index) });
    out.push(m[1] !== undefined ? { k: "bold", s: m[1] } : { k: "under", s: m[2] });
    at = m.index! + m[0].length;
  }
  if (at < t.length) out.push({ k: "plain", s: t.slice(at) });
  return out;
}

/** 표기를 뺀 글(검사 · 글자 수용). 짝이 없는 표기 글자는 남는다. */
export const stripEmphasis = (t: string): string => t.replace(EM, (_, b: string | undefined, u: string | undefined) => b ?? u ?? "");
