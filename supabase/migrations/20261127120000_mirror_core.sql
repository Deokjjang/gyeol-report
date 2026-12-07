-- 「남이 본 나」 v2 데이터(2026-11-30, docs/mirror/SPEC.md). 운영에 적용된 적 없는 v1 두 파일을 v2 기준 한 파일로 다시 짰다(로컬만).
--  CREATE만 한다. 기존 테이블 · 함수는 ALTER/DROP 하지 않는다(새 mirror_ 테이블의 RLS 켜기만 ALTER).
--  브라우저는 이 테이블을 직접 읽거나 쓰지 않는다: RLS를 켜고 anon · authenticated 권한을 주지 않는다(서버 라우트의 service_role만).
--  답 레벨: 0~3 = 그 면 100% 쪽으로 기운 정도(점수 0 · 33 · 67 · 100). 친구 답의 null = 「잘 모르겠어요」.
--  문항 id = src/data/mirror/questions.ts의 「면-번호」(soc-1 … sense-5). 답마다 문항 버전을 저장한다.
--  이야기 · 공개 피드 · 마음 · 신고 테이블은 v2에 없다.
-- 되돌리기(출시 전, 데이터 없음):
--   drop function if exists public.mirror_save_profile(uuid,text,text,text,boolean), public.mirror_owner_board(uuid,integer),
--     public.mirror_new_attempt(uuid), public.mirror_issue_report(uuid,integer,text,integer,smallint,jsonb,jsonb), public.mirror_rate_hit(text,integer), public.mirror_withdraw(uuid);
--   drop table if exists public.mirror_report_issues, public.mirror_snapshots, public.mirror_friend_answers, public.mirror_session_voids, public.mirror_friend_sessions,
--     public.mirror_self_answers, public.mirror_attempts, public.mirror_devices, public.mirror_handoffs, public.mirror_rate_hits, public.mirror_retired_handles,
--     public.mirror_handle_history, public.mirror_profiles;
begin;
set local lock_timeout = '5s';

-- 프로필: 기존 계정과 같은 user_id. handle은 영문 소문자 · 숫자 · . · _ 3~20자(소문자로만 저장).
--  report_code: 보고서 머리의 「No. 7KQ4P」. 사람마다 고정, 무작위 5자리(0 · O · 1 · I 제외 32글자) — 가입 순서 · 가입자 수가 드러나지 않는다. receiving: 답 받기 스위치. share_*: 공유 카드 한마디 · 친구 수 스위치.
--  galaxy_seed: 내 은하 고정 랜덤. sky_seen_at: 하늘을 마지막으로 본 시각(그 뒤 온 은하만 도착 연출).
--  birth_*: 유료 연결부 2. 무료 가입에서는 받지 않아 비어 있고, 유료 구매 때 채운다.
create table public.mirror_profiles(
  user_id uuid primary key references auth.users(id) on delete cascade,
  report_code text not null unique check (report_code ~ '^[2-9A-HJ-NP-Z]{5}$'),
  display_name text not null check (char_length(display_name) between 2 and 10),
  handle text not null check (handle ~ '^[a-z0-9._]{3,20}$'),
  handle_changed_at timestamptz,
  mbti text check (mbti is null or mbti ~ '^[EI][SN][TF][JP]$'),
  age14_confirmed_at timestamptz not null,
  receiving boolean not null default true,
  share_line text check (share_line is null or char_length(share_line) between 1 and 20),
  share_show_count boolean not null default false,
  galaxy_seed bigint not null check (galaxy_seed between 0 and 4294967295),
  sky_seen_at timestamptz,
  birth_date date check (birth_date between date '1900-01-01' and date '2100-12-31'),
  birth_calendar text check (birth_calendar in ('solar', 'lunar', 'lunar_leap')),
  birth_time time,
  birth_time_unknown boolean,
  gender text check (gender in ('female', 'male')),
  birth_place text check (birth_place is null or char_length(birth_place) between 1 and 60),
  birth_place_unknown boolean,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (birth_calendar is null or birth_date is not null),
  check (birth_time is null or birth_time_unknown is not true)
);
create unique index mirror_profiles_handle_lower_key on public.mirror_profiles(lower(handle));

-- 예전 아이디: 다른 사람이 다시 쓸 수 없고, 옛 주소(/@옛아이디)는 지금 아이디로 연결한다.
create table public.mirror_handle_history(
  handle text primary key check (handle ~ '^[a-z0-9._]{3,20}$'),
  user_id uuid not null references auth.users(id) on delete cascade,
  retired_at timestamptz not null default now()
);
create index mirror_handle_history_user_idx on public.mirror_handle_history(user_id);

-- 탈퇴로 쓰인 아이디: 누구도 다시 쓰지 않는다(사용자 연결 없음).
create table public.mirror_retired_handles(
  handle text primary key check (handle ~ '^[a-z0-9._]{3,20}$'),
  retired_at timestamptz not null default now()
);

-- 내 측정 시도: 1 = 첫 측정, 다시 하기마다 +1. 화면에는 가장 큰 번호만 쓰고 이전 시도는 보관한다. words = 내 단어 3개(WORDS 번호).
create table public.mirror_attempts(
  user_id uuid not null references auth.users(id) on delete cascade,
  attempt_no integer not null check (attempt_no between 1 and 10000),
  started_at timestamptz not null default now(),
  main_completed_at timestamptz,
  words smallint[] check (words is null or (cardinality(words) = 3 and 0 <= all(words) and 39 >= all(words))),
  primary key (user_id, attempt_no)
);

-- 내 답 이력(시도 × 문항). 같은 시도 안에서 고쳐 누르면 덮어쓴다. 나만 아는 3면 답은 가장 최근 것을 쓴다.
create table public.mirror_self_answers(
  user_id uuid not null,
  attempt_no integer not null,
  question_id text not null check (question_id ~ '^[a-z]{2,6}-[1-5]$'),
  question_version smallint not null check (question_version between 1 and 999),
  level smallint not null check (level between 0 and 3),
  answered_at timestamptz not null default now(),
  primary key (user_id, attempt_no, question_id),
  foreign key (user_id, attempt_no) references public.mirror_attempts(user_id, attempt_no) on delete cascade
);

-- 친구 세션: 로그인 없이 링크로 답하는 한 사람(한 브라우저). 기기 토큰은 해시만 둔다. 로그인한 친구는 linked_user_id로 기기를 바꿔도 이어진다.
--  rounds: 끝낸 「한 번」 수(최대 5). ended_at: 「끝내기」 시각(하늘 도착 연출 기준). words: 친구가 고른 단어 3개. galaxy_seed: 이 친구 은하의 고정 랜덤.
--  round_ids: 서버가 지금 낸 한 번(17문항)의 문항 id. 친구 답은 이 문항 · 이미 받은 문항(← 고치기)만 받는다(감사 B1).
create table public.mirror_friend_sessions(
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  closeness smallint not null check (closeness between 1 and 3),
  device_hash text not null check (device_hash ~ '^[0-9a-f]{64}$'),
  linked_user_id uuid references auth.users(id) on delete set null,
  galaxy_seed bigint not null check (galaxy_seed between 0 and 4294967295),
  rounds smallint not null default 0 check (rounds between 0 and 5),
  words smallint[] check (words is null or (cardinality(words) = 3 and 0 <= all(words) and 39 >= all(words))),
  round_ids text[] check (round_ids is null or cardinality(round_ids) <= 17),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  updated_at timestamptz not null default now()
);
create index mirror_friend_sessions_owner_idx on public.mirror_friend_sessions(owner_id, started_at);
create unique index mirror_friend_sessions_device_key on public.mirror_friend_sessions(owner_id, device_hash);
create index mirror_friend_sessions_linked_idx on public.mirror_friend_sessions(linked_user_id) where linked_user_id is not null;

-- 친구 답: 한 세션에서 같은 문항은 한 번. level null = 잘 모르겠어요(점수에 안 넣고 다른 친구에게 다시 낸다).
create table public.mirror_friend_answers(
  session_id uuid not null references public.mirror_friend_sessions(id) on delete cascade,
  question_id text not null check (question_id ~ '^[a-z]{2,6}-[1-5]$'),
  question_version smallint not null check (question_version between 1 and 999),
  level smallint check (level between 0 and 3),
  answered_at timestamptz not null default now(),
  primary key (session_id, question_id)
);

-- 남용 방지(남에게 피해 가는 것만): 자동 응답처럼 너무 빠른 세션은 무효로 두고 계산에서 뺀다. 답을 저장할 때 표시하고, 다시 하기로 지우지 않는다(감사 B2).
create table public.mirror_session_voids(
  session_id uuid primary key references public.mirror_friend_sessions(id) on delete cascade,
  reason text not null check (reason in ('too_fast')),
  voided_at timestamptz not null default now()
);

-- 로그인한 채 쓴 기기(주인 기기 답 제외용).
create table public.mirror_devices(
  device_hash text not null check (device_hash ~ '^[0-9a-f]{64}$'),
  user_id uuid not null references auth.users(id) on delete cascade,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  primary key (device_hash, user_id)
);
create index mirror_devices_user_idx on public.mirror_devices(user_id);

-- 인앱 → 기본 브라우저로 넘어갈 때 쓰는 일회용 토큰(감사 F5 · R4): 해시만 둔다 · 한 번 쓰면 행을 지운다 · 짧은 만료 · 발급한 기기(해시)에 묶인다.
--  기기 쿠키를 다른 브라우저로 옮기지 않는다. 받는 브라우저가 다음에 로그인하면 발급한 기기(device_hash)를 그 계정의 기기로 남긴다(주인 기기 답 제외).
--  ip_key: 발급 요청 IP의 HMAC(서버 비밀값). 받는 요청 IP가 다르면 쓰지 못한다(같은 폰의 인앱 · 기본 브라우저는 같은 IP).
create table public.mirror_handoffs(
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  device_hash text not null check (device_hash ~ '^[0-9a-f]{64}$'),
  ip_key text check (ip_key ~ '^[0-9a-f]{32}$'),
  next_path text not null check (char_length(next_path) between 1 and 200 and (next_path = '/' or next_path ~ '^/[^/]')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index mirror_handoffs_expires_idx on public.mirror_handoffs(expires_at);

-- 폭주 제한 창.
create table public.mirror_rate_hits(
  key text not null check (key ~ '^[a-z]{2,10}:[a-z]{2,4}:[0-9a-f]{32}$'),
  window_start timestamptz not null,
  hits integer not null default 1 check (hits >= 1),
  primary key (key, window_start)
);
create index mirror_rate_hits_window_idx on public.mirror_rate_hits(window_start);

-- 측정 스냅샷(유료 연결부 1): src/lib/mirror/measure.ts의 MeasureSnapshot. 다시 하기 · 호 발행마다 새로 만들고 지우지 않는다.
create table public.mirror_snapshots(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  attempt_no integer not null,
  schema_version smallint not null check (schema_version between 1 and 99),
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  created_at timestamptz not null default now()
);
create index mirror_snapshots_user_idx on public.mirror_snapshots(user_id, created_at);

-- 결 보고서 호: 글은 호 단위로 고정. stage = 그 호를 낸 열림 단계(solo · words · domains · full). report = 그 호의 본문.
create table public.mirror_report_issues(
  owner_id uuid not null references auth.users(id) on delete cascade,
  issue_no integer not null check (issue_no between 1 and 100000),
  issued_at timestamptz not null default now(),
  snapshot_id uuid not null references public.mirror_snapshots(id),
  stage text not null check (stage in ('solo', 'words', 'domains', 'full')),
  report jsonb not null check (jsonb_typeof(report) = 'object'),
  primary key (owner_id, issue_no)
);

alter table public.mirror_profiles enable row level security;
alter table public.mirror_handle_history enable row level security;
alter table public.mirror_retired_handles enable row level security;
alter table public.mirror_attempts enable row level security;
alter table public.mirror_self_answers enable row level security;
alter table public.mirror_friend_sessions enable row level security;
alter table public.mirror_friend_answers enable row level security;
alter table public.mirror_session_voids enable row level security;
alter table public.mirror_devices enable row level security;
alter table public.mirror_handoffs enable row level security;
alter table public.mirror_rate_hits enable row level security;
alter table public.mirror_snapshots enable row level security;
alter table public.mirror_report_issues enable row level security;
revoke all on table public.mirror_profiles, public.mirror_handle_history, public.mirror_retired_handles, public.mirror_attempts, public.mirror_self_answers,
  public.mirror_friend_sessions, public.mirror_friend_answers, public.mirror_session_voids, public.mirror_devices, public.mirror_handoffs, public.mirror_rate_hits,
  public.mirror_snapshots, public.mirror_report_issues from public, anon, authenticated, service_role;
grant select, insert, update, delete on table public.mirror_profiles, public.mirror_attempts, public.mirror_self_answers, public.mirror_friend_sessions,
  public.mirror_friend_answers, public.mirror_session_voids, public.mirror_devices, public.mirror_handoffs, public.mirror_rate_hits to service_role;
grant select, insert, delete on table public.mirror_handle_history to service_role;
grant select, insert on table public.mirror_retired_handles to service_role;
grant select, insert, delete on table public.mirror_snapshots, public.mirror_report_issues to service_role;

-- 프로필 저장(처음 만들기 · 고치기). 아이디 중복 · 예전 아이디 · 탈퇴 아이디 · 30일 규칙을 한 트랜잭션에서 본다. 처음 만들 때 시도 1번과 은하 시드를 만든다.
-- 반환: {"ok":true} 또는 {"ok":false,"code":"HANDLE_TAKEN"|"HANDLE_COOLDOWN"|"AGE_REQUIRED"|"INPUT_INVALID","until":…}.
create function public.mirror_save_profile(p_user uuid, p_name text, p_handle text, p_mbti text, p_age14 boolean)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare cur public.mirror_profiles%rowtype; h text := lower(p_handle); code text; tries integer := 0;
  abc constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
begin
  if p_user is null or p_name is null or char_length(p_name) not between 2 and 10 or h is null or h !~ '^[a-z0-9._]{3,20}$'
    or (p_mbti is not null and p_mbti !~ '^[EI][SN][TF][JP]$') then
    return jsonb_build_object('ok', false, 'code', 'INPUT_INVALID');
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mirror_handle:' || h, 0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mirror_user:' || p_user::text, 0));
  if exists(select 1 from public.mirror_retired_handles x where x.handle = h)
    or exists(select 1 from public.mirror_handle_history x where x.handle = h and x.user_id <> p_user)
    or exists(select 1 from public.mirror_profiles x where lower(x.handle) = h and x.user_id <> p_user) then
    return jsonb_build_object('ok', false, 'code', 'HANDLE_TAKEN');
  end if;
  select * into cur from public.mirror_profiles where user_id = p_user for update;
  if not found then
    if p_age14 is distinct from true then return jsonb_build_object('ok', false, 'code', 'AGE_REQUIRED'); end if;
    loop
      code := '';
      for i in 1..5 loop code := code || substr(abc, 1 + floor(pg_catalog.random() * 32)::integer, 1); end loop;
      exit when not exists(select 1 from public.mirror_profiles x where x.report_code = code);
      tries := tries + 1;
      if tries > 20 then raise exception 'MIRROR_CODE_EXHAUSTED'; end if;
    end loop;
    insert into public.mirror_profiles(user_id, display_name, handle, mbti, age14_confirmed_at, galaxy_seed, report_code)
      values (p_user, p_name, h, p_mbti, now(), ('x' || substr(md5('mirror-galaxy:' || p_user::text), 1, 8))::bit(32)::bigint, code);
    insert into public.mirror_attempts(user_id, attempt_no) values (p_user, 1) on conflict do nothing;
    return jsonb_build_object('ok', true);
  end if;
  if cur.handle <> h then
    if cur.handle_changed_at is not null and cur.handle_changed_at > now() - interval '30 days' then
      return jsonb_build_object('ok', false, 'code', 'HANDLE_COOLDOWN', 'until', cur.handle_changed_at + interval '30 days');
    end if;
    insert into public.mirror_handle_history(handle, user_id) values (cur.handle, p_user) on conflict (handle) do nothing;
    delete from public.mirror_handle_history where handle = h and user_id = p_user;
  end if;
  update public.mirror_profiles set display_name = p_name, handle = h, mbti = p_mbti,
    handle_changed_at = case when cur.handle <> h then now() else cur.handle_changed_at end, updated_at = now()
    where user_id = p_user;
  return jsonb_build_object('ok', true);
exception when unique_violation then
  return jsonb_build_object('ok', false, 'code', 'HANDLE_TAKEN');
end;
$$;

-- 다시 하기: 새 시도 번호를 연다(이전 시도 · 답은 그대로). 이미 빈 시도가 열려 있으면 그 번호를 돌려준다.
create function public.mirror_new_attempt(p_user uuid)
returns integer language plpgsql security invoker set search_path = '' as $$
declare last public.mirror_attempts%rowtype;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mirror_user:' || p_user::text, 0));
  select * into last from public.mirror_attempts where user_id = p_user order by attempt_no desc limit 1;
  if not found then raise exception 'MIRROR_NO_PROFILE'; end if;
  if last.main_completed_at is null and not exists(select 1 from public.mirror_self_answers a where a.user_id = p_user and a.attempt_no = last.attempt_no) then
    return last.attempt_no;
  end if;
  insert into public.mirror_attempts(user_id, attempt_no) values (p_user, last.attempt_no + 1);
  return last.attempt_no + 1;
end;
$$;

-- 주인 기록 한 번에 읽기: 친구 세션(주인 기기 · 무효 여부) · 답 · 단어. 서버만 부르고, 화면에는 계산한 값만 보낸다(익명).
--  무효 = 표시된 세션 또는 실제 답(잘 모르겠어요 제외) 17개가 p_fast_ms 안에 몰린 세션(끝내기를 안 불러도 집계에서 빠진다, 감사 B2).
create function public.mirror_owner_board(p_owner uuid, p_fast_ms integer) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', s.id, 'closeness', s.closeness, 'galaxySeed', s.galaxy_seed, 'rounds', s.rounds, 'words', s.words,
      'startedAt', s.started_at, 'endedAt', s.ended_at,
      'ownerDevice', s.linked_user_id is not distinct from p_owner
        or exists(select 1 from public.mirror_devices d where d.device_hash = s.device_hash and d.user_id = p_owner),
      'void', exists(select 1 from public.mirror_session_voids v where v.session_id = s.id)
        or exists(select 1 from (select a.answered_at - lag(a.answered_at, 16) over (order by a.answered_at) as span
          from public.mirror_friend_answers a where a.session_id = s.id and a.level is not null) w where w.span < p_fast_ms * interval '1 millisecond'),
      'answers', coalesce((select jsonb_agg(jsonb_build_array(a.question_id, a.question_version, a.level) order by a.answered_at, a.question_id)
        from public.mirror_friend_answers a where a.session_id = s.id), '[]'::jsonb))
    order by s.started_at, s.id), '[]'::jsonb)
  from public.mirror_friend_sessions s where s.owner_id = p_owner;
$$;

-- 호 발행: 번호는 1부터 차례로(동시 발행 막음). 측정 스냅샷도 같은 트랜잭션에서 만든다(번호 경쟁에서 진 요청은 스냅샷을 남기지 않는다, 감사 F4).
--  언제 낼지(1호 즉시 · 단계를 넘을 때 · 새 답이 있을 때 주 1회)는 서버의 순수 함수가 정한다.
create function public.mirror_issue_report(p_owner uuid, p_issue_no integer, p_stage text, p_attempt integer, p_schema smallint, p_snapshot jsonb, p_report jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare last_no integer; snap uuid;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mirror_issue:' || p_owner::text, 0));
  select max(issue_no) into last_no from public.mirror_report_issues where owner_id = p_owner;
  if p_issue_no <> coalesce(last_no, 0) + 1 then return jsonb_build_object('ok', false, 'code', 'CONFLICT'); end if;
  insert into public.mirror_snapshots(user_id, attempt_no, schema_version, data) values (p_owner, p_attempt, p_schema, p_snapshot) returning id into snap;
  insert into public.mirror_report_issues(owner_id, issue_no, snapshot_id, stage, report) values (p_owner, p_issue_no, snap, p_stage, p_report);
  return jsonb_build_object('ok', true, 'issueNo', p_issue_no, 'snapshotId', snap);
end;
$$;

create function public.mirror_rate_hit(p_key text, p_window_seconds integer)
returns integer language plpgsql security invoker set search_path = '' as $$
declare w timestamptz; n integer;
begin
  if p_window_seconds is null or p_window_seconds not between 10 and 86400 then raise exception 'MIRROR_RATE_WINDOW'; end if;
  -- 칸은 한국 시간(UTC+9, 32400초)으로 자른다: 하루(86400) 칸은 한국 자정에 바뀐다(R7 22.8-9). 32400을 나누는 칸(1시간 · 10분 …)은 UTC로 자른 것과 같다.
  w := pg_catalog.to_timestamp(floor((extract(epoch from now()) + 32400) / p_window_seconds) * p_window_seconds - 32400);
  if pg_catalog.random() < 0.02 then delete from public.mirror_rate_hits where window_start < now() - interval '1 day'; end if;
  insert into public.mirror_rate_hits(key, window_start) values (p_key, w)
    on conflict (key, window_start) do update set hits = public.mirror_rate_hits.hits + 1 returning hits into n;
  return n;
end;
$$;

-- 탈퇴(「남이 본 나」만): 내 답 · 친구 답 · 단어 · 보고서 · 스냅샷 · 프로필을 지우고, 쓰던 아이디는 누구도 다시 쓰지 않게 남긴다.
--  계정(auth.users) · 구매한 책 · 주문은 건드리지 않는다(구매 기록 보관은 유료 설계에서 정한다). 내가 남의 링크에 남긴 친구 답은 익명이라 연결만 끊는다.
create function public.mirror_withdraw(p_user uuid)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare cur public.mirror_profiles%rowtype;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mirror_user:' || p_user::text, 0));
  select * into cur from public.mirror_profiles where user_id = p_user for update;
  if not found then return jsonb_build_object('ok', true, 'existed', false); end if;
  insert into public.mirror_retired_handles(handle) values (cur.handle) on conflict do nothing;
  insert into public.mirror_retired_handles(handle) select h.handle from public.mirror_handle_history h where h.user_id = p_user on conflict do nothing;
  delete from public.mirror_report_issues where owner_id = p_user;
  delete from public.mirror_snapshots where user_id = p_user;
  delete from public.mirror_friend_sessions where owner_id = p_user;
  update public.mirror_friend_sessions set linked_user_id = null where linked_user_id = p_user;
  delete from public.mirror_attempts where user_id = p_user;
  delete from public.mirror_devices where user_id = p_user;
  delete from public.mirror_handle_history where user_id = p_user;
  delete from public.mirror_profiles where user_id = p_user;
  return jsonb_build_object('ok', true, 'existed', true);
end;
$$;

revoke all on function public.mirror_save_profile(uuid,text,text,text,boolean), public.mirror_new_attempt(uuid), public.mirror_owner_board(uuid,integer),
  public.mirror_issue_report(uuid,integer,text,integer,smallint,jsonb,jsonb), public.mirror_rate_hit(text,integer), public.mirror_withdraw(uuid)
  from public, anon, authenticated;
grant execute on function public.mirror_save_profile(uuid,text,text,text,boolean), public.mirror_new_attempt(uuid), public.mirror_owner_board(uuid,integer),
  public.mirror_issue_report(uuid,integer,text,integer,smallint,jsonb,jsonb), public.mirror_rate_hit(text,integer), public.mirror_withdraw(uuid)
  to service_role;

commit;
