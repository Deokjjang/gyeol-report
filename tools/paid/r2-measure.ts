/**
 * R-2 [4] 잰다(호출 0) — 신년 작가 두 권(R2C · R2A)과 비교 기준 시안(P1 유나 · P2 민재 — 더 고치지 않음)을 같은 자로 잰다.
 *  - 관문: checkAnnualBook 문제(묶음별) · 칸 빠짐 · 브리프 검사. 해석 검사(오류 · 경고 규칙별) · 분량 경고.
 *  - 정보 밀도: 1,000자당 「서로 다른 해석 단위」 — (가) 쓴 재료 단위(칸 브리프 단위 글과 그 칸 문장의 바이그램 dice ≥ 0.25인 단위 id, 책 안 중복 없이)
 *    · (나) 서로 다른 문장(같은 책 앞 문장과 dice < 0.6인 문장). 둘 다 참고 지표(관문 아님 — 이번에 새 검사를 만들지 않는다).
 *  - 비슷한 문장: 책 안 dice ≥ 0.6 쌍 · 두 권 사이(crossBook — 같은 문장 · 0.6 이상).
 *  - 결합 문장: 명리 × 자미(운 · 십성 말 + 별 · 사화 · 궁 말이 한 문장) · 운 × 성향(운 · 십성 말 + 성향 이름 · 양끝 말 · MBTI가 한 문장).
 *  - 장별 글자 수 · 9장(성향) 칸과 재료 · C의 새 성향(clash · strict · gaze) · ③(안 함) 면이 책에 나온 곳.
 *  - 호출: .cache/r2/calls.json(시간 · 토큰 · 비용).
 * R-2.1(--set r21): R21C(유나 v18) · R2C(유나 v17 원고 — 지금 검사로) · R21F(민재 프리랜서 · 기혼 v18) · R2A(민재 v17 — 다른 조건, 첫 문장 비교 참고) — 같은 자, 새 검사 없음.
 *  원고는 <폴더>/../C.md(R21C) · F.md(R21F), 호출은 .cache/r21/calls.json.
 * R-2.2(INTERP-01 §37 1): 두 권 사이를 「이번 책 × 지난 책 전부」로 넓힘 — 이번 책(세트의 out 권)마다 세트의 다른 권 전부와 crossBook(같은 문장 · 0.6 이상).
 *  걸린 문장마다 출처: 재료 단위 id(그 책 브리프 단위 글 문장과 dice ≥ 0.5) · 사전(명리 · 자미 사전 줄) · 고정 글(annualFixedTexts) ·
 *  지시(--prompts 폴더의 <id>-system.txt · <id>-user.txt에서 재료 단위 줄을 뺀 글과 공백 빼고 10자 이상 그대로 겹침) · 없으면 「작가 말」. 관문 아님(숫자만).
 * R-2.3(--set r23): R23C · R23F(작가 v19 · 브리프 10) × 지난 책 전부(R21C · R21F · R2C · R2A). 원고는 C.md(R23C) · F.md(R23F), 호출은 .cache/r23/calls.json.
 *  출처에 「값 틀」을 따로 센다(INTERP-01 §38 4 — 숫자만 · 관문 아님): 재료 · 사전 · 고정 · 지시가 아닌 문장 가운데, 값 낱말(달 · 분기 · 달 판정 이름 · 세기 말 · 운 이름 · 영역 이름 · 십성 · 부르는 이름)이 하나 이상이고
 *  값 낱말을 가린 나머지(공백 · 문장부호 · 가운뎃점 빼고)가 VALUE_FRAME_MAX자 이하인 문장(「좋은 달은 7월이에요」 · 「돈은 올해 뚜렷하게 움직이는 영역이에요」). 그 밖은 작가 말.
 * PKG-1 04(--set r24): R24C · R24F(작가 v20 · 브리프 11) × 지난 책 전부(R23C · R23F · R21C · R21F · R2C · R2A). 원고는 R24C.md · R24F.md, 호출은 .cache/r24/calls.json.
 *  출처에 「씨앗」(PKG-1 01 seeds.json — 작가가 본 짧은 말)을 더했다: 재료 원문 · 씨앗 · 사전 · 고정 가운데 가장 닮은 하나.
 * 실행: NODE_PATH=tools/llm/shim pnpm exec tsx --import ./tools/paid/server-only-stub.mjs tools/paid/r2-measure.ts --out <폴더> [--set r2 | r21 | r23 | r24] [--prompts <폴더>,<폴더>]
 * 출력: <폴더>/measure.json · <폴더>/measure.md · <폴더>/../C.md · <폴더>/../A.md(r21이면 F.md — 장마다 걸린 것 · 「판정: OK / 부족(이유)」 빈칸)
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { annualChapterOf, annualReadingOrder, annualOrderOf, ANNUAL_CHAPTERS, isAnnualUnshown } from "@/lib/paid/v2/sections";
import { bigrams, dice } from "@/lib/paid/v2/textSim";
import { crossBook, FIXED_TEXT } from "@/lib/paid/v2/bookRules";
import { annualFixedTexts, sentencesOf } from "@/lib/paid/v2/interpRules";
import { myeongriDict } from "@/lib/paid/v2/myeongriDict";
import { ziweiDict } from "@/lib/paid/v2/ziweiDict";
import type { PrincipleEntry, PrincipleLine } from "@/lib/paid/v2/principle";
import { GROUP_NAME, TEN_GOD_NAME } from "@/lib/paid/v2/materialsCheck";
import { MUTAGEN_NAMES, PALACE_NAMES, STAR_NAMES } from "@/lib/ziwei/ids";
import { MBTI_TYPES, RECORD_FACET_TEXT } from "@/lib/paid/measure/snapshot";
import { AREAS, LEVEL_KO, LUCK_OF, TEN_GOD_KO } from "@/lib/paid/v2/fortune";
import { LEVEL_NAME, LEVEL_SAY } from "@/lib/paid/v2/claimsCheck";
import { briefOfFixture, MAT31_BOOKS } from "./v2-brief";
import { mat31Book } from "./v2-mat31-check";

const SETS = {
  r2: { books: ["R2C", "R2A", "P1", "P2"], calls: ".cache/r2/calls.json", title: "R-2", out: [["R2C", "C.md", "R-2 C — 유나(시간 있음 · MBTI ENFP · MEASURE-01 기록) 2027 신년운 — 작가 원고"], ["R2A", "A.md", "R-2 A — 민재(시간 없음 · MBTI 없음 · 기록 없음) 2027 신년운 — 작가 원고"]] },
  r21: { books: ["R21C", "R2C", "R21F", "R2A"], calls: ".cache/r21/calls.json", title: "R-2.1", out: [["R21C", "C.md", "R-2.1 C — 유나(직장인 · 솔로 · ENFP · 시간 있음 · 기록 ①②④) 2027 신년운 — 작가 v18 원고"], ["R21F", "F.md", "R-2.1 F — 민재(프리랜서 · 기혼 · ISTJ · 시간 있음 · 기록 나 + 친구 ①②③ · 친구 7명) 2027 신년운 — 작가 v18 원고"]] },
  // R-2.3: 이번 두 권 다음 차례가 기준(R21C × R21F — 비교 두 권 자리) · 그 뒤 R-2 두 권.
  r23: { books: ["R23C", "R23F", "R21C", "R21F", "R2C", "R2A"], calls: ".cache/r23/calls.json", title: "R-2.3", out: [["R23C", "C.md", "R-2.3 C — 유나(직장인 · 솔로 · ENFP · 시간 있음 · 기록 ①②④) 2027 신년운 — 작가 v19 원고(브리프 10)"], ["R23F", "F.md", "R-2.3 F — 민재(프리랜서 · 기혼 · ISTJ · 시간 있음 · 기록 나 + 친구 ①②③ · 친구 7명) 2027 신년운 — 작가 v19 원고(브리프 10)"]] },
  // PKG-1 04: 이번 두 권 다음이 기준(R23C × R23F — 비교 두 권 자리, 재료 29 → 목표 13 이하) · 그 뒤 지난 책.
  r24: { books: ["R24C", "R24F", "R23C", "R23F", "R21C", "R21F", "R2C", "R2A"], calls: ".cache/r24/calls.json", title: "PKG-1 04", out: [["R24C", "R24C.md", "PKG-1 04 C — 유나(직장인 · 솔로 · ENFP · 시간 있음 · 기록 ①②④) 2027 신년운 — 작가 v20 원고(브리프 11)"], ["R24F", "R24F.md", "PKG-1 04 F — 민재(프리랜서 · 기혼 · ISTJ · 시간 있음 · 기록 나 + 친구 ①②③ · 친구 7명) 2027 신년운 — 작가 v20 원고(브리프 11)"]] },
} as const;
type Id = "R2C" | "R2A" | "P1" | "P2" | "R21C" | "R21F" | "R23C" | "R23F" | "R24C" | "R24F";
let SET: keyof typeof SETS = "r2";
const BOOKS = (): readonly Id[] => SETS[SET].books;
/** 원고가 없는 권은 건너뛴다(시험 — 작가 부르기 전 도구 확인). */
const ready = (id: Id) => existsSync(MAT31_BOOKS[id].slots);
const LABEL: Record<Id, string> = { R2C: "C 유나(작가)", R2A: "A 민재(작가)", P1: "시안 유나 P1", P2: "시안 민재 P2", R21C: "C 유나 R-2.1(v18)", R21F: "F 민재 R-2.1(v18)", R23C: "C 유나 R-2.3(v19)", R23F: "F 민재 R-2.3(v19)", R24C: "C 유나 PKG-1(v20)", R24F: "F 민재 PKG-1(v20)" };
const UNIT_HIT = 0.25, SIMILAR = 0.6;
const plain = (t: string) => t.replace(/\*\*|__/g, "");
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const anyOf = (words: readonly string[]) => new RegExp(words.filter(Boolean).map(w => esc(w).replace(/·/g, "[·\\s]?")).join("|"));
const NEW_FACETS = ["clash", "strict", "gaze"] as const, SKIPPED3 = ["mood", "cope", "tease", "selfdp", "adapt"] as const;

// ---------- R-2.2 출처 ----------
/** 출처 문장 닮음 문턱(재료 · 사전 · 고정 — 문장 하나끼리 dice) · 지시 글 그대로 겹침 최소(공백 뺀 글자). */
const SOURCE_HIT = 0.5, LEAK_MIN = 10;
/** 같은 사람 책끼리(유나 = C · 민재 = A · F)는 같은 값이라 겹침이 당연한 쪽 — 표에 따로 적는다. */
const PERSON: Record<Id, string> = { R2C: "유나", R21C: "유나", R23C: "유나", R24C: "유나", P1: "유나", R2A: "민재", R21F: "민재", R23F: "민재", R24F: "민재", P2: "민재" };
type G = ReturnType<typeof bigrams>;
type SrcRow = { readonly tag: string; readonly g: G };
let dictRows: SrcRow[] | null = null;
/** 명리 · 자미 사전 줄(이름 · 쉬운 뜻 · 원리 · 당신에게는 · 모습 · 그늘 · 마무리) 문장. */
function dictSents(): SrcRow[] {
  if (dictRows) return dictRows;
  const m = myeongriDict(), z = ziweiDict();
  const es: PrincipleEntry[] = [...[...m.entries.values()].flatMap(x => [...x.values()]), ...m.rules.values(), ...z.mutagens.values(), ...z.stars.values(), ...z.palaces.values(), ...z.rules.values()];
  const lines = es.flatMap(e => [e.term, e.easy, e.why, ...(e.forYouLines ?? []), ...e.looks, ...e.shade, ...e.closing].filter((l): l is PrincipleLine => !!l));
  dictRows = [...new Map(lines.flatMap(l => sentencesOf(l.text).map(x => [x, l.src] as const))).entries()].map(([x, src]) => ({ tag: `사전 ${src}`, g: bigrams(x) }));
  return dictRows;
}
let PROMPT_DIRS: readonly string[] = [];
/** 그 권을 쓸 때 준 지시(시스템 + 사용자 글에서 재료 단위 줄 · 까닭 줄을 뺀 것 — 브리프 머리 · 칸 제목 · 칸 질문). 스냅숏이 없으면 null. */
function promptOf(id: Id): string | null {
  const dir = PROMPT_DIRS.find(d => existsSync(join(d, `${id}-system.txt`)) && existsSync(join(d, `${id}-user.txt`)));
  if (!dir) return null;
  const user = readFileSync(join(dir, `${id}-user.txt`), "utf8").split("\n").filter(l => !/^\s+- (?:`|까닭: )/.test(l)).join("\n");
  return `${readFileSync(join(dir, `${id}-system.txt`), "utf8")}\n${user}`;
}
const nsp = (t: string) => t.replace(/\s/g, "").length;
/** 문장 안에서 지시 글과 그대로 겹치는 가장 긴 조각(공백 빼고 LEAK_MIN 이상) — 없으면 null. */
function leakOf(sent: string, prompt: string): string | null {
  let best = "";
  for (let i = 0; i < sent.length; i++) {
    let j = i + 1;
    while (j <= sent.length && prompt.includes(sent.slice(i, j))) j++;
    const sub = sent.slice(i, j - 1).trim();
    if (nsp(sub) > nsp(best)) best = sub;
  }
  return nsp(best) >= LEAK_MIN ? best : null;
}
// ---------- R-2.3 값 틀 ----------
/** 값 낱말을 가린 나머지 글자 상한(공백 · 문장부호 · 가운뎃점 빼고). R-2.2 C × F 작가 말 19 가운데 값 문장 18이 모두 13자 이하 · 「다 못 해도 괜찮아요」는 값 낱말이 없어 작가 말. */
const VALUE_FRAME_MAX = 15;
/** 그 책의 값 낱말: 달(「2028년 1월」 · 「n월」) · 분기 · 달 판정 이름 · 세기 이름 · 세기 말 · 운 이름 · 영역 이름 · 십성 · 부르는 이름(님). 긴 말 먼저. */
function valueRe(callName: string): RegExp {
  const words = [...Object.values(LUCK_OF).map(l => l.name), ...AREAS.map(a => a.name), ...Object.values(TEN_GOD_KO), ...Object.values(LEVEL_SAY).filter((x): x is string => !!x), ...LEVEL_NAME, ...Object.values(LEVEL_KO),
    "가장 좋은 달", "좋은 달", "쉬어 갈 달", "꼭대기 달", "가장 진한 달", `${callName}님`, callName];
  return new RegExp([String.raw`(?:\d{4}년 )?\d{1,2}월`, String.raw`\d분기`, ...[...new Set(words)].sort((x, y) => y.length - x.length).map(w => esc(w).replace(/·/g, "[·\\s]?"))].join("|"), "g");
}
/** 값 틀이면 가린 문장(□ = 값), 아니면 null. */
function valueFrameOf(s: string, re: RegExp): string | null {
  const masked = plain(s).replace(re, "□");
  if (!masked.includes("□")) return null;
  return [...masked.replace(/□|[\s·,.!?…'"「」()~\-]/g, "")].length <= VALUE_FRAME_MAX ? masked.trim() : null;
}
/** 한 권의 출처 찾개: 문장 → 출처 꼬리표(가장 닮은 재료 · 사전 · 고정 하나 + 지시 겹침). 없으면 「값 틀」(R-2.3) · 「작가 말」. */
function sourcer(id: Id, r: ReturnType<typeof mat31Book>, br: ReturnType<typeof briefOfFixture>): (s: string) => string[] {
  const units: SrcRow[] = br.slots.flatMap(sl => sl.units.flatMap(u => [...sentencesOf(u.text).map(x => ({ tag: `재료 ${u.id}`, g: bigrams(x) })), ...(u.seed ? [{ tag: `씨앗 ${u.id}`, g: bigrams(u.seed) }] : [])]));
  const fixed: SrcRow[] = annualFixedTexts(r.view).flatMap(f => sentencesOf(f.text).map(x => ({ tag: `고정 ${f.path}`, g: bigrams(x) })));
  const prompt = promptOf(id), rows = [...units, ...dictSents(), ...fixed], vre = valueRe(br.callName);
  return (s: string) => {
    const g = bigrams(plain(s));
    let top: { tag: string; d: number } | null = null;
    for (const x of rows) { const d = dice(g, x.g); if (d >= SOURCE_HIT && (!top || d > top.d)) top = { tag: x.tag, d }; }
    const leak = prompt ? leakOf(plain(s), prompt) : null;
    const out = [...(top ? [`${top.tag} ${Math.round(top.d * 100) / 100}`] : []), ...(leak ? [`지시 「${leak}」`] : [])];
    if (out.length) return out;
    const vf = valueFrameOf(s, vre);
    return vf ? [`값 틀 「${vf}」`] : ["작가 말"];
  };
}
const srcKind = (tags: readonly string[]) => (tags[0].startsWith("값 틀") ? "값 틀" : tags[0].split(" ")[0]);

function measure(id: Id) {
  const r = mat31Book(id), br = briefOfFixture(id);
  const texts = r.texts.filter(t => !FIXED_TEXT.test(t.path) && !isAnnualUnshown(t.path) && plain(t.text).trim());
  const chars = texts.reduce((n, t) => n + [...plain(t.text)].length, 0);
  // 관문 · 해석 검사
  const gate: Record<string, number> = {};
  for (const p of r.problems) gate[p.group] = (gate[p.group] ?? 0) + 1;
  const interp: Record<string, number> = {};
  for (const p of r.interp.problems) { const k = `${p.grade} · ${p.group} · ${p.rule}`; interp[k] = (interp[k] ?? 0) + 1; }
  // 정보 밀도 (가) 쓴 재료 단위
  const units = new Set<string>(), unitRows: { path: string; units: number; used: number }[] = [];
  for (const s of br.slots) {
    const own = texts.filter(t => t.path === s.path || t.path.startsWith(`${s.path}.`)), sents = own.flatMap(t => sentencesOf(t.text)).map(x => bigrams(x));
    if (!s.units.length) continue;
    let used = 0;
    for (const u of s.units) { const g = bigrams(u.text); if (sents.some(x => dice(x, g) >= UNIT_HIT)) { units.add(u.id); used++; } }
    unitRows.push({ path: s.path, units: s.units.length, used });
  }
  // (나) 서로 다른 문장 · 책 안 비슷한 문장
  const all = texts.flatMap(t => sentencesOf(t.text).map(s => ({ path: t.path, s, g: bigrams(s) })));
  const similarIn: { a: string; b: string; pathA: string; pathB: string; score: number }[] = [];
  let distinct = 0;
  all.forEach((x, i) => {
    let near = false;
    for (let j = 0; j < i; j++) { const d = dice(all[j].g, x.g); if (d >= SIMILAR) { near = true; similarIn.push({ a: all[j].s, b: x.s, pathA: all[j].path, pathB: x.path, score: Math.round(d * 100) / 100 }); } }
    if (!near) distinct++;
  });
  // 결합 문장
  const lucks = [...new Set([...br.calc.lucks.map(l => l.name), ...Object.values(TEN_GOD_NAME), ...Object.values(GROUP_NAME), "대운", "일간", "명리", "사주"])];
  const zw = [...new Set([...Object.values(STAR_NAMES).flatMap(s => [s.ko, s.easy]), ...Object.values(MUTAGEN_NAMES).flatMap(m => [m.ko, m.easy]), ...Object.values(PALACE_NAMES).map(p => p.ko), "자미", "사화"])];
  const traitWords = [...new Set([...br.calc.traits.map(t => t.name), ...Object.values(RECORD_FACET_TEXT).flatMap(f => [f.low, f.high]), "MBTI", ...MBTI_TYPES])];
  const reL = anyOf(lucks), reZ = anyOf(zw), reT = anyOf(traitWords);
  const mxz = all.filter(x => reL.test(x.s) && reZ.test(x.s)), lxt = all.filter(x => reL.test(x.s) && reT.test(x.s));
  // 장별 글자 수
  const byCh = new Map<number, number>();
  for (const t of texts) { const ch = annualChapterOf(t.path)?.n ?? -1; byCh.set(ch, (byCh.get(ch) ?? 0) + [...plain(t.text)].length); }
  // 9장 · 새 성향 · ③
  const traitSlots = br.slots.filter(s => s.path.startsWith("traits.items.")).map(s => ({ path: s.path, need: s.need, units: s.units.map(u => ({ id: u.id, kind: u.kind, text: u.text })), text: texts.filter(t => t.path.startsWith(`${s.path}.`)).map(t => `${t.path.slice(s.path.length + 1)}: ${plain(t.text)}`) }));
  const facetHits = (ids: readonly string[]) => ids.map(f => { const ft = RECORD_FACET_TEXT[f as keyof typeof RECORD_FACET_TEXT], re = anyOf([ft.name, ft.low, ft.high]); return { facet: f, name: ft.name, hits: all.filter(x => re.test(x.s)).map(x => ({ path: x.path, s: x.s })) }; });
  return {
    id, label: LABEL[id], chars, charsV21: r.charsV21, lengthWarnings: r.lengthWarnings, gate, gateTotal: r.problems.length, problems: r.problems, brief: r.brief.length, interp,
    interpErrors: r.interp.problems.filter(p => p.grade === "오류").length, interpWarnings: r.interp.problems.filter(p => p.grade === "경고").length, interpProblems: r.interp.problems,
    sentences: all.length, distinct, distinctPer1k: Math.round((distinct / chars) * 1000 * 10) / 10, unitsUsed: units.size, unitsPer1k: Math.round((units.size / chars) * 1000 * 10) / 10,
    unitTotal: new Set(br.slots.flatMap(s => s.units.map(u => u.id))).size, unitRows, similarIn: similarIn.sort((a, b) => b.score - a.score),
    mxz: mxz.map(x => ({ path: x.path, s: x.s })), lxt: lxt.map(x => ({ path: x.path, s: x.s })),
    byCh: [...byCh.entries()].sort((a, b) => a[0] - b[0]).map(([n, c]) => ({ n, name: ANNUAL_CHAPTERS.find(x => x.n === n)?.name ?? "?", chars: c })),
    traitSlots, newFacets: facetHits(NEW_FACETS), skipped3: facetHits(SKIPPED3), texts, order: annualOrderOf(r.view), sourceOf: sourcer(id, r, br),
  };
}
type M = ReturnType<typeof measure>;

/** 원고(읽기 좋은 꼴): 읽는 차례대로 장마다 칸 글 · 장 끝에 판정 빈칸. */
function manuscript(m: M, title: string): string {
  const L = [`# ${title}`, "", `- 글자 ${m.chars}자(표지 · 고정 칸 · 그리지 않는 칸 빼고) · 문장 ${m.sentences} · 관문 문제 ${m.gateTotal} · 해석 검사 오류 ${m.interpErrors} · 경고 ${m.interpWarnings}`, "- 칸 경로는 `작은 글씨`로 칸 앞에 적었습니다. 장 끝 「판정」은 덕짱님 판독 칸입니다.", ""];
  const placed = annualReadingOrder(m.texts, m.order);
  // R-2.3: 끝 마디만 준 관문 문제(달 되풀이 「body」 등 — 장을 못 정함)는 인용 문장(「…」)이 든 칸의 장 · 경로로 놓는다. 그래도 못 놓으면 맨 위에 따로 적는다(빠뜨리지 않음).
  const quoted = (why: string) => [...why.matchAll(/「([^」]{4,})」/g)].map(x => x[1].replace(/\*\*|__/g, "").trim());
  const home = new Map(m.problems.map(p => {
    const c = annualChapterOf(p.path.replace(/\.text$/, ""))?.n;
    if (c !== undefined) return [p, { ch: c, path: p.path }] as const;
    const t = placed.find(x => quoted(p.why).some(q => x.text.replace(/\*\*|__/g, "").includes(q)));
    return [p, t ? { ch: t.ch.n, path: t.path } : null] as const;
  }));
  const loose = m.problems.filter(p => !home.get(p));
  if (loose.length) L.push(`**장에 놓지 못한 관문 문제(${loose.length})**`, "", ...loose.map(p => `- 관문 [${p.group}] \`${p.path}\` ${p.why}`), "");
  let ch = -1;
  // 장 끝: 그 장 칸에 걸린 관문 문제 · 해석 검사 오류(경고는 measure.md) — 판독을 돕는 표시만.
  const close = () => {
    if (ch < 0) return;
    const gate = m.problems.filter(p => home.get(p)?.ch === ch), err = m.interpProblems.filter(p => p.grade === "오류" && p.ch === ch);
    if (gate.length || err.length) L.push("", `**검사에 걸린 것(${gate.length + err.length})**`, "", ...gate.map(p => `- 관문 [${p.group}] \`${home.get(p)!.path}\` ${p.why}`), ...err.map(p => `- 해석 오류 · ${p.rule} \`${p.path}\` ${p.why}`));
    L.push("", "> 판정: OK / 부족(이유: )", "");
  };
  for (const t of placed) {
    if (t.ch.n !== ch) { close(); ch = t.ch.n; L.push(`## ${t.ch.n}장 ${t.ch.name}`, "", ...(t.ch.q ? [`_${t.ch.q}_`, ""] : [])); }
    L.push(`\`${t.path}\``, "", t.text.trim(), "");
  }
  close();
  return L.join("\n");
}

function table(ms: readonly M[]): string {
  const row = (name: string, f: (m: M) => string | number) => `| ${name} | ${ms.map(m => String(f(m))).join(" | ")} |`;
  const L = [`| 잰 것 | ${ms.map(m => m.label).join(" | ")} |`, `|---|${ms.map(() => "---").join("|")}|`];
  L.push(row("글자(표지 · 고정 빼고)", m => m.chars), row("6,000자 상한 대상 글자(경고)", m => m.charsV21), row("문장", m => m.sentences));
  L.push(row("관문 문제(합)", m => m.gateTotal));
  for (const g of ["칸 검사", "사실 대조", "4층", "책 안 규칙", "고객 글 분리", "성향"]) L.push(row(`　${g}`, m => m.gate[g] ?? 0));
  L.push(row("브리프 검사", m => m.brief), row("해석 검사 오류", m => m.interpErrors), row("해석 검사 경고", m => m.interpWarnings));
  L.push(row("서로 다른 문장 / 1,000자", m => `${m.distinct} · ${m.distinctPer1k}`), row("쓴 재료 단위 / 1,000자", m => `${m.unitsUsed}/${m.unitTotal} · ${m.unitsPer1k}`));
  L.push(row("책 안 비슷한 문장(≥0.6) 쌍", m => m.similarIn.length), row("명리 × 자미 문장", m => m.mxz.length), row("운 × 성향 문장", m => m.lxt.length));
  return L.join("\n");
}

/** R-2.2: 이번 책 × 지난 책 전부 — 권 짝마다 같은 문장 · 비슷한 문장(≥0.6)과 두 쪽 문장의 출처. */
function crossAll(thisIds: readonly Id[], ms: readonly M[]) {
  const pairs: { this: Id; past: Id; samePerson: boolean; same: number; similar: number; byKind: Record<string, number>; hits: { kind: "같음" | "비슷"; score: number; path: string; s: string; src: string[]; pathPast: string; sPast: string; srcPast: string[] }[] }[] = [];
  for (const t of thisIds) {
    const T = ms.find(m => m.id === t)!;
    for (const P of ms.filter(m => m.id !== t)) {
      const x = crossBook(P.texts, T.texts);
      const hits = [
        ...x.same.map(h => ({ kind: "같음" as const, score: 1, path: h.path, s: h.sentence, src: T.sourceOf(h.sentence), pathPast: h.why.replace(/^첫 책 (.+)와 같음$/, "$1"), sPast: h.sentence, srcPast: P.sourceOf(h.sentence) })),
        ...x.similar.map(h => ({ kind: "비슷" as const, score: h.score, path: h.pathB, s: h.b, src: T.sourceOf(h.b), pathPast: h.pathA, sPast: h.a, srcPast: P.sourceOf(h.a) })),
      ];
      const byKind: Record<string, number> = {};
      for (const h of hits) byKind[srcKind(h.src)] = (byKind[srcKind(h.src)] ?? 0) + 1;
      pairs.push({ this: t, past: P.id, samePerson: PERSON[t] === PERSON[P.id], same: x.same.length, similar: x.similar.length, byKind, hits });
    }
  }
  return pairs;
}
const KINDS = ["재료", "씨앗", "사전", "고정", "지시", "값 틀", "작가"] as const;
function crossMd(pairs: ReturnType<typeof crossAll>): string[] {
  const L = ["## 이번 책 × 지난 책 전부 — 같은 문장 · 비슷한 문장(≥0.6)과 출처(이번 책 문장 기준 · 관문 아님)", "",
    `출처: 재료 단위 id · 사전 · 고정 글은 문장 하나끼리 dice ≥ ${SOURCE_HIT}, 지시는 그 권 지시(시스템 + 브리프 머리 · 칸 질문)와 공백 빼고 ${LEAK_MIN}자 이상 그대로 겹침, 넷 다 아니면 값 틀(값 낱말 1개 이상 · 가린 나머지 ${VALUE_FRAME_MAX}자 이하) · 그 밖은 작가 말.`, "",
    `| 이번 책 | 지난 책 | 사람 | 같음 | 비슷 | ${KINDS.map(k => (k === "작가" ? "작가 말" : k)).join(" | ")} |`, `|---|---|---|---|---|${KINDS.map(() => "---").join("|")}|`,
    ...pairs.map(p => `| ${LABEL[p.this]} | ${LABEL[p.past]} | ${p.samePerson ? "같은 사람" : "다른 사람"} | ${p.same} | ${p.similar} | ${KINDS.map(k => p.byKind[k] ?? 0).join(" | ")} |`), ""];
  for (const p of pairs) {
    L.push(`### ${LABEL[p.this]} × ${LABEL[p.past]} — 같음 ${p.same} · 비슷 ${p.similar}`, "");
    for (const h of p.hits) L.push(`- ${h.kind === "같음" ? "같음" : h.score} \`${h.path}\` ${h.s} ⟨${h.src.join(" · ")}⟩ ↔ \`${h.pathPast}\` ${h.kind === "같음" ? "(같은 문장)" : h.sPast} ⟨${h.srcPast.join(" · ")}⟩`);
    L.push("");
  }
  return L;
}

function main() {
  const a = process.argv.slice(2), out = a.includes("--out") ? a[a.indexOf("--out") + 1] : null;
  if (!out) throw new Error("--out <폴더>");
  if (a.includes("--set")) { const v = a[a.indexOf("--set") + 1]; if (!(v in SETS)) throw new Error(`--set ${v} — r2 | r21 | r23 | r24`); SET = v as keyof typeof SETS; }
  if (a.includes("--prompts")) PROMPT_DIRS = a[a.indexOf("--prompts") + 1].split(",");
  if (SET === "r21" || SET === "r23" || SET === "r24") { LABEL.R2C = "C 유나 R-2(v17 · 지금 검사)"; LABEL.R2A = "A 민재 R-2(v17 · 지금 검사 · 다른 조건)"; }
  mkdirSync(out, { recursive: true });
  if (!BOOKS().every(ready)) {
    // 원고 없는 권이 있으면 있는 권만 재고 끝(도구 확인용 — 보고 표는 네 권이 다 있을 때만).
    for (const m of BOOKS().filter(ready).map(measure)) console.log(`${m.label}: 글자 ${m.chars} · 관문 ${m.gateTotal} ${JSON.stringify(m.gate)} · 해석 오류 ${m.interpErrors} 경고 ${m.interpWarnings} · 서로 다른 문장/1k ${m.distinctPer1k} · 재료 단위/1k ${m.unitsPer1k}(${m.unitsUsed}/${m.unitTotal}) · 비슷 ${m.similarIn.length} · 명리×자미 ${m.mxz.length} · 운×성향 ${m.lxt.length} · 장 ${JSON.stringify(m.byCh.map(x => [x.n, x.chars]))}`);
    console.log(`원고 없음: ${BOOKS().filter(id => !ready(id)).join(", ")}`);
    return;
  }
  const ms = BOOKS().map(measure), S = SETS[SET];
  const byId = (id: Id) => ms.find(m => m.id === id)!, [c, A] = S.out.map(([id]) => byId(id as Id));
  // 두 권 사이: 이번 두 권 · 비교 두 권(r2 = 시안 P1 × P2 · r21 = R-2 두 권).
  const others = ms.filter(m => m !== c && m !== A), cross = crossBook(c.texts, A.texts), crossDraft = crossBook(others[0].texts, others[1].texts);
  const keys = [...new Set(ms.flatMap(m => Object.keys(m.interp)))].sort(), pairs = crossAll(S.out.map(([id]) => id as Id), ms);
  const calls = existsSync(S.calls) ? (JSON.parse(readFileSync(S.calls, "utf8")) as unknown[]) : [];
  const md = [
    `# ${S.title} 잰 표(호출 0)`, "",
    `- 이번 책 × 지난 책 전부(R-2.2): ${pairs.map(p => `${p.this} × ${p.past}(${p.samePerson ? "같은 사람" : "다른 사람"}) 같음 ${p.same} · 비슷 ${p.similar}`).join(" / ")}`, "",
    table(ms), "",
    "## 해석 검사 규칙별(오류 · 경고)", "", `| 규칙 | ${ms.map(m => m.label).join(" | ")} |`, `|---|${ms.map(() => "---").join("|")}|`, ...keys.map(k => `| ${k} | ${ms.map(m => m.interp[k] ?? 0).join(" | ")} |`), "",
    "## 장별 글자 수", "", `| 장 | ${ms.map(m => m.label).join(" | ")} |`, `|---|${ms.map(() => "---").join("|")}|`,
    ...[...new Set(ms.flatMap(m => m.byCh.map(x => x.n)))].sort((x, y) => x - y).map(n => `| ${n}장 ${ANNUAL_CHAPTERS.find(x => x.n === n)?.name ?? "?"} | ${ms.map(m => m.byCh.find(x => x.n === n)?.chars ?? 0).join(" | ")} |`), "",
    `## 두 권 사이 — 같은 문장 ${cross.same.length} · 비슷한 문장(≥0.6) ${cross.similar.length} (${others[0].label} × ${others[1].label}: 같은 ${crossDraft.same.length} · 비슷 ${crossDraft.similar.length})`, "",
    ...cross.same.map(x => `- 같음 \`${x.path}\` ${x.sentence}`), ...cross.similar.slice(0, 20).map(x => `- ${x.score} \`${x.pathA}\` ${x.a} ↔ \`${x.pathB}\` ${x.b}`), "",
    ...crossMd(pairs),
  ];
  for (const m of [c, A]) {
    md.push(`## ${m.label} — 관문 문제 ${m.gateTotal}`, "", ...m.problems.map(p => `- [${p.group}] \`${p.path}\` ${p.why}${p.sentence ? ` — 「${p.sentence}」` : ""}`), "");
    md.push(`### 해석 검사(오류 · 경고) ${m.interpProblems.length}`, "", ...m.interpProblems.map(p => `- ${p.grade} · ${p.rule} · ${p.ch}장 \`${p.path}\` ${p.why}${p.sentence ? ` — 「${p.sentence}」` : ""}`), "");
    if (m.lengthWarnings.length) md.push(...m.lengthWarnings.map(w => `- 분량 경고: ${w}`), "");
    md.push(`### 책 안 비슷한 문장 ${m.similarIn.length}`, "", ...m.similarIn.map(x => `- ${x.score} \`${x.pathA}\` ${x.a} ↔ \`${x.pathB}\` ${x.b}`), "");
    md.push(`### 결합 문장 — 명리 × 자미 ${m.mxz.length}`, "", ...m.mxz.map(x => `- \`${x.path}\` ${x.s}`), "", `### 결합 문장 — 운 × 성향 ${m.lxt.length}`, "", ...m.lxt.map(x => `- \`${x.path}\` ${x.s}`), "");
    md.push("### 9장 성향 칸 — 재료와 글", "");
    for (const t of m.traitSlots) md.push(`- **${t.path}** — ${t.need}`, ...t.units.map(u => `  - 재료 ${u.id}(${u.kind}): ${u.text}`), ...(t.units.length ? [] : ["  - 재료 없음(계산 값만)"]), ...t.text.map(x => `  - 글 ${x}`));
    md.push("", "### 새 성향(clash · strict · gaze) · ③(안 함) 면이 나온 문장", "");
    for (const f of [...m.newFacets, ...m.skipped3]) md.push(`- ${f.facet}(${f.name}) ${f.hits.length}${f.hits.length ? ": " + f.hits.slice(0, 4).map(h => `\`${h.path}\` ${h.s}`).join(" / ") : ""}`);
    md.push("");
  }
  writeFileSync(join(out, "measure.md"), md.join("\n"));
  writeFileSync(join(out, "measure.json"), JSON.stringify({ at: new Date().toISOString(), books: ms.map(({ texts: _t, sourceOf: _s, ...m }) => { void _t; void _s; return m; }), cross, crossDraft, crossAll: pairs, calls }, null, 1));
  // 원고 두 권은 보고 폴더 맨 위(R-2/C.md · A.md · R-2.1/C.md · F.md — --out의 부모)에 둔다.
  for (const [id, file, title] of S.out) writeFileSync(join(out, "..", file), manuscript(byId(id as Id), title));
  for (const m of ms) console.log(`${m.label}: 글자 ${m.chars} · 관문 ${m.gateTotal} ${JSON.stringify(m.gate)} · 해석 오류 ${m.interpErrors} 경고 ${m.interpWarnings} · 서로 다른 문장/1k ${m.distinctPer1k} · 재료 단위/1k ${m.unitsPer1k} · 비슷 ${m.similarIn.length} · 명리×자미 ${m.mxz.length} · 운×성향 ${m.lxt.length}`);
  console.log(`두 권 사이: 같은 ${cross.same.length} · 비슷 ${cross.similar.length} → ${out}`);
  for (const p of pairs) console.log(`  ${p.this} × ${p.past}(${p.samePerson ? "같은 사람" : "다른 사람"}): 같음 ${p.same} · 비슷 ${p.similar} · 출처 ${JSON.stringify(p.byKind)}`);
}
main();
