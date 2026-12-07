// R-1.1 A · D: 책 CSS 겹침 시험. BookV2를 정적 마크업으로 그리고(호출 0), book.module.css 규칙을 이 파일 안의 작은 선택자 엔진으로 직접 맞춰 본다(jsdom 없음).
//  A: 컨설팅 아이콘 글자(「일」「돈」…)는 금색 원 가운데 · 검은 글자. 부모의 태그 선택자(.cHead span 등)가 부품 자기 규칙을 덮지 않는다 — 책 전체 같은 꼴 0.
//  D: 문서가 화면보다 넓어지지 않게(.book overflow-x clip · .dialWrap overflow hidden — 넓어지면 모바일이 축소해 캔버스가 화면 아래를 못 덮는다).
// 엔진이 다루는 것: 태그 · 클래스 · [속성] · [속성="값"] · 자손 / 자식 결합자 · :first-child · :last-child · :first-of-type · :nth-child(an+b) · :not(단순).
// 가상 요소(::before 등) · @media(동작 줄이기) · @keyframes 규칙은 요소 자체에 안 붙으므로 뺀다. 형제 결합자(+ ~)가 나오면 시험이 실패해 엔진을 넓히라고 알린다.
import { existsSync, readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BookV2 } from "../../../../src/components/paid/v2/BookV2";
import { buildBookV2View, type StoredBookLike } from "../../../../src/lib/paid/v2/view";
import type { BookSlots } from "../../../../src/lib/paid/v2/slots";

const CSS = readFileSync("src/components/paid/v2/book.module.css", "utf8");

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
  it("규칙을 읽고, 빼는 @-블록은 동작 줄이기 · keyframes뿐", () => {
    expect(RULES.length).toBeGreaterThan(150);
    expect(skipped.every(s => /^@media \(prefers-reduced-motion: reduce\)|^@keyframes /.test(s)), skipped.join(" | ")).toBe(true);
  });
  it("겹침 계산: 더 구체적인 규칙 → 같으면 나중 규칙", () => {
    const tree = parseHtml('<div class="_a_9c5a85"><span class="_b_9c5a85">x</span><span>y</span></div>');
    const rs = parseCss(".a span { color: red; display: block } .b { color: blue } .a > .b { display: grid }").rules.map(rule => ({ rule, parts: parseSel(rule.sel)! }));
    const [b, plain] = all(tree).filter(n => n.tag === "span");
    expect(cascade(b, rs).value).toEqual({ color: "red", display: "grid" });
    expect(cascade(plain, rs).value).toEqual({ color: "red", display: "block" });
  });
});

describe("D: 문서가 화면보다 넓어지지 않는다", () => {
  const decl = (sel: string) => RAW.filter(r => r.sel === sel).reduce<Decls>((a, r) => ({ ...a, ...r.decls }), {});
  it(".book overflow-x clip(끈적한 목차는 그대로 — clip은 스크롤 상자를 만들지 않는다)", () => expect(decl(".book")["overflow-x"]).toBe("clip"));
  it(".dialWrap overflow hidden(돌아가는 명반 상자가 문서를 넓히지 않게)", () => expect(decl(".dialWrap").overflow).toBe("hidden"));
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
          expect({ display: value.display, "place-items": value["place-items"], color: value.color, background: value.background }).toEqual({ display: "grid", "place-items": "center", color: "var(--ink)", background: "var(--gold)" });
          for (const k of ["display", "color", "place-items"]) expect(from[k].rule.sel, k).toBe(".cIcon");
        }
      });
      it("컨설팅 제목 · 부제 · 운명 카드 · 고민 머리말은 자기 클래스 규칙으로 꾸민다", () => {
        set();
        const one = (cls: string) => { const el = els.find(n => n.classes.includes(cls)); expect(el, cls).toBeDefined(); return cascade(el!, RULES).value; };
        expect(one("cSub")).toMatchObject({ display: "block", color: "var(--mist)" });
        expect(one("cTitle")["font-size"]).toBe("var(--t-17)");
        expect(one("fateKicker").color).toBe("var(--violet)");
        expect(one("worryKicker").color).toBe("var(--gold)");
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
});
