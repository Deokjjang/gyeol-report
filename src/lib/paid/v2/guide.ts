/**
 * 「이 책 읽는 법」 고정 글(PAID-REDESIGN-02 §3.4 첫 겹). 작가가 쓰지 않는 글 — 검수를 거쳐 고정한다.
 * R-1.3에서는 시안이라 화면에 「시안 글」 표시가 붙는다(덕짱 검수 뒤 표시를 뗀다).
 * MAT-3(SELECT §8): 상품별로 나눈다 — 그 책에 실제로 나오는 그림 · 표기만 설명한다(신년운에는 확신도 · 자미두수가 나오지 않는다).
 *   시험(tests/unit/paid/v2/mat3.test.ts)이 「설명한 것 ⊆ 화면에 나온 것」을 본다.
 * LAY-1(INTERP-01 판 2.1 §8 · INT-1 결정 2): 신년운은 장이 아니라 1장 위 작은 접기(details) — 니다체 4줄(무엇으로 만들었나 · 달 기준 · 점 세기 뜻 · 성향 값 출처).
 *   영역 세기 기준표는 14장 만든 방법 규칙표에 있으니 여기서 뺀다. 종합(comprehensive)은 그대로(그 상품 때).
 */
const QUESTION = "이게 다 뭐예요?";
const TERM = {
  saju: { term: "명리(사주)", text: "태어난 해 · 달 · 날 · 시를 하늘 글자(천간)와 땅 글자(지지) 여덟 개로 적고, 그 기운으로 타고난 결을 읽는 동양의 전통 해석이에요. 이 책은 그 여덟 글자를 「태어난 판」이라고 불러요." },
  ziwei: { term: "자미두수", text: "태어난 때에 따라 별들이 열두 칸(궁)에 자리 잡는 판으로 일 · 돈 · 관계 같은 삶의 영역을 읽는 해석이에요. 명리가 「어떤 기운인지」를 본다면, 자미두수는 「어느 영역인지」를 봐요." },
  facets: { term: "20가지 성향", text: "내가 답한 문항과 친구들이 나에 대해 답한 문항으로 잰 20가지 결이에요. 같은 운이 와도 쓰는 법은 사람마다 달라서, 그 차이를 이 값으로 읽어요." },
} as const;
const FIGURE = {
  confidence: { kind: "confidence", title: "확신도", text: "네 가지 근거(성향 · 명리 · 자미두수 · MBTI) 가운데 몇 개가 같은 쪽을 가리키는지예요." },
} as const;

/** 신년운 접기 줄(니다체). key = 그 줄이 설명하는 화면 것(시험 SHOWN 표의 이름). */
export type GuideLine = { readonly key: string; readonly text: string };
const ANNUAL_LINES: readonly GuideLine[] = [
  { key: "명리(사주)", text: "이 책은 태어난 해 · 달 · 날 · 시의 여덟 글자(명리)와 해마다 · 달마다 바뀌는 기운(세운 · 월운)을 정해진 규칙표로 계산해 만들었습니다." },
  { key: "올해 운 · 이달 운", text: "달은 양력 1일이 아니라 절기로 바뀌어, 한 해를 2월 초 입춘부터 셉니다." },
  { key: "strength", text: "점(●○○ 은은 · ●●○ 보통 · ●●● 뚜렷)은 그 운을 가리키는 신호의 무게이며 좋고 나쁨이 아닙니다. 영역의 조용(○○○)은 들고 나는 신호가 적은 때이며 나쁘다는 뜻이 아닙니다." },
  { key: "23가지 성향", text: "성향 %는 내가 답한 문항과 친구들이 나에 대해 답한 문항으로 잰 23가지 결에서 왔습니다." },
  /** INT-3(INT-2 결정 ⑧): 3장 자미 — 니다체 한 줄. 열쇠는 그 줄이 설명하는 화면 것(3장 네 별). */
  { key: "올해 네 별", text: "3장은 자미두수의 그해 사화로 같은 해를 한 번 더 봅니다." },
];

/** 상품별 「이 책 읽는 법」. annual = 신년운(AnnualV2 — 1장 위 접기) · comprehensive = 종합 한 권(BookV2 — 아직 이 장을 그리지 않는다, 그 책에 나오는 것만 모아 둔다). */
export const READING_GUIDES = {
  annual: { summary: "이 책 읽는 법", lines: ANNUAL_LINES },
  comprehensive: {
    question: QUESTION,
    terms: [TERM.saju, TERM.ziwei, TERM.facets],
    figures: [FIGURE.confidence],
  },
} as const;

/** 신년운 화면이 읽는 것(이전 이름 그대로). */
export const READING_GUIDE = READING_GUIDES.annual;
