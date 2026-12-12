/**
 * R-2.1 상황 측정(INTERP-01 §33 B2 · 호출 0): 표본 사람 × 18 상황(일 6 × 연애 3)의 브리프에서 고른 재료 가운데 상황 밖 낱말(situationWords)을 담은 단위 수.
 *  거르개 전후를 같은 도구로 잰다(전 = 거르개를 넣기 전 코드에서 --json으로 남긴 값).
 * 실행: NODE_PATH=tools/llm/shim pnpm exec tsx --import ./tools/paid/server-only-stub.mjs tools/paid/r21-situation.ts <출력 json> [--people P1,P2,R2A]
 */
import { writeFileSync } from "node:fs";
import { briefPool, briefProblems, type BriefJob, type BriefLove } from "../../src/lib/paid/v2/annualBrief";
import { situationUnitMiss } from "../../src/lib/paid/v2/situationWords";
import { MAT31_BOOKS, briefOfFixture, readAnnualInput } from "./v2-brief";

const JOBS: readonly BriefJob[] = ["employee", "job_seeker", "student", "business", "freelancer", "other"];
const LOVES: readonly BriefLove[] = ["single", "dating", "married"];
const RAW_JOB: Readonly<Record<BriefJob, string>> = { employee: "employee", job_seeker: "job_seeker", student: "student", business: "self_employed", freelancer: "freelancer", other: "homemaker" };
const RAW_LOVE: Readonly<Record<BriefLove, string>> = { single: "single", dating: "dating", married: "married" };

export type SituationRow = { readonly person: string; readonly job: BriefJob; readonly love: BriefLove; readonly units: number; readonly off: readonly { readonly path: string; readonly id: string; readonly group: string; readonly word: string; readonly text: string }[]; readonly problems: number; readonly empty: number };

export function measureSituations(people: readonly (keyof typeof MAT31_BOOKS)[]): SituationRow[] {
  const src = new Map(briefPool().all.map(u => [u.id, u]));
  const rows: SituationRow[] = [];
  for (const p of people) {
    const base = readAnnualInput(MAT31_BOOKS[p].input);
    for (const job of JOBS) for (const love of LOVES) {
      const br = briefOfFixture(p, { ...base, jobStatus: RAW_JOB[job], relationshipStatus: RAW_LOVE[love], situation: { job, love } });
      const us = br.slots.flatMap(s => s.units.map(u => ({ s: s.path, u })));
      const off = us.flatMap(({ s, u }) => { const x = src.get(u.id); const m = x ? situationUnitMiss(x, { job, love }) : null; return m ? [{ path: s, id: u.id, group: m.group, word: m.word, text: u.text }] : []; });
      const probs = briefProblems(br);
      rows.push({ person: p, job, love, units: us.filter(x => x.u.kind !== "뜻").length, off, problems: probs.length, empty: probs.filter(x => x.kind === "빈 칸").length });
    }
  }
  return rows;
}

if (process.argv[1]?.endsWith("r21-situation.ts")) {
  const out = process.argv[2], pi = process.argv.indexOf("--people");
  const people = (pi > 0 ? process.argv[pi + 1].split(",") : ["P1", "P2", "R2A"]) as (keyof typeof MAT31_BOOKS)[];
  const rows = measureSituations(people);
  if (out) writeFileSync(out, `${JSON.stringify(rows, null, 1)}\n`);
  const sum = (f: (r: SituationRow) => number) => rows.reduce((n, r) => n + f(r), 0);
  console.log(`책 ${rows.length} · 고른 단위(뜻 밖) ${sum(r => r.units)} · 상황 밖 ${sum(r => r.off.length)} · 걸린 책 ${rows.filter(r => r.off.length).length} · 브리프 문제 ${sum(r => r.problems)} · 빈 칸 ${sum(r => r.empty)}`);
}
