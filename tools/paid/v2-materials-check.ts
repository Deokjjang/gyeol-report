/**
 * MAT-2a 3 — 유료 v2 재료 검사기 실행(호출 0). 시험(tests/unit/paid/v2/materials.test.ts)과 같은 함수(src/lib/paid/v2/materialsCheck.ts).
 *   NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/v2-materials-check.ts [파일 …]   (파일을 안 주면 src/data/paid/v2/*.json 전부)
 * 문제가 있으면 한 줄씩 내고 끝 코드 1. 행별 단위 수도 낸다.
 */
import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { checkMaterialFile, checkTarotFile, knowledgeIndex, type MaterialProblem } from "@/lib/paid/v2/materialsCheck";

const DIR = "src/data/paid/v2";
const files = process.argv.slice(2).length ? process.argv.slice(2) : readdirSync(DIR).filter(f => f.endsWith(".json")).sort().map(f => join(DIR, f));
const idx = knowledgeIndex();
const problems: MaterialProblem[] = [];
for (const file of files) {
  const raw = JSON.parse(readFileSync(file, "utf8"));
  const ps = basename(file) === "tarot.json" ? checkTarotFile(file, raw) : checkMaterialFile(file, raw, { index: idx });
  problems.push(...ps);
  const n = basename(file) === "tarot.json" ? `${raw.cards?.length ?? 0}장 × (7칸 × 2 + 이름 뜻) = ${(raw.cards?.length ?? 0) * 15}` : `${raw.row} ${raw.units?.length ?? 0}단위`;
  console.log(`${file}: ${n} · 문제 ${ps.length}`);
}
for (const p of problems) console.log(`  [${p.check}] ${p.id} — ${p.why}`);
console.log(problems.length ? `문제 ${problems.length}` : "문제 0");
process.exit(problems.length ? 1 : 0);
