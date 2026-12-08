import "server-only";
/**
 * 신년운 브리프(MAT-3 · SELECT-01 §2~§4 · MATERIALS-01 §5) — 서버 전용. 운 계산 결과 + 상황 + 측정 면 + 타로 배정 → 1층 계산 값 묶음 + 칸마다 고른 재료 단위(id · 글 · 종류 · 고른 까닭).
 * R-2 작가(v17)가 받을 꼴 그대로다. MAT-3에서는 Claude Code가 작가 대신 이 브리프로 시안 글을 쓴다(호출 0).
 * 결정론: 같은 책 열쇠(annual:P1:2027) · 같은 입력이면 같은 브리프. 같은 순위 후보는 책 열쇠 씨앗(hash32)으로 돌려 고른다.
 *
 * 고르는 순서(§3, 한 칸 안에서):
 *  1. 두드러짐 — 신호를 점수 순으로(fortune.ts 그대로, 같은 점수는 신호 차례).
 *  2. 상황 맞춤 — 같은 열쇠 안에서 ① 입력 상황에 맞는 조건 단위 ② 조건 없는 v2 단위 ③ knowledge-v5 옛 장면(v2가 모자랄 때만, 니다체 — 쓸 때 MATERIALS-03 §1로 바꿔 쓴다).
 *     조건이 어긋나는 단위는 쓰지 않는다. 결혼(marriage) 장면은 조건이 맞을 때만. 상황 모름은 입력에서 막는다(SELECT-02 §1 — 브리프를 만들지 않고 오류).
 *  3. 돌려 고르기 — 같은 순위 후보는 hash32(책 열쇠 # 단위 id)가 작은 차례.
 *  4. 기록 — 칸마다 고른 단위 id · 고른 까닭(신호 · 순위 · 조건 · 돌림 번호).
 * 책 안 규칙(§4): 같은 단위는 한 번 · 같은 신호(재료 열쇠)는 칸마다 다른 영역이나 다른 종류로 · 쓰는 법은 한 절(카드 · 장)에 하나.
 * 조용한 영역은 세운 십성 × 그 영역 장면(MATERIALS-03 §4).
 */
import { materials } from "./materials";
import { AREAS, LUCK_OF, LEVEL_KO, TEN_GOD_KO, areaLevelOf, type AreaId, type Fortune, type FortuneUnit, type Signal } from "./fortune";
import { traitsOf, type MeasureRow, type Trait } from "./annualView";
import { TAROT, type TarotDraw } from "./tarot";
import { GROUP_GODS } from "../products/common";
import { hash32 } from "../../mirror/hash";
import type { TenGod } from "../../saju/types";
import type { V2Kind, V2Requires, V2Unit } from "../../../data/paid/v2/schema";
import type { AnnualLine } from "./annualInput";
import tgpFile from "../../../data/knowledge-v5/timeline/ten-god-period.json";
import { SAJU_FOUNDATION_KNOWLEDGE } from "../../report-knowledge/sajuFoundationKnowledge";

export const ANNUAL_BRIEF_VERSION = "annual-brief-1" as const;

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
};
export const UNKNOWN_SITUATION = "상황 모름 — 신년운 브리프를 만들지 않아요(SELECT-02 §1: 일 상태 · 연애 상태 필수)";

// ---------- 재료 한 줄(v2 · knowledge-v5) ----------
type Row = "P1" | "P1s" | "P2" | "P3" | "P4" | "M6" | "C1" | "T1" | "KV5";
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
/** 고르는 데 쓰는 모든 단위: v2 재료(P1 · P1s · P2 · P3 · P4 · M6 · C1) + 십성 뜻(knowledge-v5 foundation · ten-god-period) + 옛 장면(ten-god-period 해 · 달 장면). */
export function briefPool(): Pool {
  if (pool) return pool;
  const m = materials(), out: Src[] = [];
  for (const row of ["P1", "P1s", "P2", "P3", "P4", "M6", "C1"] as const) for (const u of m.byRow[row]) out.push(fromV2(u, row));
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
};
export type BriefUnit = { readonly id: string; readonly row: Row; readonly kind: V2Kind; readonly domain: string; readonly text: string; readonly legacy: boolean; readonly why: BriefWhy };
export type BriefSlot = { readonly path: string; readonly section: string; readonly need: string; readonly units: readonly BriefUnit[] };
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
  };
  readonly slots: readonly BriefSlot[];
};

// ---------- 고르기 ----------
type Cand = { readonly u: Src; readonly rank: number; readonly tier: 0 | 1 | 2; readonly dom: number; readonly sig: string; readonly sigKey: string };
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
/** 후보에서 n개: (신호 순위 · 영역 차례 · 조건 차례 · 씨앗) 순 — 「같은 키(신호 × 영역) 안에서」 맞는 조건 → 조건 없음 → 옛 장면(§3). 같은 단위 · 같은 신호의 같은 「영역|종류」 · 한 절의 두 번째 쓰는 법은 건너뛴다. */
function take(b: Book, section: string, cands: readonly Cand[], n: number, perSig = n): BriefUnit[] {
  const ok = (c: Cand) => !b.used.has(c.u.id) && !(b.sigUse.get(c.sigKey)?.has(`${c.u.domain}|${c.u.kind}`)) && !(c.u.kind === "쓰는 법" && b.useIn.has(section));
  const order = [...cands].sort((x, y) => x.rank - y.rank || x.dom - y.dom || x.tier - y.tier || h(b, x.u.id) - h(b, y.u.id));
  const out: BriefUnit[] = [], perSigCount = new Map<string, number>();
  for (const c of order) {
    if (out.length >= n) break;
    if (!ok(c) || (perSigCount.get(c.sigKey) ?? 0) >= perSig) continue;
    const ties = order.filter(x => x.rank === c.rank && x.tier === c.tier && x.dom === c.dom && ok(x)).length;
    b.used.add(c.u.id);
    b.sigUse.set(c.sigKey, new Set([...(b.sigUse.get(c.sigKey) ?? []), `${c.u.domain}|${c.u.kind}`]));
    if (c.u.kind === "쓰는 법") b.useIn.add(section);
    perSigCount.set(c.sigKey, (perSigCount.get(c.sigKey) ?? 0) + 1);
    out.push({ id: c.u.id, row: c.u.row, kind: c.u.kind, domain: c.u.domain, text: c.u.text, legacy: c.u.legacy, why: { signal: c.sig, rank: c.rank, cond: COND_KO[c.tier], ties, key: c.sigKey } });
  }
  return out;
}

/** 신호 하나의 재료 후보(종류 · 영역으로 거름). dom = 영역 차례(prefer 목록 안 순서, 밖이면 뒤). */
function sigCands(b: Book, s: Signal, rank: number, kinds: readonly V2Kind[], domains: readonly string[] | null, prefer: readonly string[] = []): Cand[] {
  const rows: Row[] = s.ref.row === "P1" ? ["P1", "KV5"] : [s.ref.row];
  const out: Cand[] = [];
  for (const row of rows) for (const u of unitsOf(row, s.ref.key)) {
    if (!kinds.includes(u.kind)) continue;
    if (u.row === "KV5" && u.kind === "뜻") continue; // 십성 뜻은 따로(meaningOf)
    if (domains && u.legacy) continue; // 옛 장면은 영역이 없어 영역 칸에 쓰지 않는다
    if (domains && !domains.includes(u.domain)) continue;
    if (u.row === "P2" && u.seat && !s.ref.seats.includes(u.seat as never)) continue;
    const tier = tierOf(u, b.sit); if (tier === null) continue;
    const di = (domains ?? prefer).indexOf(u.domain);
    out.push({ u, rank, tier, dom: di < 0 ? 9 : di, sig: s.text, sigKey: `${s.ref.row}|${s.ref.key}` });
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

const luckOf = (l: { id: string; name: string; level: 0 | 1 | 2 | 3; n: number; lines: readonly string[] }): BriefLuck => ({ id: l.id, name: l.name, basis: LUCK_OF[l.id as keyof typeof LUCK_OF].basis, level: LEVEL_KO[l.level], n: l.n, lines: l.lines });

export function buildAnnualBrief(input: BriefInput): AnnualBrief {
  const { job, love } = input.situation;
  if (!job || !love) throw new Error(UNKNOWN_SITUATION);
  const F = input.fortune, Y = F.yearUnit, sit = { job, love } as const;
  const b: Book = { key: input.key, sit, used: new Set(), sigUse: new Map(), useIn: new Set() };
  const filled: BriefSlot[] = [];
  const put = (path: string, section: string, need: string, units: BriefUnit[]) => { filled.push({ path, section, need, units }); };
  const labelOf = (k: string) => F.months.find(m => m.key === k)!.label;
  const ySig = byPts(Y.signals);

  // 0 표지 · 1 한눈에(결론 · 위로 · 좋은 달) — 계산 값만(SELECT §2 표).
  put("cover.line", "cover", "계산 값만(1위 운)", []);
  // 1 한눈에 · 운마다 한 줄(TOP 3): 그 운 신호의 뜻 1 + 지금 맥락 1.
  F.lucks.slice(0, 3).forEach((l, i) => {
    const s = ySig.find(x => x.luck === l.id)!;
    put(`glance.lucks.${l.id}`, "glance", "뜻 1 · 맥락 1", [...take(b, "glance", meaningCands(b, s, i), 1), ...take(b, "glance", contextCands(b, s, i), 1)]);
  });
  put("glance.lead", "glance", "계산 값만(TOP 3)", []);
  put("glance.monthLead", "glance", "계산 값만(좋은 달 · 쉬어 갈 달 목록)", []);

  // 고르는 차례: 영역 카드(영역이 정해진 칸)를 먼저 채우고, 영역이 없는 칸(큰 흐름 · 달 카드)은 남은 단위에서 고른다. 화면 · 브리프의 칸 차례는 책 차례(아래 BOOK_ORDER).
  // 4 영역 카드 6: 그 영역에 닿은 신호마다 그 영역 장면(2~3) · 쓰는 법 1. 조용이면 세운 십성 × 그 영역 장면 1 · 쓰는 법 1.
  for (const a of F.areas) {
    const sec = `areas.${a.id}`, doms = areaDomains(a.id, sit);
    const touch = Y.signals.map((s, i) => ({ s, i })).filter(x => (x.s.areas[a.id] ?? 0) > 0).sort((x, y) => (y.s.areas[a.id] ?? 0) - (x.s.areas[a.id] ?? 0) || x.i - y.i).map(x => x.s);
    const yearGods = ySig.filter(s => s.kind === "stem" || s.kind === "branch");
    const quiet = a.n === 0;
    const base = quiet ? yearGods : touch;
    const need = quiet ? 1 : 2;
    let scenes = take(b, sec, base.flatMap((s, i) => sigCands(b, s, i, ["장면"], doms)), quiet ? 1 : 3, 1);
    if (!quiet && scenes.length < need) scenes = [...scenes, ...take(b, sec, yearGods.flatMap((s, i) => sigCands(b, s, 10 + i, ["장면"], doms)), need - scenes.length)];
    // 그래도 모자라면(P1 일 · 학업 장면은 십성마다 한 일 상태 조건뿐 — issues) 그 십성 묶음의 상황 장면(P1s)으로: 일·학업 = status:일 상태, 사랑·인연 = love:연애 상태.
    const p1sKeys = [...new Set([...base, ...yearGods].filter(s => s.ref.row === "P1").map(s => groupOf(s.ref.key as TenGod)))]
      .map(g => (a.id === "work" && sit.job ? `${g}@status:${sit.job}` : a.id === "love" && sit.love ? `${g}@love:${sit.love}` : null)).filter((k): k is string => !!k);
    const p1sCands = (kind: V2Kind, rank0: number) => p1sKeys.flatMap((k, i) => unitsOf("P1s", k).filter(u => u.kind === kind && doms.includes(u.domain)).flatMap(u => { const t = tierOf(u, sit); return t === null ? [] : [{ u, rank: rank0 + i, tier: t, dom: doms.indexOf(u.domain), sig: `상황 ${k}`, sigKey: `P1s|${k}` }]; }));
    if (scenes.length < need) scenes = [...scenes, ...take(b, sec, p1sCands("장면", 20), need - scenes.length, 1)];
    const pair = scenes.map(u => `${u.id}.use`);
    const useC = [...[...base, ...yearGods].flatMap((s, i) => sigCands(b, s, i, ["쓰는 법"], doms)), ...p1sCands("쓰는 법", 30)].map(c => (pair.includes(c.u.id) ? { ...c, rank: -1 } : c));
    put(sec, sec, quiet ? "조용 — 세운 십성 × 영역 장면 1 · 쓰는 법 1" : "그 영역 장면 2~3 · 쓰는 법 1", [...scenes, ...take(b, sec, useC, 1)]);
  }

  // 3 큰 흐름: 세운 신호(점수 순) 위에서 5 — 신호마다 뜻 1 + 장면 1, P1s 상황 장면 1~2, 해 볼 것 = 세운 1위 신호의 쓰는 법.
  const prefOf = (s: Signal) => Object.entries(s.areas).sort((x, y) => (y[1] ?? 0) - (x[1] ?? 0)).flatMap(([a]) => areaDomains(a as AreaId, sit));
  // 신호마다 남은 재료가 없으면(뜻은 한눈에서 · 그 영역 장면은 영역 카드에서 이미 씀 — §4) 그 신호는 건너뛰고 다음 신호로, 다섯 신호까지.
  let fi = 0;
  for (const [i, s] of ySig.entries()) {
    if (fi >= 5) break;
    const us = [...take(b, "flow", meaningCands(b, s, i), 1), ...take(b, "flow", sigCands(b, s, i, ["장면"], null, prefOf(s)), 1)];
    if (us.length) put(`flow.signal.${fi++}`, "flow", "뜻 1 · 장면 1", us);
  }
  if (fi === 0) put("flow.signal.0", "flow", "뜻 1 · 장면 1", []);
  const sitKeys = [`${groupOf(Y.stemGod)}@status:${sit.job}`, `${groupOf(Y.branchGod)}@love:${sit.love}`];
  put("flow.situation", "flow", "P1s 상황 장면 1~2", sitKeys.flatMap((k, i) => take(b, "flow", unitsOf("P1s", k).filter(u => u.kind === "장면").flatMap(u => { const t = tierOf(u, sit); return t === null ? [] : [{ u, rank: i, tier: t, dom: 0, sig: `상황 ${k}`, sigKey: `P1s|${k}` }]; }), 1)));
  // 1위 신호의 쓰는 법이 다 쓰였으면(영역 카드가 먼저 고름) 다음 신호의 쓰는 법.
  let tip: BriefUnit[] = [];
  for (const [i, s] of ySig.entries()) { tip = take(b, "flow", sigCands(b, s, i, ["쓰는 법"], null, prefOf(s)), 1); if (tip.length) break; }
  put("flow.tip", "flow", "세운 1위 신호의 쓰는 법 1(없으면 다음 신호)", tip);

  // 5 달 카드 13: 그 달 1~2위 신호의 장면 1~2 + 쓰는 법 1.
  for (const m of F.months) {
    const sec = `months.cards.${m.key}`, top = byPts(m.signals).slice(0, 2);
    const scenes = top.flatMap((s, i) => take(b, sec, sigCands(b, s, i, ["장면"], null, prefOf(s)), 1));
    const pair = scenes.map(u => `${u.id}.use`);
    const useC = top.flatMap((s, i) => sigCands(b, s, i, ["쓰는 법"], null, prefOf(s))).map(c => (pair.includes(c.u.id) ? { ...c, rank: -1 } : c));
    put(sec, sec, "그 달 1~2위 신호의 장면 1~2 · 쓰는 법 1", [...scenes, ...take(b, sec, useC, 1)]);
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

  // 8 운명 카드: 뽑힌 카드 · 방향의 T1 칸(뜻 · 올해 · 조언).
  const card = materials().tarot[input.tarot.n], side = input.tarot.reversed ? "reversed" : "upright";
  const T = TAROT[input.tarot.n];
  put("fate", "fate", "T1 그 카드 그 방향 칸(뜻 · 올해 · 조언)", ([["meaning", "뜻"], ["year", "장면"], ["advice", "쓰는 법"]] as const).map(([f, kind]) => {
    const id = `t1.${card.n}.${side}.${f}`; b.used.add(id);
    return { id, row: "T1" as const, kind, domain: "common", text: card[side][f], legacy: false, why: { signal: `운명 카드 ${T.roman} ${T.ko} · ${input.tarot.reversed ? "역방향" : "정방향"}`, rank: 0, cond: COND_KO[1], ties: 1, key: `T1|${card.n}.${side}` } };
  }));
  put("plan.quarters", "plan", "달 카드에서(새 재료 없음)", []);
  put("worry", "worry", "예시(R-3 입력)", []);

  const lucks = F.lucks.map(luckOf);
  return {
    version: ANNUAL_BRIEF_VERSION, key: input.key, seed: hash32(input.key), callName: input.callName,
    situation: { ...sit, label: `${SITUATION_KO.job[sit.job]} · ${SITUATION_KO.love[sit.love]}` },
    calc: {
      year: F.year, ganji: Y.ganji, ganjiKo: Y.ganjiKo, term: Y.term, startKst: Y.startKst, stemGod: TEN_GOD_KO[Y.stemGod], branchGod: TEN_GOD_KO[Y.branchGod],
      top: lucks.slice(0, 3), lucks, best: F.best.map(labelOf), rest: F.rest.map(labelOf),
      areas: F.areas.map(a => ({ id: a.id, name: a.name, level: LEVEL_KO[a.level], n: a.n, bestLabel: a.bestLabel, bestMonths: a.bestMonths.map(labelOf), lucks: a.lucks.map(l => l.name), signals: Y.signals.filter(s => (s.areas[a.id] ?? 0) > 0).map(s => s.text) })),
      months: F.months.map((m: FortuneUnit) => ({
        key: m.key, label: m.label, term: m.term, ganji: m.ganji, ganjiKo: m.ganjiKo, stemGod: TEN_GOD_KO[m.stemGod], branchGod: TEN_GOD_KO[m.branchGod],
        lucks: m.lucks.map(luckOf), top: m.lucks.slice(0, 2).map(l => l.name), good: m.good, rest: m.rest,
        areas: Object.fromEntries(AREAS.map(a => [a.id, LEVEL_KO[areaLevelOf(a.id, m.areas[a.id])]])) as Record<AreaId, string>,
        signals: m.signals.map(s => s.text), best: F.best.includes(m.key), restMonth: F.rest.includes(m.key),
      })),
      yearSignals: Y.signals.map(s => s.text),
      traits: traits.map(t => ({ facet: t.facet, name: t.name, desc: t.desc, me: t.me, friend: t.friend, from: t.from })),
      tarot: { n: T.n, ko: T.ko, en: T.en, roman: T.roman, reversed: input.tarot.reversed, words: input.tarot.reversed ? T.reversed : T.upright },
    },
    slots: [...filled].sort((x, y) => bookOrder(x.path) - bookOrder(y.path)),
  };
}
/** 책 차례(02 §5 장 차례): 표지 · 한눈에 · 큰 흐름 · 영역 · 열두 달 · 내 결로 · 운명 카드 · 계획 · 고민. */
const BOOK_ORDER = ["cover", "glance", "flow", "areas", "months", "traits", "fate", "plan", "worry"];
const bookOrder = (path: string) => BOOK_ORDER.indexOf(path.split(".")[0]);

// ---------- 브리프 검사(시험 · 측정이 쓴다) ----------
export type BriefProblem = { readonly kind: "빈 칸" | "같은 단위" | "조건 어긋남" | "쓰는 법 둘" | "같은 신호 같은 영역 · 종류"; readonly path: string; readonly detail: string };
/** 빈 칸(재료가 필요한 칸에 단위 0) · 같은 단위 두 번 · 조건 어긋남 · 한 절에 쓰는 법 둘 — 모두 0이어야 한다(SELECT §7). */
export function briefProblems(br: AnnualBrief): BriefProblem[] {
  const out: BriefProblem[] = [], seen = new Map<string, string>(), uses = new Map<string, number>(), sigUse = new Map<string, string>();
  const src = new Map(briefPool().all.map(u => [u.id, u] as const));
  for (const s of br.slots) {
    if (!s.need.startsWith("계산 값만") && !s.need.startsWith("달 카드에서") && !s.need.startsWith("예시") && s.units.length === 0) out.push({ kind: "빈 칸", path: s.path, detail: s.need });
    for (const u of s.units) {
      if (seen.has(u.id)) out.push({ kind: "같은 단위", path: s.path, detail: `${u.id} — ${seen.get(u.id)}에서 씀` }); else seen.set(u.id, s.path);
      const x = src.get(u.id);
      if (x && (condTier(x.requires, br.situation) === null || (x.domain === "marriage" && condTier(x.requires, br.situation) !== 0))) out.push({ kind: "조건 어긋남", path: s.path, detail: `${u.id} ${JSON.stringify(x.requires)}` });
      if (u.kind === "쓰는 법") uses.set(s.section, (uses.get(s.section) ?? 0) + 1);
      const dk = `${u.why.key}|${u.domain}|${u.kind}`;
      if (sigUse.has(dk)) out.push({ kind: "같은 신호 같은 영역 · 종류", path: s.path, detail: `${u.id} — ${sigUse.get(dk)}와 같은 ${u.why.key} ${u.domain} ${u.kind}` }); else sigUse.set(dk, `${s.path} ${u.id}`);
    }
  }
  for (const [sec, n] of uses) if (n > 1) out.push({ kind: "쓰는 법 둘", path: sec, detail: `${n}개` });
  return out;
}
