/**
 * paid v1 주문의 측정 스냅샷 읽기(job.ts에서 그대로 옮김, P-4d). 결제 작업(runPaidV1Job)과 대기 화면 「결과지 먼저 보기」(sheetPreview)가 같은 함수를 쓴다.
 * - 측정: 주문(input_snapshot.paidV1)에 박힌 스냅샷 id로 읽고 주인(구매자) · schema를 다시 본다.
 * - 궁합 상대: 초대가 이 주문에 묶였는지(used · used_order_id · 초대한 사람 · 스냅샷 id) 본 뒤 상대(초대받은 사람) 주인으로 읽는다.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadMeasureSnapshot } from "../measure/store";
import type { SnapshotRecord } from "../measure/snapshot";
import type { PaidV1Input } from "./input";
import { inviteCall } from "./invite";

type Db = Pick<SupabaseClient, "from" | "rpc">;

/** 주문의 측정 스냅샷(받는 사람 · 궁합 상대)을 읽는다. 실패 코드는 빌더가 그대로 사유로 남긴다(UNAVAILABLE로 끝나면 연결 실패 — 2분 뒤 2차). */
export async function loadPaidV1Records(db: Db | null, input: PaidV1Input, orderId: string): Promise<{ self: SnapshotRecord | null; partner: SnapshotRecord | null; loadError: string | null }> {
  const fail = (loadError: string, self: SnapshotRecord | null = null) => ({ self, partner: null, loadError });
  if (!db) return fail("MEASURE_UNAVAILABLE");
  const s = await loadMeasureSnapshot(db, { snapshotId: input.measure.snapshotId, userId: input.buyerId });
  if (!s.ok) return fail(s.code);
  if (s.record.data.schema !== input.measure.schema) return fail("MEASURE_SCHEMA");
  if (!input.partner) return { self: s.record, partner: null, loadError: null };
  const g = await inviteCall(db, "get", { inviteId: input.partner.inviteId });
  if (g === "error") return fail("INVITE_UNAVAILABLE", s.record);
  if (g.ok !== true || g.status !== "used" || g.usedOrderId !== orderId || g.inviterId !== input.buyerId || g.snapshotId !== input.partner.snapshotId || typeof g.inviteeId !== "string") return fail("INVITE_INVALID", s.record);
  const p = await loadMeasureSnapshot(db, { snapshotId: input.partner.snapshotId, userId: g.inviteeId });
  if (!p.ok) return fail(`PARTNER_${p.code}`, s.record);
  if (p.record.data.schema !== input.partner.schema) return fail("PARTNER_MEASURE_SCHEMA", s.record);
  return { self: s.record, partner: p.record, loadError: null };
}
