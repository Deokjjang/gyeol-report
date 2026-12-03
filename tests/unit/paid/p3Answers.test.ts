// P3 답 1장 1 · 2: R1 남 카드 2키 통과(reviewed.json) → 생성에 싣는다(draft 아님). R1 부작용은 그대로 둔다(코드 변경 없음). 호출 0.
import { describe, expect, it } from "vitest";
import { isDraft, REVIEWED_KEYS } from "@/lib/paid/review";

describe("P3 답 1장 1 — R1 키 검수 통과", () => {
  it("bank:facets.dist.agree.low[0] · .high[0]이 reviewed.json에 있고 draft가 아니다", () => {
    for (const k of ["bank:facets.dist.agree.low[0]", "bank:facets.dist.agree.high[0]"]) { expect(REVIEWED_KEYS.has(k), k).toBe(true); expect(isDraft([k])).toBe(false); }
    expect(isDraft(["bank:facets.dist.agree.mid[0]"])).toBe(true); // 다른 칸은 그대로 검수 전
  });
});
