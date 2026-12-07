/**
 * P-4e 캡처용(호출 0): 로컬에 저장된 paid 원고(.cache/paid/books/<id>.json — r6 · c1~c4)를 발행본 꼴(paid-v1 스냅샷)로 묶어 .cache/paid/reader/<id>.json에 쓴다.
 * 개발 화면 /dev/paid-reader?book=<id>가 이 파일을 열람 화면(StoredBookReport)으로 연다.
 * - 장: 저장된 원문(raw)을 발행과 같은 함수로 나눈다(splitRawChapters → readableText). 장 id는 저장된 계획.
 * - 결과지 · 사실 줄: 같은 명세 · 같은 기준일(원고를 만든 날, 서울)로 지금 코드의 buildProductBook(궁합은 상대 표까지 — sheet.ts pairSheet). 엔진 계산은 그대로다.
 * - 발행 때의 차단 문장 빼기는 하지 않는다(저장된 원문 그대로).
 * - --snapshot <이름>=<json>: 로컬 DB에서 뜬 발행본(paid_report_snapshots.snapshot_json)을 그대로 옮긴다(7c).
 * - --mock <이름>=<명세>: 저장된 원고가 없는 명세(U1 대운 시간 모름 등)는 대역 작가 원고(run.ts mockManuscript, 호출 0)로 묶는다. 기준일은 오늘(서울). 장 글은 가짜이고 결과지 · 사실 줄만 실물이다.
 *   NODE_PATH=tools/llm/shim pnpm exec tsx --import ./tools/paid/server-only-stub.mjs tools/paid/reader-fixtures.ts <id…> [--snapshot p37c=<json>] [--mock u1-major-P3=major:P3]
 */
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PAID_BOOK_FORMAT } from "@/lib/paid/book";
import { readableText } from "@/lib/paid/check";
import { buildProductBook, parseProductSpec } from "@/lib/paid/products/books";
import { splitRawChapters } from "@/lib/paid/publish";
import { createPaidV1Snapshot, PAID_V1_DRAFT_VERSION, PAID_V1_PRODUCT_VERSION, type PaidV1Draft } from "@/lib/paid/snapshot";
import type { ProductPreviewProductType } from "@/lib/report-generation/productPreviewSnapshot";
import { writerKnowledge } from "@/lib/writer/publish";
import { ROOT } from "../llm/env";
import { mockManuscript } from "./run";

const BOOKS = join(ROOT, ".cache/paid/books"), OUT = join(ROOT, ".cache/paid/reader");
/** publish.ts PRODUCT_TITLE과 같은 말(발행본 제목). */
const PRODUCT_TITLE: Readonly<Record<string, string>> = { saju_mbti_full: "종합 리포트", career_money_study: "커리어 · 돈 · 공부", love_marriage_child: "연애 · 결혼 · 자녀", saju_mbti_compatibility: "궁합", annual_fortune: "세운", major_fortune: "대운" };
const PRODUCT_OF: Readonly<Record<string, string>> = { comprehensive: "saju_mbti_full", career_money_study: "career_money_study", love_marriage_child: "love_marriage_child", saju_mbti_compatibility: "saju_mbti_compatibility", annual_fortune: "annual_fortune", major_fortune: "major_fortune" };
/** 저장된 책 id → 상품 명세(recheck-all.ts specOf와 같은 규칙, r 회차 종합은 comprehensive:<사람>). */
function specOf(bookId: string): string {
  const s = bookId.replace(/^[rce]\d+-/, "");
  let m = /^compat-(\w+)-([A-Z]\d[a-z0-9]*)x([A-Z]\d[a-z0-9]*)-(A|B)$/.exec(s); if (m) return `compat-${m[1]}:${m[2]}:${m[3]}:${m[4]}`;
  m = /^annual-([A-Z]\d[a-z0-9]*)-(\d{4})$/.exec(s); if (m) return `annual:${m[1]}:${m[2]}`;
  m = /^(career|love|major|comprehensive)-([A-Z]\d[a-z0-9]*)$/.exec(s); if (m) return `${m[1]}:${m[2]}`;
  m = /^([A-Z]\d[a-z0-9]*)-[A-Z0-9]+$/.exec(s); if (m) return `comprehensive:${m[1]}`;
  throw new Error(`명세를 모름: ${bookId}`);
}
const kst = (iso: string) => new Date(Date.parse(iso) + 9 * 3_600_000).toISOString().slice(0, 10);

const argv = process.argv.slice(2), ids: string[] = [], snaps: [string, string][] = [], mocks: [string, string][] = [];
for (let i = 0; i < argv.length; i++) { if (argv[i] === "--snapshot" || argv[i] === "--mock") { const [n, f] = argv[i + 1].split("="); (argv[i++] === "--mock" ? mocks : snaps).push([n, f]); } else ids.push(argv[i]); }
mkdirSync(OUT, { recursive: true });
const { k, version } = writerKnowledge(), dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
function emit(id: string, specText: string, createdAt: string, raw: string | null, plan: readonly { n: number; id: string }[] | null, from: string) {
  const spec = parseProductSpec(specText), asOf = kst(createdAt);
  const pb = buildProductBook(spec, asOf, version, dims), callName = pb.m.person.callName, product = (PRODUCT_OF[pb.product] ?? pb.product) as ProductPreviewProductType;
  const ids = plan ?? pb.plan;
  const chapters = splitRawChapters(raw ?? mockManuscript(pb.plan)).map(c => ({ n: c.n, id: ids.find(p => p.n === c.n)?.id ?? "", title: c.title, text: readableText(c.text).replace(/\n{3,}/g, "\n\n").trim() }));
  const draft: PaidV1Draft = { version: PAID_V1_DRAFT_VERSION, productType: product, productVersion: PAID_V1_PRODUCT_VERSION,
    title: `${product === "annual_fortune" && spec.year ? `${spec.year} ` : ""}${PRODUCT_TITLE[product]}${callName ? ` · ${callName}님` : ""}`, callName, sheet: pb.sheet, facts: pb.facts, chapters };
  const reportId = `local-${id}`;
  const snap = createPaidV1Snapshot({ reportId, createdAtIso: createdAt, draft, evidence: { format: PAID_BOOK_FORMAT, productType: product, reportId, generatedAt: createdAt, fixture: { from, spec: specText, asOf } } });
  writeFileSync(join(OUT, `${id}.json`), `${JSON.stringify(snap, null, 1)}\n`);
  console.log(`썼음 ${id} · ${product} · ${specText} · 장 ${chapters.length} · 결과지 ${pb.sheet.length}줄 · 사실 ${pb.facts.length}줄`);
}
for (const id of ids) {
  const raw = JSON.parse(readFileSync(join(BOOKS, `${id}.json`), "utf8")) as { product: string; createdAt: string; raw: string; plan: { n: number; id: string }[] };
  emit(id, specOf(id), raw.createdAt, raw.raw, raw.plan, `.cache/paid/books/${id}.json`);
}
for (const [name, specText] of mocks) emit(name, specText, new Date().toISOString(), null, null, "대역 작가(tools/paid/run.ts mockManuscript, 호출 0)");
for (const [name, file] of snaps) { copyFileSync(file, join(OUT, `${name}.json`)); console.log(`옮김 ${name} ← ${file}`); }
