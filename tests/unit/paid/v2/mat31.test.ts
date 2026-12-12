// MAT-3.1 시험(SELECT-02 §2): 고객 글 분리 · 소망 약속 · 한 줄 되울림 · 화면은 글자 그대로 · 보관(분석 이벤트 · 로그 · 진단에 한 줄 0) · 7 → 8 → 9장 연결 · 위기 화면 · 7장 표본 둘.
//  · 시안 두 권 자체(검사 0 · 브리프 0 · 분량 · 리듬 · 두 책 같은 문장)는 mat3.test가 MAT-3.1 칸으로 본다. 입력 꼴 · 낱말 표 · 거르기는 annualInput.test.
//  · 로컬 .cache 자료가 없으면 그 묶음은 건너뛴다.
import { existsSync, readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AnnualV2 } from "../../../../src/components/paid/v2/AnnualV2";
import { buildAnnualView, recallQuarterOf, type AnnualBookLike } from "../../../../src/lib/paid/v2/annualView";
import type { AnnualSlots } from "../../../../src/lib/paid/v2/annualSlots";
import { parseAnnualInput, CRISIS_GUIDE, type AnnualLine, type AnnualOrderInput } from "../../../../src/lib/paid/v2/annualInput";
import { checkAnnualBook, lineEchoPaths, wishPromiseHits, LINE_ECHO_MIN } from "../../../../src/lib/paid/v2/annualCheck";
import { AREA_CARD_FIELD, briefProblems } from "../../../../src/lib/paid/v2/annualBrief";
import { checkProphecy } from "../../../../src/lib/paid/v2/annualSlots";
import { layer4Hits } from "../../../../src/lib/paid/v2/materialsCheck";
import { computeFortune, fortuneInputOf } from "../../../../src/lib/paid/v2/fortune";
import { natalOf } from "../../../../src/lib/paid/v2/annualView";
import { isTarotDraw, type TarotDraw } from "../../../../src/lib/paid/v2/tarot";
import { webEventProps, WEB_EVENTS } from "../../../../src/lib/analytics/web";
import { bookDiagScript } from "../../../../scripts/dev/paid-trial-lib";
import { briefOfFixture, lensOfFixture, MAT31_BOOKS, readMyeongri, readSafetyNetInput, readZiwei } from "../../../../tools/paid/v2-brief";
import { mat31Sample, MAT31_SAMPLES } from "../../../../tools/paid/v2-mat31-check";

const readJson = <X,>(p: string): X => JSON.parse(readFileSync(p, "utf8")) as X;
const have = (p: "P1" | "P2") => Object.values(MAT31_BOOKS[p]).every(f => existsSync(f));
function load(p: "P1" | "P2") {
  const f = MAT31_BOOKS[p], book = readJson<AnnualBookLike>(f.book), slots = readJson<AnnualSlots>(f.slots), tarot = readJson<TarotDraw>(f.tarot);
  const r = parseAnnualInput(readJson(f.input));
  if (!r.ok || !isTarotDraw(tarot)) throw new Error(`시안 자료 꼴: ${p}`);
  const fortune = computeFortune(fortuneInputOf(natalOf(book.draft.sheet), 2027));
  const ziwei = readZiwei(f.ziwei), myeongri = readMyeongri(f.myeongri), lens = lensOfFixture(p, book);
  // INT-5.1: 책 검사에 「어떻게」 계획(화면과 같은 값)을 넘긴다 — 사실 대조가 성향 세기 말(「뚜렷하게」 — 측정 85 이상 칸)을 운 · 영역 세기로 읽지 않게.
  const how = { plan: buildAnnualView(book, slots, tarot, r.input.line, ziwei, myeongri, lens).how.plan, lens };
  return { book, slots, tarot, input: r.input, fortune, callName: book.draft.callName, ziwei, myeongri, how };
}
const render = (b: ReturnType<typeof load>, line: AnnualLine | null, slots: AnnualSlots = b.slots) => {
  const v = buildAnnualView(b.book, slots, b.tarot, line, b.ziwei, b.myeongri);
  return { v, html: renderToStaticMarkup(createElement(AnnualV2, { v })) };
};
/** 장 n의 HTML: id="chN"부터 다음 장(id="ch…") 앞까지. LAY-1 차례 v2 · R-2.1: 올해 계획 = 11장, 답의 카드 = 12장, 나의 한 줄 = 13장, 만든 방법 = 14장. */
const chapterOf = (html: string, n: number) => { const a = html.indexOf(`id="ch${n}"`); if (a < 0) return ""; const b = html.indexOf(`id="ch`, a + 1); return html.slice(a, b < 0 ? undefined : b); };
const blocks = (h: string) => [...h.matchAll(/data-block="(\w+)"/g)].map(m => m[1]);
/** 입력의 한 줄 글자만 바꾼다(영역 · 종류는 그대로 — 고객이 고른 영역으로 넣는다). */
const withText = (input: AnnualOrderInput, text: string): AnnualOrderInput => {
  const r = parseAnnualInput({ jobStatus: input.jobStatus, relationshipStatus: input.relationshipStatus, line: { kind: input.line.kind, text, area: input.line.area } });
  if (!r.ok) throw new Error(`입력 오류: ${r.errors.map(e => e.field).join(" · ")}`);
  return r.input;
};

describe("소망 약속 · 되울림(생성 글만 — 순수)", () => {
  it("생성 글이 소망을 이뤄진다고 약속하면 걸린다", () => {
    for (const bad of ["올해 그 소망은 이뤄져요.", "꿈을 이뤄요.", "바라는 대로 될 거예요.", "목돈을 모으게 돼요.", "부수입을 만들 수 있을 거예요.", "그 소원은 올해 꼭 돼요."]) expect(wishPromiseHits(bad).length, bad).toBeGreaterThan(0);
  });
  it("흐름 · 시기 말과 명리 말(「형도 이뤄요」)은 걸지 않는다", () => {
    for (const ok of ["7월은 첫발을 떼기 좋은 달이에요.", "미(未)는 월지 술(戌)과 형(축술미)도 이뤄요.", "모으는 흐름을 시작하기 좋아요.", "작은 목표를 세워 보세요."]) expect(wishPromiseHits(ok), ok).toEqual([]);
  });
  it(`되울림: 빈칸 · 문장 부호를 뺀 한 줄에서 ${LINE_ECHO_MIN}자 이상 이어진 조각이 생성 글에 있으면 그 칸 경로만 돌려준다`, () => {
    const line = "올해는 내 작업으로 부수입을 만들고 싶어요";
    expect(lineEchoPaths([{ path: "line.body", text: "「올해는 내 작업으로 부수입을」 바라는 마음이 커요." }], line)).toEqual(["line.body"]);
    expect(lineEchoPaths([{ path: "line.body", text: "부수입 흐름이 7월에 뚜렷해져요." }], line)).toEqual([]);
  });
});

describe.skipIf(!have("P1"))("고객 글 분리(SELECT-02 §2.2 — 로컬 .cache 유나)", () => {
  const b = have("P1") ? load("P1") : null;
  it("「합격하고 싶어요」 · 「8월에 결혼해요」 · 「가장 큰 꿈」 같은 한 줄은 검사에 걸리지 않는다(검사는 생성 글에만)", () => {
    // 맨 한 줄을 검사기에 넣으면 걸리는 것도 있다 — 그래서 한 줄은 검사 길에 넣지 않는다.
    expect(checkProphecy([{ path: "x", text: "8월에 결혼해요" }], b!.callName).length + layer4Hits("8월에 결혼해요", { relationship: "single" }).length).toBeGreaterThan(0);
    for (const t of ["합격하고 싶어요", "8월에 결혼해요", "가장 큰 꿈"]) {
      const r = checkAnnualBook({ slots: b!.slots, fortune: b!.fortune, tarot: b!.tarot, callName: b!.callName, input: withText(b!.input, t), ziwei: b!.ziwei, myeongri: b!.myeongri, how: b!.how });
      expect(r.problems, t).toEqual([]);
      expect(r.texts.some(x => x.text.includes(t)), t).toBe(false);
    }
  });
  it("칸에는 고객의 한 줄이 없다(7장 칸 = 결론 · 해설 · 해 볼 것뿐 — INT-5: + 결합 쌍 how(유나 돈 — 돈 궁에 사화가 없어 star 없음))", () => {
    expect(Object.keys(b!.slots.line ?? {}).sort()).toEqual(["body", "how", "lead", "source", "tip"]);
    expect(lineEchoPaths(checkAnnualBook({ slots: b!.slots, fortune: b!.fortune, tarot: b!.tarot, callName: b!.callName, input: b!.input, ziwei: b!.ziwei, myeongri: b!.myeongri, how: b!.how }).texts, b!.input.line.text)).toEqual([]);
  });
  it("생성 글이 소망을 약속하면 걸린다(4층 소망 약속)", () => {
    const slots: AnnualSlots = { ...b!.slots, line: { ...b!.slots.line!, body: `${b!.slots.line!.body} 올해 그 소망은 이뤄져요.` } };
    const r = checkAnnualBook({ slots, fortune: b!.fortune, tarot: b!.tarot, callName: b!.callName, input: b!.input, ziwei: b!.ziwei, myeongri: b!.myeongri, how: b!.how });
    expect(r.problems.filter(p => p.group === "4층" && p.path === "line.body" && /소망 약속/.test(p.why)).length).toBeGreaterThan(0);
  });
  it("생성 글에 한 줄을 옮겨 적으면 걸리고, 문제 목록에는 한 줄이 없다(문장도 떼고 낸다)", () => {
    const slots: AnnualSlots = { ...b!.slots, line: { ...b!.slots.line!, lead: `「${b!.input.line.text}」라는 소망은 올해 흐름과 같은 쪽을 보고 있어요.` } };
    const r = checkAnnualBook({ slots, fortune: b!.fortune, tarot: b!.tarot, callName: b!.callName, input: b!.input, ziwei: b!.ziwei, myeongri: b!.myeongri, how: b!.how });
    expect(r.problems.filter(p => p.group === "고객 글 분리").map(p => p.path)).toEqual(["line.lead"]);
    expect(JSON.stringify(r.problems)).not.toContain(b!.input.line.text);
    expect(JSON.stringify(r.problems)).not.toContain("작업으로부수입");
  });
});

describe.skipIf(!have("P1"))("화면은 글자 그대로(HTML로 해석하지 않음 — 로컬 .cache 유나)", () => {
  const b = have("P1") ? load("P1") : null;
  it("한 줄의 꺾쇠 · 따옴표 · 앰퍼샌드는 글자로 찍히고, 태그 · 속성으로 살아나지 않는다", () => {
    const evil = `<img src=x onerror="alert(1)"> **굵게** & 'q'`;
    const { html } = render(b!, { ...b!.input.line, text: evil });
    const ch13 = chapterOf(html, 13), ch11 = chapterOf(html, 11);
    expect(ch13).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt; **굵게** &amp; &#x27;q&#x27;");
    expect(html).not.toContain("<img src=x");
    expect(html).not.toMatch(/<[^>]*\sonerror=/); // 글자 「onerror=」는 있어도(이스케이프된 글) 태그 속성으로는 없다
    expect(ch13).not.toContain("<strong>굵게</strong>"); // 「**굵게**」 표시도 살리지 않는다(생성 글만 rich).
    expect(ch11).toContain("&lt;img src=x"); // 11장 다시 부르기도 글자 그대로
  });
  it("고객의 한 줄은 자기 칸(blockquote data-customer — 13장)과 11장 다시 부르기(q) 두 곳에만 찍힌다", () => {
    const { html, v } = render(b!, b!.input.line);
    const t = b!.input.line.text;
    expect(html.split(t).length - 1).toBe(v.line!.recall === null ? 1 : 2);
    expect(chapterOf(html, 13)).toContain(`<blockquote data-block="quote" data-customer="">${t}</blockquote>`);
    expect(chapterOf(html, 11)).toContain(`<q>${t}</q>`);
  });
});

describe.skipIf(!have("P1"))("보관 — 분석 이벤트 · 로그 · 진단 파일에 한 줄 0(SELECT-02 §2.3)", () => {
  const b = have("P1") ? load("P1") : null;
  const spies: ReturnType<typeof vi.spyOn>[] = [];
  beforeEach(() => { for (const k of ["log", "info", "warn", "error", "debug"] as const) spies.push(vi.spyOn(console, k).mockImplementation(() => {})); });
  afterEach(() => { for (const s of spies.splice(0)) s.mockRestore(); });

  it("분석 이벤트 값은 허용 목록(product · channel · stage · round)만 — 한 줄을 넣어도 나가지 않는다", () => {
    const t = b!.input.line.text;
    for (const name of WEB_EVENTS) {
      const props = webEventProps(name, { product: t, channel: t, line: t, text: t } as Parameters<typeof webEventProps>[1]);
      expect(JSON.stringify(props), name).not.toContain(t);
    }
  });
  it("입력 거르기 → 브리프 → 검사 → 화면 길에서 콘솔에 아무것도 찍지 않는다(한 줄 0)", () => {
    const t = b!.input.line.text;
    const input = parseAnnualInput(readJson(MAT31_BOOKS.P1.input));
    briefProblems(briefOfFixture("P1"));
    checkAnnualBook({ slots: b!.slots, fortune: b!.fortune, tarot: b!.tarot, callName: b!.callName, input: b!.input, ziwei: b!.ziwei, myeongri: b!.myeongri, how: b!.how });
    render(b!, input.ok ? input.input.line : null);
    const calls = spies.flatMap(s => s.mock.calls).map(c => c.map(String).join(" "));
    expect(calls.filter(c => c.includes(t))).toEqual([]);
  });
  it("진단 기록기는 화면 글을 읽지 않는다 — DOM 글 읽기 0 · 실제로 돌려도 보낸 줄에 한 줄 0", () => {
    const src = bookDiagScript("/__diag");
    expect(src).not.toMatch(/textContent|innerText|innerHTML|outerHTML|querySelector|getElementBy|\.value\b|document\.body|document\.title/);
    const t = b!.input.line.text, sent: string[] = [], timers: (() => void)[] = [];
    const win: Record<string, unknown> = {
      location: { pathname: "/dev/book-v2", search: "?product=annual" }, navigator: { userAgent: "test", sendBeacon: (_: string, blob: { text: string }) => { sent.push(blob.text); return true; } },
      devicePixelRatio: 2, screen: { width: 390, height: 844 }, innerWidth: 390, innerHeight: 844, matchMedia: () => ({ matches: false }),
      document: { hidden: false, body: { innerText: t, textContent: t } }, __bookV2: { tier: "high", fps: 60, firstText: 500 },
      addEventListener: () => {}, setTimeout: (f: () => void) => { timers.push(f); return 0; }, setInterval: (f: () => void) => { timers.push(f); return 0; },
      console: { error: () => {} }, Blob: class { text: string; constructor(parts: string[]) { this.text = parts.join(""); } }, JSON, Date, Math, String, Array,
    };
    win.window = win;
    runInNewContext(src, win);
    for (const f of timers) f();
    expect(sent.length).toBeGreaterThan(0);
    expect(sent.join("\n")).not.toContain(t);
  });
  it("개발 화면은 주소 값 product · person(· MAT-3.2 22장 모음 cards · rev)만 읽고, 한 줄은 입력 파일에서만 읽는다 · 책 화면은 서버 그림(use client 아님)", () => {
    const page = readFileSync("src/app/dev/book-v2/page.tsx", "utf8");
    expect([...new Set([...page.matchAll(/\bq\.(\w+)/g)].map(m => m[1]))].sort()).toEqual(["cards", "person", "product", "rev"]);
    expect(page).not.toMatch(/console\./);
    expect(readFileSync("src/components/paid/v2/AnnualV2.tsx", "utf8")).not.toMatch(/^["']use client["']/m);
  });
});

for (const p of ["P1", "P2"] as const) {
  describe.skipIf(!have(p))(`12장 카드 · 13장 한 줄 → 11장 다시 부르기(LAY-1 차례 v2 · R-2.1, ${p}, 로컬 .cache)`, () => {
    const b = have(p) ? load(p) : null;
    const r = b ? render(b, b.input.line) : null;
    const br = have(p) ? briefOfFixture(p) : null;
    it("차례: 9 나와 올해의 결 → 10 올해를 쓰는 법 → 11 올해 계획 → 12 답의 카드 → 13 나의 한 줄 → 14 만든 방법(R-2.1)", () => {
      // INT-2 판 2.2: 목차 칩 11(3장 더함) · R-2.1: 12 답의 카드 · 13 나의 한 줄로 나눠 12.
      expect([...r!.html.matchAll(/data-nav="(\d+)">([^<]+)</g)].filter(m => Number(m[1]) >= 9).map(m => `${m[1]} ${m[2]}`)).toEqual(["9 나와 올해의 결", "10 올해를 쓰는 법", "11 올해 계획", "12 답의 카드", "13 나의 한 줄", "14 만든 방법"]);
    });
    it("12장: 운명 카드(그림 → 결론 → 해설 → 공유)만 · 13장: 한 줄 → 풀이(결론) → 해석 → (INT-5) 어떻게 살리고 · 무엇을 조심(결합 쌍) → 해 볼 것(→ 응원 한 줄이 있으면 끝), 영역 = 낱말 표가 고른 값(영역 칩 상자 없음 — 근거 보기 영역 묶음)", () => {
      const ch12 = chapterOf(r!.html, 12), ch13 = chapterOf(r!.html, 13);
      expect(blocks(ch12)).toEqual(["figure", "lead", "text", "share"]);
      expect(blocks(ch13)).toEqual(["quote", "lead", "text", "text", "tip", ...(b!.slots.line?.cheer ? ["text"] : [])]);
      expect(ch12).not.toContain("data-customer");
      expect(ch13).toContain("data-line-how=\"\"");
      expect(ch13.indexOf("data-line-how")).toBeLessThan(ch13.indexOf("data-block=\"tip\""));
      expect(b!.input.line.areaFrom).toBe("낱말 표");
      expect(ch13).toContain(`data-line-area="${b!.input.line.area}"`);
      expect(ch13).toMatch(new RegExp(`근거 보기[\\s\\S]*>${r!.v.line!.area.name}<`));
      for (const x of r!.v.line!.area.bests) expect(ch13).toContain(`${r!.v.line!.area.bestLabel} ${x.month.label}(${x.month.term}부터)`);
      expect(ch13).not.toMatch(/data-line-chips|class="[^"]*\bchips\b/);
    });
    it("12장 카드: 「이 한 줄을 떠올리며 뽑은 카드」 · 영역 쪽으로 읽기 칩 · 칸은 영역 대응 칸(브리프)", () => {
      const ch12 = chapterOf(r!.html, 12);
      expect(ch12).toContain("이 한 줄을 떠올리며 뽑은 카드");
      expect(ch12).toContain(`${r!.v.line!.area.name} 쪽으로 읽기`);
      expect(br!.calc.line.cardField).toBe(AREA_CARD_FIELD[b!.input.line.area]);
    });
    it("11장: 그 영역 좋은 달이 든 분기에 한 줄 다시 부르기 — 화면 분기 = 브리프 분기 = 칸 글의 분기", () => {
      const q = r!.v.line!.recall;
      expect(q).toBe(br!.calc.line.recall?.quarter ?? null);
      expect(q).toBe(recallQuarterOf(r!.v.months.map(m => m.key), r!.v.line!.area.bestMonths));
      expect(q).not.toBeNull();
      const items = [...chapterOf(r!.html, 11).matchAll(/<label[^>]*class="[^"]*"([^>]*)>/g)].map(m => m[1].includes("data-recall"));
      expect(items.map((x, i) => (x ? i : -1)).filter(i => i >= 0)).toEqual([q]);
      expect(b!.slots.plan.quarters[q!].text).toContain("나의 한 줄");
    });
    it("만든 방법 · 뒷장: MBTI 문구는 입력한 MBTI가 있을 때만 그 유형으로(INT-5 — 쓰는 법이 MBTI를 쓴다 · MAT-3 #12 「시안은 MBTI를 쓰지 않음」 전제가 바뀜, 입력 없음은 int5.test) · 신년운 재료(올해 운 · 성향 · 나의 한 줄 — INT-2: 자미두수 더함)", () => {
      const ch14 = chapterOf(r!.html, 14), type = r!.v.how.lens.mbti.type!;
      expect(type).toBe(p === "P1" ? "ENFP" : "ISTJ");
      expect(ch14).toContain(`입력한 MBTI ${type}`);
      expect([...new Set([...ch14.matchAll(/(?<![A-Za-z])[EI][NS][FT][JP](?![A-Za-z])/g)].map(m => m[0]))]).toEqual([type]);
      expect(ch14).toContain("사주 · 자미두수 · 올해 운 · 23가지 성향과 나의 한 줄을 바탕으로 AI가 작성했습니다.");
    });
  });
}

describe.skipIf(!have("P1") || !existsSync(MAT31_SAMPLES.crisis.slots))("위기 한 줄 화면(표본, 로컬 .cache)", () => {
  const b = have("P1") ? load("P1") : null;
  const raw = existsSync(MAT31_SAMPLES.crisis.input) ? parseAnnualInput(readJson(MAT31_SAMPLES.crisis.input)) : null;
  const net = existsSync(MAT31_SAMPLES.crisis.input) ? readSafetyNetInput(MAT31_SAMPLES.crisis.input) : null;
  const sample = existsSync(MAT31_SAMPLES.crisis.slots) ? readJson<Pick<AnnualSlots, "line">>(MAT31_SAMPLES.crisis.slots) : null;
  it("주문서 입력은 위기로 막힘(code crisis — SELECT-03 §1) · 책 안 안전망은 7장 칸 null · 7장 검사 0", () => {
    expect(raw?.ok).toBe(false);
    expect(raw && !raw.ok ? raw.errors[0].code : null).toBe("crisis");
    expect(net?.line.crisis).toBe(true);
    expect(sample!.line).toBeNull();
    expect(mat31Sample("crisis").problems).toEqual([]);
    expect(mat31Sample("crisis").brief).toEqual([]);
  });
  it("12장: 한 줄 + 고정 안내 글이 카드보다 먼저(운세 답 · 결론 · 해 볼 것 · 근거 없음), 카드는 잇지 않고 「기다리는 동안 고른 한 장」, 11장 다시 부르기 없음", () => {
    const line = net!.line;
    const { html, v } = render(b!, line, { ...b!.slots, line: null });
    const ch12 = chapterOf(html, 12);
    expect(blocks(ch12)).toEqual(["quote", "lead", "text", "figure", "lead", "text", "share"]);
    const cardAt = ch12.indexOf("data-tarot"), guideAt = ch12.indexOf("data-crisis-guide");
    expect(guideAt).toBeGreaterThan(0);
    expect(guideAt).toBeLessThan(cardAt);
    const before = ch12.slice(0, cardAt), beforeText = before.replace(/<[^>]+>/g, "");
    for (const g of CRISIS_GUIDE) expect(beforeText).toContain(g);
    for (const n of ["109", "112", "119"]) expect(before).toContain(`href="tel:${n}"`);
    expect(before).not.toMatch(/시안 글/);
    // 운세 답 없음: 한 줄 답 칸 · 영역 · 해 볼 것 · 근거 보기 · 영역 쪽 읽기가 장 어디에도 없다.
    expect(ch12).not.toMatch(/data-line-area|data-line-note|data-block="tip"|해 볼 것|근거 보기|쪽으로 읽기/);
    expect(ch12).toContain("기다리는 동안 고른 한 장");
    expect(html).not.toContain('id="ch13"'); // R-2.1: 위기 한 줄이면 13장(나의 한 줄 · 응원)은 없다
    expect(chapterOf(html, 11)).not.toContain("data-recall");
    expect(v.line!.recall).toBeNull();
  });
});

describe.skipIf(!have("P2") || !existsSync(MAT31_SAMPLES.quiet.slots))("조용 영역 표본(민재 돈 소망, 로컬 .cache)", () => {
  it("영역은 돈 · 조용, 7장 검사 0 · 브리프 검사 0", () => {
    const x = mat31Sample("quiet");
    expect(x.input.line.area).toBe("money");
    expect(load("P2").fortune.areas.find(a => a.id === "money")!.level).toBe(0);
    expect(x.problems).toEqual([]);
    expect(x.brief).toEqual([]);
    expect(x.line).not.toBeNull();
  });
});
