/**
 * paid v1 글감 검수 상태(덕짱 S3 답, 2026-11-30). 보충 글감은 카드마다 review 키(뱅크 칸 경로 · 보충 파일 id)를 달고,
 * 키가 모두 reviewed.json에 있을 때만 생성에 싣는다(그 밖에는 draft — 이름 · 근거 줄만). run.ts --use-draft는 검수 전 글감까지 싣는 시험용.
 * TEXT_FIXES: 검수에서 고친 문장(v5 지식 파일은 고치지 않는다 — 유료 카드 층에서만 바꿔 끼운다). 각 「고칠 문장」은 원천에 꼭 있어야 한다(시험).
 */
import REVIEWED from "@/data/paid/reviewed.json";

export const REVIEWED_KEYS: ReadonlySet<string> = new Set((REVIEWED as { keys: string[] }).keys);
export const isDraft = (keys: readonly string[] | undefined): boolean => Boolean(keys?.length && keys.some(k => !REVIEWED_KEYS.has(k)));

export const TEXT_FIXES: readonly { readonly where: string; readonly from: string; readonly to: string }[] = [
  { where: "knowledge-v5/mbti/ISTJ signals.love", from: "사랑한다는 말보다 상대 차의 엔진오일 교체 날짜를 챙깁니다.", to: "연애를 하면 사랑한다는 말보다 상대가 챙겨야 할 날짜를 대신 기억해 둡니다." },
  { where: "knowledge-v5/mbti/ISTJ signals.relationships", from: "15년 된 친구가 셋 있습니다.", to: "오래된 친구 몇 명이 있습니다." },
  { where: "knowledge-v5/mbti/ISTJ signals.money", from: "매달 25일 밤", to: "월급날 밤" },
  { where: "knowledge-v5/mbti/INFJ signals.relationships", from: "연락처를 정리하듯 관계를 끊습니다.", to: "관계를 끊어 버리기도 합니다." },
];
export const fixText = (s: string): string => TEXT_FIXES.reduce((a, f) => a.split(f.from).join(f.to), s);
