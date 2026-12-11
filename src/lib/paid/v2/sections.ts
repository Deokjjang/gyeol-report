/**
 * 상품별 「장 → 구간」 표(INT-1 · INTERP-01 판 2 §1 · §8) — 화면(AnnualV2 장 목차 · data-section)과 검사(interpRules)가 이 한 곳을 읽는다.
 *  - 풀이: 값이 말하는 성향 · 특징 · 모습(공감). 해결책 · 처방 문장을 쓰지 않는다.
 *  - 마무리: 그래서 어떻게(조화) — 쓰는 법 · 계획 · 나의 한 줄 답이 모인다. 재료 종류 「쓰는 법 · 조언」은 여기서만 고른다.
 *  - 고정: 작가가 쓰지 않는 글(표지 · 이 책 읽는 법 · 만든 방법). 만든 방법 같은 근거 글은 모두 니다체.
 * current = 지금 신년 차례(MAT-3.1 · R-1.4 화면), v2 = 판 2 차례(INTERP-01 §8 — INT-4 배치 때 화면이 이 차례로 바뀐다).
 * slots = 그 장에 찍히는 글 칸 경로의 머리(annualSlots annualTexts 경로 · 브리프 칸 경로의 첫 마디). 판 2 차례는 칸 꼴이 아직 없다(R-2 · INT-4).
 * 다른 상품(대운 · 종합 · 궁합 …)은 해석 방향(INTERP-01 §12)이 차례로 정해질 때 이 표에 더한다.
 */
export type Section = "풀이" | "마무리" | "고정";
export type ChapterRow = { readonly n: number; readonly name: string; readonly section: Section; readonly slots: readonly string[] };

export const SECTION_TABLE = {
  annual: {
    current: [
      { n: 0, name: "표지", section: "고정", slots: ["cover"] },
      { n: 1, name: "한눈에", section: "풀이", slots: ["glance"] },
      { n: 2, name: "읽는 법", section: "고정", slots: [] },
      { n: 3, name: "큰 흐름", section: "풀이", slots: ["flow"] },
      { n: 4, name: "영역별 운", section: "풀이", slots: ["areas"] },
      { n: 5, name: "열두 달", section: "풀이", slots: ["months"] },
      { n: 6, name: "내 결로", section: "풀이", slots: ["traits"] },
      { n: 7, name: "나의 한 줄", section: "마무리", slots: ["line"] },
      { n: 8, name: "운명 카드", section: "풀이", slots: ["fate"] },
      { n: 9, name: "올해 계획", section: "마무리", slots: ["plan"] },
      { n: 10, name: "만든 방법", section: "고정", slots: ["back"] },
    ],
    v2: [
      { n: 0, name: "표지 · 올해 한 문장", section: "고정", slots: [] },
      { n: 1, name: "한눈에", section: "풀이", slots: [] },
      { n: 2, name: "올해 기운이 내 판에 닿는 법", section: "풀이", slots: [] },
      { n: 3, name: "올해 나에게 온 카드", section: "풀이", slots: [] },
      { n: 4, name: "영역별 운 6", section: "풀이", slots: [] },
      { n: 5, name: "올해 네 별", section: "풀이", slots: [] },
      { n: 6, name: "열두 달 · 상반기", section: "풀이", slots: [] },
      { n: 7, name: "하반기의 카드", section: "풀이", slots: [] },
      { n: 8, name: "열두 달 · 하반기", section: "풀이", slots: [] },
      { n: 9, name: "나와 올해의 결", section: "풀이", slots: [] },
      { n: 10, name: "올해를 쓰는 법", section: "마무리", slots: [] },
      { n: 11, name: "올해 계획", section: "마무리", slots: [] },
      { n: 12, name: "답의 카드 · 나의 한 줄", section: "마무리", slots: [] },
      { n: 13, name: "만든 방법 · 근거 · 공유", section: "고정", slots: [] },
    ],
  },
} as const satisfies Readonly<Record<string, Readonly<Record<string, readonly ChapterRow[]>>>>;

/** 지금 신년 차례(화면 장 번호 = 배열 자리). */
export const ANNUAL_CHAPTERS: readonly ChapterRow[] = SECTION_TABLE.annual.current;

/** 글 칸 경로(「areas.work.lead」 · 브리프 「months.cards.m3」) → 지금 신년 장. 표에 없는 머리면 null. */
export function annualChapterOf(path: string): ChapterRow | null {
  const head = path.split(".")[0];
  return ANNUAL_CHAPTERS.find(c => c.slots.includes(head)) ?? null;
}
