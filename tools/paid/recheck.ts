/**
 * paid v1 회차 책 다시 검사 · 읽기본 다시 쓰기(호출 0, CLAUDE.md 「검사 · 표기 · 렌더만 바뀌면 replay」).
 * 저장된 원문 · 카드 · 판정 · 계획은 그대로 쓰고, 검사(checkBook) · 읽기본(readableText)만 지금 코드로 돌린다. 원본 json은 고치지 않는다.
 *   NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/recheck.ts r1
 * 쓰기: .cache/paid/books/<책>.recheck.json · ~/Desktop/gyeol-review/paid-01/<회차>/<인물>-<설정>.md(읽기본 다시) · <회차>/recheck.md(표)
 */
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { assemblePerson, type PersonMaterial } from "@/lib/paid/assemble";
import { checkBook, readableText, type CheckResult } from "@/lib/paid/check";
import type { ChapterPlan } from "@/lib/paid/edit";
import { STANDARD_PEOPLE } from "@/lib/paid/people";
import { resultSheet } from "@/lib/paid/sheet";
import { ROOT } from "../llm/env";

const round = process.argv[2];
if (!round || !/^r\d+$/.test(round)) throw new Error("usage: recheck.ts r1");
const OUT = join(homedir(), "Desktop", "gyeol-review", "paid-01");
const BOOKS = join(ROOT, ".cache/paid/books");
const code = execFileSync("git", ["rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim();
const fmt = (c: CheckResult) => `${c.blocking}${Object.keys(c.byId).length ? ` (${Object.entries(c.byId).map(([k, v]) => `${k} ${v}`).join(" · ")})` : ""}`;
const rows: string[] = [];
for (const f of readdirSync(BOOKS).filter(x => x.startsWith(`${round}-`) && x.endsWith(".json") && !x.endsWith(".recheck.json")).sort()) {
  const b = JSON.parse(readFileSync(join(BOOKS, f), "utf8"));
  const person = STANDARD_PEOPLE.find(p => p.id === b.person.id)!;
  const base = assemblePerson(person, "2026-11-30", b.versions.knowledge);
  const m: PersonMaterial = { ...base, cards: b.cards, judgements: b.judgements };
  const plan = b.plan as ChapterPlan[];
  const check = checkBook(b.raw, m, plan);
  writeFileSync(join(BOOKS, f.replace(/\.json$/, ".recheck.json")), JSON.stringify({ bookId: b.bookId, code, generatedCode: b.versions.code, check }, null, 1));
  const md = [`# ${b.bookId} — 종합 · ${b.person.id} ${b.person.callName} · 작가 ${b.writer.name}`, "",
    `- 본문 ${check.style.total as number}자 · 비용 $${b.usage.costUsd.toFixed(4)} · ${Math.round(b.usage.totalMs / 1000)}초 · 끝 ${b.usage.finish}`,
    `- 검사 후보: 생성 때(${b.versions.code}) ${fmt(b.check)} → 근거 표시 읽기를 넓힌 다시 검사(${code}, 호출 0) ${fmt(check)}`, "", "---", "",
    ...resultSheet(m).markdown, "---", "", readableText(b.raw).trim(), ""].join("\n");
  writeFileSync(join(OUT, round, `${b.person.id}-${b.writer.name}.md`), md);
  rows.push(`| ${b.bookId} | ${fmt(b.check)} | ${fmt(check)} |`);
  console.log(`${b.bookId}: ${fmt(b.check)} → ${fmt(check)}`);
}
writeFileSync(join(OUT, round, "recheck.md"), [`# ${round} 다시 검사(호출 0)`, "", `원문 · 카드 · 판정 · 계획은 저장된 그대로, 검사 · 읽기본만 ${code} 코드. 원본 json은 고치지 않았다.`, "", "| 책 | 생성 때 | 다시 검사 |", "| --- | --- | --- |", ...rows, ""].join("\n"));
