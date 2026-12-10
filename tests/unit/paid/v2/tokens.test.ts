// 책 토큰(3.4): 무료와 이름이 같은 토큰은 값도 같다(mirror.module.css .root) · 책 CSS는 색을 var()로만 · 글자는 무료 단계만.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BOOK_TOKENS, FREE_TOKENS, ROOT_STYLE, TYPE_SCALE } from "../../../../src/lib/paid/v2/tokens";

const norm = (v: string) => v.replace(/\s+/g, " ").replace(/\s*,\s*/g, ", ").trim().toLowerCase();
const freeRoot = (() => {
  const css = readFileSync("src/components/mirror/mirror.module.css", "utf8");
  const body = /\n\.root \{([\s\S]*?)\n\}/.exec(css)?.[1] ?? "";
  return Object.fromEntries([...body.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)].map(m => [m[1], m[2]]));
})();
const BOOK_CSS = readFileSync("src/components/paid/v2/book.module.css", "utf8");

describe("무료 토큰과 같다", () => {
  it("무료 .root에서 읽은 토큰이 있다", () => expect(Object.keys(freeRoot).length).toBeGreaterThan(10));
  for (const [k, v] of Object.entries(FREE_TOKENS)) it(`${k}`, () => { expect(freeRoot[k], `${k}가 무료 .root에 없음`).toBeDefined(); expect(norm(v)).toBe(norm(freeRoot[k])); });
  it("책 토큰은 무료 토큰 이름을 덮지 않는다", () => {
    for (const k of Object.keys(BOOK_TOKENS)) expect(freeRoot[k], `${k}`).toBeUndefined();
    expect(Object.keys(ROOT_STYLE).length).toBe(Object.keys(FREE_TOKENS).length + Object.keys(BOOK_TOKENS).length + 3); // + 상품 포인트 색 3(--accent · --rest · --fate, MAT-3.2)
  });
});

describe("책 CSS 규칙", () => {
  const rules = BOOK_CSS.replace(/\/\*[\s\S]*?\*\//g, "");
  it("색 값(#hex · rgb)을 직접 쓰지 않는다 — var()만", () => {
    expect(rules.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []).toEqual([]);
    expect(rules.match(/\brgba?\(/g) ?? []).toEqual([]);
  });
  it("글자 크기는 무료 단계(var(--t-*)) 또는 단계 안의 px만", () => {
    const sizes = [...rules.matchAll(/font(?:-size)?\s*:\s*([^;]+);/g)].map(m => m[1]);
    for (const s of sizes) {
      for (const px of s.matchAll(/(\d+(?:\.\d+)?)px/g)) expect(TYPE_SCALE as readonly number[], `${s}`).toContain(Number(px[1]));
    }
  });
  it("새 웹 글꼴을 들이지 않는다(@font-face · @import 없음)", () => {
    expect(rules).not.toMatch(/@font-face|@import/);
  });
});
