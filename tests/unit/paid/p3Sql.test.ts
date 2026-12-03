// P3-1(PGlite): paid v1 마이그레이션 — 초대 표 · 초대 RPC 상태 전이 · 권한(anon 거절) · 열람 기한 트리거(v4 90일 · v5 · paid-v1 기한 없음) ·
// finish_job이 paid-v1 꼴을 받음 · 기존 표 칸 · 제약 전후 같음 · 되돌림 → 다시 적용. 외부 호출 0.
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { opsSql } from "../../helpers/opsSql";

const MIGRATION = readFileSync("supabase/migrations/20261204100000_paid_v1_core.sql", "utf8");
const ROLLBACK = readFileSync("docs/paid/rollback/report_access_by_version.before-20261204100000.sql", "utf8");
type H = Awaited<ReturnType<typeof opsSql>>;
let h: H;
const U1 = "33333333-3333-4333-8333-333333333333", U2 = "44444444-4444-4444-8444-444444444444", U3 = "55555555-5555-4555-8555-555555555555";
const S2 = "66666666-6666-4666-8666-666666666661";
const asOwner = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => { await h.db.exec("reset role"); try { return (await h.db.query(sql, params)).rows as T[]; } finally { await h.db.exec("set role service_role"); } };
const execOwner = async (sql: string) => { await h.db.exec("reset role"); try { await h.db.exec(sql); } finally { await h.db.exec("set role service_role"); } };
const invite = (action: string, data: Record<string, unknown>) => h.rpc("paid_invite", action, data);
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const shape = () => asOwner<{ x: string }>(`select string_agg(x, E'\\n' order by x) x from (
  select 'col '||table_name||'.'||column_name||' '||data_type||' '||is_nullable||' '||coalesce(column_default,'') x from information_schema.columns where table_schema='public' and table_name<>'paid_partner_invites'
  union all select 'con '||conrelid::regclass::text||' '||conname||' '||pg_get_constraintdef(oid) from pg_constraint where connamespace='public'::regnamespace and conrelid<>coalesce(to_regclass('public.paid_partner_invites'),0)::oid
  union all select 'idx '||indexname||' '||indexdef from pg_indexes where schemaname='public' and tablename<>'paid_partner_invites'
  union all select 'trg '||tgname||' '||pg_get_triggerdef(oid) from pg_trigger where not tgisinternal and tgrelid in (select oid from pg_class where relnamespace='public'::regnamespace)) t`).then(r => r[0].x);
const accessFn = () => asOwner<{ d: string }>("select pg_get_functiondef('public.report_access_by_version()'::regprocedure) d").then(r => r[0].d);
let before = "";

async function paidOrder(id: string, version?: string) {
  const payload = { productKey: "saju_mbti_full", productSlug: "saju-mbti-full", person: { name: "유나", birthDate: "1999-03-14", birthTime: "08:20", birthTimeUnknown: false, approximateBirthTimeSlot: "", gender: "FEMALE", mbtiType: "ENFP" }, userContext: { relationshipStatus: "single", jobStatus: "employee", detailJob: "기획자", focusAreas: [] }, productOptions: {} };
  await h.paid.call("create_order", { paymentOrderId: id, providerOrderId: id, productType: "saju_mbti_full", provider: "toss", amount: 1290, inputSnapshot: { reportInputPayload: payload, ...(version ? { bookGeneration: { version, evaluatedAt: new Date().toISOString() } } : {}) } });
  const claim = await h.paid.call("confirm_claim", { orderId: id, paymentKey: `k-${id}`, amount: 1290 });
  const done = await h.paid.call("confirm_finish", { orderId: id, paymentKey: `k-${id}`, token: claim.token });
  return String(done.reportId);
}
async function publish(id: string, productVersion: string) {
  const reportId = await paidOrder(id);
  const claimed = await h.paid.call("claim_job", { model: "writer" }) as unknown as { job: { job_id: string; lease_token: string; report_id: string } };
  expect(claimed.job.report_id).toBe(reportId);
  const snapshot = { id: `${productVersion}-${reportId}`, reportId, productType: "saju_mbti_full", productKey: "saju_mbti_full", productSlug: "saju-mbti-full", productVersion, createdAtIso: new Date().toISOString(),
    draft: { version: "x", productType: "saju_mbti_full", productVersion }, evidencePacket: { version: "x" }, access: { mode: "paid", isPaid: true, isUnlocked: true } };
  const finished = await h.paid.call("finish_job", { jobId: claimed.job.job_id, token: claimed.job.lease_token, success: true, snapshot, gateVersion: "paid-report-v1", durationMs: 1 });
  const [row] = await asOwner<{ status: string; expires_at: string; published_at: string }>("select status, expires_at::text, published_at::text from paid_report_snapshots where report_id=$1", [reportId]);
  const [input] = await asOwner<{ expires_at: string }>("select i.expires_at::text from report_input_snapshots i join paid_report_snapshots s on s.order_id=i.order_id where s.report_id=$1", [reportId]);
  return { finished, row, input };
}

beforeAll(async () => {
  h = await opsSql();
  await asOwner("insert into auth.users(id) values($1),($2),($3) on conflict do nothing", [U1, U2, U3]);
  before = await shape();
  await execOwner(MIGRATION);
}, 120_000);
afterAll(async () => { await h?.db.close(); });

describe("P3-1 마이그레이션 — 표 · 권한", () => {
  it("기존 표의 칸 · 제약 · 인덱스 · 트리거는 전후가 같다(새 표만 늘어남)", async () => {
    expect(await shape()).toBe(before);
  });
  it("초대 표: RLS 켬 · 정책 0 · anon · authenticated 권한 없음, service_role만. RPC도 service_role만 부른다", async () => {
    const [t] = await asOwner<{ rls: boolean; policies: number }>("select relrowsecurity rls, (select count(*)::int from pg_policies where tablename='paid_partner_invites') policies from pg_class where oid='public.paid_partner_invites'::regclass");
    expect(t).toEqual({ rls: true, policies: 0 });
    const [p] = await asOwner<Record<string, boolean>>(`select has_table_privilege('anon','public.paid_partner_invites','select') anon_sel, has_table_privilege('authenticated','public.paid_partner_invites','select') auth_sel,
      has_table_privilege('authenticated','public.paid_partner_invites','insert') auth_ins, has_table_privilege('service_role','public.paid_partner_invites','select') svc_sel,
      has_function_privilege('anon','public.paid_invite(text,jsonb)','execute') anon_exec, has_function_privilege('authenticated','public.paid_invite(text,jsonb)','execute') auth_exec,
      has_function_privilege('service_role','public.paid_invite(text,jsonb)','execute') svc_exec`);
    expect(p).toEqual({ anon_sel: false, auth_sel: false, auth_ins: false, svc_sel: true, anon_exec: false, auth_exec: false, svc_exec: true });
    await h.db.exec("set role anon");
    await expect(h.db.query("select public.paid_invite('read','{}'::jsonb)")).rejects.toThrow(/permission denied/);
    await expect(h.db.query("select * from public.paid_partner_invites")).rejects.toThrow(/permission denied/);
    await h.db.exec("set role service_role");
  });
});

describe("P3-1 초대 RPC 상태 전이", () => {
  it("create → read(사람 정보 없음) → accept(스냅샷 고정) → peek → bind(used · 주문 번호) — 다시 bind는 INVITE_USED", async () => {
    const tok = hash(`t-${randomUUID()}`);
    const c = await invite("create", { tokenHash: tok, inviterId: U1, relation: "parentChild", inviterRole: "B" });
    expect(c).toMatchObject({ ok: true });
    const id = String(c.inviteId);
    const r = await invite("read", { tokenHash: tok });
    expect(r).toMatchObject({ ok: true, status: "pending", relation: "parentChild", inviterRole: "B" });
    expect(Object.keys(r).sort()).toEqual(["expiresAt", "inviteId", "inviterRole", "ok", "relation", "status"]);
    expect(await invite("accept", { tokenHash: tok, inviteeId: U1, snapshotId: S2 })).toMatchObject({ ok: false, code: "INVITE_SELF" });
    expect(await invite("accept", { tokenHash: tok, inviteeId: U2, snapshotId: S2 })).toMatchObject({ ok: true, status: "accepted" });
    expect(await invite("accept", { tokenHash: tok, inviteeId: U2, snapshotId: S2 })).toMatchObject({ ok: true, status: "accepted" }); // 같은 허락 다시 = 그대로
    expect(await invite("peek", { inviteId: id, inviterId: U3 })).toMatchObject({ ok: false, code: "INVITE_NOT_FOUND" });
    expect(await invite("peek", { inviteId: id, inviterId: U1 })).toMatchObject({ ok: true, snapshotId: S2, relation: "parentChild" });
    await paidOrder("po-invite");
    await asOwner("update report_generation_jobs set status='FAILED_REQUIRES_ATTENTION' where order_id='po-invite'"); // 묶기 시험용 주문 — 큐에서 뺀다
    expect(await invite("bind", { inviteId: id, inviterId: U1, snapshotId: randomUUID(), paymentOrderId: "po-invite" })).toMatchObject({ ok: false, code: "INVITE_SNAPSHOT_CHANGED" });
    expect(await invite("bind", { inviteId: id, inviterId: U1, snapshotId: S2, paymentOrderId: "po-invite" })).toMatchObject({ ok: true, status: "used", snapshotId: S2 });
    expect(await invite("bind", { inviteId: id, inviterId: U1, snapshotId: S2, paymentOrderId: "po-invite" })).toMatchObject({ ok: false, code: "INVITE_USED" });
    expect(await invite("get", { inviteId: id })).toMatchObject({ ok: true, status: "used", usedOrderId: "po-invite", inviteeId: U2, snapshotId: S2 });
    expect(await invite("revoke", { inviteId: id, inviterId: U1 })).toMatchObject({ ok: false, code: "INVITE_NOT_REVOCABLE" });
  });
  it("decline · revoke · 기한 지남(expired, 허락한 초대도 묶지 않음) · 없는 주문 묶기 · 잘못된 입력", async () => {
    const t1 = hash(`d-${randomUUID()}`), t2 = hash(`r-${randomUUID()}`), t3 = hash(`e-${randomUUID()}`);
    await invite("create", { tokenHash: t1, inviterId: U1, relation: "love" });
    expect(await invite("decline", { tokenHash: t1, inviteeId: U2 })).toMatchObject({ ok: true, status: "declined" });
    expect(await invite("accept", { tokenHash: t1, inviteeId: U2, snapshotId: S2 })).toMatchObject({ ok: false, code: "INVITE_NOT_PENDING" });
    const c2 = await invite("create", { tokenHash: t2, inviterId: U1, relation: "friendship" });
    expect(await invite("revoke", { inviteId: c2.inviteId, inviterId: U2 })).toMatchObject({ ok: false, code: "INVITE_NOT_FOUND" });
    expect(await invite("revoke", { inviteId: c2.inviteId, inviterId: U1 })).toMatchObject({ ok: true, status: "revoked" });
    const c3 = await invite("create", { tokenHash: t3, inviterId: U1, relation: "coworker" });
    expect(await invite("accept", { tokenHash: t3, inviteeId: U2, snapshotId: S2 })).toMatchObject({ ok: true });
    expect(await invite("bind", { inviteId: c3.inviteId, inviterId: U1, snapshotId: S2, paymentOrderId: "po-none" })).toMatchObject({ ok: false, code: "INVITE_INPUT_INVALID" }); // 없는 주문(FK)
    await asOwner("update paid_partner_invites set expires_at=now()-interval '1 second' where id=$1", [c3.inviteId]);
    expect(await invite("peek", { inviteId: c3.inviteId, inviterId: U1 })).toMatchObject({ ok: false, code: "INVITE_EXPIRED" });
    expect(await invite("get", { inviteId: c3.inviteId })).toMatchObject({ status: "expired" });
    expect(await invite("create", { tokenHash: "짧음", inviterId: U1, relation: "love" })).toMatchObject({ ok: false, code: "INVITE_TOKEN_INVALID" });
    expect(await invite("create", { tokenHash: hash("x1"), inviterId: U1, relation: "enemy" })).toMatchObject({ ok: false, code: "INVITE_INPUT_INVALID" });
    expect(await invite("get", { inviteId: "not-a-uuid" })).toMatchObject({ ok: false, code: "INVITE_INPUT_INVALID" });
    expect(await invite("nope", { inviteId: c3.inviteId })).toMatchObject({ ok: false, code: "INVITE_ACTION_INVALID" });
  });
  it("측정 표가 있으면 허락 때 스냅샷 주인을 본다(남의 스냅샷 거절)", async () => {
    await execOwner(`create table public.mirror_snapshots(id uuid primary key, user_id uuid not null); insert into public.mirror_snapshots values('${S2}','${U2}'),('66666666-6666-4666-8666-666666666662','${U3}'); grant select on public.mirror_snapshots to service_role`); // mirror/02 mirror_core.sql:195와 같은 권한
    try {
      const tok = hash(`m-${randomUUID()}`);
      await invite("create", { tokenHash: tok, inviterId: U1, relation: "love" });
      expect(await invite("accept", { tokenHash: tok, inviteeId: U2, snapshotId: "66666666-6666-4666-8666-666666666662" })).toMatchObject({ ok: false, code: "INVITE_SNAPSHOT_INVALID" });
      expect(await invite("accept", { tokenHash: tok, inviteeId: U2, snapshotId: S2 })).toMatchObject({ ok: true, status: "accepted" });
    } finally { await execOwner("drop table public.mirror_snapshots"); }
  });
});

describe("P3-1 열람 기한 트리거 · finish_job", () => {
  it("finish_job: v4 꼴 → 90일, v5 → 기한 없음(전과 같음), paid-v1 → 기한 없음 · 입력도 기한 없음", async () => {
    const v4 = await publish("po-v4", "v4"), v5 = await publish("po-v5", "v5"), p = await publish("po-p1", "paid-v1");
    for (const x of [v4, v5, p]) expect(x.finished).toMatchObject({ ok: true, status: "COMPLETED" });
    expect(v4.row.expires_at).not.toBe("infinity");
    expect(Math.round((Date.parse(v4.row.expires_at) - Date.parse(v4.row.published_at)) / 86_400_000)).toBe(90);
    expect([v5.row.expires_at, v5.input.expires_at]).toEqual(["infinity", "infinity"]);
    expect([p.row.expires_at, p.input.expires_at]).toEqual(["infinity", "infinity"]);
  });
  it("v5 · paid-v1이 아닌 책에 기한 없음을 직접 넣으면 막는다(전과 같음)", async () => {
    await expect(asOwner("update paid_report_snapshots set expires_at='infinity' where order_id='po-v4'")).rejects.toThrow(/REPORT_ACCESS_VERSION_REQUIRED/);
  });
  it("트리거 함수: v5 줄 글자는 그대로, paid-v1만 더함", async () => {
    const d = await accessFn();
    expect(d).toContain("in ('v5','paid-v1')");
    const body = (s: string) => s.slice(s.indexOf("begin"), s.lastIndexOf("end")).replace(/\s+/g, " ").trim();
    const orig = readFileSync("supabase/migrations/20261105120000_v5_final3_tickets_reading.sql", "utf8").match(/create function public\.report_access_by_version\(\)[\s\S]*?end \$\$;/)![0];
    expect(body(d).replace(" in ('v5','paid-v1')", "='v5'")).toBe(body(orig));
  });
});

describe("P3-1 되돌림 → 다시 적용", () => {
  it("되돌림 사본 + drop 두 줄이면 원래대로(paid-v1 새 발행 90일), 다시 적용하면 다시 기한 없음", async () => {
    await execOwner(`${ROLLBACK} drop function public.paid_invite(text, jsonb); drop table public.paid_partner_invites;`);
    expect(await shape()).toBe(before);
    expect(await accessFn()).not.toContain("paid-v1");
    const after = await publish("po-p2", "paid-v1");
    expect(after.row.expires_at).not.toBe("infinity");
    await execOwner(MIGRATION);
    expect(await accessFn()).toContain("in ('v5','paid-v1')");
    expect((await publish("po-p3", "paid-v1")).row.expires_at).toBe("infinity");
    expect((await asOwner<{ n: number }>("select count(*)::int n from paid_partner_invites"))[0].n).toBe(0);
  });
});
