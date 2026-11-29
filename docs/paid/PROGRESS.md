# paid v1 진행 기록 (재개용)

기준 문서: `docs/paid/SPEC.md`. 검토 파일: `~/Desktop/gyeol-review/paid-01/`.
worktree `~/Developer/gyeol-worktrees/paid-01`, 브랜치 `paid/01` (origin/master e9d82f02에서, 2026-11-30). 로컬 `master`는 759d87b3로 뒤처져 있어 origin/master를 기준으로 했다.

## 단계

| 단계 | 상태 | 커밋 | 멈춤 |
| --- | --- | --- | --- |
| P0 점검 | 끝 | 025ee64c | S1 `~/Desktop/gyeol-review/paid-01/S1-report.md` — 답 받음 |
| P1 설계안 | 끝 — S2 답 기다림 | b24f8af0 (자미 복원) · (이 커밋) | S2 `~/Desktop/gyeol-review/paid-01/S2-design.md` |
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

## P1에서 만든 것 (S2 답 뒤 P2 출발점)

- 설계안 `~/Desktop/gyeol-review/paid-01/S2-design.md`(12항목 + 질문 8), 대응표 `crosswalk-v1.md`, 시간 `time/time-compare.md` · `time/ziwei-fortel.md`, 출생지 `places/kr-places-draft.md`(167곳) · `places/abroad-draft.md`(6,030도시), 인물 `people-v1.md`.
- 코드: `src/lib/paid/time/{policy,resolve}.ts`(출생지 정책 감싸개 — 운영 calculateSaju 그대로), `src/lib/paid/measure/{snapshot,fixture}.ts`(MeasureSnapshot schema 1 복사본 · 가짜 스냅샷), `src/lib/paid/people.ts`(P1 유나 · P2 민재 · P3 서윤 · P4 태오), `src/lib/ziwei/chart.ts` 정책 인자(기본값 그대로).
- 도구(API 0): `tools/paid/time-compare.ts <kr-table.json> <outDir>` · `ziwei-cases.ts` · `people-table.ts`. 실행 `NODE_PATH=tools/llm/shim pnpm exec tsx …`. 국내 표 원자료는 GeoNames KR.zip · cities15000(scratchpad, P2에서 src/data/paid로).
- 숫자: 오라클 48/48 · fortel 12/12(명궁 · 신궁 · 국 · 주성 14, 사화 다름 5 = 戊庚壬 化科 학파차이) · 외부 계산기 접근 불가(JS 전용) · 무작위 3,000명 안내 줄 A 30.9% / B 7.5% · 기존 책과 다름 2.6%.
- 자미: ziwei/01 경로 복원(b24f8af0) + db.test.ts만 ziwei/02 것(타입 1줄). typecheck:all 25 = origin/master와 같음.

## 결정

### 2026-11-30 S1 답
1. 시간: 출생지 경도 보정 켬(기본) · 균시차 끔(기본) · 출생지 모름 = 127.5° 기본 정책. 균시차를 켜면 시진이 바뀌는 사람은 결과지에 "보는 방식에 따라 태어난 시가 달라질 수 있는 시간대예요"(시진 경계 안내와 한 줄로 합침). 대조: 오라클 균시차 있음/없음 표 · 외부 진태양시 계산기 1곳 5~10건(안 되면 생략·보고) · 자미 골든 출처 같은 시각.
2. 시간 모름(P3): 자미 렌즈 뺌 + "태어난 시간을 알면 자미두수 장이 더해져요". 나중 입력 재발행은 유료 화면 설계에서.
3. C4 비교 (b): 기존 v5 + C4 설정으로 P1 종합 1권(≈$0.85, 1회) = 고정 기준. 새 파이프라인 C4 설정 책은 1회차에만 참고 1권, 그 뒤 작가 A. 운영 MODEL_OPTIONS는 고치지 않고 호출별 칸.
4. 기존 책과 기둥이 다르면: 같은 계정 기존 책과 시주·일주 자동 비교 → 다르면 이유 한 줄("이번에는 태어난 곳(부산)의 실제 태양 시각으로 계산했어요"). 경계 안내 그대로.
5. 음력: KASI 한국 음력 → 양력 → 명리·자미에 같은 양력 시각. 새 파이프라인은 중국 농력 변환을 쓰지 않음. 운영 엔진 그대로.
6. 입력 연도 1930년 이후만.
7. 측정 스냅샷: mirror/02 MeasureSnapshot schema 1 복사본을 계약 시험으로 고정(원본이 바뀌면 깨짐).
8. 지식 DB(P2): fusion 없는 명리 75개는 억지로 채우지 않음(근거 있는 것만, 나머지 단독 카드). 합충 짝 44 강점·장면 채움 · 대운·세운 그림자·영역 장면 채움 · 십성 그룹 「없음」 · MBTI 강점 칸 더함. 대응 축 없는 측정 면은 근거 있을 때만 잇고 나머지 측정 단독.
9. 자미(P2): ziwei/01 경로 기반 복원 승인. 새 시간 정책 받기 · 해외 출생 · 대한 사화 · 유년 사화. iztro는 서버 경로만, 빌드·번들 크기 변화 보고.
10. LLM 어댑터 호출별 생각·effort 칸 · rawKey에 설정 포함 · 비용 관문 분리(설정별 최대치 추정) 승인.
11. 새 Book은 로컬 파일 저장만. 운영 저장 표는 유료 화면 단계에서.
12. P4 전에 메인 저장소 env를 paid-01에 연결(심볼릭 링크 등, 값 출력 금지) · node_modules 설치.
13. S2 「회차별 비용 상한안」에 (b) 기준 책 비용을 포함.

## 남은 것

- S2 답 받기 → SPEC 반영 → P2 엔진 보완(대한 · 유년 사화, 출생지 표 데이터, 측정 카드 글감, DB 보충, 스냅샷 계약 시험, LLM 호출별 설정, 비용 관문)

## 비용

| 회차 | 이번 | 누적 | 상한 |
| --- | --- | --- | --- |
| P0 | $0 | $0 | — |
| P1 | $0 | $0 | — |
