/**
 * paid v1 가상 인물 표준 세트(모든 회차에서 같게 쓴다 — 작업 지시 「가상 인물 표준 세트」). 값을 바꾸면 회차 비교가 깨지므로
 * 바꿀 때는 docs/paid/PROGRESS.md 「결정」에 적는다. 측정은 가짜 스냅샷(measure/fixture.ts)으로 만든다.
 * 부르는 이름(callName)은 지시에 없어 P1에서 정했다(S2 검수 대상).
 */
import type { BirthPlace } from "./time/policy";
import type { PaidBirthInput } from "./time/resolve";
import { buildFixtureSnapshot, type MeasureSpec } from "./measure/fixture";
import type { Mbti, SnapshotRecord } from "./measure/snapshot";

export type PaidPerson = {
  readonly id: string;
  readonly callName: string;
  readonly gender: "MALE" | "FEMALE";
  readonly birth: PaidBirthInput;
  readonly snapshot: SnapshotRecord | null;
  /**
   * P2-A 답 4(결정 2 · 7): 구매자가 넣은 MBTI(결제 화면 · 궁합 상대 입력). 없으면 측정 스냅샷의 MBTI(무료 측정 때 넣은 값)를 쓴다 — inputMbti.
   * 표준 세트는 스냅샷 값만 있다(회차 비교 — 작가 입력이 바뀌지 않게).
   */
  readonly mbti?: Mbti | null;
  /** ORD-1 5: 갈래 B · 임의 동의(출생 시간 없음 + 절기 날) — 그날 정오로 기둥만 정한다(noonBasis.ts). 없으면 엔진 그대로. */
  readonly birthBasis?: "noon";
  readonly note: string;
};
/** 입력 MBTI: 구매자 입력 → 측정 스냅샷 입력. 판정 렌즈 · 궁합 점수는 이 값만 쓴다(계산한 유형은 MBTI 장 글감에만 — measure/mbti.ts bookMbti). */
export const inputMbti = (p: PaidPerson): Mbti | null => p.mbti ?? p.snapshot?.data.mbti ?? null;

// 좌표: GeoNames(CC BY 4.0). 국내는 P2에서 src/data/paid/places-kr.json으로 옮긴다.
export const PLACE_SEOUL: BirthPlace = { kind: "kr", code: "11", sido: "서울", name: "서울특별시", lat: 37.566, lon: 126.9784 };
export const PLACE_BUSAN: BirthPlace = { kind: "kr", code: "21", sido: "부산", name: "부산광역시", lat: 35.10168, lon: 129.03004 };
export const PLACE_GWANGJU: BirthPlace = { kind: "kr", code: "24", sido: "광주", name: "광주광역시", lat: 35.15472, lon: 126.91556 };
export const PLACE_LA: BirthPlace = { kind: "abroad", id: 5368361, country: "US", name: "로스앤젤레스", lat: 34.05223, lon: -118.24368, zone: "America/Los_Angeles" };

const MEASURED_AT = "2026-11-30T00:00:00.000Z";
const spec = (s: MeasureSpec) => buildFixtureSnapshot(s);

const P1_MEASURE: MeasureSpec = {
  userId: "P1", measuredAt: MEASURED_AT, mbti: "ENFP",
  self: { soc: 87, lead: 53, emp: 73, trust: 53, plan: 20, drive: 47, imag: 93, inq: 47, emo: 53, worry: 47, check: 87, dist: 27, mood: 80, cope: 73, tease: 40, selfdp: 53, adapt: 53, gain: 80, guard: 40, sense: 73 },
  others: { soc: 90, lead: 55, emp: 78, trust: 60, plan: 10, drive: 45, imag: 85, inq: 45, emo: 78, worry: 40, check: 78, dist: 25, mood: 85, cope: 75, tease: 40, selfdp: 55, adapt: 50 },
  friends: [{ closeness: 3, rounds: 2, words: [0, 2, 3] }, { closeness: 3, rounds: 2, words: [0, 15, 3] }, { closeness: 2, rounds: 2, words: [0, 2, 4] }],
  selfWords: [0, 4, 17],
};

export const STANDARD_PEOPLE: readonly PaidPerson[] = [
  {
    id: "P1", callName: "유나", gender: "FEMALE",
    birth: { date: "1999-03-14", calendar: "solar", time: "08:20", place: PLACE_SEOUL },
    note: "ENFP · 사교 높음 · 계획 낮음 · 상상 높음 · 확인 높음 · 친구 3명, 감정을 +25 높게 봄",
    snapshot: spec(P1_MEASURE),
  },
  {
    id: "P2", callName: "민재", gender: "MALE",
    birth: { date: "2001-11-02", calendar: "solar", time: "23:40", place: PLACE_BUSAN },
    note: "ISTJ · 자시 경계 · 사교 낮음 · 계획 높음 · 공감 낮음 · 친구 3명, 공감을 +30 높게 봄",
    snapshot: spec({
      userId: "P2", measuredAt: MEASURED_AT, mbti: "ISTJ",
      self: { soc: 27, lead: 40, emp: 33, trust: 20, plan: 87, drive: 87, imag: 20, inq: 73, emo: 20, worry: 73, check: 33, dist: 73, mood: 27, cope: 40, tease: 53, selfdp: 20, adapt: 27, gain: 53, guard: 80, sense: 47 },
      others: { soc: 30, lead: 45, emp: 63, trust: 30, plan: 90, drive: 85, imag: 25, inq: 70, emo: 25, worry: 70, check: 40, dist: 65, mood: 30, cope: 40, tease: 50, selfdp: 25, adapt: 30 },
      friends: [{ closeness: 2, rounds: 2, words: [10, 14, 18] }, { closeness: 2, rounds: 2, words: [10, 18, 23] }, { closeness: 1, rounds: 1, words: [10, 14, 16] }],
      selfWords: [14, 7, 1],
    }),
  },
  {
    id: "P3", callName: "서윤", gender: "FEMALE",
    birth: { date: "1996-07-27", calendar: "solar", time: null, place: PLACE_GWANGJU },
    note: "INFJ · 시간 모름(자미 렌즈 뺌) · 대부분 중간 · 섬세 높음 · 친구 답 0개",
    snapshot: spec({
      userId: "P3", measuredAt: MEASURED_AT, mbti: "INFJ",
      self: { soc: 47, lead: 47, emp: 53, trust: 53, plan: 53, drive: 47, imag: 53, inq: 53, emo: 47, worry: 53, check: 47, dist: 53, mood: 47, cope: 53, tease: 47, selfdp: 47, adapt: 53, gain: 47, guard: 53, sense: 93 },
      friends: [], selfWords: [5, 1, 18],
    }),
  },
  {
    id: "P4", callName: "태오", gender: "MALE",
    birth: { date: "1998-05-09", calendar: "solar", time: "14:10", place: PLACE_LA },
    note: "ENTJ · 해외 출생(로스앤젤레스) · 주도 · 추진 높음 · 친구 2명 · 궁합 상대로도 씀",
    snapshot: spec({
      userId: "P4", measuredAt: MEASURED_AT, mbti: "ENTJ",
      self: { soc: 73, lead: 93, emp: 40, trust: 47, plan: 80, drive: 93, imag: 53, inq: 73, emo: 40, worry: 40, check: 40, dist: 53, mood: 73, cope: 53, tease: 73, selfdp: 20, adapt: 53, gain: 93, guard: 47, sense: 27 },
      others: { soc: 75, lead: 95, emp: 45, trust: 50, plan: 80, drive: 90, imag: 55, inq: 70, emo: 45, worry: 35, check: 35, dist: 55, mood: 70, cope: 55, tease: 70, selfdp: 20, adapt: 50 },
      friends: [{ closeness: 2, rounds: 2, words: [37, 10, 11] }, { closeness: 1, rounds: 1, words: [37, 6, 3] }],
      selfWords: [35, 13, 37],
    }),
  },
];

/** 시간 모듈 시험 전용(생성하지 않음). */
export const TIME_TEST_PEOPLE: readonly PaidBirthInput[] = [
  { date: "1958-08-15", calendar: "solar", time: "06:50", place: PLACE_SEOUL },
  { date: "1987-07-01", calendar: "solar", time: "00:20", place: PLACE_SEOUL },
];

/**
 * P-2 경우 인물(PAID-PLAN v2 「P-2 경우 목록」, 2026-12-03). 표준 세트(STANDARD_PEOPLE)는 회차 비교용이라 그대로 두고, 경우마다 한 칸만 바꾼 변형을 따로 둔다.
 * - P1u 출생지 모름(127.5° 기본 — 「−30분」) · P1f0 친구 답 0 · P1few 친구 답 부족(친구 1명 · 면마다 2개) · P1nm MBTI 입력 없음 — 나머지는 P1 그대로.
 * - P2nm 측정 없음(궁합 상대 — 결정 2: 초대 · 허락이 없으면 상대 측정을 쓰지 않는다). MBTI는 구매자가 넣은 값(P2-A 답 4 — PaidPerson.mbti).
 * - K1 미경: 부모-자녀 궁합의 부모(A = 부모, compat score 계약). 측정은 초대 받은 회원으로 둔다(P2-A 판독본 1b).
 * - K1nm: K1의 측정을 뺀 사람(P2-A 답 1 — 실제 판매에서 궁합 상대는 대부분 측정이 없다). MBTI는 구매자가 넣은 값(ESFJ).
 * - P1b 09:05(태양 시각 08:32 — 방식에 따라 시주만 갈림, 원국은 P1과 같다) · P2b 23:20(태양 시각 22:56 — 방식에 따라 일주 · 시주가 갈림): 시진 경계 안내 줄.
 *   P2 23:40은 태양 시각 23:16이라 모든 방식이 자시여서 경계 줄이 붙지 않는다.
 */
const P1 = STANDARD_PEOPLE[0], P2 = STANDARD_PEOPLE[1];
const K1: PaidPerson = {
  id: "K1", callName: "미경", gender: "FEMALE",
  birth: { date: "1972-06-18", calendar: "solar", time: "10:30", place: PLACE_SEOUL },
  note: "ESFJ · 부모-자녀 궁합의 부모(P1 유나의 부모 역) · 친구 3명",
  snapshot: spec({
    userId: "K1", measuredAt: MEASURED_AT, mbti: "ESFJ",
    self: { soc: 67, lead: 60, emp: 80, trust: 60, plan: 73, drive: 53, imag: 40, inq: 47, emo: 67, worry: 73, check: 67, dist: 33, mood: 60, cope: 53, tease: 33, selfdp: 40, adapt: 60, gain: 47, guard: 73, sense: 67 },
    others: { soc: 70, lead: 65, emp: 85, trust: 60, plan: 75, drive: 55, imag: 40, inq: 45, emo: 60, worry: 70, check: 60, dist: 30, mood: 65, cope: 55, tease: 35, selfdp: 40, adapt: 60 },
    friends: [{ closeness: 3, rounds: 2, words: [2, 14, 10] }, { closeness: 2, rounds: 2, words: [2, 7, 18] }, { closeness: 2, rounds: 1, words: [14, 2, 19] }],
    selfWords: [2, 18, 14],
  }),
};
export const CASE_PEOPLE: readonly PaidPerson[] = [
  { ...P1, id: "P1u", birth: { ...P1.birth, place: { kind: "unknown" } }, note: "P1 유나 · 출생지 모름(경도 127.5° 기본 정책)" },
  { ...P1, id: "P1f0", snapshot: spec({ ...P1_MEASURE, userId: "P1f0", others: undefined, friends: [] }), note: "P1 유나 · 친구 답 0" },
  { ...P1, id: "P1few", snapshot: spec({ ...P1_MEASURE, userId: "P1few", friends: [{ closeness: 2, rounds: 2, words: [0, 2, 3] }] }), note: "P1 유나 · 친구 1명 · 면마다 답 2개(남 렌즈 기준 5개 미만)" },
  { ...P1, id: "P1nm", snapshot: spec({ ...P1_MEASURE, userId: "P1nm", mbti: null }), note: "P1 유나 · MBTI 입력 없음" },
  { ...P2, id: "P2nm", snapshot: null, mbti: "ISTJ", note: "P2 민재 · 측정 없음(궁합 상대 — 초대 · 허락 없음) · MBTI는 구매자 입력(ISTJ)" },
  { ...P1, id: "P1b", birth: { ...P1.birth, time: "09:05" }, note: "P1 유나 · 09:05 시진 경계(시주만 갈림)" },
  { ...P2, id: "P2b", birth: { ...P2.birth, time: "23:20" }, note: "P2 민재 · 23:20 시진 경계(일주 · 시주가 갈림)" },
  K1,
  { ...K1, id: "K1nm", snapshot: null, mbti: "ESFJ", note: "K1 미경 · 측정 없음(궁합 상대 — 초대 · 허락 없음) · MBTI는 구매자 입력(ESFJ)" },
];
/** 표준 세트 + 경우 인물(명세 글 「love:P1nm」처럼 id로 찾는다). */
export const ALL_PEOPLE: readonly PaidPerson[] = [...STANDARD_PEOPLE, ...CASE_PEOPLE];
export const findPerson = (id: string): PaidPerson | undefined => ALL_PEOPLE.find(p => p.id === id);
