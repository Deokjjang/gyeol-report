/**
 * paid v1(S1 결정 9): 대한 사화 · 유년(流年) 사화 — 순수 함수(명반은 이미 계산된 ZiweiChart). 엔진 출력 형식은 바꾸지 않는다.
 * - 대한 사화: 그 대한 궁의 천간 → 사화 표(MUTAGEN_TABLE, 생년 사화와 같은 표) → 별이 앉은 원국 칸.
 * - 유년: 그해(설 경계가 아니라 「그해 간지」 — 세운 상품의 해와 같은 양력 해 기준) 천간 · 지지. 유년 명궁 = 그해 지지와 같은 지지의 원국 칸(태세궁).
 *   유년 사화 = 그해 천간의 사화 표. 학파차이 칸(戊 · 庚 · 壬)은 생년 사화와 같이 schoolVariant로 표시한다.
 * 시험(tests/unit/ziwei/horoscope.test.ts)이 계산 라이브러리의 운한 계산(horoscope)과 맞댄다.
 */
import { MUTAGEN_ORDER, MUTAGEN_SCHOOL_VARIANTS, MUTAGEN_TABLE } from "./basis";
import { BRANCHES, STEMS, type Branch, type MutagenId, type PalaceId, type StarId, type Stem } from "./ids";
import type { ZiweiChart, ZiweiDecadal } from "./types";

export type FlowMutagen = { readonly mutagen: MutagenId; readonly star: StarId; readonly palace: PalaceId; readonly schoolVariant: boolean };

const mod = (n: number, m: number) => ((n % m) + m) % m;

/** 천간 하나의 사화가 이 명반의 어느 칸에 앉는지(별이 명반에 없으면 오류 — 사화 별은 모두 명반에 있다). */
export function mutagensOfStem(chart: ZiweiChart, stem: Stem): FlowMutagen[] {
  const variants = MUTAGEN_SCHOOL_VARIANTS[stem] ?? [];
  return MUTAGEN_TABLE[stem].map((star, i) => {
    const placed = chart.stars.find(s => s.id === star);
    if (!placed) throw new Error(`사화 별 ${star}이 명반에 없다`);
    return { mutagen: MUTAGEN_ORDER[i], star, palace: placed.palace, schoolVariant: variants.some(v => v.mutagen === MUTAGEN_ORDER[i]) };
  });
}

export const decadalMutagens = (chart: ZiweiChart, d: ZiweiDecadal): FlowMutagen[] => mutagensOfStem(chart, d.stem);

/** 양력 해 → 그해 간지(1984 = 甲子). */
export const yearGanzhi = (year: number): { stem: Stem; branch: Branch } => ({ stem: STEMS[mod(year - 4, 10)], branch: BRANCHES[mod(year - 4, 12)] });

export type AnnualFlow = {
  readonly year: number;
  readonly stem: Stem;
  readonly branch: Branch;
  /** 유년 명궁 = 그해 지지 칸(원국 궁 이름). */
  readonly lifePalace: PalaceId;
  readonly mutagens: readonly FlowMutagen[];
  /** 그해가 든 대한(없으면 첫 대한 전). */
  readonly decadal: ZiweiDecadal | null;
};

export function annualFlow(chart: ZiweiChart, year: number): AnnualFlow {
  const g = yearGanzhi(year);
  const palace = chart.palaces.find(p => p.branch === g.branch);
  if (!palace) throw new Error("유년 명궁 칸을 찾지 못했다");
  const decadal = chart.decadals.find(d => year >= d.startYear && year <= d.endYear) ?? null;
  return { year, stem: g.stem, branch: g.branch, lifePalace: palace.id, mutagens: mutagensOfStem(chart, g.stem), decadal };
}
