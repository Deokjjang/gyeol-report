import "server-only";
/**
 * 자미 원리 사전(INT-2 · INTERP-01 판 2.2 §5.2 · §18) — knowledge-v5/ziwei(mutagens · stars-major* · palaces*)를 고치지 않고 읽어 원리 사전 꼴(principle.ts)로 바꾸는 어댑터. 서버 전용(node:fs).
 *  - 문장 단위로 가른다: 시키는 문장(처방 패턴) → 마무리 재료 · 강점(strengths) · forYou.base의 해요체 → 모습 · 넘침(overuse) · 그늘(shadow) → 그늘.
 *    강점의 니다체 머리 문장은 꼴(모습 = 해요체)에 못 넣어 left(「해요체로 고쳐 써야」)로 남기고, 고친 문장은 보충 파일에 출처와 함께 둔다.
 *  - 왜(원리 한 줄 · 니다체) = 보충 파일의 고친 문장 → 없으면 meaning의 첫 니다체 문장(태어난 해 꼴 · 시키는 문장 빼고). 사화 meaning은 생년 사화 꼴이 섞여 있어
 *    그해 사화 꼴로 고친 문장을 보충 파일에 둔다(화권은 원문 그대로 맞음).
 *  - 궁(palace) 강점 · 넘침 · 그늘은 「이 칸을 읽는 법」 설명이라 모습 · 그늘에 넣지 않는다(left). 궁의 모습은 그 궁에 든 별 · 사화가 만든다(별 × 궁 칸 — ziweiCell).
 *  - 당신에게는 틀 = 보충 파일 frames(무리마다 하나) — {별:이}처럼 받침에 맞춰 토씨를 고른다.
 *  - 보충 파일: src/data/paid/v2/ziwei/principle.json(규칙 4 · 틀 · 고친 문장 — 문장마다 id · from). INT-3.1: 주성 왜 11줄(「남두 · 북두」 분류 구절만 뺀 원문) · 화기 쉬운 뜻 덮어쓰기(easy). v2 재료 열 파일(materials.ts)과 꼴이 달라 하위 폴더에 둔다.
 * 이 사전의 문장 id가 브리프 재료 id다(같은 값은 책에서 한 번 — annualBrief).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { loadZiweiKnowledge, type ZiweiKnowledge } from "../../ziwei/knowledge";
import { MUTAGEN_ORDER, MUTAGEN_TABLE } from "../../ziwei/basis";
import { BODY_PALACE_NAME, MAJOR_STARS, MUTAGEN_NAMES, PALACE_NAMES, PALACES, STAR_NAMES, type MajorStarId, type MutagenId, type PalaceId, type StarId, type Stem } from "../../ziwei/ids";
import { isDirective, principleGaps, sentencesOf, type PrincipleEntry, type PrincipleFrame, type PrincipleGap, type PrincipleLine } from "./principle";
import { toneOf } from "./interpRules";

export const ZIWEI_DICT_VERSION = "ziwei-dict-1" as const;
export const ZIWEI_SUPPLEMENT_FILE = "src/data/paid/v2/ziwei/principle.json";

type SuppLine = { readonly id: string; readonly text: string; readonly from: string };
type SuppRule = { readonly id: string; readonly key: string; readonly term: string; readonly easy: string; readonly why: string; readonly frame: string; readonly looks: readonly string[]; readonly basis: readonly string[] };
export type ZiweiSupplement = {
  readonly version: string; readonly note: string;
  readonly frames: Readonly<Record<"mutagen" | "star" | "palace", { readonly id: string; readonly text: string }>>;
  readonly rules: readonly SuppRule[];
  /** INT-3.1: easy = 쉬운 뜻 덮어쓰기(화기 「마음이 오래 머묾」 — INT-2 결정 ⑨). */
  readonly entries: Readonly<Record<string, { readonly why?: SuppLine; readonly looks?: readonly SuppLine[]; readonly easy?: SuppLine }>>;
  readonly cells: Readonly<Record<string, { readonly looks?: readonly SuppLine[] }>>;
};
let suppCache: ZiweiSupplement | null = null;
export function ziweiSupplement(root = process.cwd()): ZiweiSupplement {
  if (suppCache && root === process.cwd()) return suppCache;
  const s = JSON.parse(readFileSync(join(root, ZIWEI_SUPPLEMENT_FILE), "utf8")) as ZiweiSupplement;
  if (root === process.cwd()) suppCache = s;
  return s;
}

/** 태어난 해 꼴(생년 사화 · 타고난) — 그해 사화의 왜로 쓰지 않는다. */
const BIRTH = /태어난|생년|타고난|천간에 따라/;
const line = (text: string, src: string, from?: string): PrincipleLine => (from ? { text, src, from } : { text, src });

type Sorted = { looks: PrincipleLine[]; shade: PrincipleLine[]; closing: PrincipleLine[]; left: (PrincipleLine & { why: string })[] };
const empty = (): Sorted => ({ looks: [], shade: [], closing: [], left: [] });
/** 원문 덩이(필드 · 자리) → 문장 갈래. role = 그 필드가 꼴에서 맡는 자리(모습 · 그늘 · 읽는 법 설명). */
function sortInto(out: Sorted, id: string, field: string, text: string, role: "looks" | "shade" | "meta") {
  sentencesOf(text).forEach((s, i) => {
    const l = line(s, `${id}#${field}.${i}`);
    if (isDirective(s)) { out.closing.push(l); return; }
    if (role === "meta") { out.left.push({ ...l, why: "이 칸을 읽는 법 설명(모습 · 그늘 아님)" }); return; }
    if (role === "shade") { out.shade.push(l); return; }
    if (toneOf(s) === "해요") out.looks.push(l);
    else out.left.push({ ...l, why: `${toneOf(s)}체 모습 — 해요체로 고쳐 써야 모습 칸에 들어감` });
  });
}
type Entryish = { readonly id: string; readonly name: string; readonly easyName: string; readonly oneLiner: string; readonly meaning: string; readonly forYou: { readonly base: string }; readonly strengths: readonly string[]; readonly overuse: readonly string[]; readonly shadow: string };
function whyOf(e: Entryish, supp: ZiweiSupplement, left: Sorted["left"]): PrincipleLine | null {
  const o = supp.entries[e.id]?.why;
  if (o) return line(o.text, o.id, o.from);
  let pick: PrincipleLine | null = null;
  sentencesOf(e.meaning).forEach((s, i) => {
    const l = line(s, `${e.id}#meaning.${i}`);
    if (BIRTH.test(s)) { if (e.id.startsWith("zw:mutagen:")) left.push({ ...l, why: "태어난 해 꼴(생년 사화) — 그해 사화의 왜로 쓰지 않음" }); return; }
    if (!pick && toneOf(s) === "니다" && !isDirective(s)) pick = l;
  });
  return pick;
}
function entryOf(e: Entryish, kind: "mutagen" | "star" | "palace", key: string, supp: ZiweiSupplement): PrincipleEntry {
  const out = empty(), meta = kind === "palace";
  e.strengths.forEach((t, i) => sortInto(out, e.id, `strengths.${i}`, t, meta ? "meta" : "looks"));
  sortInto(out, e.id, "forYou.base", e.forYou.base, meta ? "meta" : "looks");
  e.overuse.forEach((t, i) => sortInto(out, e.id, `overuse.${i}`, t, meta ? "meta" : "shade"));
  sortInto(out, e.id, "shadow", e.shadow, meta ? "meta" : "shade");
  for (const l of supp.entries[e.id]?.looks ?? []) out.looks.push(line(l.text, l.id, l.from));
  const f = supp.frames[kind];
  return {
    id: e.id, system: "ziwei", kind, key,
    term: line(e.name, `${e.id}#name`),
    easy: supp.entries[e.id]?.easy ? line(supp.entries[e.id]!.easy!.text, supp.entries[e.id]!.easy!.id, supp.entries[e.id]!.easy!.from) : line(`${e.easyName} — ${e.oneLiner}`, `${e.id}#easyName · oneLiner`),
    why: whyOf(e, supp, out.left),
    forYou: { text: f.text, src: f.id },
    looks: out.looks, shade: out.shade, closing: out.closing, left: out.left,
  };
}

export type ZiweiCell = { readonly id: string; readonly star: StarId; readonly palace: PalaceId; readonly looks: readonly PrincipleLine[]; readonly closing: readonly PrincipleLine[]; readonly left: readonly (PrincipleLine & { readonly why: string })[] };
export type ZiweiDict = {
  readonly version: typeof ZIWEI_DICT_VERSION; readonly supplement: string;
  readonly mutagens: ReadonlyMap<MutagenId, PrincipleEntry>;
  readonly stars: ReadonlyMap<MajorStarId, PrincipleEntry>;
  /** 12궁 + 신궁("sin"). */
  readonly palaces: ReadonlyMap<PalaceId | "sin", PrincipleEntry>;
  readonly rules: ReadonlyMap<string, PrincipleEntry & { readonly basis: readonly string[] }>;
  /** 별 × 궁 칸(palaceNuance): `${별}@${궁}`. */
  cell(star: StarId, palace: PalaceId): ZiweiCell | null;
};

let dictCache: ZiweiDict | null = null;
export function ziweiDict(k: ZiweiKnowledge = loadZiweiKnowledge(), supp: ZiweiSupplement = ziweiSupplement()): ZiweiDict {
  if (dictCache && k === loadZiweiKnowledge() && supp === ziweiSupplement()) return dictCache;
  const mutagens = new Map<MutagenId, PrincipleEntry>(), stars = new Map<MajorStarId, PrincipleEntry>(), palaces = new Map<PalaceId | "sin", PrincipleEntry>();
  for (const m of MUTAGEN_ORDER) { const e = k.mutagens.get(m); if (e) mutagens.set(m, entryOf(e, "mutagen", m, supp)); }
  for (const s of MAJOR_STARS) { const e = k.stars.get(s); if (e) stars.set(s, entryOf(e, "star", s, supp)); }
  for (const p of [...PALACES, "sin" as const]) { const e = k.palaces.get(p); if (e) palaces.set(p, entryOf(e, "palace", p, supp)); }
  const rules = new Map(supp.rules.map(r => [r.key, {
    id: r.id, system: "ziwei" as const, kind: "rule", key: r.key,
    term: line(r.term, `${r.id}#term`), easy: line(r.easy, `${r.id}#easy`), why: line(r.why, `${r.id}#why`), forYou: { text: r.frame, src: `${r.id}#frame` } as PrincipleFrame,
    looks: r.looks.map((t, i) => line(t, `${r.id}#looks.${i}`)), shade: [], closing: [], left: [], basis: r.basis,
  }] as const));
  const cells = new Map<string, ZiweiCell | null>();
  const cell = (star: StarId, palace: PalaceId): ZiweiCell | null => {
    const key = `${star}@${palace}`;
    if (cells.has(key)) return cells.get(key)!;
    const e = k.stars.get(star), t = (e as { palaceNuance?: Partial<Record<string, string>> } | undefined)?.palaceNuance?.[palace];
    if (!e || !t) { cells.set(key, null); return null; }
    const out = empty();
    sortInto(out, e.id, `palaceNuance.${palace}`, t, "looks");
    for (const l of supp.cells[key]?.looks ?? []) out.looks.push(line(l.text, l.id, l.from));
    const c: ZiweiCell = { id: `${e.id}#palaceNuance.${palace}`, star, palace, looks: out.looks, closing: out.closing, left: out.left };
    cells.set(key, c);
    return c;
  };
  const d: ZiweiDict = { version: ZIWEI_DICT_VERSION, supplement: supp.version, mutagens, stars, palaces, rules, cell };
  if (k === loadZiweiKnowledge() && supp === ziweiSupplement()) dictCache = d;
  return d;
}

// ---------- 틀 채우기(토씨) ----------
const hasBatchim = (w: string): boolean => { const c = w.trim().at(-1) ?? ""; const i = c.charCodeAt(0) - 0xac00; return i >= 0 && i < 11172 && i % 28 !== 0; };
const JOSA: Readonly<Record<string, readonly [string, string]>> = { 이: ["이", "가"], 가: ["이", "가"], 은: ["은", "는"], 는: ["은", "는"], 을: ["을", "를"], 를: ["을", "를"], 과: ["과", "와"], 와: ["과", "와"] };
/** 「{별:이}」 → 값 + 받침에 맞는 토씨(태음이 · 천기가). 값이 없는 자리는 오류(지어내지 않는다). */
export function fillZiweiFrame(f: PrincipleFrame, values: Readonly<Record<string, string>>): string {
  return f.text.replace(/\{([^{}:]+)(?::([^{}]+))?\}/g, (_, k: string, j?: string) => {
    const v = values[k];
    if (!v) throw new Error(`틀 자리 값 없음: {${k}} (${f.src})`);
    if (!j) return v;
    const pair = JOSA[j];
    if (!pair) throw new Error(`모르는 토씨: ${j} (${f.src})`);
    return v + (hasBatchim(v) ? pair[0] : pair[1]);
  });
}

// ---------- 빈칸 감사 ----------
export type ZiweiAuditRow = {
  readonly id: string; readonly kind: string; readonly key: string; readonly term: string;
  readonly steps: Readonly<Record<"term" | "easy" | "why" | "forYou" | "looks", { readonly ok: boolean; readonly src: string; readonly supplemented: boolean; readonly why?: string }>>;
  readonly counts: { readonly looks: number; readonly shade: number; readonly closing: number; readonly left: number };
  readonly gaps: readonly PrincipleGap[];
};
export function auditEntry(e: PrincipleEntry): ZiweiAuditRow {
  const gaps = principleGaps(e), g = (s: string) => gaps.find(x => x.step === s);
  const sup = (src?: string, from?: string) => !!src?.startsWith("int2:") || !!from;
  const stepOf = (s: "term" | "easy" | "why" | "forYou" | "looks", src: string, supplemented: boolean) => ({ ok: !g(s), src, supplemented, ...(g(s) ? { why: g(s)!.why } : {}) });
  const looksSrc = e.looks.map(l => l.src);
  return {
    id: e.id, kind: e.kind, key: e.key, term: e.term?.text ?? "",
    steps: {
      term: stepOf("term", e.term?.src ?? "", false),
      easy: stepOf("easy", e.easy?.src ?? "", false),
      why: stepOf("why", e.why?.src ?? "", sup(e.why?.src, e.why?.from)),
      forYou: stepOf("forYou", e.forYou?.src ?? "", sup(e.forYou?.src)),
      looks: stepOf("looks", looksSrc.slice(0, 3).join(" · ") + (looksSrc.length > 3 ? ` 외 ${looksSrc.length - 3}` : ""), e.looks.some(l => sup(l.src, l.from))),
    },
    counts: { looks: e.looks.length, shade: e.shade.length, closing: e.closing.length, left: e.left.length },
    gaps,
  };
}
/** INT-2 감사 범위: 그해(丁年) 사화 4 · 주성 14 · 궁 12 + 신궁 + 보충 규칙. 별 × 궁 칸은 168칸 중 모습(해요체 · 처방 없음)이 있는 칸 수와 빈 칸 목록. */
export function ziweiAudit(stem: Stem, d: ZiweiDict = ziweiDict()) {
  const year = MUTAGEN_ORDER.map((m, i) => ({ mutagen: m, star: MUTAGEN_TABLE[stem][i] }));
  const rows = [...[...d.mutagens.values()], ...[...d.stars.values()], ...[...d.palaces.values()], ...[...d.rules.values()]].map(auditEntry);
  const missing = [
    ...MUTAGEN_ORDER.filter(m => !d.mutagens.has(m)).map(m => `사화 ${MUTAGEN_NAMES[m].ko} 항목 없음`),
    ...MAJOR_STARS.filter(s => !d.stars.has(s)).map(s => `주성 ${STAR_NAMES[s].ko} 항목 없음`),
    ...[...PALACES, "sin" as const].filter(p => !d.palaces.has(p)).map(p => `궁 ${p === "sin" ? BODY_PALACE_NAME.ko : PALACE_NAMES[p].ko} 항목 없음`),
    ...year.filter(y => !d.stars.has(y.star as MajorStarId)).map(y => `${MUTAGEN_NAMES[y.mutagen].ko} ${STAR_NAMES[y.star].ko} — 주성 사전에 없음`),
  ];
  const cells = MAJOR_STARS.flatMap(s => PALACES.map(p => ({ s, p, c: d.cell(s, p) })));
  const cellNoLooks = cells.filter(x => !x.c || !x.c.looks.length).map(x => `${STAR_NAMES[x.s].ko}@${PALACE_NAMES[x.p].ko}${x.c ? "" : "(원문 없음)"}`);
  return { stem, year, rows, missing, cells: { total: cells.length, withLooks: cells.length - cellNoLooks.length, noLooks: cellNoLooks } };
}
