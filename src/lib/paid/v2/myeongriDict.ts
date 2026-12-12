import "server-only";
/**
 * 명리 원리 사전(INT-3 · INTERP-01 §5.1 · §5.2) — 자미 사전(ziweiDict.ts)과 같은 꼴(principle.ts PrincipleEntry). 서버 전용(node:fs).
 * 재료는 고치지 않고 읽는다: knowledge-v5/myeongri(십성 · 관계 · 12운성 · 신살 · 귀인 · 오행 판정 · 조후 · 일간 · 천간 · 지지) · timeline/ten-god-period(해 뜻)
 *  · SAJU_FOUNDATION_KNOWLEDGE(정의 — 「다」체라 꼴에는 못 넣고 left) · v2 재료 P2 · P3 · P4의 「뜻」 단위(자리마다 · 기간 꼴, 해요체).
 *  - 문장 단위로 가른다(자미 사전과 같은 규칙): 시키는 문장(처방 패턴 · 사전 권유 꼴) → 마무리 재료 · 해요체 → 모습 · 그 밖 말투 → left(까닭과 함께).
 *    knowledge-v5/myeongri는 모두 니다체라 「왜」(원리 한 줄)의 원천이고, 모습(해요체)은 ten-god-period 해 뜻 · v2 뜻 단위(첫 문장 = 정의 · 고전 설명 문장은 빼고)에서 온다.
 *    넘침(overuse) · 그늘(shadow)은 말투와 상관없이 그늘(자미 사전과 같음 — 쓸 때 해요체로 바꿔 쓴다, MATERIALS-03 §1).
 *  - 왜 = 보충 파일의 문장 → 없으면 meaning의 첫 니다체 문장(원국에만 맞는 꼴 「사주에 있을 때」 · 시키는 문장 빼고).
 *  - 당신에게는 틀 = 보충 파일 frames(무리마다 하나) — {글자:이}처럼 받침에 맞춰 토씨(「정(丁)」의 괄호는 건너뛰고 앞 한글로 본다).
 *  - 보충 파일: src/data/paid/v2/myeongri/principle.json(틀 · 규칙 · 엔진이 내는데 knowledge-v5에 없는 항목(천간충) · 세 권에 필요한 빈칸 — 문장마다 id · from).
 *  - 이미지: 글자 하나 = knowledge-v5 일간(dayMaster) · 천간 · 지지의 image.metaphor, 짝 22칸 = src/data/paid/v2/myeongri/image-2027.json(관계는 엔진 값 — 시험이 맞춘다).
 * 이 사전의 문장 id(src)가 브리프 재료 id다(같은 값은 책에서 한 번 — annualBrief). v2 · ten-god-period 문장은 「단위 id#문장 번호」라 같은 단위를 다른 칸이 통째로 고르면 막는다(baseIdOf).
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { materials } from "./materials";
import { isDirective, principleGaps, sentencesOf, type PrincipleEntry, type PrincipleFrame, type PrincipleGap, type PrincipleLine } from "./principle";
import { toneOf } from "./interpRules";
import tgpFile from "../../../data/knowledge-v5/timeline/ten-god-period.json";
import { SAJU_FOUNDATION_KNOWLEDGE } from "../../report-knowledge/sajuFoundationKnowledge";
import type { ChartPosition } from "../../saju/detections/types";
import type { FiveElement, TenGod } from "../../saju/types";

export const MYEONGRI_DICT_VERSION = "myeongri-dict-1" as const;
export const MYEONGRI_SUPPLEMENT_FILE = "src/data/paid/v2/myeongri/principle.json";
export const MYEONGRI_IMAGE_FILE = "src/data/paid/v2/myeongri/image-2027.json";
const KNOWLEDGE_DIR = "src/data/knowledge-v5/myeongri";

// ---------- 보충 파일 ----------
type SuppLine = { readonly id: string; readonly text: string; readonly from: string };
type SuppRule = { readonly id: string; readonly key: string; readonly term: string; readonly easy: string; readonly why: string; readonly frame: string; readonly looks: readonly string[]; readonly basis: readonly string[] };
type SuppExtra = { readonly id: string; readonly kind: MyeongriKind; readonly key: string; readonly term: string; readonly easy: string; readonly why: SuppLine; readonly looks: readonly SuppLine[]; readonly shade: readonly SuppLine[]; readonly basis: readonly string[] };
export type MyeongriKind = "tenGod" | "relation" | "stage" | "shinsal" | "element" | "climate" | "dayMaster" | "stem" | "branch";
export const MYEONGRI_KINDS: readonly MyeongriKind[] = ["tenGod", "relation", "stage", "shinsal", "element", "climate", "dayMaster", "stem", "branch"];
export type MyeongriSupplement = {
  readonly version: string; readonly note: string;
  readonly frames: Readonly<Record<MyeongriKind, { readonly id: string; readonly text: string }>>;
  readonly rules: readonly SuppRule[];
  /** 엔진이 내는데 knowledge-v5에 항목이 없는 것(천간충 STEM_CHUNG). */
  readonly extra: readonly SuppExtra[];
  /** knowledge-v5 항목의 빈칸(왜 · 모습)을 메운 문장 — 원문을 고쳐 쓴 문장은 from에 원문 자리. */
  /** INT-5.1: closing = 원문에 시키는 문장이 없는 항목의 마무리 문장(오행 금 · 수 많음 · 부족 — 10장 「올해 전체로」 재료 · 원문 자리는 from). */
  readonly entries: Readonly<Record<string, { readonly why?: SuppLine; readonly looks?: readonly SuppLine[]; readonly forYou?: readonly SuppLine[]; readonly closing?: readonly SuppLine[] }>>;
  /** 관계 × 자리 칸(P2 뜻 자리 단위)의 빈칸: `${관계}@${자리}`. */
  readonly cells: Readonly<Record<string, { readonly looks?: readonly SuppLine[] }>>;
};
let suppCache: MyeongriSupplement | null = null;
export function myeongriSupplement(root = process.cwd()): MyeongriSupplement {
  if (suppCache && root === process.cwd()) return suppCache;
  const s = JSON.parse(readFileSync(join(root, MYEONGRI_SUPPLEMENT_FILE), "utf8")) as MyeongriSupplement;
  if (root === process.cwd()) suppCache = s;
  return s;
}
export type ImageCell = {
  readonly id: string; readonly layer: "stem" | "branch"; readonly year: string; readonly with: string; readonly line: string;
  readonly basis: { readonly saengGeuk: string; readonly tenGod?: TenGod; readonly relations: readonly string[] }; readonly sources: readonly string[];
};
export type ImageFile = { readonly version: string; readonly note: string; readonly year: number; readonly stem: string; readonly branch: string; readonly cells: readonly ImageCell[] };
let imageCache: ImageFile | null = null;
export function myeongriImages(root = process.cwd()): ImageFile {
  if (imageCache && root === process.cwd()) return imageCache;
  const f = JSON.parse(readFileSync(join(root, MYEONGRI_IMAGE_FILE), "utf8")) as ImageFile;
  if (root === process.cwd()) imageCache = f;
  return f;
}

// ---------- knowledge-v5/myeongri 읽기 ----------
type Feature = {
  readonly id: string; readonly family: string; readonly name: string; readonly easyName: string; readonly oneLiner: string;
  readonly image?: { readonly metaphor: string; readonly visual: string };
  readonly meaning: string; readonly forYou?: Readonly<Record<string, string>>; readonly strengths?: readonly string[]; readonly overuse?: readonly string[]; readonly shadow?: string; readonly life?: string;
  readonly engineSupport?: boolean; readonly engineKey?: string; readonly sources?: readonly string[];
};
let kCache: ReadonlyMap<string, Feature> | null = null;
export function myeongriKnowledge(root = process.cwd()): ReadonlyMap<string, Feature> {
  if (kCache && root === process.cwd()) return kCache;
  const dir = join(root, KNOWLEDGE_DIR), out = new Map<string, Feature>();
  for (const f of readdirSync(dir).filter(x => x.endsWith(".json")).sort()) {
    const j = JSON.parse(readFileSync(join(dir, f), "utf8")) as { features?: readonly Feature[] };
    for (const e of j.features ?? []) {
      if (out.has(e.id)) throw new Error(`명리 DB id 겹침: ${e.id} (${f})`);
      out.set(e.id, e);
    }
  }
  if (root === process.cwd()) kCache = out;
  return out;
}

// ---------- 문장 가르기 ----------
const line = (text: string, src: string, from?: string): PrincipleLine => (from ? { text, src, from } : { text, src });
type Left = PrincipleLine & { readonly why: string };
type Sorted = { looks: PrincipleLine[]; shade: PrincipleLine[]; closing: PrincipleLine[]; left: Left[] };
const empty = (): Sorted => ({ looks: [], shade: [], closing: [], left: [] });
/** 원국에만 맞는 꼴(그해 기운의 왜로 쓰지 않는다). */
const NATAL_ONLY = /사주에 (?:있|두)|원국에 (?:있|두)|여덟 글자에|태어난 (?:해|달)의 지지가|둘 이상이면|셋 이상이면|많으면|없으면/;
/** 고전 설명(「고전은 … 적었어요」) — 모습이 아니라 출처 이야기. */
const CLASSIC_META = /고전(?:은|에서|이)/;
/** v2 뜻의 규칙 · 학파 설명(「올해나 이달의 지지로 들어오면 도화가 들어요」 · 「학파마다 달리 봐요」) — 모습이 아니라 계산 규칙. */
const RULE_SENT = /올해나 이달|이달의 지지|학파마다/;
/**
 * R-2.3(INTERP-01 §40): 이름 짓는 규칙 문장 — 십성(「일간이 생해 주는 오행 가운데 음양이 같은 글자를 식신이라 부릅니다」) · 일간(「천간 열 글자 가운데 음의 나무로」 ·
 *  「태어난 날의 천간이 을목이면 나의 본바탕이 을목이라는 뜻입니다」) · 천간(「오행으로는 음의 화에 속합니다」) · 12운성(「붙는 이름이며, 양간은 순서대로 음간은 거꾸로」) · 양인(「음간은 보지 않습니다」).
 *  음양은 십성 이름을 가르는 계산 단계라 독자 결론이 아니다 — 「왜」(원리 한 줄 재료)로 넘기지 않고 다음 니다체 문장(하는 일 뜻)으로. 사전 데이터는 그대로(고르는 쪽만).
 */
export const NAMING_RULE = /음양|(?<![가-힣])[음양]의 |(?<![가-힣])[음양]간(?=[은는이의을도과와,\s]|$)|라 부릅니다|붙는 이름|태어난 날의 천간이 [가-힣]+이면/;
/** src + sep + 문장 번호가 문장 출처(knowledge-v5 = 「id#필드.0」, 단위 = 「단위 id#0」). */
function sortInto(out: Sorted, src: string, text: string, role: "looks" | "shade" | "define", sep = ".") {
  sentencesOf(text).forEach((s, i) => {
    const l = line(s, `${src}${sep}${i}`);
    if (isDirective(s)) { out.closing.push(l); return; }
    if (role === "shade") { out.shade.push(l); return; }
    if (role === "define") { out.left.push({ ...l, why: "정의 · 규칙 설명(왜는 사전 니다체 한 줄)" }); return; }
    if (CLASSIC_META.test(s)) { out.left.push({ ...l, why: "고전 출처 설명(모습 아님)" }); return; }
    if (toneOf(s) === "해요") out.looks.push(l);
    else out.left.push({ ...l, why: `${toneOf(s)}체 모습 — 해요체로 고쳐 써야 모습 칸에 들어감` });
  });
}
/** v2 뜻 단위(해요체 기간 꼴): 첫 문장 = 정의(left), 나머지 = 모습(고전 설명 · 시키는 문장 빼고). src = 단위 id#문장 번호. */
function sortV2Meaning(out: Sorted, id: string, text: string) {
  sentencesOf(text).forEach((s, i) => {
    const l = line(s, `${id}#${i}`);
    if (isDirective(s)) { out.closing.push(l); return; }
    if (i === 0) { out.left.push({ ...l, why: "정의 문장(해요체) — 왜는 사전 니다체 한 줄" }); return; }
    if (CLASSIC_META.test(s)) { out.left.push({ ...l, why: "고전 출처 설명(모습 아님)" }); return; }
    if (RULE_SENT.test(s)) { out.left.push({ ...l, why: "계산 규칙 · 학파 설명(모습 아님 — 규칙은 만든 방법)" }); return; }
    if (toneOf(s) === "해요") out.looks.push(l);
    else out.left.push({ ...l, why: `${toneOf(s)}체 — 해요체로 고쳐 써야 모습 칸에 들어감` });
  });
}
function whyOf(f: Feature, supp: MyeongriSupplement, left: Left[]): PrincipleLine | null {
  const o = supp.entries[f.id]?.why;
  if (o) return line(o.text, o.id, o.from);
  let pick: PrincipleLine | null = null;
  sentencesOf(f.meaning).forEach((s, i) => {
    const l = line(s, `${f.id}#meaning.${i}`);
    if (pick) return;
    if (NATAL_ONLY.test(s)) { left.push({ ...l, why: "원국에만 맞는 꼴 — 그해 기운의 왜로 쓰지 않음" }); return; }
    if (NAMING_RULE.test(s)) { left.push({ ...l, why: "이름 짓는 규칙(생 · 극 · 음양 · 음의/양의 — 하는 일 뜻이 아님, R-2.3)" }); return; }
    if (toneOf(s) === "니다" && !isDirective(s)) pick = l;
  });
  return pick;
}

/** 엔진 열쇠 → knowledge-v5 id 머리. */
const KV5_ID: Readonly<Record<MyeongriKind, (key: string) => string>> = {
  tenGod: k => `tenGod:${k}`, relation: k => `relation:${k}`, stage: k => `twelveStage:${k}`, shinsal: k => (/GWIIN|AMROK|BOKSEONG|CHEON_EUI|GEUMYEO|MUNGOK|JAEGO/.test(k) ? `gwiin:${k}` : `shinsal:${k}`),
  element: k => `element:${k}`, climate: k => `climate:${k}`, dayMaster: k => `dayMaster:${k}`, stem: k => `stem:${k}`, branch: k => `branch:${k}`,
};
/** 십성 → foundation id 끝(annualBrief FOUNDATION_KEY와 같은 표). */
const FOUNDATION_TG: Readonly<Record<TenGod, string>> = { 比肩: "bijian", 劫財: "jie_cai", 食神: "shi_shen", 傷官: "shang_guan", 偏財: "pian_cai", 正財: "zheng_cai", 偏官: "qi_sha", 正官: "zheng_guan", 偏印: "pian_yin", 正印: "zheng_yin" };
type TgpEntry = { readonly tenGod: TenGod; readonly year: { readonly meaning: string } };
/** v2 뜻 단위 열(관계는 자리마다 따로 — relationCell). */
const V2_ROW: Partial<Record<MyeongriKind, "P3" | "P4">> = { shinsal: "P3", stage: "P4" };

function entryOf(f: Feature, kind: MyeongriKind, key: string, supp: MyeongriSupplement): PrincipleEntry {
  const out = empty();
  // 모습(해요체) 원천: ten-god-period 해 뜻 · v2 뜻 단위. knowledge-v5 강점 · forYou.base · life는 니다체라 left.
  if (kind === "tenGod") {
    const t = (tgpFile as { entries: readonly TgpEntry[] }).entries.find(e => e.tenGod === key);
    if (t) sortInto(out, `kv5.tgp.${key}.year.mean`, t.year.meaning, "looks", "#");
    const fd = SAJU_FOUNDATION_KNOWLEDGE.find(x => x.id === `foundation:ten_god:${FOUNDATION_TG[key as TenGod]}`) as unknown as { id: string; definition: { text: string } } | undefined;
    if (fd) sortInto(out, `${fd.id}#definition`, fd.definition.text, "define");
  }
  const row = V2_ROW[kind];
  if (row) for (const u of materials().byRow[row].filter(u => u.key === key && u.kind === "뜻")) sortV2Meaning(out, u.id, u.text);
  (f.strengths ?? []).forEach((t, i) => sortInto(out, `${f.id}#strengths.${i}`, t, "looks"));
  if (f.forYou?.base) sortInto(out, `${f.id}#forYou.base`, f.forYou.base, "looks");
  if (f.life) sortInto(out, `${f.id}#life`, f.life, "looks");
  (f.overuse ?? []).forEach((t, i) => sortInto(out, `${f.id}#overuse.${i}`, t, "shade"));
  if (f.shadow) sortInto(out, `${f.id}#shadow`, f.shadow, "shade");
  for (const l of supp.entries[f.id]?.looks ?? []) out.looks.push(line(l.text, l.id, l.from));
  for (const l of supp.entries[f.id]?.closing ?? []) out.closing.push(line(l.text, l.id, l.from));
  const fr = supp.frames[kind];
  return {
    id: f.id, system: "saju", kind, key,
    term: line(f.name, `${f.id}#name`),
    easy: line(`${f.easyName} — ${f.oneLiner}`, `${f.id}#easyName · oneLiner`),
    why: whyOf(f, supp, out.left),
    forYou: { text: fr.text, src: fr.id },
    forYouLines: (supp.entries[f.id]?.forYou ?? []).map(l => line(l.text, l.id, l.from)),
    looks: out.looks, shade: out.shade, closing: out.closing, left: out.left,
  };
}
const extraOf = (x: SuppExtra, supp: MyeongriSupplement): PrincipleEntry => ({
  id: x.id, system: "saju", kind: x.kind, key: x.key,
  term: line(x.term, `${x.id}#term`), easy: line(x.easy, `${x.id}#easy`), why: line(x.why.text, x.why.id, x.why.from),
  forYou: { text: supp.frames[x.kind].text, src: supp.frames[x.kind].id },
  looks: x.looks.map(l => line(l.text, l.id, l.from)), shade: x.shade.map(l => line(l.text, l.id, l.from)), closing: [], left: [],
});

// ---------- 사전 ----------
export type RelationCell = { readonly id: string; readonly kind: string; readonly seat: ChartPosition; readonly looks: readonly PrincipleLine[]; readonly closing: readonly PrincipleLine[]; readonly left: readonly Left[] };
export type MyeongriRule = PrincipleEntry & { readonly basis: readonly string[] };
export type MyeongriImage = { readonly id: string; readonly text: string; readonly src: string };
export type MyeongriDict = {
  readonly version: typeof MYEONGRI_DICT_VERSION; readonly supplement: string; readonly images: string;
  /** kind → 엔진 열쇠 → 항목. 열쇠: 십성 「食神」 · 관계 「CHUNG」 · 12운성 「長生」 · 신살 「DOHWASAL」 · 오행 「WOOD:STRONG」 · 조후 「乙:spring」 · 일간/천간/지지 「丁」. */
  readonly entries: ReadonlyMap<MyeongriKind, ReadonlyMap<string, PrincipleEntry>>;
  readonly rules: ReadonlyMap<string, MyeongriRule>;
  get(kind: MyeongriKind, key: string): PrincipleEntry | null;
  /** 관계 × 자리(P2 뜻 그 자리 단위 + 보충 칸). */
  relationCell(kind: string, seat: ChartPosition): RelationCell | null;
  /** 글자 하나의 이미지(knowledge-v5 image.metaphor — 일간은 dayMaster, 그해 글자는 stem · branch). */
  image(kind: "dayMaster" | "stem" | "branch", char: string): MyeongriImage | null;
  /** 그해 글자 × 내 글자(22칸 — image-2027.json). */
  pairImage(layer: "stem" | "branch", year: string, mine: string): ImageCell | null;
};
/** 오행 판정(엔진 judgeElementBalance) → knowledge-v5 열쇠. */
export const ELEMENT_STATUS_KEY: Readonly<Record<string, string>> = { 없음: "MISSING", 부족: "WEAK", 보통: "BALANCED", 많음: "STRONG" };
export const elementKey = (e: FiveElement, level: string): string => `${e}:${ELEMENT_STATUS_KEY[level] ?? level}`;

/** 사전이 감싸는 엔진 열쇠(INTERP-01 §5.2 대상): 십성 10 · 관계(엔진이 내는 합 · 충 · 형 + 천간충 · 파 · 해 · 원진) · 12운성 12 · 신살 · 귀인(엔진 지원 항목 전부) · 오행 판정 20 · 조후 40 · 일간 10 · 천간 10 · 지지 12. */
function keysOf(k: ReadonlyMap<string, Feature>, kind: MyeongriKind): string[] {
  const pre = { tenGod: "tenGod:", relation: "relation:", stage: "twelveStage:", shinsal: "", element: "element:", climate: "climate:", dayMaster: "dayMaster:", stem: "stem:", branch: "branch:" }[kind];
  if (kind === "shinsal") return [...k.keys()].filter(id => id.startsWith("shinsal:") || id.startsWith("gwiin:")).map(id => id.split(":")[1]);
  return [...k.keys()].filter(id => id.startsWith(pre)).map(id => id.slice(pre.length));
}

let dictCache: MyeongriDict | null = null;
export function myeongriDict(k: ReadonlyMap<string, Feature> = myeongriKnowledge(), supp: MyeongriSupplement = myeongriSupplement(), img: ImageFile = myeongriImages()): MyeongriDict {
  if (dictCache && k === myeongriKnowledge() && supp === myeongriSupplement() && img === myeongriImages()) return dictCache;
  const entries = new Map<MyeongriKind, Map<string, PrincipleEntry>>();
  for (const kind of MYEONGRI_KINDS) {
    const m = new Map<string, PrincipleEntry>();
    for (const key of keysOf(k, kind)) { const f = k.get(KV5_ID[kind](key)); if (f) m.set(key, entryOf(f, kind, key, supp)); }
    entries.set(kind, m);
  }
  for (const x of supp.extra) entries.get(x.kind)!.set(x.key, extraOf(x, supp));
  const rules = new Map(supp.rules.map(r => [r.key, {
    id: r.id, system: "saju" as const, kind: "rule", key: r.key,
    term: line(r.term, `${r.id}#term`), easy: line(r.easy, `${r.id}#easy`), why: line(r.why, `${r.id}#why`), forYou: { text: r.frame, src: `${r.id}#frame` } as PrincipleFrame,
    looks: r.looks.map((t, i) => line(t, `${r.id}#looks.${i}`)), shade: [], closing: [], left: [], basis: r.basis,
  }] as const));
  const cells = new Map<string, RelationCell | null>();
  const relationCell = (kind: string, seat: ChartPosition): RelationCell | null => {
    const key = `${kind}@${seat}`;
    if (cells.has(key)) return cells.get(key)!;
    const u = materials().byRow.P2.find(x => x.key === kind && x.seat === seat && x.kind === "뜻");
    const extra = supp.cells[key]?.looks ?? [];
    if (!u && !extra.length) { cells.set(key, null); return null; }
    const out = empty();
    if (u) sortV2Meaning(out, u.id, u.text);
    for (const l of extra) out.looks.push(line(l.text, l.id, l.from));
    const c: RelationCell = { id: u?.id ?? `int3:mr:cell:${key}`, kind, seat, looks: out.looks, closing: out.closing, left: out.left };
    cells.set(key, c);
    return c;
  };
  const image = (kind: "dayMaster" | "stem" | "branch", char: string): MyeongriImage | null => {
    const f = k.get(KV5_ID[kind](char));
    return f?.image?.metaphor ? { id: `${f.id}#image.metaphor`, text: f.image.metaphor, src: `${f.id}#image.metaphor` } : null;
  };
  const pairImage = (layer: "stem" | "branch", year: string, mine: string): ImageCell | null => img.cells.find(c => c.layer === layer && c.year === year && c.with === mine) ?? null;
  const d: MyeongriDict = {
    version: MYEONGRI_DICT_VERSION, supplement: supp.version, images: img.version, entries, rules,
    get: (kind, key) => entries.get(kind)?.get(key) ?? null, relationCell, image, pairImage,
  };
  if (k === myeongriKnowledge() && supp === myeongriSupplement() && img === myeongriImages()) dictCache = d;
  return d;
}
/** 문장 출처의 단위 id(「p2.CHUNG.day.mean#2」 → 「p2.CHUNG.day.mean」). 브리프가 같은 단위를 통째로 쓴 칸과 문장으로 쓴 칸을 함께 막는다. */
export const baseIdOf = (src: string): string => src.split("#")[0];

// ---------- 틀 채우기(토씨) ----------
/** 받침: 끝 괄호(「정(丁)」 · 「일지(생활 자리)」)는 건너뛰고 앞 한글로 본다. */
const lastHangul = (w: string): string => w.trim().replace(/\([^()]*\)\s*$/, "").trim().at(-1) ?? "";
const hasBatchim = (w: string): boolean => { const i = lastHangul(w).charCodeAt(0) - 0xac00; return i >= 0 && i < 11172 && i % 28 !== 0; };
/** 받침이 ㄹ인가(「으로 · 로」). */
const rieul = (w: string): boolean => { const i = lastHangul(w).charCodeAt(0) - 0xac00; return i >= 0 && i < 11172 && i % 28 === 8; };
const JOSA: Readonly<Record<string, readonly [string, string]>> = { 이: ["이", "가"], 가: ["이", "가"], 은: ["은", "는"], 는: ["은", "는"], 을: ["을", "를"], 를: ["을", "를"], 과: ["과", "와"], 와: ["과", "와"], 이라: ["이라", "라"], 으로: ["으로", "로"] };
/** 「{글자:이}」 → 값 + 받침에 맞는 토씨. 값이 없는 자리는 오류(지어내지 않는다). */
export function fillMyeongriFrame(f: PrincipleFrame, values: Readonly<Record<string, string>>): string {
  return f.text.replace(/\{([^{}:]+)(?::([^{}]+))?\}/g, (_, key: string, j?: string) => {
    const v = values[key];
    if (!v) throw new Error(`틀 자리 값 없음: {${key}} (${f.src})`);
    if (!j) return v;
    const pair = JOSA[j];
    if (!pair) throw new Error(`모르는 토씨: ${j} (${f.src})`);
    if (j === "으로") return v + (hasBatchim(v) && !rieul(v) ? pair[0] : pair[1]);
    return v + (hasBatchim(v) ? pair[0] : pair[1]);
  });
}

// ---------- 빈칸 감사 ----------
export type MyeongriAuditRow = {
  readonly id: string; readonly kind: string; readonly key: string; readonly term: string;
  readonly why: string; readonly looks: number; readonly shade: number; readonly closing: number; readonly left: number;
  readonly supplemented: boolean; readonly gaps: readonly PrincipleGap[];
};
const supplementedOf = (e: PrincipleEntry) => [e.why, ...e.looks].some(l => !!l && (l.src.startsWith("int3:") || !!l.from));
/** cellLooks = 관계 항목의 모습은 자리 칸(관계 × 자리)이 맡는다 — 자리 칸 중 모습이 있는 칸이 있으면 항목의 모습 빈칸으로 세지 않는다. */
export const auditRowOf = (e: PrincipleEntry, cellLooks = 0): MyeongriAuditRow => ({
  id: e.id, kind: e.kind, key: e.key, term: e.term?.text ?? "", why: e.why?.src ?? "",
  looks: e.looks.length + cellLooks, shade: e.shade.length, closing: e.closing.length, left: e.left.length, supplemented: supplementedOf(e),
  gaps: principleGaps(e).filter(g => !(g.step === "looks" && cellLooks > 0)),
});
/**
 * 감사 범위(INTERP-01 §5.2): 십성 10 · 관계(엔진이 내는 것) · 12운성 12 · 신살 · 귀인 · 오행 판정 · 조후 · 일간 · 보충 규칙. 천간 · 지지(이미지 원천)는 이미지 감사에.
 *  관계 × 자리 칸: 엔진 관계 열쇠 × 자리 넷 가운데 모습이 있는 칸. 이미지: 22칸이 다 있는지 · 글자 이미지(천간 10 · 지지 12 · 일간 10)가 있는지.
 */
export function myeongriAudit(d: MyeongriDict = myeongriDict()) {
  const kinds: MyeongriKind[] = ["tenGod", "relation", "stage", "shinsal", "element", "climate", "dayMaster"];
  const REL = ["STEM_HAP", "STEM_CHUNG", "YUKHAP", "SAMHAP", "BANGHAP", "CHUNG", "HYEONG", "PA", "HAE", "WONJIN"];
  const seats: ChartPosition[] = ["year", "month", "day", "hour"];
  const cellLooksOf = (e: PrincipleEntry) => (e.kind === "relation" || (e.kind === "shinsal" && e.key === "WONJIN") ? seats.reduce((n, st) => n + (d.relationCell(e.key, st)?.looks.length ?? 0), 0) : 0);
  const rows = [...kinds.flatMap(kind => [...(d.entries.get(kind)?.values() ?? [])]).map(e => auditRowOf(e, cellLooksOf(e))), ...[...d.rules.values()].map(e => auditRowOf(e))];
  const cells = REL.flatMap(r => seats.map(s => ({ r, s, c: d.relationCell(r, s) })));
  const STEMS = [..."甲乙丙丁戊己庚辛壬癸"], BRANCHES = [..."子丑寅卯辰巳午未申酉戌亥"];
  const img = myeongriImages();
  return {
    rows,
    gapRows: rows.filter(r => r.gaps.length),
    cells: { total: cells.length, withLooks: cells.filter(x => x.c?.looks.length).length, noLooks: cells.filter(x => !x.c?.looks.length).map(x => `${x.r}@${x.s}${x.c ? "" : "(원문 없음)"}`) },
    images: {
      pairs: { want: STEMS.length + BRANCHES.length, have: img.cells.length, missing: [...STEMS.filter(s => !d.pairImage("stem", img.stem, s)).map(s => `천간 ${img.stem}×${s}`), ...BRANCHES.filter(b => !d.pairImage("branch", img.branch, b)).map(b => `지지 ${img.branch}×${b}`)] },
      chars: [...STEMS.filter(s => !d.image("stem", s)).map(s => `천간 ${s}`), ...BRANCHES.filter(b => !d.image("branch", b)).map(b => `지지 ${b}`), ...STEMS.filter(s => !d.image("dayMaster", s)).map(s => `일간 ${s}`)],
    },
  };
}
