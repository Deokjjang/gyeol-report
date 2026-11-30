/**
 * paid v1 G1 · G2 숫자(호출 0, S4-r3 답): 책마다 ① 판정별 나온 장(표시 · 카드 인용 · 핵심어)과 컨설팅 장 수 ② 장별 되묻는 문장 수.
 * 저장된 원문 · 카드 · 판정 · 계획 그대로, 지금 검사 코드의 judgementUse · rhetoricalByChapter로 센다. 원본 · 검토 폴더의 다른 파일은 건드리지 않는다.
 *   NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/usage-table.ts <쓸 회차 폴더> r3-P4-C4 r2-P2-C4 r4-P4-C4 …
 * 쓰기: ~/Desktop/gyeol-review/paid-01/<회차 폴더>/usage.md
 */
import { readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { assemblePerson, type PersonMaterial } from "@/lib/paid/assemble";
import { judgementUse, parseManuscript, rhetoricalByChapter, RHETORICAL_MAX } from "@/lib/paid/check";
import type { ChapterPlan } from "@/lib/paid/edit";
import { STANDARD_PEOPLE } from "@/lib/paid/people";
import { ROOT } from "../llm/env";

const [folder, ...ids] = process.argv.slice(2);
if (!folder || !ids.length) throw new Error("usage: usage-table.ts r4 r3-P4-C4 r4-P4-C4 …");
const OUT = join(homedir(), "Desktop", "gyeol-review", "paid-01");
const KIND: Record<string, string> = { agree: "일치", split: "갈림", gap: "나와 남 차이", solo: "단독" };
const L = [`# 판정별 장 수 · 장별 되묻는 문장 (호출 0)`, "", "- 판정이 나온 장 = 그 판정 id 표시 · 그 판정 카드(MBTI 유형 카드 뺌) 인용 · 핵심어(극 이름 풀어 쓴 말 · 카드 이름)가 있는 장.", "- 컨설팅 상한 2곳(G1). 되묻는 문장 = 따옴표 밖 물음표, 장마다 1개까지(G2).", ""];
const summary: string[] = ["| 책 | 컨설팅 3곳 이상 판정 | 되묻는 문장 합계 | 2개 이상인 장 |", "| --- | --- | --- | --- |"];
for (const id of ids) {
  const b = JSON.parse(readFileSync(join(ROOT, ".cache/paid/books", `${id}.json`), "utf8"));
  const person = STANDARD_PEOPLE.find(p => p.id === b.person.id)!;
  const m: PersonMaterial = { ...assemblePerson(person, "2026-11-30", b.versions.knowledge), cards: b.cards, judgements: b.judgements };
  const plan = b.plan as ChapterPlan[], chapters = parseManuscript(b.raw);
  const uses = judgementUse(chapters, m, plan), rh = rhetoricalByChapter(chapters);
  const over = uses.filter(u => u.chapters.filter(c => c.consult).length > 2);
  summary.push(`| ${id} (코드 ${b.versions.code}) | ${over.length ? over.map(u => `${u.id} ${u.topic} ${u.chapters.filter(c => c.consult).length}곳`).join(" · ") : "0"} | ${rh.reduce((a, r) => a + r.count, 0)} | ${rh.filter(r => r.count > RHETORICAL_MAX).length} |`);
  L.push(`## ${id} — ${b.person.id} ${b.person.callName} (코드 ${b.versions.code})`, "", "### 판정별 장", "", "| 판정 | 종류 | 계획 컨설팅 장 | 나온 컨설팅 장 수 | 나온 장(근거) |", "| --- | --- | --- | --- | --- |");
  for (const u of uses) {
    const planned = plan.filter(p => p.id.startsWith("consult-") && p.judgements.includes(u.id)).map(p => p.n);
    const cs = u.chapters.filter(c => c.consult);
    L.push(`| ${u.id} ${u.topic} | ${KIND[u.kind] ?? u.kind} | ${planned.join(" · ") || "—"} | ${cs.length}${cs.length > 2 ? " ⚠" : ""} | ${u.chapters.map(c => `${c.n}장(${c.by.join(" · ")})`).join(" / ") || "—"} |`);
  }
  L.push("", "### 장별 되묻는 문장", "", `| ${rh.map(r => `${r.n}장`).join(" | ")} | 합계 |`, `| ${rh.map(() => "---").join(" | ")} | --- |`, `| ${rh.map(r => (r.count > RHETORICAL_MAX ? `**${r.count}**` : String(r.count))).join(" | ")} | ${rh.reduce((a, r) => a + r.count, 0)} |`, "");
}
writeFileSync(join(OUT, folder, "usage.md"), [...L.slice(0, 4), ...summary, "", ...L.slice(4)].join("\n"));
console.log(summary.join("\n"));
