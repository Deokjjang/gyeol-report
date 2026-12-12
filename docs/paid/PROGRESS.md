# paid v1 진행 기록 (재개용)

기준 문서: `docs/paid/SPEC.md`. 검토 파일: `~/Desktop/gyeol-review/paid-01/`.
worktree `~/Developer/gyeol-worktrees/paid-01`, 브랜치 `paid/01` (origin/master e9d82f02에서, 2026-11-30). 로컬 `master`는 759d87b3로 뒤처져 있어 origin/master를 기준으로 했다.

## 단계

| 단계 | 상태 | 커밋 | 멈춤 |
| --- | --- | --- | --- |
| P0 점검 | 끝 | 025ee64c | S1 `~/Desktop/gyeol-review/paid-01/S1-report.md` — 답 받음 |
| P1 설계안 | 끝 — S2 답 받음 | b24f8af0 (자미 복원) · (이 커밋) | S2 `~/Desktop/gyeol-review/paid-01/S2-design.md` |
| B0 기준 책 | 끝 06:26 — $0.7487 · 14,875자 · 499초 · 호출 3(작가 · 검수 · 수리) · 거절 0 | af3b50e5 (도구) | `~/Desktop/gyeol-review/paid-01/B0/P1-C4-v5.md` · `.cache/paid/books/B0-P1-C4.json` |
| P2 엔진 보완 | 끝 | 7335e82e · dbd0a870 | — |
| P3 파이프라인 | 끝 — S3 답 받음 | 6d8ad383 · 4ca04800 · 13762f24 · (S3 고침 커밋) | S3 `~/Desktop/gyeol-review/paid-01/S3-report.md` |
| P4 종합 회차 | r4 끝 — S4-r4 답: 종합 PARTIAL(차단 K1~K6 · 다듬기 D1~D7) → S5-A에서 고침, B(r5 P4)는 답 뒤 | 25cd5555 · 44e9a8be · c5cedd10 · 4e6fcd92(r4 생성) · 126bb1fb | S4-r4 `S4-r4.md` · 답 `S4-r4-answer.md` |
| P5 상품 확장 | C c1 3권 → G1~G7(호출 0) → C2 c2 3권 → S5-C2 답(궁합 PASS · 세운 · 대운 PARTIAL) → H1~H6(호출 0) → C3 c3 2권(세운 P2 2027 $0.3134 · 대운 P4 $0.3453, 차단 0) → S5-C3 답(세운 · 대운 PASS) | … · 3e0e6012(G) · 89541811(127K) · 95213a21(C2) · a23d24d2(H1~H6) · (S5-C3 커밋) | S5-C2 `S5-C2.md` · 답 `S5-C2-answer.md` · S5-C3 `S5-C3.md` · 답 `S5-C3-answer.md` |
| P-1 본문 마감(PAID-PLAN) | S5-C3 답 반영(호출 0) · 지도 경계 시험(유료 · 무료 같음) → E e1 2권 effort medium(종합 P4 $0.4751 · 세운 P2 2027 $0.1959, 차단 0) → S5-E 답(effort 6종 high) → 1 · 2장 반영(호출 0) | 65710b1d · 6c0e9dad · 5514620b | S5-E `S5-E.md` · 답 `S5-E-answer.md` |
| P-2 남은 경우 | 판독본(호출 0) 경우 21권 · 궁합 7유형 표 · 연인 밖 궁합 「사랑」 영역 말 뺌 → P2-A 답 → P2-B(호출 0) 답 2 · 3 · 4 · 5 · 8 · 검수 목록 · 판독본 넷 → P2-B 답 → 고치기(호출 0) 0장 · 1장 · 2장 2 → P2-C 입력 확인에서 멈춤(연애 P1 공감 mild 검수 전, 호출 0) → P2-C 답 → 검수 반영(호출 0) → P2-C K1nm × P1 B 1권($0.3846, 차단 C24 1건 — 검사 오탐) → 연애 P1 안 부름 → P2-C2 고침 → P2-D 연애 P1 1권($0.6750, 차단 0) → P2-D 답(연애 P1 PASS) → P2-E 고침(호출 0) | 2b72d289 · 789f969f · d0669b94 · 92e2eab9 · f1e46836 · 17523258 · 6f558a44 · 7bdfc515 · 03ef581e · aa6f22c9 | P2-A `P2-A.md` · P2-B `P2-B.md` · P2-C `P2-C.md` · 입력 확인 `P2-C/input.md` · 검수 `P2-review-list.md` |
| P-3 저장 · 발행 연결 | 설계안 → P3-설계 답 → P3-1~P3-5(호출 0, 시험 통과) → P3-6 배관 1권 **FAIL**(이어 쓰기가 주문 상한 $1.19 안 출력 23,216에서 생각 소진 → 결론 · 환불 요청, 재시도 0, $1.1761) → P3-7a · 7b · 7c(7c PASS, v15 채택) → P3-8(호출 0) · P-4 설계안 — 「P3-8 · P4-설계」에서 멈춤 | 1716234e(설계) · e93ff88c · 64e8d848 · 10cf509c · aa65a6cf · 038e8a57 · 13219cf6(P3-6) · a987f910(7c 준비) · (이 커밋) | P3-8 `~/Desktop/gyeol-review/paid-01/P3-8.md` · P-4 설계 `P4-design.md` · 답 `P3-7c-answer.md` |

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

### 2026-11-30 S2 답
0. 설계와 다르게 한 것 3개(자미 복원 P1로 당김 · db.test.ts ziwei/02 것 · 해외 옛 KST 값 안내 판단 제외)와 외부 계산기 대조 생략 승인.
1. 안내 줄 안 A. 자리: 유료 리포트 원국(만세력) 표 아래 설명 줄에만(맨 위 · 배너 · 무료 화면 금지). 모든 사람: "계산 기준: 태어난 곳의 태양 시각 07:47 (시계 08:20)". 안 A에 걸린 사람만 한 줄 더: "시(時)가 바뀌는 경계와 가까워, 계산 방식에 따라 시주가 다르게 나올 수 있어요."(일주도 갈리면 「일주와 시주가」). 기존 책과 기둥이 다른 사람(2.6%) 이유 줄은 따로. 균시차는 꺼 둔 채.
2. 중간 렌즈: 중간인 렌즈만 빼고 극 렌즈 2개 이상이면 판정. 더함: a) 측정 극 = 무료 5구간(60 이상 + · 39 이하 − · 40~59 중간). b) 측정-남은 그 면 답 5개 이상일 때만(3~4개면 남 렌즈 없음). 친구끼리 25점 넘게 갈린 면은 극으로 쓰지 않고 「친구들 사이에서도 갈림」 표시만. 나와 남 20점 차이 판정은 이 두 조건을 통과한 면만. c) 「확실한 결」 순위 = 출처 묶음 수(자기보고(측정-나+MBTI)=1 · 남=1 · 명리=1 · 자미=1). 측정-나와 MBTI만 같은 쪽이면 일치로 두되 작가는 「스스로 매긴 점수도 MBTI도」로만 쓰고 「여러 체계가 같은 말」이라 쓰지 않음. P1~P4 가짜 데이터 그대로(P4 면별 3개 = 「친구는 있지만 남 렌즈 없음」 시험). 판정 시험에 a · b · c 경계값.
3. 대응표 보류 넷 모두 보류. 명리↔자미는 P4 독해 뒤 교차 장이 얇으면 다시 묻는다.
4. 카드 나눠 쓰기 승인 + 조건: 근거 설명은 렌즈 장에서 한 번만, 컨설팅 장은 장면 · 행동만(근거는 한 구절 이내로 가리킴). 카드 한 장은 컨설팅 장 최대 2곳(책 전체 최대 3번). 검사에 「같은 카드의 같은 장면 · 같은 근거 문장 재사용」 더함.
5. 측정 카드 40줄 승인(무료와 같은 면은 같은 뜻). 출발점 ~/Desktop/gyeol-review/credit-1130/report-bank/bank.json — 같은 폴더 LOG.md에 끝 표시가 있을 때만 읽음. 양 끝 구간 문장을 바탕으로, 없거나 형식이 안 맞으면 mirror/02 문항 양 끝 문구와 같은 뜻으로 새로. knowledge-gaps/ 초안(README로 형식 확인)을 P2 지식 보완 출발점으로, 형식 · id · 문장 검사 통과분만. 40줄과 넣은 지식 목록은 S3에 읽기용 파일로 — 덕짱 검수 전 P4에 쓰지 않음.
6. 비용 상한안 승인(전체 $25, 넘으면 멈추고 묻기). 순서 변경: B0 먼저(9시 만료 크레딧). B0에 필요한 것만 먼저: env 연결 · 호출별 생각·effort 칸 · 비용 관문 paid-v1-b0 → B0 1권(상한 $1.60, 재시도 없음). 첫 호출 시작 08:30까지, 넘으면 B0는 P4 r1 직전으로. C 창(상한 $17)과 같은 키 — 겹쳐도 됨. B0 저장 .cache/paid/books/ + md 사본 ~/Desktop/gyeol-review/paid-01/B0/, 실제 비용 PROGRESS 비용 표에. 끝나면 P2 원래대로.
7. 이름 유나 · 민재 · 서윤 · 태오 그대로.
8. GeoNames(CC BY 4.0) 승인. /legal/open-source는 paid/01에만(배포 없음): 출처 · 라이선스 링크 · 「가공함」 표시 + 배포되는 다른 라이브러리(iztro · lunar-javascript 등) 라이선스. 해외 도시표 6,030개는 출생지 입력에서 필요할 때만 불러오고 첫 화면 번들에 넣지 않음.

### 2026-11-30 S2 답 보충
- API 키: paid-01 · 메인 .env.local에는 없다 → ~/Developer/gyeol-worktrees/v5-annual-major/.env.development.local에서 읽는다(C 창과 같은 키). 값 출력 · 커밋 금지. (06:1x 그 한 줄만 paid-01/.env.development.local로 복사함 — git 밖, 덕짱 허용)
- knowledge-gaps 넣기: ① v5 스키마 · knowledge-v5 파일은 고치지 않는다 — 기존 id에 붙는 유료 전용 보충 파일 + 그 스키마를 따로(src/data/paid/knowledge/), v5 지식 해시에 들어가지 않게. ② 대운 · 세운 그림자 · 장면은 보충 파일 안 새 필드 이름(year.scenes와 겹치지 않게). ③ 십성 그룹 「없음」은 새 상태 — WEAK의 forYou.none에 섞지 않고, 그 그룹이 원국에 0개일 때만(0개 판단은 카드 층에서 원국 개수로, 엔진 그대로).
- 통과 여부는 README 숫자가 아니라 각 json의 checkPassed. 미통과는 넣지 않는다.
- S3 검수 목록은 P1~P4가 실제로 쓰는 지식 항목만, 전체 목록은 파일로만.

### 2026-11-30 대응표 보충
- 명리 ↔ 자미 태그 연결 올림(S2 답 3 수정): 측정 면 없는 축에서도 명리 · 자미 둘 다 |값| ≥ 0.5일 때만 판정. 근거는 각 렌즈 카드(명리 특징 뜻 · 자미 주성 뜻)만, 두 체계를 잇는 이유 문장은 만들지 않음 — 작가는 「두 체계가 같은 쪽/다른 쪽을 가리킨다」까지만(judgement.tagOnly → linkNote). 출처 묶음 명리 1 · 자미 1. 교차 장 판정 수 상한은 상품 편집(edit.ts): 일치 4 · 갈림 3 · 단독 2(순위 = 출처 묶음 수 → 극 렌즈 수, P4 독해 뒤 조정 가능).
- 명리 ↔ MBTI: fusion 규칙이 없는 특징은 그 항목의 mbtiLinks(유형 · 공명/긴장 · why)를 쓴다. 차원 = 그 항목 dimensionTags 중 |값| 최대, 공명/긴장 → 극 규칙은 fusion과 같게. fusion이 있으면 fusion이 먼저. (src/lib/paid/judge.ts myeongriRules · crosswalk-v1.md 표 C)

### 2026-11-30 S3 답
- 설계와 다르게 한 1~5 모두 승인(해외 대운 서울 시각 · 「없음」 · 교차 상한 4/3/2 · 대운 카드 · 측정 지도 카드 · chart.ts export · runner.test 타입).
- A 측정-나 40~59 면은 극 카드 · 극 글감을 만들지 않는다. 카드 · 판정 모두 「가운데(53)」, 필요하면 그 면 40-59 결론 한 줄(bank bands.40-59.conclusion)만. (cards/build.ts isMidPct · assemble.ts withSupplement · prompt.ts sides)
- B 6장 일치 고르기: 출처 묶음 수 → 같으면 명리 · 자미가 든 판정 먼저 → 극 렌즈 수(edit.ts byRank). P1은 j3 · j4 대신 j5 · j6.
- C 대운 카드: 뜻의 「~해」 → 「시기」, 천간 십성 + 지지 본기 십성을 이름 · 근거에(경오 = 정관 · 식신). 보충 글감은 천간 십성 것만(검수분).
- D 판정도 설명 1곳(6장 또는 2장) · 컨설팅 2곳까지(edit.ts JUDGEMENT_CONSULT_MAX, 1장 한 줄은 세지 않음). 검사 C11에 판정 재사용을 더함(전에는 없었음).
- E 측정 지도: 무료 규칙 그대로(mirror/01 report.ts 0555aa19) — 두 값 다 40~59면 유형 없이 MIDDLE_LINE 한 줄, 하나만이면 「~에 가까워요」 머리줄만, 아니면 유형 + 뱅크 문장. 친구 쪽(가까운 관계만, 남 렌즈 답 5개 이상)은 같은 유형 = others · 다르면 differ. 검수 목록이 키 map:attachment로 묶어 P1 것만 보였던 것 — 사람마다 다름(P1 불안형 · 공격형에 가까움 / P2 회피형 · 전천후에 가까움 / P3 가운데 · 가운데 / P4 가운데 · 공격형에 가까움).
- F 보충 글감 키 = 원천 칸 경로(bank:facets.imag.agree.high[0] · measure-lines:emo:low · paid:period:正官 …, 카드 review). 검수 통과 키는 src/data/paid/reviewed.json(44개) — 키가 모두 거기 있을 때만 생성에 싣고, 아니면 draft(이름 · 근거 줄만). P1~P4는 draft 0.
- 1 검수: MBTI 강점 통과. ISTJ 장면 3 · INFJ 장면 1은 v5 지식 파일을 고치지 않고 유료 카드 층 TEXT_FIXES(src/lib/paid/review.ts)로 바꿔 끼움. 측정 글감 16(감정 53 높음 칸 뺌) · 남 카드 13 통과, 「이 사람」 → 「당신」(고른 문장에만, tip은 상대를 가리켜 그대로). bank-v2는 다음 회차에 측정 글감 · 남 카드를 다시 고른다(이번은 v1).
- 3 「없음」: 드러난 글자(천간 + 지지 본기 = elements.visible) 기준, 비겁은 일간 자신을 뺌(groupStrength.ts와 같음). 지장간에 있으면 hidden → 작가 「겉으로는 없고 속에 숨어 있다」. 글감 「원국에 하나도 없는」 → 「드러난 여덟 글자에 없는」(시간 모름이면 여섯). P1~P4에는 여전히 안 나옴.
- 4 spread: 덕짱이 무료 쪽(B 창)에 요청. 들어오기 전까지 규칙 없이, 칸이 생기면 바로 읽는 코드는 그대로.
- 5 지도 글감: 무료 뱅크 attach(나 · 남 · 둘이 다름) · focus 4칸 + 무료 MIDDLE_LINE.
- 시간: 크레딧 09:00 만료, 첫 호출 08:20까지, 상한 $3.00 그대로, 재시도 없음.

### 2026-11-30 S4 전 보충(1회차는 그대로 끝내고 2회차 전에 고침)
- 「없음」이 P1~P4 모두 안 걸렸다. 세기(elements.visible · 비겁은 일간 뺌)는 맞았고, 명리 카드 6장을 두드러짐 순으로 고를 때 「없음」 카드(두드러짐 1.7)가 밀려 빠진 것이 원인. → 「없음」 카드를 일주 · 일간 · 지금 대운처럼 꼭 넣는 카드로(assemble.ts core). 1회차(25cd5555) 원고에는 「없음」 카드가 없다.
- 계약 시험 tests/unit/paid/groupNone.test.ts: P1(乙) 인성 없음 · 숨음(丑 · 辰의 癸) / P2(庚) 재성 없음 · 숨음 없음 / P3(乙, 6글자) 관성 없음 · 숨음(丑의 辛) / P4(丙) 재성 없음 · 숨음(巳의 庚) · 관성 없음 · 숨음(辰의 癸). 지지 본기 · 지장간은 엔진 표(elements.visible · tenGods.hiddenStems)만 쓴다.
- 「없음」 글감(ten-god-group-none)은 아직 검수 전 → 2회차에는 이름 · 근거 줄 · hidden만 간다(검수 뒤 reviewed.json에 키를 넣으면 글감까지).

### 2026-11-30 S4 답(1회차 검토)
- E1(막음) 확실한 결(일치 · 출처 묶음 2 이상)과 반대 쪽 태그(|값| ≥ 0.4) 카드는 컨설팅 장면 · 렌즈 장 과사용을 싣지 않는다(뜻 · 좋은 면은 남김, 작가에게 avoid로 그 주제). 작가 입력 firm 목록 + 「이와 반대되는 장면이나 주장은 카드에 있어도 쓰지 않는다」. (edit.ts contraCards) 태그에 없는 장면(P1 비견 「공용 지갑 · 영수증」, 음 많음 「약속 없는 주말」)은 지침으로만 막힌다.
- E2(막음) 조심할 주제(갈림 · 한 시선만 · 측정-나 가운데, 보류 셋은 그 차원으로도 — 주도 ↔ controlNeed 등)를 작가 입력 careful과 카드 careful로. 시선 장은 출처 단서 · 극단 표현 금지, 컨설팅 장은 갈림으로만 또는 안 씀. 가운데 축은 편집에서 빼지 않는다(P3처럼 거의 모든 면이 가운데면 컨설팅 장면이 다 빠진다 — 미리 센 결과 P3 명리 5장 · MBTI 1장).
- E3 「없음」: 숨어 있음(「겉으로 드러난 N 글자에는 없고 지장간(…)에 숨어 있어, 조건이 맞을 때 꺼내 쓰는 힘입니다」)과 완전 없음(글감 뜻 그대로) 문장을 나눔. 이번은 뜻 · 좋은 면 · 숨음 줄만(과사용 · 장면 없음), 숨어 있음은 좋은 면에서 「~이 없으면」 줄을 뺌. reviewed.json에 3묶음 추가. 지침: 다른 시선이 반대로 말하면 「타고난 몫은 없지만 ○○로 그 자리를 채워 왔다」.
- 1 판정에 딸린 카드는 그 장에서 이름 · 근거로 불러도 됨: C2는 그 장 판정 카드까지 허용, C11은 그 장에 준 카드 부분(내용) 인용만 센다.
- 2 지침(writer-v2): 판정 쪽 이름을 따옴표 · 「~쪽이에요」로 옮기지 않기 · 「팩폭」 「조건형」 낱말 뺌 · 연인 전제 금지 예 · 입력에 없는 % 금지 · 지침 말투 금지 · 입력에 없는 생활(연인 · 연차 · 사는 곳 · 차 · 시골 소품) 금지 · E1~E3. 검사 C6에 생활 전제 · 지침 말투 후보(PAID_LIFE) 더함.
- 4 같은 묶음이면 「없음」만, v5 「부족」(tenGodBalance:<묶음>:*)은 뺀다(P2 재성).
- 5 작가 A 생각 끄기: Sonnet 5.5의 끄기 값은 between_tools 하나(disabled는 400, claude-api 문서) — 운영 MODEL_OPTIONS가 이미 보내고 있었다. 1회차 P2는 이 값에서도 33,469토큰을 생각했다. 더 끄는 값이 없어 그대로 두고 책에 보낸 설정(usage.sent)을 남긴다.
- 6 r2: 08:25 KST 전 시작이면 A 4 + C4 4(상한 $3.50), 뒤면 A 4 + C4 P2(상한 $1.50) — run.ts roundRule가 시작 시각으로 정한다. 07:48 시작, 한 줄(C4 4권 → A 4권: 최악 비용 미리 빼기에 맞춘 순서).

### 2026-11-30 S4-r2 답
- R1 「없음」 숨어 있음이면 좋은 면 줄을 쓰지 않는다(숨음 줄 + 다리 지침만).
- R2 없는 오행이 없는 십성 묶음과 같으면(庚의 목 = 재성) 오행 카드를 「없음」 카드에 합친다 — 이름 「재성 없음(목 없음)」, 뜻 앞에 「목이 없다는 건 경금에게 재성이 없다는 뜻」, 오행 카드 태그는 합친 카드로.
- R3 일간이 아닌 천간 · 지지 글자 카드(stem:* · branch:*)는 일간 기준 십성 카드로 읽는다(지지는 엔진 지장간 표 본기). 같은 십성 카드가 있으면 자리를 합친다. 글자 그림은 basis.glyphs → 작가 glyph(비유로만, 근거 금지). 판정은 다시 계산(P2 주목 욕구 갈림 없어짐 등). 일간 · 일주 카드는 그대로.
- R4 「없음」에도 반대 거르기: 묶음이 함축하는 약점 쪽 차원(NONE_IMPLIES — 재성: 지출 관리 · 계획 −, 관성: 규칙 · 계획 · 의무감 −, 인성: 배움 · 성찰 −, 식상: 말수 −, 비겁: 독립 −, 제가 정함)이 확실한 결과 반대면 그 「없으면 ~」 줄(noneLine)을 빼고 avoid로.
- R5 한 절 안 같은 출처 이름표 두 번까지(지침 · 검사 C12).
- 질문 답: 1 명신동궁이면 사실 줄 + 질문 「타고난 결이 갈수록 더 짙어진다는 뜻은?」 2 재료 없는 질문 빼기 3 C3 「일주일」 제외 4 C1 지침은 안 함(A는 P5부터 안 씀) 5 P5 작가 C4, 종합 통과는 3회차 뒤 덕짱 판독.
- r3: C4 4권, 상한 $2.50, 재시도 없음. 부르기 전 최악 비용(출력 상한 기준)이 128K면 마지막 권이 상한에 걸려(앞 3권 약 $1.18 + $1.35) 이번 회차만 C4 출력 상한 100K(--c4-max, 지금까지 C4 출력 최대 52.5K 토큰).
- 무료 스냅샷이 schema 2가 됐다(origin/mirror/02 90078348, 08:17 — spread · split). 계약 시험이 잡았고, 유료 복사본은 아직 schema 1 꼴만 읽는다(가짜 인물 schema 1). 계약을 「원본 몸통 = 복사본, 원본 V1 · 2 꼴 고정」으로 옮겼다. schema 2 받기는 S4-r3 질문.

### 2026-11-30 S4-r3 답
- 종합 판정: 조건부 통과. G1~G3을 고친 뒤 4회차(P2 · P4 C4 2권, 상한 $2.00)로 확인, 최종 통과는 덕짱 판독. 4회차 보고와 함께 P5 설계안(호출 0)을 내고 S4-r4로 멈춘다.
- G1(모든 상품): 한 판정과 그 판정의 카드는 컨설팅 장 2곳까지(편집). 검사는 id 표시만이 아니라 핵심어(극 이름 · 카드 이름)가 나온 장 수로도 센다.
  - 편집: 판정 영역(≤2)을 먼저 잡고, 그 판정 카드의 장면은 그 영역 안에서만 놓는다(edit.ts reach).
  - 「그 판정의 카드」 = 책에 나오는 판정 가운데 그 판정 하나만 받치는 카드(judgeWords.judgementCardIds — 예: P4 승부욕의 관대). MBTI 유형 카드 · 자미 명궁 별처럼 여러 판정을 함께 받치는 카드는 빼고 극 핵심어로만 센다(제가 정함 — 이 카드까지 세면 거의 모든 판정이 3곳 이상으로 잡히고, 편집도 자미 · MBTI 장면을 거의 못 놓음).
  - 핵심어 사전: judgeWords.ts JUDGE_WORDS(축 32개 × 양쪽 극, 풀어 쓴 말). 지침에도 「컨설팅 장에서는 그 장에 준 판정만」을 더함.
- G2: 되묻는 문장(따옴표 밖 물음표) 장마다 1개까지 — 지침(예시로 권하던 줄을 바꿈) · 검사 C13. 세는 법은 덕짱 숫자(P1 11 · P3 19 · P4 16)와 같다.
- G3: 단독 판정 근거가 측정-나의 강한 값이면 「스스로 가장 뚜렷하게 답한 결」 — 조심할 주제에서 빼고 판정에 strongSelf. 강한 값 = 80 이상 또는 20 이하(|값 − 50| ≥ 30, 낮은 쪽도 같은 세기로 봄 — 제가 정함).
- 답 1: P2는 크레딧 만료로 r3에서 못 함 → r4. 일반 잔액, 전체 $25 안. 잔액이 없어 실패하면 그대로 보고.
- 답 2: 장성살 「운동회 … 아이」는 검사 예외 — 카드 그림 칸(image)과 8자 넘게 겹치는 문장은 C6 자녀 후보에서 뺀다.
- 답 3: 무료 스냅샷 schema 2를 읽는다(schema 1도). split인 면은 남 렌즈 극 없이 「친구들 사이에서도 갈림」 표시만(2장 사실 줄 · 판정 friendsSplit). 갈림 판정은 무료 split(결정 37)을 그대로 쓴다 — 유료 쪽 25점 규칙(spread 받기 전 임시)은 지웠다. 가짜 인물은 schema 1 그대로.
- 답 4: C4 출력 한도 80K(SETTINGS). 회차 상한 = 권 수 × 권당 최악 비용 — run.ts가 시작 전에 합계를 보고, 넘으면 시작하지 않는다. 세운 · 대운처럼 긴 상품은 1권 실측 뒤 한도. P5: 상품마다 1회차는 서로 가장 다른 2명(궁합은 한 쌍 두 방향), 2회차는 필요할 때만, 설계안에 상품별 예상 비용표.

### 2026-12-02 S4-r4 답 → S5-A(호출 0)
- 0장 비용 원칙: 시스템을 호출 0으로 먼저 완성 · 사람이 판독본으로 확인 · 작가 호출은 마지막에 최소(상품마다 1권). 같은 코드 · 지침으로 다시 부르지 않음. 변수 고정(C4 · 80K). 보고 맨 위에 단계 비용 · 새 충전 뒤 누적 · 권당 입력/출력/생각 분해.
- 종합 PARTIAL. 차단 K1~K6 · 다듬기 D1~D7(답 원문 `S4-r4-answer.md`). Q2 P2 추진 9장은 오탐(그대로) · Q3 G1 카드 기준 승인.
- P5 답: 세운 시험 2027 정미 · 궁합 love, 1회차 한 방향(P1 받음) · 연애에 자녀 꼭지 넣음(가정) · 세운 「확실한」 해 단위만(자미 월운 안 만듦) · period 편인 + 검수 안 된 5개는 이 창에서 초안 → 검수 목록, 천이 · 복덕 deep · 유년 사화 · 대한 글감은 사실 줄만 · 「서로 본 나」 뺌(개인정보), 친밀도별은 schema 3에서.
- 3장 단계: A(호출 0, 이번) → A2(필요할 때) → B 종합 r5 P4 1권 $0.87 → C 커리어 P1 · 연애 P2 · 궁합 love P1×P2 한 방향 · 세운 P2 2027(128K) · 대운 P4(128K) $5.39 → E 원가 시험(effort medium 1권). 다음 단계는 답 뒤에만.
- 자녀 별(AskUserQuestion 답 2026-12-02): 성별로 — 여 식상 · 남 관성(배우자 별 = 남 재성 · 여 관성과 같은 방식).
- S5-A에서 정함(보고 「설계와 다르게」): K4 유형 기본 결 표(mbtiBaseline.ts) · 「확실한」 영역 규칙(timeline.ts) · 궁합 쌍은 카드(q#) · 상품 측정 면은 극만 · 1장은 카드 사용 횟수에 안 셈 · 대운 10년 설계 두 장.
- 세운 계약 확인(보고만): 계약 문서 annual-month-jie-kst-v2-01 = 선택 연도 1/1~1/1 KST, v5 코드 = 상품 설정 연도 annualProductYear()(기본 2027) + 1월 다리 + 12 절월, 발행 검사가 selectedYear = targetYear 요구. 유료 P5 세운은 연도를 인자로.
- 무료 창에 넘길 것: mirror measure.ts attachment() · focusType() 50 기준(유료는 60 이상만 높음).

### 2026-12-02 S5-A 답 → A2(호출 0) → B
- 판정: 단계 A PASS(종합 P4 판독본에서 K1 · K4 · K5 반영 확인). 나머지 판독본 5권은 S5-B 때 함께 읽고 C 전에 판정.
- ① K4 기본 결 표 · 거르는 규칙 4개 승인. ② 겹침 영역 규칙 승인 — 단, 화면 · 글에 「확실한」을 쓰지 않는다 → 「두 체계가 같은 곳을 가리키는 해」, 작가에게는 「두 체계가 이 영역을 함께 가리킨다」(일이 생긴다고 쓰지 않음). 검사 C22(시기 책 「확실」).
- ③ 검수 통과: period 6개(비견 · 겁재 · 식신 · 편재 · 정재 · 편인) · 지도 문장 2칸(공격형 · 수비형) · K3 성별 조건 13건 → reviewed.json. 겁재 세운 「혼자」 2번은 덕짱 문장으로 바꿈(곁에 사람 가정 없앰).
- ⑤ 세운 운영 계약 = 상품 설정 연도 annualProductYear()(지금 2027판). 계약 문서 annual-month-jie-kst-v2-01.md를 코드에 맞춰 고침(문서만). 2028판 넘김 시점은 2027 가을에.
- D6 바로잡음: 가까운 관계 이름은 뱅크 이름(안정형 · 불안형 · 회피형 · 불안-회피형, 무료 REDESIGN-03 2.2). 이름만 선 문장 금지는 그대로, 이름은 근거(확인 · 거리 값)와 함께. K6 규칙(H ≥ 60 · L ≤ 39 · M 40~59) 그대로.
- A2에서 같이 고침: 세운 · 대운 표 「원국과 관계」 조사(「시주과」 → 「시주와」).

### 2026-12-02 S5-B 답 → F1~F5(호출 0) → C
- 종합 r5 P4 통과(출시 차단 0) — 종합은 다시 돌리지 않는다. 문체(첫 장면 · 여는 틀 · 비유 되풀이)는 C 책에서 같은 지침 · 검사로 확인. 원가: 규칙은 지침보다 편집 · 검사 코드 쪽에.
- F1 조사 함수 josa.ts(받침) + C24(작가 입력 · 원고). F2 확실한 결 반대 극 문장을 카드 글(뜻 · 그림 · 좋은 면 · 과사용 · 장면)에서 거름 + C25. F3 notes · 카드는 날짜만(「2027년 5월 10일」), 상대 시간 · 시 · 분 · 「기준일」 없음, 시각은 결과지 표에만 + 검사(C6). F4 장 첫 장면 장소 배정(8곳, 책 전체 2장까지, 달 · 해 장은 첫 장면 없이) + C23. F5 대운 표 전환 해 「기미 → 경신(5월)」.
- 차단 갈래(C 단계 멈춤): C8 · C14 · C21 · C24 · C25(check.ts BLOCKING_IDS). 문체 갈래(C23 등)는 후보로만.
- run.ts 상품 갈래: `--product career:P1 …`(products/books.ts, 판독본과 같은 재료). 부르기 전 작가 입력 검사(C24 · C25 · F3) — 하나라도 있으면 안 부름. 권마다 검사 → 차단 갈래면 다음 권 안 부름. 회차 c1 상한 $5.39.

### 2026-12-02 S5-C 답 → G1~G7(호출 0) → C2
- 판정: 연애 P2 PASS · 커리어 P1 PARTIAL(다시 안 돌림, 판독본으로 G5) · 궁합 P1 받음 PARTIAL(반대 방향 P2 받음 1권으로 2회차). 사실 · 엔진 대조는 셋 다 맞음.
- G1 카드 글 「이 사람」 → 「당신」(궁합 상대 카드는 상대 이름) + C26. G2 십성 묶음 세기 카드 「점수가 기준보다」 → 드러난 자리 수로 쉬운 말 + C27. G3 지침 「아픈 지적」 예시 지움 · 장마다 여는 꼴(장면부터 · 결론부터 · 숫자부터 · 대비부터) 배정 + C23 넓힘(「~상황/순간이 있어요」 문단 3번 · 「아픈 ~ 하나」 2번 · 「한쪽은/다른 쪽은」 4번). G4 판정 이름 소제목 금지 + C28. G5 을축 카드에 계획 태그(TAG_FIXES) + C25 계획 축 말(좁힘 — 넓은 말은 오탐 24). G6 궁합 주제 축 태그(TOPIC_FACETS) · 차이 큰 축부터 4개 · 연인은 「연락과 기다림」 필수(부부는 혼자 시간). G7 주제마다 「누가 어느 쪽」 줄.
- 검사 정리: C6 자녀 · 연인 전제는 「(가정)」 장 · 연인/부부 궁합에서 뺌 · C23 비유 명사는 정한 목록만 · C1 절 단위.
- C2: 세운 P2 2027 → 대운 P4 → 궁합 love P2 받음, 상한 $3.48(회차 c2).

### 2026-12-02 S5-C2 답 → H1~H6(호출 0) → C3
- 판정: 궁합 PASS(4종 통과) · 세운 PARTIAL · 대운 PARTIAL.
- H1 달 · 해 카드 뜻 줄(`basis.lines` → 카드 `lines`): 원국 관계(궁위 × 관계 뜻, 일주 · 월주 충 · 합 · 형 먼저, 2줄까지) · 내 결(십성 묶음 × 스스로 답한 면, 묶음 안에서 50%에서 먼 순으로 돌림) · 대운 겹침(같은 십성 · 전환 해) · 그림 한 문장. 엔진 · 대운 · 절기 계산은 그대로(글 재료만).
- H2 같은 십성 두 번째 달 · 해는 풀이 글 비우고 notes 「같은 십성 · 피할 문장」. H3 달 · 해 여는 꼴 다섯(원국 관계 · 내 결 · 결론 · 장면 · 계절), 덜 쓴 순 · 이웃 같은 꼴 없음(사람 책 꼴과 한 변수). H4 자미 대한 · 유년 궁 쉬운 이름 × 사화 뜻. H5 해 볼 것은 그 장 근거에 잇기, v5 달 행동 팁 안 넘김. H6 합 · 충 규칙(좋다 · 나쁘다 · 성격 단정 금지) + C32.
- 오탐 셋: C15 시기 책 「두 체계가 같은 곳을 가리키는 해」 · C6 「해 볼 것은 하나예요」 · C23 날짜 · 절입 · 천간 사실 문장 건너뜀(UNIT_FACT). 새 후보 검사 C23 앞달/앞 해 틀 · C29 달 · 해 같은 구절 · C30 떠넘김 · C31 일반 팁 · C32 합 · 충(차단 아님).
- 세운 · 대운 출력 한도 64K. 작가 지침 paid-writer-v9.
- C3: 세운 P2 2027 → 대운 P4, 상한 $1.40(최악 $1.385), 차단 0 · complete 둘.

### 2026-12-02 S5-C3 답 → 문체 다듬기(호출 0) → E
- 판정: 세운 PASS · 대운 PASS(판매 가능). 남은 것은 문체.
- 작은 것 둘: 해 키워드 「경쟁」 · 「승부욕」은 비겁 해에만(review.ts KEYWORD_FIXES, G5와 같은 카드 층 — v5 파일 그대로) · 장면은 가능성(「~하는 날이 와요」, 장면부터 여는 꼴 지시).
- 2-2(다): 궁위 표 · 관계 뜻은 지침에 한 번. 줄은 「원국 관계: 월주 · 충」 + 「영역: 일터(이 달 천간 편재 · 재성)」(십성 묶음 → 영역 둘 중 편집이 고름: 재성 돈 · 일터 / 관성 일터 · 윗사람 / 식상 표현 · 후배 / 인성 배움 · 윗사람 / 비겁 동료 · 형제, 이웃 달 · 해 같은 영역 없음). 내 결은 사실(「계획 87%(계획대로)」) · 「라벨 말고 행동」 · 「결이 뚜렷」 책 3번 · 대운 겹침은 사실 · 「10년 흐름 … 겹쳐」 책 1번 · 해명 책 1번(세운 2장) · 궁위 나열 책 1번. C29는 차단 아님. 새 후보 C33(책 전체 횟수).
- 2-3: 대운 해 장에 그 해가 속한 대운 카드(d1 · d2, 전환 해는 둘) — 이름 · 근거만(brief, C2 허용 · C11 안 셈).
- 2-4 오탐 셋: C32 부정문 · C6 「형제와 곁의 동료」(궁위 이름) · C22 「작고 확실한」.
- 2-5: 해 볼 것 근거 = 해 볼 것 절 전체가 같은 장 근거 말(원국 · 영역 · 내 결 · 십성)에 이어지는지(textChecks.tryLinked, 원문 c3 13/13 · 14/14) + 새 후보 C34.
- 2-6 분량 받음. 지도 경계(REDESIGN-03 2.2 v3, M은 H 아님) 시험 — 유료 · 무료 둘 다 이미 같음(고침 없음). 작가 지침 paid-writer-v10.
- E: effort medium(모델 · 출력 한도 그대로), 종합 P4 → 세운 P2 2027, 상한 $1.60. 둘 다 차단 0이고 high보다 나쁘지 않으면 medium이 기본값 후보(4종 · 기간 2종 따로), 종합이 나쁘면 4종 high · 기간 2종만 medium.

### 2026-12-03 S5-E 답 → 1 · 2장(호출 0) → P-2 판독본(호출 0) → P2-A
- 0장 · 1장 1: effort는 6종 모두 high(SETTINGS.C4 그대로 — run.ts --effort는 비교 시험 전용).
- 1장 2~5: C26 금지 예시 한 줄 더(작가 입력 「이 사람」 0) · 「형제」를 영역 말에서 뺌(비겁 동료 · 친구, 월주 일터 · 사회, 형제궁은 이름만 — 쉬운 뜻 「곁의 동료」, C6 그대로) · 달 장 「본문 소제목 하나 + 해 볼 것」 + C35 후보 · C33 · C34 후보 그대로.
- 2장: N1 지침의 고객 문장 꼴을 지시형으로(「두 대운에 비슷한 분량」 · strongSelf 깎는 말 예시 뺌 · 결과지 사실 줄과 지시 분리) + C36 후보(지침 · 노트 12자 되풀이, 「」 정해 준 말 · 노트 사실 문장 뺌) · N2 단어 카드 「」 + C24 관형형 뒤 조사(은 · 을 · 도 · 만 포함) · N3 숨은 글자 십성(「진 속 계(정관)」) · N4 결과지 · 사실 줄 대운 연.월(엔진 그대로) · N5 구간 함수 하나(read.ts leanBand — 극 60 이상 + · 40 이하 −). 지침 paid-writer-v11.
- 다시 검사 r1~e1 29권: 후보 832 → 883(C24 0 → 36 · C35 0 → 7 · C36 0 → 8, 나머지 같음). e1-P4 지침 노출 4곳은 겹침 5~10자라 C36(12자)에 안 잡힘 — 원천(지침 문구)을 고침.
- P-2 판독본: PAID-PLAN 「P-2 경우 목록」대로 21권(궁합 6유형 · 시간 모름 6종 · 여성 연애 · 출생지 둘 · 친구 0 · 부족 · 시진 경계 둘 · 상대 측정 없음 · MBTI 없음) + 궁합 7유형 표. 고친 것: 궁합 장면 카드가 scenes.love로 넘어가 연인 밖 6유형에도 area 「사랑」이 붙던 것(연인 · 종합 입력 해시 그대로). 경우 인물 P1b · P2b(시진 경계 — P2 23:40은 모든 방식이 자시라 줄이 안 붙음).

### 2026-12-03 P2-A 답 → P2-B(호출 0)
- 1: P2-C는 2권(단계 $2.00) — 궁합 부모-자녀 K1 측정 없음(MBTI 구매자 입력 ESFJ) × P1 B + 연애 P1(여성). 검수 뒤에 만든다. 연애 P3은 판독본만.
- 2: 카드도 판정도 없는 장은 계획에서 뺀다(6종 공통, 1장 「한눈에」는 남김) — `edit.ts` finalizePlan = dropEmptyChapters(번호 다시 매김) → withScenePlaces. 빠지는 책은 지금 연애 P3 하나(「나를 지키는 사랑」).
- 3: 연인 · 부부 밖 궁합은 일주 뜻 「속마음과 배우자 자리」 → 「속마음 자리」, 좋은 면 · 과사용의 배우자 · 남편 · 아내 · 연인 · 애인 · 연애 줄은 뺌(`compat.ts` forType). 장면 장소는 COMPAT_PLACES(동료 · 상사 · 사업 = 일터 · 모임 · 온라인, 친구 = 모임 · 이동 · 온라인, 부모-자녀 = 집 · 가족 · 이동). 장소가 다 찬 장은 여는 꼴 「장면부터」를 고르지 않는다(판독본에서 찾은 모순).
- 4: PaidPerson.mbti(구매자 입력) · inputMbti. 한쪽이라도 측정 없음 → 주제 점수 = 다른 MBTI 글자 축 수 + 이어진 원국 관계 수(v5 relation dimensionTags |값| ≥ 0.5가 장면 차원에 있음) → 유형 필수 → 장면 DB 순서. 측정 있는 쌍도 마지막 동점은 DB 순서(영문 키 순 없앰 — 연인 밖 5유형 주제가 바뀜). 「누가 어느 쪽」은 측정 없는 쪽은 MBTI 글자 네 축만. 경우 인물 K1nm(새) · P2nm(ISTJ).
- 5: 「내 답으로 계산한 유형」(`measure/mbti.ts`, 무료 거울 규칙)은 MBTI 장 글감에만(장면 없음 · 근거 줄 표시 · 장 노트 · 결과지 줄), 판정 렌즈 · 작가 입력 사람 칸 · 궁합 맞는 곳 장에는 안 씀.
- 6 시진 경계 그대로 · 9 C36 12자 그대로.
- 7: 검수 목록 `~/Desktop/gyeol-review/paid-01/P2-review-list.md`(키 5 + mbti-strengths 11유형 + 그 밖 검수 전 키 9). reviewed.json은 그대로.
- 8: ① 「친구 1명이 고른 단어」 ② 시간 모름 대운: 표 연도만(「甲午 2003~2013」) + 표 아래 「태어난 시간을 몰라 대운이 바뀌는 달은 3~7월 사이로만 알 수 있어요.」 + 노트 · 카드 「2033년 3~7월 사이」.
- 다시 검사 r1~e1 29권: 후보 883 → 883(11개 검사 모두 같음). 작가 입력: 표준 22권 중 20권 해시 같음(연애 · 대운 P3만 바뀜).

### 2026-12-03 P2-B 답 → 고치기(호출 0) → P2-C 입력 확인에서 멈춤
- 0장: 측정 글감은 v4 구간 함수(leanBand)로 — 기운 쪽 80% 이상(뚜렷)은 양 끝 글감(lines), 60~79%(조금)는 bank-v2 「조금」 구간(낮음 20-39 · 높음 60-79) 글감 `mild` 40줄(`measure-lines.json` v2, `import-measure-lines.ts` 넷째 인자). 키 `measure-lines:{면}:{low|high}:mild`. lines · others · mids · maps는 바이트 그대로.
- bank-v2 표시(덕짱 AskUserQuestion (가)): 〔친구〕 변형은 늘 거르고 〔dup〕은 같은 칸에서 이미 고른 변형과 겹칠 때만 거름. dist 20-39 direct[0]은 뺌(답 1장). 공감 높음 · 풍자 높음 mild는 장면 칸 없음.
- 1장: reviewed.json에 28키(측정 글감 12 · mild 2 · `bank:attach.secure.self[0]` · `paid:map-near:attach.secure.dist-mid` · mbti-strengths 12유형). MBTI 강점 16유형 64칸 해요체 — `src/data/paid/mbti-strengths-haeyo.json` → review.ts TEXT_FIXES(ENTP[2] 「텁니다」는 「터요」로 읽음).
- 1장 「~에 가까움」(덕짱 AskUserQuestion (가) — 가운데 면마다 따로): `src/data/paid/map-near.json` 8칸. 지도 유형은 60 이상만 높음이라 가까움은 안정형 2 · 불안형 · 회피형 · 공격형 · 수비형 · 유유자적 2에서만 생기고(불안-회피형 · 전천후는 안 생김), 안정형 · 거리 가운데만 통과, 나머지 7은 초안(이름 · 근거 줄만). 친구 쪽 지도 「가까움」은 그대로(답 밖).
- 2장 2 (가): 유형 필수 주제는 건너뛰지 않는다(`compat.ts`) — 연인 P1×P2nm에 「연락과 기다림」이 든다.
- 다시 검사 r1~e1 29권(--guidance): 후보 883 → 883, 후보 줄 29권 모두 같음.
- P2-C 입력 확인(`tools/paid/p2c-input.ts 2026-12-03 <md>`): 작가 입력 검사 0 · 0, 거리 · 회복 mild 글 OK, **연애 P1 s5 공감 74% = `measure-lines:emp:high:mild` 검수 전(draft)** → 지시대로 두 권 다 부르지 않음. run.ts 회차 c4(상한 $2.00) 붙여 둠.

### 2026-12-03 P2-C 답 → 검수 반영(호출 0) → P2-C 1권 · 차단 C24로 멈춤
- 1장: mild 40줄 · 나 쪽 「~에 가까움」 7칸 통과 — reviewed.json 45키(83 → 128). 표의 고침 6칸 · mild 1인칭 정리 10칸은 `src/data/paid/measure-fixes.json` → review.ts TEXT_FIXES(칸 전체 글 바꿔 끼움, 원천 그대로). 「"내가 할게"」(남의 말)는 그대로. 가까움 · 불안형 고침은 가까움 글 전체를 from으로 — 뚜렷한 불안형 지도(뱅크 `attach.anxious.self[0]`)의 같은 「내 마음을」은 안 바뀜(P2-C 보고 질문 2).
- 2장 4 · 덕짱 AskUserQuestion (가): 친구 지도가 「가까움」이면 내 유형과 상관없이 친구 문장에서 친구의 가운데 면 문장을 뺀 초안(`map-near.json` attachOthers 4칸, 키 `paid:map-near:attachOthers.*` — P-6 전 검수, 그때까지 이름 · 근거 줄만). 「둘이 다름」은 두 지도가 다 뚜렷할 때만, 내가 가까움 · 가운데면 친구 문장. 지금 인물 중 걸리는 사람 0.
- 입력 확인 걸림 0(K1nm × P1 B 검수 키 2 · 연애 P1 14 모두 통과, draft 0, 거리 · 회복 mild) → c4 `run.ts --round c4 --budget 2 --as-of 2026-12-03`.
- K1nm × P1 B: $0.3846 · 6,216자 · 247초 · 후보 5(C24 1 · C28 2 · C23 2) · **차단 1(C24 2장 「일간 사이 → 일간 사가」)** → run.ts 종료 6, 연애 P1 안 부름. C24 SINGLE_JOSA가 「일간」 뒤 한 글자를 천간 · 지지 구분 없이 봐서 「사이」를 사(巳) + 이로 읽은 것 — 「~간 뒤 천간만 · ~지 뒤 지지만」으로 좁히면 저장 31권 C24 1 → 0(빠지는 건 이 건뿐, 호출 0 계산 · 코드는 안 바꿈).
- 검증: paid 295 통과(새 p2c2Fixes 8) · tsc 0 · lint 0 · typecheck:all 25 · 전체 8파일 14건(기준선 그대로).
- 남은 검수 전 측정 칸(지금 인물에게 안 나옴): 뚜렷 글감 12 · 가운데 줄 19 · 남 카드 문장 87 · 지도 9 · 친구 쪽 가까움 4. mild 밖 1인칭: 뚜렷 4줄 · 남 카드 74줄 · 가운데 1 · 뚜렷한 불안형 지도.

### 2026-12-03 P2-C2 답 → 고치기(호출 0) → 판독본 → P2-D 1권(연애 P1)
- 1장 1 · Q4: C24를 「~간」 뒤 천간만 · 「~지」 뒤 지지만으로 좁힘(textChecks STEM_JOSA · BRANCH_JOSA). 저장 30권 다시 검사 후보 888 → 887(c4 K1nm C24 1 → 0만).
- 1장 2: mild 밖 1인칭 81칸(뚜렷 5 — emp:high 과사용 「나까지」 포함 · 친구 쪽 74 · 가운데 1 · 뚜렷 불안형 지도 1) → `measure-fixes.json` v2 kind 「1인칭(P2-C2)」 → TEXT_FIXES(84 → 166). 측정 글감 전체 1인칭 0(시험). 검수 키 128 그대로.
- 1장 3: `tools/paid/p2-review-list-2.ts` → `P2-review-list-2.md`(뚜렷 12 · 가운데 19 · 남 카드 87 · 지도 9 · 친구 쪽 가까움 4, 1인칭 고친 68칸은 고치기 전 글 함께). P-6 전 검수.
- Q1(AskUserQuestion 「주제 + 장면」): `src/data/paid/compat-scenes.json` age — 자녀(B) 기준일 만 나이 18 이하 / 19 이상, 주제 · 장면 태그, 태그 없는 주제는 안 씀, 진로 · 용돈은 나이별 장 이름. K1nm × P1 B 6~9장 독립 · 명절 · 진로 · 용돈 → 명절 · 독립 · 연락과 안부 · 돌봄 역전.
- Q2(AskUserQuestion 「장면별 역할 표」): 같은 파일 roles(부모-자녀 41줄 · 상사-팀원 52줄, 구체 글 기준) → compat.ts sceneLine · nameRoles가 이름(「당신」 · 「상대님」)으로. 지침 paid-writer-v12(「한쪽 · 다른 쪽」 안 씀 + 장면 몫이 notes 「누가 어느 쪽」과 어긋나면 notes를 따름). C23 「한쪽은 / 다른 쪽은」 역할 유형은 2번까지. 장면 줄 「한쪽」 K1nm 1 → 0 · K1 6 → 0 · P4×P2 B 11 → 0.
- Q3: 장면 DB allowance[2] 「~면 ~면」 1줄 TEXT_FIXES(궁합 장면도 fixText). DB 전체 겹침 꼴 38(따옴표 밖 17) — 나머지 16줄은 보고 부록 2.
- 입력 확인 ④ 측정 카드 1인칭 0(입력 전체 1인칭 38은 참고) → 걸림 0 → c4 `run.ts --round c4 --budget 2 --as-of 2026-12-03 --product love:P1`.
- 연애 P1: $0.6750 · 8,970자 · 438초 · 후보 6(C6 1 「'등산 모임 언니'」 가족 말 · C1 3 · C23 1 · C11 1) · 차단 0. 원고 본문 1인칭 2문장(7장 b1 MBTI 강점 · 11장 z5 v5 자미 자녀궁 — 측정 밖 카드 글).
- 검증: paid 312 통과(새 p2dFixes 17) · tsc 0 · lint 0 · typecheck:all 25 · 전체 8파일 14건(기준선 그대로).

### 2026-12-03 P2-D 답 → P2-E 고침(호출 0) → P-3 설계안 → 「P3-설계」에서 멈춤
- 1장 1: 작가 입력 전부의 따옴표 밖 1인칭 → 「당신」(상대 카드 「○○님」) — `textChecks.firstToSecond`(prompt `cl.who` · `cl.fp` 카드 이름 · `judgementFor` · 장 질문 · notes는 「」 안까지). 이름표(`FP_KEEP`) · 「」 안 대사 · 「나다 · 내다」 꼴은 그대로. 남은 4줄 TEXT_FIXES(년살 1 · 명궁 「나 칸」 3). 우리 글 「내 결」 → 「측정 결」 · 질문 4 · 계산 유형 note · 명궁 「자기 자신」 · 행동 차원 양끝 말 4(`assemble.DIM_POLE_FIXES`). C37(후보) 원고 지문 「내 · 내가 · 나를 · 나에게」.
- 1장 2: C6 따옴표 안 별명 제외. 1장 3: 「~면 ~면」 16줄 중 5줄(궁합 장면 3 · 자미 2). R1: 거리 ↔ 독립성 대응표(HELD 2). R2: C33 「갈리는 지점 · 모순이 아니라」 2번 + 지침. R3: 출처 = fusion 규칙 장면 → 지침 「측정 숫자에는 그 면의 문항 · 답 근거만」. 작가 지침 v13.
- 숫자: 작가 입력 1인칭 277권 7,560곳 · 760글 → 56곳 · 30글(모두 「」 안 또는 「나다」 꼴, 따옴표 밖 0). 다시 검사 31권: C37 0 → 216(옛 원고) · C6 55 → 54 · C33 8 → 18 · 차단 45 → 45 · 후보 885 → 1,110. 판정: P1 dim:independence 갈림 → dist 갈림(측정 + 자미 ↔ 명리), P2 dist 일치 새로, P4 dist 단독 새로. 궁합 동료 · 친구 상담 장 순서 바뀜(R1 곁효과).
- 검수 전 키 새로 2: `bank:facets.dist.agree.low[0]`(P1 계열) · `.high[0]`(P2 계열) — 답 전에는 이름 · 근거 줄만.
- 검증: paid 324 통과(새 p2eFixes 12) · tsc 0 · lint 0 · typecheck:all 25 · 전체 8파일 14건(기준선 그대로).
- 도구: `tools/paid/p2e-first-person.ts <기준일> <out> --n 40 <명세…>`(작가 입력 · 지식 DB 1인칭) · `tools/paid/judge-snap.ts <out> <기준일> <명세…>`. 전후 원본 `~/Desktop/gyeol-review/paid-01/P2-E/`.
- P-3 설계안 `~/Desktop/gyeol-review/paid-01/P3-design.md`: 감독(30분 · 재시도 · 비용 상한 · 환불)은 그대로, 빌드 함수만 `GenerationEnv.build`로 바꿔 끼움(`paid/publish.buildPaidV1Snapshot`). 주문 묶음 `bookGeneration.version = "paid-v1"` + `inputSnapshot.paidV1`, 상품 목록 `PAID_V1_PRODUCTS`(코드 상수, 빈 배열). 발행은 `paid_report_snapshots.snapshot_json` productVersion "paid-v1". 마이그레이션 1개(`paid_partner_invites` + `report_access_by_version` v5 · paid-v1 기한 없음). 측정은 `mirror_snapshots` id만 주문에.

### 2026-12-03 P3-설계 답 → P3-1~P3-5(호출 0) → P3-6 배관 1권 FAIL → 「P3」에서 멈춤
- 답 1장: 1 R1 2키 통과(reviewed 130) · 2 곁효과 그대로 · 3 차단 기계 빼기(책 3문장 · 장 1/3 미만, 넘으면 전체 다시 → 결론) · 4 끊김 이어 쓰기 1회(쓰다 만 장 버림) · 5 입력 검사 걸림 → 호출 0 · 환불 · 알림 + 결제 준비 미리 검사(로컬 254ms) · 6 만 19세(받는 사람 기준, 법정대리인 없음) · 7 mirror/02 측정 표 로컬만 · 8 결제 경로만. 2장: 배관 1권 「일부러 끊고 이어 쓰기」 · 알림은 처리 봇 경로.
- 코드: P3-1 마이그레이션 `20261204100000_paid_v1_core.sql`(초대 표 · paid_invite · paid-v1 기한 없음) + 되돌림 사본 / P3-2 `paid/order/input.ts` · `measure/store.ts` · `flags.ts`(`PAID_V1_PRODUCTS = []`) / P3-3 `paid/publish.ts`(buildPaidV1Snapshot · buildContinuationInput · 기계 빼기) · `snapshot.ts` / P3-4 prepare 라우트 paid 갈래 · `paidRuntime` · `paidJob` · 감독 빌드 주입 · `paid/order/{alerts,invite,job,prepare}.ts` / P3-5 `storedReport`(paid 검사기 · `paidV1StoredDraft` · `readableStoredBook`) · `PaidV1TempView` · 열람 화면 판 목록.
- 검증: P3 새 시험 8파일 56(p3Sql 9 · p3Input 10 · p3Build 13 · p3Wire 9 · p3Job 8 · p3Read 5 · p3Golden 1 · p3Answers 1) · paid 36파일 380 통과 · tsc 0 · lint 0 · typecheck:all 25 · 전체 8파일 14건(기준선 그대로). v5 골든: v5 4권 · v4 3권 storedBook · 발행 검사 · BookReading · BookReader 모든 쪽 sha256 같음.
- P3-6(실제, 로컬 DB · 로컬 서버 3230, 토스 · 텔레그램 주입): 종합 P1 유나, 첫 호출에 `stop_sequences ["\n## 8."]` → 1~6장 저장 · 7장 버림 → RETRYING → 122초 → 이어 쓰기(7장부터) 출력 한도 23,216(주문 상한 $1.19 − $0.8617) → thinking_exhausted 344자 → second_failed → FAILED_REQUIRES_ATTENTION · 환불 요청(주입). 1차 출력 79,665 / 80,000(지금까지 종합 C4 28K~59K). 제목 연속 같음 · 이어 쓰기 되풀이 문장 0. 모의(`--mock`, 호출 0)는 이어 쓰기 → 발행 → 임시 보기 11장 → 서재까지 통과.
- 도구: `pnpm exec tsx --import ./tools/paid/server-only-stub.mjs tools/paid/p3-pipeline.ts [--mock | --budget <상한>] --base http://localhost:3230 --out <폴더>`(로컬 서버 `PORT=3230 pnpm dev:v5`). 로컬 DB에 이번 시험 주문들 · 예전 작업 `am_wait_annual1`이 남아 있다(로컬만).

### 2026-12-03 P3 답 2 → P3-7a(호출 0) → 「P3-7a」에서 멈춤
- 답(`~/Desktop/gyeol-review/paid-01/P3-answer-2.md`): P3-6 FAIL은 첫 호출 생각(66,818 · 첫 글 473초)이 문제 → 지침 줄이기(B) · 이어 쓰기 계산 하한 · medium(C) · 대략 시각 · 원장 「paid」(D). 7b · 7c는 하지 않음.
- B: `PAID_WRITER_SYSTEM_V14`(`paid-writer-v14`, 만들기만 — 기본 v13 그대로) · `PAID_GUIDES` · `buildWriterInput({ guide })` · `buildProductBook(…, guide)` · 세운 · 대운 `UNIT_RULES_V14`. 지침 2,681 → 2,331토큰(v6 2,343 이하) · 횟수 줄 8 → 0 · 세운 · 대운 덧붙임 횟수 줄 5 → 0.
- C: `continuationMinTokens`(남은 장 × 장당 본문 실측 중앙값 × 1.3 + 36,000) · `CONTINUATION_THINKING`(medium). 첫 호출은 high · 하한 16,000 그대로.
- D: `resolvePaidBirthTime` precision "approximate"(시진 가운데 태양시 → 출생지 시계, `clock`) · `LINE_APPROX_SLOT` · `paidSlotOptions`(화면 P-4용 12칸) · 주문 입력이 시진을 받음 · `ledgerKindOf` paid → 「paid」 · 「paid-continuation」.
- 검증: p37a 14 · paid 37파일 394 통과 · tsc 0 · lint 0 · typecheck:all 25 · 전체 8파일 14건(기준선 그대로) · 다시 검사 31권 후보 1,118 → 1,118(책마다 같음).
- 보고 `~/Desktop/gyeol-review/paid-01/P3-7a.md`.

### 2026-12-03 P3-7a 답 → P3-7b 1권(종합 P1 · v14 · summarized) → 「P3-7b」에서 멈춤
- 답(`~/Desktop/gyeol-review/paid-01/P3-7a-answer.md`): 7a PASS · 뺀 줄 18 되살림 없음 · notes (다)(v14만 「다른 장의 장면 · 대사 · 비유 명사를 다시 쓰지 않는다」 뺌) · 7b · 7c 생각 표시 summarized · 감시 안 · 15자 줄은 7b 뒤. 7c는 하지 않음.
- 준비 bfee4346(호출 0): `edit.ts SCENE_NO_REPEAT` · `prompt.ts guideNote`(v14 입력에서만 「첫 장면 장소: X.」) · `LlmThinkingSetting.display` · `thinkingKey` 끝 「:summarized」(표시 없는 키 그대로) · 스트림 `thinkingText`(저장은 run.ts 개발 책 json `thinkingSummary`만) · `run.ts --guide v13|v14 --thinking-display summarized` · `writerRequest` · r6 상한 $1.00. 시험 p37b 10(v13 P1 원문 키 ad71eea9 고정). 종합 P1 v14 입력: 금지 0 · 1인칭 0(이름표 34 빼고) · 지침 2,331 · 입력 13,761(notes 685 → 509).
- 7b r6-P1-C4(23:33~23:41 KST, 기준일 2026-12-03): complete · $0.7162 · 입력 31,428 · 출력 65,336(생각 50,581 · 본문 14,755) · 첫 글 368초 · 451초 · 11,617자 · 후보 13(C37 4 · C23 5 · C16 2 · C17 2) · 차단 0 · 원장 종류 「paid」 · 원문 키 979c06fb. 생각 요약 46,910자(영어, 문단 202). 통과 기준 중 출력 60K 이하 미충족(65,336).
- 다시 검사(--guidance): 31권 1,118 그대로 + r6 13 = 1,131. 1,000자당 r6 1.12 · r5 1.53.
- 보고 `~/Desktop/gyeol-review/paid-01/P3-7b.md`, 원고 `~/Desktop/gyeol-review/paid-01/r6/P1-C4.md`(+ 같은 책 json `.raw.json`).

### 2026-12-04 P3-7b 답 → P3-7c 배관(종합 P1 · v15 · 끊고 이어 쓰기 → 발행 · 임시 보기 · 서재) → 「P3-7c」에서 멈춤
- 답(`~/Desktop/gyeol-review/paid-01/P3-7b-answer.md`): 7b PARTIAL → v15(= v14 + v13 두 줄: 보완할 점 「장마다 한 번까지」 · 독자 3인칭 · 1인칭 줄) · 교차 장 단독 판정 중복 빼기 · 7c 진행. 출력 65K는 받음. 감시 안 · task_budget은 7c 뒤.
- 예산(덕짱 12-04 채팅 승인): 「주문 상한 운영 기본값 계산」($1.65)과 「합 $1.10」이 관문(누적 + 이 호출 최악)에서 함께 안 됨 → 이번 실행만 $1.66.
- 준비 a987f910(호출 0): `PAID_WRITER_SYSTEM_V15`(`paid-writer-v15`) · `guideNote` · 세운 · 대운 `UNIT_RULES_V14`는 v14와 같음 · `edit.ts dedupeSolos` + `books.ts planOptionsOf`(v15 계획만) · `publish.ts PaidBuildDeps.paidGuide · firstThinkingDisplay`(개발 배관만 — 운영 v13 · 표시 없음) · 발행본 판 이름 = 입력 판 · `p3-pipeline --p37c` · `run.ts --guide v15`. 시험 p37c 13(v13 키 ad71eea9 · v14 키 979c06fb = 7b 실제 키).
- 계획 전후(v14 → v15, 빠진 단독): 종합 P1 j13 · P3 j6 · P4 j15, 커리어 P1 j13 · P4 j15, 연애 P3 j7(MBTI 단독 — 유형 카드가 겹쳐 빠짐) · P4 j15. 궁합 · 세운 · 대운 같음. G1 따라 컨설팅 카드 배치가 바뀐 장: 종합 P1 8 · 9 · 10장, P4 10장, 커리어 P1 8장.
- 다시 검사(HEAD eaf186b3 → 지금, --guidance): 32권 1,131 → 1,131(31권 1,118 · r6 13, 책마다 같음).
- 7c(10:47~10:58 KST, 주문 po_p37c_mx8bqe6j · report_38d0bd0e…): 1차 v15 high summarized — 8장 머리에서 끊음 · 저장 1~6장 · 469초(첫 글 400초) · 입력 31,476 · 출력 67,063(생각 53,928) · $0.7336. 2분 뒤 2차 이어 쓰기 medium — 7~11장 · 생각 0 · 첫 글 0.9초 · 42초 · 입력 40,101 · 출력 6,130 · $0.1415 · 한도 80,000(남은 주문 상한 $0.92). 발행 COMPLETED · 열람 검사 ok · 임시 보기 11장 · 서재 있음 · 장 번호 · 제목 이어짐 · 되풀이 문장 0 · 차단 0 · 후보 12(C17 4 · C23 3 · C16 2 · C37 1 · C11 1 · C6 1) · 1,000자당 1.06 · 운영 알림(잡아 둠) 이어 쓰기 1.
- 생각 요약 갈래 표: 서브에이전트 2회 모두 Anthropic 안전 장치(`reasoning_extraction`)로 멈춤 → 만들지 못함(덕짱에게 전달).
- 보고 `~/Desktop/gyeol-review/paid-01/P3-7c.md`, 원고 `~/Desktop/gyeol-review/paid-01/P3-7c/p37c-manuscript.md`(+ 호출 원문 · 결과 json · 열람 html).

### 2026-12-04 P3-7c 답 → P3-8(호출 0) · P-4 설계안 → 「P3-8 · P4-설계」에서 멈춤
- 답(`~/Desktop/gyeol-review/paid-01/P3-7c-answer.md`): 7c PASS · v15 채택 · 생각 요약 갈래 표는 하지 않음 · 생각 표시 기본 「표시 없음」(운영 · 개발 도구 모두) · 교차 장 규칙 ①(MBTI 유형 카드는 비교에서 뺌) ②(같은 책 시선 장 2~5장 계획 카드도 비교) · 감시 · task_budget 안 함 · 출력 한도 80K 그대로.
- 덕짱 12-04 선택: c · d는 **v15 길에만**(v13 · v14 입력 · 해시 고정 시험은 기록 그대로) · 궁 지지는 「명궁(술궁)」 꼴, 子 · 未 · 申만 「지지 자 · 미 · 신」(자궁 · 미궁 · 신궁/身宮과 겹침).
- a: `prompt.ts PAID_DEFAULT_GUIDE = "v15"` — 상품 입구 `books.ts buildProductBook` 기본값 → 발행 빌더(`publish.ts`) · 결제 전 점검(`order/prepare.ts precheckPaidV1`, 명시) · `tools/paid/run.ts` 기본 지침. 낮은 층 `buildWriterInput` · `annualBook` · `majorBook` 기본은 v13(기록). PAID_V1_PRODUCTS 빈 배열 그대로.
- b: `edit.ts dedupeSolos(others, solos, planCards)` — 비교에서 mbti 렌즈 카드 뺌, `LENS_CHAPTERS`(measure · myeongri · ziwei · mbti) 장 카드를 비교에 넣음. 계획 전후(7c v15 → 지금): 빠짐 종합 P1 j14(천문성 = 3장 카드) · 종합 P3 j4 · 커리어 P3 j6 · j4 · 종합 P4 j13 · 커리어 P4 j13, 되살아남 연애 P3 j7(MBTI 단독), 그대로 커리어 P1 j14 · 연애 P4 j12(카드 없는 단독). 「한 렌즈만 말하는 결은?」 질문 빠짐 5권 · 생김 1권(연애 P3). 컨설팅 카드 배치 바뀜: 커리어 P3 6~9장(G1 따라). 궁합 · 세운 · 대운 같음.
- c: `prompt.ts palaceBranchKo` · `inputFixV15`(v15 입력 전체 글에 적용). 검사 C38(후보, 차단 아님) `textChecks.ts BRANCH_SEAT` — 지지 한 글자 + 띄어 쓴 「자리」. 걸린 수: 31권 · r6 0, 7c 1(4장 「술 자리 명궁의 천동」).
- d: 8장 비교표 장면 출처 = `src/data/knowledge-v5/myeongri/shinsal-01.json` 장성살(`shinsal:TWELVE_JANGSEONGSAL`) `scenes.money[2]`. 태그에 계획 축이 없어 확실한 결 핵심어(C25)로 안 걸림 → 데이터 고침표 `src/data/paid/input-fixes.json`(v15 입력에만, `fixInputText`).
- e: 생각 표시 — 운영 `publish.ts`는 이미 표시 없음, 개발 도구 `run.ts writerRequest`는 `--thinking-display` 없으면 안 보냄, `p3-pipeline`은 `--p37c`에서만 첫 호출 표시 주입. 시험으로 고정.
- 다시 검사(`recheck-all --snapshot p37c=…@P1` 새로): 33권(31권 · r6 · 7c) 후보 1,143 → 1,144(+1 = 7c C38), 다른 칸 같음.
- 시험: p38 + 고친 시험 81/81 · paid/llm/writer 1,254/1,255(writerThinking 5초 시간 초과 — 혼자 돌리면 18/18) · 전체 6,490 통과 · 실패 14(P3-7c 전체 실행과 같은 14건, 신규 0) · tsc 0 · lint 0 · typecheck:all 25(기준선, 7c의 `p3-pipeline.ts` totalMs 오류 고침).
- P-4 설계안 `~/Desktop/gyeol-review/paid-01/P4-design.md`(호출 0, 화면 코드 0) — 1~8번 + 정할 것 5.
- 보고 `~/Desktop/gyeol-review/paid-01/P3-8.md`.

### 2026-12-04 P3-8 답 → G1 풀기 · 「균형」(v16) · P-4a 스위치 · 상품 소개(호출 0) → 「P-4a」에서 멈춤
- 답(`~/Desktop/gyeol-review/paid-01/P3-8-answer.md`): P3-8 PASS · 단독 7개 받음 · 커리어 P3 9장 채움(G1 풀기) · 결과표 「戌(술)」은 P-4e · 공유 연다(P-4g) · 「1장 먼저 읽기」 대신 결과지 표 먼저 · 대기 문구 넷(P-4d) · 이용권도 paid(P-6 전) · 측정 `next` 칸(무료 R6) · 「가운데」 → 「균형」(v16).
- 덕짱 12-04 선택: v15는 **7c 실제 입력 그대로**(원문 키 9e661ca3 · 해시 1a83163d 고정 시험) — P3-8의 궁 지지 꼴 · 고침표 · 단독 규칙 ①②는 「균형」 · G1 풀기와 함께 v16으로. v16 sides 줄에 문장 꼴 예를 붙임.
- 1장 2: `edit.ts` 컨설팅 장 카드가 `G1_THIN_CARDS`(2)보다 적으면 그 장에서만 G1 상한 3(`JUDGEMENT_CONSULT_MAX_THIN`)으로 다시 고르고 장에 `g1Max: 3`. 검사 C11 판정 줄은 `judgementConsultLimit`(같은 함수 — 판정이 지난 컨설팅 장 가운데 푼 장이 있으면 3). 41권 계획 전후: 바뀐 장은 커리어 P3 9장 하나(b4.mind → m2.mind · b4.mind).
- 2장: `prompt.ts` v16 = v15 지침 두 줄(sides 「균형(53)」 + 문장 꼴 예 · careful 「스스로 매긴 점수가 균형」), 입력 고침 `inputFixV16` = 「가운데」 → 「균형」 고침표(`MID_TO_BALANCE`) + 궁 지지 꼴 + 카드 글 고침표. 결과지 표(`sheet.ts`)도 「균형」. 운영 기본값 `PAID_DEFAULT_GUIDE = "v16"`, v16 계획 = 시선 장 단독 규칙 + G1 풀기(`planOptionsOf`). 검사 C39(후보) `textChecks.ts midWordHits` — 측정 뜻 「가운데」만(숫자% 뒤 · 끝말 꼴).
- 3장(P-4a): `flags.ts paidV1Open()`(= PAID_V1_PRODUCTS 하나라도, 지금 거짓). 상품 소개 `components/book/PaidIntro.tsx`(입력 0단계 FortuneIntro 자리, `paidProducts`에 든 상품만 — 운영은 빈 배열이라 지금 화면 그대로). 값 `lib/paid/intro.ts`: 가격 = 결제 카탈로그, 장 목록 = `src/data/paid/intro-toc.json`(paid 명세 계획에서 만듦 — `NODE_PATH=tools/llm/shim pnpm exec tsx --import ./tools/paid/server-only-stub.mjs tools/paid/intro-toc.ts`, 시험이 같은지 본다), 시간 줄 「책은 보통 8~11분 걸려요 · 30분 안에 못 드리면 자동 취소」. 캡처용 개발 화면 `/dev/paid-intro?product=<slug>`.
- 다시 검사(33권, C39 더함): 후보 1,144 → 1,191(C39 0 → 47, 25권), 다른 칸 같음.
- 시험: p4a 15/15 · paid · book · sharing · app · account · components 1,568 통과(실패 2파일 = 기준선 chapterTitles · paidDeliveryCompleteness) · 전체 6,506 통과 · 실패 14(기준선과 같은 14건, 신규 0) · tsc 0 · lint 0 · typecheck:all 25(기준선).
- 보고 `~/Desktop/gyeol-review/paid-01/P-4a.md` · 캡처 `~/Desktop/gyeol-review/paid-01/P-4a/`(6종 × 아이폰 13 WebKit DPR 3 · 데스크톱 1440).

### 2026-12-04 P-4a 답 → 2장 a~f(호출 0) · P-4b 입력 칸(P4-design 3절 ①~⑤) → 「P-4b」에서 멈춤
- 답(`~/Desktop/gyeol-review/paid-01/P-4a-answer.md`): P-4a PASS · 소개 한 줄 6개 · 시간 줄 교체 · 얇은 마음 장 카드 한도 3곳 · C39 소제목 · 열람 「균형」 · 목차 안내 줄 상품별 · 궁합 「(연인 예)」 · 소개 h1 = 상품 이름 → P-4b. 궁합 초대(⑥)는 P-4f, 만 19세(P-4c)는 안 함.
- 얇은 마음 장: `edit.ts` G1을 풀어도 카드가 `G1_THIN_CARDS`보다 적은 컨설팅 장에서만 카드 한도 2곳 → 3곳(`CARD_CONSULT_MAX_THIN`, 장에 `cardMax: 3`, v16 `cardRelax`). 검사 C11 카드 줄은 같은 함수 `cardConsultLimit`. 41권 계획(G1만 → 카드도): 바뀐 책 6(종합 P1 · P1u · P1b · P3 · P1nm 마음 장 카드 1 → 5, 연애 P3 마음 장 새로 8장 · 뒤 장 번호 +1).
- C39는 `###` 소제목도 본다(후보). 열람 경계 `lib/paid/reader.ts paidReaderDraft`(결과지 · 사실 줄만 「균형」, 장 본문 · 저장본 그대로) — `storedReport.tsx paidV1StoredDraft`. 고침표는 `lib/paid/balance.ts` 한 곳(prompt.ts가 다시 냄).
- 소개: `intro-toc.json` v2에 `varies`(시간 미상 · 관계 · 상대 측정 · 짝 탐침 계획을 맞대어 뽑음, `introVaries`) → 안내 줄 「대표 목차예요. ○○에 따라 장이 조금 달라져요.」. 세운은 바뀌는 까닭이 없어 머리 「목차」 · 안내 줄 없음. 궁합 「대표 목차(연인 예)」 + 「관계를 고르면 그 관계의 장면으로 바뀌어요.」. 큰 제목 h1 = 상품 이름, 「이 책의 주인공」 h2는 입력 칸 바로 위.
- P-4b 칸(paid 상품만, 운영은 빈 배열이라 그대로): `components/book/PaidFields.tsx`(양력 · 음력 · 음력 윤달 · 태어난 곳 시 · 도 → 시 · 군 / 해외 찾기 / 모르겠어요 · 측정 확인 · 안내 카드 · MBTI 없음 줄) · 값 ↔ json.paid `lib/paid/order/screen.ts`(`paidClaimOf` · `paidPersonErrors` = 서버 기준 · `paidSlotChoices` = 출생지별 12칸). 조회 `GET /api/paid/measure-status`(latestMeasureSnapshot · 계산 유형) · `GET /api/paid/places?q=`(해외 도시, 최대 10) — `paidRoutesEnabled()`(열림 또는 개발)일 때만, 아니면 404. `paidSlotOptions`는 `time/slots.ts`(화면에서 씀, resolve.ts가 다시 냄). `BookCheckout` → `runDevTossCheckout({ paid })` → 결제 준비 `json.paid` → `normalizePaidV1Input`. adult19는 P-4c 전이라 false(서버가 PAID_ADULT_CONFIRM_REQUIRED), receiver는 P-4f 전 A.
- 측정 다녀오기 주소 `paidMeasureHref(slug, appPath="/start")` = `<무료 시작>?next=/report/new?product=<slug>` — next 칸은 무료 R6, 시험은 대역. 개발 검수 화면 `/dev/paid-intro?product=<slug>&measure=none|login&mbti=XXXX`(조회 대신 주소 값).
- 다시 검사(33권): 후보 1,191 → 1,195(C39 47 → 51, 소제목 4), 다른 칸 같음.
- 시험: p4b 26 · paid 42파일 472 · 열람 · 서재 · 공유 12파일 214/214 · v5 입력 · 결제 17파일(기준선 실패 7) · 전체 6,532 통과 · 실패 14(기준선과 같음, 신규 0) · tsc 0 · lint 0 · typecheck:all 25(기준선). BookForm 측정 훅은 기존 효과들 뒤(훅 차례 시험 TicketShopInteractions 그대로).
- 보고 `~/Desktop/gyeol-review/paid-01/P-4b.md` · 캡처 `~/Desktop/gyeol-review/paid-01/P-4b/`.

### 2026-12-04 P-4b 답 → P-4c(답 2장 a~h, 호출 0) → 「P-4c」에서 멈춤
- 답(`~/Desktop/gyeol-review/paid-01/P-4b-answer.md`): P-4b PASS · 세운 목차 그대로 · 얇은 마음 장 2장까지 · 음력 연 · 월 · 일 칸 · v5 사전 확인이 달력을 받음 · 측정 없음 안내를 목차 위로 · 궁합 주인공을 관계 뒤로 · 안내 줄 말 · 주문서 표시 · 만 19세는 결제하는 사람 A 기준 · A 칸 「나」. 궁합 초대(P-4f) · 대기(P-4d) · 열람(P-4e)은 안 함.
- 얇은 마음 장: `edit.ts` 카드 한도를 푼 고르기(`wide`)는 앞 단계 카드에 이어서 `G1_THIN_CARDS`(2)장까지만 채운다. 고르는 차례 `thinOrder` = 그 장 장면 수 많은 카드 → 덜 겹치는 카드(다른 컨설팅 장 수 + 그 카드를 근거로 쓰는 판정 수) → 두드러진 차례. 41권 중 6권 바뀜(종합 P1 · P1u · P1b [s1, m4] · P3 [s1, m3] · P1nm [s1, m3] · 연애 P3 [m3, b1]), 35권 같음.
- 만 19세(답 2장 a): 서버 `normalizePaidV1Input`과 결제 준비 라우트(paid 상품만) 모두 A(사람 책 본인 · 궁합 personA)의 양력 생년월일 · 결제일 기준(받는 사람 B는 나이로 막지 않음). 주문서 `BookCheckout`: paid면 A의 양력 날(`paidCheckoutOf().solarA`)로 세고, 미만이면 결제 단추 대신 「만 19세 이상만 구매할 수 있어요.」(서버와 같은 말), 이상이면 「[필수] 만 19세 이상입니다」 칸 → `json.paid.adult19`. 법정대리인 칸은 paid에서 숨김(만 14세 칸 · 동의 기록 문구 · 판은 그대로). 안내 줄 = 소개 시간 줄. 사람 줄 = `paidReceiptLine`(음력 · 음력(윤달) · 출생지 이름 · 출생지 기준 시진).
- 음력(답 1장 3 · 4): 새 `lib/paid/order/calendar.ts`(화면 · 서버 같은 셈 KASI · 같은 말 `PAID_LUNAR_INVALID_MESSAGE`). 서버에 없던 음력 날짜 검사를 넣음(`PAID_LUNAR_DATE_INVALID`). 화면 `PaidFields.tsx PaidPersonFields`(paid 사람 칸 전체 — v5 `Fields`는 master 그대로, BookInput.tsx는 부르는 줄만) · 음력 · 윤달이면 `LunarDateField`(연 · 월(윤○월) · 일 1~30). dayun-readiness · validate-input은 `paid.calendars`, 결제 준비 앞쪽은 `json.paid.calendars`로 양력으로 바꿔 본다(`solarPayloadOf`) — 주문에는 입력 그대로(음력) 저장.
- 화면: 측정 없음 안내 카드는 `PaidIntro gate`로 가격 · 한 줄 아래 · 목차 위(아이폰 첫 화면 안). 「이 책의 주인공」은 관계 고르기 뒤 · 사람 칸 위. A 칸 제목 「나」 + 「내 답과 함께 읽으니 내 정보를 넣어 주세요」, 궁합 B 「상대」(MBTI 쪽도). 궁합 안내 줄 「…태어난 시간, 상대도 측정했는지, 두 사람 결과에…」. 개발 검수 화면 `measure=real`이면 실제 측정 조회(로그인 확인용).
- 로그인 실제 조회(답 2장 g): `/dev/v5-login?as=t5`(측정 schema 2 · 계산 유형 ESFP) → 입력 칸 · MBTI 줄 ESFP, `?as=cust`(측정 없음) → 안내 카드 · 단추 첫 화면.
- 다시 검사(33권): 후보 1,195 → 1,195(모든 칸 같음).
- 시험: p4c 24 · p4cCheckout 8 · paid 44파일 504 · 열람 · 서재 · 공유 12파일 214/214 · v5 입력 · 결제 17파일(실패 7 = 기준선) · 바뀐 라우트 8파일 111/111 · 전체 530파일 6,564 통과 · 실패 14(기준선과 같음, 신규 0) · tsc 0 · lint 0 · typecheck:all 25(기준선).
- 보고 `~/Desktop/gyeol-review/paid-01/P-4c.md` · 캡처 `~/Desktop/gyeol-review/paid-01/P-4c/`.

### 2026-12-07 P-4c 답 → P-4e(답 2장 a~g · 열람, 호출 0) → 「P-4e」에서 멈춤
- 답(`~/Desktop/gyeol-review/paid-01/P-4c-answer.md`): P-4c PASS · 14 · 19세 칸 합치기는 P-5 · 주문서 차례는 대표 목차(궁합은 관계별) · 대운 시간대 이름은 출생지 기준 · 다음 차례 P-4e → P-4d → U1 → P-4f → P-4g. 덕짱 12-07: 궁합 상대 표는 발행 때 같이 저장 · 뒷장 AI 고지는 주문서와 같은 시선 줄(과거형) · 판 표시 「제7판 · {발행일} 발행」.
- 먼저 작은 것: a 주문서 「이 책의 차례」 = `PaidReceiptToc`(intro.ts `paidReceiptToc` — 소개와 같은 대표 목차 · 안내 줄, 세운은 고른 해, 궁합은 고른 관계). `intro-toc.json` v3에 궁합 관계 7개 목차(`relations`, `introRelationToc` = compat-{관계}:P1:P2:A 계획). b AI 줄 `paidAiLine` 「{읽는 시선}을/를 바탕으로 AI가 작성해요」(조사 `objectJosa` — 로마자는 글자 이름). c 대운 시간대 묻기 이름 `paidDayunSlotLabels`(값 그대로, 이름만 `paidSlotChoices`). d 19세 미만 잠긴 동의 칸 흐리게(`data-consents-locked`, paid만). e `INTRO_FACTOR_KO.people` 지움. f `/dev/book-flow/api` validate가 `paid.calendars`를 받음(`validateLocalBookInput` → `solarPayloadOf`). g 캡처 도구 `tools/paid/capture.mjs`가 요소 · 쪽 전체 캡처 때 고정 쪽 막대를 숨김(열람 · 주문서 쪽 스크롤 상자를 펼쳐 찍음, 세운 「읽고 싶은 한 해」 지남).
- 열람: `lib/paid/readerBook.ts projectPaidV1Book`(발행본 → v5 열람 틀 BookData) — 표지(진열대 표지 · 머리말 = 1장 결론 줄 · 판 표시) → 결과지 표(`paidSheet` 쪽) → 장마다 한 쪽(엔진별 장 시선 띠 · 1장 결론 줄 · 「###」 소제목) → 뒷장(마지막 문장 · AI 줄 과거형 · 서재 저장 · 카카오톡 문의, 공유 자리 비움 `shareClosed`). `storedReport.tsx paidStoredBook` → `BookReadingPresentation`. 임시 보기 `PaidV1TempView` 지움.
- 결과지 표: `components/paid/PaidResultSheet.tsx`(결과지 줄만 받음 — P-4d 대기 화면이 다시 씀) + `lib/paid/sheetView.ts`(저장된 줄만 읽음 · 「균형」(`paidReaderText`) · 독음 「戌(술)」 · 「己卯(기묘)」 · 「偏財(편재)」 · 빈 칸 까닭 한 줄: 시간 모름 시주 · 명반, 친구 답 0(「답 부족」은 칸이 말하므로 까닭 없음), 상대 측정 없음, MBTI도 측정도 없음). 궁합은 `sheet.ts pairSheet`로 발행 때 상대 표도 저장(「## 2. 상대 결과지」 — 작가 입력 · 해시 그대로) → 「나」 · 「상대」.
- 대기 중 결과지 줄: 저장된 값으로 만들 수 있음(고치지 않음, 방법만 보고) — 주문 `report_input_snapshots.payload_json`(reportInputPayload · paidV1 · evaluatedAt) → `loadPaidV1Records` → `paidPeopleOf` → `buildProductBook(…, kstDate(evaluatedAt), …).sheet`(결제 준비 `precheckPaidV1`과 같은 셈).
- 캡처용(개발 전용): `/dev/paid-reader?book=<id>`(로컬 발행본 꼴 `.cache/paid/reader/<id>.json` — `tools/paid/reader-fixtures.ts`가 저장된 원고 r6 · c1~c4로 만듦, 호출 0). 7c는 실제 경로 `/reports/<id>`(로컬 개발 로그인).
- 다시 검사(33권): 후보 1,195 → 1,195(모든 칸 같음).
- 시험: p4e 19 · p4eCheckout 6 · p4eReader 10 · p3Read 5 · paid 47파일 539/539 · 열람 · 서재 · 공유 12파일 214/214 · v5 입력 · 결제 17파일 254 중 247(실패 7 = 기준선) · 전체 실패 = 오늘 날짜의 깨끗한 HEAD와 같은 18건(신규 0) · tsc 0 · lint 0 · typecheck:all 25(기준선).
- 보고 `~/Desktop/gyeol-review/paid-01/P-4e.md` · 캡처 `~/Desktop/gyeol-review/paid-01/P-4e/`.

### 2026-12-07 P-4e 답 → 1 · 2장 · P-4d(대기 · 서재, 호출 0) → 「P-4d」에서 멈춤
- 답(`~/Desktop/gyeol-review/paid-01/P-4e-answer.md`): P-4e PASS · 까닭 줄 원인 하나에 한 줄(만든 때 기준) · `sheet.ts` 원천 고침 · 사실 줄은 표만 · 표지 머리말 한 단계 작게 · 뒷장 마지막 문장 뺌 · 시선 이름 「측정」 · 「·」 줄 머리 막기 · P-6 전 볼 것 셋 · 다음 P-4d. 덕짱 12-07: 결과지 먼저 보기의 「측정 만료」 = 읽기 실패 + 주문 입력 기한(새 기한 규칙 없음 — 측정 기록에는 기한 칸이 없다).
- 1장: 까닭 줄 `sheetView.ts SHEET_REASONS`(상대 측정 없음은 측정 자리 한 줄 「상대는 측정하지 않아 측정 표들은 비워 두었어요.」 · 빈 「MBTI」 머리 없음 · 친구 0 「책을 만들 때 친구 답이 없어 남이 본 나 칸은 비워 두었어요.」). `sheet.ts` 102행 측정 없는 사람은 「남이 본 나」 줄 없음 · 「친구 답 없음」 · 「친구 {n}명 · 면마다 답이 5개가 안 돼 비교하지 않음」, 자미 칸 「태어난 시간을 몰라 비움」(작가 입력 아님 — 지침 v13~v16 해시 시험 그대로 통과). 사실 줄 `readFacts`: 대운 「14년 흐름」 · 세운 「달마다」 · 궁합 「궁합 점수」 표만(글머리 줄은 안 그림, 궁합 「기본 40점에 …」 한 문장만 표 밑). 표지 머리말 아이폰 24px · 데스크톱 26px.
- 2장: a paid 뒷장 마지막 문장 칸 없음(제목 → 문의 → AI 줄 → 판 표시 → END OF BOOK, v5 그대로). b `INTRO_LENS_KO.measure = "측정"`(띠 · AI 줄 · 소개 시선, 결과지 행 이름 그대로). c `keepDot`(「 ·」 → 줄이 안 바뀌는 칸 + 「·」) — 장 제목 · 표지 머리말 · 결과지 칸, 표시만. d 아래 「P-6 전 볼 것」.
- P-4d 대기: `readGenerationProgress`가 `book`(v5 | paid-v1, 주문 묶음 `bookGeneration.version`)을 싣는다. paid 문구 = P3-8 답 6 그대로(`PAID_WAITING_COPY` · 12분 `PAID_DELAY_NOTICE_MS` · 20분 `PAID_APOLOGY_NOTICE_MS` · 2차이고 저장된 장이 있으면 「쓰던 장 다음부터 이어 쓰고 있어요.」를 본문 앞에). paid 0장 단계 「책 쓰기」. v5 그대로.
- 결과지 먼저 보기: `lib/paid/order/sheetPreview.ts paidSheetPreview`(주문 id → 결과지 줄 · 사실 줄, 기준일 evaluatedAt — 워커와 같은 셈). 페이지 서버 렌더에서만 `readWaitingSheet` → 주인 확인 `ownsMakingPaidBook`(「1장 먼저 읽기」와 같은 확인) 뒤에 읽는다. 공개 진행 API에는 싣지 않음. 측정 못 읽음 · 입력 기한 지남 · 상대 초대 확인 전이면 기다림만. 화면 `WaitingSheet`가 `<PaidResultSheet>`를 다시 씀. 열람 입구 경계(readPathProtection) 때문에 `writerKnowledge` → `writer/knowledge.ts` · `loadPaidV1Records` → `order/records.ts`로 같은 글 그대로 옮김(원래 자리에서 다시 내보냄).
- 서재 · 진열대: 서재 카드 「만드는 중 · n/{장 수}장」(`BookDoneNotice.tsx useBookLive` — paid만 계속 묻고 v5는 한 번 묻고 멈춤). 완성 알림 「책이 다 됐어요 · 펼치기」는 서재 · 진열대가 열려 있을 때만(진열대는 이 기기에서 대기 화면을 연 책만, 40분). 푸시 · 카톡 · 메일 없음. `LibraryHome.tsx` 3줄(mirror/02와 같은 줄 0).
- e2e(호출 0): `NODE_PATH=tools/llm/shim pnpm exec tsx --import ./tools/paid/server-only-stub.mjs tools/paid/p4d-waiting.ts`(로컬 Supabase · 개발 서버 3230 · 대역 작가 · `paid_at` 앞당겨 시계 주입) — 0장 → 4/11장 → 12분 → 이어 쓰기 8/11장 → 20분 → 완성(대기 화면이 스스로 책으로) · 서재 · 진열대 알림 · 환불 0 · 결론 0. 뒷장 서재 저장 단추는 paid-v1(로그인 구매 = 늘 주인 책)에서 그려지지 않음(덕짱 질문).
- 다시 검사(33권): 후보 1,195 → 1,195(모든 칸 같음).
- 시험: p4d 24 · p4e 19 · 지침 해시(p37a · p37b · p37c · p38) 51 · paid 48파일 563/563 · 진행 · 대기 20 · 열람 입구 경계 28 · 열람 · 서재 · 공유 12파일 214/214 · v5 입력 · 결제 17파일 254 중 247(실패 7 = 기준선) · 전체 실패 18건 = 기준선(신규 0) · tsc 0 · lint 0 · typecheck:all 25(기준선 — 진행 꼴 `book` 때문에 시험 고정값 3곳에 `book: "v5"`).
- 보고 `~/Desktop/gyeol-review/paid-01/P-4d.md` · 캡처 `~/Desktop/gyeol-review/paid-01/P-4d/`(waiting · before · after).

### 2026-12-08 P-4d 답 → 1장 2~4 · 2장 a · b · U1 묶음(호출 0) → 「U1 준비」에서 멈춤
- 답(`~/Desktop/gyeol-review/paid-01/P-4d-answer.md`): P-4d PASS. 정한 것은 넷이다.
  - 뒷장 서재 자리는 그대로 둔다(해당 없음 — 늘 서재에 있음).
  - 대운 시간 모름 줄을 14년 표 밑에 보인다.
  - 세운 「원국과 관계」는 767px 이하에서 행 아래 한 줄로 내린다.
  - 완성 알림은 머리 띠 바로 아래에 둔다.
  - 2장: a 세운 해 줄, b 「오행 글자 + 숫자」. c(서재 카드 안 한 줄)는 하지 않는다.
- 1장 2: `sheetView.ts readFacts`의 표 밑 한 줄(`FACT_NOTE`)에 대운 `DAYUN_MONTHS`를 더했다. 꼴은 궁합 「기본 40점」과 같다. 달 범위는 엔진 값이다(P3 = 「3~7월」).
  - 같은 줄이 만세력 블록(`sheet.ts` 115행)에도 전부터 있다. 그래서 대운 결과지 쪽에 두 번 보인다(덕짱 질문).
- 1장 3: 세운 「원국과 관계」는 767px 이하에서 행 아래 전체 폭 한 줄(`data-below`)이 되고, 데스크톱은 그대로다.
  - 코드: `SheetTable.below` · `PaidResultSheet Row` · `paidReader.module.css`.
  - 아이폰 표 폭 342/345 → 342/342, 한 칸 최대 10줄 → 2줄, 표 높이 1,682 → 1,215px.
- 1장 4: `BookDoneToast`가 `main > header` 아래 8px에 선다(`toastTop`, 순수 · 시험). 머리 띠가 없으면 CSS 기본 자리다.
- 2장 a: `timeline.ts` 세운 사실 줄 맨 위에 해 줄(굵게)을 더했다. 칸: 「2027년 · 정미년」 · 입춘 절입 · 간지 · 십성 둘 · 원국 관계.
  - 해 줄은 `yearCard.where`와 같은 셈(yi)이고, 시작 칸 = 2월 줄 시작이다(시험).
  - `TimelineBook.table` · 카드 · addendum은 그대로다. 지침 해시는 51/51로 바뀌지 않았다.
- 2장 b: `keepCount`가 「수 0」처럼 오행 글자와 숫자 사이를 줄이 안 바뀌는 칸으로 묶는다(`sheetCell`, 표시만).
- U1 묶음(`~/Desktop/gyeol-review/paid-01/U1/`): 그림 21장 · `index.html` · `U1.md` · `u1.json`.
  - 도구: `node tools/paid/u1.mjs u1 <U1 폴더> <대기 e2e 폴더>`, 1 · 2장 전후는 `u1.mjs prep <폴더>`. 개발 서버 3230 · WebKit iPhone 13을 쓴다.
  - Next 「N」 표는 감추고, Meta 카드는 닫고 찍는다. 07 주문서는 쿠폰 칸(개발 전용)을 감추고 「결제하기 →」로 찍는다.
  - 대기 08~12는 `p4d-waiting.ts` e2e 그림을 그대로 쓴다(개발 표시 감춤 한 줄 더함).
  - 시간 모름 대운 저장본은 대역 작가로 묶었다: `reader-fixtures.ts --mock u1-major-P3=major:P3`. 장 글은 가짜이고, 결과지 · 사실 줄은 실물이다.
- 다시 검사(33권): 후보 1,195 → 1,195, 모든 칸 · 후보 줄이 같다.
  - P-4d의 `--guidance` 파일이 scratchpad 정리로 지워져 같은 방법으로 다시 만들었다(옛 코드 판 지침, 29권 길이 같음 · 3권은 책 옆 system.txt).
- 시험 결과
  - 새 `u1prep` 9/9. 지침 해시 51/51. paid 49파일 572/572. 진행 · 대기 · 열람 입구 경계 통과.
  - 이미 산 책 12파일 214/214. v5 입력 · 결제 254 중 247(실패 7 = 기준선).
  - 전체 실패 19건 = 기준선 18 + `writerThinking` 1. 그 1건은 부하 시간 초과(5초)이고, 혼자 돌리면 18/18이다.
  - tsc 0 · lint 0 · typecheck:all 25(P-4e · P-4d와 같은 자리).
- 보고 `~/Desktop/gyeol-review/paid-01/U1-prep.md` · 전후 캡처 `~/Desktop/gyeol-review/paid-01/U1-prep/`(before · after · waiting).

- R-2 준비(2026-12-12 · 무료 기록 계약 MEASURE-01 record-contract에 맞춤 — 덕짱 R-2 명령 [1] d):
  - 유료 측정 복사본 `measure/snapshot.ts`에 23면 표(`RECORD_FACET_IDS` · `RECORD_FACET_TEXT` · `RECORD_HIDDEN_FACETS` — 새 셋 clash 친구도 답함 · strict · gaze 나만)와 `tests` 칸(`SnapshotTests` · `snapshotTestsOf`, 선택 칸)을 더했다.
    옛 20면(`FACET_IDS` · `FACET_TEXT` · `HIDDEN_FACETS`)은 그대로 — 종합 결과지 · 궁합 · 판정이 이 표를 돌기 때문(종합 입력 · 결과지 해시 고정 시험 `tests/unit/paid/v2/r2.test.ts`).
  - 신년 렌즈(`v2/lens.ts`, annual-lens-2): 새 셋 이름을 무료 실제 키로(conflict → clash · standard → strict) · 기록에서 바로 읽는 길 `annualLensOfRecord`(23면 · 끝낸 테스트 · 친구 답 6개부터 = 무료 FACET_OPEN_ANSWERS).
    공용 `read.ts` OTHERS_MIN_ANSWERS(5 — 종합)는 그대로. `snapshotContract` 시험은 23면 · tests 꼴을 MEASURE-01 원본(origin/mirror/02)과 맞댄다.
- R-2 작가 두 권(2026-12-12 · 신년 작가 `paid-writer-v17` = `v2/annualWriter.ts` 새로 · 덕짱 승인): 호출 4/4 · $1.2377(paid-v1 누적 $16.10/$25) · 관문 FAIL(C 유나 7 · A 민재 38 — A는 첫 호출 연결 끊김으로 수리 없음).
  - A 사실 대조 17 중 14 · C 2 중 1은 글이 엔진과 맞고 검사기가 맥락(앞 문장 달 · 절기 달 이름 · 여러 마디 세기 귀속 · 「컨디션은」)을 못 읽음. 작가 지시 탓: 「○○님에게는」 첫머리 되풀이 · 사화 뜻 되풀이 · 달 카드끼리 재료 옮겨 쓰기(책 안 비슷한 문장 10 · 23).
  - 보고 `~/Desktop/gyeol-review/paid-01/R-2.md` · 원고 `R-2/C.md` · `R-2/A.md`(판정 빈칸) · 잰 도구 `tools/paid/r2-measure.ts`.
- R-2.1 준비(2026-12-12 · 흐름 정리 · 내용 보강 · 호출 0 — INTERP-01 §32~§35): 칸 목록 · 브리프 · 작가 지시의 손 시안용 문장 틀을 뺌(첫머리 틀 · 성향 말 꼴 · 「○○님에게는」 시작 · 「적어도 장면 둘」 · 칸마다 % 꼬리 · 보통 「고르게」).
  - 작가 `paid-writer-v18`(46 → 31줄) · 브리프 `annual-brief-9`(머리에 주문서 상황 말 · 성향은 쉬운 말 · 3장 별 칸 사화 사전 단위 뺌 · 재료 없는 칸은 계산 값만).
  - 검사: 사실 대조 맥락 ①~⑤ · 「해설 니다 없음」은 .why 문단만 · 칸 문장 수 경고 지움 · 점 기호 오류 · 감사 규칙 19 · 20 지움. 신년 작가 도구만 0자 끊김 한 번 다시(공용 runner 그대로).
  - 내용: 넓힌 신살 · 귀인 28가지(`v2/periodMarks.ts` — 보이기만, 운 점수 밖) · 상황 낱말 거르개(`v2/situationWords.ts` — 3명 × 18상황 96 → 0) · 9장 친구 차이 10점 이상 · MBTI 엇갈림 먼저 · 13장 나의 한 줄(풀이 → 해석 → 조언 → 응원) · 12장 답의 카드 · 14장 만든 방법 · 신년 「23가지 성향」.
  - 1,878권: 운 세기 · 좋은 달 · 결합 쌍 · 12장 쌍 · 조심 그대로, 9장 빈칸 320 → 283. R-2 v17 원고 새 검사로 C 7 → 6 · A 38 → 25. 보고 `~/Desktop/gyeol-review/paid-01/R-2.1-prep.md`.
- R-2.1 작은 고침 넷 · 작가 v18 두 권(2026-12-12 · 덕짱 승인 상한 6 · $2.4): 호출 4/6 · $1.6912(paid-v1 누적 $17.79/$25) · 관문 FAIL(C 유나 2 · F 민재 6 — F 5는 검사기 맥락 귀속).
  - 고침: 작가 지시 말투 두 줄(31 → 33줄) · 신살 · 귀인 달 근거 줄 · 브리프는 핵심 묶음 `CORE_MARKS`만 달마다 2개까지(2장 「올해」 근거는 그대로) · claimsCheck 규칙 4 은은 · 뚜렷도 바탕 운(howCheck ③와 같음) · int52 첫 문장 열쇠는 참고(뜻 없음).
  - 관문 PASS 뒤 호출: 1,878권 운 세기 · 좋은 달 · 쉬어 갈 달 · 결합 쌍 · 12장 쌍 · 조심 준비와 같음 · 세운 · 대운 · 종합 작가 입력 해시 같음.
  - 원고: 「고르게」 34 → 0 · 「님에게는」 13 → 2 · 달 카드 운 이름 + 세기 시작 13 → 0 · 재료 옮겨 쓰기 5 → 0 · 5장부터 어려운 낱말 6.4 → 2.1/1,000자. 새로 본 것: C 달 카드 한 줄 명사 끝 13 · 「사고가 아니라」 본문에 그대로.
  - 시험 도구: `r2-writer.ts --set r21`(상한 · 권마다 칸 · 세트 합계 확인) · `r2-measure.ts --set r21` · 개발 화면 `person=R21C · R21F`. 보고 `~/Desktop/gyeol-review/paid-01/R-2.1.md`.
- R-2.3 준비 넷 · 작가 v19 두 권(2026-12-12 · 덕짱 승인 상한 6 · $2.4): 호출 4/6 · $1.3105(paid-v1 누적 $19.10/$25) · 관문 FAIL(C 유나 11 — 진짜 8은 달 본문 첫 문장 「(절기)에 드는 n월이에요」 한 꼴 · 3은 검사기 귀속 / F 민재 3 — 모두 검사기 귀속).
  - 준비: 답의 카드를 12 · 13장에 나눔(12장 fate = 그 카드 그 방향 뜻만 · 한 줄 영역 카드 칸은 13장 `line.lead` 브리프로) · 십성 · 일간 · 12운성 뜻 단위에서 이름 짓는 규칙(생 · 극 · 음양 · 음의/양의 · 붙는 이름)을 넘기지 않음(`NAMING_RULE` · 사전 42항목 다음 문장 · 빈 칸 0) · 브리프 `annual-brief-10` · r2-measure 「값 틀」 출처.
  - 원고: 0이어야 할 낱말(음양 · 「'○○'이라고 읽」 · 「사고가 아니라」 · 「측정을 앞에」 · 「모두 보통」 · 「판이 바뀌」) 두 권 0 · 13장 카드 근거 두 권 있음 · 12장 좋은 달 말 0. 두 권 사이 재료 출처 비슷 29(기준 26 · 목표 13 이하 못 미침) · 옮겨 적기 경고 C 9 · F 6(용어 뜻을 사전 문장으로 풂).
  - 시험 도구: `r2-writer.ts --set r23` · `r2-measure.ts --set r23`(끝 마디만 준 관문 문제를 인용 문장 칸의 장에 놓음) · 개발 화면 `person=R23C · R23F`. 보고 `~/Desktop/gyeol-review/paid-01/R-2.3.md`.

## P-6 전 볼 것 (P-4e 답 2장 d)
- ① 날짜에 걸린 시험 18건(tossConfirm 2 · chapterTitles 1 · accountOps 2 · freeBookFlow 1 · w3Safety 6 · eventTickets 6 등, v5 판매 닫힘(덕짱 12-03) 뒤 낡은 기대): master에 올리기 전에 시계를 고정해 0으로 만든다.
- ② 세운 끝 문장의 시제: c3 세운(옛 지침 원고)의 「2027년은 … 해였어요」는 앞으로 올 해를 지난 일로 썼다. v16 세운에도 같은 꼴이 있는지 후보 검사로 본다.
- ③ 주문서 법적 줄(환불 · AI 고지 · 동의)을 니다체로 할지는 P-5에서 본다(덕짱 12-03).

## 남은 것
- **유료 완성 순서: `~/Desktop/gyeol-review/paid-01/PAID-PLAN.md`**(P-1 본문 마감 → P-2 남은 경우 → P-3 저장 · 발행 → P-4 화면 · U1 → P-5 약관 → P-6 서비스 상태 시험 → U2 → P-7 출시). 다음 단계는 이 표를 따른다.
- **U1 답 기다림(P-4):** U1 묶음 `~/Desktop/gyeol-review/paid-01/U1/`(덕짱이 볼 것 다섯 줄 · `U1.md` 끝)과 보고 `~/Desktop/gyeol-review/paid-01/U1-prep.md`. 다음 차례(P-4c 답): U1 → P-4f → P-4g.
- (끝) P-4d 답: 위 「2026-12-08 P-4d 답 → 1장 2~4 · 2장 a · b · U1 묶음」.
- (끝) P-4e 답: 위 「2026-12-07 P-4e 답 → 1 · 2장 · P-4d」.
- (끝) P-4c 답: 위 「2026-12-07 P-4c 답 → P-4e」.
- (끝) P-4b 답: 위 「2026-12-04 P-4b 답 → P-4c」.
- (끝) P-4a 답: 위 「2026-12-04 P-4a 답 → 2장 a~f · P-4b」.
- (끝) P3-8 · P4-설계 답: 위 「2026-12-04 P3-8 답 → G1 풀기 · 「균형」(v16) · P-4a」.
- (끝) P3-7c 답: 위 「2026-12-04 P3-7c 답 → P3-8 · P-4 설계안」.
- (끝) P3-7b 답: 위 「2026-12-04 P3-7b 답 → P3-7c」.
- (끝) P3-7a 답: 위 「2026-12-03 P3-7a 답 → P3-7b」.
- (끝) P3 답(P3.md 질문 1~4): 위 「2026-12-03 P3 답 2 → P3-7a」.
- (끝) P3-설계 답: 위 「2026-12-03 P3-설계 답 → P3-1~P3-5 → P3-6 FAIL」.
- (끝) P2-D 답: 위 「2026-12-03 P2-D 답 → P2-E 고침 → P-3 설계안」.
- (끝) 검수 · P2-B 답: 위 「2026-12-03 P2-B 답 → 고치기 → P2-C 입력 확인에서 멈춤」.
- (끝) P2-C 답: 위 「2026-12-03 P2-C 답 → 검수 반영 → P2-C 1권 · 차단 C24로 멈춤」.
- (끝) P2-C2 답: 위 「2026-12-03 P2-C2 답 → 고치기 → 판독본 → P2-D 1권(연애 P1)」.
- (끝) P2-A 답: 위 「2026-12-03 P2-A 답 → P2-B」.
- P-2 도구(호출 0): 판독본 `NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/p2-preview.ts 2026-12-02 <폴더> [전 스냅 json]`(P2-B 폴더면 경우 넷 + 상담 주제 순위 표) · 전후 스냅 `tools/paid/book-snap.ts <출력 json> 2026-12-02 <명세…>`(P2-A 코드 스냅 `~/Desktop/gyeol-review/paid-01/P2-B/snap/P2-A-789f969f.json`) · 검수 목록 `tools/paid/p2-review-list.ts 2026-12-02` · 다시 검사 `recheck-all.ts <폴더> --before <json> --guidance <json> --ids C2,C6,C11,C22,C24,C26,C29,C33,C34,C35,C36`(지침 원문은 책마다 versions.code의 코드로 다시 만든 것 — run.ts가 이제 `<bookId>.system.txt`를 남긴다).
- (끝) S5-E 답 기다림(P-1): ① E e1(effort medium) 판정 → effort 기본값(6종 medium / 4종 high · 기간 2종 medium / 그대로) ② 종합 C26 「이 사람」 4(r5 0) ③ 세운 C6 3 = 영역 말 「형제」(오탐?) ④ 세운 달 장 7/13 소제목 1개 ⑤ C33 · C34 후보로 둘지. 보고 `~/Desktop/gyeol-review/paid-01/S5-E.md`.
- E(e1) 끝: 23:51~23:58, 종합 P4 $0.4751(입력 29,738 · 출력 41,567 중 생각 27,908 · 290초) · 세운 P2 2027 $0.1959(21,533 · 15,284 중 6,722 · 104초), complete 둘 · 차단 0 · 재시도 · 거절 0. high 대비 비용 −26.9% · −37.5%(지침 v6 · v9 → v10도 섞임).
- E(e1) 실행: `NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/run.ts --round e1 --budget 1.6 --as-of 2026-12-02 --effort medium --book P4:C4 --product annual:P2:2027`(최악 $0.871 + $0.690 = $1.560). 보고 거들기 `s5c3-report.ts <회차> <폴더> --from c3`(재료 표 · 쓰인 근거 표 · 넘기는 줄 전후) · `recheck-all.ts S5-E --before <떠 둔 json>`.
- (끝) S5-C3 답 기다림: ① 세운 P2 2027 · 대운 P4 판정 ② 뜻 줄 말 되풀이(C29 131 · 134 · 대운 C11) — 줄에서 궁위 뜻 빼기 / 「뚜렷함」 빼기 / C29 차단? ③ 대운 C2 7(d1 · d2를 해 장에 줄지) ④ 오탐 후보 C32 부정문 · C6 「형제와 곁의 동료」 · C22 「작고 확실한 돈」(v5 정재 달 풀이) ⑤ 해 볼 것 근거(기계 2/13 · 7/14) ⑥ 분량 ⑦ E(비용 시험, 노력 medium, 1권)로 갈지 — 시작 안 함.
- C3(c3) 실행: `NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/run.ts --round c3 --budget 1.4 --as-of 2026-12-02 --product annual:P2:2027 --product major:P4`. 보고 거들기 `s5c-report.ts c3 S5-C3 annual:P2:2027 major:P4` · `s5c3-report.ts c3 S5-C3`(H1 재료 표 · 쓰인 근거 표) · `p5-preview.ts 2026-12-02 S5-C3`.
- (끝) S5-C2 답 기다림: ① 세운 · 대운 · 궁합 P2 받음 판정 ② 검사 오탐 셋(C15 「두 체계」 · C23 달 장 날짜 줄 · C6 「해 볼 것은 하나예요」) ③ 「앞달/앞 해가 ~였다면」 틀 · 같은 십성 달 풀이 되풀이 ④ 세운 · 대운 한도 64K? ⑤ 분량.
- C2(c2) 실행: `NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/run.ts --round c2 --budget 3.48 --as-of 2026-12-02 --product annual:P2:2027 --product major:P4 --product compat-love:P1:P2:B`. 보고 거들기 `s5c2-recheck.ts` · `s5c-report.ts c2 S5-C2 annual:P2:2027 major:P4 compat-love:P1:P2:B` · `p5-preview.ts 2026-12-02 S5-C2`.
- (끝) S5-C 답 기다림: ① 세운 P2 2027 · 대운 P4 이어 부를까(최악 $2.635, 남은 $3.768) ② 커리어 · 연애 · 궁합 판정 ③ v5 전제 규칙 오탐(가정 자녀 장 · 연인 궁합) 뺄까 ④ 점수 말 · 3인칭 · 「확실한 결」 소제목 · C23 「시간」 검사 ⑤ 근거 표시 절 끝 한 번.
- C(c1) 실행: `NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/run.ts --round c1 --budget 5.39 --as-of 2026-12-02 --product career:P1 --product love:P2 --product compat-love:P1:P2:A --product annual:P2:2027 --product major:P4`(이어 부를 때는 남은 두 권만, 회차 누적이 상한 계산에 들어감). 보고 거들기 `s5c-report.ts` · `s5c-verify.ts` · `recheck-all.ts S5-C` · `p5-preview.ts 2026-12-02 S5-C`.
- (끝) S5-B 답 기다림: ① 종합 r5 P4 판정 ② 판독본 5권(S5-B/preview) → C ③ C6 「기준일부터 약 N개월」 → 「지금부터」? ④ 같은 장면 · 비유 되풀이 검사(C23 후보)?
- B(r5) 끝: 18:10~18:17, C4 P4 $0.6498(입력 28,792 · 출력 59,224 중 생각 44,413 — r4보다 생각 +15,682), complete, 재시도 · 거절 0, 후보 1(C6). G1 · G2 0. C 전에 run.ts 상품 갈래 붙이기(호출 0).
- B(r5) 실행: `NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/run.ts --round r5 --budget 0.87 --book P4:C4 --as-of 2026-12-02`(최악 $0.869). 다시 검사 · 판독본: `recheck-all.ts S5-B` · `p5-preview.ts 2026-12-02 S5-B`.
- (끝) S5-A 답: ① K4 승인 ② 겹침 규칙 승인(「확실한」 말 금지) ③ 검수 통과 ④ A2 → B ⑤ 상품 설정 연도.
- S5-A 도구(호출 0): 새 검사 r1~r4 `tools/paid/recheck-all.ts` · K4 점검표 `k4-mbti-check.ts` · K3 후보 `k3-gender-scan.py` · 판독본 `p5-preview.ts [기준일]` · 검수 목록 `s5a-review-list.ts`(모두 NODE_PATH=tools/llm/shim pnpm exec tsx). 상품 코드 `src/lib/paid/products/`(person · compat · timeline · common).
- B 실행(답 뒤): `run.ts`는 아직 종합만 — C 단계 전에 상품 갈래를 run.ts에 붙인다(판독본과 같은 재료 함수).

- (끝) S4-r4 답 기다림: ① 종합 최종 통과(r4 P2 · P4 판독) ② 작가가 편집 밖에서 판정을 다시 꺼냄(P2 추진 9장) ③ G1 카드 기준(그 판정 하나만 받치는 카드) 승인 ④ P5 설계안 정할 것 6개(세운 기준 해 · 궁합 관계 유형 · 연애 자녀 · 세운 달 「확실한」 · 빈 글감 · 친밀도별 · 서로 본 나) ⑤ P5 1회차 인물 · 상한($10.78).
- 4회차(r4) 끝: 09:11~09:21, C4 P2 $0.4596 · P4 $0.4976 = $0.9572, end_turn, 재시도 · 거절 0. 검사 후보 2 · 3. G1 · G2 전후: P4 승부욕 4 → 2곳 · 감정 4 → 2, 되묻는 문장 16 → 0; P2 지위 욕구 3 → 2, 추진 3(작가가 9장에 「밀어붙이」). 전후 숫자 `NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/usage-table.ts r4 r2-P2-C4 r4-P2-C4 r3-P4-C4 r4-P4-C4`.
- 실행(r4): `NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/run.ts --round r4 --budget 2 --book P2:C4 --book P4:C4`
- P5 인물 고르기: `NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/p5-pairs.ts 2026`(세운 해 인자) → 커리어 · 연애 · 궁합 P1 · P2, 세운 P2 · P3, 대운 P3 · P4.
- 3회차(r3) 끝: 08:25~08:43, C4 P3 · P1 · P4 $1.6179, end_turn, 재시도 0. P2는 부르기 전 검사(최악 $1.065 + 누적 $1.6179 > $2.50)로 멈춤 — 재시도 없음이라 안 돌림. 검사 후보 3 · 0 · 0. 보고 거들기 `round-report.ts r3 r2`는 책 없는 인물(P2)을 지금 코드 재료로 센다(호출 0).
- 실행(r3): `NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/run.ts --round r3 --budget 2.5 --c4-max 100000 --book P3:C4 --book P1:C4 --book P4:C4 --book P2:C4`
- 2회차(r2) 끝: 07:48~08:12, $2.4457(C4 4권 $1.7673 · A 4권 $0.6784), 8권 end_turn, 재시도 · 거절 0. 보고 거들기 `tools/paid/round-report.ts r2 r1`(E1 목록 · 앞 회차 대비).
- 1회차(r1) 끝: 07:14~07:28, $1.4913, 5권 end_turn, 재시도 · 거절 0. 다시 검사(호출 0): `NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/recheck.ts r1` · 비교표 `tools/paid/compare.ts r1`.
- 실행: `NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/run.ts --round r1 --budget 3 --book P1:A --book P2:A --book P3:A --book P4:A --book P1:C4` (검수 통과분은 --use-draft 없이 실린다)
  (dry: LLM_CACHE_DIR · LLM_COST_LOG 임시 + --dry. 결과 ~/Desktop/gyeol-review/paid-01/r1/ · LOG.md · .cache/paid/books/)
- 미리보기 다시: `NODE_PATH=tools/llm/shim pnpm exec tsx tools/paid/preview.ts` · 검수 목록: `tools/paid/review-list.ts <md>`
- 알려진 것: 스냅샷 schema 1에 spread 없음(무료 쪽 요청 중) · 관계 짝 · 「없음」 카드는 P1~P4에 안 나옴(시험만, 글감 검수 전) · bank-v2로 측정 글감 · 남 카드 다시 고르기(다음 회차).

## 비용

| 회차 | 이번 | 누적 | 상한 |
| --- | --- | --- | --- |
| P0 | $0 | $0 | — |
| P1 | $0 | $0 | — |
| P2 · P3 | $0 | $0.7487 | — |
| B0 (범위 paid-v1-b0) | $0.7487 (작가 $0.7187 · 검수 $0.0042 · 수리 $0.0258) | $0.7487 | $1.60 · 전체 $25 |
| P4 r1 (범위 paid-v1) | $1.4913 (A 4권 $1.0207 · C4 $0.4706) | $2.2400 | 회차 $3.00 · 전체 $25 |
| P4 r2 (범위 paid-v1) | $2.4457 (C4 4권 $1.7673 · A 4권 $0.6784) | $4.6857 | 회차 $3.50 · 전체 $25 |
| P4 r3 (범위 paid-v1) | $1.6179 (C4 3권: P3 $0.4778 · P1 $0.5960 · P4 $0.5441, P2 안 부름) | $6.3036 | 회차 $2.50 · 전체 $25 |
| P4 r4 (범위 paid-v1) | $0.9572 (C4 2권: P2 $0.4596 · P4 $0.4976) | $7.2608 | 회차 $2.00 · 전체 $25 |
| P5 B r5 (범위 paid-v1) | $0.6498 (C4 P4 — 생각 $0.4441) · 새 충전 뒤 누적 $1.6070 | $7.9106 | 단계 $0.87 · 전체 $25 |
| P5 C c1 (범위 paid-v1) | $1.6217 (커리어 P1 $0.6967 · 연애 P2 $0.6221 · 궁합 $0.3029, 세운 · 대운 안 부름) · 새 충전 뒤 누적 $3.2287 | $9.5322 | 단계 $5.39 · 전체 $25 |
| P5 C2 c2 (범위 paid-v1) | $0.9222 (세운 $0.2296 · 대운 $0.2788 · 궁합 P2 받음 $0.4138) · 새 충전 뒤 누적 $4.1509 | $10.4544 | 단계 $3.48 · 전체 $25 |
| P5 C3 c3 (범위 paid-v1) | $0.6587 (세운 P2 2027 $0.3134 · 대운 P4 $0.3453) · 새 충전 뒤 누적 $4.8096 | $11.1131 | 단계 $1.40 · 전체 $25 |
| P-1 E e1 (범위 paid-v1, effort medium) | $0.6711 (종합 P4 $0.4751 · 세운 P2 2027 $0.1959) · 새 충전 뒤 누적 $5.4806 | $11.7842 | 단계 $1.60 · 전체 $25 |
| P-1 마무리 · P-2 판독본 (호출 0) | $0 · 새 충전 뒤 누적 $5.4806 | $11.7842 | — |
| P-2 P2-B (호출 0) | $0 · 새 충전 뒤 누적 $5.4806 | $11.7842 | — |
| P-2 P2-C 고치기 · 입력 확인 (호출 0, 입력 확인에서 멈춤) | $0 · 새 충전 뒤 누적 $5.4806 | $11.7842 | 단계 $2.00(안 씀) |
| P-2 P2-C c4 (범위 paid-v1) | $0.3846 (궁합 부모-자녀 K1nm × P1 B — 생각 $0.2677, 연애 P1 안 부름 · 차단 C24) · 새 충전 뒤 누적 $5.8652 | $12.1688 | 단계 $2.00 · 전체 $25 |
| P-2 P2-D 고치기 · 판독본 · 입력 확인 (호출 0) | $0 · 새 충전 뒤 누적 $5.8652 | $12.1688 | — |
| P-2 P2-D c4 (범위 paid-v1) | $0.6750 (연애 P1 — 생각 $0.5048, 차단 0) · c4 회차 $1.0596 · 새 충전 뒤 누적 $6.5402 | $12.8438 | 단계 $2.00(남은 $0.9404) · 전체 $25 |
| P-2 P2-E 고침 · P-3 설계 (호출 0) | $0 · c4 닫음($1.0596 / $2.00) · 새 충전 뒤 누적 $6.5402 | $12.8438 | — |
| P-3 P3-6 (범위 paid-v1) | $1.1761 (1차 $0.8617 · 이어 쓰기 $0.3144, FAIL · 재시도 0) · 새 충전 뒤 누적 $7.7163 | $14.0199 | 단계 $1.20 · 전체 $25 |
| P-3 P3-7a | $0 (호출 0) | $14.0199 | — |
| P-3 P3-7b (r6 종합 P1 · v14 · summarized) | $0.7162 (1회, 재시도 0) | $14.7361 | 단계 $1.00 · 전체 $25 |
| P-3 P3-7c (배관 종합 P1 · v15 · 끊고 이어 쓰기) | $0.8751 (1차 $0.7336 · 이어 쓰기 $0.1415, 재시도 0) | $15.6112 | 단계 $1.66(덕짱 12-04 승인) · 전체 $25 |
| P-3 P3-8 · P-4 설계안 | $0 (호출 0) | $15.6112 | — |
| P-4 P-4a (G1 풀기 · 균형 v16 · 스위치 · 상품 소개) | $0 (호출 0) | $15.6112 | — |
| P-4 P-4b (카드 한도 · C39 소제목 · 열람 균형 · 소개 · 입력 칸 ①~⑤) | $0 (호출 0) | $15.6112 | — |
| P-4 P-4c (얇은 장 2장 · 만 19세 A 기준 · 음력 칸 · 사전 확인 달력 · 화면 자리) | $0 (호출 0) | $15.6112 | — |
| P-4 P-4e (주문서 a~g · 열람 · 결과지 표) | $0 (호출 0) | $15.6112 | — |
| P-4 P-4d (까닭 줄 · 사실 표 · 뒷장 · 「측정」 · 대기 · 결과지 먼저 보기 · 서재 알림) | $0 (호출 0) | $15.6112 | — |
| P-4 U1 준비 (대운 시간 모름 줄 · 세운 아이폰 꼴 · 알림 자리 · 세운 해 줄 · 「수 0」 · U1 묶음 21장) | $0 (호출 0) | $15.6112 | — |
