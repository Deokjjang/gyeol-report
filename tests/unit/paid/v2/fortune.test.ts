// 운 계산 층(src/lib/paid/v2/fortune.ts — R-1.3 → MAT-2a → MAT-2a.1, PAID-REDESIGN-02 §3.2 · §9 · MATERIALS-02 · MATERIALS-03 §3~§5): 같은 입력 → 같은 출력 · 규칙마다 시험 · 유나 2027 새 값 고정 · 입춘 경계 · 엔진 값 그대로.
// 영역 기준선 띠(맞춘 표본 · 검증 표본)는 areaCalibrate.test.ts.
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  SAENG, natalWealth, AREAS, AREA_CUTS, AREA_NOTE, GOOD, LEVEL_KO, LUCKS, MAX_PICKS, PERIOD_SHINSAL, POINTS, QUIET_NOTE, REST_KINDS, REST_LUCKS, RELATION_LUCK, SEAT_AREAS, SHINSAL_AREAS, SHINSAL_LUCK, STAGE_CONDITION, STAGE_REST, TEN_GOD_AREAS,
  areaCutsText, areaLevelOf, computeFortune, dotsOf, engineOf, fortuneInputOf, levelOf, picks, rulesTable, signalsOf, type AreaId, type FortuneUnit, type NatalPillars,
} from "../../../../src/lib/paid/v2/fortune";
import { factsCheck, natalOf, type AnnualBookLike } from "../../../../src/lib/paid/v2/annualView";
import { READING_GUIDES } from "../../../../src/lib/paid/v2/guide";
import { analyzeIncoming } from "../../../../src/lib/saju/detections/analyze";
import { getAnnualPillar } from "../../../../src/lib/saju/detections/timeline";
import type { SajuCalcResult } from "../../../../src/lib/saju/types";

/** 유나(P1 = 7c 「A」): 己卯 · 丁卯 · 乙丑 · 庚辰. */
const YUNA: NatalPillars = { year: { stem: "己", branch: "卯" }, month: { stem: "丁", branch: "卯" }, day: { stem: "乙", branch: "丑" }, hour: { stem: "庚", branch: "辰" } };
const F = computeFortune(fortuneInputOf(YUNA, 2027));
const ALL: readonly FortuneUnit[] = [F.yearUnit, ...F.months];

describe("운 계산 — 결정론", () => {
  it("같은 입력 → 같은 출력(두 번 계산 · 입력 복사본)", () => {
    const a = JSON.stringify(computeFortune(fortuneInputOf(YUNA, 2027)));
    const b = JSON.stringify(computeFortune(structuredClone(fortuneInputOf(structuredClone(YUNA), 2027))));
    expect(a).toBe(b);
    expect(JSON.stringify(F)).toBe(a);
  });
});

describe("규칙 1 · 무게: 천간 · 지지 본기 십성 2점, 합 · 충 · 형 · 신살 · 12운성 1점", () => {
  it("표", () => expect(POINTS).toEqual({ stem: 2, branch: 2, hap: 1, chung: 1, hyeong: 1, shinsal: 1, stage: 1, saeng: 1 }));
  it("모든 신호의 점수가 표와 같고, 운 점수 = 그 운 신호 점수의 합", () => {
    for (const u of ALL) {
      for (const s of u.signals) expect(s.pts).toBe(POINTS[s.kind]);
      for (const l of u.lucks) expect(l.n).toBe(u.signals.filter(s => s.luck === l.id).reduce((a, s) => a + s.pts, 0));
    }
  });
  it("세운 정미: 식신 · 편재는 2점씩 → 보통, 관계 · 화개는 1점씩 → 은은", () => {
    expect(F.lucks.map(l => [l.name, l.n])).toEqual([["재능·표현운", 2], ["기회 재물운", 2], ["인연·계약운", 1], ["변화·이동운", 1], ["직감·전환운", 1]]);
  });
});

describe("규칙 2 · 운 세기 표기(그대로): 1점 = 은은 · 2~3점 = 보통 · 4점 이상 = 뚜렷(「약」 없음)", () => {
  it("문턱", () => expect([0, 1, 2, 3, 4, 7].map(levelOf)).toEqual([0, 1, 2, 2, 3, 3]));
  it("이름 · 점(0 = 조용 ○○○ — 영역만 쓴다)", () => {
    expect(([0, 1, 2, 3] as const).map(l => LEVEL_KO[l])).toEqual(["조용", "은은", "보통", "뚜렷"]);
    expect(Object.values(LEVEL_KO).some(x => /약|강|없음/.test(x))).toBe(false);
    expect(([0, 1, 2, 3] as const).map(dotsOf)).toEqual(["○○○", "●○○", "●●○", "●●●"]);
    expect(rulesTable().levels).not.toMatch(/약/);
  });
  it("운(15개 · TOP 3)은 운 세기 표만 쓴다 — 영역 기준선을 쓰지 않는다", () => {
    for (const u of ALL) for (const l of u.lucks) expect(l.level).toBe(levelOf(l.n));
  });
  it("화면 고정 글(이 책 읽는 법 · 만든 방법)도 세기를 「신호의 수」가 아닌 무게(점수)로 설명한다", () => {
    // INT-1: 만든 방법 글은 annualFixed.ts로 옮겼다(화면 AnnualV2가 그대로 찍는다).
    for (const f of ["src/lib/paid/v2/guide.ts", "src/lib/paid/v2/annualFixed.ts"]) {
      const t = readFileSync(f, "utf8");
      expect(t, f).not.toMatch(/신호의 수/);
      expect(t, f).toMatch(/신호의 무게/);
    }
  });
});

describe("규칙 10 · 영역 기준선(MATERIALS-03 §3): 영역마다 은은 · 보통 · 뚜렷 시작 점수 — 규칙표 한 곳", () => {
  it("표(v2-area-calibrate.ts로 맞춘 값 · 은은은 모두 1점 — 덕짱 12-09 답)", () => {
    expect(AREA_CUTS).toEqual({ work: [1, 5, 6], money: [1, 2, 3], love: [1, 2, 3], people: [1, 3, 4], condition: [1, 2, 4], change: [1, 2, 4] });
    for (const a of AREAS) { const [x, y, z] = AREA_CUTS[a.id]; expect(x).toBe(1); expect(x < y && y < z).toBe(true); }
  });
  it("경계: 첫 기준선 아래 조용 · 그다음 은은 · 보통 · 뚜렷", () => {
    const at = (id: AreaId) => [0, 1, 2, 3, 4, 5, 6, 7].map(n => areaLevelOf(id, n));
    expect(at("work")).toEqual([0, 1, 1, 1, 1, 2, 3, 3]);
    expect(at("money")).toEqual([0, 1, 2, 3, 3, 3, 3, 3]);
    expect(at("love")).toEqual([0, 1, 2, 3, 3, 3, 3, 3]);
    expect(at("people")).toEqual([0, 1, 1, 2, 3, 3, 3, 3]);
  });
  it("해(세운) 영역 세기도 같은 기준선 — 점수는 그대로", () => {
    for (const a of F.areas) { expect(a.n).toBe(F.yearUnit.areas[a.id]); expect(a.level).toBe(areaLevelOf(a.id, a.n)); }
  });
  it("기준표 글은 AREA_CUTS에서 만든다", () => {
    expect(areaCutsText("work")).toBe("조용 0점 · 은은 1~4점 · 보통 5점 · 뚜렷 6점 이상");
    expect(areaCutsText("love")).toBe("조용 0점 · 은은 1점 · 보통 2점 · 뚜렷 3점 이상");
    expect(rulesTable().areas.map(r => r[2])).toEqual(AREAS.map(a => areaCutsText(a.id)));
  });
});

describe("규칙 11 · 점수가 첫 기준선 아래면 「조용」(○○○) — 「없음」은 화면 · 규칙표 · 글 어디에도 없다(MATERIALS-03 §4)", () => {
  it("유나 1월(소한 신축) 사랑·인연 0점 → 조용", () => expect(areaLevelOf("love", F.months[0].areas.love)).toBe(0));
  it("규칙표 · 읽는 법 · 만든 방법에 「조용」의 뜻이 있고, 세기 「없음」이 없다", () => {
    expect(JSON.stringify(rulesTable())).not.toMatch(/없음/);
    expect(rulesTable().areaLevels).toMatch(/조용/);
    expect(QUIET_NOTE).toBe("조용(○○○)은 그 영역으로 크게 들고 나는 신호가 적은 때예요. 나쁘다는 뜻이 아니에요.");
    expect(AREA_NOTE).toBe("영역마다 신호가 모이는 길의 수가 달라, 같은 영역 안에서 견줘 세기를 정해요.");
    // LAY-1: 읽는 법은 1장 위 접기(니다체 — INT-1 결정 2)라 QUIET_NOTE(해요체)를 그대로 쓰지 않고 같은 뜻을 니다체로 적는다(fortune.ts는 보호 경로라 글은 그대로).
    //  영역 세기 기준(AREA_NOTE)은 읽는 법에서 빼고 13장 규칙표(rulesTable().areaLevels)에 둔다.
    const guide = READING_GUIDES.annual.lines.map(l => l.text).join(" "), screen = readFileSync("src/components/paid/v2/AnnualV2.tsx", "utf8");
    expect(guide).toMatch(/조용\(○○○\)은 들고 나는 신호가 적은 때이며 나쁘다는 뜻이 아닙니다/);
    expect(rulesTable().areaLevels).toMatch(/같은 영역 안에서 견줘/); expect(rulesTable().areaLevels).toMatch(/나쁘다는 뜻이 아니다/);
    expect(screen).toMatch(/v\.rules\.areas/); expect(screen).toMatch(/v\.rules\.areaLevels/); expect(screen).toMatch(/조용/);
    expect(screen).not.toMatch(/세기 없음|「없음」/);
  });
});

describe("규칙 3 · 겹침: 원국의 같은 글자에 같은 관계가 여러 자리로 닿으면 운 세기는 한 번, 영역은 자리마다, 근거 줄은 「두 자리」", () => {
  it("세운 미 ↔ 연지 · 월지 묘 반합 둘 → 신호 하나(1점) · 사람·관계 +1 · 일·학업 +1", () => {
    const hap = F.yearUnit.signals.filter(s => s.kind === "hap");
    expect(hap).toHaveLength(1);
    expect(hap[0]).toMatchObject({ text: "미(未) ↔ 연지 · 월지 묘(卯) 두 자리 · 삼합 반쪽(해묘미)", pts: 1, at: ["year", "month"], areas: { people: 1, work: 1 }, luck: "bond" });
    expect(F.lucks.find(l => l.id === "bond")!.n).toBe(1);
    expect(F.yearUnit.engine.relations.filter(r => r.kind === "SAMHAP")).toHaveLength(2); // 엔진 값은 두 건 그대로
  });
  it("글자가 섞인 방합(인 ↔ 묘 두 자리 · 진)은 글자마다 자리를 적고 영역은 세 자리 모두에 더한다", () => {
    const s = F.months[1].signals.find(x => x.text.includes("방합"))!;
    expect(s.text).toBe("인(寅) ↔ 연지 · 월지 묘(卯) 두 자리 · 시지 진(辰) · 방합(인묘진)");
    expect(s.areas).toEqual({ people: 1, work: 1, change: 1 });
  });
  it("형(자묘) 두 자리도 한 번만", () => {
    expect(F.months[11].signals.filter(x => x.kind === "hyeong").map(x => [x.text, x.pts])).toEqual([["자(子) ↔ 연지 · 월지 묘(卯) 두 자리 · 형(자묘)", 1]]);
  });
});

describe("규칙 4 · 자리 → 영역", () => {
  it("표: 연주 사람·관계 · 월주 일·학업 · 일지 사랑·인연 + 변화 · 시주 변화 · 일간 천간합 사랑·인연", () => {
    expect(SEAT_AREAS.branch).toEqual({ year: ["people"], month: ["work"], day: ["love", "change"], hour: ["change"] });
    expect(SEAT_AREAS.stem.day).toEqual(["love"]);
  });
  it("일지 충 · 형 → 사랑·인연 + 변화(세운 미 ↔ 축)", () => {
    for (const k of ["chung", "hyeong"] as const) expect(F.yearUnit.signals.find(s => s.kind === k)!.areas).toEqual({ love: 1, change: 1 });
  });
  it("일간 천간합 → 사랑·인연(10월 경 ↔ 일간 을)", () => {
    const s = F.months[9].signals.find(x => x.text.includes("일간 을(乙) · 천간합"))!;
    expect(s.areas).toEqual({ love: 1 });
  });
  it("시주에 닿는 관계 → 변화만(12월 자 ↔ 시지 진 반합)", () => {
    expect(F.months[11].signals.find(x => x.text.includes("시지 진(辰) · 삼합 반쪽"))!.areas).toEqual({ change: 1 });
  });
});

describe("규칙 5 · 사랑·인연은 일지 합 · 충 · 형, 도화 · 홍염, 일간 천간합만", () => {
  it("십성은 사랑·인연에 세지 않는다(재성 = 돈, 관성 = 일)", () => {
    for (const as of Object.values(TEN_GOD_AREAS)) expect(as).not.toContain("love");
    expect(TEN_GOD_AREAS.正財).toEqual(["money"]);
    expect(TEN_GOD_AREAS.正官).toEqual(["work"]);
  });
  it("신살 중 사랑·인연에 닿는 것은 도화 · 홍염뿐", () => {
    expect(PERIOD_SHINSAL.filter(c => SHINSAL_AREAS[c]!.includes("love"))).toEqual(["DOHWASAL", "HONGYEOMSAL"]);
  });
  it("유나 14단위 전부: 사랑·인연 점수를 낸 신호는 위 셋뿐", () => {
    for (const u of ALL) for (const s of u.signals.filter(x => (x.areas.love ?? 0) > 0)) {
      const ok = ((s.kind === "hap" || s.kind === "chung" || s.kind === "hyeong") && s.at.includes("day")) || (s.kind === "shinsal" && /도화|홍염/.test(s.text));
      expect(ok, s.text).toBe(true);
    }
  });
});

describe("규칙 6 · 12운성(세운 · 월운 지지, 일간 기준)", () => {
  it("표: 장생 · 관대 · 건록 · 제왕 = 컨디션 +1, 병 · 사 · 묘 · 절 = 쉬어 갈 +1", () => {
    expect(STAGE_CONDITION).toEqual(["長生", "冠帶", "建祿", "帝旺"]);
    expect(STAGE_REST).toEqual(["病", "死", "墓", "絶"]);
  });
  it("6월 병오 = 장생(컨디션 +1) · 9월 기유 = 절(쉬어 갈 +1) · 1월 신축 = 쇠(세지 않음)", () => {
    const st = (i: number) => F.months[i].signals.filter(s => s.kind === "stage");
    expect(st(5).map(s => [s.text, s.areas, s.rest])).toEqual([["지지 오(午) · 12운성 장생(일간 을(乙) 기준)", { condition: 1 }, false]]);
    expect(st(8).map(s => [s.areas, s.rest])).toEqual([[{}, true]]);
    expect(st(0)).toEqual([]);
    expect(F.months[0].engine.twelveStage).toBe("衰");
  });
  it("12운성은 운 이름 · 좋은 신호가 아니다", () => {
    for (const u of ALL) for (const s of u.signals.filter(x => x.kind === "stage")) expect([s.luck, s.good]).toEqual([null, false]);
  });
});

describe("규칙 7 · 기간 신살 6종(도화 · 역마 · 화개 · 천을귀인 · 문창 · 홍염)", () => {
  it("운 이름 · 영역(덕짱 답)", () => {
    expect(SHINSAL_LUCK).toEqual({ DOHWASAL: "charm", HONGYEOMSAL: "charm", YEOKMASAL: "move", CHEON_EUL_GWIIN: "helper", HWAGAE: "intuition", MUN_CHANG_GWIIN: "study" });
    expect(SHINSAL_AREAS).toEqual({ DOHWASAL: ["love", "people"], HONGYEOMSAL: ["love", "people"], YEOKMASAL: ["change", "work"], HWAGAE: ["work", "condition"], CHEON_EUL_GWIIN: ["people", "work"], MUN_CHANG_GWIIN: ["work", "people"] });
  });
  it("엔진 표 그대로: 세운 화개 · 5월 역마 · 6월 문창 · 8월 홍염 · 천을귀인 · 12월 도화 · 천을귀인", () => {
    const sh = (u: FortuneUnit) => u.engine.shinsal.map(s => s.ko);
    expect(sh(F.yearUnit)).toEqual(["화개"]);
    expect([4, 5, 7, 11].map(i => sh(F.months[i]))).toEqual([["역마"], ["문창"], ["홍염", "천을귀인"], ["도화", "천을귀인"]]);
    expect(F.months[11].signals.filter(s => s.kind === "shinsal").map(s => s.text)).toEqual(["자(子) · 도화(연지 묘(卯) 기준)", "자(子) · 천을귀인(일간 을(乙) 기준)"]);
  });
});

describe("규칙 8 · 변화 영역은 「움직임이 큰 달」, 나머지는 「좋은 달」", () => {
  it("표 · 계산 결과", () => {
    expect(AREAS.map(a => [a.id, a.best])).toEqual([["work", "좋은 달"], ["money", "좋은 달"], ["love", "좋은 달"], ["people", "좋은 달"], ["condition", "좋은 달"], ["change", "움직임이 큰 달"]]);
    expect(F.areas.find(a => a.id === "change")!.bestLabel).toBe("움직임이 큰 달");
  });
});

describe("규칙 9 · 좋은 달 · 쉬어 갈 달 — 「좋은 − 쉬어 갈」 차이 · 비기면 모두(최대 3) · 이른 달이 이기지 않는다(MATERIALS-03 §5)", () => {
  const mk = (key: string, good: number, rest: number) => ({ key, good, rest }) as unknown as FortuneUnit;
  const diff = (u: FortuneUnit) => u.good - u.rest;
  it("가장 큰 값이 0 이하면 빈 목록", () => expect(picks([mk("m0", 1, 1), mk("m1", 0, 2)], diff, u => u.good)).toEqual([]));
  it("비기면 모두(달 차례로)", () => expect(picks([mk("m0", 1, 0), mk("m1", 3, 1), mk("m2", 2, 0), mk("m3", 0, 0)], diff, u => u.good)).toEqual(["m1", "m2"]));
  it("넷 이상 비기면 more(좋은 점수)가 큰 셋", () => expect(picks([mk("m0", 2, 1), mk("m1", 4, 3), mk("m2", 3, 2), mk("m3", 5, 4)], diff, u => u.good)).toEqual(["m1", "m2", "m3"]));
  it("셋째 자리에서 more까지 비기면 그 무리는 뺀다(이른 달이 이기지 않음)", () => expect(picks([mk("m0", 3, 2), mk("m1", 5, 4), mk("m2", 3, 2), mk("m3", 3, 2)], diff, u => u.good)).toEqual(["m1"]));
  it("그래서 하나도 안 남으면 비긴 달을 모두 보인다(덕짱 12-09 답)", () => expect(picks([mk("m0", 3, 2), mk("m1", 3, 2), mk("m2", 3, 2), mk("m3", 3, 2)], diff, u => u.good)).toEqual(["m0", "m1", "m2", "m3"]));
  it("최대 3 · 계산 결과는 규칙 그대로(유나 2027)", () => {
    expect(MAX_PICKS).toBe(3);
    const top = (val: (u: FortuneUnit) => number) => Math.max(...F.months.map(val));
    expect(F.best.every(k => diff(F.months.find(m => m.key === k)!) === top(diff))).toBe(true);
    expect(F.rest.every(k => { const m = F.months.find(x => x.key === k)!; return m.rest - m.good === top(u => u.rest - u.good); })).toBe(true);
    for (const a of F.areas) expect(a.bestMonths.every(k => F.months.find(m => m.key === k)!.areas[a.id] === top(u => u.areas[a.id]))).toBe(true);
  });

  it("합은 좋은 신호도 쉬어 갈 신호도 아니다 · 충은 운 이름(변화·이동운)을 받는다", () => {
    const hap = ALL.flatMap(u => u.signals).filter(s => s.kind === "hap");
    expect(hap.length).toBeGreaterThan(0);
    expect(hap.every(s => !s.good && !s.rest)).toBe(true);
    expect(GOOD).not.toContain("bond");
    expect(RELATION_LUCK.chung).toBe("change");
    expect(REST_KINDS).toEqual(["chung", "hyeong"]);
    expect(REST_LUCKS).toEqual(["rival", "pressure"]);
  });
  it("달의 좋은 · 쉬어 갈 수 = 그 신호들의 점수 합", () => {
    for (const u of ALL) {
      expect(u.good).toBe(u.signals.filter(s => s.good).reduce((a, s) => a + s.pts, 0));
      expect(u.rest).toBe(u.signals.filter(s => s.rest).reduce((a, s) => a + s.pts, 0));
    }
  });
});

describe("운 계산 — 유나 2027 새 값 고정(MAT-2a 전 → 후는 보고서 표)", () => {
  it("세운 정미 신호 6", () => {
    expect(F.yearUnit.ganji).toBe("丁未");
    expect(F.yearUnit.signals.map(s => s.text)).toEqual([
      "천간 정(丁) · 식신", "지지 미(未) 본기 기(己) · 편재",
      "미(未) ↔ 연지 · 월지 묘(卯) 두 자리 · 삼합 반쪽(해묘미)", "미(未) ↔ 일지 축(丑) · 충", "미(未) ↔ 일지 축(丑) · 형(축술미)",
      "미(未) · 화개(연지 묘(卯) 기준)",
      "천간 정(丁) 식신 + 원국 재성(연간 기(己) 편재 · 일지 축(丑) 본기 편재 · 시지 진(辰) 본기 정재) · 식상생재",
    ]);
  });
  it("들어오는 운 TOP 3: 재능·표현운 보통 · 기회 재물운 보통 · 인연·계약운 은은", () => {
    expect(F.lucks.slice(0, 3).map(l => [l.name, LEVEL_KO[l.level]])).toEqual([["재능·표현운", "보통"], ["기회 재물운", "보통"], ["인연·계약운", "은은"]]);
  });
  it("영역 여섯: 점수 · 세기(영역 기준선) · 좋은 달 목록(변화는 움직임이 큰 달) — MAT-2a.1", () => {
    expect(F.areas.map(a => [a.name, a.n, LEVEL_KO[a.level], a.bestMonths])).toEqual([
      ["일·학업", 4, "은은", ["m11"]], ["돈", 3, "뚜렷", ["m6"]], ["사랑·인연", 2, "보통", ["m6", "m9", "m11"]], ["사람·관계", 1, "은은", ["m1", "m3", "m11"]], ["컨디션", 3, "보통", ["m1", "m5", "m6"]], ["변화", 2, "보통", ["m11"]],
    ]);
  });
  it("가장 좋은 달 8월(무신) · 쉬어 갈 달 9월(기유) — 비김 없음", () => {
    expect([F.best, F.rest]).toEqual([["m7"], ["m8"]]);
    expect(F.months[7].ganji).toBe("戊申");
    expect(F.months[8].ganji).toBe("己酉");
  });
  it("열세 달: 이름 · 절기 · 간지 · 좋은 / 쉬어 갈 점수", () => {
    expect(F.months.map(m => `${m.label} ${m.term} ${m.ganjiKo} ${m.good}/${m.rest}`)).toEqual([
      "1월 소한 신축 2/2", "2월 입춘 임인 2/2", "3월 경칩 계묘 0/0", "4월 청명 갑진 2/3", "5월 입하 을사 0/0", "6월 망종 병오 3/0", "7월 소서 정미 4/2",
      "8월 입추 무신 5/0", "9월 백로 기유 2/4", "10월 한로 경술 4/3", "11월 입동 신해 2/3", "12월 대설 임자 3/2", "2028년 1월 소한 계축 2/0",
    ]);
  });
  it("히트맵(달 × 영역 점수)", () => {
    expect(F.months.map(m => AREAS.map(a => m.areas[a.id]))).toEqual([
      [2, 2, 0, 0, 0, 0], [4, 0, 0, 3, 3, 1], [2, 0, 0, 2, 1, 2], [0, 2, 0, 3, 1, 1], [3, 1, 1, 2, 0, 3], [5, 2, 0, 1, 3, 0], [4, 3, 2, 1, 3, 2],
      [3, 2, 1, 2, 0, 1], [3, 2, 1, 1, 0, 2], [3, 2, 2, 1, 0, 2], [5, 0, 0, 1, 2, 0], [7, 0, 2, 3, 2, 4], [2, 2, 0, 0, 0, 2],
    ]);
  });
  it("히트맵 칸 세기(영역 기준선 — 0 조용 · 1 은은 · 2 보통 · 3 뚜렷) — MAT-2a.1", () => {
    expect(F.months.map(m => AREAS.map(a => areaLevelOf(a.id, m.areas[a.id])))).toEqual([
      [1, 2, 0, 0, 0, 0], [1, 0, 0, 2, 2, 1], [1, 0, 0, 1, 1, 2], [0, 2, 0, 2, 1, 1], [1, 1, 1, 1, 0, 2], [2, 2, 0, 1, 2, 0], [1, 3, 2, 1, 2, 2],
      [1, 2, 1, 1, 0, 1], [1, 2, 1, 1, 0, 2], [1, 2, 2, 1, 0, 2], [2, 0, 0, 1, 2, 0], [3, 0, 2, 2, 2, 3], [1, 2, 0, 0, 0, 2],
    ]);
  });
});

describe("엔진 값 보강(MAT-2a 2) — 엔진 계산 그대로", () => {
  const saju = { pillars: YUNA, input: { birthTimeUnknown: false } } as unknown as SajuCalcResult;
  it("관계 · 12운성은 엔진 analyzeIncoming과 같다(14단위 전부)", () => {
    const input = fortuneInputOf(YUNA, 2027);
    const units = [{ pos: "annual" as const, p: input.annual.pillar, u: F.yearUnit }, ...input.months.map((m, i) => ({ pos: "monthly" as const, p: m.pillar, u: F.months[i] }))];
    for (const { pos, p, u } of units) {
      const inc = analyzeIncoming(saju, pos, p);
      expect(u.engine.twelveStage).toBe(inc.twelveStage);
      expect(u.engine.relations.map(r => `${r.kind}:${r.key}:${r.at.join("+")}`)).toEqual(inc.relations.map(r => `${r.kind}:${r.key}:${r.members.filter(m => m.position !== pos).map(m => m.position).join("+")}`));
    }
  });
  it("관계가 닿는 원국 자리는 파 · 해 · 원진까지 싣는다(6월 병오)", () => {
    expect(F.months[5].engine.relations.map(r => `${r.name}@${r.at.join("+")}`)).toEqual(["파@year", "파@month", "해@day", "원진@day"]);
  });
  it("engineOf는 signalsOf와 따로 불러도 같은 값", () => {
    expect(engineOf(YUNA, "annual", getAnnualPillar(2027))).toEqual(F.yearUnit.engine);
    expect(signalsOf(YUNA, "annual", getAnnualPillar(2027)).map(s => s.text)).toEqual(F.yearUnit.signals.map(s => s.text));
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

describe("규칙 12 · 식상생재(학파 표 ⑫ · MAT-3 SELECT-01 §1): 기간 식신 · 상관 + 원국 재성 → 돈 +1(신호마다)", () => {
  const gen = (n: NatalPillars, pos: "annual" | "monthly", stem: string, branch: string) => signalsOf(n, pos, { stem, branch } as NatalPillars["year"]);
  /** 일간 乙: 戊 · 己 · 辰 · 丑 · 未 · 戌 = 재성, 丙 · 丁 · 巳 · 午 = 식상. */
  const NO_WEALTH: NatalPillars = { year: { stem: "甲", branch: "寅" }, month: { stem: "丙", branch: "午" }, day: { stem: "乙", branch: "卯" }, hour: { stem: "壬", branch: "子" } };
  const HOUR_ONLY: NatalPillars = { ...NO_WEALTH, hour: { stem: "己", branch: "子" } };
  it("표: 식신 · 상관 → 돈, 재성 = 정재 · 편재, 1점", () => expect(SAENG).toEqual({ gods: ["食神", "傷官"], wealth: ["正財", "偏財"], area: "money", pts: 1 }));
  it("원국 재성 있음(유나 — 연간 기 · 일지 축 · 시지 진): 천간 식신 · 지지 본기 식신이면 신호마다 돈 +1, 운 이름 · 좋은 · 쉬어 갈 셈 밖", () => {
    expect(natalWealth(YUNA)).toEqual(["연간 기(己) 편재", "일지 축(丑) 본기 편재", "시지 진(辰) 본기 정재"]);
    const ss = gen(YUNA, "monthly", "丙", "午").filter(s => s.kind === "saeng");
    expect(ss.map(s => [s.text.split(" + ")[0], s.areas, s.luck, s.good, s.rest, s.pts])).toEqual([
      ["천간 병(丙) 상관", { money: 1 }, null, false, false, 1], ["지지 오(午) 본기 정(丁) 식신", { money: 1 }, null, false, false, 1],
    ]);
    expect(gen(YUNA, "monthly", "甲", "申").filter(s => s.kind === "saeng")).toEqual([]);
  });
  it("원국 재성 없음 → 식상이 와도 돈 신호 없음", () => {
    expect(natalWealth(NO_WEALTH)).toEqual([]);
    expect(gen(NO_WEALTH, "annual", "丁", "巳").filter(s => s.kind === "saeng")).toEqual([]);
  });
  it("시주를 모르면 있는 기둥만 본다(재성이 시간에만 있으면 시주 모름 = 없음)", () => {
    expect(natalWealth(HOUR_ONLY)).toEqual(["시간 기(己) 편재"]);
    expect(gen(HOUR_ONLY, "annual", "丁", "巳").filter(s => s.kind === "saeng").length).toBe(2);
    expect(natalWealth({ ...HOUR_ONLY, hour: null })).toEqual([]);
    expect(gen({ ...HOUR_ONLY, hour: null }, "annual", "丁", "巳").filter(s => s.kind === "saeng")).toEqual([]);
  });
  it("운 세기 · 좋은 달 셈은 그대로 — 식상생재는 운 이름 없음 · 돈만", () => {
    for (const u of ALL) {
      const without = u.signals.filter(s => s.kind !== "saeng");
      expect(u.good).toBe(without.filter(s => s.good).reduce((a, s) => a + s.pts, 0));
      expect(u.rest).toBe(without.filter(s => s.rest).reduce((a, s) => a + s.pts, 0));
      expect(u.lucks.reduce((a, l) => a + l.n, 0)).toBe(without.filter(s => s.luck).reduce((a, s) => a + s.pts, 0));
      for (const s of u.signals.filter(x => x.kind === "saeng")) expect(Object.keys(s.areas)).toEqual(["money"]);
    }
  });
  it("「만든 방법」 돈 줄은 규칙표에서 자동으로", () => expect(rulesTable().areas.find(r => r[0] === "돈")![1]).toBe("십성 정재 · 편재(2점) · 식상생재 — 십성 식신 · 상관 + 원국에 정재 · 편재(1점)"));
});

describe("운 계산 — 규칙표 한 곳", () => {
  it("「만든 방법」 규칙표 = 코드 표(운 이름 15 · 영역 6)", () => {
    const t = rulesTable();
    expect(t.signals.map(r => r[1])).toEqual(LUCKS.map(l => l.name));
    expect(t.signals.map(r => r[0])).toEqual(["식신", "상관", "정재", "편재", "정관", "편관", "정인 · 문창", "편인 · 화개", "비견", "겁재", "충", "합", "도화 · 홍염", "역마", "천을귀인"]);
    expect(t.areas.map(r => r[0])).toEqual(AREAS.map(a => a.name));
    expect(t.areas.find(r => r[0] === "사랑·인연")![1]).toBe("일지에 닿는 합 · 충 · 형(자리마다 1점) · 일간 천간합(1점) · 도화 · 홍염(1점)");
    expect(t.areas.find(r => r[0] === "사랑·인연")![2]).toBe("조용 0점 · 은은 1점 · 보통 2점 · 뚜렷 3점 이상");
  });
  it("인연 신호는 성별 입력이 없다", () => expect(Object.keys(fortuneInputOf(YUNA, 2027)).sort()).toEqual(["annual", "months", "natal", "year"]));
});

const BOOK = ".cache/paid/reader/r13-annual-P1-2027.json";
describe.skipIf(!existsSync(BOOK))("운 계산 — 책의 달 표(timeline.ts 코드 표)와 엔진 값 대조(로컬 .cache)", () => {
  const book = existsSync(BOOK) ? (JSON.parse(readFileSync(BOOK, "utf8")) as AnnualBookLike) : null;
  it("결과지 원국 = 유나", () => expect(natalOf(book!.draft.sheet)).toEqual(YUNA));
  it("십성 · 간지 · 합 · 충 · 형 건수가 14줄(세운 + 13달) 모두 맞다", () => expect(factsCheck(book!.draft.facts, F)).toEqual([]));
});
