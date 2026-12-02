/**
 * S5-C2 보고(호출 0): G1~G7 · 검사 정리 전후를 저장된 r1~r5 · c1 원고 전부에. 원문 · 카드 · 판정 · 계획은 저장된 그대로, 검사만 지금 코드.
 * 전: S5-C 다시 검사(`S5-C/recheck-r1-r5.md`, c1은 책에 남은 검사) · 옛 정의(C1 문단 단위 · C6 범위 없음)는 여기서 다시 센다. 후: 지금 checkBook.
 *   NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/s5c2-recheck.ts
 * 쓰기: ~/Desktop/gyeol-review/paid-01/S5-C2/recheck-r1-c1.md
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { loadKnowledge } from "@/lib/brief/knowledge";
import { assemblePerson, type PersonMaterial } from "@/lib/paid/assemble";
import { checkBook, parseManuscript, readableText } from "@/lib/paid/check";
import type { ChapterPlan } from "@/lib/paid/edit";
import { STANDARD_PEOPLE } from "@/lib/paid/people";
import { buildProductBook, parseProductSpec } from "@/lib/paid/products/books";
import { firmOf, SENTENCE_SPLIT } from "@/lib/paid/textChecks";
import { sentenceViolation } from "@/lib/writer/safety/sentences";
import { writerKnowledge } from "@/lib/writer/publish";
import { ROOT } from "../llm/env";

const H = join(homedir(), "Desktop", "gyeol-review", "paid-01"), OUT = join(H, "S5-C2"), BOOKS = join(ROOT, ".cache/paid/books");
mkdirSync(OUT, { recursive: true });
const k = loadKnowledge(), dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
const C1_SPEC: Readonly<Record<string, string>> = { "c1-career-P1": "career:P1", "c1-love-P2": "love:P2", "c1-compat-love-P1xP2-A": "compat-love:P1:P2:A" };
// S5-C 다시 검사 표의 C23 · C25(r1~r5)
const old = new Map<string, { c23: number; c25: number }>();
{ const L = readFileSync(join(H, "S5-C", "recheck-r1-r5.md"), "utf8").split("\n"), head = L.find(l => l.startsWith("| 책 |"))!.split("|").map(x => x.trim());
  const i23 = head.findIndex(h => h.startsWith("C23")), i25 = head.findIndex(h => h.startsWith("C25"));
  const h0 = L.findIndex(l => l.startsWith("| 책 |")), end = L.findIndex((l, i) => i > h0 + 1 && !l.startsWith("|"));
  for (const l of L.slice(h0 + 2, end).filter(x => /^\| r\d-P\d-/.test(x))) { const c = l.split("|").map(x => x.trim()); old.set(c[1], { c23: Number(c[i23]), c25: Number(c[i25]) }); } }
// G5 계획 축 말: 넓은 말(답의 후보 그대로) — 오탐 세기용
const WIDE = { "+": /정리|정돈|미리|순서대로/, "-": /즉흥|흐름/ };
const ADVICE = /(세요|봐요|면 돼요|면 좋아요|도움이 돼요|는 거예요|두면|해 두면|하면 |보면 )/;
const rows: string[] = [], ex: string[] = [], wideHits: string[] = [];
const tot: Record<string, number> = {};
const addT = (k2: string, n: number) => { tot[k2] = (tot[k2] ?? 0) + n; };
for (const f of readdirSync(BOOKS).filter(x => /^(r[1-5]-P\d-(A|C4)|c1-.+)\.json$/.test(x)).sort()) {
  const b = JSON.parse(readFileSync(join(BOOKS, f), "utf8"));
  if (b.usage?.requestId === "dry") continue;
  const id = String(b.bookId);
  const base: PersonMaterial = C1_SPEC[id] ? buildProductBook(parseProductSpec(C1_SPEC[id]), "2026-12-02", writerKnowledge().version, dims).m : assemblePerson(STANDARD_PEOPLE.find(p => p.id === b.person.id)!, b.createdAt?.slice(0, 10) ?? "2026-11-30", b.versions.knowledge);
  const m: PersonMaterial = { ...base, cards: b.cards, judgements: b.judgements }, plan = b.plan as ChapterPlan[];
  const now = checkBook(b.raw, m, plan), by = (x: string) => now.byId[x] ?? 0;
  const chapters = parseManuscript(b.raw);
  const c1Old = chapters.reduce((a, c) => a + c.paragraphs.filter(p => !p.cards.length && !p.judgements.length).length, 0);
  const facts = { birthTimeKnown: m.time.precision === "exact", mbti: m.person.snapshot?.data.mbti ?? null, relationship: "unknown", children: "unknown", job: "none" } as const;
  const c6Old = chapters.reduce((a, c) => a + c.paragraphs.reduce((x, p) => x + p.text.split(SENTENCE_SPLIT).filter(s => { const v = String(sentenceViolation(s, facts as never) ?? ""); return v.startsWith("fact_children") || v.startsWith("fact_partner"); }).length, 0), 0);
  const c6Now = now.flags.filter(x => x.id === "C6" && /^(fact_children|fact_partner)/.test(x.detail)).length;
  const prev = id.startsWith("c1-") ? { c23: b.check.byId.C23 ?? 0, c25: b.check.byId.C25 ?? 0 } : old.get(id) ?? { c23: NaN, c25: NaN };
  rows.push(`| ${id} | ${c1Old} → ${by("C1")} | ${c6Old} → ${c6Now} | ${prev.c23} → ${by("C23")} | ${prev.c25} → ${by("C25")} | ${by("C26")} | ${by("C27")} | ${by("C28")} |`);
  addT("c1o", c1Old); addT("c1n", by("C1")); addT("c6o", c6Old); addT("c6n", c6Now); addT("c23o", prev.c23); addT("c23n", by("C23")); addT("c25o", prev.c25); addT("c25n", by("C25")); addT("c26", by("C26")); addT("c27", by("C27")); addT("c28", by("C28"));
  for (const x of now.flags.filter(y => ["C25", "C26", "C27", "C28"].includes(y.id) || (y.id === "C23" && /말버릇|누구 쪽|여는 틀/.test(y.detail)))) ex.push(`- ${id} ${x.id} ${x.chapter ? `${x.chapter}장` : ""}: ${x.detail.slice(0, 200)}`);
  const plan2 = firmOf(m).find(j => j.axis === "plan");
  if (plan2) { const opp = plan2.lenses[0].pole === "+" ? "-" : "+"; for (const s of readableText(b.raw).split("\n").filter(l => !/^#/.test(l.trim())).join(" ").split(SENTENCE_SPLIT).map(x => x.replace(/["“][^"”]*["”]/g, "")).filter(x => !ADVICE.test(x) && WIDE[opp].test(x))) wideHits.push(`- ${id}(확실한 결 계획: ${plan2.poleText[plan2.lenses[0].pole === "+" ? "+" : "-"]}): ${s.slice(0, 140)}`); }
}
const L = ["# G1~G7 · 검사 정리 전후 — r1~r5 · c1 원고 전부 (호출 0)", "",
  "저장된 원문 · 카드 · 판정 · 계획 그대로, 검사만 지금 코드. 「전」은 S5-C 때 정의(C1 문단 단위 · C6 범위 없음 · C23 · C25는 S5-C 다시 검사 값), 「후」는 지금. C26 · C27 · C28은 새 검사라 전이 없다.", "",
  "| 책 | C1 문단 → 절 | C6 자녀 · 연인 전제 전 → 후 | C23 전 → 후 | C25 전 → 후 | C26 3인칭 | C27 점수 말 | C28 판정 이름 소제목 |", "| --- | --- | --- | --- | --- | --- | --- | --- |", ...rows,
  `| **합계** | ${tot.c1o} → ${tot.c1n} | ${tot.c6o} → ${tot.c6n} | ${tot.c23o} → ${tot.c23n} | ${tot.c25o} → ${tot.c25n} | ${tot.c26} | ${tot.c27} | ${tot.c28} |`, "",
  "## 후보 줄(C25 · C26 · C27 · C28 · C23 말버릇 · 누구 쪽 · 여는 틀)", "", ...ex, "",
  `## G5 계획 축 말 — 넓은 말(정리 · 정돈 · 미리 · 순서대로 ↔ 즉흥 · 흐름)로 세면 ${wideHits.length}건(권하는 문장 뺌)`, "", "C25에는 좁힌 말(「정리 일 … 가져가/끝내」「정돈된」「순서대로 처리」 등)만 넣었다. 넓은 말로 잡히는 문장:", "", ...wideHits, ""];
writeFileSync(join(OUT, "recheck-r1-c1.md"), L.join("\n"));
console.log(L.slice(4, 6).join("\n")); console.log(rows.slice(-3).join("\n")); console.log(L[6 + rows.length]); console.log(`wide ${wideHits.length} · ex ${ex.length}`);
