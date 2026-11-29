/**
 * paid v1 S3 검수 목록(S2 답 보충): P1~P4가 실제로 쓰는 검수 전 글감(측정 40줄 · 남 카드 문장 · 지식 보충)만 뽑는다. 전체 목록은 파일로만(knowledge-import.md · measure-lines-40.md).
 *   NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/review-list.ts <출력 md>
 */
import { writeFileSync } from "node:fs";
import { assemblePerson } from "@/lib/paid/assemble";
import { LENS_NAME, AREA_NAME } from "@/lib/paid/cards/types";
import { STANDARD_PEOPLE } from "@/lib/paid/people";
import { writerKnowledge } from "@/lib/writer/publish";

const out = process.argv[2];
if (!out) throw new Error("usage: review-list.ts <out.md>");
const v = writerKnowledge().version;
const seen = new Map<string, { who: Set<string>; lines: string[]; head: string }>();
for (const p of STANDARD_PEOPLE) {
  const m = assemblePerson(p, "2026-11-30", v);
  for (const c of m.cards.filter(x => x.draft)) {
    const kind = c.lens === "measureSelf" || c.lens === "measureOthers" ? (c.key.startsWith("facet:") ? `측정 글감 · ${c.lens === "measureOthers" ? "남 카드" : `${String(c.basis.facet)} ${Number(c.basis.pct) >= 50 ? "높음" : "낮음"}`}` : "측정 지도") : c.key.startsWith("paid:") ? "지식 보충 · 십성 그룹 없음" : c.key.startsWith("dayun:") ? "지식 보충 · 대운 층(그림자 · 장면)" : c.lens === "mbti" ? "지식 보충 · MBTI 강점" : "지식 보충 · 합충 짝";
    const keyOf = c.lens === "measureOthers" ? `${c.key}:${c.meaning}` : c.key.startsWith("dayun:") ? `dayun:${String(c.basis.tenGod)}` : c.key + (c.basis.variantKey ? `:${String(c.basis.variantKey)}` : "") + (c.lens === "measureSelf" ? `:${Number(c.basis.pct) >= 50 ? "h" : "l"}` : "");
    const lines = [c.meaning && `뜻: ${c.meaning}`, ...c.good.map(g => `좋은 면: ${g}`), ...c.overuse.map(o => `과사용: ${o}`), ...Object.entries(c.scenes).flatMap(([a, list]) => (list ?? []).map(s => `장면(${AREA_NAME[a as keyof typeof AREA_NAME]}): ${s.text}`))].filter(Boolean) as string[];
    if (!lines.length) continue;
    const e = seen.get(keyOf) ?? { who: new Set(), lines, head: `${kind} — ${LENS_NAME[c.lens]} · ${c.name}` };
    e.who.add(p.id); seen.set(keyOf, e);
  }
}
const L = ["# S3 검수 목록 — P1~P4가 실제로 쓰는 검수 전 글감만", "", `항목 ${seen.size}개. 검수 뒤 「통과」 받은 것만 P4 생성에 싣는다(run.ts --use-draft). 전체 목록: knowledge-import.md · measure-lines-40.md.`, ""];
for (const [k, e] of [...seen.entries()].sort((a, b) => a[1].head.localeCompare(b[1].head))) L.push(`## ${e.head}`, "", `- 쓰는 사람: ${[...e.who].join(", ")} · 키 \`${k.slice(0, 60)}\``, ...e.lines.map(x => `- ${x}`), "");
writeFileSync(out, L.join("\n") + "\n");
console.log(`items ${seen.size}`);
