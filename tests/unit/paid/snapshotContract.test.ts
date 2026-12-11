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

/**
 * 원본(origin/mirror/02, 2026-11-30 08:17 90078348부터) = 공통 몸통 SnapshotBody + schema 1 꼴 MeasureSnapshotV1 + schema 2 꼴 MeasureSnapshot(spread · split).
 * 유료 복사본(S4-r3 답 3): 몸통 · V1 · V2(원본 MeasureSnapshot을 MeasureSnapshotV2라는 이름으로)를 그대로 두고 1 · 2를 모두 읽는다.
 */
const fields = (t: string) => [...t.replace(/^[^{]*\{/, "").replace(/\};?\s*$/, "").matchAll(/(\w+): ([^;]+);/g)].map(m => `${m[1]}: ${m[2].trim()}`);
const FROZEN_BODY = "type SnapshotBody = { userId: string; attempt: number; measuredAt: string; itemVersions: Record<string, number>; self: Record<FacetId, number | null>; others: Partial<Record<FacetId, number>>; answersByFacet: Record<FacetId, number>; people: number; peopleByCloseness: Record<Closeness, number>; selfWords: number[]; friendWords: { word: number; count: number }[]; mbti: Mbti | null; };";
const FROZEN_V1 = "export type MeasureSnapshotV1 = SnapshotBody & { schema: 1 };";
const FROZEN_V2 = "export type MeasureSnapshot = SnapshotBody & { schema: 2; spread: Partial<Record<FacetId, number>>; split: Partial<Record<FacetId, boolean>> };";

describe("측정 스냅샷 계약", () => {
  const measure = source("src/lib/mirror/measure.ts");
  const mine = readFileSync("src/lib/paid/measure/snapshot.ts", "utf8");
  it("원본 몸통(SnapshotBody) = 고정본 = 복사본 몸통", () => {
    expect(fields(block(measure, "type SnapshotBody = {"))).toEqual(fields(FROZEN_BODY));
    expect(fields(block(mine, "export type SnapshotBody = {"))).toEqual(fields(FROZEN_BODY));
  });
  it("원본 schema 1 꼴 · 2 꼴 = 고정본, 복사본도 같은 꼴(2 꼴 이름만 MeasureSnapshotV2)", () => {
    const flat = (t: string) => t.replace(/\s+/g, " ");
    expect(flat(measure)).toContain(FROZEN_V1);
    expect(flat(measure)).toContain(FROZEN_V2);
    expect(flat(mine)).toContain(FROZEN_V1);
    expect(flat(mine)).toContain(FROZEN_V2.replace("type MeasureSnapshot =", "type MeasureSnapshotV2 ="));
  });
  it("schema 번호: 원본 SNAPSHOT_SCHEMA = 복사본 PAID_SNAPSHOT_SCHEMA = 2", () => {
    expect(Number(/export const SNAPSHOT_SCHEMA = (\d+);/.exec(measure)?.[1])).toBe(2);
    expect(PAID_SNAPSHOT_SCHEMA).toBe(2);
  });
  it("20면 id · 이름 · 양끝 · 나만 답하는 면이 같다", () => {
    const q = source("src/data/mirror/questions.ts");
    const rows = [...q.matchAll(/\{ id: "(\w+)", group: "([^"]+)", name: "([^"]+)", low: "([^"]+)", high: "([^"]+)", friend: (true|false) \}/g)];
    expect(rows.map(r => r[1])).toEqual([...FACET_IDS]);
    // INT-5.2 철자(INTERP-01 §28): 얻기 높은 쪽은 「좇음」(좇다). 무료 쪽은 mirror/02 MAIN-05(58476ebe)가 이미 「좇음」 — 이 브랜치의 mirror 사본은 손대지 않아 「쫓음」이 남아 그 한 곳만 맞춰 본다.
    const spelled = (s: string) => s.replace("더 나아질 기회를 쫓음", "더 나아질 기회를 좇음");
    for (const r of rows) {
      const f = FACET_TEXT[r[1] as (typeof FACET_IDS)[number]];
      expect({ group: f.group, name: f.name, low: f.low, high: f.high }).toEqual({ group: r[2], name: r[3], low: spelled(r[4]), high: spelled(r[5]) });
    }
    expect(FACET_TEXT.gain.high).toBe("더 나아질 기회를 좇음");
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
