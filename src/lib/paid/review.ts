/**
 * paid v1 글감 검수 상태(덕짱 S3 답, 2026-11-30). 보충 글감은 카드마다 review 키(뱅크 칸 경로 · 보충 파일 id)를 달고,
 * 키가 모두 reviewed.json에 있을 때만 생성에 싣는다(그 밖에는 draft — 이름 · 근거 줄만). run.ts --use-draft는 검수 전 글감까지 싣는 시험용.
 * TEXT_FIXES: 검수에서 고친 문장(v5 지식 파일은 고치지 않는다 — 유료 카드 층에서만 바꿔 끼운다). 각 「고칠 문장」은 원천에 꼭 있어야 한다(시험).
 */
import REVIEWED from "@/data/paid/reviewed.json";
import STRENGTHS_HAEYO from "@/data/paid/mbti-strengths-haeyo.json";
import MEASURE_FIXES from "@/data/paid/measure-fixes.json";
import COMPAT_SCENES from "@/data/paid/compat-scenes.json";

export const REVIEWED_KEYS: ReadonlySet<string> = new Set((REVIEWED as { keys: string[] }).keys);
export const isDraft = (keys: readonly string[] | undefined): boolean => Boolean(keys?.length && keys.some(k => !REVIEWED_KEYS.has(k)));

export const TEXT_FIXES: readonly { readonly where: string; readonly from: string; readonly to: string }[] = [
  { where: "knowledge-v5/mbti/ISTJ signals.love", from: "사랑한다는 말보다 상대 차의 엔진오일 교체 날짜를 챙깁니다.", to: "연애를 하면 사랑한다는 말보다 상대가 챙겨야 할 날짜를 대신 기억해 둡니다." },
  { where: "knowledge-v5/mbti/ISTJ signals.relationships", from: "15년 된 친구가 셋 있습니다.", to: "오래된 친구 몇 명이 있습니다." },
  { where: "knowledge-v5/mbti/ISTJ signals.money", from: "매달 25일 밤", to: "월급날 밤" },
  { where: "knowledge-v5/mbti/INFJ signals.relationships", from: "연락처를 정리하듯 관계를 끊습니다.", to: "관계를 끊어 버리기도 합니다." },
  // P2-B 답 1장(2026-12-03): MBTI 강점(paid:mbti-strengths) 16유형을 해요체로 — 강점 한 칸 전체를 바꿔 끼운다(원천 파일은 그대로).
  ...(STRENGTHS_HAEYO as { items: { type: string; i: number; from: string; to: string }[] }).items.map(x => ({ where: `paid/knowledge/mbti-strengths ${x.type}[${x.i}]`, from: x.from, to: x.to })),
  // P2-C 답 1장(2026-12-03): 측정 mild 글 · 「~에 가까움」 글의 검수 고침 6칸과 1인칭 정리 10칸 — 칸 전체 글을 바꿔 끼운다(원천 measure-lines.json · map-near.json은 그대로).
  ...(MEASURE_FIXES as { items: { where: string; from: string; to: string }[] }).items.map(x => ({ where: x.where, from: x.from, to: x.to })),
  // P2-C2 답 1장 2(2026-12-03): mild 밖 1인칭(뚜렷 5 · 남 카드 74 · 가운데 1 · 뚜렷 불안형 지도)도 같은 파일(kind 「1인칭(P2-C2)」). Q3: 궁합 장면 DB 「~면 ~면」 겹침 문장(compat-scenes.json fixes).
  ...(COMPAT_SCENES as { fixes: { where: string; from: string; to: string }[] }).fixes.map(x => ({ where: x.where, from: x.from, to: x.to })),
  // P2-D 답 1장 3(2026-12-03): 「~면 ~면」 겹침 나머지 16줄 중 유료 작가 입력에 실리고 실제로 어색한 자미 글 2줄(궁합 장면 3줄은 compat-scenes.json fixes).
  { where: "knowledge-v5/ziwei/stars-helper-a5 [1].forYou.base", from: "이 별이 있으면 같은 이야기도 당신 입을 거치면 귀에 들어옵니다.", to: "이 별 덕분에 같은 이야기도 당신 입을 거치면 귀에 들어옵니다." },
  { where: "knowledge-v5/ziwei/stars-major-a3 [0].palaceNuance.jeontaek", from: "함께 쓰는 공간이 있다면 쓰는 규칙을 먼저 맞춰 두면 한결 쉬워요.", to: "함께 쓰는 공간이 있다면 쓰는 규칙부터 맞춰 두는 게 한결 쉬워요." },
  // P2-E(P2-D 답 1장 1 마무리): 바꿈기(firstToSecond)가 남긴 1인칭 — 「나와 쉬다」와 헷갈리는 1줄은 「나」를 모습으로.
  { where: "knowledge-v5/myeongri/shinsal-02 TWELVE_NYEONSAL.overuse[1]", from: "보여 주는 나와 쉬는 나 사이에", to: "보여 주는 모습과 쉬는 모습 사이에" },
  // 자미 명궁의 쉬운 이름 「나」 칸 — 카드 층 이름(build.palaceEasy 「자기 자신」)과 같게.
  { where: "knowledge-v5/ziwei/palaces-a4 cheoni.overuse[0]", from: "정면에 있는 나 칸의", to: "정면에 있는 자기 자신 칸의" },
  { where: "knowledge-v5/ziwei/palaces-a4 sin.strengths[1]", from: "나 칸과 같은 자리에 겹치면", to: "자기 자신 칸과 같은 자리에 겹치면" },
  { where: "knowledge-v5/ziwei/palaces jaebaek.overuse[0]", from: "세모로 이어진 나 칸과", to: "세모로 이어진 자기 자신 칸과" },
];
export const fixText = (s: string): string => TEXT_FIXES.reduce((a, f) => a.split(f.from).join(f.to), s);
/**
 * TAG_FIXES(S5-C 답 G5): 카드 차원 태그를 유료 카드 층에서만 덧붙인다(v5 지식 파일은 고치지 않는다). E1(확실한 결 반대 카드)이 이 태그로 거른다.
 * 을축 일주: 일 장면 「아무도 안 하려는 엑셀 정리를 석 달 동안 조용히 끝내 놓고」가 계획(미리 · 정리) 쪽 — 확실한 결이 계획(흐름 따라)인 사람에게 컨설팅 장면으로 가지 않게.
 */
export const TAG_FIXES: readonly { readonly key: string; readonly dim: string; readonly value: number; readonly why: string }[] = [
  { key: "dayPillar:乙丑", dim: "planning", value: 0.5, why: "S5-C 답 G5 — 커리어 P1 7장 「정리 일 … 석 달이 걸려도 끝내 놓는 쪽」의 출처 장면(엑셀 정리를 석 달 동안 조용히 끝내 놓고)" },
];
export const fixTags = (key: string, tags: Readonly<Record<string, number>>): Readonly<Record<string, number>> => TAG_FIXES.filter(t => t.key === key).reduce((a, t) => ({ ...a, [t.dim]: t.value }), tags);
/**
 * KEYWORD_FIXES(S5-C3 답 1장 「작은 것」, G5와 같은 방식): v5 간지 해 키워드(timeline/ganji.json year.keywords)는 일간과 상관없는 간지 글이라
 * 십성 하나의 뜻을 담은 낱말이 다른 십성 해에 실린다. 그 낱말은 그 해 천간 · 지지(본기) 십성 묶음이 맞을 때만 유료 카드에 싣는다(v5 파일은 그대로).
 * 출처: 대운 P4 2034 갑인(편인 · 편인) 해 카드 good 「경쟁자」 → 원고 「경쟁자도 눈에 들어오는 해예요」(경쟁 · 승부욕은 비겁의 뜻).
 */
export const KEYWORD_FIXES: readonly { readonly word: RegExp; readonly group: string; readonly why: string }[] = [
  { word: /경쟁|승부욕/, group: "PEER", why: "S5-C3 답 1장 — 경쟁자는 비겁의 뜻(2034 갑인 편인 해 「경쟁자도 눈에 들어오는 해예요」)" },
];
export const fixKeywords = (keywords: readonly string[], groups: readonly string[]): string[] => keywords.filter(w => !KEYWORD_FIXES.some(f => f.word.test(w) && !groups.includes(f.group)));
