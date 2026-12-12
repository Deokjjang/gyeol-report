// R-2.1 준비(호출 0 — INTERP-01 §32~§35): 상황 낱말 거르개 · 넓힌 신살 · 귀인(보이기만) · 재료가 없는 칸은 계산 값만 · 13장 응원 한 줄 · 브리프 머리 원래 상황 말.
//  · 시안 고정 자료(.cache 책)가 없으면 그 묶음은 건너뛴다.
import { existsSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { situationUnitMiss, situationWordMiss } from "@/lib/paid/v2/situationWords";
import { marksNatal, PERIOD_MARK_SKIP, PERIOD_MARKS_GROUP, periodMarksLine, periodMarksOf, TWELVE_TWIN } from "@/lib/paid/v2/periodMarks";
import { PERIOD_SHINSAL, type NatalPillars } from "@/lib/paid/v2/fortune";
import { shinsalRulesFor } from "@/lib/saju/shinsalConstants";
import { SAJU_CALENDAR_VERSION } from "@/lib/saju/calendarVersion";
import { briefProblems, buildAnnualBrief, NEED } from "@/lib/paid/v2/annualBrief";
import { annualFieldsOf } from "@/lib/paid/v2/annualWriter";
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
