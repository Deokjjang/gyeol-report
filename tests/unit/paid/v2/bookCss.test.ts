// R-1.1 A · D: 책 CSS 겹침 시험. BookV2를 정적 마크업으로 그리고(호출 0), book.module.css 규칙을 이 파일 안의 작은 선택자 엔진으로 직접 맞춰 본다(jsdom 없음).
//  A: 컨설팅 아이콘 글자(「일」「돈」…)는 금색 원 가운데 · 검은 글자. 부모의 태그 선택자(.cHead span 등)가 부품 자기 규칙을 덮지 않는다 — 책 전체 같은 꼴 0.
//  D: 문서가 화면보다 넓어지지 않게(.book overflow-x clip · .dialWrap overflow hidden — 넓어지면 모바일이 축소해 캔버스가 화면 아래를 못 덮는다).
//  R-1.2 A: 장 목차 띠는 불투명 바탕(--ink) · 아래 선 · 끈적 — 띠 아래로 본문이 비치지 않고, 칩을 눌러 온 장 머리는 띠 아래에 온다(scroll-margin-top ≥ 띠 높이).
//  R-1.2 E: 발견 카드 · 갈림 상자 칸 차례 = 설계 2.2(헤드라인 → 확신도 · 근거 칩 → 요약 → 장면 → 풀이 → 해 볼 것 → 근거 보기).
// 엔진이 다루는 것: 태그 · 클래스 · [속성] · [속성="값"] · 자손 / 자식 결합자 · :first-child · :last-child · :first-of-type · :nth-child(an+b) · :not(단순).
// 가상 요소(::before 등) · @media(동작 줄이기) · @keyframes 규칙은 요소 자체에 안 붙으므로 뺀다. 형제 결합자(+ ~)가 나오면 시험이 실패해 엔진을 넓히라고 알린다.
import { existsSync, readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BookV2 } from "../../../../src/components/paid/v2/BookV2";
import { buildBookV2View, type StoredBookLike } from "../../../../src/lib/paid/v2/view";
import type { BookSlots } from "../../../../src/lib/paid/v2/slots";
import { AnnualV2 } from "../../../../src/components/paid/v2/AnnualV2";
import { buildAnnualView, type AnnualBookLike } from "../../../../src/lib/paid/v2/annualView";
import type { AnnualSlots } from "../../../../src/lib/paid/v2/annualSlots";
import { parseAnnualInput } from "../../../../src/lib/paid/v2/annualInput";
import { isAnnualZiwei } from "../../../../src/lib/paid/v2/ziwei";
import { isAnnualMyeongri } from "../../../../src/lib/paid/v2/myeongri";

/** INT-2: 신년 전용 클래스(yr* · zw*)는 annual.module.css로 옮겼다 — 엔진은 두 파일을 그 순서(AnnualV2가 부르는 차례)로 이어 읽는다. */
const BOOK_CSS = readFileSync("src/components/paid/v2/book.module.css", "utf8"), ANNUAL_CSS = readFileSync("src/components/paid/v2/annual.module.css", "utf8");
const CSS = `${BOOK_CSS}\n${ANNUAL_CSS}`;

/* ---------- CSS ---------- */
type Decls = Record<string, string>;
type Rule = { sel: string; order: number; decls: Decls };
const parseDecls = (b: string): Decls => Object.fromEntries(b.split(";").map(d => d.trim()).filter(Boolean).map(d => { const k = d.indexOf(":"); return [d.slice(0, k).trim(), d.slice(k + 1).trim()]; }));
function parseCss(css: string): { rules: Rule[]; skipped: string[] } {
  const src = css.replace(/\/\*[\s\S]*?\*\//g, ""), rules: Rule[] = [], skipped: string[] = [];
  let i = 0, order = 0;
  while (i < src.length) {
    const open = src.indexOf("{", i);
    if (open < 0) break;
    const head = src.slice(i, open).trim();
    let depth = 1, j = open + 1;
    while (j < src.length && depth) { if (src[j] === "{") depth++; else if (src[j] === "}") depth--; j++; }
    const body = src.slice(open + 1, j - 1);
    if (head.startsWith("@")) skipped.push(head);
    else for (const sel of head.split(",")) rules.push({ sel: sel.trim(), order: order++, decls: parseDecls(body) });
    i = j;
  }
  return { rules, skipped };
}

type Simple = { tag: string | null; classes: string[]; attrs: [string, string | null][]; pseudos: { name: string; arg?: string }[] };
type Part = { c: Simple; comb: " " | ">" | null };
function parseCompound(s: string): Simple {
  const out: Simple = { tag: null, classes: [], attrs: [], pseudos: [] };
  const re = /^([a-z][a-z0-9-]*|\*)|\.([A-Za-z_][\w-]*)|\[([\w-]+)(?:="([^"]*)")?\]|:([\w-]+)(?:\(([^)]*)\))?/y;
  let k = 0;
  while (k < s.length) {
    re.lastIndex = k;
    const m = re.exec(s);
    if (!m) throw new Error(`선택자를 못 읽음: ${s} @${k}`);
    if (m[1]) out.tag = m[1] === "*" ? null : m[1];
    else if (m[2]) out.classes.push(m[2]);
    else if (m[3]) out.attrs.push([m[3], m[4] ?? null]);
    else if (m[5]) out.pseudos.push({ name: m[5], arg: m[6] });
    k = re.lastIndex;
  }
  return out;
}
function parseSel(sel: string): Part[] | null {
  if (sel.includes("::")) return null; // 가상 요소: 요소 자체 규칙 아님
  if (/[+~]/.test(sel.replace(/\([^)]*\)/g, ""))) throw new Error(`형제 결합자는 엔진 밖: ${sel}`);
  // 괄호 · 대괄호 밖의 공백 · > 에서만 자른다(:nth-child(5n + 1) 안은 그대로).
  const toks: string[] = [];
  let buf = "", depth = 0;
  for (const ch of sel.trim()) {
    if (ch === "(" || ch === "[") depth++;
    if (ch === ")" || ch === "]") depth--;
    if (!depth && (ch === " " || ch === ">")) { if (buf) toks.push(buf); buf = ""; if (ch === ">") toks.push(">"); continue; }
    buf += ch;
  }
  if (buf) toks.push(buf);
  const parts: Part[] = [];
  let comb: Part["comb"] = null;
  for (const t of toks) { if (t === ">") { comb = ">"; continue; } parts.push({ c: parseCompound(t), comb: parts.length ? (comb ?? " ") : null }); comb = null; }
  return parts;
}
const STRUCT = new Set(["first-child", "last-child", "first-of-type", "nth-child", "not"]);
function specOf(c: Simple): [number, number, number] {
  let b = c.classes.length + c.attrs.length, t = c.tag ? 1 : 0;
  for (const p of c.pseudos) { if (p.name === "not") { const s = specOf(parseCompound(p.arg ?? "")); b += s[1]; t += s[2]; } else b += 1; }
  return [0, b, t];
}
const spec = (parts: Part[]) => parts.map(p => specOf(p.c)).reduce((a, s) => [a[0] + s[0], a[1] + s[1], a[2] + s[2]] as [number, number, number], [0, 0, 0] as [number, number, number]);

/* ---------- 정적 마크업 → 나무 ---------- */
type Node = { tag: string; attrs: Record<string, string>; classes: string[]; parent: Node | null; kids: Node[]; text: string };
const VOID = new Set(["br", "img", "input", "hr", "meta", "link", "source", "wbr", "area", "base", "col", "embed", "track"]);
/** vitest CSS 모듈 이름(_이름_해시) → 원래 이름. */
const local = (c: string) => /^_(.+)_[0-9a-z]{5,8}$/i.exec(c)?.[1] ?? c;
function parseHtml(html: string): Node {
  const root: Node = { tag: "#root", attrs: {}, classes: [], parent: null, kids: [], text: "" };
  let cur = root;
  const re = /<(\/?)([a-zA-Z][\w-]*)((?:\s+[\w:-]+(?:="[^"]*")?)*)\s*(\/?)>|([^<]+)/g;
  for (let m: RegExpExecArray | null; (m = re.exec(html)); ) {
    if (m[5] !== undefined) { cur.text += m[5]; continue; }
    const [, close, tagRaw, attrStr, self] = m, tag = tagRaw.toLowerCase();
    if (close) { if (cur.tag !== tag) throw new Error(`닫는 태그 어긋남 ${tag} ≠ ${cur.tag}`); cur = cur.parent!; continue; }
    const attrs = Object.fromEntries([...attrStr.matchAll(/([\w:-]+)(?:="([^"]*)")?/g)].map(a => [a[1], a[2] ?? ""]));
    const n: Node = { tag, attrs, classes: (attrs.class ?? "").split(/\s+/).filter(Boolean).map(local), parent: cur, kids: [], text: "" };
    cur.kids.push(n);
    if (!self && !VOID.has(tag)) cur = n;
  }
  return root;
}
const all = (n: Node): Node[] => n.kids.flatMap(k => [k, ...all(k)]);
const elKids = (n: Node | null) => (n ? n.kids : []);
function nth(arg: string, i: number): boolean {
  const a = arg.replace(/\s+/g, "");
  const m = /^(?:(-?\d*)n)?([+-]?\d+)?$/.exec(a);
  if (!m) throw new Error(`nth 못 읽음 ${arg}`);
  const A = m[1] === undefined ? 0 : m[1] === "" ? 1 : m[1] === "-" ? -1 : Number(m[1]), B = Number(m[2] ?? 0);
  return A === 0 ? i === B : (i - B) / A >= 0 && Number.isInteger((i - B) / A);
}
function matchSimple(el: Node, c: Simple): boolean {
  if (c.tag && el.tag !== c.tag) return false;
  for (const k of c.classes) if (!el.classes.includes(k)) return false;
  for (const [k, v] of c.attrs) { if (!(k in el.attrs)) return false; if (v !== null && el.attrs[k] !== v) return false; }
  const sib = elKids(el.parent), i = sib.indexOf(el);
  for (const p of c.pseudos) {
    if (!STRUCT.has(p.name)) return false; // :hover 같은 상태 — 정적 상태에선 안 걸림
    if (p.name === "first-child" && i !== 0) return false;
    if (p.name === "last-child" && i !== sib.length - 1) return false;
    if (p.name === "first-of-type" && sib.find(s => s.tag === el.tag) !== el) return false;
    if (p.name === "nth-child" && !nth(p.arg ?? "", i + 1)) return false;
    if (p.name === "not" && matchSimple(el, parseCompound(p.arg ?? ""))) return false;
  }
  return true;
}
function matches(el: Node, parts: Part[], i = parts.length - 1): boolean {
  if (!matchSimple(el, parts[i].c)) return false;
  if (i === 0) return true;
  if (parts[i].comb === ">") return !!el.parent && el.parent.tag !== "#root" && matches(el.parent, parts, i - 1);
  for (let p = el.parent; p && p.tag !== "#root"; p = p.parent) if (matches(p, parts, i - 1)) return true;
  return false;
}

type Hit = { rule: Rule; parts: Part[]; spec: [number, number, number] };
const cmp = (a: Hit, b: Hit) => a.spec[0] - b.spec[0] || a.spec[1] - b.spec[1] || a.spec[2] - b.spec[2] || a.rule.order - b.rule.order;
function cascade(el: Node, rules: { rule: Rule; parts: Part[] }[]): { value: Record<string, string>; from: Record<string, Hit> } {
  const hits = rules.filter(r => matches(el, r.parts)).map(r => ({ ...r, spec: spec(r.parts) })).sort(cmp);
  const value: Record<string, string> = {}, from: Record<string, Hit> = {};
  for (const h of hits) for (const [k, v] of Object.entries(h.rule.decls)) { value[k] = v; from[k] = h; }
  return { value, from };
}

/* ---------- 시험 ---------- */
const { rules: RAW, skipped } = parseCss(CSS);
const RULES = RAW.map(rule => ({ rule, parts: parseSel(rule.sel) })).filter((r): r is { rule: Rule; parts: Part[] } => r.parts !== null);

describe("CSS 엔진 스스로 확인", () => {
  // PKG-1 03: popover를 모르는 브라우저용 말풍선 숨김(@supports not selector(:popover-open))도 뺀다 — 이 엔진은 popover를 아는 브라우저 기준.
  it("규칙을 읽고, 빼는 @-블록은 동작 줄이기 · keyframes · popover 없는 브라우저 대비뿐", () => {
    expect(RULES.length).toBeGreaterThan(150);
    expect(skipped.every(s => /^@media \(prefers-reduced-motion: reduce\)|^@keyframes |^@supports not selector\(:popover-open\)/.test(s)), skipped.join(" | ")).toBe(true);
  });
  it("겹침 계산: 더 구체적인 규칙 → 같으면 나중 규칙", () => {
    const tree = parseHtml('<div class="_a_9c5a85"><span class="_b_9c5a85">x</span><span>y</span></div>');
    const rs = parseCss(".a span { color: red; display: block } .b { color: blue } .a > .b { display: grid }").rules.map(rule => ({ rule, parts: parseSel(rule.sel)! }));
    const [b, plain] = all(tree).filter(n => n.tag === "span");
    expect(cascade(b, rs).value).toEqual({ color: "red", display: "grid" });
    expect(cascade(plain, rs).value).toEqual({ color: "red", display: "block" });
  });
});

describe("INT-2 0: 신년 CSS 분리(종합 책 JS에 신년 클래스 이름표가 실리지 않게)", () => {
  const classesOf = (css: string) => new Set([...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/\.([A-Za-z_][\w-]*)/g)].map(m => m[1]));
  it("book.module.css에 신년 전용 클래스(yr* · zw*) 0 · annual.module.css에는 신년 전용 클래스만", () => {
    expect([...classesOf(BOOK_CSS)].filter(c => /^(yr|zw)[A-Z]/.test(c))).toEqual([]);
    expect([...classesOf(ANNUAL_CSS)].filter(c => !/^(yr|zw)[A-Z]/.test(c))).toEqual([]);
  });
  it("두 파일이 같은 클래스 이름을 함께 정의하지 않는다", () => {
    const book = classesOf(BOOK_CSS);
    expect([...classesOf(ANNUAL_CSS)].filter(c => book.has(c))).toEqual([]);
  });
});

describe("D: 문서가 화면보다 넓어지지 않는다", () => {
  const decl = (sel: string) => RAW.filter(r => r.sel === sel).reduce<Decls>((a, r) => ({ ...a, ...r.decls }), {});
  it(".book overflow-x clip(끈적한 목차는 그대로 — clip은 스크롤 상자를 만들지 않는다)", () => expect(decl(".book")["overflow-x"]).toBe("clip"));
  it(".dialWrap overflow hidden(돌아가는 명반 상자가 문서를 넓히지 않게)", () => expect(decl(".dialWrap").overflow).toBe("hidden"));
});

describe("R-1.2 A: 장 목차 띠 바탕(비침 0)", () => {
  const decl = (sel: string) => RAW.filter(r => r.sel === sel).reduce<Decls>((a, r) => ({ ...a, ...r.decls }), {});
  const px = (v: string) => Number(/^(\d+(?:\.\d+)?)px$/.exec(v.trim())?.[1] ?? NaN);
  const navH = px(decl(".book")["--nav-h"] ?? "");
  it("띠: 끈적(top 0) · 불투명 잉크 바탕 · 아래 선 · 높이 = --nav-h", () => {
    expect(decl(".nav")).toMatchObject({ position: "sticky", top: "0", background: "var(--ink)", height: "var(--nav-h)" });
    expect(decl(".nav")["border-bottom"]).toMatch(/^1px solid /);
    expect(navH).toBeGreaterThanOrEqual(36 + 2 * 10); // 칩 36 + 위아래 10
  });
  it("띠 바탕을 반투명 · 투명으로 바꾸는 규칙이 없다(상태 규칙 포함)", () => {
    const bad = RAW.filter(r => /(^|[\s>])\.nav(?![\w-])/.test(r.sel) && !/\.nav\s+a|::/.test(r.sel))
      .flatMap(r => Object.entries(r.decls).filter(([k, v]) => /^(background|background-color|opacity|backdrop-filter)$/.test(k) && !(k === "background" && v === "var(--ink)")).map(([k, v]) => `${r.sel} ${k}: ${v}`));
    expect(bad).toEqual([]);
  });
  it("장: scroll-margin-top ≥ 띠 높이(칩으로 온 장 머리가 띠에 가리지 않는다)", () => {
    const m = /^calc\(var\(--nav-h\) \+ (\d+)px\)$/.exec(decl(".chapter")["scroll-margin-top"] ?? "");
    expect(m, decl(".chapter")["scroll-margin-top"]).not.toBeNull();
    expect(Number(m![1])).toBeGreaterThanOrEqual(0);
  });
});

const BOOK = ".cache/paid/reader/p37c.json", SLOTS = ".cache/paid/v2/p37c-slots.json";
describe.skipIf(!existsSync(BOOK) || !existsSync(SLOTS))("A: 그린 책(유나 p37c, 로컬 .cache)", () => {
  const html = existsSync(BOOK) && existsSync(SLOTS)
    ? renderToStaticMarkup(createElement(BookV2, { v: buildBookV2View(JSON.parse(readFileSync(BOOK, "utf8")) as StoredBookLike, JSON.parse(readFileSync(SLOTS, "utf8")) as BookSlots) }))
    : "<div></div>";
  const tree = parseHtml(html), els = all(tree);
  const root = els.find(n => n.classes.includes("book"));
  /** 3D가 켜진 상태(뿌리 속성)도 같이 본다 — 상태 규칙이 부품을 덮는지. */
  const STATES: Record<string, Record<string, string>> = { 정적: {}, "3D 켬": { "data-gl": "on", "data-gl-s3": "live", "data-gl-s4": "live", "data-gl-s6": "live", "data-motion": "on" } };

  it("책을 그렸다(뿌리 .book · 컨설팅 다섯)", () => {
    expect(root).toBeDefined();
    expect(els.filter(n => n.classes.includes("cIcon")).length).toBe(5);
  });
  for (const [state, attrs] of Object.entries(STATES)) {
    describe(state, () => {
      const set = () => { if (root) { for (const k of Object.keys(STATES["3D 켬"])) delete root.attrs[k]; Object.assign(root.attrs, attrs); } };
      it("컨설팅 아이콘: 원 가운데(grid · center) · 검은 글자(--ink) · 금색 원 — 모두 .cIcon 자기 규칙에서", () => {
        set();
        for (const el of els.filter(n => n.classes.includes("cIcon"))) {
          const { value, from } = cascade(el, RULES);
          expect([...el.text.trim()].length, `아이콘 글자 1~2자(일 · 돈 · 사랑 · 관계 · 마음): ${el.text}`).toBeGreaterThan(0);
          expect([...el.text.trim()].length).toBeLessThanOrEqual(2);
          // 포인트 색은 상품 토큰 --accent(MAT-3.2) — 종합은 금색(ROOT_STYLE --accent = GOLD, 아래 시험).
          expect({ display: value.display, "place-items": value["place-items"], color: value.color, background: value.background }).toEqual({ display: "grid", "place-items": "center", color: "var(--ink)", background: "var(--accent)" });
          for (const k of ["display", "color", "place-items"]) expect(from[k].rule.sel, k).toBe(".cIcon");
        }
      });
      it("컨설팅 제목 · 부제 · 운명 카드 · 고민 머리말은 자기 클래스 규칙으로 꾸민다", () => {
        set();
        const one = (cls: string) => { const el = els.find(n => n.classes.includes(cls)); expect(el, cls).toBeDefined(); return cascade(el!, RULES).value; };
        expect(one("cSub")).toMatchObject({ display: "block", color: "var(--mist)" });
        expect(one("cTitle")["font-size"]).toBe("var(--t-17)");
        expect(one("fateKicker").color).toBe("var(--fate)");
        expect(one("worryKicker").color).toBe("var(--accent)");
      });
      it("같은 꼴 전수: 클래스가 있는 요소의 자기 규칙 속성을 부모의 태그 선택자가 덮지 않는다", () => {
        set();
        const bad: string[] = [];
        for (const el of els) {
          if (!el.classes.length) continue;
          const own = new Set(RULES.filter(r => r.parts[r.parts.length - 1].c.classes.some(c => el.classes.includes(c)) && matches(el, r.parts)).flatMap(r => Object.keys(r.rule.decls)));
          const { from } = cascade(el, RULES);
          for (const k of own) {
            const last = from[k].parts[from[k].parts.length - 1].c;
            if (!last.classes.some(c => el.classes.includes(c))) bad.push(`${el.tag}.${el.classes.join(".")} ${k} ← ${from[k].rule.sel}`);
          }
        }
        expect([...new Set(bad)]).toEqual([]);
      });
    });
  }

  describe("R-1.2: 그린 책의 띠 · 카드 차례", () => {
    it("A: 그린 목차 띠(nav)는 정적 · 3D 켬 모두 잉크 바탕 · 끈적, 모든 장(section)은 scroll-margin-top 띠 높이 이상", () => {
      const nav = els.find(n => n.tag === "nav");
      expect(nav).toBeDefined();
      const chapters = els.filter(n => n.classes.includes("chapter"));
      expect(chapters.length).toBeGreaterThanOrEqual(8);
      for (const attrs of Object.values(STATES)) {
        if (root) { for (const k of Object.keys(STATES["3D 켬"])) delete root.attrs[k]; Object.assign(root.attrs, attrs); }
        expect(cascade(nav!, RULES).value).toMatchObject({ position: "sticky", background: "var(--ink)", height: "var(--nav-h)" });
        for (const ch of chapters) expect(cascade(ch, RULES).value["scroll-margin-top"]).toBe("calc(var(--nav-h) + 8px)");
      }
    });
    /** 칸 이름 → 2.2 차례 번호. 그림(오행 막대 · 대운 해)은 요약 뒤 · 장면 앞. 시안 표시는 맨 끝. */
    const ROLE: [string, (n: Node) => boolean][] = [
      ["헤드라인", n => n.classes.includes("dHead") || n.tag === "b"],
      ["확신도 · 칩", n => n.classes.includes("conf") || n.classes.includes("chips")],
      ["요약", n => n.classes.includes("dSum")],
      ["그림", n => n.classes.includes("bars5") || n.classes.includes("years")],
      ["장면", n => n.classes.includes("dScene")],
      ["풀이", n => n.classes.includes("dBody") || n.classes.includes("body")],
      ["해 볼 것 · 피할 것", n => n.classes.includes("try")],
      ["근거 보기", n => n.classes.includes("why")],
      ["시안", n => n.classes.includes("draft")],
    ];
    const order = (box: Node) => box.kids.filter(k => !(box.classes.includes("split") && k.tag === "span" && !k.classes.length)).map(k => {
      const i = ROLE.findIndex(([, f]) => f(k));
      return { i, name: i < 0 ? `모르는 칸 ${k.tag}.${k.classes.join(".")}` : ROLE[i][0] };
    });
    it("E: 발견 카드 전부 — 헤드라인 → 확신도 · 칩 → 요약 → (그림) → 장면 → 풀이 → 해 볼 것 → 근거 보기", () => {
      const cards = els.filter(n => n.classes.includes("dcard"));
      expect(cards.length).toBeGreaterThan(15);
      const bad: string[] = [];
      for (const c of cards) {
        const o = order(c), head = c.kids[0];
        if (!head?.classes.includes("dHead")) bad.push(`첫 칸이 헤드라인이 아님: ${o.map(x => x.name).join(" → ")}`);
        if (o.some(x => x.i < 0) || o.some((x, k) => k > 0 && x.i < o[k - 1].i)) bad.push(`${head?.text ?? "?"}: ${o.map(x => x.name).join(" → ")}`);
      }
      expect(bad).toEqual([]);
    });
    it("B: 3D 켬에 감추는 2D는 3D가 같은 정보를 그리는 셋뿐(고리 그림 · 채운 구슬 · 운명 카드) — 명반 원판 · 세모 · 별, 만세력 칸 · 글자, 빈 구슬 점선은 그대로", () => {
      const look = (el: Node) => { const v = cascade(el, RULES).value; return { opacity: v.opacity ?? "1", visibility: v.visibility ?? "visible", display: v.display ?? "", color: v.color ?? "" }; };
      const set = (attrs: Record<string, string>) => { if (root) { for (const k of Object.keys(STATES["3D 켬"])) delete root.attrs[k]; Object.assign(root.attrs, attrs); } };
      const MOTION = { "data-motion": "on" }; // 등장 연출(.rv)은 3D와 무관 — 같은 움직임 상태끼리 견준다
      set(MOTION); const before = els.map(look);
      set(STATES["3D 켬"]); const after = els.map(look);
      const hidden = els.filter((el, i) => (after[i].opacity === "0" && before[i].opacity !== "0") || (after[i].visibility === "hidden" && before[i].visibility !== "hidden") || (after[i].display === "none" && before[i].display !== "none"));
      const name = (el: Node) => `${el.parent?.classes[0] ?? el.parent?.tag} > ${el.tag}${el.classes.length ? "." + el.classes.join(".") : ""}${"data-empty" in el.attrs ? "[data-empty]" : ""}`;
      expect([...new Set(hidden.map(name))].sort()).toEqual(["orbBall > i", "ring > svg", "fateStage > div.fateCard"].sort());
      // 명반 원판(svg)과 그 안 세모 · 별 · 칸 이름, 만세력 칸은 3D 켬에도 정적과 같다.
      const dial = els.find(n => n.classes.includes("dialWrap"));
      expect(dial && all(dial).some(n => n.tag === "svg")).toBe(true);
      for (const el of [...all(dial!), ...els.filter(n => n.classes.includes("cell"))]) expect(after[els.indexOf(el)], name(el)).toEqual(before[els.indexOf(el)]);
      const cellBg = (st: Record<string, string>) => { set(st); return els.filter(n => n.classes.includes("cell")).map(n => cascade(n, RULES).value.background); };
      expect(cellBg(STATES["3D 켬"])).toEqual(cellBg(MOTION));
      set(STATES.정적);
    });
    it("E: 갈림 상자(x1) — 이름표 다음 헤드라인 → 확신도 · 칩 → 풀이(칩이 풀이 아래로 가지 않는다)", () => {
      const box = els.find(n => n.classes.includes("split"));
      expect(box).toBeDefined();
      expect(order(box!).map(x => x.name)).toEqual(["헤드라인", "확신도 · 칩", "풀이"]);
    });
  });
});

// R-1.3: 신년운(유나 2027)도 같은 CSS를 쓴다 — 같은 꼴 전수 · 띠 · 장 scroll-margin을 같은 엔진으로 본다. MAT-3.1: 칸 v2 + 입력(7장 한 줄 · 9장 다시 부르기)까지 그린다.
const ANNUAL = ".cache/paid/reader/r13-annual-P1-2027.json", ANNUAL_SLOTS = ".cache/paid/v2/mat31-annual-P1-2027-slots.json", ANNUAL_INPUT = ".cache/paid/v2/mat31-annual-P1-2027-input.json", ANNUAL_ZIWEI = ".cache/paid/v2/r13-annual-P1-2027-ziwei.json", ANNUAL_MYEONGRI = ".cache/paid/v2/r13-annual-P1-2027-myeongri.json";
const annualHave = [ANNUAL, ANNUAL_SLOTS, ANNUAL_INPUT, ANNUAL_ZIWEI, ANNUAL_MYEONGRI].every(f => existsSync(f));
const annualZiwei = () => { const z: unknown = JSON.parse(readFileSync(ANNUAL_ZIWEI, "utf8")); if (!isAnnualZiwei(z)) throw new Error("자미 값 꼴"); return z; };
const annualMyeongri = () => { const m: unknown = JSON.parse(readFileSync(ANNUAL_MYEONGRI, "utf8")); if (!isAnnualMyeongri(m)) throw new Error("명리 값 꼴"); return m; };
const annualLine = () => { const r = parseAnnualInput(JSON.parse(readFileSync(ANNUAL_INPUT, "utf8"))); if (!r.ok) throw new Error("입력 오류"); return r.input.line; };
describe.skipIf(!annualHave)("R-1.3: 그린 신년운(유나 2027, 로컬 .cache)", () => {
  const html = annualHave
    ? renderToStaticMarkup(createElement(AnnualV2, { v: buildAnnualView(JSON.parse(readFileSync(ANNUAL, "utf8")) as AnnualBookLike, JSON.parse(readFileSync(ANNUAL_SLOTS, "utf8")) as AnnualSlots, annualLine(), annualZiwei(), annualMyeongri()) }))
    : "<div></div>";
  const tree = parseHtml(html), els = all(tree);
  const root = els.find(n => n.classes.includes("book"));
  const ON = { "data-gl": "on", "data-gl-s3": "live", "data-gl-s4": "live", "data-gl-s6": "live", "data-motion": "on" };
  for (const [state, attrs] of Object.entries({ 정적: {}, "3D 켬": ON } as Record<string, Record<string, string>>)) {
    it(`${state}: 같은 꼴 전수 — 클래스가 있는 요소의 자기 규칙 속성을 부모의 태그 선택자가 덮지 않는다`, () => {
      expect(root).toBeDefined();
      for (const k of Object.keys(ON)) delete root!.attrs[k];
      Object.assign(root!.attrs, attrs);
      const bad: string[] = [];
      for (const el of els) {
        if (!el.classes.length) continue;
        const own = new Set(RULES.filter(r => r.parts[r.parts.length - 1].c.classes.some(c => el.classes.includes(c)) && matches(el, r.parts)).flatMap(r => Object.keys(r.rule.decls)));
        const { from } = cascade(el, RULES);
        for (const k of own) {
          const last = from[k].parts[from[k].parts.length - 1].c;
          if (!last.classes.some(c => el.classes.includes(c))) bad.push(`${el.tag}.${el.classes.join(".")} ${k} ← ${from[k].rule.sel}`);
        }
      }
      expect([...new Set(bad)]).toEqual([]);
    });
  }
  it("띠(nav) 하나 · 모든 장 scroll-margin-top이 띠 높이 이상", () => {
    expect(els.filter(n => n.tag === "nav").length).toBe(1);
    const chapters = els.filter(n => n.classes.includes("chapter"));
    expect(chapters.length).toBe(12); // INT-2 판 2.2: 3장(올해 네 별)이 더해져 10 → 11 · R-2.1: 12 → PKG-1 01: 답의 카드 + 나의 한 줄을 11장 하나로 합쳐 11 → PKG-1 02: 4장 올해의 카드(타로 ①)를 그려 12(0장 표지는 chapter 클래스 없음)
    for (const c of chapters) expect(cascade(c, RULES).value["scroll-margin-top"]).toBe("calc(var(--nav-h) + 8px)");
  });
  it("히트맵 칸은 세기 넷(0~3)만 · 색은 토큰", () => {
    const cells = els.filter(n => n.classes.includes("heatCell"));
    expect(cells.length).toBe(78 + 4);
    expect(new Set(cells.map(c => c.attrs["data-l"]))).toEqual(new Set(["0", "1", "2", "3"]));
    for (const l of ["0", "1", "2", "3"]) expect(cascade(cells.find(c => c.attrs["data-l"] === l)!, RULES).value.background).toMatch(/var\(--/);
  });
});
