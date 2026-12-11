/**
 * ZW-1 보호: 자미 DB(src/data/knowledge-v5/ziwei/)를 더해도 4종 · 세운 · 대운 책 메타의 지식 버전이 759d87b3와 같다.
 * (지식 버전 해시는 ziwei/를 legacy처럼 세지 않는다 — 4종 · 세운 · 대운은 자미 DB를 읽지 않는다.)
 * 명리 · MBTI · Fusion DB를 바꾸는 명령에서는 이 값을 그 명령의 값으로 새로 적는다.
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { writerKnowledge } from "@/lib/writer/publish";

/** writerKnowledge와 같은 셈(legacy · ziwei 빼고 이름 차례로 json 이름 + 바이트) — 한 파일 글만 바꿔 넣어 볼 수 있게. */
function versionOf(root: string, swap: Readonly<Record<string, string>> = {}): string {
  const h = createHash("sha256");
  const walk = (dir: string) => { for (const f of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) { const p = join(dir, f.name); if (f.isDirectory()) { if (f.name !== "legacy" && f.name !== "ziwei") walk(p); } else if (f.name.endsWith(".json")) h.update(f.name).update(p in swap ? Buffer.from(swap[p], "utf8") : readFileSync(p)); } };
  walk(root);
  return `knowledge-v5:${h.digest("hex").slice(0, 12)}`;
}
const ROOT = "src/data/knowledge-v5", AM = join(ROOT, "deep/annual-mbti.json");

// INT-5.3(덕짱 승인 예외 — INTERP-01 §29): annual-mbti ESTP WEALTH 둘째 줄 「쫓기」 → 「좇기」 한 글자. 759d87b3 값(4db8ffa7dd72)은 그 한 줄을 되돌리면 그대로 나온다.
it("4종 · 세운 · 대운 지식 버전 = INT-5.3 값(knowledge-v5:2a5cf7d0820b — ESTP 철자 한 줄)", () => {
  expect(writerKnowledge().version).toBe("knowledge-v5:2a5cf7d0820b");
  expect(versionOf(ROOT)).toBe(writerKnowledge().version);
});
it("그 한 줄만 되돌리면 759d87b3 값(knowledge-v5:4db8ffa7dd72) — knowledge-v5에 다른 바뀜 없음", () => {
  const now = readFileSync(AM, "utf8");
  expect(now.split("눈앞 기회만 좇기 쉬움").length - 1).toBe(1);
  expect(versionOf(ROOT, { [AM]: now.replace("눈앞 기회만 좇기 쉬움", "눈앞 기회만 쫓기 쉬움") })).toBe("knowledge-v5:4db8ffa7dd72");
});
