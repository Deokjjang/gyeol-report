/**
 * 신년운 명리 × 자미 결합 판정(INT-4 · INTERP-01 §7 · §18 · §23) — 영역 단위 · 순수 함수. 화면(1장 한 줄 · 5장 결합 문장 자리) · 브리프(결합 칸 재료) ·
 *  검사(결합 칸 있음 · 결합 사실 대조) · 조합 감사가 모두 이 한 곳을 읽는다. 새 계산 없음: 명리 = fortune.ts 영역 세기(0~3 · 엔진 값으로 정한 책 값),
 *  자미 = 책에 고정한 올해 사화(AnnualZiwei — 별이 앉은 원국 궁) × 궁 → 영역(ziwei.ts PALACE_AREA).
 *
 * 판정(영역마다):
 *  - 겹침 = 명리 보통 · 뚜렷 + 그 영역 궁의 화록 · 화권 · 화과 → 「두 풀이가 함께 가리키는 곳」.
 *  - 엇갈림(반전 자리) = 명리 뚜렷 + 화기 → 「신호는 큰데 마음이 오래 쓰이는 곳」 · 명리 조용 · 은은 + 화록 → 「운 신호가 조용한 영역인데(은은이면 은은한 영역인데) 힘을 덜 들여도 풀리는 곳」
 *    (INT-4.1 — 「조용한데」는 낱말 규칙이 막는 꼴이라 「조용한 영역」으로).
 *    화기는 나쁨이 아니라 「마음이 오래 머묾」.
 *  - 그 밖(예: 은은 + 화과 · 보통 + 화기) = 결합 없음 — 억지 공통점을 만들지 않는다.
 *  - 한 영역에 겹침과 화기가 함께 있으면(INT-4.1 · INTERP-01 §24 결정 3 — 같은 영역 궁에 화권 + 화기 등, 명리 보통 · 뚜렷 모두) mixed: 관계는 겹침 그대로,
 *    그 화기는 gi(5장 결합 문장이 함께 말함 — 「마음이 오래 머묾」)이고 1장 한 줄 고르기에서 뺀다(좋은 쪽 한 줄로만 읽히지 않게).
 *  - 사람 = 노복궁 · 형제궁: 영역이 여러 궁에 걸리면 그 영역 안에서 하나로 묶는다(사화는 MUTAGEN_ORDER 차례).
 *  - 출생 시간 없음(명반 없음) = 결합 없음(궁을 모름).
 * 1장 한 줄 = 가장 센 겹침 영역 하나(mixed 뺌): 명리 세기 높은 쪽 → 앞선 사화(화록 > 화권 > 화과) → 영역 차례(AREAS). 그런 겹침이 없으면 없음(칸을 그리지 않는다).
 */
import { MUTAGEN_ORDER } from "../../ziwei/basis";
import { MUTAGEN_NAMES, PALACE_NAMES, STAR_NAMES, type MutagenId, type PalaceId, type StarId } from "../../ziwei/ids";
import { AREAS, LEVEL_KO, type AreaId, type Fortune, type Level } from "./fortune";
import { ANNUAL_MUTAGEN_EASY, PALACE_AREA, type AnnualZiwei } from "./ziwei";

export type CrossRelation = "겹침" | "엇갈림";
/** overlap = 겹침 · bigMind = 뚜렷 + 화기 · quietEase = 조용 · 은은 + 화록. */
export type CrossKind = "overlap" | "bigMind" | "quietEase";
/** 관계 꼴(INTERP-01 §23 — 소제목 · 브리프 꼴 · 사실 대조가 같은 말을 쓴다). quietEase는 세기 낱말을 그 영역 값으로(은은 영역에 「조용한 영역」이라고 쓰지 않게 — crossPhraseOf). */
export const CROSS_PHRASE: Readonly<Record<CrossKind, string>> = {
  overlap: "두 풀이가 함께 가리키는 곳",
  bigMind: "신호는 큰데 마음이 오래 쓰이는 곳",
  quietEase: "운 신호가 조용한 영역인데 힘을 덜 들여도 풀리는 곳",
};
export const crossPhraseOf = (kind: CrossKind, level: Level): string => (kind === "quietEase" && level === 1 ? "운 신호가 은은한 영역인데 힘을 덜 들여도 풀리는 곳" : CROSS_PHRASE[kind]);
export const CROSS_RELATION_OF: Readonly<Record<CrossKind, CrossRelation>> = { overlap: "겹침", bigMind: "엇갈림", quietEase: "엇갈림" };
/** 겹침에 드는 사화 · 엇갈림 자리(세기 → 사화). */
const OVERLAP_MUTAGENS: readonly MutagenId[] = ["rok", "gwon", "gwa"];
const OVERLAP_LEVELS: readonly Level[] = [2, 3];

export type CrossStar = {
  readonly mutagen: MutagenId; readonly mutagenKo: string; readonly mutagenEasy: string;
  readonly star: StarId; readonly starKo: string; readonly palace: PalaceId; readonly palaceKo: string;
};
export type CrossArea = {
  readonly area: AreaId; readonly name: string;
  readonly relation: CrossRelation; readonly kind: CrossKind; readonly phrase: string;
  /** 명리 근거: 영역 세기 · 점수 · 그 영역 운(이름 · 세기) · 좋은 달(달 이름). */
  readonly myeongri: { readonly level: Level; readonly levelKo: string; readonly n: number; readonly lucks: readonly { readonly name: string; readonly levelKo: string }[]; readonly bestLabel: string; readonly bestMonths: readonly string[] };
  /** 자미 근거: 관계를 만든 사화(차례 = MUTAGEN_ORDER) · 첫 사화. */
  readonly stars: readonly CrossStar[]; readonly lead: MutagenId;
  /** 그 영역 궁에 있으나 관계를 만들지 않은 사화(예: 은은 영역의 화과) — 문장에 쓰지 않는다(3장 몫). mixed의 화기는 여기 없고 gi에. */
  readonly others: readonly CrossStar[];
  /** 겹침과 화기가 한 영역에 함께 있음(관계는 겹침 · 1장 한 줄에서 뺌 · 5장은 화기도 함께 말함). */
  readonly mixed: boolean;
  /** mixed일 때 그 영역 궁의 화기(5장 결합 문장이 함께 말하는 사화 — 「마음이 오래 머묾」). mixed가 아니면 빈 배열. */
  readonly gi: readonly CrossStar[];
};
export type AnnualCross = {
  readonly hasChart: boolean;
  /** 결합 있는 영역만(AREAS 차례). */
  readonly areas: readonly CrossArea[];
  /** 1장 한 줄 영역(가장 센 겹침) — 없으면 null. */
  readonly glance: AreaId | null;
};

const starOf = (m: AnnualZiwei["mutagens"][number]): CrossStar => ({
  mutagen: m.mutagen, mutagenKo: MUTAGEN_NAMES[m.mutagen].ko, mutagenEasy: ANNUAL_MUTAGEN_EASY[m.mutagen],
  star: m.star, starKo: STAR_NAMES[m.star].ko, palace: m.palace!, palaceKo: PALACE_NAMES[m.palace!].ko,
});
const byOrder = (a: CrossStar, b: CrossStar) => MUTAGEN_ORDER.indexOf(a.mutagen) - MUTAGEN_ORDER.indexOf(b.mutagen);

/** 영역마다 결합 판정 · 1장 한 줄 영역. fortune = 그 책 운(computeFortune) · ziwei = 책에 고정한 자미 값. */
export function annualCrossOf(fortune: Fortune, ziwei: AnnualZiwei): AnnualCross {
  if (!ziwei.hasChart) return { hasChart: false, areas: [], glance: null };
  const labelOf = (k: string) => fortune.months.find(m => m.key === k)?.label ?? k;
  const areas: CrossArea[] = [];
  for (const def of AREAS) {
    const a = fortune.areas.find(x => x.id === def.id)!;
    const here = ziwei.mutagens.filter(m => m.palace && PALACE_AREA[m.palace] === def.id).map(starOf).sort(byOrder);
    if (!here.length) continue;
    const overlap = OVERLAP_LEVELS.includes(a.level) ? here.filter(s => OVERLAP_MUTAGENS.includes(s.mutagen)) : [];
    const bigMind = a.level === 3 ? here.filter(s => s.mutagen === "gi") : [];
    const quietEase = a.level <= 1 ? here.filter(s => s.mutagen === "rok") : [];
    const kind: CrossKind | null = overlap.length ? "overlap" : bigMind.length ? "bigMind" : quietEase.length ? "quietEase" : null;
    if (!kind) continue;
    const stars = kind === "overlap" ? overlap : kind === "bigMind" ? bigMind : quietEase;
    const gi = kind === "overlap" ? here.filter(s => s.mutagen === "gi") : [];
    areas.push({
      area: def.id, name: def.name, relation: CROSS_RELATION_OF[kind], kind, phrase: crossPhraseOf(kind, a.level),
      myeongri: { level: a.level, levelKo: LEVEL_KO[a.level], n: a.n, lucks: a.lucks.map(l => ({ name: l.name, levelKo: LEVEL_KO[l.level] })), bestLabel: a.bestLabel, bestMonths: a.bestMonths.map(labelOf) },
      stars, lead: stars[0].mutagen, others: here.filter(s => !stars.includes(s) && !gi.includes(s)),
      mixed: gi.length > 0, gi,
    });
  }
  const glance = [...areas].filter(x => x.kind === "overlap" && !x.mixed)
    .sort((x, y) => y.myeongri.level - x.myeongri.level || MUTAGEN_ORDER.indexOf(x.lead) - MUTAGEN_ORDER.indexOf(y.lead) || AREAS.findIndex(d => d.id === x.area) - AREAS.findIndex(d => d.id === y.area))[0]?.area ?? null;
  return { hasChart: true, areas, glance };
}

/** 결합 칸 경로(작가 칸 계약 — 빈 칸이 정상인 칸): 1장 한 줄 · 5장 영역마다. */
export const CROSS_GLANCE_PATH = "glance.cross";
export const crossAreaPath = (a: AreaId): string => `areas.${a}.cross`;
export const isCrossPath = (p: string): boolean => p === CROSS_GLANCE_PATH || p.startsWith(`${CROSS_GLANCE_PATH}.`) || /^areas\.[a-z]+\.cross(?:\.|$)/.test(p);
const starWord = (s: CrossStar) => `${s.mutagenKo} ${s.starKo}(${s.palaceKo})`;
/** mixed 화기 한마디(요약 · 브리프 · 13장이 같은 말): 「같은 영역에 화기 거문(관록궁)도 — 마음이 오래 머묾」. */
export const crossGiNote = (c: CrossArea): string => (c.mixed ? `같은 영역에 ${c.gi.map(starWord).join(" · ")}도 — ${ANNUAL_MUTAGEN_EASY.gi}` : "");
/** 결합 한 줄 요약(근거 줄 · 브리프 계산 값 · 보고 표): 「일·학업 — 명리 뚜렷 × 화권 천동(관록궁) · 겹침」. */
export const crossSummary = (c: CrossArea): string =>
  `${c.name} — 명리 ${c.myeongri.levelKo} × ${c.stars.map(starWord).join(" · ")} · ${c.relation}(${c.phrase})${c.mixed ? ` · ${crossGiNote(c)}` : ""}`;

/**
 * 결합 칸이 있어야 하는데 빈 곳(칸 검사 — annualCheck): 판정에 1장 한 줄 영역이 있는데 glance.cross가 없거나 빔 · 결합 있는 영역인데 areas.<영역>.cross가 없거나 빔.
 *  칸이 있는데 판정이 없는 쪽(결합 없는 책 · 영역에 결합 문장)은 사실 대조 규칙 9가 본다.
 */
export function crossSlotGaps(s: { readonly glance: { readonly cross?: { readonly text: string } }; readonly areas: Readonly<Partial<Record<AreaId, { readonly cross?: string }>>> }, c: AnnualCross): { readonly path: string; readonly why: string }[] {
  const out: { path: string; why: string }[] = [];
  const g = c.glance ? c.areas.find(x => x.area === c.glance)! : null;
  if (g && !s.glance.cross?.text.trim()) out.push({ path: CROSS_GLANCE_PATH, why: `1장 「${CROSS_PHRASE.overlap}」 한 줄이 있어야 하는데 빔(${crossSummary(g)})` });
  for (const a of c.areas) if (!s.areas[a.area]?.cross?.trim()) out.push({ path: crossAreaPath(a.area), why: `5장 결합 문장이 있어야 하는데 빔(${crossSummary(a)})` });
  return out;
}
