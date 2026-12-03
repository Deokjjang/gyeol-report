-- paid v1 P-3(2026-12-04, P3-design 3절 · P3 답): 궁합 초대 표 + 초대 RPC + 열람 기한 트리거(paid-v1도 기한 없음).
-- 적용: 로컬 Supabase만(scripts/dev/v5-db.ts 흐름). 운영 적용은 P-7. 이름에 mirror를 넣지 않는다(mirror/02 launchMigrations 시험).
-- 기존 표의 칸 · 제약은 바꾸지 않는다. 바뀌는 기존 함수는 report_access_by_version 1개(v5 동작 같음).
begin;
set local lock_timeout='5s';

-- 1. 궁합 초대(결정 2): 상대가 링크로 허락하면 상대 측정을 쓴다. 토큰 원문은 저장하지 않는다(sha256 16진 64자만).
create table public.paid_partner_invites(
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  inviter_id uuid not null references auth.users(id) on delete cascade,
  invitee_id uuid references auth.users(id) on delete cascade,
  relation text not null check (relation in ('love','marriage','parentChild','coworker','managerReport','businessPartner','friendship')),
  inviter_role text check (inviter_role in ('A','B')),
  status text not null default 'pending' check (status in ('pending','accepted','declined','revoked','expired','used')),
  -- 허락 때 고정한 상대 측정 스냅샷(mirror_snapshots.id — mirror 병합 뒤 FK). 쓰기 전에 RPC가 주인을 확인한다(표가 있을 때).
  invitee_snapshot_id uuid,
  -- 결제 준비가 묶은 주문(bind → used). 주문이 지워지면 비운다.
  used_order_id text references public.payment_orders(payment_order_id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz,
  decided_at timestamptz,
  check (status <> 'accepted' or (invitee_id is not null and invitee_snapshot_id is not null and accepted_at is not null)),
  check (status <> 'used' or (invitee_snapshot_id is not null and used_order_id is not null))
);
create index paid_partner_invites_inviter_idx on public.paid_partner_invites(inviter_id, created_at desc);
create index paid_partner_invites_invitee_idx on public.paid_partner_invites(invitee_id) where invitee_id is not null;
-- 정책 없음 = 브라우저 접근 0(코드베이스 관례). 서버(service_role)만 읽고 쓴다.
alter table public.paid_partner_invites enable row level security;
revoke all on public.paid_partner_invites from public, anon, authenticated;
grant select, insert, update on public.paid_partner_invites to service_role;

-- 초대 RPC. 상태: pending → accepted(상대 허락 · 스냅샷 고정) → used(결제 준비가 주문에 묶음). pending → declined · expired, pending · accepted → revoked.
-- 링크 기한(7일)은 묶기까지 전체에 건다: 기한이 지나면 허락한 초대도 묶지 않는다.
create function public.paid_invite(p_action text, p_data jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare
  v public.paid_partner_invites%rowtype;
  v_ok boolean;
  v_hash text := p_data->>'tokenHash';
begin
  if p_action = 'create' then
    if v_hash is null or v_hash !~ '^[0-9a-f]{64}$' then return jsonb_build_object('ok',false,'code','INVITE_TOKEN_INVALID'); end if;
    insert into public.paid_partner_invites(token_hash, inviter_id, relation, inviter_role)
      values(v_hash, (p_data->>'inviterId')::uuid, p_data->>'relation', nullif(p_data->>'inviterRole',''))
      returning * into v;
    return jsonb_build_object('ok',true,'inviteId',v.id,'expiresAt',v.expires_at);
  end if;

  if p_action in ('read','accept','decline') then
    select * into v from public.paid_partner_invites where token_hash = v_hash for update;
  else
    select * into v from public.paid_partner_invites where id = (p_data->>'inviteId')::uuid for update;
  end if;
  if not found then return jsonb_build_object('ok',false,'code','INVITE_NOT_FOUND'); end if;
  -- 기한: 아직 묶이지 않은 초대(pending · accepted)는 기한이 지나면 expired로 바꾼다.
  if v.status in ('pending','accepted') and v.expires_at <= now() then
    update public.paid_partner_invites set status='expired', decided_at=now() where id=v.id returning * into v;
  end if;

  if p_action = 'read' then
    -- 받는 사람 화면(링크): 상태 · 관계 · 역할 · 기한만. 사람 정보는 주지 않는다.
    return jsonb_build_object('ok',true,'inviteId',v.id,'status',v.status,'relation',v.relation,'inviterRole',v.inviter_role,'expiresAt',v.expires_at);
  elsif p_action = 'get' then
    -- 서버 전용(초대한 사람 화면 · 워커 확인).
    return jsonb_build_object('ok',true,'inviteId',v.id,'status',v.status,'inviterId',v.inviter_id,'inviteeId',v.invitee_id,'relation',v.relation,'inviterRole',v.inviter_role,
      'snapshotId',v.invitee_snapshot_id,'usedOrderId',v.used_order_id,'expiresAt',v.expires_at);
  elsif p_action = 'accept' then
    if v.status = 'accepted' and v.invitee_id = (p_data->>'inviteeId')::uuid and v.invitee_snapshot_id = (p_data->>'snapshotId')::uuid then
      return jsonb_build_object('ok',true,'inviteId',v.id,'status',v.status);
    end if;
    if v.status <> 'pending' then return jsonb_build_object('ok',false,'code', case when v.status='expired' then 'INVITE_EXPIRED' else 'INVITE_NOT_PENDING' end); end if;
    if v.inviter_id = (p_data->>'inviteeId')::uuid then return jsonb_build_object('ok',false,'code','INVITE_SELF'); end if;
    -- 측정 표가 있으면(무료 병합 뒤 · 로컬) 스냅샷 주인이 허락한 사람인지 본다.
    if to_regclass('public.mirror_snapshots') is not null then
      execute 'select exists(select 1 from public.mirror_snapshots where id=$1 and user_id=$2)' into v_ok using (p_data->>'snapshotId')::uuid, (p_data->>'inviteeId')::uuid;
      if not v_ok then return jsonb_build_object('ok',false,'code','INVITE_SNAPSHOT_INVALID'); end if;
    end if;
    update public.paid_partner_invites set status='accepted', invitee_id=(p_data->>'inviteeId')::uuid, invitee_snapshot_id=(p_data->>'snapshotId')::uuid,
      accepted_at=now(), decided_at=now() where id=v.id;
    return jsonb_build_object('ok',true,'inviteId',v.id,'status','accepted');
  elsif p_action = 'decline' then
    if v.status <> 'pending' then return jsonb_build_object('ok',false,'code','INVITE_NOT_PENDING'); end if;
    update public.paid_partner_invites set status='declined', invitee_id=(p_data->>'inviteeId')::uuid, decided_at=now() where id=v.id;
    return jsonb_build_object('ok',true,'inviteId',v.id,'status','declined');
  elsif p_action = 'revoke' then
    if v.inviter_id is distinct from (p_data->>'inviterId')::uuid then return jsonb_build_object('ok',false,'code','INVITE_NOT_FOUND'); end if;
    if v.status not in ('pending','accepted') then return jsonb_build_object('ok',false,'code','INVITE_NOT_REVOCABLE'); end if;
    update public.paid_partner_invites set status='revoked', decided_at=now() where id=v.id;
    return jsonb_build_object('ok',true,'inviteId',v.id,'status','revoked');
  elsif p_action in ('peek','bind') then
    -- 결제 준비: peek(허락 확인 · 스냅샷 id) → 주문 만들기 → bind(used, 주문 번호). 초대한 사람만.
    if v.inviter_id is distinct from (p_data->>'inviterId')::uuid then return jsonb_build_object('ok',false,'code','INVITE_NOT_FOUND'); end if;
    if v.status <> 'accepted' then return jsonb_build_object('ok',false,'code', case when v.status='expired' then 'INVITE_EXPIRED' when v.status='used' then 'INVITE_USED' else 'INVITE_NOT_ACCEPTED' end); end if;
    if p_action = 'peek' then
      return jsonb_build_object('ok',true,'inviteId',v.id,'snapshotId',v.invitee_snapshot_id,'relation',v.relation,'inviterRole',v.inviter_role);
    end if;
    if p_data->>'snapshotId' is distinct from v.invitee_snapshot_id::text then return jsonb_build_object('ok',false,'code','INVITE_SNAPSHOT_CHANGED'); end if;
    update public.paid_partner_invites set status='used', used_order_id=p_data->>'paymentOrderId', decided_at=now() where id=v.id;
    return jsonb_build_object('ok',true,'inviteId',v.id,'status','used','snapshotId',v.invitee_snapshot_id);
  end if;
  return jsonb_build_object('ok',false,'code','INVITE_ACTION_INVALID');
exception when foreign_key_violation or invalid_text_representation or check_violation or not_null_violation then
  return jsonb_build_object('ok',false,'code','INVITE_INPUT_INVALID');
end $$;
revoke all on function public.paid_invite(text, jsonb) from public, anon, authenticated;
grant execute on function public.paid_invite(text, jsonb) to service_role;

-- 2. 열람 기한: paid-v1도 v5처럼 처음 발행 때 기한 없음. 그 밖 줄은 글자 그대로(20261105120000:83-92).
create or replace function public.report_access_by_version() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.published_at is not null and new.snapshot_json->>'productVersion' in ('v5','paid-v1') and (tg_op='INSERT' or old.published_at is null) then
    new.expires_at:='infinity';
  elsif new.expires_at='infinity'::timestamptz and (tg_op='INSERT' or old.expires_at is distinct from 'infinity'::timestamptz) then
    raise exception using errcode='23514', message='REPORT_ACCESS_VERSION_REQUIRED';
  end if;
  return new;
end $$;
revoke all on function public.report_access_by_version() from public, anon, authenticated;

notify pgrst, 'reload schema';
commit;

-- 되돌림(문제가 있을 때만, 순서대로 — 관례: down 파일 없음 · 주석 + before 사본):
--  1) docs/paid/rollback/report_access_by_version.before-20261204100000.sql 실행(트리거 함수 원문 — v5만 기한 없음).
--  2) drop function public.paid_invite(text, jsonb);
--  3) drop table public.paid_partner_invites;
--  이미 발행된 paid-v1 책의 기한 없음은 내리지 않는다(트리거는 처음 발행 때만 정한다 — 되돌림은 새 발행만 막는다).
