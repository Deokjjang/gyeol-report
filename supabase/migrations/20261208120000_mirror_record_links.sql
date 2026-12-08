-- 「남이 본 나」 기록 링크(REDESIGN-01 23.1, 2026-12-08). 로컬만 적용 — 운영 적용은 배포 체크리스트(PROGRESS-v2 16.5)에서.
--  주인이 기록 오른쪽 위 공유 단추를 처음 누를 때 서버가 추측할 수 없는 토큰을 한 번 만들고, 그 뒤로는 같은 링크다(켜고 끄기 없음).
--  기록은 /@아이디로는 열리지 않는다 — 이 토큰 주소(/rec/토큰)로만. 토큰 → 주인은 서버(service_role)만 푼다(report_share_links와 같은 방식).
--  브라우저는 이 표를 읽거나 쓰지 않는다: RLS를 켜고 anon · authenticated 권한을 주지 않는다.
--  탈퇴하면 함께 지워진다: mirror_withdraw가 mirror_profiles 행을 지울 때 on delete cascade(계정 삭제 → mirror_profiles cascade도 같음).
--  CREATE만 한다. mirror_core(20261127120000)의 표 · 함수는 바꾸지 않는다.
-- 되돌리기(출시 전): drop table if exists public.mirror_record_links;
begin;
set local lock_timeout = '5s';

create table public.mirror_record_links(
  user_id uuid primary key references public.mirror_profiles(user_id) on delete cascade,
  token text not null unique check (token ~ '^rl_[A-Za-z0-9_-]{32}$'),
  created_at timestamptz not null default now()
);

alter table public.mirror_record_links enable row level security;
revoke all on table public.mirror_record_links from public, anon, authenticated;
grant select, insert, delete on table public.mirror_record_links to service_role;

comment on table public.mirror_record_links is
  'Server-only opaque record-link capability (one per owner, stable, no on/off). Deleted with mirror_profiles on withdrawal.';

commit;
