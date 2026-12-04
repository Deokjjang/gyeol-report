/**
 * P3-6 배관 1권(P3 답 2장): 로컬 Supabase · 실제 결제 워커 경로(runPublicPaidReportJob → runPaidV1Job → 감독 → buildPaidV1Snapshot → finish_job)로
 * 종합 P1(유나) 한 권 — 8장 머리 앞에서 일부러 끊고(stop_sequences "\n## 8.") → 2분 뒤 다음 시도가 7장부터 이어 써서 발행 → 열람(임시 보기) → 서재.
 *   개발 서버(다른 창): PORT=3230 pnpm dev:v5
 *   무료 연습(가짜 스트림, 호출 0): pnpm exec tsx --import ./tools/paid/server-only-stub.mjs tools/paid/p3-pipeline.ts --mock --base http://localhost:3230 --out <폴더>
 *   실제(1회, 재시도 없음):         pnpm exec tsx --import ./tools/paid/server-only-stub.mjs tools/paid/p3-pipeline.ts --budget 1.20 --base http://localhost:3230 --out <폴더>
 *   P3-7c(--p37c, 2026-12-04):     지침 v15(빌더 deps.paidGuide) · 첫 호출 생각 표시 summarized(deps.firstThinkingDisplay) · 주문 상한은 운영 기본값 계산 그대로(orderCostCap — ORDER_COST_CAP_USD를 넣지 않음).
 *                                  실행 예산 상한 $1.66(덕짱 12-04 채팅 승인: 주문 상한 $1.65 + 반올림 $0.01). 끊는 자리 · 이어 쓰기(medium) · 발행 → 임시 보기 → 서재는 P3-6과 같다. 파일 이름 앞머리 p37c.
 * 안전:
 * - 로컬 가드(서버 · DB 주소 localhost). 이 과정의 SUPABASE 값은 `supabase status`에서만 — 운영 env를 읽지 않고, 토스 · 텔레그램 · OpenAI 등 운영 키 이름은 시작할 때 지운다.
 * - 토스 취소(refundNow) · 결론 알림(concluded) · 처리 봇(notify)은 주입으로 잡아 두기만 한다(밖으로 안 나감).
 * - Anthropic 키는 .env.development.local에서 읽어 작가 deps에만 넘긴다(process.env에 넣지 않음 · 출력 안 함). 모든 호출은 tools/llm/budget.ts 관문(범위 paid-v1, 실행 예산).
 * - 주문 상한 ORDER_COST_CAP_USD = 예산 − $0.01(이 과정에서만): SQL에 남는 비용과 원장 비용의 반올림 차이로 관문이 거절하지 않게.
 * - 로컬 큐에 다른 단계가 남긴 집을 수 있는 작업이 있어, 이 주문 작업의 next_retry_at만 앞당겨 먼저 집히게 하고, 다른 주문을 집으면 그 자리에서 멈춘다.
 */
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { assertLocal, localSupabase, psql, readEnvFile } from "../../scripts/dev/local";
import { DEV_EMAIL, DEV_PASSWORD, prepareLocalDb } from "../../scripts/dev/v5-db";
import { budgetGate, readLedger, spent } from "../llm/budget";
import { streamCompletion, type StreamCompletionInput, type StreamCompletionResult } from "../../src/lib/llm";
import { runPublicPaidReportJob } from "../../src/lib/book/paidRuntime";
import { purchaseMetadata } from "../../src/lib/library/model";
import { createLibraryPort } from "../../src/lib/library/supabase";
import { CHECKOUT_NOTICE_VERSION } from "../../src/lib/ops/orders/buyer";
import { createOpsStores } from "../../src/lib/ops/store";
import type { ConclusionNote } from "../../src/lib/ops/generation/alerts";
import { PAID_V1_BINDING } from "../../src/lib/paid/flags";
import { orderCostCap } from "../../src/lib/ops/generation/policy";
import type { PaidGuide } from "../../src/lib/paid/prompt";
import { readableText } from "../../src/lib/paid/check";
import { paidPeopleOf } from "../../src/lib/paid/order/input";
import { loadPaidV1Records } from "../../src/lib/paid/order/job";
import { preparePaidV1 } from "../../src/lib/paid/order/prepare";
import { findPerson } from "../../src/lib/paid/people";
import { buildProductBook } from "../../src/lib/paid/products/books";
import { validatePaidV1Publication, type PaidV1Draft } from "../../src/lib/paid/snapshot";
import { confirmPaidReport } from "../../src/lib/payment/paidReportReliability";
import { createPaidReportReliabilityStore } from "../../src/lib/payment/paidReportReliabilityStore";
import { REPORT_PRICE_KRW } from "../../src/lib/payment/reportProductCatalog";
import { normalizeReportInputPayload } from "../../src/lib/report-generation/reportInputAdapter";
import { WRITER_DISABLED_RUNTIME } from "../../src/lib/report-generation/writerDisabled";
import { writerKnowledge } from "../../src/lib/writer/publish";
import { rawKey, thinkingKey } from "../../src/lib/writer/runner";
import { splitSentences } from "../../src/lib/writer/safety/patterns";
import { mockManuscript } from "./run";

const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const MOCK = process.argv.includes("--mock"), BASE = arg("--base") ?? "http://localhost:3230", OUT = arg("--out");
const BUDGET = MOCK ? 0 : Number(arg("--budget"));
const P37C = process.argv.includes("--p37c"), GUIDE: PaidGuide = P37C ? "v15" : "v13", DISPLAY = P37C ? "summarized" as const : undefined, BUDGET_MAX = P37C ? 1.66 : 1.2;
const PREFIX = `${P37C ? "p37c" : "p36"}${MOCK ? "-mock" : ""}`;
const CUT = "\n## 8.", MODEL = "claude-sonnet-5-5", SCOPE = "paid-v1";
const CONT_MARK = "# 이어 쓰기(이 호출만";
const stop = (why: string, extra: Record<string, unknown> = {}): never => { console.error(`중단: ${why}`); if (OUT) writeFileSync(join(OUT, `${PREFIX}-stopped.json`), JSON.stringify({ why, ...extra }, null, 1)); process.exit(1); };
const kstDate = (iso: string) => new Date(Date.parse(iso) + 9 * 3_600_000).toISOString().slice(0, 10);
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const rec = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const q = (s: string) => s.replace(/'/g, "''");

async function main() {
  if (!OUT) stop("--out 폴더가 없습니다");
  mkdirSync(OUT!, { recursive: true });
  if (!MOCK && !(BUDGET > 0 && BUDGET <= BUDGET_MAX)) stop(`--budget은 0보다 크고 ${BUDGET_MAX.toFixed(2)} 이하(${P37C ? "P3-7c · 덕짱 12-04 승인" : "P3 답 2장 상한"})`);
  assertLocal(BASE, "개발 서버");
  const s = localSupabase();
  // 운영 키 이름은 이 과정에서 지운다(외부로 나갈 길을 막음). Supabase 값은 로컬만.
  for (const k of Object.keys(process.env)) if (/TOSS|TELEGRAM|OPS_BOT|BOT_TOKEN|ANTHROPIC|OPENAI|LLM_|META_|KAKAO|SLACK|RESEND|SENTRY|CRON_SECRET|VERCEL|SUPABASE|OPS_MOCK|OPS_FORCE|ORDER_COST/.test(k)) delete process.env[k];
  Object.assign(process.env, { NODE_ENV: "development", SUPABASE_URL: s.API_URL, NEXT_PUBLIC_SUPABASE_URL: s.API_URL, SUPABASE_SERVICE_ROLE_KEY: s.SERVICE_ROLE_KEY, NEXT_PUBLIC_SUPABASE_ANON_KEY: s.ANON_KEY,
    ...(MOCK || P37C ? {} : { ORDER_COST_CAP_USD: (Math.round((BUDGET - 0.01) * 100) / 100).toFixed(2) }) });
  const apiKey = MOCK ? null : readEnvFile().ANTHROPIC_API_KEY?.trim() || null;
  if (!MOCK && !apiKey) stop("ANTHROPIC_API_KEY가 .env.development.local에 없습니다");

  // 1. 로컬 계정 · 측정 스냅샷(P1 유나 고정 측정)
  const seed = await prepareLocalDb();
  const P1 = findPerson("P1")!, data = P1.snapshot!.data, snapId = randomUUID();
  psql(`insert into public.mirror_snapshots(id,user_id,attempt_no,schema_version,data) select '${snapId}','${seed.userId}',coalesce(max(attempt_no),0)+1,${Number(data.schema)},$j$${JSON.stringify(data)}$j$::jsonb from public.mirror_snapshots where user_id='${seed.userId}';`, { quiet: true });
  const db = createClient(s.API_URL, s.SERVICE_ROLE_KEY, { auth: { persistSession: false } });

  // 2. 결제 준비(라우트와 같은 preparePaidV1 — 판매 스위치는 빈 배열 그대로라 라우트 대신 같은 함수를 직접)
  const at = new Date();
  const n = normalizeReportInputPayload({ productKey: "saju_mbti_full", productSlug: "saju-mbti-full", person: { name: "유나", birthDate: "1999-03-14", birthTime: "08:20", birthTimeUnknown: false, approximateBirthTimeSlot: "", gender: "FEMALE", mbtiType: "ENFP" },
    userContext: { relationshipStatus: "single", jobStatus: "employee", detailJob: "기획자", focusAreas: [] }, productOptions: {} }, { now: () => at });
  if (!n.ok) stop(`입력 정규화 실패: ${n.ok ? "" : n.error}`);
  const payload = (n as { value: import("../../src/lib/report-generation/reportInputTypes").ReportInputPayload }).value;
  const claim = { places: { A: { kind: "kr", code: "11" } }, calendars: { A: { calendar: "solar" } }, adult19: true };
  const prep = await preparePaidV1({ claim, payload, buyerId: seed.userId, at, db });
  if (!prep.ok) stop(`결제 준비 거절: ${prep.ok ? "" : `${prep.code} ${prep.status}`}`);
  const paidV1 = (prep as Extract<typeof prep, { ok: true }>).paidV1, timing = (prep as Extract<typeof prep, { ok: true }>).timing;
  if (paidV1.measure.snapshotId !== snapId) stop("가장 최근 측정이 방금 넣은 P1 스냅샷이 아닙니다");

  // 3. 첫 호출 입력 · 키(빌더와 같은 재료 · 같은 기준일) — 이미 부른 입력이면(원문 저장소 · 원장) 끊김이 재현되지 않으니 부르지 않는다.
  const policyAt = at.toISOString();
  const records = await loadPaidV1Records(db, paidV1, "precheck");
  if (!records.self) stop(`측정 읽기 실패: ${records.loadError}`);
  const people = paidPeopleOf(payload, paidV1, { self: records.self! });
  const { k, version: kv } = writerKnowledge();
  const pb = buildProductBook(people.spec, kstDate(policyAt), kv, new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]])), people.find, GUIDE);
  const plan = pb.plan.map(p => ({ n: p.n, title: p.title }));
  const firstKey = rawKey(MODEL, pb.input.system, pb.input.user, thinkingKey({ type: "adaptive", effort: "high", ...(DISPLAY ? { display: DISPLAY } : {}) }));
  const step = P37C ? "P3-7c" : "P3-6";
  const gate = MOCK ? null : budgetGate({ scope: SCOPE, run: `${step} ${at.toISOString().slice(0, 16)}`, runBudget: BUDGET, stage: `${step} 배관 종합 P1${P37C ? " · v15 · summarized" : ""} · 8장 앞 일부러 끊고 이어 쓰기`, inner: async input => inner(input) });
  if (gate && (gate.cache.get(firstKey) || readLedger().calls.some(c => c.key === firstKey))) stop("같은 첫 호출 입력이 이미 있습니다(원문 저장소 · 원장) — 부르지 않음", { firstKey });
  const before = { scope: spent(readLedger(), SCOPE), b0: spent(readLedger(), "paid-v1-b0") };
  console.log(`준비: 계정 ${seed.user} · 측정 ${snapId.slice(0, 8)} · 기준일 ${kstDate(policyAt)} · 장 ${plan.length} · 지침 ${pb.input.version} · 교차 장 판정 ${pb.plan.find(p => p.id === "cross")?.judgements.join(",")} · 첫 키 ${firstKey.slice(0, 12)} · 결제 준비 ${timing.totalMs}ms(미리 검사 ${timing.precheckMs}ms)`);
  if (!MOCK) console.log(`예산: 범위 ${SCOPE} 누적 $${before.scope.toFixed(4)} (+ b0 $${before.b0.toFixed(4)}) · 이번 실행 $${BUDGET} · 주문 상한 $${orderCostCap("saju_mbti_full")}${process.env.ORDER_COST_CAP_USD ? "(ORDER_COST_CAP_USD)" : "(운영 기본값 계산)"}`);

  // 4. 주문 → 구매자 기록 → 서재 묶기 → 결제 확정(같은 confirm RPC, 토스 승인 응답만 가짜 DONE — v5-paid-e2e와 같음)
  const store = createPaidReportReliabilityStore(process.env);
  const tagId = P37C ? "p37c" : "p36";
  const paymentOrderId = `po_${tagId}${MOCK ? "m" : ""}_${Date.now().toString(36)}`, providerOrderId = `${tagId}_${randomUUID().slice(0, 12)}`;
  const created = await store.call("create_order", { paymentOrderId, providerOrderId, productType: "saju_mbti_full", provider: "toss", amount: REPORT_PRICE_KRW,
    inputSnapshot: { reportInputPayload: payload, bookGeneration: { version: PAID_V1_BINDING, evaluatedAt: policyAt }, paidV1 } });
  if (!created.ok) stop(`create_order 실패: ${created.code}`);
  const ops0 = createOpsStores();
  const attached = await ops0.order.call("attach", { paymentOrderId, userId: seed.userId, name: "로컬 검수", email: DEV_EMAIL, phone: null, noticeVersion: CHECKOUT_NOTICE_VERSION });
  const bound = await createLibraryPort().bind({ orderId: paymentOrderId, buyerId: seed.userId, claimHash: null, ...purchaseMetadata(payload) });
  if (!bound) stop("서재 묶기 실패");
  const confirmed = await confirmPaidReport({ orderId: providerOrderId, paymentKey: `${tagId}-${randomUUID()}`, amount: REPORT_PRICE_KRW }, store,
    async input => ({ ok: true, confirm: { provider: "toss", paymentKeyReceived: true, orderId: input.orderId, amount: input.amount, status: "DONE", approvedAt: new Date().toISOString() } }));
  const reportId = String(confirmed.reportId ?? "");
  if (!confirmed.ok || !reportId) stop(`confirm 실패: ${confirmed.code}`);
  const front = () => psql(`update public.report_generation_jobs set next_retry_at='2026-11-01T00:00:00Z' where order_id='${q(paymentOrderId)}' and status in ('QUEUED','RETRYING');`, { quiet: true });
  console.log(`주문: ${paymentOrderId} · 주문코드 ${attached.orderCode ?? "-"} · 책 ${reportId}`);

  // 5. 주입: 감독 · 주문 · 감사는 로컬 저장소, 토스 · 결론 · 처리 봇은 잡아 두기만. 작가 스트림 = 관문(실제) / 가짜(연습).
  const seen = { refunds: [] as string[], concluded: [] as ConclusionNote[], notified: [] as string[] };
  const callLog: Record<string, unknown>[] = [], sent: Record<string, unknown>[] = [];
  let armed = true, cutDone = false;
  async function inner(input: StreamCompletionInput): Promise<StreamCompletionResult> {
    const t0 = Date.now(), r = await streamCompletion(input), totalMs = Date.now() - t0;
    const no = callLog.length + 1;
    writeFileSync(join(OUT!, `${PREFIX}-call-${no}.md`), r.text);
    if (r.thinkingText) writeFileSync(join(OUT!, `${PREFIX}-call-${no}-thinking.md`), r.thinkingText);
    const cut = !cutDone && r.observed?.stop === "stop_sequence";
    callLog.push({ no, continuation: input.system.includes(CONT_MARK), finish: r.finishReason, error: r.error?.code ?? null, stop: r.observed?.stop ?? null, usage: r.usage, costUsd: r.costUsd, requestId: r.requestId, chars: r.text.length, maxTokens: input.maxOutputTokens,
      thinking: input.thinking ?? null, thinkingTokens: r.observed?.thinkingTokens ?? null, firstTextMs: r.observed?.firstTextMs ?? null, totalMs, blocks: r.observed?.blocks ?? null, thinkingChars: r.thinkingText?.length ?? 0, convertedToCut: cut });
    if (!cut) return r;
    cutDone = true;
    return { ...r, finishReason: "error", error: { code: "stream_interrupted", message: `${step}: stop_sequences로 8장 머리 앞에서 일부러 끊음` } };
  }
  const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
    if (String(url).endsWith("/v1/messages") && typeof init?.body === "string") {
      const body = JSON.parse(init.body) as Record<string, unknown>, cont = JSON.stringify(body.system ?? "").includes(CONT_MARK);
      if (armed && !cont) { armed = false; body.stop_sequences = [CUT]; init = { ...init, body: JSON.stringify(body) }; }
      sent.push({ continuation: cont, stopSequences: body.stop_sequences ?? null, keys: Object.keys(body).sort(), maxTokens: body.max_tokens, thinking: body.thinking });
    }
    return fetch(url as string, init);
  }) as typeof fetch;
  const MS = mockManuscript(pb.plan);
  const fake = async (i: StreamCompletionInput): Promise<StreamCompletionResult> => {
    const cont = i.system.includes(CONT_MARK), t = cont ? MS.slice(MS.indexOf("\n## 7.") + 1) : MS, end = cont ? t.length : MS.indexOf(CUT);
    let out = "";
    for (let p = 0; p < end; p += 400) { const d = t.slice(p, Math.min(end, p + 400)); out += d; i.onText?.(d); await sleep(0); }
    callLog.push({ no: callLog.length + 1, continuation: cont, mock: true, chars: out.length });
    writeFileSync(join(OUT!, `${PREFIX}-call-${callLog.length}.md`), out);
    return { text: out, finishReason: cont ? "complete" : "error", ...(cont ? {} : { error: { code: "stream_interrupted", message: "연습 끊김" } }), usage: { inputTokens: 0, cachedInputTokens: 0, outputTokens: 0 }, costUsd: 0, requestId: null };
  };
  const inject = { paidV1: {
    ops: { generation: ops0.generation, raw: ops0.raw, order: ops0.order, audit: (e: Parameters<typeof ops0.audit>[0]) => ops0.audit(e), db: ops0.db,
      refundNow: async (id: string) => { seen.refunds.push(id); return null; }, concluded: async (c: ConclusionNote) => { seen.concluded.push(c); return null; } },
    env: { openAiKey: null, deps: { ...(MOCK ? { stream: fake } : { stream: gate!.stream, cache: gate!.cache, fetchImpl, apiKey: apiKey! }), paidGuide: GUIDE, ...(P37C ? { firstThinkingDisplay: DISPLAY } : {}) } },
    notify: async (t: string) => { seen.notified.push(t); return true; }, codeSha: P37C ? "p3-7c-local" : "p3-6-local" } } as never;
  const guard = { async call(action: string, d?: Record<string, unknown>) {
    const r = await store.call(action, d);
    if (action === "claim_job" && r.ok && rec(r.job) && r.job.order_id !== paymentOrderId) stop(`다른 주문 작업을 집었습니다(${String(r.job.order_id).slice(0, 16)}) — 멈춤`);
    return r;
  } } as typeof store;
  const chaptersSaved = () => psql(`select coalesce(string_agg(chapter_n::text, ',' order by chapter_n), '') from public.ops_writer_chapters where report_id='${q(reportId)}';`);
  const jobRow = () => psql(`select status||'|'||coalesce(to_char(next_retry_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"'),'')||'|'||attempt_count from public.report_generation_jobs where order_id='${q(paymentOrderId)}';`);

  // 6. 1차: 끊김 → 1~6장 저장 · 2분 뒤로 미룸
  front();
  const t1 = Date.now();
  const r1 = await runPublicPaidReportJob(guard, WRITER_DISABLED_RUNTIME, inject);
  const after1 = { result: r1, job: jobRow(), saved: chaptersSaved(), ms: Date.now() - t1 };
  console.log(`1차: ${JSON.stringify(r1)} · 작업 ${after1.job} · 저장된 장 ${after1.saved} · ${Math.round(after1.ms / 1000)}초`);
  if (r1.status !== "RETRYING") stop("1차가 RETRYING(끊김 → 2분 뒤)이 아닙니다 — 이어 쓰기를 부르지 않음", { after1, callLog, sent, seen });
  // 7. 2분 기다림(실제) → 이 주문만 앞으로 → 2차: 7장부터 이어 써서 발행
  const until = Date.parse(after1.job.split("|")[1] ?? "");
  if (!MOCK && Number.isFinite(until)) { const w = until - Date.now() + 3_000; console.log(`2분 대기: ${Math.max(0, Math.round(w / 1000))}초`); if (w > 0) await sleep(w); }
  front();
  const t2 = Date.now();
  const r2 = await runPublicPaidReportJob(guard, WRITER_DISABLED_RUNTIME, inject);
  const after2 = { result: r2, job: jobRow(), saved: chaptersSaved(), ms: Date.now() - t2 };
  console.log(`2차: ${JSON.stringify(r2)} · 작업 ${after2.job} · ${Math.round(after2.ms / 1000)}초`);

  // 8. 발행본 · 열람 · 서재
  const read = await store.call("read_report", { reportId });
  const snap = rec(read.snapshot) ? read.snapshot as { productType: string; productVersion: string; draft: unknown; evidencePacket: Record<string, unknown> } : null;
  // 열람 검사기(validateBookPublication)가 paid-v1에 쓰는 것과 같은 함수(storedReport는 화면 모듈 · CSS를 끌고 와 도구에서 부르지 않는다).
  const valid = snap ? validatePaidV1Publication(snap.productType, snap.draft, snap.evidencePacket) : null;
  const jar = new Map<string, string>();
  const auth = createServerClient(s.API_URL, s.ANON_KEY, { cookies: { getAll: () => [...jar].map(([name, value]) => ({ name, value })), setAll: cs => { for (const c of cs) jar.set(c.name, c.value); } } });
  const login = await auth.auth.signInWithPassword({ email: DEV_EMAIL, password: DEV_PASSWORD });
  const cookie = [...jar].map(([a, b]) => `${a}=${b}`).join("; ");
  let view: Record<string, unknown> = { error: "개발 서버에 닿지 않음" }, library: Record<string, unknown> = { error: "개발 서버에 닿지 않음" };
  try {
    const page = await fetch(`${BASE}/reports/${reportId}`, { headers: { cookie } }), html = await page.text();
    writeFileSync(join(OUT!, `${PREFIX}-view.html`), html);
    const anon = await fetch(`${BASE}/reports/${reportId}`), anonHtml = await anon.text();
    const draft = snap?.draft as PaidV1Draft | undefined;
    view = { status: page.status, temp: html.includes('data-paid-view="temp"'), chapters: (html.match(/data-chapter="\d+"/g) ?? []).length, titlesShown: draft ? draft.chapters.filter(c => html.includes(c.title.replace(/&/g, "&amp;"))).length : 0,
      citeMarks: /\[[cj]:/.test(html), anonStatus: anon.status, anonShowsBook: anonHtml.includes('data-paid-view="temp"'), login: !login.error };
    const lib = await fetch(`${BASE}/auth/library-list`, { headers: { cookie, origin: BASE } }), lj = await lib.json().catch(() => null) as { items?: { reportId?: string; href?: string; title?: string }[] } | null;
    const item = lj?.items?.find(i => JSON.stringify(i).includes(reportId));
    library = { status: lib.status, items: lj?.items?.length ?? null, found: Boolean(item), item: item ?? null };
  } catch (e) { view = { error: String(e) }; }

  // 9. 경계 · 장 번호와 제목 · 되풀이 문장
  const draft = snap?.draft as PaidV1Draft | undefined, ev = (snap?.evidencePacket ?? {}) as Record<string, unknown>;
  const paras = (t: string) => t.split(/\n{2,}/).map(x => x.split("\n").filter(l => !l.trim().startsWith("### ")).join("\n").trim()).filter(Boolean);
  const sentencesOf = (t: string) => paras(readableText(t)).flatMap(p => splitSentences(p)).map(x => x.trim()).filter(x => x.length >= 8);
  let analysis: Record<string, unknown> = {};
  if (draft) {
    const cont = (ev.continuation ?? null) as { from?: number } | null, from = cont?.from ?? 0;
    const early = draft.chapters.filter(c => c.n < from), late = draft.chapters.filter(c => c.n >= from);
    const earlySet = new Set(early.flatMap(c => sentencesOf(c.text)));
    const repeated = late.flatMap(c => sentencesOf(c.text).filter(x => earlySet.has(x)).map(x => ({ chapter: c.n, sentence: x })));
    const all = draft.chapters.flatMap(c => sentencesOf(c.text)), dupAll = all.length - new Set(all).size;
    const flags = ((ev.check as { flags?: { id: string; chapter?: number; detail?: string }[] } | undefined)?.flags ?? []);
    analysis = {
      from, numbers: draft.chapters.map(c => c.n), numbersOk: draft.chapters.every((c, i) => c.n === i + 1) && draft.chapters.length === plan.length,
      titles: draft.chapters.map(c => ({ n: c.n, title: c.title, plan: plan.find(p => p.n === c.n)?.title ?? null, same: c.title === plan.find(p => p.n === c.n)?.title })),
      boundary: { lastBefore: early.at(-1) ? { n: early.at(-1)!.n, paragraph: paras(early.at(-1)!.text).at(-1) ?? "" } : null, firstAfter: late[0] ? { n: late[0].n, paragraph: paras(late[0].text)[0] ?? "" } : null },
      repeatedFromEarlier: repeated, repeatedCount: repeated.length, duplicateSentencesWholeBook: dupAll,
      c23: flags.filter(f => f.id === "C23"), checkHard: (ev.check as { hard?: number } | undefined)?.hard ?? null, removed: ev.removed ?? null,
      calls: ev.calls ?? null, chars: draft.chapters.reduce((a, c) => a + c.text.length, 0),
    };
    writeFileSync(join(OUT!, `${PREFIX}-manuscript.md`), [`# ${draft.title}`, "", ...draft.chapters.flatMap(c => [`## ${c.n}. ${c.title}`, "", c.text.trim(), ""])].join("\n"));
  }
  const cost = MOCK ? null : { run: gate!.runSpent(), scopeAfter: spent(readLedger(), SCOPE), b0: spent(readLedger(), "paid-v1-b0"), refusals: gate!.refusals() };
  const result = { mock: MOCK, step, guide: GUIDE, promptVersion: pb.input.version ?? null, display: DISPLAY ?? null, orderCap: orderCostCap("saju_mbti_full"), at: at.toISOString(), base: BASE, account: seed.user, snapshotId: snapId, paymentOrderId, orderCode: attached.orderCode ?? null, reportId, prepareTiming: timing, firstKey,
    plan, after1, after2, published: snap ? { status: read.status, productVersion: snap.productVersion, valid } : null, view, library, analysis, callLog, sent, seen, cost, before };
  writeFileSync(join(OUT!, `${PREFIX}-result.json`), JSON.stringify(result, null, 1));
  console.log(JSON.stringify({ r2, published: result.published, view, library: { status: library.status, found: library.found }, from: analysis.from, numbersOk: analysis.numbersOk, repeatedCount: analysis.repeatedCount, cost, alerts: seen.notified.length, refunds: seen.refunds.length }, null, 1));
  process.exit(r2.status === "COMPLETED" && valid?.ok ? 0 : 1);
}
main().catch(e => { console.error(String(e instanceof Error ? e.stack : e)); process.exit(1); });
