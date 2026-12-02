/** paid v1 S4-r3 답(2026-11-30): G1 판정 쓰임 상한(편집 · 검사 핵심어) · G2 되묻는 문장 장마다 1개 · G3 단독 강한 측정값 · 답 2 그림 속 아이 · 답 3 schema 2 갈림 표시 · 답 4 C4 80K · 회차 상한. */
import { describe, expect, it } from "vitest";
import { loadKnowledge } from "@/lib/brief/knowledge";
import { assemblePerson, type PersonMaterial } from "@/lib/paid/assemble";
import { SETTINGS } from "@/lib/paid/book";
import { checkBook, parseManuscript, rhetoricalByChapter, rhetoricalCount } from "@/lib/paid/check";
import { carefulTopics, JUDGEMENT_CONSULT_MAX, planComprehensive, strongSelf } from "@/lib/paid/edit";
import { judgementCardIds } from "@/lib/paid/judgeWords";
import type { MeasureReading } from "@/lib/paid/measure/read";
import { buildWriterInput, PAID_WRITER_SYSTEM } from "@/lib/paid/prompt";
import { STANDARD_PEOPLE } from "@/lib/paid/people";
import { writerKnowledge } from "@/lib/writer/publish";
import { mockManuscript, ROUND_CAP } from "../../../tools/paid/run";

const v = writerKnowledge().version, k = loadKnowledge();
const dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
const mats = STANDARD_PEOPLE.map(p => assemblePerson(p, "2026-11-30", v));
const plans = mats.map(m => planComprehensive(m, dims));
const P4 = 3;

describe("G1 판정 쓰임 상한", () => {
  it("편집: 책에 나오는 판정마다 (판정이 놓인 컨설팅 장 ∪ 그 판정 카드 장면이 놓인 컨설팅 장) ≤ 2 — P1~P4", () => {
    mats.forEach((m, i) => {
      const plan = plans[i], ids = new Set(plan.flatMap(c => c.judgements)), shown = m.judgements.filter(j => ids.has(j.id));
      for (const j of shown) {
        const own = new Set(judgementCardIds(j, shown));
        const chs = plan.filter(c => c.id.startsWith("consult-") && (c.judgements.includes(j.id) || c.parts.some(p => own.has(p.card)))).map(c => c.n);
        expect({ person: m.person.id, j: j.id, chs: chs.length <= JUDGEMENT_CONSULT_MAX }).toEqual({ person: m.person.id, j: j.id, chs: true });
      }
    });
  });
  it("편집: P4 승부욕의 관대 카드는 승부욕이 놓인 컨설팅 장(일 · 돈) 밖으로 가지 않는다", () => {
    const m = mats[P4], j = m.judgements.find(x => x.axisName === "승부욕")!, plan = plans[P4];
    const gwandae = m.cards.find(c => c.name === "관대")!;
    expect(judgementCardIds(j, m.judgements.filter(x => plan.some(c => c.judgements.includes(x.id))))).toContain(gwandae.id);
    const where = plan.filter(c => c.parts.some(p => p.card === gwandae.id) && c.id.startsWith("consult-")).map(c => c.id);
    const jAt = plan.filter(c => c.judgements.includes(j.id) && c.id.startsWith("consult-")).map(c => c.id);
    for (const w of where) expect(jAt).toContain(w);
  });
  it("검사: 판정 id 표시가 없어도 핵심어(극 이름 풀어 쓴 말)가 컨설팅 장 3곳에 나오면 C11", () => {
    const m = mats[P4], plan = plans[P4], j = m.judgements.find(x => x.axisName === "승부욕")!;
    const consult = plan.filter(c => c.id.startsWith("consult-")).slice(0, 3).map(c => c.n);
    const raw = mockManuscript(plan).split(/\n(?=## )/).map(block => {
      const n = Number(/^## (\d+)\./.exec(block)?.[1]);
      return consult.includes(n) ? `${block}\n\n지기 싫은 마음이 여기서도 힘이 돼요. [c:${plan.find(c => c.n === n)!.parts[0].ref}]` : block;
    }).join("\n");
    const flags = checkBook(raw, m, plan).flags.filter(f => f.id === "C11" && f.text === j.id);
    expect(flags.length).toBe(1);
    expect(flags[0].detail).toContain("「지기 싫」");
  });
});

describe("G2 되묻는 문장", () => {
  it("따옴표 밖 물음표만 센다", () => {
    expect(rhetoricalCount("이럴 때가 있지 않나요? 친구가 \"괜찮아?\" 하고 묻죠. 그런 편이죠?")).toBe(2);
    expect(rhetoricalCount("‘왜 그래?’라고 묻는 대신 들어 줍니다.")).toBe(0);
  });
  it("장마다 2개 이상이면 C13, 1개는 괜찮다", () => {
    const m = mats[0], plan = plans[0];
    const raw = mockManuscript(plan).replace("가짜 문단 1이에요.", "가짜 문단 1이에요. 이럴 때가 있지 않나요? 그런 편이죠?");
    const chs = parseManuscript(raw);
    expect(rhetoricalByChapter(chs).filter(r => r.count >= 2).length).toBe(1);
    expect(checkBook(raw, m, plan).byId.C13).toBe(1);
    expect(checkBook(mockManuscript(plan).replace("가짜 문단 1이에요.", "가짜 문단 1이에요. 이럴 때가 있지 않나요?"), m, plan).byId.C13).toBeUndefined();
  });
  it("지침: 되묻는 문장은 장마다 1개까지(예시로 권하지 않는다)", () => {
    expect(PAID_WRITER_SYSTEM).toContain("장마다 1개까지만");
    expect(PAID_WRITER_SYSTEM).not.toContain("처럼 묻거나");
  });
});

describe("G3 단독 · 측정-나 강한 값", () => {
  it("P4 추진 93 단독은 strongSelf — 조심할 주제에서 빠지고 작가에게 「스스로 가장 뚜렷하게 답한 결」로 간다", () => {
    const m = mats[P4], j = m.judgements.find(x => x.axisName === "추진" && x.kind === "solo")!;
    expect(j.lenses[0]).toMatchObject({ lens: "measureSelf", value: 93 });
    expect(strongSelf(j)).toBe(true);
    expect(carefulTopics(m).some(t => t.topic === "추진")).toBe(false);
    const w = JSON.stringify(buildWriterInput(m, plans[P4], { useDraft: false }).payload);
    expect(w).toContain("스스로 가장 뚜렷하게 답한 결(93%)");
    // S5-E 답 N1: 깎는 말의 예시를 고객 문장 꼴로 두지 않는다(그대로 옮겨 적힐 수 있다) — 지시형만.
    expect(PAID_WRITER_SYSTEM).toContain("단정을 피하라는 말이나 참고로만 보라는 말을 덧붙여 깎지 않는다");
    expect(PAID_WRITER_SYSTEM).not.toContain("「단정하지 않는 게 좋아요」");
  });
  it("측정이 아닌 단독 · 약한 측정 단독은 그대로 조심할 주제", () => {
    for (const m of mats) for (const j of m.judgements.filter(x => x.kind === "solo" && !strongSelf(x))) expect(carefulTopics(m).some(t => t.topic === j.axisName)).toBe(true);
  });
});

describe("답 2 · 3 · 4", () => {
  it("답 2: 카드 그림 칸에서 온 아이 그림은 C6 자녀 후보가 아니다", () => {
    const m = mats[0], plan = plans[0], jang = m.cards.find(c => c.image?.visual.includes("운동회"));
    expect(jang).toBeTruthy();
    const raw = mockManuscript(plan).replace("가짜 문단 1이에요.", "운동회 날 반 앞에 서서 응원 구호를 선창하는 아이를 떠올려 보세요.");
    expect(checkBook(raw, m, plan).flags.filter(f => f.id === "C6" && f.detail.startsWith("fact_children"))).toEqual([]);
  });
  it("답 3: 친구들 사이에서도 갈린 면은 2장 사실 줄로만 넘긴다(남 렌즈 극 없음)", () => {
    const m0 = mats[0], f = m0.measure!.facets.soc;
    const measure: MeasureReading = { ...m0.measure!, facets: { ...m0.measure!.facets, soc: { ...f, others: null, othersMissing: "friends-split", friendsSplit: true, gap: null } } };
    const plan = planComprehensive({ ...m0, measure } as PersonMaterial, dims);
    expect(plan.find(c => c.id === "measure")!.notes.join(" ")).toContain("친구들 사이에서도 갈린 면 — 사교");
  });
  it("답 4: C4 출력 한도 80K · r4 상한 $2.00", () => {
    expect(SETTINGS.C4.maxTokens).toBe(80_000);
    expect(ROUND_CAP.r4).toBe(2.0);
  });
});
