/**
 * PKG-1 03 §3 · §4 — 오행 색 칠하기(화면이 그릴 때만 — 글은 바꾸지 않는다). 헷갈리지 않는 꼴만 칠한다(INTERP-01 §40):
 *  1. 한자 간지 — 글자마다(천간 열 · 지지 열둘, 지지는 본기 오행).
 *  2. 괄호 꼴 — 「흙(토)」 · 「토(흙)」(두 말이 같은 오행일 때만).
 *  3. 「○ 기운」 — 나무 · 불 · 흙 · 쇠 · 물 · 목 · 화 · 토 · 금 · 수 + 「 기운」.
 *  4. 목록 꼴 — 「흙 · 쇠 · 나무」(쉬운 이름 둘 이상을 「 · 」로 이은 것) + 조사(뒤에 조사가 아닌 한글이 붙으면 칠하지 않는다).
 *  홀로 쓰인 「물 · 불 · 금 · 수 · 화」(물건 · 선물 · 불안 · 지금 · 변화)는 칠하지 않는다. 한글 꼴은 앞 글자가 한글이면 칠하지 않는다(「선물 기운」).
 */
import { BRANCH_MAIN_ELEMENT, STEM_ELEMENT } from "../../saju/constants";
import type { EarthlyBranch, HeavenlyStem } from "../../saju/types";
import type { Element } from "./tokens";

const EL: Readonly<Record<string, Element>> = { WOOD: "wood", FIRE: "fire", EARTH: "earth", METAL: "metal", WATER: "water" };
export const EASY_EL: Readonly<Record<string, Element>> = { 나무: "wood", 불: "fire", 흙: "earth", 쇠: "metal", 물: "water" };
export const SINO_EL: Readonly<Record<string, Element>> = { 목: "wood", 화: "fire", 토: "earth", 금: "metal", 수: "water" };
const STEMS = "甲乙丙丁戊己庚辛壬癸", BRANCHES = "子丑寅卯辰巳午未申酉戌亥";
export const HANJA_EL: Readonly<Record<string, Element>> = Object.fromEntries([
  ...[...STEMS].map(c => [c, EL[STEM_ELEMENT[c as HeavenlyStem]]] as const),
  ...[...BRANCHES].map(c => [c, EL[BRANCH_MAIN_ELEMENT[c as EarthlyBranch]]] as const),
]);
/** 목록 꼴 뒤에 붙어도 되는 조사(긴 것부터). */
const PARTICLES = ["으로", "에서", "에게", "까지", "부터", "처럼", "보다", "이나", "은", "는", "이", "가", "을", "를", "의", "와", "과", "로", "에", "도", "만", "랑"];
const HANGUL = /[가-힣]/;
const E = "나무|불|흙|쇠|물", S = "목|화|토|금|수";
const RE = new RegExp(`(${E})\\((${S})\\)|(${S})\\((${E})\\)|(${E}|${S}) 기운|(${E})((?: · (?:${E}))+)|([${STEMS}${BRANCHES}])`, "g");

export type ElPart = { readonly s: string; readonly el: Element | null };
const elOf = (w: string): Element | undefined => EASY_EL[w] ?? SINO_EL[w];
/** 목록 뒤: 끝 · 한글 아닌 글자 · 조사 + 한글 아닌 글자. */
const tailOk = (rest: string) => !HANGUL.test(rest[0] ?? "") || PARTICLES.some(p => rest.startsWith(p) && !HANGUL.test(rest[p.length] ?? ""));

export function elementParts(text: string): ElPart[] {
  const out: ElPart[] = [];
  let at = 0;
  const push = (s: string, el: Element | null) => { if (s) out.push({ s, el }); };
  RE.lastIndex = 0;
  for (let m = RE.exec(text); m; m = RE.exec(text)) {
    const i = m.index, whole = m[0], prev = text[i - 1] ?? "";
    const hanja = m[8] !== undefined;
    let parts: ElPart[] | null = null;
    if (hanja) parts = [{ s: whole, el: HANJA_EL[whole] }];
    else if (!HANGUL.test(prev)) {
      if (m[1] !== undefined || m[3] !== undefined) {
        const a = m[1] ?? m[3], b = m[2] ?? m[4];
        if (elOf(a) === elOf(b)) parts = [{ s: whole, el: elOf(a)! }];
      } else if (m[5] !== undefined) parts = [{ s: whole, el: elOf(m[5])! }];
      else if (m[6] !== undefined && tailOk(text.slice(i + whole.length))) {
        const words = whole.split(" · ");
        parts = words.flatMap((w, k) => (k ? [{ s: " · ", el: null }, { s: w, el: EASY_EL[w] }] : [{ s: w, el: EASY_EL[w] }]));
      }
    }
    if (!parts) { RE.lastIndex = i + 1; continue; }
    push(text.slice(at, i), null);
    out.push(...parts);
    at = i + whole.length;
  }
  push(text.slice(at), null);
  return out;
}
/** 칠해지는 말만(검사 · 보고용). */
export const elementWords = (text: string): string[] => elementParts(text).filter(p => p.el).map(p => p.s);
