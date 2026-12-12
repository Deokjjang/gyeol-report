// 신년운 브리프(src/lib/paid/v2/annualBrief.ts — MAT-3 2, SELECT-01 §2~§4): 규칙마다 시험 · 결정론 · 다른 열쇠 → 다를 수 있음 · 빈 칸 0 · 같은 단위 0 · 조건 어긋남 0 · 상황 모름이면 오류(MAT-3.1 · SELECT-02 §1).
// MAT-3.1(SELECT-02 §2 · §4 · §5): 7장 나의 한 줄 · 8장 영역 카드 칸 · 9장 다시 부르기 · 위로 칸 · 영역 카드 첫 장면(생활 장면은 변화로) · 해 볼 것 = 결론과 같은 신호 · 신호 묶음 · 큰 흐름 장면은 닿은 영역.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ANNUAL_BRIEF_VERSION, AREA_CARD_FIELD, ASK_AS, BOOK_ORDER, DECISION_ONLY, HOW_ROWS, LIFE_SCENE, NEED, UNKNOWN_SITUATION, areaDomains, briefPool, briefProblems, buildAnnualBrief, condTier, domainOf, isLifeScene, recallOf, situationFromInput,
  type AnnualBrief, type BriefJob, type BriefLove, type BriefSituation,
} from "../../../../src/lib/paid/v2/annualBrief";
import { AREAS, computeFortune, fortuneInputOf, type AreaId, type NatalPillars, type Signal } from "../../../../src/lib/paid/v2/fortune";
import { GROUP_FACETS, type MeasureRow } from "../../../../src/lib/paid/v2/annualView";
import { TAROT_DRAW_VERSION, type TarotDraw } from "../../../../src/lib/paid/v2/tarot";
import type { V2Requires } from "../../../../src/data/paid/v2/schema";
import type { AnnualLine } from "../../../../src/lib/paid/v2/annualInput";
import { annualZiweiOf } from "../../../../src/lib/paid/v2/ziwei";
import { annualDayunOf, annualMyeongriOf, type DayunPick } from "../../../../src/lib/paid/v2/myeongri";
import { ANNUAL_STEPS } from "../../../../src/lib/paid/v2/annualSlots";
import { MR_UNCERTAIN, STEP_PATHS } from "../../../../src/lib/paid/v2/annualBrief";
import { isLifeRx } from "../../../../src/lib/paid/v2/useRules";

/** 유나(P1 = 7c 「A」): 己卯 · 丁卯 · 乙丑 · 庚辰. */
const YUNA: NatalPillars = { year: { stem: "己", branch: "卯" }, month: { stem: "丁", branch: "卯" }, day: { stem: "乙", branch: "丑" }, hour: { stem: "庚", branch: "辰" } };
/** 다른 일간 · 시 모름: 甲子 · 丙寅 · 壬午 · (시 없음). */
const OTHER: NatalPillars = { year: { stem: "甲", branch: "子" }, month: { stem: "丙", branch: "寅" }, day: { stem: "壬", branch: "午" }, hour: null };
const FACETS = [...new Set(Object.values(GROUP_FACETS).flat())];
/** 측정 면: 차례대로 85 · 20 · 70 · 35 … (균형 41~59 없음). */
const MEASURE: MeasureRow[] = FACETS.map((facet, i) => ({ facet, me: [85, 20, 70, 35][i % 4], friend: null }));
const TAROT: TarotDraw = { version: TAROT_DRAW_VERSION, n: 15, reversed: false, drawnAt: "2026-12-08T00:00:00.000Z", by: "test" };
const F = computeFortune(fortuneInputOf(YUNA, 2027));
/** 나의 한 줄(시안 유나 — 돈 · 소망). */
const LINE: AnnualLine = { kind: "소망", text: "올해는 내 작업으로 부수입을 만들고 싶어요", area: "money", areaFrom: "낱말 표", suggested: "money", masked: [], crisis: false, decision: null };
const lineOf = (area: AreaId, over: Partial<AnnualLine> = {}): AnnualLine => ({ ...LINE, area, suggested: area, ...over });
/** INT-2: 3장 자미 값(엔진 — 이 단위 시험은 명반 없이 그해 사화 표만: 결과지 없는 순수 시험. 명반 있는 브리프는 int2.test가 .cache 책으로 본다). */
const ZW = (y = 2027) => annualZiweiOf(null, y, "test", () => new Date("2026-12-11T00:00:00.000Z"));
/** INT-3: 2장 명리 값(엔진 annualMyeongriOf — 대운은 결과지 없는 순수 시험이라 엔진 선택 꼴을 손으로: 경오(庚午) 2026~2035 · 그해 안 전환 없음). 대운 미정은 MR_U. */
const KNOWN: DayunPick = { ok: true, value: { calculationVersion: "test", targetYear: 2027, selectedCycle: { ganji: "庚午", startYear: 2026, endYear: 2035 }, transition: null, evaluatedAtKst: null, activeCycleAtEvaluation: null, notice: "" } as never };
const MR = (natal: NatalPillars = YUNA, y = 2027, pick: DayunPick = KNOWN) => annualMyeongriOf(natal, y, annualDayunOf(natal.day.stem, pick, [{ ganji: "庚午", span: "2026~2035" }]), "test", () => new Date("2026-12-11T00:00:00.000Z"));
const brief = (sit: BriefSituation, key = "annual:P1:2027", natal = YUNA, tarot = TAROT, line = LINE) =>
  buildAnnualBrief({ key, callName: "유나", fortune: natal === YUNA ? F : computeFortune(fortuneInputOf(natal, 2027)), situation: sit, measure: MEASURE, tarot, line, ziwei: ZW(), myeongri: MR(natal) });
const JOBS: BriefJob[] = ["employee", "job_seeker", "student", "business", "freelancer", "other"];
const LOVES: BriefLove[] = ["single", "dating", "married"];
const ALL_SITS: BriefSituation[] = JOBS.flatMap(job => LOVES.map(love => ({ job, love })));
const B = brief({ job: "employee", love: "single" });
const units = (br: AnnualBrief) => br.slots.flatMap(s => s.units.map(u => ({ ...u, path: s.path, section: s.section })));
const src = new Map(briefPool().all.map(u => [u.id, u] as const));
const slot = (br: AnnualBrief, path: string) => br.slots.find(s => s.path === path)!;
const sigKeyOf = (s: Signal) => `${s.ref.row}|${s.ref.key}`;
const GROUP: Readonly<Record<string, string>> = { 比肩: "PEER", 劫財: "PEER", 食神: "OUTPUT", 傷官: "OUTPUT", 偏財: "WEALTH", 正財: "WEALTH", 偏官: "OFFICER", 正官: "OFFICER", 偏印: "RESOURCE", 正印: "RESOURCE" };

describe("결정론 · 돌려 고르기", () => {
  it("같은 입력 → 같은 브리프(두 번 · 입력 복사본)", () => {
    const a = JSON.stringify(B);
    expect(JSON.stringify(brief({ job: "employee", love: "single" }))).toBe(a);
    expect(JSON.stringify(buildAnnualBrief(structuredClone({ key: "annual:P1:2027", callName: "유나", fortune: F, situation: { job: "employee", love: "single" }, measure: MEASURE, tarot: TAROT, line: LINE, ziwei: ZW(), myeongri: MR() })))).toBe(a);
    expect(B.version).toBe(ANNUAL_BRIEF_VERSION);
  });
  it("다른 책 열쇠 → 같은 계산 값, 고른 단위는 달라질 수 있다(같은 순위 후보를 씨앗으로 돌린다)", () => {
    const keys = ["annual:P1:2027", "annual:X1:2027", "annual:X2:2027", "annual:X3:2027"];
    const ids = keys.map(k => units(brief({ job: "employee", love: "single" }, k)).map(u => u.id).join(","));
    expect(new Set(keys.map(k => JSON.stringify(brief({ job: "employee", love: "single" }, k).calc))).size).toBe(1);
    expect(new Set(ids).size).toBeGreaterThan(1);
  });
  it("돌림 기록: 같은 순위 후보가 둘 이상인 칸이 있고, ties는 1 이상", () => {
    const us = units(B);
    expect(us.every(u => u.why.ties >= 1)).toBe(true);
    expect(us.some(u => u.why.ties > 1)).toBe(true);
  });
});

describe("빈 칸 0 · 같은 단위 0 · 조건 어긋남 0 (§4 · §7)", () => {
  it.each(ALL_SITS.map(s => [`${s.job} · ${s.love}`, s] as const))("유나 2027 · %s", (_, s) => expect(briefProblems(brief(s))).toEqual([]));
  it.each(ALL_SITS.filter((_, i) => i % 4 === 0).map(s => [`${s.job} · ${s.love}`, s] as const))("다른 일간 · 시 모름 · %s", (_, s) => expect(briefProblems(brief(s, "annual:X:2027", OTHER))).toEqual([]));
  it("검사기는 빈 칸 · 같은 단위 · 조건 어긋남 · 쓰는 법 둘을 잡는다(INT-5: 영역 쓰는 법은 10장 use.areas — 영역 카드 칸에 쓰는 법이면 풀이 칸 쓰는 법)", () => {
    const first = B.slots.find(s => s.path === "areas.work")!, u0 = first.units[0], use = slot(B, "use.areas.work").units.find(u => u.kind === "쓰는 법")!;
    const married = [...src.values()].find(u => u.domain === "marriage" && u.requires.relationship === "married")!;
    const bad: AnnualBrief = { ...B, slots: B.slots.map(s => s.path === "areas.money" ? { ...s, units: [] } : s.path === "areas.change" ? { ...s, units: [...s.units, u0, { ...use, id: married.id, why: { ...use.why, key: "X" } }] } : s.path === "use.areas.people" ? { ...s, units: [...s.units, { ...use, id: "p1.比肩.relationships.1.use", why: { ...use.why, key: "Y" } }] } : s) };
    const kinds = briefProblems(bad).map(p => `${p.kind} ${p.path}`);
    expect(kinds).toContain("빈 칸 areas.money");
    expect(kinds).toContain("같은 단위 areas.change");
    expect(kinds).toContain("조건 어긋남 areas.change");
    expect(kinds).toContain("풀이 칸 쓰는 법 areas.change");
    expect(kinds).toContain("쓰는 법 둘 use.areas.people");
  });
});

describe("규칙 · 상황 맞춤(§3-2)", () => {
  const R = (job: V2Requires["job"], relationship: V2Requires["relationship"]): V2Requires => ({ job, relationship, children: "any" });
  it("condTier: 맞는 조건 0 · 조건 없음 1 · 어긋남 null · 모름이면 조건 단위는 어긋남 · unmarried = 솔로 · 연애 중", () => {
    const s: BriefSituation = { job: "employee", love: "single" };
    expect(condTier(R("any", "any"), s)).toBe(1);
    expect(condTier(R("employee", "any"), s)).toBe(0);
    expect(condTier(R("any", "single"), s)).toBe(0);
    expect(condTier(R("any", "unmarried"), s)).toBe(0);
    expect(condTier(R("any", "unmarried"), { job: null, love: "dating" })).toBe(0);
    expect(condTier(R("any", "unmarried"), { job: null, love: "married" })).toBeNull();
    expect(condTier(R("student", "any"), s)).toBeNull();
    expect(condTier(R("employee", "married"), s)).toBeNull();
    expect(condTier(R("employee", "any"), { job: null, love: null })).toBeNull();
    expect(condTier(R("any", "any"), { job: null, love: null })).toBe(1);
    expect(condTier({ ...R("any", "any"), children: "has" } as V2Requires, s)).toBeNull();
  });
  it("입력 흐름 → 상황: 자영업 · 사업 = business, 주부 · 무직 · 기타 = other, 썸 = 솔로, 결혼 준비 = 연애 중, 빈 값 = 모름", () => {
    expect(situationFromInput("employee", "single")).toEqual({ job: "employee", love: "single" });
    expect(situationFromInput("self_employed", "some")).toEqual({ job: "business", love: "single" });
    expect(situationFromInput("business_owner", "marriage_preparing")).toEqual({ job: "business", love: "dating" });
    expect(situationFromInput("homemaker", "married")).toEqual({ job: "other", love: "married" });
    expect(situationFromInput("", "")).toEqual({ job: null, love: null });
  });
  it.each(ALL_SITS.map(s => [`${s.job} · ${s.love}`, s] as const))("고른 단위는 모두 조건이 맞거나 조건 없음 · 결혼 장면은 맞는 조건만 · %s", (_, s) => {
    for (const u of units(brief(s))) {
      const x = src.get(u.id);
      if (!x) continue; // T1(운명 카드)
      const t = condTier(x.requires, s);
      expect(t, u.id).not.toBeNull();
      if (x.domain === "marriage") expect(t, u.id).toBe(0);
    }
  });
  it("상황 모름 → 오류(브리프를 만들지 않는다 — SELECT-02 §1): 둘 다 모름 · 일 상태만 모름 · 연애 상태만 모름", () => {
    expect(() => brief({ job: null, love: null })).toThrow(UNKNOWN_SITUATION);
    expect(() => brief({ job: null, love: "single" })).toThrow(UNKNOWN_SITUATION);
    expect(() => brief({ job: "employee", love: null })).toThrow(UNKNOWN_SITUATION);
    expect(() => brief(situationFromInput("", ""))).toThrow(UNKNOWN_SITUATION);
  });
  it("맞는 조건이 있으면 조건 없음보다 먼저: 한눈에 지금 맥락(C1)은 직장인이면 status:employee", () => {
    for (const l of B.calc.top) {
      const c = slot(B, `glance.lucks.${l.id}`).units.find(u => u.row === "C1")!;
      const key = c.id.split(".")[1], hasEmp = src.has(`c1.${key}.status:employee`);
      if (hasEmp) expect(c.id).toBe(`c1.${key}.status:employee`);
    }
  });
  it("INT-3: 2장 단계 칸은 상황과 무관(명리 값 · 명리 사전만) — 두 상황(직장인 · 솔로 / 프리랜서 · 기혼)의 단계 칸 재료가 같다 · 상황 장면 칸(flow.situation)은 없다", () => {
    const b2 = brief({ job: "freelancer", love: "married" });
    for (const k of ANNUAL_STEPS) expect(slot(b2, STEP_PATHS[k]).units.map(u => u.id), k).toEqual(slot(B, STEP_PATHS[k]).units.map(u => u.id));
    expect([...B.slots, ...b2.slots].filter(s => s.path.startsWith("flow.situation") || s.path.startsWith("flow.signal"))).toEqual([]);
  });
  it("옛 장면(knowledge-v5)은 v2가 모자랄 때만: 영역 칸 · 7장에는 없고, 그 신호가 닿은 영역의 v2 장면은 이미 썼거나 같은 영역 장면이 그 신호로 쓰였다(MAT-3.1 — 큰 흐름 · 달 카드 장면은 닿은 영역)", () => {
    const sigByText = new Map<string, Signal>();
    for (const u of [F.yearUnit, ...F.months]) for (const x of u.signals) if (!sigByText.has(x.text)) sigByText.set(x.text, x);
    for (const s of ALL_SITS) {
      const br = brief(s), us = units(br), used = new Set(us.map(u => u.id));
      const sigDom = new Set(us.map(u => `${u.why.key}|${u.domain}|${u.kind}`));
      for (const u of us.filter(x => x.legacy)) {
        expect(u.path.startsWith("areas.") || u.path === "line", u.id).toBe(false);
        const sg = sigByText.get(u.why.signal)!, doms = Object.entries(sg.areas).filter(([, v]) => (v ?? 0) > 0).flatMap(([a]) => areaDomains(a as AreaId, s));
        const v2 = [...src.values()].filter(x => x.row === "P1" && x.key === u.why.key.split("|")[1] && x.kind === "장면" && (!doms.length || doms.includes(domainOf(x))) && condTier(x.requires, s) !== null && !(x.domain === "marriage" && condTier(x.requires, s) !== 0));
        for (const x of v2) expect(used.has(x.id) || sigDom.has(`${u.why.key}|${x.domain}|장면`), `${u.id} 앞에 ${x.id}`).toBe(true);
      }
    }
  });
});

describe("규칙 · 칸 → 재료(§2)", () => {
  it("영역 → domain: 학생이면 study 먼저, 사랑은 love · marriage, 변화는 change · alone", () => {
    expect(areaDomains("work", { job: "employee", love: null })).toEqual(["work", "study"]);
    expect(areaDomains("work", { job: "student", love: null })).toEqual(["study", "work"]);
    expect(areaDomains("love", { job: null, love: null })).toEqual(["love", "marriage"]);
    expect(areaDomains("people", { job: null, love: null })).toEqual(["relationships"]);
    expect(areaDomains("change", { job: null, love: null })).toEqual(["change", "alone"]);
  });
  it("한눈에 TOP 3: 운마다 뜻 1 + 맥락 1, 십성 뜻은 knowledge-v5 foundation", () => {
    expect(B.calc.top.map(l => l.name)).toEqual(F.lucks.slice(0, 3).map(l => l.name));
    for (const l of B.calc.top) {
      const us = slot(B, `glance.lucks.${l.id}`).units;
      expect(us.map(u => u.kind)).toEqual(["뜻", "지금 맥락"]);
    }
    expect(slot(B, "glance.lucks.talent").units[0].id).toBe("foundation:ten_god:shi_shen");
  });
  it("INT-3 2장: 단계 칸 다섯(타고난 판 · 지금 10년 · 올해 기운 · 닿는 자리 · 채움 — 화면 차례) · 명리 사전 재료만 · 묶음마다 뜻 → 지금 맥락 → 강점 → 조심 · 다리(flow.bridge)는 계산 값만, 해 볼 것(INT-5: 10장 「올해 전체로」 use.year) = 채움 고리 본문 첫 고리의 명리 사전 마무리 문장", () => {
    expect(B.slots.filter(s => s.path.startsWith("flow.")).map(s => s.path)).toEqual([...ANNUAL_STEPS.map(k => STEP_PATHS[k]), "flow.bridge"]);
    const ord = { 뜻: 0, "지금 맥락": 1, 강점: 2, 조심: 3 } as Record<string, number>;
    for (const k of ANNUAL_STEPS) {
      const sl = slot(B, STEP_PATHS[k]);
      expect(sl.units.every(u => u.row === "MR" && u.domain === "myeongri"), k).toBe(true);
      for (const g of sl.groups) { const ks = g.ids.map(id => ord[sl.units.find(u => u.id === id)!.kind]); expect([...ks].sort((a, b) => a - b), `${k} ${g.signal}`).toEqual(ks); }
    }
    expect(slot(B, STEP_PATHS.natal).units.some(u => u.kind === "지금 맥락" && u.text.startsWith("당신에게는 일간이 을목(乙)이라"))).toBe(true);
    expect(slot(B, STEP_PATHS.year).units.some(u => u.id === "int3:mr:img:2027:stem:乙")).toBe(true);
    expect(slot(B, "flow.bridge").units).toEqual([]);
    expect(slot(B, "flow.bridge").need.startsWith(NEED.calc)).toBe(true);
    const r0 = B.calc.myeongri.rings.find(r => r.body && r.body !== "echo")!;
    expect(r0).toBeTruthy();
    expect(slot(B, "use.year").units.map(u => [u.kind, u.row, u.domain])).toEqual([["쓰는 법", "MR", "myeongri"]]);
    expect(slot(B, "use.year").units[0].why.signal.startsWith(`채움 고리 `)).toBe(true);
    expect(slot(B, "use.year").units[0].why.signal).toContain(r0.char);
  });
  it("INT-3 2장: 엔진이 대운을 정하지 못하면(uncertain) 지금 10년은 계산 값만 · 「출생 시간을 알면 …」 · 브리프 검사 0", () => {
    const u = buildAnnualBrief({ key: "annual:P1:2027", callName: "유나", fortune: F, situation: { job: "employee", love: "single" }, measure: MEASURE, tarot: TAROT, line: LINE, ziwei: ZW(), myeongri: MR(YUNA, 2027, { ok: false, error: "BOUNDARY_UNCERTAIN" }) });
    expect(u.calc.myeongri.decade.state).toBe("uncertain");
    expect(slot(u, STEP_PATHS.decade).units).toEqual([]);
    expect(slot(u, STEP_PATHS.decade).need).toContain(MR_UNCERTAIN);
    expect(briefProblems(u)).toEqual([]);
  });
  it("영역 카드: 장면 2~3(조용이면 1 · 7장과 같은 영역이면 1~3 — 7장이 먼저 고른다) · 쓰는 법 1, 장면은 그 영역 domain(생활 장면은 변화), 닿은 신호(조용이면 세운 십성)에서", () => {
    for (const s of ALL_SITS) {
      const br = brief(s);
      for (const a of br.calc.areas) {
        const us = slot(br, `areas.${a.id}`).units, sc = us.filter(u => u.kind === "장면");
        expect(us.filter(u => u.kind === "쓰는 법").length, `${a.id} 영역 카드(풀이)`).toBe(0);
        expect(slot(br, `use.areas.${a.id}`).units.filter(u => u.kind === "쓰는 법" && !HOW_ROWS.has(u.row)).length, `use.areas.${a.id}`).toBe(1);
        if (a.n === 0) expect(sc.length).toBe(1); else { expect(sc.length).toBeGreaterThanOrEqual(a.id === br.calc.line.area ? 1 : 2); expect(sc.length).toBeLessThanOrEqual(3); }
        for (const u of sc) expect(areaDomains(a.id, s), `${a.id} ${u.id}`).toContain(domainOf(src.get(u.id)!));
        if (a.n === 0) for (const u of sc) expect(["P1|" + F.yearUnit.stemGod, "P1|" + F.yearUnit.branchGod, ...(s.job ? [`P1s|${GROUP[F.yearUnit.stemGod]}@status:${s.job}`, `P1s|${GROUP[F.yearUnit.branchGod]}@status:${s.job}`] : []), ...(s.love ? [`P1s|${GROUP[F.yearUnit.stemGod]}@love:${s.love}`, `P1s|${GROUP[F.yearUnit.branchGod]}@love:${s.love}`] : [])]).toContain(u.why.key);
      }
    }
  });
  it("조용한 영역(다른 일간): 세운 천간 · 지지 본기 십성 × 그 영역 장면 1", () => {
    const FO = computeFortune(fortuneInputOf(OTHER, 2027)), br = brief({ job: "freelancer", love: "married" }, "annual:X:2027", OTHER);
    const quiet = br.calc.areas.filter(a => a.n === 0);
    expect(quiet.length).toBeGreaterThan(0);
    for (const a of quiet) {
      const sc = slot(br, `areas.${a.id}`).units.filter(u => u.kind === "장면");
      expect(sc.length).toBe(1);
      expect([`P1|${FO.yearUnit.stemGod}`, `P1|${FO.yearUnit.branchGod}`]).toContain(sc[0].why.key);
      expect(slot(br, `areas.${a.id}`).need.startsWith("조용")).toBe(true);
    }
  });
  it("일·학업 장면이 상황에 안 맞으면 그 십성 묶음의 상황 장면(P1s status) — 癸 일간 2027(천간 편재 · 지지 편관) · 그 밖 · 연애 중", () => {
    const GUI: NatalPillars = { year: { stem: "乙", branch: "酉" }, month: { stem: "癸", branch: "未" }, day: { stem: "癸", branch: "亥" }, hour: { stem: "壬", branch: "子" } };
    const sit: BriefSituation = { job: "other", love: "dating" }, br = brief(sit, "annual:S8:2027", GUI);
    expect(briefProblems(br)).toEqual([]);
    const w = slot(br, "areas.work").units;
    expect(w.filter(u => u.kind === "장면").length).toBeGreaterThanOrEqual(2);
    expect(w.some(u => u.row === "P1s" && /@status:other$/.test(u.why.key))).toBe(true);
  });
  it("올해 전체로(INT-5 use.year): 채움 고리가 있으면 명리 사전 마무리 문장 1, 고리 없음이면 1위 신호의 쓰는 법 — 다 쓰였으면 다음 신호(빈 칸 없음)", () => {
    for (const s of ALL_SITS) {
      const br = brief(s, "annual:X:2027", OTHER), t = slot(br, "use.year").units;
      expect(t.length).toBe(1);
      if (br.calc.myeongri.rings.some(r => r.body && r.body !== "echo")) { expect([t[0].row, t[0].kind]).toEqual(["MR", "쓰는 법"]); continue; }
      const FO = computeFortune(fortuneInputOf(OTHER, 2027)), order = [...FO.yearUnit.signals].map((x, i) => ({ x, i })).sort((a, b) => b.x.pts - a.x.pts || a.i - b.i).map(o => sigKeyOf(o.x));
      expect(order).toContain(t[0].why.key);
    }
  });
  it("달 카드 13: 장면 1~2 · 쓰는 법 1, 단위는 그 달 1~2위 신호에서", () => {
    for (const m of F.months) {
      const us = slot(B, `months.cards.${m.key}`).units, top = [...m.signals].map((s, i) => ({ s, i })).sort((a, b) => b.s.pts - a.s.pts || a.i - b.i).slice(0, 2).map(x => sigKeyOf(x.s));
      expect(us.filter(u => u.kind === "쓰는 법").length, m.key).toBe(1);
      const sc = us.filter(u => u.kind === "장면");
      expect(sc.length).toBeGreaterThanOrEqual(1); expect(sc.length).toBeLessThanOrEqual(2);
      for (const u of us) expect(top, `${m.key} ${u.id}`).toContain(u.why.key);
    }
  });
  it("9장(INT-3 · INT-2 결정 ⑩): 성향 칸은 계산 값만(쓰는 법 0) · 쓰는 법은 10장 「내 성향으로」(INT-5 use.self — 옛 traits.tip) 한 곳 — M6 열쇠 = 첫 성향 면 : high(내 값 50 이상) | low @ 그 면을 고른 세운 십성의 묶음", () => {
    expect(B.calc.traits.length).toBe(3);
    for (const t of B.calc.traits) { expect(slot(B, `traits.items.${t.facet}`).units, t.facet).toEqual([]); expect(slot(B, `traits.items.${t.facet}`).need.startsWith(NEED.calc)).toBe(true); }
    const t = B.calc.traits[0], raw = MEASURE.find(r => r.facet === t.facet)!.me;
    const god = t.from.endsWith(`(${B.calc.stemGod})`) ? F.yearUnit.stemGod : F.yearUnit.branchGod;
    const g = Object.entries(GROUP_FACETS).find(([k]) => k === GROUP[god])!;
    expect(g[1]).toContain(t.facet);
    expect(slot(B, "use.self").units.map(x => x.id)).toEqual([`m6.${t.facet}:${raw >= 50 ? "high" : "low"}@${g[0]}`]);
    expect(B.slots.some(s => s.path === "traits.tip")).toBe(false);
  });
  it("답의 카드(SELECT-02 §2.2-2 · §3 · R-2.3): 12장 fate = 뽑힌 카드 · 방향의 T1 뜻만 · 13장 line.lead = 한 줄 영역의 카드 칸(일 work · 돈 money · 사랑 love · 사람 relationships · 컨디션 condition · 변화 year) — 역방향이면 reversed · 위기 낱말이면 12장 뜻 · 올해 · 조언(13장 칸 없음)", () => {
    expect(AREA_CARD_FIELD).toEqual({ work: "work", money: "money", love: "love", people: "relationships", condition: "condition", change: "year" });
    expect(slot(B, "fate").units.map(u => u.id)).toEqual(["t1.15.upright.meaning"]);
    expect(slot(B, "line.lead").units.map(u => u.id)).toEqual(["t1.15.upright.money"]);
    for (const a of AREAS) {
      const r = brief({ job: "freelancer", love: "married" }, "annual:P2:2027", YUNA, { ...TAROT, n: 18, reversed: true }, lineOf(a.id));
      expect(slot(r, "fate").units.map(u => u.id), a.id).toEqual(["t1.18.reversed.meaning"]);
      expect(slot(r, "line.lead").units.map(u => u.id), a.id).toEqual([`t1.18.reversed.${AREA_CARD_FIELD[a.id]}`]);
      expect(r.calc.line.cardField).toBe(AREA_CARD_FIELD[a.id]);
      expect(r.calc.tarot).toMatchObject({ n: 18, ko: "달", roman: "XVIII", reversed: true });
    }
    const c = brief({ job: "employee", love: "single" }, "annual:P1:2027", YUNA, TAROT, lineOf("condition", { crisis: true }));
    expect(slot(c, "fate").units.map(u => u.id)).toEqual(["t1.15.upright.meaning", "t1.15.upright.year", "t1.15.upright.advice"]);
    expect(c.slots.some(s => s.path === "line.lead")).toBe(false);
  });
  it("관계(P2) 단위는 그 신호가 닿은 자리(seat)의 것만", () => {
    const seats = new Map<string, Set<string>>();
    for (const u of [F.yearUnit, ...F.months]) for (const s of u.signals) if (s.ref.row === "P2") for (const st of s.ref.seats) seats.set(s.ref.key, new Set([...(seats.get(s.ref.key) ?? []), st]));
    for (const u of units(B).filter(x => x.row === "P2")) { const x = src.get(u.id)!; if (x.seat) expect([...(seats.get(x.key) ?? [])], u.id).toContain(x.seat); }
  });
});

describe("규칙 · 책 안(§4)", () => {
  it.each(ALL_SITS.filter((_, i) => i % 3 === 0).map(s => [`${s.job} · ${s.love}`, s] as const))("쓰는 법은 한 절에 하나 · 같은 신호는 다른 영역이나 다른 종류로 · %s", (_, s) => {
    const us = units(brief(s)), per = new Map<string, number>(), dk = new Set<string>();
    for (const u of us) {
      if (u.kind === "쓰는 법") per.set(u.section, (per.get(u.section) ?? 0) + 1);
      const k = `${u.why.key}|${u.domain}|${u.kind}`; expect(dk.has(k), k).toBe(false); dk.add(k);
    }
    expect([...per.values()].every(n => n === 1)).toBe(true);
  });
  it("칸 차례는 책 차례(표지 · 한눈에 · 큰 흐름 · 자미(INT-2 3장) · 영역 · 열두 달 · 9 내 결로 · 10 쓰는 법 · 11 계획 · 12 답의 카드 · 13 나의 한 줄 — R-2.1 책 차례)", () => {
    const order = [...new Set(B.slots.map(s => s.path.split(".")[0]))];
    expect(order).toEqual(["cover", "glance", "flow", "ziwei", "areas", "months", "traits", "use", "plan", "fate", "line"]);
    expect([...BOOK_ORDER]).toEqual(order);
    expect(B.slots.some(s => s.path.startsWith("worry"))).toBe(false);
  });
  it("브리프는 서버 전용(import \"server-only\") · 화면 쪽 파일은 브리프를 읽지 않는다", () => {
    expect(readFileSync("src/lib/paid/v2/annualBrief.ts", "utf8").startsWith('import "server-only";')).toBe(true);
    for (const f of ["src/components/paid/v2/AnnualV2.tsx"]) expect(readFileSync(f, "utf8")).not.toMatch(/annualBrief/);
  });
});

describe("MAT-3.1 · 7장 나의 한 줄(SELECT-02 §2.2-1)", () => {
  const byPts = (ss: readonly Signal[]) => ss.map((s, i) => ({ s, i })).sort((a, b) => b.s.pts - a.s.pts || a.i - b.i).map(x => x.s);
  it("계산 값: 한 줄 · 종류 · 영역 · 세기 · 좋은 달 · 쉬어 갈 달(책 전체) · 닿는 신호 · 답의 결 · 카드 칸 · 다시 부를 분기", () => {
    const ln = B.calc.line, a = F.areas.find(x => x.id === "money")!, label = (k: string) => F.months.find(m => m.key === k)!.label;
    expect(ln).toMatchObject({ kind: "소망", text: LINE.text, area: "money", areaName: "돈", areaFrom: "낱말 표", n: a.n, quiet: a.n === 0, bestLabel: a.bestLabel, crisis: false, decision: null, askAs: "언제 · 무엇부터", cardField: "money" });
    expect(ln.bestMonths).toEqual(a.bestMonths.map(label));
    expect(ln.restMonths).toEqual(F.rest.map(label));
    expect(ln.signals).toEqual(B.calc.areas.find(x => x.id === "money")!.signals);
    expect(ASK_AS).toEqual({ 고민: "언제 · 무엇을 조심", 소망: "언제 · 무엇부터" });
  });
  it("장면 1 · 해 볼 것 1 — 그 영역에서 가장 센 신호(영역 카드보다 먼저 고른다) · 해 볼 것은 같은 신호 · 한 묶음", () => {
    const l7 = slot(B, "line");
    expect(l7.units.map(u => u.kind)).toEqual(["장면", "쓰는 법"]);
    expect(l7.units[0].why.key).toBe(l7.units[1].why.key);
    expect(l7.groups.length).toBe(1);
    const touch = F.yearUnit.signals.filter(s => (s.areas.money ?? 0) > 0).map((s, i) => ({ s, i })).sort((x, y) => (y.s.areas.money ?? 0) - (x.s.areas.money ?? 0) || x.i - y.i);
    expect(l7.units[0].why.signal).toBe(touch[0].s.text);
    expect(l7.need).toContain(ASK_AS.소망);
    // 같은 영역 카드는 7장이 쓴 신호의 그 영역 장면을 다시 쓰지 않는다.
    expect(slot(B, "areas.money").units.some(u => u.why.key === l7.units[0].why.key && u.kind === "장면")).toBe(false);
  });
  it("고민이면 「언제 · 무엇을 조심」 · 결정 한 줄(의료 · 법률 · 투자)이면 흐름 · 시기만 표시", () => {
    const w = brief({ job: "freelancer", love: "married" }, "annual:P2:2027", YUNA, TAROT, lineOf("work", { kind: "고민", text: "프리랜서를 접고 회사에 들어가도 될까요?" }));
    expect(w.calc.line.askAs).toBe("언제 · 무엇을 조심"); expect(slot(w, "line").need).toContain("언제 · 무엇을 조심");
    expect(briefProblems(w)).toEqual([]);
    for (const d of ["의료", "법률", "투자"] as const) {
      const r = brief({ job: "employee", love: "single" }, "annual:P1:2027", YUNA, TAROT, lineOf("money", { kind: "고민", decision: d }));
      expect(slot(r, "line").need, d).toContain(`${d} 결정 — ${DECISION_ONLY}`);
      expect(r.calc.line.decision).toBe(d);
      expect(briefProblems(r)).toEqual([]);
    }
  });
  it("위기 낱말이면 고정 안내(단위 0) · 8장은 한 줄과 잇지 않음(뜻 · 올해 · 조언) · 9장 다시 부르기 없음", () => {
    const r = brief({ job: "employee", love: "single" }, "annual:P1:2027", YUNA, TAROT, lineOf("condition", { kind: "고민", crisis: true }));
    expect(slot(r, "line").units).toEqual([]);
    expect(slot(r, "line").need.startsWith(NEED.guide)).toBe(true);
    expect(r.calc.line.crisis).toBe(true); expect(r.calc.line.recall).toBeNull(); expect(r.calc.line.cardField).toBe("year");
    expect(slot(r, "plan.quarters").need).not.toContain("다시 부른다");
    expect(briefProblems(r)).toEqual([]);
  });
  it("영역이 조용이면 세운 십성(천간 · 지지 본기) × 그 영역 장면 · 쓰는 법(다른 일간 2027 · 사람·관계 0)", () => {
    const FO = computeFortune(fortuneInputOf(OTHER, 2027)), sit: BriefSituation = { job: "freelancer", love: "married" };
    const r = brief(sit, "annual:X:2027", OTHER, TAROT, lineOf("people", { kind: "고민", text: "직장 동료와 사이가 불편해요" }));
    expect(r.calc.line.quiet).toBe(true);
    expect(slot(r, "line").need.startsWith("조용")).toBe(true);
    const gods = [FO.yearUnit.stemGod, FO.yearUnit.branchGod];
    expect(gods.map(g => `P1|${g}`)).toContain(slot(r, "line").units[0].why.key);
    expect(briefProblems(r)).toEqual([]);
  });
  it.each(AREAS.map(a => [a.id] as const))("영역마다 7장 칸이 차고 검사 0 — 유나 2027 · 18 상황 · %s", area => {
    for (const s of ALL_SITS) {
      const r = brief(s, "annual:P1:2027", YUNA, TAROT, lineOf(area));
      expect(briefProblems(r), `${s.job} ${s.love}`).toEqual([]);
      const l7 = slot(r, "line").units;
      expect(l7.map(u => u.kind)).toEqual(["장면", "쓰는 법"]);
      expect(areaDomains(area, s)).toContain(l7[0].domain);
    }
  });
  it("그해 가장 센 쉬어 갈 신호(위로 한 줄 — SELECT-02 §4): 있으면 R1 1, 없으면 가장 센 운의 뜻(새 단위 없음)", () => {
    const top = byPts(F.yearUnit.signals.filter(s => s.rest))[0];
    expect(B.calc.restSignal).toEqual({ text: top.text, key: top.ref.key });
    const c = slot(B, "glance.comfort");
    expect(c.units.length).toBe(1); expect(c.units[0].row).toBe("R1"); expect(c.units[0].why.key).toBe(`R1|${top.ref.key}`);
    const FO = computeFortune(fortuneInputOf(OTHER, 2027));
    expect(FO.yearUnit.signals.some(s => s.rest)).toBe(false);
    const o = brief({ job: "employee", love: "single" }, "annual:X:2027", OTHER);
    expect(o.calc.restSignal).toBeNull();
    expect(slot(o, "glance.comfort").units).toEqual([]);
    expect(slot(o, "glance.comfort").need.startsWith(NEED.topMeaning)).toBe(true);
    expect(slot(o, "glance.comfort").need).toContain(`glance.lucks.${FO.lucks[0].id}`);
    // 다른 해: 유나 2029(편관 · 충 · 절) · 2032(형 · 병) — 가장 센 것.
    for (const y of [2029, 2032]) {
      const FY = computeFortune(fortuneInputOf(YUNA, y)), t = byPts(FY.yearUnit.signals.filter(s => s.rest))[0];
      const r = buildAnnualBrief({ key: `annual:P1:${y}`, callName: "유나", fortune: FY, situation: { job: "employee", love: "single" }, measure: MEASURE, tarot: TAROT, line: LINE, ziwei: ZW(y), myeongri: MR(YUNA, y) });
      expect(slot(r, "glance.comfort").units.map(u => u.why.key)).toEqual([`R1|${t.ref.key}`]);
      expect(briefProblems(r)).toEqual([]);
    }
  });
});

describe("MAT-3.1 · 9장 다시 부르기(SELECT-02 §2.2-3)", () => {
  const L13 = ["1월", "2월", "3월", "4월", "5월", "6월", "7월", "8월", "9월", "10월", "11월", "12월", "2028년 1월"];
  it("recallOf: 화면과 같은 분기 자르기(3 · 3 · 3 · 4)에서 좋은 달이 처음 든 분기 · 없거나 위기면 null", () => {
    expect(recallOf(L13, ["7월"], false)).toEqual({ quarter: 2, label: "7월 ~ 9월", months: ["7월"] });
    expect(recallOf(L13, ["2028년 1월"], false)).toEqual({ quarter: 3, label: "10월 ~ 2028년 1월", months: ["2028년 1월"] });
    expect(recallOf(L13, ["5월", "11월"], false)).toEqual({ quarter: 1, label: "4월 ~ 6월", months: ["5월"] });
    expect(recallOf(L13, [], false)).toBeNull();
    expect(recallOf(L13, ["7월"], true)).toBeNull();
  });
  it("유나(돈 좋은 달 7월) → 3분기 한 줄에서 나의 한 줄을 다시 부른다", () => {
    expect(B.calc.line.recall).toEqual(recallOf(B.calc.months.map(m => m.label), B.calc.line.bestMonths, false));
    expect(slot(B, "plan.quarters").need).toContain(`${B.calc.line.recall!.label} 분기 한 줄에서 나의 한 줄을 다시 부른다`);
  });
});

describe("MAT-3.1 · 글 규칙(SELECT-02 §5)", () => {
  const SITS_OTHER = ALL_SITS.filter((_, i) => i % 2 === 0);
  const books = () => [...ALL_SITS.map(s => ({ s, br: brief(s) })), ...SITS_OTHER.map(s => ({ s, br: brief(s, "annual:X:2027", OTHER) }))];
  it("생활 장면 꼴: 솔로 조건 결혼 domain의 집 · 독립 · 살림 단위만(장면 12 · 쓰는 법 3) — 기혼 · 연애 중 결혼 단위는 아님", () => {
    const life = [...src.values()].filter(u => isLifeScene(u));
    expect(life.filter(u => u.kind === "장면").length).toBe(12);
    expect(life.filter(u => u.kind === "쓰는 법").length).toBe(3);
    expect(life.every(u => u.domain === "marriage" && u.requires.relationship === "single")).toBe(true);
    const homeTwo = [...src.values()].filter(u => u.domain === "marriage" && u.requires.relationship !== "single" && /집/.test(u.text)); // 「신혼집」 · 「집수리」처럼 둘의 이야기는 사랑 재료 그대로
    expect(homeTwo.length).toBeGreaterThan(0);
    expect(homeTwo.some(u => isLifeScene(u))).toBe(false);
    expect(LIFE_SCENE.test("살 집을 알아본다면")).toBe(true);
    expect(life.map(u => u.id)).toContain("p1.偏財.marriage.6"); // MAT-3 예 「집을 알아볼 때 …」
    expect(domainOf(src.get("p1.偏財.marriage.6")!)).toBe("change");
  });
  it("영역 카드 첫 장면 = 그 영역 domain(사랑은 love · marriage) · 사랑 카드 · 사랑 7장에 생활 단위 0 · 생활 장면은 변화 카드(첫 장면 뒤)와 변화에 닿은 신호에만", () => {
    for (const { s, br } of books()) {
      for (const a of br.calc.areas) {
        const us = slot(br, `areas.${a.id}`).units, f0 = us.find(u => u.kind === "장면")!;
        expect(areaDomains(a.id, s), `${a.id} ${f0.id}`).toContain(f0.domain);
        expect(isLifeScene(src.get(f0.id)!), f0.id).toBe(false);
        if (a.id === "love") for (const u of us) { const x = src.get(u.id); expect(x && isLifeScene(x), u.id).toBeFalsy(); }
      }
      for (const sl of br.slots) for (const u of sl.units) {
        const x = src.get(u.id);
        if (!x || !isLifeScene(x)) continue;
        expect(sl.path === "areas.change" || sl.path.startsWith("flow.") || sl.path.startsWith("months.") || (sl.path === "line" && br.calc.line.area === "change"), `${sl.path} ${u.id}`).toBe(true);
      }
    }
  });
  it("MAT-3 예: 솔로 유나 사랑 카드에 「집을 알아볼 때 …」가 없다 · 첫 장면은 love", () => {
    const love = slot(B, "areas.love").units;
    expect(love.map(u => u.id)).not.toContain("p1.偏財.marriage.6");
    expect(love.find(u => u.kind === "장면")!.domain).toBe("love");
  });
  it("해 볼 것 = 첫 장면(카드 결론)과 같은 재료 열쇠 · 같은 영역 — 다른 열쇠면 그 열쇠의 그 영역 쓰는 법이 남지 않았을 때만(검사 0)", () => {
    // INT-5.1: 그 열쇠의 그 영역 쓰는 법이 모두 근거 없는 생활 · 건강 처방(isLifeRx)이면 고르지 않는다 — 그런 칸은 비율에서 따로 센다.
    const rxOnly = (a: AreaId, s: BriefSituation, key: string) => {
      const left = [...src.values()].filter(x => `${x.row}|${x.key}` === key && x.kind === "쓰는 법" && !x.legacy && areaDomains(a, s).includes(domainOf(x)));
      return left.length > 0 && left.every(x => isLifeRx(x.text));
    };
    let same = 0, all = 0, rx = 0;
    for (const { s, br } of books()) {
      expect(briefProblems(br).filter(p => p.kind === "해 볼 것 신호")).toEqual([]);
      for (const a of br.calc.areas) {
        const us = slot(br, `areas.${a.id}`).units, f0 = us.find(u => u.kind === "장면")!, tip = slot(br, `use.areas.${a.id}`).units.find(u => u.kind === "쓰는 법" && !HOW_ROWS.has(u.row))!;
        expect(isLifeRx(tip.text), `${a.id} ${tip.id}`).toBe(false);
        if (tip.why.key !== f0.why.key && rxOnly(a.id, s, f0.why.key)) { rx++; continue; }
        all++; if (tip.why.key === f0.why.key) same++;
      }
    }
    expect(rx).toBeGreaterThan(0);
    expect(same / all).toBeGreaterThan(0.75);
  });
  it("신호 묶음: 칸 안 단위를 신호별로(처음 나온 차례) — 묶음 id를 이으면 단위 차례 그대로, 한 묶음 = 한 신호", () => {
    for (const { br } of books()) for (const s of br.slots) {
      expect(s.groups.flatMap(g => g.ids)).toEqual(s.units.map(u => u.id));
      for (const g of s.groups) for (const id of g.ids) expect(s.units.find(u => u.id === id)!.why.signal).toBe(g.signal);
      expect(new Set(s.groups.map(g => g.signal)).size).toBe(s.groups.length);
    }
    expect(slot(B, "areas.work").groups.length).toBeGreaterThanOrEqual(2);
  });
  it("INT-3: 명리 사전 재료는 2장 단계 칸에만(INT-5: + 10장 use.year의 채움 고리 마무리 문장 1) · 풀이 칸(성향 · 단계 · 3장 · 영역 카드)에 쓰는 법 0 — 18가지 상황 모두", () => {
    for (const s of ALL_SITS) {
      const br = brief(s);
      for (const sl of br.slots) {
        if (sl.path === "use.year") expect(sl.units.filter(u => u.row === "MR").every(u => u.kind === "쓰는 법" && u.why.signal.startsWith("채움 고리 ")), sl.path).toBe(true);
        else if (!sl.path.startsWith("flow.steps.")) expect(sl.units.filter(u => u.row === "MR"), sl.path).toEqual([]);
        if (/^(traits\.items\.|flow\.steps\.|ziwei\.|areas\.[a-z]+$)/.test(sl.path)) expect(sl.units.filter(u => u.kind === "쓰는 법"), sl.path).toEqual([]);
      }
      expect(briefProblems(br)).toEqual([]);
    }
  });
});

describe("MAT-3.1 · 브리프 검사기가 새 규칙을 잡는다", () => {
  const swap = (br: AnnualBrief, path: string, f: (s: AnnualBrief["slots"][number]) => AnnualBrief["slots"][number]): AnnualBrief => ({ ...br, slots: br.slots.map(s => (s.path === path ? f(s) : s)) });
  const kinds = (br: AnnualBrief) => briefProblems(br).map(p => `${p.kind} ${p.path}`);
  it("영역 카드 첫 장면: 사랑 카드 첫 장면에 생활 장면 · 그 영역 밖 장면", () => {
    const life = src.get("p1.偏財.marriage.6")!;
    const bad = swap(B, "areas.love", s => { const u0 = s.units[0]; const units = [{ ...u0, id: life.id, domain: life.domain, text: life.text }, ...s.units.slice(1)]; return { ...s, units, groups: [{ signal: u0.why.signal, key: u0.why.key, ids: units.filter(u => u.why.signal === u0.why.signal).map(u => u.id) }, ...s.groups.slice(1)] }; });
    expect(kinds(bad)).toContain("영역 카드 첫 장면 areas.love");
  });
  it("해 볼 것 신호: 해 볼 것 없음 · 같은 열쇠 쓰는 법이 남았는데 다른 신호 것", () => {
    // INT-5: 영역 쓰는 법은 10장 use.areas.<영역> 칸에(검사는 영역 카드 경로로 알린다).
    // INT-5.1: 유나 일 영역의 첫 열쇠(食神)는 일 쓰는 법이 모두 생활 처방이라 다른 열쇠 — 첫 열쇠 그대로인 첫 영역으로 본다.
    const A = B.calc.areas.map(a => a.id).find(id => slot(B, `use.areas.${id}`).units.find(u => u.kind === "쓰는 법" && !HOW_ROWS.has(u.row))!.why.key === slot(B, `areas.${id}`).units.find(u => u.kind === "장면")!.why.key)!;
    expect(A).toBeDefined();
    const noTip = swap(B, `use.areas.${A}`, s => { const units = s.units.filter(u => u.kind !== "쓰는 법" || HOW_ROWS.has(u.row)); return { ...s, units, groups: s.groups.map(g => ({ ...g, ids: g.ids.filter(id => units.some(u => u.id === id)) })).filter(g => g.ids.length) }; });
    expect(kinds(noTip)).toContain(`해 볼 것 신호 areas.${A}`);
    const w = slot(B, `areas.${A}`), f0 = w.units.find(u => u.kind === "장면")!, tip = slot(B, `use.areas.${A}`).units.find(u => u.kind === "쓰는 법" && !HOW_ROWS.has(u.row))!;
    expect(tip.why.key).toBe(f0.why.key);
    const other = w.units.find(u => u.kind === "장면" && u.why.key !== f0.why.key);
    const alt = other && [...src.values()].find(x => `${x.row}|${x.key}` === other.why.key && x.kind === "쓰는 법" && areaDomains(A, { job: "employee", love: "single" }).includes(x.domain) && !units(B).some(u => u.id === x.id));
    if (other && alt) {
      const bad = swap(B, `use.areas.${A}`, s => { const units2 = s.units.map(u => (u.id === tip.id ? { ...u, id: alt.id, domain: alt.domain, why: { ...other.why } } : u)); return { ...s, units: units2, groups: s.groups.map(g => ({ ...g, ids: g.ids.map(id => (id === tip.id ? alt.id : id)) })) }; });
      expect(briefProblems(bad).some(p => p.kind === "해 볼 것 신호" && p.path === `areas.${A}`)).toBe(true);
    }
  });
  it("위로 칸 · 7장 칸 · 8장 칸 · 9장 칸 · 신호 묶음", () => {
    expect(kinds(swap(B, "glance.comfort", s => ({ ...s, units: [], groups: [] })))).toContain("위로 칸 glance.comfort");
    expect(kinds(swap(B, "line", s => ({ ...s, units: s.units.slice(0, 1), groups: [{ ...s.groups[0], ids: [s.units[0].id] }] })))).toContain("7장 칸 line");
    expect(kinds(swap(B, "fate", s => ({ ...s, units: [s.units[0], { ...s.units[0], id: "t1.15.upright.money" }], groups: [{ ...s.groups[0], ids: [s.units[0].id, "t1.15.upright.money"] }] })))).toContain("8장 칸 fate");
    // R-2.3: 13장 line.lead는 한 줄 영역의 카드 칸 하나(다른 칸 · 빈 칸이면 잡는다).
    expect(kinds(swap(B, "line.lead", s => ({ ...s, units: [{ ...s.units[0], id: "t1.15.upright.year" }], groups: [{ ...s.groups[0], ids: ["t1.15.upright.year"] }] })))).toContain("8장 칸 line.lead");
    expect(kinds({ ...B, slots: B.slots.filter(s => s.path !== "line.lead") })).toContain("8장 칸 line.lead");
    expect(kinds({ ...B, calc: { ...B.calc, line: { ...B.calc.line, recall: { quarter: 0, label: "1월 ~ 3월", months: ["1월"] } } } })).toContain("9장 칸 plan.quarters");
    expect(kinds(swap(B, "areas.work", s => ({ ...s, groups: [...s.groups].reverse() })))).toContain("신호 묶음 areas.work");
  });
});
