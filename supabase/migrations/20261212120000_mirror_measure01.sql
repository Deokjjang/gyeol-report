-- MEASURE-01(무료 테스트 넷): 저장 칸 검사만 새 문항 · 단어 · 묶음 크기에 맞게 넓히고, 마지막으로 공유한 테스트 칸 하나를 더한다. 데이터는 바꾸지 않는다.
--  1) 문항 번호: 성향마다 8문항(① · ②) — question_id 끝 숫자 1~5 → 1~8. 새 성향 id(clash · strict · gaze)는 옛 글자 규칙(소문자 2~6자) 안.
--     내 답(mirror_self_answers) · 친구 답(mirror_friend_answers) · 로그인 전 답(mirror_guest_answers) 셋.
--  2) 단어: 테스트마다 3개(① · ② · ③ 각 묶음) — 3개만 → 3 · 6 · 9개, 번호 0~39 → 0~46(새 단어 7개 — names.ts WORDS_ADDED).
--     내 시도(mirror_attempts) · 친구 세션(mirror_friend_sessions) · 로그인 전 묶음(mirror_guest_drafts) 셋.
--  3) 친구 한 번(round_ids): ① 첫 묶음 4성향 × 8 = 32문항 — 25 → 32.
--  4) mirror_profiles.share_test: 주인이 마지막으로 공유한 테스트(1 · 2 · 3). 비어 있으면 /@아이디는 ①(주인이 끝낸 것 중 첫 테스트).
-- 되돌리기: 새 칸을 비운 뒤(share_test) 검사를 옛 값으로 다시 두려면, 먼저 넓어진 값(6 · 7 · 8번 문항 답, 단어 6 · 9개 · 40번 넘는 단어, 26문항 넘는 round_ids)을 지워야 한다.
-- 적용 순서: 20261211120000_mirror_round_voids 다음. 이 파일이 운영에 먼저 들어가야 앱(store가 share_test를 읽는다)을 배포할 수 있다.
-- 검사마다 같은 이름으로 drop + add 한 문장(사이에 검사가 빠지는 순간이 없다). 넓히기만이라 이미 있는 행은 모두 새 검사를 통과한다.
begin;
set local lock_timeout = '5s';

alter table public.mirror_self_answers
  drop constraint mirror_self_answers_question_id_check,
  add constraint mirror_self_answers_question_id_check check (question_id ~ '^[a-z]{2,6}-[1-8]$');
alter table public.mirror_friend_answers
  drop constraint mirror_friend_answers_question_id_check,
  add constraint mirror_friend_answers_question_id_check check (question_id ~ '^[a-z]{2,6}-[1-8]$');
alter table public.mirror_guest_answers
  drop constraint mirror_guest_answers_question_id_check,
  add constraint mirror_guest_answers_question_id_check check (question_id ~ '^[a-z]{2,6}-[1-8]$');

alter table public.mirror_attempts
  drop constraint mirror_attempts_words_check,
  add constraint mirror_attempts_words_check check (words is null or (cardinality(words) in (3, 6, 9) and 0 <= all(words) and 46 >= all(words)));
alter table public.mirror_friend_sessions
  drop constraint mirror_friend_sessions_words_check,
  add constraint mirror_friend_sessions_words_check check (words is null or (cardinality(words) in (3, 6, 9) and 0 <= all(words) and 46 >= all(words)));
alter table public.mirror_guest_drafts
  drop constraint mirror_guest_drafts_words_check,
  add constraint mirror_guest_drafts_words_check check (words is null or (cardinality(words) in (3, 6, 9) and 0 <= all(words) and 46 >= all(words)));

alter table public.mirror_friend_sessions
  drop constraint mirror_friend_sessions_round_ids_check,
  add constraint mirror_friend_sessions_round_ids_check check (round_ids is null or cardinality(round_ids) <= 32);

alter table public.mirror_profiles add column share_test smallint check (share_test is null or share_test between 1 and 3);
comment on column public.mirror_profiles.share_test is 'MEASURE-01: 마지막으로 공유한 친구 테스트(1 · 2 · 3). /@아이디(번호 없음)가 여는 테스트.';

commit;
