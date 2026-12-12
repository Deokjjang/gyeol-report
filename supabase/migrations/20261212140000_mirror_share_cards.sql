-- MAIN-06(공유 카드 · 사진, 2026-12-12): 테스트마다(① ② ③) 공유 카드 저장 + 사진 비공개 저장소. 로컬 · 운영 모두 아직 적용하지 않는다(배포 때 승인 뒤).
--  1) public.mirror_share_cards: 주인 × 테스트 한 줄 — 한 줄(테이프 글, 비우면 그 테스트 질문) · 고른 쪽(표지 / 내 사진) · 사진 파일 경로 · 맞춘 자리 · 검사 상태.
--     crop_x · crop_y = 카드 가운데에 오는 사진 위 점(0~1), crop_zoom = 확대(1~4). 카드 · 카톡 · 친구 첫 화면이 같은 값을 쓴다.
--     photo_check: pending = 검사 실패 · 5초 넘김(카드에는 쓰고 친구 첫 화면은 표지 — 주인이 공유 시트를 다시 열 때 다시 검사), pass = 통과. 걸린 사진은 저장하지 않는다.
--     reset_notice: 운영자가 그 사람 사진을 표지로 바꿈 → 주인이 다음 접속 때 한 줄을 보고 나면 끈다.
--     mirror_profiles가 지워지면(탈퇴 mirror_withdraw · 계정 삭제) 함께 지워진다. 사진 파일은 행과 따로라 앱이 먼저 지운다(탈퇴 · 내리기 · 바꾸기 · 운영자 표지로).
--  2) 저장소 mirror-share-photos: 비공개(public false) · 파일 2MB · JPEG만. 파일 이름 {user id}/{테스트}/{무작위 22자}.jpg.
--     읽기 · 쓰기는 서버(service_role)만 한다 — 브라우저(anon · authenticated)는 이 저장소를 쓰지 못하게 막는 restrictive 정책 하나.
--     공유 시트 · 친구 첫 화면은 서버가 만든 짧은 서명 주소(1시간)로만 본다.
-- 적용 순서: 20261212130000_v5_funnel_friend_annual 다음. 앱(공유 시트 · 친구 첫 화면 · 탈퇴 · 운영자 화면)이 이 표와 저장소를 쓰므로 배포 전에 적용한다.
-- CREATE만 한다(기존 표 · 함수는 바꾸지 않는다). 되돌리기(출시 전): 저장소 파일을 모두 지운 뒤
--   drop policy mirror_share_photos_server_only on storage.objects; delete from storage.buckets where id = 'mirror-share-photos'; drop table public.mirror_share_cards;
begin;
set local lock_timeout = '5s';

create table public.mirror_share_cards(
  user_id uuid not null references public.mirror_profiles(user_id) on delete cascade,
  test smallint not null check (test between 1 and 3),
  line text check (line is null or char_length(line) between 1 and 20),
  mode text not null default 'cover' check (mode in ('cover', 'photo')),
  photo_path text check (photo_path is null or photo_path ~ '^[0-9a-f-]{36}/[1-3]/[A-Za-z0-9_-]{22}\.jpg$'),
  crop_x real check (crop_x between 0 and 1),
  crop_y real check (crop_y between 0 and 1),
  crop_zoom real check (crop_zoom between 1 and 4),
  photo_check text check (photo_check in ('pending', 'pass')),
  photo_at timestamptz,
  reset_notice boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, test),
  check ((photo_path is null) = (photo_check is null)),
  check (mode = 'cover' or photo_path is not null)
);

alter table public.mirror_share_cards enable row level security;
revoke all on table public.mirror_share_cards from public, anon, authenticated;
grant select, insert, update, delete on table public.mirror_share_cards to service_role;

comment on table public.mirror_share_cards is
  'MAIN-06: per-test share card (line, cover/photo, private photo path, crop, moderation state, admin reset notice). Server-only. Deleted with mirror_profiles; photo files are removed by the app.';

-- 사진 비공개 저장소(Supabase Storage).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('mirror-share-photos', 'mirror-share-photos', false, 2097152, array['image/jpeg'])
on conflict (id) do nothing;

-- 브라우저 역할은 이 저장소의 파일을 읽거나 쓰거나 지울 수 없다(다른 저장소 정책이 생겨도 이 저장소는 닫혀 있다). service_role은 RLS를 건너뛴다.
create policy mirror_share_photos_server_only on storage.objects as restrictive for all to anon, authenticated
  using (bucket_id <> 'mirror-share-photos') with check (bucket_id <> 'mirror-share-photos');

commit;
