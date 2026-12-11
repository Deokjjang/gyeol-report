/**
 * 무료 「남이 본 나」 측정 스냅샷 형식 복사본(유료 연결부 1, docs/paid/SPEC.md §8 · S1 결정 7).
 * 원본: mirror/02 `src/lib/mirror/measure.ts`의 `SnapshotBody` · `MeasureSnapshotV1`(schema 1) · `MeasureSnapshot`(schema 2, SNAPSHOT_SCHEMA = 2)와 `src/data/mirror/questions.ts`의 FACETS.
 * 원본이 바뀌면 tests/unit/paid/snapshotContract.test.ts가 깨진다 — 고칠 때는 원본과 함께 이 파일 · 시험의 고정 글을 같이 바꾼다.
 * 유료는 스냅샷을 읽기만 한다(점수 · 친구 갈림 계산은 무료 엔진 몫). S4-r3 답 3(2026-11-30): schema 2를 읽고 schema 1도 계속 읽는다.
 */
/** 유료가 읽는 가장 새 schema(원본 SNAPSHOT_SCHEMA). 1도 받는다. */
export const PAID_SNAPSHOT_SCHEMA = 2;
export const PAID_SNAPSHOT_SCHEMAS = [1, 2] as const;

/** 20면 id(표 순서 그대로). 17면은 친구도 답하고, 마지막 3면(gain · guard · sense)은 나만 답한다. */
export const FACET_IDS = [
  "soc", "lead", "emp", "trust", "plan", "drive", "imag", "inq", "emo", "worry",
  "check", "dist", "mood", "cope", "tease", "selfdp", "adapt", "gain", "guard", "sense",
] as const;
export type FacetId = (typeof FACET_IDS)[number];
export const HIDDEN_FACETS: readonly FacetId[] = ["gain", "guard", "sense"];
export const MAIN_FACETS: readonly FacetId[] = FACET_IDS.filter(f => !HIDDEN_FACETS.includes(f));

/** 면 이름과 양끝(0% 쪽 · 100% 쪽) — 원본 FACETS의 name · low · high 그대로. */
export const FACET_TEXT: Readonly<Record<FacetId, { readonly group: string; readonly name: string; readonly low: string; readonly high: string }>> = {
  soc: { group: "에너지", name: "사교", low: "혼자서 충전", high: "사람 속에서 충전" },
  lead: { group: "에너지", name: "주도", low: "뒤에서 받쳐 줌", high: "앞에서 이끔" },
  emp: { group: "관계", name: "공감", low: "해결부터", high: "마음부터" },
  trust: { group: "관계", name: "신뢰", low: "확인하고 믿음", high: "일단 믿고 봄" },
  plan: { group: "일", name: "계획", low: "흐름 따라", high: "계획대로" },
  drive: { group: "일", name: "추진", low: "여유를 즐김", high: "끝까지 밀어붙임" },
  imag: { group: "생각", name: "상상", low: "현실과 감각", high: "상상과 감성" },
  inq: { group: "생각", name: "탐구", low: "바로 해 봄", high: "원리를 파고듦" },
  emo: { group: "마음", name: "감정", low: "차분히 다룸", high: "바로 드러남" },
  worry: { group: "마음", name: "걱정", low: "일단 부딪힘", high: "미리 대비" },
  check: { group: "가까운 관계", name: "확인", low: "믿고 기다림", high: "자주 확인하고 싶음" },
  dist: { group: "가까운 관계", name: "거리", low: "가까이 기댐", high: "혼자 해결" },
  mood: { group: "유머", name: "분위기", low: "웃음을 받아 줌", high: "웃음으로 자리를 띄움" },
  cope: { group: "유머", name: "회복", low: "힘들면 진지하게 마주함", high: "힘들 때 웃을 거리를 찾음" },
  tease: { group: "유머", name: "풍자", low: "아무도 안 걸리는 농담", high: "콕 찌르는 농담" },
  selfdp: { group: "유머", name: "자학", low: "나를 소재로 잘 안 씀", high: "나를 낮춰 웃김" },
  adapt: { group: "맞춤", name: "맞춤", low: "어디서나 같음", high: "자리마다 바뀜" },
  gain: { group: "나만 아는 나", name: "얻기", low: "지금으로 충분", high: "더 나아질 기회를 좇음" },
  guard: { group: "나만 아는 나", name: "지키기", low: "잃어도 다시 하면 됨", high: "잃지 않게 지킴" },
  sense: { group: "나만 아는 나", name: "섬세", low: "자극에 무던함", high: "자극을 깊게 받아들임" },
};

export const MBTI_TYPES = ["ISTJ", "ISFJ", "INFJ", "INTJ", "ISTP", "ISFP", "INFP", "INTP", "ESTP", "ESFP", "ENFP", "ENTP", "ESTJ", "ESFJ", "ENFJ", "ENTJ"] as const;
export type Mbti = (typeof MBTI_TYPES)[number];
export type Closeness = 1 | 2 | 3;
export const CLOSENESS_LABEL: Readonly<Record<Closeness, string>> = { 1: "아는 사이", 2: "친구", 3: "가까운 사이" };

/** 친구가 고르는 단어 40개(원본 src/data/mirror/names.ts WORDS — 스냅샷은 번호로 담는다). */
export const WORDS = [
  "밝은", "차분한", "다정한", "솔직한", "엉뚱한", "섬세한", "대담한", "꼼꼼한", "느긋한", "재치 있는",
  "든든한", "똑똑한", "단단한", "열정적인", "성실한", "유쾌한", "진지한", "자유로운", "배려 깊은", "현명한",
  "용감한", "겸손한", "호기심 많은", "의리 있는", "털털한", "부지런한", "감성적인", "논리적인", "독립적인", "눈치 빠른",
  "귀여운", "멋있는", "끈기 있는", "순수한", "센스 있는", "당당한", "말솜씨 좋은", "카리스마 있는", "소신 있는", "낭만적인",
] as const;

/** 원본 SnapshotBody와 같은 꼴(schema 1 · 2 공통 몸통). */
export type SnapshotBody = {
  userId: string;
  attempt: number;
  measuredAt: string;
  itemVersions: Record<string, number>;
  self: Record<FacetId, number | null>;
  others: Partial<Record<FacetId, number>>;
  answersByFacet: Record<FacetId, number>;
  people: number;
  peopleByCloseness: Record<Closeness, number>;
  selfWords: number[];
  friendWords: { word: number; count: number }[];
  mbti: Mbti | null;
};
/** schema 1(2026-11-30 이전 행) — 친구 갈림 칸 없음. */
export type MeasureSnapshotV1 = SnapshotBody & { schema: 1 };
/** schema 2: spread = 그 면 친구 점수 최대 − 최소, split = 무료 결정 37 「친구들 사이에서도 갈림」. 친구 답이 없는 면은 둘 다 없다. */
export type MeasureSnapshotV2 = SnapshotBody & { schema: 2; spread: Partial<Record<FacetId, number>>; split: Partial<Record<FacetId, boolean>> };
export type MeasureSnapshot = MeasureSnapshotV1 | MeasureSnapshotV2;

/** 유료가 쓰는 스냅샷 묶음: 원본 행 id(mirror_snapshots.id)와 내용. 가짜 데이터는 id가 "fixture:" 로 시작한다. */
export type SnapshotRecord = { readonly id: string; readonly data: MeasureSnapshot };
