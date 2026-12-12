/**
 * 「어떻게」(INT-5 · INTERP-01 §5.3 판 2.4 · §5.4 · §6 · §18 · §26) — 운은 「무엇 · 언제」, 성향 · MBTI는 「어떤 방식으로」. 둘을 잇는 한 곳. 서버 전용(node:fs · node:crypto).
 *  ① 성격 정답지 20차원(behavior-ontology.persona — 「어떻게」 값의 말): 차원마다 값 하나를 차례대로 찾는다 —
 *     내 성향(측정) → 친구가 본 나(측정 · 친구 렌즈 — 내 답이 없을 때만) → MBTI 프로필 dimensionTags(입력한 유형만) → 자미 명궁 주성(출생 시간 있음) → 명리 일간.
 *     INT-5.1(INTERP-01 §27 덕짱 결정): 속마음 쪽 차원은 본인이 더 정확하고 친구 수가 적으면 흔들려 내 성향이 앞 — 친구 값은 9장 비교 표 · 10점 이상 차이 한 줄에만.
 *     측정이 가운데(균형)면 값 0 — 「어느 쪽도 아님」이 그 사람 값이라 아래 근거로 내려가지 않는다. 입력 MBTI와 측정이 어긋나는 차원은 측정을 앞에 두고 엇갈림(against)을 적는다.
 *  ② 성향 → 정답지 대응표(FACET_DIM — 근거와 함께): 맞는 차원이 없으면 억지로 대응하지 않고 그 성향 자체로(9장 · 「내 성향으로」에만 — 영역 결합 쌍에는 차원만).
 *  ③ 결합 쌍(§18): {무엇 — 영역별 운(이름 · 세기 · 좋은 달) + 명리 × 자미 결합(있으면)} × {어떻게 — 그 영역 정답지 차원 값 · 근거 재료}. 근거 하나뿐이면 결합 쌍이 아니다(칸은 운의 쓰는 법만).
 *     재료는 새로 쓰지 않는다: deep/annual-mbti(첫 줄 = 모습 · 둘째 줄 「→」 앞 = 그늘 · 뒤 = 쓰는 법) · MBTI 프로필 signals(영역) · shadows · paid/knowledge/mbti-strengths ·
 *     일간 strengths · overuse · scenes · 주성 strengths · overuse. 상황 조건이 붙은 문장(requires)은 쓰지 않는다(영역 카드 몫 — 화면 · 브리프 · 검사가 같은 쌍을 보게).
 *     같은 재료 문장은 책에서 한 번(이 파일이 고른 재료끼리 · 브리프가 이 id를 쓴 단위로 적는다).
 *     INT-5.1 재료 규칙: 재료의 주 꼬리표(persona-tags 무게가 가장 큰 차원)가 고른 값과 같은 차원 · 같은 쪽이어야 하고(꼬리표 없는 재료 · 곁 꼬리표만 맞는 재료는 쓰지 않음),
 *     근거 출처와 재료 출처가 같아야 한다(MBTI 값 → mb.* · 일간 값 → dm.* · 명궁 값 → 그 별의 zm.* — 측정 값은 출처 무관, 글의 근거 말은 측정 그대로).
 *     INT-5.2(INTERP-01 §28): 꼬리표 없던 네 묶음(mbti-strength · mbti-annual · star-strength · star-overuse)은 보충 파일(src/data/paid/v2/how/tags.json — 꼬리표만,
 *     persona-tags에 없는 열쇠만)로 주 꼬리표를 받는다. 규칙은 그대로(주 꼬리표만 · 곁 꼬리표 · MBTI 유형 꼬리표로 대신하지 않음).
 *     측정 60~69(조금 더 그 쪽)에는 강한 성향을 그리는 재료(장면 · 강점)를 붙이지 않는다 — 그 축은 쌍이 되지 않고 다음 값으로.
 *  ④ 3장 시간 없음 「네 별 × 내 결」: 사화 별마다 별 dimensionTags × 그 사람 값이 같은 쪽으로 센 차원 하나(없으면 없음).
 * 정답지 dimensionTags는 모두 옛 31축(값 −1 ~ 1)이라 정답지 from(옛 축 × 방향)으로 옮긴다 — 옛 축 값이 둘 이상이면 방향이 같을 때만(가장 센 값), 엇갈리면 그 차원은 값 없음.
 * 화면(annualView) · 브리프(annualBrief) · 검사(annualCheck)가 이 함수 하나(howPlanOf)를 같은 입력으로 부른다 — 같은 쌍 · 같은 「어느 운 · 어떤 성향 때문에」 한 마디.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { FACET_TEXT, type FacetId, type Mbti } from "../measure/snapshot";
import { leanBand, leanPct } from "../measure/read";
import { MEASURE_AXES } from "../crosswalk";
import { LENS_FACETS, lensGap, lensText, type AnnualLens, type LensBranch, type LensFacet } from "./lens";
import { AREAS, LEVEL_KO, LUCK_OF, TEN_GOD_KO, TEN_GOD_LUCK, type AreaId, type Fortune } from "./fortune";
import { GROUP_GODS } from "../products/common";
import { STEM_ELEMENT } from "../../saju/constants";
import { PALACE_AREA, type AnnualZiwei } from "./ziwei";
import { MUTAGEN_NAMES, PALACE_NAMES, STAR_NAMES, type MajorStarId, type MutagenId, type StarId } from "../../ziwei/ids";
import type { HeavenlyStem, TenGod } from "../../saju/types";
import type { V2Kind } from "../../../data/paid/v2/schema";

export const HOW_VERSION = "how-4" as const;
/** 정답지 · MBTI 값이 「그 쪽」이라고 볼 최소 크기(writer/safety/persona PERSONA_MIN과 같은 0.3). 측정은 기운 쪽 60% 이상(균형 41 ~ 59 밖). */
export const HOW_MIN = 0.3;
/**
 * 측정 세기 말(INT-5.1 · 본문은 % 숫자 대신 세기 말 — 숫자는 표 · 작은 근거 표기에만): 기운 쪽 60~69 「조금 더 ○○ 쪽」 · 70~84 「○○ 쪽」 · 85 이상 「뚜렷하게 ○○」.
 *  41~59는 균형(값 0 — 쪽 말 없음). 60~69(slight)에는 강한 장면 재료를 붙이지 않는다.
 */
export type HowBand = "slight" | "plain" | "clear";
export const bandOf = (pct: number): HowBand | null => (pct < 60 ? null : pct < 70 ? "slight" : pct < 85 ? "plain" : "clear");
export const BAND_KO: Readonly<Record<HowBand, string>> = { slight: "조금 더", plain: "", clear: "뚜렷하게" };
/** 본문 세기 말 한 마디(「조금 더 「일단 믿고 봄」 쪽」 · 「「일단 믿고 봄」 쪽」 · 「뚜렷하게 「일단 믿고 봄」」). */
export const bandSay = (pct: number, words: string): string => {
  const b = bandOf(pct);
  return b === "clear" ? `뚜렷하게 「${words}」` : b === "slight" ? `조금 더 「${words}」 쪽` : `「${words}」 쪽`;
};
/** 9장 나와 친구 차이를 본문에 한 줄 쓰는 기준(INT-5.1 — 10점 미만은 풀이하지 않음: 「친구들도 비슷하게 봐요」 또는 말하지 않음). */
export const HOW_GAP_SAY = 10;

// ---------- 지식 DB 읽기(고치지 않음 · 한 번만) ----------
type PersonaDimRow = { readonly id: string; readonly name: string; readonly plus: string; readonly minus: string; readonly from: readonly (readonly [string, number])[] };
type OldDim = { readonly id: string; readonly domains?: readonly string[] };
type SceneItem = { readonly text: string; readonly requires?: Readonly<Record<string, string>> };
type MbtiProfile = { readonly signals: Readonly<Record<string, readonly SceneItem[]>>; readonly shadows: readonly string[]; readonly dimensionTags: Readonly<Record<string, number>> };
type DayMasterRow = { readonly id: string; readonly strengths: readonly string[]; readonly overuse: readonly string[]; readonly scenes: Readonly<Record<string, readonly SceneItem[]>>; readonly dimensionTags: Readonly<Record<string, number>> };
type StarRow = { readonly id: string; readonly strengths: readonly string[]; readonly overuse: readonly string[]; readonly dimensionTags: Readonly<Record<string, number>> };
type TagRow = { readonly k: string; readonly d: readonly (readonly [string, number, number])[] };
export type HowKnowledge = {
  readonly persona: readonly PersonaDimRow[];
  /** 옛 31축 → 영역(behavior-ontology.dimensions[].domains). */
  readonly oldDomains: ReadonlyMap<string, readonly string[]>;
  readonly ontology: { readonly dimensions: readonly unknown[] };
  readonly mbti: ReadonlyMap<string, MbtiProfile>;
  readonly annualMbti: ReadonlyMap<string, Readonly<Record<string, readonly string[]>>>;
  readonly mbtiStrengths: ReadonlyMap<string, readonly string[]>;
  readonly dayMaster: ReadonlyMap<string, DayMasterRow>;
  readonly stars: ReadonlyMap<string, StarRow>;
  /** 재료 문장 꼬리표(persona-tags + INT-5.2 보충 how-tags — 문장 해시 → 정답지 차원 · 방향). */
  readonly tags: ReadonlyMap<string, TagRow>;
  /** INT-5.3 9장 모습 줄(looks.json — 9장 「기록 없음」 모습 칸에만). */
  readonly looks: readonly HowLookRow[];
};
const K = "src/data/knowledge-v5";
/** INT-5.2 꼬리표 보충 파일(꼬리표만 — 재료 글은 지식 DB 그대로). */
export const HOW_TAGS_PATH = "src/data/paid/v2/how/tags.json";
/**
 * INT-5.3 9장 모습 줄 파일(tools/paid/how-tags.ts가 검사). 줄마다 출처(MBTI 유형 · 명궁 별 · 일간) · 주 꼬리표 하나(차원 · 쪽) · 묶음 · 글 · 근거(원문 경로 · 열쇠 · 앞 40자).
 *  9장 모습 칸에만 쓴다(howLooks — 10 · 13장 재료 풀 howMaterials에는 넣지 않는다). 맞는 기존 재료가 있으면 기존 재료 먼저.
 */
export const HOW_LOOKS_PATH = "src/data/paid/v2/how/looks.json";
export type HowLookSrc = "mbti" | "dayMaster" | "star";
export type HowLookRow = {
  readonly id: string; readonly src: HowLookSrc; readonly owner: string;
  /** 주 꼬리표 하나(정답지 차원 · 쪽). */
  readonly tag: readonly [PersonaId, Side];
  /** 묶음(annual-mbti 묶음 이름 · 공통이면 common). */
  readonly group: string; readonly text: string;
  /** 그 줄을 받치는 원문(지식 DB 파일 경로 · 열쇠 · 받치는 문장 앞 40자). */
  readonly basis: { readonly path: string; readonly key: string; readonly head: string };
};
const readJson = <X>(root: string, p: string): X => JSON.parse(readFileSync(join(root, p), "utf8")) as X;
let cached: { root: string; k: HowKnowledge } | null = null;
export function howKnowledge(root = process.cwd()): HowKnowledge {
  if (cached && cached.root === root) return cached.k;
  const onto = readJson<{ dimensions: OldDim[]; persona: { dims: PersonaDimRow[] } }>(root, `${K}/behavior-ontology.json`);
  const mbti = new Map<string, MbtiProfile>();
  for (const f of readdirSync(join(root, K, "mbti")).filter(x => /^[EI][NS][FT][JP]\.json$/.test(x))) mbti.set(f.slice(0, 4), readJson<{ profiles: MbtiProfile[] }>(root, `${K}/mbti/${f}`).profiles[0]);
  const am = readJson<{ entries: { key: string; items: Record<string, string[]> }[] }>(root, `${K}/deep/annual-mbti.json`);
  const ms = readJson<{ items: { type: string; strengths: string[] }[] }>(root, "src/data/paid/knowledge/mbti-strengths.json");
  const dm = new Map<string, DayMasterRow>();
  for (const f of ["day-master-01.json", "day-master-02.json"]) for (const x of readJson<{ features: DayMasterRow[] }>(root, `${K}/myeongri/${f}`).features) dm.set(x.id.replace(/^dayMaster:/, ""), x);
  const stars = new Map<string, StarRow>();
  for (const f of readdirSync(join(root, K, "ziwei")).filter(x => /^stars-major(-a\d)?\.json$/.test(x))) for (const x of readJson<{ entries: StarRow[] }>(root, `${K}/ziwei/${f}`).entries) stars.set(x.id.replace(/^zw:star:/, ""), x);
  const tagFile = readJson<{ items: Record<string, TagRow> }>(root, `${K}/persona-tags.json`);
  // INT-5.2 꼬리표 보충(tools/paid/how-tags.ts가 만들고 검사) — persona-tags가 먼저(겹치는 열쇠는 persona-tags 그대로).
  const fill = readJson<{ items: Record<string, TagRow> }>(root, HOW_TAGS_PATH);
  const looks = readJson<{ items: HowLookRow[] }>(root, HOW_LOOKS_PATH).items;
  const k: HowKnowledge = {
    persona: onto.persona.dims, oldDomains: new Map(onto.dimensions.map(d => [d.id, d.domains ?? []] as const)), ontology: { dimensions: onto.dimensions },
    mbti, annualMbti: new Map(am.entries.map(e => [e.key.replace(/^mbti:/, ""), e.items] as const)), mbtiStrengths: new Map(ms.items.map(x => [x.type, x.strengths] as const)),
    dayMaster: dm, stars, tags: new Map([...Object.entries(fill.items), ...Object.entries(tagFile.items)]), looks,
  };
  cached = { root, k };
  return k;
}
/** 재료 문장 열쇠(writer/prompt/materials.ts materialKey와 같은 꼴 — persona-tags 꼬리표를 찾는다). */
const tagKey = (text: string) => createHash("sha1").update(text).digest("hex").slice(0, 12);

// ---------- 정답지 20차원 ----------
export const PERSONA_IDS = [
  "directness", "decisionSpeed", "riskTaking", "emotionalExpression", "persistence", "socialEnergy", "ruleAdherence", "independence", "noveltySeeking", "planning",
  "verbalOutput", "detailFocus", "attentionSeeking", "spendingControl", "reactivity", "conflictApproach", "intimacyPace", "boundarySetting", "emotionalRecovery", "cueReading",
] as const;
export type PersonaId = (typeof PERSONA_IDS)[number];
export type Side = 1 | -1;
export const personaRow = (id: PersonaId, k: HowKnowledge = howKnowledge()): PersonaDimRow => k.persona.find(d => d.id === id)!;
/** 차원 이름 · 그 쪽 설명(정답지 글 그대로 — 화면 · 브리프 근거 줄). */
export const poleOf = (id: PersonaId, side: Side, k: HowKnowledge = howKnowledge()): string => (side > 0 ? personaRow(id, k).plus : personaRow(id, k).minus);
/**
 * 정답지 양끝의 쉬운 말 한 구절(R-2.1 — INTERP-01 §32 4 · §33): 브리프는 정답지 표 문구(「상대 기분을 살펴 말을 고르고 돌려 말한다」)를 그대로 넘기지 않고 이 구절로 넘긴다(작가가 표 문구를 본문에 옮겨 쓰지 않게).
 *  측정 면과 잇는 차원(FACET_DIM)은 측정 쪽 말(lensText)이 먼저고, 이 표는 MBTI · 명궁 · 일간으로 읽은 값에 쓴다. 뜻은 정답지 양끝 그대로(줄임말일 뿐 — 새 해석 없음).
 */
export const POLE_EASY: Readonly<Record<PersonaId, readonly [plus: string, minus: string]>> = {
  directness: ["바로 짚어 말함", "골라서 돌려 말함"],
  decisionSpeed: ["빨리 정하고 움직임", "비교하고 준비한 뒤 움직임"],
  riskTaking: ["일단 벌이고 고침", "확인한 길로 감"],
  emotionalExpression: ["기분이 바로 드러남", "속에 담아 둠"],
  persistence: ["끝까지 붙듦", "흥미 따라 옮겨 감"],
  socialEnergy: ["사람 속에서 충전", "혼자서 충전"],
  ruleAdherence: ["정해진 틀이 편함", "내 판단으로 새로 짬"],
  independence: ["혼자 풀어냄", "함께 기대어 풂"],
  noveltySeeking: ["새것을 찾음", "익숙한 방식을 지킴"],
  planning: ["미리 짜 둠", "그때그때 맞춤"],
  verbalOutput: ["말하며 정리함", "속으로 정리함"],
  detailFocus: ["세부부터 맞춤", "큰 방향부터 잡음"],
  attentionSeeking: ["앞에 나섬", "뒤에서 받침"],
  spendingControl: ["따져 보고 아낌", "기분 따라 시원하게 씀"],
  reactivity: ["바로 반응함", "한 박자 늦게 반응함"],
  conflictApproach: ["그 자리에서 꺼냄", "시간을 두고 정리함"],
  intimacyPace: ["빨리 가까워짐", "확인한 뒤 마음을 엶"],
  boundarySetting: ["선을 긋고 내 몫을 지킴", "부탁을 먼저 들어줌"],
  emotionalRecovery: ["금방 털어 냄", "오래 곱씹음"],
  cueReading: ["분위기를 먼저 읽음", "들은 말 그대로 받음"],
};
export const easyPoleOf = (id: PersonaId, side: Side): string => POLE_EASY[id][side > 0 ? 0 : 1];
/** 브리프에 넘기는 성향 한 마디(R-2.1): 측정 = 측정 쪽 말 + 세기 말(say 그대로) · 그 밖 = 근거(MBTI · 명궁 · 일간) + 쉬운 말 한 구절. */
export const easySayOf = (h: HowValue): string => (h.facet ? h.say : h.v === 0 ? `${h.basis} — 균형` : `${h.basis} — 「${easyPoleOf(h.dim, h.v > 0 ? 1 : -1)}」 쪽`);

/** 옛 31축 dimensionTags → 정답지 차원 값(from 옛 축 × 방향 — 둘 이상이면 같은 쪽일 때 가장 센 값 · 엇갈리면 값 없음). |값| < HOW_MIN은 뺀다. */
export function personaOf(tags: Readonly<Record<string, number>>, k: HowKnowledge = howKnowledge()): Partial<Record<PersonaId, number>> {
  const out: Partial<Record<PersonaId, number>> = {};
  for (const d of k.persona) {
    const vals = d.from.flatMap(([o, w]) => (typeof tags[o] === "number" && Math.abs(tags[o] * w) >= HOW_MIN ? [tags[o] * w] : []));
    if (!vals.length || vals.some(x => Math.sign(x) !== Math.sign(vals[0]))) continue;
    out[d.id as PersonaId] = vals.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a));
  }
  return out;
}

/**
 * 성향 → 정답지 대응표(INT-5 — 측정 20면 · 새 성향 셋 → 정답지 20차원). dim null = 맞는 차원이 없어 그 성향 자체로(억지로 대응하지 않음).
 *  양끝이 같은 말일 때만 잇는다(측정 100% 쪽 = 차원 + 쪽). crosswalk(측정 ↔ 옛 31축)와 어긋나지 않는다(시험이 대조).
 */
export const FACET_DIM: Readonly<Record<LensFacet, { readonly dim: PersonaId | null; readonly why: string }>> = {
  soc: { dim: "socialEnergy", why: "「사람 속에서 충전 ↔ 혼자서 충전」 = 「기운 채우는 곳」(사람 속에 있을 때 기운이 참 ↔ 혼자 있는 시간에) — crosswalk soc → socialEnergy" },
  lead: { dim: "attentionSeeking", why: "「앞에서 이끔 ↔ 뒤에서 받쳐 줌」 = 「나섬」(앞에 나서 이끌고 눈에 띄는 자리 ↔ 뒤에서 조용히 제 몫) 양끝 그대로(crosswalk 보류 lead~controlNeed와 다른 차원)" },
  emp: { dim: null, why: "「마음부터 ↔ 해결부터」 — 정답지 20차원에 공감 반응 차원이 없다(empathyResponse는 옛 31축에만 · 정답지에서 빠짐)" },
  trust: { dim: "intimacyPace", why: "「일단 믿고 봄 ↔ 확인하고 믿음」 = 「다가가는 속도」(먼저 빨리 가까워짐 ↔ 오래 지켜보고 확인한 뒤) — 정답지가 trustThreshold(−)를 이 차원에 묶고, crosswalk trust → trustThreshold(−1)" },
  plan: { dim: "planning", why: "「계획대로 ↔ 흐름 따라」 = 「계획」(미리 짜 둠 ↔ 그때그때 맞춤) — crosswalk plan → planning" },
  drive: { dim: "persistence", why: "「끝까지 밀어붙임 ↔ 여유를 즐김」 = 「끝맺음」(끝까지 붙듦 ↔ 흥미가 식으면 옮김) — crosswalk drive → persistence" },
  imag: { dim: null, why: "「상상과 감성 ↔ 현실과 감각」 — 정답지에 상상 · 감각 차원이 없다(새것 · 바꿈은 행동 차원이라 다름 · crosswalk도 행동 차원 없음)" },
  inq: { dim: null, why: "「원리를 파고듦 ↔ 바로 해 봄」 — 정답지에 탐구 차원이 없다(inquiry는 옛 31축에만). 결정 · 착수 속도와 닮았지만 재는 것이 달라 잇지 않음" },
  emo: { dim: "emotionalExpression", why: "「바로 드러남 ↔ 차분히 다룸」 = 「감정 드러냄」(표정 · 말에 바로 ↔ 속에 담아 둠) — crosswalk emo → emotionalExpression" },
  worry: { dim: null, why: "「미리 대비 ↔ 일단 부딪힘」 — crosswalk가 riskTaking(−)과 같다고 보지 않고 보류(HELD) — 그 결정을 따름" },
  check: { dim: null, why: "「자주 확인하고 싶음 ↔ 믿고 기다림」 — 가까운 사이의 확인(애착) 차원은 정답지에 없다" },
  dist: { dim: "independence", why: "「혼자 해결 ↔ 가까이 기댐」 = 「혼자 · 함께」(도움 없이 혼자 ↔ 함께 기대어) — crosswalk dist → independence" },
  mood: { dim: null, why: "유머 결(웃음으로 자리를 띄움 ↔ 받아 줌)은 정답지에 없다" },
  cope: { dim: null, why: "「힘들 때 웃을 거리를 찾음」 — 정답지 「감정 회복」은 서운함 · 다툼을 털어 내는 속도라 다름" },
  tease: { dim: null, why: "농담의 결(콕 찌름)은 정답지에 없다(직설성은 틀린 것을 짚는 말이라 다름)" },
  selfdp: { dim: null, why: "나를 낮춰 웃기는 결은 정답지에 없다" },
  adapt: { dim: null, why: "「자리마다 바뀜 ↔ 어디서나 같음」 — 정답지에 없다" },
  gain: { dim: null, why: "「더 나아질 기회를 좇음」 — 벌이기(riskTaking)와 닮았지만 동기(기회를 좇음)와 행동(일단 벌임)이 달라 잇지 않음" },
  guard: { dim: null, why: "「잃지 않게 지킴」 — 돈 쓰는 법(spendingControl)은 돈에만, 지키기는 모든 것이라 잇지 않음" },
  sense: { dim: null, why: "「자극을 깊게 받아들임」 — 정답지에 감각 민감 차원이 없다(반응 속도는 빠르기라 다름)" },
  // R-2: 열쇠를 무료 실제 키로(conflict → clash · standard → strict — lens.ts FUTURE_FACETS). 대응은 그대로.
  clash: { dim: "conflictApproach", why: "「바로 꺼내 풀기 ↔ 부딪힘을 피함」 = 「다툼 때」(그 자리에서 꺼냄 ↔ 피함) — INTERP-01 §26 갈등 → 다툼 때" },
  gaze: { dim: null, why: "「남의 평가가 오래 남음」 — 정답지에 없다(감정 회복은 다툼 · 서운함이라 다름)" },
  strict: { dim: "detailFocus", why: "「나에게 엄격함 ↔ 너그러움」 — 정답지 「세부」가 perfectionism을 묶음(INTERP-01 §26 기준 → 세부)" },
};
export const DIM_FACET: Readonly<Partial<Record<PersonaId, LensFacet>>> = Object.fromEntries(LENS_FACETS.flatMap(f => (FACET_DIM[f].dim ? [[FACET_DIM[f].dim!, f]] : []))) as Partial<Record<PersonaId, LensFacet>>;

/**
 * 영역 → 「어떻게」 차원(결합 쌍 후보). 일 · 돈 · 사랑 · 사람은 정답지 from 옛 축의 영역(domains)에서 — 그 영역 장면이 있는 차원.
 *  컨디션 · 변화는 정답지에 영역이 없어 뜻으로 고른다(근거와 함께 — 이 둘만).
 */
const AREA_DOMAIN_SRC: Readonly<Partial<Record<AreaId, readonly string[]>>> = { work: ["work", "study"], money: ["money"], love: ["love", "marriage"], people: ["relationships"] };
export const AREA_FIXED_DIMS: Readonly<Partial<Record<AreaId, { readonly dims: readonly PersonaId[]; readonly why: string }>>> = {
  condition: { dims: ["socialEnergy", "emotionalExpression"], why: "정답지 영역에 컨디션이 없다 — 기운이 차는 곳 · 기분이 드러나는 정도(몸 · 마음 상태를 직접 말하는 두 차원)만" },
  change: { dims: ["noveltySeeking", "riskTaking", "decisionSpeed"], why: "정답지 영역에 변화가 없다 — 새것 · 바꿈 · 벌이기 · 착수 속도(움직임 · 새 출발을 직접 말하는 세 차원)만" },
};
export function areaDims(a: AreaId, k: HowKnowledge = howKnowledge()): readonly PersonaId[] {
  const fixed = AREA_FIXED_DIMS[a];
  if (fixed) return fixed.dims;
  const doms = AREA_DOMAIN_SRC[a]!;
  return PERSONA_IDS.filter(id => personaRow(id, k).from.some(([o]) => (k.oldDomains.get(o) ?? []).some(d => doms.includes(d))));
}
/** 영역 → 재료 장면 domain(MBTI signals · 일간 scenes). 컨디션 · 변화는 「혼자 있을 때」(alone) 장면. 결혼(marriage)은 조건 문장뿐이라 넣지 않는다. */
export const AREA_SCENE_DOMAINS: Readonly<Record<AreaId, readonly string[]>> = { work: ["work", "study"], money: ["money"], love: ["love"], people: ["relationships"], condition: ["alone"], change: ["alone"] };

// ---------- 「어떻게」 값 ----------
export type HowSource = "friend" | "self" | "mbti" | "star" | "dayMaster";
export const HOW_SOURCES: readonly HowSource[] = ["self", "friend", "mbti", "star", "dayMaster"];
export const HOW_SOURCE_KO: Readonly<Record<HowSource, string>> = { friend: "친구가 본 나", self: "내 성향", mbti: "MBTI", star: "명궁 주성", dayMaster: "일간" };
export type HowValue = {
  readonly dim: PersonaId;
  /** −1 ~ 1(정답지 + 쪽이 +). 0 = 측정이 가운데(균형 — 어느 쪽도 아님). */
  readonly v: number; readonly source: HowSource;
  /** 근거 한 마디(작은 근거 표기 — 「계획 89%(흐름 따라)」 · 「MBTI ENFP」 · 「명궁 천동」 · 「일간 을목(乙)」). 측정 %는 이 표기에만. */
  readonly basis: string;
  /** 본문 근거 말(INT-5.1): 측정 = 성향 양끝 말 + 세기 말(% 없음) · 그 밖 = basis 그대로. */
  readonly say: string;
  /** 측정 세기(60~69 slight · 70~84 plain · 85+ clear) — 측정이 아니거나 균형이면 null. */
  readonly band: HowBand | null;
  /** 측정에서 왔으면 그 성향(값 · 쪽은 결과지 그대로 — 기운 쪽 %). */
  readonly facet: LensFacet | null; readonly pct: number | null;
  /** 측정과 입력 MBTI가 어긋남(측정이 앞) — 9장 반전 자리 · 보고. */
  readonly against: { readonly type: Mbti; readonly v: number } | null;
};
export type HowProfile = {
  readonly dims: Readonly<Record<PersonaId, HowValue | null>>;
  readonly mbti: Mbti | null; readonly dayMaster: HeavenlyStem; readonly stars: readonly MajorStarId[];
  /**
   * 같은 차원 · 같은 쪽의 뒤 근거 값(INT-5.1 「맞는 재료가 없으면 다른 값으로」): 첫 값이 MBTI · 명궁이면 그 뒤 출처(명궁 · 일간) 가운데 같은 쪽인 값.
   *  측정 값(균형 포함)은 뒤 근거로 내려가지 않는다(측정 재료는 출처 무관 · 균형은 「어느 쪽도 아님」). 명궁 값에 맞는 주성 재료(INT-5.2 보충 꼬리표)가 없으면 일간 값이 잇는다.
   */
  readonly alts: Readonly<Partial<Record<PersonaId, readonly HowValue[]>>>;
  /** 차원 없이 그 성향 자체로 쓰는 측정(9장 · 「내 성향으로」). */
  readonly facets: Readonly<Record<LensFacet, { readonly branch: LensBranch; readonly pct: number | null; readonly side: Side | null; readonly from: "friend" | "self" | null }>>;
};
const STEM_KO: Readonly<Record<string, string>> = { 甲: "갑", 乙: "을", 丙: "병", 丁: "정", 戊: "무", 己: "기", 庚: "경", 辛: "신", 壬: "임", 癸: "계" };
const ELEMENT_KO_SHORT: Readonly<Record<string, string>> = { WOOD: "목", FIRE: "화", EARTH: "토", METAL: "금", WATER: "수" };
export const dayMasterName = (dm: HeavenlyStem): string => `${STEM_KO[dm]}${ELEMENT_KO_SHORT[STEM_ELEMENT[dm]]}(${dm})`;
const sideWords = (f: LensFacet, side: Side) => (side > 0 ? lensText(f).high : lensText(f).low);
/** 측정 한 면의 값(내 값 → 친구 렌즈 — INT-5.1 차례). 기운 쪽 % · 쪽 · 균형. */
function measured(lens: AnnualLens, f: LensFacet): { readonly from: "friend" | "self"; readonly raw: number; readonly pct: number; readonly side: Side; readonly balance: boolean } | null {
  const t = lens.traits[f];
  const raw = t.me ?? t.friend;
  if (raw === null) return null;
  return { from: t.me !== null ? "self" : "friend", raw, pct: leanPct(raw), side: Math.round(raw) >= 50 ? 1 : -1, balance: leanBand(raw) === "balance" };
}
/** 작은 근거 표기(칸 위 한 마디 · 브리프 — % 숫자는 여기에만). */
export const measureBasis = (f: LensFacet, m: { readonly from: "friend" | "self"; readonly pct: number; readonly side: Side }): string =>
  `${m.from === "friend" ? "친구가 본 " : ""}${lensText(f).name} ${m.pct}%(${sideWords(f, m.side)})`;
/** 본문 근거 말(측정 — % 없이 그 성향 양끝 말 + 세기 말: 「신뢰 — 조금 더 「일단 믿고 봄」 쪽」). 정답지 차원 쪽 말로 바꿔 쓰지 않는다. */
export const measureSay = (f: LensFacet, pct: number, side: Side): string => `${lensText(f).name} — ${bandSay(pct, sideWords(f, side))}`;

export type HowInput = {
  readonly lens: AnnualLens; readonly dayMaster: HeavenlyStem;
  /** 발행 때 고정한 자미 값 — 출생 시간 있음이면 명궁 주성 · 사화 궁(13장 · 3장). */
  readonly ziwei: AnnualZiwei;
  readonly fortune: Fortune;
  /** 나의 한 줄 영역(위기 한 줄이면 null — 13장 결합 쌍 없음). */
  readonly lineArea: AreaId | null;
};
/** 명궁 주성(출생 시간 있음 · 명궁에 주성이 있을 때). */
export const lifeMajorsOf = (z: AnnualZiwei): readonly MajorStarId[] => (z.hasChart && z.chart ? z.chart.palaces.find(p => p.id === "myeong")?.majors ?? [] : []);

export function howProfileOf(x: Pick<HowInput, "lens" | "dayMaster" | "ziwei">, k: HowKnowledge = howKnowledge(), opts: { readonly noStar?: boolean } = {}): HowProfile {
  const L = x.lens, type = L.mbti.type;
  const mbtiV = type ? personaOf(k.mbti.get(type)?.dimensionTags ?? {}, k) : {};
  const stars = opts.noStar ? [] : lifeMajorsOf(x.ziwei);
  // 명궁 주성 둘이면: 같은 쪽일 때 센 값 · 엇갈리면 값 없음(옛 축 규칙과 같다).
  const starV: Partial<Record<PersonaId, { v: number; star: MajorStarId }>> = {};
  const conflict = new Set<PersonaId>();
  for (const s of stars) for (const [id, v] of Object.entries(personaOf(k.stars.get(s)?.dimensionTags ?? {}, k)) as [PersonaId, number][]) {
    const cur = starV[id];
    if (cur && Math.sign(cur.v) !== Math.sign(v)) conflict.add(id);
    else if (!cur || Math.abs(v) > Math.abs(cur.v)) starV[id] = { v, star: s };
  }
  for (const id of conflict) delete starV[id];
  const dmV = personaOf(k.dayMaster.get(x.dayMaster)?.dimensionTags ?? {}, k);
  const dims = {} as Record<PersonaId, HowValue | null>, alts: Partial<Record<PersonaId, HowValue[]>> = {};
  for (const id of PERSONA_IDS) {
    const f = DIM_FACET[id], m = f ? measured(L, f) : null;
    const mv = mbtiV[id];
    const against = m && !m.balance && type && typeof mv === "number" && Math.sign(mv) !== m.side ? { type, v: mv } : null;
    if (f && m) { dims[id] = { dim: id, v: m.balance ? 0 : (m.raw - 50) / 50, source: m.from, basis: measureBasis(f, m), say: m.balance ? `${lensText(f).name} — 균형` : measureSay(f, m.pct, m.side), band: m.balance ? null : bandOf(m.pct), facet: f, pct: m.pct, against }; continue; }
    const other = (source: HowSource, v: number, basis: string): HowValue => ({ dim: id, v, source, basis, say: basis, band: null, facet: null, pct: null, against: null });
    const sv = starV[id], dv = dmV[id];
    const chain = [
      ...(type && typeof mv === "number" ? [other("mbti", mv, `MBTI ${type}`)] : []),
      ...(sv ? [other("star", sv.v, `명궁 ${STAR_NAMES[sv.star].ko}`)] : []),
      ...(typeof dv === "number" ? [other("dayMaster", dv, `일간 ${dayMasterName(x.dayMaster)}`)] : []),
    ];
    dims[id] = chain[0] ?? null;
    const later = chain.slice(1).filter(h => Math.sign(h.v) === Math.sign(chain[0]?.v ?? 0) && Math.abs(h.v) >= HOW_MIN);
    if (chain[0] && later.length) alts[id] = later;
  }
  const facets = Object.fromEntries(LENS_FACETS.map(f => {
    const m = measured(L, f);
    return [f, { branch: L.traits[f].branch, pct: m ? m.pct : null, side: m && !m.balance ? m.side : null, from: m ? m.from : null }];
  })) as HowProfile["facets"];
  return { dims, alts, mbti: type, dayMaster: x.dayMaster, stars, facets };
}
/** 값이 「그 쪽」인가(측정 = 균형 밖 · 그 밖 = |값| ≥ HOW_MIN). 0은 쪽 없음. */
/** 근거 낱말(결합 칸 · 성향 문장에 꼭 있어야 하는 말): 측정 = 성향 이름 · MBTI = 유형 · 명궁 = 별 이름 · 일간 = 「을목」 꼴. */
export const howWord = (h: HowValue): string => (h.facet ? lensText(h.facet).name : h.source === "mbti" ? h.basis.replace(/^MBTI /, "") : h.source === "star" ? h.basis.replace(/^명궁 /, "") : h.basis.replace(/^일간 /, "").replace(/\(.*\)$/, ""));
export const leans = (h: HowValue | null): h is HowValue => !!h && h.v !== 0 && (h.source === "friend" || h.source === "self" ? true : Math.abs(h.v) >= HOW_MIN);
export const sideOf = (h: HowValue): Side => (h.v > 0 ? 1 : -1);

// ---------- 재료 ----------
export type HowMaterialSrc = "mbti-signal" | "mbti-shadow" | "mbti-strength" | "mbti-annual" | "dm-strength" | "dm-overuse" | "dm-scene" | "star-strength" | "star-overuse" | "mbti-look" | "dm-look" | "star-look";
export type HowMaterial = {
  /** 재료 id(같은 문장은 책에서 한 번 — 브리프 단위 id). */
  readonly id: string; readonly src: HowMaterialSrc; readonly kind: V2Kind; readonly domain: string; readonly text: string;
  /** 꼬리표(정답지 차원 · 방향 — persona-tags). 없으면 빈 목록. 부딪힘 검사(fitsProfile)는 모든 꼬리표로. */
  readonly dims: readonly (readonly [PersonaId, Side])[];
  /** 주 꼬리표(INT-5.1 — 그 재료 꼬리표 가운데 무게가 가장 큰 것들). 「그 축을 말하는가」는 주 꼬리표로만(곁 꼬리표로 차원을 잇지 않는다). */
  readonly main: readonly (readonly [PersonaId, Side])[];
  /** 재료 주인(근거 낱말 — 「ENFP」 · 「을목(乙)」 · 「천동」). */
  readonly owner: string;
};
const isAny = (r?: Readonly<Record<string, string>>) => !r || Object.values(r).every(v => v === "any");
const tagRows = (text: string, k: HowKnowledge) => (k.tags.get(tagKey(text))?.d ?? []).filter(([d]) => (PERSONA_IDS as readonly string[]).includes(d));
const tagDims = (text: string, k: HowKnowledge): readonly (readonly [PersonaId, Side])[] => tagRows(text, k).map(([d, s]) => [d as PersonaId, (s > 0 ? 1 : -1) as Side] as const);
/** 주 꼬리표: 무게(persona-tags 셋째 값 1~3)가 가장 큰 꼬리표들. */
const tagMain = (text: string, k: HowKnowledge): readonly (readonly [PersonaId, Side])[] => {
  const rs = tagRows(text, k), top = Math.max(0, ...rs.map(r => r[2]));
  return rs.filter(r => r[2] === top).map(([d, s]) => [d as PersonaId, (s > 0 ? 1 : -1) as Side] as const);
};
/** 그 사람의 재료 전부(상황 조건 없는 문장만). */
export function howMaterials(p: HowProfile, k: HowKnowledge = howKnowledge()): HowMaterial[] {
  const out: HowMaterial[] = [];
  const add = (id: string, src: HowMaterialSrc, kind: V2Kind, domain: string, text: string, owner: string) => { if (text?.trim()) out.push({ id, src, kind, domain, text, dims: tagDims(text, k), main: tagMain(text, k), owner }); };
  if (p.mbti) {
    const t = p.mbti, pr = k.mbti.get(t);
    if (pr) {
      for (const [dom, xs] of Object.entries(pr.signals)) xs.forEach((s, i) => { if (isAny(s.requires)) add(`mb.${t}.signal.${dom}.${i}`, "mbti-signal", "장면", dom, s.text, t); });
      pr.shadows.forEach((s, i) => add(`mb.${t}.shadow.${i}`, "mbti-shadow", "조심", "common", s, t));
    }
    (k.mbtiStrengths.get(t) ?? []).forEach((s, i) => add(`mb.${t}.strength.${i}`, "mbti-strength", "강점", "common", s, t));
    for (const [g, ls] of Object.entries(k.annualMbti.get(t) ?? {})) {
      add(`mb.${t}.annual.${g}.look`, "mbti-annual", "장면", g, ls[0], t);
      const [shade, use] = (ls[1] ?? "").split(/\s*→\s*/);
      if (use) { add(`mb.${t}.annual.${g}.shade`, "mbti-annual", "조심", g, shade, t); add(`mb.${t}.annual.${g}.use`, "mbti-annual", "쓰는 법", g, use, t); }
      else add(`mb.${t}.annual.${g}.use`, "mbti-annual", "쓰는 법", g, shade, t);
    }
  }
  const dm = k.dayMaster.get(p.dayMaster), dmName = dayMasterName(p.dayMaster);
  if (dm) {
    dm.strengths.forEach((s, i) => add(`dm.${p.dayMaster}.strength.${i}`, "dm-strength", "강점", "common", s, dmName));
    dm.overuse.forEach((s, i) => add(`dm.${p.dayMaster}.overuse.${i}`, "dm-overuse", "조심", "common", s, dmName));
    for (const [dom, xs] of Object.entries(dm.scenes)) xs.forEach((s, i) => { if (isAny(s.requires)) add(`dm.${p.dayMaster}.scene.${dom}.${i}`, "dm-scene", "장면", dom, s.text, dmName); });
  }
  for (const s of p.stars) {
    const st = k.stars.get(s); if (!st) continue;
    st.strengths.forEach((x, i) => add(`zm.${s}.strength.${i}`, "star-strength", "강점", "common", x, STAR_NAMES[s].ko));
    st.overuse.forEach((x, i) => add(`zm.${s}.overuse.${i}`, "star-overuse", "조심", "common", x, STAR_NAMES[s].ko));
  }
  return out;
}
const LOOK_SRC: Readonly<Record<HowLookSrc, HowMaterialSrc>> = { mbti: "mbti-look", dayMaster: "dm-look", star: "star-look" };
/** INT-5.3 9장 모습 줄(그 사람 MBTI · 일간 · 명궁 주성 줄만 · 장면 · 공통). 10 · 13장 재료 풀(howMaterials)과 따로 — 9장 모습 칸에서 기존 재료가 없을 때만 쓴다. */
export function howLooks(p: HowProfile, k: HowKnowledge = howKnowledge()): HowMaterial[] {
  const mine = (r: HowLookRow) => (r.src === "mbti" ? r.owner === p.mbti : r.src === "dayMaster" ? r.owner === p.dayMaster : p.stars.includes(r.owner as MajorStarId));
  const ownerOf = (r: HowLookRow) => (r.src === "mbti" ? r.owner : r.src === "dayMaster" ? dayMasterName(p.dayMaster) : STAR_NAMES[r.owner as MajorStarId].ko);
  return k.looks.filter(mine).map(r => ({ id: r.id, src: LOOK_SRC[r.src], kind: "장면" as V2Kind, domain: r.group, text: r.text, dims: [r.tag], main: [r.tag], owner: ownerOf(r) }));
}
/** 재료가 그 사람 값과 부딪히지 않는가(꼬리표 차원 가운데 그 사람 값이 반대 쪽으로 센 것이 없음 — persona_mismatch를 미리 막는다). */
export const fitsProfile = (m: HowMaterial, p: HowProfile): boolean => m.dims.every(([d, s]) => { const h = p.dims[d]; return !leans(h) || sideOf(h) === s; });
/** 재료가 그 축(차원 · 쪽)을 말하는가(INT-5.1): 주 꼬리표가 그 차원 · 쪽(꼬리표 없는 재료 · 곁 꼬리표만 맞는 재료는 아니다). */
export const tagged = (m: HowMaterial, h: Pick<HowValue, "dim" | "v">): boolean => m.main.some(([d, ss]) => d === h.dim && ss === sideOf(h as HowValue));
/** 근거 출처 = 재료 출처(INT-5.1): MBTI 값 → MBTI 재료(그 유형) · 일간 값 → 일간 재료 · 명궁 값 → 그 별 재료 · 측정 값 → 출처 무관(측정과 엇갈린 MBTI 재료는 빼고). */
export function sourceOk(m: HowMaterial, h: HowValue, p: Pick<HowProfile, "mbti">): boolean {
  if (h.source === "mbti") return m.src.startsWith("mbti-") && m.owner === p.mbti;
  if (h.source === "dayMaster") return m.src.startsWith("dm-");
  if (h.source === "star") return m.src.startsWith("star-") && h.basis.endsWith(m.owner);
  return !(m.src.startsWith("mbti-") && h.against);
}
/** 측정 60~69(조금 더 그 쪽)에 붙이면 안 되는 재료: 강한 성향을 그리는 장면 · 강점. */
export const tooStrong = (m: Pick<HowMaterial, "kind">, h: Pick<HowValue, "band">): boolean => h.band === "slight" && (m.kind === "장면" || m.kind === "강점");
/** 그 값에 붙일 수 있는 재료인가(주 꼬리표 · 출처 · 세기 — 화면 · 브리프 · 감사가 같은 판정). */
export const materialFits = (m: HowMaterial, h: HowValue, p: Pick<HowProfile, "mbti">): boolean => tagged(m, h) && sourceOk(m, h, p) && !tooStrong(m, h);

// ---------- 결합 쌍 ----------
export type HowWhat = {
  readonly area: AreaId; readonly name: string; readonly level: string; readonly lucks: readonly string[]; readonly bestLabel: string; readonly bestMonths: readonly string[];
  /** 운 이름이 없는 영역(조용 — 닿은 신호 0, 또는 운 이름 없는 신호만 닿음)이면 올해 바탕 운(세운 천간 십성 운) — 영역 이름만으로는 「무엇」 근거가 아니다. */
  readonly quietLuck: string | null;
  /** 이 쌍의 「무엇」 낱말(검사가 결합 칸에서 찾는다 — 운 이름 또는 조용이면 바탕 운). */
  readonly word: string;
};
export type HowAxis = HowValue & { readonly side: Side; readonly name: string; readonly pole: string };
export type HowPair = {
  readonly area: AreaId; readonly what: HowWhat; readonly how: HowAxis;
  /** 10장: 그 영역의 「어떻게」 재료 하나(장면 · 강점 — 모습 쪽). */
  readonly material: HowMaterial;
  /** 「어느 운 · 어떤 성향 때문에」 한 마디(화면이 칸 위에 찍는다 — 낱말 줄). */
  readonly because: string;
};
export type HowLinePair = {
  readonly area: AreaId; readonly what: HowWhat; readonly how: HowAxis;
  /** 13장: 어떻게 살리고(강점 · 장면) · 무엇을 조심(조심 · 그늘). 조심 재료가 없으면 살리고만. */
  readonly keep: HowMaterial; readonly mind: HowMaterial | null;
  /** 그 영역 궁에 든 사화(출생 시간 있음 — 13장 자미 한 문장 자리). */
  readonly stars: readonly { readonly mutagen: MutagenId; readonly star: StarId; readonly mutagenKo: string; readonly starKo: string; readonly palaceKo: string }[];
  readonly because: string;
};
export type HowMine = { readonly mutagen: MutagenId; readonly mutagenKo: string; readonly starKo: string; readonly dim: PersonaId; readonly name: string; readonly side: Side; readonly star: number; readonly how: HowValue; readonly because: string };
export type HowTrait = {
  readonly facet: LensFacet; readonly name: string; readonly desc: string; readonly side: Side; readonly branch: LensBranch;
  /** 측정 값(기운 쪽 %) — 기록 없음이면 null. */
  readonly me: number | null; readonly friend: number | null;
  /** 기록 없음: 그 성향 차원 값의 근거(MBTI · 명궁 · 일간). 측정이면 null. */
  readonly basis: string | null; readonly source: HowSource;
  readonly from: string; readonly group: string;
  readonly gap: { readonly points: number; readonly friendHigher: boolean } | null;
  /** 측정 세기(60~69 · 70~84 · 85+) — 기록 없음이면 null. 본문은 세기 말(BAND_KO)로 · % 숫자는 비교 표에만. */
  readonly band: HowBand | null;
  /**
   * 친구와의 차이(INT-5.1 — 본문 한 줄 기준 HOW_GAP_SAY 10점): similar = 10점 미만(풀이하지 않음 — 「친구들도 비슷하게 봐요」 또는 말하지 않음) ·
   *  more / less = 10점 이상 친구 눈에 그 쪽이 더 · 덜(「친구들 눈에는 더 ○○하게 비쳐요」 사실 한 줄만 — 운과 잇는 풀이 없음). 친구 답이 없으면 null.
   */
  readonly friendSay: "similar" | "more" | "less" | null;
  readonly friendPoints: number | null;
  /** 기록 없음 갈래: 그 성향 차원 · 쪽을 말하는 모습 재료 하나(MBTI · 명궁 · 일간 — 9장 해설 재료). 측정이면 null. */
  readonly look: HowMaterial | null;
  /** R-2.1(9장 「테스트로 본 나 × 올해」): 먼저 고른 까닭(친구 차이 10점 이상 · 입력 MBTI와 엇갈림). 올해 운 차례로 고른 성향이면 없음. */
  readonly first?: string;
};
export type HowPlan = {
  readonly version: typeof HOW_VERSION;
  readonly profile: HowProfile;
  readonly pairs: Readonly<Partial<Record<AreaId, HowPair>>>;
  /** 결합 쌍이 없는 영역(근거 하나 — 「어떻게」 값 · 재료가 없음)과 까닭. */
  readonly single: readonly { readonly area: AreaId; readonly why: string; readonly because: string }[];
  readonly line: HowLinePair | null;
  /** 9장 성향(갈래마다). */
  readonly traits: readonly HowTrait[];
  /** 「내 성향으로」: 쓰는 법 재료가 있는 9장 첫 성향(측정 20면 먼저 — 새 성향 셋은 MBTI가 있을 때만) × 올해 운(쓰는 법 재료는 브리프가 M6 · annual-mbti에서). 성향이 없으면 null. */
  readonly self: { readonly trait: HowTrait; readonly group: string; readonly because: string } | null;
  /** 3장 시간 없음 「네 별 × 내 결」(사화마다 — 같은 쪽으로 센 차원이 없으면 그 사화 없음). 시간 있음이면 빈 목록. */
  readonly mine: readonly HowMine[];
  /** 정답지 차원 쏠림(결합 쌍 · 13장 · 3장이 쓴 차원 수 — 조합 감사). */
  readonly dimUse: Readonly<Partial<Record<PersonaId, number>>>;
};

/** 십성 → 묶음(PEER · OUTPUT · WEALTH · OFFICER · RESOURCE). */
export const groupOfGod = (tg: TenGod): string => Object.entries(GROUP_GODS).find(([, gs]) => gs.includes(tg))![0];
/** timeline.ts GROUP_FACETS와 같은 표(십성 묶음 → 측정 면 — annualView가 시험으로 대조). */
export const HOW_GROUP_FACETS: Readonly<Record<string, readonly FacetId[]>> = { PEER: ["lead", "drive", "guard"], OUTPUT: ["emo", "imag", "mood"], WEALTH: ["gain", "guard", "plan"], OFFICER: ["worry", "plan", "trust"], RESOURCE: ["inq", "sense"] };

export function whatOf(f: Fortune, id: AreaId): HowWhat {
  const a = f.areas.find(x => x.id === id)!, Y = f.yearUnit;
  const lucks = a.lucks.map(l => l.name), quietLuck = lucks.length ? null : LUCK_OF[TEN_GOD_LUCK[Y.stemGod]].name;
  const label = (k: string) => f.months.find(m => m.key === k)?.label ?? k;
  return { area: id, name: a.name, level: LEVEL_KO[a.level], lucks, bestLabel: a.bestLabel, bestMonths: a.bestMonths.map(label), quietLuck, word: lucks[0] ?? quietLuck! };
}
const whatBecause = (w: HowWhat) => (w.lucks.length ? `${w.lucks.slice(0, 2).join(" · ")} ${w.level}` : `${w.level === "조용" ? "조용한 영역" : `${w.level}(운 이름 없는 신호만)`} · 올해 바탕 ${w.quietLuck}`);
const axisOf = (h: HowValue, k: HowKnowledge): HowAxis => ({ ...h, side: sideOf(h), name: personaRow(h.dim, k).name, pole: poleOf(h.dim, sideOf(h), k) });
const SRC_RANK: Readonly<Record<HowSource, number>> = { self: 0, friend: 1, mbti: 2, star: 3, dayMaster: 4 };

/**
 * 계획 한 벌(화면 · 브리프 · 검사가 같은 입력으로 부른다).
 *  결합 쌍: 한 줄 영역 → 영역 차례(AREAS)대로, 그 영역 차원 가운데 「그 쪽」 값이 있는 것 — 책에서 덜 쓴 차원(쏠림 막기) → |값| 큰 것 → 근거 차례(나 → 친구 → MBTI → 명궁 → 일간 — INT-5.1) → 차원 차례 · 첫 값에 맞는 재료가 없으면 같은 차원 · 같은 쪽 뒤 근거 값(alts).
 *   그 차원 · 쪽을 말하는(꼬리표 · 주인) 아직 안 쓴 재료가 있을 때만 쌍(장면 · 강점 — 그 영역 장면 domain 먼저, 공통 강점 다음). 없으면 다음 차원 · 끝내 없으면 근거 하나(single).
 *  13장: 한 줄 영역의 결합 쌍 축 먼저(그 축에 살리는 재료가 남지 않았으면 그 영역의 다음 축) · 살리고(강점 · 장면) · 조심(조심 · 그늘) — 10장과 다른 재료.
 */
export function howPlanOf(x: HowInput, k: HowKnowledge = howKnowledge()): HowPlan {
  const p = howProfileOf(x, k), mats = howMaterials(p, k).filter(m => fitsProfile(m, p)), looks = howLooks(p, k).filter(m => fitsProfile(m, p));
  const used = new Set<string>(), dimUse: Partial<Record<PersonaId, number>> = {};
  const countDim = (d: PersonaId) => { dimUse[d] = (dimUse[d] ?? 0) + 1; };
  /** groups = annual-mbti 묶음(올해 십성 묶음 — 그 묶음 줄만). 영역 쌍은 묶음 줄을 쓰지 않는다(영역 장면 · 공통 강점만). */
  /** 재료 = 주 꼬리표가 그 값의 차원 · 쪽 · 근거 출처와 같은 출처 · 60~69에는 장면 · 강점 아님(materialFits — INT-5.1). */
  const pick = (h: HowValue, kinds: readonly V2Kind[], doms: readonly string[], groups: readonly string[] = []): HowMaterial | null => {
    const c = mats.filter(m => !used.has(m.id) && kinds.includes(m.kind) && materialFits(m, h, p) && (m.src === "mbti-annual" ? groups.includes(m.domain) : doms.includes(m.domain) || m.domain === "common"));
    const rank = (m: HowMaterial) => (doms.includes(m.domain) ? doms.indexOf(m.domain) : m.src === "mbti-annual" ? 8 : 9) * 10 + kinds.indexOf(m.kind);
    return c.sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id))[0] ?? null;
  };
  const byRank = (a1: HowValue, b1: HowValue) => (dimUse[a1.dim] ?? 0) - (dimUse[b1.dim] ?? 0) || Math.abs(b1.v) - Math.abs(a1.v) || SRC_RANK[a1.source] - SRC_RANK[b1.source] || PERSONA_IDS.indexOf(a1.dim) - PERSONA_IDS.indexOf(b1.dim);
  /** 첫 값들(차례대로) → 그 뒤에 같은 차원 · 같은 쪽 뒤 근거 값(INT-5.1 — 첫 값에 맞는 재료가 없을 때만 쓰인다). */
  const candidates = (a: AreaId) => {
    const ds = areaDims(a, k).filter(d => leans(p.dims[d]));
    return [...ds.map(d => p.dims[d]!).sort(byRank), ...ds.flatMap(d => p.alts[d] ?? []).sort(byRank)];
  };
  const pairs: Partial<Record<AreaId, HowPair>> = {}, single: { area: AreaId; why: string; because: string }[] = [];
  const order: AreaId[] = [...(x.lineArea ? [x.lineArea] : []), ...AREAS.map(a => a.id).filter(id => id !== x.lineArea)];
  for (const a of order) {
    const what = whatOf(x.fortune, a), cs = candidates(a);
    if (!cs.length) { single.push({ area: a, why: "그 영역 차원에 「그 쪽」 값이 없음", because: whatBecause(what) }); continue; }
    let got: HowPair | null = null;
    for (const h of cs) {
      const m = pick(h, ["장면", "강점"], AREA_SCENE_DOMAINS[a]);
      if (!m) continue;
      used.add(m.id); countDim(h.dim);
      const ax = axisOf(h, k);
      got = { area: a, what, how: ax, material: m, because: `${whatBecause(what)} × ${ax.basis} — ${ax.name}` };
      break;
    }
    const weak = cs.some(h => h.band === "slight");
    if (got) pairs[a] = got; else single.push({ area: a, why: `그 영역 차원 값은 있으나 그 값 · 출처에 맞는 남은 재료가 없음${weak ? "(측정 60~69 — 강한 장면 재료를 붙이지 않음)" : ""}`, because: whatBecause(what) });
  }
  // 13장: 한 줄 영역 축 그대로(쌍이 없으면 13장 결합 쌍 없음).
  let line: HowLinePair | null = null;
  const lp = x.lineArea ? pairs[x.lineArea] : undefined;
  if (x.lineArea && lp) {
    const la = x.lineArea, Y0 = x.fortune.yearUnit, groups = [groupOfGod(Y0.stemGod), groupOfGod(Y0.branchGod)];
    const axes = [lp.how as HowValue, ...candidates(la).filter(h => !(h.dim === lp.how.dim && h.source === lp.how.source))];
    for (const h of axes) {
      const keep = pick(h, ["강점", "장면"], AREA_SCENE_DOMAINS[la]);
      if (!keep) continue;
      used.add(keep.id);
      const mind = pick(h, ["조심"], AREA_SCENE_DOMAINS[la], groups);
      if (mind) used.add(mind.id);
      if (h.dim !== lp.how.dim) countDim(h.dim);
      // 같은 차원의 뒤 근거 값이 쌍이 되었어도 근거 말은 그 값(출처) 그대로 — axisOf(h).
      const ax = axisOf(h, k);
      const stars = x.ziwei.hasChart ? x.ziwei.mutagens.filter(m => m.palace && PALACE_AREA[m.palace] === la).map(m => ({ mutagen: m.mutagen, star: m.star, mutagenKo: MUTAGEN_NAMES[m.mutagen].ko, starKo: STAR_NAMES[m.star].ko, palaceKo: PALACE_NAMES[m.palace!].ko })) : [];
      line = { area: la, what: lp.what, how: ax, keep, mind, stars, because: `${whatBecause(lp.what)} × ${ax.basis} — ${ax.name}` };
      break;
    }
  }
  // 9장 성향 — 기록 없음 갈래는 그 차원 · 쪽을 말하는 모습 재료 하나(그 성향 묶음의 annual-mbti 첫 줄 · 장면 · 강점).
  //  기존 재료가 없거나 10 · 13장이 먼저 썼으면 INT-5.3 모습 줄(looks.json — 같은 판정 materialFits · 묶음 common 또는 그 성향 묶음).
  const lookOf = (h: HowValue, group: string): HowMaterial | null =>
    looks.filter(m => !used.has(m.id) && (m.domain === "common" || m.domain === group) && materialFits(m, h, p)).sort((a, b) => a.id.localeCompare(b.id))[0] ?? null;
  const Y = x.fortune.yearUnit, traits = howTraitsOf(p, Y.stemGod, Y.branchGod, x.lens, k).map(t => {
    if (t.branch !== "none") return t;
    const d = FACET_DIM[t.facet].dim, h = d ? p.dims[d] : null;
    const look = h ? pick(h, ["장면", "강점"], ["common"], [t.group]) ?? lookOf(h, t.group) : null;
    if (look) { used.add(look.id); countDim(h!.dim); }
    return { ...t, look };
  });
  // 「내 성향으로」: 쓰는 법 재료가 있는 9장 첫 성향 — M6(측정 20면 × 쪽 × 십성 묶음, 200칸 모두 있음)이 있는 면 먼저.
  //  새 성향 셋(갈등 · 시선 · 기준)은 M6이 없어 입력 MBTI가 있을 때만(그 묶음 쓰는 법). 둘 다 없으면 칸 없음(지어내지 않음).
  const t0 = traits.find(t => t.facet in FACET_TEXT) ?? (p.mbti ? traits[0] : undefined) ?? null;
  const self = t0 ? { trait: t0, group: t0.group, because: `${t0.me !== null ? `${t0.name} ${t0.me}%(${t0.desc})` : `${t0.name} — ${t0.desc}(${t0.basis})`} × ${t0.from}` } : null;
  // 3장 시간 없음: 네 별 × 내 결(명궁 주성은 시간이 있어야 — 차례에서 뺀 값).
  const mine: HowMine[] = [];
  if (!x.ziwei.hasChart) {
    const q = howProfileOf(x, k, { noStar: true }), taken = new Set<PersonaId>();
    for (const m of x.ziwei.mutagens) {
      const sv = personaOf(k.stars.get(m.star)?.dimensionTags ?? {}, k);
      const cands = (Object.entries(sv) as [PersonaId, number][]).flatMap(([d, v]) => { const h = q.dims[d]; return leans(h) && Math.sign(v) === sideOf(h) ? [{ d, v, h }] : []; })
        .sort((a, b) => Number(taken.has(a.d)) - Number(taken.has(b.d)) || SRC_RANK[a.h.source] - SRC_RANK[b.h.source] || Math.abs(b.v) * Math.abs(b.h.v) - Math.abs(a.v) * Math.abs(a.h.v) || PERSONA_IDS.indexOf(a.d) - PERSONA_IDS.indexOf(b.d));
      const c = cands[0]; if (!c) continue;
      taken.add(c.d); countDim(c.d);
      const name = personaRow(c.d, k).name, side = (c.v > 0 ? 1 : -1) as Side, starKo = STAR_NAMES[m.star].ko;
      mine.push({ mutagen: m.mutagen, mutagenKo: MUTAGEN_NAMES[m.mutagen].ko, starKo, dim: c.d, name, side, star: c.v, how: c.h, because: `${starKo} ${name} × ${c.h.basis}` });
    }
  }
  return { version: HOW_VERSION, profile: p, pairs, single, line, traits, self, mine, dimUse };
}

/**
 * 9장 성향(갈래마다 — INTERP-01 §26): 올해 천간 십성 묶음에서 둘 + 지지 본기 십성 묶음에서 하나(이미 고른 면은 건너뜀 — annualView traitsOf와 같은 차례).
 *  후보 = 측정이 있으면 내 값(균형 밖 · 기운 쪽 % 큰 순 — 측정 면 표 차례) · 기록 없음이면 그 성향 차원 값(MBTI → 명궁 → 일간 — 대응 차원이 있는 성향만 · |값| 큰 순, 측정 뒤).
 *  측정 면은 묶음에 고를 면이 모자라도 다른 묶음에서 채우지 않는다(timeline traitsOf와 같음).
 *  기록 없음 면은 셋이 될 때까지 대응 차원이 있는 다른 성향(사교 · 거리 · 갈등 · 기준처럼 어느 묶음에도 없는 면)에서 채우고 올해 천간 테마와 맞댄다 —
 *  기록 없음 갈래도 같은 품질(INT-5 4 — 빈칸 없음): 대응 차원이 있는 면이 하나도 없으면 그대로 비운다(지어내지 않음).
 * R-2.1(INTERP-01 §33 b · §34 — 9장 「테스트로 본 나 × 올해」): 기록(내 값)이 있으면 23성향 가운데 ① 나와 친구 값 차이 10점 이상(친구 값은 annual-lens-2 그대로 — 친구 답 6개 이상)
 *  ② 입력 MBTI와 측정이 엇갈리는 성향(정답지 차원 against)을 먼저 고른다(차이 큰 순 → 엇갈림 → 성향 차례). 그다음 올해 운 차례(위). 칸 수는 위 차례로 정한 수 그대로.
 *  기록이 없으면 지금 그대로. 먼저 고른 성향의 「올해」 테마는 그 성향이 든 십성 묶음(천간 → 지지 본기), 어느 묶음에도 없으면 천간.
 */
export function howTraitsOf(p: HowProfile, stemGod: TenGod, branchGod: TenGod, lens: AnnualLens, k: HowKnowledge = howKnowledge()): HowTrait[] {
  const picked: HowTrait[] = [];
  const fromOf = (tg: TenGod) => `올해 ${LUCK_OF[TEN_GOD_LUCK[tg]].name}(${TEN_GOD_KO[tg]})`;
  const itemOf = (f: LensFacet, g: string, from: string): { t: HowTrait; rank: number; score: number } | null => {
    const fx = p.facets[f], lt = lens.traits[f];
    if (lt.me !== null) {
      if (leanBand(lt.me) === "balance") return null;
      const side: Side = lt.me >= 50 ? 1 : -1, me = leanPct(lt.me), friend = lt.friend === null ? null : side > 0 ? lt.friend : 100 - lt.friend;
      const pts = friend === null ? null : Math.abs(friend - me), friendSay = pts === null ? null : pts < HOW_GAP_SAY ? "similar" as const : friend! > me ? "more" as const : "less" as const;
      return { t: { facet: f, name: lensText(f).name, desc: sideWords(f, side), side, branch: lt.branch, me, friend, basis: null, source: fx.from ?? "self", from, group: g, gap: lensGap(lt), band: bandOf(me), friendSay, friendPoints: pts, look: null }, rank: 0, score: me };
    }
    const d = FACET_DIM[f].dim, h = d ? p.dims[d] : null;
    if (!d || !leans(h) || h.source === "friend" || h.source === "self") return null;
    const side = sideOf(h);
    return { t: { facet: f, name: lensText(f).name, desc: sideWords(f, side), side, branch: "none", me: null, friend: null, basis: h.basis, source: h.source, from, group: g, gap: null, band: null, friendSay: null, friendPoints: null, look: null }, rank: 1, score: Math.abs(h.v) * 100 };
  };
  const take = (tg: TenGod, n: number) => {
    const g = groupOfGod(tg), from = fromOf(tg);
    const cs = HOW_GROUP_FACETS[g].filter(f => !picked.some(x => x.facet === f)).map((f, i) => ({ c: itemOf(f, g, from), i })).filter((x): x is { c: NonNullable<ReturnType<typeof itemOf>>; i: number } => !!x.c)
      .sort((a, b) => a.c.rank - b.c.rank || b.c.score - a.c.score || a.i - b.i).slice(0, n);
    for (const { c } of cs) picked.push(c.t);
  };
  take(stemGod, 2); take(branchGod, 1);
  if (picked.length < 3) {
    const g = groupOfGod(stemGod), from = fromOf(stemGod);
    const rest = LENS_FACETS.filter(f => !picked.some(x => x.facet === f)).map((f, i) => ({ c: itemOf(f, g, from), i })).filter((x): x is { c: NonNullable<ReturnType<typeof itemOf>>; i: number } => !!x.c && x.c.t.branch === "none")
      .sort((a, b) => b.c.score - a.c.score || a.i - b.i);
    for (const { c } of rest.slice(0, 3 - picked.length)) picked.push(c.t);
  }
  void k;
  const n = picked.length;
  if (!n || !LENS_FACETS.some(f => lens.traits[f].me !== null)) return picked;
  const gs = groupOfGod(stemGod), gb = groupOfGod(branchGod), inGroup = (g: string, f: LensFacet) => (HOW_GROUP_FACETS[g] as readonly string[]).includes(f);
  const firsts = LENS_FACETS.flatMap((f, i) => {
    if (lens.traits[f].me === null) return [];
    const g = inGroup(gs, f) ? gs : inGroup(gb, f) ? gb : gs, c = itemOf(f, g, fromOf(g === gs ? stemGod : branchGod));
    if (!c) return [];
    const d = FACET_DIM[f].dim, against = d ? p.dims[d]?.against ?? null : null, pts = c.t.friendPoints ?? 0, gap = pts >= HOW_GAP_SAY;
    if (!gap && !against) return [];
    const first = [gap ? `친구와 ${pts}점 차이(친구 눈에 ${c.t.friendSay === "more" ? "더" : "덜"} 그 쪽)` : "", against ? `입력 MBTI ${against.type}와 엇갈림` : ""].filter(Boolean).join(" · ");
    return [{ t: { ...c.t, first }, pts: gap ? pts : 0, against: !!against, i }];
  }).sort((a, b) => b.pts - a.pts || Number(b.against) - Number(a.against) || a.i - b.i);
  return [...firsts.map(x => x.t), ...picked.filter(t => !firsts.some(x => x.t.facet === t.facet))].slice(0, n);
}

// ---------- persona_mismatch 주인(writer/safety/persona.ts — 고치지 않고 쓴다) ----------
/** 책 주인의 옛 31축 값(정답지 값을 from으로 되돌림 + 측정 면은 crosswalk 축 그대로) — persona.ts 「당신」 주인 tags. */
export function ownerTagsOf(p: HowProfile, lens: AnnualLens, k: HowKnowledge = howKnowledge()): Record<string, number> {
  const out: Record<string, number> = {};
  const put = (o: string, v: number) => { if (out[o] === undefined || Math.abs(v) > Math.abs(out[o])) out[o] = v; };
  for (const id of PERSONA_IDS) { const h = p.dims[id]; if (!leans(h)) continue; for (const [o, w] of personaRow(id, k).from) put(o, h.v * w); }
  for (const a of MEASURE_AXES) {
    if (!a.dim || !a.facet) continue;
    const t = lens.traits[a.facet as LensFacet], raw = t.me ?? t.friend;
    if (raw === null || leanBand(raw) === "balance") continue;
    put(a.dim, ((raw - 50) / 50) * (a.dimSign ?? 1));
  }
  return out;
}
export const facetName = (f: FacetId | LensFacet): string => (f in FACET_TEXT ? FACET_TEXT[f as FacetId].name : lensText(f as LensFacet).name);
