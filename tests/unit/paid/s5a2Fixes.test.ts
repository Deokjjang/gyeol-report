/** S5-A 답(2026-12-02) A2 — 검수 반영(period 6 · 지도 2칸) · 겁재 한 줄 · D6 이름 되돌림(뱅크 이름) · 「확실한」 → 「두 체계가 같은 곳을 가리키는 해」(C22). */
import { describe, expect, it } from "vitest";
import PERIOD from "@/data/paid/knowledge/period.json";
import { assemblePerson } from "@/lib/paid/assemble";
import * as build from "@/lib/paid/cards/build";
import { checkBook } from "@/lib/paid/check";
import { planComprehensive } from "@/lib/paid/edit";
import { STANDARD_PEOPLE } from "@/lib/paid/people";
import { annualBook, majorBook } from "@/lib/paid/products/timeline";
import { PAID_WRITER_SYSTEM } from "@/lib/paid/prompt";
import { REVIEWED_KEYS } from "@/lib/paid/review";
import { loadKnowledge } from "@/lib/brief/knowledge";
import { writerKnowledge } from "@/lib/writer/publish";
import { mockManuscript } from "../../../tools/paid/run";

const kv = writerKnowledge().version, AS_OF = "2026-12-02", k = loadKnowledge();
const dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
const P = (id: string) => STANDARD_PEOPLE.find(p => p.id === id)!;

describe("검수 반영(S5-A 답 3)", () => {
  it("period 6개 · 지도 문장 2칸이 reviewed.json에 있다", () => {
    for (const t of ["比肩", "劫財", "食神", "偏財", "正財", "偏印"]) expect(REVIEWED_KEYS.has(`paid:period:${t}`), t).toBe(true);
    for (const b of ["bank:focus.aggressive.variants[0]", "bank:focus.defensive.variants[0]"]) expect(REVIEWED_KEYS.has(b), b).toBe(true);
  });
  it("겁재 세운 「혼자」 2번은 덕짱 문장으로(곁에 사람 가정 없음)", () => {
    const all = JSON.stringify(PERIOD);
    expect(all).not.toContain("곁에서 버텨 주는 사람 덕에");
    const gz = (PERIOD as unknown as { items: { tenGod: string; annual: { periodScenes: Record<string, { text: string }[]> } }[] }).items.find(x => x.tenGod === "劫財")!;
    expect(gz.annual.periodScenes.alone[1].text).toBe("혼자 있을 때 지난 다툼을 곱씹기 쉬워, 그날 일은 그날 적어 두고 덮는 습관이 도움이 됩니다.");
  });
  it("P4 다음 대운 경신(편재) 카드는 이제 draft가 아니다(작가에게 글감까지 간다) — 지도는 「공격형에 가까움」이라 가운데 면 뺀 글(P2-B 답 1장 초안 → P2-C 답 1장 통과)", () => {
    const m = assemblePerson(P("P4"), AS_OF, kv);
    const next = m.cards.find(c => c.key.startsWith("dayun:next:"))!, focus = m.cards.find(c => c.key === "map:focus")!;
    expect([Boolean(next.draft), Boolean(focus.draft)]).toEqual([false, false]);
    expect(focus.review).toEqual(["paid:map-near:focus.aggressive.guard-mid"]);
    expect(next.scenes && Object.keys(next.scenes).length).toBeGreaterThan(0);
  });
});

describe("D6 바로잡음(S5-A 답): 가까운 관계 이름 = 뱅크 이름", () => {
  it("화면 이름 표를 없앴고, 카드 이름은 안정형 · 불안형 · 회피형 · 불안-회피형 중 하나 · 근거(확인 · 거리 값)와 함께", () => {
    expect("ATTACH_SCREEN_NAME" in build).toBe(false);
    for (const p of STANDARD_PEOPLE) {
      const c = assemblePerson(p, AS_OF, kv).cards.find(x => x.key === "map:attachment");
      if (!c) continue;
      expect(c.name).toMatch(/^가까운 관계 지도: (안정형|불안형|회피형|불안-회피형|가운데)(에 가까움)?$/);
      expect(c.where).toMatch(/^확인 \d+% · 거리 \d+%/);
    }
  });
  it("지침: 유형 이름은 근거와 함께 · 이름만 선 문장 금지", () => {
    expect(PAID_WRITER_SYSTEM).toContain("안정형 · 불안형 · 회피형 · 불안-회피형");
    expect(PAID_WRITER_SYSTEM).toContain("근거(확인 · 거리, 얻기 · 지키기 값)와 함께");
    expect(PAID_WRITER_SYSTEM).toContain("「~형이에요」");
    expect(PAID_WRITER_SYSTEM).not.toContain("편안한 단짝형");
  });
});

describe("「확실한」 → 「두 체계가 같은 곳을 가리키는 해」(S5-A 답 2)", () => {
  const b = annualBook(P("P2"), 2027, AS_OF, kv);
  it("세운 화면 줄 · 작가 줄 · 질문에 「확실」이 없다(지침의 금지 줄만)", () => {
    expect(b.facts.join("\n")).not.toContain("확실");
    expect(JSON.stringify(b.plan)).not.toContain("확실");
    expect(b.facts.join("\n")).toContain("2027년은 두 체계가 같은 곳을 가리키는 해 — 명리 세운(정관 · 정인)과 자미 유년이 함께 가리키는 영역: 일 · 마음");
    const note = b.plan.find(c => c.id === "year")!.notes[0];
    expect(note).toContain("함께 가리킨다");
    expect(note).toContain("「이 영역에 일이 생긴다」처럼 쓰지 않는다");
    expect(b.addendum).toContain("「확실한」「확실히」라는 말은 쓰지 않는다");
  });
  it("대운 책도 작가 재료에 「확실」 없음", () => {
    const mb = majorBook(P("P4"), AS_OF, kv);
    expect(JSON.stringify([mb.plan, mb.facts])).not.toContain("확실");
  });
  it("C22: 시기 책 원고의 「확실」은 걸리고, 종합 책은 걸지 않는다", () => {
    const raw = mockManuscript(b.plan).replace("가짜 문단 1이에요.", "올해는 일에서 확실한 변화가 와요.");
    expect(checkBook(raw, b.m, b.plan).byId.C22).toBe(1);
    expect(checkBook(mockManuscript(b.plan), b.m, b.plan).byId.C22 ?? 0).toBe(0);
    const m4 = assemblePerson(P("P4"), AS_OF, kv), plan4 = planComprehensive(m4, dims);
    expect(checkBook(mockManuscript(plan4).replace("가짜 문단 1이에요.", "확실한 결이에요."), m4, plan4).byId.C22 ?? 0).toBe(0);
  });
});
