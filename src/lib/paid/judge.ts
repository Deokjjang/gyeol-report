/**
 * paid v1 교차 판정(코드가 정한다 — SPEC §2 · §12, S2 결정 2 · 2c · 3).
 * 렌즈 값(축마다 + / − / 중간):
 *  - 측정-나 · 측정-남: measure/read.ts(5구간 극, 남은 답 5개 이상 · 친구끼리 갈리지 않을 때만).
 *  - MBTI: 글자 축은 글자, 글자 없는 축은 fusion · 자미 MBTI 규칙이 가리키는 극(규칙끼리 반대면 중간).
 *  - 명리 · 자미: 카드 태그 가중합 ÷ 가중치 합(세기 강 1 · 중 0.6 · 약 0.3, |태그| ≥ 0.3인 카드만) → |값| ≥ 0.4면 극.
 * 판정: 중간인 렌즈만 빼고 극 렌즈가 2개 이상이면 일치 / 갈림, 하나면 단독. 나와 남의 차이(20점)는 따로(갈림에 남 렌즈가 끼면 그 판정에 붙인다).
 * 「확실한 결」 순위 = 출처 묶음 수(자기보고 = 측정-나 + MBTI · 남 · 명리 · 자미). 자기보고만 같은 쪽이면 selfReportOnly.
 * 규칙(fusion · 자미 MBTI)은 판정과 같은 쪽일 때만 근거로 붙인다. 명리 ↔ MBTI(대응표 보충 2026-11-30): 그 특징에 이 유형의 fusion 규칙이 있으면 fusion만,
 * 없으면 그 항목의 mbtiLinks(대상 = 이 유형, 공명/긴장, why)를 쓴다 — 차원은 그 항목 dimensionTags 중 |값|이 가장 큰 것, 공명/긴장 → 극 규칙은 fusion과 같다. 명리 ↔ 자미 태그 연결(대응표 보충 2026-11-30, S2 답 3 수정): 측정 면 없는 축에서는 MBTI가 규칙으로 끼거나, 명리 · 자미 둘 다 |값| ≥ 0.5일 때만 두 렌즈를 쓴다.
 * 규칙 없이 두 태그만으로 이은 판정은 tagOnly — 작가는 「두 체계가 같은 쪽/다른 쪽을 가리킨다」까지만 쓴다(잇는 이유 문장 없음).
 */
import type { FusionRule } from "@/data/knowledge-v5/schema";
import { MEASURE_AXES, DIM_ONLY, axisOfDim, type Axis } from "./crosswalk";
import { FACET_TEXT, type FacetId } from "./measure/snapshot";
import { againstBaseline } from "./mbtiBaseline";
import type { MeasureReading } from "./measure/read";
import { STRENGTH_WEIGHT, type CardDraft, type Lens } from "./cards/types";

export const TAG_MIN = 0.3;
export const NET_POLE = 0.4;
/** 측정 면 없는 축에서 명리 ↔ 자미 태그만으로 판정할 때의 문턱(둘 다). */
export const TAG_LINK_MIN = 0.5;
export type Pole = "+" | "-" | "mid";
export type LensReading = { readonly lens: Lens; readonly pole: Pole; readonly value: number; readonly cards: readonly string[] };
export type RuleRef = { readonly id: string; readonly source: "fusion" | "mbtiLink" | "ziwei-mbti"; readonly kind: "resonance" | "tension"; readonly why: string; readonly scene?: string };
export type Judgement = {
  readonly id: string;
  readonly kind: "agree" | "split" | "gap" | "solo";
  readonly axis: string;
  readonly axisName: string;
  readonly poleText: { readonly "+": string; readonly "-": string };
  /** 판정에 든 극 렌즈. */
  readonly lenses: readonly LensReading[];
  /** 값은 있으나 중간이라 뺀 렌즈 — 작가는 이 렌즈가 같은/다른 말을 한다고 쓰지 않는다. */
  readonly quiet: readonly Lens[];
  /** 출처 묶음 수(2c). */
  readonly groups: number;
  readonly selfReportOnly: boolean;
  readonly rules: readonly RuleRef[];
  readonly gap?: { readonly facet: FacetId; readonly self: number; readonly others: number; readonly othersHigher: boolean };
  /** 명리 ↔ 자미 태그만으로 이은 판정(규칙 · 측정 없음) — 같은/다른 쪽을 가리킨다까지만. */
  readonly tagOnly?: boolean;
  readonly friendsSplit?: boolean;
};

const GROUP: Readonly<Record<Lens, string>> = { measureSelf: "self", mbti: "self", measureOthers: "others", myeongri: "myeongri", ziwei: "ziwei" };
const sign = (x: number) => (x > 0 ? 1 : x < 0 ? -1 : 0);
const poleOfNet = (net: number): Pole => (Math.abs(net) >= NET_POLE ? (net > 0 ? "+" : "-") : "mid");

/** 명리 · 자미 렌즈: 태그 가중합. 받쳐 주는 카드(극과 같은 쪽, 큰 것부터 둘). */
export function tagReading(lens: Lens, drafts: readonly CardDraft[], dim: string, dimSign: 1 | -1): LensReading | null {
  const xs = drafts.filter(c => c.lens === lens && Math.abs(c.tags[dim] ?? 0) >= TAG_MIN);
  if (!xs.length) return null;
  const w = xs.reduce((a, c) => a + STRENGTH_WEIGHT[c.strength], 0);
  const net = (xs.reduce((a, c) => a + STRENGTH_WEIGHT[c.strength] * c.tags[dim], 0) / w) * dimSign;
  const pole = poleOfNet(net);
  const support = pole === "mid" ? [] : xs.filter(c => sign(c.tags[dim] * dimSign) === (pole === "+" ? 1 : -1))
    .sort((a, b) => STRENGTH_WEIGHT[b.strength] * Math.abs(b.tags[dim]) - STRENGTH_WEIGHT[a.strength] * Math.abs(a.tags[dim])).map(c => c.key);
  return { lens, pole, value: Math.round(net * 100) / 100, cards: support };
}

export type JudgeInput = {
  readonly measure: MeasureReading | null;
  readonly mbti: string | null;
  readonly drafts: readonly CardDraft[];
  /** 명리 특징 id → fusion 규칙(지식 DB). */
  readonly fusion: ReadonlyMap<string, readonly FusionRule[]>;
  /** 명리 특징 id → 그 항목의 mbtiLinks(fusion이 없을 때만 쓴다). */
  readonly mbtiLinks: ReadonlyMap<string, readonly { readonly target: string; readonly kind: string; readonly why: string }[]>;
  /** 자미 주성 id:유형 → 규칙(명궁 주성만). */
  readonly ziweiMbti: ReadonlyMap<string, { readonly id: string; readonly kind: string; readonly dimension: string; readonly why: string; readonly scene?: { readonly text: string } }>;
  /** 행동 차원 극 이름(온톨로지 plus · minus label). */
  readonly dimPoles: ReadonlyMap<string, { readonly name: string; readonly plus: string; readonly minus: string }>;
};

/** 명리 카드 하나의 MBTI 규칙(이 유형): fusion이 있으면 fusion만, 없으면 mbtiLinks(차원 = |태그|가 가장 큰 것). */
export function myeongriRules(inp: Pick<JudgeInput, "fusion" | "mbtiLinks" | "mbti">, c: Pick<CardDraft, "key" | "tags">): (RuleRef & { readonly dimension: string })[] {
  if (!inp.mbti) return [];
  const fusion = (inp.fusion.get(c.key) ?? []).filter(r => r.mbtiTarget === inp.mbti && (r.kind === "resonance" || r.kind === "tension"));
  if (fusion.length) return fusion.filter(r => r.dimension).map(r => ({ id: r.id, source: "fusion" as const, kind: r.kind as "resonance" | "tension", why: r.why, ...(r.scene ? { scene: r.scene.broad ?? r.scene.text } : {}), dimension: r.dimension as string }));
  const links = (inp.mbtiLinks.get(c.key) ?? []).filter(l => l.target === inp.mbti && (l.kind === "resonance" || l.kind === "tension"));
  const top = Object.entries(c.tags).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]) || a[0].localeCompare(b[0]))[0]?.[0];
  if (!links.length || !top) return [];
  return links.map((l, i) => ({ id: `mbtiLink:${c.key}:${l.target}:${i}`, source: "mbtiLink" as const, kind: l.kind as "resonance" | "tension", why: l.why, dimension: top }));
}

/** MBTI 규칙들이 이 차원에서 가리키는 극(렌즈 값과 같은 쪽 특징만). 규칙끼리 반대면 중간. */
function ruleMbti(inp: JudgeInput, dim: string, dimSign: 1 | -1, my: LensReading | null, zw: LensReading | null): { reading: LensReading | null; rules: RuleRef[] } {
  if (!inp.mbti) return { reading: null, rules: [] };
  const implied: { pole: 1 | -1; rule: RuleRef }[] = [];
  const from = (lensReading: LensReading | null, lens: Lens) => {
    if (!lensReading || lensReading.pole === "mid") return;
    const lp = lensReading.pole === "+" ? 1 : -1;
    for (const c of inp.drafts.filter(d => d.lens === lens && Math.abs(d.tags[dim] ?? 0) >= TAG_MIN && sign(d.tags[dim] * dimSign) === lp)) {
      const rules = lens === "myeongri"
        ? myeongriRules(inp, c).filter(r => r.dimension === dim).map(({ dimension: _d, ...r }) => { void _d; return r; })
        : (() => { const r = inp.ziweiMbti.get(`${String(c.basis.star)}:${inp.mbti}`); return r && r.dimension === dim && (r.kind === "resonance" || r.kind === "tension") ? [{ id: r.id, source: "ziwei-mbti" as const, kind: r.kind as "resonance" | "tension", why: r.why, ...(r.scene ? { scene: r.scene.text } : {}) }] : []; })();
      // K4(S4-r4 답): 규칙이 가리키는 MBTI 극이 유형 기본 결과 반대면 쓰지 않는다(mbtiBaseline.ts).
      for (const rule of rules) { const pole = (rule.kind === "resonance" ? lp : -lp) as 1 | -1; if (!againstBaseline(inp.mbti ?? "", dim, pole)) implied.push({ pole, rule }); }
    }
  };
  from(my, "myeongri"); from(zw, "ziwei");
  if (!implied.length) return { reading: null, rules: [] };
  const poles = new Set(implied.map(x => x.pole));
  const pole: Pole = poles.size > 1 ? "mid" : implied[0].pole === 1 ? "+" : "-";
  return { reading: { lens: "mbti", pole, value: implied[0].pole, cards: [inp.mbti] }, rules: pole === "mid" ? [] : implied.map(x => x.rule) };
}

export function judge(inp: JudgeInput): Judgement[] {
  const out: Omit<Judgement, "id">[] = [];
  const axes: Axis[] = [...MEASURE_AXES, ...DIM_ONLY.map(d => axisOfDim(d)!)];
  for (const ax of axes) {
    const readings: LensReading[] = [];
    let friendsSplit = false;
    if (ax.facet && inp.measure) {
      const f = inp.measure.facets[ax.facet];
      if (f.self) readings.push({ lens: "measureSelf", pole: f.self.pole, value: f.self.pct, cards: [`facet:${ax.facet}`] });
      if (f.others) readings.push({ lens: "measureOthers", pole: f.others.pole, value: f.others.pct, cards: [`facet:${ax.facet}:others`] });
      friendsSplit = f.friendsSplit;
    }
    const my = ax.dim ? tagReading("myeongri", inp.drafts, ax.dim, ax.dimSign ?? 1) : null;
    const zw = ax.dim ? tagReading("ziwei", inp.drafts, ax.dim, ax.dimSign ?? 1) : null;
    let rules: RuleRef[] = [];
    if (ax.mbti && inp.mbti) readings.push({ lens: "mbti", pole: inp.mbti.includes(ax.mbti.plus) ? "+" : "-", value: inp.mbti.includes(ax.mbti.plus) ? 1 : -1, cards: [inp.mbti] });
    else if (ax.dim) { const r = ruleMbti(inp, ax.dim, ax.dimSign ?? 1, my, zw); if (r.reading) readings.push(r.reading); rules = r.rules; }
    const measureLinked = Boolean(ax.facet);
    // 행동 차원 축(측정 면 없음): MBTI가 규칙으로 끼거나, 명리 · 자미 둘 다 |값| ≥ 0.5일 때만 두 렌즈를 쓴다(대응표 보충).
    const mbtiIn = readings.some(r => r.lens === "mbti" && r.pole !== "mid");
    const tagLink = !measureLinked && !mbtiIn && my !== null && zw !== null && Math.abs(my.value) >= TAG_LINK_MIN && Math.abs(zw.value) >= TAG_LINK_MIN;
    if (my && (measureLinked || mbtiIn || tagLink)) readings.push(my);
    if (zw && (measureLinked || mbtiIn || tagLink)) readings.push(zw);
    const P = readings.filter(r => r.pole !== "mid"), quiet = readings.filter(r => r.pole === "mid").map(r => r.lens);
    if (!P.length) continue;
    const poleText = ax.facet ? { "+": FACET_TEXT[ax.facet].high, "-": FACET_TEXT[ax.facet].low } : { "+": inp.dimPoles.get(ax.dim!)?.plus ?? "+", "-": inp.dimPoles.get(ax.dim!)?.minus ?? "-" };
    const kind = P.length === 1 ? "solo" : new Set(P.map(r => r.pole)).size === 1 ? "agree" : "split";
    // 규칙 근거: 글자 축이면 명리 · 자미와 MBTI의 관계(같은 쪽 = 공명, 반대 = 긴장)와 같은 규칙만.
    if (ax.mbti && ax.dim && inp.mbti && kind !== "solo") {
      const mbtiPole = P.find(r => r.lens === "mbti")?.pole;
      for (const lr of P.filter(r => r.lens === "myeongri" || r.lens === "ziwei")) {
        const want = lr.pole === mbtiPole ? "resonance" : "tension";
        for (const key of lr.cards) {
          const c = lr.lens === "myeongri" ? inp.drafts.find(d => d.key === key) : undefined;
          if (c) for (const { dimension, ...r } of myeongriRules(inp, c)) if (dimension === ax.dim && r.kind === want) rules.push(r);
        }
      }
    }
    const groups = new Set(P.map(r => GROUP[r.lens])).size;
    out.push({ kind, axis: ax.id, axisName: ax.facet ? ax.name : inp.dimPoles.get(ax.dim!)?.name ?? ax.name, poleText, lenses: P, quiet, groups, selfReportOnly: kind === "agree" && groups === 1 && P.every(r => GROUP[r.lens] === "self"), rules: dedupe(rules), ...(friendsSplit ? { friendsSplit } : {}), ...(tagLink ? { tagOnly: true } : {}) });
  }
  // 나와 남의 차이(20점): 갈림에 남 렌즈가 끼어 있으면 그 판정에 붙이고, 아니면 따로 하나.
  if (inp.measure) for (const f of Object.values(inp.measure.facets)) {
    if (!f.gap || !f.self || !f.others) continue;
    const gap = { facet: f.facet, self: f.self.pct, others: f.others.pct, othersHigher: f.gap.othersHigher };
    const host = out.findIndex(j => j.kind === "split" && j.axis === f.facet && j.lenses.some(l => l.lens === "measureOthers"));
    if (host >= 0) { out[host] = { ...out[host], gap }; continue; }
    out.push({ kind: "gap", axis: f.facet, axisName: FACET_TEXT[f.facet].name, poleText: { "+": FACET_TEXT[f.facet].high, "-": FACET_TEXT[f.facet].low },
      lenses: [{ lens: "measureSelf", pole: f.self.pole, value: f.self.pct, cards: [`facet:${f.facet}`] }, { lens: "measureOthers", pole: f.others.pole, value: f.others.pct, cards: [`facet:${f.facet}:others`] }],
      quiet: [], groups: 2, selfReportOnly: false, rules: [], gap });
  }
  // 남 렌즈 하나뿐인 단독은 같은 면의 나와 남 차이가 이미 말한다(겹침 제거).
  const gapFacets = new Set(out.filter(j => j.kind === "gap" || j.gap).map(j => j.axis));
  for (let i = out.length - 1; i >= 0; i--) if (out[i].kind === "solo" && out[i].lenses[0].lens === "measureOthers" && gapFacets.has(out[i].axis)) out.splice(i, 1);
  const rank = (j: Omit<Judgement, "id">) => ({ agree: 0, split: 1, gap: 2, solo: 3 })[j.kind] * 100 - j.groups * 10 - j.lenses.length;
  return out.sort((a, b) => rank(a) - rank(b) || a.axis.localeCompare(b.axis)).map((j, i) => ({ id: `j${i + 1}`, ...j }));
}
const dedupe = (rs: readonly RuleRef[]) => [...new Map(rs.map(r => [r.id, r])).values()];
