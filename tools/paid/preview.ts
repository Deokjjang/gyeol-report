/**
 * paid v1 P3 미리보기(API 0): 인물마다 「결과지 + 카드 + 판정」을 ~/Desktop/gyeol-review/paid-01/preview/<인물>.md · .json으로.
 *   NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/preview.ts [P1 P2 …]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { assemblePerson, type PersonMaterial } from "@/lib/paid/assemble";
import { AREA_NAME, LENS_NAME, type PaidCard } from "@/lib/paid/cards/types";
import { FACET_IDS, FACET_TEXT, HIDDEN_FACETS } from "@/lib/paid/measure/snapshot";
import { STANDARD_PEOPLE } from "@/lib/paid/people";
import { STAR_NAMES, PALACE_NAMES } from "@/lib/ziwei/ids";
import { writerKnowledge } from "@/lib/writer/publish";
import { resultSheet } from "@/lib/paid/sheet";
import { planComprehensive, type ChapterPlan } from "@/lib/paid/edit";
import { buildWriterInput } from "@/lib/paid/prompt";
import { loadKnowledge } from "@/lib/brief/knowledge";

const OUT = join(homedir(), "Desktop", "gyeol-review", "paid-01", "preview");
const ids = process.argv.slice(2);
const AS_OF = "2026-11-30";

export function planMd(plan: readonly ChapterPlan[]): string[] {
  const L = ["## 장 계획 (상품 편집 — 종합)", "", "| 장 | 질문 | 카드(부분) | 판정 |", "| --- | --- | --- | --- |"];
  for (const ch of plan) L.push(`| ${ch.n}. ${ch.title} | ${ch.questions.join(" / ")} | ${ch.parts.map(p => p.ref).join(", ") || "—"} | ${ch.judgements.join(", ") || "—"} |`);
  return L;
}
export function previewMd(m: PersonMaterial, plan?: readonly ChapterPlan[]): string {
  const p = m.person, L: string[] = [];
  L.push(`# ${p.id} ${p.callName} — 결과지 · 카드 · 판정 미리보기 (API 0)`, "", `${p.note}`, "", "> 보충 글감은 덕짱 S3 검수 통과분(src/data/paid/reviewed.json)만 생성에 싣는다. 「검수 전」 표시 카드는 이름 · 근거 줄만 간다.", "");
  L.push(...resultSheet(m).markdown, "");
  L.push("## 카드", "");
  for (const lens of ["measureSelf", "measureOthers", "myeongri", "ziwei", "mbti"] as const) {
    const cs = m.cards.filter(c => c.lens === lens);
    L.push(`### ${LENS_NAME[lens]} (${cs.length}장)`, "");
    if (!cs.length) { L.push(lens === "ziwei" && !m.ziwei ? "- 없음(태어난 시간 모름 — 자미 렌즈 뺌)" : "- 없음", ""); continue; }
    for (const c of cs) L.push(...cardMd(c), "");
  }
  L.push("## 교차 판정 (코드)", "", "| id | 종류 | 축 | 극 렌즈(카드) | 중간이라 뺀 렌즈 | 묶음 | 규칙 근거 | 나와 남 |", "| --- | --- | --- | --- | --- | --- | --- | --- |");
  const KIND: Record<string, string> = { agree: "일치", split: "갈림", gap: "나와 남 차이", solo: "단독" };
  for (const j of m.judgements) {
    const lenses = j.lenses.map(l => `${LENS_NAME[l.lens]} ${l.pole === "mid" ? `가운데(${l.value}; ${l.cards.join(",")})` : `${l.pole === "+" ? j.poleText["+"] : j.poleText["-"]}(${l.value}; ${l.cards.join(",")})`}`).join(" · ");
    L.push(`| ${j.id} | ${KIND[j.kind]}${j.selfReportOnly ? " (자기보고만)" : ""} | ${j.axisName} | ${lenses} | ${j.quiet.map(q => LENS_NAME[q]).join(", ") || "—"} | ${j.groups} | ${j.rules.map(r => `${r.source} ${r.kind}`).join(", ") || "—"} | ${j.gap ? `${j.gap.self}→${j.gap.others}` : "—"} |`);
  }
  if (plan) L.push("", ...planMd(plan));
  return L.join("\n") + "\n";
}
function cardMd(c: PaidCard): string[] {
  const out = [`- **${c.id}** ${c.name}${c.draft ? " · 검수 전" : ""} — ${c.where} · 세기 ${c.strength} · 두드러짐 ${c.salience.toFixed(2)}${c.suppress?.length ? ` · 이 카드로 말하지 않을 축: ${c.suppress.join(", ")}` : ""}`];
  if (c.meaning) out.push(`  - 뜻: ${c.meaning}`);
  if (c.image) out.push(`  - 그림: ${c.image.metaphor} / ${c.image.visual}`);
  if (c.good.length) out.push(`  - 좋은 면: ${c.good.join(" / ")}`);
  if (c.overuse.length) out.push(`  - 과사용: ${c.overuse.join(" / ")}`);
  for (const [a, list] of Object.entries(c.scenes)) out.push(`  - 장면(${AREA_NAME[a as keyof typeof AREA_NAME]}): ${(list ?? []).map(s => s.broad ?? s.text).join(" / ")}`);
  return out;
}

const version = writerKnowledge().version;
mkdirSync(OUT, { recursive: true });
for (const p of STANDARD_PEOPLE.filter(x => !ids.length || ids.includes(x.id))) {
  const m = assemblePerson(p, AS_OF, version);
  const plan = planComprehensive(m, new Map(loadKnowledge().ontology.dimensions.map(d => [d.id, d.domains as readonly string[]])));
  writeFileSync(join(OUT, `${p.id}.md`), previewMd(m, plan));
  const wi = buildWriterInput(m, plan, { useDraft: false });
  writeFileSync(join(OUT, `${p.id}.writer-input.json`), JSON.stringify({ note: "P4에 보낼 작가 입력(검수 전 글감 뺀 판, useDraft false). 지침은 src/lib/paid/prompt.ts PAID_WRITER_SYSTEM.", hash: wi.hash, chars: { system: wi.system.length, user: wi.user.length }, payload: wi.payload }, null, 1));
  writeFileSync(join(OUT, `${p.id}.json`), JSON.stringify({ person: p.id, time: { pillars: m.time.pillars, chartLines: m.time.chartLines, notes: m.time.notes }, cards: m.cards, judgements: m.judgements, versions: m.versions }, null, 1));
  const kinds = m.judgements.reduce((a, j) => ({ ...a, [j.kind]: (a[j.kind] ?? 0) + 1 }), {} as Record<string, number>);
  console.log(`${p.id}: 카드 ${m.cards.length}(${["measureSelf", "measureOthers", "myeongri", "ziwei", "mbti"].map(l => m.cards.filter(c => c.lens === l).length).join("/")}) · 판정 ${JSON.stringify(kinds)}`);
}
void FACET_IDS; void FACET_TEXT; void HIDDEN_FACETS; void STAR_NAMES; void PALACE_NAMES;
