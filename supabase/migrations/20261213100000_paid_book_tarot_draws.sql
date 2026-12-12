-- PKG-1 02: 유료 신년운 책 타로 뽑기 저장(파일만 — 적용은 승인 뒤).
-- 고르는 순간 서버가 남은 카드에서 무작위로 정해 한 번 저장한다. 다시 열어도 같다.
-- 책 열쇠 = paid_report_snapshots.report_id(책이 지워지면 함께 지움 — 책 내용 표들과 같은 규칙).
-- 권한: RLS 켜고 정책 없음. 서버(service_role)만 읽고 쓴다(v5_p6d_ops 운영 표와 같은 꼴).
begin;
set local lock_timeout = '5s';

create table public.paid_book_tarot_draws(
  report_id text not null references public.paid_report_snapshots(report_id) on delete cascade,
  spot text not null check (spot in ('year','answer')),
  slot smallint not null check (slot between 0 and 2),
  card smallint not null check (card between 0 and 21),
  reversed boolean not null,
  drawn_at timestamptz not null default now(),
  primary key (report_id, spot, slot),
  constraint paid_book_tarot_draws_answer_slot check (spot = 'year' or slot = 0),
  -- 한 책에 같은 카드는 한 번만.
  constraint paid_book_tarot_draws_card_key unique (report_id, card)
);

alter table public.paid_book_tarot_draws enable row level security;
revoke all on table public.paid_book_tarot_draws from public, anon, authenticated;
-- 뽑은 값은 고치지 않는다(추가 · 읽기만). 지우기는 책 지우기(cascade)로만.
grant select, insert on table public.paid_book_tarot_draws to service_role;

commit;
