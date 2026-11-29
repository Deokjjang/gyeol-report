# paid v1 진행 기록 (재개용)

기준 문서: `docs/paid/SPEC.md`. 검토 파일: `~/Desktop/gyeol-review/paid-01/`.
worktree `~/Developer/gyeol-worktrees/paid-01`, 브랜치 `paid/01` (origin/master e9d82f02에서, 2026-11-30). 로컬 `master`는 759d87b3로 뒤처져 있어 origin/master를 기준으로 했다.

## 단계

| 단계 | 상태 | 커밋 | 멈춤 |
| --- | --- | --- | --- |
| P0 점검 | 끝 — S1 답 기다림 | (이 커밋) | S1 `~/Desktop/gyeol-review/paid-01/S1-report.md` |
| P1 설계안 | — | — | S2 |
| P2 엔진 보완 | — | — | — |
| P3 파이프라인 | — | — | S3 |
| P4 종합 회차 | — | — | S4 |
| P5 상품 확장 | — | — | S5 |

## P0에서 알아낸 것 (P1 출발점)

- 명리 시간: 「−30분」 = 경도 127.5° 지방평균시 − 그날 법정 시간대(IANA). 과거 UTC+8:30·서머타임은 이미 처리. 균시차 함수 있음(기본 꺼짐). 정책을 받는 하위 함수 `createSajuCalendarContext(instant, policy)` · `resolveBirthTimeCalculation(input, policy)` → 새 모듈은 감싸개로 만든다. `calculateSaju`는 기본 정책 고정·`Asia/Seoul` 외 오류.
- 자미: ziwei/01(dbb207ff) = 엔진+DB 72파일. package.json·lock은 ziwei/02에서 줄만 더함(ziwei/01 것은 @vercel/analytics를 지움). 지식 해시 `publish.ts:71` 한 줄. 시간 모름 거부, 해외 미지원, 대한·유년 사화 없음.
- 지식 DB: 명리 250 · MBTI 16 빈칸 0. fusion 721규칙, 명리 75 id 연결 없음. 측정 면 상상·걱정·유머·맞춤·얻기·지키기·섬세는 v5 축 없음.
- 측정 스냅샷 형식: mirror/02 `src/lib/mirror/measure.ts:310` `MeasureSnapshot` schema 1(개발 중 브랜치).
- 작가 A: Sonnet 5.5 between_tools, 권당 ≈$0.23. C4 = research-w2 갈래 B(adaptive + effort high + 128K), 책 `~/Desktop/gyeol-review/research-w2/02-paid/종합-C4.md`(시험 계정 지민, $0.8341). 생각·effort는 모델별 표뿐 → 호출별 칸을 더해야 함. `rawKey`에 설정 없음.
- 저장: 운영 표는 order_id 필수·형식 칸 없음 → 새 책은 로컬 파일.
- 멈춘 시험 코드(paid/probe-01): 없음(커밋 0).

## 결정

(S1~S5에서 받은 답을 날짜와 함께 적는다.)

## 남은 것

- S1 답 받기 → P1 설계안

## 비용

| 회차 | 이번 | 누적 | 상한 |
| --- | --- | --- | --- |
| P0 | $0 | $0 | — |
