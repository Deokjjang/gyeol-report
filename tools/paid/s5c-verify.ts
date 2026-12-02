/**
 * S5-C 3번(호출 0): F1 · F2 · F3가 지난 판독본(S5-B)에서 잡히고 새 판독본(S5-C)에서 사라지는지 — 판독본 글을 그대로 읽어 센다.
 * C24 = 판독본 전체의 간지 + 조사 · C25 = 작가에게 가는 카드 글 줄(뜻 · 좋은 면 · 과사용 · 장면 · 그림)의 확실한 결 반대 · F3 = 작가에게 가는 근거 · 안내 줄의 상대 시간 · 시각.
 *   NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/s5c-verify.ts
 * 쓰기: ~/Desktop/gyeol-review/paid-01/S5-C/verify-F1-F3.md
 */
import { readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { loadKnowledge } from "@/lib/brief/knowledge";
import { buildProductBook, parseProductSpec } from "@/lib/paid/products/books";
import { contraHit, firmContra, ganjiJosaErrors, SENTENCE_SPLIT, timeWordHits } from "@/lib/paid/textChecks";
import { writerKnowledge } from "@/lib/writer/publish";

const H = join(homedir(), "Desktop", "gyeol-review", "paid-01"), k = loadKnowledge(), kv = writerKnowledge().version;
const dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
const FILES: readonly [string, string][] = [["1-종합-P4.md", "comprehensive:P4"], ["2-커리어-P1.md", "career:P1"], ["3-연애-P2.md", "love:P2"], ["4-궁합-love-P1받음.md", "compat-love:P1:P2:A"], ["5-세운-2027-P2.md", "annual:P2:2027"], ["6-대운-P4.md", "major:P4"]];
const CARD_LINE = /^- (뜻|좋은 면|과사용|장면\([^)]*\)|그림): /, INPUT_LINE = /^- (근거|사실 · 안내|질문): /;
type Hit = { id: string; text: string };
function scan(md: string, spec: string): Hit[] {
  const b = buildProductBook(parseProductSpec(spec), "2026-12-02", kv, dims), fc = firmContra(b.m), out: Hit[] = [];
  const body = md.split("\n");
  for (const line of body) for (const e of ganjiJosaErrors(line)) out.push({ id: "C24", text: e });
  for (const line of body.filter(l => CARD_LINE.test(l))) for (const s of line.replace(CARD_LINE, "").split(SENTENCE_SPLIT)) { const h = contraHit(s, fc); if (h) out.push({ id: "C25", text: `${h.fc.topic}(${h.fc.firm}) 반대 「${h.word}」 — ${s}` }); }
  for (const line of body.filter(l => INPUT_LINE.test(l))) for (const t of timeWordHits(line)) out.push({ id: "F3", text: `${t} — ${line.slice(0, 90)}` });
  return out;
}
const L = ["# F1 · F2 · F3 전후 — 판독본 S5-B(고치기 전) → S5-C(고친 뒤) (호출 0)", "", "| 판독본 | S5-B C24 | S5-B C25 | S5-B F3 | S5-C C24 | S5-C C25 | S5-C F3 |", "| --- | --- | --- | --- | --- | --- | --- |"];
const ex: string[] = [];
for (const [f, spec] of FILES) {
  const before = scan(readFileSync(join(H, "S5-B", "preview", f), "utf8"), spec), after = scan(readFileSync(join(H, "S5-C", "preview", f), "utf8"), spec);
  const n = (h: Hit[], id: string) => h.filter(x => x.id === id).length;
  L.push(`| ${f} | ${n(before, "C24")} | ${n(before, "C25")} | ${n(before, "F3")} | ${n(after, "C24")} | ${n(after, "C25")} | ${n(after, "F3")} |`);
  for (const h of before) ex.push(`- S5-B ${f} ${h.id}: ${h.text}`);
  for (const h of after) ex.push(`- S5-C ${f} ${h.id}: ${h.text}`);
}
L.push("", "## 잡힌 줄", "", ...(ex.length ? ex : ["- 없음"]), "");
writeFileSync(join(H, "S5-C", "verify-F1-F3.md"), L.join("\n"));
console.log(L.slice(0, 10).join("\n"));
console.log(`잡힌 줄 ${ex.length}`);
