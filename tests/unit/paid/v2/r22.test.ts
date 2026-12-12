// R-2.2 시험(INTERP-01 §37 · 작가 호출 0): 칸 질문(달 카드 제목 · plan.note · 지시 낱말이 새던 질문 말) · 브리프 말(「측정을 앞에」 · 「원리 한 줄 1」) ·
//  검사기 맥락(규칙 3 주어 영역 · 규칙 9 「자미에서도」 · 달 제목 꼴 · 보통 세기 말) · v18 두 권(R21C · R21F) 다시 재기(.cache 있을 때만).
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { annualFieldsOf, annualWriterSystem } from "../../../../src/lib/paid/v2/annualWriter";
import { checkClaims } from "../../../../src/lib/paid/v2/claimsCheck";
import { computeFortune, fortuneInputOf, type NatalPillars } from "../../../../src/lib/paid/v2/fortune";
import { checkInterpAnnual, isMonthTitlePath, MONTH_TITLE_MAX, monthTitleProblem } from "../../../../src/lib/paid/v2/interpRules";
import { TAROT_DRAW_VERSION, type TarotDraw } from "../../../../src/lib/paid/v2/tarot";
import { briefMarkdown, briefOfFixture, MAT31_BOOKS } from "../../../../tools/paid/v2-brief";
import { mat31Book } from "../../../../tools/paid/v2-mat31-check";

const have = (id: keyof typeof MAT31_BOOKS) => Object.values(MAT31_BOOKS[id]).every(f => existsSync(f));

describe("R-2.2 칸 질문 · 지시 · 브리프 말", () => {
  it.skipIf(!have("R21C"))("달 한 줄 = 달 카드 제목(명사구) · plan.note = 좋은 달과 쉬어 갈 달이 나뉜 것 · 두 권 첫머리가 같던 질문 말은 문장 꼴이 아님", () => {
    const fields = annualFieldsOf(briefOfFixture("R21C")), role = (p: string) => fields.find(f => f.path === p)?.role ?? "";
    const lines = fields.filter(f => isMonthTitlePath(f.path));
    expect(lines.length).toBe(13);
    for (const f of lines) expect(f.role).toBe("달 — 달 카드 제목(짧은 명사구, 「…달」로 끝남, 마침표 없음)");
    expect(role("plan.note")).toBe("11장 끝 — 좋은 달과 쉬어 갈 달이 나뉜 것에 기대는 한 줄");
    // v18 C · F 둘 다 질문 말을 그대로 첫머리로 썼다(R-2.2 [3] 목록) — 옮겨 쓸 수 있는 문장 꼴을 질문에서 뺀다.
    expect(role("glance.comfort")).not.toContain("올해 가장 센 쉬어 갈 신호");
    expect(role("months.lead")).not.toContain("열두 달 가운데 가장 진한 달은");
    // 6장 머리 months.body는 칸이 없다(months.lead만).
    expect(fields.some(f => f.path === "months.body")).toBe(false);
    expect(fields.some(f => f.path === "months.lead")).toBe(true);
  });
  it.skipIf(!have("R21C"))("브리프: 엇갈림 줄은 고객 말(「측정을 앞에」 없음) · 단계 제목은 「쉬운 뜻」(「원리 한 줄 1」 없음)", () => {
    const md = briefMarkdown(briefOfFixture("R21C"));
    expect(md).not.toContain("측정을 앞에");
    expect(md).not.toContain("원리 한 줄");
    expect(md).toContain("엇갈림 입력 MBTI ENFP는 「큰 방향부터 잡음」 쪽 · 직접 답한 테스트는 「세부부터 맞춤」 쪽");
    expect(md).toContain("### flow.steps.natal — 일간 을목(乙) · 봄 · 오행 목 많음 — 쉬운 뜻 · 당신에게는 · 모습");
  });
  it("지시: 「사고가 아니라」 줄 없음 · 센 신살 줄에 충 · 형 · 쉬어 갈 달(비유 문구 없음) · 「그 뜻을」", () => {
    const s = annualWriterSystem();
    expect(s).not.toMatch(/사고가 아니라|판이 바뀌거나 비워지는|읽는 법|측정을 앞에/);
    expect(s).toContain("센 신살(백호 · 양인 · 괴강 등) · 충 · 형 · 쉬어 갈 달:");
    expect(s).toContain("그 뜻을 초등학생도 알 말로");
  });
});

describe("R-2.2 검사기 — 달 카드 제목 꼴", () => {
  const run = (path: string, text: string) => checkInterpAnnual({ texts: [{ path, text }], callName: "유나", isFixedSlot: () => false }).problems.filter(p => p.path === path).map(p => p.rule);
  it("명사구는 통과 · 문장 끝(해요 · 니다 · 마침표)과 25자 넘음은 경고", () => {
    expect(MONTH_TITLE_MAX).toBe(25);
    expect(monthTitleProblem("끊긴 연락이 다시 오가는 달")).toBeNull();
    expect(monthTitleProblem("**모임에서 부탁이 몰리는** 달")).toBeNull();
    expect(monthTitleProblem("모임에서 부탁이 나에게 몰리는 달이에요.")).toMatch(/문장으로 끝남\(해요체\)/);
    expect(monthTitleProblem("판이 바뀌는 달입니다.")).toMatch(/문장으로 끝남\(니다체\)/);
    expect(monthTitleProblem("판이 바뀌는 달.")).toMatch(/문장으로 끝남\(마침표\)/);
    expect(monthTitleProblem("끊긴 연락이 일 제안으로 돌아오고 스스로를 시험하는 쉬어 갈 달")).toBe("달 카드 제목 26자(빈칸 빼고 25자까지)");
  });
  it("달 제목 칸은 「니다 · 해요 밖」 대신 「달 제목 꼴」로만 본다(본문 칸은 그대로)", () => {
    expect(run("months.cards.m3.line", "끊긴 연락이 다시 오가는 달")).toEqual([]);
    expect(run("months.cards.m3.line", "끊긴 연락이 다시 오가는 달이에요.")).toEqual(["달 제목 꼴"]);
    expect(run("months.cards.m3.body", "끊긴 연락이 다시 오가는 달")).toContain("니다 · 해요 밖");
  });
});

describe("R-2.2 검사기 — 규칙 3 주어 영역(6장 머리에서 났던 거짓 걸림 · 다른 칸 같은 꼴)", () => {
  // 유나 2027: 사람·관계 좋은 달 2월 · 4월 · 12월, 해 가장 좋은 달 8월.
  const YUNA: NatalPillars = { year: { stem: "己", branch: "卯" }, month: { stem: "丁", branch: "卯" }, day: { stem: "乙", branch: "丑" }, hour: { stem: "庚", branch: "辰" } };
  const F = computeFortune(fortuneInputOf(YUNA, 2027));
  const DEVIL: TarotDraw = { version: TAROT_DRAW_VERSION, n: 15, reversed: false, drawnAt: "2026-12-08T13:58:00.000Z", by: "crypto.randomInt" };
  const r3 = (path: string, text: string) => checkClaims([{ path, text }], { fortune: F, tarot: DEVIL }).filter(p => p.rule === "3 달 목록").map(p => p.why);
  it("「(영역)은 … 좋은 달로 꼽은 N월」은 문장 주어 영역의 좋은 달과 맞댄다(해 가장 좋은 달이 아님)", () => {
    for (const path of ["plan.lead.text", "use.year.text", "glance.monthBody.text"]) {
      expect(r3(path, "사람·관계는 한 해 내내 은은하지만, 좋은 달로 꼽은 2월 · 4월 · 12월에 조금 살아나는 정도예요."), path).toEqual([]);
      expect(r3(path, "사람·관계는 한 해 내내 은은하지만, 좋은 달로 꼽은 5월 · 6월에 조금 살아나는 정도예요.").length, path).toBeGreaterThan(0);
    }
  });
});

describe("R-2.2 v18 두 권 다시 재기(고친 검사 · 지운 칸 빼고)", () => {
  it.skipIf(!have("R21F"))("F: 검사기 귀속 5(months.body 3 · fill.lead · 「자미에서도」) 사라지고 진짜 1만 · 보통 세기 말 5 · 문장 꼴 달 줄 13", () => {
    const r = mat31Book("R21F");
    expect(r.problems.map(p => `${p.group} ${p.path}`)).toEqual(["성향 use.self"]);
    expect(r.texts.some(t => t.path.startsWith("months.body") || /\.why\./.test(t.path))).toBe(false);
    const by = (rule: string) => r.interp.problems.filter(p => p.rule === rule);
    expect(by("보통 세기 말").map(p => p.sentence)).toEqual([
      "사랑·인연은 보통 세기예요.", "컨디션은 보통 세기이고, 공부·도움운이 받쳐 줘요.", "변화는 보통 세기예요.",
      "이어지는 2월 · 3월은 사람 쪽이 잦아들고 돈 쪽이 보통으로 나와, 쓰임새를 정리하기 좋아요.",
      "올해 들어오는 운이 모두 보통 세기라 한꺼번에 몰아치는 해가 아니어서, 달마다 하나만 해 둬도 판은 충분히 움직여요.",
    ]);
    expect(by("달 제목 꼴").length).toBe(13);
    expect(by("달 제목 꼴").every(p => p.why.includes("문장으로 끝남"))).toBe(true);
  });
  it.skipIf(!have("R21C"))("C: 달 줄은 명사구라 문장 꼴 경고 0(v18 「니다 · 해요 밖」 13 → 0) · 길이 경고는 m8 하나(26자)", () => {
    const r = mat31Book("R21C"), titles = r.interp.problems.filter(p => p.rule === "달 제목 꼴");
    expect(titles.map(p => [p.path, p.why])).toEqual([["months.cards.m8.line", "달 카드 제목 26자(빈칸 빼고 25자까지)"]]);
    expect(r.interp.problems.filter(p => p.rule === "니다 · 해요 밖" && isMonthTitlePath(p.path))).toEqual([]);
    expect(r.interp.problems.filter(p => p.rule === "보통 세기 말")).toEqual([]);
  });
});
