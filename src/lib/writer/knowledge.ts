/**
 * 지식 DB와 그 내용 해시(Book 메타데이터의 지식 버전). writer/publish.ts에서 그대로 옮겼다(P-4d) — 대기 화면 「결과지 먼저 보기」(열람 진입점)가
 * 발행 · 작가 호출 모듈을 끌어오지 않게(readPathProtection). publish.ts는 같은 이름을 다시 내보낸다.
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_KNOWLEDGE_ROOT, loadKnowledge, type Knowledge } from "@/lib/brief/knowledge";

let knowledgeCache: { k: Knowledge; version: string } | null = null;
/** 지식 DB와 그 내용 해시(Book 메타데이터의 지식 버전). ZW-1: ziwei/(자미 단독 상품 DB)는 4종 · 세운 · 대운이 읽지 않으므로 세지 않는다(legacy와 같음). */
export function writerKnowledge(root = DEFAULT_KNOWLEDGE_ROOT): { k: Knowledge; version: string } {
  if (knowledgeCache) return knowledgeCache;
  const h = createHash("sha256");
  const walk = (dir: string) => { for (const f of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) { const p = join(dir, f.name); if (f.isDirectory()) { if (f.name !== "legacy" && f.name !== "ziwei") walk(p); } else if (f.name.endsWith(".json")) h.update(f.name).update(readFileSync(p)); } };
  walk(root);
  knowledgeCache = { k: loadKnowledge(root), version: `knowledge-v5:${h.digest("hex").slice(0, 12)}` };
  return knowledgeCache;
}
