/**
 * 측정 스냅샷 읽기(유료는 읽기만, docs/paid/SPEC.md §8 · §12, S2 결정 2a · 2b).
 * - 극: 화면 %(반올림 정수) 기준 — 구간은 leanBand 하나가 정한다(REDESIGN-03 v4 1장 · S5-E 답 N5): 기운 쪽 %(v ≥ 50이면 v, 아니면 100 − v)가
 *   50~59 균형 · 60~79 조금 · 80~100 뚜렷. 극은 60 이상 + · 40 이하 − · 41~59 중간(거울값은 거울 구간 — v3까지는 39 이하였다).
 * - 남이 본 나: 그 면 답 5개 이상일 때만 렌즈가 된다(3~4개면 그 면 남 렌즈 없음).
 *   친구들 사이에서도 갈린 면(schema 2의 split — 무료 결정 37 판정을 그대로 읽는다)은 남 렌즈를 극으로 쓰지 않고 「친구들 사이에서도 갈림」 표시만 넘긴다(S4-r3 답 3).
 *   schema 1에는 split이 없어 갈림 표시도 없다.
 * - 나와 남의 차이: 두 조건을 통과한 면에서만, |나 − 남| ≥ 20(반올림 값).
 */
import { FACET_IDS, HIDDEN_FACETS, PAID_SNAPSHOT_SCHEMAS, type FacetId, type SnapshotRecord } from "./snapshot";

export const POLE_HIGH = 60;
export const POLE_LOW = 40;
export const OTHERS_MIN_ANSWERS = 5;
export const GAP_POINTS = 20;

export type Pole = "+" | "-" | "mid";
/** 구간(REDESIGN-03 v4 1장): 기운 쪽 %로만 정한다. 균형 칩 · 유형 칩 · 지도 H/L/M · 뱅크 구간 · 대표 결 · 유료의 극이 모두 이 함수를 쓴다. */
export type LeanBand = "balance" | "slight" | "clear";
export const leanPct = (pct: number): number => { const v = Math.round(pct); return v >= 50 ? v : 100 - v; };
export const leanBand = (pct: number): LeanBand => { const l = leanPct(pct); return l <= 59 ? "balance" : l <= 79 ? "slight" : "clear"; };
export const poleOf = (pct: number): Pole => (leanBand(pct) === "balance" ? "mid" : Math.round(pct) >= 50 ? "+" : "-");

export type FacetReading = {
  readonly facet: FacetId;
  readonly self: { readonly pct: number; readonly pole: Pole } | null;
  /** 남 렌즈(답 5개 이상 · 친구끼리 갈리지 않음). 없으면 null. */
  readonly others: { readonly pct: number; readonly pole: Pole; readonly answers: number } | null;
  /** 남 렌즈가 없는 까닭(기록 · 시험용). */
  readonly othersMissing?: "hidden-facet" | "no-friends" | "few-answers" | "friends-split";
  /** 친구들 사이에서도 갈림(schema 2 split) — 극으로 쓰지 않고 이 표시만. */
  readonly friendsSplit: boolean;
  /** 그 면 친구 점수 최대 − 최소(schema 2, 기록만). */
  readonly spread?: number;
  /** 나와 남의 차이(20점 이상). 남 렌즈가 있을 때만. */
  readonly gap: { readonly points: number; readonly othersHigher: boolean } | null;
};

export type MeasureReading = {
  readonly snapshotId: string;
  readonly people: number;
  readonly schema: 1 | 2;
  readonly facets: Readonly<Record<FacetId, FacetReading>>;
};

export class SnapshotSchemaError extends Error {
  constructor(what: string) { super(`측정 스냅샷 형식이 다르다: ${what}`); this.name = "SnapshotSchemaError"; }
}

export function readSnapshot(rec: SnapshotRecord): MeasureReading {
  const s = rec.data;
  if (!(PAID_SNAPSHOT_SCHEMAS as readonly number[]).includes(s.schema)) throw new SnapshotSchemaError(`schema ${String(s.schema)}`);
  if (s.schema === 2 && (!s.spread || !s.split)) throw new SnapshotSchemaError("schema 2인데 spread · split 없음");
  const facets = {} as Record<FacetId, FacetReading>;
  for (const f of FACET_IDS) {
    if (!(f in s.self)) throw new SnapshotSchemaError(`self.${f} 없음`);
    const raw = s.self[f];
    const self = raw === null ? null : { pct: Math.round(raw), pole: poleOf(Math.round(raw)) };
    const answers = s.answersByFacet[f] ?? 0;
    const o = s.others[f];
    const spread = s.schema === 2 ? s.spread[f] : undefined;
    const friendsSplit = s.schema === 2 && s.split[f] === true;
    let others: FacetReading["others"] = null;
    let othersMissing: FacetReading["othersMissing"];
    if (HIDDEN_FACETS.includes(f)) othersMissing = "hidden-facet";
    else if (o === undefined || s.people === 0) othersMissing = "no-friends";
    else if (answers < OTHERS_MIN_ANSWERS) othersMissing = "few-answers";
    else if (friendsSplit) othersMissing = "friends-split";
    else others = { pct: Math.round(o), pole: poleOf(Math.round(o)), answers };
    const gap = self && others && Math.abs(self.pct - others.pct) >= GAP_POINTS ? { points: Math.abs(self.pct - others.pct), othersHigher: others.pct > self.pct } : null;
    facets[f] = { facet: f, self, others, ...(othersMissing ? { othersMissing } : {}), friendsSplit, ...(spread !== undefined ? { spread } : {}), gap };
  }
  return { snapshotId: rec.id, people: s.people, schema: s.schema, facets };
}
