/**
 * 판정 스냅(호출 0, P2-D 답 R1): 명세마다 판정 전부(종류 · 축 · 극 렌즈 · quiet · 출처 묶음 · 나온 장)를 JSON 하나로 쓴다 — 고치기 전에 한 번, 고친 뒤 한 번 떠서 맞댄다.
 *   NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/judge-snap.ts <출력 json> <기준일> <명세…>
 */
import { writeFileSync } from "node:fs";
import { loadKnowledge } from "@/lib/brief/knowledge";
import { buildProductBook, parseProductSpec } from "@/lib/paid/products/books";
import { writerKnowledge } from "@/lib/writer/publish";

const [out, asOf, ...specs] = process.argv.slice(2);
if (!out || !asOf || !specs.length) throw new Error("usage: judge-snap.ts <out.json> <asOf> <spec…>");
const k = loadKnowledge(), kv = writerKnowledge().version, dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
const res: Record<string, unknown> = {};
for (const s of specs) {
  const b = buildProductBook(parseProductSpec(s), asOf, kv, dims);
  res[s] = b.m.judgements.map(j => ({ id: j.id, kind: j.kind, axis: j.axis, topic: j.axisName, lenses: j.lenses.map(l => `${l.lens}${l.pole}${l.value}`), quiet: j.quiet, groups: j.groups, tagOnly: Boolean(j.tagOnly), chapters: b.plan.filter(c => c.judgements.includes(j.id)).map(c => c.n) }));
}
writeFileSync(out, JSON.stringify(res, null, 1));
console.log(`${Object.keys(res).length} specs → ${out}`);
