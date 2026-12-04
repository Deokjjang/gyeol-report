/**
 * paid v1 상품 편집 — 종합(SPEC §4 종합의 장 · 설계안 §4 · S2 결정 4). 코드가 질문 목록에 맞는 카드 · 판정만 골라 장에 놓는다.
 * - 카드 핵심(그림 · 뜻 · 근거 설명)은 렌즈 장(2~5장)에서 한 번. 영역 장면 부분(`m3.work`)은 그 영역 컨설팅 장에서, 카드 한 장은 컨설팅 최대 2곳.
 * - 교차 장은 판정만(일치 4 · 갈림 3 · 단독 2). 나와 남의 차이(같은 측정 렌즈 안)는 2장. 판정도 설명 1곳 · 컨설팅 2곳까지(S3 답 D).
 * - G1(S4-r3 답): 한 판정과 그 판정의 카드(그 판정만 받치는 카드 — judgeWords.judgementCardIds)는 합쳐서 컨설팅 장 2곳까지 — 판정 영역을 먼저 잡고, 그 판정 카드의 장면은 그 영역 안에서만(빈 자리가 있으면 그만큼만) 놓는다.
 */
import { elementFacts, type PersonMaterial } from "./assemble";
import { AREA_NAME, type Area, type PaidCard } from "./cards/types";
import { MEASURE_AXES, axisOfDim } from "./crosswalk";
import type { Judgement } from "./judge";
import { judgementCardIds } from "./judgeWords";
import { leanBand } from "./measure/read";
import { FACET_TEXT } from "./measure/snapshot";
import { COMPUTED_MBTI_NOTE } from "./measure/mbti";
import { ymRangeKo } from "./sheet";
import { koDate } from "./textChecks";

export type PartRef = { readonly ref: string; readonly card: string; readonly part: "core" | Area; readonly omit?: readonly ("overuse" | "noneLine")[]; /** S5-C3 답 2-3: 이름 · 근거 줄만(해 장에 붙이는 그 해의 대운 카드 — 뜻은 다시 넘기지 않음). */ readonly brief?: true };
/** E1(S4 답): 확실한 결(일치 · 출처 묶음 2 이상)과 반대 쪽 태그(|값| ≥ 0.4)를 가진 카드 — 컨설팅 장면 · 과사용을 싣지 않는다(뜻은 렌즈 장에 남김). */
export type Contra = { readonly card: string; readonly judgement: string; readonly topic: string; readonly firm: string; readonly cardSide: string; readonly tag: number };
export const CONTRA_TAG = 0.4;
/** 측정 가운데(41~59, leanBand 균형) 면 ↔ 행동 차원(대응표 보류 셋 포함 — 가운데 축 표시에만 쓴다, 판정에는 안 씀). */
/** P2-D 답 R1: 거리 ↔ 독립성은 대응표(MEASURE_AXES)로 올라가 여기서 뺐다. */
const MID_DIMS: Readonly<Record<string, readonly [string, 1 | -1]>> = { lead: ["controlNeed", 1], worry: ["riskTaking", -1] };
export type ChapterPlan = {
  readonly n: number; readonly id: string; readonly title: string;
  readonly questions: readonly string[];
  readonly parts: readonly PartRef[];
  readonly judgements: readonly string[];
  /** 작가에게 주는 안내(표 · 시간 줄 등 사실 한 줄). */
  readonly notes: readonly string[];
  /** H3(S5-C2 답): 달 · 해 장에서 고를 수 있는 여는 꼴(TIME_OPENERS 열쇠 — 그 장 재료가 있는 것만). 없으면 옛 안내(첫 장면 없이). */
  readonly openers?: readonly string[];
  /** P-4a(P3-8 답 1장 2): 이 컨설팅 장에서 G1을 푼 판정 상한(3). 카드가 G1_THIN_CARDS보다 적어 풀었을 때만 붙는다 — 검사(check.ts C11)가 같은 셈을 쓴다. */
  readonly g1Max?: number;
  /** P-4b(P-4a 답 1장 2): 이 컨설팅 장에서 푼 카드 한도(카드 한 장이 놓여도 되는 컨설팅 장 수, 3). G1을 풀어도 카드가 G1_THIN_CARDS보다 적을 때만 붙는다 — 검사(check.ts C11)가 같은 셈(cardConsultLimit)을 쓴다. */
  readonly cardMax?: number;
};
export const CONSULT_AREAS: readonly Area[] = ["work", "money", "love", "rel", "mind"];
export const CARD_CONSULT_MAX = 2;
export const CONSULT_PARTS_MAX = 5;
export const SOLO_MAX = 2;
/** 교차 장 판정 수 상한(대응표 보충 — 상품 편집에서 지킨다): 일치 4 · 갈림 3 · 단독 2. 순위는 출처 묶음 수 → 극 렌즈 수. */
export const AGREE_MAX = 4;
export const SPLIT_MAX = 3;
/** 판정 한 개가 놓이는 컨설팅 장 수 상한(S3 답 D). 설명은 6장(교차) 또는 2장(나와 남 차이) 한 곳, 1장 한 줄은 세지 않는다. */
export const JUDGEMENT_CONSULT_MAX = 2;
/**
 * P-4a(P3-8 답 1장 2, 2026-12-04): 컨설팅 장 카드가 G1_THIN_CARDS(2)보다 적으면 그 장에서만 G1 상한을 JUDGEMENT_CONSULT_MAX_THIN(3)으로 푼다 — G1 때문에 빠졌던 카드가 돌아온다(v16 계획만).
 * 판정 하나가 닿아도 되는 컨설팅 장 수 = 그 판정이 닿은 장 가운데 푼 장(g1Max)이 있으면 3, 아니면 2. 계획(planPersonBook)과 검사(check.ts judgementUse · C11)가 이 함수 하나를 쓴다.
 */
export const G1_THIN_CARDS = 2;
export const JUDGEMENT_CONSULT_MAX_THIN = 3;
export const judgementConsultLimit = (chs: readonly { readonly g1Max?: number }[]): number => Math.max(JUDGEMENT_CONSULT_MAX, ...chs.map(c => c.g1Max ?? 0));
/**
 * P-4b(P-4a 답 1장 2, 2026-12-04): G1을 풀어도 카드가 G1_THIN_CARDS보다 적은 컨설팅 장에서만 카드 한도(CARD_CONSULT_MAX 2곳)를 CARD_CONSULT_MAX_THIN(3)으로 푼다 — G1 풀기와 같은 방식(v16 계획만).
 * 카드 한 장이 놓여도 되는 컨설팅 장 수 = 그 카드가 놓인 장 가운데 푼 장(cardMax)이 있으면 3, 아니면 2. 책 전체(렌즈 장 1곳 + 컨설팅)는 그보다 1 많다. 계획과 검사(check.ts C11)가 이 함수를 쓴다.
 * P-4c(P-4b 답 1장 2): 푼 장은 카드가 G1_THIN_CARDS(2)장이 될 때까지만 채운다(빈자리 하나) — 앞 단계 카드는 그대로, 더하는 카드는 그 장 장면이 많고 덜 겹치는 것부터.
 */
export const CARD_CONSULT_MAX_THIN = 3;
export const cardConsultLimit = (chs: readonly { readonly cardMax?: number }[]): number => Math.max(CARD_CONSULT_MAX, ...chs.map(c => c.cardMax ?? 0));

const FACET_AREA: Readonly<Record<string, Area>> = { 에너지: "rel", 관계: "rel", 일: "work", 생각: "mind", 마음: "mind", "가까운 관계": "love", 유머: "rel", 맞춤: "rel", "나만 아는 나": "mind" };
const DIM_AREA: Readonly<Record<string, Area>> = { work: "work", study: "work", money: "money", love: "love", marriage: "love", relationships: "rel", alone: "mind" };

/** 판정이 걸리는 영역(측정 면 축은 면 묶음, 행동 차원 축은 온톨로지 영역 — 최대 2). */
export function judgementAreas(j: Judgement, dimDomains: ReadonlyMap<string, readonly string[]>): Area[] {
  const ax = MEASURE_AXES.find(a => a.id === j.axis);
  const out = new Set<Area>();
  if (ax?.facet) out.add(FACET_AREA[FACET_TEXT[ax.facet].group] ?? "mind");
  const dim = ax?.dim ?? (j.axis.startsWith("dim:") ? j.axis.slice(4) : null);
  if (!ax && j.kind === "gap") out.add(FACET_AREA[(FACET_TEXT as Readonly<Record<string, { group: string }>>)[j.axis]?.group ?? ""] ?? "mind");
  for (const d of dim ? dimDomains.get(dim) ?? [] : []) { const a = DIM_AREA[d]; if (a && out.size < 2) out.add(a); }
  return [...out];
}

const axisDim = (axis: string) => { const ax = MEASURE_AXES.find(a => a.id === axis) ?? (axis.startsWith("dim:") ? axisOfDim(axis.slice(4)) : null); return ax?.dim ? { dim: ax.dim, sign: ax.dimSign ?? 1 } : null; };
/** 확실한 결 = 일치 판정 중 출처 묶음 2 이상. */
export const firmJudgements = (m: PersonMaterial) => m.judgements.filter(j => j.kind === "agree" && j.groups >= 2);
export function contraCards(m: PersonMaterial): Contra[] {
  const out: Contra[] = [];
  for (const j of firmJudgements(m)) {
    const ad = axisDim(j.axis); if (!ad) continue;
    const pole = j.lenses[0].pole === "+" ? 1 : -1;
    for (const c of m.cards) {
      // R4(S4-r2 답): 「없음」 카드는 그 묶음이 함축하는 약점 쪽 차원(basis.implies)도 본다.
      const implied = ((c.basis.implies ?? []) as (readonly [string, number])[]).find(([d]) => d === ad.dim);
      const v = implied ? implied[1] * 0.5 * ad.sign : (c.tags[ad.dim] ?? 0) * ad.sign;
      if (Math.abs(v) >= CONTRA_TAG && Math.sign(v) !== pole) out.push({ card: c.id, judgement: j.id, topic: j.axisName, firm: j.poleText[pole === 1 ? "+" : "-"], cardSide: j.poleText[pole === 1 ? "-" : "+"], tag: Math.round(v * 100) / 100 });
    }
  }
  return out;
}
/** G3(S4-r3 답): 단독 판정인데 근거가 측정-나의 강한 값(뚜렷 구간 — 기운 쪽 80% 이상, leanBand)이면 「스스로 가장 뚜렷하게 답한 결」 — 조심할 주제로 깎지 않는다. */
export const strongSelf = (j: Judgement) => j.kind === "solo" && j.lenses.length === 1 && j.lenses[0].lens === "measureSelf" && leanBand(j.lenses[0].value) === "clear";
/** E2(S4 답): 조심할 주제 — 갈림 · 단독 판정 축, 측정-나가 가운데인 면(보류 셋은 그 차원으로도). 작가는 출처 단서 · 극단 표현 금지 · 컨설팅에서 단정 금지. */
export type Careful = { readonly topic: string; readonly why: "갈림" | "한 시선만" | "측정 가운데"; readonly dims: readonly string[] };
export function carefulTopics(m: PersonMaterial): Careful[] {
  const out: Careful[] = [];
  for (const j of m.judgements.filter(x => (x.kind === "split" || x.kind === "solo") && !strongSelf(x))) out.push({ topic: j.axisName, why: j.kind === "split" ? "갈림" : "한 시선만", dims: [axisDim(j.axis)?.dim].filter((x): x is string => Boolean(x)) });
  if (m.measure) for (const f of Object.values(m.measure.facets)) {
    if (!f.self || f.self.pole !== "mid") continue;
    const ax = MEASURE_AXES.find(a => a.facet === f.facet), held = MID_DIMS[f.facet];
    const dims = [ax?.dim, held?.[0]].filter((x): x is string => Boolean(x));
    if (!out.some(c => c.topic === FACET_TEXT[f.facet].name)) out.push({ topic: `${FACET_TEXT[f.facet].name}(스스로 ${f.self.pct}%, 가운데)`, why: "측정 가운데", dims });
  }
  return out;
}

/** K5: 대운 전환이 12개월 안이면 지금 대운의 끝과 다음 대운을 비슷한 분량으로 묻는다(S5-E 답 N1 — 「같은 무게로」는 원고에 그대로 샜다)(전환 날짜는 notes 사실 줄 그대로). */
export function dayunQuestions(m: PersonMaterial): string[] {
  const cur = m.cards.find(c => c.key.startsWith("dayun:") && c.basis.role === "current"), next = m.cards.find(c => c.key.startsWith("dayun:next:"));
  if (!cur) return [];
  return next ? ["지금 대운이 끝나 가는 결과 곧 시작하는 다음 대운의 결은?(두 대운에 비슷한 분량, 전환 날짜는 notes 그대로, 사건 단정 없이)"] : ["지금 대운의 결은?(다음 대운은 한 문장, 시기 단정 없이)"];
}
/** K1 · K5 사실 줄: 결과지와 같은 오행 수 · 세기 순서, 대운 전환 날짜(엔진). F3(S5-B 답): 상대 시간(「약 N개월」) · 시 · 분은 넘기지 않는다 — 책은 계속 열람되고, 시각은 결과지 표에만. */
export function myeongriNotes(m: PersonMaterial): string[] {
  const f = elementFacts(m.saju), out = [`사실: ${f.countLine}${f.tieLine ? ` — ${f.tieLine}` : ""}. ${f.strengthOrder}. 「가장 많다 · 가장 적다 · 없다」는 드러난 글자 수 그대로, 「가장 강하다」는 세기 순서 그대로 쓴다.`];
  const cur = m.cards.find(c => c.key.startsWith("dayun:") && c.basis.role === "current"), tr = cur?.basis.transition as { next: string; at: string | null; range: { earliestKst: string; latestKst: string } | null; daysLeft: number } | undefined;
  // P2-A 답 8 ②: 시간 모름이면 전환은 연 · 달 범위만(「2033년 3~7월 사이」 — 날짜 범위는 쓰지 않는다).
  if (cur && tr) out.push(`사실: 지금 대운은 ${tr.at ? koDate(tr.at) : ymRangeKo(tr.range!)}에 끝나고 다음 대운이 시작한다(엔진 계산). 두 대운에 비슷한 분량을 쓴다.`);
  return out;
}

/**
 * P2-A 답 5(결정 7): MBTI 입력이 없어 「내 답으로 계산한 유형」으로 MBTI 장을 쓰면 그 장 notes에 밝힐 줄을 준다.
 * 판정에는 세지 않았으므로(assemble) 교차 · 컨설팅 장에는 MBTI가 없다 — 이 장 밖에서 유형으로 근거를 대지 않게.
 */
export function computedMbtiNotes(m: PersonMaterial, who = ""): string[] {
  const c = m.cards.find(x => x.lens === "mbti" && x.basis.computed === true && !String(x.key).includes(":"));
  if (!c) return [];
  return [`사실: ${who}MBTI를 입력하지 않아 이 장의 유형 ${String(c.basis.type)}은 측정 답으로 계산한 유형이다 — ${COMPUTED_MBTI_NOTE}`, "이 장 첫머리에 계산한 유형이고 공식 검사 결과가 아니라고 한 번 밝힌다. 다른 장에서는 이 유형을 근거로 쓰지 않는다."];
}

/** 성향 상품 한 권의 편집 명세(P5): 장 제목 · 질문 · 컨설팅 영역 · 덧붙이는 장. 편집 규칙(G1 배정 · E1 거름 · 질문 빼기)은 함께 쓴다. */
export type LensId = "measure" | "myeongri" | "ziwei" | "mbti";
export type BookSpec = {
  readonly summary: { readonly title: string; readonly question: string };
  readonly titles: Readonly<Record<LensId | "cross", string>>;
  /** 렌즈 장 질문을 바꿀 때(없으면 종합 질문). has = 그 카드가 있나. */
  readonly lensQuestions?: Partial<Record<LensId, (m: PersonMaterial, has: (f: (c: PaidCard) => boolean) => boolean) => readonly (string | false)[]>>;
  readonly lensNotes?: Partial<Record<LensId, (m: PersonMaterial) => readonly string[]>>;
  readonly consult: readonly { readonly area: Area; readonly title: string; readonly questions?: readonly string[]; readonly notes?: readonly string[] }[];
  /** 컨설팅 뒤에 붙는 장(직군 · 자녀 가정 등) — 그 장에 둘 카드 핵심 부분을 고른다. id는 consult-로 시작(컨설팅 규칙을 그대로 받음). */
  readonly extra?: readonly { readonly id: string; readonly title: string; readonly questions: readonly string[]; readonly cards: (m: PersonMaterial) => readonly PaidCard[]; readonly notes?: readonly string[]; /** 이 장에만 두는 카드(렌즈 장에서 뺀다). */ readonly exclusive?: boolean }[];
};
const CONSULT_Q = ["강점을 쓰는 법은?", "보완할 점은?(근거와 함께, 따뜻하게 끝냄)", "이번 달 해 볼 것 한 가지는?(날짜 · 결과 약속 없이)"];
const CONSULT_NOTE = "근거 설명은 앞 렌즈 장에서 끝났다. 여기서는 장면과 행동만, 근거는 한 구절 이내로 가리킨다.";
export const COMPREHENSIVE_SPEC: BookSpec = {
  summary: { title: "한눈에 보는 나", question: "한 줄로 말하면 어떤 사람인가?(`[결론]` 줄 하나만)" },
  titles: { measure: "측정으로 본 나", myeongri: "명리로 본 나", ziwei: "자미두수로 본 나", mbti: "MBTI로 본 나", cross: "결이 겹치는 곳, 갈리는 곳" },
  consult: CONSULT_AREAS.map(area => ({ area, title: `${AREA_NAME[area]}: 강점 쓰는 법 · 보완할 점 · 이번 달 해 볼 것` })),
};
export function planComprehensive(m: PersonMaterial, dimDomains: ReadonlyMap<string, readonly string[]>, o: PlanOptions = {}): ChapterPlan[] {
  return planPersonBook(m, dimDomains, COMPREHENSIVE_SPEC, o);
}
/**
 * 계획 선택 칸(지침 판이 고른다 — products/books.ts planOptionsOf). 비우면 v13 · v14 계획 그대로.
 * - soloDedupe: 교차 장 단독 판정 중복 빼기. "7c" = P3-7c 규칙(v15 기록 — 교차 장 다른 판정 카드와만, MBTI 카드 포함), "lens" = P3-8 규칙(v16 — ① MBTI 렌즈 카드 빼기 ② 시선 장 카드까지 비교).
 * - g1Relax: 카드가 G1_THIN_CARDS보다 적은 컨설팅 장에서만 G1 2곳 → 3곳(v16).
 * - cardRelax: 그래도 카드가 G1_THIN_CARDS보다 적은 컨설팅 장에서만 카드 한도 2곳 → 3곳(v16, P-4a 답 1장 2). 그 장은 2장까지만 채운다(P-4c, P-4b 답 1장 2).
 */
export type PlanOptions = { readonly soloDedupe?: "7c" | "lens"; readonly g1Relax?: boolean; readonly cardRelax?: boolean };
/**
 * P3-7b 답 2장(2026-12-04): 교차 장 단독 판정 가운데, 그 판정의 카드가 모두 이미 나온 카드면 뺀다 — 같은 근거를 두 번 쓰지 않게. 빈자리는 채우지 않는다.
 * 비교 대상: 교차 장의 다른 판정(일치 · 갈림 · 앞서 남긴 단독)의 카드 + planCards.
 * planCards를 넘기지 않으면 7c 규칙(v15 기록): 판정 렌즈 카드 전부(MBTI 포함)를 교차 장 다른 판정 카드와만 비교한다.
 * planCards를 넘기면 P3-8 규칙(P3-7c 답 1장 3 — v16):
 * ① MBTI 렌즈 카드(유형 카드)는 비교에서 뺀다 — G1(judgeWords.judgementCardIds)과 같은 기준. 유형 카드만 가진 MBTI 단독은 「카드 없는 단독」이 되어 남는다.
 * ② planCards = 같은 책 시선 장(측정 · 명리 · 자미 · MBTI) 계획의 카드 — 시선 장에서 이미 뜻을 풀어 쓴 카드뿐인 단독은 교차 장에서 뺀다(7c 6장 j14 천문성이 3장 문장을 옮김).
 */
export function dedupeSolos(others: readonly Judgement[], solos: readonly Judgement[], planCards?: ReadonlySet<string>): { readonly kept: Judgement[]; readonly dropped: Judgement[] } {
  const cardsOf = (j: Judgement) => (planCards ? j.lenses.filter(l => l.lens !== "mbti") : j.lenses).flatMap(l => l.cards);
  const kept: Judgement[] = [], dropped: Judgement[] = [];
  for (const s of solos) {
    const seen = new Set([...(planCards ?? []), ...[...others, ...kept].flatMap(cardsOf)]), cs = cardsOf(s);
    (cs.length > 0 && cs.every(id => seen.has(id)) ? dropped : kept).push(s);
  }
  return { kept, dropped };
}

/** 시선 장(교차 장 앞의 렌즈별 장) id. */
export const LENS_CHAPTERS: ReadonlySet<string> = new Set(["measure", "myeongri", "ziwei", "mbti"]);
export function planPersonBook(m: PersonMaterial, dimDomains: ReadonlyMap<string, readonly string[]>, spec: BookSpec, o: PlanOptions = {}): ChapterPlan[] {
  const contra = new Set(contraCards(m).map(x => x.card));
  const onlyExtra = new Set((spec.extra ?? []).filter(x => x.exclusive).flatMap(x => x.cards(m).map(c => c.id)));
  const byLens = (l: PaidCard["lens"]) => m.cards.filter(c => c.lens === l && !onlyExtra.has(c.id)).map(c => {
    const omit = contra.has(c.id) ? [...(c.overuse.length ? ["overuse" as const] : []), ...(c.basis.noneLine ? ["noneLine" as const] : [])] : [];
    return { ref: c.id, card: c.id, part: "core" as const, ...(omit.length ? { omit } : {}) };
  });
  // 질문 답 2(S4-r2): 재료가 없는 질문은 뺀다.
  const has = (f: (c: PaidCard) => boolean) => m.cards.some(f);
  const fam = (c: PaidCard) => String(c.basis.family ?? "");
  // 순위: 출처 묶음 수 → (같으면) 명리 · 자미가 든 판정 먼저(S3 답 B) → 극 렌즈 수 → id.
  const hasChart = (j: Judgement) => (j.lenses.some(l => l.lens === "myeongri" || l.lens === "ziwei") ? 1 : 0);
  const byRank = (a: Judgement, b: Judgement) => b.groups - a.groups || hasChart(b) - hasChart(a) || b.lenses.length - a.lenses.length || a.id.localeCompare(b.id);
  const cross = [...m.judgements.filter(j => j.kind === "agree").sort(byRank).slice(0, AGREE_MAX), ...m.judgements.filter(j => j.kind === "split").sort(byRank).slice(0, SPLIT_MAX)];
  // 단독은 세기 순: 측정 |%−50|/50 · 태그 |값| · MBTI 글자 0.4(세기 없음).
  const soloStrength = (j: Judgement) => { const l = j.lenses[0]; return l.lens === "mbti" ? 0.4 : l.lens === "measureSelf" || l.lens === "measureOthers" ? Math.abs(l.value - 50) / 50 : Math.abs(l.value); };
  const solos0 = m.judgements.filter(j => j.kind === "solo").sort((a, b) => soloStrength(b) - soloStrength(a) || a.id.localeCompare(b.id)).slice(0, SOLO_MAX);
  const gaps = m.judgements.filter(j => j.kind === "gap");
  const top = m.judgements.filter(j => j.kind === "agree").sort((a, b) => b.groups - a.groups || b.lenses.length - a.lenses.length).slice(0, 3);
  const hasZiwei = Boolean(m.ziwei);
  const ch: ChapterPlan[] = [];
  let n = 1;
  const q = (xs: readonly (string | false)[]) => xs.filter((x): x is string => Boolean(x));
  ch.push({ n: n++, id: "summary", title: spec.summary.title, questions: [spec.summary.question], parts: [], judgements: top.map(j => j.id), notes: [] });
  const LQ = (id: LensId, dflt: readonly (string | false)[]) => q(spec.lensQuestions?.[id] ? spec.lensQuestions[id]!(m, has) : dflt);
  const LN = (id: LensId, dflt: readonly string[]) => [...dflt, ...(spec.lensNotes?.[id]?.(m) ?? [])];
  // S4-r3 답 3: 친구들 사이에서도 갈린 면(schema 2 split)은 남 렌즈 극 없이 이 표시만 넘긴다.
  const friendsSplit = m.measure ? Object.values(m.measure.facets).filter(f => f.friendsSplit).map(f => FACET_TEXT[f.facet].name) : [];
  if (m.measure) ch.push({ n: n++, id: "measure", title: spec.titles.measure, questions: LQ("measure", ["스스로 답한 결 가운데 가장 뚜렷한 것은?", (gaps.length > 0 || has(c => c.lens === "measureOthers" && c.key.startsWith("facet:"))) && "친구들이 다르게 본 곳은 어디고, 그 차이는 무슨 뜻인가?", has(c => c.key.startsWith("map:")) && "가까운 관계 · 나만 아는 나 지도는 어디에 찍혔나?"]), parts: [...byLens("measureSelf"), ...byLens("measureOthers")], judgements: gaps.map(j => j.id), notes: LN("measure", ["다른 렌즈(명리 · 자미 · MBTI)는 이 장에서 말하지 않는다.", ...(friendsSplit.length ? [`사실: 친구들 사이에서도 갈린 면 — ${friendsSplit.join(" · ")}. 이 면은 친구들이 어느 쪽으로 봤다고 쓰지 않는다.`] : [])]) });
  ch.push({ n: n++, id: "myeongri", title: spec.titles.myeongri, questions: LQ("myeongri", [has(c => fam(c) === "dayPillar") && "타고난 바탕(일주 그림)은?", has(c => ["element", "tenGod", "yinYang", "tenGodBalance"].includes(fam(c)) || c.key.startsWith("paid:tenGodBalance:")) && "넘치는 힘과 모자란 힘은?", has(c => fam(c) === "shinsal" || fam(c) === "guiin") && "두드러진 별(신살 · 귀인)은?", ...dayunQuestions(m)]), parts: byLens("myeongri"), judgements: [], notes: LN("myeongri", myeongriNotes(m)) });
  // 질문 답 1(S4-r2): 신궁이 명궁과 같은 칸(명신동궁)이면 사실 줄을 주고 질문을 바꾼다.
  const sameBody = Boolean(m.ziwei && (m.ziwei as unknown as { bodyPalace?: { palace?: string } }).bodyPalace?.palace === "myeong");
  if (hasZiwei) ch.push({ n: n++, id: "ziwei", title: spec.titles.ziwei, questions: LQ("ziwei", [has(c => c.lens === "ziwei" && String(c.basis.role).startsWith("life")) && "명궁 별이 말하는 기본 결은?", sameBody ? "타고난 결이 갈수록 더 짙어진다는 뜻은?" : has(c => c.basis.role === "body") && "갈수록 드러나는 당신(신궁)은?", has(c => c.key.startsWith("zw:mutagen:")) && "잘 풀리는 칸(화록)과 마음 쓰이는 칸(화기)은?"]), parts: byLens("ziwei"), judgements: [], notes: LN("ziwei", sameBody ? ["사실: 신궁이 명궁과 같은 칸이다(명신동궁) — 명궁의 결이 갈수록 더 짙어진다고 읽는다."] : []) });
  if (m.cards.some(c => c.lens === "mbti")) ch.push({ n: n++, id: "mbti", title: spec.titles.mbti, questions: LQ("mbti", ["유형의 기본 결은?", has(c => c.lens === "mbti" && c.key.includes(":fn:")) && "주기능 · 부기능이 일하는 모습은?", has(c => c.lens === "mbti" && c.overuse.length > 0) && "그림자(과사용)는?"]), parts: byLens("mbti"), judgements: [], notes: LN("mbti", computedMbtiNotes(m)) });
  // P3-7c 규칙(v15) · P3-8 규칙(v16 — 단독 비교에 시선 장 계획의 카드도 넣는다, P3-7c 답 1장 3 ②).
  const lensCards = new Set(ch.filter(c => LENS_CHAPTERS.has(c.id)).flatMap(c => c.parts.map(p => p.card)));
  const solos = o.soloDedupe === "lens" ? dedupeSolos(cross, solos0, lensCards).kept : o.soloDedupe === "7c" ? dedupeSolos(cross, solos0).kept : solos0;
  const crossJ = [...cross, ...solos];
  ch.push({ n: n++, id: "cross", title: spec.titles.cross, questions: q([crossJ.some(j => j.kind === "agree") && "여러 출처가 같은 쪽을 가리킨 곳은?(출처마다 근거 이름 한 번, 앞 장 설명 되풀이 금지, 소제목은 내용으로)", crossJ.some(j => j.kind === "split") && "갈린 결은 왜 갈리고, 어떻게 읽으면 되나?", solos.length > 0 && "한 렌즈만 말하는 결은?"]), parts: [], judgements: crossJ.map(j => j.id), notes: [] });
  // 컨설팅: 영역마다 그 영역 장면이 있는 카드(두드러진 순서, 카드당 컨설팅 2곳까지)와 그 영역에 걸린 판정.
  // G1: 책에 나오는 판정(교차 장 · 단독 · 나와 남 차이)마다 닿는 컨설팅 영역 = 판정이 놓인 영역 ∪ 그 판정 카드 장면이 놓인 영역 ≤ 2.
  const shown = [...crossJ, ...gaps];
  const reach = new Map<string, Set<Area>>(shown.map(j => [j.id, new Set(j.kind === "solo" ? [] : judgementAreas(j, dimDomains).slice(0, JUDGEMENT_CONSULT_MAX))]));
  const owners = new Map<string, Judgement[]>();
  for (const j of shown) for (const id of judgementCardIds(j, shown)) owners.set(id, [...(owners.get(id) ?? []), j]);
  const used = new Map<string, number>();
  const ranked = [...m.cards].sort((a, b) => b.salience - a.salience);
  const extraCards = new Set((spec.extra ?? []).flatMap(x => x.cards(m).map(c => c.id)));
  for (const cs of spec.consult) {
    const area = cs.area;
    // 이 장 카드 고르기(G1 상한 max · 카드 한도 cardMax) — 고른 뒤에만 used · reach에 반영한다(P-4a: 카드가 모자라면 G1 3으로, P-4b: 그래도 모자라면 카드 한도 3으로 한 번 더 고른다).
    // P-4c(P-4b 답 1장 2): 카드 한도를 푼 고르기는 앞 단계 카드(from)에 이어서, 카드가 G1_THIN_CARDS(2)장이 될 때까지만(limit) 채운다 — 고르는 차례는 thinOrder.
    type Picked = { parts: PartRef[]; use: Map<string, number>; rc: Map<string, Set<Area>> };
    const pick = (max: number, cardMax = CARD_CONSULT_MAX, from?: Picked, order: readonly PaidCard[] = ranked, limit = CONSULT_PARTS_MAX): Picked => {
      const parts: PartRef[] = [...(from?.parts ?? [])], use = new Map(from?.use ?? used), rc = new Map([...(from?.rc ?? reach)].map(([id, a]) => [id, new Set(a)]));
      for (const c of order) {
        if (parts.length >= limit) break;
        if (parts.some(p => p.card === c.id)) continue;
        if (!(c.scenes[area]?.length) || (use.get(c.id) ?? 0) >= cardMax || contra.has(c.id) || extraCards.has(c.id)) continue;
        const os = owners.get(c.id) ?? [];
        if (os.some(j => !rc.get(j.id)!.has(area) && rc.get(j.id)!.size >= max)) continue;
        parts.push({ ref: `${c.id}.${area}`, card: c.id, part: area }); use.set(c.id, (use.get(c.id) ?? 0) + 1);
        for (const j of os) rc.get(j.id)!.add(area);
      }
      return { parts, use, rc };
    };
    // 푸는 차례: G1(2곳 → 3곳) → 카드 한도(2곳 → 3곳). 앞 단계가 카드를 늘렸을 때만 그 단계를 쓰고 표시한다(늘리지 못한 풀기는 표시하지 않는다).
    const strict = pick(JUDGEMENT_CONSULT_MAX), loose = o.g1Relax && strict.parts.length < G1_THIN_CARDS ? pick(JUDGEMENT_CONSULT_MAX_THIN) : null;
    const r1 = loose && loose.parts.length > strict.parts.length ? loose : strict, g1 = r1 === loose;
    // P-4c(P-4b 답 1장 2): 빈자리 하나만 — 앞 단계 카드는 그대로 두고 2장까지. 고르는 차례 = 이 장 장면이 많은 카드(그 영역 장면 수) → 덜 겹치는 카드(이미 놓인 컨설팅 장 수 + 그 카드를 근거로 쓰는 판정 수) → 두드러진 순서.
    const thinOrder = (u: ReadonlyMap<string, number>) => {
      const overlap = (c: PaidCard) => (u.get(c.id) ?? 0) + shown.filter(j => j.lenses.some(l => l.cards.includes(c.id))).length;
      return ranked.map((c, i) => ({ c, i, s: c.scenes[area]?.length ?? 0, o: overlap(c) })).sort((a, b) => b.s - a.s || a.o - b.o || a.i - b.i).map(x => x.c);
    };
    const wide = o.cardRelax && r1.parts.length < G1_THIN_CARDS ? pick(g1 ? JUDGEMENT_CONSULT_MAX_THIN : JUDGEMENT_CONSULT_MAX, CARD_CONSULT_MAX_THIN, r1, thinOrder(r1.use), G1_THIN_CARDS) : null;
    const r = wide && wide.parts.length > r1.parts.length ? wide : r1;
    for (const [id, x] of r.use) used.set(id, x);
    for (const [id, a] of r.rc) reach.set(id, a);
    const js = [...cross, ...gaps].filter(j => reach.get(j.id)!.has(area) && judgementAreas(j, dimDomains).includes(area)).map(j => j.id);
    ch.push({ n: n++, id: `consult-${area}`, title: cs.title, questions: cs.questions ?? CONSULT_Q, parts: r.parts, judgements: js, notes: [CONSULT_NOTE, ...(cs.notes ?? [])], ...(g1 ? { g1Max: JUDGEMENT_CONSULT_MAX_THIN } : {}), ...(r === wide ? { cardMax: CARD_CONSULT_MAX_THIN } : {}) });
  }
  for (const x of spec.extra ?? []) ch.push({ n: n++, id: x.id, title: x.title, questions: x.questions, parts: x.cards(m).map(c => ({ ref: c.id, card: c.id, part: "core" as const })), judgements: [], notes: [CONSULT_NOTE, ...(x.notes ?? [])] });
  return finalizePlan(ch);
}

/**
 * P2-A 답 2(6종 공통): 카드도 판정도 없는 장은 계획에서 뺀다(1장 「한눈에」는 남긴다). 장 번호는 빠진 장 없이 1부터 다시 매긴다.
 * 그다음 장마다 여는 꼴 · 첫 장면 장소를 놓는다(빠진 장에 장소를 쓰지 않게 — 순서가 중요하다).
 */
export function dropEmptyChapters(plan: readonly ChapterPlan[]): ChapterPlan[] {
  return plan.filter(ch => ch.id === "summary" || ch.parts.length > 0 || ch.judgements.length > 0).map((ch, i) => ({ ...ch, n: i + 1 }));
}
export function finalizePlan(plan: readonly ChapterPlan[], places: readonly string[] = SCENE_PLACES): ChapterPlan[] {
  return withScenePlaces(dropEmptyChapters(plan), places);
}

/**
 * F4(S5-B 답): 장마다 첫 장면 장소를 배정한다 — 같은 장소는 책 전체 2장까지, 이웃한 장은 다른 장소. 장 주제에 맞는 장소를 먼저 고른다.
 * 달 · 해 장(세운 month-* · 대운 year-*)은 짧은 장이라 첫 장면 없이 그 달 · 해의 결부터(장면은 「해 볼 것」 안에서만) — 13 · 14장에 장면을 다 주면 장소 8개 × 2를 넘는다.
 * 규칙은 지침이 아니라 편집(장 notes)에 둔다(S5-B 답 1 원가).
 */
export const SCENE_PLACES = ["모임", "회의", "집", "혼자", "이동", "온라인", "가족", "일터"] as const;
export const SCENE_PLACE_MAX = 2;
const PLACE_PREF: Readonly<Record<string, readonly string[]>> = {
  measure: ["혼자", "온라인"], myeongri: ["가족", "집"], ziwei: ["이동", "혼자"], mbti: ["회의", "일터"], cross: ["모임", "이동"],
  "consult-work": ["일터", "회의"], "consult-money": ["온라인", "집"], "consult-love": ["이동", "집"], "consult-rel": ["모임", "가족"], "consult-mind": ["혼자", "집"],
  "consult-together": ["집", "이동"], "consult-child": ["가족", "집"], "consult-friendMeet": ["모임", "온라인", "이동"], "consult-contact": ["온라인", "이동"], "consult-afterFight": ["집", "혼자"], "consult-hurt": ["집", "혼자"], "consult-future": ["집", "이동"], "consult-photoShare": ["온라인"], "consult-dateCost": ["이동", "모임"], "consult-aloneTime": ["혼자", "집"], "consult-anniversary": ["집", "이동"], "consult-datePlan": ["이동", "온라인"],
  year: ["일터", "집"], "consult-year": ["일터", "모임"], "dayun-current": ["집", "혼자"], "dayun-next": ["이동", "일터"], "consult-work-money": ["일터", "온라인"], "consult-rel-mind": ["가족", "혼자"],
};
const TIME_UNIT = /^(month|year)-/;
/**
 * G3(S5-C 답): 장을 여는 꼴을 네 가지로 섞는다 — 「~사람이/상황이 있어요」 틀로만 여는 말버릇을 편집에서 막는다.
 * 숫자부터는 값이 있는 장(측정 · 명리 · 교차 · 해 · 대운)에만(컨설팅 장은 숫자를 쓰지 않는다 — D1).
 */
export const OPENERS: Readonly<Record<string, string>> = { 장면부터: "첫 문장이 바로 장면(「~사람이/상황이 있어요」 틀 없이)", 결론부터: "첫 문장이 이 장의 결론", 숫자부터: "첫 문장이 이 장의 값 하나", 대비부터: "첫 문장이 두 결의 대비" };
const NUMBER_OK = new Set(["measure", "myeongri", "cross", "year", "dayun-current", "dayun-next"]);
/**
 * H3(S5-C2 답): 달 · 해 장(세운 month-* · 대운 year-*)의 여는 꼴 — 장면 · 결론 · 원국 관계 · 측정 결 · 계절(자연 그림). 이웃한 달 · 해는 다른 꼴.
 * 장면부터는 첫 장면 장소가 남아 있을 때만(장소 8곳 × 2장 — 다른 장과 함께 센다). 「{u}」는 달 · 해.
 */
export const TIME_OPENERS: Readonly<Record<string, string>> = {
  "원국 관계부터": "첫 문장이 이 {u}의 원국 관계(어느 자리가 묶이거나 흔들려 「영역」 줄의 영역에 무엇이 오기 쉬운지)",
  "측정 결부터": "첫 문장이 이 {u}에 측정 결(스스로 답한 값)이 하는 행동(「~결이 뚜렷한 당신」 같은 라벨 없이 장면 · 행동으로)",
  결론부터: "첫 문장이 이 {u}의 결론 한 문장",
  장면부터: "첫 문장이 바로 장면(「~사람이/상황이 있어요」 틀 없이). 장면은 「~하는 날이 와요」처럼 가능성으로 쓰고, 앞날의 장면을 사실로 못 박지 않는다(「정리한 사람은 당신이에요」처럼 쓰지 않는다)",
  계절부터: "첫 문장이 {u}의 그림 한 문장(그 뒤로는 그림을 더 쓰지 않는다)",
};
/**
 * 첫 장면 장소 줄 끝에 붙는 장 넘나드는 금지(S5-B F4). v13 입력에는 그대로 간다.
 * P3-7a 답 2 (다)(2026-12-03): v14 지침 판에서만 작가 입력에서 뺀다(prompt.ts guideNote) — 장소 · 여는 꼴 배정은 그대로, 대신 v14 「같은 표현 · 같은 여는 꼴을 되풀이하지 않는다」 한 줄 + C11 · C23이 맡는다.
 */
export const SCENE_NO_REPEAT = " — 다른 장의 장면 · 대사 · 비유 명사를 다시 쓰지 않는다.";
/** places: 이 책에서 쓸 장소(P2-A 답 3 — 궁합은 관계 유형에 맞는 장소만, products/compat.ts COMPAT_PLACES). 기본은 8곳 모두. */
export function withScenePlaces(plan: readonly ChapterPlan[], places: readonly string[] = SCENE_PLACES): ChapterPlan[] {
  const used = new Map<string, number>(), opened = new Map<string, number>(), openedT = new Map<string, number>();
  let prev = "", prevOpen = "", prevT = "", last = "";
  return plan.map(ch => {
    if (ch.id === "summary") return ch;
    if (TIME_UNIT.test(ch.id) && !ch.openers?.length) return { ...ch, notes: [...ch.notes, `첫 장면 없이 이 ${ch.id.startsWith("month-") ? "달" : "해"}의 결부터 짧게 쓴다(장면은 「해 볼 것」 한 줄 안에서만).`] };
    if (TIME_UNIT.test(ch.id)) {
      const u = ch.id.startsWith("month-") ? "달" : "해";
      const tag = places.find(t => (used.get(t) ?? 0) < SCENE_PLACE_MAX && t !== prev);
      const allowed = ch.openers!.filter(o => TIME_OPENERS[o] && (o !== "장면부터" || tag));
      const opener = [...allowed].sort((x, y) => (openedT.get(x) ?? 0) - (openedT.get(y) ?? 0)).find(o => o !== prevT && o !== last) ?? allowed[0] ?? "결론부터";
      openedT.set(opener, (openedT.get(opener) ?? 0) + 1); prevT = opener; last = opener;
      const openLine = `여는 꼴: ${opener} — ${TIME_OPENERS[opener].replaceAll("{u}", u)}.`;
      if (opener !== "장면부터" || !tag) return { ...ch, notes: [...ch.notes, openLine, `첫 장면 없이 시작한다(장면은 「해 볼 것」 안에서만).`] };
      used.set(tag, (used.get(tag) ?? 0) + 1); prev = tag;
      return { ...ch, notes: [...ch.notes, openLine, `첫 장면 장소: ${tag}${SCENE_NO_REPEAT}`] };
    }
    // 장소부터 본다: 장소가 다 찼으면 「장면부터」를 고르지 않는다(달 · 해 장과 같은 규칙). 장소 3곳뿐인 궁합 유형(P2-A 답 3)에서 「장면부터」와 「첫 장면 없이」가 한 장에 같이 붙던 것을 막는다.
    const tag = [...(PLACE_PREF[ch.id] ?? []), ...places].find(t => places.includes(t) && (used.get(t) ?? 0) < SCENE_PLACE_MAX && t !== prev);
    const allowed = Object.keys(OPENERS).filter(o => (o !== "숫자부터" || NUMBER_OK.has(ch.id)) && (o !== "장면부터" || tag));
    const opener = [...allowed].sort((x, y) => (opened.get(x) ?? 0) - (opened.get(y) ?? 0)).find(o => o !== prevOpen && o !== last) ?? allowed[0];
    opened.set(opener, (opened.get(opener) ?? 0) + 1); prevOpen = opener; last = opener;
    const openLine = `여는 꼴: ${opener} — ${OPENERS[opener]}.`;
    if (!tag) return { ...ch, notes: [...ch.notes, openLine, "첫 장면 없이 시작한다(장소가 다 찼다)."] };
    used.set(tag, (used.get(tag) ?? 0) + 1); prev = tag;
    return { ...ch, notes: [...ch.notes, openLine, `첫 장면 장소: ${tag}${SCENE_NO_REPEAT}`] };
  });
}
