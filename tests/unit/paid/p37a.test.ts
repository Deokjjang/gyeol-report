// P3-7a(P3 답 2 · 2장 B · C · D, 2026-12-03): v14 지침(만들기만 — 기본은 v13) · 이어 쓰기 계산 하한 · effort medium · 대략 시각(시진 가운데) · 원장 종류 「paid」. 호출 0.
import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import type { StreamCompletionInput, StreamCompletionResult } from "@/lib/llm";
import { estimateTokens } from "@/lib/brief/size";
import { judgeBuild } from "@/lib/ops/generation/policy";
import { normalizePaidV1Input, paidPeopleOf } from "@/lib/paid/order/input";
import { SCENE_NO_REPEAT } from "@/lib/paid/edit";
import { findPerson, PLACE_LA, PLACE_SEOUL } from "@/lib/paid/people";
import { buildProductBook, parseProductSpec } from "@/lib/paid/products/books";
import { buildContinuationInput, buildWriterInput, PAID_GUIDES, PAID_WRITER_PROMPT_VERSION, PAID_WRITER_PROMPT_VERSION_V14, PAID_WRITER_SYSTEM, PAID_WRITER_SYSTEM_V14 } from "@/lib/paid/prompt";
import { BODY_TOKENS_PER_CHAPTER, buildPaidV1Snapshot, clipMaxTokens, CONTINUATION_THINKING, continuationMinTokens, joinRawChapters, PAID_MIN_OUTPUT_TOKENS, splitRawChapters, type PaidBuildArgs } from "@/lib/paid/publish";
import { resultSheet } from "@/lib/paid/sheet";
import type { BirthPlace } from "@/lib/paid/time/policy";
import { LINE_APPROX_SLOT, paidSlotOptions, resolvePaidBirthTime, slotCenterClock } from "@/lib/paid/time/resolve";
import { paidPolicy } from "@/lib/paid/time/policy";
import type { ReportInputPayload } from "@/lib/report-generation/reportInputTypes";
import { BIRTH_TIME_SLOT_DEFINITIONS, type ApproximateBirthTimeSlot } from "@/lib/saju/birthTimePrecisionTypes";
import { EARTHLY_BRANCHES } from "@/lib/saju/constants";
import { writerKnowledge } from "@/lib/writer/publish";
import { THINKING_RESERVE_TOKENS, type SavedChapter } from "@/lib/writer/runner";
import { ledgerKindOf } from "../../../tools/llm/budget";
import { mockManuscript } from "../../../tools/paid/run";

const { k, version: kv } = writerKnowledge(), dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
const AS_OF = "2026-12-03";
/** v6(r5 · 6aead81b)의 지침 토큰 수(estimateTokens) — v14 목표 상한(P3 답 2 · 2장 B). */
const V6_GUIDE_TOKENS = 2343;
const COUNT_RULE = /책 전체|\d+\s?(번|개)\s?(까지|만|이내)|한 번만|한 번씩|두 번까지|한 번까지|문단 수를 맞춘다|한 구절 이내/;

describe("B · v14 지침(만들기만 — 기본 v13)", () => {
  it("v13은 그대로: 판 이름 · 지침 글(해시) · 기본 입력", () => {
    expect(PAID_WRITER_PROMPT_VERSION).toBe("paid-writer-v13");
    expect(createHash("sha256").update(PAID_WRITER_SYSTEM).digest("hex").slice(0, 16)).toBe("a92c1a7db2195ded");
    // P3-8: 상품 입구 기본은 운영 기본 지침 v15 — v13 기록은 판을 직접 준다.
    const b = buildProductBook(parseProductSpec("comprehensive:P1"), AS_OF, kv, dims, undefined, "v13");
    expect(b.input.system).toBe(PAID_WRITER_SYSTEM);
    expect(b.input.version).toBe("paid-writer-v13");
    expect(PAID_GUIDES.v13).toEqual({ version: PAID_WRITER_PROMPT_VERSION, system: PAID_WRITER_SYSTEM });
  });
  it("v14: 판 이름 · 첫 줄 같음 · v6 토큰 수 이하 · 횟수 상한 없음", () => {
    expect(PAID_WRITER_PROMPT_VERSION_V14).toBe("paid-writer-v14");
    expect(PAID_WRITER_SYSTEM_V14.split("\n")[0]).toBe(PAID_WRITER_SYSTEM.split("\n")[0]);
    expect(estimateTokens(PAID_WRITER_SYSTEM_V14)).toBeLessThanOrEqual(V6_GUIDE_TOKENS);
    expect(estimateTokens(PAID_WRITER_SYSTEM_V14)).toBeLessThan(estimateTokens(PAID_WRITER_SYSTEM));
    expect(PAID_WRITER_SYSTEM_V14.split("\n").filter(l => COUNT_RULE.test(l))).toEqual([]);
    expect(PAID_WRITER_SYSTEM.split("\n").filter(l => COUNT_RULE.test(l)).length).toBeGreaterThanOrEqual(8);
  });
  it("v14: 뺀 줄(앞 처리 · 뒤 검사가 맡음)은 없고, 남길 내용 규칙은 그대로", () => {
    for (const gone of ["독자를 3인칭", "12번까지", "장마다 1개까지만", "두 번까지만", "책 전체에서 2번까지만", "교차 장에서 한 번만", "장마다 2개까지", "장마다 한 번까지"]) expect(PAID_WRITER_SYSTEM_V14).not.toContain(gone);
    for (const keep of ["같은 표현 · 같은 여는 꼴을 되풀이하지 않는다", "측정 숫자(%)에는 그 면의 문항 · 답 근거만 붙인다", "입력에 없는 사실 · 연결은 만들지 않는다", "날짜 · 사건 확정 예언", "입력에 없는 % · 숫자를 만들지 않는다",
      "입력에 없는 생활을 전제하지 않는다", "\"## N. 제목\"", "### 소제목", "「{callName}님」", "절(### 소제목) 하나에는 판정 하나만", "[결론]", "selfReportOnly", "quiet", "linkNote", "timeKnown", "가정으로", "firm", "careful",
      "내부 말", "합을 무조건 좋게", "장을 여는 꼴과 첫 장면 장소는 장 notes대로", "판정에 없는 시선끼리의 관계는 쓰지 않는다", "「~수 있어요」 없이 그대로 말한다"]) expect(PAID_WRITER_SYSTEM_V14).toContain(keep);
  });
  it("guide: v14를 준 호출만 v14 — 재료 · 계획은 같고, 사용자 입력은 notes (다) 한 구절만(P3-7a 답 2) · 지침 · 해시 · 판 이름이 다르다", () => {
    for (const spec of ["comprehensive:P1", "career:P1", "love:P1", "compat-love:P1:P2:A"]) {
      const a = buildProductBook(parseProductSpec(spec), AS_OF, kv, dims, undefined, "v13"), b = buildProductBook(parseProductSpec(spec), AS_OF, kv, dims, undefined, "v14");
      expect(b.input.user).toBe(a.input.user.replaceAll(SCENE_NO_REPEAT, "."));
      expect(b.plan).toEqual(a.plan);
      expect(b.input.hash).not.toBe(a.input.hash);
      expect([a.input.version, b.input.version]).toEqual(["paid-writer-v13", "paid-writer-v14"]);
      expect(b.input.system.startsWith(PAID_WRITER_SYSTEM_V14)).toBe(true);
      // 커리어 · 연애 · 궁합 덧붙임에는 횟수 상한이 없어 두 판이 같다.
      expect(b.input.system.slice(PAID_WRITER_SYSTEM_V14.length)).toBe(a.input.system.slice(PAID_WRITER_SYSTEM.length));
    }
    const m = buildProductBook(parseProductSpec("comprehensive:P1"), AS_OF, kv, dims, undefined, "v13").m, plan = buildProductBook(parseProductSpec("comprehensive:P1"), AS_OF, kv, dims, undefined, "v13").plan;
    expect(buildWriterInput(m, plan, { useDraft: false }).system).toBe(PAID_WRITER_SYSTEM);
    expect(buildWriterInput(m, plan, { useDraft: false, guide: "v14" }).system).toBe(PAID_WRITER_SYSTEM_V14);
  });
  it("세운 · 대운 덧붙임: v13은 횟수 상한 5줄, v14는 0줄 — 합 · 충 규칙 · 표 · 해 볼 것 근거는 남는다", () => {
    for (const spec of ["annual:P2:2027", "major:P4"]) {
      const a = buildProductBook(parseProductSpec(spec), "2026-12-02", kv, dims, undefined, "v13"), b = buildProductBook(parseProductSpec(spec), "2026-12-02", kv, dims, undefined, "v14");
      const addA = a.input.system.slice(PAID_WRITER_SYSTEM.length), addB = b.input.system.slice(PAID_WRITER_SYSTEM_V14.length);
      expect(addA.split("\n").filter(l => l.includes("책 전체")).length).toBe(5);
      expect(addB.split("\n").filter(l => COUNT_RULE.test(l))).toEqual([]);
      for (const keep of ["합은 좋고 충은 나쁘다고 쓰지 않고", "| 자리 | 뜻 |", "누구에게나 맞는 생활 팁은 쓰지 않는다", "가능성으로 쓴다", "겹치는 십성이 이"]) expect(addB).toContain(keep);
      expect(addB).not.toContain("앞달과 견주는");
      expect(addB).not.toContain("앞 해와 견주는");
      expect(b.input.user).toBe(a.input.user.replaceAll(SCENE_NO_REPEAT, "."));
    }
  });
  it("이어 쓰기 입력도 v14 지침 · 판 이름을 잇는다", () => {
    const b = buildProductBook(parseProductSpec("comprehensive:P1"), AS_OF, kv, dims, undefined, "v14");
    const done = splitRawChapters(mockManuscript(b.plan)).filter(c => c.n <= 3);
    const c = buildContinuationInput(b.input, b.plan, done);
    expect(c.system.startsWith(PAID_WRITER_SYSTEM_V14)).toBe(true);
    expect(c.version).toBe("paid-writer-v14");
  });
});

describe("C · 이어 쓰기 계산 하한 · effort medium", () => {
  it("하한 = 남은 장 × 장당 본문(상품별 실측 중앙값) × 1.3 + 생각 몫 36,000", () => {
    expect(THINKING_RESERVE_TOKENS).toBe(36_000);
    expect(BODY_TOKENS_PER_CHAPTER).toEqual({ saju_mbti_full: 1217, career_money_study: 1480, love_marriage_child: 1058, saju_mbti_compatibility: 890, annual_fortune: 504, major_fortune: 554 });
    expect(continuationMinTokens("saju_mbti_full", 5)).toBe(Math.ceil(5 * 1217 * 1.3) + 36_000);
    expect(continuationMinTokens("saju_mbti_full", 5)).toBe(43_911);
    expect(continuationMinTokens("annual_fortune", 10)).toBe(Math.ceil(10 * 504 * 1.3) + 36_000);
    expect(continuationMinTokens("모름", 2)).toBe(Math.ceil(2 * 1480 * 1.3) + 36_000);
    expect(continuationMinTokens("saju_mbti_full", 5)).toBeGreaterThan(PAID_MIN_OUTPUT_TOKENS);
    expect(CONTINUATION_THINKING).toEqual({ type: "adaptive", effort: "medium" });
  });

  const P1 = findPerson("P1")!;
  const yuna = { name: "유나", birthDate: "1999-03-14", birthTime: "08:20", birthTimeUnknown: false, approximateBirthTimeSlot: "", gender: "FEMALE", mbtiType: "ENFP" };
  const payload = { productKey: "saju_mbti_full", productSlug: "saju-mbti-full", person: yuna, userContext: { relationshipStatus: "single", jobStatus: "employee", detailJob: "기획자", focusAreas: [] }, productOptions: {} } as unknown as ReportInputPayload;
  const POLICY = "2026-12-04T03:00:00.000Z";
  const fake = (text: string, cutAt?: number) => {
    const calls: StreamCompletionInput[] = [];
    const fn = async (i: StreamCompletionInput): Promise<StreamCompletionResult> => {
      calls.push(i);
      const end = cutAt ?? text.length;
      for (let p = 0; p < end; p += 400) { i.onText?.(text.slice(p, Math.min(end, p + 400))); await new Promise(r => setTimeout(r, 0)); }
      const cut = end < text.length;
      return { text: text.slice(0, end), finishReason: cut ? "error" : "complete", ...(cut ? { error: { code: "stream_interrupted", message: "끊김" } } : {}), usage: { inputTokens: 1000, cachedInputTokens: 0, outputTokens: 10 }, costUsd: 0.01, requestId: "r" };
    };
    return Object.assign(fn, { calls });
  };
  const sink = () => { const rows = new Map<number, SavedChapter>(); return { rows, async save(c: SavedChapter) { rows.set(c.n, c); return true; }, async load() { return [...rows.values()]; } }; };

  it("첫 호출은 high · 끊긴 뒤 이어 쓰기는 medium으로 부르고, 계산 하한을 증거에 남긴다 · 상한이 하한에 못 미치면 부르지 않는다(cost_cap)", async () => {
    const norm = await normalizePaidV1Input({ claim: { places: { A: { kind: "kr", code: "11" } }, calendars: { A: { calendar: "solar" } }, adult19: true }, payload, buyerId: "u1", measure: { snapshotId: "0f6d3c1e-4b6a-4c8e-9a51-1b2c3d4e5f60", schema: 1 }, at: new Date(POLICY) });
    if (!norm.ok) throw new Error(norm.code);
    const people = paidPeopleOf(payload, norm.value, { self: P1.snapshot! });
    const book = buildProductBook(people.spec, "2026-12-04", kv, dims, people.find), plan = book.plan, N = plan.length, MS = mockManuscript(plan);
    const args = (s: ReturnType<typeof sink>, deps: PaidBuildArgs["deps"]): PaidBuildArgs => ({ payload, reportId: "r-p37a", policyAt: POLICY, sink: s, deps: { provider: "anthropic", model: "claude-sonnet-5-5", budgetMs: 600_000, ...deps }, order: { input: norm.value, self: P1.snapshot! } });
    const s = sink(), first = fake(MS, MS.indexOf("## 8.") - 5);
    const b1 = await buildPaidV1Snapshot(args(s, { stream: first }));
    expect(judgeBuild(b1).kind).toBe("incomplete");
    expect(first.calls[0].thinking).toEqual({ type: "adaptive", effort: "high" });
    expect([...s.rows.keys()].sort((x, y) => x - y)).toEqual([1, 2, 3, 4, 5, 6]);
    // 이어 쓰기 입력(저장된 1~6장)과 그 최악 비용으로 상한을 정한다.
    const cont = buildContinuationInput(book.input, plan, splitRawChapters(MS).filter(c => c.n <= 6).map(c => ({ n: c.n, title: c.title, text: c.text })));
    const need = continuationMinTokens("saju_mbti_full", N - 6), inTok = Math.ceil((cont.system.length + cont.user.length) * 1.1);
    const capFor = (out: number) => (inTok * 2 + out * 10) / 1e6;
    // ① 상한이 하한보다 1,000토큰 모자람(옛 고정 하한 16,000이면 불렀을 값) → 부르지 않음.
    const low = capFor(need - 1000);
    expect(clipMaxTokens("claude-sonnet-5-5", cont, 80_000, low)).toBeGreaterThanOrEqual(PAID_MIN_OUTPUT_TOKENS);
    expect(clipMaxTokens("claude-sonnet-5-5", cont, 80_000, low)).toBeLessThan(need);
    const none = fake(MS), b2 = await buildPaidV1Snapshot(args(s, { stream: none, costCapUsd: low }));
    expect(none.calls).toHaveLength(0);
    expect(judgeBuild(b2)).toMatchObject({ kind: "incomplete", capped: true, reason: "pre_output:cost_cap" });
    // ② 하한을 넘게 남음 → medium으로 7장부터 이어 쓴다.
    const rest = joinRawChapters(splitRawChapters(MS).filter(x => x.n >= 7)), ok = fake(rest);
    const b3 = await buildPaidV1Snapshot(args(s, { stream: ok, costCapUsd: capFor(need + 5000) }));
    expect(ok.calls).toHaveLength(1);
    expect(ok.calls[0].thinking).toEqual({ type: "adaptive", effort: "medium" });
    expect(ok.calls[0].maxOutputTokens).toBeGreaterThanOrEqual(need);
    expect(judgeBuild(b3)).toEqual({ kind: "complete", keysFilled: [] });
    expect((b3.snapshot.evidencePacket as { continuation: unknown }).continuation).toMatchObject({ from: 7, written: [1, 2, 3, 4, 5, 6], effort: "medium", minTokens: need });
    expect(b3.meta.calls[0].key).not.toBe(b1.meta.calls[0].key);
  }, 120_000);
});

describe("D · 대략 시각(시진 가운데) · 원장 종류 「paid」", () => {
  const SHANGHAI: BirthPlace = { kind: "abroad", id: 1796236, country: "CN", name: "상하이", lat: 31.22222, lon: 121.45806, zone: "Asia/Shanghai" };
  const UNKNOWN: BirthPlace = { kind: "unknown" };
  const GANGNEUNG: BirthPlace = { kind: "kr", code: "32030", sido: "강원", name: "강릉시", lat: 37.7519, lon: 128.87825 };
  const SLOTS = BIRTH_TIME_SLOT_DEFINITIONS.map(d => d.value) as ApproximateBirthTimeSlot[];
  const approx = (date: string, slot: ApproximateBirthTimeSlot, place: BirthPlace) => resolvePaidBirthTime({ date, calendar: "solar", time: null, slot, place });
  const exact = (date: string, time: string, place: BirthPlace) => resolvePaidBirthTime({ date, calendar: "solar", time, place });
  const cases: [string, BirthPlace][] = [["1999-03-14", PLACE_SEOUL], ["1955-06-15", PLACE_SEOUL], ["1987-07-01", PLACE_SEOUL], ["1972-06-18", UNKNOWN], ["1990-07-04", PLACE_LA], ["1990-01-04", PLACE_LA], ["2001-05-20", SHANGHAI], ["1955-01-15", GANGNEUNG], ["1930-02-01", PLACE_SEOUL], ["2050-12-31", PLACE_SEOUL]];

  it("12시진 × 인물 10: 시주 지지 = 고른 시진 · 엔진은 그대로(가운데 시계 시각을 정확한 시각으로 넣은 것과 원국 · 문맥이 같다) · 태양시 = 시진 가운데", () => {
    for (const [date, place] of cases) for (const [i, slot] of SLOTS.entries()) {
      const r = approx(date, slot, place);
      expect(r.precision).toBe("approximate");
      expect(r.pillars.hour?.[1], `${date} ${slot}`).toBe(EARTHLY_BRANCHES[i]);
      const e = exact(r.clock!.date, r.clock!.time, place);
      expect(r.pillars).toEqual(e.pillars);
      expect(r.context.confirmed).toEqual(e.context.confirmed);
      expect(e.methods!.place.solarTime, `${date} ${slot}`).toBe(r.approx!.solarTime);
      expect(r.approx!.solarTime).toBe(`${String(i * 2).padStart(2, "0")}:00`);
      // 子 가운데 = 생일 태양 0시 → 일주는 생일 날짜(통자시) — 丑 가운데와 일주가 같다.
      if (slot === "JASI") expect(r.pillars.day).toBe(approx(date, "CHUKSI", place).pillars.day);
    }
  });
  it("子 가운데가 시계로 전날이면 날짜도 전날로 넣는다(시간대 기준 경도보다 동쪽: 1955 겨울 강릉 UTC+8:30 · 상하이) · 계산 기준 줄에 「전날」 · 서머타임은 시계에 반영", () => {
    const g55 = approx("1955-01-15", "JASI", GANGNEUNG);
    expect(g55.clock).toEqual({ date: "1955-01-14", time: "23:55" });
    expect(g55.chartLines[0]).toBe("계산 기준: 자시의 가운데 — 태어난 곳의 태양 시각 00:00 (시계 전날 23:55)");
    expect(g55.pillars.day).toBe(approx("1955-01-15", "CHUKSI", GANGNEUNG).pillars.day);
    expect(approx("1955-06-15", "JASI", PLACE_SEOUL).clock).toEqual({ date: "1955-06-15", time: "01:03" }); // 1955 여름 서머타임 UTC+9:30
    const sh = approx("2001-05-20", "JASI", SHANGHAI);
    expect(sh.clock?.date).toBe("2001-05-19");
    expect(approx("1999-03-14", "JASI", PLACE_SEOUL).clock).toEqual({ date: "1999-03-14", time: "00:33" });
  });
  it("결과지 줄 · 자미 명반(같은 시계 시각) · 작가 입력 timeKnown · 정확 · 모름은 그대로", () => {
    const r = approx("1999-03-14", "JINSI", PLACE_SEOUL);
    expect(r.chartLines).toEqual(["계산 기준: 진시의 가운데 — 태어난 곳의 태양 시각 08:00 (시계 08:33)", LINE_APPROX_SLOT]);
    expect(LINE_APPROX_SLOT).toBe("태어난 시각을 시진(2시간)으로만 알아서, 경계 근처면 시주 · 명궁이 다를 수 있어요.");
    expect(r.methods).toBeUndefined();
    expect(exact("1999-03-14", "08:20", PLACE_SEOUL)).toMatchObject({ precision: "exact", clock: { date: "1999-03-14", time: "08:20" } });
    expect(resolvePaidBirthTime({ date: "1999-03-14", calendar: "solar", time: null, place: PLACE_SEOUL })).toMatchObject({ precision: "unknown", clock: null });
  });
  it("주문: 시진(JINSI)은 받고, 표에 없는 시진 · 시각이 같이 온 대략은 PAID_INPUT_INVALID · 책은 시진 가운데로 명반까지 세운다", async () => {
    const P1 = findPerson("P1")!;
    const person = (x: Record<string, unknown>) => ({ productKey: "saju_mbti_full", productSlug: "saju-mbti-full", person: { name: "유나", birthDate: "1999-03-14", birthTime: "08:20", birthTimeUnknown: false, approximateBirthTimeSlot: "", gender: "FEMALE", mbtiType: "ENFP", ...x }, userContext: { relationshipStatus: "single", jobStatus: "employee", detailJob: "", focusAreas: [] }, productOptions: {} }) as unknown as ReportInputPayload;
    const norm = (p: ReportInputPayload) => normalizePaidV1Input({ claim: { places: { A: { kind: "kr", code: "11" } }, calendars: { A: { calendar: "solar" } }, adult19: true }, payload: p, buyerId: "u1", measure: { snapshotId: "0f6d3c1e-4b6a-4c8e-9a51-1b2c3d4e5f60", schema: 1 }, at: new Date("2026-12-04T03:00:00Z") });
    const ap = person({ birthTime: "", birthTimePrecision: "approximate", approximateBirthTimeSlot: "JINSI" });
    const ok = await norm(ap);
    expect(ok.ok).toBe(true);
    expect(await norm(person({ birthTime: "", birthTimePrecision: "approximate", approximateBirthTimeSlot: "jin" }))).toMatchObject({ ok: false, code: "PAID_INPUT_INVALID" });
    expect(await norm(person({ birthTime: "08:20", birthTimePrecision: "approximate", approximateBirthTimeSlot: "JINSI" }))).toMatchObject({ ok: false, code: "PAID_INPUT_INVALID" });
    if (!ok.ok) throw new Error(ok.code);
    const people = paidPeopleOf(ap, ok.value, { self: P1.snapshot! });
    expect(people.people[0].birth).toMatchObject({ date: "1999-03-14", time: null, slot: "JINSI" });
    const book = buildProductBook(people.spec, "2026-12-04", kv, dims, people.find);
    expect(book.m.time.precision).toBe("approximate");
    expect(book.m.ziwei).not.toBeNull();
    expect((book.input.payload as { person: { timeKnown: boolean } }).person.timeKnown).toBe(true);
    expect(resultSheet(book.m).markdown).toContain(`> ${LINE_APPROX_SLOT}`);
    // 같은 시계 시각(08:33)을 정확한 시각으로 넣은 사람과 원국 · 명궁이 같다(엔진 그대로).
    const ex = paidPeopleOf(person({ birthTime: "08:33" }), ok.value, { self: P1.snapshot! });
    const eb = buildProductBook(ex.spec, "2026-12-04", kv, dims, ex.find);
    expect(book.m.saju.pillars).toEqual(eb.m.saju.pillars);
    expect(book.m.ziwei!.lifePalace).toEqual(eb.m.ziwei!.lifePalace);
  });
  it("시진 고르기 12칸: 출생지 · 그날 시계로 본 시작~끝, 칸끼리 이어지고 가운데 시각이 그 칸 안에 있다", () => {
    const opts = paidSlotOptions("1999-03-14", PLACE_SEOUL);
    expect(opts.map(o => o.slot)).toEqual(SLOTS);
    expect(opts[0].labelKo).toBe("자시 전날 23:33~당일 01:32");
    expect(opts[4].labelKo).toBe("진시 07:33~09:32");
    expect(opts[11].labelKo).toBe("해시 21:33~23:32");
    const min = (t: string) => Number(t.slice(-5, -3)) * 60 + Number(t.slice(-2)) - (t.startsWith("전날") ? 1440 : 0);
    for (let i = 0; i < 12; i++) {
      const o = opts[i], c = slotCenterClock("1999-03-14", o.slot, paidPolicy(PLACE_SEOUL));
      if (i < 11) expect((min(o.end) + 1 + 1440) % 1440).toBe(min(opts[i + 1].start) % 1440);
      const cm = min((c.date < "1999-03-14" ? "전날 " : "") + c.time);
      expect(cm).toBeGreaterThanOrEqual(min(o.start));
      expect(cm).toBeLessThanOrEqual(min(o.end));
      // 시작 · 끝 분을 정확한 시각으로 넣으면 그 시진이다.
      for (const t of [o.start, o.end]) { const d = t.startsWith("전날") ? "1999-03-13" : "1999-03-14"; expect(exact(d, t.slice(-5), PLACE_SEOUL).pillars.hour?.[1], `${o.slot} ${t}`).toBe(EARTHLY_BRANCHES[i]); }
    }
  });
  it("원장 종류: paid 작가 = 「paid」(v13 · v14), 그 이어 쓰기 = 「paid-continuation」, v5 갈래는 그대로", () => {
    const b = buildProductBook(parseProductSpec("comprehensive:P1"), AS_OF, kv, dims), b14 = buildProductBook(parseProductSpec("comprehensive:P1"), AS_OF, kv, dims, undefined, "v14");
    expect(ledgerKindOf(b.input)).toBe("paid");
    expect(ledgerKindOf(b14.input)).toBe("paid");
    const c = buildContinuationInput(b.input, b.plan, splitRawChapters(mockManuscript(b.plan)).filter(x => x.n <= 2));
    expect(ledgerKindOf(c)).toBe("paid-continuation");
    expect(ledgerKindOf({ system: "너는 결리포트의 작가다. …", user: "{}" })).toBe("first");
    expect(ledgerKindOf({ system: "너는 결리포트의 작가다. …", user: "남은 장만 이어서" })).toBe("continuation");
    expect(ledgerKindOf({ system: "너는 이 원고의 검수자다", user: "" })).toBe("review");
    expect(ledgerKindOf({ system: "다른 지침", user: "" })).toBe("repair");
  });
});
