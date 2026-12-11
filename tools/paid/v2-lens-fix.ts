/**
 * INT-5 1 — 신년운 시안 책의 성향 렌즈(lens.ts AnnualLens)를 발행 때 한 번 책 값으로 남긴다(호출 0 · 결정론 · 결과지 읽기만).
 *  결과지(draft.sheet — 코드 표)의 「측정 20면」 · 「남이 본 나」 · 「MBTI」 줄 → 성향마다 갈래(기록 없음 · 나만 · 나 + 친구) · 나 값 · 친구 값 · 답한 친구 수 → .cache/paid/v2/<책>-lens.json
 *  (자미 · 명리 값과 같은 자리). 이미 파일이 있으면 다시 쓰지 않는다 — 결과지와 같은지만 본다(다르면 종료 코드 3).
 *  새 성향 셋(갈등 · 시선 · 기준 — MEASURE-01)은 자리만: 지금 결과지에는 없어 늘 기록 없음.
 * 실행: pnpm exec tsx tools/paid/v2-lens-fix.ts [--check] [P1 P2 P1t0 P1x]
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { annualLensOf, isAnnualLens, LENS_BRANCH_KO, LENS_FACETS, lensMismatch, lensText } from "@/lib/paid/v2/lens";
import type { AnnualBookLike } from "@/lib/paid/v2/annualView";
import { LENS_FILES, MAT31_BOOKS } from "./v2-brief";

export const LENS_FIX_BY = "tools/paid/v2-lens-fix.ts(결과지 측정 줄)";
type Id = keyof typeof MAT31_BOOKS;

export function fixLens(id: Id, check: boolean): { readonly line: string; readonly code: number } {
  const book = JSON.parse(readFileSync(MAT31_BOOKS[id].book, "utf8")) as AnnualBookLike, out = LENS_FILES[id];
  const lens = annualLensOf(book.draft.sheet, LENS_FIX_BY);
  const sum = `${id}: MBTI ${lens.mbti.type ?? "없음"} · 친구 ${lens.friends}명 · ${(["friends", "self", "none"] as const).map(b => `${LENS_BRANCH_KO[b]} ${LENS_FACETS.filter(f => lens.traits[f].branch === b).length}`).join(" · ")}`;
  if (existsSync(out)) {
    const old = JSON.parse(readFileSync(out, "utf8")) as unknown;
    if (!isAnnualLens(old)) return { line: `${sum} — 저장된 파일 꼴이 아님 ${out}`, code: 3 };
    const bad = lensMismatch(old, book.draft.sheet);
    return bad.length ? { line: `${sum} — 저장 값과 결과지가 다름: ${bad.join(" / ")}`, code: 3 } : { line: `${sum} — 이미 있음(결과지와 같음) ${out}`, code: 0 };
  }
  if (check) return { line: `${sum} — 파일 없음(--check)`, code: 1 };
  writeFileSync(out, `${JSON.stringify(lens, null, 1)}\n`);
  return { line: `${sum} — 썼음 ${out}`, code: 0 };
}

if (process.argv[1]?.endsWith("v2-lens-fix.ts")) {
  const check = process.argv.includes("--check"), ids = process.argv.slice(2).filter(a => !a.startsWith("--")) as Id[];
  let code = 0;
  for (const id of ids.length ? ids : (Object.keys(MAT31_BOOKS) as Id[])) { const r = fixLens(id, check); console.log(r.line); code = Math.max(code, r.code); }
  if (process.argv.includes("--table")) for (const id of Object.keys(MAT31_BOOKS) as Id[]) {
    const l = JSON.parse(readFileSync(LENS_FILES[id], "utf8")) as ReturnType<typeof annualLensOf>;
    console.log(`\n${id}: ${LENS_FACETS.map(f => `${lensText(f).name} ${LENS_BRANCH_KO[l.traits[f].branch]}${l.traits[f].me !== null ? ` ${l.traits[f].me}${l.traits[f].friend !== null ? `/${l.traits[f].friend}` : ""}` : ""}`).join(" · ")}`);
  }
  process.exit(code);
}
