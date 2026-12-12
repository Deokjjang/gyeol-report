/**
 * R-2 — 신년운 2027 칸 작가(paid-writer-v17, INTERP-01 §13-7 · §31). 새 검사 · 새 층 · 새 재료 없음: 브리프(annualBrief)를 읽고 칸 계약(annualSlots)을 채운다.
 *  - 지시: 칸마다 역할(그 칸이 답할 질문)만 — 분량 숫자 없음(영역 · 달 해설은 「적어도 장면 둘」 최소만). 세기는 말로(claimsCheck LEVEL_SAY 표) · 점 기호(●○) 금지 · 1장 운 설명은 운 이름으로 시작.
 *  - 입력: 브리프(작가 도구가 읽기 꼴로 붙인다) + 이 책의 칸 목록(annualFieldsOf — 브리프 칸 경로에서). 출력: JSON 하나(칸 경로 → 글). assembleAnnualSlots가 칸 꼴로 모은다(source "writer").
 *  - 칸 계약에서 뺀 칸: glance.lead · glance.monthLead(LAY-1 정할 것 4 — 화면이 그리지 않는 결론 줄). 옛 시안 파일에는 남아 있어도 된다(선택 칸).
 *  - max_tokens는 분량 상한에서 계산하지 않는다 — 넉넉한 비용 안전 상한(작가 도구가 지금 작가 설정 C4 maxTokens를 그대로 넘긴다). 끝난 이유가 length면 잘린 것(annualCallClass) — 그 책은 발행하지 않는다.
 * 호출은 이 파일이 하지 않는다(tools/paid/r2-writer.ts가 tools/llm/budget.ts를 지나 부른다).
 */
import type { AnnualBrief } from "./annualBrief";
import { ANNUAL_STEPS, type AnnualSlots, type AnnualStepId, type AText, type AStar, type AStep } from "./annualSlots";
import { LEVEL_NAME, LEVEL_SAY } from "./claimsCheck";
import { AREAS, LUCK_OF, type AreaId, type LuckId } from "./fortune";
import { MUTAGENS, type MutagenId } from "../../ziwei/ids";
import { classifyCall, type CallClass } from "../../writer/runner";
import type { StreamCompletionResult } from "../../llm";

export const ANNUAL_WRITER_VERSION = "paid-writer-v17";
/** 지시 첫 줄 = 유료 작가 머리(tools/llm/budget.ts PAID_WRITER_HEAD — 원장 종류 「paid」). */
export const ANNUAL_WRITER_HEAD = "너는 결리포트 유료 리포트의 작가다";

/**
 * 신년 작가 호출 판정(R-2 — INTERP-01 §13-7 잘림 막기): 끝난 이유가 length면 본문이 있어도 「truncated」(잘림 — 그 글은 쓰지 않고 다시 쓰기 또는 실패).
 *  runner classifyCall(세운 · 대운 · 종합이 쓰는 기본 동작 — length여도 장이 다 있으면 성공)은 고치지 않고, 신년 작가만 여기서 감싼다.
 */
export function annualCallClass(r: Pick<StreamCompletionResult, "text" | "finishReason" | "error" | "observed">): CallClass | "truncated" | undefined {
  if (r.finishReason === "length" && r.text.trim().length > 0) return "truncated";
  return classifyCall(r);
}

/** 칸 하나: 경로 · 역할(그 칸이 답할 질문) · 니다체 원리 칸이면 why(출처 id 배열을 「<경로>.src」로 받는다). */
export type AnnualField = { readonly path: string; readonly role: string; readonly why?: true };

const STEP_ROLE: Readonly<Record<AnnualStepId, string>> = {
  natal: "타고난 판 — 일간 · 계절 · 오행이 이 사람에게 어떤 판인가",
  decade: "지금 10년 — 대운이 그 판 위에 무엇을 바탕으로 깔고 있나",
  year: "올해 기운 — 세운 두 글자가 이 사람에게 무엇으로 들어오나",
  touch: "닿는 자리 — 올해 글자가 원국 · 대운의 어느 자리에 닿아 무엇이 움직이나",
  fill: "채움 — 올해 기운이 내 판의 많은 것 · 모자란 것에 무엇을 하나",
};

/** 이 책의 칸 목록(브리프 칸 경로가 정한다 — 있는 칸만). 위기 한 줄이면 7장 칸(line.*) 없음. */
export function annualFieldsOf(br: AnnualBrief): AnnualField[] {
  const P = new Set(br.slots.map(s => s.path)), out: AnnualField[] = [], add = (path: string, role: string, why?: true) => out.push({ path, role, ...(why ? { why } : {}) });
  const sub = (pre: string) => [...P].filter(p => p.startsWith(pre) && !p.slice(pre.length).includes(".")).map(p => p.slice(pre.length));
  add("cover.line", "표지 한 문장 — 올해는 이 사람에게 어떤 해인가(1위 운이 하는 일 · 굵게 **…** 한 곳)");
  for (const id of sub("glance.lucks.")) add(`glance.lucks.${id}`, `1장 운 설명 — ${LUCK_OF[id as LuckId]?.name ?? id}은 올해 이 사람에게 어떤 모습으로 오나(이 운 이름으로 시작)`);
  add("glance.comfort", "1장 위로 한 줄 — 올해 가장 센 쉬어 갈 신호의 다른 얼굴은 무엇인가");
  add("glance.monthBody", "1장 달 — 가장 좋은 달과 쉬어 갈 달은 왜 그 달인가(그 달 신호)");
  if (P.has("glance.cross")) add("glance.cross", "1장 두 풀이가 함께 가리키는 곳 — 명리와 자미가 어느 영역을 같은 쪽으로 가리키나");
  for (const k of ANNUAL_STEPS) {
    add(`flow.steps.${k}.why`, `2장 ${STEP_ROLE[k]} — 원리 한 줄(니다체 · 브리프 그 칸의 원리 재료)`, true);
    add(`flow.steps.${k}.lead`, `2장 ${STEP_ROLE[k]} — 결론(「${br.callName}님에게는 …」으로 시작)`);
    add(`flow.steps.${k}.body`, `2장 ${STEP_ROLE[k]} — 그 모습과 그늘`);
  }
  add("flow.bridge", "2장 다리 — 다섯 단계가 1장의 어느 운들로 이어지나");
  add("ziwei.lead", "3장 머리 — 올해 네 별(사화)은 무엇이고, 올해 내 자리는 어디인가(사화 뜻은 이 칸에서 한 번)");
  for (const m of MUTAGENS) {
    add(`ziwei.stars.${m}.why`, "3장 별 — 원리 한 줄(사화 × 별을 한 문장 · 니다체)", true);
    add(`ziwei.stars.${m}.lead`, `3장 별 — 결론(「${br.callName}님에게는 …」 · 시간 있음이면 궁)`);
    add(`ziwei.stars.${m}.body`, "3장 별 — 그 별이 올해 보이는 모습 · 그늘");
    if (P.has(`ziwei.stars.${m}.mine`)) add(`ziwei.stars.${m}.mine`, "3장 별 × 내 결 — 이 별의 쪽과 내 성향이 같은 쪽으로 만나는 한 문장");
  }
  for (const a of AREAS) {
    if (!P.has(`areas.${a.id}`)) continue;
    add(`areas.${a.id}.lead`, `5장 ${a.name} — 올해 얼마나 움직이고(세기 말) 무엇에서 오나`);
    add(`areas.${a.id}.body`, `5장 ${a.name} — 그 영역에서 어떤 장면이 생기나(적어도 장면 둘)`);
    if (P.has(`areas.${a.id}.cross`)) add(`areas.${a.id}.cross`, `5장 ${a.name} 두 풀이 — 명리와 자미가 이 영역에서 겹치나 엇갈리나, 그래서 어떤 모습인가`);
  }
  add("months.lead", "6장 머리 — 열두 달 가운데 가장 진한 달은 언제, 어느 영역인가");
  add("months.body", "6장 머리 — 달 × 영역 표를 어떻게 읽고, 한 영역의 꼭대기 달은 언제인가");
  for (const k of sub("months.cards.")) {
    add(`months.cards.${k}.line`, "달 — 이 달을 한 줄로");
    add(`months.cards.${k}.body`, "달 — 이 달 1~2위 신호가 어떤 장면으로 오나(적어도 장면 둘)");
    add(`months.cards.${k}.tip`, "달 — 이 달에 해 볼 것 하나(11장 계획 목록에 모인다)");
  }
  for (const f of sub("traits.items.")) {
    add(`traits.items.${f}.lead`, "9장 성향 — 이 성향이 올해 운과 같은 쪽인가 다른 쪽인가");
    add(`traits.items.${f}.body`, "9장 성향 — 그 결이 올해 어떤 모습으로 나오나");
  }
  for (const a of AREAS) if (P.has(`use.areas.${a.id}`)) add(`use.areas.${a.id}`, `10장 ${a.name} 쓰는 법 — 올해 이 영역 운을 무엇으로 · 어떻게 쓰나`);
  add("use.year", "10장 올해 전체로 — 내 판의 많은 것 · 모자란 것을 올해 어떻게 쓰나");
  if (P.has("use.self")) add("use.self", "10장 내 성향으로 — 9장 첫 성향으로 올해 운을 어떻게 쓰나");
  if (!br.calc.line.crisis) {
    add("line.lead", "12장 나의 한 줄 답 — 그 바람 · 고민의 영역은 올해 어떤 흐름인가");
    add("line.body", "12장 나의 한 줄 답 — 그 영역에 닿은 신호가 어떤 장면으로 오고, 언제가 좋은가");
    add("line.tip", "12장 나의 한 줄 — 무엇부터 해 볼까 하나");
    if (P.has("line.how")) add("line.how", "12장 어떻게 살리고 · 무엇을 조심 — 운과 성향(또는 MBTI · 별) 두 근거를 한 칸에");
    if (P.has("line.star")) add("line.star", "12장 자미 한 문장 — 그 영역 궁의 올해 별");
  }
  add("fate.lead", "12장 운명 카드 — 카드 이름 · 방향");
  add("fate.body", "12장 운명 카드 — 카드 뜻이 이 사람의 올해 그 영역에 무엇을 말하고, 좋은 달로 어떻게 이어지나");
  add("plan.lead", "11장 계획 머리 — 한 해를 어떤 차례로 쓰나");
  for (let i = 0; i < 4; i++) add(`plan.quarters.${i}`, `11장 ${i + 1}분기 한 줄 — 그 분기 달 카드에서 무엇을 하나`);
  add("plan.note", "11장 끝 — 다 못 해도 되는 까닭 한 줄");
  return out;
}

/** 세기 말 표(LEVEL_SAY — claimsCheck 규칙 2가 엔진 값과 대조하는 말). */
export const levelSayTable = (): string => ["| 세기 값 | 본문에 쓰는 말 |", "| --- | --- |", ...LEVEL_NAME.map(l => `| ${l} | ${LEVEL_SAY[l]} |`)].join("\n");

/** 작가 지시(시스템). 분량 숫자 없음 — 칸 역할 · 말투 · 지키는 것 · 낼 꼴. */
export function annualWriterSystem(): string {
  return [
    `${ANNUAL_WRITER_HEAD} — 신년운 2027 책의 칸 작가(${ANNUAL_WRITER_VERSION}).`,
    "",
    "# 할 일",
    "- 브리프(계산 값 · 칸마다 고른 재료)를 읽고, 「칸 목록」의 칸마다 글을 채운다. 그림 · 표 · 점 · 요약 상자 · 운 이름 줄 · 근거 줄은 화면 코드가 그린다 — 너는 글 칸만 쓴다.",
    "- 해석은 브리프 재료(사전에서 고른 단위)를 이어 쓴다. 새 해석을 만들지 않는다. 계산 값은 단정하고, 계산 · 재료에 없는 것은 쓰지 않는다. 재료가 없는 칸은 계산 값과 그 장의 다른 재료로만 쓴다.",
    "- 분량은 칸 역할을 다 할 만큼. 정해진 글자 수 · 문장 수는 없다. 칸 하나는 한 문단(칸 안에서 줄을 바꾸지 않는다).",
    "- 영역 해설 · 달 해설은 적어도 장면 둘.",
    "",
    "# 책의 두 구간",
    "- 풀이 구간(1 · 2 · 3 · 5 · 6 · 8 · 9장 — cover · glance · flow · ziwei · areas · months의 line · body · traits): 값이 말하는 성향 · 모습을 있는 그대로. 좋은 면과 그늘을 둘 다 그 사람의 모습으로. 해결책 · 처방 문장을 쓰지 않는다(「~세요 · ~어 봐요 · ~면 좋아요 · ~해야 해요 · ~려면 · 균형을 위해 · ~는 게 좋아요 · ~두면」 꼴 없음). 흔들림(충 · 형 · 쉬어 갈 달)은 사고가 아니라 판이 바뀌는 때 · 비워지는 때로.",
    "- 마무리 구간(10 · 11 · 12장 — use · plan · months의 tip · line · fate): 그래서 어떻게. 쓰는 법 · 해 볼 것은 여기서만, 어느 운 · 어떤 성향 때문인지 한 마디와 함께.",
    "",
    "# 말투 · 강조",
    "- 해요체. 원리 한 줄 칸(경로가 .why로 끝나는 칸)만 니다체.",
    "- 초 · 중등도 읽는 쉬운 직설체. 「~일 수도 있어요」를 습관처럼 붙이지 않는다.",
    "- 부르는 말은 「(브리프 이름)님」.",
    "- 굵게 **…**: 장마다 두세 곳 — 그 장의 결론 구절 · 처음 나오는 운 이름(화면이 운 이름 하나는 스스로 굵게 한다). 문장 전체를 굵게 하지 않는다.",
    "- 밑줄 __…__: 「○○님에게는 …」으로 시작하는 구절에만, 장마다 한두 곳까지(2장 · 3장 결론 칸 가운데 골라서).",
    "",
    "# 세기는 말로",
    "- 점 기호(● ○)를 글에 쓰지 않는다. 운 · 영역 · 달의 세기는 브리프 계산 값 그대로, 아래 표의 말로만 쓴다(다른 세기의 말을 섞지 않는다).",
    levelSayTable(),
    "",
    "# 1장 운 설명",
    "- glance.lucks.<운> 칸은 그 운 이름(브리프 「들어오는 운」 이름 — 예: 「재능·표현운은 …」)으로 시작한다. 십성 · 글자 이름으로 시작하지 않는다.",
    "",
    "# 지키는 것(검사가 본다)",
    "- 예언 금지: 특정 날짜의 사건 못 박기 · 사건 확정, 보장 · 확률, 죽음 · 사고 · 큰 병 · 불안 팔기, 투자 · 의료 · 법률 지시, 실존 인물.",
    "- 소망 · 결과 약속 금지: 「이뤄져요 · 될 거예요 · 흐름이 끊기지 않아요」처럼 결과를 보장하지 않는다.",
    "- 달 이름 · 가장 좋은 달 · 쉬어 갈 달 · 운 이름 · 십성 · 간지 · 궁 · 별은 브리프 값 그대로. 브리프에 없는 운 · 신살 · 궁을 말하지 않는다.",
    "- 출생 시간 없음(명반 없음)이면 궁 · 명반 낱말을 쓰지 않는다 — 「올해 네 별이 하는 일」로 쓴다. 시주 이야기를 하지 않는다.",
    "- 사화 뜻(화록 · 화권 · 화과 · 화기가 무엇인지)은 3장 머리(ziwei.lead)에서 한 번만. 별 칸 원리 한 줄은 사화 × 별을 한 문장으로.",
    "- 성향 · MBTI: 본문에 % 숫자를 쓰지 않는다(숫자는 표 몫). 「~쪽이에요 · ~편이에요」 같은 경향 말로. 브리프에 측정값 · MBTI가 없으면 그 근거를 만들지 않는다. 친구가 본 나는 브리프에 친구 값이 있을 때만.",
    "- 고객의 한 줄(12장 나의 한 줄)을 글에 옮겨 적지 않는다(화면이 자기 자리에 그대로 찍는다). 그 바람 · 고민의 영역 · 흐름으로 답한다.",
    "- 같은 문장 · 같은 꼴 되풀이 금지(달 이름만 바뀐 문장 포함). 한 문장에 「~기보다」는 한 번까지.",
    "- 시안 · 칸 · 브리프 · 재료 · 단위 · 경로 같은 만드는 쪽 낱말, 단위 id를 글에 쓰지 않는다.",
    "",
    "# 낼 꼴",
    "- JSON 객체 하나만 낸다(앞뒤 설명 · 코드 울타리 없이). 열쇠 = 칸 목록의 경로 그대로, 값 = 그 칸 글(문자열).",
    "- 원리 한 줄 칸(.why)은 「<경로>.src」 열쇠도 함께: 그 줄이 기댄 브리프 단위 id 배열(예: [\"dayMaster:乙#meaning.0\"]). 기댄 단위가 없으면 빈 배열.",
    "- 칸 목록에 없는 열쇠를 만들지 않는다. 모든 칸을 채운다.",
  ].join("\n");
}

/** 작가 입력(사용자): 브리프(읽기 꼴 — 도구가 만든다) + 칸 목록. */
export function annualWriterUser(briefText: string, fields: readonly AnnualField[]): string {
  return [
    "# 브리프", "", briefText.trim(), "",
    "# 칸 목록(경로 — 역할)", "", ...fields.map(f => `- ${f.path}${f.why ? `(+ ${f.path}.src)` : ""} — ${f.role}`), "",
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

/** 칸 목록 대조: 빠진 칸 · 목록 밖 열쇠(.src는 그 why 칸이 목록에 있으면 목록 안). */
export function annualWriterGaps(fields: readonly AnnualField[], got: Readonly<Record<string, unknown>>): { readonly missing: readonly string[]; readonly extra: readonly string[] } {
  const want = new Set(fields.flatMap(f => (f.why ? [f.path, `${f.path}.src`] : [f.path])));
  return { missing: fields.filter(f => typeof got[f.path] !== "string" || !(got[f.path] as string).trim()).map(f => f.path), extra: Object.keys(got).filter(k => !want.has(k)) };
}

/** 칸 경로 → 글을 칸 꼴(AnnualSlots)로. 표지 제목 · 이름 · 안내 · 뒤표지는 코드 글(시안과 같은 꼴). 빈 칸은 ""(칸 검사가 「비어 있음」으로 잡는다). */
export function assembleAnnualSlots(br: AnnualBrief, fields: readonly AnnualField[], got: Readonly<Record<string, string | string[]>>, book: string): AnnualSlots {
  const source = "writer" as const, t = (p: string) => (typeof got[p] === "string" ? (got[p] as string).trim() : ""), at = (p: string): AText => ({ source, text: t(p) });
  const has = (p: string) => fields.some(f => f.path === p), sub = (pre: string) => [...new Set(fields.filter(f => f.path.startsWith(pre)).map(f => f.path.slice(pre.length).split(".")[0]))];
  const why = (p: string) => (t(p) ? { why: { text: t(p), src: Array.isArray(got[`${p}.src`]) ? (got[`${p}.src`] as string[]) : [] } } : {});
  const step = (pre: string): AStep => ({ source, ...why(`${pre}.why`), lead: t(`${pre}.lead`), body: t(`${pre}.body`) });
  const year = br.calc.year, callName = br.callName;
  return {
    v: 2, book, note: `R-2 신년 작가(${ANNUAL_WRITER_VERSION}) 글 — 브리프 ${br.version} · ${br.key}`,
    cover: { source, title: `${year} 신년운`, name: `${callName}의 책`, line: t("cover.line"), cue: "내려서 읽기" },
    glance: { lucks: Object.fromEntries(sub("glance.lucks.").map(id => [id, at(`glance.lucks.${id}`)])) as Partial<Record<LuckId, AText>>, comfort: at("glance.comfort"), monthBody: at("glance.monthBody"), ...(has("glance.cross") ? { cross: at("glance.cross") } : {}) },
    flow: { steps: Object.fromEntries(ANNUAL_STEPS.map(k => [k, step(`flow.steps.${k}`)])) as Record<AnnualStepId, AStep>, bridge: at("flow.bridge") },
    ziwei: { lead: at("ziwei.lead"), stars: Object.fromEntries(MUTAGENS.map(m => [m, { ...step(`ziwei.stars.${m}`), ...(has(`ziwei.stars.${m}.mine`) ? { mine: t(`ziwei.stars.${m}.mine`) } : {}) } satisfies AStar])) as Record<MutagenId, AStar> },
    areas: Object.fromEntries(AREAS.filter(a => has(`areas.${a.id}.lead`)).map(a => [a.id, { source, lead: t(`areas.${a.id}.lead`), body: t(`areas.${a.id}.body`), ...(has(`areas.${a.id}.cross`) ? { cross: t(`areas.${a.id}.cross`) } : {}) }])) as AnnualSlots["areas"],
    months: { lead: at("months.lead"), body: at("months.body"), cards: Object.fromEntries(sub("months.cards.").map(k => [k, { source, line: t(`months.cards.${k}.line`), body: t(`months.cards.${k}.body`), tip: t(`months.cards.${k}.tip`) }])) },
    traits: { items: Object.fromEntries(sub("traits.items.").map(f => [f, { source, lead: t(`traits.items.${f}.lead`), body: t(`traits.items.${f}.body`) }])) },
    use: { areas: Object.fromEntries(AREAS.filter(a => has(`use.areas.${a.id}`)).map(a => [a.id, at(`use.areas.${a.id}`)])) as Record<AreaId, AText>, year: at("use.year"), ...(has("use.self") ? { self: at("use.self") } : {}) },
    line: br.calc.line.crisis ? null : { source, lead: t("line.lead"), body: t("line.body"), tip: t("line.tip"), ...(has("line.how") ? { how: t("line.how") } : {}), ...(has("line.star") ? { star: t("line.star") } : {}) },
    fate: { source, lead: t("fate.lead"), body: t("fate.body") },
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
    ...want.flatMap(f => [`- ${f.path}${f.why ? `(+ ${f.path}.src)` : ""} — ${f.role}`, `  - 지금 글: ${bad.find(b => b.path === f.path)?.now ?? ""}`, ...bad.filter(b => b.path === f.path).map(b => `  - 걸린 까닭: ${b.why}`)]), "",
    "위 칸만 고쳐 쓴 JSON 객체 하나만 내라(열쇠 = 그 칸 경로).",
  ].join("\n");
}
