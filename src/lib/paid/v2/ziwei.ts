/**
 * 신년운 자미두수 2027 값(INT-2 · INTERP-01 판 2.2 §7) — 순수 함수 · 값 꼴. 계산은 엔진(src/lib/ziwei)만 한다: 명반(chart.ts computeZiweiChart — 서버 전용)을 받아
 *  그해 사화 4(별 · 궁) · 유년 명궁 · 그해 대한을 엔진 annualFlow(horoscope.ts)로 낸다. 이 파일은 엔진을 읽기만 한다(계산 바꿈 0).
 *
 * 책 값으로 고정: 발행 때 한 번 계산해 남긴다(AnnualZiwei — 다시 열어도 같은 값). 시안은 tools/paid/v2-ziwei-fix.ts가 개발 자료(.cache/paid/v2/<책>-ziwei.json)에 한 번 쓰고
 *  (운명 카드 뽑기와 같은 자리), 화면 · 브리프 · 사실 대조는 저장된 값만 읽는다. 운영 저장(DB)은 R-3.
 * 출처 대조: 책의 결과지(draft.sheet 「명반」 표)와 엔진 재계산이 같은지 sheetChartProblems로 본다 — 다르면 값을 쓰지 않고 멈춘다.
 * 출생 시간 없음: 명반이 없다 → 사화 별 4개만(그해 천간의 사화 표), 궁 · 유년 명궁 · 대한 값은 없다(null). 궁 · 명반 낱말을 만들지 않는다(사실 대조가 막는다).
 * 궁 → 영역(PALACE_AREA): 화면 · 브리프 · 검사가 이 한 곳을 읽는다. 명궁 · 복덕 · 전택 · 부모 · 자녀 · 신궁은 영역이 없다(자미 장 3장에서만).
 */
import { annualFlow, yearGanzhi } from "../../ziwei/horoscope";
import { MUTAGEN_ORDER, MUTAGEN_SCHOOL_VARIANTS, MUTAGEN_TABLE, ZIWEI_BASIS, ZIWEI_CALC_VERSION } from "../../ziwei/basis";
import { BODY_PALACE_NAME, BRANCHES, MAJOR_STARS, MUTAGEN_NAMES, PALACE_NAMES, PALACES, STAR_NAMES, STEMS, type Branch, type MajorStarId, type MutagenId, type PalaceId, type StarId, type Stem } from "../../ziwei/ids";
import type { ZiweiChart } from "../../ziwei/types";
import type { AreaId } from "./fortune";

export const ANNUAL_ZIWEI_VERSION = "annual-ziwei-1" as const;

/** 그해 사화 하나: 사화 · 별 · 그 별이 앉은 원국 궁(시간 없음이면 null). */
export type AnnualZiweiStar = { readonly mutagen: MutagenId; readonly star: StarId; readonly palace: PalaceId | null; readonly branch: Branch | null; readonly schoolVariant: boolean };
export type AnnualZiweiPalace = { readonly id: PalaceId; readonly branch: Branch; readonly majors: readonly MajorStarId[]; readonly isBody: boolean; readonly birthMutagens: readonly { readonly mutagen: MutagenId; readonly star: StarId }[] };
export type AnnualZiweiChart = {
  /** 유년 명궁 = 그해 지지와 같은 지지의 원국 칸(엔진 annualFlow.lifePalace). */
  readonly lifePalace: PalaceId; readonly lifeBranch: Branch;
  /** 그해가 든 대한(엔진 annualFlow.decadal — 첫 대한 전이면 null). 고객에게는 연도 범위만. */
  readonly decadal: { readonly palace: PalaceId; readonly branch: Branch; readonly stem: Stem; readonly startYear: number; readonly endYear: number } | null;
  /** 원국 명궁 지지 · 신궁 칸(명반 전체 접기 · 만든 방법). */
  readonly natalLifeBranch: Branch; readonly bodyPalace: PalaceId;
  /** 명반 전체(궁 차례 = 엔진 차례) — 장 끝 근거 접기. */
  readonly palaces: readonly AnnualZiweiPalace[];
};
export type AnnualZiwei = {
  readonly version: typeof ANNUAL_ZIWEI_VERSION;
  readonly year: number; readonly stem: Stem; readonly branch: Branch;
  /** 엔진 계산 기준(basis.ts) — 만든 방법 줄이 읽는다. variantYear = 그해 천간이 학파차이 칸(戊 · 庚 · 壬)인가(丁은 아님). */
  readonly basis: { readonly calcVersion: string; readonly school: string; readonly mutagenTable: string; readonly variantYear: boolean };
  readonly hasChart: boolean;
  /** 화록 · 화권 · 화과 · 화기 차례(MUTAGEN_ORDER). */
  readonly mutagens: readonly AnnualZiweiStar[];
  readonly chart: AnnualZiweiChart | null;
  readonly computedAt: string; readonly by: string;
};

/** 궁 → 신년 영역(INTERP-01 §7). null = 영역 없음(자미 장에서만). 교우궁은 엔진 이름 노복궁. */
export const PALACE_AREA: Readonly<Record<PalaceId, AreaId | null>> = {
  gwanrok: "work", jaebaek: "money", bucheo: "love", nobok: "people", hyeongje: "people", jilaek: "condition", cheoni: "change",
  myeong: null, bokdeok: null, jeontaek: null, bumo: null, janyeo: null,
};
/** 영역이 없는 칸(자미 장에서만 — 신궁 포함). */
export const ZIWEI_ONLY_PALACES: readonly string[] = [...PALACES.filter(p => PALACE_AREA[p] === null).map(p => PALACE_NAMES[p].ko), BODY_PALACE_NAME.ko];

const mutagenKo = (m: MutagenId) => MUTAGEN_NAMES[m].ko;
const starKo = (s: StarId) => STAR_NAMES[s].ko;

/** 명반(엔진) → 책 값. chart가 null이면(출생 시간 없음) 그해 천간의 사화 표만 — 궁 값 없음. */
export function annualZiweiOf(chart: ZiweiChart | null, year: number, by: string, now: () => Date = () => new Date()): AnnualZiwei {
  const g = yearGanzhi(year), variants = MUTAGEN_SCHOOL_VARIANTS[g.stem] ?? [];
  const basis = { calcVersion: chart?.calcVersion ?? ZIWEI_CALC_VERSION, school: ZIWEI_BASIS.school, mutagenTable: ZIWEI_BASIS.mutagenTable, variantYear: variants.length > 0 };
  if (!chart) {
    const mutagens = MUTAGEN_TABLE[g.stem].map((star, i) => ({ mutagen: MUTAGEN_ORDER[i], star, palace: null, branch: null, schoolVariant: variants.some(v => v.mutagen === MUTAGEN_ORDER[i]) }));
    return { version: ANNUAL_ZIWEI_VERSION, year, stem: g.stem, branch: g.branch, basis, hasChart: false, mutagens, chart: null, computedAt: now().toISOString(), by };
  }
  const f = annualFlow(chart, year), branchOf = (p: PalaceId) => chart.palaces.find(x => x.id === p)!.branch;
  return {
    version: ANNUAL_ZIWEI_VERSION, year, stem: f.stem, branch: f.branch, basis, hasChart: true,
    mutagens: f.mutagens.map(m => ({ mutagen: m.mutagen, star: m.star, palace: m.palace, branch: branchOf(m.palace), schoolVariant: m.schoolVariant })),
    chart: {
      lifePalace: f.lifePalace, lifeBranch: f.branch,
      decadal: f.decadal ? { palace: f.decadal.palace, branch: f.decadal.branch, stem: f.decadal.stem, startYear: f.decadal.startYear, endYear: f.decadal.endYear } : null,
      natalLifeBranch: chart.lifePalace.branch, bodyPalace: chart.bodyPalace.palace,
      palaces: chart.palaces.map(p => ({ id: p.id, branch: p.branch, majors: p.majors, isBody: p.isBody, birthMutagens: chart.mutagens.filter(x => x.palace === p.id).map(x => ({ mutagen: x.mutagen, star: x.star })) })),
    },
    computedAt: now().toISOString(), by,
  };
}

/** 저장된 값과 엔진 재계산이 같은가(계산 시각 · 도구 이름은 빼고 본다). 다른 칸 목록(빈 목록 = 같음). */
export function annualZiweiDiff(stored: AnnualZiwei, fresh: AnnualZiwei): string[] {
  const strip = (z: AnnualZiwei) => JSON.stringify({ ...z, computedAt: "", by: "" });
  if (strip(stored) === strip(fresh)) return [];
  const out: string[] = [];
  for (const k of ["year", "stem", "branch", "hasChart", "basis", "mutagens", "chart"] as const) if (JSON.stringify(stored[k]) !== JSON.stringify(fresh[k])) out.push(k);
  return out;
}

const isStem = (x: unknown): x is Stem => (STEMS as readonly unknown[]).includes(x);
const isBranch = (x: unknown): x is Branch => (BRANCHES as readonly unknown[]).includes(x);
const isPalace = (x: unknown): x is PalaceId => (PALACES as readonly unknown[]).includes(x);
/** 저장된 책 값 꼴(화면 · 브리프가 읽기 전에 본다). */
export function isAnnualZiwei(x: unknown): x is AnnualZiwei {
  const z = x as Partial<AnnualZiwei> | null;
  if (!z || z.version !== ANNUAL_ZIWEI_VERSION || !Number.isInteger(z.year) || !isStem(z.stem) || !isBranch(z.branch) || typeof z.hasChart !== "boolean") return false;
  if (!Array.isArray(z.mutagens) || z.mutagens.length !== 4 || z.mutagens.some((m, i) => m.mutagen !== MUTAGEN_ORDER[i] || m.star !== MUTAGEN_TABLE[z.stem!][i])) return false;
  if (z.hasChart) return !!z.chart && isPalace(z.chart.lifePalace) && z.chart.palaces.length === 12 && z.mutagens.every(m => isPalace(m.palace) && isBranch(m.branch));
  return z.chart === null && z.mutagens.every(m => m.palace === null && m.branch === null);
}

// ---------- 결과지(draft.sheet 「명반」 표) 대조 ----------
const cellsOf = (line: string) => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map(c => c.trim());
type SheetRow = { readonly palace: string; readonly body: boolean; readonly branch: string; readonly majors: string; readonly mutagens: string };
/** 결과지의 명반 표(없으면 null — 출생 시간 없음). */
export function sheetChartRows(sheet: readonly string[]): SheetRow[] | null {
  const i = sheet.findIndex(l => /^###\s.*명반/.test(l));
  if (i < 0) return null;
  const rows: SheetRow[] = [];
  for (const l of sheet.slice(i + 1)) {
    if (/^#{2,3}\s/.test(l)) break;
    if (!/^\|/.test(l) || /^\|\s*(궁|---)/.test(l)) continue;
    const c = cellsOf(l), body = / · 신궁$/.test(c[0]);
    rows.push({ palace: c[0].replace(/ · 신궁$/, ""), body, branch: c[1], majors: c[2], mutagens: c[3] });
  }
  return rows;
}
/** 결과지 명반 표 = 엔진 명반인가(궁 차례 · 지지 · 주성 · 신궁 · 생년 사화). 다른 줄 목록(빈 목록 = 같음). chart null(시간 없음)이면 표도 없어야 한다. */
export function sheetChartProblems(sheet: readonly string[], chart: ZiweiChart | null): string[] {
  const rows = sheetChartRows(sheet);
  if (!chart) return rows ? [`결과지에 명반 표가 있는데 엔진 명반이 없다(시간 없음)`] : [];
  if (!rows) return ["결과지에 명반 표가 없는데 엔진 명반이 있다"];
  const out: string[] = [];
  if (rows.length !== chart.palaces.length) out.push(`줄 수 ${rows.length} ≠ 엔진 ${chart.palaces.length}`);
  chart.palaces.forEach((p, i) => {
    const r = rows[i]; if (!r) return;
    const want = { palace: PALACE_NAMES[p.id].ko, body: p.isBody, branch: p.branch, majors: p.majors.map(starKo).join(" · ") || "—",
      mutagens: chart.mutagens.filter(x => x.palace === p.id).map(x => `${mutagenKo(x.mutagen)}(${starKo(x.star)})`).join(" · ") || "—" };
    for (const k of ["palace", "body", "branch", "majors", "mutagens"] as const) if (String(r[k]) !== String(want[k])) out.push(`${i + 1}째 줄 ${k}: 결과지 ${r[k]} ≠ 엔진 ${want[k]}`);
  });
  const life = chart.palaces.find(p => p.id === "myeong")!;
  if (life.branch !== chart.lifePalace.branch) out.push(`명궁 지지 ${life.branch} ≠ 엔진 lifePalace ${chart.lifePalace.branch}`);
  return out;
}

// ---------- 신년 쪽 쉬운 이름표(INT-3 — INT-2 결정 ⑨ · G2) ----------
/** 그해 사화 쉬운 이름 — 신년 책은 이 한 곳에서 읽는다(시간 있음 · 없음 두 갈래 같게, 「칸」 낱말 없음). 엔진 이름표(ids MUTAGEN_NAMES.easy)는 그대로. */
export const ANNUAL_MUTAGEN_EASY: Readonly<Record<MutagenId, string>> = { rok: "술술 풀림", gwon: "힘이 붙음", gwa: "이름이 남", gi: "마음이 오래 머묾" };
/**
 * 열두 궁 쉬운 뜻 — 신년 책 표(3장 네 별 표 · 유년 명궁 줄)와 브리프 계산 값이 읽는다. easy = 짧은 이름, hint = 그 칸이 보는 것(쉬운 말 — 본문에 더하지 못하면 표에만).
 * 자녀궁은 자녀가 있다는 뜻이 아니다(어느 책에도 자녀 정보가 없다 — 사실 대조 규칙 7이 자녀 단정 문장을 막는다): 내가 키우고 돌보는 것(후배 · 작업물 · 키우는 일).
 */
export const ANNUAL_PALACE_EASY: Readonly<Record<PalaceId, { readonly easy: string; readonly hint: string }>> = {
  myeong: { easy: "나", hint: "내 모습 · 태도" },
  hyeongje: { easy: "곁의 동료", hint: "형제 · 가까운 또래" },
  bucheo: { easy: "짝", hint: "가까운 한 사람" },
  janyeo: { easy: "내가 키우고 돌보는 것", hint: "후배 · 작업물 · 키우는 일" },
  jaebaek: { easy: "돈", hint: "벌고 쓰는 흐름" },
  jilaek: { easy: "컨디션 리듬", hint: "몸 · 쉼" },
  cheoni: { easy: "바깥 무대", hint: "이동 · 밖에서 만나는 일" },
  nobok: { easy: "어울리는 사람들", hint: "친구 · 모임 · 동료" },
  gwanrok: { easy: "일", hint: "맡은 일 · 자리" },
  jeontaek: { easy: "터전", hint: "집 · 머무는 곳" },
  bokdeok: { easy: "마음 쉼터", hint: "즐거움 · 취미" },
  bumo: { easy: "윗사람", hint: "부모 · 선배 · 기관" },
};

// ---------- 화면 값 ----------
export type ZiweiRow = {
  /** mutagenEasy = 신년 쪽 쉬운 이름(ANNUAL_MUTAGEN_EASY). */
  readonly mutagen: MutagenId; readonly mutagenKo: string; readonly mutagenEasy: string;
  readonly star: StarId; readonly starKo: string;
  /** 떨어진 궁(시간 없음이면 null) · 그 궁의 쉬운 이름 · 그 칸이 보는 것(ANNUAL_PALACE_EASY) · 영역(없으면 null). */
  readonly palace: PalaceId | null; readonly palaceKo: string | null; readonly palaceEasy: string | null; readonly palaceHint: string | null; readonly branch: Branch | null; readonly area: AreaId | null;
};
export type ZiweiView = {
  readonly year: number; readonly stem: Stem; readonly branch: Branch; readonly hasChart: boolean;
  readonly rows: readonly ZiweiRow[];
  /** 유년 명궁(시간 있음만). */
  readonly life: { readonly palace: PalaceId; readonly ko: string; readonly easy: string; readonly hint: string; readonly branch: Branch; readonly majors: readonly string[] } | null;
  readonly chart: AnnualZiweiChart | null;
  readonly basis: AnnualZiwei["basis"];
};
export function ziweiViewOf(z: AnnualZiwei): ZiweiView {
  if (!isAnnualZiwei(z)) throw new Error("저장된 자미 값 꼴이 아님");
  const rows = z.mutagens.map(m => ({
    mutagen: m.mutagen, mutagenKo: mutagenKo(m.mutagen), mutagenEasy: ANNUAL_MUTAGEN_EASY[m.mutagen], star: m.star, starKo: starKo(m.star),
    palace: m.palace, palaceKo: m.palace ? PALACE_NAMES[m.palace].ko : null, palaceEasy: m.palace ? ANNUAL_PALACE_EASY[m.palace].easy : null, palaceHint: m.palace ? ANNUAL_PALACE_EASY[m.palace].hint : null,
    branch: m.branch, area: m.palace ? PALACE_AREA[m.palace] : null,
  }));
  const c = z.chart, lp = c ? c.palaces.find(p => p.id === c.lifePalace)! : null;
  return {
    year: z.year, stem: z.stem, branch: z.branch, hasChart: z.hasChart, rows,
    life: c && lp ? { palace: c.lifePalace, ko: PALACE_NAMES[c.lifePalace].ko, easy: ANNUAL_PALACE_EASY[c.lifePalace].easy, hint: ANNUAL_PALACE_EASY[c.lifePalace].hint, branch: c.lifeBranch, majors: lp.majors.map(starKo) } : null,
    chart: c, basis: z.basis,
  };
}
/** 엔진 주성 14(사전 감사 · 시험). */
export const ZIWEI_MAJORS: readonly MajorStarId[] = MAJOR_STARS;
