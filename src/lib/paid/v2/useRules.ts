/**
 * 10장 「올해를 쓰는 법」 글 규칙(INT-5.1 — INTERP-01 §27 판독 6 · 5 · 7). 순수 함수 — 브리프(annualBrief: 칸마다 첫머리 틀 · 성향 말 꼴을 정함) ·
 *  검사(howCheck: 쓴 글을 틀로 갈라 센다) · 조합 감사(int5-audit)가 같은 표를 쓴다.
 *  ① 첫머리 틀: 영역 여섯 칸이 같은 첫머리(「○은 올해 ○한 영역이라,」)로 시작하지 않게 틀 넷을 돌려 쓴다 — 같은 틀은 한 장에 두 번까지. 책 열쇠 씨앗으로 돌린다(고객마다 다른 차례).
 *  ② 성향 말 꼴: 「○○ 쪽이라면」은 한 장에 한 번까지 — 결합 쌍 칸마다 꼴 넷을 돌려 쓴다(꼴마다 두 번까지).
 *  ③ 근거 없는 생활 · 건강 처방(먹는 시각 · 잠 · 운동 시간 · 횟수): 운 쓰는 법 재료라도 10장 영역 칸에는 쓰지 않는다(브리프가 고르지 않고 · 검사가 글에서 잡는다).
 *  ④ 어색한 이음 틀(「…하는 것의 첫 칸으로」): 검사가 잡는다.
 */
import { hash32 } from "../../mirror/hash";
import { isDirective } from "./principle";
import type { AreaId } from "./fortune";

export type UseOpening = "area" | "luck" | "month" | "act";
export const USE_OPENINGS: readonly UseOpening[] = ["area", "luck", "month", "act"];
/** 브리프에 적는 첫머리 틀(작가 지시 — 예는 꼴만, 낱말은 그 칸 값). */
export const USE_OPENING_KO: Readonly<Record<UseOpening, string>> = {
  area: "영역 먼저 — 「○은 올해 ○한 영역이라,」",
  luck: "운 먼저 — 「올해 ○○운이 ○에 닿으니,」(조용한 영역은 「올해 바탕 ○○운이 …」)",
  month: "달 먼저 — 「○월(그 영역 좋은 달)에 …」로 열기",
  act: "할 일 먼저 — 첫 문장은 쓰는 법(할 일)을 제 말로 풀어(재료 문장을 그대로 옮기지 않음 — 같은 재료를 받은 다른 고객과 첫 문장이 같아지지 않게), 운 이름은 둘째 문장에서 까닭으로",
};
/** 같은 첫머리 틀 상한(한 장 — 셋 이상이면 검사 문제). */
export const USE_OPENING_MAX = 2;

export type UseTendency = "if" | "pyeon" | "mankeum" | "lean";
export const USE_TENDENCIES: readonly UseTendency[] = ["if", "pyeon", "mankeum", "lean"];
export const USE_TENDENCY_KO: Readonly<Record<UseTendency, string>> = {
  if: "「○○ 쪽이라면,」",
  pyeon: "「○○ 편이라,」",
  mankeum: "「○○ 편인 만큼,」",
  lean: "「○○ 쪽으로 기우는 만큼,」",
};
/** 꼴마다 상한(「쪽이라면」만 한 번 — 나머지는 두 번). */
export const USE_TENDENCY_MAX: Readonly<Record<UseTendency, number>> = { if: 1, pyeon: 2, mankeum: 2, lean: 2 };
/** 「쪽이라면」 상한(10장 한 장 — 둘 이상이면 검사 문제). */
export const IF_FORM = /쪽이라면/g;
export const IF_FORM_MAX = 1;

export type UsePlanSlot = { readonly area: AreaId; readonly hasMonths: boolean; readonly paired: boolean };
export type UseForm = { readonly opening: UseOpening; readonly tendency: UseTendency | null };
/**
 * 칸마다 첫머리 틀 · 성향 말 꼴(책 열쇠 씨앗 — 같은 책이면 같은 값). 영역 차례는 씨앗으로 섞고, 그 차례대로 덜 쓴 틀(같으면 씨앗)을 준다.
 *  「달 먼저」는 그 영역에 좋은 달이 있을 때만. 틀 셋(영역 · 운 · 할 일)이 늘 열려 있어 여섯 칸 모두 두 번 상한 안에 든다.
 */
export function areaFormsOf(key: string, slots: readonly UsePlanSlot[]): Readonly<Partial<Record<AreaId, UseForm>>> {
  const order = [...slots].sort((a, b) => hash32(`${key}#use-order#${a.area}`) - hash32(`${key}#use-order#${b.area}`));
  const oUse = new Map<UseOpening, number>(), tUse = new Map<UseTendency, number>(), out: Partial<Record<AreaId, UseForm>> = {};
  for (const s of order) {
    const oc = USE_OPENINGS.filter(o => (o !== "month" || s.hasMonths) && (oUse.get(o) ?? 0) < USE_OPENING_MAX)
      .sort((a, b) => (oUse.get(a) ?? 0) - (oUse.get(b) ?? 0) || hash32(`${key}#open#${s.area}#${a}`) - hash32(`${key}#open#${s.area}#${b}`));
    const opening = oc[0] ?? "area";
    oUse.set(opening, (oUse.get(opening) ?? 0) + 1);
    let tendency: UseTendency | null = null;
    if (s.paired) {
      const tc = USE_TENDENCIES.filter(t => (tUse.get(t) ?? 0) < USE_TENDENCY_MAX[t])
        .sort((a, b) => (tUse.get(a) ?? 0) - (tUse.get(b) ?? 0) || hash32(`${key}#tend#${s.area}#${a}`) - hash32(`${key}#tend#${s.area}#${b}`));
      tendency = tc[0] ?? "pyeon";
      tUse.set(tendency, (tUse.get(tendency) ?? 0) + 1);
    }
    out[s.area] = { opening, tendency };
  }
  return out;
}

/** 첫 문장 → 첫머리 틀(검사 · 감사). 넷에 들지 않으면 첫 마디(쉼표 앞)를 값 낱말 지우고 견준 꼴(「기타:…」). */
export function openingOf(firstSentence: string, words: readonly string[] = []): string {
  const s = firstSentence.replace(/\*\*|__/g, "").trim();
  // 영역 먼저 = 영역 이름이 주어로 첫머리(「일은 올해 …」 · 「사람 쪽은 …」 · 「사랑은 … 해라,」 — INT-5 시안 여섯 칸이 모두 이 꼴).
  if (/^(?:일|학업|일·학업|돈|사랑|인연|사랑·인연|사람|관계|사람·관계|컨디션|몸|변화)(?: 쪽| 영역)?(?:은|는|도) /.test(s)) return "area";
  if (/^(?:올해(?: 바탕(?:인)?)? )?[^,.\s]{1,12}운(?:과 [^,.\s]{1,12}운)?(?:이|은|도) /.test(s)) return "luck";
  if (/^(?:[^,.]{0,10} )?\d{1,2}월/.test(s)) return "month";
  if (isDirective(s) && !/,/.test(s.split(/(?<=[.!?])/)[0].slice(0, 8))) return "act";
  let c = (s.split(",")[0] ?? s);
  for (const w of [...words].sort((a, b) => b.length - a.length)) if (w) c = c.split(w).join("○");
  return `기타:${c.replace(/\s+/g, " ").slice(0, 24)}`;
}

/**
 * 근거 없는 생활 · 건강 처방(INT-5.1 판독 5): 먹는 것 · 잠 · 운동 · 몸 습관이나, 하루 · 일주일 몇 번 · 몇 분 · 몇 시간 같은 횟수 · 시간 처방.
 *  운 쓰는 법 재료(P1 십성 컨디션 · P4 12운성 등)에 있지만 그 운 이름과 이어지는 근거가 글에 없어 10장 영역 칸에는 쓰지 않는다.
 */
export const LIFE_BODY = /먹(?:는|기|을|지|던|고)|식사|끼니|야식|간식|과식|폭식|군것질|커피|카페인|(?<![가-힣])술(?:을|은|자리|잔)|잠(?:들|자리|을 |이 |드|자기)|수면|일찍 자|늦게 자|자기 전|기상 시간|운동|산책|스트레칭|걷기|달리기|요가|헬스|체력|바른 자세|자세를|몸을 (?:데우|움직|풀)/;
export const LIFE_COUNT = /(?:일주일|하루|한 주|한 달|매주|매일|주)에? ?(?:[한두세네]|다섯|\d+) ?(?:번|회|시간|분)|(?:[한두세네]|다섯|여섯|\d+|십|이십|삼십) ?(?:시간|분) ?(?:전|씩|동안|만|을|쯤)/;
export const isLifeRx = (text: string): boolean => LIFE_BODY.test(text) || LIFE_COUNT.test(text);
export const lifeRxHit = (text: string): string | null => text.match(LIFE_BODY)?.[0] ?? text.match(LIFE_COUNT)?.[0] ?? null;

/** 어색한 이음 틀(INT-5.1 판독 7 — 「새 모임 하나를 바꾸는 것의 첫 칸으로」): 「…는 것의 (첫 )칸」 · 「…의 첫 칸으로 삼」. */
export const AWKWARD_JOIN = /는 것의 (?:첫 )?칸|의 첫 칸으로 삼|것의 첫/;
