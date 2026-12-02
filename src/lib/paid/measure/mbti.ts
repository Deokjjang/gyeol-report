/**
 * 「내 답으로 계산한 유형」(PAID-PLAN 결정 7 · P2-A 답 5): MBTI 입력이 없으면 측정 네 면으로 계산한 유형을 MBTI 장 글감에만 쓴다.
 * 판정 렌즈로는 세지 않는다 — 같은 답(사교 · 상상 · 공감 · 계획)에서 나온 값이라 「측정 + MBTI 일치」가 저절로 생긴다.
 * 셈은 무료 원본 그대로(mirror/02 `src/lib/mirror/measure.ts` mbtiFromFacets · mbtiLetter, REDESIGN-03 3D):
 * 사교 → E/I, 상상 → N/S, 공감 → F/T, 계획 → J/P. 반올림 값 50 이상이면 높은 쪽 글자. 넷 중 하나라도 없으면 없음.
 * 무료 결과지 주석(MBTI_NOTE)과 같은 뜻으로 책에도 「공식 MBTI 검사 결과가 아니다」를 밝힌다.
 */
import { inputMbti, type PaidPerson } from "../people";
import type { FacetId, Mbti, SnapshotRecord } from "./snapshot";

/** 글자 축 네 줄: [높은 쪽 글자, 낮은 쪽 글자, 면]. */
export const MBTI_LETTER_FACETS: readonly (readonly [string, string, FacetId])[] = [["E", "I", "soc"], ["N", "S", "imag"], ["F", "T", "emp"], ["J", "P", "plan"]];
/** 무료 결과지 주석(mirror report.ts MBTI_NOTE)과 같은 뜻 — 결과지 · 작가 notes에 쓴다. */
export const COMPUTED_MBTI_NOTE = "결리포트 문항의 네 면(사교 · 상상 · 공감 · 계획)으로 계산한 유형이에요. 공식 MBTI 검사 결과는 아니에요.";

export function computedMbti(snapshot: SnapshotRecord | null): Mbti | null {
  if (!snapshot) return null;
  const vs = MBTI_LETTER_FACETS.map(([, , f]) => snapshot.data.self[f]);
  if (!vs.every((v): v is number => typeof v === "number")) return null;
  return vs.map((v, i) => (Math.round(v) >= 50 ? MBTI_LETTER_FACETS[i][0] : MBTI_LETTER_FACETS[i][1])).join("") as Mbti;
}

/** 책에 쓰는 MBTI: 입력이 있으면 입력, 없으면 계산한 유형(computed: true — MBTI 장 글감에만). */
export function bookMbti(p: PaidPerson): { readonly type: Mbti | null; readonly computed: boolean } {
  const input = inputMbti(p);
  if (input) return { type: input, computed: false };
  const c = computedMbti(p.snapshot);
  return { type: c, computed: Boolean(c) };
}
