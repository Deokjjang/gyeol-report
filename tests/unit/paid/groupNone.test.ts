/** 계약: 십성 묶음 「없음」(S3 답 3 · S4 전 보충 2026-11-30). 드러난 글자(천간 + 지지 본기, 엔진 elements.visible) 기준 · 비겁은 일간 빼고 · 지장간은 엔진 표. */
import { describe, expect, it } from "vitest";
import { assemblePerson, groupNoneDrafts } from "@/lib/paid/assemble";
import { STANDARD_PEOPLE } from "@/lib/paid/people";
import { paidSaju } from "@/lib/paid/saju";
import { resolvePaidBirthTime } from "@/lib/paid/time/resolve";
import { writerKnowledge } from "@/lib/writer/publish";

const EXPECT: Record<string, { dayMaster: string; chars: "여덟" | "여섯"; none: { group: string; hiddenIn: string[] }[] }> = {
  P1: { dayMaster: "乙", chars: "여덟", none: [{ group: "RESOURCE", hiddenIn: ["丑:癸", "辰:癸"] }] },
  P2: { dayMaster: "庚", chars: "여덟", none: [{ group: "WEALTH", hiddenIn: [] }] },
  P3: { dayMaster: "乙", chars: "여섯", none: [{ group: "OFFICER", hiddenIn: ["丑:辛"] }] },
  P4: { dayMaster: "丙", chars: "여덟", none: [{ group: "WEALTH", hiddenIn: ["巳:庚"] }, { group: "OFFICER", hiddenIn: ["辰:癸"] }] },
};
const v = writerKnowledge().version;

describe("「없음」 계약 — 표준 인물", () => {
  for (const p of STANDARD_PEOPLE) {
    const e = EXPECT[p.id];
    it(`${p.id}: ${e.none.map(x => `${x.group}${x.hiddenIn.length ? `(숨음 ${x.hiddenIn.join(",")})` : "(숨음 없음)"}`).join(" · ")}`, () => {
      const s = paidSaju(resolvePaidBirthTime(p.birth), p.gender);
      expect(s.dayMaster).toBe(e.dayMaster);
      const got = groupNoneDrafts(s);
      expect(got.map(c => ({ group: c.basis.group, hiddenIn: [...(c.basis.hiddenIn as string[])].sort() }))).toEqual(e.none.map(x => ({ group: x.group, hiddenIn: [...x.hiddenIn].sort() })));
      for (const c of got) {
        expect(c.where).toContain(`드러난 ${e.chars} 글자에`);
        expect(c.basis.hidden).toBe((c.basis.hiddenIn as string[]).length > 0);
        expect(c.name.includes("속에 숨어 있음")).toBe(c.basis.hidden);
      }
      // 고르기에서 빠지지 않는다(전에는 6장 고르기에서 밀렸다).
      const m = assemblePerson(p, "2026-11-30", v);
      expect(m.cards.filter(c => c.key.startsWith("paid:tenGodBalance:")).map(c => c.basis.group)).toEqual(expect.arrayContaining(e.none.map(x => x.group)));
    });
  }
});
