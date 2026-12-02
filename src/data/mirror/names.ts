/**
 * 이름 사전 · 단어 40개(docs/mirror/SPEC.md 「이름 사전과 단어 40개」). 데이터만 둔다. 규칙은 src/lib/mirror/measure.ts의 nameOf.
 * 기본 10면의 양 끝 20곳 × [명사, 구절 ①, 구절 ②]. 조합 720개(20 명사 × 다른 면 18곳 × 구절 2).
 * 구절은 공백 · 따옴표 빼고 9자 이하, 이름 전체 15자 이하(REDESIGN-01 13.3).
 */
import type { FacetId } from "./questions";

export type NameEnd = { noun: string; phrases: readonly [string, string] };
export const NAME_DICT: Readonly<Partial<Record<FacetId, { high: NameEnd; low: NameEnd }>>> = {
  soc: { high: { noun: "분위기메이커", phrases: ["5분이면 말 트는", "텐션이 안 꺼지는"] }, low: { noun: "관찰자", phrases: ["약속 취소에 웃는", "단톡은 읽기만 하는"] } },
  lead: { high: { noun: "대장", phrases: ["메뉴는 3초 컷인", "역할표부터 짜는"] }, low: { noun: "조력자", phrases: ["\"아무거나\"가 진심인", "핵심만 툭 던지는"] } },
  emp: { high: { noun: "위로꾼", phrases: ["남 얘기에 같이 우는", "괜찮냐부터 묻는"] }, low: { noun: "해결사", phrases: ["해결책부터 꺼내는", "고민도 회의록 쓰는"] } },
  trust: { high: { noun: "믿음꾼", phrases: ["칭찬은 100% 믿는", "일단 믿고 맡기는"] }, low: { noun: "검증가", phrases: ["후기 100개 읽는", "칭찬도 재 보는"] } },
  plan: { high: { noun: "설계자", phrases: ["여행 엑셀부터 켜는", "계획 없인 못 가는"] }, low: { noun: "즉흥가", phrases: ["계획표는 사흘 가는", "가서 정하는"] } },
  drive: { high: { noun: "완주자", phrases: ["한 판만 더 하는", "쉬는 날도 바쁜"] }, low: { noun: "산책자", phrases: ["마감 전날 각성하는", "내일의 나를 믿는"] } },
  imag: { high: { noun: "몽상가", phrases: ["샤워 중 세계관 짜는", "노래로 영화 찍는"] }, low: { noun: "현실가", phrases: ["개연성 따지는", "선물도 쓸모로 고르는"] } },
  inq: { high: { noun: "탐구자", phrases: ["궁금한 건 못 참는", "설명서 정독하는"] }, low: { noun: "실전파", phrases: ["설명은 세 줄까지인", "일단 눌러 보는"] } },
  emo: { high: { noun: "표정 부자", phrases: ["톡에도 표정 보이는", "온몸으로 신나는"] }, low: { noun: "포커페이스", phrases: ["\"오 좋네\"로 끝내는", "화도 한숨에 끝내는"] } },
  worry: { high: { noun: "예보관", phrases: ["우산을 두 개 챙기는", "플랜 B까지 있는"] }, low: { noun: "낙천가", phrases: ["걱정 없이 푹 자는", "일단 부딪히는"] } },
};
export const BALANCED_NAME = "어느 자리에도 잘 섞이는 균형가";
/**
 * 어색한 3쌍(R4 names-720 ✕ · 덕짱 R4 답 1): 이 구절(면 · 쪽 · ①0/②1) + 이 명사가 만나면 같은 면 · 같은 쪽의 다른 구절로 돌린다(measure.ts nameOf). 사전 · 명사 · 구조는 그대로.
 *  - 「내일의 나를 믿는 믿음꾼」(겹말) → 「마감 전날 각성하는 믿음꾼」
 *  - 「계획표는 사흘 가는 완주자」(뜻이 부딪힘) → 「가서 정하는 완주자」
 *  - 「남 얘기에 같이 우는 포커페이스」(뜻이 부딪힘) → 「괜찮냐부터 묻는 포커페이스」
 */
export const NAME_AVOID: readonly { phrase: readonly [FacetId, "high" | "low", 0 | 1]; noun: readonly [FacetId, "high" | "low"] }[] = [
  { phrase: ["drive", "low", 1], noun: ["trust", "high"] },
  { phrase: ["plan", "low", 0], noun: ["drive", "high"] },
  { phrase: ["emp", "high", 0], noun: ["emo", "low"] },
];

/** 조하리 단어 40개. 나도 친구도 정확히 3개. 칩 순서는 사람마다 섞는다. 순서를 바꾸지 않는다(번호로 저장). */
export const WORDS = [
  "밝은", "차분한", "다정한", "솔직한", "엉뚱한", "섬세한", "대담한", "꼼꼼한", "느긋한", "재치 있는",
  "든든한", "똑똑한", "단단한", "열정적인", "성실한", "유쾌한", "진지한", "자유로운", "배려 깊은", "현명한",
  "용감한", "겸손한", "호기심 많은", "의리 있는", "털털한", "부지런한", "감성적인", "논리적인", "독립적인", "눈치 빠른",
  "귀여운", "멋있는", "끈기 있는", "순수한", "센스 있는", "당당한", "말솜씨 좋은", "카리스마 있는", "소신 있는", "낭만적인",
] as const;
export const WORD_PICK = 3;
