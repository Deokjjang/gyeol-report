/**
 * MAT-3.1 7 — 시안 두 권(유나 P1 · 민재 P2 2027) + 7장 표본 둘의 칸 글 검사(호출 0). 화면이 읽는 .cache/paid/v2/mat31-*.json을 본다.
 *  책: annualCheck.checkAnnualBook(칸 검사 · 사실 대조 · 4층 + 소망 약속 · 책 안 규칙 · 고객 글 분리) + 브리프 검사(briefProblems) 0, 분량 6,000자 이하(INT-2: 3장 빼고 — 3장은 따로 적음), 두 책 같은 문장 0(비슷한 문장은 목록만).
 *  표본(7장 글만): 민재 돈(조용) 소망 · 위기 한 줄 — 같은 검사를 7장 칸에만 돌린다. 위기 표본은 칸이 null(고정 안내 글)이어야 한다.
 * 문제 글에는 고객의 한 줄을 적지 않는다(annualCheck). 이 도구도 한 줄을 출력하지 않는다.
 * INT-1: 해석 원칙 검사(interpRules — 오류 · 경고)를 책마다 따로 찍는다. 관문이 아니다(위 문제 수에 섞지 않음). 기준선 파일은 tools/paid/int1-baseline.ts.
 * LAY-1: 해석 검사는 화면 차례(sections annualOrderOf(view))로 본다 — 화면이 그리지 않는 칸(TOP 3 밖 운 한 줄 · 1장 결론 줄 둘)은 보지 않는다.
 * INT-2: 자미 값(MAT31_BOOKS.*.ziwei — 발행 때 고정)을 화면 · 사실 대조(규칙 6)에 넘긴다. 시간 모름 시안 P1t0도 찍는다(칸 파일이 있으면).
 * INT-5: 성향 렌즈(LENS_FILES — 발행 때 고정)를 화면에 넘기고, 검사에 how(렌즈 + 화면과 같은 how.ts 계획)를 넘긴다(성향 칸 · 규칙 11 · 근거 둘 · persona_mismatch · 기록 없음 빈말).
 *  「기록 없음 · MBTI 없음」 갈래 표본 P1x도 찍는다(칸 파일이 있으면). 10장 쓰는 법 · 12장 결합 쌍 칸(use.* · line.how · line.star — 새 칸)은 6,000자 상한 밖에서 따로 센다(상한 · 범위 그대로).
 * 실행: NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/v2-mat31-check.ts [--out <md 경로>]
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { checkAnnualBook } from "@/lib/paid/v2/annualCheck";
import type { AnnualSlots } from "@/lib/paid/v2/annualSlots";
import { briefProblems } from "@/lib/paid/v2/annualBrief";
import { crossBook, principleExempt } from "@/lib/paid/v2/bookRules";
import { computeFortune, fortuneInputOf } from "@/lib/paid/v2/fortune";
import { buildAnnualView, natalOf, type AnnualBookLike } from "@/lib/paid/v2/annualView";
import { annualFixedTexts } from "@/lib/paid/v2/interpRules";
import { annualOrderOf } from "@/lib/paid/v2/sections";
import { isCrossPath } from "@/lib/paid/v2/cross";
import type { TarotDraw } from "@/lib/paid/v2/tarot";
import { briefOfFixture, lensOfFixture, MAT31_BOOKS, readAnnualInput, readMyeongri, readSafetyNetInput, readSlots, readZiwei } from "./v2-brief";

export const MAT31_MAX_CHARS = 6000;
/** INT-3 2장 해석 사슬 칸(상한 밖 — 따로 셈). */
export const CHAIN_PATH = /^flow\.(steps|bridge)\./;
/** INT-5 새 칸(10장 쓰는 법 · 12장 결합 쌍 — 상한 밖 · 따로 셈). 3장 「네 별 × 내 결」(ziwei.stars.*.mine)은 3장 글자에 든다(3장은 이미 상한 밖). */
export const HOW_NEW_PATH = /^(use\.|line\.(how|star)$)/;
/** 7장 표본(책 말고 7장 글만): 입력 · 7장 칸(위기는 null). 책 · 카드는 그 사람 책을 쓴다. */
export const MAT31_SAMPLES = {
  quiet: { person: "P2", input: ".cache/paid/v2/mat31-sample-P2-quiet-input.json", slots: ".cache/paid/v2/mat31-sample-P2-quiet-slots.json" },
  crisis: { person: "P1", input: ".cache/paid/v2/mat31-sample-P1-crisis-input.json", slots: ".cache/paid/v2/mat31-sample-P1-crisis-slots.json" },
} as const;

const readJson = <X>(p: string): X => JSON.parse(readFileSync(p, "utf8")) as X;
function load(person: keyof typeof MAT31_BOOKS) {
  const f = MAT31_BOOKS[person], book = readJson<AnnualBookLike>(f.book);
  return { book, tarot: readJson<TarotDraw>(f.tarot), fortune: computeFortune(fortuneInputOf(natalOf(book.draft.sheet), 2027)), callName: book.draft.callName, ziwei: readZiwei(f.ziwei), myeongri: readMyeongri(f.myeongri), lens: lensOfFixture(person, book) };
}

export function mat31Book(person: keyof typeof MAT31_BOOKS) {
  const b = load(person), input = readAnnualInput(MAT31_BOOKS[person].input), slots = readSlots(MAT31_BOOKS[person].slots);
  const br = briefOfFixture(person, input), view = buildAnnualView(b.book, slots, b.tarot, input.line, b.ziwei, b.myeongri, b.lens);
  const r = checkAnnualBook({ slots, fortune: b.fortune, tarot: b.tarot, callName: b.callName, input, ziwei: b.ziwei, myeongri: b.myeongri, brief: br, fixed: annualFixedTexts(view), order: annualOrderOf(view), assumed: view.assumed, how: { plan: view.how.plan, lens: b.lens } });
  const brief = briefProblems(br);
  // INT-2: 6,000자 상한은 그 상한을 정할 때 있던 장(판 2.1 — 3장 자미 빼고)에만 그대로 건다. 3장 글자 수는 따로 낸다(판 2.2 전체 분량은 INTERP-01 §3 — R-3에서 경고로 정함).
  // INT-3: 같은 방식으로 2장 해석 사슬 칸(flow.steps.* · flow.bridge — 판 2.1의 flow 신호 문단을 바꾼 새 칸)도 상한 밖에 두고 따로 낸다(상한은 그대로 — 글을 자르는 장치가 아님).
  // INT-4: 1장 · 5장 결합 칸(glance.cross · areas.<id>.cross — cross.ts 판정이 있을 때만 서는 새 칸)도 같은 까닭으로 상한 밖에 두고 따로 낸다(상한은 그대로).
  const charsOf = (pre: RegExp | ((p: string) => boolean)) => [...r.texts.filter(t => typeof pre === "function" ? pre(t.path) : pre.test(t.path)).map(t => t.text.replace(/\*\*|__/g, "")).join("")].length;
  // INT-5: 10장 쓰는 법 · 12장 결합 쌍 칸(HOW_NEW_PATH)도 같은 까닭으로 상한 밖에 두고 따로 낸다(옛 해 볼 것 tip 칸은 없어졌고, 상한 · 범위는 그대로).
  const zwChars = charsOf(/^ziwei\./), chainChars = charsOf(CHAIN_PATH), crossChars = charsOf(isCrossPath), howChars = charsOf(HOW_NEW_PATH), mineChars = charsOf(/^ziwei\.stars\.[a-z]+\.mine$/);
  const charsV21 = r.chars - zwChars - chainChars - crossChars - howChars;
  // R-2(INTERP-01 §13-7): 6,000자 상한은 글을 자르지 않는 시험 상한 — 경고로 내린다(작가가 분량 지시 없이 쓰므로). 관문 문제 목록에는 넣지 않는다.
  const lengthWarnings = charsV21 > MAT31_MAX_CHARS ? [`분량(2장 사슬 · 3장 · 결합 칸 · 쓰는 법 칸 빼고) ${charsV21}자 > ${MAT31_MAX_CHARS}자(경고)`] : [];
  return { ...r, charsV21, zwChars, chainChars, crossChars, howChars, mineChars, lengthWarnings, problems: r.problems, brief, slots, input, view, lens: b.lens };
}

/** 7장 표본: 표본 칸 파일의 line만 그 사람 책 칸에 넣고, 7장 칸 경로(line.*)의 문제만 본다. */
export function mat31Sample(which: keyof typeof MAT31_SAMPLES) {
  // 위기 표본은 주문서에서 막히는 한 줄 — 책 안 안전망(고정 안내)을 본다(SELECT-03 §1).
  const s = MAT31_SAMPLES[which], b = load(s.person), input = which === "crisis" ? readSafetyNetInput(s.input) : readAnnualInput(s.input);
  const base = readSlots(MAT31_BOOKS[s.person].slots), sample = readJson<Pick<AnnualSlots, "line">>(s.slots);
  const slots: AnnualSlots = { ...base, line: sample.line };
  // INT-5: 표본 입력의 한 줄 영역으로 계획을 다시 짠다(12장 결합 쌍 · 자미 한 문장은 그 영역 몫).
  const view = buildAnnualView(b.book, slots, b.tarot, input.line, b.ziwei, b.myeongri, b.lens);
  const r = checkAnnualBook({ slots, fortune: b.fortune, tarot: b.tarot, callName: b.callName, input, ziwei: b.ziwei, myeongri: b.myeongri, how: { plan: view.how.plan, lens: b.lens } });
  const brief = briefProblems(briefOfFixture(s.person, input));
  return { problems: r.problems.filter(p => p.path === "line" || p.path.startsWith("line.")), brief, line: sample.line, input };
}

function main() {
  const a = process.argv.slice(2), out = a.includes("--out") ? a[a.indexOf("--out") + 1] : null;
  const L: string[] = [];
  const r = { P1: mat31Book("P1"), P2: mat31Book("P2") };
  // INT-2: 시간 모름 시안(유나 − 시간 — P1t0)도 같은 검사(두 책 사이 대조는 P1 · P2만).
  const books: Partial<Record<keyof typeof MAT31_BOOKS, ReturnType<typeof mat31Book>>> = { ...r, ...(existsSync(MAT31_BOOKS.P1t0.slots) ? { P1t0: mat31Book("P1t0") } : {}), ...(existsSync(MAT31_BOOKS.P1x.slots) ? { P1x: mat31Book("P1x") } : {}) };
  for (const p of Object.keys(books) as (keyof typeof MAT31_BOOKS)[]) {
    const x = books[p]!, by = (g: string) => x.problems.filter(q => q.group === g).length;
    L.push(`## ${p} — 글자 ${x.chars}(2장 사슬 · 3장 · 결합 칸 · 쓰는 법 칸 빼고 ${x.charsV21} · 2장 사슬 ${x.chainChars} · 3장 ${x.zwChars}${x.mineChars ? `(그중 네 별 × 내 결 ${x.mineChars})` : ""} · 결합 칸 ${x.crossChars} · 쓰는 법 · 12장 결합 쌍 칸 ${x.howChars}) · 칸 검사 ${by("칸 검사")} · 사실 대조 ${by("사실 대조")} · 4층 ${by("4층")} · 책 안 규칙 ${by("책 안 규칙")} · 고객 글 분리 ${by("고객 글 분리")} · 성향 ${by("성향")} · 브리프 검사 ${x.brief.length}`, "");
    for (const q of x.problems) L.push(`- ${q.group} · ${q.path} · ${q.why}${q.sentence ? ` | ${q.sentence}` : ""}`);
    for (const w of x.lengthWarnings) L.push(`- 경고 · (책) · ${w}`);
    for (const q of x.brief) L.push(`- 브리프 · ${q.kind} · ${q.path} · ${q.detail}`);
    const ip = x.interp.problems, g = (k: string) => ip.filter(q => q.grade === k).length;
    const groups = [...new Set(ip.map(q => q.group))].map(k => `${k} ${ip.filter(q => q.group === k).length}`).join(" · ");
    L.push("", `### ${p} 해석 원칙(INT-1 — 기준선, 관문 아님) — 오류 ${g("오류")} · 경고 ${g("경고")}${groups ? ` (${groups})` : ""}`, "");
    L.push("");
  }
  // INT-3: 사전 원리 한 줄(같은 절에 「당신에게는」이 있을 때)은 두 책 같은 문장에서 뺀다(bookRules principleExempt).
  const cb = crossBook(r.P1.texts, r.P2.texts, { a: principleExempt(r.P1.slots, r.P1.view.callName), b: principleExempt(r.P2.slots, r.P2.view.callName) });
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
