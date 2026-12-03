-- 되돌림 사본: 20261204100000_paid_v1_core.sql 적용 전의 report_access_by_version(원문 20261105120000_v5_final3_tickets_reading.sql:83-92).
-- 이 파일을 실행하면 v5만 처음 발행 때 기한 없음이 된다(paid-v1 새 발행은 90일). 이미 발행된 책의 기한은 바뀌지 않는다.
begin;
set local lock_timeout='5s';
create or replace function public.report_access_by_version() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.published_at is not null and new.snapshot_json->>'productVersion'='v5' and (tg_op='INSERT' or old.published_at is null) then
    new.expires_at:='infinity';
  elsif new.expires_at='infinity'::timestamptz and (tg_op='INSERT' or old.expires_at is distinct from 'infinity'::timestamptz) then
    raise exception using errcode='23514', message='REPORT_ACCESS_VERSION_REQUIRED';
  end if;
  return new;
end $$;
revoke all on function public.report_access_by_version() from public, anon, authenticated;
commit;
