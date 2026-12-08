// MAT-2a 2 · 7 엔진 값 그대로: 저장된 세운 책(로컬 .cache)의 코드 달 표(세운 + 13달)를 지금 엔진 값(v2 층 computeFortune)과 대조 — 어긋남 0.
// 파일이 없는 환경(CI · 새 worktree)에서는 건너뛴다. 호출 0.
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { computeFortune, fortuneInputOf } from "../../../../src/lib/paid/v2/fortune";
import { factsCheck, natalOf } from "../../../../src/lib/paid/v2/annualView";

const R = ".cache/paid";
const READER = ["r13-annual-P1-2027", "c3-annual-P2-2027"].map(id => `${R}/reader/${id}.json`);
const BOOKS = ["c2-annual-P2-2027", "c3-annual-P2-2027", "e1-annual-P2-2027"].map(id => `${R}/books/${id}.json`);
const read = (p: string) => JSON.parse(readFileSync(p, "utf8"));
const tableRows = (facts: readonly string[]) => facts.filter(l => /^\|\s*(\*\*)?\d/.test(l));

describe.skipIf(![...READER, ...BOOKS].every(existsSync))("기존 세운 책 달 표 ↔ 지금 엔진 값(5권 · 70줄)", () => {
  it("결과지가 있는 책 2권: 세운 + 13달 = 14줄씩 어긋남 0", () => {
    for (const p of READER) {
      const b = read(p), F = computeFortune(fortuneInputOf(natalOf(b.draft.sheet), 2027));
      expect(tableRows(b.draft.facts), p).toHaveLength(14);
      expect(factsCheck(b.draft.facts, F), p).toEqual([]);
    }
  });
  it("v1 책 3권(같은 사람 P2): 세운 글줄 + 13달 표 어긋남 0", () => {
    const F = computeFortune(fortuneInputOf(natalOf(read(READER[1]).draft.sheet), 2027));
    for (const p of BOOKS) {
      const facts: string[] = read(p).facts;
      const m = (facts.find(l => /세운 .. —/.test(l)) ?? "").match(/세운 (\S+) — 일간에게 천간 \S+ (\S+), 지지 \S+\(본기\)는 (\S+) · 원국 (.+)$/);
      expect(m, p).not.toBeNull();
      const yearRow = `| **2027년** | - | ${m![1]} | ${m![2].replace(/,$/, "")} | ${m![3]} | ${m![4]} |`;
      const rows = [yearRow, ...tableRows(facts)];
      expect(rows, p).toHaveLength(14);
      expect(factsCheck(rows, F), p).toEqual([]);
    }
  });
  it("대조가 헛돌지 않는다: 십성 하나 · 관계 하나를 바꾸면 잡힌다", () => {
    const b = read(READER[1]), F = computeFortune(fortuneInputOf(natalOf(b.draft.sheet), 2027));
    expect(factsCheck(b.draft.facts.map((l: string) => l.replace("| 계묘 | 상관 |", "| 계묘 | 식신 |")), F)).toHaveLength(1);
    expect(factsCheck(b.draft.facts.map((l: string) => l.replace("월주와 천간합 · 월주와 육합 · 일주와 파", "월주와 천간합 · 일주와 파")), F)).toHaveLength(1);
  });
});
