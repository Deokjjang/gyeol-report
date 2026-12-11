/**
 * paid v1 발행 빌더(P3 설계 2절 · 6절, P3 답 3 · 4 · 5). 감독(superviseQueueJob)이 GenerationEnv.build로 부른다.
 * buildV5Snapshot과 같은 꼴 { snapshot, meta, run }이라 judgeBuild · failClassOf · runSummary가 그대로 판정 · 기록한다(감독은 고치지 않는다).
 * 순서(tools/paid/run.ts 한 권 흐름을 운영으로):
 *  1. 주문에 박힌 측정 스냅샷 → 사람 · 상품 재료 · 계획 · 작가 입력(buildProductBook). 측정을 못 읽었으면 부르지 않는다.
 *  2. 작가 입력 검사(inputChecks) — 걸리면 부르지 않는다(답 5: 결론 = 자동 환불, 알림은 paid 작업이 보낸다).
 *  3. 저장된 장(ops_writer_chapters, format "paid-v1")에서 1장부터 이어진 k장. 버림 표시(void)가 있으면 전체 다시(답 3 한도 넘음 → 감독 2차).
 *  4. 원문 저장소(입력 해시 + 모델 + 생각 설정)를 먼저 본다 → 있으면 호출 0. 없으면 작가 1회: 첫 호출 또는 이어 쓰기(buildContinuationInput).
 *  5. 받는 동안 「## n.」 경계마다 끝난 장을 저장한다. 끝까지 받았을 때만 마지막 장도 저장한다. 끊기면 쓰다 만 장은 버린다(답 4).
 *  6. 장이 다 있으면 checkBook → 차단 갈래 문장을 기계로 뺀다(책 3문장 이하 · 어느 장도 문장 1/3 미만, 호출 0). 넘으면 검사 실패(four_block) + 저장 장 버림 표시.
 *  7. createPaidV1Snapshot으로 묶는다(draft = 장 본문, evidencePacket = paid-book-v1 json).
 * 생각 설정은 호출별 칸(첫 호출 SETTINGS.C4 — adaptive · high, 이어 쓰기 CONTINUATION_THINKING — adaptive · medium). 운영 MODEL_OPTIONS는 쓰지 않는다.
 * 이어 쓰기 출력 하한은 continuationMinTokens(남은 장 × 장당 본문 × 1.3 + 생각 몫)로 계산한다 — 상한이 모자라면 부르지 않는다(cost_cap).
 */
import { priceFor, streamCompletion, type LlmThinkingSetting, type LlmUsage, type StreamCompletionInput, type StreamCompletionResult } from "@/lib/llm";
import type { ProductPreviewProductType, ProductPreviewSnapshot } from "@/lib/report-generation/productPreviewSnapshot";
import type { ReportInputPayload } from "@/lib/report-generation/reportInputTypes";
import type { ChapterMeta, WriterMeta } from "@/lib/writer/book";
import type { BookChapter, ChapterSource } from "@/lib/writer/format";
import type { PriorBooks } from "@/lib/writer/prior";
import { writerKnowledge, type V5BuildDeps } from "@/lib/writer/publish";
import { classifyCall, rawKey, THINKING_RESERVE_TOKENS, thinkingKey, type CallClass, type CallKind, type CallLog, type ChapterSink, type RawEntry, type WriterCache, type WriterRun } from "@/lib/writer/runner";
import { splitSentences } from "@/lib/writer/safety/patterns";
import { PAID_BOOK_FORMAT, SETTINGS } from "./book";
import { BLOCKING_IDS, checkBook, CITE_ANY, parseManuscript, readableText, type CheckResult, type Flag } from "./check";
import { CROSSWALK_VERSION } from "./crosswalk";
import type { SnapshotRecord } from "./measure/snapshot";
import { bookMbti } from "./measure/mbti";
import { paidPeopleOf, type PaidV1Input } from "./order/input";
import { inputMbti } from "./people";
import { buildProductBook, type ProductBook } from "./products/books";
import { buildContinuationInput, PAID_CONTINUATION_VERSION, PAID_DEFAULT_GUIDE, PAID_GUIDES, PAYLOAD_DIRECTIVES, type PaidGuide, type WriterInput } from "./prompt";
import { createPaidV1Snapshot, PAID_V1_DRAFT_VERSION, PAID_V1_PRODUCT_VERSION, type PaidV1Chapter, type PaidV1Draft, type PaidV1Evidence } from "./snapshot";
import { firmContra, guidanceSources, inputChecks, type InputFlag } from "./textChecks";

/** 장 저장 행의 꼴 표지(chapters_save — SQL은 json object인지만 본다). v5 장(BookChapter)과 섞이지 않게 읽을 때 이 표지만 받는다. */
export const PAID_STORE_FORMAT = "paid-v1";
/** 답 3: 기계로 빼는 문장은 책 전체 3개까지. */
export const REMOVE_MAX_BOOK = 3;
/** 답 3: 한 장에서 문장 3분의 1 이상을 잃으면 한도를 넘는다. */
export const REMOVE_CHAPTER_SHARE = 1 / 3;
/** 첫 호출: 비용 상한으로 깎은 출력 한도가 이보다 작으면 부르지 않는다(본문을 끝까지 쓸 수 없는 호출 — 감독이 cost_cap으로 결론). */
export const PAID_MIN_OUTPUT_TOKENS = 16_000;
/**
 * P3 답 2 · 1장 2-②(2026-12-03): 이어 쓰기 최소 한도는 고정 숫자 대신 계산한다 — 남은 장 수 × 장당 본문 토큰 × 1.3 + 생각 몫.
 * 장당 본문 토큰 = 상품별 실측 중앙값: 유료 원장의 끝까지 쓴 C4 책(생각 켬)의 (출력 − 생각 토큰) ÷ 장 수.
 *   종합 12권(r1~r5 · e1) · 커리어 1권(c1) · 연애 2권(c1 · c4) · 궁합 3권(c1 · c2 · c4) · 세운 3권(c2 · c3 · e1) · 대운 2권(c2 · c3).
 * 생각 몫 = THINKING_RESERVE_TOKENS(36,000 — v5 HOTFIX-W1 「출력 한도 = 본문 + 생각 몫」과 같은 값). 상한이 이만큼 남지 않으면 부르지 않는다(cost_cap → 감독이 결론 · 환불).
 */
export const BODY_TOKENS_PER_CHAPTER: Readonly<Record<string, number>> = { saju_mbti_full: 1217, career_money_study: 1480, love_marriage_child: 1058, saju_mbti_compatibility: 890, annual_fortune: 504, major_fortune: 554 };
export const CONTINUATION_BODY_MARGIN = 1.3;
/** 상품을 모르면 가장 큰 장당 값으로 잡는다(덜 잡아 끊기는 쪽보다 부르지 않는 쪽). */
export function continuationMinTokens(product: string, remaining: number): number {
  const per = BODY_TOKENS_PER_CHAPTER[product] ?? Math.max(...Object.values(BODY_TOKENS_PER_CHAPTER));
  return Math.ceil(Math.max(0, remaining) * per * CONTINUATION_BODY_MARGIN) + THINKING_RESERVE_TOKENS;
}
/** P3 답 2 · 1장 2-③: 이어 쓰기는 effort medium(앞 장 원문과 계획이 이미 있어 새로 설계할 것이 적다). 첫 호출은 SETTINGS.C4(high) 그대로. */
export const CONTINUATION_THINKING: LlmThinkingSetting = { type: "adaptive", effort: "medium" };
/** 작가 뒤 검사 · 묶기 · 발행 몫(ms). 검사는 수 ms, 장 저장 · 발행이 수 초. */
const POST_WRITER_MS = 20_000;
/** 시간 예산이 이보다 적게 남으면 부르지 않는다. */
const MIN_WRITER_MS = 60_000;
/** 답 3 한도를 넘은 책의 2차(전체 다시)는 원문 키에 이 표지를 더한다(같은 입력이라도 저장 원문을 다시 쓰지 않는다). */
const REDO_VARIANT = "redo:1";
const ZERO: LlmUsage = { inputTokens: 0, cachedInputTokens: 0, outputTokens: 0 };

export type PaidOrder = {
  readonly input: PaidV1Input;
  /** 주문에 박힌 id로 읽은 측정(받는 사람 = self, 궁합 상대 = partner). 못 읽었으면 loadError(MEASURE_*). */
  readonly self: SnapshotRecord | null;
  readonly partner?: SnapshotRecord | null;
  readonly loadError?: string | null;
  readonly codeSha?: string | null;
};
/**
 * P3-7c(2026-12-04): 개발 배관 도구(tools/paid/p3-pipeline.ts)만 넘기는 칸 — 운영 감독은 넘기지 않는다.
 * P3-8(P3-7c 답 1장 1 · 2): 넘기지 않으면 지침은 운영 기본 PAID_DEFAULT_GUIDE(v16, P-4a), 생각 표시는 없음(운영 · 개발 도구 모두 기본 「표시 없음」).
 * paidGuide: 작가 지침 판(첫 호출 · 이어 쓰기 같은 판). firstThinkingDisplay: 첫 호출만 생각 요약을 받는다(이어 쓰기는 CONTINUATION_THINKING 그대로).
 */
export type PaidBuildDeps = V5BuildDeps & { readonly paidGuide?: PaidGuide; readonly firstThinkingDisplay?: "summarized" };
export type PaidBuildArgs = { readonly payload: ReportInputPayload; readonly reportId: string; readonly policyAt: string; readonly sink: ChapterSink; readonly recover?: boolean; readonly deps?: PaidBuildDeps; readonly prior?: PriorBooks; readonly order: PaidOrder };
export type PaidBuilt = { snapshot: ProductPreviewSnapshot; meta: WriterMeta; run: WriterRun | null };

export type RawChapter = { readonly n: number; readonly title: string; readonly text: string };
type Stored = { readonly format?: unknown; readonly n?: unknown; readonly title?: unknown; readonly text?: unknown; readonly void?: unknown; readonly reason?: unknown };
type DoneChapter = RawChapter & { readonly source: ChapterSource };
const HEADER = /^##\s+(\d+)\.\s*(.+)$/;

/** 원문 → 장(「## n. 제목」 줄로 나눈다 — parseManuscript와 같은 머리글 규칙). 첫 머리글 앞 글은 버린다. text = 머리글 아래 원문(근거 표시 포함). */
export function splitRawChapters(raw: string): RawChapter[] {
  const out: { n: number; title: string; lines: string[] }[] = [];
  for (const line of raw.split("\n")) {
    const h = HEADER.exec(line.trim());
    if (h) { out.push({ n: Number(h[1]), title: h[2].trim(), lines: [] }); continue; }
    out.at(-1)?.lines.push(line);
  }
  return out.map(c => ({ n: c.n, title: c.title, text: c.lines.join("\n").trim() }));
}
export const joinRawChapters = (cs: readonly RawChapter[]) => cs.map(c => `## ${c.n}. ${c.title}\n\n${c.text}`).join("\n\n");
/** from, from+1 … 차례인 장만 받는다(이어 쓰기가 앞 장을 다시 쓰면 그 장은 건너뛰고, 번호가 어긋나거나 본문이 비면 거기서 멈춘다). */
function acceptChapters(cs: readonly RawChapter[], from: number, last: number): RawChapter[] {
  const out: RawChapter[] = [];
  for (const c of cs) { if (!out.length && c.n < from) continue; if (c.n !== from + out.length || c.n > last || !c.text) break; out.push(c); }
  return out;
}
/** 받는 글에서 끝난 장(다음 머리글이 시작된 장)을 알려 준다. 줄 단위로 한 번씩만 본다. */
function chapterWatcher(onDone: (c: RawChapter) => void) {
  let buf = "", scanned = 0, cur: { n: number; title: string; body: number } | null = null;
  return (delta: string) => {
    buf += delta;
    for (let i = buf.indexOf("\n", scanned); i >= 0; i = buf.indexOf("\n", scanned)) {
      const start = scanned, h = HEADER.exec(buf.slice(start, i).trim()); scanned = i + 1;
      if (!h) continue;
      if (cur) onDone({ n: cur.n, title: cur.title, text: buf.slice(cur.body, start).trim() });
      cur = { n: Number(h[1]), title: h[2].trim(), body: scanned };
    }
  };
}

// ── 답 3: 차단 갈래 문장 기계로 빼기 ─────────────────────────────────
export type RemovedSentence = { readonly chapter: number; readonly paragraph: number; readonly sentence: string; readonly ids: readonly string[]; readonly reasons: readonly string[] };
export type Removal = { readonly ok: boolean; readonly chapters: readonly RawChapter[]; readonly removed: readonly RemovedSentence[]; readonly problems: readonly string[] };
const clean = (l: string) => l.replace(CITE_ANY, "").replace(/\s{2,}/g, " ").trim();
const citesOf = (l: string) => (l.match(CITE_ANY) ?? []).map(x => x.trim());
const emptyRest = (s: string) => /^[\s\-*•·\d.)]*$/.test(s);
/** 장 원문의 p번째 문단(1부터 — parseManuscript와 같이 빈 줄 · ### 줄로 나눈다)에서 문장 s를 뺀다. 근거 표시는 남긴다. 못 찾으면 null. */
export function removeSentence(text: string, p: number, s: string): string | null {
  const lines: (string | null)[] = text.split("\n");
  const blocks: number[][] = []; let cur: number[] = [];
  lines.forEach((l, i) => { const t = (l ?? "").trim(); if (!t || /^###\s/.test(t)) { if (cur.length) blocks.push(cur); cur = []; } else cur.push(i); });
  if (cur.length) blocks.push(cur);
  const block = blocks[p - 1];
  if (!block) return null;
  const cut = (body: string) => { const at = body.indexOf(s); return at < 0 ? null : (body.slice(0, at) + body.slice(at + s.length)).replace(/\s{2,}/g, " ").trim(); };
  let done = false;
  for (const i of block) {
    const l = lines[i]!.trim(), pre = /^\[결론\]\s*/.exec(l)?.[0] ?? "", rest = cut(clean(l.slice(pre.length)));
    if (rest === null) continue;
    const cs = citesOf(l);
    lines[i] = emptyRest(rest) ? null : [`${pre}${rest}`, ...cs].join(" ");
    // 줄이 비면 근거 표시는 같은 문단의 남은 줄에 붙인다(절 근거 표시 검사가 그대로 보게).
    if (lines[i] === null && cs.length) { const other = block.find(j => j !== i && lines[j] !== null); if (other !== undefined) lines[other] = `${lines[other]} ${cs.join(" ")}`; }
    done = true; break;
  }
  if (!done) {
    // 문장이 줄을 넘어 이어지면(목록 · 줄바꿈 문단) 그 문단을 한 줄로 합쳐 뺀다.
    const all = block.map(i => lines[i]!.trim()).join(" "), pre = /^\[결론\]\s*/.exec(all)?.[0] ?? "", rest = cut(clean(all.slice(pre.length)));
    if (rest === null) return null;
    const cs = citesOf(all);
    block.forEach((i, k) => { lines[i] = k === 0 && !emptyRest(rest) ? [`${pre}${rest}`, ...cs].join(" ") : null; });
  }
  return lines.filter((l): l is string => l !== null).join("\n").trim();
}
/** 차단 갈래(BLOCKING_IDS) 문장을 뺀다. 한도: 책 REMOVE_MAX_BOOK문장 · 어느 장도 REMOVE_CHAPTER_SHARE 미만. 한도를 넘거나 문장을 못 찾으면 ok=false(원고는 그대로). */
export function removeBlocking(chapters: readonly RawChapter[], flags: readonly Flag[]): Removal {
  const parsed = parseManuscript(joinRawChapters(chapters));
  const problems: string[] = [], by = new Map<string, { chapter: number; paragraph: number; sentence: string; ids: Set<string>; reasons: string[] }>();
  for (const f of flags.filter(x => BLOCKING_IDS.includes(x.id))) {
    const para = f.paragraph >= 1 ? parsed.find(c => c.n === f.chapter)?.paragraphs[f.paragraph - 1] : undefined;
    const s = para ? splitSentences(para.text).find(x => f.detail.endsWith(`: ${x}`)) : undefined;
    if (!s) { problems.push(`${f.id} ${f.chapter}장 ${f.paragraph}문단: 문장을 찾지 못함`); continue; }
    const k = `${f.chapter}|${f.paragraph}|${s}`, e = by.get(k) ?? { chapter: f.chapter, paragraph: f.paragraph, sentence: s, ids: new Set<string>(), reasons: [] };
    e.ids.add(f.id); e.reasons.push(f.detail.slice(0, Math.max(0, f.detail.length - s.length - 2)).slice(0, 200)); by.set(k, e);
  }
  const removed: RemovedSentence[] = [...by.values()].map(e => ({ chapter: e.chapter, paragraph: e.paragraph, sentence: e.sentence, ids: [...e.ids], reasons: e.reasons }));
  if (removed.length > REMOVE_MAX_BOOK) problems.push(`책 ${removed.length}문장 > ${REMOVE_MAX_BOOK}`);
  for (const n of new Set(removed.map(r => r.chapter))) {
    const total = (parsed.find(c => c.n === n)?.paragraphs ?? []).reduce((a, p) => a + splitSentences(p.text).length, 0), cut = removed.filter(r => r.chapter === n).length;
    if (cut >= total * REMOVE_CHAPTER_SHARE - 1e-9) problems.push(`${n}장 ${cut}/${total}문장(3분의 1 이상)`);
  }
  if (problems.length) return { ok: false, chapters, removed, problems };
  const out = chapters.map(c => ({ ...c }));
  // 같은 장 안에서는 뒤 문단부터 뺀다(앞 문단이 비어도 뒤 번호가 밀리지 않게).
  for (const r of [...removed].sort((x, y) => x.chapter - y.chapter || y.paragraph - x.paragraph)) {
    const i = out.findIndex(c => c.n === r.chapter), next = i >= 0 ? removeSentence(out[i].text, r.paragraph, r.sentence) : null;
    if (next === null) return { ok: false, chapters, removed, problems: [`${r.chapter}장 ${r.paragraph}문단: 빼지 못함`] };
    out[i] = { ...out[i], text: next };
  }
  return { ok: true, chapters: out, removed, problems: [] };
}

// ── 빌더 ───────────────────────────────────────────────────────────
const kstDate = (iso: string) => new Date(Date.parse(iso) + 9 * 3_600_000).toISOString().slice(0, 10);
const PRODUCT_TITLE: Readonly<Record<string, string>> = { saju_mbti_full: "종합 리포트", career_money_study: "커리어 · 돈 · 공부", love_marriage_child: "연애 · 결혼 · 자녀", saju_mbti_compatibility: "궁합", annual_fortune: "세운", major_fortune: "대운" };
async function cacheGet(c: WriterCache | null | undefined, key: string): Promise<RawEntry | null> { try { return c ? await c.get(key) : null; } catch { return null; } }
/** 최악 비용(입력 × 1.1토큰 + 출력 한도)이 상한 안에 들게 출력 한도를 깎는다(tools/llm/budget.worstCost와 같은 식). */
export function clipMaxTokens(model: string, input: Pick<WriterInput, "system" | "user">, want: number, capUsd: number | undefined): number {
  const p = priceFor("anthropic", model);
  if (capUsd === undefined || !p) return want;
  const inTok = Math.ceil((input.system.length + input.user.length) * 1.1);
  return Math.max(0, Math.min(want, Math.floor((capUsd * 1e6 - inTok * p.input) / p.output)));
}

export async function buildPaidV1Snapshot(a: PaidBuildArgs): Promise<PaidBuilt> {
  const deps = a.deps ?? {};
  const now = deps.now ?? Date.now, started = now();
  const provider = "anthropic" as const, model = deps.model ?? SETTINGS.C4.model;
  const thinking: LlmThinkingSetting = { type: "adaptive", effort: (SETTINGS.C4.effort ?? "high") as "high", ...(deps.firstThinkingDisplay ? { display: deps.firstThinkingDisplay } : {}) };
  const product = a.payload.productKey as ProductPreviewProductType;
  const calls: CallLog[] = [], raws: RawEntry[] = [];
  const pseudo = (kind: CallKind, error: string, cls?: CallClass) => calls.push({ kind, provider, model, finish: "error", error, usage: ZERO, costUsd: 0, requestId: null, ms: 0, chars: 0, maxTokens: 0, ...(cls ? { cls } : {}) });
  let stale = false, capped = false, cls: CallClass | undefined;

  // 묶기(완성 · 미완성 모두 같은 꼴 — 미완성은 감독이 발행하지 않는다).
  const pack = (x: { pb: ProductBook | null; chapters: readonly ChapterMeta[]; final: readonly RawChapter[]; evidence?: Record<string, unknown> }): PaidBuilt => {
    const usage = calls.reduce((s, c) => ({ inputTokens: s.inputTokens + c.usage.inputTokens, cachedInputTokens: s.cachedInputTokens + c.usage.cachedInputTokens, outputTokens: s.outputTokens + c.usage.outputTokens }), { ...ZERO });
    const costUsd = Math.round(calls.reduce((s, c) => s + (c.costUsd ?? 0), 0) * 1e6) / 1e6;
    const writer = calls.some(c => c.chars > 0) || x.chapters.some(c => c.source !== "deterministic") ? { provider, model } : null;
    const callName = x.pb?.m.person.callName ?? "";
    const draft: PaidV1Draft = { version: PAID_V1_DRAFT_VERSION, productType: product, productVersion: PAID_V1_PRODUCT_VERSION,
      title: `${product === "annual_fortune" && x.pb?.spec.year ? `${x.pb.spec.year} ` : ""}${PRODUCT_TITLE[product] ?? product}${callName ? ` · ${callName}님` : ""}`, callName,
      sheet: x.pb?.sheet ?? [], facts: x.pb?.facts ?? [],
      chapters: x.final.map((c): PaidV1Chapter => ({ n: c.n, id: x.pb?.plan.find(p => p.n === c.n)?.id ?? "", title: c.title, text: readableText(c.text).replace(/\n{3,}/g, "\n\n").trim() })) };
    const generatedAt = new Date(now()).toISOString();
    const evidence: PaidV1Evidence = { format: PAID_BOOK_FORMAT, productType: product, reportId: a.reportId, generatedAt, policyAt: a.policyAt, input: a.payload, paidV1: a.order.input,
      ...(x.pb ? evidenceOf(x.pb, a.order) : {}), calls: calls.map(c => { const { key, ...rest } = c; void key; return rest; }), ...x.evidence };
    const meta: WriterMeta = { writer, promptVersion: x.pb?.input.version ?? PAID_GUIDES[PAID_DEFAULT_GUIDE].version, knowledgeVersion: x.pb ? writerKnowledge().version : "", briefVersion: PAID_V1_PRODUCT_VERSION, briefHash: x.pb?.input.hash ?? "",
      tokens: { input: usage.inputTokens, cachedInput: usage.cachedInputTokens, output: usage.outputTokens }, costUsd, calls, durationMs: now() - started, chapters: x.chapters,
      safety: { deletions: Number((x.evidence?.removed as unknown[] | undefined)?.length ?? 0), byRule: {}, warnings: Number((x.evidence?.check as CheckResult | undefined)?.blocking ?? 0) }, recovered: false, raw: raws };
    const run: WriterRun = { drafts: new Map(), calls, stale, usage, costUsd, outputChars: calls.reduce((s, c) => s + c.chars, 0), writer, fallback: null, cover: null, raw: raws, capped,
      exhausted: cls === "thinking_exhausted" ? 1 : null, ladderEnd: false };
    return { snapshot: createPaidV1Snapshot({ reportId: a.reportId, createdAtIso: generatedAt, draft, evidence }), meta, run };
  };
  const metaOf = (pb: ProductBook, have: readonly DoneChapter[], reason?: (n: number) => string | undefined): ChapterMeta[] => pb.plan.map(p => {
    const c = have.find(x => x.n === p.n), r = reason?.(p.n);
    return { n: p.n, id: p.id, title: p.title, source: c ? c.source : "deterministic", ...(r ? { reason: r } : !c ? { reason: "missing" } : {}), chars: c ? readableText(c.text).length : 0, evidence: [] };
  });

  // 1. 측정 스냅샷 → 재료
  if (!a.order.self || a.order.loadError) {
    const code = a.order.loadError ?? "MEASURE_MISSING";
    pseudo("first", `measure:${code}`, code.endsWith("UNAVAILABLE") ? "connection" : "other");
    return pack({ pb: null, chapters: [{ n: 1, id: "measure", title: "", source: "deterministic", reason: `measure:${code}`, chars: 0, evidence: [] }], final: [] });
  }
  const { spec, find } = paidPeopleOf(a.payload, a.order.input, { self: a.order.self, partner: a.order.partner ?? null });
  const { k, version: kv } = writerKnowledge();
  const dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
  // P3-7c 답 2장 a(P3-8) → P3-8 답 2장(P-4a): 운영 기본 지침 v16(PAID_DEFAULT_GUIDE). deps.paidGuide는 개발 배관만 넘긴다(기록 재현 v13 · v14 · v15).
  const pb = buildProductBook(spec, kstDate(a.policyAt), kv, dims, find, deps.paidGuide ?? PAID_DEFAULT_GUIDE);
  const plan = pb.plan, last = plan.at(-1)?.n ?? 0;

  // 2. 작가 입력 검사(답 5) — 걸리면 부르지 않는다.
  const pre: InputFlag[] = inputChecks(pb.input.payload, firmContra(pb.m));
  if (pre.length) {
    pseudo("first", `input_check:${[...new Set(pre.map(f => f.id))].join(",")}`, "other");
    return pack({ pb, chapters: metaOf(pb, [], () => "input_check"), final: [], evidence: { inputFlags: pre } });
  }

  // 3. 저장된 장
  let loaded: readonly { n: number; source: ChapterSource; chapter: BookChapter }[] = [];
  try { loaded = await a.sink.load(); } catch { loaded = []; }
  const stored = loaded.map(s => ({ n: s.n, source: s.source, c: s.chapter as unknown as Stored })).filter(x => x.c && x.c.format === PAID_STORE_FORMAT);
  const redo = stored.some(x => x.c.void === true);
  const done: DoneChapter[] = [];
  if (!redo) for (let n = 1; n <= last; n++) {
    const x = stored.find(s => s.n === n && typeof s.c.text === "string" && s.c.text && typeof s.c.title === "string");
    if (!x) break;
    done.push({ n, title: String(x.c.title), text: String(x.c.text), source: x.source === "continuation" ? "continuation" : "writer" });
  }
  const storeOf = (c: RawChapter) => ({ format: PAID_STORE_FORMAT, n: c.n, title: c.title, text: c.text }) as unknown as BookChapter;

  // 4 · 5. 작가 1회(첫 호출 또는 이어 쓰기)
  const fresh: DoneChapter[] = [];
  let continuation: Record<string, unknown> | null = null;
  const variantOf = (t: LlmThinkingSetting) => [thinkingKey(t), redo ? REDO_VARIANT : ""].filter(Boolean).join("|");
  const firstKey = rawKey(model, pb.input.system, pb.input.user, variantOf(thinking));
  if (done.length < last) {
    // 끝까지 받은 첫 원문이 저장소에 있으면(작가는 끝냈는데 발행 전에 함수가 죽음) 그 원문으로 묶는다(호출 0).
    const firstHit = await cacheGet(deps.cache, firstKey);
    const useFirst = firstHit?.finish === "complete" && firstHit.text ? firstHit : null;
    const kind: CallKind = useFirst || !done.length ? "first" : "continuation";
    const base = useFirst ? [] : done;
    const input = kind === "continuation" ? buildContinuationInput(pb.input, plan, done) : pb.input;
    const callThinking: LlmThinkingSetting = kind === "continuation" ? CONTINUATION_THINKING : thinking;
    const key = kind === "first" ? firstKey : rawKey(model, input.system, input.user, variantOf(callThinking));
    // 첫 호출은 고정 하한, 이어 쓰기는 남은 장으로 계산한 하한(답 2 · 1장 2-②).
    const minOut = kind === "continuation" ? continuationMinTokens(pb.product, last - base.length) : PAID_MIN_OUTPUT_TOKENS;
    const from = base.length + 1, source: ChapterSource = kind === "first" ? "writer" : "continuation";
    const savedNs = new Set<number>();
    let chain: Promise<void> = Promise.resolve(), saveErrors = 0;
    const controller = new AbortController();
    const save = (c: RawChapter) => {
      if (savedNs.has(c.n)) return;
      savedNs.add(c.n);
      chain = chain.then(async () => {
        if (stale) return;
        try { if (!(await a.sink.save({ n: c.n, source, chapter: storeOf(c), total: last }))) { stale = true; controller.abort(); } }
        catch { saveErrors++; }
      });
    };
    const hit = kind === "first" ? useFirst : await cacheGet(deps.cache, key).then(e => (e?.finish === "complete" && e.text ? e : null));
    let text = "", complete = false;
    if (hit) {
      text = hit.text; complete = true;
      calls.push({ kind, provider, model, finish: "complete", usage: ZERO, costUsd: 0, requestId: null, ms: 0, chars: text.length, maxTokens: 0, cached: true, key });
      raws.push(hit);
    } else {
      const maxOut = clipMaxTokens(model, input, pb.maxTokens, deps.costCapUsd);
      const left = (deps.budgetMs ?? 680_000) - (now() - started) - POST_WRITER_MS;
      if (maxOut < minOut) { capped = true; pseudo(kind, "cost_cap"); }
      else if (left < MIN_WRITER_MS) pseudo(kind, "time");
      else {
        let expected = from, broken = false;
        const watch = chapterWatcher(c => { if (broken || (expected === from && c.n < from)) return; if (c.n !== expected || c.n > last || !c.text) { broken = true; return; } expected++; save(c); });
        const req: StreamCompletionInput = { provider, model, system: input.system, user: input.user, maxOutputTokens: maxOut, timeoutMs: left, cacheSystem: false, thinking: callThinking, onText: watch, signal: controller.signal,
          ...(deps.fetchImpl ? { fetchImpl: deps.fetchImpl } : {}), ...(deps.apiKey ? { apiKey: deps.apiKey } : {}) };
        const t0 = now();
        const r: StreamCompletionResult = await (deps.stream ?? streamCompletion)(req);
        text = r.text; complete = r.finishReason === "complete";
        const got = acceptChapters(splitRawChapters(text), from, last);
        const missingAfter = last - (base.length + (complete ? got.length : Math.max(0, got.length - 1)));
        cls = classifyCall(r, missingAfter);
        calls.push({ kind, provider, model, finish: r.finishReason, ...(r.error ? { error: r.error.code } : {}), usage: r.usage, costUsd: r.costUsd, requestId: r.requestId, ms: now() - t0, chars: text.length, maxTokens: maxOut, key,
          ...(cls ? { cls } : {}), stop: r.observed?.stop ?? null, ...(r.observed?.sent ? { sent: r.observed.sent } : {}), ...(r.observed?.blocks ? { blocks: r.observed.blocks } : {}),
          firstTextMs: r.observed?.firstTextMs ?? null, ...(r.observed?.thinkingTokens !== undefined ? { thinkingTokens: r.observed.thinkingTokens } : {}) });
        const entry: RawEntry = { key, kind, provider, model, chapters: plan.filter(p => p.n >= from).map(p => p.n), finish: r.finishReason, text, costUsd: r.costUsd ?? 0 };
        raws.push(entry);
        if (complete && text && deps.cache && !stale) { try { await deps.cache.put(entry, { system: input.system, user: input.user }); } catch { /* 장 저장이 남는다 */ } }
      }
    }
    if (kind === "continuation") continuation = { from, inputHash: input.hash, version: PAID_CONTINUATION_VERSION, written: done.map(c => c.n), cached: Boolean(hit), effort: callThinking.effort, minTokens: minOut };
    // 끝까지 받았으면 받은 장 모두, 끊겼으면 마지막(쓰다 만) 장은 버린다(답 4).
    const split = splitRawChapters(text), got = acceptChapters(split, from, last);
    const keep = complete ? got : got.length && got.at(-1)!.n === split.at(-1)?.n ? got.slice(0, -1) : got;
    for (const c of keep) save(c);
    await chain;
    for (const c of keep) fresh.push({ ...c, source });
    if (saveErrors) continuation = { ...(continuation ?? {}), saveErrors };
    if (useFirst) done.length = 0;
  }
  const have: DoneChapter[] = [...done, ...fresh.filter(f => !done.some(d => d.n === f.n))].sort((x, y) => x.n - y.n);
  if (stale) return pack({ pb, chapters: metaOf(pb, have), final: have, evidence: { continuation } });
  if (have.length < last) return pack({ pb, chapters: metaOf(pb, have), final: have, evidence: { continuation } });

  // 6. 검사 → 차단 갈래 기계로 빼기(답 3)
  const guidance = guidanceSources(pb.input.system, plan, PAYLOAD_DIRECTIVES);
  const rawAll = joinRawChapters(have);
  const check0 = checkBook(rawAll, pb.m, plan, { guidance });
  let final: readonly RawChapter[] = have, check = check0, removal: Removal | null = null;
  if (check0.hard > 0) {
    removal = removeBlocking(have, check0.flags);
    if (removal.ok) { final = removal.chapters; check = checkBook(joinRawChapters(final), pb.m, plan, { guidance }); if (check.hard > 0) removal = { ...removal, ok: false, problems: [`빼고도 차단 ${check.hard}건`] }; }
    if (!removal.ok) {
      // 한도를 넘음 = 검사 실패 → 감독 2차(전체 다시). 저장된 장에 버림 표시를 남겨 2차가 이어 쓰지 않게 한다.
      for (let n = 1; n <= last && !stale; n++) { try { if (!(await a.sink.save({ n, source: "writer", chapter: { format: PAID_STORE_FORMAT, n, void: true, reason: "four_block:limit" } as unknown as BookChapter }))) stale = true; } catch { /* 2차가 같은 장을 다시 검사한다 */ } }
      const held = new Set(check0.flags.filter(f => BLOCKING_IDS.includes(f.id)).map(f => f.chapter));
      return pack({ pb, chapters: metaOf(pb, have, n => (held.has(n) ? `four_block:limit:${[...new Set(check0.flags.filter(f => f.chapter === n && BLOCKING_IDS.includes(f.id)).map(f => f.id))].join(",")}` : undefined)),
        final: have, evidence: { continuation, check: check0, removal: { problems: removal.problems, candidates: removal.removed } } });
    }
  }
  // 7. 묶기(장 글자 수는 뺀 뒤 원고로)
  const kept = have.map(h => ({ ...h, text: final.find(f => f.n === h.n)?.text ?? h.text }));
  return pack({ pb, chapters: metaOf(pb, kept), final, evidence: { continuation, raw: rawAll, check, ...(removal ? { checkBeforeRemoval: check0, removed: removal.removed } : { removed: [] }) } });
}

/** paid-book-v1 json의 재료 칸(tools/paid book.ts buildBook과 같은 칸 이름). */
function evidenceOf(pb: ProductBook, order: PaidOrder): Record<string, unknown> {
  const m = pb.m;
  return {
    product: pb.product, title: pb.title, spec: pb.spec, asOf: m.asOf,
    person: { callName: m.person.callName, gender: m.person.gender, birth: m.person.birth, mbti: inputMbti(m.person), ...(bookMbti(m.person).computed ? { mbtiComputed: bookMbti(m.person).type } : {}) },
    time: { precision: m.time.precision, clock: m.time.clock, ...(m.time.approx ? { approx: m.time.approx } : {}), policy: m.time.policy, pillars: m.time.pillars, methods: m.time.methods ?? null, chartLines: m.time.chartLines, notes: m.time.notes, ...(m.time.assumed ? { assumed: m.time.assumed } : {}) },
    snapshot: order.self ? { id: order.self.id, schema: order.self.data.schema, data: order.self.data } : null,
    ...(order.partner ? { partnerSnapshot: { id: order.partner.id, schema: order.partner.data.schema, data: order.partner.data } } : {}),
    engines: { saju: { calendarVersion: m.saju.calculationVersion, pillars: m.saju.pillars }, ziwei: m.ziwei ? { calcVersion: m.ziwei.calcVersion, lifePalace: m.ziwei.lifePalace, fiveClass: m.ziwei.fiveClass } : null },
    versions: { ...m.versions, crosswalk: CROSSWALK_VERSION, prompt: pb.input.version ?? PAID_GUIDES[PAID_DEFAULT_GUIDE].version, continuation: PAID_CONTINUATION_VERSION, code: order.codeSha ?? null },
    ...(m.partner ? { partner: { callName: m.partner.person.callName, gender: m.partner.person.gender, mbti: inputMbti(m.partner.person), measured: Boolean(m.partner.person.snapshot) } } : {}),
    cards: m.cards, judgements: m.judgements, plan: pb.plan, facts: pb.facts, ...(pb.input.dropped.length ? { dropped: pb.input.dropped } : {}),
    writer: { ...SETTINGS.C4, maxTokens: pb.maxTokens }, prompt: { inputHash: pb.input.hash, systemChars: pb.input.system.length, userChars: pb.input.user.length },
  };
}
