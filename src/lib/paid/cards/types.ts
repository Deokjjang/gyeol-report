/**
 * paid v1 특징 카드(설계안 §1 · SPEC §12). 카드 하나 = 렌즈 하나가 내놓은 특징 하나. 작가가 쓸 수 있는 재료는 이것뿐이다.
 * 핵심(그림 · 뜻 · 근거 설명)은 렌즈 장에서 한 번, 영역 장면(work · money · love · rel · mind)은 컨설팅 장에서(카드 한 장은 컨설팅 최대 2곳).
 */
export type Lens = "measureSelf" | "measureOthers" | "myeongri" | "ziwei" | "mbti";
export const LENS_PREFIX: Readonly<Record<Lens, string>> = { measureSelf: "s", measureOthers: "o", myeongri: "m", ziwei: "z", mbti: "b" };
export const LENS_NAME: Readonly<Record<Lens, string>> = { measureSelf: "내가 본 나(측정)", measureOthers: "남이 본 나(친구 답)", myeongri: "명리", ziwei: "자미두수", mbti: "MBTI" };
export type Area = "work" | "money" | "love" | "rel" | "mind";
export const AREA_NAME: Readonly<Record<Area, string>> = { work: "일", money: "돈", love: "사랑", rel: "관계", mind: "마음" };
export type Strength = "strong" | "medium" | "weak";
export const STRENGTH_WEIGHT: Readonly<Record<Strength, number>> = { strong: 1, medium: 0.6, weak: 0.3 };

export type CardScene = { readonly text: string; readonly broad?: string };
export type PaidCard = {
  /** 렌즈 머리글자 + 번호(s1 · o1 · m1 · z1 · b1). 정렬 뒤 cards/index.ts가 붙인다. */
  readonly id: string;
  readonly lens: Lens;
  /** DB id(dayPillar:乙丑 · zw:star:cheondong · ENFP · facet:soc · map:attachment …). */
  readonly key: string;
  readonly name: string;
  /** 독자용 계산 근거 한 줄. */
  readonly where: string;
  /** 계산 원값(검사가 대조). */
  readonly basis: Readonly<Record<string, unknown>>;
  /** 행동 차원 태그(명리 · 자미 · MBTI 유형) 또는 측정 면 점수 — 판정이 축 값을 셀 때 쓴다. */
  readonly tags: Readonly<Record<string, number>>;
  readonly strength: Strength;
  readonly salience: number;
  readonly meaning: string;
  readonly image: { readonly metaphor: string; readonly visual: string } | null;
  readonly good: readonly string[];
  readonly overuse: readonly string[];
  readonly scenes: Readonly<Partial<Record<Area, readonly CardScene[]>>>;
  /** 이 카드로 말하지 않을 축(같은 렌즈의 판정 극과 반대인 태그 — 설계안 §1 「축 안 모순」). */
  readonly suppress?: readonly string[];
  /** 글감이 아직 검수 전 — 생성에 쓰지 않는다(S2 결정 5). review 키 중 reviewed.json에 없는 것이 있으면 true(review.ts). */
  readonly draft?: boolean;
  /** 보충 글감의 원천 키(뱅크 칸 경로 · 보충 파일 id) — 검수 단위(S3 답 F). */
  readonly review?: readonly string[];
  readonly source: { readonly db: string; readonly version: string };
};
export type CardDraft = Omit<PaidCard, "id">;
