/**
 * paid v1 생성 회차(P4 · P5) — 책 1권 = 작가 1회, 재시도 없음. 모든 호출은 tools/llm/budget.ts 관문(범위 paid-v1, 회차 상한은 코드로).
 *   NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/run.ts --round r1 --budget 3 --book P1:A --book P2:A … [--use-draft] [--dry] [--effort medium]
 * --effort low|medium|high: C4 작가의 effort만 바꾼다(모델 · 출력 한도는 그대로 — S5-C3 답 3장 E). 원문 키에 effort가 들어가 high 책과 겹치지 않는다.
 *   기본값은 6종 모두 high(book.ts SETTINGS.C4 — S5-E 답 0장 · 1: medium은 종합에서 지침이 본문에 샜다). --effort는 비교 시험 전용이다.
 * --guide v13|v14|v15|v16: 작가 지침 판(기본 PAID_DEFAULT_GUIDE = v16 — 운영 기본값과 같다, P-4a부터. P3-8은 v15, 그 전 기본은 v13). v14는 P3 답 2 · 2장 B + P3-7a 답 2 (다)(notes 장 넘나드는 금지 뺌). v15는 v14 + v13 두 줄(P3-7b 답 1) + 교차 장 단독 판정 중복 빼기(계획, 7c 기록). v16은 v15 + 균형 두 줄(P3-8 답 2장) + P3-8 계획 규칙 · 입력 고침 · G1 3곳(P3-8 답 1장 2). 원문 키 · 해시가 판마다 다르다.
 * --thinking-display summarized: C4 생각 요약 글을 받는다(P3-7a 답 3 — 7b · 7c 전용, 비용 같음). 원문 키에 들어가고, 요약 글은 책 json thinkingSummary에만 남는다.
 * --dry: 가짜 작가(호출 0, 장마다 받은 id를 그대로 인용하는 문단)로 편집 · 프롬프트 · 검사 · 저장 흐름만 시험한다(원장은 LLM_CACHE_DIR 임시).
 * 저장: .cache/paid/books/<round>-<인물>-<설정>.json · ~/Desktop/gyeol-review/paid-01/<round>/<인물>-<설정>.md · .raw.json · LOG.md 한 줄.
 * 회차 상한(S2 결정 6): r1 $3.00 · 그 뒤 회차 $1.50(종합) · ROUND_CAP. 범위 paid-v1 전체 $25(B0 범위와 따로 · 합계는 PROGRESS에).
 * S4-r3 답 4: 시작 전 권 수 × 권당 최악 비용이 예산 안이어야 시작한다. 권마다 부르기 전에도 회차 누적 + 최악을 다시 본다.
 */
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { budgetArg, budgetGate, ensureScope, readLedger, worstCost } from "../llm/budget";
import { loadDevEnv, ROOT } from "../llm/env";
import { streamCompletion, type StreamCompletionInput, type StreamCompletionResult } from "../../src/lib/llm";
import { writerKnowledge } from "../../src/lib/writer/publish";
import { assemblePerson, type PersonMaterial } from "../../src/lib/paid/assemble";
import { buildBook, SETTINGS, type WriterRun, type WriterSetting } from "../../src/lib/paid/book";
import { BLOCKING_IDS, checkBook } from "../../src/lib/paid/check";
import { planComprehensive, type ChapterPlan } from "../../src/lib/paid/edit";
import { buildWriterInput, PAID_DEFAULT_GUIDE, PAYLOAD_DIRECTIVES, type PaidGuide, type WriterInput } from "../../src/lib/paid/prompt";
import { buildProductBook, parseProductSpec, planOptionsOf, type ProductSpec } from "../../src/lib/paid/products/books";
import { firmContra, guidanceSources, inputChecks } from "../../src/lib/paid/textChecks";
import { STANDARD_PEOPLE } from "../../src/lib/paid/people";
import { loadKnowledge } from "../../src/lib/brief/knowledge";

const SCOPE = "paid-v1", SCOPE_CAP = 25;
/** r3(S4-r2 답, 2026-11-30): C4 4권(P1~P4) 상한 $2.50. r4(S4-r3 답): C4 2권(P2 · P4) 상한 $2.00. r5(S5-A 답 · 3장 B, 2026-12-02): 종합 C4 P4 1권 상한 $0.87. c1(S5-B 답 · 3장 C): P5 상품 5권(products/books.ts C_STAGE) 상한 $5.39. c2(S5-C 답): 세운 P2 2027 · 대운 P4 · 궁합 love P2 받음 상한 $3.48. c3(S5-C2 답 4장): 세운 P2 2027 · 대운 P4 상한 $1.40. e1(S5-C3 답 3장 · E 원가 시험): 종합 P4 → 세운 P2 2027, effort medium, 상한 $1.60. c4(P2-A 답 1 · P2-B 답 3장 4 = P2-C): 궁합 부모-자녀 K1nm×P1 B → 연애 P1, 상한 $2.00. r6(P3 답 2 · 3장 P3-7b + P3-7a 답 2장): 종합 C4 P1 1권 · v14 · summarized, 끊지 않음, 상한 $1.00. */
export const ROUND_CAP: Readonly<Record<string, number>> = { r1: 3.0, r3: 2.5, r4: 2.0, r5: 0.87, c1: 5.39, c2: 3.48, c3: 1.4, e1: 1.6, c4: 2.0, r6: 1.0 };
export const ROUND_CAP_DEFAULT = 1.5;
/** r2(덕짱 S4 답 6, 2026-11-30): 첫 호출을 08:25 KST 전에 시작하면 $3.50(A 4권 + C4 P1~P4), 그 뒤면 $1.50(A 4권 + C4 P2만). 상한 · 구성은 시작 시각으로 코드가 정한다. */
export function roundRule(round: string, now = new Date()): { cap: number; allowed: ((id: string, setting: string) => boolean) | null } {
  if (round !== "r2") return { cap: ROUND_CAP[round] ?? ROUND_CAP_DEFAULT, allowed: null };
  const kst = new Date(now.getTime() + 9 * 3_600_000), early = kst.toISOString().slice(0, 10) === "2026-11-30" && kst.getUTCHours() * 60 + kst.getUTCMinutes() < 8 * 60 + 25;
  return early ? { cap: 3.5, allowed: null } : { cap: 1.5, allowed: (id, s) => s === "A" || (s === "C4" && id === "P2") };
}
/** 기준일(KST 날짜): --as-of가 없으면 생성하는 날(K5 — 지금 대운 · 전환은 기준일로 정한다). */
const todayKst = () => new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10);
const OUT = join(homedir(), "Desktop", "gyeol-review", "paid-01");

/** C4 작가 요청(설정 effort가 있으면 호출별 생각 설정 — 표시 summarized는 --thinking-display일 때만). */
export function writerRequest(setting: WriterSetting, input: WriterInput, display: "summarized" | null = null): StreamCompletionInput {
  return { provider: "anthropic", model: setting.model, system: input.system, user: input.user, maxOutputTokens: setting.maxTokens, timeoutMs: 1_200_000, cacheSystem: false,
    ...(setting.effort ? { thinking: { type: "adaptive", effort: setting.effort as "high", ...(display ? { display } : {}) } } : {}) };
}
/** 가짜 작가: 장마다 질문 수만큼 문단, 문단마다 그 장 id를 인용(검사 흐름 시험용). */
export function mockManuscript(plan: readonly ChapterPlan[]): string {
  return plan.map(ch => {
    const ids = [...ch.parts.map(p => p.ref), ...ch.judgements];
    if (ch.id === "summary") return `## ${ch.n}. ${ch.title}\n\n[결론] 가짜 원고의 한 줄 결론이에요. ${ch.judgements.length ? `[j:${ch.judgements.join(",")}]` : `[c:${ch.parts.map(p => p.ref).join(",") || "x"}]`}`;
    // S5-C2 답 H2 · C29(달 · 해 사이 같은 구절): 둘째 문장은 장마다 다르게.
    // S5-C3 답 · C34: 달 · 해 장 문단에는 근거 말(원국) 하나 — 해 볼 것이 그 장 근거에 이어지는 원고처럼.
    const paras = (ids.length ? ids : ["x"]).map((id, i) => `가짜 문단 ${i + 1}이에요. ${ch.n}장${/^(month|year)-/.test(ch.id) ? " 원국" : ""} 근거예요. [${id.startsWith("j") ? "j" : "c"}:${id}]`);
    // 컨설팅 장은 판정마다 절을 나눈다(D2 · C17: 절 하나에 판정 하나).
    if (ch.id.startsWith("consult-")) { const cards = paras.filter((_, i) => !ids[i]?.startsWith("j")), js = paras.filter((_, i) => ids[i]?.startsWith("j")); return [`## ${ch.n}. ${ch.title}`, "", "### 가짜 소제목", ...cards.flatMap(x => [x, ""]), ...js.flatMap((x, i) => [`### 가짜 판정 절 ${i + 1}`, x, ""])].join("\n").trim(); }
    return `## ${ch.n}. ${ch.title}\n\n### 가짜 소제목\n${paras.join("\n\n")}`;
  }).join("\n\n");
}

async function main() {
  const argv = process.argv.slice(2), dry = argv.includes("--dry"), useDraft = argv.includes("--use-draft");
  const round = argv[argv.indexOf("--round") + 1] ?? "";
  const asOf = argv.includes("--as-of") ? argv[argv.indexOf("--as-of") + 1] : todayKst();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf)) { console.error("--as-of YYYY-MM-DD"); process.exit(2); }
  if (!/^[rce]\d+$/.test(round)) { console.error("--round r1 … · c1 …(P5 상품 단계) · e1 …(원가 시험)"); process.exit(2); }
  const effort = argv.includes("--effort") ? argv[argv.indexOf("--effort") + 1] : null;
  if (effort !== null && !["low", "medium", "high"].includes(effort)) { console.error("--effort low|medium|high"); process.exit(2); }
  const withEffort = (st: WriterSetting): WriterSetting => (effort && st.name === "C4" ? { ...st, effort } : st);
  // P-4a: 기본은 운영 기본 지침(PAID_DEFAULT_GUIDE = v16). v13 · v14 · v15는 --guide로만(기록 재현).
  const guide = (argv.includes("--guide") ? argv[argv.indexOf("--guide") + 1] : PAID_DEFAULT_GUIDE) as PaidGuide;
  if (!["v13", "v14", "v15", "v16"].includes(guide)) { console.error("--guide v13|v14|v15|v16"); process.exit(2); }
  const display = argv.includes("--thinking-display") ? argv[argv.indexOf("--thinking-display") + 1] : null;
  if (display !== null && display !== "summarized") { console.error("--thinking-display summarized"); process.exit(2); }
  const tag = `${guide !== "v13" ? ` · 지침 ${guide}` : ""}${display ? ` · 생각 ${display}` : ""}`;
  // --c4-max N: C4 출력 상한만 바꾼다(기록에 남음). 부르기 전 최악 비용(출력 상한 기준)이 회차 상한 안에 들게 할 때만 쓴다.
  const c4Max = argv.includes("--c4-max") ? Number(argv[argv.indexOf("--c4-max") + 1]) : null;
  if (c4Max !== null && !(c4Max >= 64_000 && c4Max <= 128_000)) { console.error("--c4-max 64000~128000"); process.exit(2); }
  const books = argv.flatMap((a, i) => (a === "--book" ? [argv[i + 1]] : [])).map(b => { const [id, s] = b.split(":"); const st = SETTINGS[s as "A" | "C4"]; return { id, setting: st && withEffort(st.name === "C4" && c4Max ? { ...st, maxTokens: c4Max } : st) }; });
  // S5-B 답 2: --product <명세>(products/books.ts — career:P1 · love:P2 · compat-love:P1:P2:A · annual:P2:2027 · major:P4). 설정은 C4, 출력 한도는 상품별(세운 · 대운 128K).
  let products: ProductSpec[] = [];
  try { products = argv.flatMap((a, i) => (a === "--product" ? [parseProductSpec(argv[i + 1])] : [])); } catch (e) { console.error(String(e)); process.exit(2); }
  if ((!books.length && !products.length) || books.some(b => !b.setting || !STANDARD_PEOPLE.some(p => p.id === b.id))) { console.error("--book P1:A … 또는 --product career:P1 …"); process.exit(2); }
  const budget = budgetArg(argv), rule = roundRule(round), cap = rule.cap;
  if (budget > cap) { console.error(`--budget ${budget} > 회차 상한 ${cap}`); process.exit(2); }
  if (rule.allowed && books.some(b => !rule.allowed!(b.id, b.setting.name))) { console.error(`${round}: 08:25 뒤 시작 — A 4권 + C4 P2만(S4 답 6)`); process.exit(2); }
  if (dry && (!process.env.LLM_CACHE_DIR || !process.env.LLM_COST_LOG)) { console.error("--dry는 LLM_CACHE_DIR · LLM_COST_LOG(임시)와 함께"); process.exit(2); }
  loadDevEnv();
  if (!dry && !process.env.ANTHROPIC_API_KEY) { console.error("ANTHROPIC_API_KEY 없음"); process.exit(2); }
  ensureScope(SCOPE, SCOPE_CAP, "paid v1 생성 회차 전체(덕짱님 S2 결정 6, 2026-11-30: 전체 $25, 넘으면 멈추고 묻기)");
  const codeSha = execFileSync("git", ["rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim();
  const version = writerKnowledge().version, k = loadKnowledge();
  const dimDomains = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
  const dir = join(OUT, round); mkdirSync(dir, { recursive: true }); mkdirSync(join(ROOT, ".cache/paid/books"), { recursive: true });
  const log = join(OUT, "LOG.md");
  if (!existsSync(log)) writeFileSync(log, "# paid-01 생성 기록 (권마다 한 줄)\n\n| 시각 | 회차 | 인물 | 설정 | 자미 | 글자 | 비용 | 시간 | 검사 |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- |\n");
  type Prepared = { bookId: string; file: string; label: string; who: string; product?: string; title?: string; facts?: readonly string[]; setting: WriterSetting; m: PersonMaterial; plan: readonly ChapterPlan[]; input: WriterInput; req: StreamCompletionInput; worst: number };
  const reqOf = (setting: WriterSetting, input: WriterInput): StreamCompletionInput => writerRequest(setting, input, setting.effort ? (display as "summarized" | null) : null);
  const prepared: Prepared[] = [
    ...books.map(b => {
      const person = STANDARD_PEOPLE.find(p => p.id === b.id)!;
      const m = assemblePerson(person, asOf, version), plan = planComprehensive(m, dimDomains, planOptionsOf(guide)), input = buildWriterInput(m, plan, { useDraft, guide }), req = reqOf(b.setting, input);
      return { bookId: `${round}-${b.id}-${b.setting.name}`, file: `${b.id}-${b.setting.name}`, label: `종합 ${b.id} · ${b.setting.name}${effort ? ` · effort ${effort}` : ""}${tag}`, who: `${b.id} ${person.callName}`, setting: b.setting, m, plan, input, req, worst: worstCost(req) };
    }),
    ...products.map(spec => {
      const pb = buildProductBook(spec, asOf, version, dimDomains, undefined, guide), setting: WriterSetting = withEffort({ ...SETTINGS.C4, maxTokens: c4Max ?? pb.maxTokens }), req = reqOf(setting, pb.input);
      return { bookId: `${round}-${pb.slug}`, file: pb.slug, label: `${pb.title} · C4${effort ? ` · effort ${effort}` : ""}${tag}`, who: pb.title, product: pb.product, title: pb.title, facts: pb.facts, setting, m: pb.m, plan: pb.plan, input: pb.input, req, worst: worstCost(req) };
    }),
  ];
  // S5-B 답(F1 · F2 · F3): 부르기 전에 작가 입력을 검사한다 — 간지 조사(C24) · 상대 시간 · 시각(C6 F3) · 카드 글의 확실한 결 반대(C25). 하나라도 있으면 아무 권도 부르지 않는다.
  const pre = prepared.flatMap(x => inputChecks(x.input.payload, firmContra(x.m)).map(f => `${x.bookId} ${f.id} ${f.path}: ${f.detail}`));
  if (pre.length) { console.error(`작가 입력 검사 ${pre.length}건 — 부르지 않는다:\n${pre.slice(0, 20).join("\n")}`); process.exit(5); }
  // S4-r3 답 4: 회차 상한은 권 수 × 권당 최악 비용 — 시작 전에 전부 들어가는지 본다(r3처럼 중간 권에서 멈추지 않게).
  const worstAll = prepared.reduce((a, x) => a + x.worst, 0);
  console.log(`시작 전 최악: ${prepared.map(x => `${x.bookId} $${x.worst.toFixed(3)}`).join(" · ")} = $${worstAll.toFixed(3)} (예산 $${budget})`);
  if (!dry && worstAll > budget) { console.error(`최악 합계 $${worstAll.toFixed(3)} > 예산 $${budget} — 시작하지 않는다`); process.exit(3); }
  for (const x of prepared) {
    const { bookId, m, plan, input, req, worst } = x;
    const spentRound = readLedger().calls.filter(c => c.scope === SCOPE && c.run.startsWith(`paid-v1-${round}-`)).reduce((a, c) => a + c.costUsd, 0);
    if (!dry && spentRound + worst > budget) { console.error(`${bookId}: 최악 $${worst.toFixed(3)} + 회차 누적 $${spentRound.toFixed(4)} > 예산 $${budget} — 부르지 않고 멈춘다`); process.exit(3); }
    const mock = async (i: StreamCompletionInput): Promise<StreamCompletionResult> => { const text = mockManuscript(plan); i.onText?.(text); return { text, finishReason: "complete", usage: { inputTokens: 0, cachedInputTokens: 0, outputTokens: 0 }, costUsd: 0, requestId: "dry" } as StreamCompletionResult; };
    const gate = budgetGate({ scope: SCOPE, run: `paid-v1-${bookId}`, runBudget: budget, stage: `paid v1 ${round} ${x.label}`, ...(dry ? { inner: mock } : {}) });
    const t0 = Date.now(); let first: number | null = null;
    const r = await (gate.stream ?? streamCompletion)({ ...req, onText: () => { if (first === null) first = Date.now() - t0; } });
    const run: WriterRun = { text: r.text, finish: r.finishReason, usage: r.usage, ...(r.observed?.thinkingTokens !== undefined ? { thinkingTokens: r.observed.thinkingTokens } : {}), ...(r.observed?.sent ? { sent: r.observed.sent } : {}), ...(r.thinkingText ? { thinkingSummary: r.thinkingText } : {}), costUsd: r.costUsd ?? 0, ms: Date.now() - t0, firstTextMs: r.observed?.firstTextMs ?? first, requestId: r.requestId ?? null, stop: r.observed?.stop ?? null };
    // S5-E 답 N1: C36(지침 · 노트 되풀이)은 이 책이 받은 지침 원문으로 본다. 다시 검사용으로 지침 원문을 책 옆에 남긴다(Book 계약은 그대로).
    const check = checkBook(r.text, m, plan, { guidance: guidanceSources(input.system, plan, PAYLOAD_DIRECTIVES) });
    writeFileSync(join(ROOT, ".cache/paid/books", `${bookId}.system.txt`), input.system);
    const { json, md } = buildBook({ bookId, round, m, plan, input, setting: x.setting, run, check, codeSha, useDraft, ...(x.product ? { product: x.product, title: x.title, facts: x.facts } : {}) });
    writeFileSync(join(ROOT, ".cache/paid/books", `${bookId}.json`), JSON.stringify(json));
    writeFileSync(join(dir, `${x.file}.md`), md);
    writeFileSync(join(dir, `${x.file}.raw.json`), JSON.stringify(json, null, 1));
    const kst = new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 16).replace("T", " ");
    if (!dry) appendFileSync(log, `| ${kst} | ${round} | ${x.who} | ${x.setting.name} | ${m.ziwei ? "포함" : "없음(시간 모름)"} | ${check.style.total as number} | $${run.costUsd.toFixed(4)} | ${Math.round(run.ms / 1000)}초 | 끝 ${run.finish} · 후보 ${check.blocking} ${JSON.stringify(check.byId)} · 차단 ${check.hard} · 거절 ${gate.refusals().length} |\n`);
    console.log(`${bookId}: ${run.finish} · $${run.costUsd.toFixed(4)} · ${check.style.total as number}자 · ${Math.round(run.ms / 1000)}초 · 후보 ${check.blocking} ${JSON.stringify(check.byId)} · 차단 ${check.hard} · 입력 ${input.system.length + input.user.length}자 · 최악 $${worst.toFixed(3)}`);
    if (gate.refusals().length) { console.error(`거절: ${gate.refusals().join(" / ")} — 멈춘다`); process.exit(4); }
    if (run.finish !== "complete") { console.error(`${bookId}: 끝 ${run.finish} — 재시도 없이 멈춘다`); process.exit(4); }
    // S5-B 답 3-2: 차단 갈래(C8 · C14 · C21 · C24 · C25)에 걸리면 다음 권을 부르지 않는다.
    if (check.hard > 0) { console.error(`${bookId}: 차단 갈래 ${check.hard}건 — 다음 권을 부르지 않고 멈춘다:\n${check.flags.filter(f => BLOCKING_IDS.includes(f.id)).map(f => `${f.id} ${f.chapter}장: ${f.detail}`).join("\n")}`); process.exit(6); }
  }
}
if (process.argv[1]?.endsWith("run.ts")) void main().catch(e => { console.error(e); process.exit(1); });
