-- 무료 「남이 본 나」 단계 수 세기(REDESIGN-01 24.4, 2026-12-08). 로컬만 적용 — 운영 적용은 배포 체크리스트(PROGRESS-v2 16.5).
--  기존 퍼널 집계(/api/funnel → ops_funnel('hit') → funnel_daily: 날짜 × 단계 × 유입 × 수)를 그대로 쓴다. 개인 식별 값은 저장하지 않는다(단계 수만).
--  바꾸는 것은 ops_funnel이 받는 단계 이름 목록 하나뿐이다(맨 끝에 11개를 더한다). 표 · 다른 동작 · 권한은 그대로다.
--  단계 이름은 funnel_daily.step 규칙(^[a-z_]{2,24}$ — 숫자 없음)에 맞춘다. 화면 이름표는 src/lib/analytics/funnelModel.ts FUNNEL_LABEL.
--   m_example 예시 기록 보기 · m_try 「나도 해 보기」 · m_q_first 질문 1 · m_q_seventeen 질문 17 · m_q_fiftyone 질문 51 · m_q_all 질문 85 ·
--   m_record 기록(로그인 전) · m_login_ask 로그인 안내 · m_login_done 로그인 완료(서버) · m_share_first 첫 공유 · m_friend_first 첫 친구 답(서버)
-- 되돌리기: 같은 함수(pg_temp.mfree_patch)로 아래 p_new → p_old를 거꾸로 바꾼다(새 단계는 다시 'STEP'으로 거절되고, 쌓인 행은 그대로 남는다).
begin;
set local lock_timeout = '5s';

do $$ begin
  if to_regprocedure('public.ops_funnel(text,jsonb)') is null then raise exception 'FUNNEL_FREE_STEPS_PREREQUISITE_MISSING'; end if;
end $$;

create function pg_temp.mfree_patch(p_sig regprocedure, p_old text, p_new text, p_expected integer default 1) returns void
language plpgsql as $$
declare def text; n integer;
begin
  def := pg_catalog.pg_get_functiondef(p_sig);
  n := (length(def) - length(replace(def, p_old, ''))) / length(p_old);
  if n <> p_expected then raise exception 'FUNNEL_FREE_STEPS_PATCH_ANCHOR % [%] found % expected %', p_sig, left(p_old, 70), n, p_expected; end if;
  execute replace(def, p_old, p_new);
end $$;

select pg_temp.mfree_patch('public.ops_funnel(text,jsonb)'::regprocedure,
  $p$'book_start','book_published','paid']) then$p$,
  $p$'book_start','book_published','paid',
      'm_example','m_try','m_q_first','m_q_seventeen','m_q_fiftyone','m_q_all','m_record','m_login_ask','m_login_done','m_share_first','m_friend_first']) then$p$);

commit;
