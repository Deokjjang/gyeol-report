// 명령 3 D8-5: 운영에 올릴 「남이 본 나」 migration(v2, 한 파일)이 CREATE만인지(기존 표 · 함수를 바꾸거나 지우지 않는지) 자동 확인.
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FACETS, questionsOf, TEST_IDS, firstRoundSize } from "../../../src/data/mirror/questions";
import { WORD_LIST } from "../../../src/data/mirror/names";
import { PHOTO_RULES, ZOOM_MAX } from "../../../src/lib/mirror/card";
import { LINE_MAX } from "../../../src/lib/mirror/profileRules";

// R8 23.1: 기록 링크는 새 파일(mirror_core는 바꾸지 않는다) — 같은 CREATE만 규칙. R9 24.3: 로그인 전 답도 새 파일(mirror_profiles에는 빈 칸 하나만 더함).
// MAIN-03 9: 너무 빠른 답을 묶음 단위로 — 답 표에 빈 칸 하나 + 새 읽기 함수(옛 mirror_owner_board는 그대로).
const FILES = ["supabase/migrations/20261127120000_mirror_core.sql", "supabase/migrations/20261208120000_mirror_record_links.sql", "supabase/migrations/20261208140000_mirror_guest_drafts.sql",
  "supabase/migrations/20261211120000_mirror_round_voids.sql", "supabase/migrations/20261212120000_mirror_measure01.sql", "supabase/migrations/20261212140000_mirror_share_cards.sql"];
const strip = (sql: string) => sql.replace(/--.*$/gm, "").replace(/\$\$[\s\S]*?\$\$/g, "$$ body $$");
// MAIN-03 8: 친구 묶음 20 · 25 — round_ids 검사(<= 17)를 같은 이름으로 25까지 넓히는 한 문장만 drop을 허용한다(데이터는 그대로).
const WIDEN_ROUND = /alter table public\.mirror_friend_sessions\s+drop constraint mirror_friend_sessions_round_ids_check,\s+add constraint mirror_friend_sessions_round_ids_check check \(round_ids is null or cardinality\(round_ids\) <= 25\);/;
// MEASURE-01: 같은 이름 검사를 넓히는 문장만 drop을 허용한다(문항 1~8 · 단어 3/6/9개 0~46 · 한 번 32문항 — 데이터는 그대로). 넓히기만: 옛 값은 모두 새 검사도 통과한다.
const WIDEN_QID = (t: string) => new RegExp(`alter table public\\.${t}\\s+drop constraint ${t}_question_id_check,\\s+add constraint ${t}_question_id_check check \\(question_id ~ '\\^\\[a-z\\]\\{2,6\\}-\\[1-8\\]\\$'\\);`);
const WIDEN_WORDS = (t: string) => new RegExp(`alter table public\\.${t}\\s+drop constraint ${t}_words_check,\\s+add constraint ${t}_words_check check \\(words is null or \\(cardinality\\(words\\) in \\(3, 6, 9\\) and 0 <= all\\(words\\) and 46 >= all\\(words\\)\\)\\);`);
const WIDEN_ROUND32 = /alter table public\.mirror_friend_sessions\s+drop constraint mirror_friend_sessions_round_ids_check,\s+add constraint mirror_friend_sessions_round_ids_check check \(round_ids is null or cardinality\(round_ids\) <= 32\);/;
const WIDEN_M01 = [...["mirror_self_answers", "mirror_friend_answers", "mirror_guest_answers"].map(WIDEN_QID), ...["mirror_attempts", "mirror_friend_sessions", "mirror_guest_drafts"].map(WIDEN_WORDS), WIDEN_ROUND32];
// MAIN-06: 공유 카드 사진 저장소 — Supabase 저장소 표에 새 저장소 행 하나(이미 있으면 그대로) · 그 저장소만 막는 정책 하나. 이 두 문장만 허용한다.
const STORAGE_BUCKET = /insert into storage\.buckets \(id, name, public, file_size_limit, allowed_mime_types\)\s+values \('mirror-share-photos', 'mirror-share-photos', false, 2097152, array\['image\/jpeg'\]\)\s+on conflict \(id\) do nothing;/;
const STORAGE_POLICY = /create policy mirror_share_photos_server_only on storage\.objects as restrictive for all to anon, authenticated\s+using \(bucket_id <> 'mirror-share-photos'\) with check \(bucket_id <> 'mirror-share-photos'\);/;

describe("「남이 본 나」 migration — CREATE만", () => {
  it("이 기능의 migration은 이 여섯뿐이다(v2 한 파일 + 기록 링크 + 로그인 전 답 + 묶음 무효 + 테스트 넷 + 공유 카드)", () => {
    expect(readdirSync("supabase/migrations").filter(f => /mirror/.test(f)).sort()).toEqual(FILES.map(f => f.split("/").pop()).sort());
  });
  for (const file of FILES) it(`${file.split("/").pop()}: 새로 만드는 문장(create · RLS · 권한 · 주석)만`, () => {
    const sql = [...WIDEN_M01, STORAGE_BUCKET, STORAGE_POLICY].reduce((x, re) => x.replace(re, ""), strip(readFileSync(file, "utf8")).replace(WIDEN_ROUND, ""));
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
    expect(sql).toMatch(WIDEN_ROUND); // 묶음 25문항까지(MAIN-03 당시 최대) — 옛 17 검사면 친구 시작이 저장에 실패한다. MEASURE-01에서 32로 다시 넓힌다(아래).
    expect(sql.match(/\bdrop\b/gi)).toHaveLength(1);
    expect(sql).toMatch(/alter table public\.mirror_friend_answers add column voided boolean not null default false;/);
    expect([...sql.matchAll(/\bcreate\s+function\s+(\S+)/gi)].map(m => m[1])).toEqual(["public.mirror_owner_board_v2(p_owner"]);
    expect(raw).toMatch(/where a\.session_id = s\.id and not a\.voided\)/);
    expect(sql).toMatch(/revoke all on function public\.mirror_owner_board_v2\(uuid\) from public, anon, authenticated;/);
    expect(sql).toMatch(/grant execute on function public\.mirror_owner_board_v2\(uuid\) to service_role;/);
  });
  it("테스트 넷(MEASURE-01): 검사 7개를 같은 이름으로 넓히고 mirror_profiles에 빈 칸 하나(share_test 1~3, null 허용)만 더한다 — 앱 값과 맞는다", () => {
    const sql = strip(readFileSync(FILES[4], "utf8"));
    expect([...sql.matchAll(/\balter\s+table\s+(\S+)\s+(\w+)/gi)].map(m => `${m[1]} ${m[2]}`)).toEqual([
      "public.mirror_self_answers drop", "public.mirror_friend_answers drop", "public.mirror_guest_answers drop",
      "public.mirror_attempts drop", "public.mirror_friend_sessions drop", "public.mirror_guest_drafts drop", "public.mirror_friend_sessions drop", "public.mirror_profiles add",
    ]);
    for (const re of WIDEN_M01) expect(sql).toMatch(re);
    expect(sql.match(/\bdrop\b/gi)).toHaveLength(WIDEN_M01.length);
    expect(sql).toMatch(/alter table public\.mirror_profiles add column share_test smallint check \(share_test is null or share_test between 1 and 3\);/);
    // 앱 값: 성향마다 최대 8문항(id 끝 1~8) · 성향 id 2~6자 · 단어 번호 0~46 · 친구 첫 묶음 최대 32.
    expect(Math.max(...FACETS.map(f => questionsOf(f.id).length))).toBe(8);
    expect(FACETS.every(f => /^[a-z]{2,6}$/.test(f.id))).toBe(true);
    expect(WORD_LIST.length - 1).toBe(46);
    expect(Math.max(...TEST_IDS.map(firstRoundSize))).toBe(32);
  });
  it("공유 카드(MAIN-06): 새 표 하나(기존 표 · 함수는 그대로) · 비공개 저장소(2MB · JPEG) · 브라우저 역할 막는 정책 — 앱 값과 맞는다", () => {
    const sql = strip(readFileSync(FILES[5], "utf8"));
    expect([...sql.matchAll(/\balter\s+table\s+(\S+)\s+(\w+)/gi)].map(m => `${m[1]} ${m[2]}`)).toEqual(["public.mirror_share_cards enable"]);
    expect([...sql.matchAll(/\bcreate\s+table\s+(\S+?)\(/gi)].map(m => m[1])).toEqual(["public.mirror_share_cards"]);
    expect(sql).toMatch(STORAGE_BUCKET); expect(sql).toMatch(STORAGE_POLICY);
    expect(sql.match(/\binsert\s+into\b/gi)).toHaveLength(1);
    expect(sql).not.toMatch(/\bdrop\b/i);
    expect(sql).toMatch(/references public\.mirror_profiles\(user_id\) on delete cascade/);
    expect(sql).toMatch(/revoke all on table public\.mirror_share_cards from public, anon, authenticated;/);
    expect(sql).toMatch(/char_length\(line\) between 1 and 20/);
    expect(sql).toMatch(/crop_zoom between 1 and 4/);
    expect(LINE_MAX).toBe(20); expect(ZOOM_MAX).toBe(4); expect(PHOTO_RULES.serverMax).toBe(2097152);
  });
});
