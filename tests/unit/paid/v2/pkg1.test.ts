// PKG-1 01 시험(작가 호출 0): 새 장 차례 · 타로 작가 칸 지움 · 브리프 작가 꼴(절기 · 점수 · 타로 0, 씨앗) · 검사기(규칙 5 타로 · 검사기 귀속 넷 · 달 칸 경로 · 보통 세기 자리 · 용어 첫 뜻풀이).
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SEEDS } from "../../../../src/lib/paid/v2/materials";
import { ANNUAL_CHAPTERS, LINE_CH, MADE_CH, YEAR_CARD_CH, annualCh } from "../../../../src/lib/paid/v2/sections";
import { tarotHits } from "../../../../src/lib/paid/v2/claimsCheck";
import { maskLuckNames } from "../../../../src/lib/paid/v2/annualCheck";
import { checkInterpAnnual, termDefOf } from "../../../../src/lib/paid/v2/interpRules";
import { checkMonthRepeat } from "../../../../src/lib/paid/v2/annualSlots";
import { layer4Hits } from "../../../../src/lib/paid/v2/materialsCheck";
import { briefMarkdown, briefOfFixture, MAT31_BOOKS } from "../../../../tools/paid/v2-brief";
import { writerBriefText } from "../../../../tools/paid/r2-writer";
import { mat31Book } from "../../../../tools/paid/v2-mat31-check";

const have = (id: keyof typeof MAT31_BOOKS) => Object.values(MAT31_BOOKS[id]).every(f => existsSync(f));

describe("1 새 장 차례(0~12)", () => {
  it("0 표지 … 4 올해의 카드(작가 칸 없음) … 11 나의 한 줄 · 12 만든 방법 — 답의 카드 · fate 칸 없음", () => {
    expect(ANNUAL_CHAPTERS.map(c => c.n)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(ANNUAL_CHAPTERS[YEAR_CARD_CH].name).toBe("올해의 카드");
    expect(ANNUAL_CHAPTERS[YEAR_CARD_CH].slots).toEqual([]);
    expect([YEAR_CARD_CH, LINE_CH, MADE_CH]).toEqual([4, 11, 12]);
    expect(ANNUAL_CHAPTERS[LINE_CH].name).toBe("나의 한 줄");
    expect(() => annualCh("답의 카드")).toThrow();
    expect(ANNUAL_CHAPTERS.some(c => c.slots.some(s => s.startsWith("fate")))).toBe(false);
  });
});

describe("5 재료 씨앗(seeds.json)", () => {
  const entries = Object.entries(SEEDS);
  it("476개 · 12~25자 명사구(문장 끝 · 부호 · 한자 없음) · 같은 씨앗 0", () => {
    expect(entries.length).toBe(476);
    for (const [id, s] of entries) {
      expect([...s].length, id).toBeGreaterThanOrEqual(12);
      expect([...s].length, id).toBeLessThanOrEqual(25);
      expect(s, id).not.toMatch(/[요다]$|[.。!?「」『』"']|니다|[一-鿿]/);
    }
    expect(new Set(entries.map(([, s]) => s)).size).toBe(entries.length);
  });
  it.skipIf(!have("R21C"))("브리프: 씨앗 있는 단위는 seed를 싣고 원문(text)은 그대로 — 작가 꼴은 씨앗만 · 검수 꼴은 원문", () => {
    const br = briefOfFixture("R21C"), seeded = br.slots.flatMap(s => s.units).filter(u => u.seed);
    expect(seeded.length).toBeGreaterThan(10);
    for (const u of seeded) expect(u.seed).toBe(SEEDS[u.id]);
    const writer = writerBriefText(br), review = briefMarkdown(br);
    for (const u of seeded) {
      expect(writer, u.id).toContain(u.seed!);
      expect(writer.includes(u.text), u.id).toBe(false);
      expect(review, u.id).toContain(u.text);
    }
  });
});

describe("2 · 3 · 4 브리프 작가 꼴 0: 절기 · 영역 점수 숫자 · 타로(카드 · T1) · fate 칸", () => {
  for (const id of ["R21C", "R21F"] as const) it.skipIf(!have(id))(id, () => {
    const br = briefOfFixture(id), w = writerBriefText(br);
    expect(w).not.toMatch(/절기|입춘|경칩|청명|입하|망종|소서|입추|백로|한로|입동|대설|소한/);
    // 성향 「친구 차이 N점 · 10점 이상」(측정 % 차이)은 영역 점수가 아니다 — 그것만 빼고 본다.
    expect(w.replace(/차이 \d+점|\d+점 (?:차이|이상)/g, "")).not.toMatch(/\d+점|점수/);
    expect(w).not.toMatch(/운명 카드|답의 카드|타로|정방향|역방향|`t1\./);
    expect(br.slots.filter(s => s.path === "fate")).toEqual([]);
    expect(br.slots.flatMap(s => s.units).filter(u => u.id.startsWith("t1"))).toEqual([]);
  });
});

describe("6 검사기", () => {
  it("규칙 5 타로: 로마 숫자 + 이름 · 「이름 카드」 · 영어 이름 · 방향 · 카드 자리 이름 — 맨 낱말 · 「달 카드」는 아니다", () => {
    expect(tarotHits("답의 카드는 XV 악마예요.").sort()).toEqual(["XV 악마", "답의 카드"].sort());
    expect(tarotHits("IV 황제는 버텨요.")).toEqual(["IV 황제"]);
    expect(tarotHits("THE MOON이 말해요.").length).toBeGreaterThan(0);
    expect(tarotHits("연인 카드가 나왔어요.")).toEqual(["연인 카드"]);
    expect(tarotHits("역방향이에요.")).toEqual(["역방향"]);
    for (const ok of ["달 카드마다 흐름을 적어요.", "별이 뜨는 밤처럼 조용해요.", "연인과 보내는 시간이 늘어요.", "힘을 모으는 달이에요."]) expect(tarotHits(ok), ok).toEqual([]);
  });
  it("4층 운 이름: 「인연·계약운」 · 「인연 · 계약운」은 가린 뒤 본다 — 운 이름 밖 「계약」은 그대로", () => {
    expect(maskLuckNames("12월은 인연·계약운이 이어지는 때예요.")).toBe("12월은 □운이 이어지는 때예요.");
    expect(maskLuckNames("인연 · 계약운이 와요.")).toBe("□운이 와요.");
    expect(layer4Hits(maskLuckNames("12월은 인연·계약운이 이어지는 때예요."))).toEqual([]);
    expect(layer4Hits(maskLuckNames("12월에 계약을 맺어요."))).not.toEqual([]);
  });
  it("달 칸 문제 경로는 칸까지(months.cards.mN.<칸>) — 수리 흐름이 칸을 찾는다", () => {
    const ps = checkMonthRepeat({ m0: { line: "일이 많은 달", body: "입춘에 드는 1월이에요. 일이 많아요.", tip: "" }, m1: { line: "돈이 도는 달", body: "경칩에 드는 2월이에요. 돈이 돌아요.", tip: "" } });
    expect(ps.map(p => p.field)).toEqual(["months.cards.m1.body"]);
  });
  it("보통 세기 말: 5장 영역 머리(areas.*.lead)에서만 허용 — 다른 칸은 경고 그대로", () => {
    const run = (path: string) => checkInterpAnnual({ texts: [{ path, text: "사랑·인연은 보통 세기예요." }], callName: "유나", isFixedSlot: () => false }).problems.filter(p => p.rule === "보통 세기 말").length;
    expect(run("areas.love.lead")).toBe(0);
    expect(run("areas.love.body")).toBe(1);
  });
  it("옮겨 적기: 1 · 2 · 3장 용어 첫 뜻풀이(용어가 주어)는 용어마다 한 번 뺀다 · 별 이름 · 4장 뒤는 그대로", () => {
    expect(termDefOf("충은 정반대 기운이 맞부딪히는 관계예요.")).toBe("충");
    expect(termDefOf("채움은 태어난 계절에 필요한 기운을 맞춰 보는 셈이에요.")).toBe("채움");
    expect(termDefOf("화록이란 술술 풀리는 표시예요.")).toBe("화록");
    expect(termDefOf("천동은 마음이 여린 별이에요.")).toBeNull();
    expect(termDefOf("올해는 충이 걸려요.")).toBeNull();
    const S = "충은 정반대 기운이 맞부딪히는 관계예요.";
    const r = checkInterpAnnual({ texts: [{ path: "flow.steps.touch.lead", text: S }, { path: "flow.steps.touch.body", text: S }, { path: "areas.work.body", text: S }], callName: "유나", isFixedSlot: () => false, principleLines: ["충은 정반대 기운이 맞부딪히는 관계입니다."] });
    expect(r.problems.filter(p => p.rule === "옮겨 적기").map(p => p.path)).toEqual(["flow.steps.touch.body", "areas.work.body"]);
  });
  // R-2.3 원고(v19)를 새 검사기로: 검사기 귀속 넷(C 3 · F 3 — R-2.3.md)은 0, 진짜 C 8(달 첫 문장)은 칸 경로로.
  it.skipIf(!have("R23C"))("R-2.3 C: plan.note 「좋은 달에 쌓은 것은 9월에 …」 · fill.body 채움 뜻 · plan.quarters 「인연·계약운」 — 0 · 달 문제 8은 months.cards.mN.body", () => {
    const ps = mat31Book("R23C").problems;
    expect(ps.filter(p => /^plan\.note|^flow\.steps\.fill|^plan\.quarters/.test(p.path))).toEqual([]);
    const month = ps.filter(p => p.path.startsWith("months."));
    expect(month.length).toBe(8);
    for (const p of month) expect(p.path).toMatch(/^months\.cards\.m\d+\.body$/);
  });
  it.skipIf(!have("R23F"))("R-2.3 F: glance.cross · areas.work.cross 「공부·도움운을 바탕으로 뚜렷하게」 · fill.lead 채움 뜻 — 0", () => {
    const ps = mat31Book("R23F").problems;
    expect(ps.filter(p => /cross|^flow\.steps\.fill/.test(p.path))).toEqual([]);
  });
});
