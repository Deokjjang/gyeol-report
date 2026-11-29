# 「남이 본 나」 v2 진행 기록 (재개용)

기준: `docs/mirror/SPEC.md`(v2). 브랜치 `mirror/02`(worktree `~/Developer/gyeol-worktrees/mirror-01`). 검토 파일: `~/Desktop/gyeol-review/mirror-01/v2/`.

## 상태

| 단계 | 상태 | 커밋 |
| --- | --- | --- |
| D0 측정 엔진 | 끝 | (D0 커밋) |
| D1 데이터(로컬 migration) | 끝 → 중간 보고 1에서 멈춤 | (D1 커밋) |
| D2 가입 · 내 측정 | 다음 | |
| D3 친구 · D4 하늘 · D5 기록·보고서(중간 보고 2) · D6 공유 · D7 계정 · D8 출시 점검 | 남음 | |

## 만든 것

- `src/data/mirror/questions.ts`: 20면 · 100문항 데이터(면 · 방향 키 · 버전 · 자가용/친구용). 1~60은 v1 문장 그대로(거리만 b가 100%), 61~85 친구용 문장 새로 씀, 86~100 친구용 없음.
- `src/data/mirror/names.ts`: 이름 사전(20곳 × 명사 · 구절 2) · 균형가 · 단어 40개.
- `src/lib/mirror/measure.ts`: 4단계 채점 · 면 점수 · 사람 단위 합산 n/(n+1) · 일치율 · 남은 개수 · 열림 단계 · 17문항 배정 · 내 85/15 순서 · 단계 이름 · 5구간 · 차이/갈림 · 애착 지도 · 얻기지키기 지도 · 유머 대표 · 이름 · MBTI 비교 · 단어 · 측정 스냅샷 계약.
- `supabase/migrations/20261127120000_mirror_core.sql`: v2 한 파일(13개 테이블 + 함수 7개, RLS, service_role만). v1 social migration은 지움.
- 테스트: `tests/unit/mirror/measure.test.ts`(시뮬레이션 5종 포함), `migration.test.ts`(PGlite로 실제 SQL).

## 결정(설계본에 없거나 해석이 필요했던 것)

1. **전체 일치율 가중치:** "친구별 일치율을 같은 가중치로" → 면 점수와 같은 n/(n+1), n = 그 친구가 비교된 답 수.
2. **답 저장:** 레벨 0~3(그 면 100% 쪽으로 기운 정도). 화면 위아래 순서와 무관. `levelOf` · `pickOf`로 오간다.
3. **이름 경계:** 점수 50은 「높음」 쪽. 50에서 거리가 같으면 표 순서(사교 → 걱정).
4. **MBTI 「살짝 반대」:** 반대 방향이면서 40~60 안. 설계본 INFP 예시 그대로 나온다(테스트).
5. **친구 은하 단계:** 그 친구가 받은 문항 수(잘 모르겠어요 포함) 17마다.
6. **열림 85:** 총 85개가 아니라 17면 각각 5개(=남은 개수 0). 51 영역은 총 51개 이상 + 그 영역 2면 합 6개 이상.
7. **친밀도 제한 없음:** v1의 「가까운 관계 2면은 아는 사이 제외」는 v2 「모두 같은 17문항」에 따라 뺐다.
8. **단어 저장:** 내 단어는 시도(`mirror_attempts.words`), 친구 단어는 세션(`mirror_friend_sessions.words`)의 칸. 따로 테이블을 두지 않았다.
9. **한마디 · 친구 수 스위치 · 답 받기:** 프로필 칸으로 합쳤다(v1 share_settings 테이블 없앰).
10. **보고서 No.:** `mirror_profiles.member_no`(가입 순번).
11. **나만 아는 3면 답:** 다시 하기(85)와 따로, 가장 최근 답을 쓴다.

## 남은 것 · 주의

- 로컬 Supabase(모든 worktree 공용)에는 v1 mirror 테이블이 그대로다. D2에서 앱을 v2로 바꿀 때 로컬 v1 mirror 표 · 함수만 지우고 이 파일을 적용한다(`db reset` 금지 — 다른 worktree 시험 데이터).
- v1 코드(`items.ts` · `engine.ts` · `order.ts` · `constellation*` · `report/*` · `social.ts` · 이야기 등)는 D2~D7에서 v2로 바꾸면서 지운다. 지금 v1 서버 코드는 새 migration 함수 이름과 맞지 않는다(타입 검사는 통과, 실행은 D2부터 v2).
- 시험 기준선(mirror/01, 전체): 6170개 중 1개 실패 — `tests/unit/writer/writerThinking.test.ts` 부하 시간 초과(기존, mirror와 무관).
