/**
 * 원리 사전 꼴(INT-2 · INTERP-01 판 2.2 §5.2) — 체계(자미 · 명리)가 같이 쓰는 값 꼴 · 순수 함수. 자미 사전(ziweiDict.ts)이 첫 판이고, INT-3 명리 원리 사전이 같은 꼴을 따른다.
 *  꼴: 용어 → 쉬운 뜻 → 왜(원리 한 줄 · 니다체) → 당신에게는(밑줄 자리 — 그 사람의 값을 넣는 틀) → 그래서 보이는 모습(해요체).
 *  처방은 넣지 않는다: 강점은 「모습」, 넘침 · 그늘 문장은 「그늘」(모습 쪽). 시키는 문장(interpRules 처방 패턴에 걸리는 문장)은 「마무리 재료」로 따로 둔다 —
 *  마무리 구간(10 · 11 · 12장) 재료라 풀이 칸 브리프는 고르지 않는다(이번 INT-2에서는 아무 데서도 고르지 않음).
 *  문장마다 출처(src)를 단다: 재료 id#필드.자리(예: zw:mutagen:rok#strengths.0.1) 또는 보충 파일 id(int2:…). 원문을 고쳐 쓴 문장은 from에 원문 자리를 남긴다.
 */
import { prescriptionHits, toneOf, type Tone } from "./interpRules";

export type PrincipleSystem = "ziwei" | "saju";
export type PrincipleStep = "term" | "easy" | "why" | "forYou" | "looks";
export const PRINCIPLE_STEPS: readonly PrincipleStep[] = ["term", "easy", "why", "forYou", "looks"];
export const PRINCIPLE_STEP_KO: Readonly<Record<PrincipleStep | "shade" | "closing", string>> = {
  term: "용어", easy: "쉬운 뜻", why: "왜(원리 한 줄 · 니다체)", forYou: "당신에게는(밑줄 틀)", looks: "그래서 보이는 모습(해요체)", shade: "그늘", closing: "마무리 재료(시키는 문장)",
};

/** 문장 하나 + 출처. from = 고쳐 쓴 문장이면 원문 자리(재료 id#필드.자리). */
export type PrincipleLine = { readonly text: string; readonly src: string; readonly from?: string };
/** 「당신에게는」 틀 — {별} · {궁} · {사화} 같은 자리를 그 사람의 값으로 채워 밑줄 구절을 만든다. */
export type PrincipleFrame = { readonly text: string; readonly src: string };
export type PrincipleEntry = {
  /** 재료 id(knowledge-v5 id 그대로 — zw:mutagen:rok · zw:star:taeeum · zw:palace:gwanrok — 또는 보충 규칙 int2:zw:rule:…). */
  readonly id: string;
  readonly system: PrincipleSystem;
  /** 무리(mutagen · star · palace · rule). */
  readonly kind: string;
  /** 엔진 열쇠(rok · taeeum · gwanrok …). */
  readonly key: string;
  readonly term: PrincipleLine | null;
  readonly easy: PrincipleLine | null;
  readonly why: PrincipleLine | null;
  readonly forYou: PrincipleFrame | null;
  /** 그 항목만의 「당신에게는」 문장(해요체 · 값 자리 없음) — 원문이 「당신에게는」으로 시작하는 문장을 해요체로 옮긴 것(from = 원문 자리). 틀(forYou)과 따로 브리프 「지금 맥락」에 낸다. INT-3.1. */
  readonly forYouLines?: readonly PrincipleLine[];
  readonly looks: readonly PrincipleLine[];
  readonly shade: readonly PrincipleLine[];
  /** 마무리 재료(시키는 문장) — 풀이 칸에서 고르지 않는다. */
  readonly closing: readonly PrincipleLine[];
  /** 꼴에 못 넣은 원문 문장(말투가 칸과 다름 · 태어난 해 꼴 …) — 빈칸 감사에 까닭과 함께 보인다. */
  readonly left: readonly (PrincipleLine & { readonly why: string })[];
};

/** 문장 나누기(마침표 · 물음표 · 느낌표 뒤 빈칸). 따옴표 안 마침표는 드물어 그대로 둔다. */
export const sentencesOf = (t: string): string[] => t.split(/(?<=[.?!])\s+/).map(x => x.trim()).filter(Boolean);
/**
 * 사전 쪽 시키는 꼴(INT-2 감사 — INT-1 처방 패턴 17개가 놓치는 「조건 → 좋은 결과」 권유). 책 검사(interpRules)는 그대로 두고 사전 분류에만 더한다.
 * 모습(강점)을 덜 고르는 쪽으로 기운다 — 「짚어 주면 숨이 가라앉아요」처럼 모습에 가까운 문장도 마무리 재료로 간다(처방이 풀이에 섞이는 것보다 낫다).
 */
export const DICT_ADVICE: readonly { readonly id: string; readonly re: RegExp }[] = [
  /** 「가 보면 · 보여 주면 · 적어 두면」(보조 동사) — 「방식을 보면」(본동사 · 목적어 뒤)은 아님. */
  { id: "해 보면 · 해 주면 → 결과", re: /(?<![을를]) (?:보면|주면|두면)[\s,]/ },
  /** 그늘 원문의 둘째 문장(「그럴 때는 … 해 보면, …」)은 처방 자리 — 여는 말로 잡는다. */
  { id: "그럴 때는 → 해 볼 것", re: /^(?:그럴|이럴) 때(?:는|엔) / },
  { id: "~는 것이 순서 · 법", re: /것이 (?:[^.]*\s)?(?:순서|법)(?:이에요|예요|입니다)/ },
  { id: "~편이 (결국) 더", re: /편이 (?:\S+ )?더\s/ },
  /** 「골라야 실력이 따라와요 · 봐야 정확해요」(해요 결과) — 「확인해야 마음이 놓여서 …습니다」 · 「~야 ~는지」 · 「나중에야」 · 「해야 하는」은 모습 설명이라 아님.
   *  INT-4(INTERP-01 §22 ②): 때를 뜻하는 꼴(「하고 나서야 · 앉고서야 · 그제야 · 이제야」 — 「그 뒤에야 그렇게 된다」는 모습)도 아님. 「앞에 나서야 풀려요」(나서다 = 본동사)는 그대로 잡는다. */
  { id: "~야 → 결과(꼭 해야 함)", re: /(?<!에|그제|이제|고서|고 나서|고나서)야 (?!하는 |할 |하지)(?![^.]*(?:는지|인지))[^.]*요\.?$/ },
  { id: "~이 있어야 → 결과", re: /있어야 (?![^.]*(?:는지|인지))/ },
];
export const adviceHits = (sentence: string): string[] => DICT_ADVICE.filter(a => a.re.test(sentence)).map(a => a.id);
/** 처방 패턴(오류 · 경고 모두) 또는 사전 권유 꼴에 걸리는가 — 걸리면 마무리 재료. */
export const isDirective = (sentence: string): boolean => prescriptionHits(sentence).length > 0 || adviceHits(sentence).length > 0;
export const toneOfLine = (l: PrincipleLine): Tone => toneOf(l.text);

const FRAME_SLOT = /\{([^{}]+)\}/g;
export const frameSlots = (f: PrincipleFrame): string[] => [...f.text.matchAll(FRAME_SLOT)].map(m => m[1]);
/** 틀 채우기 — 자리 값이 하나라도 없으면 오류(빈 자리를 지어내지 않는다). */
export function fillFrame(f: PrincipleFrame, values: Readonly<Record<string, string>>): string {
  return f.text.replace(FRAME_SLOT, (_, k: string) => {
    const v = values[k];
    if (!v) throw new Error(`틀 자리 값 없음: {${k}} (${f.src})`);
    return v;
  });
}

export type PrincipleGap = { readonly id: string; readonly step: PrincipleStep; readonly why: string };
/** 꼴 다섯 칸 중 빈칸 · 꼴이 어긋난 칸. 그늘 · 마무리 재료는 빈칸 감사에 세지 않는다(없어도 되는 칸). */
export function principleGaps(e: PrincipleEntry): PrincipleGap[] {
  const out: PrincipleGap[] = [];
  const gap = (step: PrincipleStep, why: string) => out.push({ id: e.id, step, why });
  if (!e.term?.text.trim()) gap("term", "없음");
  if (!e.easy?.text.trim()) gap("easy", "없음");
  if (!e.why) gap("why", "없음");
  else if (toneOf(e.why.text) !== "니다") gap("why", `말투 ${toneOf(e.why.text)}(니다체여야)`);
  else if (isDirective(e.why.text)) gap("why", "시키는 문장");
  if (!e.forYou) gap("forYou", "없음");
  else if (!/^당신에게는/.test(e.forYou.text) || !frameSlots(e.forYou).length) gap("forYou", "「당신에게는」으로 시작하고 값 자리가 있어야");
  const looks = e.looks.filter(l => toneOf(l.text) === "해요" && !isDirective(l.text));
  if (!looks.length) gap("looks", e.looks.length ? "해요체 · 처방 없는 문장 0" : "없음");
  return out;
}
/** 사전 전체 꼴 검사(시험 · 감사): 모습 · 그늘에 시키는 문장 0, 모습은 해요체, 왜는 니다체. 걸린 것만 돌려준다. */
export function principleFormProblems(entries: readonly PrincipleEntry[]): string[] {
  const out: string[] = [];
  for (const e of entries) {
    for (const l of [...e.looks, ...e.shade]) if (isDirective(l.text)) out.push(`${e.id} 모습 · 그늘에 시키는 문장: ${l.src}`);
    for (const l of e.looks) if (toneOf(l.text) !== "해요") out.push(`${e.id} 모습이 해요체 아님: ${l.src}`);
    if (e.why && toneOf(e.why.text) !== "니다") out.push(`${e.id} 왜가 니다체 아님: ${e.why.src}`);
    for (const l of e.closing) if (!isDirective(l.text)) out.push(`${e.id} 마무리 재료인데 시키는 문장 아님: ${l.src}`);
    for (const l of e.forYouLines ?? []) {
      if (!/^당신에게는/.test(l.text)) out.push(`${e.id} 당신에게는 문장이 「당신에게는」으로 시작하지 않음: ${l.src}`);
      if (toneOf(l.text) !== "해요") out.push(`${e.id} 당신에게는 문장이 해요체 아님: ${l.src}`);
      if (isDirective(l.text)) out.push(`${e.id} 당신에게는 문장에 시키는 꼴: ${l.src}`);
    }
  }
  return out;
}
