/**
 * P5 시기 상품(S4-r4 답 3장): 세운(annual_fortune) · 대운(major_fortune). 뼈대 = 결과지(흐름 표) → 해 · 달(또는 해마다) → 두 체계가 같은 곳을 가리키는 해 → 행동(SPEC §4).
 * 엔진 그대로: 해 기둥 getAnnualPillar(입춘 해) · 절월 getMonthlyPillars(절입 시각) · 원국 대조 analyzeIncoming · 대운 calculateCustomerDayun(sheet.dayunOf) · 자미 annualFlow · decadalMutagens.
 * 세운 해: 시험 회차는 2027 정미(S4-r4 답 Q4-1). 운영 계약 = 상품 설정 연도(annualProductYear(), S5-A 답 5). 두 체계 겹침은 해 단위만(Q4-4 — 자미 월운 엔진 없음).
 * 겹침 규칙(S5-A 보고 · S5-A 답 2 승인): 명리 세운 천간 · 지지(본기) 십성 묶음이 가리키는 영역과 자미 유년 명궁 · 유년 사화(록 · 권 · 과 · 기) 궁의 영역이 겹치는 영역.
 * S5-A 답 2: 화면 · 글에서 「확실한」이라는 말은 쓰지 않는다(확정 예언 금지) — 「두 체계가 같은 곳을 가리키는 해」, 작가에게는 「이 영역에 일이 생긴다」가 아니라 「두 체계가 이 영역을 함께 가리킨다」로 넘긴다(검사 C22).
 * S5-C2 답(H1~H6): 달 · 해 카드에 「나에게 걸리는 것」 뜻 줄(lines) — 원국 관계(궁위 영역 × 관계 뜻, 일주 · 월주의 충 · 합 · 형 먼저) > 측정 결(십성 묶음 × 측정 면의 뚜렷한 극) > 대운 겹침(같은 십성 · 전환) > 그림 한 문장.
 *   같은 천간 십성이 두 번째인 달 · 해는 십성 풀이 글을 다시 넘기지 않고 피할 문장으로(H2). 달 · 해마다 여는 꼴 배정(H3, edit.ts TIME_OPENERS). 자미 대한 · 유년 카드에 궁 뜻 × 사화 뜻 줄(H4, 검수된 v5 궁 · 사화 한 줄).
 *   해 볼 것은 그 달 · 해 근거 하나를 이어 쓴다 — 누구에게나 맞는 생활 팁(달 카드의 v5 월 행동 문장)은 넘기지 않는다(H5). 목표 글자 수는 주지 않는다(H6).
 *   엔진 값(간지 · 십성 · 합충 · 대운 · 절입 · 명반)은 그대로 — 글에 넘기는 재료만 바꾼다.
 * S5-C3 답 2-2 · 2-3: 궁위 뜻 · 관계 뜻은 지침 표에 한 번만(UNIT_RULES). 달 · 해 줄은 「월주 · 충」과 영역 하나(그 달 · 해 천간 십성 묶음으로 고르고 이웃끼리 돌림) ·
 *   측정 결은 측정 사실(「계획 87%(계획대로)」) · 대운 겹침도 사실만. 해 장에는 그 해가 속한 대운 카드(d1 · d2)를 이름 · 근거만(brief). 간지 키워드는 그 해 십성에 맞을 때만(KEYWORD_FIXES).
 */
import { loadKnowledge } from "@/lib/brief/knowledge";
import { sajuYearAt } from "@/lib/brief/chart";
import { analyzeIncoming } from "@/lib/saju/detections/analyze";
import { getAnnualPillar, getMonthlyPillars } from "@/lib/saju/detections/timeline";
import type { Pillar, TenGod } from "@/lib/saju/types";
import { annualFlow, decadalMutagens } from "@/lib/ziwei/horoscope";
import { PALACE_NAMES, STAR_NAMES, type MutagenId, type PalaceId } from "@/lib/ziwei/ids";
import { loadZiweiKnowledge } from "@/lib/ziwei/knowledge";
import { HIDDEN_STEMS } from "@/lib/saju/constants";
import { getTenGod } from "@/lib/saju/tenGods";
import type { EarthlyBranch, HeavenlyStem } from "@/lib/saju/types";
import { FACET_TEXT, type FacetId } from "../measure/snapshot";
import { assemblePerson, dayunDrafts, genderScenes, type PersonMaterial } from "../assemble";
import { palaceEasy } from "../cards/build";
import type { Area, CardDraft, PaidCard } from "../cards/types";
import { finalizePlan, type ChapterPlan } from "../edit";
import { loadPaidKnowledge } from "../knowledge";
import type { PaidPerson } from "../people";
import type { PaidGuide } from "../prompt";
import { cycleSpanSheet, cycleStartKo, dayunMonthLine, dayunOf, ymRangeKo } from "../sheet";
import { GROUP_GODS, GROUP_KO, TEN_GOD_KO } from "./common";
import { josa, withJosa } from "../josa";
import { koDate } from "../textChecks";
import { fixKeywords } from "../review";

const GANJI_KO = (g: string) => ["갑", "을", "병", "정", "무", "기", "경", "신", "임", "계"]["甲乙丙丁戊己庚辛壬癸".indexOf(g[0])] + ["자", "축", "인", "묘", "진", "사", "오", "미", "신", "유", "술", "해"]["子丑寅卯辰巳午未申酉戌亥".indexOf(g[1])];
const REL_KO: Readonly<Record<string, string>> = { STEM_HAP: "천간합", STEM_CHUNG: "천간충", YUKHAP: "육합", SAMHAP: "삼합", BANGHAP: "방합", CHUNG: "충", HYEONG: "형", PA: "파", HAE: "해", WONJIN: "원진" };
const POS_KO: Readonly<Record<string, string>> = { year: "연주", month: "월주", day: "일주", hour: "시주" };
const MUT_KO: Readonly<Record<string, string>> = { rok: "화록", gwon: "화권", gwa: "화과", gi: "화기" };
const AREA_KO: Readonly<Record<Area, string>> = { work: "일", money: "돈", love: "사랑", rel: "관계", mind: "마음" };
/** 두 체계 겹침 영역 대응(이 파일 규칙). 십성 묶음 → 영역 · 자미 궁 → 영역(명궁은 영역 없음). */
const GROUP_AREA: Readonly<Record<string, Area>> = { PEER: "rel", OUTPUT: "work", WEALTH: "money", OFFICER: "work", RESOURCE: "mind" };
const PALACE_AREA: Partial<Record<PalaceId, Area>> = { gwanrok: "work", jaebaek: "money", jeontaek: "money", bucheo: "love", janyeo: "love", bokdeok: "mind", jilaek: "mind", cheoni: "rel", nobok: "rel", hyeongje: "rel", bumo: "rel" };
const groupOf = (tg: TenGod) => Object.entries(GROUP_GODS).find(([, gs]) => gs.includes(tg))![0];
const DOMAIN_AREA: Readonly<Record<string, Area>> = { work: "work", money: "money", love: "love", relationships: "rel", alone: "mind", study: "work" };
/** F5(S5-B 답): 대운 14해 표의 대운 칸 — 전환 해는 두 대운이 나뉜다는 것을 보이게(「기미 → 경신(5월)」). */
type CycleLite = { ganji: string; startKst: string | null; startRange: { earliestKst: string; latestKst: string } | null };
function dayunCellOf(cyc: CycleLite | null, shift: CycleLite | undefined, prev: CycleLite | null): string {
  if (!shift) return cyc ? GANJI_KO(cyc.ganji) : "첫 대운 전";
  const mo = shift.startKst ? `${Number(shift.startKst.slice(5, 7))}월` : (() => { const a = Number(shift.startRange!.earliestKst.slice(5, 7)), b = Number(shift.startRange!.latestKst.slice(5, 7)); return a === b ? `${a}월` : `${a}~${b}월`; })();
  return `${prev ? GANJI_KO(prev.ganji) : "첫 대운 전"} → ${GANJI_KO(shift.ganji)}(${mo})`;
}
const SRC = { db: "engine(saju) + knowledge-v5/timeline + paid/knowledge(period)", version: "p5-v1" };

type Rel = { readonly kind: string; readonly positions: readonly string[] };
type Incoming = { pillar: Pillar; tg: TenGod; btg: TenGod; rels: string[]; relList: Rel[]; stage: string; gongmang: boolean };
function incoming(m: PersonMaterial, position: "annual" | "monthly", pillar: Pillar): Incoming {
  const r = analyzeIncoming(m.saju, position, pillar);
  const relList = r.relations.map(x => ({ kind: String(x.kind), positions: x.members.filter(mm => mm.position !== position).map(mm => String(mm.position)) }));
  const rels = relList.map(x => `${x.positions.map(p => POS_KO[p] ?? p).join("·")}와 ${REL_KO[x.kind] ?? x.kind}`);
  const uniq = [...new Map(relList.map(x => [`${x.kind}:${x.positions.join(",")}`, x])).values()];
  return { pillar, tg: r.stemTenGod, btg: r.branchTenGod, rels: [...new Set(rels)], relList: uniq, stage: String(r.twelveStage), gongmang: r.gongmang };
}

// ── H1(S5-C2 답): 달 · 해의 「나에게 걸리는 것」 뜻 줄 ───────────
/** 궁위 영역(연 · 월 · 일 · 시주)과 관계 뜻 — 답 2장 H1 세부 그대로. 합 · 충은 좋다 · 나쁘다가 아니라 그 자리가 묶이는지 · 흔들리는지다. */
// S5-E 답 1장 3: 고객에게 형제가 있는지는 입력에 없다 → 작가에게 넘기는 영역 말에서 「형제」를 뺀다(월주 = 일터 · 사회, 비겁 = 동료 · 친구). 자미 형제궁은 궁 이름 그대로.
const POS_AREA: Readonly<Record<string, string>> = { year: "집안 · 윗사람 · 바깥 평판", month: "일터 · 사회", day: "나 · 배우자", hour: "자녀 · 후배 · 앞날" };
const REL_MEANING: Readonly<Record<string, string>> = { STEM_HAP: "묶임 · 끌림", YUKHAP: "묶임 · 끌림", SAMHAP: "묶임 · 끌림", BANGHAP: "묶임 · 끌림", CHUNG: "흔들림 · 이동 · 바뀜", STEM_CHUNG: "흔들림 · 이동 · 바뀜", HYEONG: "마찰 · 조정", HAE: "서운함 · 틈", PA: "계획 어긋남", WONJIN: "미묘한 불편" };
const KIND_RANK: Readonly<Record<string, number>> = { CHUNG: 0, STEM_CHUNG: 0, STEM_HAP: 1, YUKHAP: 1, SAMHAP: 1, BANGHAP: 1, HYEONG: 2, HAE: 3, PA: 4, WONJIN: 5 };
const POS_RANK: Readonly<Record<string, number>> = { day: 0, month: 1, year: 2, hour: 3 };
export const REL_LINES_MAX = 2;
/**
 * 원국 관계 줄: 일주 · 월주와의 충 · 합 · 형 먼저, 그다음 관계 종류 · 자리 순. 시간을 모르면 시주는 없다. 앞에서 REL_LINES_MAX개.
 * 같은 무리 안에서는 앞 달 · 해에 이미 넘긴 줄(seen)을 뒤로 — 같은 줄이 여러 달에 가면 같은 문장이 되풀이되기 쉽다(H2).
 */
function relLines(rels: readonly Rel[], timeKnown: boolean, seen: Set<string>): { lines: string[]; positions: string[] } {
  const keyOf = (r: Rel) => `${r.kind}:${r.positions.join(",")}`;
  const rank = (r: Rel) => { const pr = Math.min(...r.positions.map(p => POS_RANK[p] ?? 9)), kr = KIND_RANK[r.kind] ?? 9; return [pr <= 1 && kr <= 2 ? 0 : 1, seen.has(keyOf(r)) ? 1 : 0, kr, pr]; };
  const cmp = (a: number[], b: number[]) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || a[3] - b[3];
  const picked = rels.filter(r => r.positions.length && (timeKnown || !r.positions.includes("hour"))).map(r => ({ r, k: rank(r) })).sort((a, b) => cmp(a.k, b.k)).slice(0, REL_LINES_MAX);
  for (const { r } of picked) seen.add(keyOf(r));
  // S5-C3 답 2-2: 줄에는 자리 · 관계 이름만(「월주 · 충」). 궁위 뜻 · 관계 뜻은 지침 표(UNIT_RULES)에 한 번만.
  return { lines: picked.map(({ r }) => `원국 관계: ${r.positions.map(p => POS_KO[p]).join("·")} · ${REL_KO[r.kind] ?? r.kind}`), positions: [...new Set(picked.flatMap(({ r }) => r.positions))] };
}
/** S5-C3 답 2-2: 달 · 해에 쓰는 영역 하나 — 천간 십성 묶음별 후보(답 표). */
const GROUP_PICK_AREA: Readonly<Record<string, readonly [string, string]>> = { WEALTH: ["돈", "일터"], OFFICER: ["일터", "윗사람"], OUTPUT: ["표현", "후배"], RESOURCE: ["배움", "윗사람"], PEER: ["동료", "친구"] };
/**
 * 영역 고르기: 바로 앞 달 · 해와 같은 영역은 피하고(이웃끼리 돌림), 남은 후보 가운데 그 달 · 해 원국 관계 자리의 궁위 뜻에 든 말(월주 → 일터, 연주 → 윗사람, 시주 → 후배)을 먼저,
 * 그다음 덜 쓴 것. 줄: 「영역: 일터(이 달 천간 편재 · 재성)」.
 */
function areaPicker(unit: "달" | "해") {
  let prev: string | null = null;
  const used = new Map<string, number>();
  return (tg: TenGod, positions: readonly string[]): string => {
    const g = groupOf(tg), posWords = positions.map(p => POS_AREA[p] ?? "").join(" ");
    const cands = GROUP_PICK_AREA[g].filter(a => a !== prev);
    const pick = [...cands].sort((a, b) => Number(posWords.includes(b)) - Number(posWords.includes(a)) || (used.get(a) ?? 0) - (used.get(b) ?? 0))[0];
    prev = pick; used.set(pick, (used.get(pick) ?? 0) + 1);
    return `영역: ${pick}(이 ${unit} 천간 ${TEN_GOD_KO[tg]} · ${GROUP_KO[g]})`;
  };
}
/** 측정 결: 십성 묶음 ↔ 측정 면(답 2장 H1 세부). */
const GROUP_FACETS: Readonly<Record<string, readonly FacetId[]>> = { PEER: ["lead", "drive", "guard"], OUTPUT: ["emo", "imag", "mood"], WEALTH: ["gain", "guard", "plan"], OFFICER: ["worry", "plan", "trust"], RESOURCE: ["inq", "sense"] };
/**
 * 그 달 · 해 천간 십성(없으면 지지 본기) 묶음의 측정 면 가운데 스스로 답한 값이 가장 뚜렷한 극(가운데 41~59는 뺌 — leanBand).
 * 같은 묶음이 다시 나오면 다음으로 뚜렷한 면으로 돌린다(같은 결 문장이 달마다 되풀이되지 않게 — H2와 함께).
 */
function grainPicker(m: PersonMaterial) {
  const used = new Map<string, number>();
  return (tg: TenGod, btg: TenGod): { line: string; facet: FacetId } | null => {
    if (!m.measure) return null;
    for (const t of [tg, btg]) {
      const g = groupOf(t), cands = GROUP_FACETS[g].map(f => ({ f, s: m.measure!.facets[f].self })).filter(x => x.s && x.s.pole !== "mid").sort((a, b) => Math.abs(b.s!.pct - 50) - Math.abs(a.s!.pct - 50));
      if (!cands.length) continue;
      const n = used.get(g) ?? 0; used.set(g, n + 1);
      const c = cands[n % cands.length];
      // S5-C3 답 2-2: 측정 결은 측정 사실로만(「계획 87%(계획대로)」) — 「뚜렷함」 같은 라벨 없이. 어느 십성 묶음에서 골랐는지는 basis에만.
      return { facet: c.f, line: `측정 결: ${FACET_TEXT[c.f].name} ${c.s!.pct}%(${c.s!.pole === "+" ? FACET_TEXT[c.f].high : FACET_TEXT[c.f].low})` };
    }
    return null;
  };
}
const ganjiTenGods = (dm: HeavenlyStem, ganji: string) => ({ tg: getTenGod(dm, ganji[0] as HeavenlyStem), btg: getTenGod(dm, HIDDEN_STEMS[ganji[1] as EarthlyBranch].find(h => h.kind === "MAIN")!.stem as HeavenlyStem) });
/** 대운 겹침: 그 달 · 해 십성이 그때 대운과 같은 십성일 때(천간 · 지지 본기 어느 쪽이든). */
function sameGodLine(unit: "달" | "해", tg: TenGod, btg: TenGod, dm: HeavenlyStem, dayunGanji: string): string | null {
  const d = ganjiTenGods(dm, dayunGanji), hits = [["천간", tg], ["지지 본기", btg]].filter(([, t]) => t === d.tg || t === d.btg);
  if (!hits.length) return null;
  // S5-C3 답 2-2: 사실만(「10년 흐름이 한 번 더 겹친다」 같은 풀이 없이).
  return `대운 겹침: 이 ${unit} ${hits.map(([w, t]) => `${w} ${TEN_GOD_KO[t]}`).join(" · ")} — 대운 ${GANJI_KO(dayunGanji)}(${TEN_GOD_KO[d.tg]} · ${TEN_GOD_KO[d.btg]})에도 같은 십성`;
}
const firstSentence = (t: string | undefined) => (t ?? "").split(/(?<=[.!?])\s+/)[0]?.trim() ?? "";
/** H4: 자미 궁 뜻 · 사화 뜻(검수된 v5 한 줄 그대로 — zw:palace · zw:mutagen의 easyName · oneLiner). 사화 낱말은 답 2장 H4. */
const MUT_WORD: Readonly<Record<string, string>> = { rok: "순조 · 재물", gwon: "힘 · 주도", gwa: "이름 · 평판", gi: "마음이 묶임 · 공들임" };
function ziweiLines(head: string, palace: PalaceId, mutagens: readonly { mutagen: MutagenId; star: string; palace: PalaceId }[]): string[] {
  const zk = loadZiweiKnowledge();
  const pal = (id: PalaceId) => { const e = zk.palaces.get(id); return `${PALACE_NAMES[id].ko}(${palaceEasy(id, e?.easyName ?? PALACE_NAMES[id].easy)} — ${e?.oneLiner ?? ""})`; };
  const mut = (id: MutagenId) => { const e = zk.mutagens.get(id); return `${MUT_KO[id]}(${MUT_WORD[id]} — ${e?.oneLiner ?? ""})`; };
  return [`궁 뜻: ${head} ${pal(palace)}`, ...mutagens.map(x => `사화 → 궁: ${MUT_KO[x.mutagen]} ${STAR_NAMES[x.star as keyof typeof STAR_NAMES].ko} → ${PALACE_NAMES[x.palace].ko} — 궁 뜻 ${pal(x.palace)} × 사화 뜻 ${mut(x.mutagen)}`)];
}
/** 궁위 · 관계 뜻 표(S5-C3 답 2-2 — 지침에 한 번만). */
const POS_TABLE = `  | 자리 | 뜻 |
  | --- | --- |
${(["year", "month", "day", "hour"] as const).map(p => `  | ${POS_KO[p]} | ${POS_AREA[p]} |`).join("\n")}
  - 관계 뜻: ${[...Object.entries(REL_MEANING).reduce((mm, [kk, v]) => mm.set(v, [...(mm.get(v) ?? []), REL_KO[kk]]), new Map<string, string[]>())].map(([v, ks]) => `${ks.join(" · ")} = ${v}`).join(" / ")}`;
/** 달 · 해 장 공통 지침(두 책 addendum 끝에 붙인다). */
const UNIT_RULES = (u: "달" | "해") => `
- ${u} 장의 재료는 카드 lines다: 원국 관계 > 영역 > 측정 결 > 대운 겹침 > 그림 순으로 무게를 둔다. 그림(계절 · 자연)은 한 문장까지만 쓰고, 십성 일반론으로 채우지 않는다. 줄 이름(「원국 관계:」「영역:」「측정 결:」)은 옮기지 않고 뜻을 문장으로 풀어 쓴다.
- 원국 관계 줄은 자리 · 관계 이름뿐이다(「월주 · 충」). 자리 · 관계의 뜻은 아래 표로 읽고, 그 ${u}에 쓰는 영역은 「영역」 줄의 하나다 — 궁위 뜻을 한꺼번에 늘어놓지 않는다(자리 하나에 뜻 여럿을 잇는 나열은 책 전체 1번까지).
${POS_TABLE}
- 원국 관계(합 · 충 · 형 · 해 · 파 · 원진)는 이 ${u}에 어느 자리가 묶이거나 흔들리기 쉬운지의 근거로만 쓴다. 합은 좋고 충은 나쁘다고 쓰지 않고, 성격을 말하는 근거로 쓰지 않는다. 「합은 좋은 일, 충은 나쁜 일이라는 뜻이 아니에요」 같은 해명은 책 전체 1번까지 — 처음 원국 관계를 말하는 곳(세운은 2장)에서 한 번만.
- 측정 결 줄은 측정 사실이다(「계획 87%(계획대로)」). 라벨로 말하지 말고 그 ${u}의 행동으로 보여 준다(「~결이 뚜렷한 당신」「~결이 뚜렷하다고 답했어요」는 책 전체 3번까지). 숫자(%)는 쓰지 않는다.
- 대운 겹침 줄은 사실이다. 「10년 흐름의 결이 이 ${u}에 한 번 더 겹쳐요」 같은 문장은 책 전체 1번까지 — 그 밖의 ${u}에는 겹치는 십성이 이 ${u}에 무엇을 하는지로 쓴다.
${u === "달" ? `- 달 장은 소제목 둘로 쓴다: 본문 소제목 하나(그 달의 결을 내용으로 — 「### ~한 달」) + 「### 해 볼 것: …」 하나. 본문을 소제목 없이 해 볼 것만 두지 않는다.
` : ""}- 해 볼 것은 그 ${u}의 근거(원국 관계 · 영역 · 측정 결 · 십성) 하나를 같은 절 안에서 이어 쓴다. 일찍 자기 · 물 마시기 · 걷기 · 햇볕 쬐기처럼 누구에게나 맞는 생활 팁은 쓰지 않는다.
- 장면은 「~하는 날이 와요」「~할 때가 오기 쉬워요」처럼 가능성으로 쓴다. 앞날의 장면을 사실로 못 박지 않는다(「정리한 사람은 당신이에요」처럼 쓰지 않는다).
- ${u === "달" ? "앞달과 견주는 문장(「앞달이 ~였다면」「앞달과 달리」)" : "앞 해와 견주는 문장(「앞 해가 ~였다면」「앞 해와 달리」)"}으로 열지 않는다(책 전체 2번까지). 여는 꼴은 장 notes대로.
- notes에 「같은 십성」 줄이 있으면 그 십성 풀이는 앞 ${u}에서 이미 했다 — 그 줄의 문장 · 구절을 다시 쓰지 않고 이 ${u}의 원국 관계 · 영역 · 측정 결 중심으로 쓴다.
- 자미 카드 lines(궁 뜻 × 사화 뜻)는 줄마다 한 문장씩 「그 궁 뜻 × 사화 뜻」으로 풀어 쓴다(사건 단정 없이). 궁 이름만 늘어놓거나 「스스로 대 보세요」「어느 자리에 해당하는지 짚어 보세요」처럼 해석을 독자에게 넘기지 않는다.${u === "해" ? `
- 해 장에 brief가 붙은 대운 카드는 그 해가 속한 대운이다 — 이름 · 근거로만 부르고, 대운의 뜻은 대운 장에서 이미 썼으니 다시 풀지 않는다.` : ""}`;
/** v14(P3 답 2 · 2장 B): 위 줄에서 횟수 상한(궁위 나열 1 · 해명 1 · 「결이 뚜렷」 3 · 대운 겹침 1 · 앞달/앞 해 2 · 그림 한 문장)을 뺀 판 — C33 · C23(후보)이 센다. */
const UNIT_RULES_V14 = (u: "달" | "해") => `
- ${u} 장의 재료는 카드 lines다: 원국 관계 > 영역 > 측정 결 > 대운 겹침 > 그림 순으로 무게를 둔다. 그림(계절 · 자연)이나 십성 일반론으로 채우지 않는다. 줄 이름(「원국 관계:」「영역:」「측정 결:」)은 옮기지 않고 뜻을 문장으로 풀어 쓴다.
- 원국 관계 줄은 자리 · 관계 이름뿐이다(「월주 · 충」). 자리 · 관계의 뜻은 아래 표로 읽고, 그 ${u}에 쓰는 영역은 「영역」 줄의 하나다 — 궁위 뜻을 한꺼번에 늘어놓지 않는다.
${POS_TABLE}
- 원국 관계(합 · 충 · 형 · 해 · 파 · 원진)는 이 ${u}에 어느 자리가 묶이거나 흔들리기 쉬운지의 근거로만 쓴다. 합은 좋고 충은 나쁘다고 쓰지 않고, 성격을 말하는 근거로 쓰지 않는다.
- 측정 결 줄은 측정 사실이다(「계획 87%(계획대로)」). 라벨로 말하지 말고 그 ${u}의 행동으로 보여 준다. 숫자(%)는 쓰지 않는다.
- 대운 겹침 줄은 사실이다. 겹치는 십성이 이 ${u}에 무엇을 하는지로 쓴다.
${u === "달" ? `- 달 장은 소제목 둘로 쓴다: 본문 소제목 하나(그 달의 결을 내용으로 — 「### ~한 달」) + 「### 해 볼 것: …」 하나. 본문을 소제목 없이 해 볼 것만 두지 않는다.
` : ""}- 해 볼 것은 그 ${u}의 근거(원국 관계 · 영역 · 측정 결 · 십성) 하나를 같은 절 안에서 이어 쓴다. 일찍 자기 · 물 마시기 · 걷기 · 햇볕 쬐기처럼 누구에게나 맞는 생활 팁은 쓰지 않는다.
- 장면은 「~하는 날이 와요」「~할 때가 오기 쉬워요」처럼 가능성으로 쓴다. 앞날의 장면을 사실로 못 박지 않는다(「정리한 사람은 당신이에요」처럼 쓰지 않는다).
- notes에 「같은 십성」 줄이 있으면 그 십성 풀이는 앞 ${u}에서 이미 했다 — 그 줄의 문장 · 구절을 다시 쓰지 않고 이 ${u}의 원국 관계 · 영역 · 측정 결 중심으로 쓴다.
- 자미 카드 lines(궁 뜻 × 사화 뜻)는 줄마다 한 문장씩 「그 궁 뜻 × 사화 뜻」으로 풀어 쓴다(사건 단정 없이). 궁 이름만 늘어놓거나 「스스로 대 보세요」「어느 자리에 해당하는지 짚어 보세요」처럼 해석을 독자에게 넘기지 않는다.${u === "해" ? `
- 해 장에 brief가 붙은 대운 카드는 그 해가 속한 대운이다 — 이름 · 근거로만 부르고, 대운의 뜻은 대운 장에서 이미 썼으니 다시 풀지 않는다.` : ""}`;
const unitRules = (u: "달" | "해", guide: PaidGuide) => (guide === "v13" ? UNIT_RULES(u) : UNIT_RULES_V14(u));
const UNIT_Q = (u: "달" | "해") => [`이 ${u}의 결은?(월주 · 간지 · 십성 · 날짜는 카드 그대로. 카드 lines의 원국 관계 · 영역 · 측정 결 · 대운 겹침으로 쓰고, 그림은 한 문장까지)`, `이 ${u}에 해 볼 것 한 가지는?(이 ${u}의 근거 — 원국 관계 · 영역 · 측정 결 · 십성 — 하나를 같은 절 안에서 이어 쓴다. 누구에게나 맞는 생활 팁 없이, 날짜 · 결과 약속 없이)`];
const openersOf = (lines: readonly string[]) => [...(lines.some(l => l.startsWith("원국 관계:")) ? ["원국 관계부터"] : []), ...(lines.some(l => l.startsWith("측정 결:")) ? ["측정 결부터"] : []), "결론부터", "장면부터", ...(lines.some(l => l.startsWith("그림")) ? ["계절부터"] : [])];
function periodScenes(tg: TenGod, layer: "annual" | "major"): Partial<Record<Area, { text: string }[]>> {
  const pk = loadPaidKnowledge(), sup = pk.period.get(tg), out: Partial<Record<Area, { text: string }[]>> = {};
  for (const [d, list] of Object.entries(sup?.[layer].periodScenes ?? {})) { const a = DOMAIN_AREA[d]; if (a) out[a] = (list ?? []).filter(x => x.requires.relationship === "any" && x.requires.children === "any" && x.requires.job === "any").map(x => ({ text: x.text })).slice(0, 2); }
  return out;
}

export type TimelineBook = { readonly product: "annual_fortune" | "major_fortune"; readonly m: PersonMaterial; readonly plan: readonly ChapterPlan[]; readonly addendum: string; readonly facts: readonly string[]; readonly table: readonly Record<string, string>[] };
const pc = (c: CardDraft, id: string): PaidCard => ({ ...c, id } as PaidCard);
const refOf = (c: PaidCard, part: "core" | Area = "core") => ({ ref: part === "core" ? c.id : `${c.id}.${part}`, card: c.id, part });

// ── 세운 ─────────────────────────────────────────────
export function annualBook(person: PaidPerson, year: number, asOf: string, kv: string, guide: PaidGuide = "v13"): TimelineBook {
  const k = loadKnowledge();
  const base = assemblePerson(person, asOf, kv, { selfFacets: ["gain", "guard", "worry"], maps: ["map:focus"], axis: () => false });
  const keep = base.cards.filter(c => c.basis.family === "dayMaster" || c.basis.family === "dayPillar" || (c.lens === "mbti" && !c.key.includes(":")) || c.lens === "measureSelf");
  const yp = getAnnualPillar(year), yi = incoming(base, "annual", yp), yg = `${yp.stem}${yp.branch}`, gk = k.ganji.get(yg), tp = k.tenGodPeriod.get(yi.tg as never) as unknown as { year: { meaning: string; keywords: string[] } } | undefined;
  const pk = loadPaidKnowledge(), sup = pk.period.get(yi.tg);
  const yearCard = pc(genderScenes({ lens: "myeongri", key: `p5:year:${year}`, name: `${year} ${GANJI_KO(yg)}년(${TEN_GOD_KO[yi.tg]} · ${TEN_GOD_KO[yi.btg]})`, where: `${year}년 세운 ${GANJI_KO(yg)} — 일간에게 천간 ${withJosa(GANJI_KO(yg)[0], "은/는")} ${TEN_GOD_KO[yi.tg]}, 지지 ${GANJI_KO(yg)[1]}(본기)${josa(GANJI_KO(yg)[1], "은/는")} ${TEN_GOD_KO[yi.btg]}${yi.rels.length ? ` · 원국 ${yi.rels.join(" · ")}` : ""}`,
    basis: { family: "seun", ganji: yg, tenGod: yi.tg, branchTenGod: yi.btg }, tags: {}, strength: "strong", salience: 3, meaning: [gk?.year.mood, tp?.year.meaning].filter(Boolean).join(" "), image: gk?.image ?? null, good: fixKeywords(gk?.year.keywords ?? [], [groupOf(yi.tg), groupOf(yi.btg)]), overuse: sup ? [sup.annual.periodShadow] : [], scenes: periodScenes(yi.tg, "annual"), ...(sup ? { review: [`paid:period:${yi.tg}`] } : {}), source: SRC }, person.gender), "y1");
  const bridge = getMonthlyPillars(year - 1)[11], months = getMonthlyPillars(year);
  const monthList = [{ m: bridge, idx: 0 }, ...months.map((mm, i) => ({ m: mm, idx: i + 1 }))];
  const ends = [...months.map(x => x.startKst), getMonthlyPillars(year + 1)[0].startKst];
  // H1: 달마다 원국 관계 · 측정 결 · 대운 겹침 · 계절 그림 한 문장(lines). H2: 같은 천간 십성이 두 번째인 달은 십성 풀이 글 없이(repeatOf · 피할 문장은 장 notes).
  const dm = base.saju.pillars.day.stem as HeavenlyStem, timeKnown = base.time.precision !== "unknown";
  const dyA = dayunOf(base, asOf), cycles = dyA.ok ? dyA.cycles : [];
  const startOf = (c: (typeof cycles)[number], edge: "early" | "late") => Date.parse(c.startKst ?? (edge === "early" ? c.startRange!.earliestKst : c.startRange!.latestKst));
  const grain = grainPicker(base), area = areaPicker("달"), firstTg = new Map<string, { label: string; text: string }>(), relSeen = new Set<string>();
  const monthCards = monthList.map(({ m: mm, idx }) => {
    const inc = incoming(base, "monthly", mm.pillar), g = `${mm.pillar.stem}${mm.pillar.branch}`, gm = k.ganji.get(g), tpm = k.tenGodPeriod.get(inc.tg as never) as unknown as { month?: { meaning: string } } | undefined;
    const calM = Number(mm.startKst.slice(5, 7)), calY = Number(mm.startKst.slice(0, 4));
    const label = `${calY !== year ? `${calY}년 ` : ""}${calM}월`, tgText = tpm?.month?.meaning ?? "", first = firstTg.get(inc.tg);
    if (!first && tgText) firstTg.set(inc.tg, { label, text: tgText });
    const cyc = [...cycles].reverse().find(c => startOf(c, "late") <= Date.parse(mm.startKst)) ?? null;
    const shift = cycles.find(c => { const t = startOf(c, "early"); return t >= Date.parse(mm.startKst) && t < Date.parse(ends[idx]); }), prevC = shift ? cycles[cycles.indexOf(shift) - 1] ?? null : null;
    const gr = grain(inc.tg, inc.btg), season = firstSentence(gm?.month.mood);
    const rl = relLines(inc.relList, timeKnown, relSeen);
    const lines = [...rl.lines, area(inc.tg, rl.positions), ...(gr ? [gr.line] : []),
      ...(shift ? [`대운 겹침: 이 달 안 ${shift.startKst ? koDate(shift.startKst) : ymRangeKo(shift.startRange!)}에 ${prevC ? `${GANJI_KO(prevC.ganji)} 대운이 끝나고 ` : ""}${GANJI_KO(shift.ganji)} 대운이 시작한다 — 대운 전환 달`] : []),
      ...(cyc ? [sameGodLine("달", inc.tg, inc.btg, dm, cyc.ganji)].filter((x): x is string => Boolean(x)) : []),
      ...(season ? [`그림(계절, 한 문장까지): ${season}`] : [])];
    return pc({ lens: "myeongri", key: `p5:month:${idx}`, name: `${calY !== year ? `${calY}년 ` : ""}${calM}월 · ${GANJI_KO(g)}월(${TEN_GOD_KO[inc.tg]} · ${TEN_GOD_KO[inc.btg]})${idx === 0 ? ` — ${year - 1}년 ${GANJI_KO(`${getAnnualPillar(year - 1).stem}${getAnnualPillar(year - 1).branch}`)}년 마지막 달` : ""}`,
      where: `${koDate(mm.startKst)} 절입부터 ${koDate(ends[idx])} 절입 전까지 — 일간에게 천간 ${TEN_GOD_KO[inc.tg]}, 지지 본기 ${TEN_GOD_KO[inc.btg]}${inc.rels.length ? ` · 원국 ${inc.rels.join(" · ")}` : ""}`,
      basis: { family: "wolun", index: idx, ganji: g, tenGod: inc.tg, branchTenGod: inc.btg, startKst: mm.startKst, endKst: ends[idx], lines, grain: gr?.facet ?? null, ...(first ? { repeatOf: first.label, repeatText: first.text } : {}) }, tags: {}, strength: "medium", salience: 1, meaning: first ? "" : tgText, image: null, good: [], overuse: [], scenes: {}, source: SRC }, `mo${idx}`);
  });
  // 자미 유년(시간 앎만): 유년 명궁 · 유년 사화 궁. 글감(유년 사화 × 궁)은 없어 사실 줄만(Q4-5).
  let zwCard: PaidCard | null = null, sure: Area[] = [];
  if (base.ziwei) {
    const f = annualFlow(base.ziwei, year), life = base.ziwei.palaces.find(p => p.id === f.lifePalace)!;
    zwCard = pc({ lens: "ziwei", key: `p5:zwyear:${year}`, name: `${year} 유년: 유년 명궁 ${PALACE_NAMES[f.lifePalace].ko}`, where: `유년 명궁 ${PALACE_NAMES[f.lifePalace].ko}(${life.branch}) 주성 ${life.majors.map(s => STAR_NAMES[s].ko).join(" · ") || "없음"} · ${f.mutagens.map(x => `${MUT_KO[x.mutagen]} ${STAR_NAMES[x.star].ko} → ${PALACE_NAMES[x.palace].ko}`).join(" · ")}`,
      basis: { family: "yunyeon", lifePalace: f.lifePalace, mutagens: f.mutagens, lines: ziweiLines("유년 명궁", f.lifePalace, f.mutagens) }, tags: {}, strength: "medium", salience: 2, meaning: "", image: null, good: [], overuse: [], scenes: {}, source: { db: "engine(ziwei annualFlow)", version: "p5-v1" } }, "zy1");
    const mArea = new Set([GROUP_AREA[groupOf(yi.tg)], GROUP_AREA[groupOf(yi.btg)]]);
    const zArea = new Set([PALACE_AREA[f.lifePalace], ...f.mutagens.map(x => PALACE_AREA[x.palace])].filter((x): x is Area => Boolean(x)));
    sure = [...mArea].filter(a => zArea.has(a));
  }
  const cards = [...keep, yearCard, ...(zwCard ? [zwCard] : []), ...monthCards];
  const m: PersonMaterial = { ...base, cards, judgements: [] };
  const sureAreas = sure.map(a => AREA_KO[a]).join(" · ");
  // S5-A 답 2: 「확실한」이라는 말 없이. 화면 줄(facts)과 작가 줄(notes)을 나눈다 — 작가 줄은 「함께 가리킨다」까지만, 일이 생긴다고 쓰지 않게.
  const sureScreen = base.ziwei ? (sure.length ? `${year}년은 두 체계가 같은 곳을 가리키는 해 — 명리 세운(${TEN_GOD_KO[yi.tg]} · ${TEN_GOD_KO[yi.btg]})과 자미 유년이 함께 가리키는 영역: ${sureAreas}` : `${year}년은 명리 세운과 자미 유년이 같은 영역을 가리키지 않는다`) : "태어난 시간을 몰라 자미 유년이 없다 — 명리 세운만으로 본다";
  const sureLine = base.ziwei ? (sure.length ? `사실(해 단위): ${year}년은 두 체계가 같은 곳을 가리키는 해다 — 명리 세운(${TEN_GOD_KO[yi.tg]} · ${TEN_GOD_KO[yi.btg]})과 자미 유년이 ${sureAreas} 영역을 함께 가리킨다. 「두 체계가 이 영역을 함께 가리킨다」까지만 쓰고, 「이 영역에 일이 생긴다」처럼 쓰지 않는다.` : `사실: ${year}년은 명리 세운과 자미 유년이 같은 영역을 가리키지 않는다 — 두 체계가 겹친다는 말을 쓰지 않는다.`) : "사실: 태어난 시간을 몰라 자미 유년이 없다 — 두 체계가 겹친다는 말을 쓰지 않는다.";
  const plan: ChapterPlan[] = [];
  let n = 1;
  plan.push({ n: n++, id: "summary", title: `한눈에 보는 ${year}년`, questions: [`한 줄로 말하면 ${year}년은 어떤 해인가?(\`[결론]\` 줄 하나만)`], parts: [refOf(yearCard)], judgements: [], notes: [] });
  plan.push({ n: n++, id: "year", title: `${year}년의 결`, questions: ["올해 세운의 결은?(세운 카드 그대로)", ...(zwCard ? ["자미 유년은?(카드 lines의 궁 뜻 × 사화 뜻으로 줄마다 한 문장씩 — 유년 명궁은 이 해에 무게가 실리는 칸, 사건 단정 없이)"] : []), "두 체계가 같은 곳을 가리키는 영역은?(notes 「두 체계」 줄 그대로 — 일이 생긴다고 쓰지 않음, 줄이 없으면 쓰지 않음)"], parts: [refOf(yearCard), ...(zwCard ? [refOf(zwCard)] : [])], judgements: [], notes: [sureLine, ...(zwCard ? ["사실: 자미 유년은 양력 해 간지 기준이라 1월~입춘 전은 명리 해와 다를 수 있다."] : [])] });
  const areas = (Object.keys(yearCard.scenes) as Area[]).filter(a => yearCard.scenes[a]?.length);
  if (areas.length) plan.push({ n: n++, id: "consult-year", title: `${year}년 영역별 흐름`, questions: ["영역마다 올해 생기기 쉬운 장면과 해 볼 것은?(절 하나에 영역 하나, 날짜 · 사건 단정 없이)"], parts: areas.map(a => refOf(yearCard, a)), judgements: [], notes: ["근거 설명은 앞 장에서 끝났다. 장면과 행동만."] });
  const selfCards = keep.filter(c => c.lens === "measureSelf");
  if (selfCards.length) plan.push({ n: n++, id: "measure", title: `${year}년을 맞는 나의 방식`, questions: ["얻기 · 지키기 · 걱정으로 본 당신은 이 해를 어떻게 맞나?"], parts: selfCards.map(c => refOf(c)), judgements: [], notes: ["다른 렌즈는 이 장에서 말하지 않는다."] });
  for (const mc of monthCards) plan.push({ n: n++, id: `month-${String(mc.basis.index)}`, title: mc.name.replace(/\(.*$/, "").replace(/ — .*$/, ""), questions: UNIT_Q("달"), parts: [refOf(mc)], judgements: [],
    notes: [`사실: 이 달은 ${koDate(String(mc.basis.startKst))}(절입)부터 ${koDate(String(mc.basis.endKst))} 절입 전까지(엔진).`, ...(mc.basis.repeatOf ? [`같은 십성: 이 달 천간 ${TEN_GOD_KO[String(mc.basis.tenGod)]} 풀이는 ${String(mc.basis.repeatOf)}에 이미 넘겼다 — 피할 문장: 「${String(mc.basis.repeatText)}」`] : [])],
    openers: openersOf(mc.basis.lines as string[]) });
  const table = monthCards.map(mc => ({ 달: mc.name.replace(/\(.*$/, ""), 시작: String(mc.basis.startKst).slice(0, 16).replace("T", " "), 월주: GANJI_KO(String(mc.basis.ganji)), 천간: TEN_GOD_KO[String(mc.basis.tenGod)], 지지: TEN_GOD_KO[String(mc.basis.branchTenGod)], 원국: mc.where.includes("원국") ? mc.where.split("원국 ")[1] : "—" }));
  // P-4d 답 2장 a: 「달마다」 표 맨 위 해 줄(굵게) — 글머리 줄(yearCard.where)과 같은 셈(yi). 시작 = 입춘 절입(인월 = 2월 줄의 시작). 사실 줄(화면)만 — table · 카드 · addendum(작가 입력)은 그대로.
  const yearRow = `| **${year}년 · ${GANJI_KO(yg)}년** | ${months[0].startKst.slice(0, 16).replace("T", " ")} | ${GANJI_KO(yg)} | ${TEN_GOD_KO[yi.tg]} | ${TEN_GOD_KO[yi.btg]} | ${yi.rels.length ? yi.rels.join(" · ") : "—"} |`;
  const facts = ["| 달 | 시작(절입, KST) | 월주 | 천간 십성 | 지지 본기 십성 | 원국과 관계 |", "| --- | --- | --- | --- | --- | --- |", yearRow, ...table.map(r => `| ${r.달} | ${r.시작} | ${r.월주} | ${r.천간} | ${r.지지} | ${r.원국} |`), "", `- ${yearCard.where}`, `- ${sureScreen}`];
  const addendum = `
# 이 책: ${year}년 세운
- 「올해」는 ${year}년 ${GANJI_KO(yg)}년이다(입춘 기준). 달은 절입으로 나뉜다 — 달 장의 시작 · 끝 날짜와 월주는 notes · 카드 그대로 쓴다.
- 사건 · 날짜를 확정하지 않는다(합격 · 이직 · 연애 시작 · 이별 · 사고 · 병). 「~하기 쉬운 달」「~할 일이 늘기 쉬운 때」처럼 결로 쓴다.
- 「확실한」「확실히」라는 말은 쓰지 않는다(확정 예언 금지). 두 체계가 겹치는 영역은 해 단위에서만, notes 줄이 있을 때만 「두 체계가 같은 곳을 가리키는 해」「두 체계가 이 영역을 함께 가리킨다」로 쓴다. 「이 영역에 일이 생긴다」처럼 쓰지 않고, 달마다 붙이지 않는다.
${unitRules("달", guide)}`;
  return { product: "annual_fortune", m, plan: finalizePlan(plan), addendum, facts, table };
}

// ── 대운 ─────────────────────────────────────────────
export function majorBook(person: PaidPerson, asOf: string, kv: string, guide: PaidGuide = "v13"): TimelineBook {
  const k = loadKnowledge(), pk = loadPaidKnowledge();
  const base = assemblePerson(person, asOf, kv, { axis: () => false, selfFacets: [], maps: [] });
  const dy = dayunOf(base, asOf);
  if (!dy.ok || !dy.current) throw new Error(`대운을 계산하지 못했다: ${dy.ok ? "지금 대운 없음" : dy.error}`);
  const thisYear = sajuYearAt(asOf).year;
  const dCards = dayunDrafts(base, k, pk, true).map(c => genderScenes(c, person.gender));
  const cur = pc(dCards.find(c => c.basis.role === "current")!, "d1"), next = dCards.find(c => c.basis.role === "next") ? pc(dCards.find(c => c.basis.role === "next")!, "d2") : null;
  const keep = base.cards.filter(c => c.basis.family === "dayMaster" || c.basis.family === "dayPillar" || (c.lens === "mbti" && !c.key.includes(":")));
  const years = Array.from({ length: 14 }, (_, i) => thisYear - 3 + i);
  const cycleOf = (y: number) => dy.cycles.find(c => c.startYear <= y && y <= c.endYear) ?? null;
  // H1 · H2: 해마다 원국 관계 · 측정 결 · 대운 겹침 · 자연 그림 한 문장(lines). 같은 천간 십성이 두 번째인 해는 십성 풀이 글 없이.
  const dm = base.saju.pillars.day.stem as HeavenlyStem, timeKnown = base.time.precision !== "unknown";
  const grain = grainPicker(base), area = areaPicker("해"), firstTg = new Map<string, { label: string; text: string }>(), relSeen = new Set<string>();
  const yearCards = years.map((y, i) => {
    const p = getAnnualPillar(y), inc = incoming(base, "annual", p), g = `${p.stem}${p.branch}`, gk = k.ganji.get(g), cyc = cycleOf(y), shift = dy.cycles.find(c => c.startYear === y);
    const prev = shift ? dy.cycles[dy.cycles.indexOf(shift) - 1] ?? null : null, dayunCell = dayunCellOf(cyc, shift, prev);
    const tp = k.tenGodPeriod.get(inc.tg as never) as unknown as { year: { meaning: string } } | undefined;
    const tgText = tp?.year.meaning ?? "", first = firstTg.get(inc.tg);
    if (!first && tgText) firstTg.set(inc.tg, { label: `${y}년`, text: tgText });
    const gr = grain(inc.tg, inc.btg), picture = firstSentence(gk?.year.mood);
    const rl = relLines(inc.relList, timeKnown, relSeen);
    const lines = [...rl.lines, area(inc.tg, rl.positions), ...(gr ? [gr.line] : []),
      ...(shift ? [`대운 겹침: 대운 전환 해 — ${shift.startKst ? koDate(shift.startKst) : ymRangeKo(shift.startRange!)}에 ${prev ? `${GANJI_KO(prev.ganji)} 대운이 끝나고 ` : ""}${GANJI_KO(shift.ganji)} 대운이 시작한다`] : []),
      ...[...new Set([prev?.ganji, cyc?.ganji].filter((x): x is string => Boolean(x)))].map(gz => sameGodLine("해", inc.tg, inc.btg, dm, gz)).filter((x): x is string => Boolean(x)),
      ...(picture ? [`그림(자연, 한 문장까지): ${picture}`] : [])];
    return pc({ lens: "myeongri", key: `p5:y:${y}`, name: `${y} ${GANJI_KO(g)}년(${TEN_GOD_KO[inc.tg]} · ${TEN_GOD_KO[inc.btg]})${y === thisYear ? " — 올해" : ""}`,
      where: `${y}년 세운 ${GANJI_KO(g)} — 일간에게 천간 ${TEN_GOD_KO[inc.tg]}, 지지 본기 ${TEN_GOD_KO[inc.btg]} · 대운 ${dayunCell}${shift ? ` · 이 해 ${shift.startKst ? koDate(shift.startKst) : ymRangeKo(shift.startRange!)}에 대운 ${GANJI_KO(shift.ganji)} 시작` : ""}${inc.rels.length ? ` · 원국 ${inc.rels.join(" · ")}` : ""}`,
      basis: { family: "seun", year: y, ganji: g, tenGod: inc.tg, branchTenGod: inc.btg, dayun: cyc?.ganji ?? null, shift: shift?.ganji ?? null, dayunCell, lines, grain: gr?.facet ?? null, ...(first ? { repeatOf: first.label, repeatText: first.text } : {}) }, tags: {}, strength: "medium", salience: 1, meaning: first ? "" : tgText, image: null, good: fixKeywords(gk?.year.keywords ?? [], [groupOf(inc.tg), groupOf(inc.btg)]), overuse: [], scenes: {}, source: SRC }, `y${i + 1}`);
  });
  // 자미 대한(시간 앎만): 지금 · 다음 대한 궁 · 주성 · 대한 사화. 대한 글감은 없어 사실 줄만(Q4-5).
  const zw: PaidCard[] = [];
  if (base.ziwei && base.ziwei.now.current !== undefined) {
    for (const [i, role] of [[base.ziwei.now.current, "지금"], [base.ziwei.now.next, "다음"]] as const) {
      if (i === undefined) continue;
      const d = base.ziwei.decadals.find(x => x.index === i); if (!d) continue;
      const pal = base.ziwei.palaces.find(p => p.id === d.palace)!, muts = decadalMutagens(base.ziwei, d);
      zw.push(pc({ lens: "ziwei", key: `p5:decadal:${i}`, name: `${role} 대한: ${PALACE_NAMES[d.palace].ko}`, where: `${role} 대한 ${PALACE_NAMES[d.palace].ko}(${d.branch}) 주성 ${pal.majors.map(s => STAR_NAMES[s].ko).join(" · ") || "없음"} · 대한 사화 ${muts.map(x => `${MUT_KO[x.mutagen]} ${STAR_NAMES[x.star].ko} → ${PALACE_NAMES[x.palace].ko}`).join(" · ")}`,
        basis: { family: "decadal", index: i, palace: d.palace, lines: ziweiLines(`${role} 대한 궁`, d.palace, muts) }, tags: {}, strength: "medium", salience: 1.5, meaning: "", image: null, good: [], overuse: [], scenes: {}, source: { db: "engine(ziwei decadals · decadalMutagens)", version: "p5-v1" } }, `zd${zw.length + 1}`));
    }
  }
  const cards = [...keep, cur, ...(next ? [next] : []), ...zw, ...yearCards];
  const m: PersonMaterial = { ...base, cards, judgements: [] };
  const tr = dy.transition;
  // F3(S5-B 답): 상대 시간 · 시 · 분 없이 날짜만(시각은 결과지 표에만).
  // S5-E 답 N1: 사실 줄과 지시를 나눈다 — 결과지 표(facts)에는 사실만, 지시는 작가가 옮겨 적을 수 없는 꼴(「비슷한 분량을 쓴다」)로 notes에만.
  // N4: 다음 대운 시작은 엔진 startYear가 아니라 전환 연 · 월.
  const trFact = tr ? `지금 대운 ${withJosa(GANJI_KO(dy.current.ganji), "은/는")} ${tr.at ? koDate(tr.at) : ymRangeKo(tr.range!)}에 끝나고 ${GANJI_KO(tr.next.ganji)} 대운이 시작한다(엔진)` : next && dy.next ? `다음 대운 ${withJosa(GANJI_KO(String(next.basis.ganji)), "은/는")} ${cycleStartKo(dy.next)}에 시작한다` : "";
  const trLine = trFact ? `사실: ${trFact}.${tr ? " 두 대운에 비슷한 분량을 쓴다." : ""}` : "";
  const plan: ChapterPlan[] = [];
  let n = 1;
  plan.push({ n: n++, id: "summary", title: "한눈에 보는 10년", questions: ["한 줄로 말하면 앞으로 10년은 어떤 흐름인가?(`[결론]` 줄 하나만)"], parts: [refOf(cur), ...(next ? [refOf(next)] : [])], judgements: [], notes: trLine ? [trLine] : [] });
  plan.push({ n: n++, id: "dayun-current", title: `지금 대운 ${GANJI_KO(dy.current.ganji)}`, questions: [tr ? "끝나 가는 지금 대운의 결과, 끝을 어떻게 정리하면 되나?" : "지금 대운의 결은?"], parts: [refOf(cur)], judgements: [], notes: trLine ? [trLine] : [] });
  if (next) plan.push({ n: n++, id: "dayun-next", title: `다음 대운 ${GANJI_KO(String(next.basis.ganji))}`, questions: ["다음 대운의 결은?(시기 · 사건 단정 없이)"], parts: [refOf(next)], judgements: [], notes: trLine ? [trLine] : [] });
  if (zw.length) plan.push({ n: n++, id: "ziwei", title: "자미두수로 본 10년(대한)", questions: ["지금 대한과 다음 대한은?(카드 lines의 궁 뜻 × 사화 뜻으로 줄마다 한 문장씩 — 대한 궁은 그 10년에 무게가 실리는 칸, 사건 단정 없이)"], parts: zw.map(c => refOf(c)), judgements: [], notes: ["사실: 궁 이름 · 주성 · 대한 사화 자리는 카드 그대로. 해석을 독자에게 넘기는 말(「스스로 대 보세요」)은 쓰지 않는다."] });
  // S5-C3 답 2-3: 해 장에 그 해가 속한 대운 카드(전환 해는 둘)를 이름 · 근거만(brief) — 해 장이 자기 대운을 말하는 것은 맞는 일, 뜻은 다시 넘기지 않는다.
  // 전환 해(그 해에 다음 대운이 시작)는 끝나는 지금 대운과 시작하는 다음 대운 둘 다.
  const dayunRefs = (yc: PaidCard) => [cur, ...(next ? [next] : [])].filter(c => [yc.basis.dayun, yc.basis.shift, ...(next && yc.basis.shift === next.basis.ganji ? [cur.basis.ganji] : [])].includes(c.basis.ganji)).map(c => ({ ...refOf(c), brief: true as const }));
  for (const yc of yearCards) plan.push({ n: n++, id: `year-${String(yc.basis.year)}`, title: yc.name.replace(/\(.*$/, ""), questions: UNIT_Q("해"), parts: [refOf(yc), ...dayunRefs(yc)], judgements: [],
    notes: [...(yc.basis.shift ? [`사실: ${yc.where.match(/이 해 [^·]+시작/)?.[0] ?? ""}(엔진).`] : []), ...(yc.basis.repeatOf ? [`같은 십성: 이 해 천간 ${TEN_GOD_KO[String(yc.basis.tenGod)]} 풀이는 ${String(yc.basis.repeatOf)}에 이미 넘겼다 — 피할 문장: 「${String(yc.basis.repeatText)}」`] : [])],
    openers: openersOf(yc.basis.lines as string[]) });
  // 10년 설계: 카드 한 장은 컨설팅 2곳까지라 영역 둘씩 묶는다(일 · 돈 / 관계 · 마음).
  for (const pair of [["work", "money"], ["rel", "mind"]] as const) {
    const parts = pair.flatMap(area => [cur, ...(next ? [next] : [])].filter(c => c.scenes[area]?.length).map(c => refOf(c, area)));
    if (parts.length) plan.push({ n: n++, id: `consult-${pair.join("-")}`, title: `10년 설계 — ${pair.map(a => AREA_KO[a]).join(" · ")}`, questions: pair.map(a => `${AREA_KO[a]}에서 10년을 어떻게 설계하면 되나?(절 하나에 영역 하나, 지금 대운의 끝과 다음 대운을 이어서, 날짜 · 사건 단정 없이)`), parts, judgements: [], notes: ["근거 설명은 앞 장에서 끝났다. 장면과 행동만."] });
  }
  const table = yearCards.map(yc => ({ 해: String(yc.basis.year), 세운: GANJI_KO(String(yc.basis.ganji)), 천간: TEN_GOD_KO[String(yc.basis.tenGod)], 지지: TEN_GOD_KO[String(yc.basis.branchTenGod)], 대운: yc.basis.dayun ? String(yc.basis.dayunCell) : "—", 전환: yc.basis.shift ? `${GANJI_KO(String(yc.basis.shift))} 시작` : "" }));
  const facts = ["| 해 | 세운 | 천간 십성 | 지지 본기 십성 | 대운 | 전환 |", "| --- | --- | --- | --- | --- | --- |", ...table.map(r => `| ${r.해} | ${r.세운} | ${r.천간} | ${r.지지} | ${r.대운} | ${r.전환} |`), "", ...(trFact ? [`- ${trFact}.`] : []), ...(tr?.at ? [`- 대운 전환(엔진 계산 시각): ${GANJI_KO(dy.current.ganji)} → ${GANJI_KO(tr.next.ganji)}, ${tr.at.slice(0, 16).replace("T", " ")}`] : []), `- 대운: ${dy.cycles.slice(0, 8).map(c => `${GANJI_KO(c.ganji)} ${cycleSpanSheet(dy.cycles, c)}`).join(" · ")}`, ...(dayunMonthLine(dy.cycles) ? [`- ${dayunMonthLine(dy.cycles)}`] : [])];
  const addendum = `
# 이 책: 대운(10년 설계)
- 14해(올해 앞 3해 · 올해 · 뒤 10해)와 대운 전환 날짜는 카드 · notes 그대로 쓴다(엔진).
- 사건 · 날짜를 확정하지 않는다(결혼 · 이직 · 병 · 이사). 「~하기 쉬운 해」처럼 결로 쓴다.
- 대운이 곧 바뀌면 지금 대운의 끝과 다음 대운에 비슷한 분량을 쓴다.${unitRules("해", guide)}`;
  return { product: "major_fortune", m, plan: finalizePlan(plan), addendum, facts, table };
}
