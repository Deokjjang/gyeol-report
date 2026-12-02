/**
 * P2-A 답 7 검수 목록(호출 0): 검수 요청 키 5개와 아직 검수하지 않은 mbti-strengths 유형의 원문을 한 파일에 모은다.
 * 키마다 쓰이는 곳(인물 · 상품 · 장)은 책을 실제로 엮어서 센다 — 장 계획에 그 카드가 들어간 곳만(재료에만 있고 장에 안 가는 카드는 세지 않는다).
 * reviewed.json은 건드리지 않는다(설계 · 검수 창이 통과시킨 키만 넣는다).
 *   NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/p2-review-list.ts [기준일 2026-12-02] [출력 md]
 */
import { writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { loadKnowledge } from "@/lib/brief/knowledge";
import MEASURE_LINES from "@/data/paid/measure-lines.json";
import MBTI_STRENGTHS from "@/data/paid/knowledge/mbti-strengths.json";
import { REVIEWED_KEYS } from "@/lib/paid/review";
import { buildProductBook, parseProductSpec, type ProductBook } from "@/lib/paid/products/books";
import { COMPAT_TYPE_KO } from "@/lib/paid/products/compat";
import { MBTI_TYPES } from "@/lib/paid/measure/snapshot";
import { writerKnowledge } from "@/lib/writer/publish";

const asOf = process.argv[2] ?? "2026-12-02";
const OUT = process.argv[3] ?? join(homedir(), "Desktop", "gyeol-review", "paid-01", "P2-review-list.md");
const k = loadKnowledge(), kv = writerKnowledge().version;
const dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));

/** P2-C 두 권(P2-A 답 1) — 목록 맨 앞에 따로 표시한다. */
const P2C = ["compat-parentChild:K1nm:P1:B", "love:P1"];
const SIX = (p: string) => [`comprehensive:${p}`, `career:${p}`, `love:${p}`, `annual:${p}:2027`, `major:${p}`];
const COMPAT = ["love", "marriage", "parentChild", "coworker", "managerReport", "businessPartner", "friendship"].flatMap(c => c === "parentChild" ? [`compat-${c}:K1:P1:B`, `compat-${c}:K1nm:P1:B`] : c === "managerReport" ? [`compat-${c}:P4:P2:B`] : c === "businessPartner" ? [`compat-${c}:P2:P4:A`] : [`compat-${c}:P1:P2:A`]);
const SPECS = [...new Set([...P2C, ...["P1", "P2", "P3", "P4"].flatMap(SIX), ...COMPAT, "compat-love:P1:P2:B", "compat-love:P1:P2nm:A", "compat-friendship:P3:P1:A", ...["P1nm", "P1few", "P1f0", "P1u", "P1b", "P2b"].map(p => `comprehensive:${p}`), "career:P1nm", "love:P1nm"])];
const PRODUCT_KO: Readonly<Record<string, string>> = { comprehensive: "종합", career: "커리어", love: "연애", annual: "세운", major: "대운", compat: "궁합" };
const label = (b: ProductBook) => { const s = b.spec; return s.kind === "compat" ? `궁합 ${COMPAT_TYPE_KO[s.category!]} ${s.person}×${s.partner} ${s.receiver}` : s.kind === "annual" ? `세운 ${s.person} ${s.year}` : `${PRODUCT_KO[s.kind]} ${s.person}`; };

type Use = { readonly spec: string; readonly book: string; readonly chapter: string; readonly card: string; readonly part: string; readonly p2c: boolean };
const uses = new Map<string, Use[]>();
for (const spec of SPECS) {
  const b = buildProductBook(parseProductSpec(spec), asOf, kv, dims), byId = new Map(b.m.cards.map(c => [c.id, c]));
  for (const ch of b.plan) for (const p of ch.parts) {
    const c = byId.get(p.card); if (!c) continue;
    for (const key of (c.review ?? []).filter(x => !REVIEWED_KEYS.has(x))) uses.set(key, [...(uses.get(key) ?? []), { spec, book: label(b), chapter: `${ch.n}. ${ch.title}`, card: `${c.id} ${c.name}`, part: p.part === "core" ? "뜻 · 좋은 면 · 과사용" : `장면(${p.part})`, p2c: P2C.includes(spec) }]);
  }
}

type Line = { facet: string; pole: string; band: string; side: string; meaning: string; good: string; overuse: string; scene: string; tip?: string; from: string[] };
const LINES = (MEASURE_LINES as unknown as { lines: Line[] }).lines;
const MAPS = (MEASURE_LINES as unknown as { maps: { attach: Record<string, { name: string; self: { text: string; from: string } | null }> } }).maps;
const STR = (MBTI_STRENGTHS as unknown as { items: { type: string; strengths: string[] }[] }).items;
/** 원문 — 키 → 카드에 실리는 칸 그대로. */
function source(key: string): string[] {
  let m = /^measure-lines:(\w+):(high|low)$/.exec(key);
  if (m) { const l = LINES.find(x => x.facet === m![1] && x.pole === m![2]); return l ? [`출처: src/data/paid/measure-lines.json lines(${l.facet} · ${l.pole} · ${l.band} 「${l.side}」) ← 무료 뱅크 ${l.from.join(" · ")}`, "", `- 뜻(meaning): ${l.meaning}`, `- 좋은 면(good): ${l.good}`, `- 과사용(overuse): ${l.overuse}`, `- 장면(scene): ${l.scene}`, ...(l.tip ? [`- (참고 — 카드에 싣지 않음) 해 볼 것(tip): ${l.tip}`] : [])] : ["원문을 찾지 못했다"]; }
  m = /^bank:attach\.(\w+)\.self\[0\]$/.exec(key);
  if (m) { const a = MAPS.attach[m[1]]; return a?.self ? [`출처: src/data/paid/measure-lines.json maps.attach.${m[1]}.self ← 무료 뱅크 ${a.self.from}`, "", `- 유형 이름: ${a.name}`, `- 뜻(meaning): ${a.self.text}`] : ["원문을 찾지 못했다"]; }
  m = /^paid:mbti-strengths:(\w+)$/.exec(key);
  if (m) { const s = STR.find(x => x.type === m![1]); return s ? [`출처: src/data/paid/knowledge/mbti-strengths.json items(${s.type}) — MBTI 유형 카드의 좋은 면(good)`, "", ...s.strengths.map((x, i) => `${i + 1}. ${x}`)] : ["원문을 찾지 못했다"]; }
  return ["(이 목록 도구가 원문 칸을 모르는 키 — 카드 review 키 그대로)"];
}
const whereLines = (key: string) => {
  const us = uses.get(key) ?? [];
  if (!us.length) return ["- 쓰이는 곳: 지금 가상 인물 책에는 없음 — 그 유형 고객의 MBTI 장(종합 · 커리어 · 연애)과 궁합 MBTI 장(상대 카드 포함)에 실린다."];
  const rows = ["| 책 | 장 | 카드 · 칸 | P2-C |", "| --- | --- | --- | --- |", ...us.map(u => `| ${u.book} | ${u.chapter} | ${u.card} · ${u.part} | ${u.p2c ? "**P2-C**" : ""} |`)];
  return [`- 쓰이는 곳 ${us.length}곳(책 ${new Set(us.map(u => u.spec)).size}권):`, "", ...rows];
};

const ASKED = ["bank:attach.secure.self[0]", "measure-lines:mood:high", "measure-lines:dist:low", "measure-lines:cope:high", "paid:mbti-strengths:ESFJ"];
const strengthKeys = MBTI_TYPES.map(t => `paid:mbti-strengths:${t}`).filter(x => !REVIEWED_KEYS.has(x) && !ASKED.includes(x));
const extra = [...uses.keys()].filter(x => !ASKED.includes(x) && !strengthKeys.includes(x)).sort();
const p2cKeys = [...uses.entries()].filter(([, us]) => us.some(u => u.p2c)).map(([x]) => x).sort();

const L: string[] = [
  "# P2 검수 목록 — 검수 요청 키 5 + mbti-strengths 미검수 유형 (P2-A 답 7)", "",
  `- 만든 것: \`tools/paid/p2-review-list.ts\`(호출 0, 기준일 ${asOf}). 책 ${SPECS.length}권을 엮어 장 계획에 실제로 들어간 카드만 셌다.`,
  "- reviewed.json에는 넣지 않았다. 설계 · 검수 창이 통과시킨 키만 넣는다. 고칠 문장은 TEXT_FIXES(유료 카드 층)로 바꿔 끼울 수 있다(원천 파일은 그대로).",
  "- 검수 전 키가 하나라도 있는 카드는 작가에게 이름 · 근거 줄만 간다(뜻 · 좋은 면 · 장면 없음).", "",
  "## 요약", "",
  "| 키 | 쓰이는 책 · 장 | P2-C 두 권 |", "| --- | --- | --- |",
  ...[...ASKED, ...strengthKeys].map(x => { const us = uses.get(x) ?? []; return `| \`${x}\` | ${us.length ? `${new Set(us.map(u => u.spec)).size}권 · ${us.length}장` : "지금 인물엔 없음"} | ${us.some(u => u.p2c) ? "씀" : ""} |`; }),
  "",
  `- P2-C 두 권(${P2C.join(" · ")})이 쓰는 검수 전 키: ${p2cKeys.map(x => `\`${x}\``).join(" · ") || "없음"}.`,
  `- 위 다섯 · 12유형 밖에서 장에 들어가는 검수 전 키: ${extra.length ? extra.map(x => `\`${x}\`(${(uses.get(x) ?? []).length}곳)`).join(" · ") : "없음"}.`, "",
  "## 1. 검수 요청 키 5", "",
];
for (const key of ASKED) L.push(`### \`${key}\``, "", ...source(key), "", ...whereLines(key), "");
L.push(`## 2. mbti-strengths 미검수 ${strengthKeys.length}유형`, "", `검수된 유형: ${MBTI_TYPES.filter(t => REVIEWED_KEYS.has(`paid:mbti-strengths:${t}`)).join(" · ")}. 위 1장의 ESFJ를 더하면 ${strengthKeys.length + 1}유형이 남는다.`, "");
for (const key of strengthKeys) L.push(`### \`${key}\``, "", ...source(key), "", ...whereLines(key), "");
if (extra.length) { L.push("## 3. 그 밖에 장에 들어가는 검수 전 키", ""); for (const key of extra) L.push(`### \`${key}\``, "", ...source(key), "", ...whereLines(key), ""); }
writeFileSync(OUT, L.join("\n"));
console.log(`books ${SPECS.length} · keys asked ${ASKED.length} · strengths ${strengthKeys.length} · extra ${extra.length} · p2c ${p2cKeys.join(",")}`);
