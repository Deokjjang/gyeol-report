-- 「남이 본 나」 로그인 전 답 보관(REDESIGN-01 24.3, 2026-12-08). 로컬만 적용 — 운영 적용은 배포 체크리스트(PROGRESS-v2 16.5)에서, 기록 링크(20261208120000) 뒤.
--  광고로 처음 온 사람은 로그인 없이 85문항 · 단어 · 15문항을 답한다. 답은 익명 표시(기기 쿠키의 해시 — mirror_devices · 친구 세션과 같은 값)에 묶어 서버에 임시로 둔다.
--  마지막으로 답한 때(updated_at)부터 7일 안에 로그인하지 않으면 지운다: 읽을 때 7일이 지난 것은 없는 것으로 보고, 하루 한 번 정리(mirrorCleanup)가 행을 지운다.
--  인앱 → 기본 브라우저: 넘김 토큰(mirror_handoffs)을 받을 때 mirror_guest_move가 받는 브라우저의 기기 해시로 옮긴다(덕짱 답 12-08 — IP가 달라도 답만 옮김).
--  로그인하면 mirror_guest_claim이 계정에 붙인다: 끝낸 측정이 없는 계정 = 지금 시도에(은하 · 이름 씨앗도 로그인 전과 같게), 끝낸 측정이 있는 계정 = 새 시도(다시 하기, mirror_new_attempt와 같은 규칙).
--  mirror_profiles.person_seed: 질문 · 보기 순서와 이름 구절 씨앗. null = 지금처럼 계정 id에서 만든 값(api.ts personSeed). 로그인 전 측정을 붙인 새 계정만 그 씨앗을 둔다.
--  브라우저는 이 표를 읽거나 쓰지 않는다: RLS를 켜고 anon · authenticated 권한을 주지 않는다. 계정과 묶이지 않아 탈퇴(mirror_withdraw)와는 상관없다(붙인 뒤에는 계정 행).
--  CREATE(+ mirror_profiles에 빈 칸 하나)만 한다. mirror_core(20261127120000)의 표 · 함수는 바꾸지 않는다.
-- 되돌리기(출시 전): drop function if exists public.mirror_guest_claim(uuid,text,integer), public.mirror_guest_move(text,text);
--   drop table if exists public.mirror_guest_answers, public.mirror_guest_drafts; alter table public.mirror_profiles drop column if exists person_seed;
begin;
set local lock_timeout = '5s';

create table public.mirror_guest_drafts(
  device_hash text primary key check (device_hash ~ '^[0-9a-f]{64}$'),
  person_seed text not null check (person_seed ~ '^[0-9a-z]{1,8}$'),
  galaxy_seed bigint not null check (galaxy_seed between 0 and 4294967295),
  main_completed_at timestamptz,
  words smallint[] check (words is null or (cardinality(words) = 3 and 0 <= all(words) and 39 >= all(words))),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index mirror_guest_drafts_updated_idx on public.mirror_guest_drafts(updated_at);

create table public.mirror_guest_answers(
  device_hash text not null references public.mirror_guest_drafts(device_hash) on delete cascade on update cascade,
  question_id text not null check (question_id ~ '^[a-z]{2,6}-[1-5]$'),
  question_version smallint not null check (question_version between 1 and 999),
  level smallint not null check (level between 0 and 3),
  answered_at timestamptz not null default now(),
  primary key (device_hash, question_id)
);

alter table public.mirror_profiles add column person_seed text check (person_seed is null or person_seed ~ '^[0-9a-z]{1,8}$');

-- 넘김(인앱 → 기본 브라우저): 보낸 기기의 로그인 전 답을 받는 기기로. 받는 기기에 이미 있던 로그인 전 답은 지운다(지금 넘어온 쪽이 이어 가던 것).
create function public.mirror_guest_move(p_from text, p_to text)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if p_from is null or p_to is null or p_from = p_to then return false; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mirror_guest:' || least(p_from, p_to), 0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mirror_guest:' || greatest(p_from, p_to), 0));
  if not exists(select 1 from public.mirror_guest_drafts d where d.device_hash = p_from) then return false; end if;
  delete from public.mirror_guest_drafts where device_hash = p_to;
  update public.mirror_guest_drafts set device_hash = p_to where device_hash = p_from;
  return true;
end;
$$;

-- 로그인 뒤 붙이기(한 트랜잭션): 프로필(첫 시도)이 있어야 한다. 붙이면 로그인 전 답 행은 지운다. p_ttl_seconds가 지난 답은 붙이지 않고 지운다.
create function public.mirror_guest_claim(p_user uuid, p_device text, p_ttl_seconds integer)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare d public.mirror_guest_drafts%rowtype; last public.mirror_attempts%rowtype; target integer; fresh boolean;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mirror_user:' || p_user::text, 0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mirror_guest:' || p_device, 0));
  select * into d from public.mirror_guest_drafts where device_hash = p_device for update;
  if not found then return jsonb_build_object('ok', true, 'claimed', false); end if;
  if d.updated_at < now() - pg_catalog.make_interval(secs => p_ttl_seconds)
    or not exists(select 1 from public.mirror_guest_answers a where a.device_hash = p_device) then
    delete from public.mirror_guest_drafts where device_hash = p_device;
    return jsonb_build_object('ok', true, 'claimed', false);
  end if;
  select * into last from public.mirror_attempts where user_id = p_user order by attempt_no desc limit 1;
  if not found then return jsonb_build_object('ok', false, 'code', 'NO_PROFILE'); end if;
  fresh := not exists(select 1 from public.mirror_attempts x where x.user_id = p_user and x.main_completed_at is not null);
  if last.main_completed_at is null then
    target := last.attempt_no;
  else
    target := last.attempt_no + 1;
    insert into public.mirror_attempts(user_id, attempt_no) values (p_user, target);
  end if;
  insert into public.mirror_self_answers(user_id, attempt_no, question_id, question_version, level, answered_at)
    select p_user, target, a.question_id, a.question_version, a.level, a.answered_at from public.mirror_guest_answers a where a.device_hash = p_device
    on conflict (user_id, attempt_no, question_id) do update set question_version = excluded.question_version, level = excluded.level, answered_at = excluded.answered_at;
  if d.main_completed_at is not null then
    update public.mirror_attempts set main_completed_at = coalesce(main_completed_at, d.main_completed_at), words = coalesce(d.words, words)
      where user_id = p_user and attempt_no = target;
  end if;
  if fresh then
    update public.mirror_profiles set galaxy_seed = d.galaxy_seed, person_seed = d.person_seed, updated_at = now() where user_id = p_user;
  end if;
  delete from public.mirror_guest_drafts where device_hash = p_device;
  return jsonb_build_object('ok', true, 'claimed', true, 'attempt', target, 'fresh', fresh, 'main', d.main_completed_at is not null, 'words', d.words is not null);
end;
$$;

alter table public.mirror_guest_drafts enable row level security;
alter table public.mirror_guest_answers enable row level security;
revoke all on table public.mirror_guest_drafts, public.mirror_guest_answers from public, anon, authenticated;
grant select, insert, update, delete on table public.mirror_guest_drafts, public.mirror_guest_answers to service_role;
revoke all on function public.mirror_guest_move(text,text), public.mirror_guest_claim(uuid,text,integer) from public, anon, authenticated;
grant execute on function public.mirror_guest_move(text,text), public.mirror_guest_claim(uuid,text,integer) to service_role;

comment on table public.mirror_guest_drafts is
  'Pre-login self measurement (anonymous device hash only). Deleted 7 days after the last answer unless claimed by a login (REDESIGN-01 24.3).';
comment on column public.mirror_profiles.person_seed is
  'Question/option order and name-phrase seed carried over from a pre-login measurement; null = derived from user id.';

commit;
