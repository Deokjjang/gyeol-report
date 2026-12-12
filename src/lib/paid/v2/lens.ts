/**
 * 기록 → 렌즈 어댑터(INT-5 · INTERP-01 §6 · §26 · MAIN-01 §15.5 · §15.8 ~ §15.10) — 무료 성향 기록을 신년 책이 읽는 한 곳. 순수 함수.
 *  지금 기록 = 결과지(draft.sheet — 발행 때 고정된 코드 표)의 「측정 20면」 표 · 「남이 본 나」 줄 · 「MBTI」 줄(annualView measureOf와 같은 표).
 *  앞으로(MEASURE-01): 무료 쪽이 테스트 넷(① 나 회피형이야? ② 나 리더형이야? ③ 내 유머 방식은? ④ 나만 아는 나)으로 나뉘고 새 성향 셋(갈등 · 시선 · 기준)이 든다.
 *   자리를 미리 둔다 — 지금 기록에는 없으니 늘 「기록 없음」(지어내지 않는다). 무료 쪽 표가 바뀌면 이 파일만 고친다(유료가 안 깨지게).
 * 갈래는 책 전체가 아니라 성향마다(INTERP-01 §26): 기록 없음(none) · 나만(self) · 나 + 친구(friends — 친구 값이 렌즈가 될 때만: 답 5개 이상 · 친구끼리 갈리지 않음).
 * MBTI: 입력한 유형만 렌즈(input). 「내 답으로 계산한 유형」(computed)은 측정 네 면에서 나온 값이라 렌즈로 세지 않는다(measure/mbti.ts 결정 7).
 * 발행 때 고정: 책 값(AnnualLens)으로 남긴다(tools/paid/v2-lens-fix.ts — 자미 · 명리 값과 같은 자리). 화면 · 브리프 · 검사는 저장된 값을 읽고, 결과지와 어긋나면 lensMismatch가 남긴다.
 * R-2(무료 기록 계약 — MEASURE-01 record-contract · INTERP-01 §31):
 *  - 새 성향 키를 무료 실제 키로: conflict → clash · standard → strict(gaze 그대로). 이름 · 양끝은 measure/snapshot.ts 복사본(NEW_FACET_TEXT — 원본 그대로)에서 읽는다.
 *  - 기록(측정 스냅샷)에서 바로 읽는 길 annualLensOfRecord: 23면 · tests 칸(끝낸 테스트) · 친구 값은 그 성향 친구 답 6개부터(ANNUAL_FRIEND_MIN_ANSWERS = 무료 FACET_OPEN_ANSWERS).
 *    결과지 길(annualLensOf)은 결과지에 답 수가 없어 결과지 「남」 칸(공용 read.ts 기준 5)을 그대로 읽는다 — 옛 시안 · 결과지만 있는 자리용. 공용 read.ts OTHERS_MIN_ANSWERS(종합)는 그대로.
 *  - 판(annual-lens-2): 키 이름이 바뀌어 옛 판(annual-lens-1) 저장본은 꼴이 아니다(시안 렌즈는 v2-lens-fix로 다시 고정).
 */
import { FACET_IDS, FACET_TEXT, HIDDEN_FACETS, MBTI_TYPES, NEW_FACET_TEXT, PAID_SNAPSHOT_SCHEMAS, snapshotTestsOf, type FacetId, type Mbti, type SnapshotRecord } from "../measure/snapshot";
import { leanBand, leanPct, GAP_POINTS } from "../measure/read";

export const ANNUAL_LENS_VERSION = "annual-lens-2" as const;
/** R-2: 신년 렌즈의 친구 값 기준 — 그 성향 친구 답 6개부터(무료 mirror measure.ts FACET_OPEN_ANSWERS = 6과 같음). 공용 read.ts OTHERS_MIN_ANSWERS(5 — 종합)는 따로. */
export const ANNUAL_FRIEND_MIN_ANSWERS = 6;

/** MEASURE-01 테스트 넷(MAIN-01 §15.10 · §15.11 이름 확정). */
export const LENS_TESTS = ["t1", "t2", "t3", "t4"] as const;
export type LensTest = (typeof LENS_TESTS)[number];
export const LENS_TEST_NAME: Readonly<Record<LensTest, string>> = { t1: "나 회피형이야?", t2: "나 리더형이야?", t3: "내 유머 방식은?", t4: "나만 아는 나" };
/** 새 성향 셋(MAIN-01 §15.10 확정 — 문항 · 키는 MEASURE-01: 무료 실제 키 clash · gaze · strict). 결과지(측정 20면)에는 없고 기록(annualLensOfRecord)에만 있다. */
export const FUTURE_FACETS = ["clash", "gaze", "strict"] as const;
export type FutureFacet = (typeof FUTURE_FACETS)[number];
export const LENS_FACETS = [...FACET_IDS, ...FUTURE_FACETS] as const;
export type LensFacet = (typeof LENS_FACETS)[number];
/** 새 성향 이름 · 양끝(무료 원본 FACETS — measure/snapshot.ts NEW_FACET_TEXT 복사본). friend = 친구도 답하는 성향(원본 friend). */
export const FUTURE_FACET_TEXT: Readonly<Record<FutureFacet, { readonly group: string; readonly name: string; readonly low: string; readonly high: string; readonly friend: boolean }>> = {
  clash: { ...NEW_FACET_TEXT.clash, friend: true },
  gaze: { ...NEW_FACET_TEXT.gaze, friend: false },
  strict: { ...NEW_FACET_TEXT.strict, friend: false },
};
/** 성향 → 테스트(MAIN-01 §15.9 묶음 · record-contract §2: ① 신경성 · 우호성 · 애착 + 갈등 ② 외향성 · 성실성 · 개방성 ③ 유머 4 + 맞춤 ④ 얻기 · 지키기 · 섬세 · 기준 · 시선). */
export const FACET_TEST: Readonly<Record<LensFacet, LensTest>> = {
  emo: "t1", worry: "t1", emp: "t1", trust: "t1", check: "t1", dist: "t1", clash: "t1",
  soc: "t2", lead: "t2", plan: "t2", drive: "t2", imag: "t2", inq: "t2",
  mood: "t3", cope: "t3", tease: "t3", selfdp: "t3", adapt: "t3",
  gain: "t4", guard: "t4", sense: "t4", strict: "t4", gaze: "t4",
};
export const lensText = (f: LensFacet): { readonly group: string; readonly name: string; readonly low: string; readonly high: string } =>
  (FUTURE_FACETS as readonly string[]).includes(f) ? FUTURE_FACET_TEXT[f as FutureFacet] : FACET_TEXT[f as FacetId];
const friendAnswers = (f: LensFacet): boolean => ((FUTURE_FACETS as readonly string[]).includes(f) ? FUTURE_FACET_TEXT[f as FutureFacet].friend : !HIDDEN_FACETS.includes(f as FacetId));

export type LensBranch = "none" | "self" | "friends";
export const LENS_BRANCH_KO: Readonly<Record<LensBranch, string>> = { none: "기록 없음", self: "나만", friends: "나 + 친구" };
/** 친구 값이 렌즈가 되지 않은 까닭(결과지 「남」 칸 그대로) — 기록 · 보고용. */
export type FriendNote = "나만 답하는 성향" | "친구 답 없음" | "답 부족" | "친구들 사이에서도 갈림";
export type LensTrait = {
  readonly facet: LensFacet; readonly test: LensTest; readonly branch: LensBranch;
  /** 내 값(0~100 — 100% 쪽 기준, 결과지 「나」). 기록 없음이면 null. */
  readonly me: number | null;
  /** 친구 값(0~100 — 렌즈가 될 때만, 결과지 「남」). */
  readonly friend: number | null;
  /** 답한 친구 수(친구 값이 있을 때 — 지금 기록은 책 전체 「친구 N명」, 테스트별 기록이 오면 그 테스트 수). */
  readonly friends: number;
  readonly friendNote: FriendNote | null;
};
/** 기록 출처: 결과지 측정 줄(annualLensOf — 옛 20면 · 결과지 「남」 칸) · 기록 스냅샷(annualLensOfRecord — 23면 · tests 칸 · 친구 답 6개). */
export const LENS_SOURCES = ["결과지 측정 20면", "테스트별 기록"] as const;
export type LensSource = (typeof LENS_SOURCES)[number];
export type AnnualLens = {
  readonly version: typeof ANNUAL_LENS_VERSION;
  readonly source: LensSource;
  /** 결과지 「남이 본 나」 친구 수(친구 답 없음이면 0). */
  readonly friends: number;
  /** 테스트마다 기록 있음(그 테스트 성향 가운데 내 값이 하나라도 있으면). */
  readonly tests: Readonly<Record<LensTest, boolean>>;
  readonly traits: Readonly<Record<LensFacet, LensTrait>>;
  /** 입력 MBTI만 렌즈(input). computed = 내 답으로 계산한 유형(렌즈 아님 — 기록용). */
  readonly mbti: { readonly type: Mbti | null; readonly computed: Mbti | null };
  readonly fixedAt: string; readonly by: string;
};

// ---------- 결과지 읽기 ----------
const cellsOf = (line: string) => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map(c => c.trim());
const section = (sheet: readonly string[], head: RegExp): string[] => {
  const i = sheet.findIndex(l => head.test(l));
  if (i < 0) return [];
  const out: string[] = [];
  for (const l of sheet.slice(i + 1)) { if (/^#{2,3}\s/.test(l)) break; out.push(l); }
  return out;
};
/** 요약 결과지 첫 표의 칸(「| MBTI | ENFP |」). 상대 결과지(궁합)는 보지 않는다 — 첫 번째 줄만. */
const summaryCell = (sheet: readonly string[], key: string): string | null => {
  const l = sheet.find(x => new RegExp(`^\\|\\s*${key}\\s*\\|`).test(x));
  return l ? cellsOf(l)[1] ?? null : null;
};
const pctOf = (c: string | undefined): number | null => (c && /^\d{1,3}%$/.test(c) ? Number(c.slice(0, -1)) : null);
const isMbti = (x: string): x is Mbti => (MBTI_TYPES as readonly string[]).includes(x);

/** 결과지 「MBTI」 칸 → 입력 유형 · 계산한 유형. */
export function lensMbtiOf(sheet: readonly string[]): AnnualLens["mbti"] {
  const c = summaryCell(sheet, "MBTI") ?? "";
  if (isMbti(c)) return { type: c, computed: null };
  const m = /내 답으로 계산한 유형 ([EI][NS][FT][JP])/.exec(c);
  return { type: null, computed: m && isMbti(m[1]) ? m[1] : null };
}
/** 결과지 「남이 본 나」 칸 → 친구 수. */
export function lensFriendsOf(sheet: readonly string[]): number {
  const m = /친구 (\d+)명/.exec(summaryCell(sheet, "남이 본 나") ?? "");
  return m ? Number(m[1]) : 0;
}

/** 결과지 → 렌즈(발행 때 한 번 — 저장해 고정). fixedAt · by는 기록용. */
export function annualLensOf(sheet: readonly string[], by: string, now: () => Date = () => new Date()): AnnualLens {
  const byName = new Map(FACET_IDS.map(f => [FACET_TEXT[f].name, f] as const));
  const rows = new Map<FacetId, { me: number | null; other: string }>();
  for (const l of section(sheet, /^###\s.*측정 20면/)) {
    const c = cellsOf(l), f = byName.get(c[0]);
    if (f) rows.set(f, { me: pctOf(c[3]), other: c[4] ?? "" });
  }
  const friends = lensFriendsOf(sheet);
  const traits = {} as Record<LensFacet, LensTrait>;
  for (const f of LENS_FACETS) {
    const r = rows.get(f as FacetId), me = r?.me ?? null, fv = me === null ? null : pctOf(r?.other);
    const note: FriendNote | null = me === null || fv !== null ? null
      : !friendAnswers(f) ? "나만 답하는 성향" : r?.other === "답 부족" ? "답 부족" : r?.other === "친구들 사이에서도 갈림" ? "친구들 사이에서도 갈림" : "친구 답 없음";
    traits[f] = { facet: f, test: FACET_TEST[f], branch: me === null ? "none" : fv !== null ? "friends" : "self", me, friend: fv, friends: fv !== null ? friends : 0, friendNote: note };
  }
  const tests = Object.fromEntries(LENS_TESTS.map(t => [t, LENS_FACETS.some(f => FACET_TEST[f] === t && traits[f].me !== null)])) as Record<LensTest, boolean>;
  return { version: ANNUAL_LENS_VERSION, source: "결과지 측정 20면", friends, tests, traits, mbti: lensMbtiOf(sheet), fixedAt: now().toISOString(), by };
}

/**
 * R-2: 기록(측정 스냅샷 — 무료 mirror_snapshots 가장 최근 행) → 렌즈(발행 때 한 번 — 저장해 고정). 결과지를 거치지 않아 23면 · 끝낸 테스트 · 친구 답 수를 본다.
 *  - 내 값: self[f](반올림 — 결과지 · read.ts와 같은 셈). 안 한 테스트의 성향은 null → 기록 없음.
 *  - 친구 값: 친구도 답하는 성향 · 그 성향 친구 답 ANNUAL_FRIEND_MIN_ANSWERS(6)개 이상 · 친구끼리 갈리지 않음(schema 2 split)일 때만. 아니면 까닭(결과지 「남」 칸과 같은 말).
 *  - 테스트: tests 칸이 있으면 그 done, 없으면(옛 행) 내 값이 하나라도 있는 테스트.
 *  - MBTI: 입력 유형만 렌즈(결과지 lensMbtiOf와 같은 값을 넘긴다 — 스냅샷 mbti는 측정 때 입력이라 주문 입력과 다를 수 있다).
 */
export function annualLensOfRecord(rec: SnapshotRecord, mbti: AnnualLens["mbti"], by: string, now: () => Date = () => new Date()): AnnualLens {
  const s = rec.data;
  if (!(PAID_SNAPSHOT_SCHEMAS as readonly number[]).includes(s.schema)) throw new Error(`측정 스냅샷 schema ${String(s.schema)}`);
  const self = s.self as Readonly<Record<string, number | null | undefined>>, others = s.others as Readonly<Record<string, number | undefined>>;
  const answers = s.answersByFacet as Readonly<Record<string, number | undefined>>, split = s.schema === 2 ? (s.split as Readonly<Record<string, boolean | undefined>>) : {};
  const traits = {} as Record<LensFacet, LensTrait>;
  for (const f of LENS_FACETS) {
    const raw = self[f], me = raw === null || raw === undefined ? null : Math.round(raw);
    let friend: number | null = null, note: FriendNote | null = null;
    if (me !== null) {
      const o = others[f];
      if (!friendAnswers(f)) note = "나만 답하는 성향";
      else if (o === undefined || s.people === 0) note = "친구 답 없음";
      else if ((answers[f] ?? 0) < ANNUAL_FRIEND_MIN_ANSWERS) note = "답 부족";
      else if (split[f] === true) note = "친구들 사이에서도 갈림";
      else friend = Math.round(o);
    }
    traits[f] = { facet: f, test: FACET_TEST[f], branch: me === null ? "none" : friend !== null ? "friends" : "self", me, friend, friends: friend !== null ? s.people : 0, friendNote: note };
  }
  const done = snapshotTestsOf(s)?.done ?? null, testNo: Readonly<Record<LensTest, number>> = { t1: 1, t2: 2, t3: 3, t4: 4 };
  const tests = Object.fromEntries(LENS_TESTS.map(t => [t, done ? done.includes(testNo[t] as 1 | 2 | 3 | 4) : LENS_FACETS.some(f => FACET_TEST[f] === t && traits[f].me !== null)])) as Record<LensTest, boolean>;
  return { version: ANNUAL_LENS_VERSION, source: "테스트별 기록", friends: s.people, tests, traits, mbti, fixedAt: now().toISOString(), by };
}

export function isAnnualLens(x: unknown): x is AnnualLens {
  const z = x as Partial<AnnualLens> | null;
  if (!z || z.version !== ANNUAL_LENS_VERSION || !(LENS_SOURCES as readonly string[]).includes(z.source ?? "") || typeof z.friends !== "number" || !z.traits || !z.tests || !z.mbti) return false;
  return LENS_FACETS.every(f => { const t = z.traits![f]; return !!t && t.facet === f && ["none", "self", "friends"].includes(t.branch) && (t.branch === "none") === (t.me === null) && (t.branch === "friends") === (t.friend !== null); })
    && LENS_TESTS.every(t => typeof z.tests![t] === "boolean");
}

/**
 * 저장된 렌즈가 이 책 결과지와 같은지(갈래 · 값 · MBTI — 어긋나면 화면 factsProblems).
 * R-2: 기록에서 읽은 렌즈(테스트별 기록)는 결과지가 보여 주는 만큼만 대조한다 — 옛 20면의 내 값은 같아야 하고, 친구 값은 렌즈에 있으면 결과지와 같아야 한다.
 *  렌즈에 친구 값이 없는데 결과지 「남」에 %가 있는 것은 렌즈가 「답 부족」(6개 기준 — 결과지는 공용 5개 기준)일 때만 맞다. 새 성향 셋은 결과지에 없어 보지 않는다.
 */
export function lensMismatch(lens: AnnualLens, sheet: readonly string[]): string[] {
  const now = annualLensOf(sheet, lens.by), out: string[] = [];
  const say = (f: LensFacet, a: LensTrait, b: LensTrait) => `렌즈 ${lensText(f).name}: 저장 ${LENS_BRANCH_KO[a.branch]} ${a.me ?? "—"}/${a.friend ?? "—"} ≠ 결과지 ${LENS_BRANCH_KO[b.branch]} ${b.me ?? "—"}/${b.friend ?? "—"}`;
  for (const f of LENS_FACETS) {
    const a = lens.traits[f], b = now.traits[f];
    if (lens.source === "테스트별 기록") {
      if ((FUTURE_FACETS as readonly string[]).includes(f)) continue;
      const friendOk = a.friend !== null ? a.friend === b.friend : b.friend === null || a.friendNote === "답 부족";
      if (a.me !== b.me || !friendOk) out.push(say(f, a, b));
      continue;
    }
    if (a.branch !== b.branch || a.me !== b.me || a.friend !== b.friend) out.push(say(f, a, b));
  }
  if (lens.mbti.type !== now.mbti.type) out.push(`렌즈 MBTI: 저장 ${lens.mbti.type ?? "없음"} ≠ 결과지 ${now.mbti.type ?? "없음"}`);
  if (lens.friends !== now.friends) out.push(`렌즈 친구 수: 저장 ${lens.friends} ≠ 결과지 ${now.friends}`);
  return out;
}

// ---------- 읽기 도움 ----------
/** 기운 쪽 %(50~100 — 양끝 중 센 쪽) · 그 쪽 글(낮은 쪽이면 low). 균형(41~59)이면 balance. */
export type LensLean = { readonly pct: number; readonly side: "high" | "low"; readonly words: string; readonly balance: boolean; readonly clear: boolean };
export function leanOf(f: LensFacet, v: number): LensLean {
  const t = lensText(f), side = Math.round(v) >= 50 ? "high" as const : "low" as const;
  return { pct: leanPct(v), side, words: side === "high" ? t.high : t.low, balance: leanBand(v) === "balance", clear: leanBand(v) === "clear" };
}
/** 나와 친구의 차이(read.ts와 같은 기준 — 20점 이상). 친구 값이 없으면 null. */
export function lensGap(t: LensTrait): { readonly points: number; readonly friendHigher: boolean } | null {
  if (t.me === null || t.friend === null) return null;
  const d = Math.abs(t.me - t.friend);
  return d >= GAP_POINTS ? { points: d, friendHigher: t.friend > t.me } : null;
}
/** 기록이 하나도 없는 사람(측정 없음 — 테스트를 하나도 안 함). */
export const lensEmpty = (lens: AnnualLens): boolean => LENS_TESTS.every(t => !lens.tests[t]);
/**
 * 측정 줄(annualView measureOf — 면 · 나 · 남)만 있는 자리(브리프 묶음 감사 · 합성 사람)의 렌즈: 남 값이 있으면 나 + 친구, 없으면 나만, 줄이 없는 면 · 새 성향은 기록 없음.
 *  MBTI는 모른다(없음) — 결과지가 있는 책은 annualLensOf를 쓴다.
 */
export function lensOfRows(rows: readonly { readonly facet: FacetId; readonly me: number; readonly friend: number | null }[], mbti: Mbti | null = null, by = "rows"): AnnualLens {
  const byF = new Map(rows.map(r => [r.facet, r] as const));
  const traits = {} as Record<LensFacet, LensTrait>;
  for (const f of LENS_FACETS) {
    const r = byF.get(f as FacetId), me = r?.me ?? null, fv = me === null ? null : r?.friend ?? null;
    traits[f] = { facet: f, test: FACET_TEST[f], branch: me === null ? "none" : fv !== null ? "friends" : "self", me, friend: fv, friends: fv !== null ? 5 : 0, friendNote: me === null || fv !== null ? null : !friendAnswers(f) ? "나만 답하는 성향" : "친구 답 없음" };
  }
  const tests = Object.fromEntries(LENS_TESTS.map(t => [t, LENS_FACETS.some(f => FACET_TEST[f] === t && traits[f].me !== null)])) as Record<LensTest, boolean>;
  return { version: ANNUAL_LENS_VERSION, source: "결과지 측정 20면", friends: rows.some(r => r.friend !== null) ? 5 : 0, tests, traits, mbti: { type: mbti, computed: null }, fixedAt: new Date(0).toISOString(), by };
}
