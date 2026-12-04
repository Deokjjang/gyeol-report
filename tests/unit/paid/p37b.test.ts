// P3-7b(P3-7a 답 2 · 3, 2026-12-03): notes (다) — v14 판에서만 장 notes의 장 넘나드는 금지를 뺀다 · 생각 표시 summarized(시험 도구 칸) · v13 고정. 호출 0.
import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { streamCompletion, type StreamCompletionInput } from "@/lib/llm";
import { anthropicDriver } from "@/lib/llm/providers";
import { buildBook, SETTINGS } from "@/lib/paid/book";
import { checkBook } from "@/lib/paid/check";
import { SCENE_NO_REPEAT } from "@/lib/paid/edit";
import { buildProductBook, parseProductSpec } from "@/lib/paid/products/books";
import { buildWriterInput, guideNote, PAID_DEFAULT_GUIDE, PAID_WRITER_SYSTEM } from "@/lib/paid/prompt";
import { FP_KEEP, hasFirstPerson } from "@/lib/paid/textChecks";
import { writerKnowledge } from "@/lib/writer/publish";
import { rawKey, thinkingKey } from "@/lib/writer/runner";
import { writerRequest } from "../../../tools/paid/run";

const { k, version: kv } = writerKnowledge(), dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
const AS_OF = "2026-12-03";
const CLAUSE = "다른 장의 장면 · 대사 · 비유 명사를 다시 쓰지 않는다";
const HIGH = { type: "adaptive", effort: "high" } as const;
const strings = (v: unknown, acc: string[] = []): string[] => { if (typeof v === "string") acc.push(v); else if (Array.isArray(v)) v.forEach(x => strings(x, acc)); else if (v && typeof v === "object") Object.values(v).forEach(x => strings(x, acc)); return acc; };
type Payload = { chapters: { title: string; notes?: string[] }[] };

describe("v13 고정 — 기록용 지침 · 입력 · 원문 키(P-4a부터 운영 기본은 v16)", () => {
  it("종합 P1(2026-12-03) v13 원문 키 = P3-6 1차 키, notes 금지 10번", () => {
    const a = buildProductBook(parseProductSpec("comprehensive:P1"), AS_OF, kv, dims, undefined, "v13");
    expect(a.input.system).toBe(PAID_WRITER_SYSTEM);
    expect(rawKey(SETTINGS.C4.model, a.input.system, a.input.user, thinkingKey(HIGH))).toBe("ad71eea985a2bc5b06abbd16bc225aa1");
    expect(a.input.user.split(CLAUSE).length - 1).toBe(10);
  });
  it("guide를 주지 않으면 운영 기본 지침(P-4a부터 v16) — 「v16」을 준 것과 같다 · 낮은 층 buildWriterInput의 판 없는 기본은 v13 그대로", () => {
    const a = buildProductBook(parseProductSpec("comprehensive:P1"), AS_OF, kv, dims), b = buildProductBook(parseProductSpec("comprehensive:P1"), AS_OF, kv, dims, undefined, PAID_DEFAULT_GUIDE);
    expect(PAID_DEFAULT_GUIDE).toBe("v16");
    expect(b.input).toEqual(a.input);
    expect(a.input.version).toBe("paid-writer-v16");
    const v13 = buildProductBook(parseProductSpec("comprehensive:P1"), AS_OF, kv, dims, undefined, "v13");
    expect(buildWriterInput(v13.m, v13.plan, { useDraft: false }).hash).toBe(v13.input.hash);
  });
});

describe("notes (다) — v14만", () => {
  it("guideNote: v14에서 첫 장면 장소 줄 끝 금지만 뺀다(장소는 남김) · v13 · 다른 줄은 그대로", () => {
    const line = `첫 장면 장소: 카페${SCENE_NO_REPEAT}`;
    expect(guideNote(line, "v14")).toBe("첫 장면 장소: 카페.");
    expect(guideNote(line, "v13")).toBe(line);
    for (const x of ["여는 꼴: 장면부터 — 첫 문장이 바로 장면.", "첫 장면 없이 시작한다(장소가 다 찼다).", `${CLAUSE}.`]) expect(guideNote(x, "v14")).toBe(x);
  });
  it("종합 P1 v14 작가 입력: 금지 0번 · 여는 꼴 · 첫 장면 장소 배정 10 · 10 그대로 · 1인칭 0(이름표 빼고)", () => {
    const a = buildProductBook(parseProductSpec("comprehensive:P1"), AS_OF, kv, dims, undefined, "v13"), b = buildProductBook(parseProductSpec("comprehensive:P1"), AS_OF, kv, dims, undefined, "v14");
    expect(b.input.user).not.toContain(CLAUSE);
    const notes = (x: typeof a) => (x.input.payload as Payload).chapters.flatMap(c => c.notes ?? []);
    for (const head of ["여는 꼴:", "첫 장면 장소:"]) expect(notes(b).filter(n => n.startsWith(head)).length).toBe(10);
    expect(notes(b).filter(n => n.startsWith("첫 장면 장소:"))).toEqual(notes(a).filter(n => n.startsWith("첫 장면 장소:")).map(n => n.replace(SCENE_NO_REPEAT, ".")));
    expect(notes(b).filter(n => n.startsWith("여는 꼴:"))).toEqual(notes(a).filter(n => n.startsWith("여는 꼴:")));
    // P2-D 도구(p2e-first-person.ts)와 같은 기준: 장 제목 · 이름표(시선 이름 · 「나만 아는 나」 · 판정 종류)를 뺀 뒤 따옴표 밖 1인칭.
    const titles = (b.input.payload as Payload).chapters.map(c => c.title), labels = [...titles, ...FP_KEEP].sort((x, y) => y.length - x.length);
    const strip = (t: string) => labels.reduce((acc, l) => acc.split(l).join(" "), t);
    expect(strings(b.input.payload).filter(t => hasFirstPerson(t) && hasFirstPerson(strip(t)))).toEqual([]);
  });
  it("세운 달 장 · 대운 해 장 notes도 v14에서만 빠진다", () => {
    for (const spec of ["annual:P2:2027", "major:P4"]) {
      const a = buildProductBook(parseProductSpec(spec), "2026-12-02", kv, dims, undefined, "v13"), b = buildProductBook(parseProductSpec(spec), "2026-12-02", kv, dims, undefined, "v14");
      expect(b.input.user).not.toContain(CLAUSE);
      expect(b.input.user).toBe(a.input.user.replaceAll(SCENE_NO_REPEAT, "."));
    }
  });
  it("검사는 계획으로 본다 — v13 · v14 계획이 같아 같은 원고면 같은 결과", () => {
    const a = buildProductBook(parseProductSpec("comprehensive:P1"), AS_OF, kv, dims, undefined, "v13"), b = buildProductBook(parseProductSpec("comprehensive:P1"), AS_OF, kv, dims, undefined, "v14");
    const text = a.plan.map(ch => `## ${ch.n}. ${ch.title}\n\n### 소제목\n문단이에요. [c:${ch.parts[0]?.ref ?? "x"}]`).join("\n\n");
    expect(checkBook(text, b.m, b.plan).byId).toEqual(checkBook(text, a.m, a.plan).byId);
  });
});

describe("생각 표시 summarized — 시험 도구 칸만", () => {
  const input = buildProductBook(parseProductSpec("comprehensive:P1"), AS_OF, kv, dims, undefined, "v14").input;
  it("요청: --thinking-display summarized면 thinking.display만 더한다 · 없으면 요청이 전과 같다", () => {
    const off = writerRequest(SETTINGS.C4, input), on = writerRequest(SETTINGS.C4, input, "summarized");
    expect(off.thinking).toEqual(HIGH);
    expect(on.thinking).toEqual({ ...HIGH, display: "summarized" });
    expect(on.maxOutputTokens).toBe(80_000);
    expect(writerRequest(SETTINGS.A, input, "summarized").thinking).toBeUndefined();
    const body = (x: StreamCompletionInput) => anthropicDriver.body(x) as { thinking?: unknown; output_config?: unknown };
    expect(body(on).thinking).toEqual({ type: "adaptive", display: "summarized" });
    expect(body(on).output_config).toEqual({ effort: "high" });
    expect(body(off).thinking).toEqual({ type: "adaptive" });
    expect(body(off)).toEqual({ ...body(on), thinking: { type: "adaptive" } });
  });
  it("원문 키: 표시를 준 호출만 새 키 · 표시 없는 키는 그대로", () => {
    expect(thinkingKey(HIGH)).toBe("thinking:adaptive:high");
    expect(thinkingKey({ ...HIGH, display: "summarized" })).toBe("thinking:adaptive:high:summarized");
    expect(thinkingKey(undefined)).toBe("");
    expect(rawKey(SETTINGS.C4.model, input.system, input.user, thinkingKey({ ...HIGH, display: "summarized" }))).not.toBe(rawKey(SETTINGS.C4.model, input.system, input.user, thinkingKey(HIGH)));
  });
  const sse = (event: string, data: unknown) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  const stream = (thinking: string[]) => [
    sse("message_start", { type: "message_start", message: { usage: { input_tokens: 10, output_tokens: 1 } } }),
    sse("content_block_start", { type: "content_block_start", index: 0, content_block: { type: "thinking", thinking: "" } }),
    ...thinking.map(t => sse("content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "thinking_delta", thinking: t } })),
    sse("content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "signature_delta", signature: "sig" } }),
    sse("content_block_start", { type: "content_block_start", index: 1, content_block: { type: "text", text: "" } }),
    sse("content_block_delta", { type: "content_block_delta", index: 1, delta: { type: "text_delta", text: "## 1. 본문" } }),
    sse("message_delta", { type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 50, output_tokens_details: { thinking_tokens: 40 } } }),
    sse("message_stop", { type: "message_stop" }),
  ];
  const fetchOf = (chunks: string[]) => (async () => new Response(new ReadableStream({ start(c) { for (const x of chunks) c.enqueue(new TextEncoder().encode(x)); c.close(); } }), { status: 200 })) as unknown as typeof fetch;
  const call = (chunks: string[], display?: "summarized") => streamCompletion({ provider: "anthropic", model: SETTINGS.C4.model, system: "s", user: "u", maxOutputTokens: 100, timeoutMs: 2000, apiKey: ["k", "test"].join("-"), fetchImpl: fetchOf(chunks), thinking: { ...HIGH, ...(display ? { display } : {}) } });
  it("스트림: 생각 요약 글은 thinkingText로만 온다(본문 · 서명과 섞이지 않음) · omitted(빈 글자)면 칸이 없다", async () => {
    const on = await call(stream(["장 계획을 ", "세운다."]), "summarized");
    expect(on.text).toBe("## 1. 본문");
    expect(on.thinkingText).toBe("장 계획을 세운다.");
    expect(on.observed?.thinkingTokens).toBe(40);
    expect(on.observed?.sent).toMatchObject({ thinking: "adaptive", effort: "high", display: "summarized" });
    const off = await call(stream([""]));
    expect(off.thinkingText).toBeUndefined();
    expect(off.observed?.sent).not.toHaveProperty("display");
    expect(off.observed?.blocks.thinking).toEqual({ n: 1, chars: 0 });
  });
  it("책 json: 생각 요약은 thinkingSummary(받았을 때만) · 지침 판 · md 머리에 v14", () => {
    const b = buildProductBook(parseProductSpec("comprehensive:P1"), AS_OF, kv, dims, undefined, "v14");
    const run = { text: "## 1. 본문", finish: "complete", usage: { inputTokens: 1, cachedInputTokens: 0, outputTokens: 2 }, costUsd: 0, ms: 1, firstTextMs: 1, requestId: null };
    const check = checkBook(run.text, b.m, b.plan);
    const on = buildBook({ bookId: "t", round: "r6", m: b.m, plan: b.plan, input: b.input, setting: SETTINGS.C4, run: { ...run, thinkingSummary: "요약" }, check, codeSha: "x", useDraft: false });
    const off = buildBook({ bookId: "t", round: "r6", m: b.m, plan: b.plan, input: b.input, setting: SETTINGS.C4, run, check, codeSha: "x", useDraft: false });
    expect(on.json).toMatchObject({ thinkingSummary: "요약", prompt: { version: "paid-writer-v14" } });
    expect(off.json).not.toHaveProperty("thinkingSummary");
    expect(on.md.split("\n")[0]).toContain("지침 paid-writer-v14");
    const v13 = buildProductBook(parseProductSpec("comprehensive:P1"), AS_OF, kv, dims, undefined, "v13");
    expect(buildBook({ bookId: "t", round: "r6", m: v13.m, plan: v13.plan, input: v13.input, setting: SETTINGS.C4, run, check, codeSha: "x", useDraft: false }).md.split("\n")[0]).not.toContain("지침");
  });
});
