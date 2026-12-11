// MAT-3.2 · R-1.4 시험(SELECT-03 §5): 포인트 색 토큰 · 글자 대비 · 애시드 운명 카드 22장 렌더 · 표지 · 공유 카드 2장 · 신년운 3D 없음.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ACID, ANNUAL_ACCENT, FREE_TOKENS, GOLD, PRODUCT_TOKENS, REST_COOL, ROOT_STYLE, VIOLET, rootStyleOf } from "../../../../src/lib/paid/v2/tokens";
import { TAROT } from "../../../../src/lib/paid/v2/tarot";
import { ACID_SYMBOLS, AcidCardBack, AcidCardFace } from "../../../../src/components/paid/v2/AcidCard";
import { FateCard } from "../../../../src/components/paid/v2/FateCard";
import { AnnualV2 } from "../../../../src/components/paid/v2/AnnualV2";
import { buildAnnualView, type AnnualBookLike } from "../../../../src/lib/paid/v2/annualView";
import type { AnnualSlots } from "../../../../src/lib/paid/v2/annualSlots";
import { parseAnnualInput } from "../../../../src/lib/paid/v2/annualInput";
import { isTarotDraw, type TarotDraw } from "../../../../src/lib/paid/v2/tarot";
import { MAT31_BOOKS, readMyeongri, readZiwei } from "../../../../tools/paid/v2-brief";

/** WCAG 상대 휘도 · 대비(#rrggbb). */
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const hsv = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  const h = d === 0 ? 0 : mx === r ? 60 * (((g - b) / d) % 6) : mx === g ? 60 * ((b - r) / d + 2) : 60 * ((r - g) / d + 4);
  return { h: (h + 360) % 360, s: mx === 0 ? 0 : d / mx };
};
const CSS = readFileSync("src/components/paid/v2/book.module.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const INK = FREE_TOKENS["--ink"], SURFACE = FREE_TOKENS["--surface"];

describe("포인트 색 토큰(SELECT-03 §5-2)", () => {
  it("다른 상품(종합)은 지금 노랑 · 보라 그대로 — ROOT_STYLE = 기본 상품", () => {
    expect(PRODUCT_TOKENS.default).toEqual({ "--accent": GOLD, "--rest": VIOLET, "--fate": VIOLET });
    expect(ROOT_STYLE).toEqual(rootStyleOf("default"));
  });
  it("신년운 = 마젠타 #FF3D8B(메인 2027 표지 「2027」 글자와 같은 값) · 쉬어 갈 달 = 차가운 회청색(보라 아님)", () => {
    expect(PRODUCT_TOKENS.annual["--accent"]).toBe("#FF3D8B");
    expect(ANNUAL_ACCENT).toBe("#FF3D8B");
    const mainCss = readFileSync("src/components/main/main.module.css", "utf8");
    expect(/\.ttl b \{[^}]*color: #FF3D8B/.test(mainCss)).toBe(true);
    expect(PRODUCT_TOKENS.annual["--rest"]).toBe(REST_COOL);
    expect(REST_COOL).not.toBe(VIOLET);
    const { h, s } = hsv(REST_COOL);
    expect(h).toBeGreaterThanOrEqual(195); expect(h).toBeLessThanOrEqual(230); // 파랑 쪽(마젠타 330° · 보라 270°와 멀다)
    expect(s).toBeLessThan(0.4); // 회색 기운
    expect(PRODUCT_TOKENS.annual["--fate"]).toBe(ANNUAL_ACCENT);
  });
  it("글자 대비 AA(4.5): 마젠타 · 회청색 글자는 검정 · 면 위에서, 그 색 바탕 위 글자는 검정 · 공유 카드 크림 글자", () => {
    for (const c of [ANNUAL_ACCENT, REST_COOL]) {
      expect(contrast(c, INK), c).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c, SURFACE), c).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(ACID.cream, ACID.paper)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(ACID.paper, ACID.cream)).toBeGreaterThanOrEqual(4.5);
    // 카드 이름표(크림)의 작은 영어 이름은 redText — 그림용 red(3.58)는 글자에 쓰지 않는다
    expect(contrast(ACID.redText, ACID.cream)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(ACID.red, ACID.cream)).toBeLessThan(4.5);
    const src = readFileSync("src/components/paid/v2/AcidCard.tsx", "utf8");
    expect([...src.matchAll(/<text [^>]*fill=\{([^}]+)\}/g)].map(m => m[1])).not.toContain("R");
    expect(src).toMatch(/fontSize="7"[^>]*fill=\{ACID\.redText\}/);
  });
  it("마젠타 · 회청색 바탕 칸의 글자는 검정(--ink)이다(진주색 글자 대비 3 미만이라)", () => {
    expect(contrast(ANNUAL_ACCENT, FREE_TOKENS["--pearl"])).toBeLessThan(4.5);
    const rule = (sel: string) => new RegExp(`(^|\\n)${sel.replace(/[.[\]"()]/g, m => `\\${m}`)} \\{([^}]*)\\}`).exec(CSS)?.[2] ?? "";
    // [바탕을 칠하는 규칙, 글자 색을 정하는 규칙(같거나 기본 꼴)]
    for (const [sel, colorSel] of [[".flag", ".flag"], ['.flag[data-k="rest"]', ".flag"], [".back", ".back"], [".violet", ".violet"], [".touch", ".touch"], [".cIcon", ".cIcon"], [".shareLine strong", ".shareLine strong"]] as const) {
      expect(rule(sel), sel).toMatch(/background: var\(--(accent|rest|fate)\)/);
      expect(rule(colorSel), colorSel).toMatch(/(^|[ ;])color: var\(--ink\)/);
    }
  });
  it("책 CSS는 금 · 보라를 직접 쓰지 않고 상품 토큰으로(노랑 쓰던 곳 = --accent · 쉬어 갈 달 = --rest · 운명 카드 = --fate)", () => {
    expect(CSS).not.toMatch(/var\(--gold\)/);
    expect(CSS.match(/var\(--accent\)/g)?.length).toBeGreaterThan(40);
    for (const sel of ['.pairTile[data-k="rest"] .pairKey', '.flag[data-k="rest"]', '.heatMark[data-k="rest"]']) expect(CSS).toContain(`${sel} { ${sel.startsWith(".pair") ? "color" : "background"}: var(--rest); }`);
    for (const sel of [".fateKicker", ".fateMeta"]) expect(new RegExp(`\\${sel} \\{[^}]*color: var\\(--fate\\)`).test(CSS), sel).toBe(true);
    // 히트맵: 검정 → 마젠타 단계
    expect(CSS).toContain('.heatCell[data-l="1"] { background: color-mix(in srgb, var(--accent) 32%, var(--ink)); }');
    expect(CSS).toContain('.heatCell[data-l="3"] { background: var(--accent); }');
  });
});

describe("애시드 운명 카드 22장(SELECT-03 §5-3 — 코드 그림)", () => {
  it("상징이 22장 모두 있고, 서로 다르다", () => {
    expect(Object.keys(ACID_SYMBOLS).map(Number).sort((a, b) => a - b)).toEqual(TAROT.map(c => c.n));
    const sig = TAROT.map(c => JSON.stringify(ACID_SYMBOLS[c.n]));
    expect(new Set(sig).size).toBe(22);
    for (const c of TAROT) expect(ACID_SYMBOLS[c.n].length, c.ko).toBeGreaterThan(1);
  });
  for (const c of TAROT) {
    it(`${c.roman} ${c.ko} — 로마 숫자(Anton) · 한국어 이름 · 영어 원명 · 그림 파일 0`, () => {
      const html = renderToStaticMarkup(createElement(AcidCardFace, { card: c, uid: `t${c.n}` }));
      expect(html).toContain(`data-acid-card="${c.n}"`);
      expect(html).toContain(`>${c.roman}</text>`);
      expect(html).toContain(`>${c.ko}</text>`);
      expect(html).toContain(`>${c.en}</text>`);
      expect(html).toMatch(/font-family:(&#x27;|')Anton/);
      expect(html).toContain(`data-symbol="${c.n}"`);
      expect(html).not.toMatch(/<image|<img|href=|url\((?!#t\d+-)/); // 그림 파일 · 바깥 주소 0(패턴은 자기 id만)
      expect(html).not.toContain("rotate(180 84 126)");
    });
  }
  it("역방향은 카드 전체를 거꾸로(rotate 180) · 이름표 글은 그대로", () => {
    const c = TAROT[15], up = renderToStaticMarkup(createElement(AcidCardFace, { card: c, uid: "u" })), rv = renderToStaticMarkup(createElement(AcidCardFace, { card: c, uid: "r", reversed: true }));
    expect(rv).toContain('<g transform="rotate(180 84 126)">');
    expect(rv).toContain("data-reversed");
    expect(rv).toContain(`aria-label="${c.ko} ${c.roman} ${c.en} 역방향"`);
    expect(up).not.toContain("data-reversed");
  });
  it("패턴 id는 uid로 갈린다(한 쪽에 카드 여러 장)", () => {
    const a = renderToStaticMarkup(createElement(AcidCardFace, { card: TAROT[0], uid: "a" })), b = renderToStaticMarkup(createElement(AcidCardFace, { card: TAROT[0], uid: "b" }));
    const ids = (h: string) => [...h.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);
    expect(ids(a).every(x => x.startsWith("a-"))).toBe(true);
    expect(ids(a).filter(x => ids(b).includes(x))).toEqual([]);
  });
  it("뒷면: 「2027」 · 그림 파일 0", () => {
    const html = renderToStaticMarkup(createElement(AcidCardBack, { uid: "bk", year: 2027 }));
    expect(html).toContain(">2027</text>");
    expect(html).not.toMatch(/<image|<img|href=/);
  });
  it("FateCard: 애시드면 앞 · 뒷면을 받은 그림으로(박 띠 · 3D 표시 없음), 종합 카드는 그대로(박 띠 · s6-card)", () => {
    const acid = renderToStaticMarkup(createElement(FateCard, { name: "악마", numeral: "XV · THE DEVIL", acid: { front: createElement("i", { "data-f": "" }), back: createElement("i", { "data-b": "" }) } }));
    expect(acid).toContain("data-acid");
    expect(acid).toContain("data-f");
    expect(acid).toContain("data-b");
    expect(acid).not.toContain("data-gl=");
    expect(acid).not.toMatch(/class="[^"]*holo/);
    const holo = renderToStaticMarkup(createElement(FateCard, { name: "악마", numeral: "XV · THE DEVIL" }));
    expect(holo).toContain('data-gl="s6-card"');
    expect(holo).toMatch(/class="[^"]*holo/);
    expect(holo).not.toContain("data-acid");
  });
  it("뒤집는 순간의 애시드 효과: 길이 620ms(FateCard · CSS 같은 값) · 움직임 줄이기면 끈다", () => {
    expect(readFileSync("src/components/paid/v2/FateCard.tsx", "utf8")).toMatch(/const ACID_FLIP_MS = 620;/);
    expect(CSS).toMatch(/\.fateStage\[data-flipping\] \.acidFace \{ animation: acidFlip \.62s/);
    expect(CSS).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[^@]*\.acidFace \{ animation: none !important; \}/);
  });
});

describe("표지 · 3D(SELECT-03 §5-1 · §5-6 · MAT-3.2 결정)", () => {
  it("표지 그림은 mirror와 같은 경로 · 파일 5개(public/covers/y2027)", () => {
    expect(readdirSync("public/covers/y2027").sort()).toEqual(["cover.jpg", "cover.webp", "maps.png", "static.jpg", "static.webp"]);
  });
  it("신년운은 Stage 3D를 끄고(gl={false}) 종합은 그대로 3D(S1 은하 포함)", () => {
    const annual = readFileSync("src/components/paid/v2/AnnualV2.tsx", "utf8"), comp = readFileSync("src/components/paid/v2/BookV2.tsx", "utf8"), stage = readFileSync("src/components/paid/v2/Stage.tsx", "utf8");
    expect(annual).toMatch(/<Stage [^>]*gl=\{false\}/);
    expect(annual).not.toMatch(/data-scene|data-gl=|id="book-gl"|coverBook/);
    expect(comp).toMatch(/data-scene="S1"/);
    expect(comp).not.toMatch(/gl=\{false\}/);
    // 3D를 끄면 엔진(three) 동적 import 전에 돌아간다
    expect(stage.indexOf('if (!gl) { off(')).toBeGreaterThan(0);
    expect(stage.indexOf('if (!gl) { off(')).toBeLessThan(stage.indexOf('await import("./engine/engine")'));
  });
  it("표지 JS는 따로 나뉜 조각: AnnualV2는 LivingCover를 바로 가져오지 않고, 감싸개(클라이언트)가 import()로 가져온다 — 종합 책 JS에 섞이지 않게", () => {
    const annual = readFileSync("src/components/paid/v2/AnnualV2.tsx", "utf8"), wrap = readFileSync("src/components/paid/v2/AnnualCover.tsx", "utf8");
    expect(annual).not.toMatch(/from "\.\.\/\.\.\/main\/LivingCover"/);
    expect(annual).toMatch(/import \{ AnnualCover \} from "\.\/AnnualCover";/);
    expect(wrap.startsWith('"use client";')).toBe(true);
    expect(wrap).toMatch(/= import\("\.\.\/\.\.\/main\/LivingCover"\)/);
    expect(wrap).not.toMatch(/^import [^\n]*main\/LivingCover/m);
  });
});

const P1 = MAT31_BOOKS.P1, have = [P1.book, P1.slots, P1.input, P1.tarot, P1.ziwei, P1.myeongri].every(f => existsSync(f));
describe.skipIf(!have)("그린 신년운(유나 2027, 로컬 .cache) — 표지 · 공유 카드", () => {
  const book = have ? (JSON.parse(readFileSync(P1.book, "utf8")) as AnnualBookLike) : null;
  const slots = have ? (JSON.parse(readFileSync(P1.slots, "utf8")) as AnnualSlots) : null;
  const drawn = have ? (JSON.parse(readFileSync(P1.tarot, "utf8")) as TarotDraw) : null;
  const input = have ? parseAnnualInput(JSON.parse(readFileSync(P1.input, "utf8"))) : null;
  const v = book && slots && drawn && isTarotDraw(drawn) && input?.ok ? buildAnnualView(book, slots, drawn, input.input.line, readZiwei(P1.ziwei), readMyeongri(P1.myeongri)) : null;
  const html = v ? renderToStaticMarkup(createElement(AnnualV2, { v })) : "";
  const ch0 = html.slice(html.indexOf('id="ch0"'), html.indexOf('id="ch1"'));
  const sheet = (k: string) => { const a = html.indexOf(`data-share-sheet="${k}"`); return html.slice(a, html.indexOf("</button></div>", a)); };

  it("뿌리 style에 신년운 포인트 색(--accent 마젠타 · --rest 회청색)", () => {
    expect(html).toMatch(/--accent:#FF3D8B/);
    expect(html).toMatch(new RegExp(`--rest:${REST_COOL}`));
  });
  it("0장: 살아 있는 y2027 표지(정지 그림 먼저 · 「2027」 글자) · 예전 정보는 아래 작게 · 오른쪽 아래 AI 표기 · 첫 글 표시", () => {
    expect(ch0).toContain('data-cover="y2027"');
    expect(ch0).toMatch(/<source srcSet="\/covers\/y2027\/static\.webp" type="image\/webp"\/>/i);
    expect(ch0).toContain('src="/covers/y2027/static.jpg"');
    expect([...ch0.matchAll(/<span style="--i:\d"[^>]*>(\d)<\/span>/g)].map(m => m[1]).join("")).toBe("2027");
    const ai = ch0.indexOf("*AI 생성 이미지 · 가상인물"), info = ch0.indexOf("data-cover-info");
    expect(ai).toBeGreaterThan(ch0.indexOf('data-cover="y2027"'));
    expect(ai).toBeLessThan(info);
    expect(ch0).toMatch(/<h1[^>]*id="book-title"[^>]*>2027 신년운<span[^>]*>유나의 책<\/span><\/h1>/);
    expect(ch0).toContain("PERSONAL EDITION");
    expect(ch0).toContain(`${v!.asOf} 발행`);
    expect(ch0).toContain("performance.mark('book-first-text')");
    expect(ch0).not.toMatch(/data-scene|s1-book|coverRings/);
  });
  it("12장(LAY-1 차례 v2 — 옛 8장) 운명 카드 = 애시드 카드(저장된 뽑기 그대로 · 앞 · 뒷면)", () => {
    const ch12 = html.slice(html.indexOf('id="ch12"'), html.indexOf('id="ch13"'));
    expect(ch12).toContain(`data-acid-card="${v!.tarot.card.n}"`);
    expect(ch12).toContain("data-acid-back");
    expect(ch12).toContain(`${v!.tarot.card.ko} · ${v!.tarot.card.roman} · ${v!.tarot.card.en} · ${v!.tarot.reversed ? "역방향" : "정방향"}`);
  });
  it("공유 2장: 같은 애시드 틀 + 「2027」 · 운명 카드 · 대표 카드(올해 한 문장 · 운 TOP) · 고객의 한 줄은 넣지 않는다", () => {
    const f = sheet("fate"), b = sheet("back");
    for (const x of [f, b]) {
      expect(x).toMatch(/data-share-card="(fate|back)"/);
      expect(x).toMatch(/aria-label="2027"/);
      expect(x).not.toContain(input!.ok ? input!.input.line!.text : "@@");
      expect(x).not.toContain("나의 한 줄");
      expect(x).not.toMatch(/<img|covers\/y2027/); // 사진 없음 — AI 표기 필요 없음
    }
    expect(f).toContain(`data-acid-card="${v!.tarot.card.n}"`);
    expect(f).toContain(`${v!.tarot.card.ko} · ${v!.tarot.card.roman}`);
    for (const w of v!.tarot.words) expect(f).toContain(`>${w}<`);
    expect(b).toContain(slots!.cover.line.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>"));
    for (const l of v!.top3) expect(b).toContain(`>${l.name}<`);
  });
});
