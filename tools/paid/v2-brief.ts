/**
 * MAT-3 2 · 5 — 신년운 시안 책의 브리프를 만든다(호출 0 · 결정론). 고정 자료(reader-fixtures 책) + 상황 + 저장된 운명 카드 → src/lib/paid/v2/annualBrief.ts.
 * 출력: <out>.json(R-2 작가가 받을 꼴) · <out>.md(검수용 — 칸마다 고른 단위 id · 글 · 까닭).
 * 실행: NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/v2-brief.ts --person P1|P2 --job employee --love single --out <경로(확장자 없이)>
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { buildAnnualBrief, briefProblems, type AnnualBrief, type BriefJob, type BriefLove } from "@/lib/paid/v2/annualBrief";
import { computeFortune, fortuneInputOf } from "@/lib/paid/v2/fortune";
import { measureOf, natalOf, type AnnualBookLike } from "@/lib/paid/v2/annualView";
import { isTarotDraw, type TarotDraw } from "@/lib/paid/v2/tarot";

/** 시안 두 권(SELECT §6): 유나 = R-1.3 고정 자료 · 운명 카드(XV 악마), 민재 = 기존 신년운 고정 자료(c3) · MAT-3에서 한 번 뽑은 카드. */
export const MAT3_BOOKS = {
  P1: { book: ".cache/paid/reader/r13-annual-P1-2027.json", tarot: ".cache/paid/v2/r13-annual-P1-2027-tarot.json", slots: ".cache/paid/v2/mat3-annual-P1-2027-slots.json" },
  P2: { book: ".cache/paid/reader/c3-annual-P2-2027.json", tarot: ".cache/paid/v2/mat3-annual-P2-2027-tarot.json", slots: ".cache/paid/v2/mat3-annual-P2-2027-slots.json" },
} as const;

export function briefOfFixture(person: keyof typeof MAT3_BOOKS, job: BriefJob | null, love: BriefLove | null): AnnualBrief {
  const f = MAT3_BOOKS[person];
  const book = JSON.parse(readFileSync(f.book, "utf8")) as AnnualBookLike;
  const tarot = JSON.parse(readFileSync(f.tarot, "utf8")) as TarotDraw;
  if (!isTarotDraw(tarot)) throw new Error(`운명 카드 꼴이 아님: ${f.tarot}`);
  const spec = book.evidencePacket.fixture?.spec ?? `annual:${person}:2027`, year = Number(/:(\d{4})$/.exec(spec)?.[1]);
  const natal = natalOf(book.draft.sheet);
  return buildAnnualBrief({ key: spec, callName: book.draft.callName, fortune: computeFortune(fortuneInputOf(natal, year)), situation: { job, love }, measure: measureOf(book.draft.sheet), tarot });
}

export function briefMarkdown(br: AnnualBrief): string {
  const c = br.calc, L: string[] = [];
  L.push(`# 브리프 ${br.key} — ${br.callName} · ${br.situation.label}`, "", `- 판 ${br.version} · 씨앗 ${br.seed} · 세운 ${c.year} ${c.ganjiKo}(${c.ganji}) · ${c.term}부터 · 천간 ${c.stemGod} · 지지 본기 ${c.branchGod}`, "");
  L.push("## 1층 계산 값", "", `- 들어오는 운: ${c.lucks.map(l => `${l.name}(${l.basis}) ${l.level} ${l.n}점`).join(" · ")}`, `- TOP 3: ${c.top.map(l => `${l.name} ${l.level}`).join(" · ")}`,
    `- 가장 좋은 달: ${c.best.join(" · ") || "없음"} · 쉬어 갈 달: ${c.rest.join(" · ") || "없음"}`, `- 세운 신호: ${c.yearSignals.join(" / ")}`, "", "| 영역 | 세기 | 점수 | 좋은 달 | 운 | 신호 |", "| --- | --- | --- | --- | --- | --- |",
    ...c.areas.map(a => `| ${a.name} | ${a.level} | ${a.n} | ${a.bestLabel} ${a.bestMonths.join(" · ") || "없음"} | ${a.lucks.join(" · ")} | ${a.signals.join(" / ")} |`), "",
    "| 달 | 절기 · 간지 | 운(세기) | 좋은/쉬어 갈 | 영역 세기(일 · 돈 · 사랑 · 사람 · 컨디션 · 변화) |", "| --- | --- | --- | --- | --- |",
    ...c.months.map(m => `| ${m.label}${m.best ? " ★좋은 달" : ""}${m.restMonth ? " ☾쉬어 갈 달" : ""} | ${m.term} · ${m.ganjiKo} | ${m.lucks.map(l => `${l.name} ${l.level}`).join(" · ")} | ${m.good}/${m.rest} | ${Object.values(m.areas).join(" · ")} |`), "",
    `- 6장 성향: ${c.traits.map(t => `${t.name} ${t.me}%(${t.desc}) · ${t.from}`).join(" / ")}`, `- 운명 카드: ${c.tarot.roman} ${c.tarot.ko} · ${c.tarot.en} · ${c.tarot.reversed ? "역방향" : "정방향"} · ${c.tarot.words.join(" · ")}`, "");
  L.push("## 칸마다 고른 단위", "");
  for (const s of br.slots) {
    L.push(`### ${s.path} — ${s.need}`, "");
    if (!s.units.length) { L.push("- (재료 없음 — 계산 값만)", ""); continue; }
    for (const u of s.units) L.push(`- \`${u.id}\` (${u.kind} · ${u.domain}${u.legacy ? " · 옛 장면" : ""}) ${u.text}`, `  - 까닭: ${u.why.signal} · 순위 ${u.why.rank} · ${u.why.cond} · 같은 순위 후보 ${u.why.ties}`);
    L.push("");
  }
  const probs = briefProblems(br);
  L.push("## 브리프 검사", "", probs.length ? probs.map(p => `- ${p.kind} · ${p.path} · ${p.detail}`).join("\n") : "- 빈 칸 0 · 같은 단위 0 · 조건 어긋남 0 · 쓰는 법 둘 0 · 같은 신호 같은 영역 · 종류 0", "");
  return L.join("\n");
}

function main() {
  const a = process.argv.slice(2), opt = (k: string) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : undefined; };
  const person = (opt("--person") ?? "P1") as keyof typeof MAT3_BOOKS, out = opt("--out");
  if (!out) throw new Error("--out 경로를 주세요");
  const job = (opt("--job") === "none" ? null : opt("--job") ?? null) as BriefJob | null, love = (opt("--love") === "none" ? null : opt("--love") ?? null) as BriefLove | null;
  const br = briefOfFixture(person, job, love);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(`${out}.json`, JSON.stringify(br, null, 1) + "\n");
  writeFileSync(`${out}.md`, briefMarkdown(br));
  const probs = briefProblems(br);
  console.log(`${br.key} ${br.situation.label}: 칸 ${br.slots.length} · 단위 ${br.slots.reduce((n, s) => n + s.units.length, 0)} · 옛 장면 ${br.slots.flatMap(s => s.units).filter(u => u.legacy).length} · 문제 ${probs.length}`);
  for (const p of probs) console.log(`  ${p.kind} ${p.path} ${p.detail}`);
}
if (process.argv[1]?.endsWith("v2-brief.ts")) main();
