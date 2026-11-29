/**
 * paid v1 B0 기준 책(S1 결정 3 · S2 결정 6): 기존 v5 종합(saju_mbti_full)을 C4 설정(Sonnet 5.5 · adaptive + effort high · 128K)으로
 * 표준 인물 P1(유나) 1권. 운영과 같은 발행 함수(buildV5Snapshot: 작가 → 검수 → 수리). 재시도 없음. 모든 호출은 tools/llm/budget.ts 관문(범위 paid-v1-b0, 상한 $1.60).
 *   NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/b0.ts --budget 1.6            (실호출)
 *   LLM_CACHE_DIR=<임시> LLM_COST_LOG=<임시 md> … tools/paid/b0.ts --budget 1.6 --dry   (호출 0 — 요청 몸통만 확인)
 * 저장: .cache/paid/books/B0-P1-C4.json(스냅샷 전체 + 요약) · ~/Desktop/gyeol-review/paid-01/B0/P1-C4-v5.md(읽기본) + check.md.
 */
import { mkdirSync, writeFileSync, appendFileSync, existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { budgetArg, budgetGate, ensureScope, readLedger, startGate, worstCost } from "../llm/budget";
import { loadDevEnv, ROOT } from "../llm/env";
import { manuscript } from "../final/replay";
import { memorySink } from "../../src/lib/ops/generation/sinks";
import { buildV5Snapshot } from "../../src/lib/writer/publish";
import type { V5BookDraft, V5Evidence } from "../../src/lib/writer/book";
import type { StreamCompletionInput, StreamCompletionResult } from "../../src/lib/llm";

const SCOPE = "paid-v1-b0", CAP = 1.6;
const NOTE = "paid v1 B0 기준 책 — 기존 v5 종합 P1(유나) · C4 설정 1권, 재시도 없음(덕짱님 S1 결정 3 · S2 결정 6, 2026-11-30, 상한 $1.60)";
const C4 = { type: "adaptive", effort: "high" } as const;
const MODEL = "claude-sonnet-5-5";
const OUT = join(homedir(), "Desktop", "gyeol-review", "paid-01");
const PAYLOAD = {
  productKey: "saju_mbti_full", productSlug: "saju-mbti-full",
  person: { name: "유나", birthDate: "1999-03-14", birthTime: "08:20", birthTimeUnknown: false, approximateBirthTimeSlot: "", gender: "FEMALE", mbtiType: "ENFP" },
  // 새 파이프라인은 직업 · 연애 상태를 받지 않는다 — 기준 책도 같은 조건(미입력).
  userContext: { relationshipStatus: "", jobStatus: "", detailJob: "", focusAreas: [] },
  productOptions: {},
} as const;
const POLICY_AT = "2026-11-30T03:00:00.000Z";

async function main() {
  const argv = process.argv.slice(2), dry = argv.includes("--dry"), budget = budgetArg(argv);
  if (dry && (!process.env.LLM_CACHE_DIR || !process.env.LLM_COST_LOG)) { console.error("--dry는 LLM_CACHE_DIR · LLM_COST_LOG(임시)와 함께"); process.exit(2); }
  if (budget > CAP) { console.error(`--budget ${budget} > 상한 ${CAP}`); process.exit(2); }
  loadDevEnv();
  if (!dry && !process.env.ANTHROPIC_API_KEY) { console.error("ANTHROPIC_API_KEY 없음"); process.exit(2); }
  ensureScope(SCOPE, CAP, NOTE);
  if (!startGate({ scope: SCOPE, runBudget: budget, books: 1 }).ok) { console.error("예산 관문: 시작하지 않음"); process.exit(3); }
  const seen: { model: string; maxOutputTokens: number; thinking: unknown; inputChars: number; worst: number }[] = [];
  const capture = async (input: StreamCompletionInput): Promise<StreamCompletionResult> => {
    seen.push({ model: input.model, maxOutputTokens: input.maxOutputTokens, thinking: input.thinking ?? null, inputChars: input.system.length + input.user.length, worst: worstCost(input) });
    return { text: "", finishReason: "error", usage: { inputTokens: 0, cachedInputTokens: 0, outputTokens: 0 }, costUsd: 0, requestId: null, error: { code: "dry_run", message: "dry" } } as StreamCompletionResult;
  };
  const gate = budgetGate({ scope: SCOPE, run: `paid-v1-b0-P1-C4${dry ? "-dry" : ""}`, runBudget: budget, stage: "paid v1 B0 기준 책(v5 종합 P1 · C4)", ...(dry ? { inner: capture } : {}) });
  const t0 = Date.now();
  const built = await buildV5Snapshot({
    payload: PAYLOAD as never, reportId: "report_paidb0p1c4000000", policyAt: POLICY_AT, sink: memorySink() as never,
    // C4 = research-w2 갈래 B: 작가 호출만 adaptive + effort high, 한도 128K(사다리 2단 = 모델 상한에서 시작, 시간으로 깎이지 않게 예산 20분).
    // 주문 비용 상한(runner 한도 깎기)은 research-w2와 같이 5로 풀고, 실제 상한은 관문($1.60)이 최악 비용으로 막는다.
    deps: { provider: "anthropic", model: MODEL, fallback: null, stream: gate.stream, cache: gate.cache, costCapUsd: 5, writerThinking: C4, startStage: 2, budgetMs: 1_200_000, testRun: true },
  });
  const ms = Date.now() - t0;
  if (dry) { console.log(JSON.stringify({ calls: seen, refusals: gate.refusals() }, null, 1)); return; }
  const snap = built.snapshot as unknown as { productType: string; draft: V5BookDraft; evidencePacket: V5Evidence };
  const m = snap.evidencePacket.meta;
  const chars = snap.draft.chapters.reduce((a, ch) => a + ch.sections.reduce((b, s) => b + s.paragraphs.join("").length, 0), 0);
  const writer = m.calls.find(c => c.kind === "first");
  const summary = {
    bookId: "B0-P1-C4", format: "v5-baseline", product: "saju_mbti_full", person: "P1 유나", setting: { name: "C4", model: MODEL, thinking: C4, maxTokens: 128_000 },
    createdAt: new Date().toISOString(), policyAt: POLICY_AT, chars, chapters: snap.draft.chapters.length, ms, costUsd: m.costUsd, tokens: m.tokens,
    calls: m.calls.map(c => ({ kind: c.kind, model: c.model, finish: c.finish, usage: c.usage, costUsd: c.costUsd, ms: c.ms, sent: (c as { sent?: unknown }).sent, thinkingTokens: (c as { thinkingTokens?: number }).thinkingTokens, firstTextMs: (c as { firstTextMs?: number | null }).firstTextMs })),
    refusals: gate.refusals(), writerFinish: writer?.finish ?? null,
  };
  const bookDir = join(ROOT, ".cache", "paid", "books"); mkdirSync(bookDir, { recursive: true });
  writeFileSync(join(bookDir, "B0-P1-C4.json"), JSON.stringify({ summary, snapshot: snap }));
  const dir = join(OUT, "B0"); mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "P1-C4-v5.md"), `# B0 기준 책 — 기존 v5 종합 · P1 유나 · C4 설정\n\n- 본문 ${chars}자 · 장 ${snap.draft.chapters.length} · 비용 $${m.costUsd.toFixed(4)} · ${Math.round(ms / 1000)}초 · 호출 ${m.calls.length}\n\n---\n\n${manuscript(snap.draft)}`);
  writeFileSync(join(dir, "check.md"), ["# B0 점검표", "", "```json", JSON.stringify(summary, null, 1), "```", ""].join("\n"));
  const log = join(OUT, "LOG.md");
  if (!existsSync(log)) writeFileSync(log, "# paid-01 생성 기록 (권마다 한 줄)\n\n| 시각 | 회차 | 인물 | 설정 | 자미 | 글자 | 비용 | 시간 | 검사 |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- |\n");
  const kst = new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 16).replace("T", " ");
  appendFileSync(log, `| ${kst} | B0(기준) | P1 유나 | v5 종합 · C4 | 없음(v5) | ${chars} | $${m.costUsd.toFixed(4)} | ${Math.round(ms / 1000)}초 | v5 검수 · 수리 운영과 같음, 작가 ${writer?.finish ?? "?"} · 거절 ${gate.refusals().length} |\n`);
  const l = readLedger(), spentScope = l.calls.filter(x => x.scope === SCOPE).reduce((a, x) => a + x.costUsd, 0);
  console.log(`B0: $${m.costUsd.toFixed(4)} · ${chars}자 · ${Math.round(ms / 1000)}초 · 호출 ${m.calls.length} · 거절 ${gate.refusals().length} · 범위 누적 $${spentScope.toFixed(4)} / $${CAP}`);
  void readFileSync;
}
void main().catch(e => { console.error(e); process.exit(1); });
