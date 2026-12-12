/**
 * R-2.1 기간 신살 · 귀인 넓히기(INTERP-01 §33 B1) — 순수 함수. 엔진 표(saju/shinsalConstants · detections/tables · gongmang)를 읽기만 한다.
 *  세운 · 월운 기둥 하나를 원국에 대어, 그 기둥으로 판정할 수 있고 knowledge-v5에 뜻이 있는 신살 · 귀인을 모두 낸다 — 보이기만(운 점수 · 운 세기 · 좋은 달 밖).
 *  - 운 점수에 드는 기간 신살 6종(fortune PERIOD_SHINSAL — 도화 · 역마 · 화개 · 천을귀인 · 문창 · 홍염)은 신호 줄에 이미 있어 여기서 내지 않는다(PERIOD_SHINSAL은 그대로).
 *  - 12신살 가운데 기본 신살과 같은 표(망신 · 역마 · 화개 · 년살=도화)는 기본 이름 하나로만(같은 표인지는 시험이 본다).
 *  - 원국 기둥끼리만 보는 신살(귀문관살 — 월 · 일 · 시 이웃 자리 쌍, 음착양차 — 일주 살, 천라지망 — 원국 지지 쌍)은 그해 기둥으로 판정하지 않는다(PERIOD_MARK_SKIP).
 *  판정 기준은 엔진 원국 규칙과 같다: 연지 기준 · 일간 기준 · 월지 기준(천간 / 천간 · 지지) · 그해 기둥 간지(백호 · 괴강) · 그해 글자(현침 — v5 HYEONCHIM_CHARS) · 원국 지지와 짝(원진) · 일주 공망(엔진 analyzeIncoming과 같은 일주 기준).
 */
import { SHINSAL_METADATA, shinsalRulesFor } from "../../saju/shinsalConstants";
import { SAJU_CALENDAR_VERSION } from "../../saju/calendarVersion";
import type { ShinsalCode } from "../../saju/shinsalTypes";
import type { ExtraShinsalCode } from "../../saju/detections/types";
import { getGongmang } from "../../saju/detections/gongmang";
import {
  AMROK_BRANCH, BOKSEONG_BRANCH, CHEON_EUI_BRANCH, CHEONMUN_BRANCHES, GEUMYEO_BRANCH, GOEGANG_PILLARS, HYEONCHIM_CHARS, JAEGO_BRANCH, MUNGOK_BRANCH, WONJIN_TABLE, YANGIN_BRANCH,
} from "../../saju/detections/tables";
import type { Pillar } from "../../saju/types";
import { PERIOD_SHINSAL, charKo, type NatalPillars } from "./fortune";

export type PeriodMarkCode = ShinsalCode | ExtraShinsalCode;
/** 신살 · 귀인 하나: 이름(knowledge-v5 이름) · 갈래 · 판정 근거(근거 줄 — 「연지 해(亥) 기준」). */
export type PeriodMark = { readonly code: PeriodMarkCode; readonly ko: string; readonly family: "shinsal" | "gwiin"; readonly basis: string };

/** 그해 기둥으로 판정하지 않는 원국 전용 신살(보고 표 「뺀 것」). */
export const PERIOD_MARK_SKIP: Readonly<Partial<Record<ExtraShinsalCode, string>>> = {
  GWIMUN: "원국 이웃 자리 쌍(월-일 · 일-시)만 보는 살",
  EUMCHAK_YANGCHA: "일주 살(일주 간지 하나로만 판정)",
  CHEONRA_JIMANG: "원국 지지 쌍(진사 · 술해)으로 보는 살 — 그해 글자와 짝 짓는 법은 학파마다 달라 엔진에 없음",
};
/** 12신살 가운데 기본 신살과 같은 표 → 기본 이름 하나로만. */
export const TWELVE_TWIN: Readonly<Partial<Record<ShinsalCode, ShinsalCode>>> = { TWELVE_MANGSINSAL: "MANGSINSAL", TWELVE_YEOKMASAL: "YEOKMASAL", TWELVE_HWAGAE: "HWAGAE", TWELVE_NYEONSAL: "DOHWASAL" };
const EXTRA_KO: Readonly<Record<Exclude<ExtraShinsalCode, "GWIMUN" | "EUMCHAK_YANGCHA" | "CHEONRA_JIMANG">, string>> = {
  GOEGANG: "괴강살", YANGIN: "양인살", WONJIN: "원진살", CHEONMUN: "천문성", GONGMANG: "공망",
  AMROK: "암록", BOKSEONG: "복성귀인", CHEON_EUI: "천의성", GEUMYEO: "금여록", MUNGOK: "문곡귀인", JAEGO: "재고귀인",
};
const GWIIN_EXTRA: ReadonlySet<string> = new Set(["AMROK", "BOKSEONG", "CHEON_EUI", "GEUMYEO", "MUNGOK", "JAEGO"]);
const hk = (c: string) => `${charKo(c)}(${c})`;
const POS_BRANCH = { year: "연지", month: "월지", day: "일지", hour: "시지" } as const;

/** 기둥 하나(세운 · 월운)의 넓힌 신살 · 귀인(운 점수 밖). 차례: 엔진 기본 표 차례 → 추가 표 차례. */
export function periodMarksOf(n: NatalPillars, p: Pillar): PeriodMark[] {
  const dm = n.day.stem, out: PeriodMark[] = [], hit = new Set<ShinsalCode>();
  const base = (code: ShinsalCode, basis: string) => { hit.add(code); out.push({ code, ko: SHINSAL_METADATA[code].labelKo, family: code.includes("GWIIN") ? "gwiin" : "shinsal", basis }); };
  for (const rule of shinsalRulesFor(SAJU_CALENDAR_VERSION)) {
    const s = rule.source, code = rule.code;
    let basis: string | null = null;
    if (s.kind === "YEAR_BRANCH_TO_BRANCH" && s.table[n.year.branch]?.includes(p.branch)) basis = `연지 ${hk(n.year.branch)} 기준`;
    else if (s.kind === "DAY_STEM_TO_BRANCH" && s.table[dm]?.includes(p.branch)) basis = `일간 ${hk(dm)} 기준`;
    else if (s.kind === "MONTH_BRANCH_TO_STEM" && s.table[n.month.branch]?.includes(p.stem)) basis = `월지 ${hk(n.month.branch)} 기준 · 천간 ${hk(p.stem)}`;
    else if (s.kind === "MONTH_BRANCH_TO_STEM_OR_BRANCH") {
      const t = s.table[n.month.branch] as readonly string[] | undefined, c = t?.includes(p.stem) ? p.stem : t?.includes(p.branch) ? p.branch : null;
      if (c) basis = `월지 ${hk(n.month.branch)} 기준 · ${c === p.stem ? "천간" : "지지"} ${hk(c)}`;
    } else if (s.kind === "STEM_BRANCH_PAIR" && s.pairs.some(x => x.stem === p.stem && x.branch === p.branch)) basis = `기둥 ${hk(p.stem)}${hk(p.branch)}`;
    else if (s.kind === "BRANCH_ONLY") {
      const cs = [p.stem, p.branch].filter(c => (HYEONCHIM_CHARS as readonly string[]).includes(c));
      if (cs.length) basis = `글자 ${cs.map(hk).join(" · ")}`;
    } else if (s.kind === "BRANCH_GROUP_TO_BRANCH") {
      const ref = s.reference === "YEAR_BRANCH" ? n.year.branch : n.day.branch;
      if (s.table[ref]?.includes(p.branch)) basis = `${s.reference === "YEAR_BRANCH" ? "연지" : "일지"} ${hk(ref)} 기준`;
    }
    if (basis) base(code, basis);
  }
  // 운 점수 신살 6종 · 12신살 쌍둥이를 걷는다(쌍둥이는 기본 이름이 같은 기둥에 걸렸을 때만 — 같은 표라 늘 함께 걸린다).
  const marks = out.filter(m => !(PERIOD_SHINSAL as readonly string[]).includes(m.code) && !(TWELVE_TWIN[m.code as ShinsalCode] && hit.has(TWELVE_TWIN[m.code as ShinsalCode]!)));
  const extra = (code: keyof typeof EXTRA_KO, basis: string | null) => { if (basis) marks.push({ code, ko: EXTRA_KO[code], family: GWIIN_EXTRA.has(code) ? "gwiin" : "shinsal", basis }); };
  const ganji = `${p.stem}${p.branch}`, mine = (t: Readonly<Partial<Record<string, string>>>) => (t[dm] === p.branch ? `일간 ${hk(dm)} 기준` : null);
  extra("GOEGANG", GOEGANG_PILLARS.includes(ganji) ? `기둥 ${hk(p.stem)}${hk(p.branch)}` : null);
  extra("YANGIN", mine(YANGIN_BRANCH));
  const wj = (["year", "month", "day", "hour"] as const).filter(k => n[k] && WONJIN_TABLE.some(([a, b]) => (a === p.branch && b === n[k]!.branch) || (b === p.branch && a === n[k]!.branch)));
  extra("WONJIN", wj.length ? `${hk(p.branch)} ↔ ${wj.map(k => `${POS_BRANCH[k]} ${hk(n[k]!.branch)}`).join(" · ")}` : null);
  extra("CHEONMUN", CHEONMUN_BRANCHES.includes(p.branch) ? `지지 ${hk(p.branch)}` : null);
  const gm = getGongmang(n.day);
  extra("GONGMANG", gm.branches.includes(p.branch) ? `일주 ${hk(n.day.stem)}${hk(n.day.branch)} 기준 · ${gm.branches.map(hk).join(" · ")}` : null);
  extra("AMROK", mine(AMROK_BRANCH));
  extra("BOKSEONG", mine(BOKSEONG_BRANCH));
  extra("CHEON_EUI", CHEON_EUI_BRANCH[n.month.branch] === p.branch ? `월지 ${hk(n.month.branch)} 기준` : null);
  extra("GEUMYEO", mine(GEUMYEO_BRANCH));
  extra("MUNGOK", mine(MUNGOK_BRANCH));
  extra("JAEGO", mine(JAEGO_BRANCH));
  return marks;
}

/**
 * R-2.1 표시 범위(INTERP-01 §36 덕짱 12-12): 달 카드 근거 줄 · 작가 브리프(해 · 달)에는 이 핵심 묶음만, 이 차례로 싣는다.
 *  1) 센 신살 백호 · 양인 · 괴강 2) 귀인 월덕 · 천덕 · 학당 · 태극 · 금여 · 암록 · 복성 3) 관계 원진 · 고신 · 과숙 4) 공망.
 *  그 밖(12신살 · 망신 · 현침 · 천문 · 천의 · 문곡 · 재고)은 2장 「올해」 근거 묶음에만(해에 걸렸을 때 — periodMarksOf 그대로).
 *  도화 · 홍염 · 역마 · 화개 · 천을 · 문창은 이미 운 신호로 나가 periodMarksOf가 내지 않는다(겹침 없음). 판정 · 운 점수는 그대로.
 */
export const CORE_MARKS: readonly PeriodMarkCode[] = [
  "BAEKHODAESAL", "YANGIN", "GOEGANG",
  "WOL_DEOK_GWIIN", "CHEON_DEOK_GWIIN", "HAK_DANG_GWIIN", "TAEGEUK_GWIIN", "GEUMYEO", "AMROK", "BOKSEONG",
  "WONJIN", "GOSINSAL", "GWASUKSAL",
  "GONGMANG",
];
/** 달마다 싣는 수(넘으면 CORE_MARKS 차례대로 앞의 것을 남긴다). */
export const CORE_MARKS_PER_MONTH = 2;
/** 핵심 묶음만 CORE_MARKS 차례로(cap이 있으면 앞에서 그 수까지). */
export const coreMarksOf = (ms: readonly PeriodMark[], cap = Infinity): PeriodMark[] =>
  ms.filter(m => CORE_MARKS.includes(m.code)).sort((a, b) => CORE_MARKS.indexOf(a.code) - CORE_MARKS.indexOf(b.code)).slice(0, cap);

/** 2장 근거 묶음 이름(운의 세기 · 좋은 달 셈에 넣지 않는 것을 한 번 밝힌다). */
export const PERIOD_MARKS_GROUP = "올해 신살 · 귀인(운의 세기에는 넣지 않음)";
/** 달 카드 근거 줄 한 줄: 「신살 · 귀인 · 망신살(연지 해(亥) 기준) · 태극귀인(일간 정(丁) 기준)」. 없으면 null. */
export const periodMarksLine = (ms: readonly PeriodMark[]): string | null => (ms.length ? `신살 · 귀인 · ${ms.map(m => `${m.ko}(${m.basis})`).join(" · ")}` : null);
/** 시간 모름 · 정오 가정이면 시지는 보지 않는다(원진 짝). */
export const marksNatal = (n: NatalPillars, assumed: boolean): NatalPillars => (assumed ? { ...n, hour: null } : n);
