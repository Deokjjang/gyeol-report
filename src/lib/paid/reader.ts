/**
 * P-4b(P-4a 답 2장 b): paid 책 열람 경계 — 독자에게 보이는 코드 글은 모두 「균형」 고침(balance.ts midToBalance)을 지난다.
 * - 저장본(스냅샷 · 근거 묶음)은 그대로 둔다(원래 재료 글 · 해시 고정). 열람 때만 바꾼다.
 * - 결과지 줄(sheet) · 사실 줄(facts): paidReaderDraft가 바꾼다(storedReport.tsx paidV1StoredDraft — 열람 화면이 받는 유일한 길).
 * - 카드 글 · 근거(evidencePacket의 카드 · 판정 글): P-4e 열람 화면이 그릴 때 paidReaderText를 지난다.
 * - 장 본문(작가 글)은 바꾸지 않는다 — 「가운데(」가 여럿 중 뜻일 수 있다. 작가 글의 측정 「가운데」는 검사 C39(본문 · 소제목)가 잡는다.
 */
import { midToBalance } from "./balance";
import type { PaidV1Draft } from "./snapshot";

export const paidReaderText = (s: string): string => midToBalance(s);
export function paidReaderDraft(d: PaidV1Draft): PaidV1Draft {
  return { ...d, sheet: d.sheet.map(paidReaderText), facts: d.facts.map(paidReaderText) };
}
