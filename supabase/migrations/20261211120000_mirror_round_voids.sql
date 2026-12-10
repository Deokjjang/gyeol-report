-- 「남이 본 나」 너무 빠른 답을 묶음 단위로(MAIN-03 9, 2026-12-10). 파일만 — 운영 적용은 배포 체크리스트에서 20261210120000 다음에.
--  예전: 실제 답 17개가 8초(p_fast_ms) 안에 몰리면 그 세션 전체를 무효(mirror_owner_board의 17개 창 + mirror_session_voids 표시).
--  지금: 친구 묶음(20 · 20 · 20 · 25)마다 문항당 평균 0.5초 미만이면 그 묶음만 무효. 판정은 서버(friend-finish)가 저장할 때 하고, 답 행에 voided = true로 남긴다.
--  CREATE만(launchMigrations 시험): 기존 표에는 빈 칸 하나(mirror_friend_answers.voided, 기본 false — 쌓인 행은 그대로 센다)만 더하고,
--   읽기는 새 함수 mirror_owner_board_v2(무효 묶음의 답을 뺀다 · 17개 창 없음 · 예전 세션 무효 표시는 그대로)로. 옛 mirror_owner_board는 건드리지 않는다.
--  적용 순서와 상관없이 안전하다: 서버는 v2가 없으면 옛 함수를 p_fast_ms = 0(17개 창 끔)으로 부르고, 정상 묶음은 voided 칸 없이 저장한다
--   (무효 묶음만 voided를 쓴다 — 이 파일 전에는 그 저장이 실패해 503, 친구가 다시 보내면 된다).
-- 되돌리기: drop function if exists public.mirror_owner_board_v2(uuid); alter table public.mirror_friend_answers drop column if exists voided;
begin;
set local lock_timeout = '5s';

alter table public.mirror_friend_answers add column voided boolean not null default false;

create function public.mirror_owner_board_v2(p_owner uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', s.id, 'closeness', s.closeness, 'galaxySeed', s.galaxy_seed, 'rounds', s.rounds, 'words', s.words,
      'startedAt', s.started_at, 'endedAt', s.ended_at,
      'ownerDevice', s.linked_user_id is not distinct from p_owner
        or exists(select 1 from public.mirror_devices d where d.device_hash = s.device_hash and d.user_id = p_owner),
      'void', exists(select 1 from public.mirror_session_voids v where v.session_id = s.id),
      'answers', coalesce((select jsonb_agg(jsonb_build_array(a.question_id, a.question_version, a.level) order by a.answered_at, a.question_id)
        from public.mirror_friend_answers a where a.session_id = s.id and not a.voided), '[]'::jsonb))
    order by s.started_at, s.id), '[]'::jsonb)
  from public.mirror_friend_sessions s where s.owner_id = p_owner;
$$;

revoke all on function public.mirror_owner_board_v2(uuid) from public, anon, authenticated;
grant execute on function public.mirror_owner_board_v2(uuid) to service_role;

commit;
