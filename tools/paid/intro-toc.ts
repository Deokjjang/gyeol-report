/**
 * P-4a: 상품 소개 대표 목차 JSON을 다시 만든다(호출 0). src/lib/paid/products/introToc.ts paidIntroToc → src/data/paid/intro-toc.json.
 *   NODE_PATH=tools/llm/shim pnpm exec tsx --import ./tools/paid/server-only-stub.mjs tools/paid/intro-toc.ts
 * 세운 연도는 ops/config annualProductYear()(기본 2027). 장 제목이 바뀌면 tests/unit/paid/p4a.test.ts가 실패해 이 도구를 다시 돌리라고 알린다.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { annualProductYear } from "@/lib/ops/config";
import { paidIntroToc } from "@/lib/paid/products/introToc";
import { ROOT } from "../llm/env";

const out = join(ROOT, "src/data/paid/intro-toc.json"), toc = paidIntroToc(annualProductYear());
writeFileSync(out, `${JSON.stringify(toc, null, 1)}\n`);
console.log(`썼음: ${out} · ${Object.keys(toc.products).length}종 · 세운 ${toc.year}`);
for (const [p, v] of Object.entries(toc.products)) console.log(`  ${p} (${v.from}) 근거 ${v.lenses.join(" · ")}\n    ${v.toc.join("\n    ")}`);
