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
  await db.exec(`insert into auth.users values ('${A}'), ('${B}'), ('${C}');`);
  await db.exec(readFileSync(MIGRATION, "utf8"));
  await db.exec(readFileSync(RECORD_LINKS, "utf8"));
  await db.exec("set role service_role;");
});

describe("mirror v2 migration", () => {
  it("13개 테이블 + 기록 링크(R8 23.1) 모두 RLS, 이야기 · 공개 피드 없음, 브라우저 역할은 읽지도 함수를 부르지도 못한다", async () => {
    await db.exec("reset role;");
    const rls = (await db.query<{ tablename: string; rowsecurity: boolean }>("select tablename, rowsecurity from pg_tables where tablename like 'mirror_%' order by 1")).rows;
    expect(rls.map(r => r.tablename)).toEqual([
      "mirror_attempts", "mirror_devices", "mirror_friend_answers", "mirror_friend_sessions", "mirror_handle_history", "mirror_handoffs", "mirror_profiles",
      "mirror_rate_hits", "mirror_record_links", "mirror_report_issues", "mirror_retired_handles", "mirror_self_answers", "mirror_session_voids", "mirror_snapshots",
    ]);
    expect(rls.every(r => r.rowsecurity)).toBe(true);
    for (const role of ["anon", "authenticated"]) {
      await db.exec(`set role ${role};`);
      await expect(db.query("select * from public.mirror_profiles")).rejects.toThrow(/permission denied/);
      await expect(db.query("select token from public.mirror_record_links")).rejects.toThrow(/permission denied/);
      await expect(db.query("select public.mirror_owner_board($1,8000)", [A])).rejects.toThrow(/permission denied/);
      await expect(db.query("select public.mirror_withdraw($1)", [A])).rejects.toThrow(/permission denied/);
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
    const dep = mirrorWithdrawDep({ withdraw: async id => (await one<{ ok: boolean }>("select public.mirror_withdraw($1) r", [id])).ok }, async t => { alerts.push(t); });
    const res = await withdraw(dep);
    expect(res.status).toBe(200);
    expect(await left()).toBe(0);
    expect(alerts).toEqual([]);
    expect(audits.at(-1)).toMatchObject({ mirror: "done" });
  });
  it("실패하면 한 번 더 부르고, 그래도 실패면 운영 알림(user id만 — 이름 · 아이디 없음) · 탈퇴는 그대로 끝난다", async () => {
    let calls = 0; const alerts: string[] = [];
    const res = await withdraw(mirrorWithdrawDep({ withdraw: async () => { calls++; return false; } }, async t => { alerts.push(t); }));
    expect(res.status).toBe(200);
    expect(calls).toBe(2);
    expect(alerts).toEqual([mirrorWithdrawAlert(D)]);
    expect(alerts[0]).toContain(D); expect(alerts[0]).not.toContain("도윤"); expect(alerts[0]).not.toContain("doyoon");
    expect(audits.at(-1)).toMatchObject({ mirror: "failed" });
    // 첫 번째만 실패(던짐)면 두 번째로 끝 · 알림 없음. 알림이 실패해도 탈퇴는 끝난다.
    calls = 0; alerts.length = 0;
    expect((await withdraw(mirrorWithdrawDep({ withdraw: async () => { if (++calls === 1) throw new Error("x"); return true; } }, async t => { alerts.push(t); }))).status).toBe(200);
    expect([calls, alerts.length]).toEqual([2, 0]);
    expect((await withdraw(mirrorWithdrawDep({ withdraw: async () => false }, async () => { throw new Error("telegram down"); }))).status).toBe(200);
    // 저장소 설정이 없으면(로컬 검수 · 시험) 붙이지 않는다.
    expect(mirrorWithdrawDep(null)).toEqual({});
  });
});

describe("정기 정리(REDESIGN-01 20.5) — 실제 SQL", () => {
  // mirrorCleanup이 쓰는 꼴(from → delete({count}) → lt)만 PGlite로 그대로 돌린다.
  const pg = { from: (t: string) => ({ delete: () => ({ lt: async (c: string, v: string) => ({ error: null, count: (await db.query(`delete from public.${t} where ${c} < $1`, [v])).affectedRows ?? 0 }) }) }) };
  it("하루 지난 폭주 제한 창 · 기한 지난 넘김 값만 지우고, 그 밖은 남긴다 · 하루 한 번(한국 04:00~04:04 실행분)", async () => {
    const now = new Date("2026-12-05T19:00:30Z"), at = (ms: number) => new Date(now.getTime() + ms).toISOString(), key = (c: string) => `answer:dev:${c.repeat(32)}`;
    await db.query("delete from public.mirror_rate_hits"); await db.query("delete from public.mirror_handoffs");
    await db.query("insert into public.mirror_rate_hits(key,window_start,hits) values ($1,$2,3),($3,$4,1),($5,$6,2)", [key("1"), at(-2 * 86_400_000), key("2"), at(-86_400_000 - 1000), key("3"), at(-3_600_000)]);
    await db.query("insert into public.mirror_handoffs(token_hash,device_hash,ip_key,next_path,expires_at) values ($1,$2,null,'/start',$3),($4,$2,null,'/start?next=%2Fproducts',$5)", ["a".repeat(64), "b".repeat(64), at(-60_000), "c".repeat(64), at(120_000)]);
    expect(await mirrorCleanup(now, pg)).toEqual({ rateHits: 2, handoffs: 1 });
    expect((await db.query<{ key: string }>("select key from public.mirror_rate_hits")).rows.map(r => r.key)).toEqual([key("3")]);
    expect((await db.query<{ token_hash: string }>("select token_hash from public.mirror_handoffs")).rows.map(r => r.token_hash)).toEqual(["c".repeat(64)]);
    expect(await mirrorCleanup(now, pg)).toEqual({ rateHits: 0, handoffs: 0 });
    expect(await mirrorCleanup(now, null)).toBeNull(); // 저장소 설정 없음
    expect(["2026-12-05T19:00:00Z", "2026-12-05T19:04:59Z", "2026-12-05T19:05:00Z", "2026-12-05T18:59:59Z", "2026-12-05T04:00:00Z"].map(t => mirrorCleanupDue(new Date(t)))).toEqual([true, true, false, false, false]);
    expect(readFileSync("src/app/api/internal/ops-jobs/route.ts", "utf8")).toMatch(/mirrorCleanupDue\(new Date\(\)\) \? \(await mirrorCleanup\(\)\) \?\? "fail" : "not_due"/);
    expect(readFileSync("vercel.json", "utf8")).toContain('{ "path": "/api/internal/ops-jobs", "schedule": "*/5 * * * *" }');
  });
});
