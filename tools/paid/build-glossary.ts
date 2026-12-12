/**
 * PKG-1 03 §6 · §2 — 근거 낱말 한 줄 뜻 · 오행 안내 자료를 만든다(호출 0) → src/data/paid/annual-glossary.json.
 * 뜻은 새로 쓰지 않고 옮긴다(줄마다 src):
 *  - GLOSSARY-draft.md 13줄: 「말」 칸을 「 · 」로 나눈 낱말 · 「쉬운 풀이」 글 그대로(한 글자 「궁」은 낱말에서 뺀다 — 궁 이름은 자미 사전 12줄이 맡는다 · 「십성 → 운 이름」은 「십성」 ·
 *    「합 · 충 · 형」 줄은 근거 줄의 관계 이름 REL_ALIASES도 맡는다).
 *  - 십성 10 · 신살 · 귀인(명리 사전 myeongriDict — knowledge-v5 easyName · oneLiner · 같은 이름의 십이신살 갈래 줄은 뺀다).
 *  - 사화 4 · 궁 12 + 신궁(자미 사전 ziweiDict — easy).
 *  - 운 이름 15(fortune.ts LUCKS 「뜻」 — 만든 방법 규칙표와 같은 값).
 *  - 오행 다섯(SAJU_FOUNDATION_KNOWLEDGE foundation:element:* traditional 첫 줄에서 「의 비유를 사용한다.」를 떼고 「·」 앞뒤를 띄움).
 * 같은 낱말이 두 줄에 있으면 멈춘다.
 *   NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/build-glossary.ts [--glossary ~/Desktop/gyeol-review/paid-01/GLOSSARY-draft.md] [--check]
 *   --check: 파일을 쓰지 않고 지금 파일과 같은지만 본다(다르면 종료 코드 1).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { myeongriDict } from "../../src/lib/paid/v2/myeongriDict";
import { ziweiDict } from "../../src/lib/paid/v2/ziweiDict";
import { LUCKS } from "../../src/lib/paid/v2/fortune";
import { SAJU_FOUNDATION_KNOWLEDGE } from "../../src/lib/report-knowledge/sajuFoundationKnowledge";
import { MUTAGEN_NAMES, PALACE_NAMES, type MutagenId, type PalaceId } from "../../src/lib/ziwei/ids";
import type { ElementRow, GlossaryEntry, GlossaryFile } from "../../src/lib/paid/v2/glossary";
import type { Element } from "../../src/lib/paid/v2/tokens";

export const GLOSSARY_FILE = "src/data/paid/annual-glossary.json";
const TEN_GODS = ["比肩", "劫財", "食神", "傷官", "偏財", "正財", "偏官", "正官", "偏印", "正印"] as const;
const ELEMENTS: readonly { el: Element; key: string; easy: string; ko: string; hanja: string }[] = [
  { el: "wood", key: "wood", easy: "나무", ko: "목", hanja: "木" }, { el: "fire", key: "fire", easy: "불", ko: "화", hanja: "火" },
  { el: "earth", key: "earth", easy: "흙", ko: "토", hanja: "土" }, { el: "metal", key: "metal", easy: "쇠", ko: "금", hanja: "金" },
  { el: "water", key: "water", easy: "물", ko: "수", hanja: "水" },
];
/** 근거 줄에 나오는 합 · 충 갈래(엔진 관계 이름) → GLOSSARY 「합 · 충 · 형」 줄. */
export const REL_ALIASES = ["천간합", "육합", "삼합", "방합", "천간충"] as const;
/** 「식신(食神)」 → 「식신」. */
const bare = (t: string) => t.replace(/\([^)]*\)\s*$/, "").trim();

/** GLOSSARY-draft 표 → [말, 풀이]. */
export function parseGlossaryDraft(md: string): { word: string; text: string }[] {
  return md.split("\n").filter(l => /^\|/.test(l) && !/^\|\s*(말|---)/.test(l))
    .map(l => l.split("|").map(c => c.trim()).filter(Boolean)).filter(c => c.length === 2).map(([word, text]) => ({ word, text }));
}

export function buildGlossary(draftMd: string): GlossaryFile {
  const rows: Omit<GlossaryEntry, "id">[] = [];
  for (const { word, text } of parseGlossaryDraft(draftMd)) {
    const terms = word.split(/\s*(?:·|→)\s*/).filter(t => t !== "궁" && t !== "운 이름");
    // 근거 줄의 합 · 충 갈래 이름(엔진 관계 이름)도 이 줄 하나로 — 뜻은 GLOSSARY 「합 · 충 · 형」 글 그대로.
    if (word === "합 · 충 · 형") terms.push(...REL_ALIASES);
    rows.push({ head: word, terms, text, src: `GLOSSARY-draft.md#${word}` });
  }
  const d = myeongriDict(), z = ziweiDict();
  for (const k of TEN_GODS) {
    const e = d.get("tenGod", k);
    if (!e?.term || !e.easy) throw new Error(`십성 ${k} 사전 없음`);
    rows.push({ head: e.term.text, terms: [bare(e.term.text)], text: e.easy.text, src: e.easy.src });
  }
  for (const [, e] of [...d.entries.get("shinsal")!].sort(([a], [b]) => a.localeCompare(b))) {
    // 십이신살 갈래(「화개(華蓋)·십이신살」)는 같은 이름의 신살 줄이 이미 있다 — 이름 하나에 한 줄.
    if (!e.term || !e.easy || /·십이신살$/.test(e.term.text)) continue;
    rows.push({ head: e.term.text, terms: [bare(e.term.text)], text: e.easy.text, src: e.easy.src });
  }
  for (const m of Object.keys(MUTAGEN_NAMES) as MutagenId[]) {
    const e = z.mutagens.get(m);
    if (!e?.easy) throw new Error(`사화 ${m} 사전 없음`);
    rows.push({ head: `${MUTAGEN_NAMES[m].ko}(${MUTAGEN_NAMES[m].hanja})`, terms: [MUTAGEN_NAMES[m].ko], text: e.easy.text, src: e.easy.src });
  }
  for (const p of [...Object.keys(PALACE_NAMES) as PalaceId[], "sin" as const]) {
    const e = z.palaces.get(p);
    if (!e?.term || !e.easy) throw new Error(`궁 ${p} 사전 없음`);
    rows.push({ head: e.term.text, terms: [bare(e.term.text)], text: e.easy.text, src: e.easy.src });
  }
  for (const l of LUCKS) rows.push({ head: `${l.name} · ${l.basis}`, terms: [l.name], text: l.mean, src: `fortune.ts LUCKS#${l.id}` });

  const seen = new Map<string, string>();
  for (const r of rows) for (const t of r.terms) {
    if (seen.has(t)) throw new Error(`같은 낱말 두 줄: ${t}(${seen.get(t)} · ${r.src})`);
    seen.set(t, r.src);
  }
  const elements: ElementRow[] = ELEMENTS.map(x => {
    const f = SAJU_FOUNDATION_KNOWLEDGE.find(k => k.id === `foundation:element:${x.key}`);
    const t = f?.traditional?.[0]?.text;
    if (!t || !/의 비유를 사용한다\.$/.test(t)) throw new Error(`오행 ${x.key} 상징 줄 없음`);
    return { el: x.el, easy: x.easy, ko: x.ko, hanja: x.hanja, text: t.replace(/의 비유를 사용한다\.$/, "").replace(/\s*·\s*/g, " · "), src: `foundation:element:${x.key}#traditional.0` };
  });
  return {
    version: "glossary-1",
    note: "PKG-1 03 근거 낱말 한 줄 뜻 · 오행 안내. tools/paid/build-glossary.ts가 만든다(손으로 고치지 않는다). 뜻은 출처 글 그대로 — src가 출처 자리.",
    entries: rows.map((r, i) => ({ id: `g${i}`, ...r })),
    elements,
  };
}

if (process.argv[1]?.endsWith("build-glossary.ts")) {
  const a = process.argv.slice(2), gi = a.indexOf("--glossary");
  const draft = gi >= 0 ? a[gi + 1] : join(homedir(), "Desktop/gyeol-review/paid-01/GLOSSARY-draft.md");
  const out = `${JSON.stringify(buildGlossary(readFileSync(draft, "utf8")), null, 1)}\n`;
  if (a.includes("--check")) {
    const same = readFileSync(GLOSSARY_FILE, "utf8") === out;
    console.log(same ? "같음" : "다름");
    process.exit(same ? 0 : 1);
  }
  writeFileSync(GLOSSARY_FILE, out);
  const g = JSON.parse(out) as GlossaryFile;
  console.log(`${GLOSSARY_FILE}: 줄 ${g.entries.length} · 낱말 ${g.entries.reduce((n, e) => n + e.terms.length, 0)} · 오행 ${g.elements.length}`);
}
