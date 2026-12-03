/**
 * 측정 스냅샷 운영 읽기(P3 설계 4절). 표: mirror_snapshots(id · user_id · schema_version · data — mirror/02 mirror_core.sql:154-162, 지우지 않는 표).
 * 서비스 롤 DB로만 읽는다. 무료(mirror)의 readSnapshot(unknown)은 import하지 않는다 — 형은 snapshot.ts · 계약 시험이 고정하고, 검증은 read.ts readSnapshot이 한다.
 * - 결제 준비: latestMeasureSnapshot = 구매자의 가장 최근 행(화면에 보인 측정과 같은 행) → 주문 paidV1.measure에 id · schema만.
 * - 워커: loadMeasureSnapshot = 주문에 박힌 id로 읽고, 주인 · schema를 다시 본다. 없으면(탈퇴 cascade) 생성하지 않는다(30분 안 결론 = 환불).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { readSnapshot, SnapshotSchemaError } from "./read";
import type { MeasureSnapshot, SnapshotRecord } from "./snapshot";

type Db = Pick<SupabaseClient, "from">;
export type MeasureLoad = { readonly ok: true; readonly record: SnapshotRecord } | { readonly ok: false; readonly code: "MEASURE_MISSING" | "MEASURE_OWNER" | "MEASURE_SCHEMA" | "MEASURE_UNAVAILABLE" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 구매자의 가장 최근 측정 스냅샷(id · schema). 없으면 null, 읽기 실패는 예외. */
export async function latestMeasureSnapshot(db: Db, userId: string): Promise<{ snapshotId: string; schema: number } | null> {
  const { data, error } = await db.from("mirror_snapshots").select("id,schema_version").eq("user_id", userId).order("created_at", { ascending: false }).limit(1);
  if (error) throw new Error("MEASURE_UNAVAILABLE");
  const row = Array.isArray(data) ? data[0] as { id?: unknown; schema_version?: unknown } | undefined : undefined;
  return row && typeof row.id === "string" ? { snapshotId: row.id, schema: Number(row.schema_version) } : null;
}

/** 주문에 박힌 스냅샷을 읽는다. 주인이 다르거나 유료가 읽지 못하는 schema면 실패(생성하지 않는다). */
export async function loadMeasureSnapshot(db: Db, a: { snapshotId: string; userId: string }): Promise<MeasureLoad> {
  if (!UUID.test(a.snapshotId)) return { ok: false, code: "MEASURE_MISSING" };
  type Row = { id?: unknown; user_id?: unknown; schema_version?: unknown; data?: unknown };
  const read = async (): Promise<Row | null | "error"> => {
    try { const { data, error } = await db.from("mirror_snapshots").select("id,user_id,schema_version,data").eq("id", a.snapshotId).maybeSingle(); return error ? "error" : data as Row | null; }
    catch { return "error"; }
  };
  const row = await read();
  if (row === "error") return { ok: false, code: "MEASURE_UNAVAILABLE" };
  if (!row) return { ok: false, code: "MEASURE_MISSING" };
  if (row.user_id !== a.userId) return { ok: false, code: "MEASURE_OWNER" };
  if (!row.data || typeof row.data !== "object" || Array.isArray(row.data) || (row.data as { schema?: unknown }).schema !== Number(row.schema_version)) return { ok: false, code: "MEASURE_SCHEMA" };
  const record: SnapshotRecord = { id: String(row.id), data: row.data as MeasureSnapshot };
  try { readSnapshot(record); } catch (e) { if (e instanceof SnapshotSchemaError || e instanceof TypeError) return { ok: false, code: "MEASURE_SCHEMA" }; throw e; }
  return { ok: true, record };
}
