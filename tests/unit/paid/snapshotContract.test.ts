/**
 * 측정 스냅샷 계약(S1 결정 7): src/lib/paid/measure/snapshot.ts는 무료 원본의 복사본이다. 원본이 바뀌면 이 시험이 깨진다.
 * 원본 찾는 순서: 이 저장소의 src/lib/mirror/measure.ts(병합된 뒤) → git origin/mirror/02 → mirror/02. 없으면 실패(원본 없이 통과시키지 않는다).
 * 고칠 때: 원본을 읽고 복사본 · 아래 FROZEN을 함께 바꾸고, docs/paid/PROGRESS.md 「결정」에 적는다.
 * R-2(무료 기록 계약 — MEASURE-01 record-contract §4): 면 표는 23면(새 셋 clash · strict · gaze)으로 맞췄다. 이 브랜치의 mirror 사본(src/data/mirror)은 MEASURE-01 전이라,
 *  23면 · tests 칸은 그 꼴이 든 원본(이 저장소에 합쳐진 뒤면 이 저장소, 아니면 origin/mirror/02 → mirror/02)에서 읽는다(sourceWith).
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FACET_IDS, FACET_TEXT, MBTI_TYPES, NEW_FACET_IDS, PAID_SNAPSHOT_SCHEMA, RECORD_FACET_IDS, RECORD_FACET_TEXT, RECORD_HIDDEN_FACETS, snapshotTestsOf, WORDS, type MeasureSnapshotV2 } from "@/lib/paid/measure/snapshot";

const source = (path: string): string => {
  if (existsSync(path)) return readFileSync(path, "utf8");
  for (const ref of ["origin/mirror/02", "mirror/02"]) {
    try { return execFileSync("git", ["show", `${ref}:${path}`], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); } catch { /* 다음 */ }
  }
  throw new Error(`무료 원본 ${path}을 찾을 수 없다(git fetch 뒤 다시)`);
};
/** 표지(marker)가 든 원본: 이 저장소 → origin/mirror/02 → mirror/02 차례로 표지가 있는 첫 판. 없으면 실패. */
const sourceWith = (path: string, marker: string): string => {
  const tries: (() => string)[] = [() => (existsSync(path) ? readFileSync(path, "utf8") : ""),
    ...["origin/mirror/02", "mirror/02"].map(ref => () => { try { return execFileSync("git", ["show", `${ref}:${path}`], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); } catch { return ""; } })];
  for (const t of tries) { const x = t(); if (x.includes(marker)) return x; }
  throw new Error(`「${marker}」가 든 무료 원본 ${path}을 찾을 수 없다(git fetch 뒤 다시)`);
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

/** R-2: 원본 FACETS 23줄(MEASURE-01 — origin/mirror/02 58476ebe 「좇음」 판) 그대로. */
const FROZEN_FACETS = [
  '{ id: "soc", group: "에너지", name: "사교", low: "혼자서 충전", high: "사람 속에서 충전", friend: true }',
  '{ id: "lead", group: "에너지", name: "주도", low: "뒤에서 받쳐 줌", high: "앞에서 이끔", friend: true }',
  '{ id: "emp", group: "관계", name: "공감", low: "해결부터", high: "마음부터", friend: true }',
  '{ id: "trust", group: "관계", name: "신뢰", low: "확인하고 믿음", high: "일단 믿고 봄", friend: true }',
  '{ id: "clash", group: "관계", name: "갈등", low: "부딪힘을 피함", high: "바로 꺼내 풀기", friend: true }',
  '{ id: "plan", group: "일", name: "계획", low: "흐름 따라", high: "계획대로", friend: true }',
  '{ id: "drive", group: "일", name: "추진", low: "여유를 즐김", high: "끝까지 밀어붙임", friend: true }',
  '{ id: "imag", group: "생각", name: "상상", low: "현실과 감각", high: "상상과 감성", friend: true }',
  '{ id: "inq", group: "생각", name: "탐구", low: "바로 해 봄", high: "원리를 파고듦", friend: true }',
  '{ id: "emo", group: "마음", name: "감정", low: "차분히 다룸", high: "바로 드러남", friend: true }',
  '{ id: "worry", group: "마음", name: "걱정", low: "일단 부딪힘", high: "미리 대비", friend: true }',
  '{ id: "check", group: "가까운 관계", name: "확인", low: "믿고 기다림", high: "자주 확인하고 싶음", friend: true }',
  '{ id: "dist", group: "가까운 관계", name: "거리", low: "가까이 기댐", high: "혼자 해결", friend: true }',
  '{ id: "mood", group: "유머", name: "분위기", low: "웃음을 받아 줌", high: "웃음으로 자리를 띄움", friend: true }',
  '{ id: "cope", group: "유머", name: "회복", low: "힘들면 진지하게 마주함", high: "힘들 때 웃을 거리를 찾음", friend: true }',
  '{ id: "tease", group: "유머", name: "풍자", low: "아무도 안 걸리는 농담", high: "콕 찌르는 농담", friend: true }',
  '{ id: "selfdp", group: "유머", name: "자학", low: "나를 소재로 잘 안 씀", high: "나를 낮춰 웃김", friend: true }',
  '{ id: "adapt", group: "맞춤", name: "맞춤", low: "어디서나 같음", high: "자리마다 바뀜", friend: true }',
  '{ id: "gain", group: "나만 아는 나", name: "얻기", low: "지금으로 충분", high: "더 나아질 기회를 좇음", friend: false }',
  '{ id: "guard", group: "나만 아는 나", name: "지키기", low: "잃어도 다시 하면 됨", high: "잃지 않게 지킴", friend: false }',
  '{ id: "sense", group: "나만 아는 나", name: "섬세", low: "자극에 무던함", high: "자극을 깊게 받아들임", friend: false }',
  '{ id: "strict", group: "나만 아는 나", name: "기준", low: "나에게 너그러움", high: "나에게 엄격함", friend: false }',
  '{ id: "gaze", group: "나만 아는 나", name: "시선", low: "남의 시선에 무던함", high: "남의 평가가 오래 남음", friend: false }',
] as const;
/** R-2: 원본 SnapshotTests 꼴(빈칸 하나로 줄인 글). */
const FROZEN_TESTS = "export type SnapshotTests = { tests: { v: 1; done: TestId[]; words: Partial<Record<1 | 2 | 3, number[]>>; friendWords: Partial<Record<1 | 2 | 3, { word: number; count: number }[]>> } };";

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
  it("23면 id · 이름 · 양끝 · 나만 답하는 면이 같다(R-2 — MEASURE-01 새 셋 clash · strict · gaze)", () => {
    const q = sourceWith("src/data/mirror/questions.ts", 'id: "clash"');
    const rows = [...q.matchAll(/\{ id: "(\w+)", group: "([^"]+)", name: "([^"]+)", low: "([^"]+)", high: "([^"]+)", friend: (true|false) \}/g)];
    expect(rows.map(r => r[0])).toEqual([...FROZEN_FACETS]);
    expect(rows.map(r => r[1])).toEqual([...RECORD_FACET_IDS]);
    for (const r of rows) {
      const f = RECORD_FACET_TEXT[r[1] as (typeof RECORD_FACET_IDS)[number]];
      expect({ group: f.group, name: f.name, low: f.low, high: f.high }).toEqual({ group: r[2], name: r[3], low: r[4], high: r[5] });
    }
    expect(rows.filter(r => r[6] === "false").map(r => r[1])).toEqual([...RECORD_HIDDEN_FACETS]);
    // 옛 20면(종합 · 궁합이 도는 FACET_IDS · FACET_TEXT)은 23면에서 새 셋만 뺀 것과 같다(차례 · 글).
    expect([...FACET_IDS]).toEqual(RECORD_FACET_IDS.filter(f => !(NEW_FACET_IDS as readonly string[]).includes(f)));
    for (const f of FACET_IDS) expect(FACET_TEXT[f]).toEqual(RECORD_FACET_TEXT[f]);
    expect(FACET_TEXT.gain.high).toBe("더 나아질 기회를 좇음");
  });
  it("tests 칸(SnapshotTests) = 원본 꼴 · 선택 칸으로 읽는다(R-2 — record-contract §2 · §4)", () => {
    const flat = (t: string) => t.replace(/\s+/g, " ");
    expect(flat(sourceWith("src/lib/mirror/measure.ts", "type SnapshotTests"))).toContain(FROZEN_TESTS);
    expect(flat(readFileSync("src/lib/paid/measure/snapshot.ts", "utf8"))).toContain(FROZEN_TESTS);
    const base: MeasureSnapshotV2 = { schema: 2, userId: "u", attempt: 1, measuredAt: "2026-12-12T00:00:00.000Z", itemVersions: {}, self: {} as MeasureSnapshotV2["self"], others: {}, answersByFacet: {} as MeasureSnapshotV2["answersByFacet"], people: 0, peopleByCloseness: { 1: 0, 2: 0, 3: 0 }, selfWords: [], friendWords: [], mbti: null, spread: {}, split: {} };
    expect(snapshotTestsOf(base)).toBeNull();
    const t = { v: 1, done: [4, 1, 2], words: { 1: [0, 41, 46], 2: [3] }, friendWords: { 1: [{ word: 41, count: 2 }] } };
    expect(snapshotTestsOf({ ...base, tests: t } as MeasureSnapshotV2)).toEqual({ ...t, done: [1, 2, 4] });
    expect(snapshotTestsOf({ ...base, tests: { ...t, v: 2 } } as MeasureSnapshotV2)).toBeNull();
    expect(snapshotTestsOf({ ...base, tests: { ...t, done: [5] } } as MeasureSnapshotV2)).toBeNull();
  });
  it("단어 40개 · MBTI 16유형이 같다", () => {
    const names = source("src/data/mirror/names.ts");
    const words = /export const WORDS = \[([\s\S]*?)\] as const;/.exec(names)?.[1] ?? "";
    expect([...words.matchAll(/"([^"]+)"/g)].map(m => m[1])).toEqual([...WORDS]);
    const types = /export const MBTI_TYPES = \[([^\]]*)\]/.exec(measure)?.[1] ?? "";
    expect([...types.matchAll(/"([A-Z]{4})"/g)].map(m => m[1])).toEqual([...MBTI_TYPES]);
  });
});
