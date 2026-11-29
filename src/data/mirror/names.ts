/**
 * 이름 사전 · 단어 40개(docs/mirror/SPEC.md 「이름 사전과 단어 40개」). 데이터만 둔다. 규칙은 src/lib/mirror/measure.ts의 nameOf.
 * 기본 10면의 양 끝 20곳 × [명사, 구절 ①, 구절 ②]. 조합 720개(20 명사 × 다른 면 18곳 × 구절 2).
 */
import type { FacetId } from "./questions";

export type NameEnd = { noun: string; phrases: readonly [string, string] };
export const NAME_DICT: Readonly<Partial<Record<FacetId, { high: NameEnd; low: NameEnd }>>> = {
  soc: { high: { noun: "분위기메이커", phrases: ["모르는 사람과도 5분이면 말 트는", "집에 와서도 텐션이 안 꺼지는"] }, low: { noun: "관찰자", phrases: ["약속이 취소되면 몰래 기뻐하는", "단톡방은 읽기만 하는"] } },
  lead: { high: { noun: "대장", phrases: ["메뉴 고민 3초를 못 참는", "조별 과제 역할표를 먼저 만드는"] }, low: { noun: "조력자", phrases: ["\"아무거나\"가 진심인", "회의 끝에 핵심만 한마디 하는"] } },
  emp: { high: { noun: "위로꾼", phrases: ["남의 이별에 같이 우는", "괜찮냐는 말부터 나오는"] }, low: { noun: "해결사", phrases: ["위로보다 해결책이 먼저 나가는", "고민 상담을 회의록으로 정리하는"] } },
  trust: { high: { noun: "믿음꾼", phrases: ["칭찬을 100% 그대로 믿는", "\"내가 할게\" 한마디에 다 맡기는"] }, low: { noun: "검증가", phrases: ["후기 100개는 읽어야 결제하는", "칭찬에도 진심인지 한 번 재 보는"] } },
  plan: { high: { noun: "설계자", phrases: ["여행 엑셀부터 켜는", "일정이 바뀌면 계획부터 다시 짜는"] }, low: { noun: "즉흥가", phrases: ["계획표는 사흘 가는", "여행지는 가서 정하는"] } },
  drive: { high: { noun: "완주자", phrases: ["이길 때까지 한 판만 더 하는", "쉬는 날에도 할 일 목록이 있는"] }, low: { noun: "산책자", phrases: ["마감 전날 초능력이 생기는", "할 일은 내일의 나에게 맡기는"] } },
  imag: { high: { noun: "몽상가", phrases: ["샤워하다 세계관 하나 만드는", "노래 한 곡에 영화 한 편 찍는"] }, low: { noun: "현실가", phrases: ["판타지 영화에도 개연성을 따지는", "선물은 무조건 쓸모로 고르는"] } },
  inq: { high: { noun: "탐구자", phrases: ["궁금하면 새벽 세 시까지 파는", "설명서를 끝까지 읽는"] }, low: { noun: "실전파", phrases: ["설명은 세 줄까지만 듣는", "일단 눌러 보고 배우는"] } },
  emo: { high: { noun: "표정 부자", phrases: ["카톡에도 표정이 다 보이는", "좋은 일엔 온몸으로 신나는"] }, low: { noun: "포커페이스", phrases: ["기쁜 일에도 \"오 좋네\"로 끝내는", "화나도 한숨 한 번에 정리하는"] } },
  worry: { high: { noun: "예보관", phrases: ["우산을 두 개 챙기는", "안 될 경우의 수까지 세어 두는"] }, low: { noun: "낙천가", phrases: ["\"어떻게든 되겠지\"로 푹 자는", "준비보다 부딪히기가 빠른"] } },
};
export const BALANCED_NAME = "어느 자리에도 잘 섞이는 균형가";

/** 조하리 단어 40개. 나도 친구도 정확히 3개. 칩 순서는 사람마다 섞는다. 순서를 바꾸지 않는다(번호로 저장). */
export const WORDS = [
  "밝은", "차분한", "다정한", "솔직한", "엉뚱한", "섬세한", "대담한", "꼼꼼한", "느긋한", "재치 있는",
  "든든한", "똑똑한", "단단한", "열정적인", "성실한", "유쾌한", "진지한", "자유로운", "배려 깊은", "현명한",
  "용감한", "겸손한", "호기심 많은", "의리 있는", "털털한", "부지런한", "감성적인", "논리적인", "독립적인", "눈치 빠른",
  "귀여운", "멋있는", "끈기 있는", "순수한", "센스 있는", "당당한", "말솜씨 좋은", "카리스마 있는", "소신 있는", "낭만적인",
] as const;
export const WORD_PICK = 3;
