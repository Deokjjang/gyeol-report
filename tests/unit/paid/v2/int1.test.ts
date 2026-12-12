// INT-1 시험(INTERP-01 판 2 §1 · §2 · §3 — LAY-1: 판 2.1 차례 v2로 고침): 구간 표 · 처방 문장(잡힘 · 오탐 없음) · 니다/해요 분류 · 밑줄 렌더 · 강조 검사 · 코드 글 니다 · 고르기 구간 · 보조 · 길이 · 비율 측정기.
//  · 시안 두 권(로컬 .cache) 묶음은 자료가 없으면 건너뛴다. 기준선 수는 tools/paid/int1-baseline.ts가 보고서로 낸다(관문 아님 — 여기서는 기존 관문이 그대로 0인지만 본다).
import { existsSync, readFileSync } from "node:fs";
import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { emphasisParts, stripEmphasis } from "../../../../src/lib/paid/v2/emphasis";
import { ANNUAL_CHAPTERS, ANNUAL_NAV, ANNUAL_UNSHOWN, SECTION_TABLE, annualChapterOf, annualOrderOf, annualReadingOrder, isAnnualUnshown } from "../../../../src/lib/paid/v2/sections";
import {
  PRESCRIPTION, prescriptionHits, prescriptionMatch, toneOf, checkInterpAnnual, annualFixedTexts, chapterShare, hedgeCount, underTurn,
  LENGTH_RANGE, HEDGE_CAP, SHARE_KIND, TEXT_SHARE_TARGET, isTipPath, sentencesOf, type InterpInput,
} from "../../../../src/lib/paid/v2/interpRules";
import { CODE_LINES, USE_LINES, annualMade } from "../../../../src/lib/paid/v2/annualFixed";
import { annualTexts, type AnnualSlots } from "../../../../src/lib/paid/v2/annualSlots";
import { computeFortune, fortuneInputOf, type NatalPillars } from "../../../../src/lib/paid/v2/fortune";
import { buildAnnualView } from "../../../../src/lib/paid/v2/annualView";
import { AnnualV2, rich } from "../../../../src/components/paid/v2/AnnualV2";
import { toShare } from "../../../../tools/paid/int1-ratio";
import { MAT31_BOOKS, readMyeongri, readZiwei } from "../../../../tools/paid/v2-brief";
import { annualZiweiOf, ziweiViewOf } from "../../../../src/lib/paid/v2/ziwei";
import { mat31Book } from "../../../../tools/paid/v2-mat31-check";

const have = (p: "P1" | "P2") => Object.values(MAT31_BOOKS[p]).every(f => existsSync(f));
const base = (texts: InterpInput["texts"], more: Partial<InterpInput> = {}): ReturnType<typeof checkInterpAnnual> =>
  checkInterpAnnual({ texts, callName: "유나", isFixedSlot: p => /^(cover\.(title|name|cue)|back\.(end|title))$/.test(p), ...more });
const YUNA: NatalPillars = { year: { stem: "己", branch: "卯" }, month: { stem: "丁", branch: "卯" }, day: { stem: "乙", branch: "丑" }, hour: { stem: "庚", branch: "辰" } };

describe("구간 표(sections.ts)", () => {
  it("신년 차례 = 판 2.2(INT-2): 그리는 장 풀이 = 한눈에 · 닿는 법 · 올해 네 별 · 영역별 · 상반기 · 하반기 · 나와 올해의 결 / 마무리 = 쓰는 법 · 계획 · 답의 카드 · 나의 한 줄 / 고정 = 표지 · 만든 방법 · 4 · 7(타로)은 자리만", () => {
    expect(ANNUAL_CHAPTERS).toBe(SECTION_TABLE.annual.v2);
    const of = (s: string) => ANNUAL_CHAPTERS.filter(c => c.section === s && c.drawn).map(c => c.name);
    expect(of("풀이")).toEqual(["한눈에", "올해 기운이 내 판에 닿는 법", "올해 네 별", "영역별 운", "열두 달 상반기", "열두 달 하반기", "나와 올해의 결"]);
    expect(of("마무리")).toEqual(["올해를 쓰는 법", "올해 계획", "답의 카드", "나의 한 줄"]); // R-2.1: 12 답의 카드(타로만) · 13 나의 한 줄(마지막 장)
    expect(of("고정")).toEqual(["표지", "만든 방법"]);
    expect(ANNUAL_CHAPTERS.map(c => c.n)).toEqual([...Array(15).keys()]);
    expect(ANNUAL_CHAPTERS.filter(c => !c.drawn).map(c => [c.n, c.slots.length])).toEqual([[4, 0], [7, 0]]);
    expect(Object.fromEntries(ANNUAL_NAV.map(c => [c.n, c.q]))).toEqual({
      1: "올해 무슨 운이 와?", 2: "왜 그런 운이야?", 3: "올해 네 별은 무엇을 해?", 5: "일 · 돈 · 사랑 · 사람 · 컨디션 · 변화는?", 6: "언제 무엇이 와?", 8: "남은 반년은?",
      9: "올해와 내 성향은 어떻게 맞물려?", 10: "그래서 어떻게 써?", 11: "뭐부터 해?", 12: "카드는 뭐라고 해?", 13: "나의 한 줄은?", 14: "어떻게 믿어?",
    });
  });
  it("판 2 차례(INTERP-01 §8 · R-2.1)도 같은 표에: 0 · 14 고정, 1~9 풀이, 10~13 마무리", () => {
    const v2 = SECTION_TABLE.annual.v2;
    expect(v2.map(c => c.n)).toEqual([...Array(15).keys()]);
    expect(v2.filter(c => c.section === "마무리").map(c => c.n)).toEqual([10, 11, 12, 13]);
    expect(v2.filter(c => c.section === "고정").map(c => c.n)).toEqual([0, 14]);
    expect(v2.filter(c => c.section === "풀이").length).toBe(9);
  });
  it("글 칸 · 브리프 칸 경로 → 장(화면이 그리는 자리와 같다 — 마디가 가장 긴 꼴이 이긴다)", () => {
    const at: Record<string, number> = {
      "cover.line": 0, "glance.lucks.siksin.text": 1, "glance.comfort.text": 1, "glance.monthBody.text": 1,
      "flow.steps.natal.lead": 2, "flow.steps.touch.body": 2, "flow.steps.fill.why.text": 2, "flow.steps.year": 2, "flow.bridge.text": 2, "ziwei.lead.text": 3, "ziwei.lead": 3, "ziwei.stars.rok.lead": 3, "ziwei.stars.gi.body": 3, "ziwei.stars.gwa": 3,
      "areas.work.lead": 5, "areas.work.body": 5, "areas.work": 5,
      "months.lead.text": 6, "months.body.text": 6, "months.cards.m0": 6, "months.cards.m5.line": 6, "months.cards.m6.body": 8, "months.cards.m12": 8,
      "traits.items.plan.lead": 9, "traits.items.emo.body": 9, "ziwei.stars.gi.mine": 3,
      // INT-5: 10장 해 볼 것(areas.*.tip · flow.tip · traits.tip)은 쓰는 법 칸(use.*)으로 — 옛 tip 경로는 칸이 없다(areas.work.tip은 이제 5장 영역 칸 밑 경로).
      "use.areas.work.text": 10, "use.year.text": 10, "use.self.text": 10, "areas.work.tip": 5,
      "plan.lead.text": 11, "plan.quarters.0.text": 11, "months.cards.m3.tip": 11, "months.cards.m12.tip": 11, "plan.note.text": 11,
      "fate.lead": 12, "fate.body": 12, "fate": 12, "line": 13, "line.tip": 13, "line.how": 13, "line.star": 13, "line.cheer": 13, "back.end": 14,
    };
    expect(Object.fromEntries(Object.keys(at).map(p => [p, annualChapterOf(p)?.n]))).toEqual(at);
    expect(annualChapterOf("fate.body")?.section).toBe("마무리");
    expect(annualChapterOf("nope.x")).toBeNull();
    // 칸은 있지만 그리지 않는 칸(R-2에서 정리): 장 없음.
    expect(ANNUAL_UNSHOWN).toEqual(["glance.lead", "glance.monthLead"]);
    for (const p of ["glance.lead.text", "glance.monthLead.text"]) { expect(isAnnualUnshown(p)).toBe(true); expect(annualChapterOf(p)).toBeNull(); }
  });
  it("화면 차례(annualReadingOrder): 장 → 표 자리 → 무리 id 차례 · order 밖 id는 shown false", () => {
    const t = (path: string) => ({ path, text: path });
    const order = { "glance.lucks": ["b", "a"], areas: ["work", "money"], "traits.items": ["plan"], "months.cards": ["m0", "m1"] };
    const got = annualReadingOrder([t("areas.money.body"), t("glance.monthBody.text"), t("glance.lucks.a.text"), t("glance.lucks.z.text"), t("glance.lucks.b.text"), t("areas.work.lead"), t("glance.lead.text")], order);
    expect(got.map(x => [x.path, x.ch.n, x.shown])).toEqual([
      ["glance.lucks.b.text", 1, true], ["glance.lucks.a.text", 1, true], ["glance.lucks.z.text", 1, false], ["glance.monthBody.text", 1, true], ["areas.work.lead", 5, true], ["areas.money.body", 5, true],
    ]);
  });
  it.skipIf(!have("P1"))("시안 칸 글 경로는 모두 장이 있고(그리지 않는 칸 둘 빼고), 화면 장마다 data-section이 표와 같다 · 목차 = 그리는 장", () => {
    const slots = JSON.parse(readFileSync(MAT31_BOOKS.P1.slots, "utf8")) as AnnualSlots;
    expect(annualTexts(slots).filter(t => !annualChapterOf(t.path)).map(t => t.path)).toEqual(["glance.lead.text", "glance.monthLead.text"]);
    const x = mat31Book("P1"), html = renderToStaticMarkup(createElement(AnnualV2, { v: buildAnnualView(JSON.parse(readFileSync(MAT31_BOOKS.P1.book, "utf8")), x.slots, JSON.parse(readFileSync(MAT31_BOOKS.P1.tarot, "utf8")), x.input.line, readZiwei(MAT31_BOOKS.P1.ziwei), readMyeongri(MAT31_BOOKS.P1.myeongri)) }));
    const got = [...html.matchAll(/data-ch="(\d+)" data-section="([^"]+)"/g)].map(m => [Number(m[1]), m[2]]);
    expect(got).toEqual(ANNUAL_CHAPTERS.filter(c => c.drawn).map(c => [c.n, c.section]));
    expect([...html.matchAll(/data-nav="(\d+)">([^<]+)</g)].map(m => [Number(m[1]), m[2]])).toEqual(ANNUAL_NAV.map(c => [c.n, c.name]));
    // kicker = 그리는 장만 1부터(01 … 10), data-ch는 표의 n.
    const kickers = html.split('<section id="ch').slice(1).map(part => [Number(/^(\d+)/.exec(part)![1]), /class="[^"]*kicker[^"]*">(\d+)</.exec(part)?.[1] ?? null]);
    expect(kickers).toEqual([[0, null], ...ANNUAL_NAV.map((c, i) => [c.n, String(i + 1).padStart(2, "0")])]);
  });
});

describe("처방 문장 패턴(표 — 잡힘 · 오탐 없음)", () => {
  for (const p of PRESCRIPTION) {
    it(`${p.id} ${p.name}`, () => {
      for (const s of p.hit) expect(prescriptionMatch(p, s), `잡혀야: ${s}`).not.toBeNull();
      for (const s of p.miss) expect(prescriptionHits(s), `오탐: ${s}`).toEqual([]);
      for (const s of p.knownFp ?? []) expect(prescriptionMatch(p, s), `알려진 오탐(잡힌다고 못 박음): ${s}`).not.toBeNull();
    });
  }
  it("과제에 적힌 꼴 일곱(~하세요 · ~해 보세요 · ~하면 좋아요 · ~두면 · ~해야 · 채우려면 · 균형을 위해)을 모두 잡는다", () => {
    for (const s of ["물을 자주 마시세요.", "작게 시작해 보세요.", "기록하면 좋아요.", "목표를 적어 두면 흔들리지 않아요.", "먼저 쉬어야 해요.", "빈 기운을 채우려면 쉬는 날을 늘려요.", "균형을 위해 물가를 걸어요."])
      expect(prescriptionHits(s).filter(h => h.grade === "오류").length, s).toBeGreaterThan(0);
  });
  it("모습 · 원리 문장(풀이 구간 꼴)은 걸지 않는다 — 시안 두 권에서 고른 문장", () => {
    for (const s of [
      "충은 막힌 자리를 비워 새 흐름이 들어올 틈을 내는 힘이라 오래 묵은 것을 정리하기 쉬운 해예요.",
      "편재는 사람과 정보를 타고 오는 돈이라, 새로운 사람과 기회가 여기저기서 들고 나며 하루의 반경이 넓어져요.",
      "일·학업이 뚜렷(●●●)으로 올해 여섯 영역 중 가장 세요.",
      "노트 정리법이나 공부 앱을 자꾸 바꿔 보게 돼요.",
      "올해의 카드는 XV 악마, 정방향이에요.",
    ]) expect(prescriptionHits(s), s).toEqual([]);
  });
  it("해 볼 것 칸 경로", () => {
    for (const p of ["flow.tip.text", "areas.work.tip", "months.cards.m3.tip", "traits.tip.text", "line.tip"]) expect(isTipPath(p), p).toBe(true);
    for (const p of ["areas.work.body", "plan.quarters.0.text", "tipsy"]) expect(isTipPath(p), p).toBe(false);
  });
});

describe("니다 / 해요 분류", () => {
  it.each([
    ["올해 가장 큰 운은 재능·표현운입니다.", "니다"], ["계산한 값입니다", "니다"], ["조용은 나쁘다는 뜻이 아닙니다.", "니다"], ["정말 그렇습니까?", "니다"], ["**돈 쪽으로** 흐릅니다.", "니다"],
    ["둘 다 보통(●●○)이에요.", "해요"], ["유나님은 차분한 편이세요.", "해요"], ["그렇죠?", "해요"], ["「태어난 판」이라고 불러요」", "해요"], ["좋은 달이에요…", "해요"],
    ["10월엔 서류를 정리하기.", "그 밖"], ["올해는 바뀌는 해다.", "그 밖"], ["합 = 묶임 · 충 = 부딪힘", "그 밖"], ["아니다.", "그 밖"],
  ] as const)("%s → %s", (s, t) => expect(toneOf(s)).toBe(t));
  it("문단마다 니다 2문장까지 · 니다는 앞쪽(해요 뒤 니다 = 오류)", () => {
    const r = base([
      { path: "areas.work.body", text: "편재는 움직이는 돈입니다. 식신은 만드는 힘입니다. 둘이 만나 돈이 됩니다." },
      { path: "areas.money.body", text: "돈이 도는 해예요. 편재는 움직이는 돈입니다." },
      { path: "areas.love.body", text: "일지는 가까운 관계의 자리입니다. 그래서 거리가 움직여요." },
    ]);
    const tone = r.problems.filter(p => p.group === "말투");
    expect(tone.filter(p => p.rule === "니다 상한").map(p => p.path)).toEqual(["areas.work.body"]);
    expect(tone.filter(p => p.rule === "니다는 앞쪽").map(p => p.path)).toEqual(["areas.money.body"]);
    expect(tone.filter(p => p.path === "areas.love.body")).toEqual([]);
  });
});

describe("코드 글 니다체(값 선언 · 만든 방법)", () => {
  it("코드 값 선언 · 원리 한 줄은 모두 니다체(INT-1에서 해요 → 니다로 바꾼 글)", () => {
    for (const s of Object.values(CODE_LINES)) expect(toneOf(s), s).toBe("니다");
  });
  it("만든 방법 · 뒷장 고지 · 이 책 읽는 법(LAY-1: 1장 위 접기)은 모두 니다, 10장 머리 글은 해요 — 코드 글 문제 0", () => {
    // INT-2: 만든 방법에 자미 기준 줄(시간 있음 · 없음 꼴) — 명반 없는 그해 사화 표로 본다(시간 있음 꼴은 int2.test).
    const v = { made: { mbti: null, friends: "친구 3명", chartLine: "계산 기준: 양력 · 진태양시", facets: 20, mbtiInput: null }, year: 2027, asOf: "2026-12-11", line: null, hasHour: false, ziwei: ziweiViewOf(annualZiweiOf(null, 2027, "test")) };
    const m = annualMade(v);
    // INT-5: MBTI 입력이 없으면 성향 읽기 줄에 MBTI 단계 · 낱말 0(쓰지 않은 재료는 적지 않는다).
    expect(m.before.find(r => r.key === "how")!.label).toBe("성향 읽기");
    expect([...m.before, ...m.after].map(r => `${r.label} ${r.text}`).join(" ")).not.toMatch(/MBTI/);
    expect(annualMade({ ...v, made: { ...v.made, mbtiInput: "ENFP" } }).before.map(r => `${r.label} ${r.text}`).join(" ")).toContain("입력한 MBTI ENFP");
    for (const r of [...m.before, ...m.after].filter(r => r.key !== "chart")) for (const s of sentencesOf(r.text)) expect(toneOf(s), s).toBe("니다");
    const fixed = annualFixedTexts(v);
    expect(fixed.filter(f => f.role === "guide").length).toBeGreaterThanOrEqual(3);
    expect(fixed.filter(f => f.role === "guide").every(f => f.ch === 1)).toBe(true);
    expect(fixed.find(f => f.role === "use")).toMatchObject({ ch: 10, text: USE_LINES.head });
    expect(base([], { fixed }).problems).toEqual([]);
    // 말투가 어긋나면 잡는다: 읽는 법 해요 → 오류 「코드 글 니다」, 머리 글 니다 → 오류 「코드 글 해요」.
    const bad = base([], { fixed: [{ ch: 1, path: "guide.x", role: "guide", text: "점은 무게예요." }, { ch: 10, path: "code.useHead", role: "use", text: "모았습니다." }] });
    expect(bad.problems.map(p => [p.grade, p.rule, p.path])).toEqual([["오류", "코드 글 니다", "guide.x"], ["오류", "코드 글 해요", "code.useHead"]]);
  });
});

describe("강조 — 밑줄 표기 · 렌더 · 검사", () => {
  it("표기 읽기: 굵게 · 밑줄 · 짝 없는 표기는 글자 그대로", () => {
    expect(emphasisParts("올해는 **재능·표현운**이 오고 __유나에게는 일 자리라__, 판이 바뀌어요.")).toEqual([
      { k: "plain", s: "올해는 " }, { k: "bold", s: "재능·표현운" }, { k: "plain", s: "이 오고 " }, { k: "under", s: "유나에게는 일 자리라" }, { k: "plain", s: ", 판이 바뀌어요." },
    ]);
    expect(stripEmphasis("**가**나__다__")).toBe("가나다");
    expect(emphasisParts("짝 없는 **표기")).toEqual([{ k: "plain", s: "짝 없는 **표기" }]);
  });
  it("화면: __글__ → <u>, **글** → <strong>, HTML은 글자로(해석하지 않음)", () => {
    const html = renderToStaticMarkup(createElement(Fragment, null, rich("**큰 운** 뒤에 __당신에게는 <b>일 자리</b>라__ <script>x()</script>")));
    expect(html).toContain("<strong>큰 운</strong>");
    expect(html).toContain("<u>당신에게는 &lt;b&gt;일 자리&lt;/b&gt;라</u>");
    expect(html).toContain("&lt;script&gt;x()&lt;/script&gt;");
    expect(html).not.toMatch(/<script|<b>/);
  });
  it("밑줄은 「당신에게는 · {이름}에게는」 구절만 · 장마다 2곳까지 · 문장 전체 굵게 금지 · 짝 없는 표기 금지", () => {
    expect(underTurn("유나").test("유나님에게는 일 자리라")).toBe(true);
    expect(underTurn("유나").test("당신의 판에서는")).toBe(true);
    expect(underTurn("유나").test("일 자리라")).toBe(false);
    const r = base([
      { path: "flow.steps.touch.body", text: "충은 정반대 기운이 만나는 것입니다. __당신에게는 일 자리라__, 판이 뒤집혀요. **식신**과 **편재**가 와요." },
      { path: "flow.steps.fill.body", text: "__일 자리라__ 흔들려요. __유나에게는 돈 자리라__ 움직여요." },
      { path: "flow.steps.natal.lead", text: "**올해는 돈이 도는 해예요.**" },
      { path: "areas.work.body", text: "짝 없는 **표기예요." },
    ]);
    const em = r.problems.filter(p => p.group === "강조");
    expect(em.filter(p => p.rule === "밑줄 자리").map(p => p.path)).toEqual(["flow.steps.fill.body"]);
    expect(em.filter(p => p.rule === "밑줄 수").map(p => p.ch)).toEqual([2]);
    expect(em.filter(p => p.rule === "문장 전체 굵게").map(p => p.path)).toEqual(["flow.steps.natal.lead"]);
    expect(em.filter(p => p.rule === "짝 없는 표기").map(p => p.path)).toEqual(["areas.work.body"]);
    // 굵게 수: 2장 = 3곳(범위 안), 5장(영역 — 판 2.2) = 0곳(오류).
    expect(em.filter(p => p.rule === "굵게 수").map(p => p.ch)).toContain(5);
    expect(em.filter(p => p.rule === "굵게 수").map(p => p.ch)).not.toContain(2);
  });
});

describe("처방 · 고르기 구간 · 보조 · 길이", () => {
  it("처방 문장 · 해 볼 것 칸은 풀이 구간에서만 문제(마무리 구간은 그대로) — LAY-1: 해 볼 것 칸은 모두 마무리(10 · 11 · 13)에 놓인다", () => {
    const r = base([
      { path: "use.areas.work.text", text: "십 분을 넣어 보세요." },
      { path: "months.cards.m3.tip", text: "사내 교육으로 먼저 맛봐요." },
      { path: "areas.work.body", text: "식신은 만드는 힘이라 손이 바빠져요." },
      { path: "areas.money.body", text: "돈은 통장을 나눠 두세요." },
      { path: "line.tip", text: "통장 한곳에 모아 보세요." },
      { path: "plan.note.text", text: "분기마다 하나면 충분해요." },
    ]);
    expect(r.problems.filter(p => p.group === "처방 문장").map(p => p.path)).toEqual(["areas.money.body"]);
    expect(r.problems.filter(p => p.group === "처방 칸")).toEqual([]);
    expect(r.chapters.find(c => c.n === 10)!.tipSlots).toBe(1);
    expect(r.chapters.find(c => c.n === 11)!.tipSlots).toBe(1);
    expect(r.chapters.find(c => c.n === 13)!.prescription).toBe(1); // R-2.1: 나의 한 줄은 13장
    // 규칙은 그대로: 풀이 장에 해 볼 것 꼴 칸이 오면 잡는다(가상 경로 — 2장 「flow」 꼴).
    expect(base([{ path: "flow.steps.natal.tip", text: "적어 두세요." }]).problems.filter(p => p.group === "처방 칸").map(p => [p.ch, p.path])).toEqual([[2, "flow.steps.natal.tip"]]);
  });
  it("재료 종류 「쓰는 법」(타로 조언 포함)은 마무리 구간에서만 고른다", () => {
    const u = (id: string, kind: string) => ({ id, kind, why: { signal: "천간 정(丁) · 식신" } });
    const r = base([], { brief: { slots: [
      { path: "areas.work", units: [u("a", "장면")] }, { path: "use.areas.work", units: [u("b", "쓰는 법")] }, { path: "months.cards.m7", units: [u("m", "쓰는 법")] },
      { path: "traits.items.imag", units: [u("i", "쓰는 법")] }, { path: "flow.steps.year", units: [u("f", "쓰는 법")] },
      { path: "fate", units: [u("t", "쓰는 법")] }, { path: "line", units: [u("c", "쓰는 법")] },
    ] } });
    // LAY-1: 운명 카드(fate)는 12장(마무리)으로 · 카드 칸(영역 · 달)의 쓰는 법 단위는 해 볼 것 재료라 해 볼 것이 그려지는 장(10 · 11)에서 본다.
    //  해 볼 것 자리가 없는 칸(성향 · 2장 단계 — INT-3)에서 고른 쓰는 법은 그대로 풀이 구간 오류.
    expect(r.problems.filter(p => p.group === "고르기 구간").map(p => [p.ch, p.path])).toEqual([[9, "traits.items.imag"], [2, "flow.steps.year"]]);
    expect(Object.fromEntries(r.chapters.filter(c => c.pickedUse).map(c => [c.n, c.pickedUse]))).toEqual({ 2: 1, 9: 1, 10: 1, 11: 1, 12: 1, 13: 1 });
    expect(r.chapters.find(c => c.n === 5)!.pickedUse).toBe(0);
    // INT-5: 영역 카드(5장 — 풀이)에는 해 볼 것 자리가 없다 — 영역 카드 칸에서 고른 쓰는 법은 풀이 구간 오류(쓰는 법은 10장 use.areas).
    expect(base([], { brief: { slots: [{ path: "areas.work", units: [u("b", "쓰는 법")] }] } }).problems.filter(p => p.group === "고르기 구간").map(p => [p.ch, p.path])).toEqual([[5, "areas.work"]]);
  });
  it("좋은 면 · 그늘: 재료 종류(강점 · 조심) · 신호 꼬리표(good · rest)", () => {
    const F = computeFortune(fortuneInputOf(YUNA, 2027));
    const good = F.yearUnit.signals.find(s => s.good)!, rest = F.yearUnit.signals.find(s => s.rest)!;
    const u = (id: string, kind: string, signal: string) => ({ id, kind, why: { signal } });
    const r = base([], { fortune: F, brief: { slots: [
      { path: "flow.steps.year", units: [u("a", "장면", good.text), u("b", "뜻", rest.text)] },
      { path: "areas.work", units: [u("c", "장면", good.text)] },
      { path: "months.cards.m0", units: [u("d", "강점", "x"), u("e", "조심", "y")] },
    ] } });
    const ls = r.problems.filter(p => p.rule === "좋은 면 · 그늘");
    expect(ls.map(p => p.ch)).toEqual([5]);
    expect(ls[0].why).toMatch(/그늘 없음/);
  });
  it(`말끝 흐림(「~일 수도 · ~기 쉬워요」) — 장마다 ${HEDGE_CAP}번 넘으면 경고`, () => {
    expect(hedgeCount("그럴 수도 있어요. 움직이기 쉬워요. 정리하기 쉬운 해예요. 그럴지도 몰라요.")).toBe(4);
    const r = base([{ path: "areas.work.body", text: "움직이기 쉬워요. 바뀔 수도 있어요. 정리하기 쉬운 해예요." }]);
    expect(r.problems.filter(p => p.rule === "말끝 흐림 상한").map(p => p.ch)).toEqual([5]);
  });
  it("길이: 권장 범위가 비어 있으면 보지 않고(지금), 정하면 넘거나 모자랄 때 경고만", () => {
    expect(LENGTH_RANGE.annual.book).toBeNull();
    expect(Object.keys(LENGTH_RANGE.annual.chapters)).toEqual([]);
    const t = [{ path: "areas.work.body", text: "가".repeat(120) + "요." }];
    expect(base(t).problems.filter(p => p.group === "길이")).toEqual([]);
    const r = base(t, { range: { book: [500, 900], chapters: { 5: [10, 50] } } }); // 판 2.2: 영역은 5장
    expect(r.problems.filter(p => p.group === "길이").map(p => [p.grade, p.rule])).toEqual([["경고", "책 글자 수"], ["경고", "장 글자 수"]]);
  });
});

describe("글 / 그림 비율 측정기", () => {
  it("블록 높이 → 장 비율(글 = lead · text), 빈틈 = 장 높이 − 블록 합, 목표는 풀이 · 마무리 장만", () => {
    const r = chapterShare({ n: 4, section: "풀이", h: 1000, blocks: [{ kind: "글", h: 400 }, { kind: "글", h: 250 }, { kind: "그림", h: 200 }, { kind: "해 볼 것", h: 50 }, { kind: "머리", h: 60 }] });
    expect(r.text).toBe(0.65); expect(r.textTip).toBe(0.7); expect(r.figure).toBe(0.2); expect(r.by["빈틈"]).toBe(40); expect(r.inTarget).toBe(true);
    expect(r.ofContent).toBe(0.722); // 650 ÷ (650 + 200 + 50)
    expect(chapterShare({ n: 4, section: "풀이", h: 1000, blocks: [{ kind: "글", h: 300 }] }).inTarget).toBe(false);
    expect(chapterShare({ n: 10, section: "고정", h: 500, blocks: [{ kind: "목록", h: 400 }] }).inTarget).toBeNull();
    expect(chapterShare({ n: 1, section: "풀이", h: 0, blocks: [] }).text).toBe(0);
    expect(TEXT_SHARE_TARGET).toEqual([0.6, 0.7]);
  });
  it("화면 data-block → 종류(lead · text = 글, 모르는 블록 = 그림) · 머리 · 근거 접기 · 표시는 따로", () => {
    expect(SHARE_KIND.lead).toBe("글"); expect(SHARE_KIND.text).toBe("글"); expect(SHARE_KIND.tip).toBe("해 볼 것"); expect(SHARE_KIND.figure).toBe("그림");
    const c = toShare({ n: 5, section: "풀이", h: 900, blocks: [{ kind: "lead", h: 30 }, { kind: "text", h: 90 }, { kind: "figure", h: 300 }, { kind: "mystery", h: 10 }], header: 80, why: 40, draft: 20, strong: 0, under: 0, leads: 1 });
    const r = chapterShare(c);
    expect(r.by["글"]).toBe(120); expect(r.by["그림"]).toBe(310); expect(r.by["머리"]).toBe(80); expect(r.by["근거 접기"]).toBe(40); expect(r.by["표시"]).toBe(20); expect(r.by["빈틈"]).toBe(330);
    // 그림 안 해석 글(1장 운 타일 줄)은 그림 높이에서 떼어 따로 — 과제 기준 비율(text)에는 넣지 않는다.
    const w = chapterShare(toShare({ n: 1, section: "풀이", h: 1000, blocks: [{ kind: "figure", h: 600, inner: 200 }, { kind: "lead", h: 100 }], header: 0, why: 0, draft: 0, strong: 0, under: 0, leads: 1 }));
    expect(w.by["그림"]).toBe(400); expect(w.by["그림 안 글"]).toBe(200); expect(w.text).toBe(0.1); expect(w.textInner).toBe(0.3);
  });
});

describe.skipIf(!have("P1") || !have("P2"))("신년 검사 도구에 묶기(시안 두 권 — 로컬 .cache)", () => {
  it("기존 관문(사실 · 4층 · 칸 · 책 안 규칙 · 고객 글 분리 · 브리프)은 그대로 0이고, 해석 검사는 interp에 따로(관문 아님)", () => {
    for (const p of ["P1", "P2"] as const) {
      const x = mat31Book(p);
      expect(x.problems, p).toEqual([]);
      expect(x.brief, p).toEqual([]);
      expect(x.interp.chapters.map(c => c.n)).toEqual(ANNUAL_CHAPTERS.map(c => c.n));
      expect(x.interp.chapters.filter(c => !c.drawn).every(c => c.chars === 0 && c.bold === 0)).toBe(true);
      expect(x.interp.problems.some(q => q.grade === "오류")).toBe(true); // 기준선: 시안은 아직 판 2 원칙 전(INT-2 ~ 4 · R-2 몫)
      expect(x.interp.problems.filter(q => q.group === "말투" && q.rule === "코드 글 니다")).toEqual([]);
      // 해석 검사 글자 수(화면이 그리는 칸만) + 그리지 않는 칸 글자 수 = 기존 분량 검사 글자 수(표기 · 고정 칸 뺌).
      const view = buildAnnualView(JSON.parse(readFileSync(MAT31_BOOKS[p].book, "utf8")), x.slots, JSON.parse(readFileSync(MAT31_BOOKS[p].tarot, "utf8")), x.input.line, readZiwei(MAT31_BOOKS[p].ziwei), readMyeongri(MAT31_BOOKS[p].myeongri));
      const shown = new Set(annualReadingOrder(x.texts, annualOrderOf(view)).filter(t => t.shown).map(t => t.path));
      const hidden = x.texts.filter(t => !shown.has(t.path) && !/^(cover\.(title|name|cue)|back\.(end|title))$/.test(t.path));
      expect(hidden.every(t => isAnnualUnshown(t.path)), hidden.map(t => t.path).join(" ")).toBe(true);
      expect(x.interp.chapters.reduce((n, c) => n + c.chars, 0) + [...hidden.map(t => t.text.replace(/\*\*|__/g, "")).join("")].length).toBe(x.chars);
    }
  });
});
