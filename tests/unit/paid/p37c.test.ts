// P3-7c(P3-7b 답 1 · 2장, 2026-12-04): v15 지침(v14 + v13 두 줄) · 교차 장 단독 판정 중복 빼기(v15 계획만) · 배관 빌더 지침 · 생각 표시 주입(개발 도구만). 호출 0.
// P-4a(P3-8 답 2장, 덕짱 12-04 「7c 그대로로 되돌림」): v15는 7c 실제 입력 그대로 기록용(원문 키 9e661ca3 고정). P3-8 계획 규칙 · 입력 고침과 운영 기본 v16은 p38 · p4a.test.ts.
import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import type { StreamCompletionInput, StreamCompletionResult } from "@/lib/llm";
import { judgeBuild } from "@/lib/ops/generation/policy";
import { SETTINGS } from "@/lib/paid/book";
import { dedupeSolos, SCENE_NO_REPEAT } from "@/lib/paid/edit";
import type { Judgement } from "@/lib/paid/judge";
import { normalizePaidV1Input, paidPeopleOf } from "@/lib/paid/order/input";
import { findPerson } from "@/lib/paid/people";
import { buildProductBook, parseProductSpec, planOptionsOf } from "@/lib/paid/products/books";
import { buildContinuationInput, PAID_GUIDES, PAID_WRITER_PROMPT_VERSION, PAID_WRITER_PROMPT_VERSION_V15, PAID_WRITER_PROMPT_VERSION_V16, PAID_WRITER_SYSTEM, PAID_WRITER_SYSTEM_V14, PAID_WRITER_SYSTEM_V15, PAID_WRITER_SYSTEM_V16, V13_FIX_SENTENCE, V13_READER_LINE, V14_FIX_SENTENCE } from "@/lib/paid/prompt";
import { buildPaidV1Snapshot, joinRawChapters, splitRawChapters, type PaidBuildArgs } from "@/lib/paid/publish";
import type { ReportInputPayload } from "@/lib/report-generation/reportInputTypes";
import { writerKnowledge } from "@/lib/writer/publish";
import { FP_KEEP, hasFirstPerson } from "@/lib/paid/textChecks";
import { rawKey, thinkingKey, type SavedChapter } from "@/lib/writer/runner";
import { mockManuscript } from "../../../tools/paid/run";

const { k, version: kv } = writerKnowledge(), dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
const HIGH = { type: "adaptive", effort: "high" } as const, SUMMARIZED = { ...HIGH, display: "summarized" } as const;
const book = (spec: string, guide?: "v13" | "v14" | "v15" | "v16", asOf = "2026-12-04") => buildProductBook(parseProductSpec(spec), asOf, kv, dims, undefined, guide);
const crossOf = (b: ReturnType<typeof book>) => b.plan.find(c => c.id === "cross");

describe("v13 · v14 · v15 고정 — 원문 키 · 입력 해시", () => {
  it("v13 종합 P1(2026-12-03) = P3-6 1차 키", () => {
    const a = book("comprehensive:P1", "v13", "2026-12-03");
    expect(rawKey(SETTINGS.C4.model, a.input.system, a.input.user, thinkingKey(HIGH))).toBe("ad71eea985a2bc5b06abbd16bc225aa1");
  });
  it("v14 종합 P1(2026-12-03) = 7b(r6) 실제 호출 키 · 입력 해시", () => {
    const b = book("comprehensive:P1", "v14", "2026-12-03");
    expect(rawKey(SETTINGS.C4.model, b.input.system, b.input.user, thinkingKey(SUMMARIZED))).toBe("979c06fbdb8ccaa1e9dc19f905282901");
    expect(b.input.hash).toBe("67a5eb9e8e068e4b96c9d248992e44fb");
  });
  it("v15 종합 P1(2026-12-04) = 7c 실제 1차 호출 키(p37c-result.json firstKey) · 입력 해시", () => {
    const c = book("comprehensive:P1", "v15");
    expect(rawKey(SETTINGS.C4.model, c.input.system, c.input.user, thinkingKey(SUMMARIZED))).toBe("9e661ca3a55c0df9d51c1fd459472bc3");
    expect(c.input.hash).toBe("1a83163dae7d5180e39c09b4d673af41");
  });
});

describe("v15 = v14 + v13 두 줄", () => {
  const l13 = PAID_WRITER_SYSTEM.split("\n"), l14 = PAID_WRITER_SYSTEM_V14.split("\n"), l15 = PAID_WRITER_SYSTEM_V15.split("\n");
  it("되살린 두 줄은 v13 원문 그대로다", () => {
    expect(l13.some(l => l.includes(V13_FIX_SENTENCE))).toBe(true);
    expect(l13).toContain(V13_READER_LINE);
    expect(l14.filter(l => l.includes(V14_FIX_SENTENCE))).toHaveLength(1);
    expect(PAID_WRITER_SYSTEM_V14).not.toContain(V13_READER_LINE);
  });
  it("v14와 다른 줄은 정확히 둘 — 문체 줄의 보완할 점 문장 · 이름 줄 바로 뒤 독자 3인칭 · 1인칭 줄(v13과 같은 자리)", () => {
    expect(l15).toHaveLength(l14.length + 1);
    const at = l15.indexOf(V13_READER_LINE);
    expect(l15[at - 1].startsWith("- 이름은 늘 「{callName}님」으로 부른다")).toBe(true);
    expect(l13[l13.indexOf(V13_READER_LINE) - 1]).toBe(l15[at - 1]);
    const rest = l15.filter((_, i) => i !== at), changed = rest.map((l, i) => (l === l14[i] ? -1 : i)).filter(i => i >= 0);
    expect(changed).toHaveLength(1);
    expect(rest[changed[0]]).toBe(l14[changed[0]].replace(V14_FIX_SENTENCE, V13_FIX_SENTENCE));
    expect(PAID_WRITER_SYSTEM_V15.split("장마다 한 번까지").length - 1).toBe(1);
  });
  it("판 이름 · 첫 줄(원장 종류 표시) · 판 목록", () => {
    expect(PAID_WRITER_PROMPT_VERSION_V15).toBe("paid-writer-v15");
    expect(l15[0]).toBe(l13[0]);
    expect(PAID_GUIDES.v15).toEqual({ version: PAID_WRITER_PROMPT_VERSION_V15, system: PAID_WRITER_SYSTEM_V15 });
    expect(PAID_GUIDES.v13.version).toBe(PAID_WRITER_PROMPT_VERSION);
  });
  it("v15 종합 P1 입력: 따옴표 밖 1인칭 0(P2-D 도구와 같은 기준 — 장 제목 · 이름표를 뺀 뒤)", () => {
    const b = book("comprehensive:P1", "v15"), strings: string[] = [];
    const walk = (v: unknown) => { if (typeof v === "string") strings.push(v); else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === "object") Object.values(v).forEach(walk); };
    walk(b.input.payload);
    const titles = (b.input.payload as { chapters: { title: string }[] }).chapters.map(c => c.title), labels = [...titles, ...FP_KEEP].sort((x, y) => y.length - x.length);
    const strip = (t: string) => labels.reduce((acc, l) => acc.split(l).join(" "), t);
    expect(strings.filter(t => hasFirstPerson(t) && hasFirstPerson(strip(t)))).toEqual([]);
  });
  it("notes (다) · 세운 · 대운 덧붙임 · 세운 · 대운 사용자 입력은 v14와 같다", () => {
    const b14 = book("comprehensive:P1", "v14"), b15 = book("comprehensive:P1", "v15");
    expect(b15.input.user.split(SCENE_NO_REPEAT).length - 1).toBe(0);
    expect(b15.input.system).toBe(PAID_WRITER_SYSTEM_V15);
    expect(b14.input.version).toBe("paid-writer-v14");
    for (const spec of ["annual:P2:2027", "major:P4"]) {
      const a = book(spec, "v14"), b = book(spec, "v15");
      expect(b.input.system.slice(PAID_WRITER_SYSTEM_V15.length)).toBe(a.input.system.slice(PAID_WRITER_SYSTEM_V14.length));
      expect(b.input.user).toBe(a.input.user);
    }
  });
});

describe("교차 장 단독 판정 중복 빼기(v15 계획만)", () => {
  const J = (id: string, kind: Judgement["kind"], cards: string[][]): Judgement => ({ id, kind, lenses: cards.map(c => ({ lens: "myeongri", pole: "+", value: 1, cards: c })) }) as unknown as Judgement;
  it("카드가 모두 다른 판정에 있으면 뺀다 · 하나라도 새 카드면 남긴다 · 카드가 없으면 남긴다 · 앞서 남긴 단독과도 맞댄다", () => {
    const others = [J("a", "agree", [["m5"], ["z1"]]), J("b", "split", [["m2", "s1"]])];
    const r = dedupeSolos(others, [J("s1", "solo", [["m5", "m2"]]), J("s2", "solo", [["m5", "m9"]]), J("s3", "solo", [[]]), J("s4", "solo", [["m9"]])]);
    expect(r.dropped.map(j => j.id)).toEqual(["s1", "s4"]);
    expect(r.kept.map(j => j.id)).toEqual(["s2", "s3"]);
  });
  it("판마다 계획 칸 — v13 · v14는 비움, v15는 7c 규칙(v16은 p4a.test.ts)", () => {
    expect(planOptionsOf("v13")).toEqual({});
    expect(planOptionsOf("v14")).toEqual({});
    expect(planOptionsOf("v15")).toEqual({ soloDedupe: "7c" });
  });
  it("종합 P1: 교차 장에서 j13(명리 을축 · 비견 — j5 을축 · j6 비견에 이미 있음)만 빠진다(7c)", () => {
    const a = book("comprehensive:P1", "v14"), b = book("comprehensive:P1", "v15");
    expect(crossOf(a)!.judgements).toContain("j13");
    expect(crossOf(b)!.judgements).toEqual(crossOf(a)!.judgements.filter(id => id !== "j13"));
    expect(b.plan.map(c => c.id)).toEqual(a.plan.map(c => c.id));
    expect(b.input.user).not.toBe(a.input.user);
  });
  it("빠진 판정 목록(종합 P1~P4 · 커리어 · 연애, 7c 규칙) — 궁합 · 세운 · 대운은 계획이 같다", () => {
    const dropped = (spec: string) => { const a = crossOf(book(spec, "v14"))?.judgements ?? [], b = crossOf(book(spec, "v15"))?.judgements ?? []; return a.filter(id => !b.includes(id)); };
    expect(Object.fromEntries(["comprehensive:P1", "comprehensive:P2", "comprehensive:P3", "comprehensive:P4", "career:P1", "career:P2", "career:P3", "career:P4", "love:P1", "love:P2", "love:P3", "love:P4"].map(s => [s, dropped(s)]))).toEqual({
      "comprehensive:P1": ["j13"], "comprehensive:P2": [], "comprehensive:P3": ["j6"], "comprehensive:P4": ["j15"],
      "career:P1": ["j13"], "career:P2": [], "career:P3": [], "career:P4": ["j15"],
      "love:P1": [], "love:P2": [], "love:P3": ["j7"], "love:P4": ["j15"],
    });
    for (const spec of ["compat-love:P1:P2:A", "compat-parentChild:K1nm:P1:B", "annual:P2:2027", "major:P4"]) expect(book(spec, "v15").plan).toEqual(book(spec, "v14").plan);
  }, 120_000);
});

describe("배관 빌더 — 지침 · 첫 호출 생각 표시 주입(개발 도구만), 운영 기본은 v16(P-4a) · 표시 없음", () => {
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

  it("paidGuide v15 · firstThinkingDisplay → 첫 호출 v15 · high · summarized, 끊긴 뒤 이어 쓰기 v15 · medium(표시 없음) · 발행본 판 이름 v15", async () => {
    const norm = await normalizePaidV1Input({ claim: { places: { A: { kind: "kr", code: "11" } }, calendars: { A: { calendar: "solar" } }, adult19: true }, payload, buyerId: "u1", measure: { snapshotId: "0f6d3c1e-4b6a-4c8e-9a51-1b2c3d4e5f60", schema: 1 }, at: new Date(POLICY) });
    if (!norm.ok) throw new Error(norm.code);
    const people = paidPeopleOf(payload, norm.value, { self: P1.snapshot! });
    const b15 = buildProductBook(people.spec, "2026-12-04", kv, dims, people.find, "v15"), plan = b15.plan, MS = mockManuscript(plan);
    const args = (s: ReturnType<typeof sink>, deps: PaidBuildArgs["deps"]): PaidBuildArgs => ({ payload, reportId: "r-p37c", policyAt: POLICY, sink: s, deps: { provider: "anthropic", model: "claude-sonnet-5-5", budgetMs: 600_000, ...deps }, order: { input: norm.value, self: P1.snapshot! } });
    const s = sink(), first = fake(MS, MS.indexOf("## 8.") - 5);
    const b1 = await buildPaidV1Snapshot(args(s, { stream: first, paidGuide: "v15", firstThinkingDisplay: "summarized" }));
    expect(judgeBuild(b1).kind).toBe("incomplete");
    expect(first.calls[0].system).toBe(b15.input.system);
    expect(first.calls[0].user).toBe(b15.input.user);
    expect(first.calls[0].thinking).toEqual(SUMMARIZED);
    expect(b1.meta.calls[0].key).toBe(rawKey("claude-sonnet-5-5", b15.input.system, b15.input.user, thinkingKey(SUMMARIZED)));
    expect([...s.rows.keys()].sort((x, y) => x - y)).toEqual([1, 2, 3, 4, 5, 6]);
    const rest = joinRawChapters(splitRawChapters(MS).filter(x => x.n >= 7)), ok = fake(rest);
    const b2 = await buildPaidV1Snapshot(args(s, { stream: ok, paidGuide: "v15", firstThinkingDisplay: "summarized" }));
    const cont = buildContinuationInput(b15.input, plan, splitRawChapters(MS).filter(c => c.n <= 6).map(c => ({ n: c.n, title: c.title, text: c.text })));
    expect(ok.calls[0].system).toBe(cont.system);
    expect(ok.calls[0].system.startsWith(PAID_WRITER_SYSTEM_V15)).toBe(true);
    expect(ok.calls[0].thinking).toEqual({ type: "adaptive", effort: "medium" });
    expect(judgeBuild(b2)).toEqual({ kind: "complete", keysFilled: [] });
    expect(b2.meta.promptVersion).toBe("paid-writer-v15");
    expect((b2.snapshot.evidencePacket as { versions: { prompt: string } }).versions.prompt).toBe("paid-writer-v15");
    expect((b2.snapshot.evidencePacket as { plan: { id: string; judgements: string[] }[] }).plan.find(c => c.id === "cross")!.judgements).not.toContain("j13");
  }, 120_000);

  it("주입이 없으면(운영 감독 경로) 운영 기본 v16 · high · 표시 없음 — 키 · 판 이름도 v16(P-4a)", async () => {
    const norm = await normalizePaidV1Input({ claim: { places: { A: { kind: "kr", code: "11" } }, calendars: { A: { calendar: "solar" } }, adult19: true }, payload, buyerId: "u1", measure: { snapshotId: "0f6d3c1e-4b6a-4c8e-9a51-1b2c3d4e5f60", schema: 1 }, at: new Date(POLICY) });
    if (!norm.ok) throw new Error(norm.code);
    const people = paidPeopleOf(payload, norm.value, { self: P1.snapshot! });
    const b13 = buildProductBook(people.spec, "2026-12-04", kv, dims, people.find, "v16"), MS = mockManuscript(b13.plan), st = fake(MS);
    const b = await buildPaidV1Snapshot({ payload, reportId: "r-p37c-default", policyAt: POLICY, sink: sink(), deps: { provider: "anthropic", model: "claude-sonnet-5-5", budgetMs: 600_000, stream: st }, order: { input: norm.value, self: P1.snapshot! } });
    expect(st.calls[0].system).toBe(PAID_WRITER_SYSTEM_V16);
    expect(st.calls[0].user).toBe(b13.input.user);
    expect(st.calls[0].thinking).toEqual(HIGH);
    expect(b.meta.calls[0].key).toBe(rawKey("claude-sonnet-5-5", b13.input.system, b13.input.user, thinkingKey(HIGH)));
    expect(b.meta.promptVersion).toBe(PAID_WRITER_PROMPT_VERSION_V16);
    expect((b.snapshot.evidencePacket as { versions: { prompt: string } }).versions.prompt).toBe(PAID_WRITER_PROMPT_VERSION_V16);
    expect(PAID_WRITER_PROMPT_VERSION).toBe("paid-writer-v13");
  }, 120_000);
});
