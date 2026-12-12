/**
 * 글 칸의 강조 표기(INT-1 · INTERP-01 §2) — 화면(AnnualV2 rich)과 검사(interpRules)가 같은 함수로 읽는다.
 *  - 「**글**」 = 굵게(<strong>) · 「__글__」 = 밑줄(<u>). 둘 다 겹치지 않는 한 겹 표기만 — 짝이 없는 표기는 글자 그대로 둔다.
 *  - 화면은 React 글자로만 그린다(HTML로 해석하지 않는다 — dangerouslySetInnerHTML 없음).
 *  - 그 밖의 꾸밈(기울임 · 색 글자 · 형광)은 표기가 없다(§2 「쓰지 않는다」).
 * LAY-1(INT-1 결정 1): 결론 줄 CSS 굵게를 끄고, 장마다 처음 나오는 운 이름만 굵게(chapterBold — 화면과 검사가 같은 함수로 자리를 정한다). 글 칸 자체는 바꾸지 않는다.
 */
import { LUCKS, LUCK_OF } from "./fortune";
import { annualReadingOrder, isAnnualInVisual, type AnnualOrder } from "./sections";
import { MUTAGEN_NAMES, MUTAGENS } from "../../ziwei/ids";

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

// ───────── 장마다 처음 나오는 운 이름 굵게(LAY-1) ─────────
/** 굵게 상한(장마다 — INTERP-01 §2 「장마다 2~4곳」의 위). 칸에 이미 있는 「**」 굵게도 이 안에 센다. */
export const BOLD_CAP = 4;
/** 운 이름표(fortune.ts LUCKS — 닫힌 목록 15개). 이 이름과 정확히 같은 글자만 굵게 한다. */
export const LUCK_NAMES: readonly string[] = LUCKS.map(l => l.name);
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** 긴 이름부터(「변화·이동운」이 「이동운」보다 먼저). 앞 글자가 한글 · 「·」이면 더 긴 이름의 꼬리라 뺀다(「변화·이동운」 안 「이동운」 · 「천을귀인운」 안 「귀인운」). */
const nameRe = (names: readonly string[]) => new RegExp(`(?<![가-힣·])(?:${[...names].sort((a, b) => b.length - a.length).map(escapeRe).join("|")})`, "g");
const LUCK_RE = nameRe(LUCK_NAMES);
export const luckNamesIn = (t: string): string[] => [...t.matchAll(LUCK_RE)].map(m => m[0]);
/** INT-2: 3장(올해 네 별)의 「처음 나오는 이름」 = 사화 이름 넷(화록 · 화권 · 화과 · 화기 — 닫힌 목록). 다른 장은 운 이름. */
export const MUTAGEN_KO: readonly string[] = MUTAGENS.map(m => MUTAGEN_NAMES[m].ko);
const MUTAGEN_RE = nameRe(MUTAGEN_KO);
/** INT-2 7A: 1장 운 한 줄 문단 앞의 운 이름(코드 값 · 굵게). 칸 글은 바꾸지 않고, 굵게 계획이 이 이름을 그 장 굵게로 센다(화면은 계획 조각을 그대로 그린다). */
const GLANCE_LUCK = /^glance\.lucks\.([^.]+)\.text$/;
const stripLead = (t: string) => t.trimStart().replace(/^(\*\*|__)/, "");
export const glanceLuckPrefix = (path: string): string | null => { const id = GLANCE_LUCK.exec(path)?.[1]; return id && id in LUCK_OF ? LUCK_OF[id as keyof typeof LUCK_OF].name : null; };

/**
 * 한 장의 글 블록(화면이 그리는 차례 — 시각 자료 · 소제목 안 글은 넣지 않는다)을 받아, 블록마다 강조 조각을 돌려준다.
 *  - 칸의 「**」 · 「__」 표기는 그대로 살린다.
 *  - 운 이름은 그 장에서 처음 나올 때 한 번만 굵게(이미 「**」 안에 있던 이름은 나온 것으로 친다). 장마다 굵게는 cap곳까지(칸의 「**」 포함).
 * 신년 화면 · 검사는 아래 annualBoldPlan을 거쳐 이 함수를 부른다.
 */
export function chapterBold(texts: readonly string[], cap: number = BOLD_CAP, names: RegExp = LUCK_RE): EmPart[][] {
  const parsed = texts.map(emphasisParts);
  let budget = cap - parsed.flat().filter(p => p.k === "bold").length;
  const seen = new Set(parsed.flat().filter(p => p.k === "bold").flatMap(p => [...p.s.matchAll(names)].map(m => m[0])));
  return parsed.map(ps => ps.flatMap((p): EmPart[] => {
    if (p.k !== "plain") return [p];
    const out: EmPart[] = [];
    let at = 0;
    for (const m of p.s.matchAll(names)) {
      if (seen.has(m[0])) continue;
      seen.add(m[0]);
      if (budget <= 0) continue;
      budget--;
      if (m.index! > at) out.push({ k: "plain", s: p.s.slice(at, m.index) });
      out.push({ k: "bold", s: m[0] });
      at = m.index! + m[0].length;
    }
    if (at < p.s.length) out.push({ k: "plain", s: p.s.slice(at) });
    return out;
  }));
}

/**
 * 신년 v2 굵게 자리(LAY-1) — 화면(AnnualV2)과 검사(interpRules 굵게 수)가 이 함수 하나를 쓴다.
 *  화면이 그리는 글 칸만(그리지 않는 칸 · 무리 차례 밖 칸 · 시각 자료(목록) 안 칸 · 고정 장(표지 · 만든 방법) 뺌)을 장마다 화면 차례(annualReadingOrder)로 모아 chapterBold.
 *  돌려주는 값: 칸 경로 → { 장 n, 조각 }. 여기 없는 칸은 칸 표기(「**」 · 「__」)만 살린다.
 */
export function annualBoldPlan(texts: readonly { readonly path: string; readonly text: string }[], order?: AnnualOrder): Map<string, { readonly ch: number; readonly parts: readonly EmPart[] }> {
  const placed = annualReadingOrder(texts, order).filter(t => t.shown && t.ch.section !== "고정" && !isAnnualInVisual(t.path));
  const out = new Map<string, { ch: number; parts: readonly EmPart[] }>();
  for (const n of [...new Set(placed.map(t => t.ch.n))]) {
    const ts = placed.filter(t => t.ch.n === n);
    // 1장 운 한 줄: 앞에 운 이름(**이름**)을 붙인 글로 센다(INT-2 7A). 3장: 사화 이름이 「처음 나오는 이름」.
    // R-2: 작가 지시 「1장 운 설명은 운 이름으로 시작」 — 칸 글이 그 이름으로 시작하면 앞 이름을 겹쳐 붙이지 않는다(시안 글은 십성 · 글자로 시작해 그대로).
    const shown = ts.map(t => { const name = glanceLuckPrefix(t.path); return name && !stripLead(t.text).startsWith(name) ? `**${name}** ${t.text}` : t.text; });
    const names = ts.some(t => t.path.startsWith("ziwei.")) ? MUTAGEN_RE : LUCK_RE;
    chapterBold(shown, BOLD_CAP, names).forEach((parts, i) => out.set(ts[i].path, { ch: n, parts }));
  }
  return out;
}
