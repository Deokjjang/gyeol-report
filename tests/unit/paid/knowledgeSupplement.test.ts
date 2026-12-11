/** paid 지식 보충(S2 답 보충): 형식 · v5 id · 문장 검사 통과분만, knowledge-v5 밖(v5 지식 해시 그대로), 대운 · 세운은 period* 이름, 「없음」은 새 상태. */
import { existsSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { REVIEWED_KEYS } from "@/lib/paid/review";
import { loadKnowledge } from "@/lib/brief/knowledge";
import { loadPaidKnowledge } from "@/lib/paid/knowledge";
import { writerKnowledge } from "@/lib/writer/publish";
import { sentenceViolation } from "@/lib/writer/safety/sentences";
import { splitSentences } from "@/lib/writer/safety/patterns";

const k = loadKnowledge(), p = loadPaidKnowledge();
const clean = (t: string) => splitSentences(t).filter(s => sentenceViolation(s, { birthTimeKnown: true, mbti: "ENFP", relationship: "married", children: "has", job: "employed" }) !== null);

describe("paid 지식 보충", () => {
  it("v5 지식 해시는 그대로(보충은 knowledge-v5 밖 — INT-5.3 ESTP 철자 한 줄 예외 값 2a5cf7d0820b, tests/unit/ziwei/protect.test.ts가 되돌림 값 4db8ffa7dd72를 본다)", () => {
    expect(writerKnowledge().version).toBe("knowledge-v5:2a5cf7d0820b");
    expect(existsSync("src/data/knowledge-v5/paid")).toBe(false);
    expect(readdirSync("src/data/paid/knowledge").sort()).toEqual(["mbti-strengths.json", "period.json", "relation-pairs.json", "ten-god-group-none.json"]);
  });
  it("개수(초안 checkPassed + 검사 통과분)", () => {
    // S5-A(2026-12-02): period 편인은 이 창에서 쓴 초안을 더해 10개 — S5-A 답 3 ①로 10개 모두 검수 통과.
    expect([p.relationPairs.size, p.period.size, p.groupNone.size, p.mbtiStrengths.size]).toEqual([43, 10, 5, 16]);
    expect(p.period.has("偏印")).toBe(true);
    for (const t of p.period.keys()) expect(REVIEWED_KEYS.has(`paid:period:${t}`), t).toBe(true);
  });
  it("모든 항목이 v5 id에 붙는다", () => {
    for (const r of p.relationPairs.values()) expect((k.features.get(r.featureId)?.variants ?? []).some(v => v.key === r.key), `${r.featureId}:${r.key}`).toBe(true);
    for (const t of p.period.keys()) expect(k.tenGodPeriod.has(t)).toBe(true);
    for (const g of p.groupNone.values()) expect(k.features.has(`tenGodBalance:${g.group}:WEAK`)).toBe(true);
    for (const t of p.mbtiStrengths.keys()) expect(k.mbti.has(t as never)).toBe(true);
  });
  it("「없음」은 새 상태 id(paid:…:NONE), v5에는 없다", () => {
    for (const g of p.groupNone.values()) { expect(g.id).toBe(`paid:tenGodBalance:${g.group}:NONE`); expect(k.features.has(g.id)).toBe(false); }
  });
  it("문장 검사(사실 조건을 다 연 상태에서도 예언 · 내부 용어 등 0)", () => {
    const all = [...p.relationPairs.values()].flatMap(r => [...r.strengths, ...Object.values(r.scenes).flat().map(s => s.text)])
      .concat([...p.period.values()].flatMap(x => [x.major.periodShadow, x.annual.periodShadow, ...Object.values(x.major.periodScenes).flat().map(s => s.text), ...Object.values(x.annual.periodScenes).flat().map(s => s.text)]))
      .concat([...p.groupNone.values()].flatMap(g => [g.oneLiner, g.meaning, g.none, ...g.strengths, g.shadow, g.life]))
      .concat([...p.mbtiStrengths.values()].flatMap(m => m.strengths));
    expect(all.length).toBeGreaterThan(900);
    expect(all.flatMap(clean)).toEqual([]);
  });
});
