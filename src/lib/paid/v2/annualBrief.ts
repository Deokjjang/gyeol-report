import "server-only";
/**
 * 신년운 브리프(MAT-3 · MAT-3.1 — SELECT-01 §2~§4 · SELECT-02 §2~§5 · MATERIALS-01 §5) — 서버 전용. 운 계산 결과 + 상황 + 측정 면 + 타로 배정 + 나의 한 줄 → 1층 계산 값 묶음 + 칸마다 고른 재료 단위(id · 글 · 종류 · 고른 까닭 · 신호 묶음).
 * R-2 작가(v17)가 받을 꼴 그대로다. MAT-3 · MAT-3.1에서는 Claude Code가 작가 대신 이 브리프로 시안 글을 쓴다(호출 0).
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
import { AREAS, LUCK_OF, LEVEL_KO, TEN_GOD_KO, areaLevelOf, type AreaId, type Fortune, type FortuneUnit, type Signal } from "./fortune";
import { quarterCuts, traitsOf, type MeasureRow, type Trait } from "./annualView";
import { TAROT, type TarotDraw } from "./tarot";
import { GROUP_GODS } from "../products/common";
import { hash32 } from "../../mirror/hash";
import type { TenGod } from "../../saju/types";
import type { TarotField, V2Kind, V2Requires, V2Unit } from "../../../data/paid/v2/schema";
import type { AnnualLine, Decision, Masked } from "./annualInput";
import { crisisOf } from "./lineWords";
import tgpFile from "../../../data/knowledge-v5/timeline/ten-god-period.json";
import { ziweiViewOf, type AnnualZiwei } from "./ziwei";
import { fillZiweiFrame, ziweiDict, type ZiweiDict } from "./ziweiDict";
import type { PrincipleEntry, PrincipleLine } from "./principle";
import { MUTAGEN_NAMES, PALACE_NAMES, STAR_NAMES, type MajorStarId } from "../../ziwei/ids";
import { SAJU_FOUNDATION_KNOWLEDGE } from "../../report-knowledge/sajuFoundationKnowledge";

export const ANNUAL_BRIEF_VERSION = "annual-brief-3" as const;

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
  readonly tarot: TarotDraw;
  /** 나의 한 줄(annualInput.ts parseAnnualInput이 거른 값 — SELECT-02 §2). */
  readonly line: AnnualLine;
  /** 3장 자미 값(INT-2 — 발행 때 고정한 AnnualZiwei. 출생 시간 없음이면 hasChart false). */
  readonly ziwei: AnnualZiwei;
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
type Row = "P1" | "P1s" | "P2" | "P3" | "P4" | "M6" | "C1" | "R1" | "T1" | "KV5" | "ZW";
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
let pool: Pool | null = null;
/** 고르는 데 쓰는 모든 단위: v2 재료(P1 · P1s · P2 · P3 · P4 · M6 · C1 · R1) + 십성 뜻(knowledge-v5 foundation · ten-god-period) + 옛 장면(ten-god-period 해 · 달 장면). */
export function briefPool(): Pool {
  if (pool) return pool;
  const m = materials(), out: Src[] = [];
  for (const row of ["P1", "P1s", "P2", "P3", "P4", "M6", "C1", "R1"] as const) for (const u of m.byRow[row]) out.push(fromV2(u, row));
  for (const tg of Object.keys(FOUNDATION_KEY) as TenGod[]) {
    const f = SAJU_FOUNDATION_KNOWLEDGE.find(x => x.id === `foundation:ten_god:${FOUNDATION_KEY[tg]}`) as unknown as { id: string; labelKo: string; definition: { text: string }; editorial?: { positive?: string } } | undefined;
    if (f) out.push({ id: f.id, row: "KV5", key: tg, kind: "뜻", domain: "common", text: `${f.labelKo} — ${f.definition.text} ${f.editorial?.positive ?? ""}`.trim(), requires: ANY, legacy: false, source: [f.id] });
  }
  for (const e of (tgpFile as { entries: readonly TgpEntry[] }).entries) {
    out.push({ id: `kv5.tgp.${e.tenGod}.year.mean`, row: "KV5", key: e.tenGod, kind: "뜻", domain: "common", text: e.year.meaning, requires: ANY, legacy: true, source: [...e.sources] });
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
};
export type AnnualBrief = {
  readonly version: typeof ANNUAL_BRIEF_VERSION; readonly key: string; readonly seed: number; readonly callName: string;
  readonly situation: BriefSituation & { readonly label: string };
  /** 1층 계산 값(단정해서 쓴다 — MATERIALS-03 §1). */
  readonly calc: {
    readonly year: number; readonly ganji: string; readonly ganjiKo: string; readonly term: string; readonly startKst: string;
    readonly stemGod: string; readonly branchGod: string;
    readonly top: readonly BriefLuck[]; readonly lucks: readonly BriefLuck[];
    readonly best: readonly string[]; readonly rest: readonly string[];
    readonly areas: readonly { readonly id: AreaId; readonly name: string; readonly level: string; readonly n: number; readonly bestLabel: string; readonly bestMonths: readonly string[]; readonly lucks: readonly string[]; readonly signals: readonly string[] }[];
    readonly months: readonly BriefMonth[];
    readonly yearSignals: readonly string[];
    readonly traits: readonly { readonly facet: string; readonly name: string; readonly desc: string; readonly me: number; readonly friend: number | null; readonly from: string }[];
    readonly tarot: { readonly n: number; readonly ko: string; readonly en: string; readonly roman: string; readonly reversed: boolean; readonly words: readonly string[] };
    /** 그해 가장 센 쉬어 갈 신호(위로 한 줄 — SELECT-02 §4). 없으면 null(가장 센 운의 뜻으로). */
    readonly restSignal: { readonly text: string; readonly key: string } | null;
    readonly line: BriefLineCalc;
    /** 3장 자미 계산 값(단정해서 쓴다): 그해 사화 4(별 · 떨어진 궁 · 영역) · 유년 명궁 · 대한. 출생 시간 없음이면 궁 값 없음. */
    readonly ziwei: BriefZiweiCalc;
  };
  readonly slots: readonly BriefSlot[];
};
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
  const useC = [...cands(base, 0, "쓰는 법"), ...cands(gods, 10, "쓰는 법")]
    .map(c => (c.u.id === pair ? { ...c, rank: -2 } : !first ? c : c.sigKey === first.why.key ? { ...c, rank: -1 } : c.sig === first.why.signal ? { ...c, rank: -0.5 } : c));
  let tip = take(b, sec, useC, 1), offTip = false;
  if (first && !tip.length) {
    // 그 영역 밖: 첫 장면 신호 → 다른 신호(닿은 영역 먼저 · 생활 쓰는 법은 변화가 아니면 빼고 · 사랑이면 생활 빼고).
    const sigs = [...base, ...gods], firstSig = sigs.find(s => s.text === first.why.signal);
    const offOf = (s: Signal, rank: number) => flowCands(b, s, rank, ["쓰는 법"], true).filter(c => !c.u.legacy && !(isLifeScene(c.u) && a !== "change"));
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
 * 3장 칸 둘 묶음(장 머리 한 줄 · 사화 넷) — 자미 사전에서만 고른다. 같은 문장(재료 id)은 책에서 한 번(장 안 두 사화가 같은 궁이면 궁 재료는 앞 사화에만).
 *  장 머리: 그해 사화 규칙(뜻 · 모습) + 시간 있음이면 유년 명궁 규칙(뜻) · 그 사람 틀(지금 맥락).
 *  사화마다(신호 묶음 = 값 하나): ① 사화(뜻 · 모습 2 · 그늘 1) ② 별(뜻 · 모습 1) ③ 시간 있음 — 떨어진 궁(뜻 + 첫 사화에만 「떨어진 궁」 규칙 뜻) ④ 별 × 궁 칸 모습(있는 만큼) · 그 사람 틀(지금 맥락).
 *  마무리 재료(시키는 문장)는 고르지 않는다(풀이 구간). 같은 꼴 후보는 책 열쇠 씨앗(hash32)으로 돌려 고른다.
 */
function pickZiwei(b: Book, z: AnnualZiwei, d: ZiweiDict, put: (path: string, section: string, need: string, units: readonly BriefUnit[]) => void): BriefZiweiCalc {
  const v = ziweiViewOf(z), known = v.hasChart;
  const ok = (l: PrincipleLine) => !b.used.has(l.src) && (known || !ZIWEI_NO_TIME_SKIP.test(l.text));
  const pick = (ls: readonly PrincipleLine[], n: number) => [...ls].filter(ok).sort((x, y) => h(b, x.src) - h(b, y.src)).slice(0, n);
  const take = (us: BriefUnit[]) => { for (const u of us) b.used.add(u.id); return us; };
  const frameLine = (e: PrincipleEntry, values: Record<string, string>): PrincipleLine => ({ text: fillZiweiFrame(e.forYou!, values), src: `${e.forYou!.src}@${Object.values(values).join("·")}` });
  const AREA_KO = Object.fromEntries(AREAS.map(a => [a.id, a.name])) as Record<AreaId, string>;
  const rule = (k: string) => d.rules.get(k)!;
  // 장 머리 한 줄
  const ym = rule("annual-mutagen"), sigY = `그해 사화 ${v.year} ${v.stem}年`;
  const head: BriefUnit[] = [zwUnit(ym.why!, "뜻", sigY), ...pick(ym.looks, 1).map(l => zwUnit(l, "강점", sigY))];
  if (known && v.life) {
    const yl = rule("annual-life"), sigL = `유년 명궁 ${v.life.ko}(${v.life.branch})`;
    head.push(zwUnit(yl.why!, "뜻", sigL), zwUnit(frameLine(yl, { 궁: v.life.ko }), "지금 맥락", sigL));
    const lp = d.palaces.get(v.life.palace);
    if (lp?.why) head.push(zwUnit(lp.why, "뜻", sigL));
  }
  put("ziwei.lead", "ziwei", known ? "그해 사화 규칙 뜻 · 모습 + 유년 명궁 뜻 · 틀(계산 값 — 유년 명궁 궁 이름)" : "그해 사화 규칙 뜻 · 모습(출생 시간 없음 — 궁 · 명반 낱말 없이)", take(head));
  // 사화 넷
  let palaceRuleUsed = false;
  for (const r of v.rows) {
    const me = d.mutagens.get(r.mutagen)!, se = d.stars.get(r.star as MajorStarId);
    const sigM = `${r.mutagenKo}(${MUTAGEN_NAMES[r.mutagen].easy})`, sigS = `${r.starKo}(${STAR_NAMES[r.star].easy})`;
    const us: BriefUnit[] = [zwUnit(me.why!, "뜻", sigM), ...pick(me.looks, 2).map(l => zwUnit(l, "강점", sigM)), ...pick(me.shade, 1).map(l => zwUnit(l, "조심", sigM))];
    if (se) us.push(...(ok(se.why!) ? [zwUnit(se.why!, "뜻", sigS)] : []), ...pick(se.looks, 1).map(l => zwUnit(l, "강점", sigS)));
    if (known && r.palace) {
      const pe = d.palaces.get(r.palace), sigP = `${r.palaceKo}(${r.palaceEasy})${r.area ? ` → ${AREA_KO[r.area]}` : ""}`;
      if (!palaceRuleUsed) { us.push(zwUnit(rule("annual-palace").why!, "뜻", sigP)); palaceRuleUsed = true; }
      if (pe?.why && ok(pe.why)) us.push(zwUnit(pe.why, "뜻", sigP));
      const c = d.cell(r.star, r.palace), sigC = `${r.starKo} × ${r.palaceKo}`;
      if (c) us.push(...c.looks.filter(ok).map(l => zwUnit(l, "강점", sigC)));
      if (se) us.push(zwUnit(frameLine(se, { 별: r.starKo, 궁: r.palaceKo! }), "지금 맥락", sigC));
    }
    put(`ziwei.stars.${r.mutagen}`, "ziwei", known
      ? `${r.mutagenKo} ${r.starKo} · ${r.palaceKo}(${r.palaceEasy}${r.area ? ` → ${AREA_KO[r.area]}` : " — 영역 없음, 3장에서만"}) — 사화 뜻 · 모습 2 · 그늘 1 · 별 뜻 · 모습 1 · 궁 뜻 · 별 × 궁 모습 · 틀`
      : `${r.mutagenKo} ${r.starKo} — 올해 네 별이 하는 일(별 성격 · 올해 모두에게 오는 흐름 — 궁 · 명반 낱말 없이)`, take(us));
  }
  return {
    year: v.year, stem: v.stem, branch: v.branch, hasChart: known, basis: `${z.basis.calcVersion} · 사화표 ${z.basis.mutagenTable}${z.basis.variantYear ? " · 학파 차이 있는 해" : " · 학파 차이 없는 해"}`,
    rows: v.rows.map(r => ({ mutagen: r.mutagen, mutagenKo: r.mutagenKo, mutagenEasy: r.mutagenEasy, star: r.star, starKo: r.starKo, starEasy: STAR_NAMES[r.star].easy, palaceKo: r.palaceKo, palaceEasy: r.palaceEasy, areaName: r.area ? AREA_KO[r.area] : null })),
    life: v.life ? { palaceKo: v.life.ko, easy: v.life.easy, branch: v.life.branch } : null,
    decadal: v.chart?.decadal ? { palaceKo: PALACE_NAMES[v.chart.decadal.palace].ko, startYear: v.chart.decadal.startYear, endYear: v.chart.decadal.endYear } : null,
  };
}

const luckOf = (l: { id: string; name: string; level: 0 | 1 | 2 | 3; n: number; lines: readonly string[] }): BriefLuck => ({ id: l.id, name: l.name, basis: LUCK_OF[l.id as keyof typeof LUCK_OF].basis, level: LEVEL_KO[l.level], n: l.n, lines: l.lines });
/** 운명 카드 칸 → 브리프 종류(뜻 · 장면 · 쓰는 법). 영역 칸은 그 영역 domain 이름 그대로(올해는 공통). */
const T1_KIND = (f: TarotField): V2Kind => (f === "meaning" ? "뜻" : f === "advice" ? "쓰는 법" : "장면");
const T1_DOMAIN = (f: TarotField): string => (["work", "love", "relationships", "money", "condition"].includes(f) ? f : "common");
/** 8장 칸(SELECT-02 §2.2-2): 카드 뜻 → 한 줄 영역의 카드 칸(셋째 문장은 7장 좋은 달과 잇는 계산 값). 위기 낱말이면 한 줄과 잇지 않고 뜻 · 올해 · 조언. */
export const fateFields = (line: { readonly area: AreaId; readonly crisis: boolean }): readonly TarotField[] => (line.crisis ? ["meaning", "year", "advice"] : ["meaning", AREA_CARD_FIELD[line.area]]);

export function buildAnnualBrief(input: BriefInput): AnnualBrief {
  const { job, love } = input.situation;
  if (!job || !love) throw new Error(UNKNOWN_SITUATION);
  // 위기 안전망(SELECT-03 §1): 주문서에서 막히지 않고 들어온 위기 한 줄은 지금 낱말 표로 한 번 더 보고 고정 안내로 돌린다.
  const F = input.fortune, Y = F.yearUnit, sit = { job, love } as const, L = { ...input.line, crisis: crisisOf(input.line) };
  const b: Book = { key: input.key, sit, used: new Set(), sigUse: new Map(), useIn: new Set() };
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
  if (restTop) put("glance.comfort", "glance", "R1 1(그해 가장 센 쉬어 갈 신호의 다른 얼굴)", take(b, "glance", unitsOf("R1", restTop.ref.key).map(u => ({ u, rank: 0, tier: 1 as const, dom: 0, sig: restTop.text, sigKey: `R1|${restTop.ref.key}` })), 1));
  else put("glance.comfort", "glance", `${NEED.topMeaning}(쉬어 갈 신호 없음 — glance.lucks.${F.lucks[0].id}의 뜻을 위로 쪽으로 · 새 단위 없음)`, []);
  put("glance.lead", "glance", `${NEED.calc}(TOP 3)`, []);
  put("glance.monthLead", "glance", `${NEED.calc}(좋은 달 · 쉬어 갈 달 목록)`, []);

  // 고르는 차례: 7장(나의 한 줄) → 영역 카드(영역이 정해진 칸) → 영역이 없는 칸(큰 흐름 · 달 카드)은 남은 단위에서. 화면 · 브리프의 칸 차례는 책 차례(아래 BOOK_ORDER).
  // 7 나의 한 줄(SELECT-02 §2.2-1): 그 영역 계산 값 → 그 신호의 장면 1 → 해 볼 것 1. 조용이면 「크게 움직이는 해는 아니에요」 + 세운 십성 × 그 영역 장면 · 쓰는 법. 위기 낱말이면 고정 안내(운세 답 없음).
  const lineArea = F.areas.find(a => a.id === L.area)!, lineQuiet = lineArea.n === 0;
  if (L.crisis) put("line", "line", `${NEED.guide}(위기 낱말 — 운세 답 없음 · 8장은 한 줄과 잇지 않고 · 9장은 다시 부르지 않음)`, []);
  else putArea("line", [lineQuiet ? "조용 — 「크게 움직이는 해는 아니에요」(계산 값) · 세운 십성 × 그 영역 장면 1 · 쓰는 법 1" : "그 영역에 닿은 신호의 장면 1 · 해 볼 것 1(같은 신호)", `${L.kind} — ${ASK_AS[L.kind]}`, ...(L.decision ? [`${L.decision} 결정 — ${DECISION_ONLY}`] : [])].join(" · "),
    pickArea(b, "line", L.area, lineQuiet ? yearGods : touchOf(L.area), lineQuiet ? [] : yearGods, 1, 1));
  // 4 영역 카드 6: 그 영역에 닿은 신호마다 그 영역 장면(2~3) · 해 볼 것 1. 조용이면 세운 십성 × 그 영역 장면 1 · 쓰는 법 1.
  for (const a of F.areas) {
    const sec = `areas.${a.id}`, quiet = a.n === 0;
    putArea(sec, quiet ? "조용 — 세운 십성 × 영역 장면 1 · 쓰는 법 1" : "그 영역 장면 2~3(첫 장면 = 그 영역 domain) · 해 볼 것 = 첫 장면과 같은 신호의 쓰는 법",
      pickArea(b, sec, a.id, quiet ? yearGods : touchOf(a.id), quiet ? [] : yearGods, quiet ? 1 : 3, quiet ? 1 : 2));
  }

  // 3 큰 흐름: 세운 신호(점수 순) 위에서 5 — 신호마다 뜻 1 + 그 신호가 닿은 영역 장면 1(한 문단 = 신호 하나), P1s 상황 장면 1~2, 해 볼 것 = 세운 1위 신호의 쓰는 법.
  // 신호마다 남은 재료가 없으면(뜻은 한눈에서 · 그 영역 장면은 영역 카드에서 이미 씀 — §4) 그 신호는 건너뛰고 다음 신호로, 다섯 신호까지.
  let fi = 0;
  for (const [i, s] of ySig.entries()) {
    if (fi >= 5) break;
    const us = [...take(b, "flow", meaningCands(b, s, i), 1), ...take(b, "flow", flowCands(b, s, i, ["장면"], false), 1)];
    if (us.length) put(`flow.signal.${fi++}`, "flow", "뜻 1 · 장면 1(그 신호가 닿은 영역 장면 — 장면은 뜻을 보여 줄 때만)", us);
  }
  if (fi === 0) put("flow.signal.0", "flow", "뜻 1 · 장면 1", []);
  // 상황 장면: 천간 십성 묶음 × 일 상태 → 지지 본기 묶음 × 연애 상태(둘). 돈 상황 장면은 돈 칸 몫이라 여기서 쓰지 않는다. 7장 · 영역 카드가 그 열쇠를 이미 썼으면 엇바꾼 열쇠(지지 × 일 · 천간 × 연애)로.
  const sitKeys = [...new Set([`${groupOf(Y.stemGod)}@status:${sit.job}`, `${groupOf(Y.branchGod)}@love:${sit.love}`, `${groupOf(Y.branchGod)}@status:${sit.job}`, `${groupOf(Y.stemGod)}@love:${sit.love}`])];
  const sitUs = take(b, "flow", sitKeys.flatMap((k, i) => unitsOf("P1s", k).filter(u => u.kind === "장면" && u.domain !== "money").flatMap(u => { const t = tierOf(u, sit); return t === null ? [] : [{ u, rank: i, tier: t, dom: 0, sig: `상황 ${k}`, sigKey: `P1s|${k}` }]; })), 2, 1);
  put("flow.situation", "flow", sitUs.length ? "P1s 상황 장면 1~2" : `${NEED.calc}(상황 이름만 — 상황 장면 열쇠 넷을 7장 · 영역 카드가 모두 씀)`, sitUs);
  // 1위 신호의 쓰는 법이 다 쓰였으면(영역 카드가 먼저 고름) 다음 신호의 쓰는 법. 같은 신호 안에서는 닿은 영역 것 먼저.
  let tip: BriefUnit[] = [];
  for (const [i, s] of ySig.entries()) { tip = take(b, "flow", flowCands(b, s, i, ["쓰는 법"], true), 1); if (tip.length) break; }
  put("flow.tip", "flow", "세운 1위 신호의 쓰는 법 1(없으면 다음 신호)", tip);

  // 3 올해 네 별(INT-2): 자미 사전에서만 — 명리 재료와 섞지 않는다(1장 「함께 가리키는 곳」 · 5장 결합은 INT-4).
  const zwCalc = pickZiwei(b, input.ziwei, ziweiDict(), put);

  // 5 달 카드 13: 그 달 1~2위 신호의 장면 1~2(닿은 영역 먼저) + 쓰는 법 1(장면 짝 먼저).
  for (const m of F.months) {
    const sec = `months.cards.${m.key}`, top = byPts(m.signals).slice(0, 2);
    const scenes = top.flatMap((s, i) => take(b, sec, flowCands(b, s, i, ["장면"], true), 1));
    const pair = new Set(scenes.map(u => `${u.id}.use`));
    const useC = top.flatMap((s, i) => flowCands(b, s, i, ["쓰는 법"], true)).map(c => (pair.has(c.u.id) ? { ...c, rank: -1 } : c));
    put(sec, sec, "그 달 1~2위 신호의 장면 1~2 · 쓰는 법 1(닿은 영역 먼저 — 순위 100 이상은 닿은 영역 밖)", [...scenes, ...take(b, sec, useC, 1)]);
  }

  // 6 내 결로 쓰는 법: 측정 면 셋 × 세운 십성 묶음 → M6 3.
  const traits: Trait[] = traitsOf(input.measure, Y.stemGod, Y.branchGod);
  for (const t of traits) {
    // 그 면을 고른 십성(traitsOf: 천간 묶음에서 둘 → 지지 본기 묶음에서 하나 — from 끝의 십성 이름)의 묶음. 두 묶음 표에 다 있는 면(guard · plan)도 고른 쪽 묶음으로.
    const g = t.from.endsWith(`(${TEN_GOD_KO[Y.stemGod]})`) ? groupOf(Y.stemGod) : groupOf(Y.branchGod);
    const row = input.measure.find(r => r.facet === t.facet)!, k = `${t.facet}:${row.me >= 50 ? "high" : "low"}@${g}`;
    const sec = `traits.items.${t.facet}`;
    put(sec, sec, "M6 1(측정 면 × 세운 십성 묶음)", take(b, sec, unitsOf("M6", k).map(u => ({ u, rank: 0, tier: 1 as const, dom: 0, sig: `${t.name} ${t.me}% · ${t.from}`, sigKey: `M6|${k}` })), 1));
  }

  // 8 운명 카드(SELECT-02 §2.2-2 · §3): 뽑힌 카드 · 방향의 T1 — 뜻 → 한 줄 영역의 카드 칸(셋째 문장은 7장 좋은 달과 잇는 계산 값). 카드는 각도, 운은 시기.
  const card = materials().tarot[input.tarot.n], side = input.tarot.reversed ? "reversed" : "upright";
  const T = TAROT[input.tarot.n], fields = fateFields(L);
  put("fate", "fate", L.crisis ? "T1 그 카드 그 방향 칸(뜻 · 올해 · 조언 — 위기 낱말: 한 줄과 잇지 않음)" : `T1 그 카드 그 방향 칸(뜻 · ${AREA_CARD_FIELD[L.area]} — ${lineArea.name}) · 7장 ${lineArea.bestLabel}과 한 문장으로 잇기(계산 값)`, fields.map(f => {
    const id = `t1.${card.n}.${side}.${f}`; b.used.add(id);
    return { id, row: "T1" as const, kind: T1_KIND(f), domain: T1_DOMAIN(f), text: card[side][f], legacy: false, why: { signal: `운명 카드 ${T.roman} ${T.ko} · ${input.tarot.reversed ? "역방향" : "정방향"}`, rank: 0, cond: COND_KO[1], ties: 1, key: `T1|${card.n}.${side}` } };
  }));
  // 9 올해 계획(SELECT-02 §2.2-3): 분기 한 줄은 달 카드에서. 그 영역 좋은 달이 든 분기 한 줄에서 나의 한 줄을 다시 부른다.
  const monthLabels = F.months.map(m => m.label), bestLabels = lineArea.bestMonths.map(labelOf), recall = recallOf(monthLabels, bestLabels, L.crisis);
  put("plan.quarters", "plan", recall ? `${NEED.months}(새 재료 없음) · ${recall.label} 분기 한 줄에서 나의 한 줄을 다시 부른다(${lineArea.name} ${lineArea.bestLabel} ${recall.months.join(" · ")})` : `${NEED.months}(새 재료 없음)`, []);

  const lucks = F.lucks.map(luckOf);
  return {
    version: ANNUAL_BRIEF_VERSION, key: input.key, seed: hash32(input.key), callName: input.callName,
    situation: { ...sit, label: `${SITUATION_KO.job[sit.job]} · ${SITUATION_KO.love[sit.love]}` },
    calc: {
      year: F.year, ganji: Y.ganji, ganjiKo: Y.ganjiKo, term: Y.term, startKst: Y.startKst, stemGod: TEN_GOD_KO[Y.stemGod], branchGod: TEN_GOD_KO[Y.branchGod],
      top: lucks.slice(0, 3), lucks, best: F.best.map(labelOf), rest: F.rest.map(labelOf),
      areas: F.areas.map(a => ({ id: a.id, name: a.name, level: LEVEL_KO[a.level], n: a.n, bestLabel: a.bestLabel, bestMonths: a.bestMonths.map(labelOf), lucks: a.lucks.map(l => l.name), signals: touchOf(a.id).map(s => s.text) })),
      months: F.months.map((m: FortuneUnit) => ({
        key: m.key, label: m.label, term: m.term, ganji: m.ganji, ganjiKo: m.ganjiKo, stemGod: TEN_GOD_KO[m.stemGod], branchGod: TEN_GOD_KO[m.branchGod],
        lucks: m.lucks.map(luckOf), top: m.lucks.slice(0, 2).map(l => l.name), good: m.good, rest: m.rest,
        areas: Object.fromEntries(AREAS.map(a => [a.id, LEVEL_KO[areaLevelOf(a.id, m.areas[a.id])]])) as Record<AreaId, string>,
        signals: m.signals.map(s => s.text), best: F.best.includes(m.key), restMonth: F.rest.includes(m.key),
      })),
      yearSignals: Y.signals.map(s => s.text),
      traits: traits.map(t => ({ facet: t.facet, name: t.name, desc: t.desc, me: t.me, friend: t.friend, from: t.from })),
      tarot: { n: T.n, ko: T.ko, en: T.en, roman: T.roman, reversed: input.tarot.reversed, words: input.tarot.reversed ? T.reversed : T.upright },
      restSignal: restTop ? { text: restTop.text, key: restTop.ref.key } : null,
      line: {
        kind: L.kind, text: L.text, area: L.area, areaName: lineArea.name, areaFrom: L.areaFrom,
        level: LEVEL_KO[lineArea.level], n: lineArea.n, quiet: lineQuiet, bestLabel: lineArea.bestLabel, bestMonths: bestLabels, restMonths: F.rest.map(labelOf),
        signals: touchOf(L.area).map(s => s.text), lucks: lineArea.lucks.map(l => l.name),
        askAs: ASK_AS[L.kind], crisis: L.crisis, decision: L.decision, masked: L.masked,
        cardField: fields[1], recall,
      },
      ziwei: zwCalc,
    },
    slots: [...filled].sort((x, y) => bookOrder(x.path) - bookOrder(y.path)),
  };
}
/** 책 차례(SELECT-02 §2.2 · INT-2 판 2.2): 표지 · 한눈에 · 큰 흐름 · 올해 네 별(3) · 영역 · 열두 달 · 내 결로 · 나의 한 줄 · 운명 카드 · 올해 계획. */
export const BOOK_ORDER = ["cover", "glance", "flow", "ziwei", "areas", "months", "traits", "line", "fate", "plan"] as const;
const bookOrder = (path: string) => (BOOK_ORDER as readonly string[]).indexOf(path.split(".")[0]);

// ---------- 브리프 검사(시험 · 측정이 쓴다) ----------
export type BriefProblemKind =
  | "빈 칸" | "같은 단위" | "조건 어긋남" | "쓰는 법 둘" | "같은 신호 같은 영역 · 종류"
  | "영역 카드 첫 장면" | "해 볼 것 신호" | "신호 묶음" | "위로 칸" | "7장 칸" | "8장 칸" | "9장 칸" | "3장 칸";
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
    const doms = areaDomains(area, br.situation), scenes = s.units.filter(u => u.kind === "장면"), tip = s.units.find(u => u.kind === "쓰는 법");
    const eff = (u: BriefUnit) => { const x = src.get(u.id); return x ? domainOf(x) : u.domain; };
    const f0 = scenes[0], f0src = f0 && src.get(f0.id);
    if (f0 && (!doms.includes(f0.domain) || (f0src && isLifeScene(f0src)))) out.push({ kind: "영역 카드 첫 장면", path, detail: `${f0.id} — ${f0.domain}${f0src && isLifeScene(f0src) ? " 생활 장면" : ""}(그 영역 ${doms.join(" · ")})` });
    for (const u of s.units) if (u !== tip && !doms.includes(eff(u))) out.push({ kind: "영역 카드 첫 장면", path, detail: `${u.id} — ${eff(u)}${eff(u) !== u.domain ? `(생활 장면 · ${u.domain})` : ""}는 그 영역(${doms.join(" · ")}) 밖` });
    if (tip && area === "love" && src.get(tip.id) && isLifeScene(src.get(tip.id)!)) out.push({ kind: "영역 카드 첫 장면", path, detail: `${tip.id} — 생활 쓰는 법이 사랑 칸에` });
    if (f0 && !tip) out.push({ kind: "해 볼 것 신호", path, detail: `해 볼 것 없음(장면 ${scenes.map(u => u.id).join(" ")})` });
    if (!f0 || !tip) continue;
    // 그 영역 쓰는 법이 남았는지(이 칸이 본 열쇠 — 관계는 닿은 자리만).
    const usable = (x: Src, k: BriefKey, inArea: boolean) => x.kind === "쓰는 법" && !x.legacy && `${x.row}|${x.key}` === k.key && (inArea ? doms.includes(domainOf(x)) : !(isLifeScene(x) && area !== "change"))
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
      const left = briefPool().all.filter(x => x.row === row && x.key === key && x.kind === "쓰는 법" && !x.legacy && doms.includes(domainOf(x))
        && condTier(x.requires, br.situation) !== null && !(x.domain === "marriage" && condTier(x.requires, br.situation) !== 0)
        && !(x.row === "P2" && x.seat && !(f0.why.seats ?? []).includes(x.seat))
        && !seen.has(x.id) && !sigUse.has(`${f0.why.key}|${x.domain}|쓰는 법`));
      if (left.length) out.push({ kind: "해 볼 것 신호", path, detail: `${tip.id}(${tip.why.key}) — 첫 장면 ${f0.id}와 같은 신호의 쓰는 법 ${left.map(x => x.id).join(" · ")}가 남아 있음` });
    }
  }
  // 3장 칸(INT-2): 장 머리 + 사화 넷이 다 있고 · 사화마다 그 사화의 뜻(왜) · 자미 사전 밖 단위 0 · 마무리 재료(시키는 문장) 0 ·
  //  시간 있음 = 사화마다 「당신에게는」 틀(지금 맥락) · 시간 없음 = 궁 · 명반 · 칸 낱말 단위 0.
  const zd = ziweiDict(), zc = br.calc.ziwei;
  const closing = new Set([...zd.mutagens.values(), ...zd.stars.values(), ...zd.palaces.values()].flatMap(e => e.closing.map(l => l.src)));
  const zwPaths = ["ziwei.lead", ...zc.rows.map(r => `ziwei.stars.${r.mutagen}`)];
  for (const p of zwPaths) {
    const s = slot(p);
    if (!s) { out.push({ kind: "3장 칸", path: p, detail: "칸 없음" }); continue; }
    for (const u of s.units) {
      if (u.row !== "ZW") out.push({ kind: "3장 칸", path: p, detail: `${u.id} — 자미 사전 밖 재료(${u.row})` });
      if (closing.has(u.id)) out.push({ kind: "3장 칸", path: p, detail: `${u.id} — 마무리 재료(시키는 문장)를 풀이 칸에` });
      if (!zc.hasChart && ZIWEI_NO_TIME_SKIP.test(u.text)) out.push({ kind: "3장 칸", path: p, detail: `${u.id} — 출생 시간 없음 책에 궁 · 명반 · 칸 낱말` });
    }
    const r = zc.rows.find(x => `ziwei.stars.${x.mutagen}` === p);
    if (r && !s.units.some(u => u.id === zd.mutagens.get(r.mutagen as never)?.why?.src)) out.push({ kind: "3장 칸", path: p, detail: `${r.mutagenKo}의 뜻(왜) 없음` });
    if (r && zc.hasChart && !s.units.some(u => u.kind === "지금 맥락" && u.text.startsWith("당신에게는"))) out.push({ kind: "3장 칸", path: p, detail: "「당신에게는」 틀 없음" });
  }
  for (const s of br.slots) if (!zwPaths.includes(s.path)) for (const u of s.units) if (u.row === "ZW") out.push({ kind: "3장 칸", path: s.path, detail: `${u.id} — 자미 재료가 3장 밖에(1장 · 5장 결합은 INT-4)` });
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
  // 8장 칸(SELECT-02 §2.2-2 · §3): 뜻 + 영역 대응 칸.
  const side = br.calc.tarot.reversed ? "reversed" : "upright", want = fateFields(ln).map(f => `t1.${br.calc.tarot.n}.${side}.${f}`), fate = slot("fate");
  if (!fate || fate.units.map(u => u.id).join(",") !== want.join(",") || ln.cardField !== fateFields(ln)[1])
    out.push({ kind: "8장 칸", path: "fate", detail: `${fate?.units.map(u => u.id).join(" ") ?? "칸 없음"} — ${want.join(" ")}` });
  // 9장 칸(SELECT-02 §2.2-3).
  const rc = recallOf(br.calc.months.map(m => m.label), ln.bestMonths, ln.crisis), plan = slot("plan.quarters");
  if (JSON.stringify(rc) !== JSON.stringify(ln.recall) || !plan || (rc && !plan.need.includes(`${rc.label} 분기`)))
    out.push({ kind: "9장 칸", path: "plan.quarters", detail: `${JSON.stringify(ln.recall)} — ${JSON.stringify(rc)}` });
  return out;
}
