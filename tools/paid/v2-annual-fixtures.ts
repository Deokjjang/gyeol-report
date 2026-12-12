/**
 * INT-2 — 신년운 시안 책 자료 표(호출 0). 유나 P1 · 민재 P2(MAT-3.1 시안 — v2-brief MAT31_BOOKS와 같은 파일) + 시간 없음 유나 P1t0.
 *  P1t0 = 유나 입력에서 출생 시간만 뺀 사람(introToc probeFind — 「<id>t0」 = 같은 사람 · time null). 책은 make-p1t0로 한 번 만든다:
 *   reader-fixtures --mock과 같은 길(buildProductBook · 대역 작가 원고 mockManuscript · createPaidV1Snapshot)이고 기준일은 유나 책과 같은 날, 결과지 · 사실 줄만 실물이다.
 *   상황 · 나의 한 줄 입력과 운명 카드는 유나 것을 그대로 읽는다(시간만 다른 한 권). 칸 글은 .cache/paid/v2/int2-annual-P1t0-2027-slots.json(시안 — 이 도구가 쓰지 않는다).
 *  INT-5: P1x = 유나에서 성향 기록(측정 · 친구 답)과 MBTI 입력만 뺀 사람(「기록 없음 · MBTI 없음」 갈래 표본) — make-p1x로 같은 길로 한 번 만든다(people.ts는 고치지 않고 이 도구의 찾기에서만).
 * 실행(책 만들기): NODE_PATH=tools/llm/shim pnpm exec tsx --import ./tools/paid/server-only-stub.mjs tools/paid/v2-annual-fixtures.ts make-p1t0 | make-p1x | make-r2c | make-r2a | make-r21f
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { PAID_BOOK_FORMAT } from "@/lib/paid/book";
import { readableText } from "@/lib/paid/check";
import { buildProductBook, parseProductSpec } from "@/lib/paid/products/books";
import { probeFind } from "@/lib/paid/products/introToc";
import { findPerson } from "@/lib/paid/people";
import type { FindPerson } from "@/lib/paid/products/books";
import { splitRawChapters } from "@/lib/paid/publish";
import { createPaidV1Snapshot, PAID_V1_DRAFT_VERSION, PAID_V1_PRODUCT_VERSION, type PaidV1Draft } from "@/lib/paid/snapshot";
import type { PaidPerson } from "@/lib/paid/people";
import type { MeasureSnapshotV2, SnapshotRecord } from "@/lib/paid/measure/snapshot";
/**
 * R-2 C의 기록(MEASURE-01 꼴 고정 자료 — 무료 record-contract §2 · §3): 유나(P1)의 측정을 테스트별 기록으로 옮긴 한 행.
 *  ① 끝냄(친구 6명 — 성향마다 답 6개 이상, 거리만 5개 = 「답 부족」 · 걱정은 친구끼리 갈림) · ② 끝냄(친구 답 3~4개 — 답 부족) · ③ 안 함(성향 null) · ④ 끝냄(나만).
 *  새 성향 셋: clash(갈등 · ① · 친구도 답함) · strict · gaze(④ · 나만). 내 값은 유나 값 그대로(새 셋만 이 표본 값). 단어는 0~39(옛 칸) + tests 칸(0~46).
 */
export const R2C_RECORD: SnapshotRecord = {
  id: "r2-fixture-C",
  data: {
    schema: 2, userId: "r2-fixture-C", attempt: 2, measuredAt: "2026-12-10T00:00:00.000Z", itemVersions: {},
    self: { soc: 86.8, lead: 53.4, emp: 73.6, trust: 53.4, clash: 34.4, plan: 19.8, drive: 46.6, imag: 93.4, inq: 46.6, emo: 53.4, worry: 46.6, check: 86.8, dist: 26.4,
      mood: null, cope: null, tease: null, selfdp: null, adapt: null, gain: 80.2, guard: 39.8, sense: 73.6, strict: 71.9, gaze: 78.1 } as unknown as MeasureSnapshotV2["self"],
    others: { soc: 89, lead: 55.7, emp: 78, trust: 61.3, clash: 40.6, plan: 11, drive: 44.3, imag: 83.5, inq: 44.3, emo: 78, worry: 38.7, check: 78, dist: 27.5 },
    answersByFacet: { soc: 4, lead: 3, emp: 10, trust: 7, clash: 8, plan: 4, drive: 3, imag: 4, inq: 3, emo: 9, worry: 8, check: 8, dist: 5, mood: 0, cope: 0, tease: 0, selfdp: 0, adapt: 0, gain: 0, guard: 0, sense: 0, strict: 0, gaze: 0 } as unknown as MeasureSnapshotV2["answersByFacet"],
    people: 6, peopleByCloseness: { 1: 2, 2: 2, 3: 2 }, selfWords: [0, 4, 17], friendWords: [{ word: 0, count: 3 }, { word: 2, count: 2 }, { word: 3, count: 2 }, { word: 4, count: 1 }, { word: 15, count: 1 }], mbti: "ENFP",
    spread: { soc: 18, lead: 12, emp: 22, trust: 20, clash: 21, plan: 9, drive: 14, imag: 16, inq: 13, emo: 19, worry: 31, check: 17, dist: 24 },
    split: { soc: false, lead: false, emp: false, trust: false, clash: false, plan: false, drive: false, imag: false, inq: false, emo: false, worry: true, check: false, dist: false },
    tests: { v: 1, done: [1, 2, 4], words: { 1: [0, 4, 41], 2: [17, 3, 44] }, friendWords: { 1: [{ word: 0, count: 3 }, { word: 41, count: 2 }], 2: [{ word: 2, count: 2 }] } },
  } as MeasureSnapshotV2,
};
/**
 * R-2.1 새 사람 F의 기록(MEASURE-01 꼴 고정 자료): 민재(P2 — 시간 있음 · ISTJ)의 측정을 테스트별 기록으로 옮긴 한 행. 상황은 P2 입력 그대로(프리랜서 · 기혼).
 *  ① · ② · ③ 끝냄(친구 7명 — 친구가 답하는 성향마다 답 6개 이상, 걱정만 친구끼리 갈림) · ④ 안 함(얻기 · 지키기 · 섬세 · 기준 · 시선 null).
 *  내 값은 민재 값 그대로(새 성향 갈등만 이 표본 값). 친구 값은 민재 값 그대로 + 갈등 · 유머 셋은 이 표본 값(공감 +30 · 유머 셋 중 둘이 10점 넘게 다름).
 */
export const R21F_RECORD: SnapshotRecord = {
  id: "r21-fixture-F",
  data: {
    schema: 2, userId: "r21-fixture-F", attempt: 3, measuredAt: "2026-12-12T00:00:00.000Z", itemVersions: {},
    self: { soc: 27, lead: 40, emp: 33, trust: 20, clash: 62, plan: 87, drive: 87, imag: 20, inq: 73, emo: 20, worry: 73, check: 33, dist: 73,
      mood: 27, cope: 40, tease: 53, selfdp: 20, adapt: 27, gain: null, guard: null, sense: null, strict: null, gaze: null } as unknown as MeasureSnapshotV2["self"],
    others: { soc: 30, lead: 45, emp: 63, trust: 30, clash: 48, plan: 90, drive: 85, imag: 25, inq: 70, emo: 25, worry: 70, check: 40, dist: 65, mood: 41, cope: 40, tease: 66, selfdp: 25, adapt: 30 },
    answersByFacet: { soc: 8, lead: 7, emp: 9, trust: 7, clash: 8, plan: 8, drive: 7, imag: 7, inq: 7, emo: 8, worry: 9, check: 7, dist: 8, mood: 7, cope: 6, tease: 7, selfdp: 6, adapt: 6, gain: 0, guard: 0, sense: 0, strict: 0, gaze: 0 } as unknown as MeasureSnapshotV2["answersByFacet"],
    people: 7, peopleByCloseness: { 1: 2, 2: 3, 3: 2 }, selfWords: [14, 7, 1], friendWords: [{ word: 10, count: 4 }, { word: 14, count: 3 }, { word: 18, count: 2 }, { word: 23, count: 1 }], mbti: "ISTJ",
    spread: { soc: 14, lead: 16, emp: 19, trust: 15, clash: 17, plan: 9, drive: 11, imag: 13, inq: 12, emo: 15, worry: 33, check: 18, dist: 16, mood: 18, cope: 14, tease: 20, selfdp: 12, adapt: 15 },
    split: { soc: false, lead: false, emp: false, trust: false, clash: false, plan: false, drive: false, imag: false, inq: false, emo: false, worry: true, check: false, dist: false, mood: false, cope: false, tease: false, selfdp: false, adapt: false },
    tests: { v: 1, done: [1, 2, 3], words: { 1: [14, 7, 40], 2: [1, 10, 44], 3: [23, 30] }, friendWords: { 1: [{ word: 10, count: 4 }, { word: 40, count: 2 }], 2: [{ word: 14, count: 3 }], 3: [{ word: 30, count: 2 }] } },
  } as MeasureSnapshotV2,
};
/**
 * INT-5 찾기: 「P1x」 = 유나에서 측정 기록(snapshot) · MBTI 입력만 뺀 사람. 그 밖은 probeFind 그대로.
 * R-2: 「R2C」 = 유나(시간 있음 · MBTI ENFP) + MEASURE-01 꼴 기록(R2C_RECORD) · 「R2A」 = 민재(P2)에서 출생 시간 · MBTI · 기록을 뺀 사람(시간 없음 · MBTI 없음 · 기록 없음).
 * R-2.1: 「R21F」 = 민재(시간 있음 · ISTJ) + R21F_RECORD(①②③ · 친구 7명). R21C는 R2C 책 그대로(칸 파일만 따로 — v17 원고를 지키려고).
 */
export const int5Find: FindPerson = id => {
  if (id === "R2C") { const p = findPerson("P1"); return p ? ({ ...p, id, snapshot: R2C_RECORD, mbti: "ENFP", note: "P1 유나 · MEASURE-01 꼴 기록(①② · ④ 끝냄 · ③ 안 함 · 친구 6명) · MBTI ENFP(R-2 C)" } as PaidPerson) : undefined; }
  if (id === "R21F") { const p = findPerson("P2"); return p ? ({ ...p, id, snapshot: R21F_RECORD, mbti: "ISTJ", note: "P2 민재 · 시간 있음 · MBTI ISTJ · MEASURE-01 꼴 기록(①②③ 끝냄 · ④ 안 함 · 친구 7명) · 프리랜서 · 기혼(R-2.1 F)" } as PaidPerson) : undefined; }
  if (id === "R2A") { const p = findPerson("P2"); return p ? ({ ...p, id, birth: { ...p.birth, time: null }, snapshot: null, mbti: null, note: "P2 민재 · 출생 시간 없음 · MBTI 없음 · 기록 없음(R-2 A)" } as PaidPerson) : undefined; }
  if (id !== "P1x") return probeFind(id);
  const p = findPerson("P1"); return p ? ({ ...p, id, snapshot: null, mbti: null, note: "P1 유나 · 성향 기록 없음 · MBTI 입력 없음(INT-5 갈래 표본)" } as PaidPerson) : undefined;
};
import { writerKnowledge } from "@/lib/writer/publish";
import { mockManuscript } from "./run";
import { LENS_FILES, MAT31_BOOKS } from "./v2-brief";
import { annualLensOfRecord } from "@/lib/paid/v2/lens";

/** 파일 경로는 v2-brief MAT31_BOOKS 한 곳(이 표는 이름 · 사람 id만 더한다). */
export const ANNUAL_FIXTURES = {
  P1: { name: "유나", person: "P1", ...MAT31_BOOKS.P1 },
  P2: { name: "민재", person: "P2", ...MAT31_BOOKS.P2 },
  P1t0: { name: "유나(시간 없음)", person: "P1t0", ...MAT31_BOOKS.P1t0 },
  P1x: { name: "유나(기록 없음 · MBTI 없음)", person: "P1x", ...MAT31_BOOKS.P1x },
  R2C: { name: "R-2 C 유나(시간 있음 · MBTI · MEASURE-01 기록)", person: "R2C", ...MAT31_BOOKS.R2C },
  R2A: { name: "R-2 A 민재(시간 없음 · MBTI 없음 · 기록 없음)", person: "R2A", ...MAT31_BOOKS.R2A },
  R21C: { name: "R-2.1 C 유나(R2C 그대로 — v18 칸 파일만 따로)", person: "R2C", ...MAT31_BOOKS.R21C },
  R21F: { name: "R-2.1 F 민재(프리랜서 · 기혼 · ISTJ · 시간 있음 · 기록 ①②③ 친구 7명)", person: "R21F", ...MAT31_BOOKS.R21F },
  /** R-2.3: R21C · R21F와 같은 사람 · 같은 입력(칸 파일만 따로 — 작가 v19 · 브리프 10). */
  R23C: { name: "R-2.3 C 유나(R21C 입력 그대로 — v19 칸 파일만 따로)", person: "R2C", ...MAT31_BOOKS.R23C },
  R23F: { name: "R-2.3 F 민재(R21F 입력 그대로 — v19 칸 파일만 따로)", person: "R21F", ...MAT31_BOOKS.R23F },
  /** PKG-1 04: R21C · R21F와 같은 사람 · 같은 입력(칸 파일만 따로 — 작가 v20 · 브리프 11). */
  R24C: { name: "PKG-1 C 유나(R21C 입력 그대로 — v20 칸 파일만 따로)", person: "R2C", ...MAT31_BOOKS.R24C },
  R24F: { name: "PKG-1 F 민재(R21F 입력 그대로 — v20 칸 파일만 따로)", person: "R21F", ...MAT31_BOOKS.R24F },
} as const;
export type AnnualFixtureId = keyof typeof ANNUAL_FIXTURES;

export function personOf(id: AnnualFixtureId): PaidPerson {
  const p = int5Find(ANNUAL_FIXTURES[id].person);
  if (!p) throw new Error(`사람 없음: ${id}`);
  return p;
}

/** 시간 없음 유나 책(reader-fixtures --mock과 같은 꼴). 기준일 = 유나 책의 기준일 · 만든 때 = 유나 책 만든 때(같은 날 같은 값). */
export function makeP1t0Book(): string { return makeVariantBook("P1t0", "local-int2-annual-P1t0-2027", "INT-2 시간 없음 유나(probeFind P1t0)"); }
/** INT-5 기록 없음 · MBTI 없음 유나 책(같은 길 · 같은 기준일). */
export function makeP1xBook(): string { return makeVariantBook("P1x", "local-int5-annual-P1x-2027", "INT-5 기록 없음 · MBTI 없음 유나(int5Find P1x)"); }
/** R-2 C · A 책(같은 길 · 유나 책과 같은 기준일 — 결과지 · 사실 줄만 실물, 칸 글은 신년 작가 몫). */
export function makeR2Book(id: "R2C" | "R2A"): string { return makeVariantBook(id, `local-r2-annual-${id.slice(2)}-2027`, `R-2 ${id === "R2C" ? "C 유나 + MEASURE-01 기록" : "A 민재 − 시간 − MBTI − 기록"}(int5Find ${id})`); }
/** R-2.1 F 책(같은 길 · 유나 책과 같은 기준일) + 기록 렌즈(annualLensOfRecord — 발행 때 한 번 고정하는 값과 같은 길). */
export function makeR21FBook(): string {
  const line = makeVariantBook("R21F", "local-r21-annual-F-2027", "R-2.1 F 민재 + 기록 ①②③(int5Find R21F)");
  const lens = annualLensOfRecord(R21F_RECORD, { type: "ISTJ", computed: null }, "tools/paid/v2-annual-fixtures.ts R21F_RECORD(annualLensOfRecord — 기록 길)", () => new Date("2026-12-12T00:00:00.000Z"));
  writeFileSync(LENS_FILES.R21F, `${JSON.stringify(lens, null, 1)}\n`);
  return `${line} · 렌즈 ${LENS_FILES.R21F}(친구 ${lens.friends}명 · 테스트 ${Object.entries(lens.tests).filter(([, v]) => v).map(([k]) => k).join(" · ")})`;
}
function makeVariantBook(id: "P1t0" | "P1x" | "R2C" | "R2A" | "R21F", reportId: string, from: string): string {
  const src = JSON.parse(readFileSync(ANNUAL_FIXTURES.P1.book, "utf8")) as { createdAtIso: string; evidencePacket: { fixture: { asOf: string } } };
  const asOf = src.evidencePacket.fixture.asOf, createdAt = src.createdAtIso, specText = `annual:${id}:2027`;
  const spec = parseProductSpec(specText, int5Find), { k, version } = writerKnowledge(), dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
  const pb = buildProductBook(spec, asOf, version, dims, int5Find), callName = pb.m.person.callName;
  const chapters = splitRawChapters(mockManuscript(pb.plan)).map(c => ({ n: c.n, id: pb.plan.find(p => p.n === c.n)?.id ?? "", title: c.title, text: readableText(c.text).replace(/\n{3,}/g, "\n\n").trim() }));
  const draft: PaidV1Draft = { version: PAID_V1_DRAFT_VERSION, productType: "annual_fortune", productVersion: PAID_V1_PRODUCT_VERSION, title: `${spec.year} 세운${callName ? ` · ${callName}님` : ""}`, callName, sheet: pb.sheet, facts: pb.facts, chapters };
  const snap = createPaidV1Snapshot({ reportId, createdAtIso: createdAt, draft, evidence: { format: PAID_BOOK_FORMAT, productType: "annual_fortune", reportId, generatedAt: createdAt, fixture: { from: `대역 작가(tools/paid/run.ts mockManuscript, 호출 0) · ${from}`, spec: specText, asOf } } });
  writeFileSync(ANNUAL_FIXTURES[id].book, `${JSON.stringify(snap, null, 1)}\n`);
  return `썼음 ${ANNUAL_FIXTURES[id].book} · 기준일 ${asOf} · 결과지 ${pb.sheet.length}줄 · 사실 ${pb.facts.length}줄`;
}

if (process.argv[1]?.endsWith("v2-annual-fixtures.ts")) {
  if (process.argv[2] === "make-r21f") {
    if (existsSync(ANNUAL_FIXTURES.R21F.book) && !process.argv.includes("--force")) console.log(`이미 있음 ${ANNUAL_FIXTURES.R21F.book}(--force로 다시)`);
    else console.log(makeR21FBook());
  } else if (process.argv[2] === "make-r2c" || process.argv[2] === "make-r2a") {
    const id = process.argv[2] === "make-r2c" ? "R2C" : "R2A";
    if (existsSync(ANNUAL_FIXTURES[id].book) && !process.argv.includes("--force")) console.log(`이미 있음 ${ANNUAL_FIXTURES[id].book}(--force로 다시)`);
    else console.log(makeR2Book(id));
  } else if (process.argv[2] === "make-p1t0" || process.argv[2] === "make-p1x") {
    const id = process.argv[2] === "make-p1t0" ? "P1t0" : "P1x";
    if (existsSync(ANNUAL_FIXTURES[id].book) && !process.argv.includes("--force")) console.log(`이미 있음 ${ANNUAL_FIXTURES[id].book}(--force로 다시)`);
    else console.log(id === "P1t0" ? makeP1t0Book() : makeP1xBook());
  } else console.log(Object.entries(ANNUAL_FIXTURES).map(([id, f]) => `${id} ${f.name}: ${Object.entries(f).filter(([k]) => k !== "name" && k !== "person").map(([k, p]) => `${k}${existsSync(p) ? "" : "(없음)"}`).join(" · ")}`).join("\n"));
}
