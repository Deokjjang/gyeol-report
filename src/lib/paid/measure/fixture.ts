/**
 * 가짜 측정 스냅샷 만들기(무료 개발이 끝나기 전, docs/paid/SPEC.md §8). 무료 엔진(mirror/02 measure.ts)과 같은 셈:
 * - 답 레벨 0~3 → 점수 0 · 33 · 67 · 100, 내 면 점수 = 그 면 5문항 평균.
 * - 남이 본 나 = 사람 단위 가중 평균(가중치 n/(n+1), n = 그 사람이 그 면에 답한 수).
 * 사람이 손으로 정한 「목표 점수」를 레벨로 고르게 풀어 결정론적으로 만든다(같은 입력 → 같은 스냅샷).
 */
import { FACET_IDS, HIDDEN_FACETS, MAIN_FACETS, type Closeness, type FacetId, type MeasureSnapshotV1, type Mbti, type SnapshotRecord } from "./snapshot";

const LEVEL_SCORE = [0, 33, 67, 100] as const;
type Level = 0 | 1 | 2 | 3;
const mean = (xs: readonly number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;

/** 목표 점수(0~100)에 가장 가까운 레벨 m개(고르게 퍼뜨림). */
export function levelsFor(target: number, m: number): Level[] {
  const want = (target / 100) * 3 * m;
  const base = Math.min(3, Math.floor(want / m)) as Level;
  const extra = Math.round(want - base * m);
  return Array.from({ length: m }, (_, i) => (i < extra && base < 3 ? ((base + 1) as Level) : base));
}

export type FriendSpec = { readonly closeness: Closeness; readonly rounds: number; readonly words: readonly number[] };
export type MeasureSpec = {
  readonly userId: string;
  readonly measuredAt: string;
  readonly mbti: Mbti | null;
  /** 내 면 목표 점수(20면 전부). */
  readonly self: Readonly<Record<FacetId, number>>;
  /** 남이 본 나 목표 점수(17면, 친구가 있을 때). */
  readonly others?: Readonly<Partial<Record<FacetId, number>>>;
  readonly friends: readonly FriendSpec[];
  readonly selfWords: readonly number[];
};

export function buildFixtureSnapshot(spec: MeasureSpec): SnapshotRecord {
  const self = {} as Record<FacetId, number | null>;
  for (const f of FACET_IDS) self[f] = mean(levelsFor(spec.self[f], 5).map(l => LEVEL_SCORE[l]));
  const others: Partial<Record<FacetId, number>> = {};
  const answersByFacet = Object.fromEntries(FACET_IDS.map(f => [f, 0])) as Record<FacetId, number>;
  if (spec.friends.length && spec.others) {
    for (const f of MAIN_FACETS) {
      const t = spec.others[f];
      if (t === undefined) continue;
      const counts = spec.friends.map(fr => fr.rounds);
      const levels = levelsFor(t, counts.reduce((a, b) => a + b, 0));
      // 친구마다 레벨을 번갈아 나눠 준다(한 사람에게 몰리지 않게).
      const per: number[][] = spec.friends.map(() => []);
      levels.forEach((l, i) => { let k = i % spec.friends.length; while (per[k].length >= counts[k]) k = (k + 1) % spec.friends.length; per[k].push(LEVEL_SCORE[l]); });
      let ws = 0, w = 0;
      per.forEach(xs => { const n = xs.length; if (!n) return; ws += (n / (n + 1)) * mean(xs); w += n / (n + 1); });
      others[f] = ws / w;
      answersByFacet[f] = levels.length;
    }
  }
  for (const f of HIDDEN_FACETS) answersByFacet[f] = 0;
  const byCloseness: Record<Closeness, number> = { 1: 0, 2: 0, 3: 0 };
  for (const fr of spec.friends) byCloseness[fr.closeness]++;
  const wc = new Map<number, number>();
  for (const fr of spec.friends) for (const w of fr.words) wc.set(w, (wc.get(w) ?? 0) + 1);
  // 가짜 인물은 schema 1 그대로(S4-r3 답 3: schema 1도 계속 읽는다 — 친구 갈림 칸 없음).
  const data: MeasureSnapshotV1 = {
    schema: 1, userId: spec.userId, attempt: 1, measuredAt: spec.measuredAt,
    itemVersions: {}, self, others, answersByFacet, people: spec.friends.length, peopleByCloseness: byCloseness,
    selfWords: [...spec.selfWords], friendWords: [...wc].map(([word, count]) => ({ word, count })).sort((a, b) => b.count - a.count || a.word - b.word),
    mbti: spec.mbti,
  };
  return { id: `fixture:${spec.userId}:v1`, data };
}
