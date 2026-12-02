/**
 * 전후 맞대기 스냅(호출 0): 명세마다 작가 입력 해시 · 장 목록 · 카드 · 판정 수 · 결과지 · 사실 표 · 지침 · 재료를 JSON 하나로 쓴다.
 * 코드를 고치기 전에 한 번, 고친 뒤 한 번 떠서 맞댄다(p2-preview.ts의 넷째 인자로 「전」 스냅을 넘기면 판독본에 P2-A → P2-B 줄이 붙는다).
 *   NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/book-snap.ts <출력 json> <기준일> <명세…>
 */
import { writeFileSync } from "node:fs";
import { loadKnowledge } from "@/lib/brief/knowledge";
import { findPerson } from "@/lib/paid/people";
import { buildProductBook, parseProductSpec } from "@/lib/paid/products/books";
import { writerKnowledge } from "@/lib/writer/publish";

const [out, asOf, ...specs] = process.argv.slice(2);
if (!out || !asOf || !specs.length) throw new Error("usage: book-snap.ts <out.json> <asOf> <spec…>");
const k = loadKnowledge(), kv = writerKnowledge().version;
const dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
const res: Record<string, unknown> = {};
for (const s of specs) {
  let sp; try { sp = parseProductSpec(s); } catch (e) { res[s] = { error: String(e) }; continue; }
  if (!findPerson(sp.person) || (sp.partner && !findPerson(sp.partner))) { res[s] = { error: "no person" }; continue; }
  const b = buildProductBook(sp, asOf, kv, dims);
  res[s] = { hash: b.input.hash, chapters: b.plan.map(c => `${c.n}. ${c.id} ${c.title}`), cards: b.m.cards.length, judgements: b.m.judgements.length, sheet: b.sheet, facts: b.facts, system: b.input.system, user: b.input.user };
}
writeFileSync(out, JSON.stringify(res));
console.log(`${Object.keys(res).length} specs → ${out}`);
