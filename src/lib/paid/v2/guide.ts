/**
 * 「이 책 읽는 법」 고정 글(PAID-REDESIGN-02 §3.4 첫 겹). 작가가 쓰지 않는 글 — 검수를 거쳐 고정한다.
 * R-1.3에서는 시안이라 화면에 「시안 글」 표시가 붙는다(덕짱 검수 뒤 표시를 뗀다). 해요체(02 §3.1 — 본문 해설).
 * MAT-2a.1: 영역 세기(영역마다 기준선 · 「조용」)는 MATERIALS-03 §3 문장 · §4 뜻을 fortune.ts에서 그대로 가져오고, 영역별 기준표는 화면이 rulesTable()에서 읽는다(「만든 방법」과 같은 표).
 * MAT-3(SELECT §8): 상품별로 나눈다 — 그 책에 실제로 나오는 그림 · 표기만 설명한다(신년운에는 확신도 · 자미두수가 나오지 않는다).
 *   시험(tests/unit/paid/v2/mat3.test.ts)이 「설명한 것 ⊆ 화면에 나온 것」을 본다.
 */
import { AREA_NOTE, QUIET_NOTE } from "./fortune";

const QUESTION = "이게 다 뭐예요?";
const TERM = {
  saju: { term: "명리(사주)", text: "태어난 해 · 달 · 날 · 시를 하늘 글자(천간)와 땅 글자(지지) 여덟 개로 적고, 그 기운으로 타고난 결을 읽는 동양의 전통 해석이에요. 이 책은 그 여덟 글자를 「태어난 판」이라고 불러요." },
  ziwei: { term: "자미두수", text: "태어난 때에 따라 별들이 열두 칸(궁)에 자리 잡는 판으로 일 · 돈 · 관계 같은 삶의 영역을 읽는 해석이에요. 명리가 「어떤 기운인지」를 본다면, 자미두수는 「어느 영역인지」를 봐요." },
  luck: { term: "올해 운 · 이달 운", text: "해마다 바뀌는 기운을 세운, 달마다 바뀌는 기운을 월운이라고 해요. 그 기운이 태어난 판의 글자와 만나 어떤 운이 되는지를 계산해요. 달은 양력 1일이 아니라 절기로 바뀌어서, 한 해는 2월 초 입춘부터 세고 달마다 시작 절기를 적어 두었어요." },
  facets: { term: "20가지 성향", text: "내가 답한 문항과 친구들이 나에 대해 답한 문항으로 잰 20가지 결이에요. 같은 운이 와도 쓰는 법은 사람마다 달라서, 그 차이를 이 값으로 읽어요." },
} as const;
const FIGURE = {
  strength: { kind: "strength", title: "운의 세기", text: "그 운을 가리키는 신호의 무게예요. 십성은 2점, 합 · 충 · 형 · 신살 · 12운성은 1점으로 세어 1점이면 은은, 2~3점이면 보통, 4점 이상이면 뚜렷이에요." },
  confidence: { kind: "confidence", title: "확신도", text: "네 가지 근거(성향 · 명리 · 자미두수 · MBTI) 가운데 몇 개가 같은 쪽을 가리키는지예요." },
  heat: { kind: "heat", title: "달 × 영역 표", text: "달마다 영역 세기를 칸에 칠했어요. 칸이 진할수록 그 영역 안에서 견줘 신호가 큰 달이고, 빈 칸은 조용이에요." },
} as const;

/** 상품별 「이 책 읽는 법」. annual = 신년운(AnnualV2) · comprehensive = 종합 한 권(BookV2 — 아직 이 장을 그리지 않는다, 그 책에 나오는 것만 모아 둔다). */
export const READING_GUIDES = {
  annual: {
    question: QUESTION,
    terms: [TERM.saju, TERM.luck, TERM.facets],
    /** 영역 세기 — 한 줄(§3) + 영역별 기준표(화면이 rulesTable().areas에서) + 「조용」의 뜻(§4). */
    area: { term: "영역 세기", text: `일 · 돈 · 사랑 같은 영역의 세기도 은은 · 보통 · 뚜렷으로 적어요. ${AREA_NOTE}`, quiet: QUIET_NOTE },
    figures: [FIGURE.strength, FIGURE.heat],
  },
  comprehensive: {
    question: QUESTION,
    terms: [TERM.saju, TERM.ziwei, TERM.facets],
    figures: [FIGURE.confidence],
  },
} as const;

/** 신년운 화면이 읽는 것(이전 이름 그대로). */
export const READING_GUIDE = READING_GUIDES.annual;
