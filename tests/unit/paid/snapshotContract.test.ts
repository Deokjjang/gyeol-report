/**
 * 측정 스냅샷 계약(S1 결정 7): src/lib/paid/measure/snapshot.ts는 무료 원본의 복사본이다. 원본이 바뀌면 이 시험이 깨진다.
 * 원본 찾는 순서: 이 저장소의 src/lib/mirror/measure.ts(병합된 뒤) → git origin/mirror/02 → mirror/02. 없으면 실패(원본 없이 통과시키지 않는다).
 * 고칠 때: 원본을 읽고 복사본 · 아래 FROZEN을 함께 바꾸고, docs/paid/PROGRESS.md 「결정」에 적는다.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FACET_IDS, FACET_TEXT, MBTI_TYPES, PAID_SNAPSHOT_SCHEMA, WORDS } from "@/lib/paid/measure/snapshot";

const source = (path: string): string => {
  if (existsSync(path)) return readFileSync(path, "utf8");
  for (const ref of ["origin/mirror/02", "mirror/02"]) {
    try { return execFileSync("git", ["show", `${ref}:${path}`], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); } catch { /* 다음 */ }
  }
  throw new Error(`무료 원본 ${path}을 찾을 수 없다(git fetch 뒤 다시)`);
};
const block = (text: string, head: string) => {
  const i = text.indexOf(head);
  if (i < 0) throw new Error(`원본에 ${head}가 없다`);
  return text.slice(i, text.indexOf("\n};", i) + 3).replace(/\s+/g, " ");
};

/** 원본 MeasureSnapshot(schema 1) 그대로(공백 정리). */
const FROZEN = "export type MeasureSnapshot = { schema: typeof SNAPSHOT_SCHEMA; userId: string; attempt: number; measuredAt: string; itemVersions: Record<string, number>; self: Record<FacetId, number | null>; others: Partial<Record<FacetId, number>>; answersByFacet: Record<FacetId, number>; people: number; peopleByCloseness: Record<Closeness, number>; selfWords: number[]; friendWords: { word: number; count: number }[]; mbti: Mbti | null; };";

describe("측정 스냅샷 계약", () => {
  const measure = source("src/lib/mirror/measure.ts");
  it("원본 MeasureSnapshot 형식이 고정본과 같다", () => expect(block(measure, "export type MeasureSnapshot = {")).toBe(FROZEN));
  it("복사본 형식이 고정본과 같다(이름만 PAID_SNAPSHOT_SCHEMA)", () => {
    const mine = block(readFileSync("src/lib/paid/measure/snapshot.ts", "utf8"), "export type MeasureSnapshot = {").replace("typeof PAID_SNAPSHOT_SCHEMA", "typeof SNAPSHOT_SCHEMA");
    expect(mine).toBe(FROZEN);
  });
  it("schema 번호가 같다", () => expect(Number(/export const SNAPSHOT_SCHEMA = (\d+);/.exec(measure)?.[1])).toBe(PAID_SNAPSHOT_SCHEMA));
  it("20면 id · 이름 · 양끝 · 나만 답하는 면이 같다", () => {
    const q = source("src/data/mirror/questions.ts");
    const rows = [...q.matchAll(/\{ id: "(\w+)", group: "([^"]+)", name: "([^"]+)", low: "([^"]+)", high: "([^"]+)", friend: (true|false) \}/g)];
    expect(rows.map(r => r[1])).toEqual([...FACET_IDS]);
    for (const r of rows) {
      const f = FACET_TEXT[r[1] as (typeof FACET_IDS)[number]];
      expect({ group: f.group, name: f.name, low: f.low, high: f.high }).toEqual({ group: r[2], name: r[3], low: r[4], high: r[5] });
    }
    expect(rows.filter(r => r[6] === "false").map(r => r[1])).toEqual(["gain", "guard", "sense"]);
  });
  it("단어 40개 · MBTI 16유형이 같다", () => {
    const names = source("src/data/mirror/names.ts");
    const words = /export const WORDS = \[([\s\S]*?)\] as const;/.exec(names)?.[1] ?? "";
    expect([...words.matchAll(/"([^"]+)"/g)].map(m => m[1])).toEqual([...WORDS]);
    const types = /export const MBTI_TYPES = \[([^\]]*)\]/.exec(measure)?.[1] ?? "";
    expect([...types.matchAll(/"([A-Z]{4})"/g)].map(m => m[1])).toEqual([...MBTI_TYPES]);
  });
});
