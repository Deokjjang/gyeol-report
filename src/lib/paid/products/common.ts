/**
 * P5 상품 공통(S4-r4 답 3장 A, 호출 0): 상품 전용 카드(자미 궁 · 십성 묶음 상태 · MBTI 신호)와 판정 축 고르기.
 * 엔진 값(명반 궁 · 원국 십성 · 지장간)을 그대로 읽어 카드로 만든다. 글감은 v5 지식 DB 그대로(검수된 원천), 없는 칸은 사실 줄만.
 */
import type { loadKnowledge } from "@/lib/brief/knowledge";
import { HIDDEN_STEMS } from "@/lib/saju/constants";
import { getTenGod } from "@/lib/saju/tenGods";
import type { EarthlyBranch, HeavenlyStem, SajuCalcResult, TenGod } from "@/lib/saju/types";
import { PALACE_NAMES, STAR_NAMES } from "@/lib/ziwei/ids";
import type { loadZiweiKnowledge } from "@/lib/ziwei/knowledge";
import type { ZiweiChart } from "@/lib/ziwei/types";
import type { PalaceId } from "@/lib/ziwei/ids";
import { axisOfDim, MEASURE_AXES } from "../crosswalk";
import type { Area, CardDraft } from "../cards/types";

export const TEN_GOD_KO: Readonly<Record<string, string>> = { 比肩: "비견", 劫財: "겁재", 食神: "식신", 傷官: "상관", 偏財: "편재", 正財: "정재", 偏官: "편관", 正官: "정관", 偏印: "편인", 正印: "정인" };
export const GROUP_KO: Readonly<Record<string, string>> = { PEER: "비겁", OUTPUT: "식상", WEALTH: "재성", OFFICER: "관성", RESOURCE: "인성" };
export const GROUP_GODS: Readonly<Record<string, readonly TenGod[]>> = { PEER: ["比肩", "劫財"], OUTPUT: ["食神", "傷官"], WEALTH: ["偏財", "正財"], OFFICER: ["偏官", "正官"], RESOURCE: ["偏印", "正印"] };
const POS_KO: Readonly<Record<string, string>> = { year: "연주", month: "월주", day: "일주", hour: "시주" };
const CH_KO: Readonly<Record<string, string>> = Object.fromEntries([..."甲乙丙丁戊己庚辛壬癸"].map((c, i) => [c, "갑을병정무기경신임계"[i]]).concat([..."子丑寅卯辰巳午未申酉戌亥"].map((c, i) => [c, "자축인묘진사오미신유술해"[i]])));
const SCENE_AREA: Readonly<Record<string, Area>> = { work: "work", study: "work", money: "money", love: "love", marriage: "love", relationships: "rel", alone: "mind" };
const SRC = (db: string) => ({ db, version: "p5-v1" });

/** 십성 묶음 자리: 드러난 글자(천간 · 지지 본기)와 지장간(중기 · 여기)에서 그 묶음 십성이 있는 곳. 일간 자신은 뺀다. */
export function groupPlaces(saju: SajuCalcResult, group: string): { shown: string[]; hidden: string[] } {
  const dm = saju.pillars.day.stem as HeavenlyStem, gods = GROUP_GODS[group];
  const shown: string[] = [];
  for (const pos of ["year", "month", "day", "hour"] as const) {
    const p = saju.pillars[pos]; if (!p) continue;
    if (pos !== "day") { const tg = getTenGod(dm, p.stem as HeavenlyStem); if (gods.includes(tg)) shown.push(`${POS_KO[pos]} 천간 ${CH_KO[p.stem]}(${TEN_GOD_KO[tg]})`); }
    const main = HIDDEN_STEMS[p.branch as EarthlyBranch].find(h => h.kind === "MAIN")!.stem as HeavenlyStem, btg = getTenGod(dm, main);
    if (gods.includes(btg)) shown.push(`${POS_KO[pos]} 지지 ${CH_KO[p.branch]}(${TEN_GOD_KO[btg]})`);
  }
  const isMain = (h: { branch: EarthlyBranch; stem: HeavenlyStem }) => HIDDEN_STEMS[h.branch].find(x => x.kind === "MAIN")?.stem === h.stem;
  const hidden = saju.tenGods.hiddenStems.filter(h => h.tenGod && gods.includes(h.tenGod) && !isMain(h)).map(h => `${CH_KO[h.branch] ?? h.branch} 속 ${CH_KO[h.stem] ?? h.stem}(${TEN_GOD_KO[h.tenGod!]})`);
  return { shown, hidden: [...new Set(hidden)] };
}
/** 묶음 상태 사실 카드(해석 글 없음 — 이름 · 근거 줄만, 작가는 상태만 말한다). */
export function groupStatusCard(saju: SajuCalcResult, group: string, key: string, title: string, salience = 1.75): CardDraft {
  const g = groupPlaces(saju, group), status = g.shown.length ? "있음" : g.hidden.length ? "속에 숨어 있음" : "없음";
  return { lens: "myeongri", key, name: `${title}: ${GROUP_KO[group]} ${status}`, where: g.shown.length ? `드러난 자리 — ${g.shown.join(" · ")}${g.hidden.length ? ` · 지장간 ${g.hidden.join(" · ")}` : ""}` : g.hidden.length ? `드러난 글자에는 없고 지장간(${g.hidden.join(" · ")})에 있음` : "드러난 글자에도 지장간에도 없음",
    basis: { family: "groupStatus", group, status, shown: g.shown, hidden: g.hidden }, tags: {}, strength: "medium", salience, meaning: "", image: null, good: [], overuse: [], scenes: {}, source: SRC("engine(saju)") };
}

/** 자미 궁 카드: 그 궁 주성(빈 칸이면 맞은편에서 빌린 별) + 글감(deep이 있으면 deep, 없으면 별의 그 궁 뜻 + 궁 장면). */
export function palaceCard(chart: ZiweiChart, zk: ReturnType<typeof loadZiweiKnowledge>, id: PalaceId, salience = 1.6): CardDraft | null {
  const p = chart.palaces.find(x => x.id === id); if (!p) return null;
  const borrowed = p.empty && p.borrowFrom ? chart.palaces.find(x => x.id === p.borrowFrom) ?? null : null;
  const majors = p.majors.length ? p.majors : borrowed?.majors ?? [];
  const names = majors.map(s => STAR_NAMES[s].ko), pal = zk.palaces.get(id), pname = PALACE_NAMES[id].ko;
  const deep = zk.deep.get(`${id}:${majors.join("-")}`) ?? (majors.length === 1 ? zk.deep.get(`${id}:${majors[0]}`) : undefined) ?? (p.empty ? zk.deep.get(`${id}:empty`) : undefined);
  const nuance = majors.map(s => (zk.stars.get(s) as unknown as { palaceNuance?: Record<string, string> } | undefined)?.palaceNuance?.[id]).filter((x): x is string => Boolean(x));
  const scenes: Partial<Record<Area, { text: string; broad?: string }[]>> = {};
  const add = (a: Area | undefined, s: { text: string; broad?: string }) => { if (a) scenes[a] = [...(scenes[a] ?? []), s].slice(0, 2); };
  if (deep?.scene) add(SCENE_AREA[(pal?.domains as string[] | undefined)?.[0] ?? ""] ?? "mind", { text: (deep.scene as { text: string }).text, broad: (deep.scene as { broad?: string }).broad });
  for (const [d, list] of Object.entries((pal?.scenes ?? {}) as Record<string, { text: string; broad?: string; requires?: { relationship: string; children: string; job: string } }[]>)) for (const s of list ?? []) if (!s.requires || (s.requires.relationship === "any" && s.requires.children === "any" && s.requires.job === "any")) add(SCENE_AREA[d], { text: s.text, ...(s.broad ? { broad: s.broad } : {}) });
  return { lens: "ziwei", key: `zw:palace:${id}`, name: `${pname}: ${names.join(" · ") || "빈 칸"}`, where: `${pname}(${p.branch}) ${names.length ? `주성 ${names.join(" · ")}` : "주성 없음"}${borrowed ? `(빈 칸 — 맞은편 ${PALACE_NAMES[borrowed.id].ko}에서 빌림)` : ""}`,
    basis: { family: "palace", palace: id, majors, deep: Boolean(deep), role: `palace:${id}` }, tags: {}, strength: "medium", salience,
    meaning: deep ? `${deep.headline}. ${(deep.reading as string[])[0] ?? ""}` : nuance.join(" ") || (pal?.oneLiner ?? ""), image: null,
    good: deep ? (deep.strengths as string[]).slice(0, 2) : [], overuse: deep ? ((deep.watch as string[] | string) instanceof Array ? (deep.watch as string[]).slice(0, 1) : [String(deep.watch)]) : [], scenes, source: SRC("ziwei-db") };
}

/** MBTI 신호 카드(직군 · 연애): v5 MBTI 파일 signals(조건 any만) + jobs. */
export function mbtiSignalCard(type: string, k: ReturnType<typeof loadKnowledge>, kind: "jobs" | "love"): CardDraft | null {
  const p = k.mbti.get(type as never) as unknown as { signals: Record<string, { text: string; requires: { relationship: string; children: string; job: string } }[]>; jobs: string[] } | undefined;
  if (!p) return null;
  const anyReq = (x: { requires: { relationship: string; children: string; job: string } }) => x.requires.relationship === "any" && x.requires.children === "any" && x.requires.job === "any";
  const areas: readonly (readonly [string, Area])[] = kind === "jobs" ? [["work", "work"], ["money", "money"], ["study", "mind"]] : [["love", "love"], ["marriage", "rel"], ["relationships", "rel"]];
  const scenes: Partial<Record<Area, { text: string }[]>> = {};
  for (const [d, a] of areas) scenes[a] = [...(scenes[a] ?? []), ...(p.signals[d] ?? []).filter(anyReq).map(x => ({ text: x.text }))].slice(0, 3);
  const love = kind === "love" ? (k as unknown as { loveSignals: Map<string, { crush?: { line?: string }; contact?: { line?: string }; pushPull?: { line?: string } }> }).loveSignals.get(`mbti:${type}`) : undefined;
  return { lens: "mbti", key: `${type}:${kind}`, name: kind === "jobs" ? `${type} 직군 신호` : `${type} 연애 신호`, where: kind === "jobs" ? `${type} 유형에 흔한 직군(예시): ${p.jobs.slice(0, 6).join(" · ")}` : `${type} 유형의 연애 신호`,
    basis: { family: kind === "jobs" ? "mbtiJobs" : "mbtiLove", type, ...(kind === "jobs" ? { jobs: p.jobs } : {}) }, tags: {}, strength: "medium", salience: 1.5, meaning: "", image: null,
    good: love ? [love.crush?.line, love.contact?.line, love.pushPull?.line].filter((x): x is string => Boolean(x)) : [], overuse: [], scenes, source: SRC("knowledge-v5/mbti") };
}

/** 판정 축 고르기: 행동 차원 축은 그 차원의 온톨로지 영역이, 측정 면 축은 면 목록이 상품에 들어가면. */
export function axisFor(domains: readonly string[], facets: readonly string[], dimDomains: ReadonlyMap<string, readonly string[]>): (axis: string) => boolean {
  return axis => {
    const ax = MEASURE_AXES.find(a => a.id === axis) ?? (axis.startsWith("dim:") ? axisOfDim(axis.slice(4)) : null);
    if (!ax) return false;
    if (ax.facet && facets.includes(ax.facet)) return true;
    return Boolean(ax.dim && (dimDomains.get(ax.dim) ?? []).some(d => domains.includes(d)));
  };
}
