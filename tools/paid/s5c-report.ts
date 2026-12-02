/**
 * S5-C 보고 거들기(호출 0): c1 책마다 ① 토큰 · 비용 분해 ② 검사 C1~C25 ③ 상품별로 꼭 볼 칸의 원고 문장(S5-B 답 4장).
 * 판정은 하지 않는다 — 문장을 뽑아 나란히 놓을 뿐(읽기는 원문으로).
 *   NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/s5c-report.ts
 * 쓰기: ~/Desktop/gyeol-review/paid-01/S5-C/report-data.md
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { parseManuscript, readableText } from "@/lib/paid/check";
import { C_STAGE, parseProductSpec, specSlug } from "@/lib/paid/products/books";
import { SENTENCE_SPLIT } from "@/lib/paid/textChecks";
import { ROOT } from "../llm/env";

const OUT = join(homedir(), "Desktop", "gyeol-review", "paid-01", "S5-C");
const ids = Array.from({ length: 25 }, (_, i) => `C${i + 1}`);
type Book = { bookId: string; title?: string; plan: { n: number; id: string; title: string }[]; cards: { id: string; key: string; name: string; where: string; basis: Record<string, unknown> }[]; facts?: string[]; usage: { inputTokens: number; outputTokens: number; thinkingTokens: number | null; costUsd: number; totalMs: number; firstTextMs: number | null; finish: string; stop: string | null }; check: { byId: Record<string, number>; flags: { id: string; chapter: number; detail: string }[]; style: { total: number } }; raw: string };
const L: string[] = ["# S5-C 보고 자료 (호출 0)", ""];
const sents = (b: Book, chapterFilter?: (id: string) => boolean) => parseManuscript(b.raw).flatMap((c, i) => (chapterFilter && !chapterFilter(b.plan[i]?.id ?? "") ? [] : c.paragraphs.flatMap(p => p.text.split(SENTENCE_SPLIT).map(s => ({ n: c.n, s })))));
const grep = (b: Book, re: RegExp, f?: (id: string) => boolean) => sents(b, f).filter(x => re.test(x.s)).map(x => `  - ${x.n}장: ${x.s}`);
let total = 0;
for (const spec of C_STAGE) {
  const slug = specSlug(parseProductSpec(spec)), path = join(ROOT, ".cache/paid/books", `c1-${slug}.json`);
  if (!existsSync(path)) { L.push(`## ${spec} — 책 없음(부르지 않음)`, ""); continue; }
  const b = JSON.parse(readFileSync(path, "utf8")) as Book, u = b.usage, th = u.thinkingTokens ?? 0;
  if ((u as { requestId?: string | null }).requestId === "dry") { L.push(`## ${spec} — 가짜 작가(--dry) 책이라 뺌`, ""); continue; }
  total += u.costUsd;
  L.push(`## ${b.bookId} — ${b.title ?? ""}`, "",
    `- 입력 ${u.inputTokens.toLocaleString()} 토큰 $${(u.inputTokens * 2e-6).toFixed(4)} · 출력(생각 포함) ${u.outputTokens.toLocaleString()} 토큰 $${(u.outputTokens * 1e-5).toFixed(4)} · 생각 ${th.toLocaleString()} 토큰 $${(th * 1e-5).toFixed(4)} · 본문 출력 ${(u.outputTokens - th).toLocaleString()} 토큰 · 합계 $${u.costUsd.toFixed(4)} · 생각 비중 ${Math.round((th * 1e-5 / u.costUsd) * 100)}%`,
    `- ${Math.round(u.totalMs / 1000)}초(첫 글자 ${Math.round((u.firstTextMs ?? 0) / 1000)}초) · 끝 ${u.finish}(${u.stop}) · 본문 ${b.check.style.total.toLocaleString()}자 · 장 ${b.plan.length}`,
    `- 검사: ${ids.map(i => `${i} ${b.check.byId[i] ?? 0}`).join(" · ")}`, "");
  for (const f of b.check.flags) L.push(`  - ${f.id} ${f.chapter}장: ${f.detail.slice(0, 240)}`);
  L.push("");
  const kind = parseProductSpec(spec).kind;
  if (kind === "career") {
    L.push("### 직업 단정 · 직군", "", ...grep(b, /(직업|직군|직종|일자리|회사원|공무원|개발자|디자이너|교사|의사|변호사|기획자|마케터|연구원|창업|프리랜서|분야)/), "");
  }
  if (kind === "love") {
    L.push("### 배우자 별 · 재성", "", ...grep(b, /(배우자 별|재성|편재|정재|관성|배우자)/), "");
    L.push("### 자녀 꼭지(consult-child)", "", ...grep(b, /./, id => id === "consult-child"), "");
    L.push("### 관계 상태 말", "", ...grep(b, /(연인|애인|남자친구|여자친구|남편|아내|결혼한|결혼해서|사귀는|만나는 사람|배우자가 생기|아이가 생기|아이가 있)/), "");
  }
  if (kind === "compat") {
    const dir = b.cards.filter(c => c.key.startsWith("compat:direction:")).map(c => `  - 카드 ${c.key}: ${c.name} — ${c.where}`), score = b.cards.find(c => c.key === "compat:score");
    L.push("### 방향 줄 · 점수", "", `  - 카드 점수: ${score?.name} — ${score?.where}`, ...dir, "", ...grep(b, /(정관|편관|정재|편재|정인|편인|식신|상관|비견|겁재|\d+점)/), "");
    L.push("### 연인 밖 역할 말", "", ...grep(b, /(상사|부하|부모|자녀|동업|동료|선배|후배|팀장|직원|형제|친척)/), "");
  }
  if (kind === "annual") {
    const titles = parseManuscript(b.raw).map(c => `${c.n}. ${c.title}`);
    L.push("### 장 제목(원고) ↔ 계획", "", ...b.plan.map((p, i) => `  - ${p.n}. ${p.title}${titles[i] && titles[i] !== `${p.n}. ${p.title}` ? ` ≠ 원고 ${titles[i]}` : ""}`), "");
    L.push("### 신축월 · 병오년 마지막 달", "", ...grep(b, /(신축|병오년|마지막 달)/), "");
    L.push("### 두 체계가 같은 곳", "", ...grep(b, /(두 체계|같은 곳|함께 가리)/), "");
    L.push("### 날짜 · 절입", "", ...grep(b, /(\d+월 \d+일|절입)/).slice(0, 30), "");
  }
  if (kind === "major") {
    const titles = parseManuscript(b.raw).map(c => `${c.n}. ${c.title}`);
    L.push("### 장 제목(원고) ↔ 계획", "", ...b.plan.map((p, i) => `  - ${p.n}. ${p.title}${titles[i] && titles[i] !== `${p.n}. ${p.title}` ? ` ≠ 원고 ${titles[i]}` : ""}`), "");
    L.push("### 2027 전환", "", ...grep(b, /(2027|5월 10일|전환|경신)/), "");
  }
  L.push("### 첫 문장(장마다)", "", ...parseManuscript(b.raw).map(c => `  - ${c.n}장: ${(c.paragraphs[0]?.text.split(SENTENCE_SPLIT)[0] ?? "").slice(0, 120)}`), "");
  void readableText;
}
L.splice(2, 0, `C 단계 합계 $${total.toFixed(4)}`, "");
writeFileSync(join(OUT, "report-data.md"), L.join("\n"));
console.log(`C 합계 $${total.toFixed(4)} · ${L.length}줄`);
