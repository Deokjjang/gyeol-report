/**
 * MAT-3.1 7 — 시안 두 권(유나 P1 · 민재 P2 2027) + 7장 표본 둘의 칸 글 검사(호출 0). 화면이 읽는 .cache/paid/v2/mat31-*.json을 본다.
 *  책: annualCheck.checkAnnualBook(칸 검사 · 사실 대조 · 4층 + 소망 약속 · 책 안 규칙 · 고객 글 분리) + 브리프 검사(briefProblems) 0, 분량 6,000자 이하, 두 책 같은 문장 0(비슷한 문장은 목록만).
 *  표본(7장 글만): 민재 돈(조용) 소망 · 위기 한 줄 — 같은 검사를 7장 칸에만 돌린다. 위기 표본은 칸이 null(고정 안내 글)이어야 한다.
 * 문제 글에는 고객의 한 줄을 적지 않는다(annualCheck). 이 도구도 한 줄을 출력하지 않는다.
 * INT-1: 해석 원칙 검사(interpRules — 오류 · 경고)를 책마다 따로 찍는다. 관문이 아니다(위 문제 수에 섞지 않음). 기준선 파일은 tools/paid/int1-baseline.ts.
 * LAY-1: 해석 검사는 화면 차례(sections annualOrderOf(view))로 본다 — 화면이 그리지 않는 칸(TOP 3 밖 운 한 줄 · 1장 결론 줄 둘)은 보지 않는다.
 * 실행: NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/v2-mat31-check.ts [--out <md 경로>]
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { checkAnnualBook, type AnnualCheckProblem } from "@/lib/paid/v2/annualCheck";
import type { AnnualSlots } from "@/lib/paid/v2/annualSlots";
import { briefProblems } from "@/lib/paid/v2/annualBrief";
import { crossBook } from "@/lib/paid/v2/bookRules";
import { computeFortune, fortuneInputOf } from "@/lib/paid/v2/fortune";
import { buildAnnualView, natalOf, type AnnualBookLike } from "@/lib/paid/v2/annualView";
import { annualFixedTexts } from "@/lib/paid/v2/interpRules";
import { annualOrderOf } from "@/lib/paid/v2/sections";
import type { TarotDraw } from "@/lib/paid/v2/tarot";
import { briefOfFixture, MAT31_BOOKS, readAnnualInput, readSafetyNetInput } from "./v2-brief";

export const MAT31_MAX_CHARS = 6000;
/** 7장 표본(책 말고 7장 글만): 입력 · 7장 칸(위기는 null). 책 · 카드는 그 사람 책을 쓴다. */
export const MAT31_SAMPLES = {
  quiet: { person: "P2", input: ".cache/paid/v2/mat31-sample-P2-quiet-input.json", slots: ".cache/paid/v2/mat31-sample-P2-quiet-slots.json" },
  crisis: { person: "P1", input: ".cache/paid/v2/mat31-sample-P1-crisis-input.json", slots: ".cache/paid/v2/mat31-sample-P1-crisis-slots.json" },
} as const;

const readJson = <X>(p: string): X => JSON.parse(readFileSync(p, "utf8")) as X;
function load(person: keyof typeof MAT31_BOOKS) {
  const f = MAT31_BOOKS[person], book = readJson<AnnualBookLike>(f.book);
  return { book, tarot: readJson<TarotDraw>(f.tarot), fortune: computeFortune(fortuneInputOf(natalOf(book.draft.sheet), 2027)), callName: book.draft.callName };
}

export function mat31Book(person: keyof typeof MAT31_BOOKS) {
  const b = load(person), input = readAnnualInput(MAT31_BOOKS[person].input), slots = readJson<AnnualSlots>(MAT31_BOOKS[person].slots);
  const br = briefOfFixture(person, input), view = buildAnnualView(b.book, slots, b.tarot, input.line);
  const r = checkAnnualBook({ slots, fortune: b.fortune, tarot: b.tarot, callName: b.callName, input, brief: br, fixed: annualFixedTexts(view), order: annualOrderOf(view) });
  const brief = briefProblems(br);
  const over = r.chars > MAT31_MAX_CHARS ? [{ group: "칸 검사", path: "(책)", why: `분량 ${r.chars}자 > ${MAT31_MAX_CHARS}자` } as AnnualCheckProblem] : [];
  return { ...r, problems: [...r.problems, ...over], brief, slots, input };
}

/** 7장 표본: 표본 칸 파일의 line만 그 사람 책 칸에 넣고, 7장 칸 경로(line.*)의 문제만 본다. */
export function mat31Sample(which: keyof typeof MAT31_SAMPLES) {
  // 위기 표본은 주문서에서 막히는 한 줄 — 책 안 안전망(고정 안내)을 본다(SELECT-03 §1).
  const s = MAT31_SAMPLES[which], b = load(s.person), input = which === "crisis" ? readSafetyNetInput(s.input) : readAnnualInput(s.input);
  const base = readJson<AnnualSlots>(MAT31_BOOKS[s.person].slots), sample = readJson<Pick<AnnualSlots, "line">>(s.slots);
  const slots: AnnualSlots = { ...base, line: sample.line };
  const r = checkAnnualBook({ slots, fortune: b.fortune, tarot: b.tarot, callName: b.callName, input });
  const brief = briefProblems(briefOfFixture(s.person, input));
  return { problems: r.problems.filter(p => p.path === "line" || p.path.startsWith("line.")), brief, line: sample.line, input };
}

function main() {
  const a = process.argv.slice(2), out = a.includes("--out") ? a[a.indexOf("--out") + 1] : null;
  const L: string[] = [];
  const r = { P1: mat31Book("P1"), P2: mat31Book("P2") };
  for (const p of ["P1", "P2"] as const) {
    const x = r[p], by = (g: string) => x.problems.filter(q => q.group === g).length;
    L.push(`## ${p} — 글자 ${x.chars} · 칸 검사 ${by("칸 검사")} · 사실 대조 ${by("사실 대조")} · 4층 ${by("4층")} · 책 안 규칙 ${by("책 안 규칙")} · 고객 글 분리 ${by("고객 글 분리")} · 브리프 검사 ${x.brief.length}`, "");
    for (const q of x.problems) L.push(`- ${q.group} · ${q.path} · ${q.why}${q.sentence ? ` | ${q.sentence}` : ""}`);
    for (const q of x.brief) L.push(`- 브리프 · ${q.kind} · ${q.path} · ${q.detail}`);
    const ip = x.interp.problems, g = (k: string) => ip.filter(q => q.grade === k).length;
    const groups = [...new Set(ip.map(q => q.group))].map(k => `${k} ${ip.filter(q => q.group === k).length}`).join(" · ");
    L.push("", `### ${p} 해석 원칙(INT-1 — 기준선, 관문 아님) — 오류 ${g("오류")} · 경고 ${g("경고")}${groups ? ` (${groups})` : ""}`, "");
    L.push("");
  }
  const cb = crossBook(r.P1.texts, r.P2.texts);
  L.push(`## 두 책 사이 — 같은 문장 ${cb.same.length} · 비슷한 문장(0.6 이상) ${cb.similar.length}`, "");
  for (const s of cb.same) L.push(`- 같은 문장 · ${s.path} · ${s.why} | ${s.sentence}`);
  if (cb.similar.length) L.push("", "| 다이스 | 유나(P1) | 민재(P2) |", "| --- | --- | --- |", ...cb.similar.map(s => `| ${s.score.toFixed(2)} | \`${s.pathA}\` ${s.a} | \`${s.pathB}\` ${s.b} |`));
  L.push("");
  for (const w of ["quiet", "crisis"] as const) {
    if (!existsSync(MAT31_SAMPLES[w].slots)) { L.push(`## 표본 ${w} — 칸 파일 없음`, ""); continue; }
    const x = mat31Sample(w);
    L.push(`## 표본 ${w} — 7장 문제 ${x.problems.length} · 브리프 검사 ${x.brief.length} · 7장 칸 ${x.line ? "있음" : "null(고정 안내 글)"}`, "");
    for (const q of x.problems) L.push(`- ${q.group} · ${q.path} · ${q.why}${q.sentence ? ` | ${q.sentence}` : ""}`);
    for (const q of x.brief) L.push(`- 브리프 · ${q.kind} · ${q.path} · ${q.detail}`);
    L.push("");
  }
  if (out) writeFileSync(out, L.join("\n"));
  console.log(L.join("\n"));
}
if (process.argv[1]?.endsWith("v2-mat31-check.ts")) main();
