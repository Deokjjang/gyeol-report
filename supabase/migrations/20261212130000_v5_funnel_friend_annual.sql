-- 무료 「남이 본 나」 단계 하나 더하기(MAIN-05.1 [6], 2026-12-12). 파일만 — 적용하지 않는다.
--  운영 적용 차례: MEASURE-01 migration 2개(20261211120000_mirror_round_voids → 20261212120000_mirror_measure01) 다음에 이 파일.
--  더함: m_friend_annual = 친구 화면 · 막다른 화면(404 · 만료 등)의 2027 배너 누름(기록의 배너는 그대로 m_rec_annual).
--  바꾸는 것은 ops_funnel이 받는 단계 이름 목록 하나뿐이다(20261210120000의 꼬리 끝에 하나). 표 · 다른 동작 · 권한 · 쌓인 행은 그대로다.
--  단계 이름은 funnel_daily.step 규칙(^[a-z_]{2,24}$ — 숫자 없음)에 맞춘다. 화면 이름표는 src/lib/analytics/funnelModel.ts FUNNEL_LABEL.
-- 되돌리기: 같은 함수(pg_temp.mfriend_patch)로 아래 p_new → p_old를 거꾸로 바꾼다(새 단계는 'STEP'으로 거절된다).
begin;
set local lock_timeout = '5s';

do $$ begin
  if to_regprocedure('public.ops_funnel(text,jsonb)') is null then raise exception 'FUNNEL_FRIEND_ANNUAL_PREREQUISITE_MISSING'; end if;
end $$;

create function pg_temp.mfriend_patch(p_sig regprocedure, p_old text, p_new text, p_expected integer default 1) returns void
language plpgsql as $$
declare def text; n integer;
begin
  def := pg_catalog.pg_get_functiondef(p_sig);
  n := (length(def) - length(replace(def, p_old, ''))) / length(p_old);
  if n <> p_expected then raise exception 'FUNNEL_FRIEND_ANNUAL_PATCH_ANCHOR % [%] found % expected %', p_sig, left(p_old, 70), n, p_expected; end if;
  execute replace(def, p_old, p_new);
end $$;

select pg_temp.mfriend_patch('public.ops_funnel(text,jsonb)'::regprocedure,
  $p$'m_try','m_q_first','m_q_half','m_q_core','m_q_all','m_record','m_login_ask','m_login_done','m_share_first','m_friend_first','m_friend_try','m_rec_annual']) then$p$,
  $p$'m_try','m_q_first','m_q_half','m_q_core','m_q_all','m_record','m_login_ask','m_login_done','m_share_first','m_friend_first','m_friend_try','m_rec_annual','m_friend_annual']) then$p$);

commit;
