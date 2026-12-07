/**
 * P-4d 대기 · 서재 · 완성 알림 확인(호출 0, P-4e 답 3장 검증). 로컬 Supabase · 실제 결제 워커 경로(runPublicPaidReportJob → runPaidV1Job → 감독 → 발행)에
 * 멈출 수 있는 대역 작가를 넣고, 아이폰 WebKit · 데스크톱 Chromium으로 차례대로 찍는다.
 *   0장(결제 직후 · 결과지 먼저 보기) → n장(1차가 6장 머리에서 멈춤 · 서재 카드) → 12분 → 1차 끊김(8장 머리 앞) → 이어 쓰기(2차가 10장 머리에서 멈춤) → 20분
 *   → 완성(열어 둔 대기 화면이 책으로 · 서재 · 진열대 완성 알림) → 서재 카드(완성) → 뒷장.
 * 시계 주입: 결제 시각(payment_orders.paid_at)을 앞으로 옮긴다(서버가 serverNow − paid_at으로 경과 시간을 잰다). 작업 중에는 옮기지 않은 것처럼 감독이 돈다(25분 전).
 *   개발 서버(다른 창): PORT=3230 pnpm dev:v5
 *   NODE_PATH=tools/llm/shim pnpm exec tsx --import ./tools/paid/server-only-stub.mjs tools/paid/p4d-waiting.ts --base http://localhost:3230 --out <폴더>
 * 안전: 로컬 가드(서버 · DB 주소 localhost). 운영 키 이름은 시작할 때 지운다. 토스 취소 · 결론 알림 · 처리 봇은 주입으로 잡아 두기만 한다. 작가는 가짜 스트림(외부 호출 0).
 */
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { chromium, devices, webkit, type Browser, type BrowserContext, type Page } from "playwright-core";
import { assertLocal, localSupabase, psql } from "../../scripts/dev/local";
import { DEV_EMAIL, prepareLocalDb } from "../../scripts/dev/v5-db";
import type { StreamCompletionInput, StreamCompletionResult } from "../../src/lib/llm";
import { runPublicPaidReportJob } from "../../src/lib/book/paidRuntime";
import { purchaseMetadata } from "../../src/lib/library/model";
import { createLibraryPort } from "../../src/lib/library/supabase";
import { CHECKOUT_NOTICE_VERSION } from "../../src/lib/ops/orders/buyer";
import { createOpsStores } from "../../src/lib/ops/store";
import { PAID_V1_BINDING } from "../../src/lib/paid/flags";
import { paidPeopleOf } from "../../src/lib/paid/order/input";
import { loadPaidV1Records } from "../../src/lib/paid/order/records";
import { preparePaidV1 } from "../../src/lib/paid/order/prepare";
import { findPerson } from "../../src/lib/paid/people";
import { buildProductBook } from "../../src/lib/paid/products/books";
import { confirmPaidReport } from "../../src/lib/payment/paidReportReliability";
import { createPaidReportReliabilityStore } from "../../src/lib/payment/paidReportReliabilityStore";
import { REPORT_PRICE_KRW } from "../../src/lib/payment/reportProductCatalog";
import { normalizeReportInputPayload } from "../../src/lib/report-generation/reportInputAdapter";
import { WRITER_DISABLED_RUNTIME } from "../../src/lib/report-generation/writerDisabled";
import { writerKnowledge } from "../../src/lib/writer/knowledge";
import { mockManuscript } from "./run";

const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const BASE = arg("--base") ?? "http://localhost:3230", OUT = arg("--out");
const CONT_MARK = "# 이어 쓰기(이 호출만";
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const q = (s: string) => s.replace(/'/g, "''");
const kstDate = (iso: string) => new Date(Date.parse(iso) + 9 * 3_600_000).toISOString().slice(0, 10);
const stop = (why: string): never => { console.error(`중단: ${why}`); process.exit(1); };
type Shot = Record<string, unknown>;
const report: Shot[] = [];

/** 멈출 수 있는 대역 작가: 1차는 6장 머리 뒤에서 멈췄다가 8장 머리 앞에서 끊기고, 2차(이어 쓰기)는 7장부터 써서 10장 머리 뒤에서 멈췄다가 끝까지 쓴다. */
function pausable(MS: string) {
  let release1!: () => void, release2!: () => void, reached1!: () => void, reached2!: () => void;
  const gate1 = new Promise<void>(r => { release1 = r; }), gate2 = new Promise<void>(r => { release2 = r; });
  const at1 = new Promise<void>(r => { reached1 = r; }), at2 = new Promise<void>(r => { reached2 = r; });
  const calls: { continuation: boolean; chars: number }[] = [];
  const stream = async (i: StreamCompletionInput): Promise<StreamCompletionResult> => {
    const cont = i.system.includes(CONT_MARK), text = cont ? MS.slice(MS.indexOf("\n## 7.") + 1) : MS;
    const end = cont ? text.length : MS.indexOf("\n## 8."), pauseAt = (cont ? text.indexOf("\n## 10.") : MS.indexOf("\n## 6.")) + 12;
    let out = "", paused = false;
    for (let p = 0; p < end;) {
      const stopAt = !paused && pauseAt > p ? Math.min(end, pauseAt, p + 400) : Math.min(end, p + 400);
      const d = text.slice(p, stopAt); out += d; i.onText?.(d); p = stopAt; await sleep(0);
      if (!paused && p >= pauseAt) { paused = true; if (cont) { reached2(); await gate2; } else { reached1(); await gate1; } }
    }
    calls.push({ continuation: cont, chars: out.length });
    return { text: out, finishReason: cont ? "complete" : "error", ...(cont ? {} : { error: { code: "stream_interrupted", message: "P-4d 연습 끊김(8장 머리 앞)" } }),
      usage: { inputTokens: 0, cachedInputTokens: 0, outputTokens: 0 }, costUsd: 0, requestId: null };
  };
  return { stream, calls, at1, at2, release1: () => release1(), release2: () => release2() };
}

// ── 화면 ───────────────────────────────────────────────────────────────
type Device = { label: "iphone" | "desktop"; ctx: BrowserContext; waiting: Page; library?: Page; shelf?: Page };
async function dismiss(page: Page) { const later = page.getByRole("button", { name: "닫기(나중에 정하기)" }); if (await later.count()) { await later.first().click().catch(() => {}); await page.waitForTimeout(300); } }
const waitingFacts = (page: Page) => page.evaluate(() => {
  const sec = document.querySelector("[data-waiting]");
  return { tone: sec?.getAttribute("data-waiting") ?? null, title: document.querySelector("#report-status-title")?.textContent ?? null,
    message: document.querySelector("#report-status-title")?.parentElement?.querySelector("p")?.textContent ?? null,
    numbers: document.querySelector("[data-chapter-progress]")?.textContent ?? null,
    stage: document.querySelector('[aria-current="step"]')?.textContent ?? null,
    sheetButton: Boolean(document.querySelector("[data-sheet-preview]")), firstChapterButton: Boolean(document.querySelector("[data-first-chapter]")),
    support: Boolean(document.querySelector('nav[aria-label="문의"]')), overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth };
});
async function shot(d: Device, page: Page, name: string, extra: Shot = {}, full = true) {
  await page.screenshot({ path: join(OUT!, `${name}-${d.label}-first.png`) });
  if (full) await page.screenshot({ path: join(OUT!, `${name}-${d.label}-full.png`), fullPage: true });
  report.push({ name: `${name}-${d.label}`, url: page.url().replace(BASE, ""), ...extra });
  console.log(`찍음 ${name}-${d.label}`);
}
async function waitingShot(d: Device, name: string, expectTitle: string) {
  await d.waiting.reload({ waitUntil: "load" });
  await d.waiting.waitForSelector("[data-waiting]", { timeout: 120000 });
  await d.waiting.waitForFunction(t => document.querySelector("#report-status-title")?.textContent === t, expectTitle, { timeout: 30000 });
  await d.waiting.waitForTimeout(600); await dismiss(d.waiting);
  await shot(d, d.waiting, name, await waitingFacts(d.waiting));
}

async function main() {
  if (!OUT) stop("--out 폴더가 없습니다");
  mkdirSync(OUT!, { recursive: true });
  assertLocal(BASE, "개발 서버");
  const s = localSupabase();
  for (const k of Object.keys(process.env)) if (/TOSS|TELEGRAM|OPS_BOT|BOT_TOKEN|ANTHROPIC|OPENAI|LLM_|META_|KAKAO|SLACK|RESEND|SENTRY|CRON_SECRET|VERCEL|SUPABASE|OPS_MOCK|OPS_FORCE|ORDER_COST/.test(k)) delete process.env[k];
  Object.assign(process.env, { NODE_ENV: "development", SUPABASE_URL: s.API_URL, NEXT_PUBLIC_SUPABASE_URL: s.API_URL, SUPABASE_SERVICE_ROLE_KEY: s.SERVICE_ROLE_KEY, NEXT_PUBLIC_SUPABASE_ANON_KEY: s.ANON_KEY });

  // 1. 계정 · 측정(P1 유나) · 결제 준비 · 주문 · 서재 묶기 · 결제 확정(토스 승인 응답만 가짜 DONE)
  const seed = await prepareLocalDb();
  const P1 = findPerson("P1")!, data = P1.snapshot!.data, snapId = randomUUID();
  psql(`insert into public.mirror_snapshots(id,user_id,attempt_no,schema_version,data) select '${snapId}','${seed.userId}',coalesce(max(attempt_no),0)+1,${Number(data.schema)},$j$${JSON.stringify(data)}$j$::jsonb from public.mirror_snapshots where user_id='${seed.userId}';`, { quiet: true });
  const db = createClient(s.API_URL, s.SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const at = new Date();
  const n = normalizeReportInputPayload({ productKey: "saju_mbti_full", productSlug: "saju-mbti-full", person: { name: "유나", birthDate: "1999-03-14", birthTime: "08:20", birthTimeUnknown: false, approximateBirthTimeSlot: "", gender: "FEMALE", mbtiType: "ENFP" },
    userContext: { relationshipStatus: "single", jobStatus: "employee", detailJob: "기획자", focusAreas: [] }, productOptions: {} }, { now: () => at });
  if (!n.ok) stop("입력 정규화 실패");
  const payload = (n as { value: import("../../src/lib/report-generation/reportInputTypes").ReportInputPayload }).value;
  const prep = await preparePaidV1({ claim: { places: { A: { kind: "kr", code: "11" } }, calendars: { A: { calendar: "solar" } }, adult19: true }, payload, buyerId: seed.userId, at, db });
  if (!prep.ok) stop(`결제 준비 거절: ${prep.ok ? "" : prep.code}`);
  const paidV1 = (prep as Extract<typeof prep, { ok: true }>).paidV1;
  const policyAt = at.toISOString(), records = await loadPaidV1Records(db, paidV1, "precheck");
  if (!records.self) stop(`측정 읽기 실패: ${records.loadError}`);
  const people = paidPeopleOf(payload, paidV1, { self: records.self! });
  const { k, version: kv } = writerKnowledge();
  const pb = buildProductBook(people.spec, kstDate(policyAt), kv, new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]])), people.find);
  const store = createPaidReportReliabilityStore(process.env), ops0 = createOpsStores();
  const paymentOrderId = `po_p4d_${Date.now().toString(36)}`, providerOrderId = `p4d_${randomUUID().slice(0, 12)}`;
  const created = await store.call("create_order", { paymentOrderId, providerOrderId, productType: "saju_mbti_full", provider: "toss", amount: REPORT_PRICE_KRW,
    inputSnapshot: { reportInputPayload: payload, bookGeneration: { version: PAID_V1_BINDING, evaluatedAt: policyAt }, paidV1 } });
  if (!created.ok) stop(`create_order 실패: ${created.code}`);
  await ops0.order.call("attach", { paymentOrderId, userId: seed.userId, name: "로컬 검수", email: DEV_EMAIL, phone: null, noticeVersion: CHECKOUT_NOTICE_VERSION });
  if (!await createLibraryPort().bind({ orderId: paymentOrderId, buyerId: seed.userId, claimHash: null, ...purchaseMetadata(payload) })) stop("서재 묶기 실패");
  const confirmed = await confirmPaidReport({ orderId: providerOrderId, paymentKey: `p4d-${randomUUID()}`, amount: REPORT_PRICE_KRW }, store,
    async input => ({ ok: true, confirm: { provider: "toss", paymentKeyReceived: true, orderId: input.orderId, amount: input.amount, status: "DONE", approvedAt: new Date().toISOString() } }));
  const reportId = String(confirmed.reportId ?? "");
  if (!confirmed.ok || !reportId) stop(`confirm 실패: ${confirmed.code}`);
  console.log(`주문 ${paymentOrderId} · 책 ${reportId} · 장 ${pb.plan.length}`);
  const front = () => psql(`update public.report_generation_jobs set next_retry_at='2026-11-01T00:00:00Z' where order_id='${q(paymentOrderId)}' and status in ('QUEUED','RETRYING');`, { quiet: true });
  const clock = (min: number) => psql(`update public.payment_orders set paid_at=now()-interval '${min} minutes' - interval '20 seconds' where payment_order_id='${q(paymentOrderId)}';`, { quiet: true });
  const saved = () => Number(psql(`select count(*) from public.ops_writer_chapters where report_id='${q(reportId)}';`).trim());
  const waitSaved = async (want: number) => { for (let i = 0; i < 120 && saved() < want; i++) await sleep(250); return saved(); };

  // 2. 작업(주입) — 감독 · 주문 · 감사는 로컬 저장소, 토스 · 결론 · 처리 봇은 잡아 두기만
  const seen = { refunds: [] as string[], concluded: [] as unknown[], notified: [] as string[] };
  const writer = pausable(mockManuscript(pb.plan));
  const inject = { paidV1: {
    ops: { generation: ops0.generation, raw: ops0.raw, order: ops0.order, audit: (e: Parameters<typeof ops0.audit>[0]) => ops0.audit(e), db: ops0.db,
      refundNow: async (id: string) => { seen.refunds.push(id); return null; }, concluded: async (c: unknown) => { seen.concluded.push(c); return null; } },
    env: { openAiKey: null, deps: { stream: writer.stream } }, notify: async (t: string) => { seen.notified.push(t); return true; }, codeSha: "p4d-local" } } as never;
  const guard = { async call(action: string, d?: Record<string, unknown>) {
    const r = await store.call(action, d);
    if (action === "claim_job" && r.ok && r.job && (r.job as { order_id?: string }).order_id !== paymentOrderId) stop("다른 주문 작업을 집었습니다 — 멈춤");
    return r;
  } } as typeof store;

  // 3. 브라우저 두 벌(로그인은 개발 로그인 경로)
  const browsers: Browser[] = [await webkit.launch(), await chromium.launch()];
  const devs: Device[] = [];
  for (const [i, label] of (["iphone", "desktop"] as const).entries()) {
    const ctx = await browsers[i].newContext(label === "iphone" ? { ...devices["iPhone 13"] } : { viewport: { width: 1440, height: 900 } });
    // U1 준비(P-4d 답 3장): 개발 서버 표시(Next 개발 배지 · 「Issue」 표)는 운영 화면에 없다 — 찍을 때 뺀다.
    await ctx.addInitScript(() => document.addEventListener("DOMContentLoaded", () => { const st = document.createElement("style"); st.textContent = "nextjs-portal { display: none !important; }"; document.head.append(st); }));
    const waiting = await ctx.newPage();
    await waiting.goto(`${BASE}/dev/v5-login?next=${encodeURIComponent(`/reports/${reportId}`)}`, { waitUntil: "load", timeout: 180000 });
    devs.push({ label, ctx, waiting });
  }
  const timeline: Shot[] = [];
  const mark = (step: string, x: Shot = {}) => { timeline.push({ step, at: new Date().toISOString(), saved: saved(), ...x }); console.log(`· ${step}`); };

  // 0장: 결제 직후(작업 전) — 시작 문구 · 「책 쓰기」 단계 · 결과지 먼저 보기
  mark("0장");
  for (const d of devs) {
    await waitingShot(d, "01-start-0ch", "책을 쓰고 있어요");
    await d.waiting.click("[data-sheet-preview]"); await d.waiting.waitForSelector("[data-sheet-preview-open] [data-paid-sheet]", { timeout: 20000 }); await d.waiting.waitForTimeout(500);
    await shot(d, d.waiting, "02-sheet-open", { ...(await waitingFacts(d.waiting)), sheetBlocks: await d.waiting.$$eval("[data-sheet-preview-open] [data-sheet-block]", e => e.map(x => x.getAttribute("data-sheet-block"))) });
    await d.waiting.locator("[data-sheet-preview-open]").screenshot({ path: join(OUT!, `02-sheet-open-${d.label}-sheet.png`) });
  }
  // n장: 1차가 6장 머리 뒤에서 멈춤
  front();
  const r1p = runPublicPaidReportJob(guard, WRITER_DISABLED_RUNTIME, inject);
  await writer.at1; const n1 = await waitSaved(5); mark("1차 멈춤(n장)", { savedNow: n1 });
  for (const d of devs) {
    await waitingShot(d, "03-writing-nch", "책을 쓰고 있어요");
    d.library = await d.ctx.newPage(); await d.library.goto(`${BASE}/account`, { waitUntil: "load", timeout: 180000 }); await dismiss(d.library);
    await d.library.waitForSelector('li[data-state="making"] [data-card-chapters]', { timeout: 60000 }); await d.library.waitForTimeout(400);
    const card = d.library.locator('li[data-state="making"]').first(); await card.scrollIntoViewIfNeeded();
    await card.screenshot({ path: join(OUT!, `04-library-card-making-${d.label}-card.png`) });
    await shot(d, d.library, "04-library-card-making", { card: await card.innerText() }, false);
  }
  // 12분
  clock(12); mark("12분");
  for (const d of devs) await waitingShot(d, "05-delay-12min", "평소보다 조금 더 걸리고 있어요");
  // 1차 끊김 → 2분 뒤로 → 앞당겨 2차(이어 쓰기) — 10장 머리 뒤에서 멈춤
  writer.release1(); const r1 = await r1p; mark("1차 끝", { result: r1 });
  if ((r1 as { status?: string }).status !== "RETRYING") stop(`1차가 RETRYING이 아님: ${JSON.stringify(r1)}`);
  clock(15); front();
  const r2p = runPublicPaidReportJob(guard, WRITER_DISABLED_RUNTIME, inject);
  await writer.at2; const n2 = await waitSaved(9); mark("2차 멈춤(이어 쓰기)", { savedNow: n2 });
  for (const d of devs) await waitingShot(d, "06-resume-15min", "평소보다 조금 더 걸리고 있어요");
  // 20분
  clock(20); mark("20분");
  for (const d of devs) await waitingShot(d, "07-apology-20min", "늦어져서 죄송해요");
  // 완성: 대기 화면 · 서재 · 진열대를 열어 둔 채로 발행
  for (const d of devs) {
    await d.library!.reload({ waitUntil: "load" }); await d.library!.waitForSelector('li[data-state="making"] [data-card-chapters]', { timeout: 60000 });
    d.shelf = await d.ctx.newPage(); await d.shelf.goto(`${BASE}/`, { waitUntil: "load", timeout: 180000 }); await d.shelf.waitForTimeout(800); await dismiss(d.shelf);
    report.push({ name: `shelf-remembered-${d.label}`, remembered: await d.shelf.evaluate(() => localStorage.getItem("gyeol.making-books")) });
    await d.waiting.bringToFront();
  }
  writer.release2(); const r2 = await r2p; mark("2차 끝(발행)", { result: r2 });
  for (const d of devs) {
    await d.waiting.waitForSelector("[data-book-report]", { timeout: 90000 }); await d.waiting.waitForTimeout(1200); await dismiss(d.waiting);
    await shot(d, d.waiting, "08-done-book", { note: "열어 둔 대기 화면이 스스로 책으로 바뀜(새로 고침 없음)" }, false);
    for (const [page, name] of [[d.library!, "09-library-toast"], [d.shelf!, "10-shelf-toast"]] as const) {
      await page.bringToFront();
      await page.waitForSelector("[data-book-done]", { timeout: 90000 }); await page.waitForTimeout(400);
      await shot(d, page, name, { toast: await page.locator("[data-book-done]").innerText(), href: await page.locator("[data-book-done-open]").getAttribute("href") }, false);
    }
    await d.library!.waitForSelector('li[data-state="ready"]', { timeout: 30000 }); await d.library!.waitForTimeout(300);
    const ready = d.library!.locator('li[data-state="ready"]').first(); await ready.scrollIntoViewIfNeeded();
    await ready.screenshot({ path: join(OUT!, `11-library-card-ready-${d.label}-card.png`) });
    report.push({ name: `11-library-card-ready-${d.label}`, card: await ready.innerText() });
    report.push({ name: `shelf-forgotten-${d.label}`, remembered: await d.shelf!.evaluate(() => localStorage.getItem("gyeol.making-books")) });
    // 뒷장(서재 단추 자리): 목차 → 마지막 장 → 다음 쪽
    const w = d.waiting; await w.bringToFront();
    const last = pb.plan.at(-1)!.n;
    await w.getByRole("button", { name: "목차", exact: true }).click(); await w.waitForSelector(`[data-target-chapter="chapter-${last}"]`, { timeout: 15000 });
    await w.locator(`[data-target-chapter="chapter-${last}"]`).click(); await w.waitForTimeout(800);
    await w.getByRole("button", { name: "다음 페이지" }).click(); await w.waitForTimeout(1200); await w.evaluate(() => window.scrollTo(0, 0));
    const back = await w.evaluate(() => ({ page: document.querySelector('[role="region"][aria-label="책 내용"]')?.getAttribute("data-page") ?? null,
      finalLine: Boolean(document.querySelector("[data-final-line]")), save: document.querySelector("[class*=save]")?.textContent ?? null, support: Boolean(document.querySelector("[data-paid-support]")),
      ai: document.querySelector("[data-ai-notice]")?.textContent ?? null, text: document.querySelector('[role="region"][aria-label="책 내용"]')?.textContent?.slice(0, 400) ?? null }));
    await shot(d, w, "12-back", back);
  }
  const libStatus = await (await fetch(`${BASE}/auth/library-status?reportId=${reportId}`)).json().catch(() => null);
  writeFileSync(join(OUT!, "p4d-waiting.json"), JSON.stringify({ reportId, paymentOrderId, plan: pb.plan.length, timeline, calls: writer.calls, seen, report, anonLibraryStatus: libStatus }, null, 1));
  for (const b of browsers) await b.close();
  console.log(`끝: ${join(OUT!, "p4d-waiting.json")}`);
}
main().catch(e => { console.error(e); process.exit(1); });
