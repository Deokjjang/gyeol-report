/**
 * paid v1 결제 준비(P3 설계 5절 · 답 5 · 6). 결제 준비 라우트가 paid 상품(PAID_V1_PRODUCTS)일 때만 부른다 — 지금은 빈 배열이라 운영에서 지나지 않는다.
 * 1. 구매자의 가장 최근 측정 스냅샷(id · schema — 화면에 보인 측정과 같은 행).
 * 2. 궁합: 초대한 사람이 허락받은 초대인지(peek) → 상대(초대받은 사람) 확인(get) → 상대 측정 읽기.
 * 3. normalizePaidV1Input(로그인 · 측정 · 출생지 표 · 연도 · 시각 · 만 19세).
 * 4. 미리 검사(답 5): 워커와 같은 재료 · 계획 · 작가 입력을 만들어 inputChecks를 돈다(호출 0). 걸리면 결제 전에 막는다. 걸린 시간을 잰다(3초 넘으면 보고 — 답 5).
 * 주문을 만든 뒤 bindPaidInvite로 초대를 그 주문에 묶는다(used — 같은 초대로 두 번 사지 않게).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ReportInputPayload } from "@/lib/report-generation/reportInputTypes";
import { writerKnowledge } from "@/lib/writer/publish";
import { latestMeasureSnapshot, loadMeasureSnapshot } from "../measure/store";
import type { SnapshotRecord } from "../measure/snapshot";
import { buildProductBook } from "../products/books";
import { PAID_DEFAULT_GUIDE } from "../prompt";
import { firmContra, inputChecks, type InputFlag } from "../textChecks";
import type { PaidBirthTimeRecord } from "./birthTime";
import { normalizePaidV1Input, paidPeopleOf, PAID_INPUT_MESSAGES, type PaidV1Input } from "./input";
import { inviteCall } from "./invite";

type Db = Pick<SupabaseClient, "from" | "rpc">;
export type PaidPrepareTiming = { readonly measureMs: number; readonly precheckMs: number; readonly totalMs: number };
export type PaidPrepareResult = { readonly ok: true; readonly paidV1: PaidV1Input; readonly timing: PaidPrepareTiming } | { readonly ok: false; readonly code: string; readonly message: string; readonly status: number };
const UNAVAILABLE = { ok: false as const, code: "PAYMENT_CHECKOUT_UNAVAILABLE", message: "결제창을 시작하지 못했습니다. 잠시 후 다시 시도해 주세요.", status: 503 };
export const PAID_PRECHECK_MESSAGE = "입력하신 정보로 리포트를 준비하지 못했어요. 결제는 진행되지 않았어요. 고객센터로 알려 주시면 확인해 드릴게요.";
export const PAID_INVITE_MESSAGE = "상대방의 허락을 다시 확인해 주세요. 결제는 진행되지 않았어요.";
const kstDate = (d: Date) => new Date(d.getTime() + 9 * 3_600_000).toISOString().slice(0, 10);
const rec = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object" && !Array.isArray(v);

/** 워커와 같은 재료로 작가 입력 검사만(호출 0). 기준일은 결제 준비 시각(= 주문 묶음 evaluatedAt) — 워커가 같은 날짜로 만든다. */
export function precheckPaidV1(payload: ReportInputPayload, input: PaidV1Input, records: { self: SnapshotRecord; partner?: SnapshotRecord | null }, at: Date): readonly InputFlag[] {
  const { spec, find } = paidPeopleOf(payload, input, records);
  const { k, version } = writerKnowledge();
  // P3-8 · P-4a: 워커(publish.ts)와 같은 운영 기본 지침(v16 — 계획 규칙 · 입력 고침 · 균형 포함)으로 검사한다.
  const pb = buildProductBook(spec, kstDate(at), version, new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]])), find, PAID_DEFAULT_GUIDE);
  return inputChecks(pb.input.payload, firmContra(pb.m));
}

/** birthTime: 결제 준비 라우트가 출생 시간 확인(order/birthTime.ts gateBirthTime)을 지난 동의 기록(없으면 null) — 주문 paidV1.birthTime에 그대로 남는다. */
export async function preparePaidV1(a: { claim: unknown; payload: ReportInputPayload; buyerId: string | null; at: Date; db: Db | null; now?: () => number; birthTime?: PaidBirthTimeRecord | null }): Promise<PaidPrepareResult> {
  const now = a.now ?? (() => performance.now()), t0 = now();
  if (!a.buyerId) return { ok: false, code: "PAID_LOGIN_REQUIRED", message: PAID_INPUT_MESSAGES.PAID_LOGIN_REQUIRED, status: 401 };
  if (!a.db) return UNAVAILABLE;
  let measure: { snapshotId: string; schema: number } | null;
  try { measure = await latestMeasureSnapshot(a.db, a.buyerId); } catch { return UNAVAILABLE; }
  let partner: { inviteId: string; snapshotId: string; schema: number } | null = null, partnerRecord: SnapshotRecord | null = null;
  const inviteId = rec(a.claim) && typeof a.claim.partnerInviteId === "string" ? a.claim.partnerInviteId : null;
  if (inviteId && a.payload.productKey === "saju_mbti_compatibility") {
    const peek = await inviteCall(a.db, "peek", { inviteId, inviterId: a.buyerId });
    if (peek === "error") return UNAVAILABLE;
    if (peek.ok !== true || typeof peek.snapshotId !== "string") return { ok: false, code: String(peek.code ?? "INVITE_INVALID"), message: PAID_INVITE_MESSAGE, status: 409 };
    const got = await inviteCall(a.db, "get", { inviteId });
    if (got === "error") return UNAVAILABLE;
    if (got.ok !== true || typeof got.inviteeId !== "string" || got.snapshotId !== peek.snapshotId) return { ok: false, code: "INVITE_INVALID", message: PAID_INVITE_MESSAGE, status: 409 };
    const pr = await loadMeasureSnapshot(a.db, { snapshotId: peek.snapshotId, userId: got.inviteeId });
    if (!pr.ok) return pr.code === "MEASURE_UNAVAILABLE" ? UNAVAILABLE : { ok: false, code: `PARTNER_${pr.code}`, message: PAID_INVITE_MESSAGE, status: 409 };
    partner = { inviteId, snapshotId: pr.record.id, schema: pr.record.data.schema }; partnerRecord = pr.record;
  }
  const r = await normalizePaidV1Input({ claim: a.claim, payload: a.payload, buyerId: a.buyerId, measure, partner, at: a.at, birthTime: a.birthTime ?? null });
  if (!r.ok) return { ok: false, code: r.code, message: r.message, status: r.code === "PAID_LOGIN_REQUIRED" ? 401 : 400 };
  const self = await loadMeasureSnapshot(a.db, { snapshotId: r.value.measure.snapshotId, userId: a.buyerId });
  if (!self.ok) return self.code === "MEASURE_UNAVAILABLE" ? UNAVAILABLE : { ok: false, code: "PAID_MEASURE_REQUIRED", message: PAID_INPUT_MESSAGES.PAID_MEASURE_REQUIRED, status: 400 };
  const t1 = now();
  const flags = precheckPaidV1(a.payload, r.value, { self: self.record, partner: partnerRecord }, a.at);
  const t2 = now();
  if (flags.length) return { ok: false, code: "PAID_INPUT_CHECK", message: PAID_PRECHECK_MESSAGE, status: 409 };
  return { ok: true, paidV1: r.value, timing: { measureMs: Math.round(t1 - t0), precheckMs: Math.round(t2 - t1), totalMs: Math.round(t2 - t0) } };
}

/** 주문을 만든 뒤 초대를 그 주문에 묶는다(peek 때와 스냅샷이 같아야 — 상대가 그사이 측정을 바꾸면 INVITE_SNAPSHOT_CHANGED). */
export async function bindPaidInvite(db: Db | null, a: { input: PaidV1Input; paymentOrderId: string }): Promise<{ ok: true } | { ok: false; code: string }> {
  if (!a.input.partner) return { ok: true };
  if (!db) return { ok: false, code: "STORAGE_UNAVAILABLE" };
  const r = await inviteCall(db, "bind", { inviteId: a.input.partner.inviteId, inviterId: a.input.buyerId, snapshotId: a.input.partner.snapshotId, paymentOrderId: a.paymentOrderId });
  return r !== "error" && r.ok === true ? { ok: true } : { ok: false, code: r === "error" ? "STORAGE_FAILED" : String(r.code ?? "INVITE_INVALID") };
}
