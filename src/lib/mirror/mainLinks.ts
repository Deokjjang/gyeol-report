/**
 * 메인 · /mind · 기록 · 공유 카드가 같이 쓰는 글과 연결 주소(MAIN-01 §12). 화면 글은 여기 한곳에서만 바꾼다.
 */
/**
 * 2027 신년운 표지의 연결 주소: 새 신년판(자미두수 · 타로 포함, paid-01)이 열리기 전에는 비워 둔다 → 표지 · 기록 카드를 누르면 「곧 열려요」.
 * 열 때 이 상수 하나만 바꾼다(예: "/report/new?product=…"). 사이트 안 경로만 쓴다.
 */
export const Y2027_HREF: string = "";
export const Y2027_LINE = "2027 신년운 · 한 해의 흐름을 미리 읽어 보는 리포트";
export const SOON = "곧 열려요";
/** ANSWER ME 테이프 라벨 기본 글(메인 표지 · 결과가 없을 때 사진 카드). */
export const ANSWER_ME_LABEL = "나 회피형이야?";
/** 메인 표지 테이프 라벨 · ④ 아래 한 줄(questions.ts TESTS 제목과 같다 — 메인 첫 화면에 문항 묶음을 싣지 않으려고 글만 따로 둔다. 같은지는 시험이 본다). */
export const COVER_LABELS = { 1: ANSWER_ME_LABEL, 2: "나 리더형이야?", 3: "내 유머 방식은?", 4: "나만 아는 나" } as const;
