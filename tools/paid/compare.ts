/**
 * paid v1 S4 비교표(호출 0): 회차 책(paid-book-v1) · B0(기존 v5 종합 · P1 · C4) — 숫자만 적는다(원고 품질 자평 없음, 읽기는 원문으로).
 * 공통 문장 검사는 두 형식에 같은 함수를 쓴다: 문장 규칙(sentenceViolation) · 등급 말(exposureHits) · 깨진 · 조각 문장 · 20자 이상 같은 문장 되풀이.
 *   NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/compare.ts r1
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { brokenSentence } from "@/lib/writer/safety/broken";
import { exposureHits } from "@/lib/writer/safety/exposure";
import { fragmentSentence } from "@/lib/writer/safety/p6d";
import { splitSentences } from "@/lib/writer/safety/patterns";
import { sentenceViolation, type SafetyFacts } from "@/lib/writer/safety/sentences";
import { readableText } from "@/lib/paid/check";
import { ROOT } from "../llm/env";

const round = process.argv[2];
if (!round || !/^r\d+$/.test(round)) throw new Error("usage: compare.ts r1");
const OUT = join(homedir(), "Desktop", "gyeol-review", "paid-01");
const BOOKS = join(ROOT, ".cache/paid/books");

type Row = { book: string; person: string; setting: string; chapters: number; chars: number; chMin: number; chMax: number; sentences: number; avgLen: number; you: number; name: number;
  input: number; output: number; thinking: number | null; cost: number; secs: number; firstSecs: number | null; calls: number; check: string; common: { rule: number; grade: number; broken: number; repeat: number }; finish: string };

/** 본문(## 장 단위) → 장별 문단 글. 소제목(###) · 빈 줄은 뺀다. */
function chaptersOf(md: string): string[] {
  const out: string[] = [];
  for (const line of md.split("\n")) {
    if (/^## /.test(line)) { out.push(""); continue; }
    if (!out.length || /^#{3,}\s/.test(line) || !line.trim()) continue;
    out[out.length - 1] += `${line.trim()} `;
  }
  return out.map(s => s.trim());
}
function common(chs: readonly string[], facts: SafetyFacts) {
  const seen = new Map<string, number>(); let rule = 0, grade = 0, broken = 0, repeat = 0, sentences = 0, len = 0;
  for (const c of chs) for (const s of splitSentences(c)) {
    sentences++; len += s.length;
    if (sentenceViolation(s, facts)) rule++;
    grade += exposureHits(s).length;
    if (brokenSentence(s) || fragmentSentence(s)) broken++;
    if (s.length >= 20) { const k = s.replace(/\s+/g, ""); seen.set(k, (seen.get(k) ?? 0) + 1); if (seen.get(k) === 2) repeat++; }
  }
  return { rule, grade, broken, repeat, sentences, avgLen: sentences ? Math.round(len / sentences) : 0 };
}
const count = (chs: readonly string[], re: RegExp) => chs.reduce((a, c) => a + (c.match(re)?.length ?? 0), 0);

type Check = { blocking: number; byId: Record<string, number> };
const fmtCheck = (c: Check) => `${c.blocking}${Object.keys(c.byId).length ? ` (${Object.entries(c.byId).map(([k, v]) => `${k} ${v}`).join(" · ")})` : ""}`;
/** 생성 때 검사 → 다시 검사(recheck.ts, 있으면). */
const checkText = (gen: Check, recheckPath: string) => (existsSync(recheckPath) ? `생성 때 ${fmtCheck(gen)} → 다시 ${fmtCheck(JSON.parse(readFileSync(recheckPath, "utf8")).check)}` : fmtCheck(gen));
const rows: Row[] = [];
for (const f of readdirSync(BOOKS).filter(x => x.startsWith(`${round}-`) && x.endsWith(".json") && !x.endsWith(".recheck.json")).sort()) {
  const b = JSON.parse(readFileSync(join(BOOKS, f), "utf8"));
  const chs = chaptersOf(readableText(b.raw));
  const facts: SafetyFacts = { birthTimeKnown: b.engines.ziwei !== null, mbti: b.person.mbti, relationship: "unknown", children: "unknown", job: "none" };
  const c = common(chs, facts), lens = chs.map(x => x.length);
  rows.push({ book: b.bookId, person: `${b.person.id} ${b.person.callName}`, setting: b.writer.name, chapters: chs.length, chars: b.check.style.total, chMin: Math.min(...lens), chMax: Math.max(...lens), sentences: c.sentences, avgLen: c.avgLen,
    you: count(chs, /당신/g), name: count(chs, new RegExp(b.person.callName, "g")), input: b.usage.inputTokens, output: b.usage.outputTokens, thinking: b.usage.thinkingTokens, cost: b.usage.costUsd, secs: Math.round(b.usage.totalMs / 1000),
    firstSecs: b.usage.firstTextMs === null ? null : Math.round(b.usage.firstTextMs / 1000), calls: 1, check: checkText(b.check, join(BOOKS, f.replace(/\.json$/, ".recheck.json"))), common: c, finish: b.usage.finish });
}
// B0: 기존 v5 종합(작가 + 검수 + 수리 3호출). 본문은 검토 사본 md의 「## 1.」부터.
{
  const s = JSON.parse(readFileSync(join(BOOKS, "B0-P1-C4.json"), "utf8")).summary;
  const md = readFileSync(join(OUT, "B0", "P1-C4-v5.md"), "utf8");
  const chs = chaptersOf(md.slice(md.indexOf("\n## ") + 1));
  const c = common(chs, { birthTimeKnown: true, mbti: "ENFP", relationship: "unknown", children: "unknown", job: "none" }), lens = chs.map(x => x.length);
  const w = s.calls.find((x: { kind: string }) => x.kind === "first");
  rows.push({ book: "B0-P1-C4 (v5)", person: "P1 유나", setting: "C4", chapters: chs.length, chars: s.chars, chMin: Math.min(...lens), chMax: Math.max(...lens), sentences: c.sentences, avgLen: c.avgLen, you: count(chs, /당신/g), name: count(chs, /유나/g),
    input: s.tokens.input, output: s.tokens.output, thinking: w?.thinkingTokens ?? null, cost: s.costUsd, secs: Math.round(s.ms / 1000), firstSecs: w?.firstTextMs ? Math.round(w.firstTextMs / 1000) : null, calls: s.calls.length, check: "— (v5 검사 · 수리 1회 뒤)", common: c, finish: s.writerFinish });
}
const $ = (x: number) => `$${x.toFixed(4)}`;
const L = [`# ${round} 비교표 — 회차 책 · B0(v5 C4)`, "", "숫자만 적는다. 원고는 원문으로 읽는다. 공통 문장 검사는 두 형식에 같은 함수(문장 규칙 · 등급 말 · 깨진/조각 문장 · 20자 이상 같은 문장 되풀이).", "",
  "| 책 | 인물 | 설정 | 장 | 본문 글자 | 장별 글자(최소~최대) | 문장 | 평균 문장 길이 | 「당신」 | 이름 | 호출 | 입력 토큰 | 출력 토큰 | 생각 토큰 | 비용 | 시간 | 첫 글자 | 끝 | 검사 후보 | 공통: 문장 규칙 · 등급 말 · 깨진 · 되풀이 |",
  "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
  ...rows.map(r => `| ${r.book} | ${r.person} | ${r.setting} | ${r.chapters} | ${r.chars.toLocaleString()} | ${r.chMin.toLocaleString()}~${r.chMax.toLocaleString()} | ${r.sentences} | ${r.avgLen} | ${r.you} | ${r.name} | ${r.calls} | ${r.input.toLocaleString()} | ${r.output.toLocaleString()} | ${r.thinking === null ? "—" : r.thinking.toLocaleString()} | ${$(r.cost)} | ${r.secs}초 | ${r.firstSecs === null ? "—" : `${r.firstSecs}초`} | ${r.finish} | ${r.check} | ${r.common.rule} · ${r.common.grade} · ${r.common.broken} · ${r.common.repeat} |`),
  "", `회차 합계: ${$(rows.filter(r => !r.book.startsWith("B0")).reduce((a, r) => a + r.cost, 0))} (${rows.length - 1}권)`, ""];
writeFileSync(join(OUT, round, "compare.md"), L.join("\n"));
console.log(L.join("\n"));
