// R-2.1 준비(호출 0 — INTERP-01 §32~§35): 상황 낱말 거르개 · 넓힌 신살 · 귀인(보이기만) · 재료가 없는 칸은 계산 값만 · 13장 응원 한 줄 · 브리프 머리 원래 상황 말.
//  · 시안 고정 자료(.cache 책)가 없으면 그 묶음은 건너뛴다.
import { existsSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { situationUnitMiss, situationWordMiss } from "@/lib/paid/v2/situationWords";
import { CORE_MARKS, CORE_MARKS_PER_MONTH, coreMarksOf, marksNatal, PERIOD_MARK_SKIP, PERIOD_MARKS_GROUP, periodMarksLine, periodMarksOf, TWELVE_TWIN } from "@/lib/paid/v2/periodMarks";
import { LUCKS, PERIOD_SHINSAL, type NatalPillars } from "@/lib/paid/v2/fortune";
import { checkClaims } from "@/lib/paid/v2/claimsCheck";
import { checkHow } from "@/lib/paid/v2/howCheck";
import { howKnowledge, howPlanOf, howWord } from "@/lib/paid/v2/how";
import type { AnnualSlots } from "@/lib/paid/v2/annualSlots";
import { shinsalRulesFor } from "@/lib/saju/shinsalConstants";
import { SAJU_CALENDAR_VERSION } from "@/lib/saju/calendarVersion";
import { briefProblems, buildAnnualBrief, NEED } from "@/lib/paid/v2/annualBrief";
import { annualFieldsOf, annualWriterSystem } from "@/lib/paid/v2/annualWriter";
import { TAROT_DRAW_VERSION } from "@/lib/paid/v2/tarot";
import { briefMarkdown, briefOfFixture, MAT31_BOOKS } from "../../../../tools/paid/v2-brief";
import { mat31Book } from "../../../../tools/paid/v2-mat31-check";
import { baseOf, syntheticLens } from "../../../../tools/paid/int5-audit";
import { syntheticPeople } from "../../../../tools/paid/fill-empty-rate";

const haveP1 = Object.values(MAT31_BOOKS.P1).every(f => existsSync(f));

describe("상황 낱말 거르개(situationWords) — 그 사람 상황 밖 생활 낱말만 거른다", () => {
  const seek = { job: "job_seeker", love: "single" } as const;
  it("일 낱말: 구직이면 「퇴근 · 회사」가 걸리고 직장인이면 안 걸린다 · 그 사람 상황 낱말이 함께 있으면 안 걸린다", () => {
    expect(situationWordMiss("점심시간이나 퇴근길처럼 여유가 생긴 틈이에요.", seek)).toEqual({ group: "직장", word: "퇴근" });
    expect(situationWordMiss("점심시간이나 퇴근길처럼 여유가 생긴 틈이에요.", { job: "employee", love: "single" })).toBeNull();
    expect(situationWordMiss("회사 동기나 학교 또래처럼 비슷한 길을 걷는 사람이에요.", { job: "student", love: "single" })).toBeNull();
    expect(situationWordMiss("회사 동기나 학교 또래처럼 비슷한 길을 걷는 사람이에요.", seek)?.group).toBe("직장");
    expect(situationWordMiss("클라이언트에게 견적을 다시 보내요.", { job: "freelancer", love: "married" })).toBeNull();
    expect(situationWordMiss("단골 가게의 손님이 늘어요.", { job: "freelancer", love: "married" })?.group).toBe("사업");
  });
  it("연애 낱말: 솔로에게 「배우자」 · 기혼에게 「소개팅」이 걸린다 · 다른 뜻 꼴(손님처럼 · 썸네일)은 안 걸린다", () => {
    expect(situationWordMiss("배우자와 집안일을 나눠요.", seek)).toEqual({ group: "기혼", word: "배우자" });
    expect(situationWordMiss("소개팅 자리에서 말이 술술 나와요.", { job: "employee", love: "married" })).toEqual({ group: "솔로", word: "소개팅" });
    expect(situationWordMiss("손님처럼 낯설게 굴어요. 썸네일을 고쳐요.", { job: "employee", love: "married" })).toBeNull();
  });
  it("재료 단위: 「뜻」 · 「지금 맥락」은 보지 않는다 · 조건이 정한 쪽(requires)은 보지 않는다", () => {
    expect(situationUnitMiss({ kind: "뜻", text: "일지는 배우자 자리입니다.", requires: { job: "any", relationship: "any" } }, seek)).toBeNull();
    expect(situationUnitMiss({ kind: "지금 맥락", text: "평가 · 승진 · 회사", requires: { job: "any", relationship: "any" } }, seek)).toBeNull();
    expect(situationUnitMiss({ kind: "장면", text: "퇴근길에 떠오른 생각이에요.", requires: { job: "employee", relationship: "any" } }, seek)).toBeNull();
    expect(situationUnitMiss({ kind: "장면", text: "퇴근길에 떠오른 생각이에요.", requires: { job: "any", relationship: "any" } }, seek)?.word).toBe("퇴근");
  });
});

describe("넓힌 신살 · 귀인(periodMarks) — 엔진 표 읽기만 · 운 점수 6종 · 12신살 쌍둥이 · 원국 전용 살은 내지 않는다", () => {
  const YUNA: NatalPillars = { year: { stem: "己", branch: "卯" }, month: { stem: "丁", branch: "卯" }, day: { stem: "乙", branch: "丑" }, hour: { stem: "丙", branch: "子" } };
  const STEMS = "甲乙丙丁戊己庚辛壬癸", BRANCHES = "子丑寅卯辰巳午未申酉戌亥";
  const SIXTY = Array.from({ length: 60 }, (_, i) => ({ stem: STEMS[i % 10], branch: BRANCHES[i % 12] })) as unknown as Parameters<typeof periodMarksOf>[1][];
  it("60갑자 어느 기둥에도 운 점수 6종(PERIOD_SHINSAL) · 12신살 쌍둥이 · 원국 전용 살이 없다", () => {
    const banned = new Set<string>([...PERIOD_SHINSAL, ...Object.keys(TWELVE_TWIN), ...Object.keys(PERIOD_MARK_SKIP)]);
    for (const p of SIXTY) for (const m of periodMarksOf(YUNA, p)) expect(banned.has(m.code), `${p.stem}${p.branch} ${m.code}`).toBe(false);
  });
  it("12신살 쌍둥이는 기본 신살과 같은 표다(그래서 기본 이름 하나로만 낸다)", () => {
    const rules = new Map(shinsalRulesFor(SAJU_CALENDAR_VERSION).map(r => [r.code, r.source] as const));
    for (const [twin, base] of Object.entries(TWELVE_TWIN)) {
      const a = rules.get(twin as never) as { table: Record<string, readonly string[]> }, b = rules.get(base as never) as { table: Record<string, readonly string[]> };
      for (const yb of BRANCHES) expect([...(a.table[yb] ?? [])].sort(), `${twin} ${yb}`).toEqual([...(b.table[yb] ?? [])].sort());
    }
  });
  it("원진은 원국 지지와 짝 — 시간 모름 · 정오 가정이면 시지를 보지 않는다 · 근거 줄 꼴", () => {
    const UM = { stem: "丁", branch: "未" } as Parameters<typeof periodMarksOf>[1];
    const withHour = periodMarksOf(YUNA, UM).find(m => m.code === "WONJIN");
    expect(withHour?.basis).toContain("시지");
    expect(periodMarksOf(marksNatal(YUNA, true), UM).some(m => m.code === "WONJIN")).toBe(false);
    expect(marksNatal(YUNA, false)).toBe(YUNA);
    expect(periodMarksLine([])).toBeNull();
    expect(periodMarksLine(periodMarksOf(YUNA, UM))).toMatch(/^신살 · 귀인 · /);
  });
  it.skipIf(!haveP1)("화면 · 브리프: 2장 근거 묶음 · 달 카드 근거 줄 · 브리프 계산 값에 신살 · 귀인과 뜻(운 점수 밖)", () => {
    const r = mat31Book("P1");
    expect(r.view.chain.why.some(g => g.name === PERIOD_MARKS_GROUP)).toBe(true);
    expect(r.view.months.filter(m => m.marksLine).length).toBeGreaterThan(0);
    const br = briefOfFixture("P1"), md = briefMarkdown(br);
    expect(md).toContain("올해 신살 · 귀인(운 세기 밖");
    expect(Object.keys(br.calc.markMeanings).length).toBeGreaterThan(0);
  });
});

describe("재료가 없는 칸은 계산 값만 · 13장 응원 한 줄 · 브리프 머리 원래 상황 말", () => {
  it("상황 거르개로 그 영역 장면이 다 빠지면 영역 칸은 계산 값만(빈 칸 아님) — 합성 176번(구직 · 기혼 · 시간 모름 · 나의 한 줄 사람)", () => {
    const i = 175, p = syntheticPeople(320, 20261212)[i], base = baseOf(p, i);
    const br = buildAnnualBrief({ key: "annual:I176:2027", callName: "I176", fortune: base.fortune, situation: base.parsed.situation, measure: [], lens: syntheticLens("none", "INTP" as never, () => 0.5), tarot: { version: TAROT_DRAW_VERSION, n: 1, reversed: false, drawnAt: "2026-12-12T00:00:00.000Z", by: "r21-test" }, line: base.parsed.line, ziwei: base.ziwei, myeongri: base.myeongri });
    expect(base.parsed.situation).toMatchObject({ job: "job_seeker", love: "married" });
    const s = br.slots.find(x => x.path === "areas.people")!;
    expect(s.need.startsWith(NEED.calc)).toBe(true);
    expect(s.units).toEqual([]);
    expect(briefProblems(br)).toEqual([]);
  });
  it.skipIf(!haveP1)("13장 끝 응원 한 줄(line.cheer): 계산 값만 · 칸 목록 맨 끝 · 위기 한 줄이면 없음 · 머리에 주문서 상황 말", () => {
    const br = briefOfFixture("P1"), cheer = br.slots.find(s => s.path === "line.cheer");
    expect(cheer?.need.startsWith(`${NEED.calc}(응원 한 줄`)).toBe(true);
    const lines = annualFieldsOf(br).filter(f => f.path.startsWith("line.")).map(f => f.path);
    expect(lines.at(-1)).toBe("line.cheer");
    expect(briefMarkdown(br)).toMatch(/고객 상황\(주문서 말 그대로\): 일 상태 \S+ · 연애 상태 \S+/);
    const crisis = briefOfFixture("P1", { ...JSON.parse(JSON.stringify(mat31Book("P1").input)), line: { ...mat31Book("P1").input.line, crisis: true } });
    expect(crisis.slots.some(s => s.path === "line.cheer")).toBe(false);
  });
});

// R-2.1(작은 고침 · 호출 0 — INTERP-01 §36): 신살 · 귀인 표시 범위 · 규칙 4 바탕 운 · 작가 지시 말투 두 줄.
describe("R-2.1 작은 고침 — 신살 · 귀인 핵심 묶음 · 규칙 4 바탕 운 · 말투 두 줄", () => {
  const YUNA: NatalPillars = { year: { stem: "己", branch: "卯" }, month: { stem: "丁", branch: "卯" }, day: { stem: "乙", branch: "丑" }, hour: { stem: "丙", branch: "子" } };
  const STEMS = "甲乙丙丁戊己庚辛壬癸", BRANCHES = "子丑寅卯辰巳午未申酉戌亥";
  const SIXTY = Array.from({ length: 60 }, (_, i) => ({ stem: STEMS[i % 10], branch: BRANCHES[i % 12] })) as unknown as Parameters<typeof periodMarksOf>[1][];
  it("핵심 묶음: 센 신살 → 귀인 → 관계 → 공망 차례 · 그 밖(12신살 · 망신 · 현침 · 천문 · 천의 · 문곡 · 재고)은 없음 · 달은 2개까지 앞의 것", () => {
    const outside = ["MANGSINSAL", "HYEONCHIMSAL", "CHEONMUN", "CHEON_EUI", "MUNGOK", "JAEGO"];
    for (const p of SIXTY) {
      const all = periodMarksOf(YUNA, p), core = coreMarksOf(all), month = coreMarksOf(all, CORE_MARKS_PER_MONTH);
      for (const m of core) { expect(CORE_MARKS).toContain(m.code); expect(m.code.startsWith("TWELVE_") || outside.includes(m.code)).toBe(false); }
      expect(core.map(m => CORE_MARKS.indexOf(m.code))).toEqual([...core.map(m => CORE_MARKS.indexOf(m.code))].sort((a, b) => a - b));
      expect(month).toEqual(core.slice(0, 2));
    }
    // 도화 · 홍염 · 역마 · 화개 · 천을 · 문창은 운 신호로 나가 핵심 묶음에도 없다(겹침 금지).
    for (const c of PERIOD_SHINSAL) expect(CORE_MARKS).not.toContain(c);
  });
  it.skipIf(!haveP1)("화면 · 브리프: 2장 근거는 해에 걸린 것 전부 · 달 카드 근거 줄 · 브리프(해 · 달)는 핵심만, 달은 2개까지", () => {
    const r = mat31Book("P1"), br = briefOfFixture("P1");
    const yearAll = r.view.chain.why.find(g => g.name === PERIOD_MARKS_GROUP)?.lines ?? [];
    expect(yearAll.some(l => /^(천문성|월살|현침살)/.test(l))).toBe(true);
    for (const m of r.view.months) { expect(m.marks.length).toBeLessThanOrEqual(CORE_MARKS_PER_MONTH); for (const x of m.marks) expect(CORE_MARKS).toContain(x.code); }
    const koCore = new Set(SIXTY.flatMap(p => coreMarksOf(periodMarksOf(YUNA, p)).map(m => m.ko)));
    for (const m of br.calc.months) { expect(m.marks.length).toBeLessThanOrEqual(CORE_MARKS_PER_MONTH); for (const x of m.marks) expect(koCore.has(x.replace(/\(.*$/, ""))).toBe(true); }
    for (const x of br.calc.yearMarks) expect(koCore.has(x.replace(/\(.*$/, ""))).toBe(true);
    for (const k of Object.keys(br.calc.markMeanings)) expect(koCore.has(k)).toBe(true);
  });
  it("규칙 4: 운 이름 없는 은은 · 뚜렷 영역 — howCheck ③이 요구하는 바탕 운 낱말을 claimsCheck가 잡지 않는다(다른 운은 그대로 잡는다)", () => {
    const K = howKnowledge(), people = syntheticPeople(320, 20261212);
    const tarot = { version: TAROT_DRAW_VERSION, n: 1, reversed: false, drawnAt: "2026-12-12T00:00:00.000Z", by: "r21-test" } as const;
    let seen = 0;
    for (let i = 0; i < 60 && seen < 3; i++) {
      const base = baseOf(people[i], i), lens = syntheticLens("self", "INTP" as never, () => 0.5);
      const plan = howPlanOf({ lens, dayMaster: base.myeongri.dayMaster, ziwei: base.ziwei, fortune: base.fortune, lineArea: null }, K);
      for (const pr of Object.values(plan.pairs)) {
        if (!pr || !pr.what.quietLuck || pr.what.level === "조용") continue;
        const a = base.fortune.areas.find(x => x.id === pr.area)!;
        expect(a.n > 0 && a.lucks.length === 0).toBe(true);
        const path = `use.areas.${pr.area}.text`, text = `올해 바탕인 ${pr.what.word}을 ${howWord(pr.how)} 결에 맞춰 써 봐요.`;
        const slots = { use: { areas: { [pr.area]: { text } } }, traits: { items: {} } } as unknown as AnnualSlots;
        const how = checkHow({ slots, texts: [{ path, text }], plan, lens, callName: `I${i + 1}`, hasChart: base.ziwei.hasChart, crisis: true }, K).problems.filter(p => p.rule === "근거 둘" && p.path === path);
        expect(how, `${i} ${pr.area}`).toEqual([]);
        expect(checkClaims([{ path, text }], { fortune: base.fortune, tarot }).filter(p => p.rule === "4 운 있음"), `${i} ${pr.area}`).toEqual([]);
        // 그 영역에 닿지 않은 다른 운은 그대로 잡는다(검사가 운 이름을 읽고 있다는 확인).
        const Y = base.fortune.yearUnit, other = LUCKS.find(l => l.name !== pr.what.word && !Y.signals.some(s => s.luck === l.id) && !Y.lucks.some(x => x.id === l.id));
        if (other) expect(checkClaims([{ path, text: `올해 ${other.name}이 들어와요.` }], { fortune: base.fortune, tarot }).some(p => p.rule === "4 운 있음")).toBe(true);
        seen++;
      }
    }
    expect(seen).toBeGreaterThan(0);
  }, 60_000);
  it("작가 지시 v19(R-2.2): 쉬운 직설체 줄 그대로 · 「사고가 아니라」 줄은 지우고 센 신살 줄과 한 줄 · 「읽는 법」 · 「.why」 · 「.src」 없음 · 재료 줄은 한 줄로 바꿔 씀", () => {
    const s = annualWriterSystem();
    expect(s).toContain("- 초 · 중등도 읽는 쉬운 직설체. 「~일 수도 있어요」를 습관처럼 붙이지 않는다.");
    expect(s).not.toContain("사고가 아니라");
    expect(s).not.toContain("판이 바뀌거나 비워지는");
    expect(s).toContain("- 센 신살(백호 · 양인 · 괴강 등) · 충 · 형 · 쉬어 갈 달: 겁주는 말(피 · 사고 · 수술 등) 없이 강점과 그늘을 같이, 이 사람 상황에서 무엇이 바뀌고 정리되는지를 장면으로 쓴다.");
    expect(s).not.toMatch(/읽는 법|\.why|\.src|니다체/);
    expect(s.split("\n").filter(l => l.includes("재료")).filter(l => l.includes("옮겨 적지 않고"))).toHaveLength(1);
    expect(s.split("\n").length).toBe(31);
  });
});
