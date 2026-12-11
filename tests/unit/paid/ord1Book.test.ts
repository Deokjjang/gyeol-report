/**
 * ORD-1 5(INTERP-01 §23 갈래 B · 임의): 정오 기준 책의 「가정」 표시가 결과지 → 2장(원국 · 지금 10년 · 채움) → 13장 만든 방법 → 사실 대조(규칙 10) → 브리프까지 이어지는지.
 * 원국은 실제 발행 길(assemblePerson → resultSheet)로 만든 결과지에서 읽는다(1990-02-04 서울 · 시간 모름 · 임의 동의). 호출 0.
 */
import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { assemblePerson } from "@/lib/paid/assemble";
import { findPerson, type PaidPerson } from "@/lib/paid/people";
import { resultSheet } from "@/lib/paid/sheet";
import { writerKnowledge } from "@/lib/writer/knowledge";
import { isNoonSheet, NOON_LINES } from "@/lib/paid/order/birthTimeCopy";
import { chainOf, natalOf, GROUP_FACETS, type MeasureRow } from "@/lib/paid/v2/annualView";
import { annualMade, MYEONGRI_MADE } from "@/lib/paid/v2/annualFixed";
import { computeFortune, fortuneInputOf } from "@/lib/paid/v2/fortune";
import { annualDayunOf, annualMyeongriOf, myeongriViewOf, type DayunPick } from "@/lib/paid/v2/myeongri";
import { checkClaims } from "@/lib/paid/v2/claimsCheck";
import { TAROT_DRAW_VERSION, type TarotDraw } from "@/lib/paid/v2/tarot";
import { annualZiweiOf } from "@/lib/paid/v2/ziwei";
import { buildAnnualBrief, STEP_PATHS } from "@/lib/paid/v2/annualBrief";
import type { AnnualLine } from "@/lib/paid/v2/annualInput";
import type { BirthPlace } from "@/lib/paid/time/policy";

const SEOUL = { kind: "kr", code: "11", sido: "서울특별시", name: "서울특별시", lon: 126.978, lat: 37.5665 } as unknown as BirthPlace;
const P1 = findPerson("P1")!;
const noonPerson: PaidPerson = { ...P1, id: "P1noon", birth: { date: "1990-02-04", calendar: "solar", time: null, place: SEOUL }, birthBasis: "noon" };
const sheet = resultSheet(assemblePerson(noonPerson, "2026-12-11", writerKnowledge().version)).markdown as readonly string[];
const natal = natalOf(sheet), F = computeFortune(fortuneInputOf(natal, 2027));
const NOW = () => new Date("2026-12-11T00:00:00.000Z");
const KNOWN: DayunPick = { ok: true, value: { selectedCycle: { ganji: "庚辰", startYear: 2024, endYear: 2033 }, transition: null, notice: "" } as never };
const MR = annualMyeongriOf(natal, 2027, annualDayunOf(natal.day.stem, KNOWN, [{ ganji: "庚辰", span: "2024~2033" }]), "ord1", NOW);
const TAROT: TarotDraw = { version: TAROT_DRAW_VERSION, n: 15, reversed: false, drawnAt: "2026-12-08T00:00:00.000Z", by: "test" };

describe("결과지 → 화면 값: 임의 기준 책을 결과지 줄 하나로 알아본다", () => {
  it("결과지 원국은 6자(시주 없음) · isNoonSheet", () => {
    expect(natal.hour).toBeNull();
    expect(isNoonSheet(sheet)).toBe(true);
  });
});

describe("2장 해석 사슬: 원국 · 지금 10년 · 채움에 「정오 가정」, 근거 접기 첫 줄에 가정", () => {
  const on = chainOf(F.yearUnit, myeongriViewOf(MR), natal.day.stem, true), off = chainOf(F.yearUnit, myeongriViewOf(MR), natal.day.stem);
  it("가정 책: 세 단계 낱말 줄 끝 = 「· 정오 가정」 · 올해 · 닿는 자리는 그대로", () => {
    for (const k of ["natal", "decade", "fill"] as const) expect(on.meta[k]).toBe(`${off.meta[k]} · ${NOON_LINES.meta}`);
    for (const k of ["year", "touch"] as const) expect(on.meta[k]).toBe(off.meta[k]);
    expect(on.why.map(g => g.lines[0])).toEqual([NOON_LINES.why, NOON_LINES.why]);
    expect(on.why.map(g => g.lines.slice(1))).toEqual(off.why.map(g => g.lines));
    expect(on.dayunRows).toEqual(off.dayunRows); // 대운표는 엔진 값 그대로(가정 표시는 줄로만)
  });
  it("가정 아닌 책: 정오 낱말 없음", () => {
    expect(JSON.stringify(off)).not.toContain("정오");
  });
});

describe("13장 만든 방법: 계산 기준 = 덕짱 문구(니다체) · 명리 기준 끝에 대운 · 채움 가정", () => {
  const z = { year: 2027, stem: "丁", branch: "未", hasChart: false, rows: [], life: null, basis: { variantYear: false } } as never;
  const base = { made: { facets: 20, friends: "", chartLine: NOON_LINES.chart, mbti: null }, year: 2027, asOf: "2026-12-11", line: null, hasHour: false, ziwei: z } as never;
  it("assumed: 계산 기준 줄 = 「출생 시간이 없어 그날 정오를 기준으로 원국을 정했습니다. 이날은 절기가 바뀌는 날이라 실제와 다를 수 있습니다.」", () => {
    const m = annualMade({ ...(base as object), assumed: true } as never);
    expect(m.before.find(r => r.key === "chart")!.text).toBe("출생 시간이 없어 그날 정오를 기준으로 원국을 정했습니다. 이날은 절기가 바뀌는 날이라 실제와 다를 수 있습니다.");
    expect(m.before.find(r => r.key === "myeongri")!.text).toBe(`${MYEONGRI_MADE} ${NOON_LINES.madeMyeongri}`);
    expect(m.before.find(r => r.key === "input")!.text).not.toContain("시각"); // 재료에 시각 없음(6자)
  });
  it("가정 아닌 책: 지금 그대로(결과지 계산 기준 줄 · 명리 기준 그대로)", () => {
    const m = annualMade({ ...(base as object), made: { facets: 20, friends: "", chartLine: "계산 기준: 서울 경도 태양 시각", mbti: null } } as never);
    expect(m.before.find(r => r.key === "chart")!.text).toBe("서울 경도 태양 시각");
    expect(m.before.find(r => r.key === "myeongri")!.text).toBe(MYEONGRI_MADE);
  });
});

describe("사실 대조 규칙 10(가정): 시주를 있는 것처럼 · 정오 원국 · 대운을 확정처럼 말하면 오류", () => {
  const run = (text: string, assumed: boolean) => checkClaims([{ path: "flow.steps.natal.body", text }], { fortune: F, tarot: TAROT, assumed }).filter(p => p.rule === "10 가정").map(p => p.why);
  it("걸림: 시주 · 時柱 · 정확한 원국 · 대운이 확실", () => {
    expect(run("당신의 시주가 단단한 바탕이 돼요.", true)).toHaveLength(1);
    expect(run("時柱의 경금이 받쳐 줘요.", true)).toHaveLength(1);
    expect(run("정확한 원국으로 보면 올해는 밝아요.", true)).toHaveLength(1);
    expect(run("지금 대운이 확실하게 바뀌는 해예요.", true)).toHaveLength(1);
  });
  it("안 걸림: 「시주 없이 · 시주는 없」 꼴 · 가정 말 · 가정 아닌 책", () => {
    expect(run("이 책은 시주 없이 여섯 글자로 읽어요.", true)).toEqual([]);
    expect(run("시주는 없지만 바탕은 또렷해요.", true)).toEqual([]);
    expect(run("정오로 정한 원국으로 보면 올해는 밝아요.", true)).toEqual([]);
    expect(run("당신의 시주가 단단한 바탕이 돼요.", false)).toEqual([]);
  });
});

describe("브리프: 가정 책은 2장 원국 · 지금 10년 · 채움 칸 계산 값에 가정 꼬리(작가가 확정처럼 쓰지 않게)", () => {
  const FACETS = [...new Set(Object.values(GROUP_FACETS).flat())];
  const MEASURE: MeasureRow[] = FACETS.map((facet, i) => ({ facet, me: [85, 20, 70, 35][i % 4], friend: null }));
  const LINE: AnnualLine = { kind: "소망", text: "올해는 내 작업으로 부수입을 만들고 싶어요", area: "money", areaFrom: "낱말 표", suggested: "money", masked: [], crisis: false, decision: null };
  const brief = (assumed?: boolean) => buildAnnualBrief({ key: "annual:P1noon:2027", callName: "유나", fortune: F, situation: { job: "employee", love: "single" }, measure: MEASURE, tarot: TAROT, line: LINE,
    ziwei: annualZiweiOf(null, 2027, "test", NOW), myeongri: MR, ...(assumed === undefined ? {} : { assumed }) });
  const needOf = (b: ReturnType<typeof buildAnnualBrief>, path: string) => b.slots.find(s => s.path === path)!.need;
  it("natal · decade · fill만 꼬리 · year · touch는 그대로 · 가정 아니면 꼬리 없음(브리프 같은 값)", () => {
    const on = brief(true), off = brief();
    for (const k of ["natal", "decade", "fill"] as const) expect(needOf(on, STEP_PATHS[k])).toBe(`${needOf(off, STEP_PATHS[k])} · ${NOON_LINES.brief}`);
    for (const k of ["year", "touch"] as const) expect(needOf(on, STEP_PATHS[k])).toBe(needOf(off, STEP_PATHS[k]));
    expect(JSON.stringify(brief(false))).toBe(JSON.stringify(off));
  });
});
