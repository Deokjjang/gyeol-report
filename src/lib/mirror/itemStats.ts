/**
 * 「남이 본 나」 v2 문항 통계(운영자 화면 /admin/mirror-items, docs/mirror/SPEC.md 「믿을 수 있는 정도」 · 「먼저 점검할 겹침」). 순수 함수 — 저장소 · 네트워크 0.
 * 시험 서버 30~50명(출시 전) → 첫 300명(출시 후)에 같은 화면을 쓴다.
 *  ① 한쪽으로 85% 넘게 쏠린 문항: 내 답 · 친구 답(잘 모르겠어요 제외)을 따로. 쏠림 = 그 면 100% 쪽(레벨 2 · 3)과 반대쪽(0 · 1) 중 많은 쪽 비율.
 *  ② 같은 면과 따로 노는 문항: 내 답 레벨(0~3) ↔ 같은 면 나머지 문항 레벨 합의 피어슨 r(그 면 문항을 다 답한 사람 — ① ② 8 · ③ ④ 5). 0.2 미만이면 점검.
 *  ③ 친구의 「잘 모르겠어요」가 30% 넘는 문항(그 문항에 들어온 친구 답 전체 중).
 *  ④ 면끼리 상관 .7 초과(면 점수 = 그 면 문항 레벨 평균, 두 면을 다 답한 사람) → 문항을 바꾼다.
 *  ⑤ 면별 신뢰도(크론바흐 α, 그 면 문항을 다 답한 사람). 설계 추정 .65~.80(8문항 ≈ .79), .60 미만이면 점검.
 *  ⑥ 먼저 점검할 겹침(SPEC): 그 문항 ↔ 겹칠 수 있는 면 점수의 |r|이 자기 면 나머지와의 r보다 크면 섞임 의심. 시험 서버로 먼저 볼 문항(PROGRESS) 2개는 표시만.
 *  ⑦ 테스트마다 완주율(첫 시도 — 그 테스트 문항을 다 답한 사람) · 그만둔 자리(다 답한 성향 수) · 친구 첫 묶음(① 32 · ② 24 · ③ 25) 완주(MEASURE-01).
 * 표본이 30 미만이면 숫자만 보이고 「표본 부족」. 지금 문항 버전 답만 센다.
 * 내 답: 사람마다 테스트를 하나라도 끝낸 마지막 시도(없으면 마지막 시도)의 답, 나만 아는 나(④)는 가장 최근 답.
 * 친구 답: 보고서와 같은 기준(mirror_owner_board)으로 뺀다 — 주인 기기(주인 계정에 이은 세션 · 주인이 로그인한 기기) · 무효 세션(표시) · 옛 무효 묶음의 답(voided — MEASURE-01부터 새로 만들지 않음).
 */
import { FACET_BY_ID, FACET_TEST, FACETS, firstRoundSize, friendCurrent, QUESTION_BY_ID, QUESTIONS, questionsOf, selfCurrent, TESTS, type FacetId, type Question, type TestId } from "../../data/mirror/questions";

export const ITEM_STAT_RULES = { lopsided: 0.85, lowCorrelation: 0.2, skipShare: 0.3, facetCorrelation: 0.7, lowAlpha: 0.6, minN: 30 } as const;
/** MEASURE-01(FREE-01 §2): 새 성향 문항마다 섞일 수 있는 면 — 갈등 ↔ 거리 · 주도 · 공감, 시선 ↔ 걱정 · 확인, 기준 ↔ 계획 · 걱정. */
const NEW_OVERLAPS: readonly { facet: FacetId; against: readonly FacetId[] }[] = [
  { facet: "clash", against: ["dist", "lead", "emp"] }, { facet: "gaze", against: ["worry", "check"] }, { facet: "strict", against: ["plan", "worry"] },
];
/** SPEC 「먼저 점검할 겹침」: 문항 번호 → 섞일 수 있는 면. 101번부터는 MEASURE-01 새 성향 문항 전부. */
export const OVERLAP_CHECKS: readonly { no: number; against: readonly FacetId[] }[] = [
  { no: 63, against: ["soc"] }, { no: 65, against: ["soc"] }, { no: 96, against: ["soc"] }, { no: 70, against: ["emo"] }, { no: 83, against: ["lead"] },
  { no: 86, against: ["drive"] }, { no: 89, against: ["drive"] }, { no: 93, against: ["plan", "worry"] }, { no: 95, against: ["plan", "worry"] }, { no: 99, against: ["emp"] },
  ...NEW_OVERLAPS.flatMap(({ facet, against }) => questionsOf(facet).map(q => ({ no: q.no, against }))),
];
/** PROGRESS 「출시 전 시험 서버 데이터로 먼저 볼 문항」: 다른 개념과 섞일 수 있어 면 상관을 먼저 본다. */
export const WATCH_ITEMS: readonly { no: number; why: string }[] = [
  { no: 55, why: "확인(불안)보다 갈등 해결 방식과 섞일 수 있다" },
  { no: 19, why: "신뢰보다 말의 눈치(문화 해석)와 섞일 수 있다" },
];

export type ItemStatsInput = {
  profiles: number;
  attempts: readonly { userId: string; attemptNo: number; completed: boolean }[];
  self: readonly { userId: string; attemptNo: number; questionId: string; version: number; level: number }[];
  sessions: readonly { id: string; ownerId: string; deviceHash: string; linkedUserId: string | null; ended: boolean }[];
  /** voided = 너무 빠른 묶음의 답(MAIN-03 9 — 칸이 없던 때의 행은 false). */
  answers: readonly { sessionId: string; questionId: string; version: number; level: number | null; at: number; voided?: boolean }[];
  devices: readonly { deviceHash: string; userId: string }[];
  voids: readonly string[];
};
export type Flag = "ok" | "flag" | "thin" | "flat";
/** 한쪽 쏠림: n = 답 수, toward = 그 면 100% 쪽(레벨 2 · 3) 수, top = 많은 쪽 행동 글. */
export type Lean = { n: number; toward: number; mean: number | null; top: string | null; topShare: number | null; flag: Flag };
export type ItemRow = {
  id: string; no: number; facet: FacetId; facetName: string; situation: string; a: string; b: string; friendAsked: boolean;
  self: Lean; friend: Lean & { skips: number; total: number; skipShare: number | null; skipFlag: Flag };
  corr: { n: number; r: number | null; flag: Flag };
};
export type FacetRow = { id: FacetId; name: string; group: string; n: number; alpha: number | null; flag: Flag };
export type PairRow = { a: FacetId; b: FacetId; n: number; r: number | null; flag: Flag };
export type OverlapRow = { no: number; item: ItemRow; against: { facet: FacetId; name: string; n: number; r: number | null }[]; flag: Flag };
/**
 * 테스트 하나의 완주(첫 시도): started = 그 테스트 문항에 하나라도 답한 사람, completed = 그 테스트 문항을 다 답한 사람(단어는 이 표에 없다).
 * dropped = 다 답하지 않은 사람이 다 답한 성향 수(한 화면 = 한 성향) → 사람 수. round1 = 그 테스트 첫 묶음(① 32 · ② 24 · ③ 25)을 다 답한 친구 세션(④는 null).
 */
export type TestFunnel = { test: TestId; title: string; started: number; completed: number; rate: number | null; dropped: { label: string; people: number }[]; round1: number | null };
export type Funnel = {
  profiles: number; started: number; tests: TestFunnel[]; retakes: number;
  /** voided = 뺀 세션(무효 표시), voidedAnswers = 옛 무효 묶음이라 뺀 답 수(셈에 넣는 세션 안). */
  friend: { sessions: number; ended: number; ownerDevice: number; voided: number; voidedAnswers: number; meanAnswers: number | null };
};
export type ItemStatsResult = { items: ItemRow[]; facets: FacetRow[]; pairs: PairRow[]; overlaps: OverlapRow[]; funnel: Funnel; selfPeople: number; friendAnswers: number };

const R = ITEM_STAT_RULES;
const isLevel = (v: unknown): v is 0 | 1 | 2 | 3 => v === 0 || v === 1 || v === 2 || v === 3;

/** 피어슨 r. 한쪽이라도 모두 같은 값이면(분산 0) null. */
export function pearson(xs: readonly number[], ys: readonly number[]): number | null {
  const n = xs.length;
  if (n < 2 || ys.length !== n) return null;
  const mx = xs.reduce((s, x) => s + x, 0) / n, my = ys.reduce((s, y) => s + y, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { const dx = xs[i] - mx, dy = ys[i] - my; sxy += dx * dy; sxx += dx * dx; syy += dy * dy; }
  return sxx === 0 || syy === 0 ? null : sxy / Math.sqrt(sxx * syy);
}
/** 크론바흐 α: rows = 사람 × 문항 점수(모두 같은 길이). 총점 분산이 0이면 null. */
export function cronbachAlpha(rows: readonly (readonly number[])[]): number | null {
  const k = rows[0]?.length ?? 0;
  if (rows.length < 2 || k < 2) return null;
  const variance = (v: readonly number[]) => { const m = v.reduce((s, x) => s + x, 0) / v.length; return v.reduce((s, x) => s + (x - m) ** 2, 0) / (v.length - 1); };
  const itemVar = Array.from({ length: k }, (_, i) => variance(rows.map(r => r[i]))).reduce((s, x) => s + x, 0);
  const total = variance(rows.map(r => r.reduce((s, x) => s + x, 0)));
  return total === 0 ? null : (k / (k - 1)) * (1 - itemVar / total);
}

function lean(q: Question, levels: readonly number[]): Lean {
  const n = levels.length, toward = levels.filter(l => l >= 2).length;
  if (!n) return { n, toward, mean: null, top: null, topShare: null, flag: "thin" };
  const keySide = toward * 2 >= n, topShare = Math.max(toward, n - toward) / n;
  const other = q.key === "a" ? "b" : "a";
  return { n, toward, mean: levels.reduce((s, l) => s + l, 0) / n, top: q.self[keySide ? q.key : other], topShare, flag: n < R.minN ? "thin" : topShare > R.lopsided ? "flag" : "ok" };
}
const corrFlag = (n: number, r: number | null): Flag => (n < R.minN ? "thin" : r === null ? "flat" : r < R.lowCorrelation ? "flag" : "ok");

/** 셈에 넣을 친구 세션(보고서 · 하늘과 같은 기준): 주인 기기 · 무효 표시 세션을 뺀다. 너무 빠른 묶음은 답 단위로 뺀다(computeItemStats). */
export function countedSessions(input: Pick<ItemStatsInput, "sessions" | "devices" | "voids">): { ids: Set<string>; ownerDevice: number; voided: number } {
  const owned = new Set(input.devices.map(d => `${d.deviceHash}|${d.userId}`)), voids = new Set(input.voids);
  const ids = new Set<string>();
  let ownerDevice = 0, voided = 0;
  for (const s of input.sessions) {
    if (s.linkedUserId === s.ownerId || owned.has(`${s.deviceHash}|${s.ownerId}`)) { ownerDevice++; continue; }
    if (voids.has(s.id)) { voided++; continue; }
    ids.add(s.id);
  }
  return { ids, ownerDevice, voided };
}

export function computeItemStats(input: ItemStatsInput): ItemStatsResult {
  // 내 답: 사람 → 문항 → 레벨. ① ② ③ 문항은 테스트를 하나라도 끝낸 마지막 시도(없으면 마지막 시도), ④는 가장 최근 답.
  const attempts = new Map<string, { attemptNo: number; completed: boolean }[]>();
  for (const a of input.attempts) attempts.set(a.userId, [...(attempts.get(a.userId) ?? []), a]);
  const useAttempt = new Map<string, number>();
  for (const [u, list] of attempts) { const done = list.filter(a => a.completed).map(a => a.attemptNo), all = list.map(a => a.attemptNo); useAttempt.set(u, Math.max(...(done.length ? done : all))); }
  const people = new Map<string, Map<string, { level: number; attemptNo: number }>>();
  for (const r of input.self) {
    const q = QUESTION_BY_ID.get(r.questionId);
    if (!q || !selfCurrent(r.questionId, r.version) || !isLevel(r.level)) continue;
    if (q.friend && r.attemptNo !== useAttempt.get(r.userId)) continue;
    const m = people.get(r.userId) ?? new Map(), prev = m.get(q.id);
    if (!prev || prev.attemptNo < r.attemptNo) m.set(q.id, { level: r.level, attemptNo: r.attemptNo });
    people.set(r.userId, m);
  }
  const P = [...people.values()].map(m => new Map([...m].map(([k, v]) => [k, v.level])));

  // 친구 답: 셈에 넣는 세션만.
  const counted = countedSessions(input);
  const friend = new Map<string, { levels: number[]; skips: number }>();
  let friendAnswers = 0, voidedAnswers = 0;
  const perSession = new Map<string, number>(), perSessionTest = new Map<string, number>();
  for (const a of input.answers) {
    if (!counted.ids.has(a.sessionId)) continue;
    if (a.voided) { voidedAnswers++; continue; }
    if (!friendCurrent(a.questionId, a.version) || (a.level !== null && !isLevel(a.level))) continue;
    const t = friend.get(a.questionId) ?? { levels: [], skips: 0 };
    if (a.level === null) t.skips++; else t.levels.push(a.level);
    friend.set(a.questionId, t); friendAnswers++;
    perSession.set(a.sessionId, (perSession.get(a.sessionId) ?? 0) + 1);
    const tk = `${a.sessionId}|${FACET_TEST[QUESTION_BY_ID.get(a.questionId)!.facet]}`;
    perSessionTest.set(tk, (perSessionTest.get(tk) ?? 0) + 1);
  }

  // 면 문항을 다 답한 사람의 점수표(면 → 사람별 [레벨 8개 · 5개]).
  const full = new Map<FacetId, Map<number, number[]>>();
  for (const f of FACETS) {
    const ids = questionsOf(f.id).map(q => q.id), rows = new Map<number, number[]>();
    P.forEach((m, i) => { if (ids.every(id => m.has(id))) rows.set(i, ids.map(id => m.get(id)!)); });
    full.set(f.id, rows);
  }
  const items = QUESTIONS.map((q): ItemRow => {
    const ids = questionsOf(q.facet).map(x => x.id), at = ids.indexOf(q.id), xs: number[] = [], ys: number[] = [];
    for (const row of full.get(q.facet)!.values()) { xs.push(row[at]); ys.push(row.reduce((s, x, i) => (i === at ? s : s + x), 0)); }
    const r = pearson(xs, ys), f = friend.get(q.id) ?? { levels: [], skips: 0 }, total = f.levels.length + f.skips, skipShare = total ? f.skips / total : null;
    return {
      id: q.id, no: q.no, facet: q.facet, facetName: FACET_BY_ID.get(q.facet)!.name, situation: q.self.situation, a: q.self.a, b: q.self.b, friendAsked: !!q.friend,
      self: lean(q, P.filter(m => m.has(q.id)).map(m => m.get(q.id)!)),
      friend: { ...lean(q, f.levels), skips: f.skips, total, skipShare, skipFlag: !q.friend ? "ok" : total < R.minN ? "thin" : skipShare! > R.skipShare ? "flag" : "ok" },
      corr: { n: xs.length, r, flag: corrFlag(xs.length, r) },
    };
  });

  const facets = FACETS.map((f): FacetRow => {
    const rows = [...full.get(f.id)!.values()], alpha = cronbachAlpha(rows);
    return { id: f.id, name: f.name, group: f.group, n: rows.length, alpha, flag: rows.length < R.minN ? "thin" : alpha === null ? "flat" : alpha < R.lowAlpha ? "flag" : "ok" };
  });
  const mean = (v: readonly number[]) => v.reduce((s, x) => s + x, 0) / v.length;
  const pairs: PairRow[] = [];
  FACETS.forEach((fa, i) => FACETS.slice(i + 1).forEach(fb => {
    const A = full.get(fa.id)!, B = full.get(fb.id)!, xs: number[] = [], ys: number[] = [];
    for (const [p, row] of A) { const o = B.get(p); if (o) { xs.push(mean(row)); ys.push(mean(o)); } }
    const r = pearson(xs, ys);
    pairs.push({ a: fa.id, b: fb.id, n: xs.length, r, flag: xs.length < R.minN ? "thin" : r === null ? "flat" : Math.abs(r) > R.facetCorrelation ? "flag" : "ok" });
  }));
  pairs.sort((x, y) => Math.abs(y.r ?? 0) - Math.abs(x.r ?? 0));

  const byNo = new Map(items.map(x => [x.no, x]));
  const overlaps = OVERLAP_CHECKS.map(({ no, against }): OverlapRow => {
    const item = byNo.get(no)!;
    const rows = against.map(facet => {
      const xs: number[] = [], ys: number[] = [];
      P.forEach((m, i) => { const row = full.get(facet)!.get(i); if (m.has(item.id) && row) { xs.push(m.get(item.id)!); ys.push(mean(row)); } });
      return { facet, name: FACET_BY_ID.get(facet)!.name, n: xs.length, r: pearson(xs, ys) };
    });
    const n = Math.min(item.corr.n, ...rows.map(x => x.n)), own = item.corr.r;
    const flag: Flag = n < R.minN ? "thin" : own === null || rows.some(x => x.r === null) ? "flat" : rows.some(x => Math.abs(x.r!) > own) ? "flag" : "ok";
    return { no, item, against: rows, flag };
  });

  // ⑦ 완주: 테스트마다 첫 시도 기준(④는 시도와 상관없이 — 고정하지 않고 언제든 다시 하는 테스트). 지금 판 답만.
  const firstAns = new Map<string, Set<string>>();
  for (const r of input.self) {
    const q = QUESTION_BY_ID.get(r.questionId);
    if (!q || !selfCurrent(r.questionId, r.version) || !isLevel(r.level) || (q.friend && r.attemptNo !== 1)) continue;
    firstAns.set(r.userId, (firstAns.get(r.userId) ?? new Set()).add(q.id));
  }
  const sessions = input.sessions.filter(s => counted.ids.has(s.id)), counts = sessions.map(s => perSession.get(s.id) ?? 0);
  const tests = TESTS.map((t): TestFunnel => {
    const fs = t.facets, dropped = fs.map((_, k) => ({ label: `${k}/${fs.length}성향`, people: 0 }));
    let started = 0, completed = 0;
    for (const got of firstAns.values()) {
      const done = fs.filter(f => questionsOf(f).every(q => got.has(q.id))).length;
      if (!fs.some(f => questionsOf(f).some(q => got.has(q.id)))) continue;
      started++;
      if (done === fs.length) completed++; else dropped[done].people++;
    }
    return { test: t.id, title: t.title, started, completed, rate: started ? completed / started : null, dropped, round1: t.friends ? sessions.filter(s => (perSessionTest.get(`${s.id}|${t.id}`) ?? 0) >= firstRoundSize(t.id)).length : null };
  });
  return {
    items, facets, pairs, overlaps, selfPeople: P.length, friendAnswers,
    funnel: {
      profiles: input.profiles, started: firstAns.size, tests,
      retakes: [...attempts.values()].filter(l => l.length > 1).length,
      friend: { sessions: sessions.length, ended: sessions.filter(s => s.ended).length, ownerDevice: counted.ownerDevice, voided: counted.voided, voidedAnswers, meanAnswers: counts.length ? mean(counts) : null },
    },
  };
}
