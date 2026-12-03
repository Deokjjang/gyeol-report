/**
 * 판정 핵심어(S4-r3 답 G1, 2026-11-30): 판정이 원고 어느 장에 나왔는지를 id 표시만이 아니라 극 이름(풀어 쓴 말)으로도 센다.
 * 축마다 양쪽 극의 핵심어 — 작고 보수적인 사전(검사 「후보」만 잡는다). 극 이름은 대응표 · 온톨로지 극 말 그대로에서 풀어 썼다.
 */
import type { Judgement } from "./judge";

type Poles = { readonly "+": RegExp; readonly "-": RegExp };
export const JUDGE_WORDS: Readonly<Record<string, Poles>> = {
  soc: { "+": /사람 속에서|사람(들)?(을|과) 만나(면|야|고) (힘|기운|충전)|사람이 (곧 )?(충전|배터리)|모일수록 힘/, "-": /혼자(서)? (충전|쉬)|혼자 있는 시간|혼자만의 시간/ },
  imag: { "+": /상상(과|력|을|이|으로)/, "-": /현실(과 감각|적인 쪽|감각)/ },
  emp: { "+": /마음(을)? 먼저|마음부터|감정(을)? 먼저/, "-": /해결(책)?(부터| 먼저)|사실(부터| 먼저)/ },
  // G5(S5-C 답): 계획 축 말 — 넓은 말(정리 · 정돈 · 미리 · 순서대로 ↔ 흐름)은 r1~c1에서 오탐 24라 「맡아 끝내는 정리」처럼 좁혀 넣었다(S5-C2 보고).
  plan: { "+": /계획대로|미리 (짜|정해 두|세워 두)|정리 (일|업무)[^.]{0,24}(끝내|끝까지|가져가|맡)|정리(를|해|해서|해 두|해 놓|하는 일)[^.]{0,16}(끝내|끝까지|맡|도맡)|정돈(된|해 두|해 놓|하는 편|이 몸에)|순서대로 (처리|끝내|정리|챙기|해 나가)|미리 챙겨 두는 (편|쪽)/, "-": /흐름(을)? 따라|즉흥|그때그때|흐름(을|에) (타|맡기)/ },
  // F2(S5-B 답): 「감정을 숨기지 못」은 드러나는 쪽(+) — 「감정을 숨기」(−)가 이것까지 잡지 않게.
  emo: { "+": /(바로|겉으로) 드러(?!난 (글자|여덟))|표정에 (다|바로)|감정이 (바로|곧장|그대로)|(감정|마음)을 (잘 )?숨기지 못/, "-": /차분히 (다루|삭이)|속에 담아|감정을 (잘 )?(숨기(?!지 (못|않))|누르)/ },
  drive: { "+": /끝까지 밀어붙|밀어붙이|끝을 보/, "-": /여유를 즐기|느긋하/ },
  inq: { "+": /원리(를|까지)|파고(들|드)|이유를 (끝까지 )?(묻|캐)/, "-": /(일단|바로) 해 보|그대로 받아들/ },
  trust: { "+": /일단 믿/, "-": /확인하고 (나서 )?믿|먼저 확인|따져 (보고|본 뒤) 믿/ },
  "dim:directness": { "+": /바로 말하|돌직구|직설/, "-": /돌려 말하|에둘러/ },
  "dim:decisionSpeed": { "+": /빨리 정하|결정이 빠르|바로 결정/, "-": /오래 재(어|고|며)/ },
  "dim:riskTaking": { "+": /일단 (해 보|부딪)/, "-": /안전한 길/ },
  "dim:controlNeed": { "+": /(내|자기)가 이끄|주도권|앞에서 이끄/, "-": /흐름에 맡기/ },
  "dim:ruleAdherence": { "+": /정해진 대로|규칙(을|대로)|원칙대로/, "-": /(내|자기|자신의) 방식대로/ },
  "dim:perfectionism": { "+": /빈틈(을|이)? (못|없)|완벽(하게|주의|히)/, "-": /대충 넘기/ },
  "dim:possessiveness": { "+": /(내|자기|자신의) 것(으로|을|이)/, "-": /느슨하게 나누/ },
  // P2-D 답 R1: 독립성은 측정 면 거리 축(dist)으로 옮겼다.
  dist: { "+": /혼자(서)? 해결/, "-": /(함께|같이) 해결|가까이 기대/ },
  "dim:noveltySeeking": { "+": /새것|새로운 (것|일|걸)|새로움/, "-": /익숙한 (것|걸|곳)/ },
  "dim:competitiveness": { "+": /승부|이겨야|이기(고|려|는) (싶|위해)|지기 싫|지는 (게|걸|것)|경쟁/, "-": /비교(하지 않| 안 )/ },
  "dim:verbalOutput": { "+": /말이 (많|넘치)|말수가 (많|늘)/, "-": /말이 적|말수가 적|말을 아끼/ },
  "dim:detailFocus": { "+": /세부(를|부터|가)|디테일/, "-": /큰 그림/ },
  "dim:mobility": { "+": /자주 옮기|옮겨 다니/, "-": /한곳에 머물/ },
  "dim:attentionSeeking": { "+": /눈에 띄|주목(을|받)|주인공/, "-": /뒤가 편|뒤에서 (받치|있)/ },
  "dim:caretaking": { "+": /먼저 챙기|챙겨 주/, "-": /각자 알아서/ },
  "dim:spendingControl": { "+": /아끼고 따지|아껴 쓰/, "-": /쓰면서 즐기/ },
  "dim:statusDrive": { "+": /인정(을|받)|지위/, "-": /내 만족|스스로 만족/ },
  "dim:reactivity": { "+": /바로 반응/, "-": /한 박자 (늦|쉬)/ },
  "dim:introspection": { "+": /속을 들여다|자기 성찰|스스로를 돌아/, "-": /바깥(에|으로) (집중|눈)/ },
  "dim:dutifulness": { "+": /맡으면 끝까지|맡은 (일|건|것)(은|을)? 끝까지|책임감/, "-": /가볍게 두/ },
  "dim:conflictApproach": { "+": /맞서(서|고)|정면으로/, "-": /피하고 거리/ },
  "dim:learningDrive": { "+": /배우는 (게|걸|것)|배움/, "-": /아는 (걸로|것으로) 충분/ },
  "dim:intimacyPace": { "+": /빨리 가까워/, "-": /천천히 가까워/ },
  "dim:boundarySetting": { "+": /선(이|을) (분명|긋)|선 긋/, "-": /선이 흐리/ },
};

/** 판정이 실제로 말하는 극(일치 · 단독 = 그 쪽, 갈림 · 나와 남 차이 = 양쪽). */
export function judgementPoles(j: Judgement): ("+" | "-")[] {
  const ps = new Set(j.lenses.map(l => l.pole).filter((p): p is "+" | "-" => p === "+" || p === "-"));
  return j.kind === "agree" || j.kind === "solo" ? [...ps].slice(0, 1) : [...ps];
}
/**
 * 판정의 카드(G1): 극 렌즈가 받친 카드 중 책에 나오는 판정(shown) 가운데 이 판정 하나만 받치는 카드(예: P4 승부욕의 관대).
 * 여러 판정을 함께 받치는 카드(MBTI 유형 카드 · 자미 명궁 별 등)는 그 카드가 나왔다고 한 판정이 되풀이된 것이 아니어서 뺀다 — 그 판정은 극 핵심어로만 센다.
 */
export function judgementCardIds(j: Judgement, shown: readonly Judgement[]): string[] {
  const own = (x: Judgement) => new Set(x.lenses.filter(l => l.lens !== "mbti").flatMap(l => l.cards));
  const mine = own(j), others = shown.filter(x => x.id !== j.id).map(own);
  return [...mine].filter(id => !others.some(s => s.has(id)));
}
/** 핵심어 찾기: 극 이름 핵심어 · 그 판정 카드 이름(괄호 앞, 측정 카드는 이름에 %가 있어 뺀다). */
export function judgementMatcher(j: Judgement, shown: readonly Judgement[], cardName: (id: string) => { name: string; lens: string } | undefined): (text: string) => string | null {
  const words = JUDGE_WORDS[j.axis];
  const res = words ? judgementPoles(j).map(p => words[p]) : [];
  const names = judgementCardIds(j, shown).map(cardName).filter((c): c is { name: string; lens: string } => Boolean(c) && !c!.lens.startsWith("measure")).map(c => c.name.split("(")[0].trim()).filter(n => n.length >= 2);
  return text => { for (const re of res) { const m = text.match(re); if (m) return m[0]; } for (const n of names) if (text.includes(n)) return n; return null; };
}
