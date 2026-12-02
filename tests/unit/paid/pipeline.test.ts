/** paid v1 파이프라인 결정론 부분: 상품 편집(카드 한 곳 · 컨설팅 2곳 · 교차 상한) · 프롬프트(검수 전 글감 거름) · 검사(후보 잡기). */
import { describe, expect, it } from "vitest";
import { loadKnowledge } from "@/lib/brief/knowledge";
import { assemblePerson } from "@/lib/paid/assemble";
import { checkBook, parseManuscript, readableText } from "@/lib/paid/check";
import { AGREE_MAX, CARD_CONSULT_MAX, planComprehensive, SOLO_MAX, SPLIT_MAX } from "@/lib/paid/edit";
import { buildWriterInput, PAID_WRITER_SYSTEM } from "@/lib/paid/prompt";
import { STANDARD_PEOPLE } from "@/lib/paid/people";
import { writerKnowledge } from "@/lib/writer/publish";
import { mockManuscript } from "../../../tools/paid/run";

const v = writerKnowledge().version, k = loadKnowledge();
const dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
const mats = STANDARD_PEOPLE.map(p => assemblePerson(p, "2026-11-30", v));
const plans = mats.map(m => planComprehensive(m, dims));

describe("상품 편집(종합)", () => {
  it("장 수: 자미 있으면 11, 시간 모름(P3)은 10(자미 장 없음)", () => expect(plans.map(p => p.length)).toEqual([11, 11, 10, 11]));
  it("카드 핵심은 그 시선 장에 한 번, 컨설팅은 카드당 2곳까지", () => {
    plans.forEach((plan, i) => {
      const core = plan.flatMap(ch => ch.parts.filter(p => p.part === "core").map(p => p.card));
      expect(new Set(core).size).toBe(core.length);
      expect(core.sort()).toEqual(mats[i].cards.map(c => c.id).sort());
      const consult = new Map<string, number>();
      for (const ch of plan.filter(c => c.id.startsWith("consult-"))) for (const p of ch.parts) consult.set(p.card, (consult.get(p.card) ?? 0) + 1);
      for (const n of consult.values()) expect(n).toBeLessThanOrEqual(CARD_CONSULT_MAX);
    });
  });
  it("교차 장 판정 수 상한(일치 4 · 갈림 3 · 단독 2)", () => {
    plans.forEach((plan, i) => {
      const cross = plan.find(c => c.id === "cross")!.judgements.map(id => mats[i].judgements.find(j => j.id === id)!);
      expect(cross.filter(j => j.kind === "agree").length).toBeLessThanOrEqual(AGREE_MAX);
      expect(cross.filter(j => j.kind === "split").length).toBeLessThanOrEqual(SPLIT_MAX);
      expect(cross.filter(j => j.kind === "solo").length).toBeLessThanOrEqual(SOLO_MAX);
    });
  });
});

describe("작가 프롬프트", () => {
  it("검수 전 글감은 useDraft일 때만 싣는다", () => {
    // S3 검수 뒤 P1~P4 카드는 모두 통과분 — 한 장을 검수 전으로 만들어 본다.
    const forced = { ...mats[0], cards: mats[0].cards.map(c => (c.id === "s1" ? { ...c, draft: true } : c)) };
    const off = buildWriterInput(forced, plans[0], { useDraft: false }), on = buildWriterInput(forced, plans[0], { useDraft: true });
    const line = forced.cards.find(c => c.draft && c.meaning)!.meaning;
    expect(off.user).not.toContain(line);
    expect(on.user).toContain(line);
    expect(off.hash).not.toBe(on.hash);
  });
  it("같은 입력이면 같은 해시", () => expect(buildWriterInput(mats[1], plans[1], { useDraft: false }).hash).toBe(buildWriterInput(assemblePerson(STANDARD_PEOPLE[1], "2026-11-30", v), plans[1], { useDraft: false }).hash));
  it("지침에 핵심 규칙이 있다", () => { for (const w of ["[결론]", "selfReportOnly", "quiet", "linkNote", "timeKnown", "가정으로", "firm", "careful"]) expect(PAID_WRITER_SYSTEM).toContain(w); });
});

describe("검사", () => {
  it("가짜 원고(장마다 받은 id만 인용)는 후보 0", () => mats.forEach((m, i) => expect(checkBook(mockManuscript(plans[i]), m, plans[i]).flags).toEqual([])));
  it("문단 · 근거 표시를 나눈다, 읽기본에서는 지운다", () => {
    const raw = "## 1. 한눈에 보는 나\n\n[결론] 한 줄이에요. [j:j1]\n\n## 2. 측정으로 본 나\n### 소제목\n첫 문단이에요. [c:s1,s2 j:j7]";
    const p = parseManuscript(raw);
    expect(p[1].paragraphs[0]).toEqual({ text: "첫 문단이에요.", cards: ["s1", "s2"], judgements: ["j7"], conclusion: false });
    expect(readableText(raw)).not.toMatch(/\[(c|j):/);
  });
  it("근거 표시: 순서 · 구분자 · 자리와 관계없이 읽고, 읽기본에서 모두 지운다(1회차 꼴)", () => {
    const raw = "## 1. 한눈에 보는 나\n\n[결론] 한 줄이에요. [j:j1]\n\n## 2. 측정\n\n가 문단이에요. [j:j1 c:s5,o5]\n\n나 문단이에요. [c:s5, j:j6]\n\n- 첫 줄 [c:m2.work]\n- 둘째 줄 [c:z1.work]\n\n라 문단 [c:s1,s2,j:j3]";
    const p = parseManuscript(raw)[1].paragraphs;
    expect(p.map(x => [x.cards, x.judgements])).toEqual([[["s5", "o5"], ["j1"]], [["s5"], ["j6"]], [["m2.work", "z1.work"], []], [["s1", "s2"], ["j3"]]]);
    expect(p.every(x => !/\[[cj]:/.test(x.text))).toBe(true);
    expect(readableText(raw)).not.toMatch(/\[[cj]:/);
  });
  it("후보를 잡는다: C1 · C2 · C3 · C6 · C8 · C10 · C11", () => {
    const m = mats[0], plan = plans[0];
    const good = mockManuscript(plan).split("\n\n## ");
    const bad = [good[0], `2. ${plan[1].title}\n\n근거 없는 문단이에요.\n\n명리로 보면 이렇다는 말이에요. [c:s1]\n\n다른 장 카드를 인용해요. [c:m1]\n\n사교 42%라고 말해요. [c:s2]\n\n이 렌즈의 판정 결과는 이래요. [c:s3]\n\n같은 문장이 두 번 나오는지 보는 시험 문장이에요. [c:s4]\n\n같은 문장이 두 번 나오는지 보는 시험 문장이에요. [c:s5]\n\nINTJ처럼 보여요. [c:s1]\n\n### 근거 없는 절\n\n근거 표시가 하나도 없는 절이에요.`].join("\n\n## ");
    const ids = Object.keys(checkBook(bad, m, plan).byId).sort();
    expect(ids).toEqual(expect.arrayContaining(["C1", "C2", "C3", "C6", "C8", "C10", "C11"]));
  });
  it("C7: 시간 모름 인물의 자미 · 시주 말", () => {
    const m = mats[2], plan = plans[2];
    const raw = mockManuscript(plan).replace("가짜 문단 1이에요.", "명반을 보면 명궁이 밝아요.");
    expect(checkBook(raw, m, plan).byId.C7).toBeGreaterThan(0);
  });
});
