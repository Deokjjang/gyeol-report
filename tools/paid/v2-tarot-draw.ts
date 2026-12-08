/**
 * MAT-2a 5 — 신년운 시안(유나 2027)의 운명 카드를 서버 난수로 한 번 뽑아 개발 자료(.cache, 커밋 안 함)에 저장한다. 다시 뽑기는 없다: 파일이 있으면 그대로 두고 멈춘다.
 * 화면(/dev/book-v2?product=annual)은 이 파일만 읽는다. 운영 배정(대기 화면 · DB)은 R-3.
 * 실행: NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/v2-tarot-draw.ts [저장 경로]
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { drawTarot } from "@/lib/paid/v2/tarotDraw";
import { TAROT } from "@/lib/paid/v2/tarot";

const file = process.argv[2] ?? ".cache/paid/v2/r13-annual-P1-2027-tarot.json";
if (existsSync(file)) {
  const d = JSON.parse(readFileSync(file, "utf8"));
  console.log(`이미 뽑았음(다시 뽑지 않음): ${file} → ${TAROT[d.n]?.ko} ${d.reversed ? "역방향" : "정방향"} · ${d.drawnAt}`);
  process.exit(0);
}
const d = drawTarot();
mkdirSync(dirname(file), { recursive: true });
writeFileSync(file, JSON.stringify(d, null, 1) + "\n");
console.log(`뽑음: ${file} → ${d.n} ${TAROT[d.n].roman} ${TAROT[d.n].ko} ${d.reversed ? "역방향" : "정방향"} · ${d.drawnAt} · ${d.by}`);
