/**
 * INT-5 조합 감사 12갈래(INTERP-01 §10 — 운 × 성향 · MBTI 몫): 성향 기록 없음 · 나만 · 나 + 친구 × MBTI 있음 · 없음 × 출생 시간 있음 · 없음. 호출 0 · 엔진만.
 *  표본 = combo-audit · fill-empty-rate와 같은 합성 출생(1960~2005 · 짝수 번째 시간 있음 · 고정 씨앗) → 엔진 calculateSaju 기둥 · computeZiweiChart 명반(시간 있음만) ·
 *  myeongriOfBirth → computeFortune · annualZiweiOf → 한 사람마다 렌즈 여섯(갈래 셋 × MBTI 있음 · 없음 — MBTI는 16유형을 고르게 돌림) → howPlanOf · buildAnnualBrief(렌즈를 넘김).
 * 잰다(모두 0이어야 하는 것 · 표시만 하는 것):
 *  · 빈칸 0: 브리프 「빈 칸」(재료가 필요한 칸에 단위 0) · 재료 표 16유형 × 묶음 5(annual-mbti 모습 · 쓰는 법) · 16유형 × 영역 6(영역 장면 · 공통 강점 — 결합 쌍 후보) · 일간 10 × 영역 6.
 *  · 같은 결합 문장 되풀이 0: 한 책 안에서 결합 쌍 · 12장 쌍 · 9장 모습 재료가 같은 문장을 두 번(브리프 「같은 단위」 포함).
 *  · 근거 하나로 무너진 쌍 0: 쌍인데 「무엇」(운 이름 · 바탕 운) 또는 「어떻게」(그 쪽 값 · 그 차원 · 쪽을 말하는 재료 — 꼬리표 또는 근거 주인)가 없음 · 재료가 그 사람 값과 부딪힘.
 *  · 정답지 차원 쏠림(표시): 갈래마다 결합 쌍 · 12장 · 3장이 쓴 차원 가운데 한 차원이 40%를 넘으면 · 책마다 한 차원이 40%를 넘는 책 비율.
 *  · persona_mismatch 0: 고른 「어떻게」 재료 문장을 writer/safety/persona.ts(personaHit) 그대로 그 사람 맥락(howPersonaCtx)에 대 본다.
 *  · 「기록 없음」 빈말 0: 9장 · 10장 · 12장 칸 재료에 howCheck EMPTY_TALK.
 * 실행: NODE_PATH=tools/llm/shim pnpm exec tsx --import ./tools/paid/server-only-stub.mjs tools/paid/int5-audit.ts <출력 md> [--n 320] [--seed 20261212] [--json <출력 json>] [--samples <결합 쌍 표본 md>]
 */
import { writeFileSync } from "node:fs";
import { calculateSaju } from "@/lib/saju/calculateSaju";
import { UncertainBirthTimeError } from "@/lib/saju/birthTimePrecision";
import { computeZiweiChart } from "@/lib/ziwei/chart";
import { AREAS, computeFortune, fortuneInputOf, type AreaId } from "@/lib/paid/v2/fortune";
import { annualZiweiOf } from "@/lib/paid/v2/ziwei";
import { buildAnnualBrief, briefProblems, HOW_ROWS, type BriefJob, type BriefLove } from "@/lib/paid/v2/annualBrief";
import { parseAnnualInput } from "@/lib/paid/v2/annualInput";
import { TAROT_DRAW_VERSION, type TarotDraw } from "@/lib/paid/v2/tarot";
import { lensOfRows, LENS_BRANCH_KO, type AnnualLens, type LensBranch } from "@/lib/paid/v2/lens";
import { AREA_SCENE_DOMAINS, FACET_DIM, fitsProfile, howKnowledge, howMaterials, howPlanOf, howProfileOf, howWord, leans, PERSONA_IDS, personaRow, sideOf, sourceOk, tagged as taggedMain, tooStrong, type HowMaterial, type HowPlan, type HowValue, type PersonaId } from "@/lib/paid/v2/how";
import { isLifeRx, IF_FORM_MAX, USE_OPENING_MAX } from "@/lib/paid/v2/useRules";
import { EMPTY_TALK, howPersonaCtx } from "@/lib/paid/v2/howCheck";
import { r2Warnings } from "@/lib/paid/v2/interpRules";
import { personaHit } from "@/lib/writer/safety/persona";
import { FACET_IDS, HIDDEN_FACETS, MBTI_TYPES, type Mbti } from "@/lib/paid/measure/snapshot";
import type { HeavenlyStem } from "@/lib/saju/types";
import { myeongriOfBirth } from "./v2-myeongri-fix";
import { syntheticPeople, type Person } from "./fill-empty-rate";

const YEAR = 2027;
/** 계산 시각 · 명반 기준일 고정(결정론 — combo-audit와 같은 날 꼴). */
const AS_OF = "2026-12-09";
/** 차원 쏠림 표시 기준(INT-5 지시 — 한 차원 40% 넘음). */
export const SKEW = 0.4;
const LENS_BRANCHES: readonly LensBranch[] = ["none", "self", "friends"];
const STEMS: readonly HeavenlyStem[] = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
const GROUPS = ["PEER", "OUTPUT", "WEALTH", "OFFICER", "RESOURCE"] as const;
const GROUP_KO: Readonly<Record<string, string>> = { PEER: "비겁", OUTPUT: "식상", WEALTH: "재성", OFFICER: "관성", RESOURCE: "인성" };
const JOBS: readonly BriefJob[] = ["employee", "job_seeker", "student", "business", "freelancer", "other"];
const LOVES: readonly BriefLove[] = ["single", "dating", "married"];
const RAW_JOB: Readonly<Record<BriefJob, string>> = { employee: "employee", job_seeker: "job_seeker", student: "student", business: "self_employed", freelancer: "freelancer", other: "other" };
const LINES: Readonly<Record<AreaId, readonly [string, string]>> = {
  work: ["올해 이직해도 될까요?", "자격증 공부를 끝내고 싶어요"], money: ["월급만으로 생활이 빠듯해요", "올해는 목돈을 모으고 싶어요"],
  love: ["소개팅이 잘 안 돼요", "좋은 인연을 만나고 싶어요"], people: ["직장 동료와 사이가 불편해요", "친구들과 더 가까워지고 싶어요"],
  condition: ["번아웃이 온 것 같아요", "운동을 꾸준히 하고 싶어요"], change: ["올해 이사를 가도 될까요?", "해외로 떠나 보고 싶어요"],
};
function mulberry32(a: number) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const K = howKnowledge();
const areaKo = (a: AreaId) => AREAS.find(x => x.id === a)!.name;

/** 갈래 열쇠(12갈래). */
export type Branch = { readonly lens: LensBranch; readonly mbti: boolean; readonly time: boolean };
export const branchKey = (b: Branch) => `${LENS_BRANCH_KO[b.lens]} · MBTI ${b.mbti ? "있음" : "없음"} · 시간 ${b.time ? "있음" : "없음"}`;
export const BRANCHES: readonly Branch[] = LENS_BRANCHES.flatMap(lens => [true, false].flatMap(mbti => [true, false].map(time => ({ lens, mbti, time }))));

/** 합성 렌즈: 기록 없음 = 측정 0 · 나만 = 측정 20면 내 값(5~95) · 나 + 친구 = 내 값 + 친구가 답하는 면은 친구 값(내 값 ± 30 · 다섯에 하나는 친구 답 없음). */
export function syntheticLens(branch: LensBranch, mbti: Mbti | null, rnd: () => number): AnnualLens {
  if (branch === "none") return lensOfRows([], mbti, "int5-audit");
  return lensOfRows(FACET_IDS.map(facet => {
    const me = 5 + Math.floor(rnd() * 91);
    const friend = branch === "friends" && !HIDDEN_FACETS.includes(facet) && rnd() >= 0.2 ? Math.max(5, Math.min(95, me + Math.round(rnd() * 60 - 30))) : null;
    return { facet, me, friend };
  }), mbti, "int5-audit");
}

/** 재료가 그 축을 말하는가(INT-5.1 — 주 꼬리표가 그 차원 · 쪽). 꼬리표 없는 재료 · 곁 꼬리표만 맞는 재료는 아니다. */
const speaksAxis = (m: HowMaterial, h: HowValue): boolean => taggedMain(m, h);
/** INT-5.1 재료 어긋남 셋(0이어야): 재료-차원(주 꼬리표가 그 값 차원 · 쪽 아님) · 출처(근거 출처 ≠ 재료 출처) · 60~69에 강한 장면(장면 · 강점). */
function materialMiss(plan: HowPlan): { readonly dim: string[]; readonly src: string[]; readonly weak: string[] } {
  const p = plan.profile, dim: string[] = [], src: string[] = [], weak: string[] = [];
  const one = (where: string, m: HowMaterial, h: HowValue, needTag = true) => {
    if (needTag && !taggedMain(m, h)) dim.push(`${where} ${m.id} — 주 꼬리표 ${m.main.map(([d, s1]) => `${d}${s1 > 0 ? "+" : "−"}`).join(" · ") || "없음"} ≠ ${h.dim}${sideOf(h) > 0 ? "+" : "−"}`);
    if (!sourceOk(m, h, p)) src.push(`${where} ${m.id} — 근거 ${h.basis} ≠ 재료 ${m.owner}`);
    if (tooStrong(m, h)) weak.push(`${where} ${m.id} — ${h.basis}(60~69)에 ${m.kind}`);
  };
  for (const [a, pr] of Object.entries(plan.pairs) as [AreaId, NonNullable<HowPlan["pairs"][AreaId]>][]) one(areaKo(a), pr.material, pr.how);
  if (plan.line) { one("12장 살리고", plan.line.keep, plan.line.how); if (plan.line.mind) one("12장 조심", plan.line.mind, plan.line.how); }
  for (const t of plan.traits) { const d = FACET_DIM[t.facet].dim, h = d ? p.dims[d] : null; if (t.look && h) one(`9장 ${t.name}`, t.look, h); else if (t.look) dim.push(`9장 ${t.name} ${t.look.id} — 대응 차원 값 없음`); }
  return { dim, src, weak };
}
/** 무너진 쌍(근거 하나): 까닭 목록(0이어야). */
export function collapsedOf(plan: HowPlan): string[] {
  const out: string[] = [], p = plan.profile;
  const whatOk = (w: { word: string; lucks: readonly string[]; quietLuck: string | null }) => !!w.word && (w.lucks.length > 0 || !!w.quietLuck);
  for (const [a, pr] of Object.entries(plan.pairs) as [AreaId, NonNullable<HowPlan["pairs"][AreaId]>][]) {
    if (!whatOk(pr.what)) out.push(`${areaKo(a)} 「무엇」 없음`);
    if (!leans(pr.how) || !howWord(pr.how)) out.push(`${areaKo(a)} 「어떻게」 값이 그 쪽이 아님`);
    if (!speaksAxis(pr.material, pr.how)) out.push(`${areaKo(a)} 재료가 ${pr.how.name}(${pr.how.pole})를 말하지 않음 — ${pr.material.id}`);
    if (!fitsProfile(pr.material, p)) out.push(`${areaKo(a)} 재료가 그 사람 값과 부딪힘 — ${pr.material.id}`);
    if (pr.material.src.startsWith("mbti-") && pr.how.against) out.push(`${areaKo(a)} 측정과 엇갈린 MBTI 재료 — ${pr.material.id}`);
  }
  const L = plan.line;
  if (L) {
    if (!whatOk(L.what) || !leans(L.how)) out.push("12장 근거 하나");
    if (!speaksAxis(L.keep, L.how) || !fitsProfile(L.keep, p)) out.push(`12장 살리고 재료 — ${L.keep.id}`);
    if (L.mind && !fitsProfile(L.mind, p)) out.push(`12장 조심 재료 부딪힘 — ${L.mind.id}`);
  }
  for (const m of plan.mine) if (!leans(m.how) || Math.sign(m.star) !== m.side || sideOf(m.how) !== m.side) out.push(`3장 ${m.mutagenKo} ${m.starKo} — 별과 값이 같은 쪽이 아님`);
  for (const t of plan.traits) if (t.look && !fitsProfile(t.look, p)) out.push(`9장 ${t.name} 모습 재료 부딪힘 — ${t.look.id}`);
  return out;
}

type BookRow = {
  readonly key: string; readonly i: number; readonly mbti: Mbti | null; readonly dayMaster: HeavenlyStem; readonly lineArea: AreaId;
  readonly blank: readonly string[]; readonly briefOther: readonly string[]; readonly pairs: number; readonly single: readonly string[]; readonly collapsed: readonly string[];
  readonly repeat: readonly string[]; readonly dims: readonly PersonaId[]; readonly persona: readonly string[]; readonly empty: readonly string[];
  readonly traits: number; readonly noneNoLook: number; readonly self: boolean; readonly line: boolean; readonly lineMind: boolean; readonly mine: number;
  /** INT-5.1(0이어야): 10점 미만 차이 풀이 지시 · 본문 말에 숫자 · 60~69 강한 장면 · 재료-차원 · 출처 · 근거 없는 처방 · 같은 첫머리 틀 셋 이상 · 「쪽이라면」 둘 이상. */
  readonly gapTalk: readonly string[]; readonly pctSay: readonly string[]; readonly weakStrong: readonly string[]; readonly dimMiss: readonly string[]; readonly srcMiss: readonly string[];
  readonly rx: readonly string[]; readonly openOver: readonly string[]; readonly ifOver: readonly string[];
  /** 영역 칸 첫 문장 열쇠(첫머리 틀 · 영역 · 틀 값 · 첫 운 쓰는 법 재료) — 고객 간 같은 첫 문장 비율. */
  readonly firstKeys: readonly string[];
  /** INT-5.3 R-2 전 경고 셋(관문 아님 — interpRules r2Warnings): 브리프 단위 글(작가가 받는 재료 글)에서 「~기보다」 한 문장 두 번 · 운 세기 말 「보통으로」 · 결과 단정(R-2부터 재료 글에는 걸지 않음 — 늘 빈 목록). 「칸 경로 단위 id」. */
  readonly r2: { readonly rather: readonly string[]; readonly plain: readonly string[]; readonly fix: readonly string[] };
  readonly sample: readonly string[];
};
/** 10장 영역 칸 첫 문장 열쇠(INT-5.1 — 브리프가 정하는 첫 문장 꼴): 틀 × 영역 × 틀 값(영역 먼저 = 세기 · 운 먼저 = 운 이름 · 달 먼저 = 좋은 달 · 할 일 먼저 = 없음) × 첫 운 쓰는 법 재료 id.
 *  INT-5(틀 없음)는 모두 「영역 먼저」(「○은 올해 ○한 영역이라,」)로 썼으므로 그때 열쇠 = area × 영역 × 세기 × 재료. */
export function firstKeysOf(br: ReturnType<typeof buildAnnualBrief>): string[] {
  const forms = (br as { forms?: readonly { area: string; opening: string }[] }).forms;
  return br.calc.areas.map(a => {
    const u = br.slots.find(s => s.path === `use.areas.${a.id}`)?.units.find(x => x.kind === "쓰는 법" && !HOW_ROWS.has(x.row));
    const o = forms?.find(f => f.area === a.id)?.opening ?? "area";
    const v = o === "area" ? a.level : o === "luck" ? (a.lucks.join("·") || "바탕") : o === "month" ? a.bestMonths.join("·") : "";
    return `${o}|${a.id}|${v}|${u?.id ?? "-"}`;
  });
}

function bookOf(p: Person, i: number, b: Branch, seed: number, mbti: Mbti | null, base: ReturnType<typeof baseOf>): BookRow {
  const rnd = mulberry32(seed + i * 7919 + LENS_BRANCHES.indexOf(b.lens) * 131 + (b.mbti ? 17 : 0));
  const lens = syntheticLens(b.lens, mbti, rnd);
  const { fortune, ziwei, myeongri, parsed } = base;
  const line = parsed.line;
  const tarot: TarotDraw = { version: TAROT_DRAW_VERSION, n: i % 22, reversed: i % 2 === 1, drawnAt: `${AS_OF}T00:00:00.000Z`, by: "int5-audit" };
  const br = buildAnnualBrief({ key: `annual:I${i + 1}:${YEAR}`, callName: `I${i + 1}`, fortune, situation: parsed.situation, measure: [], lens, tarot, line, ziwei, myeongri });
  const plan = howPlanOf({ lens, dayMaster: myeongri.dayMaster, ziwei, fortune, lineArea: line.crisis ? null : line.area }, K);
  const probs = briefProblems(br);
  // 같은 재료 되풀이(책 안): 결합 쌍 · 12장 · 9장 모습 재료 + 브리프 「같은 단위」.
  const mats = [...Object.values(plan.pairs).map(x => x!.material.id), ...(plan.line ? [plan.line.keep.id, ...(plan.line.mind ? [plan.line.mind.id] : [])] : []), ...plan.traits.flatMap(t => (t.look ? [t.look.id] : []))];
  const seen = new Set<string>(), repeat: string[] = [];
  for (const m of mats) { if (seen.has(m)) repeat.push(m); seen.add(m); }
  for (const q of probs.filter(x => x.kind === "같은 단위")) repeat.push(`브리프 ${q.path} ${q.detail}`);
  // persona_mismatch · 빈말: 「어떻게」 칸 재료 문장(브리프 단위 — 9장 성향 · 10장 · 12장).
  const ctx = howPersonaCtx(plan, lens, `I${i + 1}`, K), persona: string[] = [], empty: string[] = [];
  for (const s of br.slots) {
    if (!/^(traits\.items\.|use\.|line$|line\.how$)/.test(s.path)) continue;
    for (const u of s.units) {
      if (s.path === "line" && !HOW_ROWS.has(u.row)) continue;
      for (const sn of u.text.split(/(?<=[.!?])\s+/).filter(Boolean)) {
        const hit = personaHit(sn, ctx);
        if (hit?.rule === "persona_mismatch") persona.push(`${s.path} ${u.id} — ${hit.detail}`);
      }
      if (EMPTY_TALK.test(u.text)) empty.push(`${s.path} ${u.id}`);
    }
  }
  const dims = [...Object.values(plan.pairs).map(x => x!.how.dim), ...(plan.line && plan.line.how.dim !== plan.pairs[plan.line.area]?.how.dim ? [plan.line.how.dim] : []), ...plan.mine.map(m => m.dim)];
  // 브리프 계산 값 ↔ 계획(같은 입력 — 영역 집합이 같아야).
  const briefOther = probs.filter(x => x.kind !== "빈 칸" && x.kind !== "같은 단위").map(x => `${x.kind} ${x.path}`);
  const pa = new Set(br.calc.how.pairs.map(x => x.area)), pb = new Set(Object.keys(plan.pairs));
  if (pa.size !== pb.size || [...pa].some(a => !pb.has(a))) briefOther.push("브리프 결합 쌍 ≠ 계획");
  // INT-5.1 측정.
  const mm = materialMiss(plan);
  const traitNeed = (f: string) => br.slots.find(s => s.path === `traits.items.${f}`)?.need ?? "";
  const gapTalk = plan.traits.flatMap(t => {
    const nd = traitNeed(t.facet);
    if (/반전 자리/.test(nd)) return [`${t.name} 「반전 자리」 지시`];
    if (t.friendSay === "similar" && !nd.includes("차이를 풀이하지 않음")) return [`${t.name} ${t.friendPoints}점 — 풀이 없음 지시 없음`];
    if ((t.friendSay === "more" || t.friendSay === "less") && !nd.includes("사실 한 줄만")) return [`${t.name} ${t.friendPoints}점 — 사실 한 줄 지시 없음`];
    return [];
  });
  const says = [...br.calc.traits.map(t => `9장 ${t.name}: ${t.say}`), ...br.calc.how.pairs.map(x => `10장 ${x.area}: ${x.how.say}`), ...(br.calc.how.line ? [`12장: ${br.calc.how.line.how.say}`] : [])];
  const pctSay = [...says.filter(x => /\d/.test(x.split(": ")[1] ?? "")), ...br.slots.filter(s => /^(traits\.items\.|use\.(areas\.|self$)|line\.how$)/.test(s.path) && !s.need.includes("본문에 % 숫자 없음") && !(s.path.startsWith("traits.items.") && br.calc.traits.find(t => `traits.items.${t.facet}` === s.path)?.branch === "none")).map(s => `${s.path} — % 금지 지시 없음`)];
  const rx = br.slots.filter(s => /^use\.(areas\.|year$)/.test(s.path)).flatMap(s => s.units.filter(u => u.kind === "쓰는 법" && !HOW_ROWS.has(u.row) && u.row !== "MR" && isLifeRx(u.text)).map(u => `${s.path} ${u.id} 「${u.text.slice(0, 40)}」`));
  const oc = new Map<string, number>();
  for (const f of br.forms) oc.set(f.opening, (oc.get(f.opening) ?? 0) + 1);
  const openOver = [...oc.entries()].filter(([, n]) => n > USE_OPENING_MAX).map(([o, n]) => `${o} ${n}칸`);
  const ifN = br.forms.filter(f => f.tendency === "if").length, ifOver = ifN > IF_FORM_MAX ? [`쪽이라면 ${ifN}칸`] : [];
  const r2 = { rather: [] as string[], plain: [] as string[], fix: [] as string[] };
  for (const s of br.slots) for (const u of s.units) {
    // R-2: 결과 단정(c)은 작가 글에만 — 재료 글(브리프 단위)에는 걸지 않는다(interpRules r2Warnings material).
    const w = r2Warnings(u.text, { material: true });
    if (w.rather.length) r2.rather.push(`${s.path} ${u.id}`);
    if (w.plain) r2.plain.push(`${s.path} ${u.id}`);
    if (w.fix.length) r2.fix.push(`${s.path} ${u.id} ${w.fix.join(" · ")}`);
  }
  const sample = Object.values(plan.pairs).map(x => `${areaKo(x!.area)}: ${x!.what.word}(${x!.what.level}) × ${x!.how.basis} — ${x!.how.name} 「${x!.how.pole}」 · 재료 ${x!.material.id} 「${x!.material.text.slice(0, 60)}${x!.material.text.length > 60 ? "…" : ""}」`);
  return {
    key: branchKey(b), i, mbti, dayMaster: myeongri.dayMaster, lineArea: line.area,
    blank: probs.filter(x => x.kind === "빈 칸").map(x => `${x.path} — ${x.detail.slice(0, 80)}`), briefOther,
    pairs: Object.keys(plan.pairs).length, single: plan.single.map(s => `${areaKo(s.area)} — ${s.why}`), collapsed: collapsedOf(plan), repeat, dims, persona, empty,
    traits: plan.traits.length, noneNoLook: plan.traits.filter(t => t.branch === "none" && !t.look).length, self: !!plan.self, line: !!plan.line, lineMind: !!plan.line?.mind, mine: plan.mine.length,
    gapTalk, pctSay, weakStrong: mm.weak, dimMiss: mm.dim, srcMiss: mm.src, rx, openOver, ifOver, firstKeys: firstKeysOf(br), r2, sample,
  };
}

/** 합성 한 사람 → 책 값(엔진) · 주문 입력(상황 · 나의 한 줄 — 고정 차례). 시험도 쓴다. */
export function baseOf(p: Person, i: number) {
  const r = calculateSaju({ birthDate: p.date, ...(p.time ? { birthTime: p.time } : {}), birthTimeUnknown: p.time === null, calendarType: "SOLAR", timezone: "Asia/Seoul", gender: p.gender } as never);
  const natal = { year: r.pillars.year, month: r.pillars.month, day: r.pillars.day, hour: p.time ? r.pillars.hour ?? null : null };
  const now = () => new Date(`${AS_OF}T00:00:00.000Z`);
  const myeongri = myeongriOfBirth(p, natal, YEAR, "int5-audit", now);
  const chart = p.time ? computeZiweiChart({ birthDate: p.date, birthTime: p.time, birthTimeUnknown: false, gender: p.gender }, AS_OF) : null;
  const ziwei = annualZiweiOf(chart, YEAR, "int5-audit", now);
  const fortune = computeFortune(fortuneInputOf(natal, YEAR));
  const job = JOBS[i % JOBS.length], love = LOVES[Math.floor(i / JOBS.length) % LOVES.length], area = AREAS[Math.floor(i / 2) % AREAS.length].id;
  const parsed = parseAnnualInput({ jobStatus: RAW_JOB[job], relationshipStatus: love, line: { kind: i % 4 < 2 ? "소망" : "고민", text: LINES[area][i % 4 < 2 ? 1 : 0] } });
  if (!parsed.ok) throw new Error(`합성 입력 오류 ${i}: ${parsed.errors.map(e => e.field).join(",")}`);
  return { fortune, ziwei, myeongri, parsed: parsed.input };
}

export function measureInt5(n: number, seed: number): { readonly rows: BookRow[]; readonly refused: number } {
  const rows: BookRow[] = [];
  let refused = 0;
  syntheticPeople(n, seed).forEach((p, i) => {
    let base: ReturnType<typeof baseOf>;
    try { base = baseOf(p, i); } catch (e) { if (e instanceof UncertainBirthTimeError) { refused++; return; } throw e; }
    // MBTI는 시간 있음 · 없음 둘 다에서 16유형을 고르게(짝수 번째 = 시간 있음).
    const type = MBTI_TYPES[Math.floor(i / 2) % MBTI_TYPES.length];
    for (const lens of LENS_BRANCHES) for (const mb of [true, false]) rows.push(bookOf(p, i, { lens, mbti: mb, time: p.time !== null }, seed, mb ? type : null, base));
  });
  return { rows, refused };
}

/** 재료 표: 16유형 × 묶음 5(annual-mbti 모습 · 쓰는 법) · 16유형 × 영역 6 · 일간 10 × 영역 6(결합 쌍 후보 — 장면 · 강점, 그 영역 장면 domain 또는 공통 · 꼬리표 있는 것 / 전부). */
export function materialTables() {
  const ZW = annualZiweiOf(null, YEAR, "int5-audit", () => new Date(`${AS_OF}T00:00:00.000Z`));
  const areaCount = (ms: readonly HowMaterial[], a: AreaId) => {
    const c = ms.filter(m => (m.kind === "장면" || m.kind === "강점") && m.src !== "mbti-annual" && (AREA_SCENE_DOMAINS[a].includes(m.domain) || m.domain === "common"));
    return { all: c.length, tagged: c.filter(m => m.dims.length).length };
  };
  const mbti = MBTI_TYPES.map(t => {
    const ms = howMaterials(howProfileOf({ lens: lensOfRows([], t), dayMaster: "甲", ziwei: ZW }, K), K).filter(m => m.src.startsWith("mbti-"));
    const groups = Object.fromEntries(GROUPS.map(g => [g, { look: ms.some(m => m.id === `mb.${t}.annual.${g}.look`), use: ms.some(m => m.id === `mb.${t}.annual.${g}.use`) }]));
    const areas = Object.fromEntries(AREAS.map(a => [a.id, areaCount(ms, a.id)]));
    return { type: t, groups, areas };
  });
  const dm = STEMS.map(s => {
    const ms = howMaterials(howProfileOf({ lens: lensOfRows([], null), dayMaster: s, ziwei: ZW }, K), K).filter(m => m.src.startsWith("dm-"));
    return { stem: s, areas: Object.fromEntries(AREAS.map(a => [a.id, areaCount(ms, a.id)])) };
  });
  return { mbti, dm };
}

const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 1000) / 10}%` : "—");
/**
 * 고객 간 같은 첫 문장 비율(INT-5.1): 사람마다 한 권(첫 줄 — 영역 칸 열쇠는 렌즈와 무관) × 영역 6 칸.
 *  shared = 그 칸 열쇠가 다른 사람 칸에도 있는 비율 · sameGivenUnit = 같은 영역 · 같은 첫 재료를 쓴 두 사람 짝 가운데 첫 문장 열쇠까지 같은 짝 비율(첫머리 틀이 가르는 몫).
 */
export function firstLineStats(perPerson: readonly (readonly string[])[]): { readonly people: number; readonly slots: number; readonly shared: number; readonly sharedPct: string; readonly pairs: number; readonly samePairs: number; readonly sameGivenUnit: string } {
  const who = new Map<string, Set<number>>();
  perPerson.forEach((ks, i) => { for (const k of ks) who.set(k, new Set([...(who.get(k) ?? []), i])); });
  let slots = 0, shared = 0;
  perPerson.forEach(ks => { for (const k of ks) { slots++; if ((who.get(k)?.size ?? 0) > 1) shared++; } });
  // 같은 영역 · 같은 재료 무리 안의 사람 짝.
  const byUnit = new Map<string, string[]>();
  perPerson.forEach(ks => { for (const k of ks) { const [, area, , unit] = k.split("|"); if (unit === "-") continue; byUnit.set(`${area}|${unit}`, [...(byUnit.get(`${area}|${unit}`) ?? []), k]); } });
  let pairs = 0, samePairs = 0;
  for (const ks of byUnit.values()) for (let a = 0; a < ks.length; a++) for (let b = a + 1; b < ks.length; b++) { pairs++; if (ks[a] === ks[b]) samePairs++; }
  return { people: perPerson.length, slots, shared, sharedPct: pct(shared, slots), pairs, samePairs, sameGivenUnit: pct(samePairs, pairs) };
}
/** 사람마다 첫 권의 열쇠(행 차례 = 사람 차례 · 렌즈 여섯 중 첫 권). */
export const firstKeysPerPerson = (rows: readonly { readonly i: number; readonly firstKeys: readonly string[] }[]): string[][] => {
  const seen = new Set<number>(), out: string[][] = [];
  for (const r of rows) if (!seen.has(r.i)) { seen.add(r.i); out.push([...r.firstKeys]); }
  return out;
};
export function int5Markdown(n: number, seed: number, rows: readonly BookRow[], refused: number, tables: ReturnType<typeof materialTables>): string {
  const L: string[] = [];
  L.push("# INT-5 조합 감사 12갈래 — 운 × 성향 · MBTI(호출 0 · 엔진만)", "");
  L.push(`표본 합성 출생 ${n}명(씨앗 ${seed}) · 엔진이 원국을 정하지 않은 ${refused}명 뺌 → 사람마다 렌즈 여섯(성향 갈래 셋 × MBTI 있음 · 없음, MBTI는 16유형을 고르게) = 책 ${rows.length}권. 시간 있음 · 없음은 출생(짝수 번째 시간 있음).`, "");
  L.push("## 1 갈래마다(모두 0이어야: 빈 칸 · 브리프 검사 · 무너진 쌍 · 같은 재료 되풀이 · persona_mismatch · 빈말)", "");
  L.push("| 갈래 | 책 | 빈 칸 | 브리프 검사 그 밖 | 무너진 쌍 | 같은 재료 되풀이 | persona_mismatch | 빈말 | 결합 쌍(권당) | 근거 하나(영역) | 12장 쌍 | 3장 네 별 × 내 결 | 9장 성향 셋 미만 | 기록 없음 모습 재료 없음 | 내 성향으로 없음 | 가장 많이 쓴 차원 | 한 차원 40% 넘는 책 |");
  L.push("|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|");
  const summary: Record<string, unknown>[] = [];
  for (const b of BRANCHES) {
    const k = branchKey(b), rs = rows.filter(r => r.key === k), N = rs.length;
    const sum = (f: (r: BookRow) => number) => rs.reduce((s, r) => s + f(r), 0);
    const dimN = new Map<PersonaId, number>();
    for (const r of rs) for (const d of r.dims) dimN.set(d, (dimN.get(d) ?? 0) + 1);
    const dimT = [...dimN.values()].reduce((s, x) => s + x, 0), top = [...dimN.entries()].sort((x, y) => y[1] - x[1])[0];
    const skewBooks = rs.filter(r => { const c = new Map<string, number>(); for (const d of r.dims) c.set(d, (c.get(d) ?? 0) + 1); return r.dims.length >= 3 && Math.max(...c.values()) / r.dims.length > SKEW; }).length;
    const topShare = top ? top[1] / dimT : 0;
    const row = { 갈래: k, 책: N, 빈칸: sum(r => r.blank.length), 브리프그밖: sum(r => r.briefOther.length), 무너진쌍: sum(r => r.collapsed.length), 되풀이: sum(r => r.repeat.length), persona: sum(r => r.persona.length), 빈말: sum(r => r.empty.length),
      쌍: N ? Math.round((sum(r => r.pairs) / N) * 100) / 100 : 0, 근거하나: sum(r => r.single.length), 십이장: sum(r => (r.line ? 1 : 0)), 네별: sum(r => r.mine), 성향셋미만: sum(r => (r.traits < 3 ? 1 : 0)), 모습없음: sum(r => r.noneNoLook), 내성향없음: sum(r => (r.self ? 0 : 1)),
      top: top ? `${personaRow(top[0], K).name} ${pct(top[1], dimT)}${topShare > SKEW ? " ⚑" : ""}` : "—", 쏠린책: `${skewBooks}(${pct(skewBooks, N)})` };
    summary.push(row);
    L.push(`| ${Object.values(row).join(" | ")} |`);
  }
  L.push("", `⚑ = 그 갈래에서 한 차원이 결합 쌍 · 12장 · 3장 차원의 ${SKEW * 100}%를 넘음(표시 — 관문 아님). 「한 차원 40% 넘는 책」은 차원을 셋 이상 쓴 책 가운데.`, "");
  L.push("## 1b INT-5.1 판독 규칙(갈래마다 — 모두 0이어야)", "");
  L.push("합성 책에는 작가 글이 없다 — 글 규칙(차이 풀이 · 본문 % · 첫머리 틀 · 「쪽이라면」)은 브리프가 칸에 주는 지시 · 말 · 꼴로 잰다(시안 네 권의 실제 글은 howCheck가 본다). 재료 규칙(60~69 · 차원 · 출처 · 처방)은 고른 재료 그대로.", "");
  L.push("| 갈래 | 책 | 10점 미만 차이 풀이 지시 | 본문 말 숫자 · % 금지 지시 없음 | 60~69에 강한 장면 | 재료-차원 어긋남 | 출처 어긋남 | 근거 없는 처방 | 같은 첫머리 틀 셋 이상 | 「쪽이라면」 둘 이상 | 결합 쌍(권당) | 12장 조심 재료 있음 |");
  L.push("|---|---|---|---|---|---|---|---|---|---|---|---|");
  for (const b of BRANCHES) {
    const k = branchKey(b), rs = rows.filter(r => r.key === k), N = rs.length, sum = (f: (r: BookRow) => number) => rs.reduce((s0, r) => s0 + f(r), 0);
    L.push(`| ${k} | ${N} | ${sum(r => r.gapTalk.length)} | ${sum(r => r.pctSay.length)} | ${sum(r => r.weakStrong.length)} | ${sum(r => r.dimMiss.length)} | ${sum(r => r.srcMiss.length)} | ${sum(r => r.rx.length)} | ${sum(r => r.openOver.length)} | ${sum(r => r.ifOver.length)} | ${N ? Math.round((sum(r => r.pairs) / N) * 100) / 100 : 0} | ${sum(r => (r.lineMind ? 1 : 0))}/${sum(r => (r.line ? 1 : 0))} |`);
  }
  L.push("", "## 1c INT-5.3 R-2 전 경고 셋(관문 아님 — 건수만: 브리프 단위 글 · 작가가 받는 재료 글)", "");
  L.push("합성 책에는 작가 글이 없다 — 세 경고(interpRules r2Warnings)는 브리프 단위 글(재료 · 사전 문장)에서 잰다. 실제 글은 시안 네 권(interpRules 검사)에서.", "",
    "R-2(INTERP-01 §30 정할 것 1 (다)): 결과 단정은 작가 글에만 건다 — 재료 글에서는 세지 않는다(열은 늘 0).", "");
  L.push("| 갈래 | 책 | 「~기보다」 한 문장 두 번(단위) | 운 세기 말 「보통으로」(단위) | 결과 단정 「~지 않아요」(단위) | 셋 중 하나라도 걸린 책 |", "|---|---|---|---|---|---|");
  for (const b of BRANCHES) {
    const k = branchKey(b), rs = rows.filter(r => r.key === k), N = rs.length, sum = (f: (r: BookRow) => number) => rs.reduce((s0, r) => s0 + f(r), 0);
    L.push(`| ${k} | ${N} | ${sum(r => r.r2.rather.length)} | ${sum(r => r.r2.plain.length)} | ${sum(r => r.r2.fix.length)} | ${sum(r => (r.r2.rather.length + r.r2.plain.length + r.r2.fix.length ? 1 : 0))} |`);
  }
  const r2Ids = (f: (r: BookRow) => readonly string[]) => { const c = new Map<string, number>(); for (const r of rows) for (const x of f(r)) { const id = x.split(" ")[1] ?? x; c.set(id, (c.get(id) ?? 0) + 1); } return [...c.entries()].sort((a, b) => b[1] - a[1]); };
  for (const [t, f] of [["「~기보다」 두 번", (r: BookRow) => r.r2.rather], ["「보통으로」", (r: BookRow) => r.r2.plain], ["결과 단정", (r: BookRow) => r.r2.fix]] as const) {
    const xs = r2Ids(f);
    L.push("", `- ${t}: 단위 ${xs.length}종${xs.length ? ` — ${xs.slice(0, 20).map(([id, n0]) => `\`${id}\` ${n0}`).join(" · ")}${xs.length > 20 ? ` … 외 ${xs.length - 20}` : ""}` : ""}`);
  }
  L.push("");
  const fl = firstLineStats(firstKeysPerPerson(rows));
  L.push("", `고객 간 같은 첫 문장(10장 영역 칸 — 사람 ${fl.people}명 × 영역 6 = ${fl.slots}칸): 다른 사람 칸과 첫 문장 열쇠가 같은 칸 **${fl.sharedPct}**(${fl.shared}) · 같은 영역 · 같은 첫 재료를 쓴 두 사람 짝 ${fl.pairs} 가운데 첫 문장까지 같은 짝 **${fl.sameGivenUnit}**(${fl.samePairs}). 전(INT-5 a9359719)은 \`int51-firstline.md\`.`, "");

  L.push("## 2 차원 분포(갈래마다 — 결합 쌍 · 12장 · 3장이 쓴 정답지 차원)", "");
  for (const b of BRANCHES) {
    const k = branchKey(b), rs = rows.filter(r => r.key === k), c = new Map<PersonaId, number>();
    for (const r of rs) for (const d of r.dims) c.set(d, (c.get(d) ?? 0) + 1);
    const T = [...c.values()].reduce((s, x) => s + x, 0);
    L.push(`- ${k}: ${[...c.entries()].sort((x, y) => y[1] - x[1]).map(([d, x]) => `${personaRow(d, K).name} ${pct(x, T)}`).join(" · ") || "—"} (차원 ${c.size}/${PERSONA_IDS.length})`);
  }
  L.push("");

  L.push("## 3 근거 하나(쌍 아닌 영역)의 까닭 · 영역", "");
  const singles = new Map<string, number>();
  for (const r of rows) for (const s of r.single) singles.set(`${r.key.includes("기록 없음") ? "기록 없음" : "측정"} · MBTI ${r.mbti ? "있음" : "없음"} | ${s}`, (singles.get(`${r.key.includes("기록 없음") ? "기록 없음" : "측정"} · MBTI ${r.mbti ? "있음" : "없음"} | ${s}`) ?? 0) + 1);
  L.push("| 갈래 | 영역 — 까닭 | 책 수 |", "|---|---|---|");
  for (const [k, x] of [...singles.entries()].sort((a, b) => b[1] - a[1])) { const [g, s] = k.split(" | "); L.push(`| ${g} | ${s} | ${x} |`); }
  L.push("");

  L.push("## 4 재료 표 — 16유형 × 묶음 5(annual-mbti 모습 · 쓰는 법: 9장 기록 없음 모습 · 「내 성향으로」 MBTI 갈래)", "");
  L.push(`| 유형 | ${GROUPS.map(g => GROUP_KO[g]).join(" | ")} |`, `|---|${GROUPS.map(() => "---").join("|")}|`);
  let gBlank = 0;
  for (const t of tables.mbti) L.push(`| ${t.type} | ${GROUPS.map(g => { const x = t.groups[g]; if (!x.look || !x.use) gBlank++; return `${x.look ? "모습" : "✗"} · ${x.use ? "쓰는 법" : "✗"}`; }).join(" | ")} |`);
  L.push("", `빈칸 ${gBlank} / ${tables.mbti.length * GROUPS.length}.`, "");
  L.push("## 5 재료 표 — 16유형 × 영역 6(결합 쌍 후보: 그 영역 장면 · 공통 강점 — 꼬리표 있는 것 / 전부)", "");
  L.push(`| 유형 | ${AREAS.map(a => a.name).join(" | ")} |`, `|---|${AREAS.map(() => "---").join("|")}|`);
  let aBlank = 0;
  for (const t of tables.mbti) L.push(`| ${t.type} | ${AREAS.map(a => { const x = t.areas[a.id]; if (!x.all) aBlank++; return `${x.tagged} / ${x.all}`; }).join(" | ")} |`);
  L.push("", `빈칸(후보 0) ${aBlank} / ${tables.mbti.length * AREAS.length}.`, "");
  L.push("## 6 재료 표 — 일간 10 × 영역 6(MBTI 없음 · 기록 없음 갈래의 「어떻게」 재료 — 꼬리표 있는 것 / 전부)", "");
  L.push(`| 일간 | ${AREAS.map(a => a.name).join(" | ")} |`, `|---|${AREAS.map(() => "---").join("|")}|`);
  let dBlank = 0;
  for (const d of tables.dm) L.push(`| ${d.stem} | ${AREAS.map(a => { const x = d.areas[a.id]; if (!x.all) dBlank++; return `${x.tagged} / ${x.all}`; }).join(" | ")} |`);
  L.push("", `빈칸(후보 0) ${dBlank} / ${tables.dm.length * AREAS.length}.`, "");

  const bad = (f: (r: BookRow) => readonly string[], title: string) => {
    const xs = rows.flatMap(r => f(r).map(x => `${r.key} · I${r.i + 1}: ${x}`));
    L.push(`## ${title} — ${xs.length}`, "", ...(xs.length ? xs.slice(0, 30).map(x => `- ${x}`) : ["(없음)"]), ...(xs.length > 30 ? [`- … 외 ${xs.length - 30}`] : []), "");
  };
  bad(r => r.blank, "7 빈 칸(브리프)");
  bad(r => r.briefOther, "8 브리프 검사 그 밖");
  bad(r => r.collapsed, "9 무너진 쌍");
  bad(r => r.repeat, "10 같은 재료 되풀이(책 안)");
  bad(r => r.persona, "11 persona_mismatch(재료 문장)");
  bad(r => r.empty, "12 「기록 없음」 빈말(재료 문장)");
  bad(r => r.gapTalk, "13 10점 미만 차이 풀이 지시(INT-5.1)");
  bad(r => r.pctSay, "14 본문 말 숫자 · % 금지 지시 없음(INT-5.1)");
  bad(r => r.weakStrong, "15 60~69에 강한 장면(INT-5.1)");
  bad(r => r.dimMiss, "16 재료-차원 어긋남(INT-5.1)");
  bad(r => r.srcMiss, "17 출처 어긋남(INT-5.1)");
  bad(r => r.rx, "18 근거 없는 처방(INT-5.1)");
  bad(r => r.openOver, "19 같은 첫머리 틀 셋 이상(INT-5.1)");
  bad(r => r.ifOver, "20 「쪽이라면」 둘 이상(INT-5.1)");
  return L.join("\n");
}
export function samplesMarkdown(rows: readonly BookRow[]): string {
  const L = ["# INT-5 결합 쌍 표본 — 갈래마다 두 권(int5-audit 합성 표본 · 호출 0)", "", "꼴: 영역: 「무엇」 운 낱말(세기) × 「어떻게」 근거 — 정답지 차원 「쪽」 · 재료 id 「재료 앞 60자」", ""];
  for (const b of BRANCHES) {
    const k = branchKey(b);
    L.push(`## ${k}`, "");
    for (const r of rows.filter(x => x.key === k).slice(0, 2)) L.push(`### I${r.i + 1} — 일간 ${r.dayMaster} · MBTI ${r.mbti ?? "없음"} · 한 줄 영역 ${areaKo(r.lineArea)} · 결합 쌍 ${r.pairs} · 근거 하나 ${r.single.length}`, "", ...r.sample.map(s => `- ${s}`), ...r.single.map(s => `- (근거 하나) ${s}`), "");
  }
  return L.join("\n");
}

function main() {
  const a = process.argv.slice(2), arg = (f: string) => (a.includes(f) ? a[a.indexOf(f) + 1] : null);
  const out = a[0], n = Number(arg("--n") ?? 320), seed = Number(arg("--seed") ?? 20261212);
  if (!out || out.startsWith("--")) throw new Error("출력 md 경로가 필요합니다");
  const { rows, refused } = measureInt5(n, seed), tables = materialTables();
  writeFileSync(out, int5Markdown(n, seed, rows, refused, tables) + "\n");
  const j = arg("--json"); if (j) writeFileSync(j, JSON.stringify({ n, seed, refused, books: rows.length, tables, rows: rows.map(({ sample, ...r }) => (void sample, r)) }, null, 1) + "\n");
  const s = arg("--samples"); if (s) writeFileSync(s, samplesMarkdown(rows) + "\n");
  const must = (f: (r: BookRow) => number) => rows.reduce((x, r) => x + f(r), 0);
  const fails = { 빈칸: must(r => r.blank.length), 브리프: must(r => r.briefOther.length), 무너진쌍: must(r => r.collapsed.length), 되풀이: must(r => r.repeat.length), persona: must(r => r.persona.length), 빈말: must(r => r.empty.length),
    차이풀이: must(r => r.gapTalk.length), 본문숫자: must(r => r.pctSay.length), 약한값장면: must(r => r.weakStrong.length), 재료차원: must(r => r.dimMiss.length), 출처: must(r => r.srcMiss.length), 처방: must(r => r.rx.length), 첫머리: must(r => r.openOver.length), 쪽이라면: must(r => r.ifOver.length) };
  const fk = arg("--first-keys"); if (fk) writeFileSync(fk, JSON.stringify(firstKeysPerPerson(rows)) + "\n");
  const warn = { 기보다두번: must(r => r.r2.rather.length), 보통으로: must(r => r.r2.plain.length), 결과단정: must(r => r.r2.fix.length) };
  console.log(`int5-audit: 책 ${rows.length} · ${Object.entries(fails).map(([k, v]) => `${k} ${v}`).join(" · ")} · 경고(관문 아님) ${Object.entries(warn).map(([k, v]) => `${k} ${v}`).join(" · ")} → ${out}`);
  if (Object.values(fails).some(v => v > 0)) process.exitCode = 1;
}
if (process.argv[1]?.endsWith("int5-audit.ts")) main();
