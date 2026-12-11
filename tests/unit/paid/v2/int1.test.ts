// INT-1 시험(INTERP-01 판 2 §1 · §2 · §3): 구간 표 · 처방 문장(잡힘 · 오탐 없음) · 니다/해요 분류 · 밑줄 렌더 · 강조 검사 · 코드 글 니다 · 고르기 구간 · 보조 · 길이 · 비율 측정기.
//  · 시안 두 권(로컬 .cache) 묶음은 자료가 없으면 건너뛴다. 기준선 수는 tools/paid/int1-baseline.ts가 보고서로 낸다(관문 아님 — 여기서는 기존 관문이 그대로 0인지만 본다).
import { existsSync, readFileSync } from "node:fs";
import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { emphasisParts, stripEmphasis } from "../../../../src/lib/paid/v2/emphasis";
import { ANNUAL_CHAPTERS, SECTION_TABLE, annualChapterOf } from "../../../../src/lib/paid/v2/sections";
import {
  PRESCRIPTION, prescriptionHits, prescriptionMatch, toneOf, checkInterpAnnual, annualFixedTexts, chapterShare, hedgeCount, underTurn,
  LENGTH_RANGE, HEDGE_CAP, SHARE_KIND, TEXT_SHARE_TARGET, isTipPath, sentencesOf, type InterpInput,
} from "../../../../src/lib/paid/v2/interpRules";
import { CODE_LINES, annualMade } from "../../../../src/lib/paid/v2/annualFixed";
import { annualTexts, type AnnualSlots } from "../../../../src/lib/paid/v2/annualSlots";
import { computeFortune, fortuneInputOf, type NatalPillars } from "../../../../src/lib/paid/v2/fortune";
import { buildAnnualView } from "../../../../src/lib/paid/v2/annualView";
import { AnnualV2, rich } from "../../../../src/components/paid/v2/AnnualV2";
import { toShare } from "../../../../tools/paid/int1-ratio";
import { MAT31_BOOKS } from "../../../../tools/paid/v2-brief";
import { mat31Book } from "../../../../tools/paid/v2-mat31-check";

const have = (p: "P1" | "P2") => Object.values(MAT31_BOOKS[p]).every(f => existsSync(f));
const base = (texts: InterpInput["texts"], more: Partial<InterpInput> = {}): ReturnType<typeof checkInterpAnnual> =>
  checkInterpAnnual({ texts, callName: "유나", isFixedSlot: p => /^(cover\.(title|name|cue)|back\.(end|title))$/.test(p), ...more });
const YUNA: NatalPillars = { year: { stem: "己", branch: "卯" }, month: { stem: "丁", branch: "卯" }, day: { stem: "乙", branch: "丑" }, hour: { stem: "庚", branch: "辰" } };

describe("구간 표(sections.ts)", () => {
  it("지금 신년 차례: 풀이 = 한눈에 · 큰 흐름 · 영역별 · 열두 달 · 내 결로 · 운명 카드 / 마무리 = 나의 한 줄 · 올해 계획 / 고정 = 표지 · 읽는 법 · 만든 방법", () => {
    const of = (s: string) => ANNUAL_CHAPTERS.filter(c => c.section === s).map(c => c.name);
    expect(of("풀이")).toEqual(["한눈에", "큰 흐름", "영역별 운", "열두 달", "내 결로", "운명 카드"]);
    expect(of("마무리")).toEqual(["나의 한 줄", "올해 계획"]);
    expect(of("고정")).toEqual(["표지", "읽는 법", "만든 방법"]);
    expect(ANNUAL_CHAPTERS.map(c => c.n)).toEqual([...Array(11).keys()]);
  });
  it("판 2 차례(INTERP-01 §8)도 같은 표에: 0 · 13 고정, 1~9 풀이, 10~12 마무리", () => {
    const v2 = SECTION_TABLE.annual.v2;
    expect(v2.map(c => c.n)).toEqual([...Array(14).keys()]);
    expect(v2.filter(c => c.section === "마무리").map(c => c.n)).toEqual([10, 11, 12]);
    expect(v2.filter(c => c.section === "고정").map(c => c.n)).toEqual([0, 13]);
    expect(v2.filter(c => c.section === "풀이").length).toBe(9);
  });
  it("글 칸 · 브리프 칸 경로 → 장", () => {
    expect(annualChapterOf("areas.work.tip")?.n).toBe(4);
    expect(annualChapterOf("months.cards.m3")?.name).toBe("열두 달");
    expect(annualChapterOf("plan.quarters.0.text")?.section).toBe("마무리");
    expect(annualChapterOf("line")?.section).toBe("마무리");
    expect(annualChapterOf("fate.body")?.section).toBe("풀이");
    expect(annualChapterOf("nope.x")).toBeNull();
  });
  it.skipIf(!have("P1"))("시안 칸 글 경로는 모두 장이 있고, 화면 장마다 data-section이 표와 같다", () => {
    const slots = JSON.parse(readFileSync(MAT31_BOOKS.P1.slots, "utf8")) as AnnualSlots;
    expect(annualTexts(slots).filter(t => !annualChapterOf(t.path)).map(t => t.path)).toEqual([]);
    const x = mat31Book("P1"), html = renderToStaticMarkup(createElement(AnnualV2, { v: buildAnnualView(JSON.parse(readFileSync(MAT31_BOOKS.P1.book, "utf8")), x.slots, JSON.parse(readFileSync(MAT31_BOOKS.P1.tarot, "utf8")), x.input.line) }));
    const got = [...html.matchAll(/data-ch="(\d+)" data-section="([^"]+)"/g)].map(m => [Number(m[1]), m[2]]);
    expect(got).toEqual(ANNUAL_CHAPTERS.map(c => [c.n, c.section]));
    expect([...html.matchAll(/data-nav="\d+">([^<]+)</g)].map(m => m[1])).toEqual(ANNUAL_CHAPTERS.slice(1).map(c => c.name));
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
  it("만든 방법 · 뒷장 고지는 모두 니다 — 코드 글 오류 0, 읽는 법(해요 고정 글)은 경고로만", () => {
    const v = { made: { mbti: null, friends: "친구 3명", chartLine: "계산 기준: 양력 · 진태양시", facets: 20 }, year: 2027, asOf: "2026-12-11", line: null };
    const m = annualMade(v);
    for (const r of [...m.before, ...m.after].filter(r => r.key !== "chart")) for (const s of sentencesOf(r.text)) expect(toneOf(s), s).toBe("니다");
    const r = base([], { fixed: annualFixedTexts(v) });
    expect(r.problems.filter(p => p.grade === "오류")).toEqual([]);
    expect(r.problems.filter(p => p.rule === "읽는 법 해요").length).toBeGreaterThan(0);
    expect(r.problems.every(p => p.grade === "경고")).toBe(true);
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
      { path: "flow.paras.0.text", text: "충은 정반대 기운이 만나는 것입니다. __당신에게는 일 자리라__, 판이 뒤집혀요. **식신**과 **편재**가 와요." },
      { path: "flow.paras.1.text", text: "__일 자리라__ 흔들려요. __유나에게는 돈 자리라__ 움직여요." },
      { path: "flow.lead.text", text: "**올해는 돈이 도는 해예요.**" },
      { path: "areas.work.body", text: "짝 없는 **표기예요." },
    ]);
    const em = r.problems.filter(p => p.group === "강조");
    expect(em.filter(p => p.rule === "밑줄 자리").map(p => p.path)).toEqual(["flow.paras.1.text"]);
    expect(em.filter(p => p.rule === "밑줄 수").map(p => p.ch)).toEqual([3]);
    expect(em.filter(p => p.rule === "문장 전체 굵게").map(p => p.path)).toEqual(["flow.lead.text"]);
    expect(em.filter(p => p.rule === "짝 없는 표기").map(p => p.path)).toEqual(["areas.work.body"]);
    // 굵게 수: 3장 = 3곳(범위 안), 4장 = 0곳(오류).
    expect(em.filter(p => p.rule === "굵게 수").map(p => p.ch)).toContain(4);
    expect(em.filter(p => p.rule === "굵게 수").map(p => p.ch)).not.toContain(3);
  });
});

describe("처방 · 고르기 구간 · 보조 · 길이", () => {
  it("처방 문장 · 해 볼 것 칸은 풀이 구간에서만 문제(마무리 구간은 그대로)", () => {
    const r = base([
      { path: "areas.work.tip", text: "십 분을 넣어 보세요." },
      { path: "areas.work.body", text: "식신은 만드는 힘이라 손이 바빠져요." },
      { path: "line.tip", text: "통장 한곳에 모아 보세요." },
      { path: "plan.note.text", text: "분기마다 하나면 충분해요." },
    ]);
    expect(r.problems.filter(p => p.group === "처방 문장").map(p => p.path)).toEqual(["areas.work.tip"]);
    expect(r.problems.filter(p => p.group === "처방 칸").map(p => p.path)).toEqual(["areas.work.tip"]);
    expect(r.chapters.find(c => c.n === 9)!.prescription).toBe(1);
  });
  it("재료 종류 「쓰는 법」(타로 조언 포함)은 마무리 구간에서만 고른다", () => {
    const u = (id: string, kind: string) => ({ id, kind, why: { signal: "천간 정(丁) · 식신" } });
    const r = base([], { brief: { slots: [{ path: "areas.work", units: [u("a", "장면"), u("b", "쓰는 법")] }, { path: "fate", units: [u("t", "쓰는 법")] }, { path: "line", units: [u("c", "쓰는 법")] }] } });
    expect(r.problems.filter(p => p.group === "고르기 구간").map(p => p.path)).toEqual(["areas.work", "fate"]);
    expect(r.chapters.find(c => c.n === 7)!.pickedUse).toBe(1);
  });
  it("좋은 면 · 그늘: 재료 종류(강점 · 조심) · 신호 꼬리표(good · rest)", () => {
    const F = computeFortune(fortuneInputOf(YUNA, 2027));
    const good = F.yearUnit.signals.find(s => s.good)!, rest = F.yearUnit.signals.find(s => s.rest)!;
    const u = (id: string, kind: string, signal: string) => ({ id, kind, why: { signal } });
    const r = base([], { fortune: F, brief: { slots: [
      { path: "flow.signal.0", units: [u("a", "장면", good.text), u("b", "뜻", rest.text)] },
      { path: "areas.work", units: [u("c", "장면", good.text)] },
      { path: "months.cards.m0", units: [u("d", "강점", "x"), u("e", "조심", "y")] },
    ] } });
    const ls = r.problems.filter(p => p.rule === "좋은 면 · 그늘");
    expect(ls.map(p => p.ch)).toEqual([4]);
    expect(ls[0].why).toMatch(/그늘 없음/);
  });
  it(`말끝 흐림(「~일 수도 · ~기 쉬워요」) — 장마다 ${HEDGE_CAP}번 넘으면 경고`, () => {
    expect(hedgeCount("그럴 수도 있어요. 움직이기 쉬워요. 정리하기 쉬운 해예요. 그럴지도 몰라요.")).toBe(4);
    const r = base([{ path: "areas.work.body", text: "움직이기 쉬워요. 바뀔 수도 있어요. 정리하기 쉬운 해예요." }]);
    expect(r.problems.filter(p => p.rule === "말끝 흐림 상한").map(p => p.ch)).toEqual([4]);
  });
  it("길이: 권장 범위가 비어 있으면 보지 않고(지금), 정하면 넘거나 모자랄 때 경고만", () => {
    expect(LENGTH_RANGE.annual.book).toBeNull();
    expect(Object.keys(LENGTH_RANGE.annual.chapters)).toEqual([]);
    const t = [{ path: "areas.work.body", text: "가".repeat(120) + "요." }];
    expect(base(t).problems.filter(p => p.group === "길이")).toEqual([]);
    const r = base(t, { range: { book: [500, 900], chapters: { 4: [10, 50] } } });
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
      expect(x.interp.problems.some(q => q.grade === "오류")).toBe(true); // 기준선: 시안은 아직 판 2 원칙 전(INT-2 ~ 4 · R-2 몫)
      expect(x.interp.problems.filter(q => q.group === "말투" && q.rule === "코드 글 니다")).toEqual([]);
      // 해석 검사 글자 수 = 기존 분량 검사 글자 수(표기 · 고정 칸 뺌).
      expect(x.interp.chapters.reduce((n, c) => n + c.chars, 0)).toBe(x.chars);
    }
  });
});
