/**
 * R-2.1 — 신년운 2027 칸 작가(paid-writer-v18, INTERP-01 §32 ~ §35). 브리프(annualBrief)를 읽고 칸 계약(annualSlots)을 채운다.
 *  v17 → v18(원인 제거 · 빼고 정리 — 칸 목록 · 브리프 · 작가 지시가 같은 것을 따로 지시하던 것을 한 곳으로):
 *  - 칸 목록(annualFieldsOf)은 그 칸이 답할 질문만 — 문장을 어떻게 시작하라는 지시 없음(1장 운 설명의 「운 이름으로 시작」 §16 결정만 그대로).
 *  - 지시는 짧게: 할 일 · 두 구간 · 말(점점 풀어 가는 쉬운 말 · 세기 말 표 · 굵게 · 되풀이) · 사실 · 안전 · 고객 상황 · 마지막 장 · 낼 꼴.
 *  - 세기 말 표는 claimsCheck LEVEL_SAY 그대로(보통은 세기를 말하지 않음). 재료가 없는 칸은 계산 값만(「그 장의 다른 재료로」 지움).
 *  - R-2.1(INTERP-01 §36): 말투 원칙 두 줄을 되살림(문장 틀이 아니라 결) — 쉬운 직설체 · 「~일 수도 있어요」 습관 금지 / 충 · 형 · 쉬어 갈 달은 판이 바뀌거나 비워지는 때.
 *  v18 → v19(R-2.2 · INTERP-01 §37 — 새 줄 없이 있는 줄을 고치거나 지움):
 *  - 재료 줄: 재료 글은 무슨 일이 생기는지만 알려 준다 — 문장은 옮겨 적지 않고 이 사람 상황(브리프 머리)의 장면으로 새로(고객 간 같은 문장 C × F 3 · 비슷 48).
 *  - 원리 칸 .why 9 · 6장 머리 months.body를 칸 목록에서 지움 → 말은 전부 해요체(「.why만 니다체」 예외 지움) · 낼 꼴의 .src 줄 지움.
 *  - 지시 낱말이 글에 새던 곳: 「그 뜻과 읽는 법을」 → 「그 뜻을」(「'식신'이라고 읽고」) · 「사고가 아니라 판이 바뀌거나 비워지는 때」 줄을 지우고 센 신살 줄과 한 줄로(비유 문구 없이).
 *  - 칸 질문: 달 한 줄 = 달 카드 제목(짧은 명사구) · plan.note = 좋은 달과 쉬어 갈 달이 나뉜 것에 기대는 한 줄.
 *    두 권 첫머리가 같던 질문 말(「올해 가장 센 쉬어 갈 신호는」 · 「열두 달 가운데 가장 진한 달은」 — v18 C · F 둘 다 그대로)은 옮겨 쓸 수 있는 문장 꼴이 아니게 고침.
 *  R-2.3(지시 그대로 · 칸 질문 둘): 12장 fate.body = 이 카드가 어떤 카드인가 · 13장 line.lead = 그 영역 흐름 · 좋은 달 · 답의 카드가 그 영역에 하는 말을 한 답으로(설계 §8 「답의 카드 → 나의 한 줄 최종 답」).
 *  v19 → v20(PKG-1 01 — INTERP-01 §42 · §44 · §50): 장 차례 0 ~ 12(장 번호는 sections 표에서 읽는다 — 지시 · 칸 질문에 숫자를 따로 적지 않는다) ·
 *  타로 칸(fate.lead · fate.body)을 지움 · line.lead = 그 영역의 올해 흐름 · 좋은 달 · 근거(카드 근거를 되돌림 — 작가는 카드를 모른다, 카드는 읽는 중에 뽑힌다) ·
 *  달 본문 질문에 「운 이름은 근거 줄이 보여 준다」. 재료 줄은 R-2.2 그대로(씨앗을 받아도 같은 줄 — 「재료 글은 무슨 일이 생기는지만」).
 * 호출은 이 파일이 하지 않는다(tools/paid/r2-writer.ts가 tools/llm/budget.ts를 지나 부른다). max_tokens는 작가 도구가 C4 설정을 그대로 넘긴다 — 끝난 이유가 length면 잘린 것(annualCallClass).
 */
import type { AnnualBrief } from "./annualBrief";
import { ANNUAL_STEPS, type AnnualSlots, type AnnualStepId, type AText, type AStar, type AStep } from "./annualSlots";
import { LEVEL_NAME, LEVEL_SAY } from "./claimsCheck";
import { AREAS, LUCK_OF, type AreaId, type LuckId } from "./fortune";
import { MUTAGENS, type MutagenId } from "../../ziwei/ids";
import { ANNUAL_CHAPTERS, annualCh } from "./sections";
import { classifyCall, type CallClass } from "../../writer/runner";
import type { StreamCompletionResult } from "../../llm";

export const ANNUAL_WRITER_VERSION = "paid-writer-v20";
/** 지시 첫 줄 = 유료 작가 머리(tools/llm/budget.ts PAID_WRITER_HEAD — 원장 종류 「paid」). */
export const ANNUAL_WRITER_HEAD = "너는 결리포트 유료 리포트의 작가다";

/**
 * 신년 작가 호출 판정(R-2 — INTERP-01 §13-7 잘림 막기): 끝난 이유가 length면 본문이 있어도 「truncated」(잘림 — 그 글은 쓰지 않고 다시 쓰기 또는 실패).
 *  R-2.1(INTERP-01 §32 8): 글을 0자 받고 연결이 끊기면(runner connection — stream_interrupted 등 · 본문 없음) 「empty_cut」 — 신년 작가 도구만 한 번 다시 부른다.
 *  생각만 하다 한도에 닿은 것(thinking_exhausted) · 다른 오류(other)는 같은 입력으로 다시 불러도 같아 그대로 둔다.
 *  runner classifyCall(세운 · 대운 · 종합이 쓰는 기본 동작)은 고치지 않고, 신년 작가만 여기서 감싼다.
 */
export function annualCallClass(r: Pick<StreamCompletionResult, "text" | "finishReason" | "error" | "observed">): CallClass | "truncated" | "empty_cut" | undefined {
  if (r.finishReason === "length" && r.text.trim().length > 0) return "truncated";
  const c = classifyCall(r);
  if (c === "connection" && r.text.trim().length === 0) return "empty_cut";
  return c;
}
/** 0자 끊김이면 같은 입력으로 다시 부르는 횟수(신년 작가만 — R-2.1). */
export const ANNUAL_EMPTY_RETRY = 1;

/** 칸 하나: 경로 · 역할(그 칸이 답할 질문). R-2.2: 원리 칸(why · 「<경로>.src」)을 지웠다. */
export type AnnualField = { readonly path: string; readonly role: string };

const STEP_ROLE: Readonly<Record<AnnualStepId, string>> = {
  natal: "타고난 판 — 일간 · 계절 · 오행이 이 사람에게 어떤 판인가",
  decade: "지금 10년 — 대운이 그 판 위에 무엇을 바탕으로 깔고 있나",
  year: "올해 기운 — 세운 두 글자가 이 사람에게 무엇으로 들어오나",
  touch: "닿는 자리 — 올해 글자가 원국 · 대운의 어느 자리에 닿아 무엇이 움직이나",
  fill: "채움 — 올해 기운이 내 판의 많은 것 · 모자란 것에 무엇을 하나",
};

/** 장 번호(sections 표 — PKG-1 0 ~ 12). */
const CH = {
  areas: annualCh("영역별 운"), months: annualCh("열두 달 상반기"), traits: annualCh("나와 올해의 결"), use: annualCh("올해를 쓰는 법"), plan: annualCh("올해 계획"), line: annualCh("나의 한 줄"),
} as const;
/** 작가 칸이 있는 장(구간마다) — 고정 장 · 작가 칸 없는 장(4 올해의 카드 — slots 없음)은 뺀다. */
const writerChapters = (section: "풀이" | "마무리"): string => ANNUAL_CHAPTERS.filter(c => c.section === section && c.slots.length > 0).map(c => c.n).join(" · ");

/** 이 책의 칸 목록(브리프 칸 경로가 정한다 — 있는 칸만). 칸마다 그 칸이 답할 질문만(R-2.1). 위기 한 줄이면 나의 한 줄 칸(line.*) 없음. */
export function annualFieldsOf(br: AnnualBrief): AnnualField[] {
  const P = new Set(br.slots.map(s => s.path)), out: AnnualField[] = [], add = (path: string, role: string) => out.push({ path, role });
  const sub = (pre: string) => [...P].filter(p => p.startsWith(pre) && !p.slice(pre.length).includes(".")).map(p => p.slice(pre.length));
  add("cover.line", "표지 한 문장 — 올해는 이 사람에게 어떤 해인가(굵게 **…** 한 곳)");
  for (const id of sub("glance.lucks.")) add(`glance.lucks.${id}`, `1장 운 설명 — ${LUCK_OF[id as LuckId]?.name ?? id}은 올해 이 사람에게 어떤 모습으로 오나(이 운 이름으로 시작)`);
  add("glance.comfort", "1장 위로 한 줄 — 브리프 위로 한 줄 신호가 이 사람 상황에서 보여 주는 다른 얼굴");
  add("glance.monthBody", "1장 달 — 가장 좋은 달과 쉬어 갈 달은 왜 그 달인가");
  if (P.has("glance.cross")) add("glance.cross", "1장 두 풀이가 함께 가리키는 곳 — 명리와 자미가 어느 영역을 같은 쪽으로 가리키나");
  for (const k of ANNUAL_STEPS) {
    add(`flow.steps.${k}.lead`, `2장 ${STEP_ROLE[k]} — 결론`);
    add(`flow.steps.${k}.body`, `2장 ${STEP_ROLE[k]} — 그 모습과 그늘`);
  }
  add("flow.bridge", "2장 다리 — 다섯 단계가 1장의 어느 운들로 이어지나");
  add("ziwei.lead", "3장 머리 — 올해 네 별(사화)은 무엇이고 어떻게 읽나, 올해 내 자리는 어디인가(사화 뜻은 이 칸에서 한 번)");
  for (const m of MUTAGENS) {
    add(`ziwei.stars.${m}.lead`, "3장 별 — 결론(시간 있음이면 그 궁)");
    add(`ziwei.stars.${m}.body`, "3장 별 — 그 별이 올해 보이는 모습 · 그늘");
    if (P.has(`ziwei.stars.${m}.mine`)) add(`ziwei.stars.${m}.mine`, "3장 별 × 내 결 — 이 별의 쪽과 내 성향이 같은 쪽으로 만나는 한 문장");
  }
  for (const a of AREAS) {
    if (!P.has(`areas.${a.id}`)) continue;
    add(`areas.${a.id}.lead`, `${CH.areas}장 ${a.name} — 올해 이 영역은 어떤 해인가`);
    add(`areas.${a.id}.body`, `${CH.areas}장 ${a.name} — 그 영역에서 어떤 장면이 생기나`);
    if (P.has(`areas.${a.id}.cross`)) add(`areas.${a.id}.cross`, `${CH.areas}장 ${a.name} 두 풀이 — 명리와 자미가 이 영역에서 겹치나 엇갈리나, 그래서 어떤 모습인가`);
  }
  add("months.lead", `${CH.months}장 머리 — 표에서 가장 진한 달과 그 영역, 결론 한 줄`);
  for (const k of sub("months.cards.")) {
    add(`months.cards.${k}.line`, "달 — 달 카드 제목(짧은 명사구, 「…달」로 끝남, 마침표 없음)");
    add(`months.cards.${k}.body`, "달 — 이 달에 어떤 장면이 오나(운 이름은 근거 줄이 보여 준다)");
    add(`months.cards.${k}.tip`, `달 — 이 달에 해 볼 것 하나(${CH.plan}장 계획 목록에 모인다)`);
  }
  for (const f of sub("traits.items.")) {
    add(`traits.items.${f}.lead`, `${CH.traits}장 테스트로 본 나 — 이 성향은 어떤 결이고, 올해 운과 같은 쪽인가 다른 쪽인가`);
    add(`traits.items.${f}.body`, `${CH.traits}장 테스트로 본 나 — 그 결이 올해 어떤 모습으로 나오나`);
  }
  for (const a of AREAS) if (P.has(`use.areas.${a.id}`)) add(`use.areas.${a.id}`, `${CH.use}장 ${a.name} 쓰는 법 — 올해 이 영역 운을 무엇으로 · 어떻게 쓰나`);
  add("use.year", `${CH.use}장 올해 전체로 — 내 판의 많은 것 · 모자란 것을 올해 어떻게 쓰나`);
  if (P.has("use.self")) add("use.self", `${CH.use}장 내 성향으로 — ${CH.traits}장 첫 성향으로 올해 운을 어떻게 쓰나`);
  add("plan.lead", `${CH.plan}장 계획 머리 — 한 해를 어떤 차례로 쓰나`);
  for (let i = 0; i < 4; i++) add(`plan.quarters.${i}`, `${CH.plan}장 ${i + 1}분기 — 그 분기의 결 한두 문장(아래 달 팁을 다시 나열하지 않음)`);
  add("plan.note", `${CH.plan}장 끝 — 좋은 달과 쉬어 갈 달이 나뉜 것에 기대는 한 줄`);
  // PKG-1 01: 타로 칸(fate.lead · fate.body) 없음 — 카드는 읽는 중에 뽑히고 카드 해석은 재료 조립이 맡는다. line.lead의 카드 근거(R-2.3)도 되돌렸다.
  if (!br.calc.line.crisis) {
    add("line.lead", `${CH.line}장 나의 한 줄 · 풀이 — 그 영역의 올해 흐름 · 좋은 달 · 근거`);
    add("line.body", `${CH.line}장 나의 한 줄 · 해석 — 그 영역에 어떤 장면이 오나`);
    if (P.has("line.how")) add("line.how", `${CH.line}장 나의 한 줄 · 조언 — 운과 성향(또는 MBTI · 별) 두 근거로, 어떻게 살리고 무엇을 조심하나`);
    if (P.has("line.star")) add("line.star", `${CH.line}장 나의 한 줄 — 그 영역 궁의 올해 별은 무엇을 하나`);
    add("line.tip", `${CH.line}장 나의 한 줄 · 조언 — 무엇부터 해 볼까 하나`);
    if (P.has("line.cheer")) add("line.cheer", `${CH.line}장 나의 한 줄 · 끝 — 응원 한 문장(결과 약속 없이 이 사람 근거에 기대어)`);
  }
  return out;
}

/** 세기 말(claimsCheck LEVEL_SAY — 규칙 2가 엔진 값과 대조하는 말). 보통은 말하지 않는다(R-2.1). */
export const levelSayLine = (): string => `${LEVEL_NAME.filter(l => LEVEL_SAY[l]).map(l => `${l} → 「${LEVEL_SAY[l]}」`).join(" · ")}. 보통은 세기를 따로 말하지 않는다`;

/** 작가 지시(시스템) — v18 → v19: 짧게(할 일 · 두 구간 · 말 · 사실 · 안전 · 상황 · 마지막 장 · 낼 꼴). 분량 숫자 없음. */
export function annualWriterSystem(): string {
  return [
    `${ANNUAL_WRITER_HEAD} — 신년운 2027 책의 칸 작가(${ANNUAL_WRITER_VERSION}).`,
    "",
    "# 할 일",
    "- 브리프(계산 값 · 칸마다 고른 재료)를 읽고 「칸 목록」의 칸마다 그 질문에 답하는 글을 쓴다. 그림 · 표 · 근거 줄 · 고객의 한 줄은 화면이 그린다.",
    "- 그 칸 재료로만 쓰되, 재료 글은 무슨 일이 생기는지만 알려 주는 것이라 문장을 옮겨 적지 않고 이 사람 상황(브리프 머리)의 장면으로 새로 쓴다. 다른 칸 · 다른 달 재료는 쓰지 않고, 재료가 없는 칸은 계산 값만으로 짧게 쓴다.",
    "- 칸 하나는 한 문단. 분량은 질문에 답할 만큼.",
    "",
    "# 두 구간",
    `- 풀이(${writerChapters("풀이")}장): 값이 말하는 모습과 그늘을 있는 그대로. 해결책 · 처방 문장(~세요 · ~어 봐요 · ~면 좋아요 · ~해야 해요)을 쓰지 않는다.`,
    `- 마무리(${writerChapters("마무리")}장): 그래서 어떻게. 쓰는 법은 여기서만, 어느 운 · 성향 때문인지 한 마디와 함께.`,
    "",
    "# 말",
    "- 해요체. 부르는 말은 「(브리프 이름)님」.",
    "- 초 · 중등도 읽는 쉬운 직설체. 「~일 수도 있어요」를 습관처럼 붙이지 않는다.",
    `- 쉬운 말은 점점 풀어 간다: 1 · 2장과 3장 머리는 원래 이름(간지 · 십성 · 사화 · 궁)에 그 뜻을 초등학생도 알 말로 이어 준다. ${CH.areas}장부터는 쉬운 말로만 쓰고, 간지 · 십성 · 신살 · 궁 이름은 화면 근거 줄의 몫이라 꼭 필요할 때만 쓴다.`,
    `- 세기는 말로: ${levelSayLine()}. 점 기호(● ○)는 쓰지 않는다.`,
    "- 굵게 **…**: 장마다 두세 곳, 구절만(문장 전체는 아님).",
    "- 같은 문장 · 같은 틀을 되풀이하지 않는다(달 이름만 바뀐 문장 포함). 「○○님에게는」은 장마다 한 곳까지, 「~기보다」는 한 문장에 한 번까지.",
    "",
    "# 사실 · 안전",
    "- 값(운 이름 · 세기 · 달 · 간지 · 십성 · 신살 · 별 · 궁)은 브리프 그대로. 브리프에 없는 것은 말하지 않는다. 출생 시간 없음이면 궁 · 명반 · 시주를 말하지 않는다.",
    "- 예언(날짜 · 사건 확정) · 보장 · 결과 약속 · 불안 팔기 · 투자 · 의료 · 법률 지시를 하지 않는다. 몸 처방(음식 · 수면 · 운동 · 약)은 재료에 있어도 쓰지 않는다.",
    "- 센 신살(백호 · 양인 · 괴강 등) · 충 · 형 · 쉬어 갈 달: 겁주는 말(피 · 사고 · 수술 등) 없이 강점과 그늘을 같이, 이 사람 상황에서 무엇이 바뀌고 정리되는지를 장면으로 쓴다. 그늘은 마무리 구간에서 쓰는 법으로 돌려 보완한다.",
    "- 고객 상황: 브리프 머리의 일 상태 · 연애 상태에 맞는 장면만. 안 맞는 재료 장면은 맞게 바꾸거나 뺀다. 입력에 없는 직장 · 배우자 · 자녀를 정하지 않는다.",
    "- 성향 · MBTI는 % 숫자 없이 경향 말로. 측정값 · MBTI · 친구 값은 브리프에 있을 때만.",
    `- 마지막 장(${CH.line}장 나의 한 줄): 고객의 한 줄은 옮겨 적지 않는다. 풀이 · 해석 → 조언 → 응원 한 줄 차례로 끝낸다.`,
    "- 시안 · 칸 · 브리프 · 재료 · 단위 · 경로 같은 만드는 쪽 낱말과 단위 id를 글에 쓰지 않는다.",
    "",
    "# 낼 꼴",
    "- JSON 객체 하나만(앞뒤 설명 · 코드 울타리 없이). 열쇠 = 칸 경로 그대로, 값 = 그 칸 글.",
    "- 칸 목록에 없는 열쇠를 만들지 않고, 모든 칸을 채운다.",
  ].join("\n");
}

/** 작가 입력(사용자): 브리프(읽기 꼴 — 도구가 만든다) + 칸 목록. */
export function annualWriterUser(briefText: string, fields: readonly AnnualField[]): string {
  return [
    "# 브리프", "", briefText.trim(), "",
    "# 칸 목록(경로 — 역할)", "", ...fields.map(f => `- ${f.path} — ${f.role}`), "",
    "위 칸을 모두 채운 JSON 객체 하나만 내라.",
  ].join("\n");
}

/** 작가 원문 → 칸 경로 → 글(코드 울타리 · 앞뒤 말은 걷는다). JSON이 아니면 오류. */
export function parseAnnualWriter(text: string): Record<string, string | string[]> {
  const a = text.indexOf("{"), b = text.lastIndexOf("}");
  if (a < 0 || b <= a) throw new Error("작가 원문에 JSON 객체가 없음");
  const raw = JSON.parse(text.slice(a, b + 1)) as unknown;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("작가 원문 JSON이 객체가 아님");
  const out: Record<string, string | string[]> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === "string") out[k] = v;
    else if (Array.isArray(v) && v.every(x => typeof x === "string")) out[k] = v as string[];
  }
  return out;
}

/** 칸 목록 대조: 빠진 칸 · 목록 밖 열쇠. */
export function annualWriterGaps(fields: readonly AnnualField[], got: Readonly<Record<string, unknown>>): { readonly missing: readonly string[]; readonly extra: readonly string[] } {
  const want = new Set(fields.map(f => f.path));
  return { missing: fields.filter(f => typeof got[f.path] !== "string" || !(got[f.path] as string).trim()).map(f => f.path), extra: Object.keys(got).filter(k => !want.has(k)) };
}

/** 칸 경로 → 글을 칸 꼴(AnnualSlots)로. 표지 제목 · 이름 · 안내 · 뒤표지는 코드 글(시안과 같은 꼴). 빈 칸은 ""(칸 검사가 「비어 있음」으로 잡는다). */
export function assembleAnnualSlots(br: AnnualBrief, fields: readonly AnnualField[], got: Readonly<Record<string, string | string[]>>, book: string): AnnualSlots {
  const source = "writer" as const, t = (p: string) => (typeof got[p] === "string" ? (got[p] as string).trim() : ""), at = (p: string): AText => ({ source, text: t(p) });
  const has = (p: string) => fields.some(f => f.path === p), sub = (pre: string) => [...new Set(fields.filter(f => f.path.startsWith(pre)).map(f => f.path.slice(pre.length).split(".")[0]))];
  const step = (pre: string): AStep => ({ source, lead: t(`${pre}.lead`), body: t(`${pre}.body`) });
  const year = br.calc.year, callName = br.callName;
  return {
    v: 2, book, note: `신년 작가(${ANNUAL_WRITER_VERSION}) 글 — 브리프 ${br.version} · ${br.key}`,
    cover: { source, title: `${year} 신년운`, name: `${callName}의 책`, line: t("cover.line"), cue: "내려서 읽기" },
    glance: { lucks: Object.fromEntries(sub("glance.lucks.").map(id => [id, at(`glance.lucks.${id}`)])) as Partial<Record<LuckId, AText>>, comfort: at("glance.comfort"), monthBody: at("glance.monthBody"), ...(has("glance.cross") ? { cross: at("glance.cross") } : {}) },
    flow: { steps: Object.fromEntries(ANNUAL_STEPS.map(k => [k, step(`flow.steps.${k}`)])) as Record<AnnualStepId, AStep>, bridge: at("flow.bridge") },
    ziwei: { lead: at("ziwei.lead"), stars: Object.fromEntries(MUTAGENS.map(m => [m, { ...step(`ziwei.stars.${m}`), ...(has(`ziwei.stars.${m}.mine`) ? { mine: t(`ziwei.stars.${m}.mine`) } : {}) } satisfies AStar])) as Record<MutagenId, AStar> },
    areas: Object.fromEntries(AREAS.filter(a => has(`areas.${a.id}.lead`)).map(a => [a.id, { source, lead: t(`areas.${a.id}.lead`), body: t(`areas.${a.id}.body`), ...(has(`areas.${a.id}.cross`) ? { cross: t(`areas.${a.id}.cross`) } : {}) }])) as AnnualSlots["areas"],
    months: { lead: at("months.lead"), cards: Object.fromEntries(sub("months.cards.").map(k => [k, { source, line: t(`months.cards.${k}.line`), body: t(`months.cards.${k}.body`), tip: t(`months.cards.${k}.tip`) }])) },
    traits: { items: Object.fromEntries(sub("traits.items.").map(f => [f, { source, lead: t(`traits.items.${f}.lead`), body: t(`traits.items.${f}.body`) }])) },
    use: { areas: Object.fromEntries(AREAS.filter(a => has(`use.areas.${a.id}`)).map(a => [a.id, at(`use.areas.${a.id}`)])) as Record<AreaId, AText>, year: at("use.year"), ...(has("use.self") ? { self: at("use.self") } : {}) },
    line: br.calc.line.crisis ? null : { source, lead: t("line.lead"), body: t("line.body"), tip: t("line.tip"), ...(has("line.how") ? { how: t("line.how") } : {}), ...(has("line.star") ? { star: t("line.star") } : {}), ...(has("line.cheer") ? { cheer: t("line.cheer") } : {}) },
    plan: { lead: at("plan.lead"), quarters: [0, 1, 2, 3].map(i => ({ source, text: t(`plan.quarters.${i}`) })), note: at("plan.note") },
    back: { source, end: "END OF BOOK", title: `${callName}의 ${year}년` },
  };
}

/** 고칠 칸만 다시 부를 때의 입력(검사에 걸린 칸 · 까닭 · 지금 글). 같은 지시(시스템)를 쓴다 — 입력이 달라 같은 입력 해시가 아니다. */
export function annualRepairUser(briefText: string, fields: readonly AnnualField[], bad: readonly { readonly path: string; readonly why: string; readonly now: string }[]): string {
  const paths = [...new Set(bad.map(b => b.path))], want = fields.filter(f => paths.includes(f.path));
  return [
    "# 브리프", "", briefText.trim(), "",
    "# 고칠 칸(검사에 걸린 칸 — 이 칸들만 다시 쓴다)", "",
    ...want.flatMap(f => [`- ${f.path} — ${f.role}`, `  - 지금 글: ${bad.find(b => b.path === f.path)?.now ?? ""}`, ...bad.filter(b => b.path === f.path).map(b => `  - 걸린 까닭: ${b.why}`)]), "",
    "위 칸만 고쳐 쓴 JSON 객체 하나만 내라(열쇠 = 그 칸 경로).",
  ].join("\n");
}
