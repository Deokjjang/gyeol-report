/**
 * 새 검사를 저장된 r1~r5 원고 전부에 돌린다(호출 0, S4-r4 답 0장 1). 원문 · 카드 · 판정 · 계획은 저장된 그대로, 검사만 지금 코드.
 * 회차 폴더 파일은 건드리지 않는다. 쓰기: ~/Desktop/gyeol-review/paid-01/<보고 폴더, 기본 S5-A>/recheck-r1-r5.md
 *   NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/recheck-all.ts [보고 폴더]
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { assemblePerson, type PersonMaterial } from "@/lib/paid/assemble";
import { checkBook, type Flag } from "@/lib/paid/check";
import type { ChapterPlan } from "@/lib/paid/edit";
import { STANDARD_PEOPLE } from "@/lib/paid/people";
import { ROOT } from "../llm/env";

const NEW = ["C14", "C15", "C16", "C17", "C18", "C19", "C20", "C21", "C22", "C23", "C24", "C25"] as const;
const NAME: Record<string, string> = { C14: "오행 주장 ↔ 결과지(K1)", C15: "출처 수 숫자(K2)", C16: "숫자 + 출처 나열 두 장 이상(D1)", C17: "컨설팅 절 하나에 판정 둘 이상(D2)", C18: "장마다 비유 3개 이상(D4)", C19: "님 없는 호칭(D5)", C20: "「수 있어요」 12번 넘음 · 사실 문장(D7)", C21: "성별과 맞지 않는 배우자 별(K3)", C22: "시기 책 「확실」(S5-A 답 2)", C23: "장면 · 비유 · 여는 틀 되풀이(F4)", C24: "간지 조사(F1)", C25: "확실한 결 반대 극(F2)", C6: "금지 · 과정 말(D3 포함)" };
const BOOKS = join(ROOT, ".cache/paid/books"), OUT = join(homedir(), "Desktop", "gyeol-review", "paid-01", process.argv[2] ?? "S5-A");
const code = execFileSync("git", ["rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim();
const files = readdirSync(BOOKS).filter(f => /^r[1-5]-P\d-(A|C4)\.json$/.test(f)).sort();
const rows: string[] = [], examples: string[] = [];
const totals: Record<string, number> = {};
for (const f of files) {
  const b = JSON.parse(readFileSync(join(BOOKS, f), "utf8"));
  const person = STANDARD_PEOPLE.find(p => p.id === b.person.id)!;
  const m: PersonMaterial = { ...assemblePerson(person, b.createdAt?.slice(0, 10) ?? "2026-11-30", b.versions.knowledge), cards: b.cards, judgements: b.judgements };
  const c = checkBook(b.raw, m, b.plan as ChapterPlan[]);
  const by = (id: string) => c.byId[id] ?? 0;
  for (const id of [...NEW, "C6"]) totals[id] = (totals[id] ?? 0) + by(id);
  rows.push(`| ${b.bookId} | ${b.versions.code} | ${c.blocking} | ${NEW.map(by).join(" | ")} | ${c.flags.filter(x => x.id === "C6" && /과정|같다고도|말이 없|이 주제에서/.test(x.detail)).length} |`);
  const pick = (id: string, n: number) => c.flags.filter((x: Flag) => x.id === id).slice(0, n);
  for (const id of NEW) for (const x of pick(id, id === "C18" || id === "C16" ? 2 : 3)) examples.push(`| ${b.bookId} | ${id} | ${x.chapter}장 | ${x.detail.replace(/\|/g, "/").slice(0, 160)} |`);
  for (const x of c.flags.filter(x => x.id === "C6" && /같다고도|말이 없|이 주제에서/.test(x.detail))) examples.push(`| ${b.bookId} | C6(D3) | ${x.chapter}장 | ${x.detail.replace(/\|/g, "/").slice(0, 160)} |`);
}
const L = [`# 새 검사를 r1~r5 원고 전부에 (호출 0, 검사 코드 ${code})`, "", "저장된 원문 · 카드 · 판정 · 계획 그대로, 검사만 지금 코드. 회차 폴더 파일은 그대로 두었다.", "",
  `| 책 | 생성 코드 | 후보 합계(전체 검사) | ${NEW.map(id => `${id} ${NAME[id]}`).join(" | ")} | C6 과정 말(D3) |`, `| --- | --- | --- | ${NEW.map(() => "---").join(" | ")} | --- |`, ...rows, "",
  `합계: ${NEW.map(id => `${id} ${totals[id]}`).join(" · ")}`, "", "## 잡은 예(검사마다 책당 앞 몇 개)", "", "| 책 | 검사 | 장 | 내용 |", "| --- | --- | --- | --- |", ...examples, ""];
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, "recheck-r1-r5.md"), L.join("\n"));
console.log(L.slice(0, rows.length + 9).join("\n"));
