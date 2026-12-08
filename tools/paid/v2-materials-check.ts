/**
 * MAT-2a 3 → MAT-2a.1 — 유료 v2 재료 검사기 실행(호출 0). 시험(tests/unit/paid/v2/materials.test.ts)과 같은 함수(src/lib/paid/v2/materialsCheck.ts checkFolder).
 *   NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/v2-materials-check.ts [--only <id 앞부분,…>] [--json <파일>] [--quiet]
 *   --only: 그 id로 시작하는 단위만(묶음 검사 — 되풀이 상한도 그 단위끼리). 예: --only p1.比肩.,p1.劫財.   타로 카드는 t1.<번호>.
 *   --file: 그 파일 이름(쉼표로 여럿)에서 난 문제만 낸다. 예: --file t1-tarot-1.json   (타로 카드 id는 t1.<번호>라 --only 앞부분이 t1.1 → t1.10~19까지 잡는다)
 *   --json: 규칙별 걸린 수 · 문제 목록을 파일로(MAT-2a.1 고치기 전 기준값 · 고친 뒤 값).
 * 문제가 있으면 한 줄씩 내고 끝 코드 1. 규칙별 걸린 수(단위 수 · 문제 수)를 낸다.
 */
import { writeFileSync } from "node:fs";
import { checkFolder, knowledgeIndex } from "@/lib/paid/v2/materialsCheck";

const args = process.argv.slice(2);
const opt = (k: string) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const prefixes = opt("--only")?.split(",").filter(Boolean);
const files = opt("--file")?.split(",").filter(Boolean);
const problems = checkFolder("src/data/paid/v2", { index: knowledgeIndex(), only: prefixes ? (id => prefixes.some(p => id.startsWith(p))) : undefined })
  .filter(p => !files || files.some(f => p.file.endsWith(`/${f}`) || p.file === f));
const byRule = new Map<string, { problems: number; units: Set<string> }>();
for (const p of problems) { const r = byRule.get(p.check) ?? { problems: 0, units: new Set<string>() }; r.problems++; r.units.add(`${p.file}#${p.id}`); byRule.set(p.check, r); }
const table = [...byRule].sort((a, b) => b[1].problems - a[1].problems).map(([rule, r]) => ({ rule, problems: r.problems, units: r.units.size }));
if (!args.includes("--quiet")) for (const p of problems) console.log(`  [${p.check}] ${p.file.replace(/^src\/data\/paid\/v2\//, "")} ${p.id} — ${p.why}`);
for (const r of table) console.log(`${r.rule}: 단위 ${r.units} · 문제 ${r.problems}`);
const out = opt("--json");
if (out) writeFileSync(out, JSON.stringify({ only: prefixes ?? null, files: files ?? null, total: problems.length, byRule: table, problems }, null, 1));
console.log(problems.length ? `문제 ${problems.length}` : "문제 0");
process.exit(problems.length ? 1 : 0);
