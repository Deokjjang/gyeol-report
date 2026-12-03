import type { SseMessage } from "./sse";
import type { LlmError, LlmFinishReason, LlmProvider, StreamCompletionInput } from "./types";

/** 스트림을 읽는 동안 쌓이는 상태. 드라이버가 채운다. */
export type StreamState = {
  text: string;
  usage: { inputTokens: number; cachedInputTokens: number; outputTokens: number; cacheWriteTokens: number };
  /** 종료 신호를 받으면 채워진다. 채워지면 더 읽지 않는다. */
  finish: LlmFinishReason | null;
  error: LlmError | null;
  requestId: string | null;
  /** HOTFIX-W1 1부: 끝난 이유 원문·블록 종류별 수와 글자 수(내용은 버린다)·블록 번호별 종류·공급자가 센 생각 토큰. */
  stop: string | null;
  blocks: Record<string, { n: number; chars: number }>;
  blockTypes: Record<number, string>;
  thinkingTokens?: number;
  /** P3-7b: 생각 블록 글(display summarized일 때만 — omitted면 빈 글자). 메모리에만 두고 결과 thinkingText로 넘긴다(저장은 부르는 쪽). */
  thinking: string;
};
export const newStreamState = (): StreamState => ({ text: "", usage: { inputTokens: 0, cachedInputTokens: 0, outputTokens: 0, cacheWriteTokens: 0 }, finish: null, error: null, requestId: null, stop: null, blocks: {}, blockTypes: {}, thinking: "" });
const countBlock = (state: StreamState, type: string, chars = 0, opened = false) => {
  const b = (state.blocks[type] ??= { n: 0, chars: 0 });
  if (opened) b.n += 1;
  b.chars += chars;
};

export class InvalidEventError extends Error {}

export type ProviderDriver = {
  readonly endpoint: string;
  readonly apiKeyEnv: string;
  readonly requestIdHeader: string;
  headers(apiKey: string): Record<string, string>;
  body(input: StreamCompletionInput): unknown;
  /** HOTFIX-W1 1부: 이 모델에 보내는 생각 설정(thinking 종류·effort, 안 보내면 null). 기록용. */
  sent(model: string): { thinking: string | null; effort: string | null };
  /** 이벤트 하나를 처리한다. 형식이 틀리면 InvalidEventError. */
  handle(message: SseMessage, state: StreamState, onText: (delta: string) => void): void;
};

// 공급자별 이벤트 모양이 달라 느슨하게 받고, 쓰는 필드만 아래에서 검사한다.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const parse = (message: SseMessage): Record<string, any> => {
  try {
    const value = JSON.parse(message.data);
    if (typeof value === "object" && value !== null) return value;
  } catch { /* 아래에서 던진다 */ }
  throw new InvalidEventError(`JSON이 아닌 이벤트(${message.event ?? "message"})`);
};
const num = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) ? value : 0);

/**
 * 모델별 요청 옵션(P6). 작가는 추론 없이 쓴다: 출력 토큰이 전부 원고가 되어 비용·시간이 예측된다.
 * - claude-sonnet-5-5: thinking을 빼면 adaptive로 켜진다. 끄는 값은 between_tools(도구가 없으면 생각 안 함, effort high 이하).
 *   HOTFIX-W1: 공식 문서(thinking.md)는 "Without tools, the response contains only text"라고 하지만, 실제로는 thinking 블록 하나(서명만, 0자)가
 *   max_tokens를 다 쓰고 본문 0자로 끝나는 일이 있다(운영 11-12~13 작가 첫 호출 7회, AM 개발 19회 중 5회). 생각 설정은 그대로 두고(품질 동일)
 *   출력 여유·사다리·비용 상한으로 막는다(runner.ts writerLimit, policy.ts). 생각은 max_tokens에 들어간다(문서: "count toward max_tokens").
 * - gpt-6.1-terra: reasoning effort "none" 지원(상위 모델 중 유일).
 */
export const MODEL_OPTIONS: Readonly<Record<string, Record<string, unknown>>> = {
  "claude-sonnet-5-5": { thinking: { type: "between_tools" } },
  // 최종판3 4: Haiku 5.5는 생각이 기본(adaptive, effort medium)으로 켜져 출력 상한 6000을 생각에 다 썼다(검수 17권 전부 글자 0, length).
  // budget_tokens는 400이라 예산 고정은 불가. 생각 끄기(disabled, low~high에서 허용)는 공식 안내가 effort를 권하고 채택 측정(재현율·오탐)을
  // effort low로 했으므로 쓰지 않는다(바꾸면 재측정). 생각 몫은 effort low + 넉넉한 상한(review.ts HAIKU_REVIEW_MAX_TOKENS)으로 묶는다.
  "claude-haiku-5-5": { output_config: { effort: "low" } },
  "gpt-6.1-terra": { reasoning: { effort: "none" } },
};

const sentOf = (model: string) => {
  const o = MODEL_OPTIONS[model] ?? {};
  const thinking = (o.thinking as { type?: string } | undefined)?.type ?? (o.reasoning ? "reasoning" : null);
  const effort = (o.output_config as { effort?: string } | undefined)?.effort ?? (o.reasoning as { effort?: string } | undefined)?.effort ?? null;
  return { thinking, effort };
};

export const anthropicDriver: ProviderDriver = {
  endpoint: "https://api.anthropic.com/v1/messages",
  apiKeyEnv: "ANTHROPIC_API_KEY",
  requestIdHeader: "request-id",
  headers: (apiKey) => ({ "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" }),
  sent: sentOf,
  body: (input) => {
    // AM 7부: 1회 재호출만 짧은 생각(adaptive + effort low). 나머지는 모델 기본 설정(작가 Sonnet 5.5는 between_tools).
    const base = MODEL_OPTIONS[input.model] ?? {};
    // paid v1: 호출별 설정(객체)이면 그 생각 · effort로(운영 기본값은 그대로).
    const effort = input.thinking === "adaptive-low" ? "low" : typeof input.thinking === "object" ? input.thinking.effort : null;
    // P3-7a 답 3: 생각 표시(summarized)는 호출별 설정에 있을 때만 보낸다 — 없으면 요청 모양이 전과 같다.
    const display = typeof input.thinking === "object" ? input.thinking.display : undefined;
    const opts: Record<string, unknown> = effort ? { ...base, thinking: { type: "adaptive", ...(display ? { display } : {}) }, output_config: { ...((base.output_config as Record<string, unknown> | undefined) ?? {}), effort } } : base;
    return {
      model: input.model,
      max_tokens: input.maxOutputTokens,
      stream: true,
      system: (input.systemParts?.length ? input.systemParts.slice(0, 4) : [input.system]).map(text => ({ type: "text", text, ...(input.cacheSystem === false ? {} : { cache_control: { type: "ephemeral" } }) })),
      messages: [{ role: "user", content: input.user }],
      ...opts,
      // output_config는 모델 설정(effort)과 JSON 스키마를 합친다.
      ...(input.jsonSchema ? { output_config: { ...((opts.output_config as Record<string, unknown> | undefined) ?? {}), format: { type: "json_schema", schema: input.jsonSchema } } } : {}),
    };
  },
  handle(message, state, onText) {
    const type = message.event ?? "";
    if (type === "ping" || type === "content_block_stop" || type === "message_stop") return;
    const data = parse(message);
    if (type === "content_block_start") {
      // 1부: 블록 종류만 센다(thinking·redacted_thinking·text·tool_use…). 내용은 보지 않는다.
      const kind = typeof data.content_block?.type === "string" ? data.content_block.type.slice(0, 40) : "unknown";
      if (typeof data.index === "number") state.blockTypes[data.index] = kind;
      countBlock(state, kind, 0, true);
      return;
    }
    if (type === "message_start") {
      const usage = data.message?.usage ?? {};
      const cacheWrite = num(usage.cache_creation_input_tokens);
      state.usage.inputTokens = num(usage.input_tokens) + cacheWrite;
      state.usage.cacheWriteTokens = cacheWrite;
      state.usage.cachedInputTokens = num(usage.cache_read_input_tokens);
      state.usage.outputTokens = num(usage.output_tokens);
    } else if (type === "content_block_delta") {
      if (data.delta?.type === "text_delta" && typeof data.delta.text === "string" && data.delta.text) {
        state.text += data.delta.text;
        countBlock(state, "text", data.delta.text.length);
        onText(data.delta.text);
      } else if (data.delta && data.delta.type !== "signature_delta") {
        // thinking_delta(omitted면 빈 글자)·input_json_delta 등: 원고가 아니다. 글자 수를 센다.
        // P3-7b: thinking_delta 글(summarized 요약)만 state.thinking에 모은다(결과 thinkingText — 저장은 부르는 쪽). 나머지 내용은 버린다.
        const t = [data.delta.thinking, data.delta.text, data.delta.partial_json].find(x => typeof x === "string") as string | undefined;
        if (data.delta.type === "thinking_delta" && typeof data.delta.thinking === "string") state.thinking += data.delta.thinking;
        countBlock(state, (typeof data.index === "number" ? state.blockTypes[data.index] : undefined) ?? String(data.delta.type ?? "unknown").replace(/_delta$/, "").slice(0, 40), t?.length ?? 0);
      }
    } else if (type === "message_delta") {
      if (data.usage?.output_tokens !== undefined) state.usage.outputTokens = num(data.usage.output_tokens);
      // 공급자가 생각 토큰을 따로 세어 주면 남긴다(문서상 선택 필드).
      const tt = data.usage?.output_tokens_details?.thinking_tokens;
      if (typeof tt === "number" && Number.isFinite(tt)) state.thinkingTokens = tt;
      const stop = data.delta?.stop_reason;
      if (typeof stop === "string") state.stop = stop.slice(0, 40);
      if (stop === "max_tokens" || stop === "model_context_window_exceeded") state.finish = "length";
      else if (stop === "refusal") { state.finish = "error"; state.error = { code: "refusal", message: "모델이 응답을 거절했습니다." }; }
      else if (typeof stop === "string") state.finish = "complete";
    } else if (type === "error") {
      state.finish = "error";
      state.error = { code: String(data.error?.type ?? "stream_error"), message: String(data.error?.message ?? "스트림 오류") };
    }
  },
};

export const openaiDriver: ProviderDriver = {
  endpoint: "https://api.openai.com/v1/responses",
  apiKeyEnv: "OPENAI_API_KEY",
  requestIdHeader: "x-request-id",
  headers: (apiKey) => ({ "content-type": "application/json", authorization: `Bearer ${apiKey}` }),
  sent: sentOf,
  body: (input) => ({
    model: input.model,
    instructions: input.system,
    input: input.user,
    max_output_tokens: input.maxOutputTokens,
    stream: true,
    store: false,
    ...MODEL_OPTIONS[input.model],
  }),
  handle(message, state, onText) {
    if (message.data === "[DONE]") return;
    const data = parse(message);
    const type = String(data.type ?? message.event ?? "");
    if (type === "response.output_item.added") {
      countBlock(state, typeof data.item?.type === "string" ? data.item.type.slice(0, 40) : "unknown", 0, true);
    } else if (type === "response.output_text.delta") {
      if (typeof data.delta === "string" && data.delta) { state.text += data.delta; countBlock(state, "text", data.delta.length); onText(data.delta); }
    } else if (type === "response.completed" || type === "response.incomplete") {
      const usage = data.response?.usage ?? {};
      const rt = usage.output_tokens_details?.reasoning_tokens;
      if (typeof rt === "number" && Number.isFinite(rt)) state.thinkingTokens = rt;
      const cached = num(usage.input_tokens_details?.cached_tokens);
      state.usage.cachedInputTokens = cached;
      state.usage.inputTokens = Math.max(0, num(usage.input_tokens) - cached);
      state.usage.outputTokens = num(usage.output_tokens);
      const reason = data.response?.incomplete_details?.reason;
      state.stop = String(type === "response.completed" ? "completed" : reason ?? "incomplete").slice(0, 40);
      state.finish = type === "response.completed" ? "complete" : reason === "max_output_tokens" ? "length" : "error";
      if (state.finish === "error") state.error = { code: String(reason ?? "incomplete"), message: "응답이 끝나기 전에 중단되었습니다." };
    } else if (type === "response.failed") {
      state.finish = "error";
      state.error = { code: String(data.response?.error?.code ?? "response_failed"), message: String(data.response?.error?.message ?? "응답 생성 실패") };
    } else if (type === "error") {
      state.finish = "error";
      state.error = { code: String(data.code ?? data.error?.code ?? "stream_error"), message: String(data.message ?? data.error?.message ?? "스트림 오류") };
    }
  },
};

export const DRIVERS: Record<LlmProvider, ProviderDriver> = { anthropic: anthropicDriver, openai: openaiDriver };
