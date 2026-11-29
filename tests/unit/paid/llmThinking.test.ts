/** paid v1(S1 결정 10): 호출별 생각 설정 — 운영 기본값은 그대로, 객체 설정만 그 호출을 바꾸고 원문 키에 들어간다. */
import { describe, expect, it } from "vitest";
import { anthropicDriver } from "@/lib/llm/providers";
import { rawKey, thinkingKey } from "@/lib/writer/runner";

const base = { provider: "anthropic" as const, model: "claude-sonnet-5-5", system: "s", user: "u", maxOutputTokens: 1000, timeoutMs: 1000 };

describe("호출별 생각 설정", () => {
  it("없으면 운영 기본(between_tools, effort 없음)", () => {
    const b = anthropicDriver.body(base) as Record<string, unknown>;
    expect(b.thinking).toEqual({ type: "between_tools" });
    expect(b.output_config).toBeUndefined();
  });
  it("옛 adaptive-low는 그대로(effort low)", () => {
    const b = anthropicDriver.body({ ...base, thinking: "adaptive-low" }) as Record<string, unknown>;
    expect(b.thinking).toEqual({ type: "adaptive" });
    expect(b.output_config).toEqual({ effort: "low" });
  });
  it("C4 = adaptive + effort high", () => {
    const b = anthropicDriver.body({ ...base, maxOutputTokens: 128_000, thinking: { type: "adaptive", effort: "high" } }) as Record<string, unknown>;
    expect(b.thinking).toEqual({ type: "adaptive" });
    expect(b.output_config).toEqual({ effort: "high" });
    expect(b.max_tokens).toBe(128_000);
  });
  it("원문 키: 설정이 없거나 adaptive-low면 기존 키 그대로, C4면 다른 키", () => {
    const old = rawKey("m", "s", "u");
    expect(rawKey("m", "s", "u", thinkingKey(undefined))).toBe(old);
    expect(rawKey("m", "s", "u", thinkingKey("adaptive-low"))).toBe(old);
    expect(rawKey("m", "s", "u", thinkingKey({ type: "adaptive", effort: "high" }))).not.toBe(old);
  });
});
