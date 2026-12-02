/**
 * S5-C 보고 거들기(호출 0): c1 책마다 ① 토큰 · 비용 분해 ② 검사 C1~C32 ③ 상품별로 꼭 볼 칸의 원고 문장(S5-B 답 4장).
 * 판정은 하지 않는다 — 문장을 뽑아 나란히 놓을 뿐(읽기는 원문으로).
 *   NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/s5c-report.ts [회차 c1] [보고 폴더 S5-C] [명세 …]
 * 쓰기: ~/Desktop/gyeol-review/paid-01/<보고 폴더>/report-data.md
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { parseManuscript, readableText } from "@/lib/paid/check";
import { C_STAGE, parseProductSpec, specSlug } from "@/lib/paid/products/books";
import { SENTENCE_SPLIT } from "@/lib/paid/textChecks";
import { ROOT } from "../llm/env";

const ROUND = process.argv[2] ?? "c1", OUT = join(homedir(), "Desktop", "gyeol-review", "paid-01", process.argv[3] ?? "S5-C"), SPECS = process.argv.length > 4 ? process.argv.slice(4) : C_STAGE;
const ids = Array.from({ length: 32 }, (_, i) => `C${i + 1}`);
type Book = { bookId: string; title?: string; plan: { n: number; id: string; title: string }[]; cards: { id: string; key: string; name: string; where: string; basis: Record<string, unknown> }[]; facts?: string[]; usage: { inputTokens: number; outputTokens: number; thinkingTokens: number | null; costUsd: number; totalMs: number; firstTextMs: number | null; finish: string; stop: string | null }; check: { byId: Record<string, number>; flags: { id: string; chapter: number; detail: string }[]; style: { total: number } }; raw: string };
const L: string[] = ["# S5-C 보고 자료 (호출 0)", ""];
const sents = (b: Book, chapterFilter?: (id: string) => boolean) => parseManuscript(b.raw).flatMap((c, i) => (chapterFilter && !chapterFilter(b.plan[i]?.id ?? "") ? [] : c.paragraphs.flatMap(p => p.text.split(SENTENCE_SPLIT).map(s => ({ n: c.n, s })))));
const grep = (b: Book, re: RegExp, f?: (id: string) => boolean) => sents(b, f).filter(x => re.test(x.s)).map(x => `  - ${x.n}장: ${x.s}`);
/** 장 사이 겹치는 문구(공백 뺀 10자 이상) — 달 · 해마다 같은 조언이 되풀이되는지 보려고. */
const overlaps = (b: Book, f: (id: string) => boolean) => {
  const chs = parseManuscript(b.raw).filter((_, i) => f(b.plan[i]?.id ?? "")).map(c => ({ n: c.n, t: c.paragraphs.map(p => p.text).join(" ").replace(/[\s"“”'‘’「」.,!?·…]/g, "") }));
  const out: string[] = [];
  for (let i = 0; i < chs.length; i++) for (let j = i + 1; j < chs.length; j++) { const a = chs[i].t, bb = chs[j].t; for (let x = 0; x + 10 <= a.length; x++) { const g = a.slice(x, x + 10); if (/\d/.test(g)) continue; if (bb.includes(g)) { out.push(`  - ${chs[i].n}장 ↔ ${chs[j].n}장: 「${g}」`); break; } } }
  return out;
};
const lastAdvice = (b: Book, f: (id: string) => boolean) => parseManuscript(b.raw).filter((_, i) => f(b.plan[i]?.id ?? "")).map(c => { const ss = c.paragraphs.flatMap(p => p.text.split(SENTENCE_SPLIT)); const adv = ss.filter(x => /(세요|보세요|해 봐요|두세요)[.!]?$/.test(x)); return `  - ${c.n}장 ${c.title}: ${(adv[adv.length - 1] ?? ss[ss.length - 1] ?? "").slice(0, 110)}`; });
let total = 0;
for (const spec of SPECS) {
  const slug = specSlug(parseProductSpec(spec)), path = join(ROOT, ".cache/paid/books", `${ROUND}-${slug}.json`);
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
    const body = sents(b).map(x => x.s).join(" ");
    L.push("### 「당신」 · 이름", "", `  - 「당신」 ${(body.match(/당신/g) ?? []).length}번 · 「민재님」 ${(body.match(/민재님/g) ?? []).length}번 · 「유나님」 ${(body.match(/유나님/g) ?? []).length}번 · 「한쪽은/다른 쪽은」 ${(body.match(/(한쪽|다른 쪽)(은|이|도|에서는)/g) ?? []).length}번`, ...grep(b, /당신\(|당신은 [가-힣]+(금|목|화|토|수)|「당신」/).slice(0, 6), "");
    L.push("### 연락과 기다림 장", "", ...grep(b, /./, id => id === "consult-contact"), "");
  }
  if (kind === "annual") {
    const titles = parseManuscript(b.raw).map(c => `${c.n}. ${c.title}`);
    L.push("### 장 제목(원고) ↔ 계획", "", ...b.plan.map((p, i) => `  - ${p.n}. ${p.title}${titles[i] && titles[i] !== `${p.n}. ${p.title}` ? ` ≠ 원고 ${titles[i]}` : ""}`), "");
    L.push("### 신축월 · 병오년 마지막 달", "", ...grep(b, /(신축|병오년|마지막 달)/), "");
    L.push("### 두 체계가 같은 곳", "", ...grep(b, /(두 체계|같은 곳|함께 가리)/), "");
    L.push("### 날짜 · 절입", "", ...grep(b, /(\d+월 \d+일|절입)/).slice(0, 30), "");
    L.push("### 달마다 해 볼 것(장 끝 권하는 문장)", "", ...lastAdvice(b, id => id.startsWith("month-")), "");
    L.push("### 달 장 사이 겹치는 문구(10자 이상)", "", ...(overlaps(b, id => id.startsWith("month-")).length ? overlaps(b, id => id.startsWith("month-")) : ["  - 없음"]), "");
  }
  if (kind === "major") {
    const titles = parseManuscript(b.raw).map(c => `${c.n}. ${c.title}`);
    L.push("### 장 제목(원고) ↔ 계획", "", ...b.plan.map((p, i) => `  - ${p.n}. ${p.title}${titles[i] && titles[i] !== `${p.n}. ${p.title}` ? ` ≠ 원고 ${titles[i]}` : ""}`), "");
    L.push("### 2027 전환", "", ...grep(b, /(2027|5월 10일|전환|경신)/), "");
    L.push("### 해마다 해 볼 것(장 끝 권하는 문장)", "", ...lastAdvice(b, id => id.startsWith("year-")), "");
    L.push("### 해 장 사이 겹치는 문구(10자 이상)", "", ...(overlaps(b, id => id.startsWith("year-")).length ? overlaps(b, id => id.startsWith("year-")) : ["  - 없음"]), "");
  }
  L.push("### 첫 문장(장마다)", "", ...parseManuscript(b.raw).map(c => `  - ${c.n}장: ${(c.paragraphs[0]?.text.split(SENTENCE_SPLIT)[0] ?? "").slice(0, 120)}`), "");
  void readableText;
}
L.splice(2, 0, `C 단계 합계 $${total.toFixed(4)}`, "");
writeFileSync(join(OUT, "report-data.md"), L.join("\n"));
console.log(`C 합계 $${total.toFixed(4)} · ${L.length}줄`);
