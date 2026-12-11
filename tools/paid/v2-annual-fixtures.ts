/**
 * INT-2 — 신년운 시안 책 자료 표(호출 0). 유나 P1 · 민재 P2(MAT-3.1 시안 — v2-brief MAT31_BOOKS와 같은 파일) + 시간 없음 유나 P1t0.
 *  P1t0 = 유나 입력에서 출생 시간만 뺀 사람(introToc probeFind — 「<id>t0」 = 같은 사람 · time null). 책은 make-p1t0로 한 번 만든다:
 *   reader-fixtures --mock과 같은 길(buildProductBook · 대역 작가 원고 mockManuscript · createPaidV1Snapshot)이고 기준일은 유나 책과 같은 날, 결과지 · 사실 줄만 실물이다.
 *   상황 · 나의 한 줄 입력과 운명 카드는 유나 것을 그대로 읽는다(시간만 다른 한 권). 칸 글은 .cache/paid/v2/int2-annual-P1t0-2027-slots.json(시안 — 이 도구가 쓰지 않는다).
 * 실행(책 만들기): NODE_PATH=tools/llm/shim pnpm exec tsx --import ./tools/paid/server-only-stub.mjs tools/paid/v2-annual-fixtures.ts make-p1t0
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { PAID_BOOK_FORMAT } from "@/lib/paid/book";
import { readableText } from "@/lib/paid/check";
import { buildProductBook, parseProductSpec } from "@/lib/paid/products/books";
import { probeFind } from "@/lib/paid/products/introToc";
import { splitRawChapters } from "@/lib/paid/publish";
import { createPaidV1Snapshot, PAID_V1_DRAFT_VERSION, PAID_V1_PRODUCT_VERSION, type PaidV1Draft } from "@/lib/paid/snapshot";
import type { PaidPerson } from "@/lib/paid/people";
import { writerKnowledge } from "@/lib/writer/publish";
import { mockManuscript } from "./run";
import { MAT31_BOOKS } from "./v2-brief";

/** 파일 경로는 v2-brief MAT31_BOOKS 한 곳(이 표는 이름 · 사람 id만 더한다). */
export const ANNUAL_FIXTURES = {
  P1: { name: "유나", person: "P1", ...MAT31_BOOKS.P1 },
  P2: { name: "민재", person: "P2", ...MAT31_BOOKS.P2 },
  P1t0: { name: "유나(시간 없음)", person: "P1t0", ...MAT31_BOOKS.P1t0 },
} as const;
export type AnnualFixtureId = keyof typeof ANNUAL_FIXTURES;

export function personOf(id: AnnualFixtureId): PaidPerson {
  const p = probeFind(ANNUAL_FIXTURES[id].person);
  if (!p) throw new Error(`사람 없음: ${id}`);
  return p;
}

/** 시간 없음 유나 책(reader-fixtures --mock과 같은 꼴). 기준일 = 유나 책의 기준일 · 만든 때 = 유나 책 만든 때(같은 날 같은 값). */
export function makeP1t0Book(): string {
  const src = JSON.parse(readFileSync(ANNUAL_FIXTURES.P1.book, "utf8")) as { createdAtIso: string; evidencePacket: { fixture: { asOf: string } } };
  const asOf = src.evidencePacket.fixture.asOf, createdAt = src.createdAtIso, specText = "annual:P1t0:2027";
  const spec = parseProductSpec(specText, probeFind), { k, version } = writerKnowledge(), dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
  const pb = buildProductBook(spec, asOf, version, dims, probeFind), callName = pb.m.person.callName;
  const chapters = splitRawChapters(mockManuscript(pb.plan)).map(c => ({ n: c.n, id: pb.plan.find(p => p.n === c.n)?.id ?? "", title: c.title, text: readableText(c.text).replace(/\n{3,}/g, "\n\n").trim() }));
  const draft: PaidV1Draft = { version: PAID_V1_DRAFT_VERSION, productType: "annual_fortune", productVersion: PAID_V1_PRODUCT_VERSION, title: `${spec.year} 세운${callName ? ` · ${callName}님` : ""}`, callName, sheet: pb.sheet, facts: pb.facts, chapters };
  const reportId = "local-int2-annual-P1t0-2027";
  const snap = createPaidV1Snapshot({ reportId, createdAtIso: createdAt, draft, evidence: { format: PAID_BOOK_FORMAT, productType: "annual_fortune", reportId, generatedAt: createdAt, fixture: { from: "대역 작가(tools/paid/run.ts mockManuscript, 호출 0) · INT-2 시간 없음 유나(probeFind P1t0)", spec: specText, asOf } } });
  writeFileSync(ANNUAL_FIXTURES.P1t0.book, `${JSON.stringify(snap, null, 1)}\n`);
  return `썼음 ${ANNUAL_FIXTURES.P1t0.book} · 기준일 ${asOf} · 결과지 ${pb.sheet.length}줄 · 사실 ${pb.facts.length}줄`;
}

if (process.argv[1]?.endsWith("v2-annual-fixtures.ts")) {
  if (process.argv[2] === "make-p1t0") {
    if (existsSync(ANNUAL_FIXTURES.P1t0.book) && !process.argv.includes("--force")) console.log(`이미 있음 ${ANNUAL_FIXTURES.P1t0.book}(--force로 다시)`);
    else console.log(makeP1t0Book());
  } else console.log(Object.entries(ANNUAL_FIXTURES).map(([id, f]) => `${id} ${f.name}: ${Object.entries(f).filter(([k]) => k !== "name" && k !== "person").map(([k, p]) => `${k}${existsSync(p) ? "" : "(없음)"}`).join(" · ")}`).join("\n"));
}
