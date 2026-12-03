/** 궁합 초대 RPC(paid_invite — 20261204100000, 서비스 롤만). 결제 준비(peek · get · bind)와 워커(get)가 같이 쓴다. 읽기 실패는 "error". */
import type { SupabaseClient } from "@supabase/supabase-js";

export async function inviteCall(db: Pick<SupabaseClient, "rpc">, action: string, data: Record<string, unknown>): Promise<Record<string, unknown> | "error"> {
  try { const r = await db.rpc("paid_invite", { p_action: action, p_data: data }); return !r.error && r.data && typeof r.data === "object" ? r.data as Record<string, unknown> : "error"; }
  catch { return "error"; }
}
