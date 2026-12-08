/**
 * 신년운 「운 계산」 층(R-1.3 → MAT-2a, PAID-REDESIGN-02 §3.2 · §9 · MATERIALS-02 §3-1). 원국 + 세운 + 월운(엔진 값) → 들어오는 운 · 영역 세기 · 달 × 영역 히트맵 · 가장 좋은 달 · 쉬어 갈 달.
 * 결정론 · 순수 함수 · 호출 0. 엔진 계산은 바꾸지 않고 그대로 부른다(MAT-2a 기초 공사 원칙 — 새 값은 이 v2 층에서만 계산):
 *  - 십성: saju/tenGods getTenGod(일간, 천간) · 지지는 본기(saju/constants HIDDEN_STEMS의 MAIN)
 *  - 원국과의 관계: saju/detections/relations detectRelations — analyzeIncoming과 같은 식(유입 기둥이 구성원인 관계만)
 *  - 신살: saju/shinsalConstants shinsalRulesFor(SAJU_CALENDAR_VERSION)의 표를 유입 지지에 그대로 댄다(도화 · 역마 · 화개 = 연지 기준, 천을귀인 · 홍염 · 문창 = 일간 기준 — 엔진 표 그대로)
 *  - 12운성: saju/detections/twelveStages getTwelveStage(일간, 유입 지지) — 엔진 학파 그대로(화토동법)
 *  - 세운 · 월운: saju/detections/timeline getAnnualPillar · getMonthlyPillars(입춘 · 절입 시각), 절기 이름 report-knowledge/annualMonthJie
 * 규칙표(LUCKS · POINTS · TEN_GOD_AREAS · SEAT_AREAS · SHINSAL_* · STAGE_* · AREA_CUTS · GOOD · REST_* · MAX_PICKS)는 이 파일 한 곳에만 두고, 책의 「만든 방법」 · 「이 책 읽는 법」이 rulesTable()로 같은 표를 보인다.
 * MAT-2a.1(MATERIALS-03 §3~§5): 영역 세기는 영역마다 기준선(AREA_CUTS) · 첫 기준선 아래 「조용」, 좋은 달 · 쉬어 갈 달은 「좋은 − 쉬어 갈」 차이로 · 비기면 모두(최대 3).
 * MAT-3(SELECT-01 §1): 돈에 식상생재(학파 표 ⑫)를 더한다 — 기간 천간 · 지지 본기 십성이 식신 · 상관이고 원국 천간 · 지지 본기에 재성이 있으면 신호마다 돈 +1(운 이름 · 운 세기 · 좋은 달 셈은 그대로).
 * 쓰지 않는 것: 신강 · 신약 · 용신 · 성별. 합 = 좋음 · 충 = 나쁨으로 매기지 않는다 — 세기는 「그 운을 가리키는 신호의 점수」일 뿐 좋고 나쁨이 아니다.
 * 사랑·인연은 일지 합 · 충 · 형, 일간 천간합, 도화 · 홍염만 센다. 재성 · 관성은 돈 · 일에만 센다(MAT-2a — R-1.3 검토 결정).
 */
import { getTenGod } from "../../saju/tenGods";
import { HIDDEN_STEMS } from "../../saju/constants";
import { detectRelations } from "../../saju/detections/relations";
import { getTwelveStage } from "../../saju/detections/twelveStages";
import { getAnnualPillar, getMonthlyPillars } from "../../saju/detections/timeline";
import { getAnnualJieBoundaries } from "../../report-knowledge/annualMonthJie";
import { shinsalRulesFor } from "../../saju/shinsalConstants";
import { SAJU_CALENDAR_VERSION } from "../../saju/calendarVersion";
import type { AnyPosition, ChartPosition, PositionedPillar, RelationHit, RelationKind, TemporalPosition, TwelveStage } from "../../saju/detections/types";
import type { EarthlyBranch, HeavenlyStem, Pillar, TenGod } from "../../saju/types";
import type { ShinsalCode } from "../../saju/shinsalTypes";

// ---------- 규칙표 1: 운 이름(02 §3.2 표 그대로, 그 차례. 화개 · 문창은 MAT-2a 덕짱 답으로 있는 운에 붙임) ----------
export type LuckId = "talent" | "challenge" | "steadyMoney" | "chanceMoney" | "rank" | "pressure" | "study" | "intuition" | "peer" | "rival" | "change" | "bond" | "charm" | "move" | "helper";
export const LUCKS: readonly { readonly id: LuckId; readonly basis: string; readonly name: string; readonly mean: string }[] = [
  { id: "talent", basis: "식신", name: "재능·표현운", mean: "만들고 보여 줄수록 반응이 오는 운" },
  { id: "challenge", basis: "상관", name: "도전·말솜씨운", mean: "틀을 깨고 새 판을 짜는 운, 말이 앞서기 쉬움" },
  { id: "steadyMoney", basis: "정재", name: "안정 재물운", mean: "꾸준히 모이는 돈" },
  { id: "chanceMoney", basis: "편재", name: "기회 재물운", mean: "움직이면서 생기는 돈 · 부수입 · 새 일" },
  { id: "rank", basis: "정관", name: "자리·명예운", mean: "인정 · 자리 · 합격과 가까운 운" },
  { id: "pressure", basis: "편관", name: "큰일·압박운", mean: "책임과 압박이 커지지만, 버티면 자라는 운" },
  { id: "study", basis: "정인 · 문창", name: "공부·도움운", mean: "배움 · 자격 · 문서 · 윗사람의 도움" },
  { id: "intuition", basis: "편인 · 화개", name: "직감·전환운", mean: "새 분야 · 혼자 깊이 파기" },
  { id: "peer", basis: "비견", name: "독립·동료운", mean: "내 힘으로 서는 운, 동료와 나란히" },
  { id: "rival", basis: "겁재", name: "경쟁·지출운", mean: "사람이 몰리고 돈이 나가기 쉬움" },
  { id: "change", basis: "충", name: "변화·이동운", mean: "자리를 옮기거나 묵은 것을 비우는 일" },
  { id: "bond", basis: "합", name: "인연·계약운", mean: "사람 · 약속 · 계약이 묶이는 일" },
  { id: "charm", basis: "도화 · 홍염", name: "인기·매력운", mean: "사람 눈에 띄는 운" },
  { id: "move", basis: "역마", name: "이동운", mean: "이동 · 여행 · 바깥 활동" },
  { id: "helper", basis: "천을귀인", name: "귀인운", mean: "도와주는 사람이 나타나기 쉬운 운" },
];
export const LUCK_OF: Readonly<Record<LuckId, (typeof LUCKS)[number]>> = Object.fromEntries(LUCKS.map(l => [l.id, l])) as Record<LuckId, (typeof LUCKS)[number]>;
export const TEN_GOD_LUCK: Readonly<Record<TenGod, LuckId>> = { 食神: "talent", 傷官: "challenge", 正財: "steadyMoney", 偏財: "chanceMoney", 正官: "rank", 偏官: "pressure", 正印: "study", 偏印: "intuition", 比肩: "peer", 劫財: "rival" };
export const TEN_GOD_KO: Readonly<Record<TenGod, string>> = { 比肩: "비견", 劫財: "겁재", 食神: "식신", 傷官: "상관", 偏財: "편재", 正財: "정재", 偏官: "편관", 正官: "정관", 偏印: "편인", 正印: "정인" };

// ---------- 규칙표 2: 신호와 무게(MAT-2a) ----------
/** 신호 종류: 천간 십성 · 지지 본기 십성 · 원국과의 합 · 충 · 형 · 신살 · 12운성. 파 · 해 · 원진 · 천간충은 세지 않는다(학파 표 — 엔진 값은 engine.relations에 싣는다). */
export type SignalKind = "stem" | "branch" | "hap" | "chung" | "hyeong" | "shinsal" | "stage" | "saeng";
/** 무게: 기간 천간 · 지지 본기 십성 2점, 합 · 충 · 형 · 신살 · 12운성 1점, 식상생재(돈만) 1점. */
export const POINTS: Readonly<Record<SignalKind, number>> = { stem: 2, branch: 2, hap: 1, chung: 1, hyeong: 1, shinsal: 1, stage: 1, saeng: 1 };
const KIND_ORDER: Readonly<Record<SignalKind, number>> = { stem: 0, branch: 1, hap: 2, chung: 3, hyeong: 4, shinsal: 5, stage: 6, saeng: 7 };
/** 관계 → 신호 종류(엔진 관계 이름). 합 = 천간합 · 육합 · 삼합(반합 포함 — 엔진 학파 기본값) · 방합. 형 = 삼형(두 글자 partial 포함) · 상형 · 자형. */
export const RELATION_SIGNAL: Partial<Record<RelationKind, "hap" | "chung" | "hyeong">> = { STEM_HAP: "hap", YUKHAP: "hap", SAMHAP: "hap", BANGHAP: "hap", CHUNG: "chung", HYEONG: "hyeong" };
/** 관계 신호 → 운. 형은 02 §3.2 운 이름표에 없어 운 이름을 주지 않는다 — 영역과 쉬어 갈 신호로만 센다(학파 표 ①). */
export const RELATION_LUCK: Readonly<Record<"hap" | "chung" | "hyeong", LuckId | null>> = { hap: "bond", chung: "change", hyeong: null };
/** 기간 신살 6종(MATERIALS-02 §1 P3) → 운. 표는 엔진 것을 그대로 쓴다. */
export const PERIOD_SHINSAL: readonly ShinsalCode[] = ["DOHWASAL", "YEOKMASAL", "HWAGAE", "CHEON_EUL_GWIIN", "MUN_CHANG_GWIIN", "HONGYEOMSAL"];
export const SHINSAL_LUCK: Readonly<Partial<Record<ShinsalCode, LuckId>>> = { DOHWASAL: "charm", HONGYEOMSAL: "charm", YEOKMASAL: "move", CHEON_EUL_GWIIN: "helper", HWAGAE: "intuition", MUN_CHANG_GWIIN: "study" };
export const SHINSAL_KO: Readonly<Partial<Record<ShinsalCode, string>>> = { DOHWASAL: "도화", HONGYEOMSAL: "홍염", YEOKMASAL: "역마", CHEON_EUL_GWIIN: "천을귀인", HWAGAE: "화개", MUN_CHANG_GWIIN: "문창" };
/**
 * 학파 표 ⑫ 식상생재(MAT-3 · SELECT-01 §1): 기간 천간 · 지지 본기 십성이 식신 · 상관이고, 원국 천간(일간 빼고) · 지지 본기에 재성(정재 · 편재)이 하나라도 있으면 신호마다 돈 +1.
 * 시주를 모르면 있는 기둥만 본다. 운 이름이 없는 신호라 운 세기 · 좋은 달 · 쉬어 갈 달 셈에는 들어가지 않는다 — 영역 점수(돈)만 바뀐다.
 */
export const SAENG: { readonly gods: readonly TenGod[]; readonly wealth: readonly TenGod[]; readonly area: AreaId; readonly pts: number } = { gods: ["食神", "傷官"], wealth: ["正財", "偏財"], area: "money", pts: 1 };
/** 12운성(세운 · 월운 지지, 일간 기준): 장생 · 관대 · 건록 · 제왕 = 컨디션 +1, 병 · 사 · 묘 · 절 = 쉬어 갈 신호 +1, 나머지는 세지 않는다. */
export const STAGE_CONDITION: readonly TwelveStage[] = ["長生", "冠帶", "建祿", "帝旺"];
export const STAGE_REST: readonly TwelveStage[] = ["病", "死", "墓", "絶"];
export const STAGE_KO: Readonly<Record<TwelveStage, string>> = { 長生: "장생", 沐浴: "목욕", 冠帶: "관대", 建祿: "건록", 帝旺: "제왕", 衰: "쇠", 病: "병", 死: "사", 墓: "묘", 絶: "절", 胎: "태", 養: "양" };

/**
 * 운 세기 3단계(MAT-2a — 그대로): 1점 = 은은 · 2~3점 = 보통 · 4점 이상 = 뚜렷. 운 15개 · TOP 3만 이 표를 쓴다. 점수 숫자는 보이지 않는다. 「약」이라는 말은 쓰지 않는다.
 * 영역 세기(MAT-2a.1 · MATERIALS-03 §3 · §4)는 영역마다 기준선(AREA_CUTS)을 따로 둔다 — areaLevelOf. 첫 기준선 아래 = 0 「조용」(○○○). 「없음」은 쓰지 않는다.
 */
export type Level = 0 | 1 | 2 | 3;
export const levelOf = (pts: number): Level => (pts <= 0 ? 0 : pts === 1 ? 1 : pts <= 3 ? 2 : 3);
export const LEVEL_KO: Readonly<Record<Level, string>> = { 0: "조용", 1: "은은", 2: "보통", 3: "뚜렷" };
export const dotsOf = (l: Level): string => "●".repeat(l) + "○".repeat(3 - l);

// ---------- 규칙표 3: 영역 6개 ----------
export type AreaId = "work" | "money" | "love" | "people" | "condition" | "change";
/** best = 영역의 「좋은 달」 이름. 변화는 좋고 나쁨이 아니라 움직임의 크기라 「움직임이 큰 달」. */
export const AREAS: readonly { readonly id: AreaId; readonly name: string; readonly best: string }[] = [
  { id: "work", name: "일·학업", best: "좋은 달" },
  { id: "money", name: "돈", best: "좋은 달" },
  { id: "love", name: "사랑·인연", best: "좋은 달" },
  { id: "people", name: "사람·관계", best: "좋은 달" },
  { id: "condition", name: "컨디션", best: "좋은 달" },
  { id: "change", name: "변화", best: "움직임이 큰 달" },
];
const AREA_ORDER: readonly AreaId[] = AREAS.map(a => a.id);
/**
 * 규칙표 3-2 · 영역 세기 기준선(MAT-2a.1 · MATERIALS-03 §3): 은은 · 보통 · 뚜렷이 시작하는 점수. 첫 기준선 아래 = 「조용」.
 * 영역마다 신호가 모이는 길의 수가 달라(일·학업은 십성 6 · 월주 · 신살 4종) 같은 영역 안에서 견줘 정한다. 해 · 달 · 히트맵이 모두 이 표를 쓴다.
 * 값은 tools/paid/v2-area-calibrate.ts(합성 200명 × 2026~2030 × 13달)로 맞춰 고정했다 — 해마다 다시 맞추지 않는다. 돈은 MAT-3에서 식상생재(⑫)를 더한 뒤 그 영역만 다시 맞췄다(1 · 2 · 4 → 1 · 2 · 3).
 */
export const AREA_CUTS: Readonly<Record<AreaId, readonly [number, number, number]>> = { work: [1, 5, 6], money: [1, 2, 3], love: [1, 2, 3], people: [1, 3, 4], condition: [1, 2, 4], change: [1, 2, 4] };
export const areaLevelOf = (id: AreaId, pts: number): Level => { const [a, b, c] = AREA_CUTS[id]; return pts >= c ? 3 : pts >= b ? 2 : pts >= a ? 1 : 0; };
/** 십성 → 영역(신호 하나가 그 영역마다 2점). 돈은 들어오는 돈(재성)만 — 겁재는 「나가는 돈」이라 사람·관계(학파 표 ⑧). 재성 · 관성은 사랑·인연에 세지 않는다. */
export const TEN_GOD_AREAS: Readonly<Record<TenGod, readonly AreaId[]>> = {
  食神: ["work", "condition"], 傷官: ["work"], 正財: ["money"], 偏財: ["money"], 正官: ["work"], 偏官: ["work"],
  正印: ["work", "condition"], 偏印: ["work", "change"], 比肩: ["people"], 劫財: ["people"],
};
/** 관계가 닿는 원국 자리 → 영역(MATERIALS-02 §1.2 · R-1.3 검토 결정): 연주 = 사람·관계, 월주 = 일·학업, 일지 = 사랑·인연 + 변화, 시주 = 변화, 일간 천간합 = 사랑·인연. */
export const SEAT_AREAS: Readonly<Record<"stem" | "branch", Readonly<Record<ChartPosition, readonly AreaId[]>>>> = {
  branch: { year: ["people"], month: ["work"], day: ["love", "change"], hour: ["change"] },
  stem: { year: ["people"], month: ["work"], day: ["love"], hour: ["change"] },
};
/** 기간 신살 → 닿는 영역 2(MAT-2a 덕짱 답). 사랑·인연은 도화 · 홍염만. */
export const SHINSAL_AREAS: Readonly<Partial<Record<ShinsalCode, readonly [AreaId, AreaId]>>> = {
  DOHWASAL: ["love", "people"], HONGYEOMSAL: ["love", "people"], YEOKMASAL: ["change", "work"],
  HWAGAE: ["work", "condition"], CHEON_EUL_GWIIN: ["people", "work"], MUN_CHANG_GWIIN: ["work", "people"],
};

// ---------- 규칙표 4: 좋은 달 · 쉬어 갈 달(MAT-2a.1 · MATERIALS-03 §5) ----------
/** 좋은 신호 = 재능·표현 · 재물(안정 · 기회) · 자리·명예 · 공부·도움 · 귀인. 좋은 달 = 「좋은 점수 − 쉬어 갈 점수」가 가장 크고 0보다 큰 달. */
export const GOOD: readonly LuckId[] = ["talent", "steadyMoney", "chanceMoney", "rank", "study", "helper"];
/** 쉬어 갈 신호 = 충 · 형 · 경쟁·지출 · 압박 · 12운성 병 · 사 · 묘 · 절. 쉬어 갈 달 = 「쉬어 갈 점수 − 좋은 점수」가 가장 크고 0보다 큰 달. */
export const REST_KINDS: readonly SignalKind[] = ["chung", "hyeong"];
export const REST_LUCKS: readonly LuckId[] = ["rival", "pressure"];
/** 비기면 모두 보여 준다 — 최대 3달. 넘으면 좋은 달은 좋은 점수 · 쉬어 갈 달은 쉬어 갈 점수 · 영역의 좋은 달은 「좋은 − 쉬어 갈」이 큰 순. 이른 달이 이기는 규칙은 없다. */
export const MAX_PICKS = 3;

// ---------- 계산 ----------
export type NatalPillars = { readonly year: Pillar; readonly month: Pillar; readonly day: Pillar; readonly hour: Pillar | null };
export type FortuneUnitInput = { readonly pillar: Pillar; readonly startKst: string; readonly endKst: string; readonly term: string };
export type FortuneInput = { readonly natal: NatalPillars; readonly year: number; readonly annual: FortuneUnitInput; readonly months: readonly FortuneUnitInput[] };

/** 신호의 재료 열쇠(MAT-3 브리프가 재료 DB를 고를 때): 십성 · 식상생재 = P1 십성, 합 · 충 · 형 = P2 관계 종류 + 닿는 자리, 신살 = P3, 12운성 = P4. */
export type SignalRef = { readonly row: "P1" | "P2" | "P3" | "P4"; readonly key: string; readonly seats: readonly ChartPosition[] };
/** pts = 무게, at = 이 신호가 닿는 원국 자리(관계 신호만 — 3장 「원국 × 2027」 그림이 쓴다), areas = 영역별 점수(관계는 닿는 자리마다 더한다), ref = 재료 열쇠. */
export type Signal = {
  readonly kind: SignalKind; readonly luck: LuckId | null; readonly pts: number; readonly text: string;
  readonly rest: boolean; readonly good: boolean; readonly at: readonly ChartPosition[]; readonly areas: Readonly<Partial<Record<AreaId, number>>>;
  readonly ref: SignalRef;
};
/** n = 점수(무게 합). */
export type UnitLuck = { readonly id: LuckId; readonly name: string; readonly n: number; readonly level: Level; readonly lines: readonly string[] };
/** 엔진 값 보강(MAT-2a 2) — 점수에 쓰든 안 쓰든 그 단위에 걸린 엔진 값 전부: 12운성 · 기간 신살 6종 · 원국에 닿는 관계(파 · 해 · 원진 · 천간충 포함)와 닿는 자리. */
export type UnitEngine = {
  readonly twelveStage: TwelveStage;
  readonly shinsal: readonly { readonly code: ShinsalCode; readonly ko: string; readonly basis: string }[];
  readonly relations: readonly { readonly kind: RelationKind; readonly key: string; readonly name: string; readonly at: readonly ChartPosition[]; readonly chars: string }[];
};
export type FortuneUnit = {
  readonly key: string; readonly label: string; readonly calYear: number; readonly calMonth: number;
  readonly pillar: Pillar; readonly ganji: string; readonly ganjiKo: string; readonly startKst: string; readonly endKst: string; readonly term: string;
  readonly stemGod: TenGod; readonly branchGod: TenGod;
  readonly signals: readonly Signal[]; readonly lucks: readonly UnitLuck[];
  readonly areas: Readonly<Record<AreaId, number>>; readonly good: number; readonly rest: number;
  readonly engine: UnitEngine;
};
/** bestMonths = 영역의 좋은 달(변화는 움직임이 큰 달) 키 — 비기면 모두(최대 3, 달 차례). */
export type AreaResult = { readonly id: AreaId; readonly name: string; readonly n: number; readonly level: Level; readonly lucks: readonly UnitLuck[]; readonly bestMonths: readonly string[]; readonly bestLabel: string };
/** best · rest = 가장 좋은 달 · 쉬어 갈 달 키 목록(비기면 모두, 최대 3, 달 차례). 없으면 빈 목록. */
export type Fortune = {
  readonly year: number; readonly yearUnit: FortuneUnit; readonly lucks: readonly UnitLuck[]; readonly areas: readonly AreaResult[];
  readonly months: readonly FortuneUnit[]; readonly best: readonly string[]; readonly rest: readonly string[];
};

const STEMS = "甲乙丙丁戊己庚辛壬癸", BRANCHES = "子丑寅卯辰巳午未申酉戌亥";
const STEM_KO = "갑을병정무기경신임계", BRANCH_KO = "자축인묘진사오미신유술해";
export const charKo = (c: string): string => (STEMS.includes(c) ? STEM_KO[STEMS.indexOf(c)] : BRANCHES.includes(c) ? BRANCH_KO[BRANCHES.indexOf(c)] : c);
export const ganjiKo = (p: Pillar): string => `${charKo(p.stem)}${charKo(p.branch)}`;
const hk = (c: string) => `${charKo(c)}(${c})`;
const POS_STEM: Readonly<Record<ChartPosition, string>> = { year: "연간", month: "월간", day: "일간", hour: "시간" };
const POS_BRANCH: Readonly<Record<ChartPosition, string>> = { year: "연지", month: "월지", day: "일지", hour: "시지" };
const POS_ORDER: readonly ChartPosition[] = ["year", "month", "day", "hour"];
const COUNT_KO = ["", "한", "두", "세", "네"];
const REL_KO: Readonly<Record<RelationKind, string>> = { STEM_HAP: "천간합", STEM_CHUNG: "천간충", YUKHAP: "육합", SAMHAP: "삼합", BANGHAP: "방합", CHUNG: "충", HYEONG: "형", PA: "파", HAE: "해", WONJIN: "원진" };
const mainStem = (b: EarthlyBranch) => HIDDEN_STEMS[b].find(h => h.kind === "MAIN")!.stem as HeavenlyStem;
const natalEntries = (n: NatalPillars): PositionedPillar[] => [
  { position: "year", pillar: n.year }, { position: "month", pillar: n.month }, { position: "day", pillar: n.day }, ...(n.hour ? [{ position: "hour" as const, pillar: n.hour }] : []),
];
const isChart = (p: AnyPosition): p is ChartPosition => (POS_ORDER as readonly string[]).includes(p);

/** 관계 이름: 「충」 · 「삼합 반쪽(해묘미)」 · 「형(축술미)」 · 「방합(인묘진)」. */
function relName(r: RelationHit): string {
  const keyKo = [...r.key].map(charKo).join("");
  return r.kind === "SAMHAP" && r.completeness === "half" ? `삼합 반쪽(${keyKo})` : r.kind === "HYEONG" ? `형(${keyKo})` : r.kind === "SAMHAP" || r.kind === "BANGHAP" ? `${REL_KO[r.kind]}(${keyKo})` : REL_KO[r.kind];
}
const othersOf = (r: RelationHit, pos: TemporalPosition) => r.members.filter(m => m.position !== pos && isChart(m.position)) as readonly { readonly position: ChartPosition; readonly char: string }[];

/** 유입 기둥이 구성원인 엔진 관계 전부(MAT-2a 엔진 값 — 파 · 해 · 원진 · 천간충 포함). */
function incomingRelations(n: NatalPillars, pos: TemporalPosition, p: Pillar): RelationHit[] {
  return detectRelations([...natalEntries(n), { position: pos, pillar: p }]).filter(r => r.members.some(m => m.position === pos));
}

/**
 * 관계 신호(겹침 규칙, MAT-2a): 원국의 같은 글자에 같은 관계가 여러 자리로 닿으면 신호 하나 — 운 세기는 한 번만 센다.
 * 영역은 닿는 자리마다 더하고, 근거 줄에는 「두 자리」로 적는다. 예 「미(未) ↔ 연지 · 월지 묘(卯) 두 자리 · 삼합 반쪽(해묘미)」.
 */
function relationSignals(rels: readonly RelationHit[], pos: TemporalPosition): Signal[] {
  const groups = new Map<string, RelationHit[]>();
  for (const r of rels) {
    if (!RELATION_SIGNAL[r.kind]) continue;
    const k = `${r.kind}|${relName(r)}|${othersOf(r, pos).map(m => m.char).sort().join("")}`;
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  return [...groups.values()].map(hs => {
    const r0 = hs[0], kind = RELATION_SIGNAL[r0.kind]!, isStem = r0.kind === "STEM_HAP";
    const inc = r0.members.find(m => m.position === pos)!;
    const at = POS_ORDER.filter(p => hs.some(h => othersOf(h, pos).some(m => m.position === p)));
    // 글자마다 닿는 자리를 모은다: 「연지 · 월지 묘(卯) 두 자리 · 시지 진(辰)」.
    const seats = new Map<string, ChartPosition[]>();
    for (const p of at) for (const m of hs.flatMap(h => othersOf(h, pos)).filter(m => m.position === p)) if (!seats.get(m.char)?.includes(p)) seats.set(m.char, [...(seats.get(m.char) ?? []), p]);
    const where = [...seats.entries()].map(([c, ps]) => `${ps.map(p => (isStem ? POS_STEM : POS_BRANCH)[p]).join(" · ")} ${hk(c)}${ps.length > 1 ? ` ${COUNT_KO[ps.length] ?? ps.length} 자리` : ""}`).join(" · ");
    const areas: Partial<Record<AreaId, number>> = {};
    for (const p of at) for (const a of SEAT_AREAS[isStem ? "stem" : "branch"][p]) areas[a] = (areas[a] ?? 0) + POINTS[kind];
    const luck = RELATION_LUCK[kind];
    return { kind, luck, pts: POINTS[kind], text: `${hk(inc.char)} ↔ ${where} · ${relName(r0)}`, rest: REST_KINDS.includes(kind) || (!!luck && REST_LUCKS.includes(luck)), good: !!luck && GOOD.includes(luck), at, areas,
      ref: { row: "P2" as const, key: r0.kind, seats: at } };
  });
}

/** 유입 지지 하나에 엔진 신살 표(기간 신살 6종)를 댄다. 기준 글자(연지 · 일간)는 엔진 규칙 종류 그대로. */
function periodShinsal(n: NatalPillars, branch: EarthlyBranch): { readonly code: ShinsalCode; readonly ko: string; readonly basis: string }[] {
  const out: { code: ShinsalCode; ko: string; basis: string }[] = [];
  for (const rule of shinsalRulesFor(SAJU_CALENDAR_VERSION)) {
    if (!PERIOD_SHINSAL.includes(rule.code)) continue;
    const src = rule.source;
    if (src.kind === "YEAR_BRANCH_TO_BRANCH" && src.table[n.year.branch]?.includes(branch)) out.push({ code: rule.code, ko: SHINSAL_KO[rule.code]!, basis: `연지 ${hk(n.year.branch)} 기준` });
    else if (src.kind === "DAY_STEM_TO_BRANCH" && src.table[n.day.stem]?.includes(branch)) out.push({ code: rule.code, ko: SHINSAL_KO[rule.code]!, basis: `일간 ${hk(n.day.stem)} 기준` });
  }
  return out;
}

const tenGodSignal = (kind: "stem" | "branch", tg: TenGod, text: string): Signal => {
  const luck = TEN_GOD_LUCK[tg], pts = POINTS[kind];
  return { kind, luck, pts, text, rest: REST_LUCKS.includes(luck), good: GOOD.includes(luck), at: [], areas: Object.fromEntries(TEN_GOD_AREAS[tg].map(a => [a, pts])), ref: { row: "P1", key: tg, seats: [] } };
};

/** 원국의 재성 자리(학파 표 ⑫): 천간은 일간을 빼고 연간 · 월간 · 시간, 지지는 본기로 연지 · 월지 · 일지 · 시지. 시주를 모르면 있는 기둥만. 예 「연간 기(己) 편재」. */
export function natalWealth(n: NatalPillars): string[] {
  const dm = n.day.stem, out: string[] = [];
  for (const pos of POS_ORDER) {
    const p = n[pos]; if (!p) continue;
    if (pos !== "day") { const g = getTenGod(dm, p.stem); if (SAENG.wealth.includes(g)) out.push(`${POS_STEM[pos]} ${hk(p.stem)} ${TEN_GOD_KO[g]}`); }
  }
  for (const pos of POS_ORDER) {
    const p = n[pos]; if (!p) continue;
    const bm = mainStem(p.branch), g = getTenGod(dm, bm);
    if (SAENG.wealth.includes(g)) out.push(`${POS_BRANCH[pos]} ${hk(p.branch)} 본기 ${TEN_GOD_KO[g]}`);
  }
  return out;
}
/** 식상생재 신호(학파 표 ⑫): 기간 십성 신호 하나가 식신 · 상관이고 원국에 재성이 있으면 돈 +1. 운 이름 없음(운 세기 · 좋은 달 셈 밖). */
const saengSignal = (tg: TenGod, where: string, wealth: readonly string[]): Signal => ({
  kind: "saeng", luck: null, pts: SAENG.pts, text: `${where} ${TEN_GOD_KO[tg]} + 원국 재성(${wealth.join(" · ")}) · 식상생재`,
  rest: false, good: false, at: [], areas: { [SAENG.area]: SAENG.pts }, ref: { row: "P1", key: tg, seats: [] },
});

/** 단위 하나(세운 · 월운)의 엔진 값: 12운성 · 기간 신살 6종 · 원국에 닿는 관계 전부. */
export function engineOf(n: NatalPillars, pos: TemporalPosition, p: Pillar): UnitEngine {
  return {
    twelveStage: getTwelveStage(n.day.stem, p.branch),
    shinsal: periodShinsal(n, p.branch),
    relations: incomingRelations(n, pos, p).map(r => {
      const os = othersOf(r, pos);
      return { kind: r.kind, key: r.key, name: relName(r), at: POS_ORDER.filter(x => os.some(m => m.position === x)), chars: os.map(m => m.char).join("") };
    }),
  };
}

/** 기둥 하나(세운 · 월운)의 신호: 천간 십성 · 지지 본기 십성 · 원국과의 합 · 충 · 형(겹침 규칙) · 기간 신살 · 12운성(센 넷 · 쉴 넷만). */
export function signalsOf(n: NatalPillars, pos: TemporalPosition, p: Pillar): Signal[] {
  const dm = n.day.stem, sg = getTenGod(dm, p.stem), bm = mainStem(p.branch), bg = getTenGod(dm, bm);
  const out: Signal[] = [
    tenGodSignal("stem", sg, `천간 ${hk(p.stem)} · ${TEN_GOD_KO[sg]}`),
    tenGodSignal("branch", bg, `지지 ${hk(p.branch)} 본기 ${hk(bm)} · ${TEN_GOD_KO[bg]}`),
    ...relationSignals(incomingRelations(n, pos, p), pos),
  ];
  for (const s of periodShinsal(n, p.branch)) {
    const luck = SHINSAL_LUCK[s.code]!, pts = POINTS.shinsal;
    out.push({ kind: "shinsal", luck, pts, text: `${hk(p.branch)} · ${s.ko}(${s.basis})`, rest: false, good: GOOD.includes(luck), at: [], areas: Object.fromEntries(SHINSAL_AREAS[s.code]!.map(a => [a, pts])), ref: { row: "P3", key: s.code, seats: [] } });
  }
  const st = getTwelveStage(dm, p.branch);
  if (STAGE_CONDITION.includes(st) || STAGE_REST.includes(st)) {
    const cond = STAGE_CONDITION.includes(st);
    out.push({ kind: "stage", luck: null, pts: POINTS.stage, text: `지지 ${hk(p.branch)} · 12운성 ${STAGE_KO[st]}(일간 ${hk(dm)} 기준)`, rest: !cond, good: false, at: [], areas: cond ? { condition: POINTS.stage } : {}, ref: { row: "P4", key: st, seats: [] } });
  }
  const wealth = natalWealth(n);
  if (wealth.length) {
    if (SAENG.gods.includes(sg)) out.push(saengSignal(sg, `천간 ${hk(p.stem)}`, wealth));
    if (SAENG.gods.includes(bg)) out.push(saengSignal(bg, `지지 ${hk(p.branch)} 본기 ${hk(bm)}`, wealth));
  }
  return out;
}

/** 신호 → 운 목록(점수 큰 순 → 먼저 드러난 신호 종류 순(천간 · 지지 · 관계 · 신살) → 운 이름표 순). */
export function lucksOf(signals: readonly Signal[]): UnitLuck[] {
  const by = new Map<LuckId, Signal[]>();
  for (const s of signals) if (s.luck) by.set(s.luck, [...(by.get(s.luck) ?? []), s]);
  const order = (id: LuckId) => LUCKS.findIndex(l => l.id === id);
  const first = (ss: readonly Signal[]) => Math.min(...ss.map(s => KIND_ORDER[s.kind]));
  const pts = (ss: readonly Signal[]) => ss.reduce((a, s) => a + s.pts, 0);
  return [...by.entries()].sort(([ia, a], [ib, b]) => pts(b) - pts(a) || first(a) - first(b) || order(ia) - order(ib))
    .map(([id, ss]) => ({ id, name: LUCK_OF[id].name, n: pts(ss), level: levelOf(pts(ss)), lines: ss.map(s => s.text) }));
}

const areasOf = (signals: readonly Signal[]): Record<AreaId, number> =>
  Object.fromEntries(AREA_ORDER.map(a => [a, signals.reduce((t, s) => t + (s.areas[a] ?? 0), 0)])) as Record<AreaId, number>;

function unitOf(n: NatalPillars, pos: TemporalPosition, u: FortuneUnitInput, key: string, label: string): FortuneUnit {
  const signals = signalsOf(n, pos, u.pillar), dm = n.day.stem;
  return {
    key, label, calYear: Number(u.startKst.slice(0, 4)), calMonth: Number(u.startKst.slice(5, 7)),
    pillar: u.pillar, ganji: `${u.pillar.stem}${u.pillar.branch}`, ganjiKo: ganjiKo(u.pillar), startKst: u.startKst, endKst: u.endKst, term: u.term,
    stemGod: getTenGod(dm, u.pillar.stem), branchGod: getTenGod(dm, mainStem(u.pillar.branch)),
    signals, lucks: lucksOf(signals), areas: areasOf(signals),
    good: signals.filter(s => s.good).reduce((a, s) => a + s.pts, 0), rest: signals.filter(s => s.rest).reduce((a, s) => a + s.pts, 0),
    engine: engineOf(n, pos, u.pillar),
  };
}

/**
 * 가장 큰 값(0보다 클 때만)의 달 전부(MATERIALS-03 §5): 비기면 모두, 최대 3. 넘으면 more가 큰 순으로 셋.
 * 셋째 자리에서 more까지 비기면 그 비긴 무리는 뺀다 — 그래서 하나도 안 남으면 그때만 비긴 달을 모두 보인다(덕짱 12-09 답 · 이른 달이 이기지 않게).
 * 돌려주는 차례는 달 차례.
 */
export function picks(units: readonly FortuneUnit[], val: (u: FortuneUnit) => number, more: (u: FortuneUnit) => number): string[] {
  const top = Math.max(0, ...units.map(val));
  if (top <= 0) return [];
  const tied = units.filter(u => val(u) === top);
  let chosen = tied;
  if (tied.length > MAX_PICKS) {
    const sorted = [...tied].sort((a, b) => more(b) - more(a)), cut = more(sorted[MAX_PICKS - 1]);
    chosen = more(sorted[MAX_PICKS]) === cut ? sorted.filter(u => more(u) > cut) : sorted.slice(0, MAX_PICKS);
    if (!chosen.length) chosen = tied;
  }
  return units.filter(u => chosen.includes(u)).map(u => u.key);
}

export function computeFortune(input: FortuneInput): Fortune {
  const n = input.natal;
  const yearUnit = unitOf(n, "annual", input.annual, "year", `${input.year}년`);
  const months = input.months.map((m, i) => {
    const y = Number(m.startKst.slice(0, 4)), mo = Number(m.startKst.slice(5, 7));
    return unitOf(n, "monthly", m, `m${i}`, `${y !== input.year ? `${y}년 ` : ""}${mo}월`);
  });
  const areas: AreaResult[] = AREAS.map(a => {
    const ss = yearUnit.signals.filter(s => (s.areas[a.id] ?? 0) > 0);
    return { id: a.id, name: a.name, n: yearUnit.areas[a.id], level: areaLevelOf(a.id, yearUnit.areas[a.id]), lucks: lucksOf(ss), bestMonths: picks(months, u => u.areas[a.id], u => u.good - u.rest), bestLabel: a.best };
  });
  return { year: input.year, yearUnit, lucks: yearUnit.lucks, areas, months, best: picks(months, u => u.good - u.rest, u => u.good), rest: picks(months, u => u.rest - u.good, u => u.rest) };
}

/**
 * 엔진 값으로 입력 만들기: 세운 = 입춘 해 기둥, 월운 = 앞 해 축월(소한 ~ 입춘, 「앞 해 마지막 달」) + 그 해 인월 ~ 축월 12절월 — 모두 13달(01 §2.5 · 기존 세운 책과 같음).
 * 달의 끝 = 다음 절입. 절기 이름은 엔진 절입표(getAnnualJieBoundaries)의 이름.
 */
export function fortuneInputOf(natal: NatalPillars, year: number): FortuneInput {
  const prev = getMonthlyPillars(year - 1)[11], cur = getMonthlyPillars(year), nextStart = getMonthlyPillars(year + 1)[0].startKst;
  const names = new Map([year - 1, year, year + 1].flatMap(y => getAnnualJieBoundaries(y)).map(j => [j.instantKst, j.name] as const));
  const list = [prev, ...cur];
  const months = list.map((m, i) => ({ pillar: m.pillar, startKst: m.startKst, endKst: i + 1 < list.length ? list[i + 1].startKst : nextStart, term: names.get(m.startKst) ?? "" }));
  return { natal, year, annual: { pillar: getAnnualPillar(year), startKst: cur[0].startKst, endKst: nextStart, term: names.get(cur[0].startKst) ?? "" }, months };
}

/** 영역마다 그 영역을 올리는 것(규칙표 3을 글로 — 표에서 만든다). */
export function areaRule(id: AreaId): string {
  const gods = (Object.keys(TEN_GOD_AREAS) as TenGod[]).filter(g => TEN_GOD_AREAS[g].includes(id)).map(g => TEN_GOD_KO[g]);
  const seats = POS_ORDER.filter(p => SEAT_AREAS.branch[p].includes(id)).map(p => ({ year: "연주", month: "월주", day: "일지", hour: "시주" } as const)[p]);
  const sh = PERIOD_SHINSAL.filter(c => SHINSAL_AREAS[c]!.includes(id)).map(c => SHINSAL_KO[c]!);
  return [
    gods.length ? `십성 ${gods.join(" · ")}(2점)` : "",
    seats.length ? `${seats.join(" · ")}에 닿는 합 · 충 · 형(자리마다 1점)` : "",
    SEAT_AREAS.stem.day.includes(id) ? "일간 천간합(1점)" : "",
    sh.length ? `${sh.join(" · ")}(1점)` : "",
    id === "condition" ? `12운성 ${STAGE_CONDITION.map(s => STAGE_KO[s]).join(" · ")}(1점)` : "",
    id === SAENG.area ? `식상생재 — 십성 ${SAENG.gods.map(g => TEN_GOD_KO[g]).join(" · ")} + 원국에 ${SAENG.wealth.map(g => TEN_GOD_KO[g]).join(" · ")}(${SAENG.pts}점)` : "",
  ].filter(Boolean).join(" · ");
}

/** 영역 하나의 기준표 한 줄: 「조용 0점 · 은은 1~4점 · 보통 5점 · 뚜렷 6점 이상」(AREA_CUTS에서 만든다). */
export function areaCutsText(id: AreaId): string {
  const [a, b, c] = AREA_CUTS[id], span = (lo: number, hi: number) => (lo === hi ? `${lo}점` : `${lo}~${hi}점`);
  return [`${LEVEL_KO[0]} ${span(0, a - 1)}`, `${LEVEL_KO[1]} ${span(a, b - 1)}`, `${LEVEL_KO[2]} ${span(b, c - 1)}`, `${LEVEL_KO[3]} ${c}점 이상`].join(" · ");
}
/** 영역 세기 설명(MATERIALS-03 §3 문장 · §4 조용의 뜻) — 「이 책 읽는 법」(해요체)이 그대로 쓴다. */
export const AREA_NOTE = "영역마다 신호가 모이는 길의 수가 달라, 같은 영역 안에서 견줘 세기를 정해요.";
export const QUIET_NOTE = "조용(○○○)은 그 영역으로 크게 들고 나는 신호가 적은 때예요. 나쁘다는 뜻이 아니에요.";

/** 「만든 방법」 · 「이 책 읽는 법」이 같이 읽는 규칙표(이 파일의 표 그대로). areas = [영역, 올리는 신호, 기준선]. */
export function rulesTable(): {
  readonly signals: readonly (readonly [string, string, string])[]; readonly areas: readonly (readonly [string, string, string])[];
  readonly levels: string; readonly areaLevels: string; readonly good: string; readonly rest: string;
} {
  return {
    signals: LUCKS.map(l => [l.basis, l.name, l.mean] as const),
    areas: AREAS.map(a => [a.name, areaRule(a.id), areaCutsText(a.id)] as const),
    levels: "운의 세기 — 천간 · 지지 본기 십성 2점, 합 · 충 · 형 · 신살 · 12운성 1점. 1점 = 은은(●○○) · 2~3점 = 보통(●●○) · 4점 이상 = 뚜렷(●●●). 원국의 같은 글자에 같은 관계가 여러 자리로 닿으면 운 세기는 한 번만 세고, 영역은 자리마다 더한다",
    areaLevels: "영역 세기 — 영역마다 신호가 모이는 길의 수가 달라, 같은 영역 안에서 견줘 기준선을 따로 둔다(위 표의 기준). 첫 기준선 아래는 조용(○○○): 그 영역으로 크게 들고 나는 신호가 적은 때이고, 나쁘다는 뜻이 아니다. 해 · 달 · 히트맵이 같은 기준선을 쓴다",
    good: `「좋은 신호 점수 − 쉬어 갈 신호 점수」가 가장 크고 0보다 큰 달. 좋은 신호 = ${GOOD.map(id => LUCK_OF[id].name).join(" · ")}. 비기면 모두 보인다(최대 ${MAX_PICKS}달 — 넘으면 좋은 점수가 큰 순, 셋째 자리에서 또 비기면 그 무리를 빼고, 다 빠지면 비긴 달 모두). 영역의 좋은 달은 그 영역 점수가 가장 큰 달(같은 규칙 · 넘으면 「좋은 − 쉬어 갈」이 큰 순)이고, 변화 영역은 「움직임이 큰 달」로 적는다`,
    rest: `「쉬어 갈 신호 점수 − 좋은 신호 점수」가 가장 크고 0보다 큰 달. 쉬어 갈 신호 = 충 · 형 · 경쟁·지출운 · 큰일·압박운 · 12운성 ${STAGE_REST.map(s => STAGE_KO[s]).join(" · ")}. 비기면 모두 보인다(최대 ${MAX_PICKS}달 — 넘으면 쉬어 갈 점수가 큰 순, 같은 빼기 규칙)`,
  };
}
