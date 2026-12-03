/** paid v1 S4-r2 답(2026-11-30): R1 숨음 좋은 면 없음 · R2 없는 오행 = 없는 묶음 합치기 · R3 천간 · 지지는 십성 카드로 · R4 「없음」에도 반대 거르기 · R5 이름표 · 질문 답 1~3. */
import { describe, expect, it } from "vitest";
import { loadKnowledge } from "@/lib/brief/knowledge";
import { assemblePerson } from "@/lib/paid/assemble";
import { checkBook } from "@/lib/paid/check";
import { contraCards, planComprehensive } from "@/lib/paid/edit";
import { buildWriterInput, PAID_WRITER_SYSTEM } from "@/lib/paid/prompt";
import { STANDARD_PEOPLE } from "@/lib/paid/people";
import { writerKnowledge } from "@/lib/writer/publish";
import { mockManuscript } from "../../../tools/paid/run";

const v = writerKnowledge().version, k = loadKnowledge();
const dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
const mats = STANDARD_PEOPLE.map(p => assemblePerson(p, "2026-11-30", v));
const plans = mats.map(m => planComprehensive(m, dims));

describe("R1 · R2 · R4 「없음」", () => {
  it("R1: 숨어 있음이면 좋은 면 줄 없음", () => { for (const m of mats) for (const c of m.cards.filter(x => x.key.startsWith("paid:tenGodBalance:") && x.basis.hidden)) expect(c.good).toEqual([]); });
  it("R2: P2 목 없음은 재성 없음 카드로 합친다(오행 카드 없음)", () => {
    const m = mats[1];
    expect(m.cards.some(c => c.key === "element:WOOD:MISSING")).toBe(false);
    const c = m.cards.find(x => x.key === "paid:tenGodBalance:WEALTH:NONE")!;
    expect(c.name).toBe("재성 없음(목 없음)");
    expect(c.meaning).toMatch(/^목이 없다는 건 경금에게 재성이 없다는 뜻입니다\./);
  });
  it("R4: P2 재성 없음 ↔ 계획 확실한 결 → 「가계부 · 지출 알림」 줄을 작가에게 주지 않는다", () => {
    const m = mats[1], c = m.cards.find(x => x.key === "paid:tenGodBalance:WEALTH:NONE")!;
    expect(contraCards(m).some(x => x.card === c.id && x.topic === "계획")).toBe(true);
    const w = JSON.stringify(buildWriterInput(m, plans[1], { useDraft: false }).payload);
    expect(w).not.toContain("가계부나 지출 알림");
  });
});

describe("R3: 일간이 아닌 천간 · 지지는 십성 카드로", () => {
  it("stem:* · branch:* 카드가 없다 · 일간 · 일주 카드는 그대로", () => {
    for (const m of mats) {
      expect(m.cards.some(c => c.key.startsWith("stem:") || c.key.startsWith("branch:")), m.person.id).toBe(false);
      expect(m.cards.some(c => c.key.startsWith("dayMaster:"))).toBe(true);
      expect(m.cards.some(c => c.key.startsWith("dayPillar:"))).toBe(true);
    }
  });
  it("P2 「주목 욕구」 갈림은 다시 계산되어 없어진다", () => expect(mats[1].judgements.some(j => j.axisName === "주목 욕구" && j.kind === "split")).toBe(false));
  it("글자 그림은 glyph(비유로만) · 지침", () => {
    const w = JSON.stringify(buildWriterInput(mats[3], plans[3], { useDraft: false }).payload);
    expect(w).toContain("\"glyph\"");
    expect(PAID_WRITER_SYSTEM).toContain("glyph");
  });
});

describe("R5 · 질문 답", () => {
  it("R5: 한 절에 같은 출처 이름표 3번이면 C12", () => {
    const m = mats[1], plan = plans[1];
    const raw = mockManuscript(plan).replace("가짜 문단 1이에요.", "MBTI의 기록자는 이래요. MBTI의 기록자는 저래요. MBTI의 기록자는 또 그래요.");
    expect(checkBook(raw, m, plan).flags.some(f => f.id === "C12")).toBe(true);
    expect(PAID_WRITER_SYSTEM).toContain("두 번까지만");
  });
  it("1: P2 명신동궁 — 사실 줄 · 질문 바꿈", () => {
    const z = plans[1].find(c => c.id === "ziwei")!;
    expect(z.questions).toContain("타고난 결이 갈수록 더 짙어진다는 뜻은?");
    expect(z.notes.join(" ")).toContain("명신동궁");
    expect(plans[0].find(c => c.id === "ziwei")!.questions).toContain("갈수록 드러나는 당신(신궁)은?");
  });
  it("2: 재료 없는 질문은 뺀다(단독 0 → 6장 단독 질문 없음 · 신살 없음 → 별 질문 없음 · 남 렌즈 없음 → 친구 질문 없음)", () => {
    mats.forEach((m, i) => {
      const cross = plans[i].find(c => c.id === "cross")!, my = plans[i].find(c => c.id === "myeongri")!;
      expect(cross.questions.some(q => q.includes("한 렌즈만")), m.person.id).toBe(m.judgements.some(j => j.kind === "solo"));
      expect(my.questions.some(q => q.includes("신살")), m.person.id).toBe(m.cards.some(c => c.basis.family === "shinsal" || c.basis.family === "guiin"));
    });
    expect(plans[3].find(c => c.id === "measure")!.questions.some(q => q.includes("친구들"))).toBe(false);
  });
  it("3: 「일주일」은 C3로 잡지 않는다", () => {
    const m = mats[3], plan = plans[3];
    const raw = mockManuscript(plan).replace(/(## 4\. 자미두수로 본 나\n\n### 가짜 소제목\n)가짜 문단 1이에요\./, "$1일주일 뒤에는 제법 해내요.");
    expect(checkBook(raw, m, plan).flags.filter(f => f.id === "C3")).toEqual([]);
  });
});
