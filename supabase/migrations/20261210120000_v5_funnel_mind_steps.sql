-- 무료 「남이 본 나」 단계 다시 맞추기(MAIN-02 · MAIN-01 §11 · §12, 2026-12-10). 파일만 — 적용하지 않는다(운영 적용은 배포 체크리스트에서 20261208141000 다음에).
--  질문이 85문항 기준(1 · 17 · 51 · 85)에서 필수 60 기준으로 바뀌었다: 질문 1 · 30 · 60(필수 완료) · 85(필수 + 유머 · 맞춤 전부).
--  바꾸는 것은 ops_funnel이 받는 단계 이름 목록 하나뿐이다(20261208141000이 더한 11개를 아래 12개로). 표 · 다른 동작 · 권한 · 쌓인 행은 그대로다.
--   뺌: m_example(예시 기록 화면을 없앰 — 덕짱 답 「흐름에서 뺌」) · m_q_seventeen · m_q_fiftyone.
--   더함: m_q_half 질문 30 · m_q_core 질문 60(필수 완료) · m_friend_try 친구 화면 → 「나도 해 보기」 · m_rec_annual 기록 → 신년운.
--   그대로: m_try · m_q_first · m_q_all · m_record · m_login_ask · m_login_done · m_share_first · m_friend_first(광고 이벤트 이름표 m_q_first · m_q_core · m_share_first — §12).
--  단계 이름은 funnel_daily.step 규칙(^[a-z_]{2,24}$ — 숫자 없음)에 맞춘다. 화면 이름표는 src/lib/analytics/funnelModel.ts FUNNEL_LABEL.
-- 되돌리기: 같은 함수(pg_temp.mmind_patch)로 아래 p_new → p_old를 거꾸로 바꾼다(뺀 단계는 다시 받고, 새 단계는 'STEP'으로 거절된다).
begin;
set local lock_timeout = '5s';

do $$ begin
  if to_regprocedure('public.ops_funnel(text,jsonb)') is null then raise exception 'FUNNEL_MIND_STEPS_PREREQUISITE_MISSING'; end if;
end $$;

create function pg_temp.mmind_patch(p_sig regprocedure, p_old text, p_new text, p_expected integer default 1) returns void
language plpgsql as $$
declare def text; n integer;
begin
  def := pg_catalog.pg_get_functiondef(p_sig);
  n := (length(def) - length(replace(def, p_old, ''))) / length(p_old);
  if n <> p_expected then raise exception 'FUNNEL_MIND_STEPS_PATCH_ANCHOR % [%] found % expected %', p_sig, left(p_old, 70), n, p_expected; end if;
  execute replace(def, p_old, p_new);
end $$;

select pg_temp.mmind_patch('public.ops_funnel(text,jsonb)'::regprocedure,
  $p$'m_example','m_try','m_q_first','m_q_seventeen','m_q_fiftyone','m_q_all','m_record','m_login_ask','m_login_done','m_share_first','m_friend_first']) then$p$,
  $p$'m_try','m_q_first','m_q_half','m_q_core','m_q_all','m_record','m_login_ask','m_login_done','m_share_first','m_friend_first','m_friend_try','m_rec_annual']) then$p$);

commit;
