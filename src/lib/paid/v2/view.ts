/**
 * 유료 책 v2 화면 값(R-1 시안) — 저장된 책 한 권(p37c 꼴) + 글 칸(slots) → 화면이 그리는 값. 순수 함수, 서버에서만 부른다(DB · 외부 호출 0).
 * 수치 · 표 · 그림 · 확신도 · 근거 칩은 모두 여기서 계산값으로 만든다(PAID-REDESIGN-01 2.2 · 3.4 「꾸며 낸 그래프는 없다」).
 *  - 측정: evidencePacket.snapshot → measure/read.ts readSnapshot · leanPct · leanBand(무료 · 유료와 같은 반올림 · 구간)
 *  - 원국 · 십성 · 지장간 · 운성: engines.saju.pillars → saju/tenGods getTenGod · constants HIDDEN_STEMS · detections getTwelveStage(엔진 그대로)
 *  - 대운 · 명반: draft.sheet(코드 표)의 원문 줄(한자 독음을 붙이기 전 값) · MBTI 글자 축: crosswalk.ts MEASURE_AXES × 측정
 *  - 확신도 · 근거 칩: evidencePacket.judgements · cards → confidence.ts
 */
import { readSnapshot, leanPct, leanBand, type MeasureReading } from "../measure/read";
import { FACET_IDS, FACET_TEXT, WORDS, type FacetId, type SnapshotRecord } from "../measure/snapshot";
import { MEASURE_AXES } from "../crosswalk";
import type { Judgement } from "../judge";
import type { Lens } from "../cards/types";
import { getTenGod } from "../../saju/tenGods";
import { HIDDEN_STEMS, STEM_ELEMENT, BRANCH_MAIN_ELEMENT } from "../../saju/constants";
import { getTwelveStage } from "../../saju/detections/twelveStages";
import type { EarthlyBranch, HeavenlyStem } from "../../saju/types";
import { STAGE_HAN } from "../../factsheet/aliases";
import { heavenlyStemDisplays, earthlyBranchDisplays } from "../../report-tables/displayDictionaries";
import { PALACE_NAMES, PALACES, type PalaceId } from "../../ziwei/ids";
import { hash32 } from "../../mirror/hash";
import { MAIN_QUESTIONS } from "../../../data/mirror/questions";
import { confidenceOf, matrixRow, SIGHTS, SIGHT_OF, SIGHT_NAME, type Confidence, type ConfidenceLevel, type MatrixMark, type Sight } from "./confidence";
import type { BookSlots } from "./slots";
import type { Element } from "./tokens";

/** 저장된 책에서 읽는 것만(StoredBook 전체 타입에 묶지 않는다). */
export type StoredBookLike = {
  readonly id: string; readonly createdAtIso?: string;
  readonly draft: { readonly title: string; readonly callName: string; readonly sheet: readonly string[] };
  readonly evidencePacket: {
    readonly snapshot: SnapshotRecord;
    readonly judgements: readonly Judgement[];
    readonly cards: readonly EvidenceCardLike[];
    readonly engines: { readonly saju: { readonly pillars: Record<"year" | "month" | "day" | "hour", { readonly stem: string; readonly branch: string } | null> } };
    readonly person: { readonly mbti: string | null; readonly callName: string };
    readonly time: { readonly chartLines: readonly string[] };
  };
};
export type EvidenceCardLike = { readonly id: string; readonly key: string; readonly lens: Lens; readonly name: string; readonly where?: string; readonly basis?: Record<string, unknown> };

const KO_STEM = heavenlyStemDisplays as Readonly<Record<string, { readonly ko: string }>>;
const KO_BRANCH = earthlyBranchDisplays as Readonly<Record<string, { readonly ko: string }>>;
const EL: Readonly<Record<string, Element>> = { WOOD: "wood", FIRE: "fire", EARTH: "earth", METAL: "metal", WATER: "water" };
const TEN_KO: Readonly<Record<string, string>> = { 比肩: "비견", 劫財: "겁재", 食神: "식신", 傷官: "상관", 偏財: "편재", 正財: "정재", 偏官: "편관", 正官: "정관", 偏印: "편인", 正印: "정인" };
const stripParen = (s: string) => s.replace(/\s*\([^)]*\)/g, "").trim();
const ganjiKo = (g: string) => [...g].map(c => KO_STEM[c]?.ko ?? KO_BRANCH[c]?.ko ?? c).join("");

// ---------- 근거 칩(2.2: 코드가 계획 · 판정에서) ----------
export type EvidenceChip = { readonly sight: Sight; readonly text: string; readonly where: readonly string[] };
/** 판정 하나의 시선마다 칩 한 줄: 측정 「나 87% · 친구들 89%」, 명리 「장성살 · 을목」, 자미 「명궁 천동 · 우필」, MBTI 「ENFP의 E」. */
export function evidenceChips(j: Judgement, cards: ReadonlyMap<string, EvidenceCardLike>, mbti: string | null, sights: readonly Sight[] = SIGHTS): EvidenceChip[] {
  const out: EvidenceChip[] = [];
  for (const s of sights) {
    const lenses = j.lenses.filter(l => SIGHT_OF[l.lens] === s);
    if (!lenses.length) continue;
    const cs = lenses.flatMap(l => l.cards.map(id => cards.get(id)).filter((c): c is EvidenceCardLike => !!c));
    const where = cs.map(c => c.where).filter((w): w is string => !!w);
    if (s === "measure") {
      const pct = (lens: Lens) => { const c = cs.find(x => x.lens === lens); const p = c?.basis?.pct; return typeof p === "number" ? p : c ? Number(/(\d+)%/.exec(c.name)?.[1]) : null; };
      const me = pct("measureSelf"), fr = pct("measureOthers");
      out.push({ sight: s, text: [me !== null ? `나 ${me}%` : null, fr !== null ? `친구들 ${fr}%` : null].filter(Boolean).join(" · "), where });
    } else if (s === "mbti") {
      const axis = MEASURE_AXES.find(a => a.name === j.axisName && a.mbti), pole = lenses[0].pole;
      const letter = axis?.mbti ? (pole === "+" ? axis.mbti.plus : pole === "-" ? axis.mbti.minus : null) : null;
      out.push({ sight: s, text: mbti ? (letter && mbti.includes(letter) ? `${mbti}의 ${letter}` : mbti) : "MBTI", where });
    } else {
      const names = cs.map(c => stripParen(c.name));
      // 자미는 첫 카드가 명궁 별이면 「명궁」을 앞에 붙인다(캔버스 「명궁 천동 · 우필」 — 다른 궁은 별 이름만).
      const head = s === "ziwei" && cs[0]?.basis?.palace === "myeong" ? `${PALACE_NAMES.myeong.ko} ` : "";
      out.push({ sight: s, text: `${head}${[...new Set(names)].join(" · ")}`, where });
    }
  }
  return out;
}

// ---------- 화면 값 ----------
export type MeasureSide = { readonly facet: FacetId; readonly side: "+" | "-"; readonly name: string; readonly desc: string; readonly me: number; readonly friend: number | null };
export type Pillar = {
  readonly key: "hour" | "day" | "month" | "year"; readonly label: string; readonly me: boolean;
  readonly stem: string; readonly stemKo: string; readonly stemEl: Element; readonly branch: string; readonly branchKo: string; readonly branchEl: Element;
  readonly topGod: string; readonly botGod: string; readonly hidden: readonly string[]; readonly stage: string;
};
export type DayunTile = { readonly ganji: string; readonly ko: string; readonly from: string; readonly to: string; readonly now: boolean };
export type Palace = { readonly id: PalaceId; readonly name: string; readonly easy: string; readonly branch: string; readonly branchKo: string; readonly stars: string; readonly hwa: { readonly kind: "rok" | "gwon" | "gwa" | "gi"; readonly label: string } | null; readonly body: boolean; readonly role: "life" | "tri" | "other" };
export type MbtiLetter = { readonly letter: string; readonly word: string; readonly me: number; readonly fr: number | null };

export type BookV2View = {
  readonly id: string; readonly seed: number; readonly callName: string; readonly title: string;
  readonly slots: BookSlots;
  readonly conf: Readonly<Record<string, Confidence & { readonly chips: readonly EvidenceChip[]; readonly axisName: string }>>;
  readonly top3: readonly { readonly name: string; readonly pct: number }[];
  readonly gap: { readonly facet: FacetId; readonly name: string; readonly me: number; readonly meSide: string; readonly fr: number; readonly frSide: string; readonly people: number } | null;
  readonly rings: readonly MeasureSide[];
  readonly rows: readonly MeasureSide[];
  readonly balanced: readonly string[];
  readonly gapNote: string | null;
  readonly pillars: readonly Pillar[];
  readonly elements: readonly { readonly el: Element; readonly ko: string; readonly n: number; readonly word: string }[];
  readonly chartLine: string | null;
  readonly dayun: readonly DayunTile[];
  readonly palaces: readonly Palace[];
  readonly mbti: { readonly type: string | null; readonly letters: readonly MbtiLetter[]; readonly same: string | null };
  readonly matrix: readonly { readonly label: string; readonly marks: Readonly<Record<Sight, MatrixMark>> }[];
  readonly words: { readonly self: readonly string[]; readonly friends: readonly { readonly word: string; readonly count: number; readonly mine: boolean }[]; readonly people: number };
  readonly made: { readonly questions: number; readonly people: number; readonly mbti: string | null; readonly counts: Readonly<Partial<Record<ConfidenceLevel, number>>>; readonly judgements: number };
};

const SIDE_TEXT = (f: FacetId, side: "+" | "-") => (side === "+" ? FACET_TEXT[f].high : FACET_TEXT[f].low);
function sideOf(m: MeasureReading, f: FacetId, names: Readonly<Record<string, string>>): MeasureSide | null {
  const r = m.facets[f]; if (!r.self) return null;
  const side: "+" | "-" = Math.round(r.self.pct) >= 50 ? "+" : "-";
  const friend = r.others ? (side === "+" ? Math.round(r.others.pct) : 100 - Math.round(r.others.pct)) : null;
  return { facet: f, side, name: names[`${f}:${side}`] ?? FACET_TEXT[f].name, desc: SIDE_TEXT(f, side), me: leanPct(r.self.pct), friend };
}

const HWA: Readonly<Record<string, "rok" | "gwon" | "gwa" | "gi">> = { 화록: "rok", 화권: "gwon", 화과: "gwa", 화기: "gi" };
const HWA_SHORT: Readonly<Record<string, string>> = { rok: "록", gwon: "권", gwa: "과", gi: "기" };
const PALACE_BY_KO = new Map(PALACES.map(p => [PALACE_NAMES[p].ko, p] as const));
const BRANCHES = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];

/** 명반(draft.sheet 「명반」 표: 궁 · 지지 · 주성 · 생년 사화). 원문 줄을 읽는다(한자 독음을 붙이기 전 값). 삼방사정 = 명궁에서 ±4 · 6 지지. */
function palacesOf(sheet: readonly string[]): Palace[] {
  const start = sheet.findIndex(l => /^###\s.*명반/.test(l));
  if (start < 0) return [];
  const rows: string[][] = [];
  for (const line of sheet.slice(start + 1)) {
    if (/^###?\s/.test(line)) break;
    const t = line.trim();
    if (!t.startsWith("|") || /^\|\s*-{3}/.test(t)) continue;
    rows.push(t.replace(/^\|/, "").replace(/\|$/, "").split("|").map(c => c.trim()));
  }
  const body = rows.slice(1);
  const life = body.find(r => r[0].startsWith("명궁"))?.[1] ?? null;
  const li = life ? BRANCHES.indexOf(life) : -1;
  const tri = new Set(li < 0 ? [] : [4, 6, 8].map(k => BRANCHES[(li + k) % 12]));
  return body.flatMap(r => {
    const names = r[0].split(" · "), id = PALACE_BY_KO.get(names[0]);
    if (!id) return [];
    const hm = /^(화록|화권|화과|화기)\(([^)]+)\)$/.exec(r[3] ?? "");
    const hwa = hm ? { kind: HWA[hm[1]], label: `${HWA_SHORT[HWA[hm[1]]]} · ${hm[2]}` } : null;
    return [{ id, name: id === "myeong" ? PALACE_NAMES[id].ko : PALACE_NAMES[id].ko.replace(/궁$/, ""), easy: PALACE_NAMES[id].easy, branch: r[1], branchKo: KO_BRANCH[r[1]]?.ko ?? "", stars: r[2] === "—" ? "" : r[2],
      hwa, body: names.includes("신궁"), role: id === "myeong" ? "life" as const : tri.has(r[1]) ? "tri" as const : "other" as const }];
  });
}

export function buildBookV2View(book: StoredBookLike, slots: BookSlots): BookV2View {
  const ep = book.evidencePacket, cards = new Map(ep.cards.map(c => [c.id, c] as const)), mbti = ep.person.mbti;
  const m = readSnapshot(ep.snapshot);
  const judgements = new Map(ep.judgements.map(j => [j.id, j] as const));

  const conf: Record<string, BookV2View["conf"][string]> = {};
  for (const j of ep.judgements) conf[j.id] = { ...confidenceOf(j), axisName: j.axisName, chips: evidenceChips(j, cards, mbti) };

  // 하이라이트 01: 강 · 중 확신 판정 중 측정 면이 있는 앞 셋 → 그 면의 내 %(큰 순).
  const facetOfAxis = (name: string) => MEASURE_AXES.find(a => a.name === name)?.facet as FacetId | undefined;
  const top3 = ep.judgements.filter(j => j.kind === "agree" && conf[j.id].level !== "solo").map(j => facetOfAxis(j.axisName)).filter((f): f is FacetId => !!f && !!m.facets[f].self)
    .slice(0, 3).map(f => ({ name: FACET_TEXT[f].name, pct: leanPct(m.facets[f].self!.pct) })).sort((a, b) => b.pct - a.pct);

  const gapJ = ep.judgements.find(j => j.kind === "gap" && j.gap);
  const gap = gapJ?.gap ? (() => {
    const f = gapJ.gap.facet, r = m.facets[f], me = Math.round(r.self!.pct), fr = Math.round(r.others!.pct);
    const sideName = (p: number) => (leanBand(p) === "balance" ? "균형" : p >= 50 ? FACET_TEXT[f].high : FACET_TEXT[f].low);
    return { facet: f, name: FACET_TEXT[f].name, me, meSide: sideName(me), fr, frSide: sideName(fr), people: m.people };
  })() : null;

  const sides = FACET_IDS.map(f => sideOf(m, f, slots.sheet.sideNames)).filter((x): x is MeasureSide => !!x);
  const band = (s: MeasureSide) => leanBand(s.side === "+" ? s.me : 100 - s.me);
  const byPct = (a: MeasureSide, b: MeasureSide) => b.me - a.me;
  const rings = sides.filter(s => band(s) === "clear").sort(byPct);
  const rows = sides.filter(s => band(s) === "slight").sort(byPct);
  const balanced = sides.filter(s => band(s) === "balance").map(s => FACET_TEXT[s.facet].name);
  const gapNote = gap ? `${gap.name}만 크게 갈렸어요. 나는 ${gap.meSide}(${gap.me}%), 친구들은 「${gap.frSide}」 ${gap.fr}%` : null;

  // 만세력: 시 · 일 · 월 · 연(캔버스 순서), 일간 기준 십성 · 지장간 · 운성(엔진 함수 그대로).
  const P = ep.engines.saju.pillars, day = P.day!.stem as HeavenlyStem;
  const LABEL = { hour: "시주", day: "일주 · 나", month: "월주", year: "연주" } as const;
  const pillars: Pillar[] = (["hour", "day", "month", "year"] as const).flatMap(k => {
    const p = P[k]; if (!p) return [];
    const stem = p.stem as HeavenlyStem, branch = p.branch as EarthlyBranch, main = HIDDEN_STEMS[branch].find(h => h.kind === "MAIN")!.stem;
    return [{ key: k, label: LABEL[k], me: k === "day", stem, stemKo: KO_STEM[stem].ko, stemEl: EL[STEM_ELEMENT[stem]], branch, branchKo: KO_BRANCH[branch].ko, branchEl: EL[BRANCH_MAIN_ELEMENT[branch]],
      topGod: k === "day" ? "나" : TEN_KO[getTenGod(day, stem)], botGod: TEN_KO[getTenGod(day, main)],
      hidden: HIDDEN_STEMS[branch].map(h => `${h.stem}(${KO_STEM[h.stem].ko})`), stage: STAGE_HAN[getTwelveStage(day, branch)] ?? "" }];
  });
  const count: Record<Element, number> = { wood: 0, fire: 0, earth: 0, metal: 0, water: 0 };
  for (const p of pillars) { count[p.stemEl]++; count[p.branchEl]++; }
  const elements = (["wood", "fire", "earth", "metal", "water"] as const).map(el => {
    const ko = ({ wood: "목", fire: "화", earth: "토", metal: "금", water: "수" } as const)[el];
    return { el, ko, n: count[el], word: slots.sheet.elementWords[ko] ?? "" };
  });

  const rawDayun = book.draft.sheet.find(l => l.startsWith("- 대운: "))?.slice("- 대운: ".length).split(" · ") ?? [];
  const tiles = rawDayun.map(s => { const m2 = /^(\S{2}) (\d{4})\.\d{2}~(\d{4})\.\d{2}(\(지금\))?$/.exec(s.trim()); return m2 ? { ganji: m2[1], ko: ganjiKo(m2[1]), from: m2[2], to: m2[3], now: !!m2[4] } : null; }).filter((x): x is DayunTile => !!x);
  const ni = tiles.findIndex(t => t.now);
  const dayun = ni < 0 ? [] : tiles.slice(Math.max(0, ni - 1), ni + 2);

  const letters: MbtiLetter[] = MEASURE_AXES.filter(a => a.mbti).flatMap(a => {
    const f = a.facet as FacetId, r = m.facets[f]; if (!r.self || !a.mbti) return [];
    const plus = Math.round(r.self.pct) >= 50, letter = plus ? a.mbti.plus : a.mbti.minus;
    const word = slots.sheet.sideNames[`${f}:${plus ? "+" : "-"}`] ?? a.name;
    const me = leanPct(r.self.pct), fr = r.others ? (plus ? Math.round(r.others.pct) : 100 - Math.round(r.others.pct)) : null;
    return [{ letter, word, me, fr }];
  });
  const typeOf = (pick: (f: FacetId) => number | null) => MEASURE_AXES.filter(a => a.mbti).map(a => { const v = pick(a.facet as FacetId); return v === null ? "?" : Math.round(v) >= 50 ? a.mbti!.plus : a.mbti!.minus; });
  const ORDER = ["EI", "SN", "TF", "JP"];
  const asType = (ls: string[]) => ORDER.map(pair => ls.find(l => pair.includes(l)) ?? "?").join("");
  const meType = asType(typeOf(f => m.facets[f].self?.pct ?? null)), frType = asType(typeOf(f => m.facets[f].others?.pct ?? null));
  const same = mbti && meType === mbti && frType === mbti ? `입력한 유형, 내 답, 친구들 답이 모두 ${mbti}예요` : null;

  const matrix = slots.cross.rows.flatMap(r => { const j = judgements.get(r.judgement); return j ? [{ label: r.label, marks: matrixRow(j, r.pole) }] : []; });

  const snap = ep.snapshot.data as { selfWords?: readonly number[]; friendWords?: readonly { word: number; count: number }[]; people?: number };
  const selfWords = (snap.selfWords ?? []).map(i => WORDS[i]).filter(Boolean) as string[];
  const words = { self: selfWords, friends: (snap.friendWords ?? []).map(w => ({ word: WORDS[w.word] as string, count: w.count, mine: (snap.selfWords ?? []).includes(w.word) })).filter(w => w.word), people: m.people };

  const counts: Partial<Record<ConfidenceLevel, number>> = {};
  for (const j of ep.judgements) counts[conf[j.id].level] = (counts[conf[j.id].level] ?? 0) + 1;

  return {
    id: book.id, seed: hash32(book.id), callName: book.draft.callName, title: book.draft.title, slots, conf, top3, gap, rings, rows, balanced, gapNote,
    pillars, elements, chartLine: ep.time.chartLines[0] ?? null, dayun, palaces: palacesOf(book.draft.sheet),
    mbti: { type: mbti, letters, same }, matrix, words,
    made: { questions: MAIN_QUESTIONS.length, people: m.people, mbti, counts, judgements: ep.judgements.length },
  };
}

export { SIGHT_NAME };
