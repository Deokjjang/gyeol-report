import "server-only";
/**
 * 신년운 책 한 권의 글 검사 묶음(MAT-3.1 · SELECT-02 §2 「고객 글 분리」) — 서버 · 시험 전용. 시안 도구(tools/paid/v2-mat31-check.ts)와 시험(mat31.test)이 같은 함수를 쓴다.
 * 검사는 생성 글(칸 — annualTexts)에만 돈다. 고객의 한 줄은 입력(주문 값 · 시안 입력 json)에만 있고 칸에 없으므로 사실 대조 · 4층 · 금지어에 들어가지 않는다.
 *  ① 칸 검사: 길이 · 시안 설명 말 · 예언 금지(운명 카드 이름은 뺌) · 달 카드 되풀이 · 7장 칸 있음(위기 한 줄이면 null, 아니면 있어야 한다)
 *  ② 사실 대조(claimsCheck — 7장 칸 line.*은 한 줄의 영역 자리 · INT-2 규칙 6 자미: 책에 고정한 자미 값과 대조, 코드 글(fixed)도 자미 대조를 받는다 · INT-3.1 규칙 8 채움: 책에 고정한 명리 값과 대조)
 *  ③ 4층: materialsCheck layer4Hits(입력 연애 상태 전제 포함) + 소망 약속(이 파일 — 생성 글이 소망 · 고민이 이뤄진다고 약속하면 걸린다)
 *  ④ 책 안 규칙(bookRules) · INT-3 G1: 3장 사화 뜻은 장 머리에서 한 번(mutagenRepeats — 별 절이 사화 사전 문장에 기대거나 그 문장과 비슷하면)
 *  ⑤ 고객 글 분리: 생성 글에 고객의 한 줄이 들어가면 걸린다 — 빈칸 · 문장 부호를 뺀 한 줄에서 10자 이상 이어진 조각이 생성 글에 있으면. 문제 글에는 한 줄 조각을 적지 않는다(진단 · 로그에 한 줄 0).
 * 리듬(그림 · 결론 · 해설 차례)은 화면 마크업을 보는 시험(annual.test)이 본다.
 * INT-5: ⑥ 성향(howCheck — 칸 있음/없음 · 사실 대조 규칙 11 성향 · 근거 둘 · persona_mismatch · 기록 없음 빈말)은 how(발행 때 고정한 렌즈 + how.ts 계획)를 받을 때 돈다.
 *  경향 말(MBTI · 성향 단정 꼴)은 경고라 interp(그룹 「성향」)에만 낸다. 시안 도구(v2-mat31-check) · int5 시험은 늘 how를 넘긴다.
 * INT-1: 해석 원칙 검사(interpRules — 구간 · 처방 · 말투 · 강조 · 보조 · 길이)를 「오류 · 경고」 두 등급으로 interp에 따로 낸다. 관문이 아니다 —
 *  problems(① ~ ⑤, 기존 관문)에 섞지 않고 기준선 파일로만 남긴다(INT-4 · R-2 뒤 관문으로 올림). 브리프 · 코드 글을 받으면 고르기 구간 · 좋은 면/그늘 · 코드 글 말투까지 본다.
 */
import { annualTexts, checkAnnualDraftWords, checkAnnualLengths, checkMonthRepeat, type AnnualSlots } from "./annualSlots";
import { checkClaims, checkProphecyExceptTarot, checkZiweiClaims } from "./claimsCheck";
import type { AnnualZiwei } from "./ziwei";
import { annualCrossOf, crossSlotGaps } from "./cross";
import type { AnnualMyeongri } from "./myeongri";
import { checkBookRules, FIXED_TEXT } from "./bookRules";
import { layer4Hits } from "./materialsCheck";
import type { AnnualOrderInput } from "./annualInput";
import type { Fortune } from "./fortune";
import type { TarotDraw } from "./tarot";
import { crisisOf } from "./lineWords";
import { checkInterpAnnual, PRINCIPLE_SIMILAR, sentencesOf, type BriefLike, type FixedText, type InterpProblem, type InterpResult } from "./interpRules";
import { bigrams, dice } from "./textSim";
import type { AnnualOrder } from "./sections";
import { myeongriDict } from "./myeongriDict";
import { ziweiDict } from "./ziweiDict";
import { checkHow, clearBandPaths } from "./howCheck";
import type { HowPlan } from "./how";
import type { AnnualLens } from "./lens";

/** 사전 원리 문장(명리 · 자미 사전의 왜 — 니다): 해석 검사가 절마다 원리 한 줄 수를 센다(INT-3 G1). */
export function principleWhyLines(): string[] {
  const m = myeongriDict(), z = ziweiDict();
  const es = [...[...m.entries.values()].flatMap(x => [...x.values()]), ...m.rules.values(), ...z.mutagens.values(), ...z.stars.values(), ...z.palaces.values(), ...z.rules.values()];
  return [...new Set(es.flatMap(e => (e.why ? [e.why.text] : [])))];
}

type T = { readonly path: string; readonly text: string };

/**
 * 3장 사화 뜻 되풀이(INT-3 G1 · INTERP-01 §7 「사화 뜻은 장 머리에서 한 번」): 별 절(ziwei.stars.*)의 원리 한 줄이 사화 사전 문장(자미 사전 mutagen 항목의 출처 id)에 기대거나,
 *  별 절 문장이 사화 사전의 왜와 비슷하면(PRINCIPLE_SIMILAR — 원리 한 줄 수와 같은 기준) 되풀이로 본다. 장 머리(ziwei.lead)는 사화 뜻을 말하는 자리라 보지 않는다.
 */
export function mutagenRepeats(slots: AnnualSlots): { readonly path: string; readonly why: string; readonly sentence?: string }[] {
  const z = ziweiDict(), whys = [...z.mutagens.values()].flatMap(e => (e.why ? [{ src: e.why.src, g: bigrams(e.why.text) }] : []));
  const out: { path: string; why: string; sentence?: string }[] = [];
  for (const [m, st] of Object.entries(slots.ziwei?.stars ?? {})) {
    for (const id of st.why?.src ?? []) if (/(^|:)zw:mutagen:/.test(id)) out.push({ path: `ziwei.stars.${m}.why.text`, why: `사화 뜻은 3장 머리에서 한 번 — 별 절 원리 한 줄이 사화 사전 문장 ${id}에 기댐` });
    const parts: [string, string][] = [[`ziwei.stars.${m}.why.text`, st.why?.text ?? ""], [`ziwei.stars.${m}.lead`, st.lead], [`ziwei.stars.${m}.body`, st.body]];
    for (const [path, text] of parts) for (const sn of sentencesOf(text)) {
      const hit = whys.find(w => dice(w.g, bigrams(sn)) >= PRINCIPLE_SIMILAR);
      if (hit) out.push({ path, why: `사화 뜻은 3장 머리에서 한 번 — 사화 사전 문장 ${hit.src}와 비슷함`, sentence: sn });
    }
  }
  return out;
}

/**
 * 소망 약속(4층 「결과 확정」의 소망 쪽 — SELECT-02 §2 「생성 글이 소망을 이뤄진다고 약속하면 걸림」). 운세 말투(「~하기 좋은 해예요」 · 「~기 쉬워요」)는 막지 않는다.
 *  이뤄져요 · 이루게 돼요 · 뜻대로 돼요 · 소망은 현실이 돼요 · (돈을) 모으게 돼요 · 만들 수 있을 거예요 꼴. 맨 「이뤄요」는 「합을 이뤄요」(짝을 짓다)라서 소망 · 꿈 · 목표가 목적어일 때만 본다.
 */
export const WISH_PROMISE: readonly RegExp[] = [
  /(?<![가-힣])(이뤄|이루어)(져요|질 거예요|지게 돼요|낼 거예요|내게 돼요)(?![가-힣])/,
  /(소망|소원|꿈|목표|바람)(을|를)\s?(이뤄요|이루어요)(?![가-힣])/,
  /(?<![가-힣])(이루게 (돼요|될 거예요)|이룰 거예요)(?![가-힣])/,
  /(뜻대로|원하는 대로|바라는 대로|마음먹은 대로|생각한 대로)\s?(돼요|될 거예요|풀려요|풀릴 거예요)(?![가-힣])/,
  /(소망|소원|꿈)(은|이|도)\s[^.!?]{0,16}(돼요|될 거예요)(?![가-힣])/,
  /(?<![가-힣])(모으|벌|만들|얻|갖|가지|붙|따)게 (돼요|될 거예요)(?![가-힣])/,
  /(?<![가-힣])(모을|벌|만들|얻을|가질|이룰|해낼) 수 있을 거예요(?![가-힣])/,
];
export function wishPromiseHits(text: string): string[] {
  return WISH_PROMISE.flatMap(re => { const m = text.replace(/\*\*|__/g, "").match(re); return m ? [`소망 약속 「${m[0]}」`] : []; });
}

/** 한 줄 조각 길이(빈칸 · 문장 부호를 뺀 글자 수). 한 줄이 이보다 짧으면 한 줄 전체로 본다. */
export const LINE_ECHO_MIN = 10;
const squash = (t: string): string => t.replace(/\*\*|__/g, "").replace(/[\s.,!?·~「」『』"'()[\]…:;\-]/g, "");
/** 생성 글에 고객의 한 줄(또는 LINE_ECHO_MIN자 이상 이어진 조각)이 들어간 칸 경로. 한 줄 조각은 돌려주지 않는다. */
export function lineEchoPaths(texts: readonly T[], line: string): string[] {
  const L = squash(line);
  if (!L) return [];
  const n = Math.min(LINE_ECHO_MIN, L.length), pieces = new Set<string>();
  for (let i = 0; i + n <= L.length; i++) pieces.add(L.slice(i, i + n));
  return texts.filter(t => { const s = squash(t.text); return [...pieces].some(p => s.includes(p)); }).map(t => t.path);
}

/** R-2: 칸 문장 수 문제(checkAnnualLengths 「N문장(lo~hi문장)」)는 경고(해석 검사 「길이」 · 이 규칙 이름). 빈 칸은 그대로 칸 검사 오류. */
export const SENTENCE_COUNT_WHY = /^\d+문장\(/;
export const LENGTH_WARN_RULE = "칸 문장 수(R-2 경고)";
export type AnnualCheckGroup = "칸 검사" | "사실 대조" | "4층" | "책 안 규칙" | "고객 글 분리" | "성향";
export type AnnualCheckProblem = { readonly group: AnnualCheckGroup; readonly path: string; readonly why: string; readonly sentence?: string };
export type AnnualCheckInput = {
  readonly slots: AnnualSlots; readonly fortune: Fortune; readonly tarot: TarotDraw; readonly callName: string; readonly input: AnnualOrderInput;
  /** INT-2: 발행 때 고정한 자미 값(3장 · 사실 대조 규칙 6). */
  readonly ziwei: AnnualZiwei;
  /** INT-3.1: 발행 때 고정한 명리 값(2장 · 사실 대조 규칙 8 채움). */
  readonly myeongri: AnnualMyeongri;
  /** INT-1(선택): 그 책의 브리프(고르기 구간 · 좋은 면/그늘) · 코드 글(interpRules annualFixedTexts — 니다체). */
  readonly brief?: BriefLike; readonly fixed?: readonly FixedText[];
  /** LAY-1(선택): 화면이 그리는 차례(sections annualOrderOf(view)) · 화면이 센 장마다 시각 자료 수. */
  readonly order?: AnnualOrder; readonly visuals?: Readonly<Record<number, number>>;
  /** ORD-1(선택): 임의 기준(정오) 책(AnnualView.assumed) — 사실 대조 규칙 10(시주 · 확정 말). */
  readonly assumed?: boolean;
  /** INT-5(선택): 발행 때 고정한 렌즈 + 「어떻게」 계획(how.ts — 화면 AnnualView.how와 같은 값). */
  readonly how?: { readonly plan: HowPlan; readonly lens: AnnualLens };
};

/** 책 한 권 — 문제 목록 · 생성 글 · 글자 수(고정 글과 ** 표시는 뺀다). */
export function checkAnnualBook(x: AnnualCheckInput): { readonly problems: readonly AnnualCheckProblem[]; readonly texts: readonly T[]; readonly chars: number; readonly interp: InterpResult } {
  const texts = annualTexts(x.slots), line = x.input.line, out: AnnualCheckProblem[] = [];
  const add = (group: AnnualCheckGroup, path: string, why: string, sentence?: string) => out.push({ group, path, why, ...(sentence ? { sentence } : {}) });
  // R-2(INTERP-01 §3 · §13-7): 칸 문장 수는 경고로 내린다(빈 칸 · 분기 수만 칸 검사 오류) — 해석 검사 경고 「길이 · 칸 문장 수」.
  const lengths = checkAnnualLengths(x.slots), countOnly = (p: { readonly why: string }) => SENTENCE_COUNT_WHY.test(p.why);
  for (const p of [...lengths.filter(p => !countOnly(p)), ...checkAnnualDraftWords(x.slots), ...checkProphecyExceptTarot(texts, x.callName), ...checkMonthRepeat(x.slots.months.cards)]) add("칸 검사", p.field, p.why);
  const crisis = crisisOf(line);
  if (crisis && x.slots.line) add("칸 검사", "line", "위기 한 줄인데 7장 칸에 운세 답이 있다(고정 안내 글만)");
  if (!crisis && !x.slots.line) add("칸 검사", "line", "7장 칸이 비어 있다");
  // INT-4 결합 칸: 빈 칸이 정상인 칸 — 판정(cross.ts)에 결합이 있는데 칸이 비었을 때만 오류.
  for (const p of crossSlotGaps(x.slots, annualCrossOf(x.fortune, x.ziwei))) add("칸 검사", p.path, p.why);
  for (const p of checkClaims(texts, { fortune: x.fortune, tarot: x.tarot, lineArea: line.area, ziwei: x.ziwei, myeongri: x.myeongri, assumed: x.assumed === true, bandPaths: x.how ? clearBandPaths(x.how.plan) : undefined })) add("사실 대조", p.path, `${p.rule} · ${p.why}`, p.sentence);
  for (const p of checkZiweiClaims(x.fixed ?? [], x.ziwei)) add("사실 대조", p.path, `${p.rule} · ${p.why}`, p.sentence);
  for (const t of texts.filter(t => !FIXED_TEXT.test(t.path))) {
    for (const h of layer4Hits(t.text, { relationship: x.input.situation.love })) add("4층", t.path, `${h.rule} · ${h.why}`);
    for (const w of wishPromiseHits(t.text)) add("4층", t.path, `4층 소망 약속 · ${w}`);
  }
  for (const p of checkBookRules(texts)) add("책 안 규칙", p.path, `${p.rule} · ${p.why}`, p.sentence);
  for (const p of mutagenRepeats(x.slots)) add("책 안 규칙", p.path, p.why, p.sentence);
  const echo = lineEchoPaths(texts, line.text);
  for (const path of echo) add("고객 글 분리", path, `고객의 한 줄(${LINE_ECHO_MIN}자 이상 이어진 조각)이 생성 글에 들어갔다`);
  const hc = x.how ? checkHow({ slots: x.slots, texts, plan: x.how.plan, lens: x.how.lens, callName: x.callName, hasChart: x.ziwei.hasChart, crisis }) : null;
  for (const p of hc?.problems ?? []) add(p.rule === "칸" ? "칸 검사" : p.rule === "11 성향" ? "사실 대조" : "성향", p.path, `${p.rule} · ${p.why}`, p.sentence);
  const chars = [...texts.filter(t => !FIXED_TEXT.test(t.path)).map(t => t.text.replace(/\*\*|__/g, "")).join("")].length;
  const interp0 = checkInterpAnnual({ texts, callName: x.callName, isFixedSlot: p => FIXED_TEXT.test(p), fixed: x.fixed, brief: x.brief, fortune: x.fortune, order: x.order, visuals: x.visuals, principleLines: principleWhyLines() });
  // 한 줄이 들어간 칸의 문제는 문장을 떼고 낸다(문제 목록 · 보고 · 로그에 한 줄 0) — 해석 검사도 같다.
  const howWarn = (hc?.warnings ?? []).map(w => ({ grade: "경고" as const, group: "성향" as const, rule: w.rule, ch: w.ch, path: w.path, why: w.why, sentence: w.sentence }));
  const lenWarn: InterpProblem[] = lengths.filter(countOnly).map(p => ({ grade: "경고" as const, group: "길이" as const, rule: LENGTH_WARN_RULE, ch: 0, path: `${p.card}.${p.field}`, why: p.why }));
  const interp: InterpResult = { ...interp0, problems: [...interp0.problems, ...howWarn, ...lenWarn].map(p => (p.sentence && echo.includes(p.path) ? { grade: p.grade, group: p.group, rule: p.rule, ch: p.ch, path: p.path, why: p.why } : p)) };
  return { problems: out.map(p => (p.sentence && echo.includes(p.path) ? { group: p.group, path: p.path, why: p.why } : p)), texts, chars, interp };
}
