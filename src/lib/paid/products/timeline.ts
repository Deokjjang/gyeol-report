/**
 * P5 시기 상품(S4-r4 답 3장): 세운(annual_fortune) · 대운(major_fortune). 뼈대 = 결과지(흐름 표) → 해 · 달(또는 해마다) → 두 체계가 같은 곳을 가리키는 해 → 행동(SPEC §4).
 * 엔진 그대로: 해 기둥 getAnnualPillar(입춘 해) · 절월 getMonthlyPillars(절입 시각) · 원국 대조 analyzeIncoming · 대운 calculateCustomerDayun(sheet.dayunOf) · 자미 annualFlow · decadalMutagens.
 * 세운 해: 시험 회차는 2027 정미(S4-r4 답 Q4-1). 운영 계약 = 상품 설정 연도(annualProductYear(), S5-A 답 5). 두 체계 겹침은 해 단위만(Q4-4 — 자미 월운 엔진 없음).
 * 겹침 규칙(S5-A 보고 · S5-A 답 2 승인): 명리 세운 천간 · 지지(본기) 십성 묶음이 가리키는 영역과 자미 유년 명궁 · 유년 사화(록 · 권 · 과 · 기) 궁의 영역이 겹치는 영역.
 * S5-A 답 2: 화면 · 글에서 「확실한」이라는 말은 쓰지 않는다(확정 예언 금지) — 「두 체계가 같은 곳을 가리키는 해」, 작가에게는 「이 영역에 일이 생긴다」가 아니라 「두 체계가 이 영역을 함께 가리킨다」로 넘긴다(검사 C22).
 */
import { loadKnowledge } from "@/lib/brief/knowledge";
import { sajuYearAt } from "@/lib/brief/chart";
import { analyzeIncoming } from "@/lib/saju/detections/analyze";
import { getAnnualPillar, getMonthlyPillars } from "@/lib/saju/detections/timeline";
import type { Pillar, TenGod } from "@/lib/saju/types";
import { annualFlow, decadalMutagens } from "@/lib/ziwei/horoscope";
import { PALACE_NAMES, STAR_NAMES, type PalaceId } from "@/lib/ziwei/ids";
import { assemblePerson, dayunDrafts, genderScenes, type PersonMaterial } from "../assemble";
import type { Area, CardDraft, PaidCard } from "../cards/types";
import { withScenePlaces, type ChapterPlan } from "../edit";
import { loadPaidKnowledge } from "../knowledge";
import type { PaidPerson } from "../people";
import { dayunOf } from "../sheet";
import { GROUP_GODS, TEN_GOD_KO } from "./common";
import { josa, withJosa } from "../josa";
import { koDate } from "../textChecks";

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

type Incoming = { pillar: Pillar; tg: TenGod; btg: TenGod; rels: string[]; stage: string; gongmang: boolean };
function incoming(m: PersonMaterial, position: "annual" | "monthly", pillar: Pillar): Incoming {
  const r = analyzeIncoming(m.saju, position, pillar);
  const rels = r.relations.map(x => `${x.members.filter(mm => mm.position !== position).map(mm => POS_KO[mm.position as string] ?? String(mm.position)).join("·")}와 ${REL_KO[x.kind] ?? x.kind}`);
  return { pillar, tg: r.stemTenGod, btg: r.branchTenGod, rels: [...new Set(rels)], stage: String(r.twelveStage), gongmang: r.gongmang };
}
function periodScenes(tg: TenGod, layer: "annual" | "major"): Partial<Record<Area, { text: string }[]>> {
  const pk = loadPaidKnowledge(), sup = pk.period.get(tg), out: Partial<Record<Area, { text: string }[]>> = {};
  for (const [d, list] of Object.entries(sup?.[layer].periodScenes ?? {})) { const a = DOMAIN_AREA[d]; if (a) out[a] = (list ?? []).filter(x => x.requires.relationship === "any" && x.requires.children === "any" && x.requires.job === "any").map(x => ({ text: x.text })).slice(0, 2); }
  return out;
}

export type TimelineBook = { readonly product: "annual_fortune" | "major_fortune"; readonly m: PersonMaterial; readonly plan: readonly ChapterPlan[]; readonly addendum: string; readonly facts: readonly string[]; readonly table: readonly Record<string, string>[] };
const pc = (c: CardDraft, id: string): PaidCard => ({ ...c, id } as PaidCard);
const refOf = (c: PaidCard, part: "core" | Area = "core") => ({ ref: part === "core" ? c.id : `${c.id}.${part}`, card: c.id, part });

// ── 세운 ─────────────────────────────────────────────
export function annualBook(person: PaidPerson, year: number, asOf: string, kv: string): TimelineBook {
  const k = loadKnowledge();
  const base = assemblePerson(person, asOf, kv, { selfFacets: ["gain", "guard", "worry"], maps: ["map:focus"], axis: () => false });
  const keep = base.cards.filter(c => c.basis.family === "dayMaster" || c.basis.family === "dayPillar" || (c.lens === "mbti" && !c.key.includes(":")) || c.lens === "measureSelf");
  const yp = getAnnualPillar(year), yi = incoming(base, "annual", yp), yg = `${yp.stem}${yp.branch}`, gk = k.ganji.get(yg), tp = k.tenGodPeriod.get(yi.tg as never) as unknown as { year: { meaning: string; keywords: string[] } } | undefined;
  const pk = loadPaidKnowledge(), sup = pk.period.get(yi.tg);
  const yearCard = pc(genderScenes({ lens: "myeongri", key: `p5:year:${year}`, name: `${year} ${GANJI_KO(yg)}년(${TEN_GOD_KO[yi.tg]} · ${TEN_GOD_KO[yi.btg]})`, where: `${year}년 세운 ${GANJI_KO(yg)} — 일간에게 천간 ${withJosa(GANJI_KO(yg)[0], "은/는")} ${TEN_GOD_KO[yi.tg]}, 지지 ${GANJI_KO(yg)[1]}(본기)${josa(GANJI_KO(yg)[1], "은/는")} ${TEN_GOD_KO[yi.btg]}${yi.rels.length ? ` · 원국 ${yi.rels.join(" · ")}` : ""}`,
    basis: { family: "seun", ganji: yg, tenGod: yi.tg, branchTenGod: yi.btg }, tags: {}, strength: "strong", salience: 3, meaning: [gk?.year.mood, tp?.year.meaning].filter(Boolean).join(" "), image: gk?.image ?? null, good: gk?.year.keywords ?? [], overuse: sup ? [sup.annual.periodShadow] : [], scenes: periodScenes(yi.tg, "annual"), ...(sup ? { review: [`paid:period:${yi.tg}`] } : {}), source: SRC }, person.gender), "y1");
  const bridge = getMonthlyPillars(year - 1)[11], months = getMonthlyPillars(year);
  const monthList = [{ m: bridge, idx: 0 }, ...months.map((mm, i) => ({ m: mm, idx: i + 1 }))];
  const ends = [...months.map(x => x.startKst), getMonthlyPillars(year + 1)[0].startKst];
  const monthCards = monthList.map(({ m: mm, idx }) => {
    const inc = incoming(base, "monthly", mm.pillar), g = `${mm.pillar.stem}${mm.pillar.branch}`, gm = k.ganji.get(g), tpm = k.tenGodPeriod.get(inc.tg as never) as unknown as { month?: { meaning: string } } | undefined;
    const calM = Number(mm.startKst.slice(5, 7)), calY = Number(mm.startKst.slice(0, 4));
    return pc({ lens: "myeongri", key: `p5:month:${idx}`, name: `${calY !== year ? `${calY}년 ` : ""}${calM}월 · ${GANJI_KO(g)}월(${TEN_GOD_KO[inc.tg]} · ${TEN_GOD_KO[inc.btg]})${idx === 0 ? ` — ${year - 1}년 ${GANJI_KO(`${getAnnualPillar(year - 1).stem}${getAnnualPillar(year - 1).branch}`)}년 마지막 달` : ""}`,
      where: `${koDate(mm.startKst)} 절입부터 ${koDate(ends[idx])} 절입 전까지 — 일간에게 천간 ${TEN_GOD_KO[inc.tg]}, 지지 본기 ${TEN_GOD_KO[inc.btg]}${inc.rels.length ? ` · 원국 ${inc.rels.join(" · ")}` : ""}`,
      basis: { family: "wolun", index: idx, ganji: g, tenGod: inc.tg, branchTenGod: inc.btg, startKst: mm.startKst, endKst: ends[idx] }, tags: {}, strength: "medium", salience: 1, meaning: [gm?.month.mood, tpm?.month?.meaning].filter(Boolean).join(" "), image: null, good: gm?.month.action ? [gm.month.action] : [], overuse: [], scenes: {}, source: SRC }, `mo${idx}`);
  });
  // 자미 유년(시간 앎만): 유년 명궁 · 유년 사화 궁. 글감(유년 사화 × 궁)은 없어 사실 줄만(Q4-5).
  let zwCard: PaidCard | null = null, sure: Area[] = [];
  if (base.ziwei) {
    const f = annualFlow(base.ziwei, year), life = base.ziwei.palaces.find(p => p.id === f.lifePalace)!;
    zwCard = pc({ lens: "ziwei", key: `p5:zwyear:${year}`, name: `${year} 유년: 유년 명궁 ${PALACE_NAMES[f.lifePalace].ko}`, where: `유년 명궁 ${PALACE_NAMES[f.lifePalace].ko}(${life.branch}) 주성 ${life.majors.map(s => STAR_NAMES[s].ko).join(" · ") || "없음"} · ${f.mutagens.map(x => `${MUT_KO[x.mutagen]} ${STAR_NAMES[x.star].ko} → ${PALACE_NAMES[x.palace].ko}`).join(" · ")}`,
      basis: { family: "yunyeon", lifePalace: f.lifePalace, mutagens: f.mutagens }, tags: {}, strength: "medium", salience: 2, meaning: "", image: null, good: [], overuse: [], scenes: {}, source: { db: "engine(ziwei annualFlow)", version: "p5-v1" } }, "zy1");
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
  plan.push({ n: n++, id: "year", title: `${year}년의 결`, questions: ["올해 세운의 결은?(세운 카드 그대로)", ...(zwCard ? ["자미 유년은?(사실 줄만 — 유년 사화 × 궁 글감 없음)"] : []), "두 체계가 같은 곳을 가리키는 영역은?(notes 「두 체계」 줄 그대로 — 일이 생긴다고 쓰지 않음, 줄이 없으면 쓰지 않음)"], parts: [refOf(yearCard), ...(zwCard ? [refOf(zwCard)] : [])], judgements: [], notes: [sureLine, ...(zwCard ? ["사실: 자미 유년은 양력 해 간지 기준이라 1월~입춘 전은 명리 해와 다를 수 있다."] : [])] });
  const areas = (Object.keys(yearCard.scenes) as Area[]).filter(a => yearCard.scenes[a]?.length);
  if (areas.length) plan.push({ n: n++, id: "consult-year", title: `${year}년 영역별 흐름`, questions: ["영역마다 올해 생기기 쉬운 장면과 해 볼 것은?(절 하나에 영역 하나, 날짜 · 사건 단정 없이)"], parts: areas.map(a => refOf(yearCard, a)), judgements: [], notes: ["근거 설명은 앞 장에서 끝났다. 장면과 행동만."] });
  const selfCards = keep.filter(c => c.lens === "measureSelf");
  if (selfCards.length) plan.push({ n: n++, id: "measure", title: `${year}년을 맞는 나의 방식`, questions: ["얻기 · 지키기 · 걱정으로 본 나는 이 해를 어떻게 맞나?"], parts: selfCards.map(c => refOf(c)), judgements: [], notes: ["다른 렌즈는 이 장에서 말하지 않는다."] });
  for (const mc of monthCards) plan.push({ n: n++, id: `month-${String(mc.basis.index)}`, title: mc.name.replace(/\(.*$/, "").replace(/ — .*$/, ""), questions: ["이 달의 결은?(월주 · 십성 · 시작 날짜는 카드 그대로)", "이 달에 해 볼 것 한 가지는?(날짜 · 결과 약속 없이)"], parts: [refOf(mc)], judgements: [], notes: [`사실: 이 달은 ${koDate(String(mc.basis.startKst))}(절입)부터 ${koDate(String(mc.basis.endKst))} 절입 전까지(엔진).`] });
  const table = monthCards.map(mc => ({ 달: mc.name.replace(/\(.*$/, ""), 시작: String(mc.basis.startKst).slice(0, 16).replace("T", " "), 월주: GANJI_KO(String(mc.basis.ganji)), 천간: TEN_GOD_KO[String(mc.basis.tenGod)], 지지: TEN_GOD_KO[String(mc.basis.branchTenGod)], 원국: mc.where.includes("원국") ? mc.where.split("원국 ")[1] : "—" }));
  const facts = ["| 달 | 시작(절입, KST) | 월주 | 천간 십성 | 지지 본기 십성 | 원국과 관계 |", "| --- | --- | --- | --- | --- | --- |", ...table.map(r => `| ${r.달} | ${r.시작} | ${r.월주} | ${r.천간} | ${r.지지} | ${r.원국} |`), "", `- ${yearCard.where}`, `- ${sureScreen}`];
  const addendum = `
# 이 책: ${year}년 세운
- 「올해」는 ${year}년 ${GANJI_KO(yg)}년이다(입춘 기준). 달은 절입으로 나뉜다 — 달 장의 시작 · 끝 날짜와 월주는 notes · 카드 그대로 쓴다.
- 사건 · 날짜를 확정하지 않는다(합격 · 이직 · 연애 시작 · 이별 · 사고 · 병). 「~하기 쉬운 달」「~할 일이 늘기 쉬운 때」처럼 결로 쓴다.
- 「확실한」「확실히」라는 말은 쓰지 않는다(확정 예언 금지). 두 체계가 겹치는 영역은 해 단위에서만, notes 줄이 있을 때만 「두 체계가 같은 곳을 가리키는 해」「두 체계가 이 영역을 함께 가리킨다」로 쓴다. 「이 영역에 일이 생긴다」처럼 쓰지 않고, 달마다 붙이지 않는다.
- 달 장은 짧게(그 달의 결 · 해 볼 것). 앞달과 같은 말을 되풀이하지 말고 앞달과 달라지는 점을 쓴다.`;
  return { product: "annual_fortune", m, plan: withScenePlaces(plan), addendum, facts, table };
}

// ── 대운 ─────────────────────────────────────────────
export function majorBook(person: PaidPerson, asOf: string, kv: string): TimelineBook {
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
  const yearCards = years.map((y, i) => {
    const p = getAnnualPillar(y), inc = incoming(base, "annual", p), g = `${p.stem}${p.branch}`, gk = k.ganji.get(g), cyc = cycleOf(y), shift = dy.cycles.find(c => c.startYear === y);
    const prev = shift ? dy.cycles[dy.cycles.indexOf(shift) - 1] ?? null : null, dayunCell = dayunCellOf(cyc, shift, prev);
    const tp = k.tenGodPeriod.get(inc.tg as never) as unknown as { year: { meaning: string } } | undefined;
    return pc({ lens: "myeongri", key: `p5:y:${y}`, name: `${y} ${GANJI_KO(g)}년(${TEN_GOD_KO[inc.tg]} · ${TEN_GOD_KO[inc.btg]})${y === thisYear ? " — 올해" : ""}`,
      where: `${y}년 세운 ${GANJI_KO(g)} — 일간에게 천간 ${TEN_GOD_KO[inc.tg]}, 지지 본기 ${TEN_GOD_KO[inc.btg]} · 대운 ${dayunCell}${shift ? ` · 이 해 ${shift.startKst ? koDate(shift.startKst) : `${koDate(shift.startRange!.earliestKst)}~${koDate(shift.startRange!.latestKst, false)}`}에 대운 ${GANJI_KO(shift.ganji)} 시작` : ""}${inc.rels.length ? ` · 원국 ${inc.rels.join(" · ")}` : ""}`,
      basis: { family: "seun", year: y, ganji: g, tenGod: inc.tg, branchTenGod: inc.btg, dayun: cyc?.ganji ?? null, shift: shift?.ganji ?? null, dayunCell }, tags: {}, strength: "medium", salience: 1, meaning: [gk?.year.mood?.split(/(?<=[.!?])\s+/)[0], tp?.year.meaning?.split(/(?<=[.!?])\s+/)[0]].filter(Boolean).join(" "), image: null, good: gk?.year.keywords ?? [], overuse: [], scenes: {}, source: SRC }, `y${i + 1}`);
  });
  // 자미 대한(시간 앎만): 지금 · 다음 대한 궁 · 주성 · 대한 사화. 대한 글감은 없어 사실 줄만(Q4-5).
  const zw: PaidCard[] = [];
  if (base.ziwei && base.ziwei.now.current !== undefined) {
    for (const [i, role] of [[base.ziwei.now.current, "지금"], [base.ziwei.now.next, "다음"]] as const) {
      if (i === undefined) continue;
      const d = base.ziwei.decadals.find(x => x.index === i); if (!d) continue;
      const pal = base.ziwei.palaces.find(p => p.id === d.palace)!, muts = decadalMutagens(base.ziwei, d);
      zw.push(pc({ lens: "ziwei", key: `p5:decadal:${i}`, name: `${role} 대한: ${PALACE_NAMES[d.palace].ko}`, where: `${role} 대한 ${PALACE_NAMES[d.palace].ko}(${d.branch}) 주성 ${pal.majors.map(s => STAR_NAMES[s].ko).join(" · ") || "없음"} · 대한 사화 ${muts.map(x => `${MUT_KO[x.mutagen]} ${STAR_NAMES[x.star].ko} → ${PALACE_NAMES[x.palace].ko}`).join(" · ")}`,
        basis: { family: "decadal", index: i, palace: d.palace }, tags: {}, strength: "medium", salience: 1.5, meaning: "", image: null, good: [], overuse: [], scenes: {}, source: { db: "engine(ziwei decadals · decadalMutagens)", version: "p5-v1" } }, `zd${zw.length + 1}`));
    }
  }
  const cards = [...keep, cur, ...(next ? [next] : []), ...zw, ...yearCards];
  const m: PersonMaterial = { ...base, cards, judgements: [] };
  const tr = dy.transition;
  // F3(S5-B 답): 상대 시간 · 시 · 분 없이 날짜만(시각은 결과지 표에만).
  const trLine = tr ? `사실: 지금 대운 ${withJosa(GANJI_KO(dy.current.ganji), "은/는")} ${tr.at ? koDate(tr.at) : `${koDate(tr.range!.earliestKst)}~${koDate(tr.range!.latestKst, false)} 사이`}에 끝나고 ${GANJI_KO(tr.next.ganji)} 대운이 시작한다(엔진) — 두 대운을 같은 무게로.` : next ? `사실: 다음 대운 ${withJosa(GANJI_KO(String(next.basis.ganji)), "은/는")} ${String(next.basis.startYear)}년에 시작한다.` : "";
  const plan: ChapterPlan[] = [];
  let n = 1;
  plan.push({ n: n++, id: "summary", title: "한눈에 보는 10년", questions: ["한 줄로 말하면 앞으로 10년은 어떤 흐름인가?(`[결론]` 줄 하나만)"], parts: [refOf(cur), ...(next ? [refOf(next)] : [])], judgements: [], notes: trLine ? [trLine] : [] });
  plan.push({ n: n++, id: "dayun-current", title: `지금 대운 ${GANJI_KO(dy.current.ganji)}`, questions: [tr ? "끝나 가는 지금 대운의 결과, 끝을 어떻게 정리하면 되나?" : "지금 대운의 결은?"], parts: [refOf(cur)], judgements: [], notes: trLine ? [trLine] : [] });
  if (next) plan.push({ n: n++, id: "dayun-next", title: `다음 대운 ${GANJI_KO(String(next.basis.ganji))}`, questions: ["다음 대운의 결은?(시기 · 사건 단정 없이)"], parts: [refOf(next)], judgements: [], notes: trLine ? [trLine] : [] });
  if (zw.length) plan.push({ n: n++, id: "ziwei", title: "자미두수로 본 10년(대한)", questions: ["지금 대한과 다음 대한의 궁은?(사실 줄만 — 대한 글감 없음)"], parts: zw.map(c => refOf(c)), judgements: [], notes: ["사실: 대한 × 궁 글감은 없다. 궁 이름 · 주성 · 대한 사화 자리만 쓴다."] });
  for (const yc of yearCards) plan.push({ n: n++, id: `year-${String(yc.basis.year)}`, title: yc.name.replace(/\(.*$/, ""), questions: ["이 해의 결은?(세운 · 대운 카드 그대로)", "이 해에 해 볼 것 한 가지는?(날짜 · 결과 약속 없이)"], parts: [refOf(yc)], judgements: [], notes: yc.basis.shift ? [`사실: ${yc.where.match(/이 해 [^·]+시작/)?.[0] ?? ""}(엔진).`] : [] });
  // 10년 설계: 카드 한 장은 컨설팅 2곳까지라 영역 둘씩 묶는다(일 · 돈 / 관계 · 마음).
  for (const pair of [["work", "money"], ["rel", "mind"]] as const) {
    const parts = pair.flatMap(area => [cur, ...(next ? [next] : [])].filter(c => c.scenes[area]?.length).map(c => refOf(c, area)));
    if (parts.length) plan.push({ n: n++, id: `consult-${pair.join("-")}`, title: `10년 설계 — ${pair.map(a => AREA_KO[a]).join(" · ")}`, questions: pair.map(a => `${AREA_KO[a]}에서 10년을 어떻게 설계하면 되나?(절 하나에 영역 하나, 지금 대운의 끝과 다음 대운을 이어서, 날짜 · 사건 단정 없이)`), parts, judgements: [], notes: ["근거 설명은 앞 장에서 끝났다. 장면과 행동만."] });
  }
  const table = yearCards.map(yc => ({ 해: String(yc.basis.year), 세운: GANJI_KO(String(yc.basis.ganji)), 천간: TEN_GOD_KO[String(yc.basis.tenGod)], 지지: TEN_GOD_KO[String(yc.basis.branchTenGod)], 대운: yc.basis.dayun ? String(yc.basis.dayunCell) : "—", 전환: yc.basis.shift ? `${GANJI_KO(String(yc.basis.shift))} 시작` : "" }));
  const facts = ["| 해 | 세운 | 천간 십성 | 지지 본기 십성 | 대운 | 전환 |", "| --- | --- | --- | --- | --- | --- |", ...table.map(r => `| ${r.해} | ${r.세운} | ${r.천간} | ${r.지지} | ${r.대운} | ${r.전환} |`), "", ...(trLine ? [`- ${trLine.replace(/^사실: /, "")}`] : []), ...(tr?.at ? [`- 대운 전환(엔진 계산 시각): ${GANJI_KO(dy.current.ganji)} → ${GANJI_KO(tr.next.ganji)}, ${tr.at.slice(0, 16).replace("T", " ")}`] : []), `- 대운: ${dy.cycles.slice(0, 8).map(c => `${GANJI_KO(c.ganji)} ${c.startYear}~${c.endYear}`).join(" · ")}`];
  const addendum = `
# 이 책: 대운(10년 설계)
- 14해(올해 앞 3해 · 올해 · 뒤 10해)와 대운 전환 날짜는 카드 · notes 그대로 쓴다(엔진). 해마다 장은 짧게, 앞 해와 달라지는 점을 쓴다.
- 사건 · 날짜를 확정하지 않는다(결혼 · 이직 · 병 · 이사). 「~하기 쉬운 해」처럼 결로 쓴다.
- 대운이 곧 바뀌면 지금 대운의 끝과 다음 대운을 같은 무게로 쓴다.`;
  return { product: "major_fortune", m, plan: withScenePlaces(plan), addendum, facts, table };
}
