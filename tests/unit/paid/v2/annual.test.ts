// R-1.3 신년운 시안 시험: 리듬(그림 연속 0 · 해설 3문단 연속 0 · 그림 뒤 글 · 소제목 뒤 글 — LAY-1) · 예언 금지(02 §3.3) · 달 카드 되풀이(달 이름만 바뀐 문장 0) · 타로 22장 · 공유 두 곳 · 3D 자리 · 성향 규칙.
// LAY-1: 차례 v2(sections.ts — 보이는 장 0 · 1 · 2 · 4 · 6 · 8 · 9 · 10 · 11 · 12 · 13). 장 HTML은 id="chN"부터 다음 장 앞까지.
import { existsSync, readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AnnualV2 } from "../../../../src/components/paid/v2/AnnualV2";
import { buildAnnualView, GROUP_FACETS, traitsOf, type AnnualBookLike } from "../../../../src/lib/paid/v2/annualView";
import { TAROT, TAROT_DRAW_VERSION, isTarotDraw, shownTarot, type TarotDraw } from "../../../../src/lib/paid/v2/tarot";
import { ANNUAL_STEPS, annualDraftList, annualTexts, checkAnnualSlots, checkMonthRepeat, checkProphecy, checkRhythm, maskMonth, type AnnualSlots, type BlockKind } from "../../../../src/lib/paid/v2/annualSlots";
import { DRAFT_WORDS } from "../../../../src/lib/paid/v2/slots";
import { READING_GUIDE } from "../../../../src/lib/paid/v2/guide";
import { USE_LINES } from "../../../../src/lib/paid/v2/annualFixed";
import { ANNUAL_CHAPTERS } from "../../../../src/lib/paid/v2/sections";
import { parseAnnualInput } from "../../../../src/lib/paid/v2/annualInput";
import { isAnnualZiwei, type AnnualZiwei } from "../../../../src/lib/paid/v2/ziwei";
import { isAnnualMyeongri, type AnnualMyeongri } from "../../../../src/lib/paid/v2/myeongri";
import { isPrincipleSlot } from "../../../../src/lib/paid/v2/interpRules";
import { isCrossPath } from "../../../../src/lib/paid/v2/cross";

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

describe("리듬(02 §4 · LAY-1)", () => {
  const ch = (blocks: BlockKind[]) => [{ n: 3, blocks }];
  it("그림 둘 연달아 · 해설 셋 연달아 · 그림 뒤 글 아님 · 소제목 뒤 글 아님 → 걸린다", () => {
    expect(checkRhythm(ch(["figure", "figure", "lead"])).length).toBeGreaterThan(0);
    expect(checkRhythm(ch(["figure", "lead", "text", "text", "text"])).length).toBeGreaterThan(0);
    for (const next of ["list", "tip", "share", "quote"] as const) expect(checkRhythm(ch(["figure", next])).length, next).toBeGreaterThan(0);
    expect(checkRhythm(ch(["lead", "sub", "figure"])).length).toBeGreaterThan(0);
    expect(checkRhythm(ch(["lead", "sub", "sub", "text"])).length).toBeGreaterThan(0);
    expect(checkRhythm(ch(["text", "sub"])).length).toBeGreaterThan(0);
  });
  it("그림 → 결론 → 해설 둘 → 그림 → 소제목 → 해설 → 소제목 → 해설 → 해 볼 것 → 통과 · 그림 → 해설 → 결론도 통과(LAY-1)", () => {
    expect(checkRhythm(ch(["figure", "lead", "text", "text", "figure", "sub", "text", "sub", "text", "tip"]))).toEqual([]);
    expect(checkRhythm(ch(["figure", "text", "lead", "text"]))).toEqual([]);
  });
  it("소제목이 해설 연속을 끊는다 · 표지(0) · 만든 방법(14 — R-2.1)은 그림 뒤 규칙에서 뺀다", () => {
    expect(checkRhythm(ch(["text", "text", "sub", "text", "text"]))).toEqual([]);
    expect(checkRhythm([{ n: 0, blocks: ["figure", "list"] }, { n: 14, blocks: ["figure", "share"] }])).toEqual([]);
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
    expect(traitsOf(rows, "偏財", "食神").map(x => [x.facet, x.desc, x.me, x.friend])).toEqual([["gain", "더 나아질 기회를 좇음", 80, null], ["plan", "흐름 따라", 80, 89], ["imag", "상상과 감성", 93, 84]]);
    // 근거 줄은 운 이름 + 십성 한 번(02 §3.2) — 「묶음」 같은 코드 안 말은 화면에 쓰지 않는다.
    expect(traitsOf(rows, "食神", "偏財").map(x => x.from)).toEqual(["올해 재능·표현운(식신)", "올해 재능·표현운(식신)", "올해 기회 재물운(편재)"]);
  });
  it("고정 글은 시안 설명 말 · 예언 금지 말이 없다", () => {
    const texts = [...READING_GUIDE.lines.map(x => x.text), USE_LINES.head];
    for (const x of texts) for (const re of DRAFT_WORDS) expect(re.test(x), x).toBe(false);
    expect(checkProphecy(texts.map(text => ({ path: "guide", text })), "유나")).toEqual([]);
  });
});

/** MAT-3.1부터 칸 v2(7장 나의 한 줄) 시안 칸 · 입력을 그린다. */
/** INT-2: 3장 자미 값 = 발행 때 고정한 책 값(.cache — v2-ziwei-fix). INT-3: 2장 명리 값도(v2-myeongri-fix). */
const BOOK = ".cache/paid/reader/r13-annual-P1-2027.json", SLOTS = ".cache/paid/v2/mat31-annual-P1-2027-slots.json", INPUT = ".cache/paid/v2/mat31-annual-P1-2027-input.json", ZIWEI = ".cache/paid/v2/r13-annual-P1-2027-ziwei.json", MYEONGRI = ".cache/paid/v2/r13-annual-P1-2027-myeongri.json";
describe.skipIf(![BOOK, SLOTS, INPUT, ZIWEI, MYEONGRI].every(f => existsSync(f)))("그린 신년운(유나 2027, 로컬 .cache)", () => {
  const book = existsSync(BOOK) ? (JSON.parse(readFileSync(BOOK, "utf8")) as AnnualBookLike) : null;
  const slots = existsSync(SLOTS) ? (JSON.parse(readFileSync(SLOTS, "utf8")) as AnnualSlots) : null;
  const input = existsSync(INPUT) ? parseAnnualInput(JSON.parse(readFileSync(INPUT, "utf8"))) : null;
  const zRaw: unknown = existsSync(ZIWEI) ? JSON.parse(readFileSync(ZIWEI, "utf8")) : null, ziwei: AnnualZiwei | null = isAnnualZiwei(zRaw) ? zRaw : null;
  const mRaw: unknown = existsSync(MYEONGRI) ? JSON.parse(readFileSync(MYEONGRI, "utf8")) : null, myeongri: AnnualMyeongri | null = isAnnualMyeongri(mRaw) ? mRaw : null;
  /** 시험은 고정 뽑기를 넣는다(개발 화면은 .cache의 저장된 뽑기 — 아래 시험이 꼴만 본다). */
  const DRAW: TarotDraw = { version: TAROT_DRAW_VERSION, n: 4, reversed: false, drawnAt: "2026-12-08T00:00:00.000Z", by: "test" };
  const v = book && slots && input?.ok && ziwei && myeongri ? buildAnnualView(book, slots, DRAW, input.input.line, ziwei, myeongri) : null;
  const html = v ? renderToStaticMarkup(createElement(AnnualV2, { v })) : "";
  /** 장 n의 HTML 조각: id="chN"부터 다음 장(id="ch…") 앞까지 — 차례 판 2.2는 장 번호가 띄엄띄엄(4 · 7 타로 자리는 그리지 않음). */
  const chapterHtml = (n: number) => { const a = html.indexOf(`id="ch${n}"`); if (a < 0) return ""; const b = html.indexOf(`id="ch`, a + 1); return html.slice(a, b < 0 ? undefined : b); };
  const VISIBLE = ANNUAL_CHAPTERS.filter(c => c.drawn).map(c => c.n);
  const blocksOf = (n: number) => [...chapterHtml(n).matchAll(/data-block="(\w+)"/g)].map(x => x[1] as BlockKind);
  const count = (re: RegExp) => html.match(re)?.length ?? 0;

  it("칸 검사 0건: 길이 · 시안 설명 말 · 예언 금지 · 달 카드 되풀이", () => expect(checkAnnualSlots(slots!, v!.callName)).toEqual([]));
  it("차례 판 2.2(INT-2 · R-2.1 12 답의 카드 · 13 나의 한 줄 · 14 만든 방법): 보이는 장 0 · 1 · 2 · 3 · 5 · 6 · 8 · 9 · 10 · 11 · 12 · 13 · 14가 이 차례로 있고 4 · 7(타로 자리)은 없다 · 목차 칩 12", () => {
    expect(VISIBLE).toEqual([0, 1, 2, 3, 5, 6, 8, 9, 10, 11, 12, 13, 14]);
    expect([...html.matchAll(/<section id="ch(\d+)"/g)].map(x => Number(x[1]))).toEqual(VISIBLE);
    for (const n of [4, 7]) expect(html.includes(`id="ch${n}"`), `ch${n}`).toBe(false);
    expect(count(/data-nav="/g)).toBe(12);
  });
  it("리듬: 보이는 모든 장에서 그림 연속 0 · 해설 3문단 연속 0 · 그림 뒤 글 · 소제목 뒤 글", () => {
    const chapters = VISIBLE.map(n => ({ n, blocks: blocksOf(n) }));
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
    expect(count(/data-ring="/g)).toBe(0); // LAY-1: 9장 링 게이지 · 작은 고리 뺌(친구 답이 있으면 비교표 하나)
    expect(count(/data-cover="y2027"/g)).toBe(1);
  });
  it("영역 소제목 6(5장 — 판 2.2) · 달 소제목 13(시작 절기 표시 — 1~6월 6장 · 나머지 8장) · 히트맵 13 × 6(6장 한 번)", () => {
    expect(count(/data-area="/g)).toBe(6);
    expect(chapterHtml(5).match(/data-area="/g)?.length).toBe(6);
    expect(count(/data-month="/g)).toBe(13);
    expect(chapterHtml(6).match(/data-month="/g)?.length).toBe(6);
    expect(chapterHtml(8).match(/data-month="/g)?.length).toBe(7);
    for (const mo of v!.months) expect((chapterHtml(6) + chapterHtml(8)).includes(`${mo.term}부터`), mo.label).toBe(true);
    expect(v!.heat.rows.length * v!.heat.cols.length).toBe(78);
    expect(chapterHtml(6).match(/class="[^"]*heatCell[^"]*" data-l="\d" style=/g)?.length).toBe(78);
  });
  it("모든 칸에 「시안 글」 표시 — 글 칸이 있는 장마다 하나 이상(LAY-1: 영역 · 달은 카드가 없어 장 끝 하나)", () => {
    for (const n of VISIBLE.filter(n => n !== 14)) expect(chapterHtml(n).includes(">시안 글<"), `ch${n}`).toBe(true);
    // MAT-3.1: 7장 한 줄은 주문서 입력(시안 입력 파일)이라 「예시 고민」 표시는 없다 — 생성 글(line.*)만 「시안 글」.
    expect(count(/예시 고민</g)).toBe(0);
    expect(annualDraftList(slots!).length).toBeGreaterThan(30);
  });
  it("만든 방법은 니다체 · 기준일(발행일) · 규칙표(운 이름 15)", () => {
    const made = chapterHtml(14).replace(/<[^>]+>/g, " ");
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
    const areas = chapterHtml(5).replace(/<[^>]+>/g, " ");
    expect(areas).not.toMatch(/세기 약|\b약\b/);
    expect(areas).toMatch(/움직임이 큰 달 · /);
    expect(html).toMatch(/aria-label="세기 (은은|보통|뚜렷)"/);
  });
  it("MAT-2a.1 화면: 영역 기준표(만든 방법 — LAY-1: 읽는 법에서는 뺌), 조용 칸 · 조용 뜻(읽는 법), 비긴 달은 모두 · MAT-3: 신년운에 없는 확신도는 읽는 법에서도 뺀다", () => {
    const text = html.replace(/<[^>]+>/g, " ");
    expect(text).not.toMatch(/확신도|●●●● 강|●●○○ 약/);
    const guide = /<details[^>]*data-guide=""[\s\S]*?<\/details>/.exec(chapterHtml(1))?.[0] ?? "";
    expect(guide).not.toBe("");
    for (const [, , cuts] of v!.rules.areas) { expect(chapterHtml(14)).toContain(cuts); expect(guide).not.toContain(cuts); }
    expect(guide).toMatch(/조용\(○○○\)은 들고 나는 신호가 적은 때이며 나쁘다는 뜻이 아닙니다/);
    expect(text).not.toMatch(/세기 없음/);
    const quiet = v!.heat.rows.flatMap(r => r.cells).filter(c => c.level === 0).length;
    expect(quiet).toBeGreaterThan(0);
    expect(count(/aria-label="[^"]* 조용"/g)).toBe(quiet);
    // LAY-1: 1장 요약 상자의 달 줄은 한 줄(가장 좋은 달 · 쉬어 갈 달) — 비긴 고지도 그 줄 아래 하나. 영역은 근거 보기 묶음마다.
    const tied = v!.areas.filter(a => a.bests.length > 1).length + (v!.best.length > 1 || v!.rest.length > 1 ? 1 : 0);
    expect(tied).toBeGreaterThan(0);
    expect(count(/점수가 같아 모두 적었습니다/g)).toBe(tied); // INT-1: 코드 값 선언은 니다체(annualFixed CODE_LINES)
  });
  it("2장(INT-3): 표 → 단계 다섯(소제목 + 글 — 타고난 판 · 지금 10년 · 올해 기운 · 닿는 자리 · 채움) → 다리 한 줄 → 근거 접기 안 대운표(지금 표시 하나)", () => {
    const ch = chapterHtml(2);
    expect([...ch.matchAll(/data-step="(\w+)"/g)].map(m => m[1])).toEqual([...ANNUAL_STEPS]);
    const fold = /<details[\s\S]*?<\/details>/.exec(ch)?.[0] ?? "";
    expect(fold).toContain('data-dayun-table=""');
    expect(ch.indexOf("data-dayun-table")).toBeGreaterThan(ch.lastIndexOf("data-step="));
    expect(fold.match(/ · 지금</g)?.length).toBe(1);
    expect(ch.replace(/<[^>]+>/g, "")).toContain(slots!.flow.bridge.text.replace(/\*\*/g, ""));
  });
  it("달 표 대조 0건 · 6장 성향 = 상상 · 분위기 · 얻기", () => {
    expect(v!.factsProblems).toEqual([]);
    expect(v!.traits.map(x => x.facet)).toEqual(["imag", "mood", "gain"]);
  });
  it("글 분량(공백 포함) 4,000~6,500자 · 해요체(니다체 문장 0 — 원리 한 줄 칸만 니다체)", () => {
    // INT-2: 상한은 그 상한을 정할 때 있던 장(3장 자미 칸 빼고)에 그대로 — 3장 글자 수는 따로(INTERP-01 §3 분량은 R-3 경고).
    // INT-3: 2장 해석 사슬(flow.steps · flow.bridge — 판 2.2 새 칸)도 같은 까닭으로 상한 밖에 따로 센다. 상한 수(4,000 · 6,500)는 그대로.
    // INT-4: 1장 · 5장 결합 칸(판정이 있을 때만 서는 새 칸)도 같은 까닭으로 상한 밖에 따로 센다.
    const chain = (p: string) => /^flow\.(steps|bridge)\./.test(p);
    const all = annualTexts(slots!).filter(x => !x.path.startsWith("ziwei.") && !chain(x.path) && !isCrossPath(x.path)).map(x => x.text).join("");
    expect([...all].length).toBeGreaterThan(4000);
    expect([...all].length).toBeLessThan(6500);
    expect([...annualTexts(slots!).filter(x => x.path.startsWith("ziwei.")).map(x => x.text).join("")].length).toBeGreaterThan(0);
    expect([...annualTexts(slots!).filter(x => chain(x.path)).map(x => x.text).join("")].length).toBeGreaterThan(0);
    expect(annualTexts(slots!).filter(x => !isPrincipleSlot(x.path) && /니다[.\s]?$/.test(x.text.trim()))).toEqual([]);
    const why = annualTexts(slots!).filter(x => isPrincipleSlot(x.path));
    expect(why.length).toBeGreaterThan(0);
    for (const x of why) expect(x.text.trim(), x.path).toMatch(/니다\.?$/);
  });
});
