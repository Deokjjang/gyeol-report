// PKG-1 03 책 화면(LAY-2) 시험 — 색 하나 · 오행 안내 · 오행 색 · 간지 한자 · 달 카드 · 근거 낱말 · 미니 명반 · 11장 차례 · 10장 체크 저장 · 책 푸터 없음.
//  순수: 근거 낱말 자료(사전에서 옮김 · 낱말 겹침 0) · 낱말 찾기 · 오행 칠하기(칠함 / 안 칠함) · 대비 · 체크 저장 스크립트 · 푸터 경로.
//  그린 책(로컬 .cache — 없으면 건너뜀): 유나(시간 있음) · 유나 − 시간 · 민재.
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AnnualV2 } from "../../../../src/components/paid/v2/AnnualV2";
import { buildAnnualView, type AnnualBookLike, type AnnualView } from "../../../../src/lib/paid/v2/annualView";
import type { AnnualSlots } from "../../../../src/lib/paid/v2/annualSlots";
import { parseAnnualInput } from "../../../../src/lib/paid/v2/annualInput";
import { MAT31_BOOKS, readMyeongri, readZiwei } from "../../../../tools/paid/v2-brief";
import { buildGlossary, GLOSSARY_FILE } from "../../../../tools/paid/build-glossary";
import { ALLOWED_NEW } from "../../../../tools/paid/protected-paths";
import { ELEMENT_CARD_ID, GLOSSARY, glossaryParts } from "../../../../src/lib/paid/v2/glossary";
import { elementParts, elementWords, HANJA_EL } from "../../../../src/lib/paid/v2/elementWords";
import { ANNUAL_ACCENT, ELEMENT_COLOR, FREE_TOKENS, PRODUCT_TOKENS, REST_QUIET } from "../../../../src/lib/paid/v2/tokens";
import { CORE_MARKS, CORE_MARKS_PER_MONTH } from "../../../../src/lib/paid/v2/periodMarks";
import { LUCKS } from "../../../../src/lib/paid/v2/fortune";
import { planKey, planMemoryScript } from "../../../../src/lib/paid/v2/planMemory";

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
/** a를 알파 t로 b 위에 겹친 색(#rrggbb). */
const over = (a: string, t: number, b: string) => `#${[1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * t + parseInt(b.slice(i, i + 2), 16) * (1 - t)).toString(16).padStart(2, "0")).join("")}`;
const INK = FREE_TOKENS["--ink"], SURFACE = FREE_TOKENS["--surface"];
const css = (f: string) => readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

describe("근거 낱말 자료(§6 — 새로 지어내지 않음)", () => {
  it("파일 꼴: id 차례 · 낱말 겹침 0 · 뜻 · 출처 빈칸 0 · 오행 다섯(나무 → 물)", () => {
    expect(GLOSSARY.version).toBe("glossary-1");
    GLOSSARY.entries.forEach((e, i) => expect(e.id).toBe(`g${i}`));
    const terms = GLOSSARY.entries.flatMap(e => e.terms);
    expect(new Set(terms).size).toBe(terms.length);
    for (const e of GLOSSARY.entries) { expect(e.text.trim(), e.head).not.toBe(""); expect(e.src.trim(), e.head).not.toBe(""); expect(e.terms.length, e.head).toBeGreaterThan(0); }
    expect(GLOSSARY.elements.map(e => `${e.easy}${e.ko}${e.hanja}`)).toEqual(["나무목木", "불화火", "흙토土", "쇠금金", "물수水"]);
    expect(GLOSSARY.elements.map(e => e.el)).toEqual(["wood", "fire", "earth", "metal", "water"]);
  });
  it("사전 · 규칙표에서 온 줄은 지금 사전 값과 같다(GLOSSARY-draft 줄을 뺀 나머지 = buildGlossary(빈 초안))", () => {
    const strip = (e: { head: string; terms: readonly string[]; text: string; src: string }) => ({ head: e.head, terms: e.terms, text: e.text, src: e.src });
    const fromDict = buildGlossary("");
    expect(GLOSSARY.entries.filter(e => !e.src.startsWith("GLOSSARY-draft.md#")).map(strip)).toEqual(fromDict.entries.map(strip));
    expect(GLOSSARY.elements).toEqual(fromDict.elements);
    expect(GLOSSARY.entries.filter(e => e.src.startsWith("GLOSSARY-draft.md#"))).toHaveLength(13);
  });
  const draft = join(homedir(), "Desktop/gyeol-review/paid-01/GLOSSARY-draft.md");
  it.skipIf(!existsSync(draft))("GLOSSARY-draft 13줄까지 다시 만들면 파일과 같다(--check)", () => {
    expect(buildGlossary(readFileSync(draft, "utf8"))).toEqual(JSON.parse(readFileSync(GLOSSARY_FILE, "utf8")));
  });
  it("달 카드 근거 줄 낱말(운 이름 15 · 핵심 신살 14) · 원국 표 낱말(십성 10 · 합 · 충 · 형) 모두 말풍선이 있다", () => {
    const has = (w: string) => glossaryParts(w).some(p => p.id && p.s === w);
    for (const l of LUCKS) expect(has(l.name), l.name).toBe(true);
    const KO: Record<string, string> = { BAEKHODAESAL: "백호대살", YANGIN: "양인살", GOEGANG: "괴강살", WOL_DEOK_GWIIN: "월덕귀인", CHEON_DEOK_GWIIN: "천덕귀인", HAK_DANG_GWIIN: "학당귀인", TAEGEUK_GWIIN: "태극귀인", GEUMYEO: "금여록", AMROK: "암록", BOKSEONG: "복성귀인", WONJIN: "원진살", GOSINSAL: "고신살", GWASUKSAL: "과숙살", GONGMANG: "공망" };
    expect(CORE_MARKS.map(c => KO[c])).not.toContain(undefined);
    for (const c of CORE_MARKS) expect(has(KO[c]), KO[c]).toBe(true);
    for (const w of ["비견", "겁재", "식신", "상관", "편재", "정재", "편관", "정관", "편인", "정인", "합", "충", "형"]) expect(has(w), w).toBe(true);
  });
  it("보호 경로: 새 자료 파일은 ALLOWED_NEW에 있다", () => {
    expect(ALLOWED_NEW.some(a => a.re.test(GLOSSARY_FILE))).toBe(true);
  });
});

describe("낱말 찾기(glossaryParts) · 오행 칠하기(elementParts — §3)", () => {
  const join2 = (ps: readonly { s: string }[]) => ps.map(p => p.s).join("");
  it("긴 낱말부터 · 한글 사이에 낀 것은 안 잡음", () => {
    const ids = (t: string) => glossaryParts(t).filter(p => p.id).map(p => p.s);
    expect(ids("망신살 · 신살")).toEqual(["망신살", "신살"]);
    expect(ids("충분히 형편이 좋은 망신살이")).toEqual(["망신살"]);
    expect(ids("형제궁 · 명궁")).toEqual(["형제궁", "명궁"]);
    expect(ids("올해 글자 · 충 · 형(축술미)")).toEqual(["충", "형"]);
    expect(ids("천간합 · 육합")).toEqual(["천간합", "육합"]);
    expect(glossaryParts("오행 판정").find(p => p.id)?.id).toBe(ELEMENT_CARD_ID);
    for (const t of ["망신살 · 신살", "충분히 형편이 좋은 망신살이", "재능·표현운 ●●○ · 백호대살", ""]) expect(join2(glossaryParts(t))).toBe(t);
  });
  it("칠함: 한자 간지 글자마다 · 괄호 꼴 · 「○ 기운」 · 목록 꼴 + 조사", () => {
    expect(elementWords("신축(辛丑)월")).toEqual(["辛", "丑"]);
    expect(elementParts("辛丑").map(p => p.el)).toEqual([HANJA_EL["辛"], HANJA_EL["丑"]]);
    expect(HANJA_EL["辛"]).toBe("metal"); expect(HANJA_EL["丑"]).toBe("earth"); expect(HANJA_EL["甲"]).toBe("wood"); expect(HANJA_EL["子"]).toBe("water");
    expect(elementWords("흙(토) · 토(흙) · 물 기운 · 금 기운")).toEqual(["흙(토)", "토(흙)", "물 기운", "금 기운"]);
    expect(elementWords("흙 · 쇠 · 나무가 많아요")).toEqual(["흙", "쇠", "나무"]);
    expect(elementWords("나무 · 불")).toEqual(["나무", "불"]);
  });
  it("안 칠함: 홀로 쓰인 물 · 불 · 금 · 수 · 화(물건 · 선물 · 불안 · 지금 · 변화) · 한글 뒤 「기운」 · 뜻이 다른 괄호 · 목록 뒤 한글", () => {
    for (const t of ["물건을 사요", "선물이에요", "불안해요", "지금 바로", "변화가 와요", "물을 마셔요", "불이 켜져요", "수요일", "화요일", "선물 기운", "쇠(화)", "흙 · 쇠가루", "나무 그늘"]) expect(elementWords(t), t).toEqual([]);
  });
  it("글은 그대로(조각을 이으면 원문)", () => {
    for (const t of ["신축(辛丑)월 · 흙(토)", "흙 · 쇠 · 나무가", "물건 · 선물", "갑자(甲子) 대운 · 2020~2029"]) expect(join2(elementParts(t))).toBe(t);
  });
});

describe("색 · 대비(§1 — 강조색 마젠타 하나 · 금은 테두리 · 숫자)", () => {
  it("마젠타 · 쉬어 갈 달 회색 · 오행 다섯 색 글자는 검정 · 면(말풍선 바탕) 위에서 4.5 이상", () => {
    for (const c of [ANNUAL_ACCENT, REST_QUIET, ...Object.values(ELEMENT_COLOR)]) {
      expect(contrast(c, INK), c).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c, SURFACE), c).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(ANNUAL_ACCENT, INK)).toBeGreaterThan(4.9); // 「검정 위 약 5:1」
  });
  it("「해 볼 것」 상자(마젠타 8% 바탕) 위 마젠타 글자도 4.5 이상 · 마젠타 바탕 칩 글자는 검정", () => {
    expect(css("src/components/paid/v2/book.module.css")).toContain(".try { display: flex; gap: 10px; padding: 12px 14px; border-radius: 14px; border: 1px solid color-mix(in srgb, var(--accent) 35%, transparent); background: color-mix(in srgb, var(--accent) 8%, transparent);");
    expect(contrast(ANNUAL_ACCENT, over(ANNUAL_ACCENT, 0.08, INK))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(INK, ANNUAL_ACCENT)).toBeGreaterThanOrEqual(4.5);
  });
  it("신년 CSS: 말풍선 바탕은 --surface · 오행 색 · 낱말 단추 · 미니 명반 강조는 토큰만(새 색 값 0)", () => {
    const a = css("src/components/paid/v2/annual.module.css");
    expect(a).toMatch(/\.yrPop \{[^}]*background: var\(--surface\)/);
    expect(a).toContain("@supports not selector(:popover-open) { .yrPop { display: none; } }"); // popover 모르는 브라우저에서 말풍선이 늘 보이지 않게
    expect(a.match(/#[0-9A-Fa-f]{3,6}\b/g) ?? []).toEqual([]);
  });
  it("타로: 금(--tg)은 테두리 · 그림자 · 로마 숫자에만 — 글자 색 금은 .roman 하나, 역방향 표시는 마젠타 바탕 검정 글자", () => {
    const t = css("src/components/paid/v2/tarot.module.css");
    const colorTg = [...t.matchAll(/(^|\n)([^{\n]+)\{[^}]*(?:^|[ ;{])color: var\(--tg\)/g)].map(m => m[2].trim());
    expect(colorTg).toEqual([".roman"]);
    expect(t).toMatch(/\.badge \{[^}]*color: #000; background: var\(--accent\)/);
    expect(readFileSync("src/components/paid/v2/TarotSpread.tsx", "utf8")).toContain("<span className={t.roman}>{r.roman}</span>");
  });
  it("종합 토큰은 그대로(노랑 · 보라)", () => {
    expect(Object.keys(PRODUCT_TOKENS.default)).toEqual(["--accent", "--rest", "--fate"]);
  });
});

describe("10장 체크 저장(§9 — 인라인 스크립트, localStorage · 책마다 열쇠 · 못 쓰면 체크만)", () => {
  type Box = { checked: boolean; attr: string; getAttribute: (k: string) => string; matches: (q: string) => boolean };
  const run = (id: string, storage: Storage | (() => never), boxes: Box[]) => {
    const listeners: ((e: { target: unknown }) => void)[] = [];
    const doc = { querySelectorAll: () => boxes, addEventListener: (_: string, f: (e: { target: unknown }) => void) => listeners.push(f) };
    const win = typeof storage === "function" ? Object.defineProperty({}, "localStorage", { get: storage }) : { localStorage: storage };
    new Function("window", "document", planMemoryScript(id))(win, doc);
    return (b: Box) => { b.checked = !b.checked; listeners.forEach(f => f({ target: b })); };
  };
  const box = (attr: string): Box => ({ checked: false, attr, getAttribute: () => attr, matches: q => q === "[data-plan-tip]" });
  const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m } as unknown as Storage & { m: Map<string, string> }; };
  it("바꾸면 체크된 id를 그 책 열쇠에 적고, 다시 열면 그대로 체크", () => {
    const s = mem(), a = box("2027-02"), b = box("2027-05");
    const toggle = run("book-1", s, [a, b]);
    toggle(b);
    expect(s.getItem(planKey("book-1"))).toBe('["2027-05"]');
    const a2 = box("2027-02"), b2 = box("2027-05");
    run("book-1", s, [a2, b2]);
    expect([a2.checked, b2.checked]).toEqual([false, true]);
    const c = box("2027-05");
    run("book-2", s, [c]); // 다른 책은 따로
    expect(c.checked).toBe(false);
  });
  it("localStorage를 못 쓰거나 값이 깨져도 멈추지 않는다(체크만)", () => {
    const a = box("2027-02");
    const toggle = run("book-1", () => { throw new Error("SecurityError"); }, [a]);
    expect(() => toggle(a)).not.toThrow();
    expect(a.checked).toBe(true);
    const s = mem(); s.setItem(planKey("book-1"), "{깨짐");
    const b = box("2027-02");
    expect(() => run("book-1", s, [b])).not.toThrow();
    expect(b.checked).toBe(false);
  });
  it("열쇠의 「<」는 스크립트를 끊지 않게 바꾼다", () => {
    expect(planMemoryScript("x</script>")).not.toContain("</script>");
  });
});

vi.mock("next/navigation", async orig => ({ ...(await orig<typeof import("next/navigation")>()), usePathname: () => (globalThis as { __path?: string }).__path ?? "/" }));
describe("책 화면에 사이트 푸터 없음(§10 — 경로 규칙)", () => {
  it("/dev/book-v2 · /reports/… · /r/… 는 푸터 없음, 다른 화면은 그대로", async () => {
    const { BookFooter } = await import("../../../../src/components/book/BookLegalRoutes");
    const at = (p: string) => { (globalThis as { __path?: string }).__path = p; return renderToStaticMarkup(createElement(BookFooter)); };
    for (const p of ["/dev/book-v2", "/dev/book-v2/", "/reports/abc", "/r/abc", "/admin"]) expect(at(p), p).toBe("");
    for (const p of ["/", "/dev/book-flow", "/dev/book-v2x"]) expect(at(p), p).toContain("data-book-footer");
  });
});

/** 그린 책(로컬 .cache). */
type Person = "P1" | "P2" | "P1t0";
const have = (p: Person) => { const b = MAT31_BOOKS[p]; return [b.book, b.slots, b.input, b.ziwei, b.myeongri].every(f => existsSync(f)); };
const viewOf = (p: Person): AnnualView => {
  const b = MAT31_BOOKS[p];
  const input = parseAnnualInput(JSON.parse(readFileSync(b.input, "utf8")));
  if (!input.ok) throw new Error("input");
  return buildAnnualView(JSON.parse(readFileSync(b.book, "utf8")) as AnnualBookLike, JSON.parse(readFileSync(b.slots, "utf8")) as AnnualSlots, input.input.line, readZiwei(b.ziwei), readMyeongri(b.myeongri));
};
const chapterOf = (h: string, n: number) => { const a = h.indexOf(`id="ch${n}"`), z = h.indexOf(`id="ch${n + 1}"`); return h.slice(a, z > 0 ? z : undefined); };
const text = (h: string) => h.replace(/<[^>]+>/g, "");

for (const p of ["P1", "P2", "P1t0"] as const) {
  describe.skipIf(!have(p))(`그린 책 ${p}(로컬 .cache)`, () => {
    const v = have(p) ? viewOf(p) : (null as unknown as AnnualView);
    const html = have(p) ? renderToStaticMarkup(createElement(AnnualV2, { v })) : "";
    it("말풍선: 낱말 단추마다 같은 id의 popover가 있고, 쓰지 않은 말풍선은 없다 · 오행 카드 하나", () => {
      const targets = new Set([...html.matchAll(/popoverTarget="([^"]+)"/gi)].map(m => m[1]));
      const pops = [...html.matchAll(/<div id="([^"]+)" popover="auto"/g)].map(m => m[1]);
      expect(new Set(pops).size).toBe(pops.length);
      expect([...targets].filter(t => !pops.includes(t))).toEqual([]);
      expect(pops.filter(x => !targets.has(x))).toEqual([]);
      expect(pops.filter(x => x === ELEMENT_CARD_ID)).toHaveLength(1);
    });
    it("본문 글(lead · text)에는 근거 낱말 단추가 없다(근거 줄 · 표 · 소제목 · 근거 접기만)", () => {
      for (const m of html.matchAll(/<p[^>]*data-block="(?:lead|text)"[^>]*>([\s\S]*?)<\/p>/g)) expect(m[1]).not.toContain("data-term=");
    });
    it("오행 안내(§2): 2장 원국 그림 안 한 줄(다섯 색 점 · 이름) · 카드 다섯 줄(뜻 = 사전 · % = 엔진 몫) + 낳는 차례", () => {
      const ch2 = chapterOf(html, 2), fig = /<section[^>]*data-block="figure"[\s\S]*?<\/section>/.exec(ch2)![0];
      expect(fig).toContain("data-el-guide");
      expect(ch2.match(/data-block="figure"/g)).toHaveLength(1);
      const card = /<div id="el-card"[\s\S]*?낳는 차례[^<]*<\/p><\/div>/.exec(html)![0];
      const KEY = { wood: "WOOD", fire: "FIRE", earth: "EARTH", metal: "METAL", water: "WATER" } as const;
      for (const e of GLOSSARY.elements) {
        const row = new RegExp(`<li[^>]*data-el-row="${e.el}"[\\s\\S]*?</li>`).exec(card)![0];
        expect(text(row)).toBe(`${e.easy} · ${e.ko}(${e.hanja})${Math.round(v.myeongri.balance.shares[KEY[e.el]] * 100)}%${e.text}`);
        expect(row).toContain(`--c:${ELEMENT_COLOR[e.el]}`);
      }
      expect(text(card)).toContain("낳는 차례: 나무 → 불 → 흙 → 쇠 → 물 → 나무");
    });
    it("달 카드(§5): 머리(월건 한글(한자) — 한자 글자마다 오행 색) → 제목 줄(굵게) → 근거 줄(운 이름 · 세기 → 핵심 신살 둘까지, R-2.1 차례) → 본문", () => {
      for (const mo of v.months) {
        const item = new RegExp(`data-month="${mo.key}">[\\s\\S]*?(?=data-month="|<details)`).exec(html)![0];
        expect(text(item)).toContain(`${mo.ganjiKo}(${mo.ganji})월`);
        for (const ch of mo.ganji) expect(item).toContain(`style="--c:${ELEMENT_COLOR[HANJA_EL[ch]]}" data-el="${HANJA_EL[ch]}">${ch}</button>`);
        const order = ["data-block=\"sub\"", "yrMonthLine", "data-month-why", "data-block=\"text\""].map(k => item.indexOf(k)).filter(i => i >= 0);
        expect(order).toEqual([...order].sort((a, b) => a - b));
        const why = /<p[^>]*data-month-why=""[^>]*>([\s\S]*?)<\/p>/.exec(item)?.[1] ?? "";
        const named = [...why.matchAll(/data-term="[^"]+">([^<]+)</g)].map(m => m[1]);
        expect(named).toEqual([...mo.top.map(l => l.name), ...mo.marks.map(x => x.ko)]);
        expect(mo.marks.length).toBeLessThanOrEqual(CORE_MARKS_PER_MONTH);
        expect(mo.marks.map(x => CORE_MARKS.indexOf(x.code))).toEqual(mo.marks.map(x => CORE_MARKS.indexOf(x.code)).sort((a, b) => a - b));
      }
    });
    it("미니 명반(§7): 시간 있음 = 3장 네 별 표 그림 안 · 켜진 칸 = 네 별 궁 ∪ 명궁 / 시간 없음 = 없음", () => {
      const ch3 = chapterOf(html, 3);
      if (!v.ziwei.chart) { expect(ch3).not.toContain("data-ziwei-mini"); return; }
      const fig = /<section[^>]*data-ziwei-table=""[\s\S]*?<\/section>/.exec(ch3)![0];
      expect(fig).toContain("data-ziwei-mini");
      const on = [...fig.matchAll(/data-on="" data-palace="(\w+)"/g)].map(m => m[1]).sort();
      expect(on).toEqual([...new Set([...v.ziwei.rows.map(r => r.palace!), "myeong"])].sort());
      expect(fig.match(/class="[^"]*zwMiniCell/g)).toHaveLength(12);
      expect(ch3.match(/data-block="figure"/g)).toHaveLength(1);
    });
    it("11장(§8): 고객의 한 줄 → 「이 한 줄을 ○○ 이야기로 읽었어요」 → 타로 ② → 풀이(작가)", () => {
      const ch = chapterOf(html, 11), L = v.line;
      if (!L || L.crisis) { expect(ch).not.toContain("data-read-as"); return; }
      const at = ["data-customer", "data-read-as", 'data-tarot="answer"', 'data-block="lead"'].map(k => ch.indexOf(k));
      expect(at.every(i => i >= 0)).toBe(true);
      expect(at).toEqual([...at].sort((a, b) => a - b));
      expect(text(ch)).toContain(`이 한 줄을 ${L.area.name} 이야기로 읽었어요`);
    });
    it("10장(§9): 분기 줄에 체크 없음 · 「해 볼 것」마다 체크(id 겹침 0) · 저장 스크립트(이 책 열쇠)", () => {
      const ch = chapterOf(html, 10);
      for (const q of ch.matchAll(/<p class="[^"]*yrPlanQ[\s\S]*?<\/p>/g)) expect(q[0]).not.toContain("checkbox");
      const tips = [...ch.matchAll(/<li class="[^"]*yrPlanTip[\s\S]*?<\/li>/g)].map(m => m[0]);
      const boxes = [...ch.matchAll(/type="checkbox"[^>]*data-plan-tip="([^"]+)"/g)].map(m => m[1]);
      expect(tips.length).toBeGreaterThan(0);
      expect(boxes).toHaveLength(tips.length);
      expect(new Set(boxes).size).toBe(boxes.length);
      expect(ch).toContain(JSON.stringify(planKey(v.id)));
      expect(ch).not.toMatch(/<label[^>]*>(?:(?!<\/label>)[\s\S])*<button/); // label 안에 단추 없음
    });
  });
}
