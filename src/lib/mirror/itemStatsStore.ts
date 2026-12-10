import "server-only";
import { createSupabaseServerClient } from "../db/supabaseServer";
import type { ItemStatsInput } from "./itemStats";

/**
 * 문항 통계 화면(/admin/mirror-items)용 읽기 전용 조회(service_role, 서버 전용). 쓰기 · RPC · 새 SQL 없음.
 * 친구 답의 voided 칸(20261211120000)은 `*`로 읽는다 — 그 migration 전 DB에서도 같은 조회가 된다(칸이 없으면 false).
 * 표가 아직 없으면(운영 DB에 migration 적용 전) NO_TABLES. 표마다 1,000행씩 최대 PAGE_LIMIT쪽까지 읽고, 넘으면 capped.
 */
export type ItemStatsLoad = { ok: true; value: ItemStatsInput; capped: boolean } | { ok: false; code: "NO_CONFIG" | "NO_TABLES" | "READ_FAILED" };
const PAGE = 1000, PAGE_LIMIT = 200;
type Err = { code?: string; message?: string } | null;
const missingTable = (e: Err) => !!e && (e.code === "42P01" || e.code === "PGRST205" || /does not exist|schema cache/i.test(e.message ?? ""));

export async function loadItemStatsInput(): Promise<ItemStatsLoad> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return { ok: false, code: "NO_CONFIG" };
  const db = createSupabaseServerClient();
  let capped = false;
  async function all<T>(table: string, columns: string, order: readonly string[]): Promise<T[]> {
    const out: T[] = [];
    for (let page = 0; page < PAGE_LIMIT; page++) {
      let q = db.from(table).select(columns);
      for (const c of order) q = q.order(c, { ascending: true });
      const { data, error } = await q.range(page * PAGE, page * PAGE + PAGE - 1);
      if (error) throw Object.assign(new Error("READ"), { db: error });
      const rows = (data ?? []) as unknown as T[];
      out.push(...rows);
      if (rows.length < PAGE) return out;
    }
    capped = true;
    return out;
  }
  try {
    const profiles = await db.from("mirror_profiles").select("user_id", { count: "exact", head: true });
    if (profiles.error) throw Object.assign(new Error("READ"), { db: profiles.error });
    const [attempts, self, sessions, answers, devices, voids] = await Promise.all([
      all<{ user_id: string; attempt_no: number; main_completed_at: string | null }>("mirror_attempts", "user_id,attempt_no,main_completed_at", ["user_id", "attempt_no"]),
      all<{ user_id: string; attempt_no: number; question_id: string; question_version: number; level: number }>("mirror_self_answers", "user_id,attempt_no,question_id,question_version,level", ["user_id", "attempt_no", "question_id"]),
      all<{ id: string; owner_id: string; device_hash: string; linked_user_id: string | null; ended_at: string | null }>("mirror_friend_sessions", "id,owner_id,device_hash,linked_user_id,ended_at", ["id"]),
      all<{ session_id: string; question_id: string; question_version: number; level: number | null; answered_at: string; voided?: boolean }>("mirror_friend_answers", "*", ["session_id", "question_id"]),
      all<{ device_hash: string; user_id: string }>("mirror_devices", "device_hash,user_id", ["device_hash", "user_id"]),
      all<{ session_id: string }>("mirror_session_voids", "session_id", ["session_id"]),
    ]);
    return {
      ok: true, capped,
      value: {
        profiles: profiles.count ?? 0,
        attempts: attempts.map(r => ({ userId: r.user_id, attemptNo: Number(r.attempt_no), completed: r.main_completed_at !== null })),
        self: self.map(r => ({ userId: r.user_id, attemptNo: Number(r.attempt_no), questionId: r.question_id, version: Number(r.question_version), level: Number(r.level) })),
        sessions: sessions.map(r => ({ id: r.id, ownerId: r.owner_id, deviceHash: r.device_hash, linkedUserId: r.linked_user_id ?? null, ended: r.ended_at !== null })),
        answers: answers.map(r => ({ sessionId: r.session_id, questionId: r.question_id, version: Number(r.question_version), level: r.level === null ? null : Number(r.level), at: Date.parse(r.answered_at), voided: r.voided === true })),
        devices: devices.map(r => ({ deviceHash: r.device_hash, userId: r.user_id })),
        voids: voids.map(r => r.session_id),
      },
    };
  } catch (e) {
    return { ok: false, code: missingTable((e as { db?: Err }).db ?? null) ? "NO_TABLES" : "READ_FAILED" };
  }
}
