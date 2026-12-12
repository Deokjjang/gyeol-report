// 사실 대조(src/lib/paid/v2/claimsCheck.ts — MAT-3 3, SELECT-01 §5): MAT-2a · MAT-2a.1 칸 글 어긋남 목록(~/Desktop/gyeol-review/paid-01/MAT-2a · MAT-2a.1 slot-mismatch.md)의 문장은 잡고, 맞는 문장은 잡지 않는다.
// 값: 유나 2027 丁未(MAT-3 식상생재 뒤 — 돈 3점 뚜렷 · 좋은 달 7월), 운명 카드 XV 악마 정방향(MAT-2a 배정).
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkClaims, type ClaimRule } from "../../../../src/lib/paid/v2/claimsCheck";
import { computeFortune, fortuneInputOf, type NatalPillars } from "../../../../src/lib/paid/v2/fortune";
import { annualTexts, type AnnualSlots } from "../../../../src/lib/paid/v2/annualSlots";
import { TAROT_DRAW_VERSION, type TarotDraw } from "../../../../src/lib/paid/v2/tarot";

const YUNA: NatalPillars = { year: { stem: "己", branch: "卯" }, month: { stem: "丁", branch: "卯" }, day: { stem: "乙", branch: "丑" }, hour: { stem: "庚", branch: "辰" } };
const F = computeFortune(fortuneInputOf(YUNA, 2027));
const DEVIL: TarotDraw = { version: TAROT_DRAW_VERSION, n: 15, reversed: false, drawnAt: "2026-12-08T13:58:00.000Z", by: "crypto.randomInt" };
const run = (path: string, text: string, tarot = DEVIL) => checkClaims([{ path, text }], { fortune: F, tarot });
const rules = (path: string, text: string, tarot = DEVIL) => [...new Set(run(path, text, tarot).map(p => p.rule))].sort();

/** [목록 번호, 칸, 글(R-1.3 시안 그대로), 잡아야 하는 규칙]. */
const CAUGHT: readonly (readonly [string, string, string, readonly ClaimRule[]])[] = [
  ["#1", "flow.paras.1.text", "짝이 두 번 걸려서 **인연·계약운(합)**이 올해 들어오는 운 가운데 가장 세요(●●○).", ["1 순위", "2 세기"]],
  ["#2", "areas.work.body", "세기는 약(●○○)이지만 도전·말솜씨운과 재능·표현운이 나란히 오는 6월(망종부터)에 가장 밝아져요.", ["3 달 목록", "낱말"]],
  ["#3", "areas.love.lead", "여섯 영역 가운데 사랑·인연이 가장 세요(●●●).", ["1 순위", "2 세기"]],
  ["#4 근거", "areas.love.body", "미(未)가 태어난 해 · 달의 묘(卯)와 짝을 이루는 합이 두 번, 인연 신호로도 보는 기회 재물운(편재)이 한 번 걸려 세 신호가 모였어요.", ["4 운 있음"]],
  ["#4 달", "areas.love.body", "소개 · 모임 · 함께하자는 제안처럼 관계가 한 걸음 가까워지는 일이 생기기 쉽고, 가장 진한 달은 10월(한로부터)이에요.", ["3 달 목록"]],
  ["#5 달", "areas.people.body", "사람 칸은 2월(입춘부터)과 12월(대설부터)에 가장 밝아요.", ["3 달 목록"]],
  ["#6 달", "areas.condition.body", "공부·도움운과 귀인운이 모이는 12월(대설부터)이 컨디션 칸이 가장 밝은 달이에요.", ["3 달 목록"]],
  ["#7", "areas.change.lead", "묵은 자리를 비우고 옮기는 힘은 9월(백로부터)에 가장 커요.", ["3 달 목록"]],
  ["#8", "months.lead.text", "사랑·인연 칸은 8월부터 12월까지 내리 진해서, 사람 일은 하반기에 힘을 두면 좋아요.", ["3 달 목록"]],
  ["#9", "months.cards.m1.body", "지지 인(寅)이 태어난 판의 묘(卯) · 진(辰)과 방합을 이뤄 인연·계약운이 강하게(●●●) 들어와요.", ["2 세기", "낱말"]],
  ["#10", "months.cards.m9.body", "지지 술(戌)이 태어난 해 · 달의 묘(卯)와 육합을 두 번 이뤄 인연·계약운이 강하게(●●●) 와요.", ["2 세기", "낱말"]],
  ["#11", "months.cards.m8.body", "새 일을 벌이기보다 자리를 옮기거나 정리하는 데 쓰면, 변화·이동운이 가장 센 이 달이 오히려 가벼운 달이 돼요.", ["1 순위"]],
  ["#12", "months.cards.m11.body", "공부·도움운(정인)과 귀인운(천을귀인)이 컨디션 칸을 가장 밝게 하니, 연말 일정 사이사이 쉬는 날을 먼저 잡아 두면 좋아요.", ["3 달 목록"]],
  ["#13", "traits.items.mood.body", "올해 가장 센 운은 사람 · 약속이 묶이는 인연·계약운이에요.", ["1 순위"]],
  ["#14 첫 줄", "fate.lead", "올해의 카드는 황제, 질서와 든든한 기반의 카드예요.", ["5 운명 카드"]],
  ["#14 해설", "fate.body", "황제는 흩어진 것을 정리해 틀을 세우는 힘을 뜻해요.", ["5 운명 카드"]],
  // R-2.1: 보통 → 「고르게」를 세기 말 표에서 뺐다(보통은 세기를 말하지 않음) — 「고르게 켜지고」는 세기 말이 아니라 규칙 2가 잡지 않는다.
  ["#17", "areas.money.body", "돈 칸은 여러 달에 고르게 켜지고, 부딪힘 신호 없이 안정 재물운(정재)까지 오는 8월(입추부터)이 그중 가장 편안해요.", ["3 달 목록"]],
  ["#18", "months.cards.m5.line", "만든 걸 밀고 나가기 좋은, 일·학업이 가장 밝은 달이에요.", ["3 달 목록"]],
  ["#21", "months.lead.text", "사랑·인연 칸이 한 해 내내 가장 자주 밝아요.", ["1 순위"]],
  ["#22", "glance.lucks.bond.text", "사람 · 약속 · 계약이 묶이는 운이 올해 가장 세요.", ["1 순위"]],
  ["#23 3월", "months.cards.m2.line", "조용히 혼자 파고들기 좋은 달이에요.", ["낱말"]],
  ["#23 2028년 1월", "months.cards.m12.line", "한 해를 조용히 돌아보며 다음 해를 그려 보기 좋은 달이에요.", ["낱말"]],
];
/** 잡지 않는 것: MAT-2a 「어긋나지 않는 것」 · #16 대조 기록 · 비김 포함으로 맞는 말(#19 · #20) · 어긋난 글의 맞는 꼴. */
const PASS: readonly (readonly [string, string, string])[] = [
  ["monthLead", "glance.monthLead.text", "8월에 힘을 모으고, 9월에는 한 박자 쉬어 가요."],
  ["monthBody 8월", "glance.monthBody.text", "8월은 안정 재물운 · 자리·명예운 · 귀인운이 한꺼번에 들어오고 부딪히는 신호가 없는 달이에요."],
  ["monthBody 9월", "glance.monthBody.text", "9월은 부딪힘과 압박 신호가 한 해 중 가장 많아, 새 일보다 정리에 쓰면 가벼워져요."],
  ["m4", "months.cards.m4.body", "지지 사(巳)가 역마에 해당해 이동 · 여행 · 바깥 활동의 이동운이 들어오고, 태어난 날의 축(丑)과도 반쯤 짝(사유축)을 이뤄요."],
  ["m7 line", "months.cards.m7.line", "한 해 중 좋은 신호가 가장 많이 모이는 달이에요."],
  ["m7 body", "months.cards.m7.body", "안정 재물운(정재) · 자리·명예운(정관) · 귀인운(천을귀인)이 한 달에 모이고, 부딪히는 신호는 하나도 없어요."],
  ["m8 충", "months.cards.m8.body", "지지 유(酉)가 태어난 해 · 달의 묘(卯)와 두 번 충을 이뤄, 한 해 중 충이 가장 많이 걸리는 달이에요."],
  ["fate 둘째 문장(카드 악마)", "fate.body", "자리·명예운(정관)이 들어오는 8월과 10월에 맞춰 내 일의 규칙 하나를 세워 두면, 움직임이 많은 해에도 중심이 남아요."],
  ["traits gain", "traits.items.gain.body", "올해 땅 글자의 기회 재물운(편재)은 정해진 돈보다 움직이면서 생기는 돈이에요."],
  ["#16 flow.paras.0", "flow.paras.0.text", "정미년에는 두 가지 운이 함께 들어와요. 하나는 **재능·표현운(식신)** — 머릿속 생각을 밖으로 꺼내 만들고 보여 줄수록 반응이 오는 운이에요. 다른 하나는 **기회 재물운(편재)** — 월급처럼 정해진 돈보다, 움직이면서 생기는 돈이에요."],
  ["#16 worry", "worry.answer", "옮길지 말지는 운이 정해 주지 않지만, 알아본다면 좋은 신호가 모이는 8월(입추부터)에, 결정은 충이 겹치는 9월을 지나 하루 더 묵혀서 하면 덜 흔들려요."],
  ["#19 비김 포함", "months.cards.m1.line", "사람이 모이고 약속이 묶이는, 사람·관계가 가장 밝은 달이에요."],
  ["#20 비김 포함", "months.cards.m9.line", "사랑·인연이 한 해 중 가장 진한 달이에요."],
  ["#1 맞는 꼴", "flow.paras.1.text", "인연·계약운(합)은 올해 은은(●○○)하게 들어와요."],
  ["#3 맞는 꼴", "areas.money.lead", "여섯 영역 가운데 돈이 가장 세요(●●●)."],
  ["#5 맞는 꼴", "areas.people.body", "사람 칸은 2월(입춘부터) · 4월(청명부터) · 12월(대설부터)에 가장 밝아요."],
  ["#7 맞는 꼴", "areas.change.lead", "묵은 자리를 비우고 옮기는 힘은 12월(대설부터)에 가장 커요."],
  ["#13 맞는 꼴", "traits.items.mood.body", "올해 가장 센 운은 재능·표현운과 기회 재물운이에요."],
  ["#14 맞는 꼴", "fate.lead", "올해의 카드는 XV 악마, 정방향이에요."],
  ["#17 맞는 꼴", "areas.money.body", "식신이 원국의 재성을 살리는 7월(소서부터)이 돈 칸이 가장 밝은 달이에요."],
  ["#21 맞는 꼴", "months.lead.text", "일·학업 칸이 한 해 내내 가장 자주 밝아요."],
  ["세기 조용 칸", "areas.love.body", "사랑·인연은 11월(입동부터)에 조용(○○○)해요."],
  ["조용한 영역", "flow.paras.0.text", "조용한 영역은 세운 십성으로 읽어요."],
];

describe("사실 대조 — MAT-2a · MAT-2a.1 어긋남 목록을 잡는다", () => {
  it.each(CAUGHT.map(c => [c[0], c[1], c[2], c[3]] as const))("%s %s", (_, path, text, want) => expect(rules(path, text)).toEqual([...want].sort()));
});
describe("사실 대조 — 맞는 문장은 잡지 않는다", () => {
  it.each(PASS.map(p => [p[0], p[1], p[2]] as const))("%s %s", (_, path, text) => expect(run(path, text)).toEqual([]));
});

describe("규칙마다", () => {
  it("1 순위: 달 카드에서는 그 달 안 순위(비김 포함)", () => {
    const m8 = F.months[8].lucks, top = Math.max(...m8.map(l => l.n));
    const topName = m8.find(l => l.n === top)!.name;
    expect(run("months.cards.m8.body", `${topName}이 가장 센 달이에요.`)).toEqual([]);
  });
  it("2 세기: 점 · 낱말 둘 다, 앞의 이름에 붙는다 · 이름이 없으면 칸의 영역", () => {
    const work = F.areas.find(a => a.id === "work")!;
    expect(work.level).toBe(1);
    expect(run("areas.work.body", "세기는 은은(●○○)해요.")).toEqual([]);
    expect(rules("areas.work.body", "세기는 보통(●●○)이에요.")).toEqual(["2 세기"]);
    expect(rules("glance.lead.text", "재능·표현운은 뚜렷해요.")).toEqual(["2 세기"]);
    expect(run("glance.lead.text", "재능·표현운은 보통(●●○)이에요.")).toEqual([]);
  });
  it("3 달 목록: 가장 좋은 달 · 쉬어 갈 달 · 영역 좋은 달, 2028년 1월은 다음 해 달", () => {
    expect(F.best.map(k => F.months.find(m => m.key === k)!.label)).toEqual(["8월"]);
    expect(rules("glance.monthLead.text", "가장 좋은 달은 9월이에요.")).toEqual(["3 달 목록"]);
    expect(run("glance.monthLead.text", "가장 좋은 달은 8월이에요.")).toEqual([]);
    expect(rules("glance.monthLead.text", "쉬어 갈 달은 8월이에요.")).toEqual(["3 달 목록"]);
    expect(rules("areas.money.body", "돈 칸의 좋은 달은 2028년 1월이에요.")).toEqual(["3 달 목록"]);
  });
  it("4 운 있음: 달을 말하면 그 달 운, 영역 칸은 그 영역에 닿은 운(식상생재 포함), 나머지는 올해 운", () => {
    expect(rules("glance.lead.text", "올해는 귀인운이 들어와요.")).toEqual(["4 운 있음"]);
    expect(run("glance.lead.text", "8월에는 귀인운이 들어와요.")).toEqual([]);
    expect(run("areas.money.body", "재능·표현운(식신)이 원국 재성을 살려 돈으로 이어져요.")).toEqual([]);
    expect(rules("areas.love.body", "재능·표현운이 사랑을 밝혀요.")).toEqual(["4 운 있음"]);
    expect(rules("months.cards.m0.body", "귀인운이 와요.")).toEqual(F.months[0].lucks.some(l => l.id === "helper") ? [] : ["4 운 있음"]);
  });
  it("5 운명 카드: 다른 카드 이름(한국어 · 영어 · 로마 숫자) · 방향 · 첫 줄의 카드 이름", () => {
    const MOON: TarotDraw = { ...DEVIL, n: 18, reversed: true };
    expect(run("fate.lead", "올해의 카드는 XVIII 달, 역방향이에요.", MOON)).toEqual([]);
    expect(rules("fate.lead", "올해의 카드는 XVIII 달, 정방향이에요.", MOON)).toEqual(["5 운명 카드"]);
    expect(rules("fate.body", "THE SUN처럼 밝은 해예요.", MOON)).toEqual(["5 운명 카드"]);
    expect(rules("fate.lead", "올해의 카드예요.", MOON)).toEqual(["5 운명 카드"]);
    expect(run("fate.body", "달이 차오르듯 이달의 감각이 살아나요.", MOON)).toEqual([]);
  });
  it("낱말: 조용히 · 조용한(영역 · 칸 말고) · 옛 세기 낱말", () => {
    expect(rules("flow.tip.text", "조용한 카페에 가 보세요.")).toEqual(["낱말"]);
    expect(run("flow.tip.text", "조용한 칸은 세운 십성으로 읽어요.")).toEqual([]);
    expect(rules("areas.work.body", "세기는 강(●●●)해요.")).toEqual(["2 세기", "낱말"]);
  });
});

const R13 = ".cache/paid/v2/r13-annual-P1-2027-slots.json";
describe.skipIf(!existsSync(R13))("R-1.3 시안 칸(.cache)에 돌림", () => {
  it("어긋남 목록 칸이 모두 걸리고, 대조 기록 칸(flow.paras.0 · worry · plan)은 걸리지 않는다(R-2.2: 6장 머리 months.body는 칸 계약에서 지워 글로 읽지 않는다)", () => {
    const s = JSON.parse(readFileSync(R13, "utf8")) as AnnualSlots, ps = checkClaims(annualTexts(s), { fortune: F, tarot: DEVIL });
    const paths = new Set(ps.map(p => p.path));
    expect(paths.has("months.body.text")).toBe(false);
    for (const p of ["flow.paras.1.text", "areas.work.body", "areas.love.lead", "areas.love.body", "areas.people.body", "areas.condition.body", "areas.change.lead", "months.cards.m1.body", "months.cards.m9.body", "months.cards.m8.body", "months.cards.m11.body", "traits.items.mood.body", "fate.lead", "fate.body", "areas.money.body", "months.cards.m5.line", "months.lead.text", "glance.lucks.bond.text", "months.cards.m2.line", "months.cards.m12.line"]) expect(paths, p).toContain(p);
    for (const p of ["flow.paras.0.text", "worry.answer", "plan.lead.text", "glance.monthLead.text", "glance.monthBody.text", "months.cards.m7.line", "months.cards.m1.line", "months.cards.m9.line"]) expect(paths, p).not.toContain(p);
  });
});
