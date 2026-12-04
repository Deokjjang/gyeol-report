// P3-3: paid 빌더(buildPaidV1Snapshot) — 가짜 스트림으로 끝까지 · 중간 끊김 → 이어 쓰기 · 원문 캐시 적중 · 입력 검사 · 차단 갈래 빼기(한도 안 · 넘음) · lease 잃음 · 비용 상한 · 측정 없음,
// 그리고 judgeBuild · failClassOf가 v5와 같은 갈래로 판정하는지. 호출 0.
import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const force = vi.hoisted(() => ({ input: null as null | unknown[] }));
vi.mock("@/lib/paid/textChecks", async orig => {
  const m = await orig<typeof import("@/lib/paid/textChecks")>();
  return { ...m, inputChecks: (...a: Parameters<typeof m.inputChecks>) => (force.input as ReturnType<typeof m.inputChecks> | null) ?? m.inputChecks(...a) };
});
import type { StreamCompletionInput, StreamCompletionResult } from "@/lib/llm";
import { failClassOf, judgeBuild, nextAfterFailure } from "@/lib/ops/generation/policy";
import { checkBook, parseManuscript, type Flag } from "@/lib/paid/check";
import { normalizePaidV1Input, paidPeopleOf, type PaidV1Input } from "@/lib/paid/order/input";
import { findPerson } from "@/lib/paid/people";
import { buildProductBook } from "@/lib/paid/products/books";
import { buildContinuationInput, PAID_WRITER_SYSTEM_V15 } from "@/lib/paid/prompt";
import { buildPaidV1Snapshot, clipMaxTokens, joinRawChapters, PAID_STORE_FORMAT, removeBlocking, removeSentence, splitRawChapters, type PaidBuildArgs } from "@/lib/paid/publish";
import { validatePaidV1Publication } from "@/lib/paid/snapshot";
import { isProductPreviewSnapshot } from "@/lib/report-generation/productPreviewSnapshot";
import type { ReportInputPayload } from "@/lib/report-generation/reportInputTypes";
import { writerKnowledge } from "@/lib/writer/publish";
import type { RawEntry, SavedChapter, WriterCache } from "@/lib/writer/runner";
import { mockManuscript } from "../../../tools/paid/run";

const POLICY = "2026-12-04T03:00:00.000Z", AT = new Date(POLICY);
const P1 = findPerson("P1")!;
const yuna = { name: "유나", birthDate: "1999-03-14", birthTime: "08:20", birthTimeUnknown: false, approximateBirthTimeSlot: "", gender: "FEMALE", mbtiType: "ENFP" };
const payload = { productKey: "saju_mbti_full", productSlug: "saju-mbti-full", person: yuna, userContext: { relationshipStatus: "single", jobStatus: "employee", detailJob: "기획자", focusAreas: [] }, productOptions: {} } as unknown as ReportInputPayload;
const { k, version: kv } = writerKnowledge(), dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
const norm = await normalizePaidV1Input({ claim: { places: { A: { kind: "kr", code: "11" } }, calendars: { A: { calendar: "solar" } }, adult19: true }, payload, buyerId: "u1", measure: { snapshotId: "0f6d3c1e-4b6a-4c8e-9a51-1b2c3d4e5f60", schema: 1 }, at: AT });
if (!norm.ok) throw new Error(norm.code);
const input: PaidV1Input = norm.value;
const people = paidPeopleOf(payload, input, { self: P1.snapshot! });
const book = buildProductBook(people.spec, "2026-12-04", kv, dims, people.find);
const plan = book.plan, N = plan.length, MS = mockManuscript(plan);
const ready = Promise.resolve();

type Fake = ((i: StreamCompletionInput) => Promise<StreamCompletionResult>) & { calls: StreamCompletionInput[]; sinkAtEnd: number[] };
/** 가짜 스트림: text를 200자씩 흘린다(조각마다 한 틱 쉬어 장 저장이 돈다). cutAt이면 거기서 끊고 stream_interrupted. */
function fake(text: string | ((i: StreamCompletionInput) => string), o: { cutAt?: (t: string) => number; sink?: { rows: Map<number, SavedChapter> } } = {}): Fake {
  const calls: StreamCompletionInput[] = [], sinkAtEnd: number[] = [];
  const fn = (async (i: StreamCompletionInput): Promise<StreamCompletionResult> => {
    calls.push(i);
    const t = typeof text === "function" ? text(i) : text, end = o.cutAt ? o.cutAt(t) : t.length;
    let sent = "";
    for (let p = 0; p < end; p += 200) {
      if (i.signal?.aborted) return { text: sent, finishReason: "error", error: { code: "aborted", message: "x" }, usage: { inputTokens: 1000, cachedInputTokens: 0, outputTokens: sent.length }, costUsd: 0.01, requestId: "req-a" };
      const d = t.slice(p, Math.min(end, p + 200)); sent += d; i.onText?.(d); await new Promise(r => setTimeout(r, 0));
    }
    if (o.sink) sinkAtEnd.push(o.sink.rows.size);
    const cut = end < t.length;
    return { text: sent, finishReason: cut ? "error" : "complete", ...(cut ? { error: { code: "stream_interrupted", message: "끊김" } } : {}), usage: { inputTokens: 1000, cachedInputTokens: 0, outputTokens: sent.length }, costUsd: 0.01, requestId: "req-fake",
      observed: { stop: cut ? null : "end_turn", sent: { maxTokens: i.maxOutputTokens, thinking: "adaptive", effort: "high" }, blocks: { text: { n: 1, chars: sent.length } }, firstTextMs: 1 } };
  }) as Fake;
  return Object.assign(fn, { calls, sinkAtEnd });
}
function sink(o: { failAt?: number } = {}) {
  const rows = new Map<number, SavedChapter>(), log: number[] = [];
  return { rows, log, async save(c: SavedChapter) { log.push(c.n); if (o.failAt === c.n) return false; rows.set(c.n, c); return true; }, async load() { return [...rows.values()]; } };
}
function cache() { const m = new Map<string, RawEntry>(); const c: WriterCache & { m: Map<string, RawEntry> } = { m, get: key => m.get(key) ?? null, put: e => { m.set(e.key, e); } }; return c; }
const args = (s: ReturnType<typeof sink>, deps: PaidBuildArgs["deps"], order: Partial<PaidBuildArgs["order"]> = {}): PaidBuildArgs =>
  ({ payload, reportId: "r-test", policyAt: POLICY, sink: s, deps: { provider: "anthropic", model: "claude-sonnet-5-5", budgetMs: 600_000, ...deps }, order: { input, self: P1.snapshot!, ...order } });
const verdictOf = (b: Awaited<ReturnType<typeof buildPaidV1Snapshot>>) => judgeBuild(b);
/** n장 첫 문단에 문장을 넣는다(가짜 원고 문단 = 「가짜 문단 1이에요. n장 근거예요. [c:…]」). */
const inject = (text: string, n: number, s: string) => text.replace(new RegExp(`(## ${n}\\. [^\\n]+\\n\\n(?:### [^\\n]+\\n)?가짜 문단 1이에요\\.)`), `$1 ${s}`);
const multi = plan.filter(p => p.id !== "summary" && !p.id.startsWith("consult-") && p.parts.length + p.judgements.length >= 3).map(p => p.n);

describe("P3-3 buildPaidV1Snapshot — 끝까지 받음", () => {
  it("장 경계마다 저장 · 마지막 장은 끝난 뒤 · 원문 저장 · 발행 꼴 · judgeBuild complete", async () => {
    await ready;
    const s = sink(), c = cache(), st = fake(MS, { sink: s });
    const b = await buildPaidV1Snapshot(args(s, { stream: st, cache: c }));
    expect(verdictOf(b)).toEqual({ kind: "complete", keysFilled: [] });
    expect(st.sinkAtEnd).toEqual([N - 1]); // 스트림이 끝나기 전에 N-1장이 저장됐다(마지막 장은 끝난 뒤)
    expect(s.log).toEqual(plan.map(p => p.n));
    expect([...s.rows.values()].every(r => r.source === "writer" && (r.chapter as unknown as { format: string }).format === PAID_STORE_FORMAT && r.total === N)).toBe(true);
    expect([...c.m.values()].map(e => [e.kind, e.finish, e.text.length])).toEqual([["first", "complete", MS.length]]);
    expect(isProductPreviewSnapshot(b.snapshot)).toBe(true);
    expect(b.snapshot).toMatchObject({ id: "paid-v1-r-test", productVersion: "paid-v1", productType: "saju_mbti_full", access: { mode: "paid" } });
    expect(validatePaidV1Publication("saju_mbti_full", b.snapshot.draft, b.snapshot.evidencePacket)).toEqual({ ok: true, errors: [] });
    const d = b.snapshot.draft as unknown as { chapters: { n: number; title: string; text: string }[]; title: string; sheet: string[] };
    expect(d.chapters.map(x => x.title)).toEqual(plan.map(p => p.title));
    expect(d.chapters.some(x => /\[[cj]:|\[결론\]/.test(x.text))).toBe(false);
    expect(d.title).toBe("종합 리포트 · 유나님");
    expect(d.sheet.length).toBeGreaterThan(5);
    const e = b.snapshot.evidencePacket as Record<string, unknown>;
    expect(e).toMatchObject({ format: "paid-book-v1", productType: "saju_mbti_full", reportId: "r-test", raw: MS, removed: [], continuation: null, paidV1: input });
    expect((e.snapshot as { id: string }).id).toBe(P1.snapshot!.id);
    expect(b.meta.calls).toHaveLength(1);
    expect(b.meta.calls[0]).toMatchObject({ kind: "first", finish: "complete", maxTokens: 80_000, chars: MS.length });
    expect(st.calls[0]).toMatchObject({ provider: "anthropic", model: "claude-sonnet-5-5", thinking: { type: "adaptive", effort: "high" }, cacheSystem: false, system: PAID_WRITER_SYSTEM_V15, user: book.input.user }); // P3-8: 운영 기본 지침 v15
    expect(b.meta.chapters.every(x => x.source === "writer")).toBe(true);
  }, 120_000);
});

describe("P3-3 중간 끊김 → 이어 쓰기 1회(답 4)", () => {
  it("7장 쓰는 중 끊김 → 1~6장만 남고 7장(쓰다 만 장)은 버림 → 연결 실패 → 2차는 7장부터 이어 써서 완성", async () => {
    await ready;
    const s = sink(), c = cache();
    const cut = fake(MS, { cutAt: t => t.indexOf("## 8.") - 5 });
    const b1 = await buildPaidV1Snapshot(args(s, { stream: cut, cache: c }));
    const v1 = verdictOf(b1);
    expect(v1).toMatchObject({ kind: "incomplete", missing: plan.filter(p => p.n >= 7).map(p => p.n), preOutput: false, cls: "connection" });
    if (v1.kind !== "incomplete") throw new Error("x");
    expect(failClassOf(v1)).toBe("connection");
    expect(nextAfterFailure({ cls: "connection", attemptIndex: 0, originAt: 0, now: 60_000 })).toEqual({ kind: "defer", until: 180_000 });
    expect([...s.rows.keys()].sort((x, y) => x - y)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(c.m.size).toBe(0); // 끊긴 원문은 저장소에 넣지 않는다
    const rest = splitRawChapters(MS).filter(x => x.n >= 7);
    const cont = fake(i => { const u = JSON.parse(i.user) as { continuation: { from: number; written: string } }; expect(u.continuation.from).toBe(7); return joinRawChapters(rest); });
    const b2 = await buildPaidV1Snapshot(args(s, { stream: cont, cache: c }));
    expect(verdictOf(b2)).toEqual({ kind: "complete", keysFilled: [] });
    const sent = cont.calls[0], u = JSON.parse(sent.user) as { continuation: { written: string }; chapters: unknown[] };
    expect(sent.system.startsWith(PAID_WRITER_SYSTEM_V15)).toBe(true);
    expect(sent.system).toContain("\"## 7. …\"부터");
    expect(u.chapters).toHaveLength(N);
    expect(u.continuation.written).toBe(joinRawChapters(splitRawChapters(MS).filter(x => x.n <= 6)));
    expect(u.continuation.written).not.toContain("## 7.");
    expect(b2.meta.chapters.map(x => x.source)).toEqual(plan.map(p => (p.n <= 6 ? "writer" : "continuation")));
    expect(b2.meta.calls).toMatchObject([{ kind: "continuation", finish: "complete" }]);
    expect((b2.snapshot.evidencePacket as { continuation: unknown }).continuation).toMatchObject({ from: 7, written: [1, 2, 3, 4, 5, 6], cached: false });
    expect((b2.snapshot.evidencePacket as { raw: string }).raw).toBe(joinRawChapters(splitRawChapters(MS)));
    expect([...c.m.values()].map(e => e.kind)).toEqual(["continuation"]);
  }, 120_000);
  it("이어 쓰기가 앞 장을 다시 써도 저장된 장을 쓰고 k+1장부터 받는다", async () => {
    await ready;
    const s = sink();
    await buildPaidV1Snapshot(args(s, { stream: fake(MS, { cutAt: t => t.indexOf("## 4.") + 10 }) }));
    expect([...s.rows.keys()].length).toBe(3);
    const b = await buildPaidV1Snapshot(args(s, { stream: fake(MS.replace("가짜 문단 1이에요.", "다시 쓴 1장 문단이에요.")) }));
    expect(verdictOf(b).kind).toBe("complete");
    expect((b.snapshot.draft as unknown as { chapters: { text: string }[] }).chapters[0].text).not.toContain("다시 쓴");
  }, 120_000);
});

describe("P3-3 원문 저장소 · 저장된 장(호출 0)", () => {
  it("같은 입력의 끝난 원문이 있으면 부르지 않는다 · 장이 다 저장돼 있으면 부르지 않는다", async () => {
    await ready;
    const c = cache();
    await buildPaidV1Snapshot(args(sink(), { stream: fake(MS), cache: c }));
    const never = fake(() => { throw new Error("부르면 안 됨"); });
    const hit = await buildPaidV1Snapshot(args(sink(), { stream: never, cache: c }));
    expect(verdictOf(hit).kind).toBe("complete");
    expect(hit.meta.calls).toMatchObject([{ kind: "first", cached: true, costUsd: 0 }]);
    expect(never.calls).toHaveLength(0);
    const s = sink(); await buildPaidV1Snapshot(args(s, { stream: fake(MS) }));
    const again = await buildPaidV1Snapshot(args(s, { stream: never }));
    expect([verdictOf(again).kind, again.meta.calls.length, never.calls.length]).toEqual(["complete", 0, 0]);
  }, 120_000);
});

describe("P3-3 부르기 전 실패(호출 0)", () => {
  it("작가 입력 검사(답 5): 걸리면 부르지 않는다 → 기타 실패(사유 input_check)", async () => {
    await ready;
    force.input = [{ id: "C24", path: "chapters[2].cards[0].meaning", detail: "간지 조사" }];
    try {
      const never = fake(() => { throw new Error("부르면 안 됨"); });
      const b = await buildPaidV1Snapshot(args(sink(), { stream: never }));
      const v = verdictOf(b);
      expect(v).toMatchObject({ kind: "incomplete", reason: "pre_output:input_check:C24", preOutput: true, cls: "other" });
      if (v.kind === "incomplete") expect(failClassOf(v)).toBe("other");
      expect(never.calls).toHaveLength(0);
      expect((b.snapshot.evidencePacket as { inputFlags: unknown }).inputFlags).toEqual(force.input);
    } finally { force.input = null; }
  });
  it("측정 없음 · 주인 다름 → 부르지 않음(기타), 읽기 실패 → 연결(2분 뒤 2차)", async () => {
    await ready;
    const never = fake(() => { throw new Error("부르면 안 됨"); });
    const own = verdictOf(await buildPaidV1Snapshot(args(sink(), { stream: never }, { self: null, loadError: "MEASURE_OWNER" })));
    expect(own).toMatchObject({ kind: "incomplete", reason: "pre_output:measure:MEASURE_OWNER", cls: "other" });
    const down = verdictOf(await buildPaidV1Snapshot(args(sink(), { stream: never }, { self: null, loadError: "MEASURE_UNAVAILABLE" })));
    expect(down).toMatchObject({ kind: "incomplete", cls: "connection" });
    expect(never.calls).toHaveLength(0);
  });
  it("비용 상한: 최악 비용이 상한 안에 들게 출력 한도를 깎고, 본문을 못 쓸 만큼이면 부르지 않는다(capped → 결론)", async () => {
    await ready;
    const st = fake(MS);
    const b = await buildPaidV1Snapshot(args(sink(), { stream: st, costCapUsd: 0.5 }));
    expect(st.calls[0].maxOutputTokens).toBe(clipMaxTokens("claude-sonnet-5-5", book.input, 80_000, 0.5));
    expect(st.calls[0].maxOutputTokens).toBeLessThan(80_000);
    expect(Math.ceil((book.input.system.length + book.input.user.length) * 1.1) * 2 + st.calls[0].maxOutputTokens * 10).toBeLessThanOrEqual(0.5e6);
    expect(verdictOf(b).kind).toBe("complete");
    const none = fake(MS), c = verdictOf(await buildPaidV1Snapshot(args(sink(), { stream: none, costCapUsd: 0.1 })));
    expect(c).toMatchObject({ kind: "incomplete", capped: true, reason: "pre_output:cost_cap" });
    expect(none.calls).toHaveLength(0);
    if (c.kind === "incomplete") expect(nextAfterFailure({ cls: failClassOf(c), attemptIndex: 0, originAt: 0, now: 1, capped: c.capped })).toEqual({ kind: "give_up", why: "cost_cap" });
  }, 120_000);
});

describe("P3-3 lease 잃음", () => {
  it("장 저장이 false면 스트림을 끊고 stale(감독은 발행 · 환불하지 않음)", async () => {
    await ready;
    const st = fake(MS);
    const b = await buildPaidV1Snapshot(args(sink({ failAt: 3 }), { stream: st }));
    expect(verdictOf(b)).toEqual({ kind: "stale" });
    expect(st.calls[0].signal?.aborted).toBe(true);
  }, 120_000);
});

describe("P3-3 차단 갈래 기계로 빼기(답 3)", () => {
  const S = ["당신은 ISTJ처럼 보일 때도 있어요.", "가끔은 ESTJ 같은 면도 나와요.", "어떤 날은 INTP처럼 굴어요.", "때로는 ISFJ처럼 보여요."];
  it("한도 안(1문장): 빼고 발행 · 원문과 이유를 근거에 남김", async () => {
    await ready;
    const n = multi[1], text = inject(MS, n, S[0]);
    expect(text).not.toBe(MS);
    expect(checkBook(text, book.m, plan).hard).toBe(1);
    const b = await buildPaidV1Snapshot(args(sink(), { stream: fake(text) }));
    expect(verdictOf(b).kind).toBe("complete");
    const e = b.snapshot.evidencePacket as { removed: { chapter: number; sentence: string; ids: string[]; reasons: string[] }[]; check: { hard: number }; checkBeforeRemoval: { hard: number }; raw: string };
    expect(e.removed).toEqual([{ chapter: n, paragraph: 1, sentence: S[0], ids: ["C8"], reasons: ["다른 MBTI ISTJ"] }]);
    expect([e.checkBeforeRemoval.hard, e.check.hard]).toEqual([1, 0]);
    expect(e.raw).toContain(S[0]);
    const ch = (b.snapshot.draft as unknown as { chapters: { n: number; text: string }[] }).chapters.find(x => x.n === n)!;
    expect(ch.text).not.toContain("ISTJ");
    expect(b.meta.safety.deletions).toBe(1);
  }, 120_000);
  it("한도 넘음(책 4문장): 검사 실패(four_block) → 저장 장 버림 표시 → 2차는 이어 쓰지 않고 새 원문 키로 전체 다시", async () => {
    await ready;
    const text = multi.slice(0, 4).reduce((t, n, i) => inject(t, n, S[i]), MS), s = sink(), c = cache();
    const b = await buildPaidV1Snapshot(args(s, { stream: fake(text), cache: c }));
    const v = verdictOf(b);
    expect(v).toMatchObject({ kind: "incomplete", missing: multi.slice(0, 4) });
    if (v.kind !== "incomplete") throw new Error("x");
    expect(v.reason).toMatch(/^partial:four_block:/);
    expect(failClassOf(v)).toBe("check");
    expect(nextAfterFailure({ cls: "check", attemptIndex: 0, originAt: 0, now: 1 })).toEqual({ kind: "defer", until: 1 });
    expect([...s.rows.values()].every(r => (r.chapter as unknown as { void?: boolean }).void === true)).toBe(true);
    expect((b.snapshot.evidencePacket as { removal: { problems: string[] } }).removal.problems).toEqual(["책 4문장 > 3"]);
    const redo = fake(MS);
    const b2 = await buildPaidV1Snapshot(args(s, { stream: redo, cache: c }));
    expect(verdictOf(b2).kind).toBe("complete");
    expect(redo.calls[0].user).toBe(book.input.user); // 이어 쓰기가 아니라 처음부터
    expect(b2.meta.calls[0].key).not.toBe(b.meta.calls[0].key);
    expect([b2.meta.calls[0].kind, b2.meta.calls[0].cached]).toEqual(["first", undefined]);
  }, 120_000);
});

describe("P3-3 removeBlocking · removeSentence(순수 함수)", () => {
  const chs = [{ n: 1, title: "한 줄", text: "[결론] 첫 문장이에요. 둘째 문장이에요. [j:j1]" }, { n: 2, title: "둘", text: "### 소제목\n가. 나예요. 다예요. [c:a]\n\n라예요. 마예요.\n바예요. [c:b]" }];
  const flag = (chapter: number, paragraph: number, s: string): Flag => ({ id: "C8", chapter, paragraph, text: "", detail: `다른 MBTI X: ${s}` });
  it("근거 표시 · [결론] 표지는 남기고 그 문장만 뺀다 · 줄을 넘는 문장은 문단을 한 줄로", () => {
    expect(removeSentence(chs[0].text, 1, "둘째 문장이에요.")).toBe("[결론] 첫 문장이에요. [j:j1]");
    expect(removeSentence(chs[1].text, 1, "나예요.")).toBe("### 소제목\n가. 다예요. [c:a]\n\n라예요. 마예요.\n바예요. [c:b]");
    expect(removeSentence("한 줄 문장이에요. [c:a]\n다음 줄이에요.", 1, "한 줄 문장이에요.")).toBe("다음 줄이에요. [c:a]");
    expect(removeSentence(chs[1].text, 3, "x")).toBeNull();
    const parsed = parseManuscript(joinRawChapters([{ ...chs[1], text: removeSentence(chs[1].text, 2, "마예요.")! }]));
    expect(parsed[0].paragraphs.map(p => p.text)).toEqual(["가. 나예요. 다예요.", "라예요. 바예요."]);
  });
  it("한도: 책 3문장 · 장 1/3 — 넘으면 ok=false이고 원고는 그대로", () => {
    const big = { n: 3, title: "셋", text: Array.from({ length: 4 }, (_, i) => `문장 ${i + 1}이에요. 다른 ${i + 1}이에요. 또 ${i + 1}이에요.`).join("\n\n") };
    const ok = removeBlocking([big], [flag(3, 1, "다른 1이에요."), flag(3, 2, "다른 2이에요."), flag(3, 2, "다른 2이에요.")]);
    expect([ok.ok, ok.removed.length, ok.removed[1].ids]).toEqual([true, 2, ["C8"]]);
    expect(ok.chapters[0].text).not.toContain("다른 1");
    const four = removeBlocking([big], [1, 2, 3, 4].map(i => flag(3, i, `다른 ${i}이에요.`)));
    expect([four.ok, four.problems]).toEqual([false, ["책 4문장 > 3", "3장 4/12문장(3분의 1 이상)"]]);
    expect(four.chapters[0].text).toBe(big.text);
    const third = removeBlocking([{ n: 1, title: "하나", text: "가예요. 나예요. 다예요." }], [flag(1, 1, "나예요.")]);
    expect([third.ok, third.problems]).toEqual([false, ["1장 1/3문장(3분의 1 이상)"]]);
    expect(removeBlocking([big], [flag(3, 1, "없는 문장이에요.")]).problems).toEqual(["C8 3장 1문단: 문장을 찾지 못함"]);
  });
});

describe("P3-3 buildContinuationInput", () => {
  it("원래 지침 + 이어 쓰기 덧붙임 · 입력 JSON에 continuation · 1장부터 빠짐없이만", () => {
    const done = splitRawChapters(MS).filter(x => x.n <= 3);
    const c = buildContinuationInput(book.input, plan, done);
    expect(c.system.startsWith(book.input.system)).toBe(true);
    expect(c.system).toContain(`"## 4. …"부터 "## ${N}. …"까지`);
    expect(JSON.parse(c.user)).toEqual({ ...JSON.parse(book.input.user), continuation: { from: 4, written: joinRawChapters(done) } });
    expect(c.hash).not.toBe(book.input.hash);
    expect(() => buildContinuationInput(book.input, plan, done.slice(1))).toThrow();
    expect(() => buildContinuationInput(book.input, plan, [])).toThrow();
  });
});
