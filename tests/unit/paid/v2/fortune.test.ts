// R-1.3 운 계산 층(src/lib/paid/v2/fortune.ts, PAID-REDESIGN-02 §3.2 · §9): 같은 입력 → 같은 출력 · 유나 2027 값 고정 · 입춘 경계 · 합 ≠ 좋음 / 충 ≠ 나쁨 · 규칙표 한 곳.
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { AREAS, GOOD, LUCKS, REST_KINDS, REST_LUCKS, RELATION_LUCK, computeFortune, dotsOf, fortuneInputOf, levelOf, rulesTable, type NatalPillars } from "../../../../src/lib/paid/v2/fortune";
import { factsCheck, natalOf, type AnnualBookLike } from "../../../../src/lib/paid/v2/annualView";
import { getAnnualPillar } from "../../../../src/lib/saju/detections/timeline";

/** 유나(P1 = 7c 「A」): 己卯 · 丁卯 · 乙丑 · 庚辰. */
const YUNA: NatalPillars = { year: { stem: "己", branch: "卯" }, month: { stem: "丁", branch: "卯" }, day: { stem: "乙", branch: "丑" }, hour: { stem: "庚", branch: "辰" } };
const F = computeFortune(fortuneInputOf(YUNA, 2027));

describe("운 계산 — 결정론", () => {
  it("같은 입력 → 같은 출력(두 번 계산 · 입력 복사본)", () => {
    const a = JSON.stringify(computeFortune(fortuneInputOf(YUNA, 2027)));
    const b = JSON.stringify(computeFortune(structuredClone(fortuneInputOf(structuredClone(YUNA), 2027))));
    expect(a).toBe(b);
    expect(JSON.stringify(F)).toBe(a);
  });
  it("세기 3단계: 1 = 약 · 2 = 보통 · 3 이상 = 강(점은 ●○○ · ●●○ · ●●●)", () => {
    expect([0, 1, 2, 3, 7].map(levelOf)).toEqual([0, 1, 2, 3, 3]);
    expect([1, 2, 3].map(n => dotsOf(levelOf(n)))).toEqual(["●○○", "●●○", "●●●"]);
  });
});

describe("운 계산 — 유나 2027 고정값", () => {
  it("세운 정미: 천간 식신 · 지지 본기 편재 · 미↔묘 반합 둘 · 미↔축 충 · 형", () => {
    expect(F.yearUnit.ganji).toBe("丁未");
    expect(F.yearUnit.signals.map(s => s.text)).toEqual([
      "천간 정(丁) · 식신", "지지 미(未) 본기 기(己) · 편재",
      "미(未) ↔ 연지 묘(卯) · 삼합 반쪽(해묘미)", "미(未) ↔ 월지 묘(卯) · 삼합 반쪽(해묘미)",
      "미(未) ↔ 일지 축(丑) · 충", "미(未) ↔ 일지 축(丑) · 형(축술미)",
    ]);
  });
  it("들어오는 운: 인연·계약운 보통 · 재능·표현운 약 · 기회 재물운 약 · 변화·이동운 약", () => {
    expect(F.lucks.map(l => [l.name, l.level])).toEqual([["인연·계약운", 2], ["재능·표현운", 1], ["기회 재물운", 1], ["변화·이동운", 1]]);
  });
  it("영역 여섯: 세기 · 좋은 달", () => {
    expect(F.areas.map(a => [a.name, a.level, a.bestMonth])).toEqual([
      ["일·학업", 1, "m5"], ["돈", 1, "m7"], ["사랑·인연", 3, "m9"], ["사람·관계", 2, "m1"], ["컨디션", 1, "m11"], ["변화", 1, "m8"],
    ]);
  });
  it("가장 좋은 달 8월(무신) · 쉬어 갈 달 9월(기유)", () => {
    expect([F.best, F.rest]).toEqual(["m7", "m8"]);
    expect(F.months[7].ganji).toBe("戊申");
    expect(F.months[8].ganji).toBe("己酉");
  });
  it("열세 달: 이름 · 절기 · 간지 · 좋은 / 쉬어 갈 신호 수", () => {
    expect(F.months.map(m => `${m.label} ${m.term} ${m.ganjiKo} ${m.good}/${m.rest}`)).toEqual([
      "1월 소한 신축 1/1", "2월 입춘 임인 1/1", "3월 경칩 계묘 0/0", "4월 청명 갑진 1/2", "5월 입하 을사 0/0", "6월 망종 병오 1/0", "7월 소서 정미 2/2",
      "8월 입추 무신 3/0", "9월 백로 기유 1/3", "10월 한로 경술 2/2", "11월 입동 신해 1/1", "12월 대설 임자 2/2", "2028년 1월 소한 계축 1/0",
    ]);
  });
  it("히트맵(달 × 영역 신호 수)", () => {
    expect(F.months.map(m => AREAS.map(a => m.areas[a.id]))).toEqual([
      [1, 1, 2, 0, 0, 0], [1, 0, 3, 4, 1, 0], [1, 0, 0, 1, 0, 1], [0, 1, 2, 2, 0, 0], [1, 0, 2, 3, 0, 1], [2, 0, 0, 0, 1, 0], [1, 1, 3, 2, 1, 1],
      [1, 1, 4, 2, 1, 0], [1, 1, 4, 2, 0, 2], [1, 1, 5, 3, 0, 1], [2, 0, 3, 2, 1, 0], [2, 0, 4, 4, 2, 1], [1, 1, 1, 0, 0, 1],
    ]);
  });
  it("신살은 엔진 표 그대로: 5월 사 역마(연지 묘) · 8월 신 홍염 · 천을귀인(일간 을) · 12월 자 도화 · 천을귀인", () => {
    const sh = (i: number) => F.months[i].signals.filter(s => s.kind === "shinsal").map(s => s.text);
    expect(sh(4)).toEqual(["사(巳) · 역마(연지 묘(卯) 기준)"]);
    expect(sh(7)).toEqual(["신(申) · 홍염(일간 을(乙) 기준)", "신(申) · 천을귀인(일간 을(乙) 기준)"]);
    expect(sh(11)).toEqual(["자(子) · 도화(연지 묘(卯) 기준)", "자(子) · 천을귀인(일간 을(乙) 기준)"]);
  });
});

describe("운 계산 — 입춘 경계", () => {
  const input = fortuneInputOf(YUNA, 2027);
  it("세운은 입춘(2027-02-04 10:46:18 KST)에 시작해 2028 입춘에 끝난다", () => {
    expect(input.annual.startKst).toBe("2027-02-04T10:46:18+09:00");
    expect(input.annual.term).toBe("입춘");
    expect(input.annual.endKst.slice(0, 10)).toBe("2028-02-04");
  });
  it("입춘 전 달(1월 소한 ~ 입춘)은 앞 해(2026 병오년)의 마지막 축월이고, 입춘 순간에 끝난다", () => {
    const m0 = input.months[0];
    expect(m0.pillar).toEqual({ stem: "辛", branch: "丑" });
    expect(m0.endKst).toBe(input.annual.startKst);
    expect(getAnnualPillar(2026)).toEqual({ stem: "丙", branch: "午" });
    expect(F.months[0].startKst < F.yearUnit.startKst).toBe(true);
  });
  it("2월(인월)은 입춘 순간에 시작하고, 달은 빈틈없이 이어진다(끝 = 다음 절입)", () => {
    expect(input.months[1].startKst).toBe(input.annual.startKst);
    for (let i = 0; i + 1 < input.months.length; i++) expect(input.months[i].endKst).toBe(input.months[i + 1].startKst);
    expect(input.months.at(-1)!.endKst).toBe(input.annual.endKst);
    expect(input.months.length).toBe(13);
  });
});

describe("운 계산 — 규칙", () => {
  it("합은 좋은 신호도 쉬어 갈 신호도 아니다 · 충은 운 이름(변화·이동운)을 받는다", () => {
    const hap = [F.yearUnit, ...F.months].flatMap(u => u.signals).filter(s => s.kind === "hap");
    expect(hap.length).toBeGreaterThan(0);
    expect(hap.every(s => !s.good && !s.rest)).toBe(true);
    expect(GOOD).not.toContain("bond");
    expect(GOOD).not.toContain("change");
    expect(RELATION_LUCK.chung).toBe("change");
    expect(REST_KINDS).toEqual(["chung", "hyeong"]);
    expect(REST_LUCKS).toEqual(["rival", "pressure"]);
  });
  it("인연 신호는 재성 · 관성 둘 다(성별 입력이 없다)", () => {
    const love = AREAS.find(a => a.id === "love")!.lucks;
    for (const l of ["steadyMoney", "chanceMoney", "rank", "pressure"] as const) expect(love).toContain(l);
    expect(Object.keys(fortuneInputOf(YUNA, 2027)).sort()).toEqual(["annual", "months", "natal", "year"]);
  });
  it("「만든 방법」 규칙표 = 코드 표(운 이름 15 · 영역 6, 02 §3.2 차례)", () => {
    const t = rulesTable();
    expect(t.signals.map(r => r[1])).toEqual(LUCKS.map(l => l.name));
    expect(t.signals.map(r => r[0])).toEqual(["식신", "상관", "정재", "편재", "정관", "편관", "정인", "편인", "비견", "겁재", "충", "합", "도화 · 홍염", "역마", "천을귀인"]);
    expect(t.areas.map(r => r[0])).toEqual(AREAS.map(a => a.name));
  });
});

const BOOK = ".cache/paid/reader/r13-annual-P1-2027.json";
describe.skipIf(!existsSync(BOOK))("운 계산 — 책의 달 표(timeline.ts 코드 표)와 대조(로컬 .cache)", () => {
  const book = existsSync(BOOK) ? (JSON.parse(readFileSync(BOOK, "utf8")) as AnnualBookLike) : null;
  it("결과지 원국 = 유나", () => expect(natalOf(book!.draft.sheet)).toEqual(YUNA));
  it("십성 · 간지 · 합 · 충 · 형 건수가 14줄(세운 + 13달) 모두 맞다", () => expect(factsCheck(book!.draft.facts, F)).toEqual([]));
});
