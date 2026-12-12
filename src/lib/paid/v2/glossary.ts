/**
 * PKG-1 03 §6 · §2 — 근거 낱말 한 줄 뜻 · 오행 안내(화면에서 읽기만 — 작가 · 브리프는 쓰지 않는다).
 *  - 자료: src/data/paid/annual-glossary.json(tools/paid/build-glossary.ts가 만든다). 뜻은 새로 쓰지 않고 옮긴다:
 *    GLOSSARY-draft 13줄(글 그대로) · 십성 · 신살 · 귀인(명리 사전 easy) · 사화 · 궁(자미 사전 easy) · 운 이름(운 규칙표 LUCKS 「뜻」) · 오행 다섯(기초 지식 상징 줄).
 *  - 누르는 자리는 근거 줄 · 원국 표 · 네 별 표 · 소제목 옆 낱말 줄 · 근거 보기 접기 안만(본문 글은 누르지 않는다 — INTERP-01 §35).
 *  - 낱말 찾기(glossaryParts): 긴 낱말부터. 두 글자 이상은 앞 글자가 한글이 아닐 때만(「망신살」 안의 「신살」은 망신살 하나로),
 *    한 글자(합 · 충 · 형)는 앞뒤가 모두 한글이 아닐 때만(「· 충」 · 「형(축술미)」은 잡고 「충분」 · 「형제궁」은 안 잡음).
 */
import file from "../../../data/paid/annual-glossary.json";
import type { Element } from "./tokens";

export type GlossaryEntry = {
  /** 말풍선 id(화면 popover · 파일 차례대로 g0 …). */
  readonly id: string;
  /** 말풍선 머리(원래 이름 — 「식신(食神)」 · 「재능·표현운 · 식신」). */
  readonly head: string;
  /** 근거 줄에서 찾는 낱말(한글 이름). */
  readonly terms: readonly string[];
  /** 한 줄 뜻(출처 글 그대로). */
  readonly text: string;
  /** 출처(GLOSSARY-draft.md#말 · 재료 id#칸 · fortune.ts LUCKS#id). */
  readonly src: string;
};
export type ElementRow = {
  readonly el: Element; readonly easy: string; readonly ko: string; readonly hanja: string;
  /** 한 줄 뜻(기초 지식 상징 줄 — 「…의 비유를 사용한다」를 뗀 낱말 줄). */
  readonly text: string; readonly src: string;
};
export type GlossaryFile = { readonly version: string; readonly note: string; readonly entries: readonly GlossaryEntry[]; readonly elements: readonly ElementRow[] };

export const GLOSSARY: GlossaryFile = file as GlossaryFile;
/** 오행 카드 popover id(2장 오행 안내 · 칠한 낱말 · 「오행」 낱말이 모두 이 카드를 연다). */
export const ELEMENT_CARD_ID = "el-card";
/** 낳는 차례(03 §2 — 그대로). */
export const ELEMENT_CYCLE: readonly Element[] = ["wood", "fire", "earth", "metal", "water", "wood"];
/** 「오행」 낱말은 한 줄 뜻 대신 오행 카드를 연다. */
export const ELEMENT_TERM = "오행";

const HANGUL = /[가-힣]/;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export type GlossPart = { readonly s: string; readonly id: string | null; readonly term?: string };

/** 근거 줄 한 줄 → 조각(낱말이면 말풍선 id). 같은 줄을 다시 붙이면 원문과 같다. */
export function glossaryScanner(g: GlossaryFile = GLOSSARY): (text: string) => GlossPart[] {
  const byTerm = new Map<string, string>();
  for (const e of g.entries) for (const t of e.terms) byTerm.set(t, t === ELEMENT_TERM ? ELEMENT_CARD_ID : e.id);
  const terms = [...byTerm.keys()].sort((a, b) => b.length - a.length);
  const re = new RegExp(terms.map(esc).join("|"), "g");
  return (text: string) => {
    const out: GlossPart[] = [];
    let at = 0;
    re.lastIndex = 0;
    for (let m = re.exec(text); m; m = re.exec(text)) {
      const t = m[0], i = m.index, prev = text[i - 1] ?? "", next = text[i + t.length] ?? "";
      const ok = !HANGUL.test(prev) && (t.length > 1 || !HANGUL.test(next));
      if (!ok) { re.lastIndex = i + 1; continue; }
      if (i > at) out.push({ s: text.slice(at, i), id: null });
      out.push({ s: t, id: byTerm.get(t)!, term: t });
      at = i + t.length;
    }
    if (at < text.length) out.push({ s: text.slice(at), id: null });
    return out;
  };
}
export const glossaryParts = glossaryScanner();
export const glossaryEntry = (id: string): GlossaryEntry | undefined => GLOSSARY.entries.find(e => e.id === id);
