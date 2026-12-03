// P3-4 묶음(PGlite — 결제 큐 · 감독 · 주문 · 환불 SQL 실물 + P3-1 마이그레이션): paid-v1 주문이 결제 워커(runPublicPaidReportJob)를 지나
// 끝까지 → 발행 / 끊김 → 2분 뒤 이어 쓰기 → 발행 + 알림 / 입력 검사 걸림 → 부르지 않고 결론 + 자동 환불 + 알림 / 측정 주인 다름 · 측정 읽기 실패.
// 궁합 상대 읽기(초대가 이 주문에 묶였는지)와 결제 준비 미리 검사(preparePaidV1 — 걸린 시간)도 여기서. 외부 호출 0(스트림 · 토스 · 텔레그램 모두 주입).
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const force = vi.hoisted(() => ({ input: null as null | unknown[] }));
vi.mock("@/lib/paid/textChecks", async orig => {
  const m = await orig<typeof import("@/lib/paid/textChecks")>();
  return { ...m, inputChecks: (...a: Parameters<typeof m.inputChecks>) => (force.input as ReturnType<typeof m.inputChecks> | null) ?? m.inputChecks(...a) };
});
import { readFileSync } from "node:fs";
import type { StreamCompletionInput, StreamCompletionResult } from "@/lib/llm";
import { runPublicPaidReportJob } from "@/lib/book/paidRuntime";
import type { ConclusionNote } from "@/lib/ops/generation/alerts";
import type { PaidJobOps } from "@/lib/ops/generation/paidJob";
import { PAID_V1_BINDING } from "@/lib/paid/flags";
import { normalizePaidV1Input, paidPeopleOf, type PaidV1Input } from "@/lib/paid/order/input";
import { loadPaidV1Records } from "@/lib/paid/order/job";
import { preparePaidV1, bindPaidInvite, PAID_PRECHECK_MESSAGE } from "@/lib/paid/order/prepare";
import { continuationAlertText, inputCheckAlertText, paidAlertsAfter, removedAlertText } from "@/lib/paid/order/alerts";
import { findPerson } from "@/lib/paid/people";
import { buildProductBook } from "@/lib/paid/products/books";
import { validatePaidV1Publication } from "@/lib/paid/snapshot";
import type { ReportInputPayload } from "@/lib/report-generation/reportInputTypes";
import { WRITER_DISABLED_RUNTIME as runtime } from "@/lib/report-generation/writerDisabled";
import { writerKnowledge } from "@/lib/writer/publish";
import { opsSql } from "../../helpers/opsSql";
import { mockManuscript } from "../../../tools/paid/run";

const MIGRATION = readFileSync("supabase/migrations/20261204100000_paid_v1_core.sql", "utf8");
type H = Awaited<ReturnType<typeof opsSql>>;
let h: H;
const POLICY = "2026-12-04T03:00:00.000Z", AT = new Date(POLICY);
const BUYER = "77777777-7777-4777-8777-777777777771", PARTNER = "77777777-7777-4777-8777-777777777772", OTHER = "77777777-7777-4777-8777-777777777773";
const S_SELF = "88888888-8888-4888-8888-888888888881", S_PARTNER = "88888888-8888-4888-8888-888888888882";
const P1 = findPerson("P1")!, SCHEMA = P1.snapshot!.data.schema;
const yuna = { name: "유나", birthDate: "1999-03-14", birthTime: "08:20", birthTimeUnknown: false, approximateBirthTimeSlot: "", gender: "FEMALE", mbtiType: "ENFP" };
const payload = { productKey: "saju_mbti_full", productSlug: "saju-mbti-full", person: yuna, userContext: { relationshipStatus: "single", jobStatus: "employee", detailJob: "기획자", focusAreas: [] }, productOptions: {} } as unknown as ReportInputPayload;
const claim = { places: { A: { kind: "kr", code: "11" } }, calendars: { A: { calendar: "solar" } }, adult19: true };
const norm = await normalizePaidV1Input({ claim, payload, buyerId: BUYER, measure: { snapshotId: S_SELF, schema: SCHEMA }, at: AT });
if (!norm.ok) throw new Error(norm.code);
const input: PaidV1Input = norm.value;
const { k, version: kv } = writerKnowledge();
const people = paidPeopleOf(payload, input, { self: P1.snapshot! });
const plan = buildProductBook(people.spec, "2026-12-04", kv, new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]])), people.find).plan;
const MS = mockManuscript(plan), N = plan.length;

/** 서비스 롤 DB 대역(PGlite): mirror_snapshots 읽기 · report_generation_jobs lease 연장 · paid_invite RPC만. down이면 읽기가 실패한다. */
function pgDb(o: { down?: boolean; rpcDown?: boolean } = {}) {
  return {
    from(table: string) {
      const q = { eqs: [] as [string, unknown][], order: null as string | null, lim: null as number | null, patch: null as Record<string, unknown> | null };
      const run = async (single: boolean) => {
        if (o.down) throw new Error("db down");
        const where = q.eqs.map(([c], i) => `${c}=$${i + 1 + (q.patch ? Object.keys(q.patch).length : 0)}`).join(" and ");
        const sql = q.patch ? `update ${table} set ${Object.keys(q.patch).map((c, i) => `${c}=$${i + 1}`).join(",")} where ${where} returning *`
          : `select * from ${table} where ${where}${q.order ? ` order by ${q.order} desc` : ""}${q.lim ? ` limit ${q.lim}` : ""}`;
        try { const rows = (await h.db.query(sql, [...(q.patch ? Object.values(q.patch) : []), ...q.eqs.map(e => e[1])])).rows; return { data: single ? rows[0] ?? null : rows, error: null }; }
        catch (e) { return { data: null, error: { message: String(e) } }; }
      };
      const b = {
        select: () => q.patch ? run(false) : b, eq: (c: string, v: unknown) => { q.eqs.push([c, v]); return b; }, order: (c: string) => { q.order = c; return b; },
        limit: (n: number) => { q.lim = n; return run(false); }, maybeSingle: () => run(true), update: (p: Record<string, unknown>) => { q.patch = p; return b; },
      };
      return b;
    },
    async rpc(fn: string, a: { p_action: string; p_data: Record<string, unknown> }) { if (o.down || o.rpcDown) throw new Error("db down"); return { data: await h.rpc(fn, a.p_action, a.p_data), error: null }; },
  } as never;
}

type Fake = ((i: StreamCompletionInput) => Promise<StreamCompletionResult>) & { calls: StreamCompletionInput[] };
function fake(text: string | ((i: StreamCompletionInput) => string), cutAt?: (t: string) => number): Fake {
  const calls: StreamCompletionInput[] = [];
  return Object.assign(async (i: StreamCompletionInput): Promise<StreamCompletionResult> => {
    calls.push(i);
    const t = typeof text === "function" ? text(i) : text, end = cutAt ? cutAt(t) : t.length;
    let sent = "";
    for (let p = 0; p < end; p += 400) { const d = t.slice(p, Math.min(end, p + 400)); sent += d; i.onText?.(d); await new Promise(r => setTimeout(r, 0)); }
    const cut = end < t.length;
    return { text: sent, finishReason: cut ? "error" : "complete", ...(cut ? { error: { code: "stream_interrupted", message: "끊김" } } : {}), usage: { inputTokens: 1000, cachedInputTokens: 0, outputTokens: sent.length }, costUsd: 0.01, requestId: "req-fake",
      observed: { stop: cut ? null : "end_turn", sent: { maxTokens: i.maxOutputTokens, thinking: "adaptive", effort: "high" }, blocks: { text: { n: 1, chars: sent.length } }, firstTextMs: 1 } };
  }, { calls });
}

/** 주입 한 벌: SQL 감독 · 주문 · 감사, 토스 취소 · 결론 알림 · 처리 봇은 잡아 두기만(외부로 나가지 않는다). */
function injected(stream: Fake, db = pgDb()) {
  const seen = { refunds: [] as string[], concluded: [] as ConclusionNote[], notified: [] as string[] };
  const call = (fn: string) => ({ call: (a: string, d: Record<string, unknown> = {}) => h.rpc(fn, a, d) });
  const ops: PaidJobOps = { generation: call("ops_generation"), order: call("ops_order"), db,
    async audit(e) { await h.db.query("insert into ops_audit_log(actor,action,target,detail) values($1,$2,$3,$4::jsonb)", [e.actor, e.action, e.target, JSON.stringify(e.detail ?? {})]); return true; },
    refundNow: async id => { seen.refunds.push(id); return null; }, concluded: async n => { seen.concluded.push(n); return null; } };
  const env = { openAiKey: null, deps: { stream, fetchImpl: (async () => { throw new Error("NO_NETWORK"); }) as typeof fetch, sleep: async () => undefined, people: async () => [], apiKey: "test-key" } } as never;
  return { seen, inject: { paidV1: { ops, env, notify: async (t: string) => { seen.notified.push(t); return true; }, codeSha: "test" } } };
}

async function paidOrder(id: string, paidV1: PaidV1Input = input) {
  await h.paid.call("create_order", { paymentOrderId: id, providerOrderId: id, productType: "saju_mbti_full", provider: "toss", amount: 1290, inputSnapshot: { reportInputPayload: payload, bookGeneration: { version: PAID_V1_BINDING, evaluatedAt: POLICY }, paidV1 } });
  const c = await h.paid.call("confirm_claim", { orderId: id, paymentKey: `k-${id}`, amount: 1290 });
  const done = await h.paid.call("confirm_finish", { orderId: id, paymentKey: `k-${id}`, token: c.token });
  if (!done.ok) throw new Error("confirm");
  return String(done.reportId);
}
const one = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => { await h.db.exec("reset role"); try { return (await h.db.query(sql, p)).rows[0] as T; } finally { await h.db.exec("set role service_role"); } };
const exec = async (sql: string, p?: unknown[]) => { await h.db.exec("reset role"); try { if (p) await h.db.query(sql, p); else await h.db.exec(sql); } finally { await h.db.exec("set role service_role"); } };
const runsOf = async (reportId: string) => ((await h.rpc("ops_generation", "state", { reportId })).runs as { outcome: string; reason: string | null }[]);
const snapOf = (reportId: string) => one<{ status: string; s: Record<string, unknown> | null }>("select status, snapshot_json s from paid_report_snapshots where report_id=$1", [reportId]);

beforeAll(async () => {
  h = await opsSql();
  await exec(MIGRATION);
  await exec("insert into auth.users(id) values($1),($2),($3) on conflict do nothing", [BUYER, PARTNER, OTHER]);
  // mirror/02 측정 표(mirror_core.sql:154-162의 읽는 칸만 — 이 가지에는 그 마이그레이션이 없다. 답 7: 로컬 DB에만 적용).
  await exec("create table public.mirror_snapshots(id uuid primary key, user_id uuid not null, schema_version int not null, data jsonb not null, created_at timestamptz not null default now()); grant select on public.mirror_snapshots to service_role");
  await exec("insert into public.mirror_snapshots(id,user_id,schema_version,data) values($1,$2,$3,$4::jsonb),($5,$6,$3,$4::jsonb)", [S_SELF, BUYER, SCHEMA, JSON.stringify(P1.snapshot!.data), S_PARTNER, PARTNER]);
}, 120_000);
afterAll(async () => { await h?.db.close(); });

describe("P3-4 묶음 — 결제 워커 → paid 작업 → SQL 정산", () => {
  it("끝까지: 한 번 불러 발행(COMPLETED · paid-v1 꼴 · 발행 검사 통과) · 장 저장 비움 · 알림 없음 · 토스 · 환불 없음", async () => {
    const reportId = await paidOrder("po_p3_full");
    const st = fake(MS), { seen, inject } = injected(st);
    expect(await runPublicPaidReportJob(h.paid, runtime, inject)).toMatchObject({ ok: true, status: "COMPLETED" });
    expect(st.calls).toHaveLength(1);
    const { status, s } = await snapOf(reportId);
    expect(status).toBe("COMPLETED");
    expect(s).toMatchObject({ reportId, productVersion: "paid-v1", productKey: "saju_mbti_full" });
    expect(validatePaidV1Publication("saju_mbti_full", s!.draft, s!.evidencePacket)).toEqual({ ok: true, errors: [] });
    expect((s!.draft as { chapters: unknown[] }).chapters).toHaveLength(N);
    expect((await runsOf(reportId)).map(r => r.outcome)).toEqual(["published"]);
    expect((await one<{ n: number }>("select count(*)::int n from ops_writer_chapters where report_id=$1", [reportId])).n).toBe(0);
    expect(seen).toEqual({ refunds: [], concluded: [], notified: [] });
  }, 120_000);

  it("끊김(8장 머리 앞) → 1~6장 저장 · RETRYING 2분 → 다음 시도는 7장부터 이어 써 발행 + 이어 쓰기 알림 1줄", async () => {
    const reportId = await paidOrder("po_p3_cut");
    const first = fake(MS, t => t.indexOf("\n## 8.") - 5), a = injected(first);
    expect(await runPublicPaidReportJob(h.paid, runtime, a.inject)).toMatchObject({ ok: true, status: "RETRYING" });
    const job = await one<{ status: string; wait: number }>("select status, extract(epoch from next_retry_at-now())::float8 wait from report_generation_jobs where report_id=$1", [reportId]);
    expect(job.status).toBe("RETRYING"); expect(job.wait).toBeGreaterThan(110); expect(job.wait).toBeLessThanOrEqual(121);
    const saved = await one<{ ns: number[] }>("select array_agg(chapter_n order by chapter_n) ns from ops_writer_chapters where report_id=$1", [reportId]);
    expect(saved.ns).toEqual([1, 2, 3, 4, 5, 6]);
    expect(a.seen.notified).toEqual([]);
    await exec("update report_generation_jobs set next_retry_at=now() where report_id=$1", [reportId]);
    const second = fake(i => { const from = MS.indexOf("\n## 7.") + 1; expect(i.system).toContain("# 이어 쓰기"); return MS.slice(from); }), b = injected(second);
    expect(await runPublicPaidReportJob(h.paid, runtime, b.inject)).toMatchObject({ ok: true, status: "COMPLETED" });
    expect(second.calls).toHaveLength(1);
    const { s } = await snapOf(reportId);
    const ev = s!.evidencePacket as { continuation: { from: number; written: number }; calls: { kind: string }[] };
    expect(ev.continuation).toMatchObject({ from: 7, written: [1, 2, 3, 4, 5, 6] });
    expect((s!.draft as { chapters: { n: number }[] }).chapters.map(c => c.n)).toEqual(plan.map(p => p.n));
    expect((await runsOf(reportId)).map(r => r.outcome)).toEqual(["deferred", "published"]);
    expect(b.seen.notified).toEqual([continuationAlertText({ reportId, product: "saju_mbti_full", from: 7 })]);
    expect(b.seen.refunds).toEqual([]);
  }, 120_000);

  it("입력 검사 걸림(답 5) → 부르지 않음(2번 다 호출 0) → 결론 · 자동 환불 요청 · 토스 취소 주입 1번 · 결론 알림 · 입력 검사 알림", async () => {
    const reportId = await paidOrder("po_p3_input");
    force.input = [{ id: "I-T", detail: "시험 입력 걸림" }];
    try {
      const st = fake(MS), { seen, inject } = injected(st);
      // 1차: 호출 0으로 실패(other) → 2차는 바로(다음 워커 차례, next_retry_at ≈ 지금). 2차도 호출 0 → 결론.
      expect(await runPublicPaidReportJob(h.paid, runtime, inject)).toMatchObject({ ok: true, status: "RETRYING" });
      expect((await one<{ wait: number }>("select extract(epoch from next_retry_at-now())::float8 wait from report_generation_jobs where report_id=$1", [reportId])).wait).toBeLessThan(5);
      expect(seen.notified).toEqual([]);
      expect(await runPublicPaidReportJob(h.paid, runtime, inject)).toMatchObject({ ok: true, status: "FAILED_REQUIRES_ATTENTION" });
      expect(st.calls).toHaveLength(0);
      expect(await one("select state, source from order_refunds where payment_order_id='po_p3_input'")).toEqual({ state: "requested", source: "auto" });
      expect(seen.refunds).toEqual(["po_p3_input"]);
      expect(seen.concluded).toHaveLength(1);
      expect(seen.concluded[0]).toMatchObject({ origin: "paid", reportId, paymentOrderId: "po_p3_input", spentUsd: 0 });
      expect(seen.notified).toHaveLength(1);
      expect(seen.notified[0]).toContain("입력 검사 걸림");
      expect(seen.notified[0]).toContain("I-T");
      const runs = await runsOf(reportId);
      expect(runs.map(r => r.outcome)).toEqual(["deferred", "gave_up"]);
      expect(runs.every(r => /input_check/.test(String(r.reason)))).toBe(true);
      expect((await snapOf(reportId)).s).toBeNull();
    } finally { force.input = null; }
  }, 120_000);

  it("측정 주인이 다름(주문 구매자 ≠ 측정 행 주인) → 부르지 않고 결론 · 환불 · 입력 검사 알림은 없음", async () => {
    const reportId = await paidOrder("po_p3_owner", { ...input, buyerId: OTHER });
    const st = fake(MS), { seen, inject } = injected(st);
    expect(await runPublicPaidReportJob(h.paid, runtime, inject)).toMatchObject({ ok: true, status: "RETRYING" });
    expect(await runPublicPaidReportJob(h.paid, runtime, inject)).toMatchObject({ ok: true, status: "FAILED_REQUIRES_ATTENTION" });
    expect(st.calls).toHaveLength(0);
    expect((await runsOf(reportId)).at(-1)?.reason).toMatch(/MEASURE_OWNER/);
    expect(seen.refunds).toEqual(["po_p3_owner"]);
    expect(seen.notified).toEqual([]);
  }, 120_000);

  it("측정 읽기 실패(DB 끊김 = UNAVAILABLE) → 연결 실패로 2분 뒤 2차(RETRYING) · 호출 0 · 환불 없음", async () => {
    const reportId = await paidOrder("po_p3_down");
    const st = fake(MS), { seen, inject } = injected(st, pgDb({ down: true }));
    expect(await runPublicPaidReportJob(h.paid, runtime, inject)).toMatchObject({ ok: true, status: "RETRYING" });
    expect(st.calls).toHaveLength(0);
    expect((await runsOf(reportId)).at(-1)?.reason).toMatch(/MEASURE_UNAVAILABLE/);
    expect(seen.refunds).toEqual([]);
    await exec("update report_generation_jobs set status='FAILED_REQUIRES_ATTENTION' where report_id=$1", [reportId]); // 다음 시험이 집지 않게
  }, 120_000);
});

describe("P3-4 궁합 상대 읽기 — 초대가 이 주문에 묶였는지", () => {
  const withPartner = (inviteId: string): PaidV1Input => ({ ...input, partner: { inviteId, snapshotId: S_PARTNER, schema: SCHEMA } });
  it("used · 이 주문 · 초대한 사람 · 스냅샷이 맞으면 상대 측정을 상대 주인으로 읽는다 · 하나라도 다르면 INVITE_INVALID · RPC 실패 INVITE_UNAVAILABLE", async () => {
    const tok = randomUUID().replaceAll("-", "") + randomUUID().replaceAll("-", "");
    const c = await h.rpc("paid_invite", "create", { tokenHash: tok, inviterId: BUYER, relation: "love", inviterRole: "A" });
    const id = String(c.inviteId);
    expect(await h.rpc("paid_invite", "accept", { tokenHash: tok, inviteeId: PARTNER, snapshotId: S_PARTNER })).toMatchObject({ ok: true });
    const pin = withPartner(id);
    await h.paid.call("create_order", { paymentOrderId: "po_partner", providerOrderId: "po_partner", productType: "saju_mbti_compatibility", provider: "toss", amount: 1290, inputSnapshot: { reportInputPayload: payload } }); // 결제 전 주문(큐 없음) — 초대 used_order_id FK
    expect(await loadPaidV1Records(pgDb(), pin, "po_partner")).toMatchObject({ partner: null, loadError: "INVITE_INVALID" }); // 아직 묶이지 않음(accepted)
    expect(await bindPaidInvite(pgDb(), { input: pin, paymentOrderId: "po_partner" })).toEqual({ ok: true });
    const ok = await loadPaidV1Records(pgDb(), pin, "po_partner");
    expect(ok.loadError).toBeNull();
    expect(ok.partner?.id).toBe(S_PARTNER);
    expect((await loadPaidV1Records(pgDb(), pin, "po_other")).loadError).toBe("INVITE_INVALID");
    expect((await loadPaidV1Records(pgDb(), { ...pin, partner: { ...pin.partner!, snapshotId: S_SELF } }, "po_partner")).loadError).toBe("INVITE_INVALID");
    expect((await loadPaidV1Records(pgDb(), { ...pin, buyerId: OTHER }, "po_partner")).loadError).toBe("MEASURE_OWNER");
    expect((await loadPaidV1Records(pgDb({ down: true }), pin, "po_partner")).loadError).toBe("MEASURE_UNAVAILABLE");
    expect(await loadPaidV1Records(pgDb({ rpcDown: true }), pin, "po_partner")).toMatchObject({ partner: null, loadError: "INVITE_UNAVAILABLE" });
    expect(await bindPaidInvite(pgDb(), { input: pin, paymentOrderId: "po_partner" })).toEqual({ ok: false, code: "INVITE_USED" });
  });
});

describe("P3-4 결제 준비 미리 검사(답 5 · 호출 0)", () => {
  it("로그인 없음 401 · DB 없음 503 · 측정 없음 400 · 통과면 paidV1 + 걸린 시간 · 걸리면 409 PAID_INPUT_CHECK", async () => {
    expect(await preparePaidV1({ claim, payload, buyerId: null, at: AT, db: pgDb() })).toMatchObject({ ok: false, status: 401 });
    expect(await preparePaidV1({ claim, payload, buyerId: BUYER, at: AT, db: null })).toMatchObject({ ok: false, status: 503 });
    expect(await preparePaidV1({ claim, payload, buyerId: OTHER, at: AT, db: pgDb() })).toMatchObject({ ok: false, code: "PAID_MEASURE_REQUIRED", status: 400 });
    expect(await preparePaidV1({ claim, payload, buyerId: BUYER, at: AT, db: pgDb({ down: true }) })).toMatchObject({ ok: false, status: 503 });
    const ok = await preparePaidV1({ claim, payload, buyerId: BUYER, at: AT, db: pgDb() });
    expect(ok.ok).toBe(true);
    if (!ok.ok) return;
    expect(ok.paidV1).toMatchObject({ buyerId: BUYER, measure: { snapshotId: S_SELF, schema: SCHEMA } });
    expect(ok.timing.totalMs).toBeLessThan(3000); // 답 5: 3초 넘으면 미리 검사를 빼고 보고
    console.log(`P3_PRECHECK_TIMING ${JSON.stringify(ok.timing)}`);
    force.input = [{ id: "I-T", detail: "x" }];
    try { expect(await preparePaidV1({ claim, payload, buyerId: BUYER, at: AT, db: pgDb() })).toEqual({ ok: false, code: "PAID_INPUT_CHECK", message: PAID_PRECHECK_MESSAGE, status: 409 }); }
    finally { force.input = null; }
  });
});

describe("P3-4 운영 알림 줄(답 2장 — 처리 봇, 이름 · 생년월일 없음)", () => {
  it("발행: 뺀 문장 · 이어 쓰기 / 결론: 입력 검사만 / 정산 실패면 없음", () => {
    const snapshot = { evidencePacket: { removed: [{ chapter: 3, sentence: "<b>유나</b>는 ISTJ처럼 꼼꼼해요.", ids: ["C8"] }], continuation: { from: 7 } } } as never;
    const lines = paidAlertsAfter({ kind: "publish", snapshot } as never, true, { reportId: "report_abcdef123", product: "saju_mbti_full" });
    expect(lines).toEqual([removedAlertText({ reportId: "report_abcdef123", product: "saju_mbti_full", removed: [{ chapter: 3, sentence: "<b>유나</b>는 ISTJ처럼 꼼꼼해요.", ids: ["C8"] }] }), continuationAlertText({ reportId: "report_abcdef123", product: "saju_mbti_full", from: 7 })]);
    expect(lines[0]).toContain("&lt;b&gt;"); expect(lines[0]).toContain("report_a"); expect(lines[0]).not.toContain("report_abcdef123");
    expect(paidAlertsAfter({ kind: "publish", snapshot } as never, false, { reportId: "r", product: null })).toEqual([]);
    expect(paidAlertsAfter({ kind: "give_up", reason: "second_failed: input_check:I-T" } as never, true, { reportId: "r", product: null })).toEqual([inputCheckAlertText({ reportId: "r", product: null, reason: "second_failed: input_check:I-T" })]);
    expect(paidAlertsAfter({ kind: "give_up", reason: "second_failed: connection" } as never, true, { reportId: "r", product: null })).toEqual([]);
    expect(paidAlertsAfter({ kind: "defer", until: "x" } as never, true, { reportId: "r", product: null })).toEqual([]);
  });
});
