/**
 * P2-D 답 1장 1(2026-12-03, 호출 0): 작가에게 가는 글 재료(카드 · 뱅크 · DB · 장 질문 · 노트 · 판정 규칙 글)의 1인칭을 센다.
 * 작가 입력은 run.ts와 같은 함수(buildProductBook → buildWriterInput)로 만든다 — 표준 명세(37권) + 결정론 가상 인물(--n명 × 종합 · 커리어 · 연애 · 세운 · 대운 · 궁합 1).
 * 이름표(시선 이름 「내가 본 나(측정)」 · 판정 종류 「나와 남 차이」 · 장 제목)는 상품 이름이라 세지 않는다(P2-D 답 1장 1).
 * 지식 DB 통째(명리 특징 · 자미 별 · 사화 · MBTI · fusion · mbtiLinks · 자미 MBTI 규칙)도 카드에 실리는 칸만 같은 기준으로 센다 — 1인칭 → 2인칭 바꿈(textChecks.firstToSecond)이 있으면 바꾼 뒤 남는 수도 센다.
 *   NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/p2e-first-person.ts <기준일> <출력 json> [--n 40] [명세…]
 */
import { writeFileSync } from "node:fs";
import { loadKnowledge } from "@/lib/brief/knowledge";
import { loadZiweiKnowledge } from "@/lib/ziwei/knowledge";
import type { CompatCategory } from "@/lib/compat/score";
import { LENS_NAME } from "@/lib/paid/cards/types";
import { buildFixtureSnapshot } from "@/lib/paid/measure/fixture";
import { FACET_IDS, FACET_TEXT, MAIN_FACETS, MBTI_TYPES, type FacetId } from "@/lib/paid/measure/snapshot";
import { findPerson, PLACE_SEOUL, type PaidPerson } from "@/lib/paid/people";
import { buildProductBook, parseProductSpec } from "@/lib/paid/products/books";
import { fixText } from "@/lib/paid/review";
import * as T from "@/lib/paid/textChecks";
import { writerKnowledge } from "@/lib/writer/publish";

const argv = process.argv.slice(2), flag = (k: string) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : null);
const [asOf, out] = argv;
if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf ?? "") || !out) throw new Error("usage: p2e-first-person.ts <YYYY-MM-DD> <out.json> [--n 40] [spec…]");
const N = Number(flag("--n") ?? 40);
const specs = argv.slice(2).filter((x, i, a) => x !== "--n" && a[i - 1] !== "--n");
const fx = T as unknown as Record<string, unknown>;
const conv = fx.firstToSecond as undefined | ((s: string, who: string) => string);

// ── 결정론 가상 인물 ─────────────────────────────
let seed = 20261203;
const rnd = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = <X,>(xs: readonly X[]): X => xs[Math.floor(rnd() * xs.length)];
const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
const NAMES = ["서연", "지훈", "하은", "도윤", "수아", "시우", "지아", "주원", "예린", "건우"];
const synth: PaidPerson[] = Array.from({ length: N }, (_, i) => {
  const id = `X${i + 1}`, y = int(1965, 2006), mo = int(1, 12), d = int(1, 28);
  const measured = rnd() < 0.85, friends = measured && rnd() < 0.8 ? int(1, 4) : 0;
  const self = Object.fromEntries(FACET_IDS.map(f => [f, int(3, 97)])) as Record<FacetId, number>;
  const others = Object.fromEntries(MAIN_FACETS.map(f => [f, Math.max(0, Math.min(100, self[f] + int(-35, 35)))])) as Partial<Record<FacetId, number>>;
  const mbti = rnd() < 0.9 ? pick(MBTI_TYPES) : null;
  return {
    id, callName: pick(NAMES), gender: rnd() < 0.5 ? "MALE" : "FEMALE",
    birth: { date: `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`, calendar: "solar", time: rnd() < 0.85 ? `${String(int(0, 23)).padStart(2, "0")}:${String(int(0, 59)).padStart(2, "0")}` : null, place: PLACE_SEOUL },
    snapshot: measured ? buildFixtureSnapshot({ userId: id, measuredAt: "2026-11-30T00:00:00.000Z", mbti, self, ...(friends ? { others } : {}), friends: Array.from({ length: friends }, () => ({ closeness: pick([1, 2, 3] as const), rounds: 2, words: [int(0, 39), int(0, 39), int(0, 39)] })), selfWords: [int(0, 39), int(0, 39), int(0, 39)] }) : null,
    ...(measured ? {} : { mbti }),
    note: "p2e 가상 인물(결정론)",
  };
});
const find = (id: string) => findPerson(id) ?? synth.find(p => p.id === id);
const CATS: readonly CompatCategory[] = ["love", "marriage", "parentChild", "coworker", "managerReport", "businessPartner", "friendship"];
const synthSpecs = synth.flatMap((p, i) => [`comprehensive:${p.id}`, `career:${p.id}`, `love:${p.id}`, `annual:${p.id}:2027`, `major:${p.id}`, `compat-${pick(CATS)}:${p.id}:${synth[(i + 1) % synth.length].id}:${rnd() < 0.5 ? "A" : "B"}`]);

// ── 작가 입력의 1인칭 ─────────────────────────────
const LABELS = new Set<string>([...Object.values(LENS_NAME), "나와 남 차이"]);
/** 이름표는 글 안에 끼어 있어도 뺀 뒤 센다(시선 이름 · 판정 종류 「나와 남 차이」 · 「나만 아는 나」 · 자학 면 양끝 이름 · 장 제목) — 고치기 전후 같은 기준. */
const KEEP = [...LABELS, "나만 아는 나", FACET_TEXT.selfdp.low, FACET_TEXT.selfdp.high].sort((a, b) => b.length - a.length);
const stripLabels = (t: string, titles: readonly string[]) => [...titles, ...KEEP].reduce((a, l) => (l ? a.split(l).join(" ") : a), t);
const strings = (v: unknown, path: string, acc: [string, string][] = []): [string, string][] => { if (typeof v === "string") acc.push([path, v]); else if (Array.isArray(v)) v.forEach((x, i) => strings(x, `${path}[${i}]`, acc)); else if (v && typeof v === "object") for (const [kk, x] of Object.entries(v)) strings(x, path ? `${path}.${kk}` : kk, acc); return acc; };
const kindOf = (p: string): string => {
  if (/^chapters\[\d+\]\.title$/.test(p)) return "장 제목(이름표)";
  if (/\.questions\[\d+\]$/.test(p)) return "장 질문";
  if (/\.notes\[\d+\]$/.test(p)) return "장 notes";
  if (/\.judgements\[\d+\]\.(why\[\d+\]|scene)$/.test(p)) return "판정 규칙 글(why · scene)";
  if (/\.cards\[\d+\]\.(name|where)$/.test(p)) return "카드 이름 · 근거 줄";
  if (/\.cards\[\d+\]\./.test(p)) return "카드 글";
  return p.startsWith("chapters") ? "장 기타" : `기타(${p.replace(/\[\d+\]/g, "[]").split(".").slice(0, 2).join(".")})`;
};
const k = loadKnowledge(), kv = writerKnowledge().version, dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
type Hit = { kind: string; text: string; books: number; first: string };
const hits = new Map<string, Hit>(), perKind: Record<string, number> = {}, books: { spec: string; fp: number; label: number }[] = [];
const all = [...(specs.length ? specs : []), ...synthSpecs];
for (const s of all) {
  let b; try { b = buildProductBook(parseProductSpec(s, find), asOf, kv, dims, find); } catch (e) { books.push({ spec: `${s} (오류 ${String(e).slice(0, 60)})`, fp: -1, label: 0 }); continue; }
  let fp = 0, label = 0;
  const titles = ((b.input.payload as { chapters?: { title: string }[] }).chapters ?? []).map(c => c.title);
  for (const [p, t] of strings(b.input.payload, "")) {
    if (!T.hasFirstPerson(t)) continue;
    const kind = kindOf(p);
    if (LABELS.has(t) || kind === "장 제목(이름표)" || !T.hasFirstPerson(stripLabels(t, titles))) { label++; continue; }
    fp++; perKind[kind] = (perKind[kind] ?? 0) + 1;
    const key = `${kind}\u0000${t}`, h = hits.get(key);
    if (h) h.books++; else hits.set(key, { kind, text: t, books: 1, first: `${s} ${p}` });
  }
  books.push({ spec: s, fp, label });
}

// ── 지식 DB 통째(카드에 실리는 칸) ───────────────────
type Src = { where: string; text: string };
const src: Src[] = [];
const add = (where: string, t: unknown) => { if (typeof t === "string" && t) src.push({ where, text: fixText(t) }); };
const anyReq = (s: { requires?: { relationship: string; children: string; job: string } }) => !s.requires || (s.requires.relationship === "any" && s.requires.children === "any" && s.requires.job === "any");
const scenesIn = (where: string, sc: unknown) => { for (const [d, list] of Object.entries((sc ?? {}) as Record<string, { text: string; broad?: string; requires?: { relationship: string; children: string; job: string } }[]>)) for (const [i, x] of (list ?? []).entries()) if (anyReq(x)) { add(`${where}.scenes.${d}[${i}]`, x.text); add(`${where}.scenes.${d}[${i}].broad`, x.broad); } };
type Entity = { meaning?: string; oneLiner?: string; image?: { visual?: string; metaphor?: string } | null; forYou?: { base?: string }; strengths?: string[]; overuse?: string[]; shadow?: string; shadows?: string[]; scenes?: unknown; signals?: unknown };
const entity = (where: string, e: Entity) => {
  add(`${where}.meaning`, e.meaning); add(`${where}.oneLiner`, e.oneLiner); add(`${where}.image.visual`, e.image?.visual); add(`${where}.image.metaphor`, e.image?.metaphor); add(`${where}.forYou.base`, e.forYou?.base);
  for (const [i, x] of (e.strengths ?? []).entries()) add(`${where}.strengths[${i}]`, x);
  for (const [i, x] of (e.overuse ?? []).entries()) add(`${where}.overuse[${i}]`, x);
  for (const [i, x] of (e.shadows ?? []).entries()) add(`${where}.shadows[${i}]`, x);
  add(`${where}.shadow`, e.shadow); scenesIn(where, e.scenes); scenesIn(`${where}.signals`, e.signals);
};
for (const [id, f] of k.features) entity(`myeongri:${id}`, f as unknown as Entity);
const zk = loadZiweiKnowledge();
for (const [id, s] of zk.stars) entity(`ziwei:star:${id}`, s as unknown as Entity);
for (const [id, s] of zk.mutagens) entity(`ziwei:mutagen:${id}`, s as unknown as Entity);
for (const [id, s] of zk.palaces) entity(`ziwei:palace:${id}`, s as unknown as Entity);
for (const [type, p] of k.mbti) { entity(`mbti:${type}`, p as unknown as Entity); for (const fn of (p as unknown as { cognitiveFunctions: { code: string; easy: string }[] }).cognitiveFunctions) add(`mbti:${type}:fn:${fn.code}`, fn.easy); }
for (const [, rs] of k.fusionByFeature) for (const r of rs) { add(`fusion:${r.id}.why`, r.why); add(`fusion:${r.id}.scene`, r.scene?.broad ?? r.scene?.text); }
for (const [id, f] of k.features) for (const [i, l] of ((f as unknown as { mbtiLinks?: { why: string }[] }).mbtiLinks ?? []).entries()) add(`mbtiLink:${id}[${i}].why`, l.why);
for (const [key, r] of zk.mbti) { add(`ziweiMbti:${key}.why`, r.why); add(`ziweiMbti:${key}.scene`, (r.scene as { text?: string } | undefined)?.text); }
const dbFp = src.filter(x => T.hasFirstPerson(x.text));
const dbAfter = conv ? dbFp.map(x => ({ ...x, after: conv(x.text, "당신") })) : [];
const dbLeft = dbAfter.filter(x => T.hasFirstPerson(x.after));
const byDb = (xs: readonly Src[]) => xs.reduce<Record<string, number>>((a, x) => { const d = x.where.split(":")[0]; a[d] = (a[d] ?? 0) + 1; return a; }, {});

const res = {
  asOf, code: "see git", converter: Boolean(conv), books: books.length, synth: N,
  writer: { firstPerson: [...hits.values()].reduce((a, h) => a + h.books, 0), distinct: hits.size, perKind, labelsSkipped: books.reduce((a, b) => a + b.label, 0), booksWithFp: books.filter(b => b.fp > 0).length, errors: books.filter(b => b.fp < 0).map(b => b.spec) },
  db: { strings: src.length, firstPerson: dbFp.length, byDb: byDb(dbFp), left: dbLeft.length, leftByDb: byDb(dbLeft) },
  hits: [...hits.values()].sort((a, b) => a.kind.localeCompare(b.kind) || b.books - a.books),
  dbConverted: dbAfter.map(x => ({ where: x.where, before: x.text, after: x.after })),
  dbLeft: dbLeft.map(x => ({ where: x.where, before: x.text, after: x.after })),
  perBook: books,
};
writeFileSync(out, JSON.stringify(res, null, 1));
console.log(`작가 입력 ${books.length}권(가상 ${N}명): 1인칭 ${res.writer.firstPerson}곳 · 글 ${hits.size}개 · 칸별 ${JSON.stringify(perKind)} · 이름표 ${res.writer.labelsSkipped} · 오류 ${res.writer.errors.length}`);
console.log(`지식 DB 칸 ${src.length}개 중 1인칭 ${dbFp.length} ${JSON.stringify(res.db.byDb)}${conv ? ` → 바꾼 뒤 남음 ${dbLeft.length} ${JSON.stringify(res.db.leftByDb)}` : ""}`);
