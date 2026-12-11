/**
 * INT-2 6 · 2 — 재료 미리보기 · 자미 사전 빈칸 감사(호출 0). 보고서 폴더에 md를 쓴다.
 *  brief: 사람마다(P1 유나 · P2 민재 · P1t0 유나 − 출생 시간) 장마다 칸 경로 · 재료 id · 출처 · 문장(브리프가 고른 단위 그대로 — tools/paid/v2-brief.ts briefOfFixture).
 *    출처: ZW = 자미 사전(zw:* → knowledge-v5/ziwei 원문 · int2:* → src/data/paid/v2/ziwei/principle.json 보충 — 고쳐 쓴 문장은 원문 id), KV5 = knowledge-v5(옛 장면),
 *    그 밖 줄 = src/data/paid/v2/<줄>-*.json.
 *  audit: 丁年 사화 4 · 주성 14 · 궁 12 + 신궁 + 보충 규칙 — 꼴(§5.2 용어 → 쉬운 뜻 → 왜 → 당신에게는 → 그래서 보이는 모습) 칸마다 채움 · 보충 여부,
 *    마무리 재료로 뺀 시키는 문장(이번에 고르지 않음) · 꼴에 못 넣은 원문 문장(까닭) · 별 × 궁 칸 모습 수.
 * 실행: NODE_PATH=tools/llm/shim pnpm exec tsx --import ./tools/paid/server-only-stub.mjs tools/paid/int2-preview.ts brief --out <폴더>
 *       NODE_PATH=tools/llm/shim pnpm exec tsx --import ./tools/paid/server-only-stub.mjs tools/paid/int2-preview.ts audit --out <파일.md>
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { briefProblems, type AnnualBrief, type BriefUnit } from "@/lib/paid/v2/annualBrief";
import { ANNUAL_CHAPTERS, annualChapterOf } from "@/lib/paid/v2/sections";
import { adviceHits, PRINCIPLE_STEP_KO, PRINCIPLE_STEPS } from "@/lib/paid/v2/principle";
import { ZIWEI_DICT_VERSION, ZIWEI_SUPPLEMENT_FILE, ziweiAudit, ziweiDict, ziweiSupplement } from "@/lib/paid/v2/ziweiDict";
import { prescriptionHits } from "@/lib/paid/v2/interpRules";
import { briefOfFixture, MAT31_BOOKS } from "./v2-brief";

const esc = (t: string) => t.replace(/\|/g, "\\|").replace(/\n/g, " ");

/** 보충 파일의 id → 원문 id(from) — 고쳐 쓴 문장의 출처. */
function suppFrom(): Map<string, string> {
  const s = ziweiSupplement(), out = new Map<string, string>();
  for (const e of Object.values(s.entries)) {
    if (e.why?.from) out.set(e.why.id, e.why.from);
    for (const l of e.looks ?? []) if (l.from) out.set(l.id, l.from);
  }
  for (const c of Object.values(s.cells)) for (const l of c.looks ?? []) if (l.from) out.set(l.id, l.from);
  return out;
}

function sourceOf(u: BriefUnit, from: Map<string, string>): string {
  if (u.row === "ZW") {
    const base = u.id.split("#")[0].split("@")[0];
    if (u.id.startsWith("zw:")) return `knowledge-v5/ziwei 원문`;
    const f = from.get(u.id) ?? from.get(base);
    return `보충 ${ZIWEI_SUPPLEMENT_FILE.split("/").pop()}${f ? ` · 원문 ${f}` : ""}`;
  }
  if (u.row === "KV5") return `knowledge-v5${u.legacy ? "(옛 장면)" : ""}`;
  return `src/data/paid/v2/${u.row.toLowerCase()}-*.json${u.legacy ? "(옛 장면)" : ""}`;
}

export function briefPreview(person: keyof typeof MAT31_BOOKS, br: AnnualBrief = briefOfFixture(person)): string {
  const from = suppFrom(), z = br.calc.ziwei, L: string[] = [];
  L.push(`# 재료 미리보기 — ${person} ${br.callName} · ${br.situation.label}`, "",
    `- 브리프 ${br.version} · 자미 사전 ${ZIWEI_DICT_VERSION} · 보충 ${ziweiSupplement().version} · 씨앗 ${br.seed}`,
    `- 자미 값(책에 고정): ${z.year} ${z.stem}${z.branch}년 · 명반 ${z.hasChart ? "있음" : "없음(출생 시간 없음 — 궁 · 명반 낱말 없이)"} · ${z.basis}`,
    `- 네 별: ${z.rows.map(r => `${r.mutagenKo} ${r.starKo}${r.palaceKo ? ` → ${r.palaceKo}(${r.palaceEasy}${r.areaName ? ` · ${r.areaName}` : ""})` : ""}`).join(" / ")}`,
    ...(z.life ? [`- 유년 명궁: ${z.life.palaceKo}(${z.life.easy}) · ${z.life.branch}`] : []),
    ...(z.decadal ? [`- 그해 대한: ${z.decadal.palaceKo} · ${z.decadal.startYear} ~ ${z.decadal.endYear}`] : []),
    `- 브리프 검사: ${briefProblems(br).length}건`, "");
  const byCh = new Map<number | null, typeof br.slots[number][]>();
  for (const s of br.slots) { const n = annualChapterOf(s.path)?.n ?? null; byCh.set(n, [...(byCh.get(n) ?? []), s]); }
  for (const ch of [...ANNUAL_CHAPTERS.filter(c => byCh.has(c.n)).map(c => c.n), ...(byCh.has(null) ? [null] : [])]) {
    const row = ch === null ? null : ANNUAL_CHAPTERS[ch];
    L.push(`## ${row ? `${row.n}장 ${row.name}(${row.section})` : "장 없음(그리지 않는 칸)"}`, "", "| 칸 경로 | 재료 id | 종류 | 출처 | 문장 |", "| --- | --- | --- | --- | --- |");
    for (const s of byCh.get(ch)!) {
      if (!s.units.length) { L.push(`| ${s.path} | — | — | — | (재료 없음 — ${esc(s.need)}) |`); continue; }
      for (const u of s.units) L.push(`| ${s.path} | \`${u.id}\` | ${u.kind} | ${esc(sourceOf(u, from))} | ${esc(u.text)} |`);
    }
    L.push("");
  }
  return L.join("\n");
}

export function gapAuditMarkdown(): string {
  const a = ziweiAudit("丁"), d = ziweiDict(), L: string[] = [];
  const all = [...d.mutagens.values(), ...d.stars.values(), ...d.palaces.values()];
  L.push(`# 자미 원리 사전 빈칸 감사 — ${a.stem}년(INT-2 · INTERP-01 판 2.2 §5.2)`, "",
    `- 사전 ${ZIWEI_DICT_VERSION} · 보충 ${ziweiSupplement().version}(${ZIWEI_SUPPLEMENT_FILE}) · 원문 knowledge-v5/ziwei(읽기만 — 고치지 않음)`,
    `- 그해 사화: ${a.year.map(y => `${y.mutagen} ${y.star}`).join(" · ")}`,
    `- 꼴: ${PRINCIPLE_STEPS.map(x => PRINCIPLE_STEP_KO[x]).join(" → ")} — 그늘(과용 · 그림자) · 마무리 재료(시키는 문장)는 빈칸으로 세지 않는다`,
    `- 항목 없음: ${a.missing.length ? a.missing.join(" · ") : "0"}`,
    `- 빈칸(꼴 다섯 칸 중 비거나 어긋난 칸): ${a.rows.reduce((n, r) => n + r.gaps.length, 0)}칸 / 항목 ${a.rows.length}`,
    `- 별 × 궁 칸: ${a.cells.withLooks}/${a.cells.total}칸에 모습(해요체 · 처방 없음) — 빈 칸 ${a.cells.noLooks.length}`, "");
  L.push("## 항목마다 꼴 칸", "", "| 항목 | 용어 | 쉬운 뜻 | 왜(니다) | 당신에게는(틀) | 모습(해요) | 그늘 | 마무리 재료 | 못 넣은 문장 | 빈칸 |", "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |");
  const mark = (x: { ok: boolean; supplemented: boolean }) => (x.ok ? (x.supplemented ? "보충" : "원문") : "빈칸");
  for (const r of a.rows) L.push(`| ${r.id} | ${mark(r.steps.term)} | ${mark(r.steps.easy)} | ${mark(r.steps.why)} | ${mark(r.steps.forYou)} | ${mark(r.steps.looks)} ${r.counts.looks} | ${r.counts.shade} | ${r.counts.closing} | ${r.counts.left} | ${r.gaps.map(g => `${PRINCIPLE_STEP_KO[g.step]}: ${g.why}`).join(" / ") || "0"} |`);
  L.push("", "## 마무리 재료로 뺀 시키는 문장(이번에 고르지 않음 — 처방 패턴 · 사전 권유 꼴)", "", "| 원문 id | 걸린 꼴 | 문장 |", "| --- | --- | --- |");
  for (const e of all) for (const l of e.closing) L.push(`| \`${l.src}\` | ${[...prescriptionHits(l.text).map(h => h.id), ...adviceHits(l.text)].join(" · ")} | ${esc(l.text)} |`);
  L.push("", "## 꼴에 못 넣은 원문 문장(까닭)", "", "| 원문 id | 까닭 | 문장 |", "| --- | --- | --- |");
  for (const e of all) for (const l of e.left) L.push(`| \`${l.src}\` | ${esc(l.why)} | ${esc(l.text)} |`);
  const s = ziweiSupplement();
  L.push("", `## 보충 · 고쳐 쓴 문장(${ZIWEI_SUPPLEMENT_FILE} — 출처 id)`, "", "| id | 원문 id(from) | 문장 |", "| --- | --- | --- |");
  for (const [k, f] of Object.entries(s.frames)) L.push(`| \`${f.id}\` | — (틀 · ${k}) | ${esc(f.text)} |`);
  for (const r of s.rules) {
    const lines: [string, string][] = [["why", r.why], ["frame", r.frame], ...r.looks.map((l, i): [string, string] => [`looks.${i}`, l])];
    for (const [t, x] of lines) L.push(`| \`${r.id}#${t}\` | — (규칙 · 근거 ${r.basis.join(" · ")}) | ${esc(x)} |`);
  }
  for (const e of Object.values(s.entries)) {
    if (e.why) L.push(`| \`${e.why.id}\` | ${e.why.from || "—"} | ${esc(e.why.text)} |`);
    for (const l of e.looks ?? []) L.push(`| \`${l.id}\` | ${l.from || "—"} | ${esc(l.text)} |`);
  }
  for (const c of Object.values(s.cells)) for (const l of c.looks ?? []) L.push(`| \`${l.id}\` | ${l.from || "—"} | ${esc(l.text)} |`);
  L.push("", `## 별 × 궁 칸 중 모습이 없는 칸(${a.cells.noLooks.length})`, "", a.cells.noLooks.join(" · "), "");
  return L.join("\n");
}

function main() {
  const a = process.argv.slice(2), opt = (k: string) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : undefined; };
  const out = opt("--out");
  if (!out) throw new Error("--out 필요");
  if (a[0] === "brief") {
    mkdirSync(out, { recursive: true });
    for (const p of Object.keys(MAT31_BOOKS) as (keyof typeof MAT31_BOOKS)[]) writeFileSync(join(out, `brief-${p}.md`), briefPreview(p));
    console.log(`brief → ${out}/brief-{${Object.keys(MAT31_BOOKS).join(",")}}.md`);
  } else if (a[0] === "audit") {
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, gapAuditMarkdown());
    console.log(`audit → ${out}`);
  } else throw new Error("brief | audit");
}
if (process.argv[1]?.endsWith("int2-preview.ts")) main();
