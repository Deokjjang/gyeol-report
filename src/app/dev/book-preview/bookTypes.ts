import type { V4CustomerTables } from "../../../lib/interpretation-v4/runtimeTypes";
import type { Book, Person } from "./model";

// Presentation-only DTO. No calculation objects, proof IDs or composer imports.
export type BookPerson = Person & { role: string; timeLabel: string; table: V4CustomerTables[number] };
export type BookFeature = { name: string; meaning: string; manifestation: string; person: string; group?: string; core?: boolean };
export type BookNote = { name: string; text: string };
/** keySpan: 문단 안 핵심 구절 [시작, 끝)(원문 글자 위치, v5 P6c-ui2). 있으면 굵게 + 옅은 밑줄. */
export type BookParagraph = { text: string; notes: number[]; heading?: string; anchorId?: string; keySpan?: [number, number] };
/** 표 한 줄에 더 보여 줄 카드 값(v5 P6b 카드에만 있다. 없으면 그 칸을 숨긴다). goodLabel: good 줄 이름("해 볼 것"·"돌아보기"), 없으면 "좋은 힘".
 * relationsPlain: 관계 배지를 쉬운 문장 1~2줄로(P6c-ui2 i). 있으면 상세에 이 문장을 쓰고 배지 이름은 작은 글씨로 둔다. */
export type BookRowExtras = { tenGod?: string; flow?: number; keywords?: string[]; badges?: { label: string; line: string; with?: string }[]; goodLabel?: string; relationsPlain?: string[] };
/** keyYear(AM 3부): 앞으로 10년 핵심 해(결정론 규칙)와 근거 배지. */
export type BookYear = { year: number; age: number; cycle: string; annual: string; theme: string; good: string; caution: string | null; title: string; time: string; page: number; transition: string | null; importance?: "HIGH" | "MEDIUM" | "BACKGROUND"; ageLabel?: string; keyYear?: { rank: number; reasons: string[] } } & BookRowExtras;
/** order·range: 절기월 순번(1=인월)과 날짜 구간("2/4~3/5"). 있으면 달력 달 이름 대신 쓴다(v5).
 * sub: 달 이름 아래 줄("경인월 · 2/4~3/5", P6c-ui2 h). 없으면 range. */
/** name·signals·bridge(AM 2부 세운 신년판): 달 이름 「2월 · 임인월」, 영역 신호 줄 「연애 ↑ · 돈 → …」, 1월 다리. */
export type BookMonth = { name?: string; signals?: string; bridge?: boolean; month: number; title: string; theme: string; time: string; ganji: string; gods: string; markers: string[]; page: number; good?: string; caution?: string; importance?: string; boundary?: { label: string; explanation: string; segments: { start: string; end: string; ganji: string }[] }; order?: number; range?: string; sub?: string } & BookRowExtras;
/** 오행 칸 색 이름(AM2-3: 목 초록 · 화 빨강 · 토 황토 · 금 은회색 · 수 남색). */
export type AmEl = "wood" | "fire" | "earth" | "metal" | "water";
/** 흐름표·10년표 한 줄. ups·cautions = 영역 신호의 오름·살필(그 밖은 표시하지 않음). divider = 이 줄 앞에 대운이 바뀌는 구분 줄. */
/** AM2-13 3부 목차 한 줄 · 맞대기 카드 한 쪽. */
export type AmTocRow = { n: number; title: string; ages: string; tenGod: string; hanja: string; els: AmEl[]; current: boolean; next: boolean; past: boolean; start: string };
export type AmSide = { label: string; no: number; name: string; ganji: string; els: AmEl[]; tenGod: string; theme: string; relations: string[]; ups: string[]; fill: { label: string; why: string } };
export type AmRow = { key: string; name: string; sub: string; ganji: string; els: AmEl[]; line: string; sky: string; ground: string; ups: string[]; cautions: string[]; flow: number; flowWord: string; now: boolean; past: boolean; star: boolean; page: number; divider?: string; act?: string };
export type AmYearHead = { ganji: string; els: AmEl[]; name: string; verdict?: string; sky: string; ground: string; skyLine: string; groundLine: string; flow: number; flowWord: string };
export type AmElement = { el: AmEl; label: string; count: number; incoming: boolean };
export type BookPage = (
  /** paid(P-4d · P-4e 답 1장 4): paid 열람 표지 — 머리말 한 단계 작게. 없으면(v4 · v5) 예전 그대로. */
  | { kind: "cover"; title: string; names: string; headline: string; paid?: true }
  | { kind: "input"; title: string }
  | { kind: "pair"; title: string; category: string; characters: { name: string; core: string; strength: string; relationship: string }[]; directions: { title: string; effect: string; term?: string; page: number }[]; relations: string[]; image?: string; relationsPlain?: string[]; relationsSummary?: string; relationsTotal?: number }
  | { kind: "manse"; title: string; person: number }
  | { kind: "mbti"; title: string; person: number }
  /** band · lead(P-4e paid 열람만): 엔진별 장 머리의 시선 이름 띠, 1장 결론 줄. 없으면(v4 · v5) 예전 그대로. */
  | { kind: "narrative"; title: string; paragraphs: BookParagraph[]; notes: BookNote[]; band?: string; lead?: string }
  /** P-4e paid 열람: 결과지 표 쪽(발행본 결과지 줄 그대로 — components/paid/PaidResultSheet). pair: 궁합(「나」 · 「상대」). */
  /** facts · product(P-4d · P-4e 답 1장 3): 사실 줄(궁합 · 세운 · 대운 표)과 상품 키 — 사람 표 뒤에 표만. */
  | { kind: "paidSheet"; title: string; lines: string[]; pair: boolean; facts?: string[]; product?: string }
  | { kind: "contents"; title: string; entries: { title: string; targetId: string; page: number }[] }
  | { kind: "score"; versionLabel?: string; scoreVersion?: string; explanations?: string[]; title: string; total: number; band?: string; scores: { label: string; value: number; max: number; reason?: string }[]; verdict: string; notice: string; limitations: string[] }
  | { kind: "timeline"; title: string; years: BookYear[]; transitions: { date: string; exact?: string; before: string; after: string; page: number }[] }
  | { kind: "months"; title: string; months: BookMonth[]; map?: { label: string; months: number[] }[] }
  /** lead: 머리말 한 줄(v5 P6c). 있으면 V4의 지장간·십이운성 안내 대신 이것만 보인다. notes: 머리말 아래 안내 줄(최종판3 8: 대운 표기·만 나이 안내). */
  | { kind: "appendix"; title: string; items: BookFeature[]; from: number; total: number; lead?: string; notes?: string[] }
  /** AM 2부 세운 신년판: 키워드 카드(공유·이미지 저장), 나를 돕는 색·방향·숫자(+ 삼재 해당 띠만), 대운으로 이어 보기. AM 3부 대운: 평생 대운 지도. */
  | { kind: "keywords"; title: string; year: number; keywords: string[]; line: string; verdict?: string }
  | { kind: "lucky"; title: string; name: string; colors: string[]; direction: string; numbers: number[]; why: string; samjae?: { zodiac: string; phase: string; line: string } }
  | { kind: "continue"; title: string; text: string; href: string }
  | { kind: "lifetime"; title: string; cycles: { label: string; ages: string; tenGod: string; theme: string; current: boolean; hanja?: string; els?: AmEl[]; past?: boolean }[]; head?: string; bands?: { theme: string; cycles: number[] }[];
      /** AM2-13 3부 1장 목차(「내 인생이라는 책」 — 새 대운 책만): 장 번호 · 제목 · 만 나이 · 지금 장 책갈피 · 다음 장. */ toc?: AmTocRow[]; turn?: string }
  /** AM2-13 3부: 3장 · 7장 장 머리 상자(제목 · 십성 주제 · 위치 또는 시작 연월 · 채움 판정). */
  | { kind: "chapterHead"; id: string; title: string; eyebrow: string; side: "now" | "next"; no: number; name: string; ganji: string; els: AmEl[]; tenGod: string; theme: string; ages: string; position?: string; start?: string; fill: { label: string; why: string } }
  /** AM2-13 3부: 4장 문턱 맞대기 카드(지금 장 ↔ 다음 장). */
  | { kind: "threshold"; id: string; title: string; eyebrow: string; turn: string; range: string; end: string; start: string; sides: AmSide[] }
  /** AM2-13 3부: 6장 10년 영역 지도 표(영역 5줄 × 해 10칸, 오름 · 살핌). */
  | { kind: "domainMap"; id: string; title: string; eyebrow: string; years: number[]; acts: { name: string; years: number[] }[]; rows: { domain: string; cells: ("up" | "down" | "")[]; summary: string }[] }
  /** AM2-3 5부(덕짱님과 정한 시안): 세운 「2027 한 해 흐름표」 · 대운 「앞으로 10년표」 · 달·해 카드. AM 카드(세운 span·대운 평생 지도)가 있는 v5 책에만 쓴다(그 밖의 책은 위 timeline·months 그대로). */
  | { kind: "flowTable"; title: string; year: AmYearHead | null; elements: AmElement[]; rows: AmRow[]; dict: { name: string; line: string }[] }
  | { kind: "decadeTable"; title: string; head: string; rows: AmRow[]; dict: { name: string; line: string }[] }
  | { kind: "periodCard"; unit: "달" | "해"; title: string; eyebrow: string; sub: string; ganji: string; els: AmEl[]; flow: number; flowWord: string; line: string; good?: { label: string; text: string }; caution?: string; one?: { label: string; text: string }; paragraphs: BookParagraph[]; relations: { name: string; plain: string }[]; sky: string; ground: string; past: boolean; now: boolean; star: boolean;
    /** AM2-4 1부·6부: 카드(결정론)가 맡는 사실 — 하늘·땅 쉬운 뜻 · 영역 신호 · 오행 채움 · 핵심 한 줄. */
    skyLine?: string; groundLine?: string; ups?: string[]; cautions?: string[]; fills?: string; core?: string }
  /** aiNotice: 책 끝 AI 작성 고지(v5 최종3, v5 책만). finalLine이 없으면(P-4d paid — 끝 문장은 앞 문맥에 기대 떼어 쓰지 않는다) 그 칸을 그리지 않는다. */
  | { kind: "back"; title: string; finalLine?: string; aiNotice?: string }) & { id?: string; anchors?: string[] };
export type BookData = {
  bookId: Book["id"]; title: string; names: string; people: BookPerson[];
  context: { label: string; value: string }[]; pages: BookPage[];
  share: { title: string; description: string }; readingDate: string;
  /** 판 표기(표지·마지막 쪽), 예 "제5판 · 2026년 11월 3일 개정". 열람 화면 목차(목차 쪽 대신 버튼으로 연다). */
  edition?: string; contents?: { title: string; targetId: string; page: number }[];
  /** AM2-3 5부: "auto"면 기기 다크 모드를 따른다(새 흐름표·카드 화면을 쓰는 AM 세운·대운 책만). 없으면 늘 밝은 화면(그 밖의 책 그대로). */
  scheme?: "auto";
  /** 용어 뜻(P6c-ui2 g): 십성·신살·귀인·십이운성 이름과 지식 DB 뜻 한 줄. 있으면 장마다 첫 등장을 표시하고 누르면 뜻이 뜬다. 없으면(이전 Book) 그대로. */
  glossary?: { name: string; meaning: string }[];
};
export type BookFixtureLink = { id: string; bookId: Book["id"]; label: string };
export type BookLibrary = { books: BookData[]; fixtures: BookFixtureLink[]; selected: string };
