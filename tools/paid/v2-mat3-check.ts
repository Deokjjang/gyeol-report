/**
 * MAT-3 5 — 시안 두 권(유나 P1 · 민재 P2 2027)의 칸 글 검사(호출 0). 화면이 읽는 .cache/paid/v2/mat3-annual-P{1,2}-2027-slots.json을 본다.
 *  ① 기존 칸 검사: 길이 · 시안 설명 말 · 예언 금지(운명 카드 이름은 뺌 — claimsCheck.checkProphecyExceptTarot) · 달 카드 되풀이
 *  ② 사실 대조(claimsCheck) 0 · ③ 4층(materialsCheck layer4Hits — 입력 연애 상태 전제 포함) 0 · ④ 책 안 규칙(bookRules · SELECT §4) 0
 *  ⑤ 두 책 사이 같은 문장 0(고정 글 빼고) · 비슷한 문장(바이그램 다이스 0.6 이상) 목록
 * 리듬(그림 · 결론 · 해설 차례)은 화면 마크업을 보는 시험(annual.test)이 본다.
 * 실행: NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/v2-mat3-check.ts [--out <md 경로>]
 */
import { readFileSync, writeFileSync } from "node:fs";
import { annualTexts, checkAnnualDraftWords, checkAnnualLengths, checkMonthRepeat, type AnnualSlots } from "@/lib/paid/v2/annualSlots";
import { checkClaims, checkProphecyExceptTarot } from "@/lib/paid/v2/claimsCheck";
import { checkBookRules, crossBook, FIXED_TEXT } from "@/lib/paid/v2/bookRules";
import { layer4Hits } from "@/lib/paid/v2/materialsCheck";
import { computeFortune, fortuneInputOf } from "@/lib/paid/v2/fortune";
import { natalOf, type AnnualBookLike } from "@/lib/paid/v2/annualView";
import type { TarotDraw } from "@/lib/paid/v2/tarot";
import { MAT3_BOOKS } from "./v2-brief";

const SITUATION = { P1: { love: "single" }, P2: { love: "married" } } as const;

export function loadMat3(person: keyof typeof MAT3_BOOKS) {
  const f = MAT3_BOOKS[person];
  const book = JSON.parse(readFileSync(f.book, "utf8")) as AnnualBookLike;
  const slots = JSON.parse(readFileSync(f.slots, "utf8")) as AnnualSlots;
  const tarot = JSON.parse(readFileSync(f.tarot, "utf8")) as TarotDraw;
  const fortune = computeFortune(fortuneInputOf(natalOf(book.draft.sheet), 2027));
  return { book, slots, tarot, fortune, callName: book.draft.callName, texts: annualTexts(slots) };
}

export function mat3Problems(person: keyof typeof MAT3_BOOKS) {
  const b = loadMat3(person);
  const slot = [...checkAnnualLengths(b.slots), ...checkAnnualDraftWords(b.slots), ...checkProphecyExceptTarot(annualTexts(b.slots), b.callName), ...checkMonthRepeat(b.slots.months.cards)].map(p => `${p.field} ${p.why}`);
  const claims = checkClaims(b.texts, { fortune: b.fortune, tarot: b.tarot }).map(p => `${p.rule} · ${p.path} · ${p.why} | ${p.sentence}`);
  const layer4 = b.texts.filter(t => !FIXED_TEXT.test(t.path)).flatMap(t => layer4Hits(t.text, { relationship: SITUATION[person].love }).map(h => `${h.rule} · ${t.path} · ${h.why}`));
  const rules = checkBookRules(b.texts).map(p => `${p.rule} · ${p.path} · ${p.why} | ${p.sentence}`);
  const chars = [...b.texts.filter(t => !FIXED_TEXT.test(t.path)).map(t => t.text.replace(/\*\*/g, "")).join("")].length;
  return { slot, claims, layer4, rules, chars, texts: b.texts };
}

function main() {
  const a = process.argv.slice(2), out = a.includes("--out") ? a[a.indexOf("--out") + 1] : null;
  const L: string[] = [];
  const r = { P1: mat3Problems("P1"), P2: mat3Problems("P2") };
  for (const p of ["P1", "P2"] as const) {
    const x = r[p];
    L.push(`## ${p} — 글자 ${x.chars} · 칸 검사 ${x.slot.length} · 사실 대조 ${x.claims.length} · 4층 ${x.layer4.length} · 책 안 규칙 ${x.rules.length}`, "");
    for (const [k, v] of [["칸 검사", x.slot], ["사실 대조", x.claims], ["4층", x.layer4], ["책 안 규칙", x.rules]] as const) for (const s of v) L.push(`- ${k} · ${s}`);
    L.push("");
  }
  const cb = crossBook(r.P1.texts, r.P2.texts);
  L.push(`## 두 책 사이 — 같은 문장 ${cb.same.length} · 비슷한 문장(0.6 이상) ${cb.similar.length}`, "");
  for (const s of cb.same) L.push(`- 같은 문장 · ${s.path} · ${s.why} | ${s.sentence}`);
  if (cb.similar.length) L.push("", "| 다이스 | 유나(P1) | 민재(P2) |", "| --- | --- | --- |", ...cb.similar.map(s => `| ${s.score.toFixed(2)} | \`${s.pathA}\` ${s.a} | \`${s.pathB}\` ${s.b} |`));
  L.push("");
  if (out) writeFileSync(out, L.join("\n"));
  console.log(L.join("\n"));
}
if (process.argv[1]?.endsWith("v2-mat3-check.ts")) main();
