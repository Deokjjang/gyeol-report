import "server-only";
import { createSupabaseServerClient } from "../db/supabaseServer";
import { HIDDEN_FACETS, QUESTION_BY_ID } from "../../data/mirror/questions";
import type { Answer, Closeness, Level, MeasureSnapshot } from "./measure";
import type { BoardSession, FriendRow } from "./friend";
import type { Report, Stage } from "./report";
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

    async issues(userId) {
      const { data, error } = await db.from("mirror_report_issues").select("issue_no,issued_at,stage,report").eq("owner_id", userId).order("issue_no");
      if (error) throw new Error("MIRROR_ISSUES_READ");
      return (data ?? []).map(r => ({ issueNo: Number(r.issue_no), issuedAt: String(r.issued_at), stage: r.stage as Stage, report: r.report as Report }));
    },
    async publishIssue(userId, issueNo, snapshotId, stage, report) {
      const { data, error } = await db.rpc("mirror_issue_report", { p_owner: userId, p_issue_no: issueNo, p_snapshot: snapshotId, p_stage: stage, p_report: report });
      return !error && (data as { ok?: boolean } | null)?.ok === true;
    },
    async touchSkySeen(userId, at) {
      await db.from("mirror_profiles").update({ sky_seen_at: at }).eq("user_id", userId);
    },

    // ---------- 친구 흐름 ----------
    async ownerByHandle(handle) {
      const { data, error } = await db.from("mirror_profiles").select("user_id,display_name,handle,receiving,galaxy_seed").eq("handle", handle).maybeSingle();
      if (error) throw new Error("MIRROR_OWNER_READ");
      return data ? { userId: String(data.user_id), name: String(data.display_name), handle: String(data.handle), receiving: data.receiving !== false, galaxySeed: Number(data.galaxy_seed) } : null;
    },
    async deviceOwnedBy(deviceHash, userId) {
      const { data } = await db.from("mirror_devices").select("user_id").eq("device_hash", deviceHash).eq("user_id", userId).maybeSingle();
      return !!data;
    },
    async friendSession(ownerId, deviceHash, linkedUserId): Promise<FriendRow | null> {
      // 이 브라우저(기기 해시)의 세션, 없으면 로그인한 친구의 다른 기기 세션(기기를 바꿔도 이어진다).
      let q = await db.from("mirror_friend_sessions").select("id,closeness,galaxy_seed,words,ended_at").eq("owner_id", ownerId).eq("device_hash", deviceHash).maybeSingle();
      if (!q.data && linkedUserId) q = await db.from("mirror_friend_sessions").select("id,closeness,galaxy_seed,words,ended_at").eq("owner_id", ownerId).eq("linked_user_id", linkedUserId).order("started_at", { ascending: false }).limit(1).maybeSingle();
      if (q.error) throw new Error("MIRROR_FRIEND_READ");
      if (!q.data) return null;
      const ans = await db.from("mirror_friend_answers").select("question_id,question_version,level,answered_at").eq("session_id", q.data.id).order("answered_at");
      if (ans.error) throw new Error("MIRROR_FRIEND_READ");
      return {
        id: String(q.data.id), closeness: Number(q.data.closeness) as Closeness, galaxySeed: Number(q.data.galaxy_seed), words: (q.data.words as number[] | null) ?? null, endedAt: (q.data.ended_at as string | null) ?? null,
        answers: (ans.data ?? []).filter(a => QUESTION_BY_ID.get(a.question_id)?.version === a.question_version)
          .map(a => ({ questionId: a.question_id, version: Number(a.question_version), level: a.level === null ? null : Number(a.level) as Level, at: Date.parse(a.answered_at) })),
      };
    },
    async createFriendSession(ownerId, closeness, deviceHash, linkedUserId, galaxySeed) {
      const { data, error } = await db.from("mirror_friend_sessions").insert({ owner_id: ownerId, closeness, device_hash: deviceHash, linked_user_id: linkedUserId, galaxy_seed: galaxySeed }).select("id").single();
      if (!error && data) return String(data.id);
      // 같은 브라우저가 동시에 두 번 시작하면 하나만 남는다(owner_id, device_hash 유일).
      const again = await db.from("mirror_friend_sessions").select("id").eq("owner_id", ownerId).eq("device_hash", deviceHash).maybeSingle();
      return again.data ? String(again.data.id) : null;
    },
    async saveFriendAnswer(sessionId, questionId, version, level) {
      const now = new Date().toISOString();
      const { error } = await db.from("mirror_friend_answers").upsert({ session_id: sessionId, question_id: questionId, question_version: version, level, answered_at: now }, { onConflict: "session_id,question_id" });
      if (!error) await db.from("mirror_friend_sessions").update({ updated_at: now }).eq("id", sessionId);
      return !error;
    },
    async finishFriendSession(sessionId, words, rounds) {
      const now = new Date().toISOString();
      const { error } = await db.from("mirror_friend_sessions").update({ words, rounds: Math.min(5, rounds), ended_at: now, updated_at: now }).eq("id", sessionId);
      return !error;
    },
    async resetFriendSession(sessionId, closeness) {
      const del = await db.from("mirror_friend_answers").delete().eq("session_id", sessionId);
      if (del.error) return false;
      await db.from("mirror_session_voids").delete().eq("session_id", sessionId);
      const { error } = await db.from("mirror_friend_sessions").update({ closeness, words: null, rounds: 0, ended_at: null, updated_at: new Date().toISOString() }).eq("id", sessionId);
      return !error;
    },
    async voidSession(sessionId) {
      await db.from("mirror_session_voids").upsert({ session_id: sessionId, reason: "too_fast" }, { onConflict: "session_id" });
    },
    async board(ownerId): Promise<BoardSession[]> {
      const { data, error } = await db.rpc("mirror_owner_board", { p_owner: ownerId });
      if (error || !Array.isArray(data)) throw new Error("MIRROR_BOARD_READ");
      type Raw = { id: string; closeness: Closeness; galaxySeed: number; words: number[] | null; endedAt: string | null; ownerDevice: boolean; void: boolean; answers: [string, number, number | null][] };
      return (data as Raw[]).filter(s => !s.void).map(s => ({
        id: s.id, closeness: s.closeness, ownerDevice: s.ownerDevice === true, galaxySeed: Number(s.galaxySeed), words: s.words ?? null, endedAt: s.endedAt ?? null, asked: s.answers.length,
        answers: s.answers.filter(([id, v]) => QUESTION_BY_ID.get(id)?.version === v).map(([questionId, version, level]) => ({ questionId, version, level: level as Level | null })),
      }));
    },
    async ownerSelf(ownerId) {
      const self = await this.selfState(ownerId);
      return new Map(self.answers.map(a => [a.questionId, a]));
    },
    async rateHit(key, windowSeconds) {
      const { data, error } = await db.rpc("mirror_rate_hit", { p_key: key, p_window_seconds: windowSeconds });
      return error || typeof data !== "number" ? 0 : data;
    },
  };
}
