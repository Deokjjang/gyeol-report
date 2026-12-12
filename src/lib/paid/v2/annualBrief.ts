import "server-only";
/**
 * 신년운 브리프(MAT-3 · MAT-3.1 — SELECT-01 §2~§4 · SELECT-02 §2~§5 · MATERIALS-01 §5) — 서버 전용. 운 계산 결과 + 상황 + 측정 면 + 타로 배정 + 나의 한 줄 → 1층 계산 값 묶음 + 칸마다 고른 재료 단위(id · 글 · 종류 · 고른 까닭 · 신호 묶음).
 * R-2 작가(v17) · R-2.1(v18)이 받을 꼴 그대로다. MAT-3 · MAT-3.1에서는 Claude Code가 작가 대신 이 브리프로 시안 글을 쓴다(호출 0).
 * 결정론: 같은 책 열쇠(annual:P1:2027) · 같은 입력이면 같은 브리프. 같은 순위 후보는 책 열쇠 씨앗(hash32)으로 돌려 고른다.
 *
 * 고르는 순서(§3, 한 칸 안에서):
 *  1. 두드러짐 — 신호를 점수 순으로(fortune.ts 그대로, 같은 점수는 신호 차례).
 *  2. 상황 맞춤 — 같은 열쇠 안에서 ① 입력 상황에 맞는 조건 단위 ② 조건 없는 v2 단위 ③ knowledge-v5 옛 장면(v2가 모자랄 때만, 니다체 — 쓸 때 MATERIALS-03 §1로 바꿔 쓴다).
 *     조건이 어긋나는 단위는 쓰지 않는다. 결혼(marriage) 장면은 조건이 맞을 때만. 상황 모름은 입력에서 막는다(SELECT-02 §1 — 브리프를 만들지 않고 오류).
 *  3. 돌려 고르기 — 같은 순위 후보는 hash32(책 열쇠 # 단위 id)가 작은 차례.
 *  4. 기록 — 칸마다 고른 단위 id · 고른 까닭(신호 · 순위 · 조건 · 돌림 번호) · 신호 묶음(칸 안 단위를 신호별로 — 한 문단 = 신호 하나, SELECT-02 §5-2).
 * 책 안 규칙(§4): 같은 단위는 한 번 · 같은 신호(재료 열쇠)는 칸마다 다른 영역이나 다른 종류로 · 쓰는 법은 한 절(카드 · 장)에 하나.
 * 영역 카드 · 7장(SELECT-02 §5-1 · §5-3): 첫 장면은 그 영역 domain 장면(사랑은 love · marriage — 생활 장면 빼고) · 해 볼 것은 첫 장면(카드 결론)과 같은 신호 · 같은 영역의 쓰는 법, 없으면 같은 영역의 다른 신호.
 *  생활 장면(솔로 조건 결혼 domain의 집 · 독립 · 살림 단위 — LIFE_SCENE)은 변화 영역 재료로 본다: 변화 카드(첫 장면 뒤)와 변화에 닿은 신호의 큰 흐름 · 달 카드에만.
 * 큰 흐름 · 달 카드: 장면은 그 신호가 닿은 영역의 domain에서(닿은 영역이 없는 신호는 거르지 않음 — 쉬어 갈 12운성 등). 달 카드 · 해 볼 것은 거기서 못 찾으면 다른 영역 단위(순위 +100).
 * 조용한 영역은 세운 십성 × 그 영역 장면(MATERIALS-03 §4). 7장은 영역 카드보다 먼저 고른다(고객이 물은 영역의 가장 센 신호를 7장이 쓴다).
 */
import { materials } from "./materials";
import { NOON_LINES } from "../order/birthTimeCopy";
import { AREAS, LUCK_OF, LEVEL_KO, SHINSAL_KO, STAGE_KO, TEN_GOD_KO, areaLevelOf, type AreaId, type Fortune, type FortuneUnit, type Signal } from "./fortune";
import { quarterCuts, type MeasureRow } from "./annualView";
import { lensOfRows, type AnnualLens } from "./lens";
import { BAND_KO, HOW_GAP_SAY, HOW_SOURCE_KO, bandSay, dayMasterName, easyPoleOf, easySayOf, howMaterials, howPlanOf, howWord, personaRow, whatOf, type HowMaterial, type HowPlan, type HowTrait, type HowValue, type HowWhat } from "./how";
import { isLifeRx, lifeRxHit } from "./useRules";
import { FACET_IDS } from "../measure/snapshot";
import { TAROT, type TarotDraw } from "./tarot";
import { GROUP_GODS } from "../products/common";
import { hash32 } from "../../mirror/hash";
import type { EarthlyBranch, HeavenlyStem, TenGod } from "../../saju/types";
import type { ChartPosition, TwelveStage } from "../../saju/detections/types";
import type { ShinsalCode } from "../../saju/shinsalTypes";
import { STEM_ELEMENT } from "../../saju/constants";
import { ELEMENT_ORDER } from "../../saju/detections/elementBalance";
import type { TarotField, V2Kind, V2Requires, V2Unit } from "../../../data/paid/v2/schema";
import type { AnnualLine, Decision, Masked } from "./annualInput";
import { crisisOf } from "./lineWords";
import { situationUnitMiss } from "./situationWords";
import { CORE_MARKS_PER_MONTH, coreMarksOf, marksNatal, periodMarksOf, type PeriodMark } from "./periodMarks";
import tgpFile from "../../../data/knowledge-v5/timeline/ten-god-period.json";
import { ziweiViewOf, type AnnualZiwei } from "./ziwei";
import { annualCrossOf, crossAreaPath, isCrossPath, CROSS_GLANCE_PATH, CROSS_PHRASE, type AnnualCross, type CrossArea, type CrossRelation } from "./cross";
import { fillZiweiFrame, ziweiDict, type ZiweiDict } from "./ziweiDict";
import { isDirective, type PrincipleEntry, type PrincipleFrame, type PrincipleLine } from "./principle";
import { ELEMENT_EASY, ELEMENT_KO, cycleLine, hanKo, type AnnualMyeongri, type DayunState, type FillBody, type FillKind, type FillRow, type FillSource, type MyeongriCycle } from "./myeongri";
import { NAMING_RULE, baseIdOf, elementKey, fillMyeongriFrame, myeongriDict, myeongriSupplement, type ImageCell, type MyeongriDict, type MyeongriKind } from "./myeongriDict";
import { ANNUAL_STEPS, type AnnualStepId } from "./annualSlots";
import { PALACE_NAMES, STAR_NAMES, type MajorStarId } from "../../ziwei/ids";
import { SAJU_FOUNDATION_KNOWLEDGE } from "../../report-knowledge/sajuFoundationKnowledge";

/**
 * R-2: annual-brief-8 = 칸 계약에서 glance.lead · glance.monthLead를 뺌(LAY-1 정할 것 4).
 * R-2.1: annual-brief-9 = 칸마다 문장 틀 지시를 뺌(첫머리 틀 · 성향 말 꼴 · 「같은 틀 n번까지」 · 「올해 바탕 ○○운」 · % 금지 꼬리 — % 금지는 작가 지시 한 곳) ·
 *  성향은 정답지 표 문구 대신 쉬운 말 한 구절(how.easySayOf) · 3장 별 칸에 사화 사전 단위 없음(별 뜻 · 별 × 궁 · 별 모습 · 별 그늘) · 머리에 원래 상황 말 ·
 *  상황 낱말 거르기(situationWordMiss — 재료 고르는 층) · 9장 고르기(친구 차이 · MBTI 엇갈림 먼저 — how.ts) · 나의 한 줄 응원 칸(line.cheer) · 올해 · 달 신살 · 귀인 표시 재료(periodMarks).
 * R-2.3: annual-brief-10 = 답의 카드를 12 · 13장에 나눔(12장 fate = 그 카드 그 방향 뜻만 · 그 영역 칸은 13장 line.lead 칸 — INTERP-01 §39 · §41) ·
 *  십성 · 일간 뜻 단위에서 이름 짓는 규칙(생 · 극 · 음양 같음/다름 · 음의/양의)을 넘기지 않음(foundation 정의를 잘라 하는 일 뜻만 · 명리 사전 「왜」는 규칙 문장을 건너뜀 — myeongriDict NAMING_RULE, INTERP-01 §40).
 */
export const ANNUAL_BRIEF_VERSION = "annual-brief-10" as const;

// ---------- 입력 ----------
export type BriefJob = "employee" | "job_seeker" | "student" | "business" | "freelancer" | "other";
export type BriefLove = "single" | "dating" | "married";
/** 상황(SELECT §6 — 입력 흐름의 userContext에서 읽는다. 모르면 null — 신년운 브리프는 null이면 만들지 않는다, SELECT-02 §1). */
export type BriefSituation = { readonly job: BriefJob | null; readonly love: BriefLove | null };
/** 입력 흐름(reportInputTypes JOB_STATUSES · RELATIONSHIP_STATUSES) → 재료 조건 낱말(schema.ts V2_JOB 주석 · brief/design/annual.ts WORK_KEY · LOVE_KEY와 같은 모음). 빈 값 · 모르는 값은 null. */
export function situationFromInput(jobStatus: string, relationshipStatus: string): BriefSituation {
  const JOB: Readonly<Record<string, BriefJob>> = { student: "student", job_seeker: "job_seeker", employee: "employee", freelancer: "freelancer", self_employed: "business", business_owner: "business", homemaker: "other", unemployed: "other", other: "other" };
  const LOVE: Readonly<Record<string, BriefLove>> = { single: "single", some: "single", dating: "dating", marriage_preparing: "dating", married: "married" };
  return { job: JOB[jobStatus] ?? null, love: LOVE[relationshipStatus] ?? null };
}
/** 주문서 원래 말(src/app/report/new 주문서 표 — 고객이 고른 말 그대로). 브리프 머리에 적는다(R-2.1 — 거르기는 6 · 3갈래 그대로). */
export const RAW_SITUATION_KO = {
  job: { student: "학생", job_seeker: "취준생", employee: "직장인", freelancer: "프리랜서", self_employed: "자영업", business_owner: "사업가", homemaker: "주부", unemployed: "무직", other: "기타" } as Readonly<Record<string, string>>,
  love: { single: "솔로", some: "썸", dating: "연애 중", marriage_preparing: "결혼 준비", married: "기혼" } as Readonly<Record<string, string>>,
};
export const SITUATION_KO = {
  job: { employee: "직장인", job_seeker: "구직", student: "학생", business: "자영업 · 사업", freelancer: "프리랜서", other: "그 밖" } as Readonly<Record<BriefJob, string>>,
  love: { single: "솔로", dating: "연애 중", married: "기혼" } as Readonly<Record<BriefLove, string>>,
};

export type BriefInput = {
  /** 책 열쇠 — 「annual:P1:2027」(fixture spec 꼴). 돌려 고르기 씨앗. */
  readonly key: string;
  readonly callName: string;
  readonly fortune: Fortune;
  readonly situation: BriefSituation;
  readonly measure: readonly MeasureRow[];
  /** INT-5: 발행 때 고정한 렌즈(lens.ts — 성향마다 갈래 · 값 · 입력 MBTI). 없으면 측정 줄에서(lensOfRows — MBTI 모름). */
  readonly lens?: AnnualLens;
  readonly tarot: TarotDraw;
  /** 나의 한 줄(annualInput.ts parseAnnualInput이 거른 값 — SELECT-02 §2). */
  readonly line: AnnualLine;
  /** 3장 자미 값(INT-2 — 발행 때 고정한 AnnualZiwei. 출생 시간 없음이면 hasChart false). */
  readonly ziwei: AnnualZiwei;
  /** 2장 명리 값(INT-3 — 발행 때 고정한 AnnualMyeongri: 대운 · 세운 × 대운 · 조후 · 오행 판정 · 채움 판정). */
  readonly myeongri: AnnualMyeongri;
  /** ORD-1(선택): 임의 기준(정오) 책(결과지 isNoonSheet) — 2장 원국 · 지금 10년 · 채움 칸의 계산 값 끝에 「가정」 꼬리(작가가 확정처럼 쓰지 않게). */
  readonly assumed?: boolean;
  /** R-2.1(선택): 주문서 원래 값(jobStatus · relationshipStatus 코드) — 브리프 머리에 원래 말로 적는다. 없으면 6 · 3갈래 말. */
  readonly raw?: { readonly jobStatus: string; readonly relationshipStatus: string };
};
export const UNKNOWN_SITUATION = "상황 모름 — 신년운 브리프를 만들지 않아요(SELECT-02 §1: 일 상태 · 연애 상태 필수)";

// ---------- 7 · 8 · 9장(SELECT-02 §2.2 · §3) ----------
/** 영역 → 운명 카드 칸(SELECT-02 §3 표). 변화는 올해(year). */
export const AREA_CARD_FIELD: Readonly<Record<AreaId, TarotField>> = { work: "work", money: "money", love: "love", people: "relationships", condition: "condition", change: "year" };
/** 7장 답의 결(SELECT-02 §2.2-1): 고민 = 언제 · 무엇을 조심, 소망 = 언제 · 무엇부터. */
export const ASK_AS: Readonly<Record<AnnualLine["kind"], string>> = { 고민: "언제 · 무엇을 조심", 소망: "언제 · 무엇부터" };
/** 의료 · 법률 · 투자 결정을 묻는 한 줄(SELECT-02 §2.1 · MATERIALS-03 §1 4층). */
export const DECISION_ONLY = "흐름 · 시기만(4층 — 지시 없음)";
/** 재료 없이 쓰는 칸의 need 머리(빈 칸 검사에서 뺀다). */
export const NEED = { calc: "계산 값만", months: "달 카드에서", guide: "고정 안내", topMeaning: "가장 센 운의 뜻" } as const;
export type BriefRecall = { readonly quarter: number; readonly label: string; readonly months: readonly string[] };
/** 9장 다시 부르기(SELECT-02 §2.2-3): 화면과 같은 분기 자르기(quarterCuts) 가운데 그 영역 좋은 달이 처음 든 분기. 좋은 달이 없거나 위기 낱말이면 없음. */
export function recallOf(monthLabels: readonly string[], bestLabels: readonly string[], crisis: boolean): BriefRecall | null {
  if (crisis || !bestLabels.length) return null;
  const cuts = quarterCuts(monthLabels.length), qi = cuts.findIndex(([a, b]) => monthLabels.slice(a, b).some(l => bestLabels.includes(l)));
  if (qi < 0) return null;
  const ms = monthLabels.slice(cuts[qi][0], cuts[qi][1]);
  return { quarter: qi, label: `${ms[0]} ~ ${ms.at(-1)!}`, months: ms.filter(l => bestLabels.includes(l)) };
}

// ---------- 재료 한 줄(v2 · knowledge-v5) ----------
/** ZW = 자미 원리 사전(INT-2 — knowledge-v5/ziwei 어댑터 + 보충 파일, ziweiDict.ts). */
/** INT-5 「어떻게」 재료 줄: MB = MBTI(프로필 signals · shadows · mbti-strengths · annual-mbti) · DM = 일간 · ZM = 명궁 주성(how.ts — 지식 DB 그대로). */
type Row = "P1" | "P1s" | "P2" | "P3" | "P4" | "M6" | "C1" | "R1" | "T1" | "KV5" | "ZW" | "MR" | "MB" | "DM" | "ZM";
export const HOW_ROWS: ReadonlySet<string> = new Set(["MB", "DM", "ZM"]);
type Src = {
  readonly id: string; readonly row: Row; readonly key: string; readonly kind: V2Kind; readonly domain: string; readonly seat?: string;
  readonly text: string; readonly requires: V2Requires; readonly legacy: boolean; readonly source: readonly string[];
};
const ANY: V2Requires = { relationship: "any", children: "any", job: "any" };
const fromV2 = (u: V2Unit, row: Row): Src => ({ id: u.id, row, key: u.key, kind: u.kind, domain: u.domain, seat: u.seat, text: u.text, requires: u.requires, legacy: false, source: u.source });

type TgpScene = { readonly text: string; readonly requires: { readonly relationship: string; readonly children: string; readonly job: string } };
type TgpEntry = { readonly tenGod: TenGod; readonly year: { readonly meaning: string; readonly scenes: readonly TgpScene[] }; readonly month: { readonly meaning: string; readonly scenes: readonly TgpScene[] }; readonly sources: readonly string[] };
/** knowledge-v5 옛 요구(job employed · business · student) → v2 낱말. children has는 모르는 값이라 쓰지 않는다(어긋남으로 둔다). */
const kv5Requires = (r: TgpScene["requires"]): V2Requires | null => {
  if (r.children === "has") return null;
  const job = ({ any: "any", employed: "employee", business: "business", student: "student" } as Record<string, V2Requires["job"]>)[r.job];
  return job ? { relationship: r.relationship as V2Requires["relationship"], children: "any", job } : null;
};
const FOUNDATION_KEY: Readonly<Record<TenGod, string>> = { 比肩: "bijian", 劫財: "jie_cai", 食神: "shi_shen", 傷官: "shang_guan", 偏財: "pian_cai", 正財: "zheng_cai", 偏官: "qi_sha", 正官: "zheng_guan", 偏印: "pian_yin", 正印: "zheng_yin" };

type Pool = { readonly all: readonly Src[]; readonly byRowKey: ReadonlyMap<string, readonly Src[]> };
/** R-2.3(INTERP-01 §40): 해 뜻 첫 마디가 이름 짓는 규칙이면(「나와 같은 오행이지만 음양이 달라, 내 것을 나눠 …」 — 劫財) 그 마디를 잘라 하는 일 뜻만 넘긴다(데이터는 그대로). */
export const cutNamingClause = (t: string): string => { const i = t.indexOf(", "); return i > 0 && !/[.?!]/.test(t.slice(0, i)) && NAMING_RULE.test(t.slice(0, i)) ? t.slice(i + 2) : t; };
let pool: Pool | null = null;
/** 고르는 데 쓰는 모든 단위: v2 재료(P1 · P1s · P2 · P3 · P4 · M6 · C1 · R1) + 십성 뜻(knowledge-v5 foundation · ten-god-period) + 옛 장면(ten-god-period 해 · 달 장면). */
export function briefPool(): Pool {
  if (pool) return pool;
  const m = materials(), out: Src[] = [];
  for (const row of ["P1", "P1s", "P2", "P3", "P4", "M6", "C1", "R1"] as const) for (const u of m.byRow[row]) out.push(fromV2(u, row));
  for (const tg of Object.keys(FOUNDATION_KEY) as TenGod[]) {
    const f = SAJU_FOUNDATION_KNOWLEDGE.find(x => x.id === `foundation:ten_god:${FOUNDATION_KEY[tg]}`) as unknown as { id: string; labelKo: string; definition: { text: string }; editorial?: { positive?: string } } | undefined;
    // R-2.3(INTERP-01 §40): 정의(「일간이 생하는 오행이며 음양이 같은 관계이다」 — 이름 짓는 규칙)는 넘기지 않고 하는 일 뜻(editorial.positive)만. 하는 일 뜻이 없으면 규칙만 남아 단위를 만들지 않는다.
    const does = f?.editorial?.positive?.trim();
    if (f && does) out.push({ id: f.id, row: "KV5", key: tg, kind: "뜻", domain: "common", text: `${f.labelKo} — ${does}`, requires: ANY, legacy: false, source: [f.id] });
  }
  for (const e of (tgpFile as { entries: readonly TgpEntry[] }).entries) {
    out.push({ id: `kv5.tgp.${e.tenGod}.year.mean`, row: "KV5", key: e.tenGod, kind: "뜻", domain: "common", text: cutNamingClause(e.year.meaning), requires: ANY, legacy: true, source: [...e.sources] });
    for (const per of ["year", "month"] as const) e[per].scenes.forEach((s, i) => {
      const r = kv5Requires(s.requires);
      if (r) out.push({ id: `kv5.tgp.${e.tenGod}.${per}.${i + 1}`, row: "KV5", key: e.tenGod, kind: "장면", domain: "common", text: s.text, requires: r, legacy: true, source: [...e.sources] });
    });
  }
  const byRowKey = new Map<string, Src[]>();
  for (const u of out) { const k = `${u.row}|${u.key}`; byRowKey.set(k, [...(byRowKey.get(k) ?? []), u]); }
  pool = { all: out, byRowKey };
  return pool;
}
const unitsOf = (row: Row, key: string): readonly Src[] => briefPool().byRowKey.get(`${row}|${key}`) ?? [];

// ---------- 상황 맞춤 ----------
export type CondTier = 0 | 1;
/** 0 = 입력 상황에 맞는 조건 단위 · 1 = 조건 없는 단위 · null = 어긋남(쓰지 않는다). 상황을 모르면 조건 단위는 모두 어긋남. */
export function condTier(r: V2Requires, s: BriefSituation): CondTier | null {
  if (r.children !== "any") return null;
  let matched = false;
  if (r.job !== "any") { if (!s.job || r.job !== s.job) return null; matched = true; }
  if (r.relationship !== "any") {
    const ok = r.relationship === "unmarried" ? s.love === "single" || s.love === "dating" : !!s.love && r.relationship === s.love;
    if (!ok) return null; matched = true;
  }
  return matched ? 0 : 1;
}
export const COND_KO = ["맞는 조건", "조건 없음", "옛 장면"] as const;

// ---------- 영역 → 재료 domain(SELECT §2 아래 목록 — 코드와 대조해 확정) ----------
/** 일·학업 → work · study(학생이면 study 먼저), 돈 → money, 사랑·인연 → love · marriage(조건이 맞을 때만), 사람·관계 → relationships, 컨디션 → condition, 변화 → change · alone. */
export function areaDomains(a: AreaId, s: BriefSituation): readonly string[] {
  switch (a) {
    case "work": return s.job === "student" ? ["study", "work"] : ["work", "study"];
    case "money": return ["money"];
    case "love": return ["love", "marriage"];
    case "people": return ["relationships"];
    case "condition": return ["condition"];
    case "change": return ["change", "alone"];
  }
}

// ---------- 생활 장면(SELECT-02 §5-1) ----------
/** 생활 장면 꼴: 솔로 조건 결혼(marriage) domain 단위 가운데 집 · 독립 · 살림 이야기(MAT-3 예: 솔로 유나 사랑 카드의 「집을 알아볼 때 …」). 기혼 · 연애 중 결혼 단위는 둘의 이야기라 사랑 재료 그대로. */
export const LIFE_SCENE = /집을 (알아|구하|고르|나눠)|집값|자취|작은 집|내 공간|월세|보증금|주거비|집주인|살 집|지낼 집|지내는 집|살아 보기|생활 무대|자립/;
export const isLifeScene = (u: { readonly domain: string; readonly requires: V2Requires; readonly text: string }): boolean =>
  u.domain === "marriage" && (u.requires.relationship === "single" || u.requires.relationship === "unmarried") && LIFE_SCENE.test(u.text);
/** 고를 때 보는 영역 domain: 생활 장면은 변화(change). */
export const domainOf = (u: { readonly domain: string; readonly requires: V2Requires; readonly text: string }): string => (isLifeScene(u) ? "change" : u.domain);

// ---------- 출력 ----------
export type BriefWhy = {
  /** 이 단위를 부른 신호(근거 줄 그대로) 또는 값(측정 면 · 카드). */
  readonly signal: string;
  /** 신호 순위(0 = 그 칸에서 가장 두드러진 신호). */
  readonly rank: number;
  readonly cond: (typeof COND_KO)[number];
  /** 같은 순위 후보 수(돌려 고른 후보 — 1이면 돌림 없음). */
  readonly ties: number;
  /** 재료 열쇠(같은 신호 = 같은 열쇠 — 책 안에서 「영역|종류」가 겹치면 안 된다). */
  readonly key: string;
  /** 관계(P2) 신호가 닿은 자리(그 자리 단위만 쓴다 — 해 볼 것 검사가 쓴다). */
  readonly seats?: readonly string[];
};
export type BriefUnit = { readonly id: string; readonly row: Row; readonly kind: V2Kind; readonly domain: string; readonly text: string; readonly legacy: boolean; readonly why: BriefWhy };
/** 신호 묶음(SELECT-02 §5-2 — 한 문단 = 신호 하나): 칸 안 단위를 신호별로, 처음 나온 차례대로. units도 이 차례다. */
export type BriefGroup = { readonly signal: string; readonly key: string; readonly ids: readonly string[] };
/** 영역 카드 · 7장이 본 재료 열쇠(닿은 신호 → 세운 십성 → 상황 P1s, 관계는 닿은 자리) — 해 볼 것 검사가 「그 영역 쓰는 법이 남았는지」를 다시 본다. */
export type BriefKey = { readonly key: string; readonly signal: string; readonly seats?: readonly string[] };
export type BriefSlot = { readonly path: string; readonly section: string; readonly need: string; readonly units: readonly BriefUnit[]; readonly groups: readonly BriefGroup[]; readonly keys?: readonly BriefKey[] };
/** 7장 계산 값(SELECT-02 §2.2-1): 한 줄(가린 뒤 글 — 화면은 자기 칸에 글자 그대로, 생성 문장 안에 넣지 않는다) · 영역 세기 · 좋은 달 · 쉬어 갈 달 · 닿는 신호 · 8장 카드 칸 · 9장 다시 부를 분기. */
export type BriefLineCalc = {
  readonly kind: AnnualLine["kind"]; readonly text: string; readonly area: AreaId; readonly areaName: string; readonly areaFrom: AnnualLine["areaFrom"];
  readonly level: string; readonly n: number; readonly quiet: boolean; readonly bestLabel: string; readonly bestMonths: readonly string[];
  /** 쉬어 갈 달 — 책 전체의 쉬어 갈 달(영역마다 따로 세지 않는다). */
  readonly restMonths: readonly string[];
  readonly signals: readonly string[]; readonly lucks: readonly string[];
  readonly askAs: string; readonly crisis: boolean; readonly decision: Decision | null; readonly masked: readonly Masked[];
  readonly cardField: TarotField; readonly recall: BriefRecall | null;
};
export type BriefLuck = { readonly id: string; readonly name: string; readonly basis: string; readonly level: string; readonly n: number; readonly lines: readonly string[] };
export type BriefMonth = {
  readonly key: string; readonly label: string; readonly term: string; readonly ganji: string; readonly ganjiKo: string; readonly stemGod: string; readonly branchGod: string;
  readonly lucks: readonly BriefLuck[]; readonly top: readonly string[]; readonly good: number; readonly rest: number;
  readonly areas: Readonly<Record<AreaId, string>>; readonly signals: readonly string[]; readonly best: boolean; readonly restMonth: boolean;
  /** R-2.1 넓힌 신살 · 귀인(periodMarks — 보기만, 운 세기 밖) 가운데 핵심 묶음만 · 2개까지(coreMarksOf): 「원진살(미(未) ↔ 일지 축(丑))」. */
  readonly marks: readonly string[];
};
export type AnnualBrief = {
  readonly version: typeof ANNUAL_BRIEF_VERSION; readonly key: string; readonly seed: number; readonly callName: string;
  /** label = 6 · 3갈래 말 · raw = 주문서 원래 말(R-2.1 — 「썸」 · 「결혼 준비」 · 「주부」 …, 입력이 없으면 label과 같은 말). */
  readonly situation: BriefSituation & { readonly label: string; readonly raw: { readonly job: string; readonly love: string } };
  /** 1층 계산 값(단정해서 쓴다 — MATERIALS-03 §1). */
  readonly calc: {
    readonly year: number; readonly ganji: string; readonly ganjiKo: string; readonly term: string; readonly startKst: string;
    readonly stemGod: string; readonly branchGod: string;
    readonly top: readonly BriefLuck[]; readonly lucks: readonly BriefLuck[];
    readonly best: readonly string[]; readonly rest: readonly string[];
    readonly areas: readonly { readonly id: AreaId; readonly name: string; readonly level: string; readonly n: number; readonly bestLabel: string; readonly bestMonths: readonly string[]; readonly lucks: readonly string[]; readonly signals: readonly string[] }[];
    readonly months: readonly BriefMonth[];
    readonly yearSignals: readonly string[];
    /** R-2.1 올해 넓힌 신살 · 귀인(운 세기 밖 — 핵심 묶음만, coreMarksOf) · 이 책 브리프에 나온 신살 · 귀인의 뜻 한 줄(knowledge-v5 쉬운 이름 — 이름 → 뜻). */
    readonly yearMarks: readonly string[]; readonly markMeanings: Readonly<Record<string, string>>;
    readonly traits: readonly { readonly facet: string; readonly name: string; readonly desc: string; readonly branch: string; readonly me: number | null; readonly friend: number | null; readonly basis: string | null; readonly from: string; readonly gap: { readonly points: number; readonly friendHigher: boolean } | null;
      /** INT-5.1: 본문 세기 말(% 없이) · 친구 차이 한 줄(10점 미만 similar = 풀이 없음 · more/less = 사실 한 줄) · 차이 점수(비교 표 몫). */
      readonly say: string; readonly band: string | null; readonly friendSay: "similar" | "more" | "less" | null; readonly friendPoints: number | null }[];
    /** INT-5 「어떻게」(how.ts — 화면 · 검사와 같은 계획): 정답지 값(근거 차례) · 결합 쌍 · 13장 쌍 · 3장 「네 별 × 내 결」. */
    readonly how: BriefHowCalc;
    readonly tarot: { readonly n: number; readonly ko: string; readonly en: string; readonly roman: string; readonly reversed: boolean; readonly words: readonly string[] };
    /** 그해 가장 센 쉬어 갈 신호(위로 한 줄 — SELECT-02 §4). 없으면 null(가장 센 운의 뜻으로). */
    readonly restSignal: { readonly text: string; readonly key: string } | null;
    readonly line: BriefLineCalc;
    /** 3장 자미 계산 값(단정해서 쓴다): 그해 사화 4(별 · 떨어진 궁 · 영역) · 유년 명궁 · 대한. 출생 시간 없음이면 궁 값 없음. */
    readonly ziwei: BriefZiweiCalc;
    /** 2장 명리 계산 값(INT-3 — 단정해서 쓴다): 일간 · 계절 · 오행 판정 · 조후 · 지금 10년 · 닿는 자리 · 채움 판정(엔진 값만 — 개수 규칙과 다른 곳은 보고용). */
    readonly myeongri: BriefMyeongriCalc;
    /** 명리 × 자미 결합(INT-4 — cross.ts 판정 그대로): 결합 쌍(영역 · 관계 · 명리 근거 · 자미 근거) · 1장 한 줄 영역. 출생 시간 없음 = 결합 없음. */
    readonly cross: BriefCrossCalc;
  };
  readonly slots: readonly BriefSlot[];
};
/** INT-5 「어떻게」 계산 값(글에 쓰는 값 — 근거 줄 그대로). */
/** pole = 그 쪽의 쉬운 말 한 구절(R-2.1 — how.POLE_EASY · 정답지 표 문구가 아님). */
export type BriefHowAxis = { readonly dim: string; readonly name: string; readonly side: string; readonly pole: string; readonly source: string; readonly basis: string; readonly word: string; readonly against: string | null;
  /** INT-5.1: 본문 근거 말(측정 = 그 성향 양끝 말 + 세기 말 · % 없음 · 정답지 차원 말로 바꾸지 않음) · 측정 세기. */
  readonly say: string; readonly band: string | null; readonly measured: boolean };
export type BriefHowCalc = {
  readonly mbti: string | null; readonly dayMaster: string; readonly stars: readonly string[];
  readonly values: readonly BriefHowAxis[];
  readonly pairs: readonly { readonly area: AreaId; readonly what: string; readonly whatWord: string; readonly how: BriefHowAxis; readonly because: string }[];
  readonly single: readonly { readonly area: AreaId; readonly why: string }[];
  readonly line: { readonly area: AreaId; readonly how: BriefHowAxis; readonly stars: readonly string[]; readonly because: string } | null;
  readonly mine: readonly { readonly mutagen: string; readonly star: string; readonly dim: string; readonly name: string; readonly starPole: string; readonly how: BriefHowAxis; readonly because: string }[];
  readonly self: string | null;
};
/** 결합 쌍(INTERP-01 §18): 근거 A(명리 — 운 이름 · 세기 · 좋은 달) · 근거 B(자미 — 사화 · 별 · 궁) · 영역 · 관계. */
export type BriefCrossPair = {
  readonly area: AreaId; readonly name: string; readonly relation: CrossRelation; readonly phrase: string;
  readonly myeongri: { readonly level: string; readonly lucks: readonly string[]; readonly bestLabel: string; readonly bestMonths: readonly string[] };
  readonly ziwei: readonly { readonly mutagenKo: string; readonly mutagenEasy: string; readonly starKo: string; readonly palaceKo: string }[];
  /** 그 영역 궁에 있으나 관계를 만들지 않은 사화(글에 쓰지 않음 — 3장 몫). */
  readonly others: readonly string[];
  /** 겹침과 화기가 한 영역에 함께(INT-4.1): 1장 한 줄에서 뺌 · 5장은 겹침 그대로 화기도 함께 말함(gi — 「화기 거문(관록궁)」). */
  readonly mixed: boolean;
  readonly gi: readonly { readonly mutagenKo: string; readonly mutagenEasy: string; readonly starKo: string; readonly palaceKo: string }[];
  /** 결합 칸 사전 모습을 어디서 찾았나(검사 · 조합 감사용 — 글에 쓰지 않음): 명리 = 그 영역에 닿은 신호의 사전 항목(관계는 자리 칸도) · 자미 = 첫 사화의 별 × 궁 칸 → 궁 → 별 → 사화. */
  readonly looks: { readonly mr: CrossLookFrom; readonly zw: CrossLookFrom };
};
/** 찾은 곳 하나 = 사전 항목(id) · 모습 수 · 그때 남은(안 쓴 · 시키지 않는) 모습 수. why: 고름 · 조용(닿은 신호 없음) · 빈칸(찾은 곳 모두 모습 0 — 사전 빈칸) · 다 쓰임(모습은 있으나 앞 칸에서 다 씀 · 시키는 꼴뿐). */
export type CrossLookFrom = { readonly tried: readonly { readonly id: string; readonly looks: number; readonly left: number }[]; readonly got: string | null; readonly why: "고름" | "조용" | "빈칸" | "다 쓰임" };
export type BriefCrossCalc = { readonly hasChart: boolean; readonly glance: AreaId | null; readonly pairs: readonly BriefCrossPair[] };
export type BriefZiweiCalc = {
  readonly year: number; readonly stem: string; readonly branch: string; readonly hasChart: boolean; readonly basis: string;
  readonly rows: readonly { readonly mutagen: string; readonly mutagenKo: string; readonly mutagenEasy: string; readonly star: string; readonly starKo: string; readonly starEasy: string; readonly palaceKo: string | null; readonly palaceEasy: string | null; readonly areaName: string | null }[];
  readonly life: { readonly palaceKo: string; readonly easy: string; readonly branch: string } | null;
  readonly decadal: { readonly palaceKo: string; readonly startYear: number; readonly endYear: number } | null;
};

// ---------- 고르기 ----------
type Cand = { readonly u: Src; readonly rank: number; readonly tier: 0 | 1 | 2; readonly dom: number; readonly sig: string; readonly sigKey: string; readonly seats?: readonly string[] };
type Book = {
  readonly key: string; readonly sit: BriefSituation;
  readonly used: Set<string>;
  /** 재료 열쇠(신호) → 이미 쓴 「영역|종류」. */
  readonly sigUse: Map<string, Set<string>>;
  /** 절 → 쓰는 법을 이미 씀. */
  readonly useIn: Set<string>;
};
const h = (b: Book, id: string) => hash32(`${b.key}#${id}`);
const tierOf = (u: Src, s: BriefSituation): 0 | 1 | 2 | null => {
  const t = condTier(u.requires, s);
  if (t === null) return null;
  // R-2.1 상황 낱말(situationWords): 조건 없는 쪽의 글이 입력 상황 밖 생활 낱말(퇴근 · 클라이언트 · 배우자 …)을 담으면 고르지 않는다.
  if (situationUnitMiss(u, s)) return null;
  if (u.legacy) return 2;
  if (u.domain === "marriage" && t !== 0) return null;
  return t;
};
/** 후보에서 n개: (신호 순위 · 영역 차례 · 조건 차례 · 씨앗) 순 — 「같은 키(신호 × 영역) 안에서」 맞는 조건 → 조건 없음 → 옛 장면(§3). 같은 단위 · 같은 신호의 같은 「영역|종류」 · 한 절의 두 번째 쓰는 법은 건너뛴다.
 *  perSig = 한 신호(신호 이름)에서 고르는 수 상한. domFirst = 영역 차례를 신호 순위보다 먼저(영역 카드 · 7장의 첫 장면). */
function take(b: Book, section: string, cands: readonly Cand[], n: number, perSig = n, domFirst = false): BriefUnit[] {
  const ok = (c: Cand) => !b.used.has(c.u.id) && !(b.sigUse.get(c.sigKey)?.has(`${c.u.domain}|${c.u.kind}`)) && !(c.u.kind === "쓰는 법" && b.useIn.has(section));
  const order = [...cands].sort((x, y) => (domFirst ? x.dom - y.dom : 0) || x.rank - y.rank || x.dom - y.dom || x.tier - y.tier || h(b, x.u.id) - h(b, y.u.id));
  const out: BriefUnit[] = [], perSigCount = new Map<string, number>();
  for (const c of order) {
    if (out.length >= n) break;
    if (!ok(c) || (perSigCount.get(c.sig) ?? 0) >= perSig) continue;
    const ties = order.filter(x => x.rank === c.rank && x.tier === c.tier && x.dom === c.dom && ok(x)).length;
    b.used.add(c.u.id);
    b.sigUse.set(c.sigKey, new Set([...(b.sigUse.get(c.sigKey) ?? []), `${c.u.domain}|${c.u.kind}`]));
    if (c.u.kind === "쓰는 법") b.useIn.add(section);
    perSigCount.set(c.sig, (perSigCount.get(c.sig) ?? 0) + 1);
    out.push({ id: c.u.id, row: c.u.row, kind: c.u.kind, domain: c.u.domain, text: c.u.text, legacy: c.u.legacy, why: { signal: c.sig, rank: c.rank, cond: COND_KO[c.tier], ties, key: c.sigKey, ...(c.seats ? { seats: c.seats } : {}) } });
  }
  return out;
}

/** 신호 하나의 재료 후보(종류 · 영역으로 거름 — 영역은 domainOf: 생활 장면 = 변화). dom = 영역 차례(prefer 목록 안 순서, 밖이면 뒤 · 생활 장면은 그 영역 장면 뒤). */
function sigCands(b: Book, s: Signal, rank: number, kinds: readonly V2Kind[], domains: readonly string[] | null, prefer: readonly string[] = []): Cand[] {
  const rows: Row[] = s.ref.row === "P1" ? ["P1", "KV5"] : [s.ref.row];
  const out: Cand[] = [];
  for (const row of rows) for (const u of unitsOf(row, s.ref.key)) {
    if (!kinds.includes(u.kind)) continue;
    if (u.row === "KV5" && u.kind === "뜻") continue; // 십성 뜻은 따로(meaningOf)
    if (domains && u.legacy) continue; // 옛 장면은 영역이 없어 영역 칸에 쓰지 않는다
    const d = domainOf(u);
    if (domains && !domains.includes(d)) continue;
    if (u.row === "P2" && u.seat && !s.ref.seats.includes(u.seat as never)) continue;
    const tier = tierOf(u, b.sit); if (tier === null) continue;
    const di = (domains ?? prefer).indexOf(d);
    out.push({ u, rank, tier, dom: isLifeScene(u) ? 8 : di < 0 ? 9 : di, sig: s.text, sigKey: `${s.ref.row}|${s.ref.key}`, ...(s.ref.row === "P2" ? { seats: s.ref.seats } : {}) });
  }
  return out;
}
/** 신호의 뜻 후보: 십성 = knowledge-v5(foundation 먼저 · ten-god-period 해 뜻), 관계 = P2 그 자리 뜻, 신살 = P3 뜻, 12운성 = P4 뜻. */
function meaningCands(b: Book, s: Signal, rank: number): Cand[] {
  if (s.kind === "saeng") return [];
  const us = s.ref.row === "P1" ? unitsOf("KV5", s.ref.key).filter(u => u.kind === "뜻") : unitsOf(s.ref.row, s.ref.key).filter(u => u.kind === "뜻" && (s.ref.row !== "P2" || !u.seat || s.ref.seats.includes(u.seat as never)));
  return us.map(u => ({ u, rank, tier: 1 as const, dom: u.id.startsWith("foundation:") ? 0 : 1, sig: s.text, sigKey: `${s.ref.row}|${s.ref.key}` }));
}
/** 지금 맥락(C1): 신호 열쇠 × 상황(맞는 조건 먼저, 없으면 공통). */
function contextCands(b: Book, s: Signal, rank: number): Cand[] {
  return unitsOf("C1", s.ref.key).flatMap(u => { const tier = tierOf(u, b.sit); return tier === null ? [] : [{ u, rank, tier, dom: 0, sig: s.text, sigKey: `C1|${s.ref.key}` }]; });
}
const groupOf = (tg: TenGod) => Object.entries(GROUP_GODS).find(([, gs]) => gs.includes(tg))![0];
const byPts = (ss: readonly Signal[]) => ss.map((s, i) => ({ s, i })).sort((a, b) => b.s.pts - a.s.pts || a.i - b.i).map(x => x.s);
/** 신호가 닿은 영역의 domain(영역 점수 순). */
const prefOf = (sit: BriefSituation, s: Signal): string[] =>
  [...new Set(Object.entries(s.areas).filter(([, v]) => (v ?? 0) > 0).sort((x, y) => (y[1] ?? 0) - (x[1] ?? 0)).flatMap(([a]) => areaDomains(a as AreaId, sit)))];
/** 큰 흐름 · 달 카드 후보(SELECT-02 §5-2): 그 신호가 닿은 영역의 domain에서(영역 없는 해 · 달 장면 — v2 P1 common 장면 먼저, 옛 장면은 그 뒤 — 은 그 신호의 뜻을 보여 주므로 영역 안으로 친다, SELECT-03 §3). 닿은 영역이 없는 신호(쉬어 갈 12운성 등)는 거르지 않는다.
 *  fallback이면 닿은 영역 밖 v2 단위(생활 장면 빼고)를 순위 +100으로 뒤에 붙인다(달 카드 · 해 볼 것이 비지 않게). */
function flowCands(b: Book, s: Signal, rank: number, kinds: readonly V2Kind[], fallback: boolean): Cand[] {
  const pref = prefOf(b.sit, s), all = sigCands(b, s, rank, kinds, null, pref);
  if (!pref.length) return all;
  const inArea = (c: Cand) => c.u.legacy || c.u.domain === "common" || pref.includes(domainOf(c.u));
  // 대안에서도 생활 장면은 뺀다(변화에 닿은 신호만 — SELECT-02 §5-1).
  return [...all.filter(inArea), ...(fallback ? all.filter(c => !inArea(c) && !isLifeScene(c.u)).map(c => ({ ...c, rank: c.rank + 100 })) : [])];
}
/** P1 신호 하나의 십성 묶음 상황 단위(P1s — P1 일 · 학업 장면은 십성마다 한 일 상태 조건뿐이라): 일·학업 · 돈 = 묶음@status:일 상태(돈은 그 열쇠의 money 단위 — SELECT-03 §3), 사랑·인연 = 묶음@love:연애 상태. 그 신호 이름으로 붙인다(한 문단 = 신호 하나). */
function p1sOf(b: Book, a: AreaId, s: Signal, rank: number, kind: V2Kind): Cand[] {
  if (s.ref.row !== "P1") return [];
  const g = groupOf(s.ref.key as TenGod), k = (a === "work" || a === "money") && b.sit.job ? `${g}@status:${b.sit.job}` : a === "love" && b.sit.love ? `${g}@love:${b.sit.love}` : null;
  if (!k) return [];
  const doms = areaDomains(a, b.sit);
  return unitsOf("P1s", k).filter(u => u.kind === kind && doms.includes(domainOf(u))).flatMap(u => {
    const t = tierOf(u, b.sit);
    return t === null ? [] : [{ u, rank, tier: t, dom: doms.indexOf(domainOf(u)), sig: s.text, sigKey: `P1s|${k}` }];
  });
}
/**
 * 영역 카드 · 7장 고르기(SELECT-02 §5-1 · §5-3). 신호마다 후보 = 그 신호의 그 영역 재료 + (P1 신호면) 그 십성 묶음의 상황 단위(P1s, 순위 +0.5).
 *  첫 장면(카드 결론) = 그 영역 첫 domain 먼저(일·학업은 일 — 학생이면 공부, 사랑·인연은 love), 같은 domain 안에서는 닿은 신호(영역 점수 순) → 세운 십성. 생활 장면은 첫 장면이 되지 않는다.
 *  나머지 장면은 아직 이 칸에 없는 신호에서 신호마다 1, need까지는 세운 십성으로 채운다.
 *  해 볼 것 = 첫 장면의 짝 → 첫 장면과 같은 재료 열쇠 → 같은 신호 → 같은 영역의 다른 신호(닿은 신호 → 세운 십성).
 *  그 영역 쓰는 법이 하나도 남지 않았을 때만(십성 쓰는 법은 alone 4 · money 7 · love 6처럼 얇다) 첫 장면 신호의 다른 영역 쓰는 법(그 신호가 닿은 영역 먼저) → 다른 신호의 다른 영역 쓰는 법.
 */
function pickArea(b: Book, sec: string, a: AreaId, base: readonly Signal[], gods: readonly Signal[], nScenes: number, need: number): { units: BriefUnit[]; keys: BriefKey[]; offTip: boolean } {
  const doms = areaDomains(a, b.sit);
  const cands = (ss: readonly Signal[], rank0: number, kind: V2Kind) => ss.flatMap((s, i) => [...sigCands(b, s, rank0 + i, [kind], doms), ...p1sOf(b, a, s, rank0 + i + 0.5, kind)]);
  const scB = cands(base, 0, "장면"), scG = cands(gods, 10, "장면");
  const scenes = take(b, sec, [...scB, ...scG].filter(c => !isLifeScene(c.u)), 1, 1, true);
  const seen = new Set(scenes.map(u => u.why.signal));
  const more = (cs: readonly Cand[], n: number, fresh: boolean) => {
    if (n <= 0) return;
    const got = take(b, sec, fresh ? cs.filter(c => !seen.has(c.sig)) : cs, n, 1);
    for (const u of got) seen.add(u.why.signal);
    scenes.push(...got);
  };
  more(scB, nScenes - scenes.length, true);
  more(scG, need - scenes.length, false);
  const first = scenes[0], pair = first ? `${first.id}.use` : "";
  // INT-5.1: 10장 영역 칸(areas.*)의 쓰는 법은 첫 장면 신호의 그 영역 쓰는 법 가운데 책 씨앗으로(같은 운 · 같은 영역 줄이 여럿이면 책마다 다른 줄) ·
  //  근거 없는 생활 · 건강 처방(먹는 시각 · 잠 · 운동 · 횟수 — useRules.isLifeRx)은 고르지 않는다. 7장(line)은 그대로(첫 장면 짝 먼저).
  const tenth = sec.startsWith("areas."), rxOk = (c: Cand) => !(tenth && isLifeRx(c.u.text));
  const useC = [...cands(base, 0, "쓰는 법"), ...cands(gods, 10, "쓰는 법")].filter(rxOk)
    .map(c => (!tenth && c.u.id === pair ? { ...c, rank: -2 } : !first ? c : c.sigKey === first.why.key ? { ...c, rank: -1 } : c.sig === first.why.signal ? { ...c, rank: -0.5 } : c));
  let tip = take(b, sec, useC, 1), offTip = false;
  if (first && !tip.length) {
    // 그 영역 밖: 첫 장면 신호 → 다른 신호(닿은 영역 먼저 · 생활 쓰는 법은 변화가 아니면 빼고 · 사랑이면 생활 빼고).
    const sigs = [...base, ...gods], firstSig = sigs.find(s => s.text === first.why.signal);
    const offOf = (s: Signal, rank: number) => flowCands(b, s, rank, ["쓰는 법"], true).filter(c => !c.u.legacy && !(isLifeScene(c.u) && a !== "change") && rxOk(c));
    const offC = [...(firstSig ? offOf(firstSig, 200) : []), ...sigs.filter(s => s !== firstSig).flatMap((s, i) => offOf(s, 400 + i))];
    tip = take(b, sec, offC, 1); offTip = tip.length > 0;
  }
  const keys = new Map<string, BriefKey>();
  for (const s of [...base, ...gods]) {
    const k = `${s.ref.row}|${s.ref.key}`;
    if (!keys.has(k)) keys.set(k, { key: k, signal: s.text, ...(s.ref.row === "P2" ? { seats: s.ref.seats } : {}) });
    for (const c of p1sOf(b, a, s, 0, "쓰는 법")) if (!keys.has(c.sigKey)) keys.set(c.sigKey, { key: c.sigKey, signal: s.text });
  }
  return { units: [...scenes, ...tip], keys: [...keys.values()], offTip };
}
/** 칸 안 단위를 신호별로 묶는다(처음 나온 차례 — 한 문단 = 신호 하나). */
function grouped(units: readonly BriefUnit[]): { units: BriefUnit[]; groups: BriefGroup[] } {
  const sigs = [...new Set(units.map(u => u.why.signal))];
  const ordered = sigs.flatMap(sg => units.filter(u => u.why.signal === sg));
  return { units: ordered, groups: sigs.map(sg => { const us = ordered.filter(u => u.why.signal === sg); return { signal: sg, key: us[0].why.key, ids: us.map(u => u.id) }; }) };
}

// ---------- 3장 올해 네 별(INT-2 · INTERP-01 판 2.2 §7 · §5.2) ----------
/** 출생 시간 없음 책에서 쓰지 않는 재료 문장: 궁 · 명반 낱말(사실 대조가 막는 말)과 궁을 가리키는 「칸 · 여기서」(그 사람의 칸을 모른다). */
export const ZIWEI_NO_TIME_SKIP = /명반|궁(?![리금])|칸|여기서|이곳/;
const ZW_COND = COND_KO[1];
/** 사전 한 문장 → 브리프 단위. key = 문장 출처(같은 문장 = 같은 열쇠 — 책에서 한 번). */
const zwUnit = (l: PrincipleLine, kind: V2Kind, signal: string, ties = 1): BriefUnit => ({ id: l.src, row: "ZW", kind, domain: "ziwei", text: l.text, legacy: false, why: { signal, rank: 0, cond: ZW_COND, ties, key: `ZW|${l.src}` } });
/**
 * 3장 칸 둘 묶음(장 머리 한 줄 · 사화 넷) — 자미 사전에서만 고른다. 같은 문장(재료 id)은 책에서 한 번.
 * INT-3(INTERP-01 §20 G1 · G2): 정의 되풀이를 없앤다 — 사화 뜻은 장 머리에 한 번(표 「쉬운 뜻」과 같은 자리), 사화마다 절은 원리 한 줄(사화 × 별 — 별 뜻이 재료) → 당신에게는(궁 — 쉬운 뜻은 계산 값) → 모습 → 그늘.
 *  장 머리: 그해 사화 규칙(뜻 · 모습) · 사화 넷의 뜻(신호 묶음 = 사화 하나) + 시간 있음이면 유년 명궁 틀(지금 맥락). 궁 뜻은 사전 정의가 아니라 계산 값(쉬운 뜻 · 예 — 자녀 단정 금지).
 *  사화마다: ① 별 뜻(원리 한 줄 재료) ② 시간 있음 — 그 사람 틀(지금 맥락) · 별 × 궁 칸 모습 1(INT-4.1 — 남은 칸 모습은 결합 칸 몫) ③ 별 모습 1 ④ 별 그늘 1. 궁 규칙 · 궁 뜻(정의)은 고르지 않는다(궁 쉬운 뜻은 표 · 계산 값).
 *  R-2.1(INTERP-01 §32): 별 칸에 사화 사전 단위(사화 모습 · 사화 그늘)를 주지 않는다 — 별 원리 한 줄(.why)이 사화 사전 문장에 기대 「사화 뜻 되풀이」로 걸렸다(사화 뜻은 장 머리 한 번). 그늘은 별 사전 그늘로.
 *  「남두 · 북두」 분류 낱말은 쓰지 않는다(별 뜻 원문에 있으면 칸 need에 적는다 — 낱말 검사가 막는다). 마무리 재료(시키는 문장)는 고르지 않는다(풀이 구간).
 */
export const ZIWEI_CLASS_WORD = /남두|북두/;
function pickZiwei(b: Book, z: AnnualZiwei, d: ZiweiDict, put: (path: string, section: string, need: string, units: readonly BriefUnit[]) => void): BriefZiweiCalc {
  const v = ziweiViewOf(z), known = v.hasChart;
  const ok = (l: PrincipleLine) => !b.used.has(l.src) && (known || !ZIWEI_NO_TIME_SKIP.test(l.text));
  const pick = (ls: readonly PrincipleLine[], n: number) => [...ls].filter(ok).sort((x, y) => h(b, x.src) - h(b, y.src)).slice(0, n);
  const take = (us: BriefUnit[]) => { for (const u of us) b.used.add(u.id); return us; };
  const frameLine = (e: PrincipleEntry, values: Record<string, string>): PrincipleLine => ({ text: fillZiweiFrame(e.forYou!, values), src: `${e.forYou!.src}@${Object.values(values).join("·")}` });
  const AREA_KO = Object.fromEntries(AREAS.map(a => [a.id, a.name])) as Record<AreaId, string>;
  const rule = (k: string) => d.rules.get(k)!;
  // 장 머리 한 줄: 사화 규칙 + 사화 넷의 뜻(여기서 한 번).
  const ym = rule("annual-mutagen"), sigY = `그해 사화 ${v.year} ${v.stem}年`;
  const head: BriefUnit[] = [zwUnit(ym.why!, "뜻", sigY), ...pick(ym.looks, 1).map(l => zwUnit(l, "강점", sigY))];
  for (const r of v.rows) { const me = d.mutagens.get(r.mutagen)!; if (me.why && ok(me.why)) head.push(zwUnit(me.why, "뜻", `${r.mutagenKo}(${r.mutagenEasy})`)); }
  if (known && v.life) {
    const yl = rule("annual-life"), sigL = `유년 명궁 ${v.life.ko}(${v.life.easy} — ${v.life.hint})`;
    // 궁 뜻은 사전 정의(「자녀궁은 자녀와의 인연 …」) 대신 계산 값(쉬운 뜻 · 예 — ANNUAL_PALACE_EASY)으로: 자녀 · 가족이 있다는 뜻으로 읽히지 않게(G2).
    head.push(zwUnit(frameLine(yl, { 궁: v.life.ko }), "지금 맥락", sigL));
  }
  put("ziwei.lead", "ziwei", known
    ? `그해 사화 규칙 뜻 · 모습 · 사화 넷의 뜻(장 머리에 한 번) + 유년 명궁 ${v.life?.ko ?? ""} 틀 — 궁 뜻은 쉬운 말로(${v.life ? `${v.life.easy} — ${v.life.hint}` : ""}) · 자녀 · 가족 단정 금지`
    : "그해 사화 규칙 뜻 · 모습 · 사화 넷의 뜻(장 머리에 한 번 — 출생 시간 없음: 궁 · 명반 낱말 없이)", take(head));
  // 사화 넷: 별 뜻(사화 × 별 — R-2.2: 원리 칸 없이 결론 · 해설이 쉬운 말로) → 당신에게는(궁) → 모습 → 그늘.
  for (const r of v.rows) {
    const se = d.stars.get(r.star as MajorStarId);
    const sigS = `${r.mutagenKo} × ${r.starKo}(${STAR_NAMES[r.star].easy})`;
    const us: BriefUnit[] = [];
    if (se?.why && ok(se.why)) us.push(zwUnit(se.why, "뜻", sigS));
    if (known && r.palace && se) {
      const sigC = `${r.starKo} × ${r.palaceKo}(${r.palaceEasy} — ${r.palaceHint})`;
      us.push(zwUnit(frameLine(se, { 별: r.starKo, 궁: r.palaceKo! }), "지금 맥락", sigC));
      const c = d.cell(r.star, r.palace);
      // INT-4.1: 칸 모습은 3장에서 1줄만 — 남은 줄은 5장 결합 칸의 자미 모습 재료(칸 → 궁 → 별 → 사화 차례).
      if (c) us.push(...pick(c.looks, 1).map(l => zwUnit(l, "강점", sigC)));
    }
    if (se) us.push(...pick(se.looks, 1).map(l => zwUnit(l, "강점", sigS)), ...pick(se.shade, 1).map(l => zwUnit(l, "조심", sigS)));
    const cls = se?.why && ZIWEI_CLASS_WORD.test(se.why.text) ? " · 별 뜻 원문의 「남두 · 북두」 분류 낱말은 빼고" : "";
    const sv = known
      ? `${r.mutagenKo} ${r.starKo} · ${r.palaceKo}(${r.palaceEasy} — ${r.palaceHint}${r.area ? ` → ${AREA_KO[r.area]}` : " — 영역 없음, 3장에서만"})${cls}`
      : `${r.mutagenKo} ${r.starKo}(출생 시간 없음 — 궁 · 명반 없음)${cls}`;
    // R-2.1: 별 사전이 없는 별(문곡 · 문창 같은 보조성)은 재료 0 — 계산 값만(사화 사전 단위로 채우지 않는다).
    put(`ziwei.stars.${r.mutagen}`, "ziwei", us.length ? sv : `${NEED.calc}(${sv})`, take(us));
  }
  return {
    year: v.year, stem: v.stem, branch: v.branch, hasChart: known, basis: `${z.basis.calcVersion} · 사화표 ${z.basis.mutagenTable}${z.basis.variantYear ? " · 학파 차이 있는 해" : " · 학파 차이 없는 해"}`,
    rows: v.rows.map(r => ({ mutagen: r.mutagen, mutagenKo: r.mutagenKo, mutagenEasy: r.mutagenEasy, star: r.star, starKo: r.starKo, starEasy: STAR_NAMES[r.star].easy, palaceKo: r.palaceKo, palaceEasy: r.palaceEasy, areaName: r.area ? AREA_KO[r.area] : null })),
    life: v.life ? { palaceKo: v.life.ko, easy: v.life.easy, branch: v.life.branch } : null,
    decadal: v.chart?.decadal ? { palaceKo: PALACE_NAMES[v.chart.decadal.palace].ko, startYear: v.chart.decadal.startYear, endYear: v.chart.decadal.endYear } : null,
  };
}

// ---------- 결합(INT-4 · INTERP-01 §7 · §18 · §23) ----------
/** 결합 칸 꼴(작가에게 — 칸마다 need 끝에 붙는다): 관계와 그 영역에서 보이는 모습만 · 근거 둘의 낱말 · 사화 뜻 · 궁 설명 금지(3장 몫). */
export const CROSS_RULE = "관계(겹침 · 엇갈림)와 그 영역에서 보이는 모습만 · 근거 둘의 낱말(명리 세기 · 운 이름 / 자미 사화 · 별)을 모두 담고 · 사화 뜻 · 궁 설명은 쓰지 않음(3장 몫) · 관계를 만들지 않은 사화는 쓰지 않음";
/** mixed 결합 칸 꼴(INT-4.1 · INTERP-01 §24 결정 3): 겹침 그대로 · 같은 영역의 화기도 함께(「마음이 오래 머묾」 — 나쁨이 아님). */
export const CROSS_MIXED_RULE = "같은 영역의 화기도 함께 말함(사화 · 별 이름 · 「마음이 오래 머묾」 — 나쁨 · 경고가 아님 · 겹침 결론은 그대로)";
type CrossPairBase = Omit<BriefCrossPair, "looks">;
const pairOf = (c: CrossArea): CrossPairBase => ({
  area: c.area, name: c.name, relation: c.relation, phrase: c.phrase,
  myeongri: { level: c.myeongri.levelKo, lucks: c.myeongri.lucks.map(l => l.name), bestLabel: c.myeongri.bestLabel, bestMonths: c.myeongri.bestMonths },
  ziwei: c.stars.map(x => ({ mutagenKo: x.mutagenKo, mutagenEasy: x.mutagenEasy, starKo: x.starKo, palaceKo: x.palaceKo })),
  others: c.others.map(x => `${x.mutagenKo} ${x.starKo}(${x.palaceKo})`), mixed: c.mixed,
  gi: c.gi.map(x => ({ mutagenKo: x.mutagenKo, mutagenEasy: x.mutagenEasy, starKo: x.starKo, palaceKo: x.palaceKo })),
});
const pairText = (p: CrossPairBase) => `${p.name} · ${p.relation}(「${p.phrase}」) — 명리 ${p.myeongri.level}${p.myeongri.lucks.length ? `(${p.myeongri.lucks.join(" · ")})` : ""}${p.myeongri.bestMonths.length ? ` · ${p.myeongri.bestLabel} ${p.myeongri.bestMonths.join(" · ")}` : ""} × 자미 ${p.ziwei.map(z => `${z.mutagenKo}(${z.mutagenEasy}) ${z.starKo} · ${z.palaceKo}`).join(" / ")}${p.gi.length ? ` · 함께 말할 화기: ${p.gi.map(z => `${z.mutagenKo}(${z.mutagenEasy}) ${z.starKo} · ${z.palaceKo}`).join(" / ")}` : ""}${p.others.length ? ` · 쓰지 않을 사화: ${p.others.join(" · ")}` : ""}`;
/** 명리 신호 → 명리 사전 항목(십성 · 관계 · 신살 · 12운성 — 2장 단계 칸과 같은 열쇠). 식상생재는 항목이 없다. */
const mrEntryOfSignal = (d: MyeongriDict, sg: Signal): PrincipleEntry | null =>
  sg.kind === "stem" || sg.kind === "branch" ? d.get("tenGod", sg.ref.key) : sg.kind === "hap" || sg.kind === "chung" || sg.kind === "hyeong" ? d.get("relation", sg.ref.key)
    : sg.kind === "shinsal" ? d.get("shinsal", sg.ref.key) : sg.kind === "stage" ? d.get("stage", sg.ref.key) : null;
/**
 * 결합 칸(INT-4): 1장 glance.cross = 계산 값만(결합 쌍 — 겹침 영역이 있을 때만 · 화기가 함께인 겹침(mixed)은 뺌 — INT-4.1) · 5장 areas.<영역>.cross = 결합 쌍 + 그 영역 사전 모습 양쪽에서 하나씩.
 *  명리 모습 = 그 영역에 가장 세게 닿은 올해 신호의 명리 사전 항목에서 아직 안 쓴 모습 1(조용한 영역은 닿은 신호가 없어 없음 — 계산 값만).
 *  자미 모습 = 결합을 만든 첫 사화의 별 × 궁 칸 → 그 궁 → 그 별 → 그 사화 차례로 아직 안 쓴 모습 1(3장이 먼저 고른 문장은 쓰지 않음).
 *  근거가 하나뿐이면(명리 세기 또는 자미 사화가 없음) 칸을 만들지 않는다. 결합이 없는 영역 · 책은 칸이 없다(빈 칸이 정상).
 */
function pickCross(b: Book, c: AnnualCross, touchOf: (a: AreaId) => readonly Signal[], md: MyeongriDict, zd: ZiweiDict, put: (path: string, section: string, need: string, units: readonly BriefUnit[]) => void): BriefCrossCalc {
  const pairs = c.areas.map(pairOf).filter(p => !!p.myeongri.level && p.ziwei.length > 0);
  const okLine = (l: PrincipleLine) => !b.used.has(l.src) && !b.used.has(baseIdOf(l.src)) && !isDirective(l.text);
  const first = (ls: readonly PrincipleLine[]) => [...ls].filter(okLine).sort((x, y) => h(b, x.src) - h(b, y.src))[0] ?? null;
  const g = c.glance ? pairs.find(p => p.area === c.glance) ?? null : null;
  if (g) put(CROSS_GLANCE_PATH, "glance", `${NEED.calc}(1장 「${CROSS_PHRASE.overlap}」 한 줄 — ${pairText(g)} · 영역 이름 · 명리 세기 · 사화 · 별을 담은 한 문장 · ${CROSS_RULE})`, []);
  const out: BriefCrossPair[] = [];
  // 찾은 곳마다 모습 수 · 남은 수를 적고 처음 남은 모습 하나를 고른다(찾는 차례 그대로).
  const seek = (places: readonly { readonly id: string; readonly looks: readonly PrincipleLine[] }[], quiet: boolean): { from: CrossLookFrom; line: PrincipleLine | null } => {
    const tried = places.map(x => ({ id: x.id, looks: x.looks.length, left: x.looks.filter(okLine).length }));
    const at = places.findIndex(x => !!first(x.looks)), line = at >= 0 ? first(places[at].looks) : null;
    const why: CrossLookFrom["why"] = line ? "고름" : quiet ? "조용" : tried.every(x => x.looks === 0) ? "빈칸" : "다 쓰임";
    return { from: { tried, got: line?.src ?? null, why }, line };
  };
  for (const p of pairs) {
    const a = c.areas.find(x => x.area === p.area)!, sig = `결합 ${p.name} · ${p.relation}`;
    const us: BriefUnit[] = [];
    const signals = touchOf(p.area);
    // 명리: 그 영역에 가장 세게 닿은 신호부터 — 사전 항목, 관계 신호는 닿은 자리 칸(관계 × 자리)도(2장 닿는 자리 칸과 같은 칸 — 남은 줄만).
    const mrPlaces = signals.flatMap(sg => {
      const e = mrEntryOfSignal(md, sg);
      const cells = sg.kind === "hap" || sg.kind === "chung" || sg.kind === "hyeong" ? (sg.ref.seats as readonly ChartPosition[]).map(x => ({ id: `${sg.ref.key}@${x}`, looks: md.relationCell(sg.ref.key, x)?.looks ?? [], sg })) : [];
      return [{ id: e?.id ?? `${sg.kind}:${sg.ref.key}(항목 없음)`, looks: e?.looks ?? [], sg }, ...cells];
    });
    const mr = seek(mrPlaces, !signals.length);
    if (mr.line) us.push(mrUnit(mr.line, "강점", `${sig} — 명리 ${mrPlaces.find(x => x.looks.includes(mr.line!))!.sg.text}`));
    const lead = a.stars[0];
    const zw = seek([
      { id: `cell:${lead.star}@${lead.palace}`, looks: zd.cell(lead.star, lead.palace)?.looks ?? [] }, { id: `palace:${lead.palace}`, looks: zd.palaces.get(lead.palace)?.looks ?? [] },
      { id: `star:${lead.star}`, looks: zd.stars.get(lead.star as MajorStarId)?.looks ?? [] }, { id: `mutagen:${lead.mutagen}`, looks: zd.mutagens.get(lead.mutagen)?.looks ?? [] },
    ], false);
    if (zw.line) us.push(zwUnit(zw.line, "강점", `${sig} — 자미 ${lead.mutagenKo} ${lead.starKo} · ${lead.palaceKo}`));
    for (const u of us) b.used.add(u.id);
    const none = (k: string, f: CrossLookFrom, n: number) => f.why === "고름" ? ""
      : f.why === "조용" ? ` · ${k} 모습 없음(조용 — 그 영역에 닿은 올해 신호 없음: 세기 계산 값만)`
      : f.why === "빈칸" ? ` · ${k} 모습 없음(찾은 사전 ${n}곳에 모습이 없음 — 사전 빈칸: 계산 값만)`
      : ` · ${k} 모습 없음(찾은 사전 ${n}곳의 모습을 앞 칸에서 다 씀 — 계산 값만)`;
    const need = `결합 쌍 ${pairText(p)}${none("명리", mr.from, mr.from.tried.length)}${none("자미", zw.from, zw.from.tried.length)} — 1~2문장 · ${CROSS_RULE}${p.mixed ? ` · ${CROSS_MIXED_RULE}` : ""}`;
    put(crossAreaPath(p.area), crossAreaPath(p.area), us.length ? need : `${NEED.calc}(${need} · 사전 모습이 남지 않음)`, us);
    out.push({ ...p, looks: { mr: mr.from, zw: zw.from } });
  }
  return { hasChart: c.hasChart, glance: g ? g.area : null, pairs: out };
}

// ---------- 2장 해석 사슬(INT-3 · INTERP-01 §4 해석 사슬) ----------
export const MR_SEASON_KO: Readonly<Record<string, string>> = { spring: "봄", summer: "여름", autumn: "가을", winter: "겨울" };
const MR_POS_KO: Readonly<Record<ChartPosition, string>> = { year: "연지", month: "월지", day: "일지", hour: "시지" };
const MR_ELEMENT_WORD: Readonly<Record<string, string>> = { 없음: "없어", 부족: "적어", 보통: "고르게 있어", 많음: "많아" };
const MR_FILL_WORD: Readonly<Record<FillKind, string>> = { 채움: "채워", 더함: "더해", "빈칸 채움": "처음 들여와", 넘침: "더 짙게 해", 보탬: "보태", 흘림: "흘려" };
/** 채움 틀의 {출처}(판 2.3 — 세운 = 올해 · 대운 = 지금 10년 바탕, 고리마다 나눠 말한다). */
export const MR_FILL_SOURCE: Readonly<Record<FillSource, string>> = { 세운: "올해", 대운: "지금 대운의", "전환 전 대운": "전환 전 대운의" };
const MR_SOURCE_SIG: Readonly<Record<FillSource, string>> = { 세운: "올해(세운)", 대운: "지금 10년 바탕(대운)", "전환 전 대운": "전환 전 대운" };
/** 같은 길 한마디의 출처 낱말(「대운 午도 같은 길」). */
const MR_ECHO_SOURCE: Readonly<Record<FillSource, string>> = { 세운: "올해", 대운: "대운", "전환 전 대운": "전환 전 대운" };
export const MR_QUIET = "판의 결이 크게 바뀌지 않는 해";
/** 「을목(乙)」 — 일간 이름. */
export const dayMasterKo = (dm: HeavenlyStem): string => `${hanKo(dm)}${ELEMENT_KO[STEM_ELEMENT[dm]]}(${dm})`;
const charName = (c: string): string => `${hanKo(c)}(${c})`;
/** 2장 단계 칸 이름(화면 · 슬롯 · 브리프가 같은 차례). */
export const STEP_PATHS: Readonly<Record<AnnualStepId, string>> = Object.fromEntries(ANNUAL_STEPS.map(k => [k, `flow.steps.${k}`])) as Record<AnnualStepId, string>;
export const MR_UNCERTAIN = "출생 시간을 알면 지금 10년이 어느 대운인지 정할 수 있어요";
const MR_COND = COND_KO[1];
/** 명리 사전 한 문장 → 브리프 단위. key = 문장 출처(같은 문장 = 같은 열쇠 — 책에서 한 번). */
const mrUnit = (l: PrincipleLine, kind: V2Kind, signal: string): BriefUnit => ({ id: l.src, row: "MR", kind, domain: "myeongri", text: l.text, legacy: false, why: { signal, rank: 0, cond: MR_COND, ties: 1, key: `MR|${l.src}` } });
export type BriefMyeongriCalc = {
  readonly dayMaster: string; readonly season: string;
  readonly balance: string; readonly climate: string;
  readonly decade: { readonly state: DayunState; readonly lines: readonly string[]; readonly notice: string };
  readonly year: { readonly stemGod: string; readonly branchGod: string };
  readonly touches: readonly string[]; readonly yearDayun: readonly string[];
  readonly fill: readonly { readonly kind: FillKind; readonly element: string; readonly by: string; readonly char: string; readonly basis: string }[];
  /** 판 2.3 고리(같은 글자 묶음): 출처 · 글자 · 판정 · 본문 자리(좋은 쪽 2 + 넘침 1 — 없으면 근거에만). */
  readonly rings: readonly { readonly source: FillSource; readonly by: string; readonly char: string; readonly kinds: readonly FillKind[]; readonly body: FillBody }[];
  readonly quiet: boolean;
  readonly countDiffs: readonly string[];
};
/**
 * 2장 단계 칸 다섯(타고난 판 · 지금 10년 · 올해 기운 · 닿는 자리 · 채움) — 명리 사전에서만 고른다(INT-3). 칸마다 원리 꼴 차례: 뜻(왜 — 니다 원리 한 줄 재료) → 지금 맥락(「당신에게는」 틀) → 강점(모습 · 이미지) → 조심(그늘).
 *  같은 문장은 책에서 한 번 · 앞 칸(한눈에 · 영역 카드)이 통째로 쓴 단위(p2 · p3 · p4 · kv5 뜻)는 그 문장도 쓰지 않는다(baseIdOf). 마무리 재료(시키는 문장)는 고르지 않는다(풀이 구간).
 *  고르는 차례: 타고난 판 → 올해 기운 → 지금 10년 → 닿는 자리 → 채움(올해 십성이 대운 십성보다 앞 — 같은 십성이면 올해 칸이 뜻을 가진다). 칸 차례는 화면 차례.
 *  대운을 엔진이 정하지 못하면(uncertain) 지금 10년은 계산 값만(「출생 시간을 알면 …」). 닿는 곳 · 채움이 없으면 그 칸은 계산 값 + 규칙 뜻만.
 */
function pickMyeongri(b: Book, m: AnnualMyeongri, Y: FortuneUnit, d: MyeongriDict, put: (path: string, section: string, need: string, units: readonly BriefUnit[]) => void, assumed = false): BriefMyeongriCalc {
  const dm = m.dayMaster, dmKo = dayMasterKo(dm), season = MR_SEASON_KO[m.climate.season] ?? m.climate.season;
  // 이미지(글자 · 22칸)는 사전 분류(마무리 재료)를 거치지 않으므로 시키는 꼴이면 여기서 뺀다(풀이 칸 — INT-2 규칙).
  const ok = (l: PrincipleLine | null | undefined): l is PrincipleLine => !!l && !b.used.has(l.src) && !b.used.has(baseIdOf(l.src)) && !isDirective(l.text);
  const pick = (ls: readonly PrincipleLine[], n: number) => [...ls].filter(ok).sort((x, y) => h(b, x.src) - h(b, y.src)).slice(0, n);
  const frame = (f: PrincipleFrame | null, values: Record<string, string>): PrincipleLine | null => (f ? { text: fillMyeongriFrame(f, values), src: `${f.src}@${Object.values(values).join("·")}` } : null);
  const img = (x: { readonly text: string; readonly src: string } | null): PrincipleLine | null => (x ? { text: x.text, src: x.src } : null);
  const pairLine = (c: ImageCell | null): PrincipleLine | null => (c ? { text: c.line, src: c.id } : null);
  /** 한 신호 묶음: 뜻 → 틀 → 모습(n) → 그늘(s). 이미 쓴 문장은 건너뛴다. */
  const unitOf = (sig: string, e: PrincipleEntry | null, f: PrincipleLine | null, nLooks = 1, nShade = 0, extra: readonly (PrincipleLine | null)[] = []): BriefUnit[] => {
    const us: BriefUnit[] = [];
    if (e && ok(e.why)) us.push(mrUnit(e.why, "뜻", sig));
    if (ok(f)) us.push(mrUnit(f, "지금 맥락", sig));
    for (const x of extra) if (ok(x)) us.push(mrUnit(x, "강점", sig));
    if (e) us.push(...pick(e.looks, nLooks).map(l => mrUnit(l, "강점", sig)), ...pick(e.shade, nShade).map(l => mrUnit(l, "조심", sig)));
    for (const u of us) b.used.add(u.id);
    return us;
  };
  /** 항목만의 「당신에게는」 문장(INT-3.1 — 원문을 해요체로 옮긴 것) 하나: 타고난 판 칸에서만 낸다. */
  const youOf = (sig: string, e: PrincipleEntry | null): BriefUnit[] => {
    const us = e ? pick(e.forYouLines ?? [], 1).map(l => mrUnit(l, "지금 맥락", sig)) : [];
    for (const u of us) b.used.add(u.id);
    return us;
  };
  const rule = (k: string) => d.rules.get(k)!;
  const fr = (kind: MyeongriKind): PrincipleFrame => { const f = myeongriSupplement().frames[kind]; return { text: f.text, src: f.id }; };
  const out = new Map<AnnualStepId, { need: string; units: BriefUnit[] }>();
  const tg = (g: TenGod) => TEN_GOD_KO[g];

  // 타고난 판: 일간(뜻 · 틀 · 이미지 · 모습) · 조후(태어난 계절) · 오행 판정 많음 · 없음.
  const marks = ELEMENT_ORDER.filter(e => m.balance.status[e] === "많음" || m.balance.status[e] === "없음");
  const eDm = d.get("dayMaster", dm), eCl = d.get("climate", `${dm}:${m.climate.season}`);
  const natal = [
    ...unitOf(`일간 ${dmKo}`, eDm, frame(fr("dayMaster"), { 일간: dmKo }), 1, 0, [img(d.image("dayMaster", dm))]), ...youOf(`일간 ${dmKo}`, eDm),
    ...unitOf(`${season}에 태어난 ${dmKo}`, eCl, frame(fr("climate"), { 계절: season, 일간: dmKo }), 1), ...youOf(`${season}에 태어난 ${dmKo}`, eCl),
    ...marks.flatMap(e => {
      const sig = `오행 ${ELEMENT_KO[e]} ${m.balance.status[e]}`, en = d.get("element", elementKey(e, m.balance.status[e]));
      return [...unitOf(sig, en, frame(fr("element"), { 기운: `${ELEMENT_KO[e]}(${ELEMENT_EASY[e]})`, 판정말: MR_ELEMENT_WORD[m.balance.status[e]] }), 1, 1), ...youOf(sig, en)];
    }),
  ];
  out.set("natal", { need: `일간 ${dmKo} · ${season} · 오행 ${marks.map(e => `${ELEMENT_KO[e]} ${m.balance.status[e]}`).join(" · ") || "많음 · 없음 없음"} — 쉬운 뜻 · 당신에게는 · 모습`, units: natal });

  // 올해 기운: 세운 규칙 · 천간 · 지지(뜻 · 이미지) · 그해 글자 × 내 일간(22칸) · 십성 둘 · 12운성 · 신살(엔진 세운 신호).
  const ys = Y.pillar.stem, yb = Y.pillar.branch, sigY = `세운 ${Y.ganjiKo}(${Y.ganji}) · ${tg(Y.stemGod)} · ${tg(Y.branchGod)}`;
  const year = [
    ...unitOf(sigY, rule("seun"), frame(rule("seun").forYou, { 천간십성: tg(Y.stemGod), 지지십성: tg(Y.branchGod) }), 1),
    ...unitOf(`천간 ${charName(ys)}`, d.get("stem", ys), frame(fr("stem"), { 글자: charName(ys), 일간: dmKo }), 0, 0, [img(d.image("stem", ys)), pairLine(d.pairImage("stem", ys, dm))]),
    ...unitOf(`천간 ${charName(ys)} ${tg(Y.stemGod)}`, d.get("tenGod", Y.stemGod), frame(fr("tenGod"), { 글자: charName(ys), 십성: tg(Y.stemGod) }), 1),
    ...unitOf(`지지 ${charName(yb)}`, d.get("branch", yb), null, 0, 0, [img(d.image("branch", yb))]),
    ...unitOf(`지지 ${charName(yb)} 본기 ${tg(Y.branchGod)}`, d.get("tenGod", Y.branchGod), frame(fr("tenGod"), { 글자: charName(yb), 십성: tg(Y.branchGod) }), 1),
    ...Y.signals.filter(s => s.kind === "stage").flatMap(s => unitOf(s.text, d.get("stage", s.ref.key), frame(fr("stage"), { 글자: charName(yb), 일간: dmKo, 단계: STAGE_KO[s.ref.key as TwelveStage] }), 1)),
    ...Y.signals.filter(s => s.kind === "shinsal").flatMap(s => unitOf(s.text, d.get("shinsal", s.ref.key), frame(fr("shinsal"), { 글자: charName(yb), 신살: SHINSAL_KO[s.ref.key as ShinsalCode] ?? s.ref.key }), 1)),
  ];
  out.set("year", { need: `${sigY} — 쉬운 뜻 · 당신에게는 · 모습(그해 글자 이미지 · 글자 × 일간 한 칸)`, units: year });

  // 지금 10년: 대운 규칙 · 대운 천간 · 지지 십성. 엔진이 정하지 못하면 계산 값만.
  const dy = m.dayun, c = dy.cycle;
  if (dy.state === "uncertain" || !c) out.set("decade", { need: `${NEED.calc}(엔진이 대운을 하나로 정하지 못함 — 「${MR_UNCERTAIN}」)`, units: [] });
  else {
    const cyc = (x: MyeongriCycle, pre: string) => [
      ...unitOf(`${pre}대운 ${charName(x.stem)} ${tg(x.stemGod)}`, d.get("tenGod", x.stemGod), frame(fr("tenGod"), { 글자: charName(x.stem), 십성: tg(x.stemGod) }), 1),
      ...unitOf(`${pre}대운 ${charName(x.branch)} 본기 ${tg(x.branchGod)}`, d.get("tenGod", x.branchGod), frame(fr("tenGod"), { 글자: charName(x.branch), 십성: tg(x.branchGod) }), 1),
    ];
    const units = [...unitOf(`대운 ${cycleLine(c, tg)}`, rule("dayun"), frame(rule("dayun").forYou, { 대운: `${hanKo(c.stem)}${hanKo(c.branch)}(${c.ganji})` }), 1), ...cyc(c, ""), ...(dy.state === "transition" && dy.before ? cyc(dy.before, "전환 전 ") : [])];
    out.set("decade", { need: `${cycleLine(c, tg)}${dy.state === "transition" ? ` · 그해 안에 바뀜(${dy.at ?? `${dy.range?.earliestKst} ~ ${dy.range?.latestKst}`})` : ""} — 쉬운 뜻 · 당신에게는 · 모습`, units });
  }

  // 닿는 자리: 세운 × 원국 합 · 충 · 형(엔진 세운 신호 — 자리마다 그 자리 칸) · 세운 × 대운(엔진 관계).
  const natalBranch = (p: ChartPosition) => (p === "year" ? m.natal.year : p === "month" ? m.natal.month : p === "day" ? m.natal.day : m.natal.hour)?.branch ?? null;
  const rels = Y.signals.filter(s => s.kind === "hap" || s.kind === "chung" || s.kind === "hyeong");
  const touch = [
    ...rels.flatMap(s => {
      const seats = s.ref.seats as readonly ChartPosition[], at = seats.map(p => `${MR_POS_KO[p]} ${charName(natalBranch(p) ?? "")}`).join(" · ");
      const cell = seats.map(p => d.relationCell(s.ref.key, p)).find(x => x && x.looks.some(ok)) ?? null;
      const pairs = [...new Set(seats.map(natalBranch).filter((x): x is EarthlyBranch => !!x))].map(x => pairLine(d.pairImage("branch", yb, x)));
      return unitOf(s.text, d.get("relation", s.ref.key), frame(fr("relation"), { 글자: charName(yb), 자리: at }), 0, 0, [...(cell ? pick(cell.looks, 1) : []), ...pairs]);
    }),
    ...m.yearDayun.flatMap(t => unitOf(`세운 × 대운 ${t.name}(${[...t.chars].map(hanKo).join("")})`, d.get("relation", t.key === "STEM_CHUNG" ? "STEM_CHUNG" : t.kind), frame(fr("relation"), { 글자: charName(t.layer === "stem" ? ys : yb), 자리: `대운 ${charName(t.layer === "stem" ? c!.stem : c!.branch)}` }), 0)),
  ];
  out.set("touch", rels.length || m.yearDayun.length ? { need: `${rels.map(s => s.text).join(" / ")}${m.yearDayun.length ? ` / 대운과 ${m.yearDayun.map(t => t.name).join(" · ")}` : ""} — 쉬운 뜻 · 당신에게는(자리) · 모습`, units: touch } : { need: `${NEED.calc}(세운이 원국 · 대운에 합 · 충 · 형으로 닿지 않음)`, units: touch });

  // 채움(판 2.3 — INTERP-01 §4): 채움 규칙 · 조후 규칙 뜻 → 본문 고리마다(같은 글자 = 한 고리 · 좋은 쪽 2 + 넘침 1 · 출처를 나눠 — 올해 세운 / 지금 10년 바탕 대운)
  //  그 고리 첫 판정의 규칙 뜻 · 모습(보탬 · 흘림) · 틀(출처 · 글자 · 기운) · 모습(조후 = 그 계절 칸 · 흘림 = 많은 기운 항목 · 그 밖 = 그 판정 항목) · 넘침 자리면 그늘(많은 기운 항목).
  //  고리가 없으면 계산 값 + 규칙 뜻만(「판의 결이 크게 바뀌지 않는 해」 — 같은 장 앞 단계와 어긋나지 않게).
  const plan = m.plan, ek = (e: FillRow["element"]) => `${ELEMENT_KO[e]}(${ELEMENT_EASY[e]})`;
  const entryOfRow = (x: FillRow) => (x.need ? d.get("climate", `${dm}:${m.climate.season}`) : x.kind === "흘림" ? d.get("element", elementKey(x.flow!.from, "많음")) : d.get("element", elementKey(x.element, x.level ?? "")));
  const ringText = (i: number) => { const r = plan.rings[i]; return `${MR_SOURCE_SIG[r.source]} ${r.by} ${charName(r.char)} [${r.kinds.join(" · ")}]`; };
  const headLooked = new Set<string>();
  /** 보탬 · 흘림 고리 한 묶음: 뜻(규칙 → 항목) → 틀 → 모습(규칙 nRule → 항목 1). */
  const ringUnits = (sig: string, head: PrincipleEntry, e: PrincipleEntry | null, f: PrincipleLine | null, nRule: number): BriefUnit[] => {
    const us: BriefUnit[] = [];
    for (const x of [head, e]) if (x && ok(x.why)) us.push(mrUnit(x.why, "뜻", sig));
    if (ok(f)) us.push(mrUnit(f, "지금 맥락", sig));
    us.push(...pick(head.looks, nRule).map(l => mrUnit(l, "강점", sig)), ...(e ? pick(e.looks, 1).map(l => mrUnit(l, "강점", sig)) : []));
    for (const u of us) b.used.add(u.id);
    return us;
  };
  /** 같은 길 고리 한마디 꼴(INT-4 — 「대운 午도 같은 길」): 출처 · 글자만(판정 · 기운은 첫 고리와 같아 되풀이하지 않음). */
  const echoText = (i: number) => { const r = plan.rings[i]; return `${MR_ECHO_SOURCE[r.source]} ${charName(r.char)}도 같은 길`; };
  const fills = [
    ...unitOf("채움 판정(조후 · 오행 판정 — 억부 안 씀)", rule("fill"), null, 1),
    ...unitOf(`조후 ${m.climate.featureKey}`, rule("johu"), m.climate.needs[0] ? frame(rule("johu").forYou, { 계절: season, 일간: dmKo, 필요: charName(m.climate.needs[0].stem) }) : null, 0),
    ...plan.body.flatMap(i => {
      const r = plan.rings[i], rows = r.rows.map(j => m.fill[j]);
      const main: FillKind = r.body === "over" ? "넘침" : r.kinds[0], f = rows.find(x => x.kind === main)!;
      const sig = `${MR_SOURCE_SIG[r.source]} ${r.by} ${charName(r.char)} — ${r.kinds.join(" · ")}`, 출처 = MR_FILL_SOURCE[r.source], 글자 = charName(r.char);
      const fl = main === "흘림" ? frame(rule("fill-flow").forYou, { 출처, 글자, 많은기운: ek(f.flow!.from), 받는기운: ek(f.element) })
        : main === "보탬" ? frame(rule("fill-add").forYou, { 출처, 글자, 기운: ek(f.element) })
        : frame(rule("fill").forYou, { 출처, 글자, 기운: ek(f.element), 판정말: MR_FILL_WORD[main] });
      const head = main === "흘림" ? rule("fill-flow") : main === "보탬" ? rule("fill-add") : null;
      const over = r.body === "over" || r.body === "both" ? rows.find(x => x.kind === "넘침") ?? null : null;
      // 규칙 모습(INT-4 — 규칙마다 3줄)은 책에 한 줄: 같은 판정 둘째 고리는 틀만.
      const ruleKey = main === "흘림" ? "fill-flow" : "fill-add", ruleLooks = head && !headLooked.has(ruleKey) ? 1 : 0;
      if (head) headLooked.add(ruleKey);
      return [
        // 보탬 · 흘림 고리: 규칙 뜻 · 그 판정 항목 뜻 → 틀 → 규칙 모습(책에 한 번 — 같은 판정 둘째 고리는 틀만) → 그 판정 항목 모습(꼴 차례 — 뜻이 모습 뒤로 가지 않게).
        ...(head ? ringUnits(sig, head, entryOfRow(f), fl, ruleLooks) : unitOf(sig, entryOfRow(f), fl, 1, main === "넘침" ? 1 : 0)),
        ...(over && r.body === "both" ? unitOf(`${sig} — 넘침 ${ELEMENT_KO[over.element]}`, entryOfRow(over), null, 0, 1) : []),
      ];
    }),
  ];
  const off = plan.rings.map((_, i) => i).filter(i => !plan.body.includes(i) && !plan.echo.includes(i));
  out.set("fill", plan.quiet ? { need: `${NEED.calc}(고리 없음 — 「${MR_QUIET}」 꼴: 같은 장 앞 단계(올해 기운 · 닿는 자리)와 어긋나지 않게, 아무 일도 없다고 쓰지 않음 · 조후 · 오행 판정 규칙 뜻만)`, units: fills }
    : { need: `본문 고리 ${plan.body.map(ringText).join(" / ")} — 고리마다 그 판정의 쉬운 뜻 · 당신에게는(출처 — 올해 / 지금 대운) · 모습 · 그늘(넘침 자리만) · 세운과 대운은 나눠 말함${plan.echo.length ? ` · 같은 길(첫 고리와 같은 판정 · 같은 기운 — 본문 자리 없이 한마디만): ${plan.echo.map(i => `${ringText(i)} → 「${echoText(i)}」 꼴`).join(" / ")}` : ""}${off.length ? ` · 근거에만(본문에 안 씀): ${off.map(ringText).join(" / ")}` : ""}`, units: fills });

  for (const k of ANNUAL_STEPS) { const x = out.get(k)!; put(STEP_PATHS[k], "flow", assumed && (k === "natal" || k === "decade" || k === "fill") ? `${x.need} · ${NOON_LINES.brief}` : x.need, x.units); }
  return {
    dayMaster: dmKo, season,
    balance: ELEMENT_ORDER.map(e => `${ELEMENT_KO[e]} ${m.balance.status[e]}`).join(" · "),
    climate: `${m.climate.featureKey} · ${m.climate.level} · ${m.climate.needs.map(n => `${n.stem}(${n.role}${n.natalAt.length ? ` · 원국 ${n.natalAt.join("·")}` : " · 원국 없음"})`).join(" · ")}`,
    decade: { state: dy.state, lines: c ? [cycleLine(c, tg), ...(dy.state === "transition" && dy.before ? [`전환 전 ${cycleLine(dy.before, tg)}`] : [])] : [MR_UNCERTAIN], notice: dy.notice },
    year: { stemGod: tg(Y.stemGod), branchGod: tg(Y.branchGod) },
    touches: rels.map(s => s.text), yearDayun: m.yearDayun.map(t => `${t.name}(${t.chars})`),
    fill: m.fill.map(f => ({ kind: f.kind, element: ELEMENT_KO[f.element], by: f.by, char: f.char, basis: f.basis })),
    rings: plan.rings.map(r => ({ source: r.source, by: r.by, char: r.char, kinds: r.kinds, body: r.body })), quiet: plan.quiet,
    countDiffs: m.countRule.diffs,
  };
}

const luckOf = (l: { id: string; name: string; level: 0 | 1 | 2 | 3; n: number; lines: readonly string[] }): BriefLuck => ({ id: l.id, name: l.name, basis: LUCK_OF[l.id as keyof typeof LUCK_OF].basis, level: LEVEL_KO[l.level], n: l.n, lines: l.lines });
/** 운명 카드 칸 → 브리프 종류(뜻 · 장면 · 쓰는 법). 영역 칸은 그 영역 domain 이름 그대로(올해는 공통). */
const T1_KIND = (f: TarotField): V2Kind => (f === "meaning" ? "뜻" : f === "advice" ? "쓰는 법" : "장면");
const T1_DOMAIN = (f: TarotField): string => (["work", "love", "relationships", "money", "condition"].includes(f) ? f : "common");
/** 12장 답의 카드 칸(SELECT-02 §2.2-2): 그 카드 그 방향의 뜻만(이름 · 방향 · 뜻). 위기 낱말이면 한 줄과 잇지 않고 뜻 · 올해 · 조언(그대로).
 *  R-2.3(INTERP-01 §39 · §41 — 설계 §8 「답의 카드 → 나의 한 줄 최종 답」): 한 줄 영역의 카드 칸(AREA_CARD_FIELD)은 13장 line.lead 칸으로 옮겼다(한 단위를 두 칸에 주지 않음 · 12장과 13장이 좋은 달을 두 번 말하던 것). */
export const fateFields = (line: { readonly area: AreaId; readonly crisis: boolean }): readonly TarotField[] => (line.crisis ? ["meaning", "year", "advice"] : ["meaning"]);
/** 13장 나의 한 줄 풀이(line.lead)에 가는 카드 칸: 한 줄 영역의 카드 칸 하나. 위기 낱말이면 없음(13장 없음). */
export const lineCardFields = (line: { readonly area: AreaId; readonly crisis: boolean }): readonly TarotField[] => (line.crisis ? [] : [AREA_CARD_FIELD[line.area]]);
/** 계산 값 cardField: 한 줄 영역의 카드 칸(위기 낱말이면 12장 둘째 칸 「올해」 — 그대로). */
const cardFieldOf = (line: { readonly area: AreaId; readonly crisis: boolean }): TarotField => (line.crisis ? "year" : AREA_CARD_FIELD[line.area]);

// ---------- INT-5 「어떻게」 칸 ----------
const HOW_ROW_OF: Readonly<Record<string, Row>> = { mbti: "MB", dm: "DM", star: "ZM" };
/** how.ts 재료 → 브리프 단위(지식 DB 문장 그대로 · 조건 없는 문장만 — how.ts가 골랐다). */
const howUnit = (b: Book, m: HowMaterial, signal: string, key: string): BriefUnit => {
  b.used.add(m.id);
  return { id: m.id, row: HOW_ROW_OF[m.src.split("-")[0]], kind: m.kind, domain: m.domain, text: m.text, legacy: false, why: { signal, rank: 0, cond: COND_KO[1], ties: 1, key } };
};
/** 「무엇」 계산 값(R-2.1 — 「올해 바탕 ○○운」 틀 없이 사실만): 닿은 운 · 세기 · 좋은 달. 운 이름이 없는 영역은 그 사실과 근거 낱말(세운 천간 십성의 운). */
const whatText = (w: HowWhat): string => `${w.name} ${w.level}${w.lucks.length ? ` · 운 ${w.lucks.join(" · ")}` : ` · 이 영역에 닿은 운 이름 없음(근거 낱말은 세운 천간의 운 ${w.quietLuck})`}${w.bestMonths.length ? ` · ${w.bestLabel} ${w.bestMonths.join(" · ")}` : ""}`;
/** 결합 쌍 근거(R-2.1 — 칸 위 작은 표기 because는 화면 몫, 브리프에는 「무엇」 사실 × 「어떻게」 근거). */
const pairCalc = (w: HowWhat, h: HowValue): string => `${whatText(w)} × ${h.basis} — ${personaRow(h.dim).name}`;
const axisCalc = (h: HowValue): BriefHowAxis => {
  const side = h.v > 0 ? 1 : -1;
  return { dim: h.dim, name: personaRow(h.dim).name, side: h.v === 0 ? "가운데" : side > 0 ? "+" : "−", pole: h.v === 0 ? "어느 쪽도 아님(균형)" : easyPoleOf(h.dim, side), source: HOW_SOURCE_KO[h.source], basis: h.basis, word: howWord(h),
    // R-2.2(INTERP-01 §37 3): 고객 글에 그대로 나와도 되는 말로(R-2.1 C 9장 「여기서는 측정을 앞에 두고 읽어요」 ← 「— 측정을 앞에」).
    against: h.against ? `입력 MBTI ${h.against.type}는 「${easyPoleOf(h.dim, h.against.v > 0 ? 1 : -1)}」 쪽 · 직접 답한 테스트는 「${easyPoleOf(h.dim, side)}」 쪽` : null,
    say: easySayOf(h), band: h.band ? BAND_KO[h.band] || "보통" : null, measured: !!h.facet };
};
/** 9장 성향 한 마디(INT-5.1 규칙 2 — 세기 말: 60~69 「조금 더 ○ 쪽」 · 70~84 「○ 쪽」 · 85+ 「뚜렷하게 ○」 · 측정 쪽 말은 무료 테스트 말 그대로). */
const traitSay = (t: HowTrait): string => (t.me !== null ? `${t.name} — ${bandSay(t.me, t.desc)}` : `${t.name} — 「${t.desc}」 쪽(${t.basis})`);
/** 친구 차이(INT-5.1 규칙 1 — 10점 미만은 풀이하지 않음 · 10점 이상은 사실 한 줄만, 운과 잇는 풀이 없음). */
const friendNeed = (t: HowTrait): string => t.friendSay === null ? "친구 답 없음"
  : t.friendSay === "similar" ? `친구 차이 ${t.friendPoints}점(${HOW_GAP_SAY}점 미만 — 차이를 풀이하지 않음)`
  : `친구 차이 ${t.friendPoints}점(${HOW_GAP_SAY}점 이상 — 친구 눈에 ${t.friendSay === "more" ? "더" : "덜"} 그렇게 보인다는 사실 한 줄만 · 운과 잇는 풀이 없음)`;
/** 「올해 전체로」(INT-5 · INTERP-01 §5.4 채움 고리): 본문 첫 고리의 판정 — 넘침이면 그 기운을 흘리는 법 · 채움 · 빈칸 채움이면 채우는 법 · 보탬 · 흘림이면 그 길을 쓰는 법(명리 사전 마무리 문장 — 2장이 쓰지 않는 자리). 고리 없음이면 null. */
function pickUseYear(b: Book, m: AnnualMyeongri, d: MyeongriDict): { readonly sig: string; readonly need: string; readonly units: readonly BriefUnit[] } | null {
  const plan = m.plan, i = plan.body[0];
  if (i === undefined) return null;
  const r = plan.rings[i], main = r.body === "over" ? "넘침" : r.kinds[0], f = r.rows.map(j => m.fill[j]).find(x => x.kind === main)!;
  const e = f.need ? d.get("climate", `${m.dayMaster}:${m.climate.season}`) : f.kind === "흘림" ? d.get("element", elementKey(f.flow!.from, "많음")) : d.get("element", elementKey(f.element, f.level ?? ""));
  const l = e?.closing.find(x => !b.used.has(x.src)) ?? null;
  const sig = `채움 고리 ${MR_SOURCE_SIG[r.source]} ${r.by} ${charName(r.char)} [${main}]`;
  const how = main === "넘침" ? "넘친 기운을 흘리는 법" : main === "채움" || main === "빈칸 채움" || main === "더함" ? "올해 들어온 기운으로 채우는 법" : main === "보탬" ? "적던 기운에 보태는 법" : "많은 기운을 흘려 쓰는 길";
  const units = l ? [mrUnit(l, "쓰는 법", sig)] : [];
  for (const u of units) b.used.add(u.id);
  return { sig, need: `${sig} — ${how} 1(명리 사전 마무리 문장 · ${f.basis})`, units };
}

export function buildAnnualBrief(input: BriefInput): AnnualBrief {
  const { job, love } = input.situation;
  if (!job || !love) throw new Error(UNKNOWN_SITUATION);
  // 위기 안전망(SELECT-03 §1): 주문서에서 막히지 않고 들어온 위기 한 줄은 지금 낱말 표로 한 번 더 보고 고정 안내로 돌린다.
  const F = input.fortune, Y = F.yearUnit, sit = { job, love } as const, L = { ...input.line, crisis: crisisOf(input.line) };
  const b: Book = { key: input.key, sit, used: new Set(), sigUse: new Map(), useIn: new Set() };
  // INT-5 「어떻게」: 화면 · 검사와 같은 계획(how.ts). 렌즈가 없으면 측정 줄에서(MBTI 모름).
  const lens = input.lens ?? lensOfRows(input.measure);
  const plan: HowPlan = howPlanOf({ lens, dayMaster: input.myeongri.dayMaster, ziwei: input.ziwei, fortune: F, lineArea: L.crisis ? null : L.area });
  const filled: BriefSlot[] = [];
  const put = (path: string, section: string, need: string, units: readonly BriefUnit[], keys?: readonly BriefKey[]) => { filled.push({ path, section, need, ...grouped(units), ...(keys ? { keys } : {}) }); };
  const OFF_TIP = "해 볼 것: 그 영역 쓰는 법이 남지 않아 같은 신호의 다른 영역 쓰는 법";
  const putArea = (path: string, need: string, r: ReturnType<typeof pickArea>) => put(path, path, r.offTip ? `${need} · ${OFF_TIP}` : need, r.units, r.keys);
  const labelOf = (k: string) => F.months.find(m => m.key === k)!.label;
  const ySig = byPts(Y.signals);
  const yearGods = ySig.filter(s => s.kind === "stem" || s.kind === "branch");
  const touchOf = (a: AreaId) => Y.signals.map((s, i) => ({ s, i })).filter(x => (x.s.areas[a] ?? 0) > 0).sort((x, y) => (y.s.areas[a] ?? 0) - (x.s.areas[a] ?? 0) || x.i - y.i).map(x => x.s);

  // 0 표지 · 1 한눈에(결론 · 좋은 달) — 계산 값만(SELECT §2 표).
  put("cover.line", "cover", `${NEED.calc}(1위 운)`, []);
  // 1 한눈에 · 운마다 한 줄(TOP 3): 그 운 신호의 뜻 1 + 지금 맥락 1.
  F.lucks.slice(0, 3).forEach((l, i) => {
    const s = ySig.find(x => x.luck === l.id)!;
    put(`glance.lucks.${l.id}`, "glance", "뜻 1 · 맥락 1", [...take(b, "glance", meaningCands(b, s, i), 1), ...take(b, "glance", contextCands(b, s, i), 1)]);
  });
  // 1 한눈에 · 위로 한 줄(SELECT-02 §4): 그해 가장 센 쉬어 갈 신호의 다른 얼굴(R1) 1. 없으면 가장 센 운의 뜻 — 그 뜻 단위는 운 줄이 이미 골랐으므로(같은 신호 같은 종류는 한 번 — §4) 새 단위 없이 위로 쪽으로 쓴다.
  const restTop = byPts(Y.signals.filter(s => s.rest))[0] ?? null;
  if (restTop) put("glance.comfort", "glance", "R1 1(위로 한 줄 신호의 다른 얼굴)", take(b, "glance", unitsOf("R1", restTop.ref.key).map(u => ({ u, rank: 0, tier: 1 as const, dom: 0, sig: restTop.text, sigKey: `R1|${restTop.ref.key}` })), 1));
  else put("glance.comfort", "glance", `${NEED.topMeaning}(쉬어 갈 신호 없음 — glance.lucks.${F.lucks[0].id}의 뜻을 위로 쪽으로 · 새 단위 없음)`, []);

  // 고르는 차례: 7장(나의 한 줄) → 영역 카드(영역이 정해진 칸) → 영역이 없는 칸(큰 흐름 · 달 카드)은 남은 단위에서. 화면 · 브리프의 칸 차례는 책 차례(아래 BOOK_ORDER).
  // 7 나의 한 줄(SELECT-02 §2.2-1): 그 영역 계산 값 → 그 신호의 장면 1 → 해 볼 것 1. 조용이면 「크게 움직이는 해는 아니에요」 + 세운 십성 × 그 영역 장면 · 쓰는 법. 위기 낱말이면 고정 안내(운세 답 없음).
  const lineArea = F.areas.find(a => a.id === L.area)!, lineQuiet = lineArea.n === 0;
  if (L.crisis) put("line", "line", `${NEED.guide}(위기 낱말 — 운세 답 없음 · 8장은 한 줄과 잇지 않고 · 9장은 다시 부르지 않음)`, []);
  else putArea("line", [lineQuiet ? "조용 — 「크게 움직이는 해는 아니에요」(계산 값) · 세운 십성 × 그 영역 장면 1 · 쓰는 법 1" : "그 영역에 닿은 신호의 장면 1 · 해 볼 것 1(같은 신호)", `${L.kind} — ${ASK_AS[L.kind]}`, ...(L.decision ? [`${L.decision} 결정 — ${DECISION_ONLY}`] : [])].join(" · "),
    pickArea(b, "line", L.area, lineQuiet ? yearGods : touchOf(L.area), lineQuiet ? [] : yearGods, 1, 1));
  // 답의 카드 단위(T1 — 뽑힌 카드 · 방향의 칸). 12장 fate = 뜻(위기 낱말이면 뜻 · 올해 · 조언) · 13장 line.lead = 한 줄 영역의 카드 칸(R-2.3 — 한 단위는 한 칸에).
  const card = materials().tarot[input.tarot.n], side = input.tarot.reversed ? "reversed" : "upright", T = TAROT[input.tarot.n];
  const t1 = (f: TarotField): BriefUnit => {
    const id = `t1.${card.n}.${side}.${f}`; b.used.add(id);
    return { id, row: "T1" as const, kind: T1_KIND(f), domain: T1_DOMAIN(f), text: card[side][f], legacy: false, why: { signal: `답의 카드 ${T.roman} ${T.ko} · ${input.tarot.reversed ? "역방향" : "정방향"}`, rank: 0, cond: COND_KO[1], ties: 1, key: `T1|${card.n}.${side}` } };
  };
  // 13장 풀이(line.lead — R-2.3, 설계 §8 「답의 카드 → 나의 한 줄 최종 답」): 그 영역 올해 흐름 · 좋은 달(계산 값) · 답의 카드가 그 영역에 하는 말(카드 칸)을 한 답으로.
  if (!L.crisis) put("line.lead", "line.lead", `T1 그 카드 그 방향 칸(${AREA_CARD_FIELD[L.area]} — ${lineArea.name}) · 그 영역 올해 흐름 · ${lineArea.bestLabel}(계산 값)과 함께`, lineCardFields(L).map(t1));
  // 13장 결합 쌍(INT-5): 어떻게 살리고 · 무엇을 조심(how.ts line — 한 줄 영역 축) · 그 영역 궁의 사화 한 문장(자미 사전 마무리 문장 — 3장 · 결합 칸이 쓰지 않는 자리).
  const lp = L.crisis ? null : plan.line;
  if (lp) {
    const sig = `${lp.how.basis} — ${lp.how.name}`, key = `HW|${lp.how.dim}|line`;
    put("line.how", "line.how", `결합 쌍(${pairCalc(lp.what, lp.how)}): 살리는 재료 1${lp.mind ? " · 조심 재료 1" : "(조심 재료 없음)"} · 근거 낱말 ${lp.what.word} · ${howWord(lp.how)} · 성향 ${easySayOf(lp.how)}`,
      [howUnit(b, lp.keep, sig, key), ...(lp.mind ? [howUnit(b, lp.mind, sig, `${key}|mind`)] : [])]);
    if (lp.stars.length) {
      const zd = ziweiDict(), st = lp.stars[0];
      const l = [...(zd.stars.get(st.star as MajorStarId)?.closing ?? []), ...(zd.mutagens.get(st.mutagen)?.closing ?? [])].find(x => !b.used.has(x.src)) ?? null;
      const sg = `${st.mutagenKo} ${st.starKo} · ${st.palaceKo}`;
      const us = l ? [zwUnit(l, "쓰는 법", sg)] : [];
      for (const u of us) b.used.add(u.id);
      put("line.star", "line.star", `그 영역 궁의 올해 사화 — ${lp.stars.map(x => `${x.mutagenKo} ${x.starKo} · ${x.palaceKo}`).join(" / ")}`, us);
    }
  }
  // R-2.1: 13장 끝 응원 한 줄(line.cheer) — 계산 값만(그 영역 · 좋은 달 · 그 영역 운). 위기 낱말이면 없음.
  if (!L.crisis) put("line.cheer", "line.cheer", `${NEED.calc}(응원 한 줄 — ${whatText(lp?.what ?? whatOf(F, L.area))} · 결과 약속 없이)`, []);
  // 4 영역 카드 6: 그 영역에 닿은 신호마다 그 영역 장면(2~3). 조용이면 세운 십성 × 그 영역 장면 1.
  //  INT-5: 그 영역 쓰는 법(첫 장면과 같은 신호 — 고르는 규칙 그대로)은 10장 쓰는 법 칸(use.areas.<영역>)으로 — 결합 쌍이면 「어떻게」 재료 1과 함께(how.ts pairs).
  for (const a of F.areas) {
    const sec = `areas.${a.id}`, quiet = a.n === 0, r = pickArea(b, sec, a.id, quiet ? yearGods : touchOf(a.id), quiet ? [] : yearGods, quiet ? 1 : 3, quiet ? 1 : 2);
    // R-2.1: 상황 거르개 뒤 장면이 하나도 남지 않으면(그 영역 장면이 고객 상황 밖 낱말뿐 · 남은 장면은 나의 한 줄이 먼저 씀) 계산 값만 — 「재료가 없는 칸은 계산 값만」.
    const sc = r.units.filter(u => u.kind !== "쓰는 법");
    const want = quiet ? "조용 — 세운 십성 × 영역 장면 1(쓰는 법은 10장 use.areas)" : "그 영역 장면 2~3(첫 장면 = 그 영역 domain · 쓰는 법은 10장 use.areas)";
    put(sec, sec, sc.length ? want : `${NEED.calc}(${a.name} ${LEVEL_KO[a.level]} · ${a.lucks.map(l => l.name).join(" · ") || "닿은 운 없음"} — 상황에 맞는 장면 재료 없음)`, sc, r.keys);
    // R-2.1: 칸마다 첫머리 틀 · 성향 말 꼴 지시 없음(INT-5.1 규칙 6 — 손글씨 시안용 틀이 작가에게 본보기가 됨). 계산 값 · 재료 · 근거 낱말만.
    const pr = plan.pairs[a.id], one = plan.single.find(x => x.area === a.id);
    const need = pr ? `결합 쌍(${pairCalc(pr.what, pr.how)}): 운의 쓰는 법 1 + 「어떻게」 재료 1 · 근거 낱말 ${pr.what.word} · ${howWord(pr.how)} · 성향 ${easySayOf(pr.how)}`
      : `결합 쌍 아님(${one?.why ?? "「어떻게」 근거 없음"}): 운의 쓰는 법 1`;
    put(`use.areas.${a.id}`, `use.areas.${a.id}`, r.offTip ? `${need} · ${OFF_TIP}` : need,
      [...r.units.filter(u => u.kind === "쓰는 법"), ...(pr ? [howUnit(b, pr.material, `${pr.how.basis} — ${pr.how.name}`, `HW|${pr.how.dim}|${a.id}`)] : [])]);
  }

  // 2 큰 흐름(INT-3 해석 사슬): 단계 칸 다섯 = 명리 사전에서만(원리 한 줄 · 당신에게는 · 모습 · 그늘). 들어오는 운은 한 줄 다리(계산 값 — TOP 운 이름).
  const mrCalc = pickMyeongri(b, input.myeongri, Y, myeongriDict(), put, input.assumed === true);
  put("flow.bridge", "flow", `${NEED.calc}(들어오는 운 TOP 3 이름 한 줄 — 사슬과 1장 운을 잇는 다리)`, []);
  // 10장 「올해 전체로」(INT-5 use.year — flow.tip 자리): 채움 고리 판정의 마무리 문장(넘침 → 흘리는 법 · 빈칸 → 채우는 법). 고리 없음이면 세운 1위 신호의 쓰는 법(없으면 다음 신호 — 닿은 영역 것 먼저).
  //  고리는 있는데 명리 사전 그 항목에 마무리 문장이 없으면(사전 빈칸 — 금 · 수 많음 · 부족) 고리 없음과 같은 길(재료를 새로 쓰지 않음 — 빈 칸 없음).
  const yr = pickUseYear(b, input.myeongri, myeongriDict());
  if (yr && yr.units.length) put("use.year", "use.year", yr.need, yr.units);
  else {
    let tip: BriefUnit[] = [];
    for (const [i, s] of ySig.entries()) { tip = take(b, "use.year", flowCands(b, s, i, ["쓰는 법"], true).filter(c => !isLifeRx(c.u.text)), 1); if (tip.length) break; }
    put("use.year", "use.year", `${yr ? `${yr.sig} — 명리 사전 그 항목에 마무리 문장 없음(사전 빈칸)` : `고리 없음(「${MR_QUIET}」)`} — 세운 1위 신호의 쓰는 법 1(없으면 다음 신호)`, tip);
  }

  // 3 올해 네 별(INT-2): 자미 사전에서만 — 명리 재료와 섞지 않는다(1장 「함께 가리키는 곳」 · 5장 결합 문장은 아래 결합 칸).
  const zwCalc = pickZiwei(b, input.ziwei, ziweiDict(), put);
  // 1장 한 줄 · 5장 결합 문장(INT-4): 결합 판정(cross.ts — 화면 · 검사와 같은 판정)의 결합 쌍. 2장 · 3장이 고른 뒤라 남은 사전 모습만 쓴다.
  const crossCalc = pickCross(b, annualCrossOf(F, input.ziwei), touchOf, myeongriDict(), ziweiDict(), put);

  // 5 달 카드 13: 그 달 1~2위 신호의 장면 1~2(닿은 영역 먼저) + 쓰는 법 1(장면 짝 먼저).
  for (const m of F.months) {
    const sec = `months.cards.${m.key}`, top = byPts(m.signals).slice(0, 2);
    const scenes = top.flatMap((s, i) => take(b, sec, flowCands(b, s, i, ["장면"], true), 1));
    const pair = new Set(scenes.map(u => `${u.id}.use`));
    const useC = top.flatMap((s, i) => flowCands(b, s, i, ["쓰는 법"], true)).map(c => (pair.has(c.u.id) ? { ...c, rank: -1 } : c));
    put(sec, sec, "그 달 1~2위 신호의 장면 1~2 · 쓰는 법 1(닿은 영역 먼저 — 순위 100 이상은 닿은 영역 밖)", [...scenes, ...take(b, sec, useC, 1)]);
  }

  // 9 테스트로 본 나 × 올해(INT-5 — 갈래마다 · INTERP-01 §26 · R-2.1 §33 b): 기록이 있으면 친구 차이 10점 이상 · 입력 MBTI와 엇갈린 성향을 먼저 고른다(how.ts howTraitsOf) · 나만 = 내 성향 × 올해 테마(계산 값만) · 기록 없음 = MBTI · 명궁 · 일간으로 읽은 그 성향 쪽 + 모습 재료 1(how.ts look).
  //  쓰는 법은 10장 「내 성향으로」(use.self) 한 곳에: 9장 첫 성향 쪽 × 그 성향을 고른 십성 묶음의 M6 1(없으면 입력 MBTI의 그 묶음 쓰는 법 — annual-mbti 「→」 뒤).
  const traits = plan.traits;
  for (const t of traits) {
    const val = t.me !== null ? `${t.name} ${t.me}%(${t.desc})` : `${t.name} — ${t.desc}(${t.basis})`;
    // INT-5.1: 본문은 세기 말(% 없음 — 작가 지시) · 친구 차이는 10점 이상일 때만 사실 한 줄(풀이 없음) · 비교 표(나 · 친구 %)는 화면이 찍는다.
    const say = `성향 ${traitSay(t)}${t.band === "slight" ? "(60~69 — 강한 성향 장면으로 그리지 않음)" : ""}`;
    const first = t.first ? ` · 먼저 고름: ${t.first}` : "";
    const need = t.branch === "friends" ? `${NEED.calc}(나 + 친구: 표 ${val} · 친구 ${t.friend}% · ${say} · ${friendNeed(t)} · ${t.from}${first})`
      : t.branch === "self" ? `${NEED.calc}(나만: 표 ${val} × ${t.from} · ${say}${first})`
      : t.look ? `기록 없음 — ${val} × ${t.from} · 모습 재료 1` : `${NEED.calc}(기록 없음 — ${val} × ${t.from})`;
    put(`traits.items.${t.facet}`, "traits", need, t.look ? [howUnit(b, t.look, `${t.basis} — ${t.name}`, `HW|trait|${t.facet}`)] : []);
  }
  const st = plan.self;
  if (st) {
    const t = st.trait, k = (FACET_IDS as readonly string[]).includes(t.facet) ? `${t.facet}:${t.side > 0 ? "high" : "low"}@${t.group}` : null;
    let su = k ? take(b, "use.self", unitsOf("M6", k).map(u => ({ u, rank: 0, tier: 1 as const, dom: 0, sig: st.because, sigKey: `M6|${k}` })), 1) : [];
    if (!su.length && plan.profile.mbti) {
      const m = howMaterials(plan.profile).find(x => x.id === `mb.${plan.profile.mbti}.annual.${t.group}.use` && !b.used.has(x.id));
      if (m) su = [howUnit(b, m, st.because, `HW|self|${t.group}`)];
    }
    put("use.self", "use.self", `${st.because} — 그 성향 쪽의 쓰는 법 1 · 성향 ${traitSay(t)}`, su);
  }
  // 3장 시간 없음 「네 별 × 내 결」(INT-5): 사화마다 한 문장 — 계산 값만(별 dimensionTags × 그 사람 값이 같은 쪽으로 센 차원 — how.ts mine).
  if (!input.ziwei.hasChart) for (const m of plan.mine) put(`ziwei.stars.${m.mutagen}.mine`, "ziwei", `${NEED.calc}(네 별 × 내 결: ${m.because} — 별도 그 사람도 「${easyPoleOf(m.dim, m.side)}」 쪽)`, []);

  // 12 답의 카드(SELECT-02 §2.2-2 · §3): 뽑힌 카드 · 방향의 T1 뜻만(R-2.3 — 그 영역 칸 · 좋은 달과 잇는 말은 13장 line.lead). 위기 낱말이면 뜻 · 올해 · 조언(그대로). 카드는 각도, 운은 시기.
  put("fate", "fate", L.crisis ? "T1 그 카드 그 방향 칸(뜻 · 올해 · 조언 — 위기 낱말: 한 줄과 잇지 않음)" : "T1 그 카드 그 방향 칸(뜻 — 이 카드가 어떤 카드인가)", fateFields(L).map(t1));
  // 9 올해 계획(SELECT-02 §2.2-3): 분기 한 줄은 달 카드에서. 그 영역 좋은 달이 든 분기 한 줄에서 나의 한 줄을 다시 부른다.
  const monthLabels = F.months.map(m => m.label), bestLabels = lineArea.bestMonths.map(labelOf), recall = recallOf(monthLabels, bestLabels, L.crisis);
  // R-2.1 넓힌 신살 · 귀인(보기만 — 운 세기 밖): 계산 값 줄 + 뜻 한 줄(knowledge-v5 쉬운 이름). 정오 가정이면 시지는 보지 않는다.
  //  작가 브리프는 핵심 묶음만(CORE_MARKS 차례 — 해 · 달 모두) · 달은 2개까지(INTERP-01 §36). 2장 화면 근거는 해에 걸린 것 전부(annualView).
  const mn = marksNatal(input.myeongri.natal, input.assumed === true), md = myeongriDict(), markMeanings: Record<string, string> = {};
  const markText = (ms: readonly PeriodMark[]) => ms.map(x => { const e = md.get("shinsal", x.code); if (e?.easy) markMeanings[x.ko] = e.easy.text; return `${x.ko}(${x.basis})`; });
  put("plan.quarters", "plan", recall ? `${NEED.months}(새 재료 없음) · ${recall.label} 분기 한 줄에서 나의 한 줄을 다시 부른다(${lineArea.name} ${lineArea.bestLabel} ${recall.months.join(" · ")})` : `${NEED.months}(새 재료 없음)`, []);

  const lucks = F.lucks.map(luckOf);
  return {
    version: ANNUAL_BRIEF_VERSION, key: input.key, seed: hash32(input.key), callName: input.callName,
    situation: { ...sit, label: `${SITUATION_KO.job[sit.job]} · ${SITUATION_KO.love[sit.love]}`, raw: { job: (input.raw && RAW_SITUATION_KO.job[input.raw.jobStatus]) || SITUATION_KO.job[sit.job], love: (input.raw && RAW_SITUATION_KO.love[input.raw.relationshipStatus]) || SITUATION_KO.love[sit.love] } },
    calc: {
      year: F.year, ganji: Y.ganji, ganjiKo: Y.ganjiKo, term: Y.term, startKst: Y.startKst, stemGod: TEN_GOD_KO[Y.stemGod], branchGod: TEN_GOD_KO[Y.branchGod],
      top: lucks.slice(0, 3), lucks, best: F.best.map(labelOf), rest: F.rest.map(labelOf),
      areas: F.areas.map(a => ({ id: a.id, name: a.name, level: LEVEL_KO[a.level], n: a.n, bestLabel: a.bestLabel, bestMonths: a.bestMonths.map(labelOf), lucks: a.lucks.map(l => l.name), signals: touchOf(a.id).map(s => s.text) })),
      months: F.months.map((m: FortuneUnit) => ({
        key: m.key, label: m.label, term: m.term, ganji: m.ganji, ganjiKo: m.ganjiKo, stemGod: TEN_GOD_KO[m.stemGod], branchGod: TEN_GOD_KO[m.branchGod],
        lucks: m.lucks.map(luckOf), top: m.lucks.slice(0, 2).map(l => l.name), good: m.good, rest: m.rest,
        areas: Object.fromEntries(AREAS.map(a => [a.id, LEVEL_KO[areaLevelOf(a.id, m.areas[a.id])]])) as Record<AreaId, string>,
        signals: m.signals.map(s => s.text), best: F.best.includes(m.key), restMonth: F.rest.includes(m.key), marks: markText(coreMarksOf(periodMarksOf(mn, m.pillar), CORE_MARKS_PER_MONTH)),
      })),
      yearSignals: Y.signals.map(s => s.text),
      yearMarks: markText(coreMarksOf(periodMarksOf(mn, Y.pillar))), markMeanings,
      traits: traits.map(t => ({ facet: t.facet, name: t.name, desc: t.desc, branch: t.branch, me: t.me, friend: t.friend, basis: t.basis, from: t.from, gap: t.gap, say: traitSay(t), band: t.band ? BAND_KO[t.band] || "보통" : null, friendSay: t.friendSay, friendPoints: t.friendPoints })),
      how: {
        mbti: plan.profile.mbti, dayMaster: dayMasterName(plan.profile.dayMaster), stars: plan.profile.stars.map(x => STAR_NAMES[x].ko),
        values: Object.values(plan.profile.dims).flatMap(h => (h ? [axisCalc(h)] : [])),
        pairs: Object.values(plan.pairs).map(pr => ({ area: pr!.area, what: whatText(pr!.what), whatWord: pr!.what.word, how: axisCalc(pr!.how), because: pairCalc(pr!.what, pr!.how) })),
        single: plan.single.map(x => ({ area: x.area, why: x.why })),
        line: lp ? { area: lp.area, how: axisCalc(lp.how), stars: lp.stars.map(x => `${x.mutagenKo} ${x.starKo} · ${x.palaceKo}`), because: pairCalc(lp.what, lp.how) } : null,
        mine: input.ziwei.hasChart ? [] : plan.mine.map(m => ({ mutagen: m.mutagen, star: m.starKo, dim: m.dim, name: m.name, starPole: easyPoleOf(m.dim, m.side), how: axisCalc(m.how), because: m.because })),
        self: st ? st.because : null,
      },
      tarot: { n: T.n, ko: T.ko, en: T.en, roman: T.roman, reversed: input.tarot.reversed, words: input.tarot.reversed ? T.reversed : T.upright },
      restSignal: restTop ? { text: restTop.text, key: restTop.ref.key } : null,
      line: {
        kind: L.kind, text: L.text, area: L.area, areaName: lineArea.name, areaFrom: L.areaFrom,
        level: LEVEL_KO[lineArea.level], n: lineArea.n, quiet: lineQuiet, bestLabel: lineArea.bestLabel, bestMonths: bestLabels, restMonths: F.rest.map(labelOf),
        signals: touchOf(L.area).map(s => s.text), lucks: lineArea.lucks.map(l => l.name),
        askAs: ASK_AS[L.kind], crisis: L.crisis, decision: L.decision, masked: L.masked,
        cardField: cardFieldOf(L), recall,
      },
      ziwei: zwCalc,
      myeongri: mrCalc,
      cross: crossCalc,
    },
    slots: [...filled].sort((x, y) => bookOrder(x.path) - bookOrder(y.path)),
  };
}
/** 책 차례(SELECT-02 §2.2 · INT-2 판 2.2): 표지 · 한눈에 · 큰 흐름 · 올해 네 별(3) · 영역 · 열두 달 · 내 결로 · 나의 한 줄 · 운명 카드 · 올해 계획. */
export const BOOK_ORDER = ["cover", "glance", "flow", "ziwei", "areas", "months", "traits", "use", "plan", "fate", "line"] as const;
const bookOrder = (path: string) => (BOOK_ORDER as readonly string[]).indexOf(path.split(".")[0]);

// ---------- 브리프 검사(시험 · 측정이 쓴다) ----------
export type BriefProblemKind =
  | "빈 칸" | "같은 단위" | "조건 어긋남" | "쓰는 법 둘" | "같은 신호 같은 영역 · 종류"
  | "영역 카드 첫 장면" | "해 볼 것 신호" | "신호 묶음" | "위로 칸" | "7장 칸" | "8장 칸" | "9장 칸" | "3장 칸" | "2장 칸" | "풀이 칸 쓰는 법" | "결합 칸" | "결합 쌍" | "근거 없는 처방";
export type BriefProblem = { readonly kind: BriefProblemKind; readonly path: string; readonly detail: string };
/**
 * 모두 0이어야 한다(SELECT §7 · SELECT-02 §2 · §4 · §5).
 *  빈 칸(재료가 필요한 칸에 단위 0) · 같은 단위 두 번 · 조건 어긋남 · 한 절에 쓰는 법 둘 · 같은 신호 같은 「영역 · 종류」(MAT-3)
 *  영역 카드 첫 장면(영역 카드 · 7장: 첫 장면이 그 영역 domain이 아님 · 생활 장면이 사랑 칸에 · 단위가 그 영역 밖)
 *  해 볼 것 신호(해 볼 것이 그 영역 밖이거나, 첫 장면과 같은 신호 · 같은 영역의 쓰는 법이 남아 있는데 다른 신호 것)
 *  신호 묶음(묶음이 단위 차례와 다르거나 한 묶음에 두 신호) · 위로 칸 · 7장 칸 · 8장 칸 · 9장 칸.
 */
export function briefProblems(br: AnnualBrief): BriefProblem[] {
  const out: BriefProblem[] = [], seen = new Map<string, string>(), uses = new Map<string, number>(), sigUse = new Map<string, string>();
  const src = new Map(briefPool().all.map(u => [u.id, u] as const));
  const noUnits = Object.values(NEED) as string[];
  for (const s of br.slots) {
    if (!noUnits.some(p => s.need.startsWith(p)) && s.units.length === 0) out.push({ kind: "빈 칸", path: s.path, detail: s.need });
    for (const u of s.units) {
      if (seen.has(u.id)) out.push({ kind: "같은 단위", path: s.path, detail: `${u.id} — ${seen.get(u.id)}에서 씀` }); else seen.set(u.id, s.path);
      const x = src.get(u.id);
      if (x && (condTier(x.requires, br.situation) === null || (x.domain === "marriage" && condTier(x.requires, br.situation) !== 0))) out.push({ kind: "조건 어긋남", path: s.path, detail: `${u.id} ${JSON.stringify(x.requires)}` });
      if (u.kind === "쓰는 법") uses.set(s.section, (uses.get(s.section) ?? 0) + 1);
      const dk = `${u.why.key}|${u.domain}|${u.kind}`;
      if (sigUse.has(dk)) out.push({ kind: "같은 신호 같은 영역 · 종류", path: s.path, detail: `${u.id} — ${sigUse.get(dk)}와 같은 ${u.why.key} ${u.domain} ${u.kind}` }); else sigUse.set(dk, `${s.path} ${u.id}`);
    }
    const ids = s.units.map(u => u.id).join(","), sigOf = new Map(s.units.map(u => [u.id, u.why.signal] as const));
    if (s.groups.flatMap(g => g.ids).join(",") !== ids || s.groups.some(g => g.ids.some(id => sigOf.get(id) !== g.signal)) || new Set(s.groups.map(g => g.signal)).size !== s.groups.length)
      out.push({ kind: "신호 묶음", path: s.path, detail: s.groups.map(g => `${g.signal}: ${g.ids.join(" ")}`).join(" / ") });
  }
  for (const [sec, n] of uses) if (n > 1) out.push({ kind: "쓰는 법 둘", path: sec, detail: `${n}개` });

  // 영역 카드 · 7장(SELECT-02 §5-1 · §5-3).
  const ln = br.calc.line, slot = (p: string) => br.slots.find(s => s.path === p);
  const areaSlots = [...br.calc.areas.map(a => [`areas.${a.id}`, a.id] as const), ...(ln.crisis ? [] : [["line", ln.area] as const])];
  for (const [path, area] of areaSlots) {
    const s = slot(path); if (!s) continue;
    // INT-5: 영역 카드의 쓰는 법은 10장 칸(use.areas.<영역>)에 — 「어떻게」 재료(MB · DM · ZM)는 해 볼 것이 아니다.
    const useS = path === "line" ? s : slot(`use.${path}`);
    const doms = areaDomains(area, br.situation), scenes = s.units.filter(u => u.kind === "장면"), tip = useS?.units.find(u => u.kind === "쓰는 법" && !HOW_ROWS.has(u.row));
    const eff = (u: BriefUnit) => { const x = src.get(u.id); return x ? domainOf(x) : u.domain; };
    const f0 = scenes[0], f0src = f0 && src.get(f0.id);
    if (f0 && (!doms.includes(f0.domain) || (f0src && isLifeScene(f0src)))) out.push({ kind: "영역 카드 첫 장면", path, detail: `${f0.id} — ${f0.domain}${f0src && isLifeScene(f0src) ? " 생활 장면" : ""}(그 영역 ${doms.join(" · ")})` });
    for (const u of s.units) if (u !== tip && !doms.includes(eff(u))) out.push({ kind: "영역 카드 첫 장면", path, detail: `${u.id} — ${eff(u)}${eff(u) !== u.domain ? `(생활 장면 · ${u.domain})` : ""}는 그 영역(${doms.join(" · ")}) 밖` });
    if (tip && area === "love" && src.get(tip.id) && isLifeScene(src.get(tip.id)!)) out.push({ kind: "영역 카드 첫 장면", path, detail: `${tip.id} — 생활 쓰는 법이 사랑 칸에` });
    if (f0 && !tip) out.push({ kind: "해 볼 것 신호", path, detail: `해 볼 것 없음(장면 ${scenes.map(u => u.id).join(" ")})` });
    if (!f0 || !tip) continue;
    // 그 영역 쓰는 법이 남았는지(이 칸이 본 열쇠 — 관계는 닿은 자리만). INT-5.1: 10장 영역 칸은 근거 없는 생활 · 건강 처방을 고르지 않으므로 남은 것으로 세지 않는다.
    const rxOk = (x: Src) => !(path !== "line" && isLifeRx(x.text));
    const usable = (x: Src, k: BriefKey, inArea: boolean) => x.kind === "쓰는 법" && !x.legacy && rxOk(x) && `${x.row}|${x.key}` === k.key && (inArea ? doms.includes(domainOf(x)) : !(isLifeScene(x) && area !== "change"))
      && condTier(x.requires, br.situation) !== null && !(x.domain === "marriage" && condTier(x.requires, br.situation) !== 0)
      && !(x.row === "P2" && x.seat && !(k.seats ?? []).includes(x.seat)) && !seen.has(x.id) && !sigUse.has(`${k.key}|${x.domain}|쓰는 법`);
    if (!doms.includes(eff(tip))) {
      const left = briefPool().all.filter(x => (s.keys ?? []).some(k => usable(x, k, true)));
      if (left.length || !s.keys?.length) out.push({ kind: "해 볼 것 신호", path, detail: `${tip.id} — ${eff(tip)}는 그 영역 밖${left.length ? `(그 영역 쓰는 법 ${left.map(x => x.id).join(" · ")}가 남아 있음)` : "(본 열쇠 기록 없음)"}` });
      else if (tip.why.signal !== f0.why.signal) {
        const sameSig = briefPool().all.filter(x => (s.keys ?? []).some(k => k.signal === f0.why.signal && usable(x, k, false)));
        if (sameSig.length) out.push({ kind: "해 볼 것 신호", path, detail: `${tip.id} — 첫 장면 신호의 다른 영역 쓰는 법 ${sameSig.map(x => x.id).join(" · ")}가 남아 있음` });
      }
      continue;
    }
    if (tip.why.key !== f0.why.key) {
      const [row, ...rest] = f0.why.key.split("|"), key = rest.join("|");
      const left = briefPool().all.filter(x => x.row === row && x.key === key && x.kind === "쓰는 법" && !x.legacy && rxOk(x) && doms.includes(domainOf(x))
        && condTier(x.requires, br.situation) !== null && !(x.domain === "marriage" && condTier(x.requires, br.situation) !== 0)
        && !(x.row === "P2" && x.seat && !(f0.why.seats ?? []).includes(x.seat))
        && !seen.has(x.id) && !sigUse.has(`${f0.why.key}|${x.domain}|쓰는 법`));
      if (left.length) out.push({ kind: "해 볼 것 신호", path, detail: `${tip.id}(${tip.why.key}) — 첫 장면 ${f0.id}와 같은 신호의 쓰는 법 ${left.map(x => x.id).join(" · ")}가 남아 있음` });
    }
  }
  // 3장 칸(INT-2 · INT-3 G1): 장 머리 + 사화 넷이 다 있고 · 사화 넷의 뜻(왜)은 장 머리에만(한 번) · 자미 사전 밖 단위 0 · 마무리 재료(시키는 문장) 0 ·
  //  시간 있음 = 사화마다 「당신에게는」 틀(지금 맥락) · 시간 없음 = 궁 · 명반 · 칸 낱말 단위 0.
  const zd = ziweiDict(), zc = br.calc.ziwei;
  const closing = new Set([...zd.mutagens.values(), ...zd.stars.values(), ...zd.palaces.values()].flatMap(e => e.closing.map(l => l.src)));
  const zwPaths = ["ziwei.lead", ...zc.rows.map(r => `ziwei.stars.${r.mutagen}`)];
  const mutagenWhy = new Map(zc.rows.map(r => [zd.mutagens.get(r.mutagen as never)?.why?.src ?? "", r.mutagenKo] as const));
  for (const p of zwPaths) {
    const s = slot(p);
    if (!s) { out.push({ kind: "3장 칸", path: p, detail: "칸 없음" }); continue; }
    for (const u of s.units) {
      if (u.row !== "ZW") out.push({ kind: "3장 칸", path: p, detail: `${u.id} — 자미 사전 밖 재료(${u.row})` });
      if (closing.has(u.id)) out.push({ kind: "3장 칸", path: p, detail: `${u.id} — 마무리 재료(시키는 문장)를 풀이 칸에` });
      if (!zc.hasChart && ZIWEI_NO_TIME_SKIP.test(u.text)) out.push({ kind: "3장 칸", path: p, detail: `${u.id} — 출생 시간 없음 책에 궁 · 명반 · 칸 낱말` });
      if (p !== "ziwei.lead" && mutagenWhy.has(u.id)) out.push({ kind: "3장 칸", path: p, detail: `${u.id} — 사화 뜻은 장 머리에 한 번(G1)` });
    }
    const r = zc.rows.find(x => `ziwei.stars.${x.mutagen}` === p);
    if (r && zc.hasChart && !s.units.some(u => u.kind === "지금 맥락" && u.text.startsWith("당신에게는"))) out.push({ kind: "3장 칸", path: p, detail: "「당신에게는」 틀 없음" });
  }
  const lead = slot("ziwei.lead");
  for (const [src, ko] of mutagenWhy) if (lead && !lead.units.some(u => u.id === src)) out.push({ kind: "3장 칸", path: "ziwei.lead", detail: `${ko}의 뜻(왜) 없음 — 장 머리에 한 번` });
  // 2장 칸(INT-3 해석 사슬): 단계 다섯이 다 있고 · 명리 사전 밖 재료 0 · 마무리 재료 0 · 명리 재료는 2장 밖에 없음. 빈 칸 검사(위)는 계산 값만 칸을 뺀 나머지.
  const md = myeongriDict();
  const mrClosing = new Set([...md.entries.values()].flatMap(m => [...m.values()]).flatMap(e => e.closing.map(l => l.src)));
  const stepPaths = ANNUAL_STEPS.map(k => STEP_PATHS[k]);
  for (const p of stepPaths) {
    const s = slot(p);
    if (!s) { out.push({ kind: "2장 칸", path: p, detail: "칸 없음" }); continue; }
    for (const u of s.units) {
      if (u.row !== "MR") out.push({ kind: "2장 칸", path: p, detail: `${u.id} — 명리 사전 밖 재료(${u.row})` });
      if (mrClosing.has(u.id) || isDirective(u.text)) out.push({ kind: "2장 칸", path: p, detail: `${u.id} — 마무리 재료(시키는 문장)를 풀이 칸에` });
    }
  }
  if (br.calc.myeongri.decade.state === "uncertain" && !slot(STEP_PATHS.decade)?.need.includes(MR_UNCERTAIN)) out.push({ kind: "2장 칸", path: STEP_PATHS.decade, detail: `대운 미정인데 「${MR_UNCERTAIN}」 없음` });
  // INT-5: 10장 「올해 전체로」(use.year)는 채움 고리의 마무리 문장(명리 사전 closing)만 — 그 밖 명리 재료 0.
  for (const s of br.slots) if (!stepPaths.includes(s.path) && !isCrossPath(s.path)) for (const u of s.units) if (u.row === "MR" && !(s.path === "use.year" && mrClosing.has(u.id))) out.push({ kind: "2장 칸", path: s.path, detail: `${u.id} — 명리 사전 재료가 2장 · 결합 칸 밖에` });
  for (const old of ["flow.signal", "flow.situation"]) for (const s of br.slots) if (s.path.startsWith(old)) out.push({ kind: "2장 칸", path: s.path, detail: "INT-3에서 뺀 칸(신호 · 상황 문단 → 단계 칸)" });
  // 풀이 칸 쓰는 법(INT-2 결정 ⑩): 쓰는 법은 마무리 칸(10장 use · 11장 달 카드 해 볼 것 · 13장 한 줄)만 — 성향 칸 · 단계 칸 · 3장 칸에 쓰는 법 0.
  //  INT-5: 영역 카드(5장 areas.<영역> — 풀이)의 쓰는 법도 10장 use.areas로 옮겼다 — 영역 카드 칸에 쓰는 법 0.
  for (const s of br.slots) if (/^(traits\.items\.|flow\.steps\.|ziwei\.|areas\.[a-z]+$)/.test(s.path)) for (const u of s.units) if (u.kind === "쓰는 법") out.push({ kind: "풀이 칸 쓰는 법", path: s.path, detail: u.id });
  // INT-5: 13장 자미 한 문장(line.star)은 그 사화 · 별의 마무리 문장(자미 사전 closing)만.
  for (const s of br.slots) if (!zwPaths.includes(s.path) && !isCrossPath(s.path)) for (const u of s.units) if (u.row === "ZW" && !(s.path === "line.star" && closing.has(u.id))) out.push({ kind: "3장 칸", path: s.path, detail: `${u.id} — 자미 재료가 3장 · 결합 칸 밖에` });
  // 결합 쌍(INT-5 · INTERP-01 §18): 10장 영역 칸 = 운의 쓰는 법 1 + (결합 쌍이면) 「어떻게」 재료 1 · 근거 하나뿐인 쌍 0 · 13장 how · star · 3장 mine 칸 = 계획 그대로 · 「어떻게」 재료는 10 · 13장 · 9장(기록 없음)만.
  const hw = br.calc.how, pairAreas = new Set(hw.pairs.map(x => x.area));
  for (const a of br.calc.areas) {
    const p = `use.areas.${a.id}`, s = slot(p);
    if (!s) { out.push({ kind: "결합 쌍", path: p, detail: "칸 없음" }); continue; }
    const how = s.units.filter(u => HOW_ROWS.has(u.row)), use = s.units.filter(u => !HOW_ROWS.has(u.row));
    if (use.length > 1 || use.some(u => u.kind !== "쓰는 법")) out.push({ kind: "결합 쌍", path: p, detail: `운 재료 ${use.map(u => `${u.kind} ${u.id}`).join(" · ")}(운의 쓰는 법 1까지)` });
    if (pairAreas.has(a.id) ? how.length !== 1 : how.length !== 0) out.push({ kind: "결합 쌍", path: p, detail: `${pairAreas.has(a.id) ? "결합 쌍" : "결합 쌍 아님"}인데 「어떻게」 재료 ${how.length}` });
    if (pairAreas.has(a.id) && !use.length) out.push({ kind: "결합 쌍", path: p, detail: "근거 하나(「어떻게」만) — 운의 쓰는 법 없음" });
    const pr = hw.pairs.find(x => x.area === a.id);
    if (pr && (!pr.whatWord || !pr.how.word || !pr.how.basis)) out.push({ kind: "결합 쌍", path: p, detail: "근거 하나뿐인 결합 쌍(무엇 · 어떻게 낱말 중 하나 없음)" });
  }
  const hwWant = new Set([...(hw.line ? ["line.how"] : []), ...(hw.line?.stars.length ? ["line.star"] : []), ...hw.mine.map(m => `ziwei.stars.${m.mutagen}.mine`), ...(hw.self ? ["use.self"] : []), "use.year"]);
  const newPaths = br.slots.filter(s => /^(line\.(how|star)|ziwei\.stars\.[a-z]+\.mine|use\.(self|year))$/.test(s.path)).map(s => s.path);
  for (const p of newPaths) if (!hwWant.has(p)) out.push({ kind: "결합 쌍", path: p, detail: "계획(how.ts)에 없는 칸" });
  for (const p of hwWant) if (!newPaths.includes(p)) out.push({ kind: "결합 쌍", path: p, detail: "계획(how.ts)에 있는데 칸 없음" });
  for (const s of br.slots) if (!/^(use\.areas\.|use\.self$|line\.how$|traits\.items\.)/.test(s.path)) for (const u of s.units) if (HOW_ROWS.has(u.row)) out.push({ kind: "결합 쌍", path: s.path, detail: `${u.id} — 「어떻게」 재료가 10 · 13장 · 9장 밖에` });
  for (const s of br.slots) if (/^traits\.items\./.test(s.path) && s.units.length && !br.calc.traits.some(t => `traits.items.${t.facet}` === s.path && t.branch === "none")) out.push({ kind: "결합 쌍", path: s.path, detail: "측정 성향 칸에 재료(측정 갈래는 계산 값만)" });
  // INT-5.1 10장 글 규칙: 영역 칸 · 올해 전체로(세운 신호 대신 길)의 운 쓰는 법에 근거 없는 생활 · 건강 처방 0. R-2.1: 첫머리 틀 검사는 틀과 함께 지움.
  for (const s of br.slots) if (/^use\.(areas\.|year$)/.test(s.path)) for (const u of s.units) if (u.kind === "쓰는 법" && !HOW_ROWS.has(u.row) && u.row !== "MR" && isLifeRx(u.text)) out.push({ kind: "근거 없는 처방", path: s.path, detail: `${u.id} 「${lifeRxHit(u.text)}」 — 생활 · 건강 처방(먹는 시각 · 잠 · 운동 · 횟수)` });
  // 결합 칸(INT-4): 칸 = 판정(1장 한 줄은 겹침 영역이 있을 때만 · 5장은 결합 쌍마다) · 1장 한 줄은 계산 값만 · 5장은 명리 모습 0~1 + 자미 모습 0~1(다른 재료 · 쓰는 법 · 시키는 문장 0) ·
  //  근거 하나뿐인 쌍 0 · 출생 시간 없음 = 결합 칸 0.
  const cc = br.calc.cross, crossWant = new Set([...(cc.glance ? [CROSS_GLANCE_PATH] : []), ...cc.pairs.map(p => crossAreaPath(p.area))]);
  const have = br.slots.filter(s => isCrossPath(s.path));
  for (const s of have) if (!crossWant.has(s.path)) out.push({ kind: "결합 칸", path: s.path, detail: cc.hasChart ? "판정에 없는 결합 칸" : "출생 시간 없음 책에 결합 칸" });
  for (const w of crossWant) if (!have.some(s => s.path === w)) out.push({ kind: "결합 칸", path: w, detail: "판정에 있는데 칸 없음" });
  if (cc.glance && !cc.pairs.some(p => p.area === cc.glance && p.relation === "겹침")) out.push({ kind: "결합 칸", path: CROSS_GLANCE_PATH, detail: `1장 한 줄 영역 ${cc.glance}가 겹침 쌍이 아님` });
  for (const p of cc.pairs) if (!p.myeongri.level || !p.ziwei.length) out.push({ kind: "결합 칸", path: crossAreaPath(p.area), detail: "근거 하나뿐인 결합 쌍" });
  for (const s of have) {
    if (s.path === CROSS_GLANCE_PATH && (s.units.length || !s.need.startsWith(NEED.calc))) out.push({ kind: "결합 칸", path: s.path, detail: "1장 한 줄은 계산 값만" });
    const mr = s.units.filter(u => u.row === "MR"), zw = s.units.filter(u => u.row === "ZW"), rest = s.units.filter(u => u.row !== "MR" && u.row !== "ZW");
    if (mr.length > 1 || zw.length > 1 || rest.length) out.push({ kind: "결합 칸", path: s.path, detail: `재료 명리 ${mr.length} · 자미 ${zw.length} · 그 밖 ${rest.length}(명리 · 자미 모습 하나씩까지)` });
    for (const u of s.units) if (u.kind === "쓰는 법" || isDirective(u.text) || closing.has(u.id) || mrClosing.has(u.id)) out.push({ kind: "결합 칸", path: s.path, detail: `${u.id} — 쓰는 법 · 마무리 재료(시키는 문장)를 풀이 칸에` });
  }
  // 위로 칸(SELECT-02 §4).
  const c = slot("glance.comfort"), r = br.calc.restSignal;
  if (!c) out.push({ kind: "위로 칸", path: "glance.comfort", detail: "칸 없음" });
  else if (r ? c.units.length !== 1 || c.units[0].row !== "R1" || c.units[0].why.key !== `R1|${r.key}` : c.units.length !== 0 || !c.need.startsWith(NEED.topMeaning))
    out.push({ kind: "위로 칸", path: c.path, detail: `${r ? `쉬어 갈 신호 ${r.key}` : "쉬어 갈 신호 없음"} · ${c.units.map(u => u.id).join(" ") || "단위 없음"}` });
  // 7장 칸(SELECT-02 §2.2-1).
  const l7 = slot("line");
  if (!l7) out.push({ kind: "7장 칸", path: "line", detail: "칸 없음" });
  else if (ln.crisis ? l7.units.length !== 0 || !l7.need.startsWith(NEED.guide)
    : l7.units.length !== 2 || l7.units.filter(u => u.kind === "장면").length !== 1 || l7.units.filter(u => u.kind === "쓰는 법").length !== 1 || !l7.need.includes(ln.askAs) || ln.askAs !== ASK_AS[ln.kind] || (!!ln.decision && !l7.need.includes(DECISION_ONLY)) || ln.quiet !== (ln.n === 0))
    out.push({ kind: "7장 칸", path: "line", detail: `${ln.crisis ? "위기" : `${ln.kind} · ${ln.area}${ln.decision ? ` · ${ln.decision}` : ""}`} · ${l7.units.map(u => `${u.kind} ${u.id}`).join(" / ") || "단위 없음"} · ${l7.need}` });
  // 답의 카드 칸(SELECT-02 §2.2-2 · §3 · R-2.3): 12장 fate = 뜻(위기 낱말이면 뜻 · 올해 · 조언) · 13장 line.lead = 한 줄 영역의 카드 칸(위기 낱말이면 칸 없음). 한 단위는 한 칸에.
  const side = br.calc.tarot.reversed ? "reversed" : "upright", idOf = (f: TarotField) => `t1.${br.calc.tarot.n}.${side}.${f}`;
  const want = fateFields(ln).map(idOf), fate = slot("fate"), wantLine = lineCardFields(ln).map(idOf), lineLead = slot("line.lead");
  if (!fate || fate.units.map(u => u.id).join(",") !== want.join(",") || ln.cardField !== cardFieldOf(ln))
    out.push({ kind: "8장 칸", path: "fate", detail: `${fate?.units.map(u => u.id).join(" ") ?? "칸 없음"} — ${want.join(" ")}` });
  if (ln.crisis ? !!lineLead : !lineLead || lineLead.units.map(u => u.id).join(",") !== wantLine.join(","))
    out.push({ kind: "8장 칸", path: "line.lead", detail: `${lineLead ? lineLead.units.map(u => u.id).join(" ") || "단위 없음" : "칸 없음"} — ${wantLine.join(" ") || "칸 없음(위기 낱말)"}` });
  // 9장 칸(SELECT-02 §2.2-3).
  const rc = recallOf(br.calc.months.map(m => m.label), ln.bestMonths, ln.crisis), plan = slot("plan.quarters");
  if (JSON.stringify(rc) !== JSON.stringify(ln.recall) || !plan || (rc && !plan.need.includes(`${rc.label} 분기`)))
    out.push({ kind: "9장 칸", path: "plan.quarters", detail: `${JSON.stringify(ln.recall)} — ${JSON.stringify(rc)}` });
  return out;
}
