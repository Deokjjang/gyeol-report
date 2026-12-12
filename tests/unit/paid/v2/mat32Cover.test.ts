// MAT-3.2 · R-1.4 시험(SELECT-03 §5): 포인트 색 토큰 · 글자 대비 · 표지 · 신년운 3D 없음.
// PKG-1 02: 애시드 운명 카드(AcidCard) · 공유 카드(AnnualShare) · 애시드 값(ACID)을 지웠다 — 그 시험은 「없음」 확인으로 바꿨다(타로는 tarot02.test).
// PKG-1 03 §1: 신년 강조색은 2027 마젠타 #E8247C 하나(메인 「2027」 글자 #FF3D8B는 무료 쪽이라 그대로 — HOLD) · 쉬어 갈 달은 무채 회색 · 신년 뿌리의 보라(--violet)도 마젠타.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ANNUAL_ACCENT, BOOK_TOKENS, FREE_TOKENS, GOLD, PRODUCT_TOKENS, REST_QUIET, ROOT_STYLE, VIOLET, rootStyleOf } from "../../../../src/lib/paid/v2/tokens";
import { FateCard } from "../../../../src/components/paid/v2/FateCard";
import { AnnualV2 } from "../../../../src/components/paid/v2/AnnualV2";
import { buildAnnualView, type AnnualBookLike } from "../../../../src/lib/paid/v2/annualView";
import type { AnnualSlots } from "../../../../src/lib/paid/v2/annualSlots";
import { parseAnnualInput } from "../../../../src/lib/paid/v2/annualInput";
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
  it("신년운 = 마젠타 #E8247C 하나(PKG-1 03 §1) · 쉬어 갈 달 = 무채 회색 · 보라(--violet) · 운명(--fate)도 마젠타 · 메인 「2027」 글자는 그대로(HOLD)", () => {
    expect(PRODUCT_TOKENS.annual["--accent"]).toBe("#E8247C");
    expect(ANNUAL_ACCENT).toBe("#E8247C");
    const mainCss = readFileSync("src/components/main/main.module.css", "utf8");
    expect(/\.ttl b \{[^}]*color: #FF3D8B/.test(mainCss)).toBe(true);
    expect(PRODUCT_TOKENS.annual["--rest"]).toBe(REST_QUIET);
    expect(hsv(REST_QUIET).s).toBe(0); // 무채(강조색이 아님)
    expect(PRODUCT_TOKENS.annual["--fate"]).toBe(ANNUAL_ACCENT);
    expect(PRODUCT_TOKENS.annual["--violet"]).toBe(ANNUAL_ACCENT);
    expect(rootStyleOf("annual")["--violet"]).toBe(ANNUAL_ACCENT);
    expect(rootStyleOf("default")["--violet"]).toBe(VIOLET); // 종합은 보라 그대로
  });
  it("글자 대비 AA(4.5): 마젠타 · 회색 글자는 검정 · 면 위에서, 그 색 바탕 위 글자는 검정", () => {
    for (const c of [ANNUAL_ACCENT, REST_QUIET]) {
      expect(contrast(c, INK), c).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c, SURFACE), c).toBeGreaterThanOrEqual(4.5);
    }
  });
  it("마젠타 · 회청색 바탕 칸의 글자는 검정(--ink)이다(진주색 글자 대비 3 미만이라)", () => {
    expect(contrast(ANNUAL_ACCENT, FREE_TOKENS["--pearl"])).toBeLessThan(4.5);
    const rule = (sel: string) => new RegExp(`(^|\\n)${sel.replace(/[.[\]"()]/g, m => `\\${m}`)} \\{([^}]*)\\}`).exec(CSS)?.[2] ?? "";
    // [바탕을 칠하는 규칙, 글자 색을 정하는 규칙(같거나 기본 꼴)]
    for (const [sel, colorSel] of [[".flag", ".flag"], ['.flag[data-k="rest"]', ".flag"], [".back", ".back"], [".violet", ".violet"], [".touch", ".touch"], [".cIcon", ".cIcon"]] as const) { // PKG-1 02: .shareLine(공유 카드)은 지웠다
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

describe("PKG-1 02: 애시드 카드 · 공유 카드 · 애시드 값 지움(종합 운명 카드는 그대로)", () => {
  it("파일 · 토큰 · CSS에 애시드가 없다", () => {
    for (const f of ["src/components/paid/v2/AcidCard.tsx", "src/components/paid/v2/AnnualShare.tsx", "tools/paid/v2-tarot-draw.ts", "src/lib/paid/v2/tarotDraw.ts"]) expect(existsSync(f), f).toBe(false);
    expect(Object.keys(BOOK_TOKENS).filter(k => k.startsWith("--acid"))).toEqual([]);
    expect(CSS).not.toMatch(/acid|\.share(Sheet|Card|Year|Art|Name|Sub|Words?|Line|Lucks?|LuckDots|Foot|Note|Close|Top)\b/i);
  });
  it("FateCard(종합)는 그대로: 박 띠 · s6-card · 애시드 갈래 없음", () => {
    const holo = renderToStaticMarkup(createElement(FateCard, { name: "악마", numeral: "XV · THE DEVIL" }));
    expect(holo).toContain('data-gl="s6-card"');
    expect(holo).toMatch(/class="[^"]*holo/);
    expect(holo).not.toContain("data-acid");
    expect(readFileSync("src/components/paid/v2/FateCard.tsx", "utf8")).not.toMatch(/acid|ACID_FLIP_MS/i);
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

const P1 = MAT31_BOOKS.P1, have = [P1.book, P1.slots, P1.input, P1.ziwei, P1.myeongri].every(f => existsSync(f));
describe.skipIf(!have)("그린 신년운(유나 2027, 로컬 .cache) — 표지 · 공유 카드", () => {
  const book = have ? (JSON.parse(readFileSync(P1.book, "utf8")) as AnnualBookLike) : null;
  const slots = have ? (JSON.parse(readFileSync(P1.slots, "utf8")) as AnnualSlots) : null;
  const input = have ? parseAnnualInput(JSON.parse(readFileSync(P1.input, "utf8"))) : null;
  const v = book && slots && input?.ok ? buildAnnualView(book, slots, input.input.line, readZiwei(P1.ziwei), readMyeongri(P1.myeongri)) : null;
  const html = v ? renderToStaticMarkup(createElement(AnnualV2, { v })) : "";
  const ch0 = html.slice(html.indexOf('id="ch0"'), html.indexOf('id="ch1"'));

  it("뿌리 style에 신년운 포인트 색(--accent 마젠타 · --rest 회색 · --violet 마젠타)", () => {
    expect(html).toMatch(/--accent:#E8247C/);
    expect(html).toMatch(new RegExp(`--rest:${REST_QUIET}`));
    expect(html).toMatch(/--violet:#E8247C/);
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
  it("PKG-1 02: 운명 카드 · 애시드 카드 0 — 타로는 두 자리(4장 ① · 11장 ②, TarotSpread)만", () => {
    const chapters = html.slice(html.indexOf('id="ch0"'));
    expect(chapters).not.toMatch(/data-acid-card|data-acid-back|운명 카드/);
    expect([...chapters.matchAll(/data-tarot="(\w+)"/g)].map(m => m[1])).toEqual(["year", "answer"]);
  });
  it("공유 0(PKG-1 02 — 카드 공유 · 대표 카드 공유 단추 · 공유 시트 모두 지움)", () => {
    expect(html).not.toMatch(/data-share|data-share-card|공유하기/);
    // PKG-1 03: popover는 근거 낱말 말풍선 · 오행 카드만(공유 시트 아님)
    expect([...html.matchAll(/<div [^>]*popover="auto"[^>]*>/g)].every(m => /data-gloss="g\d+"|data-el-card=""/.test(m[0]))).toBe(true);
  });
});
