// LAY-1 시험(INTERP-01 판 2.1 §3 · §8 · §9): 신년 v2 본문 틀 — 카드 상자 → 소제목 + 글, 시각 자료는 장마다 1개까지.
//  · 순수: 장 표(가장 긴 꼴 · 그리지 않는 칸 · 시각 자료 안 칸 · 화면 번호) · 굵게 자리(chapterBold) · 점 기호 경고 · 시각 자료 수 · 소제목 비율.
//  · 그린 화면(로컬 .cache 유나 — 없으면 건너뜀): 갈래 = 친구 답 있음 / 없음 · 한 줄 있음 / 없음 / 위기.
//    장마다 시각 자료 ≤ 1 · 그리는 칸 글은 표의 그 장에만 · 굵게는 장마다 운 이름 첫 자리 4곳까지 · 위기면 안내 글이 카드보다 먼저, 운세 답 없음.
import { existsSync, readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AnnualV2 } from "../../../../src/components/paid/v2/AnnualV2";
import { buildAnnualView, type AnnualBookLike, type AnnualView } from "../../../../src/lib/paid/v2/annualView";
import { annualTexts, type AnnualSlots } from "../../../../src/lib/paid/v2/annualSlots";
import { parseAnnualInput } from "../../../../src/lib/paid/v2/annualInput";
import { isTarotDraw, type TarotDraw } from "../../../../src/lib/paid/v2/tarot";
import { BOLD_CAP, LUCK_NAMES, MUTAGEN_KO, annualBoldPlan, chapterBold, emphasisParts, luckNamesIn, stripEmphasis } from "../../../../src/lib/paid/v2/emphasis";
import {
  ANNUAL_CHAPTERS, ANNUAL_NAV, ANNUAL_UNSHOWN, annualChapterOf, annualOrderOf, annualReadingOrder, isAnnualInVisual, visibleNo,
} from "../../../../src/lib/paid/v2/sections";
import { SHARE_KIND, VISUAL_MAX, chapterShare, checkInterpAnnual, visualProblems } from "../../../../src/lib/paid/v2/interpRules";
import { NOTICE_LINES, USE_LINES } from "../../../../src/lib/paid/v2/annualFixed";
import { CRISIS_GUIDE } from "../../../../src/lib/paid/v2/annualInput";
import { MAT31_BOOKS, readMyeongri, readSafetyNetInput, readZiwei } from "../../../../tools/paid/v2-brief";
import { MAT31_SAMPLES } from "../../../../tools/paid/v2-mat31-check";

describe("장 표 · 칸 자리(sections.ts 판 2.2 — INT-2)", () => {
  it("마디가 가장 긴 꼴이 이긴다: 해 볼 것은 마무리 장으로, 나머지는 풀이 장에", () => {
    // INT-5: 10장 해 볼 것(옛 areas.*.tip · flow.tip · traits.tip)은 쓰는 법 칸(use.*)으로 — 같은 풀이 칸 → 마무리 칸 짝.
    expect([annualChapterOf("areas.money.lead")?.n, annualChapterOf("use.areas.money.text")?.n]).toEqual([5, 10]);
    expect([annualChapterOf("ziwei.lead.text")?.n, annualChapterOf("ziwei.stars.gi.body")?.n]).toEqual([3, 3]);
    expect([annualChapterOf("months.cards.m2.line")?.n, annualChapterOf("months.cards.m2.tip")?.n]).toEqual([6, 11]);
    expect([annualChapterOf("months.cards.m9.body")?.n, annualChapterOf("months.cards.m9.tip")?.n]).toEqual([8, 11]);
    expect([annualChapterOf("flow.steps.fill.body")?.n, annualChapterOf("use.year.text")?.n]).toEqual([2, 10]); // INT-3: 2장 칸 = 해석 사슬 단계(flow.steps.*)
    expect([annualChapterOf("traits.items.imag.body")?.n, annualChapterOf("use.self.text")?.n]).toEqual([9, 10]);
    expect([annualChapterOf("ziwei.stars.gi.mine")?.n, annualChapterOf("line.how")?.n, annualChapterOf("line.star")?.n]).toEqual([3, 13, 13]); // R-2.1: 나의 한 줄은 13장
  });
  it("그리는 장 번호(kicker · 목차)는 1부터 차례대로 — 표지 · 그리지 않는 장(4 · 7 타로 자리)은 번호 없음", () => {
    expect(ANNUAL_NAV.map(c => [c.n, visibleNo(c.n)])).toEqual([[1, 1], [2, 2], [3, 3], [5, 4], [6, 5], [8, 6], [9, 7], [10, 8], [11, 9], [12, 10], [13, 11], [14, 12]]);
    for (const n of [0, 4, 7, 15]) expect(visibleNo(n), `ch${n}`).toBeNull();
  });
  it("시각 자료(목록) 안 칸 = 영역 쓰는 법(INT-5 use.areas — 옛 영역 해 볼 것) · 달 해 볼 것 · 분기 계획 — 굵게 자리를 두지 않는다", () => {
    for (const p of ["use.areas.work.text", "months.cards.m0.tip", "plan.quarters.2.text"]) expect(isAnnualInVisual(p), p).toBe(true);
    for (const p of ["use.year.text", "use.self.text", "line.tip", "line.how", "plan.lead.text", "areas.work.body"]) expect(isAnnualInVisual(p), p).toBe(false);
  });
});

describe("굵게 자리(chapterBold — 화면과 검사가 같은 함수)", () => {
  it("운 이름표는 fortune.ts LUCKS 15개 그대로 · 긴 이름이 먼저(「변화·이동운」 안 「이동운」은 따로 세지 않는다)", () => {
    expect(LUCK_NAMES.length).toBe(15);
    expect(luckNamesIn("변화·이동운과 이동운, 그리고 귀인운")).toEqual(["변화·이동운", "이동운", "귀인운"]);
    expect(luckNamesIn("재물운이 와요. 기회 재물운이 와요.")).toEqual(["기회 재물운"]);
  });
  it("장마다 처음 나오는 운 이름만 굵게 — 같은 이름 두 번째부터 · 다음 블록에서도 보통 글자", () => {
    const out = chapterBold(["재능·표현운이 와요. 재능·표현운은 만드는 힘이에요.", "재능·표현운과 기회 재물운이 같이 와요."]);
    expect(out.flat().filter(p => p.k === "bold").map(p => p.s)).toEqual(["재능·표현운", "기회 재물운"]);
  });
  it(`장마다 ${BOLD_CAP}곳까지(칸에 이미 있는 「**」 포함) · 「**」 안 이름은 나온 것으로 친다`, () => {
    const six = "재능·표현운 · 도전·말솜씨운 · 안정 재물운 · 기회 재물운 · 자리·명예운 · 큰일·압박운이 와요.";
    expect(chapterBold([six]).flat().filter(p => p.k === "bold").length).toBe(BOLD_CAP);
    const pre = chapterBold(["**올해 큰 판**에 **재능·표현운**이 와요.", "재능·표현운 · 안정 재물운 · 기회 재물운 · 자리·명예운이 와요."]);
    expect(pre.flat().filter(p => p.k === "bold").map(p => p.s)).toEqual(["올해 큰 판", "재능·표현운", "안정 재물운", "기회 재물운"]);
  });
  it("글 자체는 바꾸지 않는다(표기를 뺀 글이 같다) · 밑줄 표기는 그대로", () => {
    const ts = ["__유나에게는 일 자리라__ 재능·표현운이 와요.", "변화·이동운은 비우는 힘이에요."];
    const out = chapterBold(ts);
    expect(out.map(ps => ps.map(p => p.s).join(""))).toEqual(ts.map(stripEmphasis));
    expect(out[0][0]).toEqual(emphasisParts(ts[0])[0]);
  });
  it("annualBoldPlan(화면 · 검사 한 함수): 표지 · 만든 방법 · 시각 자료 안 칸 · 그리지 않는 칸 · 무리 차례 밖 칸은 굵게 자리가 아니다", () => {
    const plan = annualBoldPlan([
      { path: "cover.line", text: "재능·표현운의 해" }, { path: "back.title", text: "기회 재물운" }, { path: "use.areas.work.text", text: "귀인운에 기대요." },
      { path: "glance.lead.text", text: "인연·계약운이 와요." }, { path: "glance.lucks.zzz.text", text: "이동운이 와요." },
      { path: "glance.lucks.talent.text", text: "재능·표현운이 와요." }, { path: "glance.comfort.text", text: "재능·표현운은 또 와요." },
    ], { "glance.lucks": ["talent"], areas: ["work"], "traits.items": [], "months.cards": [] });
    expect([...plan.keys()]).toEqual(["glance.lucks.talent.text", "glance.comfort.text"]);
    expect([...plan.values()].map(b => [b.ch, b.parts.filter(p => p.k === "bold").map(p => p.s)])).toEqual([[1, ["재능·표현운"]], [1, []]]);
  });
  it("검사 굵게 수 = 화면 굵게(같은 차례 · 시각 자료 안 칸 뺌)", () => {
    const r = checkInterpAnnual({ texts: [
      { path: "areas.work.lead", text: "재능·표현운이 와요." }, { path: "use.areas.work.text", text: "기회 재물운으로 적어 두세요." },
      { path: "areas.money.lead", text: "재능·표현운 · 안정 재물운이 와요." },
    ], callName: "유나", isFixedSlot: () => false, order: { "glance.lucks": [], areas: ["work", "money"], "traits.items": [], "months.cards": [] } });
    expect(r.chapters.find(c => c.n === 5)!.bold).toBe(2);
    expect(r.chapters.find(c => c.n === 10)!.bold).toBe(0);
  });
});

describe("검사 · 측정(LAY-1)", () => {
  it("생성 글 안 점 기호(●○) → 오류(R-2.1 — 작가 지시에도 있음) · 고정 글은 보지 않는다", () => {
    const r = checkInterpAnnual({ texts: [{ path: "areas.work.lead", text: "일·학업은 은은(●○○)해요." }, { path: "back.end", text: "●●●" }], callName: "유나", isFixedSlot: p => p.startsWith("back.") });
    expect(r.problems.filter(p => p.rule === "글 안 점 기호").map(p => [p.grade, p.path])).toEqual([["오류", "areas.work.lead"]]);
    expect(r.chapters.find(c => c.n === 5)!.dots).toBe(1);
  });
  it(`장마다 본문 시각 자료 ${VISUAL_MAX}개까지 — 넘으면 오류(표지는 보지 않는다)`, () => {
    expect(visualProblems([{ n: 0, visuals: 3 }, { n: 4, visuals: 1 }, { n: 6, visuals: 2 }]).map(p => [p.grade, p.ch])).toEqual([["오류", 6]]);
    const r = checkInterpAnnual({ texts: [], callName: "유나", isFixedSlot: () => false, visuals: { 1: 1, 6: 2 } });
    expect(r.problems.filter(p => p.group === "시각 자료").map(p => p.ch)).toEqual([6]);
    expect(r.chapters.find(c => c.n === 6)!.visuals).toBe(2);
  });
  it("소제목(data-block sub)은 내용 분모에는 넣고 글 분자에는 넣지 않는다", () => {
    expect(SHARE_KIND.sub).toBe("소제목");
    const r = chapterShare({ n: 4, section: "풀이", h: 1000, blocks: [{ kind: "소제목", h: 100 }, { kind: "글", h: 600 }, { kind: "그림", h: 200 }] });
    expect(r.text).toBe(0.6);
    expect(r.ofContent).toBe(0.667); // 600 ÷ (100 + 600 + 200)
  });
});

/** 그린 화면 — 유나 시안(.cache). */
const have = Object.values(MAT31_BOOKS.P1).every(f => existsSync(f)) && existsSync(MAT31_SAMPLES.crisis.input);
const readJson = <X,>(p: string): X => JSON.parse(readFileSync(p, "utf8")) as X;
describe.skipIf(!have)("그린 화면 갈래(유나 시안 — 로컬 .cache)", () => {
  const f = MAT31_BOOKS.P1;
  const book = have ? readJson<AnnualBookLike>(f.book) : null, slots = have ? readJson<AnnualSlots>(f.slots) : null, tarot = have ? readJson<TarotDraw>(f.tarot) : null;
  const input = have ? parseAnnualInput(readJson(f.input)) : null, ziwei = have ? readZiwei(f.ziwei) : null, myeongri = have ? readMyeongri(f.myeongri) : null;
  const base = book && slots && tarot && isTarotDraw(tarot) && input?.ok && ziwei && myeongri ? buildAnnualView(book, slots, tarot, input.input.line, ziwei, myeongri) : null;
  const noFriends = (v: AnnualView): AnnualView => ({ ...v, traits: v.traits.map(t => ({ ...t, friend: null })) });
  const views: Readonly<Record<string, AnnualView>> = base && book && slots && tarot && ziwei && myeongri ? {
    "친구 있음 · 한 줄 있음": base,
    "친구 없음 · 한 줄 있음": noFriends(base),
    "한 줄 없음": buildAnnualView(book, { ...slots, line: null }, tarot, null, ziwei, myeongri),
    "위기 한 줄": buildAnnualView(book, { ...slots, line: null }, tarot, readSafetyNetInput(MAT31_SAMPLES.crisis.input).line, ziwei, myeongri),
  } : {};
  const html = (v: AnnualView) => renderToStaticMarkup(createElement(AnnualV2, { v }));
  const chapterHtml = (h: string, n: number) => { const a = h.indexOf(`id="ch${n}"`); if (a < 0) return ""; const b = h.indexOf(`id="ch`, a + 1); return h.slice(a, b < 0 ? undefined : b); };
  const plain = (h: string) => h.replace(/<[^>]+>/g, "").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  /** 본문 시각 자료 = data-block figure · list(타로 카드 블록 뺌) — int1-ratio DOM 측정과 같은 기준. 정적 HTML이라 겹친 블록도 센다(더 엄격). */
  const visualsOf = (ch: string) => [...ch.matchAll(/<[^>]*data-block="(?:figure|list)"[^>]*>/g)].filter(m => !/data-tarot/.test(m[0])).length;
  const DRAWN = ANNUAL_CHAPTERS.filter(c => c.drawn).map(c => c.n);

  for (const [name, v] of Object.entries(views)) {
    describe(name, () => {
      const h = html(v);
      it("장마다 본문 시각 자료 1개까지(표지 · 타로 카드 뺌) — 장 차례대로 수가 정해져 있다", () => {
        const rows = DRAWN.map(n => ({ n, visuals: visualsOf(chapterHtml(h, n)) }));
        expect(visualProblems(rows)).toEqual([]);
        const friends = v.traits.some(t => t.friend !== null);
        // INT-2: 3장 네 별 표는 출생 시간이 있을 때만(시간 없음 — 시각 자료 0).
        expect(Object.fromEntries(rows.filter(r => r.n > 0).map(r => [r.n, r.visuals]))).toEqual({ 1: 1, 2: 1, 3: v.ziwei.hasChart ? 1 : 0, 5: 1, 6: 1, 8: 0, 9: friends ? 1 : 0, 10: 1, 11: 1, 12: 0, 13: 0, 14: 1 }); // R-2.1: 12 답의 카드 · 13 나의 한 줄(위기면 장이 없어 0) · 14 만든 방법
      });
      it("그리는 칸 글은 장 표가 정한 그 장에 나온다 · 그리지 않는 칸(R-2)은 화면에 없다", () => {
        const S = v.slots, texts = annualTexts(S).filter(t => !/^(cover|back)\./.test(t.path));
        const placed = annualReadingOrder(texts, annualOrderOf(v)).filter(t => t.shown && t.text.trim());
        expect(placed.length).toBeGreaterThan(40);
        const byCh = new Map(DRAWN.map(n => [n, plain(chapterHtml(h, n))]));
        for (const t of placed) {
          const where = DRAWN.filter(n => byCh.get(n)!.includes(stripEmphasis(t.text)));
          expect(where, t.path).toEqual([t.ch.n]);
        }
        for (const t of annualTexts(S).filter(t => ANNUAL_UNSHOWN.some(u => t.path.startsWith(`${u}.`)))) expect(plain(h).includes(stripEmphasis(t.text)), t.path).toBe(false);
      });
      it(`굵게: 장마다 ${BOLD_CAP}곳까지 · 운 이름 정확 일치 · 같은 이름은 장마다 한 번 · 시각 자료 · 소제목 · 결론 줄 CSS 굵게 없음`, () => {
        for (const n of DRAWN.filter(n => n > 0 && n < 14)) {
          const ch = chapterHtml(h, n), strong = [...ch.matchAll(/<strong>([^<]+)<\/strong>/g)].map(m => m[1]);
          expect(strong.length, `ch${n}`).toBeLessThanOrEqual(BOLD_CAP);
          expect(new Set(strong).size, `ch${n}`).toBe(strong.length);
          // INT-2: 3장(올해 네 별)의 이름은 사화 넷(emphasis MUTAGEN_KO), 다른 장은 운 이름.
          for (const s of strong) expect((n === 3 ? MUTAGEN_KO.includes(s) : LUCK_NAMES.includes(s)) || JSON.stringify(v.slots).includes(`**${s}**`), `ch${n} ${s}`).toBe(true);
          for (const blk of ch.matchAll(/<(section|div)[^>]*data-block="(?:figure|list|sub)"[\s\S]*?<\/\1>/g)) expect(blk[0], `ch${n}`).not.toContain("<strong>");
        }
        expect(h).not.toMatch(/class="[^"]*_lead_[0-9a-z]+/); // 옛 결론 줄 굵은 클래스(.lead — 종합 BookV2는 그대로 씀)
      });
      it("영역 · 달 · 성향: 소제목 + 글(칩 · 상자 · 해 볼 것 없음), 근거 보기는 장마다 하나", () => {
        for (const n of [5, 6, 8]) {
          const ch = chapterHtml(h, n);
          expect(ch, `ch${n}`).not.toMatch(/data-block="tip"|<article|class="[^"]*_chips?_/);
          expect(ch.match(/근거 보기/g)?.length ?? 0, `ch${n}`).toBe(1);
        }
        // 무리마다 첫 블록이 소제목, 그다음이 글 문단(R-2.2: 달은 소제목 → 달 카드 제목 줄(lead) → 해설 — 제목 줄만 본문과 뗌, 모양은 LAY-2).
        for (const [n, k, want] of [[5, "area", 6], [6, "month", 6], [8, "month", 7]] as const) {
          const ch = chapterHtml(h, n), title = k === "month" ? `<p[^>]*data-block="lead">[^<]*(?:<[^p/][\\s\\S]*?)?</p>` : "";
          expect(ch.match(new RegExp(`data-${k}="`, "g"))?.length, `ch${n}`).toBe(want);
          expect(ch.match(new RegExp(`data-${k}="[^"]+"><div[^>]*data-block="sub">[\\s\\S]*?</div>${title}<p[^>]*data-block="text"`, "g"))?.length, `ch${n}`).toBe(want);
        }
        expect(chapterHtml(h, 10)).toContain(USE_LINES.head);
      });
    });
  }

  it("한 줄 없음: 12장은 카드만 · 13장(나의 한 줄)은 고지 한 줄(한 줄 답 · 다시 부르기 없음 — R-2.1)", () => {
    const h = html(views["한 줄 없음"]!), ch12 = chapterHtml(h, 12), ch13 = chapterHtml(h, 13);
    expect(plain(ch12)).not.toContain(NOTICE_LINES.noLine);
    expect(plain(ch13)).toContain(NOTICE_LINES.noLine);
    for (const ch of [ch12, ch13]) expect(ch).not.toMatch(/data-customer|data-line-area|data-block="tip"|쪽으로 읽기/);
    expect(chapterHtml(h, 11)).not.toContain("data-recall");
  });
  it("위기 한 줄: 안내 글(전화 연결 그대로)이 카드보다 먼저 · 카드는 「기다리는 동안 고른 한 장」 · 운세 답 없음", () => {
    const h = html(views["위기 한 줄"]!), ch12 = chapterHtml(h, 12);
    const guideAt = ch12.indexOf("data-crisis-guide"), cardAt = ch12.indexOf("data-tarot");
    expect(guideAt).toBeGreaterThan(0);
    expect(guideAt).toBeLessThan(cardAt);
    for (const g of CRISIS_GUIDE) expect(plain(ch12.slice(0, cardAt))).toContain(g);
    for (const n of ["109", "112", "119"]) expect(ch12.slice(0, cardAt)).toContain(`href="tel:${n}"`);
    expect(ch12).toContain("기다리는 동안 고른 한 장");
    expect(h).not.toContain('id="ch13"'); // R-2.1: 위기 한 줄이면 나의 한 줄 장(13)은 없다(응원 한 줄 없음)
    expect(ch12).not.toMatch(/data-line-area|data-line-note|data-block="tip"|해 볼 것|근거 보기|쪽으로 읽기/);
    // 운세 답 칸(line.*)은 비어 있고, 생성 글 한 줄 답이 화면 어디에도 없다.
    expect(views["위기 한 줄"]!.slots.line).toBeNull();
    for (const t of slots!.line ? [slots!.line.lead, slots!.line.body, slots!.line.tip] : []) expect(plain(h).includes(stripEmphasis(t))).toBe(false);
  });
  it("친구 답 없음: 9장은 비교표 없이 글만 · 친구 답 있음: 「성향 · 나 · 친구들」 표 하나", () => {
    expect(chapterHtml(html(views["친구 없음 · 한 줄 있음"]!), 9)).not.toMatch(/data-trait-table|data-block="figure"/);
    const ch9 = chapterHtml(html(views["친구 있음 · 한 줄 있음"]!), 9);
    expect(ch9.match(/data-trait-table=""/g)?.length).toBe(1);
    expect(plain(ch9)).toMatch(/성향나친구들/);
  });
});
