// R-1.3 신년운 시안 시험: 리듬(그림 연속 0 · 해설 3문단 연속 0 · 그림 뒤 결론) · 예언 금지(02 §3.3) · 달 카드 되풀이(달 이름만 바뀐 문장 0) · 타로 22장 · 공유 두 곳 · 3D 자리 · 6장 성향 규칙.
import { existsSync, readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AnnualV2 } from "../../../../src/components/paid/v2/AnnualV2";
import { buildAnnualView, GROUP_FACETS, traitsOf, type AnnualBookLike } from "../../../../src/lib/paid/v2/annualView";
import { TAROT, TAROT_DRAW_VERSION, isTarotDraw, shownTarot, type TarotDraw } from "../../../../src/lib/paid/v2/tarot";
import { annualDraftList, annualTexts, checkAnnualSlots, checkMonthRepeat, checkProphecy, checkRhythm, maskMonth, type AnnualSlots, type BlockKind } from "../../../../src/lib/paid/v2/annualSlots";
import { DRAFT_WORDS } from "../../../../src/lib/paid/v2/slots";
import { READING_GUIDE } from "../../../../src/lib/paid/v2/guide";
import { parseAnnualInput } from "../../../../src/lib/paid/v2/annualInput";

const t = (text: string) => [{ path: "x", text }];

describe("예언 금지(02 §3.3)", () => {
  it("막는다: 날짜 못 박기 · 사건 확정 · 보장 · 공포 · 투자 · 의료 · 법률 지시 · 실존 인물", () => {
    for (const bad of [
      "3월 15일에 합격해요.", "올해 결혼해요.", "10월에 귀인을 만나게 돼요.", "반드시 돈이 들어와요.", "100% 맞아요.", "적중률이 높아요.",
      "큰 병이 올 수 있어요.", "사고가 나기 쉬워요.", "지금 안 하면 큰일 나요.", "이 주식 사세요.", "코인을 사 보세요.", "병원에 가 보세요.", "소송을 걸어 보세요.",
      "연예인처럼 빛나요.", "민지님도 그랬어요.", "김하늘 씨처럼 해 보세요.",
    ]) expect(checkProphecy(t(bad), "유나").length, bad).toBeGreaterThan(0);
  });
  it("허용한다: 운세 말투(02 §3.3 왼쪽 열) · 책 주인 이름 · 말솜씨 같은 낱말", () => {
    for (const ok of [
      "올해 기회 재물운이 들어와요.", "7월은 해 놓은 걸 보여 주기 좋은 달이에요.", "이직 생각이 들기 쉬운 해예요.", "하반기에 자리 제안이 오기 쉬워요.",
      "유나님에게는 이야기를 꺼낼 때 돈이 되는 해예요.", "도전·말솜씨운(상관)이 와요.", "선생님께 물어보기 좋은 달이에요.",
    ]) expect(checkProphecy(t(ok), "유나"), ok).toEqual([]);
  });
});

describe("달 카드 되풀이(달 이름만 바뀐 문장)", () => {
  it("달 · 해 · 절기 · 간지만 다른 문장은 같은 문장으로 본다", () => {
    expect(maskMonth("7월(소서부터) 정미월은 좋은 달이에요.")).toBe(maskMonth("8월(입추부터) 무신월은 좋은 달이에요."));
    expect(maskMonth("천간 정(丁)이 와요.")).toBe(maskMonth("천간 무(戊)이 와요."));
    expect(maskMonth("2028년 1월은 차분해요.")).toBe(maskMonth("3월은 차분해요."));
  });
  it("걸린다 · 안 걸린다", () => {
    const card = (line: string) => ({ line, body: "가. 나.", tip: "다." });
    expect(checkMonthRepeat({ m1: card("2월은 사람이 모이는 달이에요."), m2: card("3월은 사람이 모이는 달이에요.") }).length).toBeGreaterThan(0);
    expect(checkMonthRepeat({ m1: { line: "가.", body: "나. 다.", tip: "라." }, m2: { line: "마.", body: "바. 사.", tip: "아." } })).toEqual([]);
  });
});

describe("리듬(02 §4)", () => {
  const ch = (blocks: BlockKind[]) => [{ n: 3, blocks }];
  it("그림 둘 연달아 · 해설 셋 연달아 · 그림 뒤 결론 아님 → 걸린다", () => {
    expect(checkRhythm(ch(["figure", "figure", "lead"])).length).toBeGreaterThan(0);
    expect(checkRhythm(ch(["figure", "lead", "text", "text", "text"])).length).toBeGreaterThan(0);
    expect(checkRhythm(ch(["figure", "text"])).length).toBeGreaterThan(0);
  });
  it("그림 → 결론 → 해설 둘 → 그림 → 결론 → 해설 → 해 볼 것 → 통과", () => {
    expect(checkRhythm(ch(["figure", "lead", "text", "text", "figure", "lead", "text", "tip"]))).toEqual([]);
  });
});

describe("운명 카드 = 메이저 아르카나 22장(02 §7)", () => {
  const ROMAN = ["0", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV", "XVI", "XVII", "XVIII", "XIX", "XX", "XXI"];
  it("번호 0~21 · 로마 숫자 · 한국어 · 영어 이름 · 정 · 역 뜻 셋씩", () => {
    expect(TAROT.map(c => c.n)).toEqual([...Array(22).keys()]);
    expect(TAROT.map(c => c.roman)).toEqual(ROMAN);
    for (const c of TAROT) { expect(c.ko && c.en).toBeTruthy(); expect(c.upright.length).toBe(3); expect(c.reversed.length).toBe(3); }
    expect(TAROT[7].ko).toBe("전차");
    expect([TAROT[8].en, TAROT[11].en]).toEqual(["STRENGTH", "JUSTICE"]);
    expect(TAROT[17]).toMatchObject({ ko: "별", roman: "XVII", en: "THE STAR" });
  });
  it("뜻에는 공포 말이 없다(역방향은 「막힌 쪽 · 조심할 쪽」)", () => {
    const words = TAROT.flatMap(c => [...c.upright, ...c.reversed]).map(w => ({ path: "tarot", text: w }));
    expect(checkProphecy(words, "유나")).toEqual([]);
  });
  it("화면 값은 저장된 뽑기에서만 나온다(MAT-2a — 책 id 해시 씨앗 없음)", () => {
    const d: TarotDraw = { version: TAROT_DRAW_VERSION, n: 16, reversed: true, drawnAt: "2026-12-08T00:00:00.000Z", by: "test" };
    const x = shownTarot(d);
    expect([x.card.ko, x.card.roman, x.reversed, x.words]).toEqual(["탑", "XVI", true, TAROT[16].reversed]);
    expect(() => shownTarot({ ...d, n: 22 })).toThrow();
    expect(isTarotDraw({ ...d, version: "x" })).toBe(false);
    const view = readFileSync("src/lib/paid/v2/annualView.ts", "utf8");
    expect(view).not.toMatch(/tarotOf|:tarot`|hash32\(`\$\{book/);
  });
});

describe("6장 성향 셋 · 「이 책 읽는 법」 고정 글", () => {
  it("GROUP_FACETS는 timeline.ts 표와 같다", () => {
    const src = readFileSync("src/lib/paid/products/timeline.ts", "utf8");
    const lit = /const GROUP_FACETS[^=]*=\s*(\{[^;]*\});/.exec(src)?.[1];
    expect(lit).toBeDefined();
    expect(JSON.parse(lit!.replace(/(\w+):/g, '"$1":'))).toEqual(GROUP_FACETS);
  });
  it("천간 묶음에서 뚜렷한 둘 + 지지 묶음에서 하나, 균형(41~59%)은 뺀다", () => {
    const rows = [{ facet: "emo" as const, me: 53, friend: 78 }, { facet: "imag" as const, me: 93, friend: 84 }, { facet: "mood" as const, me: 80, friend: 84 }, { facet: "gain" as const, me: 80, friend: null }, { facet: "guard" as const, me: 40, friend: null }, { facet: "plan" as const, me: 20, friend: 11 }];
    expect(traitsOf(rows, "食神", "偏財").map(x => [x.facet, x.me, x.friend])).toEqual([["imag", 93, 84], ["mood", 80, 84], ["gain", 80, null]]);
    expect(traitsOf(rows, "偏財", "食神").map(x => [x.facet, x.desc, x.me, x.friend])).toEqual([["gain", "더 나아질 기회를 쫓음", 80, null], ["plan", "흐름 따라", 80, 89], ["imag", "상상과 감성", 93, 84]]);
    // 근거 줄은 운 이름 + 십성 한 번(02 §3.2) — 「묶음」 같은 코드 안 말은 화면에 쓰지 않는다.
    expect(traitsOf(rows, "食神", "偏財").map(x => x.from)).toEqual(["올해 재능·표현운(식신)", "올해 재능·표현운(식신)", "올해 기회 재물운(편재)"]);
  });
  it("고정 글은 시안 설명 말 · 예언 금지 말이 없다", () => {
    const texts = [...READING_GUIDE.terms.map(x => x.text), ...READING_GUIDE.figures.map(x => x.text)];
    for (const x of texts) for (const re of DRAFT_WORDS) expect(re.test(x), x).toBe(false);
    expect(checkProphecy(texts.map(text => ({ path: "guide", text })), "유나")).toEqual([]);
  });
});

/** MAT-3.1부터 칸 v2(7장 나의 한 줄) 시안 칸 · 입력을 그린다. */
const BOOK = ".cache/paid/reader/r13-annual-P1-2027.json", SLOTS = ".cache/paid/v2/mat31-annual-P1-2027-slots.json", INPUT = ".cache/paid/v2/mat31-annual-P1-2027-input.json";
describe.skipIf(![BOOK, SLOTS, INPUT].every(f => existsSync(f)))("그린 신년운(유나 2027, 로컬 .cache)", () => {
  const book = existsSync(BOOK) ? (JSON.parse(readFileSync(BOOK, "utf8")) as AnnualBookLike) : null;
  const slots = existsSync(SLOTS) ? (JSON.parse(readFileSync(SLOTS, "utf8")) as AnnualSlots) : null;
  const input = existsSync(INPUT) ? parseAnnualInput(JSON.parse(readFileSync(INPUT, "utf8"))) : null;
  /** 시험은 고정 뽑기를 넣는다(개발 화면은 .cache의 저장된 뽑기 — 아래 시험이 꼴만 본다). */
  const DRAW: TarotDraw = { version: TAROT_DRAW_VERSION, n: 4, reversed: false, drawnAt: "2026-12-08T00:00:00.000Z", by: "test" };
  const v = book && slots && input?.ok ? buildAnnualView(book, slots, DRAW, input.input.line) : null;
  const html = v ? renderToStaticMarkup(createElement(AnnualV2, { v })) : "";
  /** 장 n의 HTML 조각: id="chN"부터 다음 장 앞까지. */
  const chapterHtml = (n: number) => { const a = html.indexOf(`id="ch${n}"`), b = html.indexOf(`id="ch${n + 1}"`); return html.slice(a, b < 0 ? undefined : b); };
  const blocksOf = (n: number) => [...chapterHtml(n).matchAll(/data-block="(\w+)"/g)].map(x => x[1] as BlockKind);
  const count = (re: RegExp) => html.match(re)?.length ?? 0;

  it("칸 검사 0건: 길이 · 시안 설명 말 · 예언 금지 · 달 카드 되풀이", () => expect(checkAnnualSlots(slots!, v!.callName)).toEqual([]));
  it("장 0~10이 02 §5 차례로 있다 · 목차 칩 10", () => {
    for (let n = 0; n <= 10; n++) expect(html.includes(`id="ch${n}"`), `ch${n}`).toBe(true);
    expect(count(/data-nav="/g)).toBe(10);
  });
  it("리듬: 모든 장에서 그림 연속 0 · 해설 3문단 연속 0 · 그림 뒤 결론 한 줄", () => {
    const chapters = Array.from({ length: 11 }, (_, n) => ({ n, blocks: blocksOf(n) }));
    expect(chapters.every(c => c.blocks.length > 0)).toBe(true);
    expect(checkRhythm(chapters)).toEqual([]);
  });
  it("공유는 두 곳뿐(운명 카드 · 뒷장 대표 카드) — 단추마다 자기 공유 카드(팝오버)를 연다(MAT-3.2)", () => {
    expect([...html.matchAll(/data-share="(\w+)"/g)].map(x => x[1])).toEqual(["fate", "back"]);
    expect(count(/공유/g)).toBe(2);
    expect([...html.matchAll(/data-share="\w+"[^>]*popoverTarget="([\w-]+)"|popoverTarget="([\w-]+)"[^>]*data-share=/gi)].map(x => x[1] ?? x[2])).toEqual(["share-fate", "share-back"]);
    expect([...html.matchAll(/<div id="(share-\w+)" popover="auto"[^>]*data-share-sheet="(\w+)"/g)].map(x => `${x[1]}:${x[2]}`)).toEqual(["share-fate:fate", "share-back:back"]);
  });
  it("신년운은 3D 없음(MAT-3.2 — 표지 WebGL 하나만): 장면 표시 · 3D 표시 · 책 캔버스 0, 기둥 넷 · 고리(성향 수)는 2D", () => {
    expect(count(/data-scene=/g)).toBe(0);
    expect(count(/data-gl=/g)).toBe(0);
    expect(count(/id="book-gl"/g)).toBe(0);
    expect(count(/data-pillar="/g)).toBe(4);
    expect(count(/data-ring="/g)).toBe(v!.traits.length);
    expect(count(/data-cover="y2027"/g)).toBe(1);
  });
  it("영역 카드 6 · 달 카드 13(시작 절기 표시) · 히트맵 13 × 6", () => {
    expect(count(/data-area="/g)).toBe(6);
    expect(count(/data-month="/g)).toBe(13);
    for (const mo of v!.months) expect(chapterHtml(5).includes(`${mo.term}부터`), mo.label).toBe(true);
    expect(v!.heat.rows.length * v!.heat.cols.length).toBe(78);
  });
  it("모든 칸에 「시안 글」 표시 — 영역 · 달 카드마다 하나, 글 칸이 있는 장마다 하나 이상", () => {
    for (const k of ["area", "month"]) {
      const cards = [...html.matchAll(new RegExp(`<article[^>]*data-${k}="[^"]+"[\\s\\S]*?</article>`, "g"))].map(x => x[0]);
      expect(cards.every(c => c.includes(">시안 글<")), k).toBe(true);
    }
    for (const n of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]) expect(chapterHtml(n).includes(">시안 글<"), `ch${n}`).toBe(true);
    // MAT-3.1: 7장 한 줄은 주문서 입력(시안 입력 파일)이라 「예시 고민」 표시는 없다 — 생성 글(line.*)만 「시안 글」.
    expect(count(/예시 고민</g)).toBe(0);
    expect(annualDraftList(slots!).length).toBeGreaterThan(30);
  });
  it("만든 방법은 니다체 · 기준일(발행일) · 규칙표(운 이름 15)", () => {
    const made = chapterHtml(10).replace(/<[^>]+>/g, " ");
    expect(made).toMatch(/규칙표로 계산한 값입니다/);
    expect(made).toContain(`${v!.asOf} 기준으로 만들었습니다`);
    expect(made).not.toMatch(/(해요|예요|이에요)[.\s]/);
    expect(v!.rules.signals.length).toBe(15);
  });
  it("운명 카드 = 넣은 뽑기 그대로 · 개발 화면의 저장된 뽑기 파일은 꼴이 맞다", () => {
    expect([v!.tarot.card.ko, v!.tarot.reversed]).toEqual(["황제", false]);
    const TAROT_FILE = ".cache/paid/v2/r13-annual-P1-2027-tarot.json";
    if (existsSync(TAROT_FILE)) expect(isTarotDraw(JSON.parse(readFileSync(TAROT_FILE, "utf8")))).toBe(true);
  });
  it("세기 말은 은은 · 보통 · 뚜렷, 변화 영역 카드는 「움직임이 큰 달」", () => {
    const areas = chapterHtml(4).replace(/<[^>]+>/g, " ");
    expect(areas).not.toMatch(/세기 약|\b약\b/);
    expect(areas).toMatch(/움직임이 큰 달 · /);
    expect(html).toMatch(/aria-label="세기 (은은|보통|뚜렷)"/);
  });
  it("MAT-2a.1 화면: 영역 기준표(만든 방법 · 읽는 법), 조용 칸, 비긴 달은 모두 · MAT-3: 신년운에 없는 확신도는 읽는 법에서도 뺀다", () => {
    const text = html.replace(/<[^>]+>/g, " ");
    expect(text).not.toMatch(/확신도|●●●● 강|●●○○ 약/);
    for (const [, , cuts] of v!.rules.areas) { expect(chapterHtml(10)).toContain(cuts); expect(chapterHtml(2)).toContain(cuts); }
    expect(chapterHtml(2)).toContain(READING_GUIDE.area.quiet);
    expect(text).not.toMatch(/세기 없음/);
    const quiet = v!.heat.rows.flatMap(r => r.cells).filter(c => c.level === 0).length;
    expect(quiet).toBeGreaterThan(0);
    expect(count(/aria-label="[^"]* 조용"/g)).toBe(quiet);
    const tied = v!.areas.filter(a => a.bests.length > 1).length + (v!.best.length > 1 ? 1 : 0) + (v!.rest.length > 1 ? 1 : 0);
    expect(tied).toBeGreaterThan(0);
    expect(count(/점수가 같아 모두 적었습니다/g)).toBe(tied); // INT-1: 코드 값 선언은 니다체(annualFixed CODE_LINES)
  });
  it("달 표 대조 0건 · 6장 성향 = 상상 · 분위기 · 얻기", () => {
    expect(v!.factsProblems).toEqual([]);
    expect(v!.traits.map(x => x.facet)).toEqual(["imag", "mood", "gain"]);
  });
  it("글 분량(공백 포함) 4,000~6,500자 · 해요체(니다체 문장 0)", () => {
    const all = annualTexts(slots!).map(x => x.text).join("");
    expect([...all].length).toBeGreaterThan(4000);
    expect([...all].length).toBeLessThan(6500);
    expect(annualTexts(slots!).filter(x => /니다[.\s]?$/.test(x.text.trim()))).toEqual([]);
  });
});
