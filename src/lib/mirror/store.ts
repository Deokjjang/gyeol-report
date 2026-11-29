import "server-only";
import { createSupabaseServerClient } from "../db/supabaseServer";
import { HIDDEN_FACETS, QUESTION_BY_ID } from "../../data/mirror/questions";
import type { Answer, Level, MeasureSnapshot } from "./measure";
import type { MirrorProfile, MirrorStore, SaveProfileResult, SelfState } from "./api";

/** 「남이 본 나」 v2 저장소(service_role, 서버 전용). 표는 supabase/migrations/20261127120000_mirror_core.sql. */
export function createMirrorStore(): MirrorStore | null {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
  const db = createSupabaseServerClient();
  const PROFILE_COLS = "display_name,handle,handle_changed_at,mbti,receiving,share_line,share_show_count,galaxy_seed,report_code,sky_seen_at,birth_date,birth_time";
  const toProfile = (r: Record<string, unknown>): MirrorProfile => ({
    name: String(r.display_name), handle: String(r.handle), handleChangedAt: (r.handle_changed_at as string | null) ?? null,
    mbti: (r.mbti as MirrorProfile["mbti"]) ?? null, receiving: r.receiving !== false, shareLine: (r.share_line as string | null) ?? null,
    shareShowCount: r.share_show_count === true, galaxySeed: Number(r.galaxy_seed), reportCode: String(r.report_code), skySeenAt: (r.sky_seen_at as string | null) ?? null,
    birthDate: (r.birth_date as string | null) ?? null, birthTime: r.birth_time ? String(r.birth_time).slice(0, 5) : null,
  });
  const hiddenIds = new Set([...QUESTION_BY_ID.values()].filter(q => HIDDEN_FACETS.includes(q.facet)).map(q => q.id));
  return {
    async profile(userId) {
      const { data, error } = await db.from("mirror_profiles").select(PROFILE_COLS).eq("user_id", userId).maybeSingle();
      if (error) throw new Error("MIRROR_PROFILE_READ");
      return data ? toProfile(data) : null;
    },
    async resolveHandle(handle) {
      const cur = await db.from("mirror_profiles").select("user_id").eq("handle", handle).maybeSingle();
      if (cur.error) throw new Error("MIRROR_HANDLE_READ");
      if (cur.data) return { status: "current", userId: String(cur.data.user_id) };
      const old = await db.from("mirror_handle_history").select("user_id").eq("handle", handle).maybeSingle();
      if (old.error) throw new Error("MIRROR_HANDLE_READ");
      if (!old.data) return null;
      const now = await db.from("mirror_profiles").select("handle").eq("user_id", old.data.user_id).maybeSingle();
      return now.data ? { status: "moved", handle: String(now.data.handle) } : null;
    },
    async handleTaken(handle, userId) {
      const [p, h, r] = await Promise.all([
        db.from("mirror_profiles").select("user_id").eq("handle", handle).maybeSingle(),
        db.from("mirror_handle_history").select("user_id").eq("handle", handle).maybeSingle(),
        db.from("mirror_retired_handles").select("handle").eq("handle", handle).maybeSingle(),
      ]);
      if (p.error || h.error || r.error) throw new Error("MIRROR_HANDLE_READ");
      return !!r.data || [p.data, h.data].some(x => x && x.user_id !== userId);
    },
    async saveProfile(userId, input): Promise<SaveProfileResult> {
      const { data, error } = await db.rpc("mirror_save_profile", { p_user: userId, p_name: input.name, p_handle: input.handle, p_mbti: input.mbti, p_age14: input.age14 });
      if (error || !data || typeof data !== "object") return { ok: false, code: "STORAGE_UNAVAILABLE" };
      return data as SaveProfileResult;
    },
    async selfState(userId): Promise<SelfState> {
      const [att, ans] = await Promise.all([
        db.from("mirror_attempts").select("attempt_no,main_completed_at,words").eq("user_id", userId).order("attempt_no", { ascending: false }),
        db.from("mirror_self_answers").select("attempt_no,question_id,question_version,level").eq("user_id", userId),
      ]);
      if (att.error || ans.error) throw new Error("MIRROR_SELF_READ");
      const rows = att.data ?? [];
      if (!rows.length) return { attempt: 0, mainCompletedAt: null, words: null, answers: [], everCompleted: false };
      const cur = rows[0], attempt = Number(cur.attempt_no);
      // 본 측정 85: 지금 시도의 답만. 나만 아는 15: 시도와 상관없이 가장 최근 답.
      const answers = new Map<string, Answer & { at: number }>();
      for (const r of ans.data ?? []) {
        const no = Number(r.attempt_no), hidden = hiddenIds.has(r.question_id);
        if (!hidden && no !== attempt) continue;
        const prev = answers.get(r.question_id);
        if (prev && prev.at >= no) continue;
        answers.set(r.question_id, { questionId: r.question_id, version: Number(r.question_version), level: Number(r.level) as Level, at: no });
      }
      return {
        attempt, mainCompletedAt: (cur.main_completed_at as string | null) ?? null, words: (cur.words as number[] | null) ?? null,
        answers: [...answers.values()].map(a => ({ questionId: a.questionId, version: a.version, level: a.level })), everCompleted: rows.some(r => !!r.main_completed_at),
      };
    },
    async saveSelfAnswer(userId, attemptNo, questionId, version, level) {
      const { error } = await db.from("mirror_self_answers").upsert({ user_id: userId, attempt_no: attemptNo, question_id: questionId, question_version: version, level, answered_at: new Date().toISOString() }, { onConflict: "user_id,attempt_no,question_id" });
      return !error;
    },
    async completeMain(userId, attemptNo) {
      const { error } = await db.from("mirror_attempts").update({ main_completed_at: new Date().toISOString() }).eq("user_id", userId).eq("attempt_no", attemptNo).is("main_completed_at", null);
      return !error;
    },
    async saveWords(userId, attemptNo, words) {
      const { error } = await db.from("mirror_attempts").update({ words }).eq("user_id", userId).eq("attempt_no", attemptNo);
      return !error;
    },
    async newAttempt(userId) {
      const { data, error } = await db.rpc("mirror_new_attempt", { p_user: userId });
      return error || typeof data !== "number" ? null : data;
    },
    async saveSnapshot(userId, snapshot: MeasureSnapshot) {
      const { data, error } = await db.from("mirror_snapshots").insert({ user_id: userId, attempt_no: snapshot.attempt, schema_version: snapshot.schema, data: snapshot }).select("id").single();
      return error || !data ? null : String(data.id);
    },
    async touchDevice(deviceHash, userId) {
      await db.from("mirror_devices").upsert({ device_hash: deviceHash, user_id: userId, last_seen_at: new Date().toISOString() }, { onConflict: "device_hash,user_id" });
    },
    async contactName(userId) {
      const { data, error } = await db.from("account_contacts").select("full_name").eq("user_id", userId).maybeSingle();
      return error || !data?.full_name ? null : String(data.full_name);
    },
    async mintHandoff(tokenHash, deviceToken, next, expiresAt) {
      await db.from("mirror_handoffs").delete().lt("expires_at", new Date().toISOString());
      const { error } = await db.from("mirror_handoffs").insert({ token_hash: tokenHash, device_token: deviceToken, next_path: next, expires_at: expiresAt });
      return !error;
    },
    async redeemHandoff(tokenHash, nowIso) {
      // 한 번만: 아직 안 쓴 · 안 지난 행만 used_at을 채우며 기기 토큰을 지운다(같은 토큰으로 두 번 오면 두 번째는 null).
      const { data: row, error } = await db.from("mirror_handoffs").select("device_token,next_path").eq("token_hash", tokenHash).is("used_at", null).gt("expires_at", nowIso).maybeSingle();
      if (error || !row) return null;
      const { data: claimed } = await db.from("mirror_handoffs").update({ used_at: nowIso, device_token: null }).eq("token_hash", tokenHash).is("used_at", null).select("token_hash");
      return claimed?.length ? { deviceToken: row.device_token ?? null, next: row.next_path } : null;
    },
    async withdraw(userId) {
      const { data, error } = await db.rpc("mirror_withdraw", { p_user: userId });
      return !error && (data as { ok?: boolean } | null)?.ok === true;
    },
  };
}
