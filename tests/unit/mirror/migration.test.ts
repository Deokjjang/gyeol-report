// 「남이 본 나」 v2 migration(실제 SQL, PGlite): 권한 · 아이디 규칙 · 시도 이력 · 친구 세션 · 개수 · 호 · 탈퇴(외부 호출 0).
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { NextRequest } from "next/server";
import { handleProfile } from "../../../src/lib/account/profile";
import type { AccountPort } from "../../../src/lib/account/handler";
import { ACCOUNT_POLICY_VERSIONS } from "../../../src/lib/account/policy";
import { mirrorRoutesEnabled } from "../../../src/lib/mirror/gate";
import { mirrorCleanup, mirrorCleanupDue, mirrorWithdrawAlert, mirrorWithdrawDep } from "../../../src/lib/mirror/store";

const MIGRATION = "supabase/migrations/20261127120000_mirror_core.sql";
/** 기록 링크(R8 23.1): mirror_core 뒤에 적용하는 새 파일(mirror_core는 바꾸지 않는다). */
const RECORD_LINKS = "supabase/migrations/20261208120000_mirror_record_links.sql";
/** 로그인 전 답(R9 24.3): 기록 링크 뒤에 적용하는 새 파일. */
const GUEST_DRAFTS = "supabase/migrations/20261208140000_mirror_guest_drafts.sql";
/** 묶음 무효(MAIN-03 9) · 테스트 넷(MEASURE-01): 아래 「테스트 넷 저장 칸」 묶음이 따로 만든 DB에만 적용한다(위 DB는 그대로). */
const ROUND_VOIDS = "supabase/migrations/20261211120000_mirror_round_voids.sql";
const MEASURE01 = "supabase/migrations/20261212120000_mirror_measure01.sql";
/** 공유 카드 · 사진(MAIN-06): 테스트 넷 뒤. 저장소(storage) 표는 Supabase가 만드는 것이라 시험 DB에는 같은 이름의 빈 꼴을 먼저 둔다. */
const SHARE_CARDS = "supabase/migrations/20261212140000_mirror_share_cards.sql";
const G1 = "00000000-0000-4000-8000-000000000011", G2 = "00000000-0000-4000-8000-000000000012", G3 = "00000000-0000-4000-8000-000000000013", G4 = "00000000-0000-4000-8000-000000000014";
const A = "00000000-0000-4000-8000-00000000000a", B = "00000000-0000-4000-8000-00000000000b", C = "00000000-0000-4000-8000-00000000000c";
const dev = (c: string) => c.repeat(64);
let db: PGlite;
const one = async <T = unknown>(sql: string, args: unknown[] = []) => (await db.query<{ r: T }>(sql, args)).rows[0].r;
const save = (user: string, name: string, handle: string, mbti: string | null = null, age14 = true) =>
  one<Record<string, unknown>>("select public.mirror_save_profile($1,$2,$3,$4,$5) r", [user, name, handle, mbti, age14]);
const asOwner = async (fn: () => Promise<void>) => { await db.exec("reset role;"); try { await fn(); } finally { await db.exec("set role service_role;"); } };
const session = async (owner: string, closeness: number, device: string, linked: string | null = null) =>
  one<string>("insert into public.mirror_friend_sessions(owner_id,closeness,device_hash,galaxy_seed,linked_user_id) values ($1,$2,$3,7,$4) returning id r", [owner, closeness, dev(device), linked]);

beforeAll(async () => {
  db = new PGlite();
  await db.exec("create role anon; create role authenticated; create role service_role; alter role service_role bypassrls; create schema auth; create table auth.users(id uuid primary key); grant usage on schema public, auth to anon, authenticated, service_role;");
  await db.exec(`insert into auth.users values ('${A}'), ('${B}'), ('${C}'), ('${G1}'), ('${G2}'), ('${G3}'), ('${G4}');`);
  await db.exec(readFileSync(MIGRATION, "utf8"));
  await db.exec(readFileSync(RECORD_LINKS, "utf8"));
  await db.exec(readFileSync(GUEST_DRAFTS, "utf8"));
  await db.exec("set role service_role;");
});

describe("mirror v2 migration", () => {
  it("13개 테이블 + 기록 링크(R8 23.1) + 로그인 전 답 2개(R9 24.3) 모두 RLS, 이야기 · 공개 피드 없음, 브라우저 역할은 읽지도 함수를 부르지도 못한다", async () => {
    await db.exec("reset role;");
    const rls = (await db.query<{ tablename: string; rowsecurity: boolean }>("select tablename, rowsecurity from pg_tables where tablename like 'mirror_%' order by 1")).rows;
    expect(rls.map(r => r.tablename)).toEqual([
      "mirror_attempts", "mirror_devices", "mirror_friend_answers", "mirror_friend_sessions", "mirror_guest_answers", "mirror_guest_drafts", "mirror_handle_history", "mirror_handoffs", "mirror_profiles",
      "mirror_rate_hits", "mirror_record_links", "mirror_report_issues", "mirror_retired_handles", "mirror_self_answers", "mirror_session_voids", "mirror_snapshots",
    ]);
    expect(rls.every(r => r.rowsecurity)).toBe(true);
    for (const role of ["anon", "authenticated"]) {
      await db.exec(`set role ${role};`);
      await expect(db.query("select * from public.mirror_profiles")).rejects.toThrow(/permission denied/);
      await expect(db.query("select token from public.mirror_record_links")).rejects.toThrow(/permission denied/);
      await expect(db.query("select public.mirror_owner_board($1,8000)", [A])).rejects.toThrow(/permission denied/);
      await expect(db.query("select public.mirror_withdraw($1)", [A])).rejects.toThrow(/permission denied/);
      await expect(db.query("select device_hash from public.mirror_guest_drafts")).rejects.toThrow(/permission denied/);
      await expect(db.query("select level from public.mirror_guest_answers")).rejects.toThrow(/permission denied/);
      await expect(db.query("select public.mirror_guest_move($1,$2)", [dev("1"), dev("2")])).rejects.toThrow(/permission denied/);
      await expect(db.query("select public.mirror_guest_claim($1,$2,604800)", [A, dev("1")])).rejects.toThrow(/permission denied/);
      await db.exec("reset role;");
    }
    await db.exec("set role service_role;");
  });

  it("프로필: 만 14세 필수 · 아이디 소문자 · 중복 금지 · MBTI 형식 · 시도 1번 · 은하 시드 · 출생 칸은 비어 있음", async () => {
    expect(await save(A, "민지", "minji.k", null, false)).toEqual({ ok: false, code: "AGE_REQUIRED" });
    expect(await save(A, "민지", "Minji.K", "INFP")).toEqual({ ok: true });
    const p = (await db.query<Record<string, unknown>>("select handle, mbti, receiving, share_show_count, galaxy_seed, report_code, birth_date, gender from public.mirror_profiles where user_id=$1", [A])).rows[0];
    expect(p).toMatchObject({ handle: "minji.k", mbti: "INFP", receiving: true, share_show_count: false, birth_date: null, gender: null });
    expect(Number(p.galaxy_seed)).toBeGreaterThanOrEqual(0);
    expect(p.report_code).toMatch(/^[2-9A-HJ-NP-Z]{5}$/);
    expect((await db.query("select attempt_no from public.mirror_attempts where user_id=$1", [A])).rows).toEqual([{ attempt_no: 1 }]);
    expect(await save(B, "서연", "MINJI.K")).toEqual({ ok: false, code: "HANDLE_TAKEN" });
    expect(await save(B, "서연", "bad handle!")).toEqual({ ok: false, code: "INPUT_INVALID" });
    expect(await save(B, "서연", "seoyeon", "XXXX")).toEqual({ ok: false, code: "INPUT_INVALID" });
    expect(await save(B, "서", "seoyeon")).toEqual({ ok: false, code: "INPUT_INVALID" });
    expect(await save(B, "서연", "seoyeon")).toEqual({ ok: true });
  });

  it("아이디 변경: 30일에 한 번 · 예전 아이디는 남이 못 쓴다 · MBTI만 바꾸는 건 자유", async () => {
    expect(await save(A, "민지", "minji.new", "INFP")).toEqual({ ok: true });
    expect(await save(B, "서연", "minji.k")).toMatchObject({ ok: false, code: "HANDLE_TAKEN" });
    expect(await save(A, "민지", "minji.k")).toMatchObject({ ok: false, code: "HANDLE_COOLDOWN" });
    expect(await save(A, "민지", "minji.new", "ENFP")).toEqual({ ok: true });
    await asOwner(async () => { await db.query("update public.mirror_profiles set handle_changed_at = now() - interval '31 days' where user_id=$1", [A]); });
    expect(await save(A, "민지", "minji.k", "ENFP")).toEqual({ ok: true });
  });

  it("내 답 이력: 시도 × 문항, 레벨 0~3, 다시 하기는 새 시도(빈 시도는 재사용)", async () => {
    await db.query("insert into public.mirror_self_answers(user_id,attempt_no,question_id,question_version,level) values ($1,1,'soc-1',1,3),($1,1,'sense-5',1,0)", [A]);
    await expect(db.query("insert into public.mirror_self_answers(user_id,attempt_no,question_id,question_version,level) values ($1,1,'soc-2',1,4)", [A])).rejects.toThrow(/check/);
    await expect(db.query("insert into public.mirror_self_answers(user_id,attempt_no,question_id,question_version,level) values ($1,2,'soc-2',1,1)", [A])).rejects.toThrow(/foreign key/);
    expect(await one("select public.mirror_new_attempt($1) r", [A])).toBe(2);
    expect(await one("select public.mirror_new_attempt($1) r", [A])).toBe(2);
    await db.query("insert into public.mirror_self_answers(user_id,attempt_no,question_id,question_version,level) values ($1,2,'soc-1',1,0)", [A]);
    expect(await one("select public.mirror_new_attempt($1) r", [A])).toBe(3);
    expect((await db.query("select attempt_no, level from public.mirror_self_answers where user_id=$1 and question_id='soc-1' order by 1", [A])).rows).toEqual([{ attempt_no: 1, level: 3 }, { attempt_no: 2, level: 0 }]);
    await expect(db.query("update public.mirror_attempts set words='{1,2}' where user_id=$1 and attempt_no=1", [A])).rejects.toThrow(/check/);
    await db.query("update public.mirror_attempts set words='{1,2,39}' where user_id=$1 and attempt_no=1", [A]);
  });

  it("친구 세션 · 답: 잘 모르겠어요(null) · 주인 기기 · 무효 세션 · 한 브라우저 한 세션, 개수에서 빠진다", async () => {
    const s1 = await session(A, 2, "1"), s2 = await session(A, 3, "2"), s3 = await session(A, 1, "3", A), s4 = await session(A, 2, "4");
    await expect(session(A, 2, "1")).rejects.toThrow(/duplicate key/);
    await db.query("insert into public.mirror_friend_answers(session_id,question_id,question_version,level) values ($1,'soc-1',1,3),($1,'lead-1',1,null),($2,'soc-1',1,1),($3,'soc-1',1,0),($4,'soc-1',1,2)", [s1, s2, s3, s4]);
    await expect(db.query("insert into public.mirror_friend_answers(session_id,question_id,question_version,level) values ($1,'soc-1',1,1)", [s1])).rejects.toThrow(/duplicate key/);
    await db.query("insert into public.mirror_devices(device_hash,user_id) values ($1,$2)", [dev("2"), A]);
    await db.query("insert into public.mirror_session_voids(session_id,reason) values ($1,'too_fast')", [s4]);
    // 끝내기를 안 불러도: 실제 답 17개가 8초 안에 몰린 세션은 집계에서 무효(감사 B2). 잘 모르겠어요는 세지 않는다.
    const fast = await session(A, 2, "5"), skips = await session(A, 2, "6");
    const ids = ["soc", "lead", "emp", "trust", "plan", "drive", "imag", "inq", "emo", "worry", "check", "dist", "mood", "cope", "tease", "selfdp", "adapt"].map(f => `${f}-2`);
    for (const [i, q] of ids.entries()) {
      await db.query("insert into public.mirror_friend_answers(session_id,question_id,question_version,level,answered_at) values ($1,$2,1,3, now() + $3 * interval '100 milliseconds')", [fast, q, i]);
      await db.query("insert into public.mirror_friend_answers(session_id,question_id,question_version,level,answered_at) values ($1,$2,1,null, now() + $3 * interval '100 milliseconds')", [skips, q, i]);
    }
    const board = await one<Array<{ id: string; ownerDevice: boolean; void: boolean; answers: unknown[] }>>("select public.mirror_owner_board($1,8000) r", [A]);
    expect(board).toHaveLength(6);
    expect(board.map(s => [s.id, s.ownerDevice, s.void, s.answers.length])).toEqual(expect.arrayContaining([[s1, false, false, 2], [s2, true, false, 1], [s3, true, false, 1], [s4, false, true, 1], [fast, false, true, 17], [skips, false, false, 17]]));
    expect(board.find(s => s.id === s1)!.answers).toEqual(expect.arrayContaining([["soc-1", 1, 3], ["lead-1", 1, null]]));
    expect((await one<Array<{ void: boolean }>>("select public.mirror_owner_board($1,1000) r", [A])).filter(s => s.void)).toHaveLength(1); // 창을 1초로 줄이면 1.6초에 걸친 세션은 무효가 아니다(창은 서버 상수를 받는다)
    // 서버가 낸 한 번(최대 17문항)을 세션에 남긴다.
    await db.query("update public.mirror_friend_sessions set round_ids=$2 where id=$1", [s1, ids]);
    await expect(db.query("update public.mirror_friend_sessions set round_ids=$2 where id=$1", [s1, [...ids, "soc-3"]])).rejects.toThrow(/check/);
  });

  it("스냅샷 · 호: 번호는 차례로, 스냅샷은 호와 한 트랜잭션(번호 경쟁에서 지면 스냅샷도 안 남는다, 감사 F4)", async () => {
    const issue = (no: number) => one<Record<string, unknown>>("select public.mirror_issue_report($1,$2,'solo',1,2::smallint,'{\"schema\":2}','{}') r", [A, no]);
    const snaps = () => one<number>("select count(*)::int r from public.mirror_snapshots where user_id=$1", [A]);
    expect(await issue(2)).toEqual({ ok: false, code: "CONFLICT" });
    expect(await snaps()).toBe(0);
    const first = await issue(1);
    expect(first).toMatchObject({ ok: true, issueNo: 1 });
    expect(await one("select snapshot_id::text r from public.mirror_report_issues where owner_id=$1 and issue_no=1", [A])).toBe(first.snapshotId);
    expect(await issue(1)).toEqual({ ok: false, code: "CONFLICT" });
    expect(await issue(2)).toMatchObject({ ok: true, issueNo: 2 });
    expect(await snaps()).toBe(2);
    expect(await one("select schema_version r from public.mirror_snapshots where id=$1", [first.snapshotId])).toBe(2);
  });

  it("넘김 토큰: 해시 · 발급한 기기 해시 · IP 열쇠만(기기 쿠키 원문 칸 없음, 감사 R4)", async () => {
    const cols = (await db.query<{ column_name: string }>("select column_name from information_schema.columns where table_name='mirror_handoffs' order by ordinal_position")).rows.map(r => r.column_name);
    expect(cols).toEqual(["token_hash", "device_hash", "ip_key", "next_path", "created_at", "expires_at"]);
    await expect(db.query("insert into public.mirror_handoffs(token_hash,device_hash,next_path,expires_at) values ($1,'nothex','/',now())", [dev("a")])).rejects.toThrow(/check/);
    await db.query("insert into public.mirror_handoffs(token_hash,device_hash,ip_key,next_path,expires_at) values ($1,$2,$3,'/start',now() + interval '3 minutes')", [dev("a"), dev("b"), "c".repeat(32)]);
  });

  it("폭주 제한: 같은 칸이면 수가 오른다", async () => {
    const key = `answer:dev:${"a".repeat(32)}`;
    expect(await one("select public.mirror_rate_hit($1,600) r", [key])).toBe(1);
    expect(await one("select public.mirror_rate_hit($1,600) r", [key])).toBe(2);
    await expect(db.query("select public.mirror_rate_hit($1,600)", ["bad key"])).rejects.toThrow(/check/);
  });

  it("폭주 제한 칸(R7 22.8-9): 하루 칸은 한국 자정에 시작하고, 1시간 칸은 정시에 시작한다", async () => {
    const day = `reset:ses:${"d".repeat(32)}`, hour = `start:dev:${"e".repeat(32)}`;
    await db.query("select public.mirror_rate_hit($1,86400), public.mirror_rate_hit($2,3600)", [day, hour]);
    const at = async (key: string) => (await db.query<{ h: number; m: number; s: number; age: number }>(
      "select extract(hour from window_start at time zone 'Asia/Seoul')::int h, extract(minute from window_start)::int m, extract(second from window_start)::int s, extract(epoch from now() - window_start)::int age from public.mirror_rate_hits where key=$1", [key])).rows[0];
    const d = await at(day), h = await at(hour);
    expect([d.h, d.m, d.s]).toEqual([0, 0, 0]);
    expect(d.age).toBeGreaterThanOrEqual(0); expect(d.age).toBeLessThan(86_400);
    expect([h.m, h.s]).toEqual([0, 0]);
    expect(h.age).toBeGreaterThanOrEqual(0); expect(h.age).toBeLessThan(3_600);
  });

  it("탈퇴: 내 답 · 받은 친구 답 · 단어 · 보고서 · 스냅샷이 지워지고, 남의 링크에 남긴 답은 연결만 끊기며, 아이디는 누구도 못 쓴다", async () => {
    expect(await save(C, "지우", "jiwoo")).toEqual({ ok: true });
    const mine = await session(B, 2, "9", A);
    // 기록 링크(R8 23.1): 주인마다 하나(같은 주인 두 번째는 넣지 않음) · 꼴이 틀린 토큰은 못 넣음 · 탈퇴하면 함께 지워진다(mirror_profiles on delete cascade).
    const tok = `rl_${"a".repeat(32)}`;
    await db.query("insert into public.mirror_record_links(user_id, token) values ($1, $2)", [A, tok]);
    await db.query("insert into public.mirror_record_links(user_id, token) values ($1, $2) on conflict (user_id) do nothing", [A, `rl_${"b".repeat(32)}`]);
    expect(await one("select token r from public.mirror_record_links where user_id=$1", [A])).toBe(tok);
    await expect(db.query("insert into public.mirror_record_links(user_id, token) values ($1, 'gr_short')", [C])).rejects.toThrow(/check/);
    expect(await one("select public.mirror_withdraw($1) r", [A])).toEqual({ ok: true, existed: true });
    expect(await one("select count(*)::int r from public.mirror_record_links where token=$1", [tok])).toBe(0);
    for (const t of ["mirror_profiles where user_id", "mirror_attempts where user_id", "mirror_self_answers where user_id", "mirror_friend_sessions where owner_id", "mirror_snapshots where user_id", "mirror_report_issues where owner_id"]) {
      expect(await one(`select count(*)::int r from public.${t}=$1`, [A]), t).toBe(0);
    }
    expect(await one("select count(*)::int r from public.mirror_friend_answers")).toBe(0);
    expect(await one("select linked_user_id r from public.mirror_friend_sessions where id=$1", [mine])).toBeNull();
    expect(await save(C, "지우", "minji.k")).toEqual({ ok: false, code: "HANDLE_TAKEN" });
    expect(await save(C, "지우", "minji.new")).toEqual({ ok: false, code: "HANDLE_TAKEN" });
    expect(await one("select public.mirror_withdraw($1) r", [A])).toEqual({ ok: true, existed: false });
  });
});

describe("탈퇴 정리(REDESIGN-01 20.4) — 실제 SQL", () => {
  const D = "00000000-0000-4000-8000-00000000000d", ORIGIN = "https://www.gyeolreport.com";
  const consents = Object.entries(ACCOUNT_POLICY_VERSIONS).map(([t, v]) => ({ consent_type: t as "terms", document_version: v, is_agreed: true, required: true, recorded_at: "2026-11-01T00:00:00Z" }));
  const who = { id: D, displayName: "도윤", provider: "google" as const };
  const port = { authorizationOrigin: ORIGIN, currentUser: async () => who, read: async () => ({ profile: who, consents }), start: async () => "", exchange: async () => true, logout: async () => true, consent: async () => true, finish: (r: Response) => r } as unknown as AccountPort;
  const withdraw = (deps: object) => handleProfile(new NextRequest(`${ORIGIN}/auth/withdraw`, { method: "POST", body: JSON.stringify({ confirm: "탈퇴" }), headers: { origin: ORIGIN } }), "withdraw", port, {
    ops: { call: async (a: string) => a === "withdraw" ? { ok: true, retainedOrders: 0, closedBooks: 0 } : { ok: true } }, audit: async e => { audits.push(e.detail ?? {}); return true; },
    unlinkKakao: async () => "skipped", deleteUser: async () => true, ...deps,
  });
  const audits: Record<string, unknown>[] = [];
  const TABLES = ["mirror_profiles where user_id", "mirror_attempts where user_id", "mirror_self_answers where user_id", "mirror_friend_sessions where owner_id", "mirror_snapshots where user_id", "mirror_report_issues where owner_id"];
  const left = async () => { let n = 0; for (const t of TABLES) n += await one<number>(`select count(*)::int r from public.${t}=$1`, [D]); return n; };

  it("공개 관문이 닫힌 배포 빌드에서도 탈퇴하면 mirror_withdraw를 불러 내 「남이 본 나」 행이 0", async () => {
    expect(mirrorRoutesEnabled()).toBe(false); // 시험 = 배포 상수(관문 닫힘)
    await asOwner(async () => { await db.exec(`insert into auth.users values ('${D}');`); });
    expect(await save(D, "도윤", "doyoon")).toEqual({ ok: true });
    await db.query("insert into public.mirror_self_answers(user_id,attempt_no,question_id,question_version,level) values ($1,1,'soc-1',1,3)", [D]);
    await session(D, 2, "7");
    expect(await left()).toBeGreaterThan(0);
    const alerts: string[] = [];
    const dep = mirrorWithdrawDep({ withdraw: async id => (await one<{ ok: boolean }>("select public.mirror_withdraw($1) r", [id])).ok }, async t => { alerts.push(t); }, null);
    const res = await withdraw(dep);
    expect(res.status).toBe(200);
    expect(await left()).toBe(0);
    expect(alerts).toEqual([]);
    expect(audits.at(-1)).toMatchObject({ mirror: "done" });
  });
  it("실패하면 한 번 더 부르고, 그래도 실패면 운영 알림(user id만 — 이름 · 아이디 없음) · 탈퇴는 그대로 끝난다", async () => {
    let calls = 0; const alerts: string[] = [];
    const res = await withdraw(mirrorWithdrawDep({ withdraw: async () => { calls++; return false; } }, async t => { alerts.push(t); }, null));
    expect(res.status).toBe(200);
    expect(calls).toBe(2);
    expect(alerts).toEqual([mirrorWithdrawAlert(D)]);
    expect(alerts[0]).toContain(D); expect(alerts[0]).not.toContain("도윤"); expect(alerts[0]).not.toContain("doyoon");
    expect(audits.at(-1)).toMatchObject({ mirror: "failed" });
    // 첫 번째만 실패(던짐)면 두 번째로 끝 · 알림 없음. 알림이 실패해도 탈퇴는 끝난다.
    calls = 0; alerts.length = 0;
    expect((await withdraw(mirrorWithdrawDep({ withdraw: async () => { if (++calls === 1) throw new Error("x"); return true; } }, async t => { alerts.push(t); }, null))).status).toBe(200);
    expect([calls, alerts.length]).toEqual([2, 0]);
    expect((await withdraw(mirrorWithdrawDep({ withdraw: async () => false }, async () => { throw new Error("telegram down"); }, null))).status).toBe(200);
    // 저장소 설정이 없으면(로컬 검수 · 시험) 붙이지 않는다.
    expect(mirrorWithdrawDep(null)).toEqual({});
  });
  it("공유 카드 사진(MAIN-06 [3]): 탈퇴하면 그 사람 사진 폴더를 먼저 모두 지우고 행을 지운다 · 사진을 못 지우면 행도 그대로 두고 한 번 더 → 운영 알림(사진 폴더 안내 포함)", async () => {
    const files = new Set([`${D}/1/aaaaaaaaaaaaaaaaaaaaaa.jpg`, `${D}/3/bbbbbbbbbbbbbbbbbbbbbb.jpg`, `${A}/1/cccccccccccccccccccccc.jpg`]), order: string[] = [];
    const photos = { removeUser: async (id: string) => { order.push("photos"); for (const f of [...files]) if (f.startsWith(`${id}/`)) files.delete(f); return true; } };
    const ok = mirrorWithdrawDep({ withdraw: async () => { order.push("rows"); return true; } }, async () => undefined, photos);
    expect((await withdraw(ok)).status).toBe(200);
    expect(order).toEqual(["photos", "rows"]);
    expect([...files]).toEqual([`${A}/1/cccccccccccccccccccccc.jpg`]); // 다른 사람 사진은 그대로
    const alerts: string[] = []; let rows = 0;
    const down = mirrorWithdrawDep({ withdraw: async () => { rows++; return true; } }, async t => { alerts.push(t); }, { removeUser: async () => false });
    expect((await withdraw(down)).status).toBe(200);
    expect(rows).toBe(0);
    expect(alerts).toEqual([mirrorWithdrawAlert(D)]);
    expect(alerts[0]).toContain(`mirror-share-photos의 ${D}/ 폴더`);
    expect(audits.at(-1)).toMatchObject({ mirror: "failed" });
  });
});

describe("공유 카드 · 사진(MAIN-06) — 실제 SQL(메모리 DB에만)", () => {
  let m: PGlite;
  const U = "00000000-0000-4000-8000-0000000000c1", V = "00000000-0000-4000-8000-0000000000c2";
  const q = (sql: string, args: unknown[] = []) => m.query(sql, args);
  const P = (u: string, t: number, c = "a") => `${u}/${t}/${c.repeat(22)}.jpg`;
  beforeAll(async () => {
    m = new PGlite();
    await m.exec("create role anon; create role authenticated; create role service_role; alter role service_role bypassrls; create schema auth; create table auth.users(id uuid primary key); grant usage on schema public, auth to anon, authenticated, service_role;");
    // Supabase Storage가 만드는 표의 빈 꼴(이 migration이 행 하나 · 정책 하나를 더한다).
    await m.exec("create schema storage; create table storage.buckets(id text primary key, name text not null, public boolean default false, file_size_limit bigint, allowed_mime_types text[]); create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text); alter table storage.objects enable row level security;");
    await m.exec(`insert into auth.users values ('${U}'), ('${V}');`);
    for (const f of [MIGRATION, RECORD_LINKS, GUEST_DRAFTS, ROUND_VOIDS, MEASURE01, SHARE_CARDS]) await m.exec(readFileSync(f, "utf8"));
    await q("select public.mirror_save_profile($1,'카드','card.one',null,true)", [U]);
    await q("select public.mirror_save_profile($1,'카드둘','card.two',null,true)", [V]);
  });

  it("표 하나(RLS · 브라우저 역할은 못 읽음) · 비공개 저장소 2MB · JPEG만 · 브라우저 역할은 그 저장소를 못 쓰는 restrictive 정책", async () => {
    expect((await q("select rowsecurity r from pg_tables where tablename = 'mirror_share_cards'")).rows).toEqual([{ r: true }]);
    expect((await q("select id, public, file_size_limit::int size, allowed_mime_types mime from storage.buckets")).rows).toEqual([{ id: "mirror-share-photos", public: false, size: 2 * 1024 * 1024, mime: ["image/jpeg"] }]);
    const pol = (await q("select permissive, roles::text[] roles, cmd from pg_policies where schemaname = 'storage' and tablename = 'objects'")).rows;
    expect(pol).toEqual([{ permissive: "RESTRICTIVE", roles: ["anon", "authenticated"], cmd: "ALL" }]);
    for (const role of ["anon", "authenticated"]) {
      await m.exec(`set role ${role};`);
      await expect(q("select * from public.mirror_share_cards")).rejects.toThrow(/permission denied/);
      await m.exec("reset role;");
    }
  });
  it("테스트마다 한 줄(①~③ · 한 줄 1~20자) · 내 사진 쪽은 사진이 있을 때만 · 경로 꼴 · 경로와 검사는 함께 · 맞춘 자리 범위", async () => {
    await q("insert into public.mirror_share_cards(user_id,test,line) values ($1,1,'나 회피형 맞아?'),($1,2,null)", [U]);
    await q("insert into public.mirror_share_cards(user_id,test,mode,photo_path,crop_x,crop_y,crop_zoom,photo_check) values ($1,3,'photo',$2,0.5,0.25,1.5,'pending')", [U, P(U, 3)]);
    expect((await q("select test, line, mode from public.mirror_share_cards where user_id=$1 order by test", [U])).rows).toEqual([{ test: 1, line: "나 회피형 맞아?", mode: "cover" }, { test: 2, line: null, mode: "cover" }, { test: 3, line: null, mode: "photo" }]);
    const bad: [string, unknown[]][] = [
      ["insert into public.mirror_share_cards(user_id,test) values ($1,4)", [V]],
      ["insert into public.mirror_share_cards(user_id,test,line) values ($1,1,$2)", [V, "가".repeat(21)]],
      ["insert into public.mirror_share_cards(user_id,test,line) values ($1,1,'')", [V]],
      ["insert into public.mirror_share_cards(user_id,test,mode) values ($1,1,'photo')", [V]],
      ["insert into public.mirror_share_cards(user_id,test,photo_path,photo_check) values ($1,1,'../x.jpg','pass')", [V]],
      ["insert into public.mirror_share_cards(user_id,test,photo_path) values ($1,1,$2)", [V, P(V, 1)]],
      ["insert into public.mirror_share_cards(user_id,test,photo_path,photo_check) values ($1,1,$2,'block')", [V, P(V, 1)]],
      ["insert into public.mirror_share_cards(user_id,test,photo_path,photo_check,crop_zoom) values ($1,1,$2,'pass',5)", [V, P(V, 1)]],
      ["insert into public.mirror_share_cards(user_id,test,photo_path,photo_check,crop_x) values ($1,1,$2,'pass',1.5)", [V, P(V, 1)]],
    ];
    for (const [sql, args] of bad) await expect(q(sql, args), sql).rejects.toThrow(/check|violates/);
    await expect(q("insert into public.mirror_share_cards(user_id,test) values ($1,1)", [U])).rejects.toThrow(/duplicate|unique/);
  });
  it("탈퇴(mirror_withdraw)하면 그 사람 공유 카드 행이 0 · 다른 사람 행은 그대로", async () => {
    await q("insert into public.mirror_share_cards(user_id,test,line) values ($1,1,'둘')", [V]);
    await m.exec("set role service_role;");
    expect((await q("select public.mirror_withdraw($1) r", [U])).rows[0]).toMatchObject({ r: { ok: true, existed: true } });
    await m.exec("reset role;");
    expect((await q("select count(*)::int n from public.mirror_share_cards where user_id=$1", [U])).rows).toEqual([{ n: 0 }]);
    expect((await q("select count(*)::int n from public.mirror_share_cards where user_id=$1", [V])).rows).toEqual([{ n: 1 }]);
  });
});

describe("정기 정리(REDESIGN-01 20.5) — 실제 SQL", () => {
  // mirrorCleanup이 쓰는 꼴(from → delete({count}) → lt)만 PGlite로 그대로 돌린다.
  const pg = { from: (t: string) => ({ delete: () => ({ lt: async (c: string, v: string) => ({ error: null, count: (await db.query(`delete from public.${t} where ${c} < $1`, [v])).affectedRows ?? 0 }) }) }) };
  it("하루 지난 폭주 제한 창 · 기한 지난 넘김 값만 지우고, 그 밖은 남긴다 · 하루 한 번(한국 04:00~04:04 실행분)", async () => {
    const now = new Date("2026-12-05T19:00:30Z"), at = (ms: number) => new Date(now.getTime() + ms).toISOString(), key = (c: string) => `answer:dev:${c.repeat(32)}`;
    await db.query("delete from public.mirror_rate_hits"); await db.query("delete from public.mirror_handoffs"); await db.query("delete from public.mirror_guest_drafts");
    // 로그인 전 답(R9 24.3): 마지막으로 답한 때부터 7일이 지난 묶음만(답 행은 함께 지워진다).
    await db.query("insert into public.mirror_guest_drafts(device_hash,person_seed,galaxy_seed,updated_at) values ($1,'old1',1,$2),($3,'new1',2,$4)", [dev("7"), at(-7 * 86_400_000 - 1000), dev("6"), at(-6 * 86_400_000)]);
    await db.query("insert into public.mirror_guest_answers(device_hash,question_id,question_version,level) values ($1,'soc-3',1,2),($2,'soc-3',1,1)", [dev("7"), dev("6")]);
    await db.query("insert into public.mirror_rate_hits(key,window_start,hits) values ($1,$2,3),($3,$4,1),($5,$6,2)", [key("1"), at(-2 * 86_400_000), key("2"), at(-86_400_000 - 1000), key("3"), at(-3_600_000)]);
    await db.query("insert into public.mirror_handoffs(token_hash,device_hash,ip_key,next_path,expires_at) values ($1,$2,null,'/start',$3),($4,$2,null,'/start?next=%2Fproducts',$5)", ["a".repeat(64), "b".repeat(64), at(-60_000), "c".repeat(64), at(120_000)]);
    expect(await mirrorCleanup(now, pg)).toEqual({ rateHits: 2, handoffs: 1, guests: 1 });
    expect((await db.query<{ device_hash: string }>("select device_hash from public.mirror_guest_drafts")).rows.map(r => r.device_hash)).toEqual([dev("6")]);
    expect((await db.query<{ device_hash: string }>("select device_hash from public.mirror_guest_answers")).rows.map(r => r.device_hash)).toEqual([dev("6")]);
    expect((await db.query<{ key: string }>("select key from public.mirror_rate_hits")).rows.map(r => r.key)).toEqual([key("3")]);
    expect((await db.query<{ token_hash: string }>("select token_hash from public.mirror_handoffs")).rows.map(r => r.token_hash)).toEqual(["c".repeat(64)]);
    expect(await mirrorCleanup(now, pg)).toEqual({ rateHits: 0, handoffs: 0, guests: 0 });
    expect(await mirrorCleanup(now, null)).toBeNull(); // 저장소 설정 없음
    expect(["2026-12-05T19:00:00Z", "2026-12-05T19:04:59Z", "2026-12-05T19:05:00Z", "2026-12-05T18:59:59Z", "2026-12-05T04:00:00Z"].map(t => mirrorCleanupDue(new Date(t)))).toEqual([true, true, false, false, false]);
    expect(readFileSync("src/app/api/internal/ops-jobs/route.ts", "utf8")).toMatch(/mirrorCleanupDue\(new Date\(\)\) \? \(await mirrorCleanup\(\)\) \?\? "fail" : "not_due"/);
    expect(readFileSync("vercel.json", "utf8")).toContain('{ "path": "/api/internal/ops-jobs", "schedule": "*/5 * * * *" }');
  });
});

describe("로그인 전 답(R9 24.3) — 실제 SQL", () => {
  const draft = async (h: string, o: { updated?: string; main?: boolean; words?: number[] | null; seed?: string; galaxy?: number } = {}) => {
    await db.query("insert into public.mirror_guest_drafts(device_hash,person_seed,galaxy_seed,main_completed_at,words,updated_at) values ($1,$2,$3,$4,$5,coalesce($6::timestamptz, now()))",
      [h, o.seed ?? "abc12", o.galaxy ?? 42, o.main ? "2026-12-08T01:00:00Z" : null, o.words ?? null, o.updated ?? null]);
  };
  const ans = (h: string, q: string, level: number) => db.query("insert into public.mirror_guest_answers(device_hash,question_id,question_version,level) values ($1,$2,1,$3)", [h, q, level]);
  const claim = (u: string, h: string, ttl = 604_800) => one<Record<string, unknown>>("select public.mirror_guest_claim($1,$2,$3) r", [u, h, ttl]);
  const move = (a: string, b: string) => one<boolean>("select public.mirror_guest_move($1,$2) r", [a, b]);
  const selfOf = async (u: string) => (await db.query<{ attempt_no: number; question_id: string; level: number }>("select attempt_no, question_id, level from public.mirror_self_answers where user_id=$1 order by 1,2", [u])).rows;
  const attemptsOf = async (u: string) => (await db.query<{ attempt_no: number; done: boolean; words: number[] | null }>("select attempt_no, main_completed_at is not null done, words from public.mirror_attempts where user_id=$1 order by 1", [u])).rows;
  const seedsOf = async (u: string) => (await db.query<{ galaxy_seed: string; person_seed: string | null }>("select galaxy_seed::text, person_seed from public.mirror_profiles where user_id=$1", [u])).rows[0];

  it("표 규칙: 기기 해시 64자 · 씨앗 꼴 · 단어 3개(0~39) · 답 0~3 · 묶음을 지우면 답도 · 프로필 person_seed는 빈 칸으로 시작", async () => {
    await expect(draft("x".repeat(64))).rejects.toThrow(/check/);
    await expect(draft(dev("a"), { seed: "ABC" })).rejects.toThrow(/check/);
    await expect(draft(dev("a"), { words: [1, 2] })).rejects.toThrow(/check/);
    await expect(draft(dev("a"), { words: [1, 2, 40] })).rejects.toThrow(/check/);
    await draft(dev("a"));
    await expect(ans(dev("a"), "soc-3", 4)).rejects.toThrow(/check/);
    await expect(ans(dev("b"), "soc-3", 1)).rejects.toThrow(/foreign key/);
    await ans(dev("a"), "soc-3", 1);
    await db.query("delete from public.mirror_guest_drafts where device_hash=$1", [dev("a")]);
    expect((await db.query("select 1 from public.mirror_guest_answers where device_hash=$1", [dev("a")])).rows).toHaveLength(0);
  });

  it("넘김(mirror_guest_move): 보낸 기기의 묶음 · 답을 받는 기기로, 받는 쪽에 있던 묶음은 지움 · 없는 묶음 · 같은 값은 false", async () => {
    await draft(dev("c"), { seed: "from1" }); await ans(dev("c"), "soc-3", 2); await ans(dev("c"), "soc-4", 0);
    await draft(dev("d"), { seed: "old99" }); await ans(dev("d"), "emp-1", 3);
    expect(await move(dev("c"), dev("d"))).toBe(true);
    expect((await db.query("select person_seed from public.mirror_guest_drafts where device_hash in ($1,$2)", [dev("c"), dev("d")])).rows).toEqual([{ person_seed: "from1" }]);
    expect((await db.query<{ device_hash: string; question_id: string }>("select device_hash, question_id from public.mirror_guest_answers where device_hash in ($1,$2) order by 2", [dev("c"), dev("d")])).rows)
      .toEqual([{ device_hash: dev("d"), question_id: "soc-3" }, { device_hash: dev("d"), question_id: "soc-4" }]);
    expect(await move(dev("c"), dev("e"))).toBe(false);
    expect(await move(dev("d"), dev("d"))).toBe(false);
    await db.query("delete from public.mirror_guest_drafts where device_hash=$1", [dev("d")]);
  });

  it("붙이기 — 끝낸 측정이 없는 계정: 지금 시도 1에 답 · 완료 · 단어, 프로필 은하 · 이름 씨앗을 로그인 전 값으로, 묶음 지움", async () => {
    expect(await save(G1, "다은", "da.eun")).toEqual({ ok: true });
    await draft(dev("f"), { main: true, words: [4, 5, 6], seed: "zz9", galaxy: 4_000_000_000 }); await ans(dev("f"), "soc-3", 2); await ans(dev("f"), "gain-1", 1);
    expect(await claim(G1, dev("f"))).toEqual({ ok: true, claimed: true, attempt: 1, fresh: true, main: true, words: true });
    expect(await attemptsOf(G1)).toEqual([{ attempt_no: 1, done: true, words: [4, 5, 6] }]);
    expect(await selfOf(G1)).toEqual([{ attempt_no: 1, question_id: "gain-1", level: 1 }, { attempt_no: 1, question_id: "soc-3", level: 2 }]);
    expect(await seedsOf(G1)).toEqual({ galaxy_seed: "4000000000", person_seed: "zz9" });
    expect((await db.query("select 1 from public.mirror_guest_drafts where device_hash=$1", [dev("f")])).rows).toHaveLength(0);
    expect((await db.query("select 1 from public.mirror_guest_answers where device_hash=$1", [dev("f")])).rows).toHaveLength(0);
    expect(await claim(G1, dev("f"))).toEqual({ ok: true, claimed: false });
  });

  it("붙이기 — 이미 측정한 계정: 새 시도(다시 하기)로 · 이전 시도 · 씨앗 그대로 · 진행 중 시도가 있으면 그 시도에", async () => {
    expect(await save(G2, "은우", "eun.woo")).toEqual({ ok: true });
    await db.query("update public.mirror_attempts set main_completed_at=now(), words='{1,2,3}' where user_id=$1 and attempt_no=1", [G2]);
    await db.query("insert into public.mirror_self_answers(user_id,attempt_no,question_id,question_version,level) values ($1,1,'soc-3',1,3)", [G2]);
    const before = await seedsOf(G2);
    expect(before.person_seed).toBeNull(); // 프로필 person_seed는 빈 칸으로 시작(= 계정 id에서 만든 씨앗)
    await draft(dev("1"), { seed: "aa1" }); await ans(dev("1"), "soc-3", 0);
    expect(await claim(G2, dev("1"))).toEqual({ ok: true, claimed: true, attempt: 2, fresh: false, main: false, words: false });
    expect(await attemptsOf(G2)).toEqual([{ attempt_no: 1, done: true, words: [1, 2, 3] }, { attempt_no: 2, done: false, words: null }]);
    expect(await selfOf(G2)).toEqual([{ attempt_no: 1, question_id: "soc-3", level: 3 }, { attempt_no: 2, question_id: "soc-3", level: 0 }]);
    expect(await seedsOf(G2)).toEqual(before);
    // 시도 2가 아직 진행 중 → 다음 로그인 전 답은 시도 2에(시도 3을 만들지 않는다). 85를 끝낸 묶음이면 완료 시각 · 단어도.
    await draft(dev("2"), { main: true, words: [7, 8, 9] }); await ans(dev("2"), "soc-4", 1);
    expect(await claim(G2, dev("2"))).toMatchObject({ claimed: true, attempt: 2, fresh: false });
    expect(await attemptsOf(G2)).toEqual([{ attempt_no: 1, done: true, words: [1, 2, 3] }, { attempt_no: 2, done: true, words: [7, 8, 9] }]);
    expect(await seedsOf(G2)).toEqual(before);
  });

  it("붙이기 — 7일 지남 · 답 없음 → claimed false + 묶음 지움, 프로필 없는 계정 → NO_PROFILE(묶음은 남김)", async () => {
    expect(await save(G3, "보라", "bo.ra")).toEqual({ ok: true });
    await draft(dev("3"), { updated: new Date(Date.now() - 7 * 86_400_000 - 60_000).toISOString() }); await ans(dev("3"), "soc-3", 2);
    expect(await claim(G3, dev("3"))).toEqual({ ok: true, claimed: false });
    await draft(dev("4"));
    expect(await claim(G3, dev("4"))).toEqual({ ok: true, claimed: false });
    expect((await db.query("select 1 from public.mirror_guest_drafts where device_hash in ($1,$2)", [dev("3"), dev("4")])).rows).toHaveLength(0);
    expect(await selfOf(G3)).toEqual([]);
    await draft(dev("5")); await ans(dev("5"), "soc-3", 2);
    expect(await claim(G4, dev("5"))).toEqual({ ok: false, code: "NO_PROFILE" });
    expect((await db.query("select 1 from public.mirror_guest_drafts where device_hash=$1", [dev("5")])).rows).toHaveLength(1);
    await db.query("delete from public.mirror_guest_drafts where device_hash=$1", [dev("5")]);
  });
});

describe("테스트 넷 저장 칸(MEASURE-01) — 실제 SQL(메모리 DB에만)", () => {
  // 앞 migration 넷을 적용하고 옛 꼴 행을 넣은 뒤 이 파일을 적용한다: 옛 행은 그대로 남고, 넓어진 값만 새로 들어간다.
  let m: PGlite;
  const U = "00000000-0000-4000-8000-0000000000e1";
  const q = (sql: string, args: unknown[] = []) => m.query(sql, args);
  beforeAll(async () => {
    m = new PGlite();
    await m.exec("create role anon; create role authenticated; create role service_role; alter role service_role bypassrls; create schema auth; create table auth.users(id uuid primary key); grant usage on schema public, auth to anon, authenticated, service_role;");
    await m.exec(`insert into auth.users values ('${U}');`);
    for (const f of [MIGRATION, RECORD_LINKS, GUEST_DRAFTS, ROUND_VOIDS]) await m.exec(readFileSync(f, "utf8"));
    await q("select public.mirror_save_profile($1,'시험','trial.m01',null,true)", [U]);
    // 옛 꼴(문항 1~5 · 단어 3개 0~39 · 한 번 25문항)
    await q("insert into public.mirror_self_answers(user_id,attempt_no,question_id,question_version,level) values ($1,1,'soc-5',1,2)", [U]);
    await q("update public.mirror_attempts set words='{0,20,39}' where user_id=$1 and attempt_no=1", [U]);
    await q("insert into public.mirror_friend_sessions(id,owner_id,closeness,device_hash,galaxy_seed,words,round_ids) values ('00000000-0000-4000-8000-0000000000f1',$1,2,$2,7,'{1,2,3}',$3)", [U, dev("e"), Array.from({ length: 25 }, (_, i) => `soc-${(i % 5) + 1}`)]);
    await q("insert into public.mirror_friend_answers(session_id,question_id,question_version,level) values ('00000000-0000-4000-8000-0000000000f1','soc-5',1,1)");
    await q("insert into public.mirror_guest_drafts(device_hash,person_seed,galaxy_seed,words) values ($1,'abc12',42,'{4,5,6}')", [dev("d")]);
    await q("insert into public.mirror_guest_answers(device_hash,question_id,question_version,level) values ($1,'emo-5',1,0)", [dev("d")]);
    // 적용 전에는 새 값이 막힌다(넓히기가 실제로 필요하다).
    await expect(q("insert into public.mirror_self_answers(user_id,attempt_no,question_id,question_version,level) values ($1,1,'clash-8',1,1)", [U])).rejects.toThrow(/check/);
    await m.exec(readFileSync(MEASURE01, "utf8"));
  });

  it("옛 행은 그대로 남는다(데이터를 바꾸지 않는다) · share_test는 빈 칸으로 시작", async () => {
    expect((await q("select question_id from public.mirror_self_answers where user_id=$1", [U])).rows).toEqual([{ question_id: "soc-5" }]);
    expect((await q("select words from public.mirror_attempts where user_id=$1", [U])).rows).toEqual([{ words: [0, 20, 39] }]);
    expect((await q("select cardinality(round_ids) n from public.mirror_friend_sessions where owner_id=$1", [U])).rows).toEqual([{ n: 25 }]);
    expect((await q("select words from public.mirror_guest_drafts where device_hash=$1", [dev("d")])).rows).toEqual([{ words: [4, 5, 6] }]);
    expect((await q("select share_test from public.mirror_profiles where user_id=$1", [U])).rows).toEqual([{ share_test: null }]);
  });
  it("문항 번호 1~8(새 성향 id 포함)만 — 0 · 9 · 두 자리 · 7자 성향 id는 거절, 세 답 표 모두", async () => {
    await q("insert into public.mirror_self_answers(user_id,attempt_no,question_id,question_version,level) values ($1,1,'clash-8',1,1),($1,1,'strict-5',1,0),($1,1,'gaze-1',1,3),($1,1,'emo-6',1,2)", [U]);
    for (const bad of ["clash-9", "clash-0", "soc-10", "abcdefg-1"]) await expect(q("insert into public.mirror_self_answers(user_id,attempt_no,question_id,question_version,level) values ($1,1,$2,1,1)", [U, bad])).rejects.toThrow(/check/);
    await q("insert into public.mirror_friend_answers(session_id,question_id,question_version,level) values ('00000000-0000-4000-8000-0000000000f1','dist-8',1,2)");
    await expect(q("insert into public.mirror_friend_answers(session_id,question_id,question_version,level) values ('00000000-0000-4000-8000-0000000000f1','dist-9',1,2)")).rejects.toThrow(/check/);
    await q("insert into public.mirror_guest_answers(device_hash,question_id,question_version,level) values ($1,'lead-7',1,1)", [dev("d")]);
    await expect(q("insert into public.mirror_guest_answers(device_hash,question_id,question_version,level) values ($1,'lead-9',1,1)", [dev("d")])).rejects.toThrow(/check/);
  });
  it("단어: 3 · 6 · 9개 · 번호 0~46만 — 2 · 4 · 10개 · 47번 · 음수는 거절, 세 표 모두", async () => {
    for (const ok of ["{0,1,46}", "{0,1,2,16,17,18}", "{0,1,2,16,17,18,40,41,46}"]) await q("update public.mirror_attempts set words=$2 where user_id=$1 and attempt_no=1", [U, ok]);
    for (const bad of ["{1,2}", "{1,2,3,4}", "{0,1,2,3,4,5,6,7,8,9}", "{1,2,47}", "{-1,2,3}"]) await expect(q("update public.mirror_attempts set words=$2 where user_id=$1 and attempt_no=1", [U, bad])).rejects.toThrow(/check/);
    await q("update public.mirror_friend_sessions set words='{1,2,3,40,41,42}' where owner_id=$1", [U]);
    await expect(q("update public.mirror_friend_sessions set words='{1,2,3,47}' where owner_id=$1", [U])).rejects.toThrow(/check/);
    await q("update public.mirror_guest_drafts set words='{4,5,6,20,21,22,44,45,46}' where device_hash=$1", [dev("d")]);
    await expect(q("update public.mirror_guest_drafts set words='{4,5,6,7}' where device_hash=$1", [dev("d")])).rejects.toThrow(/check/);
  });
  it("친구 한 번(round_ids): 32문항까지(① 첫 묶음 4성향 × 8) · 33은 거절", async () => {
    const ids = (n: number) => Array.from({ length: n }, (_, i) => `emo-${(i % 8) + 1}`);
    await q("update public.mirror_friend_sessions set round_ids=$2 where owner_id=$1", [U, ids(32)]);
    await expect(q("update public.mirror_friend_sessions set round_ids=$2 where owner_id=$1", [U, ids(33)])).rejects.toThrow(/check/);
  });
  it("share_test: 1 · 2 · 3 · 빈 칸만 — 0 · 4(나만 아는 나는 친구에게 묻지 않는다)는 거절", async () => {
    for (const ok of [1, 2, 3, null]) await q("update public.mirror_profiles set share_test=$2 where user_id=$1", [U, ok]);
    for (const bad of [0, 4]) await expect(q("update public.mirror_profiles set share_test=$2 where user_id=$1", [U, bad])).rejects.toThrow(/check/);
  });
});
