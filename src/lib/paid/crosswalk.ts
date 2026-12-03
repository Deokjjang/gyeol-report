/**
 * 대응표 v1(사람 검수 데이터 — ~/Desktop/gyeol-review/paid-01/crosswalk-v1.md, S2 결정 3: 보류 넷은 쓰지 않는다).
 * 축 = 측정 면과 맞닿는 축(MBTI 글자 · 행동 차원) + 측정 면 없는 행동 차원 축(명리 · 자미 ↔ MBTI 규칙만).
 * 명리 · 자미 축 값은 지식 DB dimensionTags(행동 차원 31개, −1~+1). dimSign −1 = 차원 + 극이 측정 0% 쪽(신뢰 ↔ 경계심).
 * 명리 ↔ MBTI 규칙: fusion이 먼저, 그 특징에 이 유형 fusion이 없으면 항목의 mbtiLinks(이 유형 · 공명/긴장 · why, 차원 = |태그| 최대) — 대응표 보충(2026-11-30).
 */
import type { FacetId } from "./measure/snapshot";

export const CROSSWALK_VERSION = "crosswalk-v1";
export type MbtiLetterAxis = { readonly plus: "E" | "N" | "F" | "J"; readonly minus: "I" | "S" | "T" | "P" };
export type Axis = {
  readonly id: string;
  readonly name: string;
  /** 측정 면(있으면 측정-나 · 측정-남 렌즈). */
  readonly facet?: FacetId;
  /** MBTI 글자 축(있으면 MBTI 렌즈가 글자로). */
  readonly mbti?: MbtiLetterAxis;
  /** 행동 차원(있으면 명리 · 자미 렌즈가 태그로). */
  readonly dim?: string;
  readonly dimSign?: 1 | -1;
  /** 「+」 = 측정 100% 쪽(측정 없는 축은 차원 + 극). 작가 · 검사가 쓰는 양끝 말은 판정에서 채운다. */
  readonly evidence: string;
};

export const MEASURE_AXES: readonly Axis[] = [
  { id: "soc", name: "사교", facet: "soc", mbti: { plus: "E", minus: "I" }, dim: "socialEnergy", dimSign: 1, evidence: "E–I ↔ 외향성(McCrae · Costa 1989) · socialEnergy + 극 = 사람 속에서 충전" },
  { id: "imag", name: "상상", facet: "imag", mbti: { plus: "N", minus: "S" }, evidence: "S–N ↔ 개방성(McCrae · Costa 1989). 행동 차원 없음" },
  { id: "emp", name: "공감", facet: "emp", mbti: { plus: "F", minus: "T" }, dim: "empathyResponse", dimSign: 1, evidence: "T–F ↔ 우호성(McCrae · Costa 1989) · empathyResponse + 극 = 감정 먼저" },
  { id: "plan", name: "계획", facet: "plan", mbti: { plus: "J", minus: "P" }, dim: "planning", dimSign: 1, evidence: "J–P ↔ 성실성(McCrae · Costa 1989) · planning + 극 = 미리 짬" },
  { id: "emo", name: "감정", facet: "emo", dim: "emotionalExpression", dimSign: 1, evidence: "emotionalExpression + 극 = 겉으로 드러냄 = 바로 드러남" },
  { id: "drive", name: "추진", facet: "drive", dim: "persistence", dimSign: 1, evidence: "persistence + 극 = 끝까지 붙듦 = 끝까지 밀어붙임" },
  { id: "inq", name: "탐구", facet: "inq", dim: "inquiry", dimSign: 1, evidence: "inquiry + 극 = 이유를 물음 ≈ 원리를 파고듦" },
  { id: "trust", name: "신뢰", facet: "trust", dim: "trustThreshold", dimSign: -1, evidence: "trustThreshold + 극(먼저 확인) = 신뢰 0% 쪽(확인하고 믿음) — 방향만 뒤집음" },
  // P2-D 답 R1(2026-12-03): 보류였던 거리 ↔ 독립성을 올린다 — 비견(자기 힘으로 서려는 마음) 같은 independence + 카드가 거리 높음(혼자 해결)과 같은 쪽.
  { id: "dist", name: "거리", facet: "dist", dim: "independence", dimSign: 1, evidence: "independence + 극(혼자 해결) = 거리 100% 쪽(혼자 해결) · 비견(자기 힘으로 서려는 마음) ↔ 거리 높음(P2-D 답 R1)" },
];

/** 보류(S2 결정 3 — 판정에 쓰지 않는다). 기록만. P2-D 답 R1: 「dist~independence」는 올려 MEASURE_AXES로 옮겼다. */
export const HELD = ["lead~controlNeed", "worry~riskTaking(-)"] as const;
/** 명리 ↔ 자미 태그 연결은 올림(대응표 보충 2026-11-30): 측정 면 없는 축은 둘 다 |값| ≥ 0.5(judge.ts TAG_LINK_MIN). */

/** 측정 면 없는 행동 차원(명리 · 자미 ↔ MBTI 규칙으로만 판정). */
export const DIM_ONLY = [
  "directness", "decisionSpeed", "riskTaking", "controlNeed", "ruleAdherence", "perfectionism", "possessiveness", "noveltySeeking",
  "competitiveness", "verbalOutput", "detailFocus", "mobility", "attentionSeeking", "caretaking", "spendingControl", "statusDrive", "reactivity",
  "introspection", "dutifulness", "conflictApproach", "learningDrive", "intimacyPace", "boundarySetting",
] as const;

export const dimAxisId = (dim: string) => `dim:${dim}`;
export const axisOfDim = (dim: string): Axis | null => MEASURE_AXES.find(a => a.dim === dim) ?? ((DIM_ONLY as readonly string[]).includes(dim) ? { id: dimAxisId(dim), name: dim, dim, dimSign: 1, evidence: "명리 · 자미 ↔ MBTI 규칙(fusion · 자미 MBTI DB)" } : null);
export const ALL_AXES: readonly Axis[] = [...MEASURE_AXES, ...DIM_ONLY.map(d => axisOfDim(d)!)];
