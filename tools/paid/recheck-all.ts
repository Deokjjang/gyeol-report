/**
 * 저장된 원고 전부(r1~r5 종합 · c1~ 상품 · e1~ 원가 회차)를 지금 검사 코드로 다시 본다(호출 0). 원문 · 카드 · 판정 · 계획은 저장된 그대로, 검사만 지금 코드.
 *   NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/recheck-all.ts <보고 폴더> [--dump <json>] [--before <json>] [--guidance <json>]
 * --guidance: 책마다 그 책이 받은 지침 원문 { bookId: { system, directives } } — C36(지침 · 노트 되풀이)을 본다. 없으면 책 옆 <bookId>.system.txt(run.ts가 남김), 둘 다 없으면 C36은 안 본다.
 * --dump: 책마다 검사 결과(byId · 후보 줄)를 JSON으로 남긴다 — 고치기 전 코드로 떠 두고, 고친 뒤 --before로 나란히 본다.
 * --snapshot <id>=<json>@<표준 인물>(여러 번, P3-8): 발행본(로컬 DB paid_report_snapshots.snapshot_json을 뜬 json)도 같은 셈으로 본다 — 원문 · 카드 · 판정 · 계획은 evidencePacket 그대로,
 *   재료 바탕은 같은 생년월일 · 측정의 표준 인물, 지침 원문은 발행본 판(versions.prompt)의 지침(+ 상품 덧붙임).
 * 문체 횟수(「결이 뚜렷」 · 궁위 나열 · 겹침 문장 · 해명)와 해 볼 것 근거는 지금 textChecks에 그 함수가 있을 때만 센다(원문 글자 수라 전후가 같다).
 * 쓰기: ~/Desktop/gyeol-review/paid-01/<보고 폴더>/recheck.md
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { loadKnowledge } from "@/lib/brief/knowledge";
import { assemblePerson, type PersonMaterial } from "@/lib/paid/assemble";
import { checkBook, parseManuscript } from "@/lib/paid/check";
import type { ChapterPlan } from "@/lib/paid/edit";
import { findPerson } from "@/lib/paid/people";
import { PAID_GUIDES, PAYLOAD_DIRECTIVES, type PaidGuide } from "@/lib/paid/prompt";
import { buildProductBook, parseProductSpec } from "@/lib/paid/products/books";
import * as T from "@/lib/paid/textChecks";
import { writerKnowledge } from "@/lib/writer/publish";
import { ROOT } from "../llm/env";

const argv = process.argv.slice(2), arg = (k: string) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : null);
const OUT = join(homedir(), "Desktop", "gyeol-review", "paid-01", argv[0] && !argv[0].startsWith("--") ? argv[0] : "recheck"), BOOKS = join(ROOT, ".cache/paid/books");
const code = execFileSync("git", ["rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim() + (execFileSync("git", ["status", "--porcelain", "src/lib/paid"], { encoding: "utf8" }).trim() ? "+고침" : "");
const k = loadKnowledge(), dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
/** 저장된 책 id → 상품 명세(products/books.ts specSlug의 거꾸로). 종합(r 회차 · --book)은 null. */
const specOf = (bookId: string): string | null => {
  const s = bookId.replace(/^[rce]\d+-/, "");
  let m = /^compat-(\w+)-([A-Z]\d[a-z0-9]*)x([A-Z]\d[a-z0-9]*)-(A|B)$/.exec(s); if (m) return `compat-${m[1]}:${m[2]}:${m[3]}:${m[4]}`;
  m = /^annual-([A-Z]\d[a-z0-9]*)-(\d{4})$/.exec(s); if (m) return `annual:${m[1]}:${m[2]}`;
  m = /^(career|love|major|comprehensive)-([A-Z]\d[a-z0-9]*)$/.exec(s); return m ? `${m[1]}:${m[2]}` : null;
};
type Dump = Record<string, { byId: Record<string, number>; flags: { id: string; chapter: number; detail: string }[] }>;
const dump: Dump = {}, now: { id: string; byId: Record<string, number>; flags: { id: string; chapter: number; detail: string }[]; extra: Record<string, string> }[] = [];
const files = readdirSync(BOOKS).filter(f => /^([rce]\d+)-.+\.json$/.test(f) && !f.endsWith(".recheck.json")).sort();
// 해 볼 것 근거 — 옛 대조(S5-C3 보고 거들기): 장 안 마지막 권하는 문장에 근거 말이 있는지만.
const oldTry = (text: string) => { const adv = text.split(T.SENTENCE_SPLIT).filter(x => /(세요|보세요|해 봐요|두세요)[.!]?$/.test(x.trim())), last = adv[adv.length - 1] ?? ""; return Boolean(last) && T.BASIS_WORD.test(last); };
const fx = T as unknown as Record<string, unknown>;
const limitCounts = fx.limitCounts as undefined | ((raw: string) => Record<string, number>);
const tryLinked = fx.tryLinked as undefined | ((chapterRaw: string) => boolean | null);
const GUIDE = arg("--guidance") ? (JSON.parse(readFileSync(arg("--guidance")!, "utf8")) as Record<string, { system: string; directives: readonly string[] }>) : null;
type Entry = { id: string; raw: string; m: PersonMaterial; plan: ChapterPlan[]; g: { system: string; directives: readonly string[] } | null };
const entries: Entry[] = [];
for (const f of files) {
  const b = JSON.parse(readFileSync(join(BOOKS, f), "utf8"));
  if (b.usage?.requestId === "dry") continue;
  const id = String(b.bookId), spec = specOf(id);
  const base: PersonMaterial = spec && !spec.startsWith("comprehensive") ? buildProductBook(parseProductSpec(spec), String(b.createdAt ?? "2026-12-02").slice(0, 10), writerKnowledge().version, dims).m
    : assemblePerson(findPerson(b.person.id)!, String(b.createdAt ?? "2026-11-30").slice(0, 10), b.versions.knowledge);
  const g = GUIDE?.[id] ?? (existsSync(join(BOOKS, `${id}.system.txt`)) ? { system: readFileSync(join(BOOKS, `${id}.system.txt`), "utf8"), directives: PAYLOAD_DIRECTIVES } : null);
  entries.push({ id, raw: b.raw, m: { ...base, cards: b.cards, judgements: b.judgements }, plan: b.plan as ChapterPlan[], g });
}
for (const s of argv.flatMap((a, i) => (a === "--snapshot" ? [argv[i + 1]] : []))) {
  const mm = /^([\w-]+)=(.+)@([A-Z]\d[a-z0-9]*)$/.exec(s); if (!mm) throw new Error(`--snapshot <id>=<json>@<표준 인물>: ${s}`);
  const ev = JSON.parse(readFileSync(mm[2], "utf8")).evidencePacket as { raw: string; asOf: string; plan: ChapterPlan[]; cards: PersonMaterial["cards"]; judgements: PersonMaterial["judgements"]; spec: { kind: string }; versions: { prompt: string } };
  const guide = (Object.keys(PAID_GUIDES) as PaidGuide[]).find(k2 => PAID_GUIDES[k2].version === ev.versions.prompt);
  if (!guide || ev.spec.kind !== "comprehensive") throw new Error(`--snapshot: 종합 · 아는 지침 판만(${ev.spec.kind} · ${ev.versions.prompt})`);
  const pb = buildProductBook(parseProductSpec(`comprehensive:${mm[3]}`), ev.asOf, writerKnowledge().version, dims, undefined, guide);
  entries.push({ id: mm[1], raw: ev.raw, m: { ...pb.m, cards: ev.cards, judgements: ev.judgements }, plan: ev.plan, g: { system: pb.input.system, directives: PAYLOAD_DIRECTIVES } });
}
for (const { id, raw, m, plan, g } of entries) {
  const b = { raw };
  const c = checkBook(b.raw, m, plan, g ? { guidance: T.guidanceSources(g.system, plan, g.directives) } : {});
  dump[id] = { byId: c.byId, flags: c.flags.map(x => ({ id: x.id, chapter: x.chapter, detail: x.detail.slice(0, 220) })) };
  const extra: Record<string, string> = {};
  const units = plan.map((p, i) => ({ p, ch: parseManuscript(b.raw)[i] })).filter(x => /^(month|year)-/.test(x.p.id) && x.ch);
  if (units.length) {
    const secs = b.raw.split(/\n(?=## \d+\. )/);
    const rawOf = (n: number) => secs.find((s: string) => s.startsWith(`## ${n}. `)) ?? "";
    extra.tryOld = `${units.filter(u => oldTry(u.ch.paragraphs.map(x => x.text).join(" "))).length}/${units.length}`;
    if (tryLinked) extra.tryNew = `${units.filter(u => tryLinked(rawOf(u.ch.n))).length}/${units.length}`;
  }
  if (limitCounts) for (const [kk, v] of Object.entries(limitCounts(b.raw))) extra[kk] = String(v);
  now.push({ id, byId: c.byId, flags: dump[id].flags, extra });
}
const dumpPath = arg("--dump");
if (dumpPath) { writeFileSync(dumpPath, JSON.stringify({ code, books: dump }, null, 1)); console.log(`떠 둠: ${dumpPath} (${Object.keys(dump).length}권, 검사 코드 ${code})`); }
const beforePath = arg("--before");
if (beforePath && existsSync(beforePath)) {
  const before = JSON.parse(readFileSync(beforePath, "utf8")) as { code: string; books: Dump };
  const IDS = (arg("--ids") ?? "C2,C6,C11,C22,C29,C32,C33,C34").split(",");
  const LIM = ["결이 뚜렷", "궁위 나열", "겹침 문장", "해명"];
  const tot: Record<string, [number, number]> = {};
  const rows = now.map(x => {
    const bb = before.books[x.id]?.byId ?? {};
    const cells = IDS.map(id => { const a = bb[id] ?? 0, z = x.byId[id] ?? 0; tot[id] = [(tot[id]?.[0] ?? 0) + a, (tot[id]?.[1] ?? 0) + z]; return a === z ? String(z) : `${a} → ${z}`; });
    const sumB = Object.values(bb).reduce((a, n) => a + n, 0), sumA = Object.values(x.byId).reduce((a, n) => a + n, 0);
    tot.all = [(tot.all?.[0] ?? 0) + sumB, (tot.all?.[1] ?? 0) + sumA];
    return `| ${x.id} | ${cells.join(" | ")} | ${LIM.map(l => x.extra[l] ?? "—").join(" | ")} | ${x.extra.tryOld ? `${x.extra.tryOld} → ${x.extra.tryNew ?? "—"}` : "—"} | ${sumB} → ${sumA} |`;
  });
  // C6 · C22 · C32 · C2 · C33 · C34 후보 줄이 바뀐 것(전에만 · 후에만)
  const diff: string[] = [];
  for (const x of now) {
    const bf = before.books[x.id]?.flags ?? [], key = (f: { id: string; chapter: number; detail: string }) => `${f.id}|${f.chapter}|${f.detail}`;
    const bs = new Set(bf.map(key)), as = new Set(x.flags.map(key));
    for (const f of bf.filter(y => ["C2", "C6", "C22", "C32"].includes(y.id) && !as.has(key(y)))) diff.push(`| ${x.id} | ${f.id} | ${f.chapter}장 | 빠짐 | ${f.detail.replace(/\|/g, "/").slice(0, 150)} |`);
    for (const f of x.flags.filter(y => ["C2", "C6", "C22", "C32", "C33", "C34", "C24", "C35", "C36"].includes(y.id) && !bs.has(key(y)))) diff.push(`| ${x.id} | ${f.id} | ${f.chapter}장 | 새로 | ${f.detail.replace(/\|/g, "/").slice(0, 150)} |`);
  }
  const L = [`# 다시 검사 — 저장된 원고 전부 (호출 0)`, "", `저장된 원문 · 카드 · 판정 · 계획 그대로. 전 = 검사 코드 ${before.code}, 후 = ${code}. 숫자 하나면 전후가 같다.`, "",
    "- 문체 횟수(「결이 뚜렷」 · 궁위 나열 · 겹침 문장 · 해명)는 원문 글자 수라 전후가 같다 — 책 전체 상한(3 · 1 · 1 · 1)을 넘으면 C33 후보.",
    "- 해 볼 것 근거: 옛 대조(장 안 마지막 권하는 문장에 근거 말) → 새 대조(해 볼 것 절 전체가 같은 장의 근거 말에 이어짐). 달 · 해 장이 있는 책만.", "",
    `| 책 | ${IDS.join(" | ")} | ${LIM.join(" | ")} | 해 볼 것 근거 | 후보 합계 |`, `| --- | ${[...IDS, ...LIM].map(() => "---").join(" | ")} | --- | --- |`, ...rows,
    `| **합계** | ${IDS.map(id => `${tot[id][0]} → ${tot[id][1]}`).join(" | ")} | ${LIM.map(() => "").join(" | ")} |  | ${tot.all[0]} → ${tot.all[1]} |`, "",
    "## 바뀐 후보 줄(C2 · C6 · C22 · C32 빠짐 · 새로, C24 · C33 · C34 · C35 · C36 새로)", "", "| 책 | 검사 | 장 | 전후 | 내용 |", "| --- | --- | --- | --- | --- |", ...diff, ""];
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, "recheck.md"), L.join("\n"));
  console.log(L.slice(0, rows.length + 10).join("\n"));
}
