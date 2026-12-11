import "server-only";
/**
 * 책 안 글 되풀이 규칙(MAT-3 · SELECT-01 §4) · 두 책 사이 같은 문장(§6) — 서버 · 시험 전용. 글 칸(annualTexts 차례 = 책 차례)을 문장으로 나눠 본다.
 *  - 첫 두 어절: 책 안에서 같은 첫 두 어절은 2번까지.
 *  - 끝 어절: 같은 끝 어절이 연달아 3번 나오면 안 된다.
 *  - 두 책 같은 문장: 고정 글(표지 제목 · 이름 · 안내 · 뒷장)을 빼고 0. 고객의 한 줄은 칸에 없다(MAT-3.1 · 칸 v2). 비슷한 문장(바이그램 다이스 0.6 이상)은 목록으로만 낸다.
 *    INT-3(INTERP-01 §20 G1): 사전에서 온 원리 한 줄(2장 단계 · 3장 별의 why 칸 — 사전 문장 id가 있는 것)은 같은 절에 「당신에게는」 문장이 있을 때만 같은 문장에서 뺀다(principleExempt — 두 책 모두 그 조건일 때).
 * 「조용」 낱말 · 같은 단위 · 쓰는 법 한 절 하나는 claimsCheck(낱말) · annualBrief(briefProblems)가 본다. 달 카드 13장 사이 되풀이는 annualSlots checkMonthRepeat.
 */
import { bigrams, dice } from "./materialsCheck";
import { sentencesOf as sentencesOfInterp, underTurn } from "./interpRules";
import type { AnnualSlots, AStep } from "./annualSlots";

/** 고정 글(두 책이 같아도 되는 칸). */
export const FIXED_TEXT = /^(cover\.(title|name|cue)|back\.(end|title))$/;
export const SIMILAR_CROSS_BOOK = 0.6;
export type BookRuleProblem = { readonly rule: "첫 두 어절" | "끝 어절 셋" | "두 책 같은 문장"; readonly path: string; readonly sentence: string; readonly why: string };
type T = { readonly path: string; readonly text: string };

export const sentencesOfText = (t: string): string[] => t.replace(/\*\*|__/g, "").split(/(?<=[.?!])\s+/).map(s => s.trim()).filter(Boolean);
const words = (s: string): string[] => s.replace(/[「」『』"“”‘’]/g, "").split(/\s+/).map(w => w.replace(/[,.!?…—]+$/, "")).filter(Boolean);
const sentencesOf = (texts: readonly T[]) => texts.filter(t => !FIXED_TEXT.test(t.path)).flatMap(t => sentencesOfText(t.text).map(sentence => ({ path: t.path, sentence })));

export function checkBookRules(texts: readonly T[]): BookRuleProblem[] {
  const out: BookRuleProblem[] = [], first = new Map<string, string[]>();
  let lastWord = "", streak = 0;
  for (const { path, sentence } of sentencesOf(texts)) {
    const w = words(sentence);
    if (w.length >= 2) {
      const k = `${w[0]} ${w[1]}`, seen = first.get(k) ?? [];
      if (seen.length >= 2) out.push({ rule: "첫 두 어절", path, sentence, why: `「${k}」 ${seen.length + 1}번째 — 앞: ${seen.join(" · ")}` });
      first.set(k, [...seen, path]);
    }
    const end = w.at(-1) ?? "";
    streak = end === lastWord ? streak + 1 : 1; lastWord = end;
    if (streak >= 3) out.push({ rule: "끝 어절 셋", path, sentence, why: `「${end}」로 끝나는 문장이 ${streak}번 연달아` });
  }
  return out;
}

const key = (s: string) => s.replace(/\s+/g, " ").trim();
/** 두 책 사이: 같은 문장(문제) · 비슷한 문장(목록). */
/**
 * 두 책 같은 문장에서 뺄 원리 칸(INT-3 G1): 2장 단계 · 3장 별 칸 가운데 why(사전 원리 한 줄 — 출처 id 있음)가 있고, 같은 절(결론 · 해설)에 「당신에게는 · {이름}님에게는」으로 시작하는 문장이 있는 칸의 why 경로.
 */
export function principleExempt(slots: Pick<AnnualSlots, "flow" | "ziwei">, callName: string): ReadonlySet<string> {
  const turn = underTurn(callName), out = new Set<string>();
  const steps: [string, AStep][] = [...Object.entries(slots.flow.steps).map(([k, x]) => [`flow.steps.${k}`, x] as [string, AStep]), ...Object.entries(slots.ziwei.stars).map(([k, x]) => [`ziwei.stars.${k}`, x] as [string, AStep])];
  for (const [p, x] of steps) {
    if (!x.why?.text || !x.why.src.length) continue;
    if ([x.lead, x.body].flatMap(t => sentencesOfInterp(t)).some(sn => turn.test(sn.trim()))) out.add(`${p}.why.text`);
  }
  return out;
}
export function crossBook(a: readonly T[], b: readonly T[], exempt?: { readonly a: ReadonlySet<string>; readonly b: ReadonlySet<string> }): { readonly same: BookRuleProblem[]; readonly similar: readonly { readonly a: string; readonly b: string; readonly pathA: string; readonly pathB: string; readonly score: number }[] } {
  const sa = sentencesOf(a), sb = sentencesOf(b), byKey = new Map(sa.map(x => [key(x.sentence), x] as const));
  const same = sb.flatMap(x => { const m = byKey.get(key(x.sentence)); return m && !(exempt?.b.has(x.path) && exempt.a.has(m.path)) ? [{ rule: "두 책 같은 문장" as const, path: x.path, sentence: x.sentence, why: `첫 책 ${m.path}와 같음` }] : []; });
  const ga = sa.map(x => ({ ...x, g: bigrams(x.sentence) })), similar: { a: string; b: string; pathA: string; pathB: string; score: number }[] = [];
  for (const y of sb) {
    const gy = bigrams(y.sentence);
    for (const x of ga) { const s = dice(x.g, gy); if (s >= SIMILAR_CROSS_BOOK && key(x.sentence) !== key(y.sentence)) similar.push({ a: x.sentence, b: y.sentence, pathA: x.path, pathB: y.path, score: Math.round(s * 100) / 100 }); }
  }
  return { same, similar: similar.sort((x, y) => y.score - x.score) };
}
