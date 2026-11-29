/**
 * paid v1 지식 보충 넣기(P2, S1 결정 8 · S2 결정 5 · S2 답 보충). 초안 폴더(credit-1130/knowledge-gaps)를 읽어
 * checkPassed인 항목 → 우리 형식(zod) · id(v5 DB에 있는 것) · 문장 검사(예언 · 입력 외 사실 · 내부 용어 — v5 sentenceViolation)를 모두 통과한 것만
 * src/data/paid/knowledge/*.json에 쓴다. 넣은 것 · 뺀 것과 까닭은 보고 파일로.
 *   NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/import-knowledge.ts <knowledge-gaps 폴더> <보고 md>
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import type { z } from "zod";
import { loadKnowledge } from "@/lib/brief/knowledge";
import { sentenceViolation, type SafetyFacts } from "@/lib/writer/safety/sentences";
import { splitSentences } from "@/lib/writer/safety/patterns";
import { GroupNoneSchema, MbtiStrengthsSchema, PeriodSupplementSchema, RelationPairSupplementSchema } from "@/lib/paid/knowledge/schema";

const [dir, reportPath] = process.argv.slice(2);
if (!dir || !reportPath) throw new Error("usage: import-knowledge.ts <knowledge-gaps dir> <report.md>");
const OUT = join(process.cwd(), "src/data/paid/knowledge");
const k = loadKnowledge();
const read = (f: string) => JSON.parse(readFileSync(join(dir, f), "utf8")) as { version: string; generatedAt: string; model: string; status: string; items: Record<string, unknown>[] };

type Req = { relationship: string; children: string; job: string };
const factsFor = (req: Req | null, mbti: string | null): SafetyFacts => ({
  birthTimeKnown: true, mbti,
  relationship: req?.relationship === "married" ? "married" : req?.relationship === "single" || req?.relationship === "unmarried" ? "single" : req?.relationship === "dating" ? "dating" : "unknown",
  children: req?.children === "has" ? "has" : req?.children === "none" ? "none" : "unknown",
  job: req?.job === "employed" ? "employed" : req?.job === "business" ? "business" : req?.job === "student" ? "student" : "none",
});
/** 글 하나(문장 여럿)에 걸린 규칙 — 없으면 []. */
const textHits = (text: string, req: Req | null, mbti: string | null, where: string) =>
  splitSentences(text).flatMap(s => { const r = sentenceViolation(s, factsFor(req, mbti)); return r ? [`${where}: ${r} 「${s}」`] : []; });
const scenesHits = (scenes: Record<string, { text: string; requires: Req }[]>, mbti: string | null, where: string) =>
  Object.entries(scenes).flatMap(([d, list]) => list.flatMap((x, i) => textHits(x.text, x.requires, mbti, `${where}.${d}[${i}]`)));

type Report = { file: string; total: number; draftPassed: number; kept: string[]; dropped: { id: string; why: string[] }[] };
const reports: Report[] = [];
function run<T extends z.ZodTypeAny>(file: string, outName: string, schema: T, idOf: (x: Record<string, unknown>) => string, map: (x: Record<string, unknown>) => unknown, idCheck: (x: z.infer<T>) => string[], textCheck: (x: z.infer<T>) => string[]) {
  const d = read(file), rep: Report = { file, total: d.items.length, draftPassed: 0, kept: [], dropped: [] };
  const kept: unknown[] = [];
  for (const raw of d.items) {
    const id = idOf(raw);
    if (raw.checkPassed !== true) { rep.dropped.push({ id, why: ["초안 checkPassed false"] }); continue; }
    rep.draftPassed++;
    const parsed = schema.safeParse(map(raw));
    if (!parsed.success) { rep.dropped.push({ id, why: parsed.error.issues.slice(0, 3).map(i => `형식 ${i.path.join(".")}: ${i.message}`) }); continue; }
    const why = [...idCheck(parsed.data), ...textCheck(parsed.data)];
    if (why.length) { rep.dropped.push({ id, why }); continue; }
    kept.push(parsed.data); rep.kept.push(id);
  }
  const src = { draft: `credit-1130/knowledge-gaps/${file} (${d.version}, ${d.status})`, generatedAt: d.generatedAt, model: d.model, importedAt: new Date().toISOString(), note: "checkPassed + paid 형식 · id · 문장 검사 통과분만. 덕짱 검수 전(생성에 쓰지 않음)." };
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, outName), JSON.stringify({ version: "paid-knowledge-v1", source: src, items: kept }, null, 1) + "\n");
  reports.push(rep);
}

run("relation-pairs.json", "relation-pairs.json", RelationPairSupplementSchema, x => `${x.featureId}:${x.key}`,
  x => ({ featureId: x.featureId, key: x.key, name: x.name, strengths: x.strengths, scenes: x.scenes }),
  x => { const f = k.features.get(x.featureId); return !f ? [`v5에 ${x.featureId} 없음`] : !(f.variants ?? []).some(v => v.key === x.key) ? [`v5 ${x.featureId}에 짝 ${x.key} 없음`] : []; },
  x => [...x.strengths.flatMap((s, i) => textHits(s, null, null, `strengths[${i}]`)), ...scenesHits(x.scenes as never, null, "scenes")]);
run("timeline-shadow-scenes.json", "period.json", PeriodSupplementSchema, x => String(x.tenGod),
  x => { const l = (y: { shadow: string; scenes: unknown }) => ({ periodShadow: y.shadow, periodScenes: y.scenes }); return { tenGod: x.tenGod, major: l(x.major as never), annual: l(x.annual as never) }; },
  x => (k.tenGodPeriod.has(x.tenGod) ? [] : [`v5 ten-god-period에 ${x.tenGod} 없음`]),
  x => (["major", "annual"] as const).flatMap(L => [...textHits(x[L].periodShadow, null, null, `${L}.periodShadow`), ...scenesHits(x[L].periodScenes as never, null, `${L}.periodScenes`)]));
run("ten-god-group-none.json", "ten-god-group-none.json", GroupNoneSchema, x => String(x.id),
  x => ({ id: `paid:${String(x.id)}`, group: x.group, name: x.name, oneLiner: x.oneLiner, meaning: x.meaning, none: (x.forYou as { none: string }).none, strengths: x.strengths, shadow: x.shadow, life: x.life }),
  x => (k.features.has(`tenGodBalance:${x.group}:WEAK`) ? [] : [`v5에 tenGodBalance:${x.group}:WEAK 없음`]),
  x => [x.oneLiner, x.meaning, x.none, ...x.strengths, x.shadow, x.life].flatMap((s, i) => textHits(s, null, null, `text[${i}]`)));
run("mbti-strengths.json", "mbti-strengths.json", MbtiStrengthsSchema, x => String(x.type),
  x => ({ type: x.type, strengths: x.strengths }),
  x => (k.mbti.has(x.type as never) ? [] : [`v5 MBTI에 ${x.type} 없음`]),
  x => x.strengths.flatMap((s, i) => textHits(s, null, x.type, `strengths[${i}]`)));

const L = ["# 지식 보충 넣기 보고 (P2)", "", `초안: ${dir}. 기준: 각 항목 checkPassed + paid 형식(zod) · v5 id · 문장 검사(sentenceViolation: 예언 · 입력 외 사실 · 내부 용어 등). 미통과는 넣지 않았다.`, "",
  "| 파일 | 초안 항목 | 초안 통과 | 넣음 | 뺌 |", "| --- | --- | --- | --- | --- |",
  ...reports.map(r => `| ${r.file} | ${r.total} | ${r.draftPassed} | ${r.kept.length} | ${r.dropped.length} |`), "", "## 뺀 것과 까닭", ""];
for (const r of reports) for (const d of r.dropped) L.push(`- ${r.file} ${d.id}: ${d.why.join(" / ")}`);
L.push("", "## 넣은 것(전체)", "", ...reports.map(r => `- ${r.file}: ${r.kept.join(", ")}`));
writeFileSync(reportPath, L.join("\n") + "\n");
console.log(reports.map(r => `${r.file} ${r.kept.length}/${r.total}`).join(" · "));
