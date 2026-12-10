// 명령 3 D8-5: 운영에 올릴 「남이 본 나」 migration(v2, 한 파일)이 CREATE만인지(기존 표 · 함수를 바꾸거나 지우지 않는지) 자동 확인.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FRIEND_ROUNDS } from "../../../src/lib/mirror/measure";

// R8 23.1: 기록 링크는 새 파일(mirror_core는 바꾸지 않는다) — 같은 CREATE만 규칙. R9 24.3: 로그인 전 답도 새 파일(mirror_profiles에는 빈 칸 하나만 더함).
// MAIN-03 9: 너무 빠른 답을 묶음 단위로 — 답 표에 빈 칸 하나 + 새 읽기 함수(옛 mirror_owner_board는 그대로).
const FILES = ["supabase/migrations/20261127120000_mirror_core.sql", "supabase/migrations/20261208120000_mirror_record_links.sql", "supabase/migrations/20261208140000_mirror_guest_drafts.sql",
  "supabase/migrations/20261211120000_mirror_round_voids.sql"];
const strip = (sql: string) => sql.replace(/--.*$/gm, "").replace(/\$\$[\s\S]*?\$\$/g, "$$ body $$");
// MAIN-03 8: 친구 묶음 20 · 25 — round_ids 검사(<= 17)를 같은 이름으로 25까지 넓히는 한 문장만 drop을 허용한다(데이터는 그대로).
const WIDEN_ROUND = /alter table public\.mirror_friend_sessions\s+drop constraint mirror_friend_sessions_round_ids_check,\s+add constraint mirror_friend_sessions_round_ids_check check \(round_ids is null or cardinality\(round_ids\) <= 25\);/;

describe("「남이 본 나」 migration — CREATE만", () => {
  it("이 기능의 migration은 이 넷뿐이다(v2 한 파일 + 기록 링크 + 로그인 전 답 + 묶음 무효)", () => {
    expect(readdirSync("supabase/migrations").filter(f => /mirror/.test(f)).sort()).toEqual(FILES.map(f => f.split("/").pop()).sort());
  });
  for (const file of FILES) it(`${file.split("/").pop()}: 새로 만드는 문장(create · RLS · 권한 · 주석)만`, () => {
    const sql = strip(readFileSync(file, "utf8")).replace(WIDEN_ROUND, "");
    // 지우기 · 기존 대상 바꾸기 · 데이터 바꾸기 없음(함수 몸통 $$…$$ 안은 새 함수의 본문이라 뺀다).
    expect(sql).not.toMatch(/\b(drop|truncate|create\s+or\s+replace|rename)\b/i);
    expect(sql).not.toMatch(/\b(insert\s+into|update\s+\S+\s+set|delete\s+from)\b/i);
    for (const m of sql.matchAll(/\balter\s+table\s+(?:if\s+exists\s+)?(\S+)/gi)) expect(m[1], m[0]).toMatch(/^public\.mirror_/);
    for (const m of sql.matchAll(/\bcreate\s+(?:unique\s+)?(table|function|index|policy|view|trigger|type|sequence)\s+(?:if\s+not\s+exists\s+)?(?:\S+\s+on\s+)?(\S+)/gi)) {
      expect(m[2], m[0]).toMatch(/mirror_/);
    }
    for (const m of sql.matchAll(/\b(grant|revoke)\b[^;]*\bon\s+(?:table\s+|function\s+)?(\S+)/gi)) expect(m[2], m[0]).toMatch(/mirror_/);
  });
  it("로그인 전 답(R9 24.3): 기존 표에는 빈 칸 하나(mirror_profiles.person_seed, null 허용)만 더하고 그 밖의 기존 표 · 함수는 건드리지 않는다", () => {
    const sql = strip(readFileSync(FILES[2], "utf8"));
    expect([...sql.matchAll(/\balter\s+table\s+(\S+)\s+(\w+)/gi)].map(m => `${m[1]} ${m[2]}`)).toEqual([
      "public.mirror_profiles add", "public.mirror_guest_drafts enable", "public.mirror_guest_answers enable",
    ]);
    expect(sql).toMatch(/alter table public\.mirror_profiles add column person_seed text check \(person_seed is null or /);
  });
  it("묶음 무효(MAIN-03 9): 답 표에 voided 칸(기본 false — 쌓인 답은 그대로 센다) 하나 · 새 함수 v2만 만들고 service_role만 부른다", () => {
    const raw = readFileSync(FILES[3], "utf8"), sql = strip(raw);
    expect([...sql.matchAll(/\balter\s+table\s+(\S+)\s+(\w+)/gi)].map(m => `${m[1]} ${m[2]}`)).toEqual(["public.mirror_friend_answers add", "public.mirror_friend_sessions drop"]);
    expect(sql).toMatch(WIDEN_ROUND); // 묶음 25문항까지(FRIEND_ROUNDS 최대) — 옛 17 검사면 친구 시작이 저장에 실패한다
    expect(sql.match(/\bdrop\b/gi)).toHaveLength(1);
    expect(Math.max(...FRIEND_ROUNDS)).toBe(25);
    expect(sql).toMatch(/alter table public\.mirror_friend_answers add column voided boolean not null default false;/);
    expect([...sql.matchAll(/\bcreate\s+function\s+(\S+)/gi)].map(m => m[1])).toEqual(["public.mirror_owner_board_v2(p_owner"]);
    expect(raw).toMatch(/where a\.session_id = s\.id and not a\.voided\)/);
    expect(sql).toMatch(/revoke all on function public\.mirror_owner_board_v2\(uuid\) from public, anon, authenticated;/);
    expect(sql).toMatch(/grant execute on function public\.mirror_owner_board_v2\(uuid\) to service_role;/);
  });
});
