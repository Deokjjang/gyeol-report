/**
 * R-2.1 상황 낱말 거르개(INTERP-01 §33 B2) — 재료 고르는 층(annualBrief tierOf)에서, 조건 없는 재료(requires any)의 장면 · 쓰는 법 글이
 *  입력 상황에 맞지 않는 생활 낱말(퇴근 · 클라이언트 · 배우자 …)을 담으면 고르지 않는다. 상황 갈래(6 · 3)는 그대로 — 낱말만 본다.
 *  - 일 낱말은 재료의 일 조건이 any일 때만, 연애 낱말은 연애 조건이 any일 때만 본다(조건이 맞아 고른 재료는 그 조건이 기준).
 *  - 같은 글에 그 사람 상황의 낱말도 있으면 걸지 않는다(「회사 동기나 학교 또래처럼」은 학생에게 맞음).
 *  - 「뜻」(원리 · 사전 뜻 — 「일지는 배우자 자리」) · 「지금 맥락」(운 이름의 낱말 나열 — 「평가 · 승진 · 공채 · 자격」)은 보지 않는다. 장면 · 강점 · 조심 · 쓰는 법 · 이미지만.
 *  - 낱말은 뜻이 하나로 읽히는 것만(시험대 · 쉬어 가게 · 손님처럼 · 아이디어 같은 다른 뜻은 꼴로 뺀다). 재료 1,538 단위에 대어 고른 표(보고 R-2.1-prep §상황).
 */
import type { BriefJob, BriefLove, BriefSituation } from "./annualBrief";

export type SituationWordGroup = { readonly name: string; readonly re: RegExp; readonly jobs?: readonly BriefJob[]; readonly loves?: readonly BriefLove[] };

/** 낱말 모음 → 맞는 상황. 일 모음은 jobs, 연애 모음은 loves. */
export const SITUATION_WORDS: readonly SituationWordGroup[] = [
  { name: "직장", jobs: ["employee"], re: /회사|퇴근|출근|월급|팀장|회식|상사(?!병)|사내(?!아이)|야근|연봉|승진|결재|인사 평가|직장/ },
  { name: "학생", jobs: ["student"], re: /학교|학기|교수님|선생님|동아리|수강|학점|기말|중간고사|시험(?:을 (?:보|치)|이 (?:끝|다가)|공부|날|점수|범위| 점수| 성적| 준비| 공부| 범위| 날)|성적표/ },
  { name: "프리랜서", jobs: ["freelancer"], re: /클라이언트|외주|견적|프리랜서/ },
  { name: "프리랜서 · 사업", jobs: ["freelancer", "business"], re: /단가|거래처|납품/ },
  { name: "사업", jobs: ["business"], re: /(?:내|우리|작은|동네|단골) 가게|가게(?:를|에서|에|가|의| 문| 일| 매출| 운영| 앞| 안| 손님)|손님(?!처럼)|매출|매장|직원|고객|장사|재고/ },
  { name: "기혼", loves: ["married"], re: /배우자|남편|아내|맞벌이|시댁|처가|부부|육아/ },
  { name: "연애", loves: ["dating"], re: /애인|데이트|연인|남자친구|여자친구|남친|여친/ },
  { name: "솔로", loves: ["single"], re: /소개팅|(?<![가-힣])썸(?!네)|짝사랑/ },
];

/** 이 글이 그 상황 밖 낱말을 담나(그 사람 상황 모음 낱말이 함께 있으면 아님). 걸린 모음 이름 · 낱말, 없으면 null. */
export function situationWordMiss(text: string, sit: BriefSituation, check: { readonly job: boolean; readonly love: boolean } = { job: true, love: true }): { readonly group: string; readonly word: string } | null {
  const side = (fits: (g: SituationWordGroup) => boolean | null): { group: string; word: string } | null => {
    const hits = SITUATION_WORDS.map(g => ({ g, ok: fits(g), m: g.re.exec(text) })).filter(x => x.ok !== null && x.m);
    if (!hits.length || hits.some(x => x.ok)) return null;
    return { group: hits[0].g.name, word: hits[0].m![0] };
  };
  const job = check.job && sit.job ? side(g => (g.jobs ? g.jobs.includes(sit.job!) : null)) : null;
  if (job) return job;
  return check.love && sit.love ? side(g => (g.loves ? g.loves.includes(sit.love!) : null)) : null;
}

/** 재료 단위가 상황 낱말로 빠지나(뜻 · 지금 맥락은 보지 않음 · 조건이 정한 쪽은 보지 않음). */
export const SITUATION_WORD_KINDS_SKIP: readonly string[] = ["뜻", "지금 맥락"];
export const situationUnitMiss = (u: { readonly kind: string; readonly text: string; readonly requires: { readonly job: string; readonly relationship: string } }, sit: BriefSituation) =>
  SITUATION_WORD_KINDS_SKIP.includes(u.kind) ? null : situationWordMiss(u.text, sit, { job: u.requires.job === "any", love: u.requires.relationship === "any" });
