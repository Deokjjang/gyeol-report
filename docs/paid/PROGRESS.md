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
| P4 종합 회차 | r2 끝 — S4-r2 답 기다림 | 25cd5555(r1 생성) · d233f5df · 288f1e99 · 44e9a8be(r2 생성) · 9cfadf41 · (이 커밋) | S4 `S4-r1.md` · S4-r2 `~/Desktop/gyeol-review/paid-01/S4-r2.md` |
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

## 남은 것

- S4-r2 답 기다림: ① P2 신궁 = 명궁일 때 질문 · 사실 줄 ② 단독 0이면 6장 「한 렌즈만」 질문 빼기 ③ 검사 「일주일」 오탐 ④ A 컨설팅 끝 문단 근거 표시(C1 17) ⑤ 종합 통과 여부 · 3회차 · P5 작가 설정.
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
