import "server-only";
import { createSupabaseServerClient } from "../db/supabaseServer";
import { friendCurrent, HIDDEN_FACETS, isTestId, QUESTION_BY_ID } from "../../data/mirror/questions";
import { mergeDone, type Answer, type AttemptRow, type Closeness, type Level, type MeasureSnapshot } from "./measure";
import type { BoardSession, FriendRow } from "./friend";
import type { ReflectedFriend, Stage } from "./report";
import { GUEST_TTL_SECONDS, type GuestDraft, type MirrorProfile, type MirrorStore, type SaveProfileResult, type SelfState, type ShareCardRow, type StoredIssue } from "./api";
import { isShareTest, type PhotoCheck } from "./card";
import { createMirrorPhotos, type MirrorPhotos } from "./photos";
import type { ProfileDeps } from "../account/profile";

/**
 * 탈퇴 정리(REDESIGN-01 20.4): 공개 관문과 상관없이 늘 붙인다 — 관문을 닫은 뒤에 탈퇴해도 「남이 본 나」 데이터가 지워진다.
 * 저장소 설정(Supabase 주소 · 키)이 없으면 없음(로컬 검수 포트 · 시험). 두 번 다 실패하면(handleProfile) 운영 봇으로 알린다 — AI 상태 알림과 같은 길, user id만.
 * 공유 카드 사진(MAIN-06 [3]): 사진 파일({user id}/…)을 먼저 모두 지우고, 그다음 표(mirror_withdraw — 공유 카드 줄은 함께 지워진다). 사진을 못 지우면 실패로 본다(다시 시도 · 알림).
 */
export function mirrorWithdrawDep(store: Pick<MirrorStore, "withdraw"> | null = createMirrorStore(), alert: (text: string) => Promise<void> = opsBotAlert, photos: Pick<MirrorPhotos, "removeUser"> | null = createMirrorPhotos()): Pick<ProfileDeps, "mirrorWithdraw" | "mirrorWithdrawFailed"> {
  return store ? { mirrorWithdraw: async id => (!photos || await photos.removeUser(id)) && store.withdraw(id), mirrorWithdrawFailed: id => alert(mirrorWithdrawAlert(id)) } : {};
}
/** 운영 알림 한 줄(user id만 — 이름 · 아이디 · 연락처 없음). */
export const mirrorWithdrawAlert = (userId: string): string => `「남이 본 나」 탈퇴 정리 실패(2번) — user id ${userId}\n계정 탈퇴는 끝났습니다. 공유 카드 사진(저장소 mirror-share-photos의 ${userId}/ 폴더)을 지우고 mirror_withdraw를 다시 불러 주세요.`;
async function opsBotAlert(text: string): Promise<void> {
  const { createTelegram } = await import("../ops/notify/telegram");
  const tg = createTelegram();
  if (tg.configured("ops") && tg.ownerId) await tg.call("ops", "sendMessage", { chat_id: tg.ownerId, text, disable_web_page_preview: true });
}

/**
 * 정기 정리(REDESIGN-01 20.5): 이미 있는 운영 크론(/api/internal/ops-jobs, 5분)이 하루 한 번 — 한국 시간 04:00~04:04에 도는 한 번 — 부른다.
 * 폭주 제한 창(mirror_rate_hits)은 하루 지난 것, 기기 넘김 값(mirror_handoffs)은 기한(3분)이 지난 것. 요청 때 함께 지우는 것(mirror_rate_hit 2% · 넘김 발급/사용)은 그대로.
 * 로그인 전 답(mirror_guest_drafts, R9 24.3)은 마지막으로 답한 때부터 7일이 지난 것(답 행은 함께 지워진다). 읽을 때도 7일이 지난 것은 없는 것으로 본다(api.ts guestLive).
 */
export const MIRROR_CLEANUP_UTC_HOUR = 19;
export const mirrorCleanupDue = (now: Date): boolean => now.getUTCHours() === MIRROR_CLEANUP_UTC_HOUR && now.getUTCMinutes() < 5;
type CleanupDb = { from(table: string): { delete(o: { count: "exact" }): { lt(column: string, value: string): PromiseLike<{ error: unknown; count: number | null }> } } };
export async function mirrorCleanup(now = new Date(), db: CleanupDb | null = process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY ? createSupabaseServerClient() : null): Promise<{ rateHits: number; handoffs: number; guests: number } | null> {
  if (!db) return null;
  const [hits, handoffs, guests] = await Promise.all([
    db.from("mirror_rate_hits").delete({ count: "exact" }).lt("window_start", new Date(now.getTime() - 86_400_000).toISOString()),
    db.from("mirror_handoffs").delete({ count: "exact" }).lt("expires_at", now.toISOString()),
    db.from("mirror_guest_drafts").delete({ count: "exact" }).lt("updated_at", new Date(now.getTime() - GUEST_TTL_SECONDS * 1000).toISOString()),
  ]);
  return hits.error || handoffs.error || guests.error ? null : { rateHits: hits.count ?? 0, handoffs: handoffs.count ?? 0, guests: guests.count ?? 0 };
}

const SHARE_COLS = "test,line,mode,photo_path,crop_x,crop_y,crop_zoom,photo_check,reset_notice";
/** 사진 칸 비우기(표지로): 검사 규칙상 파일 · 검사 상태 · 맞춘 자리를 함께 비우고 고른 쪽은 표지. */
const NO_PHOTO = { mode: "cover", photo_path: null, photo_check: null, photo_at: null, crop_x: null, crop_y: null, crop_zoom: null } as const;
const missingTable = (e: { code?: string; message?: string }) => e.code === "42P01" || e.code === "PGRST205" || /does not exist|could not find the table/i.test(e.message ?? "");
function toShareRow(r: Record<string, unknown>): ShareCardRow {
  const crop = r.crop_x === null || r.crop_x === undefined ? null : { x: Number(r.crop_x), y: Number(r.crop_y), zoom: Number(r.crop_zoom) };
  return {
    test: Number(r.test) as ShareCardRow["test"], line: (r.line as string | null) ?? null, mode: r.mode === "photo" ? "photo" : "cover",
    photoPath: (r.photo_path as string | null) ?? null, crop, check: r.photo_check === "pass" || r.photo_check === "pending" ? r.photo_check as PhotoCheck : null, resetNotice: r.reset_notice === true,
  };
}
/** 「남이 본 나」 v2 저장소(service_role, 서버 전용). 표는 supabase/migrations/20261127120000_mirror_core.sql. */
export function createMirrorStore(): MirrorStore | null {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
  const db = createSupabaseServerClient();
  // share_test(MEASURE-01 6): 마지막으로 공유한 테스트 — 20261212120000 migration(배포 전 적용).
  const PROFILE_COLS = "display_name,handle,handle_changed_at,mbti,receiving,share_show_count,share_test,galaxy_seed,report_code,sky_seen_at,birth_date,birth_time,person_seed";
  const toProfile = (r: Record<string, unknown>): MirrorProfile => ({
    name: String(r.display_name), handle: String(r.handle), handleChangedAt: (r.handle_changed_at as string | null) ?? null,
    mbti: (r.mbti as MirrorProfile["mbti"]) ?? null, receiving: r.receiving !== false,
    shareShowCount: r.share_show_count === true, galaxySeed: Number(r.galaxy_seed), reportCode: String(r.report_code), skySeenAt: (r.sky_seen_at as string | null) ?? null,
    birthDate: (r.birth_date as string | null) ?? null, birthTime: r.birth_time ? String(r.birth_time).slice(0, 5) : null,
    personSeed: (r.person_seed as string | null) ?? null, shareTest: isTestId(r.share_test) ? r.share_test : null,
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
        db.from("mirror_self_answers").select("attempt_no,question_id,question_version,level,answered_at").eq("user_id", userId),
      ]);
      if (att.error || ans.error) throw new Error("MIRROR_SELF_READ");
      const rows = att.data ?? [];
      if (!rows.length) return { attempt: 0, mainCompletedAt: null, words: null, answers: [], everCompleted: false, done: null };
      const cur = rows[0], attempt = Number(cur.attempt_no);
      // ① ② ③: 시도마다 그 시도의 답만. ④(나만 아는 나): 시도와 상관없이 가장 최근 답. at = 답한 시각(가장 최근에 끝낸 테스트를 고르는 데만).
      const byAttempt = new Map<number, (Answer & { at: number })[]>(), hidden = new Map<string, Answer & { at: number; no: number }>();
      for (const r of ans.data ?? []) {
        const no = Number(r.attempt_no), a = { questionId: r.question_id, version: Number(r.question_version), level: Number(r.level) as Level, at: Date.parse(r.answered_at) || 0 };
        if (hiddenIds.has(r.question_id)) { const prev = hidden.get(r.question_id); if (!prev || prev.no < no) hidden.set(r.question_id, { ...a, no }); continue; }
        byAttempt.set(no, [...(byAttempt.get(no) ?? []), a]);
      }
      const hiddenList = [...hidden.values()].map(x => ({ questionId: x.questionId, version: x.version, level: x.level, at: x.at }));
      const strip = (list: readonly (Answer & { at?: number })[]): Answer[] => list.map(a => ({ questionId: a.questionId, version: a.version, level: a.level }));
      // 비교용 = 테스트마다 그 테스트를 끝낸(답 + 단어) 가장 최근 시도(다시 하기 중에도 일치율 · 기록은 이것으로, 감사 F2 — measure.ts mergeDone).
      const attempts: AttemptRow[] = rows.map(r => ({ attempt: Number(r.attempt_no), words: (r.words as number[] | null) ?? null, answers: byAttempt.get(Number(r.attempt_no)) ?? [] }));
      return {
        attempt, mainCompletedAt: (cur.main_completed_at as string | null) ?? null, words: (cur.words as number[] | null) ?? null,
        answers: strip([...(byAttempt.get(attempt) ?? []), ...hiddenList]), everCompleted: rows.some(r => !!r.main_completed_at),
        done: mergeDone(attempts, hiddenList),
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
    async touchDevice(deviceHash, userId) {
      await db.from("mirror_devices").upsert({ device_hash: deviceHash, user_id: userId, last_seen_at: new Date().toISOString() }, { onConflict: "device_hash,user_id" });
    },
    async contactName(userId) {
      const { data, error } = await db.from("account_contacts").select("full_name").eq("user_id", userId).maybeSingle();
      return error || !data?.full_name ? null : String(data.full_name);
    },
    async mintHandoff(tokenHash, deviceHash, ipKey, next, expiresAt) {
      await db.from("mirror_handoffs").delete().lt("expires_at", new Date().toISOString());
      const { error } = await db.from("mirror_handoffs").insert({ token_hash: tokenHash, device_hash: deviceHash, ip_key: ipKey, next_path: next, expires_at: expiresAt });
      return !error;
    },
    async redeemHandoff(tokenHash, nowIso) {
      // 한 번만: 행을 지우면서 읽는다(같은 토큰으로 두 번 오면 두 번째는 null). 지난 행은 그 자리에서 함께 지운다.
      await db.from("mirror_handoffs").delete().lt("expires_at", nowIso);
      const { data, error } = await db.from("mirror_handoffs").delete().eq("token_hash", tokenHash).gt("expires_at", nowIso).select("device_hash,ip_key,next_path");
      const row = !error && Array.isArray(data) ? data[0] : null;
      return row ? { deviceHash: String(row.device_hash), ipKey: (row.ip_key as string | null) ?? null, next: String(row.next_path) } : null;
    },
    async withdraw(userId) {
      const { data, error } = await db.rpc("mirror_withdraw", { p_user: userId });
      return !error && (data as { ok?: boolean } | null)?.ok === true;
    },

    async lastIssue(userId) {
      const { data, error } = await db.from("mirror_report_issues").select("issue_no,issued_at,stage,report").eq("owner_id", userId).order("issue_no", { ascending: false }).limit(1);
      if (error) throw new Error("MIRROR_ISSUES_READ");
      const r = data?.[0];
      return r ? { issueNo: Number(r.issue_no), issuedAt: String(r.issued_at), stage: r.stage as Stage, report: r.report as StoredIssue["report"] } : null;
    },
    async publishIssue(userId, issueNo, stage, report, snapshot: MeasureSnapshot) {
      // 스냅샷은 내부 기록과 같은 트랜잭션에서 만든다(번호 경쟁에서 진 요청은 스냅샷을 남기지 않는다).
      const { data, error } = await db.rpc("mirror_issue_report", { p_owner: userId, p_issue_no: issueNo, p_stage: stage, p_attempt: snapshot.attempt, p_schema: snapshot.schema, p_snapshot: snapshot, p_report: report });
      return !error && (data as { ok?: boolean } | null)?.ok === true;
    },
    async recordLink(userId, candidate) {
      // 주인마다 하나(user_id 기본 키): 이미 있으면 넣지 않고 있는 토큰을 읽는다 — 동시에 두 번 눌러도 링크는 하나(R8 23.1).
      const ins = await db.from("mirror_record_links").upsert({ user_id: userId, token: candidate }, { onConflict: "user_id", ignoreDuplicates: true });
      if (ins.error) return null;
      const { data, error } = await db.from("mirror_record_links").select("token").eq("user_id", userId).maybeSingle();
      return !error && data ? String(data.token) : null;
    },
    async ownerByRecordToken(token) {
      const { data, error } = await db.from("mirror_record_links").select("user_id").eq("token", token).maybeSingle();
      if (error) throw new Error("MIRROR_RECORD_LINK_READ");
      return data ? String(data.user_id) : null;
    },
    // ---------- 로그인 전 답(R9 24.3) ----------
    async guestDraft(deviceHash): Promise<GuestDraft | null> {
      const [d, a] = await Promise.all([
        db.from("mirror_guest_drafts").select("person_seed,galaxy_seed,main_completed_at,words,updated_at").eq("device_hash", deviceHash).maybeSingle(),
        db.from("mirror_guest_answers").select("question_id,question_version,level").eq("device_hash", deviceHash),
      ]);
      if (d.error || a.error) throw new Error("MIRROR_GUEST_READ");
      if (!d.data) return null;
      return {
        personSeed: String(d.data.person_seed), galaxySeed: Number(d.data.galaxy_seed), mainCompletedAt: (d.data.main_completed_at as string | null) ?? null,
        words: (d.data.words as number[] | null) ?? null, updatedAt: String(d.data.updated_at),
        answers: (a.data ?? []).map(r => ({ questionId: String(r.question_id), version: Number(r.question_version), level: Number(r.level) as Level })),
      };
    },
    async guestStart(deviceHash, personSeed, galaxySeed, staleBefore) {
      await db.from("mirror_guest_drafts").delete().eq("device_hash", deviceHash).lt("updated_at", staleBefore);
      const { error } = await db.from("mirror_guest_drafts").upsert({ device_hash: deviceHash, person_seed: personSeed, galaxy_seed: galaxySeed }, { onConflict: "device_hash", ignoreDuplicates: true });
      return !error;
    },
    async guestAnswer(deviceHash, questionId, version, level) {
      const at = new Date().toISOString();
      const { error } = await db.from("mirror_guest_answers").upsert({ device_hash: deviceHash, question_id: questionId, question_version: version, level, answered_at: at }, { onConflict: "device_hash,question_id" });
      if (error) return false;
      const t = await db.from("mirror_guest_drafts").update({ updated_at: at }).eq("device_hash", deviceHash);
      return !t.error;
    },
    async guestComplete(deviceHash) {
      const at = new Date().toISOString();
      const { error } = await db.from("mirror_guest_drafts").update({ main_completed_at: at, updated_at: at }).eq("device_hash", deviceHash).is("main_completed_at", null);
      return !error;
    },
    async guestWords(deviceHash, words) {
      const { error } = await db.from("mirror_guest_drafts").update({ words, updated_at: new Date().toISOString() }).eq("device_hash", deviceHash);
      return !error;
    },
    async guestMove(fromHash, toHash) {
      const { data, error } = await db.rpc("mirror_guest_move", { p_from: fromHash, p_to: toHash });
      return !error && data === true;
    },
    async guestClaim(userId, deviceHash, ttlSeconds) {
      const { data, error } = await db.rpc("mirror_guest_claim", { p_user: userId, p_device: deviceHash, p_ttl_seconds: ttlSeconds });
      const r = data as { ok?: boolean; claimed?: boolean; main?: boolean; words?: boolean; fresh?: boolean } | null;
      return error || r?.ok !== true ? null : { claimed: r.claimed === true, main: r.main === true, words: r.words === true, fresh: r.fresh === true };
    },
    async touchSkySeen(userId, at) {
      await db.from("mirror_profiles").update({ sky_seen_at: at }).eq("user_id", userId);
    },
    async setReceiving(userId, on) {
      const { error } = await db.from("mirror_profiles").update({ receiving: on }).eq("user_id", userId);
      return !error;
    },
    async saveShare(userId, showCount, test) {
      const { error } = await db.from("mirror_profiles").update({ share_show_count: showCount, ...(test ? { share_test: test } : null) }).eq("user_id", userId);
      return !error;
    },
    // ---------- 공유 카드(MAIN-06 — mirror_share_cards, 20261212140000) ----------
    async shareCards(userId) {
      const { data, error } = await db.from("mirror_share_cards").select(SHARE_COLS).eq("user_id", userId);
      // 표가 없는 DB(migration 전 — 로컬 · 시험 서버)는 저장값 없음(한 줄 · 사진 저장만 실패한다).
      if (error) { if (missingTable(error)) return []; throw new Error("MIRROR_SHARE_READ"); }
      return (data ?? []).flatMap(r => (isShareTest(Number(r.test)) ? [toShareRow(r)] : []));
    },
    async saveShareCard(userId, test, patch) {
      const row: Record<string, unknown> = { user_id: userId, test, updated_at: new Date().toISOString() };
      if (patch.line !== undefined) row.line = patch.line;
      if (patch.mode) row.mode = patch.mode;
      if (patch.crop) Object.assign(row, { crop_x: patch.crop.x, crop_y: patch.crop.y, crop_zoom: patch.crop.zoom });
      const { error } = await db.from("mirror_share_cards").upsert(row, { onConflict: "user_id,test" });
      return !error;
    },
    async setSharePhoto(userId, test, path, check) {
      const cur = await db.from("mirror_share_cards").select("photo_path").eq("user_id", userId).eq("test", test).maybeSingle();
      if (cur.error) return false;
      const now = new Date().toISOString();
      const { error } = await db.from("mirror_share_cards").upsert({ user_id: userId, test, mode: "photo", photo_path: path, crop_x: 0.5, crop_y: 0.5, crop_zoom: 1, photo_check: check, photo_at: now, updated_at: now }, { onConflict: "user_id,test" });
      return error ? false : (cur.data?.photo_path as string | null | undefined) ?? null;
    },
    async clearSharePhoto(userId, test) {
      const { error } = await db.from("mirror_share_cards").update({ ...NO_PHOTO, updated_at: new Date().toISOString() }).eq("user_id", userId).eq("test", test);
      return !error;
    },
    async setPhotoCheck(userId, test, path, check) {
      const { error } = await db.from("mirror_share_cards").update({ photo_check: check }).eq("user_id", userId).eq("test", test).eq("photo_path", path);
      return !error;
    },
    async resetSharePhotos(userId) {
      const { data, error } = await db.from("mirror_share_cards").update({ ...NO_PHOTO, reset_notice: true, updated_at: new Date().toISOString() }).eq("user_id", userId).not("photo_path", "is", null).select("test");
      return error ? null : (data ?? []).length;
    },
    async ackShareNotice(userId) {
      const { error } = await db.from("mirror_share_cards").update({ reset_notice: false }).eq("user_id", userId).eq("reset_notice", true);
      return !error || missingTable(error);
    },

    // ---------- 친구 흐름 ----------
    async ownerByHandle(handle) {
      const { data, error } = await db.from("mirror_profiles").select("user_id,display_name,handle,receiving,galaxy_seed,share_test").eq("handle", handle).maybeSingle();
      if (error) throw new Error("MIRROR_OWNER_READ");
      return data ? { userId: String(data.user_id), name: String(data.display_name), handle: String(data.handle), receiving: data.receiving !== false, galaxySeed: Number(data.galaxy_seed), shareTest: isTestId(data.share_test) ? data.share_test : null } : null;
    },
    async deviceOwnedBy(deviceHash, userId) {
      const { data } = await db.from("mirror_devices").select("user_id").eq("device_hash", deviceHash).eq("user_id", userId).maybeSingle();
      return !!data;
    },
    async friendSession(ownerId, deviceHash, linkedUserId): Promise<FriendRow | null> {
      // 이 브라우저(기기 해시)의 세션, 없으면 로그인한 친구의 다른 기기 세션(기기를 바꿔도 이어진다).
      const cols = "id,closeness,galaxy_seed,words,ended_at,round_ids,updated_at";
      let q = await db.from("mirror_friend_sessions").select(cols).eq("owner_id", ownerId).eq("device_hash", deviceHash).maybeSingle();
      if (!q.data && linkedUserId) q = await db.from("mirror_friend_sessions").select(cols).eq("owner_id", ownerId).eq("linked_user_id", linkedUserId).order("started_at", { ascending: false }).limit(1).maybeSingle();
      if (q.error) throw new Error("MIRROR_FRIEND_READ");
      if (!q.data) return null;
      const ans = await db.from("mirror_friend_answers").select("question_id,question_version,level,answered_at").eq("session_id", q.data.id).order("answered_at");
      if (ans.error) throw new Error("MIRROR_FRIEND_READ");
      return {
        id: String(q.data.id), closeness: Number(q.data.closeness) as Closeness, galaxySeed: Number(q.data.galaxy_seed), words: (q.data.words as number[] | null) ?? null, endedAt: (q.data.ended_at as string | null) ?? null,
        round: (q.data.round_ids as string[] | null) ?? null, roundAt: q.data.updated_at ? Date.parse(String(q.data.updated_at)) : null,
        answers: (ans.data ?? []).filter(a => friendCurrent(a.question_id, a.question_version))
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
    async setRound(sessionId, questionIds) {
      const { error } = await db.from("mirror_friend_sessions").update({ round_ids: questionIds, updated_at: new Date().toISOString() }).eq("id", sessionId);
      return !error;
    },
    async saveFriendRound(sessionId, answers) {
      // 끝낸 한 묶음을 한꺼번에(R4 답 3). 세션 updated_at은 끝내기(finishFriendSession)가 바꾼다.
      // 너무 빠른 묶음 무효(voided 칸)는 MEASURE-01에서 없앴다 — 칸과 옛 무효 행은 그대로 두고(board_v2가 계속 뺀다) 새 묶음은 쓰지 않는다.
      if (!answers.length) return true;
      const rows = answers.map(a => ({ session_id: sessionId, question_id: a.questionId, question_version: a.version, level: a.level, answered_at: new Date(a.at).toISOString() }));
      const { error } = await db.from("mirror_friend_answers").upsert(rows, { onConflict: "session_id,question_id" });
      return !error;
    },
    async finishFriendSession(sessionId, words, rounds) {
      const now = new Date().toISOString();
      const { error } = await db.from("mirror_friend_sessions").update({ ...(words ? { words } : null), rounds: Math.min(5, rounds), ended_at: now, updated_at: now }).eq("id", sessionId);
      return !error;
    },
    async resetFriendSession(sessionId, closeness) {
      // 무효 표시(mirror_session_voids)는 지우지 않는다(감사 B2).
      const del = await db.from("mirror_friend_answers").delete().eq("session_id", sessionId);
      if (del.error) return false;
      const { error } = await db.from("mirror_friend_sessions").update({ closeness, words: null, rounds: 0, ended_at: null, round_ids: null, updated_at: new Date().toISOString() }).eq("id", sessionId);
      return !error;
    },
    async board(ownerId): Promise<BoardSession[]> {
      // 옛 무효 묶음(MAIN-03 9 — MEASURE-01에서 새로 만들지 않음)의 답은 v2가 뺀다(20261211120000).
      // v2가 없는 DB(그 migration 전)는 옛 함수를 17개 창 없이(p_fast_ms 0) — 그때는 무효 묶음 저장이 실패하므로 뺄 답도 없다.
      let res = await db.rpc("mirror_owner_board_v2", { p_owner: ownerId });
      if (res.error && (res.error.code === "PGRST202" || /could not find the function|does not exist/i.test(res.error.message ?? ""))) res = await db.rpc("mirror_owner_board", { p_owner: ownerId, p_fast_ms: 0 });
      const { data, error } = res;
      if (error || !Array.isArray(data)) throw new Error("MIRROR_BOARD_READ");
      type Raw = { id: string; closeness: Closeness; galaxySeed: number; rounds: number | null; words: number[] | null; endedAt: string | null; ownerDevice: boolean; void: boolean; answers: [string, number, number | null][] };
      return (data as Raw[]).filter(s => !s.void).map(s => ({
        id: s.id, closeness: s.closeness, ownerDevice: s.ownerDevice === true, galaxySeed: Number(s.galaxySeed), words: s.words ?? null, endedAt: s.endedAt ?? null, asked: s.answers.length, rounds: Number(s.rounds ?? 0),
        answers: s.answers.filter(([id, v]) => friendCurrent(id, v)).map(([questionId, version, level]) => ({ questionId, version, level: level as Level | null })),
      }));
    },
    async ownerSelf(ownerId) {
      const self = await this.selfState(ownerId);
      return new Map((self.done?.answers ?? []).map(a => [a.questionId, a]));
    },
    async ownerReflection(ownerId) {
      // 친구 화면 하늘(19.6): 마지막 결과지의 반영본(읽기만 — 새 기록은 주인 화면이 만든다).
      const last = await this.lastIssue(ownerId), r = last?.report as { reflection?: { friends?: ReflectedFriend[] } } | undefined;
      return Array.isArray(r?.reflection?.friends) ? r.reflection.friends : null;
    },
    async rateHit(key, windowSeconds) {
      // 저장소 오류면 제한을 넘은 것으로 본다(감사 R5 — 오류 때 제한이 풀리지 않게).
      const { data, error } = await db.rpc("mirror_rate_hit", { p_key: key, p_window_seconds: windowSeconds });
      return error || typeof data !== "number" ? Number.MAX_SAFE_INTEGER : data;
    },
  };
}
