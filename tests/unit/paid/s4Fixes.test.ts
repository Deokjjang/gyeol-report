/** paid v1 S4 답(2026-11-30): E1 확실한 결과 반대 장면 거르기 · E2 조심할 주제 · E3 「없음」 문장 · 1 판정 카드 인용 · 4 같은 묶음 「부족」 빼기 · 6 r2 상한. */
import { describe, expect, it } from "vitest";
import { loadKnowledge } from "@/lib/brief/knowledge";
import { assemblePerson } from "@/lib/paid/assemble";
import { checkBook } from "@/lib/paid/check";
import { carefulTopics, contraCards, firmJudgements, planComprehensive } from "@/lib/paid/edit";
import { buildWriterInput, PAID_WRITER_SYSTEM } from "@/lib/paid/prompt";
import { STANDARD_PEOPLE } from "@/lib/paid/people";
import { writerKnowledge } from "@/lib/writer/publish";
import { mockManuscript, roundRule } from "../../../tools/paid/run";

const v = writerKnowledge().version, k = loadKnowledge();
const dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
const mats = STANDARD_PEOPLE.map(p => assemblePerson(p, "2026-11-30", v));
const plans = mats.map(m => planComprehensive(m, dims));
type W = { firm: { topic: string }[]; careful: { topic: string }[]; chapters: { n: number; cards: { id: string; avoid?: string[]; overuse?: string[]; hidden?: string; meaning?: string }[] }[] };
const win = (i: number) => buildWriterInput(mats[i], plans[i], { useDraft: false }).payload as W;

describe("E1: 확실한 결과 반대 쪽 카드", () => {
  it("확실한 결 = 일치 · 묶음 2 이상", () => mats.forEach(m => firmJudgements(m).forEach(j => { expect(j.kind).toBe("agree"); expect(j.groups).toBeGreaterThanOrEqual(2); })));
  it("반대 카드는 컨설팅 장면 없음 · 렌즈 장 과사용 없음 · avoid에 그 주제(P1 음 많음 ↔ 계획)", () => {
    const c = contraCards(mats[0]);
    expect(c.map(x => `${x.card}:${x.topic}`)).toContain("m9:계획");
    const consult = plans[0].filter(ch => ch.id.startsWith("consult-")).flatMap(ch => ch.parts.map(p => p.card));
    for (const x of c) expect(consult).not.toContain(x.card);
    const card = win(0).chapters.flatMap(ch => ch.cards).find(x => x.id === "m9")!;
    expect(card.overuse).toBeUndefined();
    expect(card.avoid).toContain("계획");
    expect(card.meaning).toBeTruthy();
  });
  it("작가 입력에 firm 목록 · 지침에 반대 장면 금지", () => {
    expect(win(0).firm.map(f => f.topic)).toEqual(expect.arrayContaining(["공감", "사교", "계획"]));
    expect(PAID_WRITER_SYSTEM).toContain("이와 반대되는 장면이나 주장은 카드에 있어도 쓰지 않는다");
  });
});

describe("E2: 조심할 주제", () => {
  it("갈림 · 한 시선만 · 측정 가운데(P1 주도 53)", () => {
    const t = carefulTopics(mats[0]);
    expect(t.some(x => x.why === "갈림")).toBe(true);
    expect(t.find(x => x.topic.startsWith("주도"))).toMatchObject({ why: "측정 가운데", dims: ["controlNeed"] });
    expect(win(0).careful.length).toBe(t.length);
  });
});

describe("E3: 「없음」 문장", () => {
  const none = (i: number) => mats[i].cards.filter(c => c.key.startsWith("paid:tenGodBalance:"));
  it("숨어 있음(P1 · P3 · P4)과 완전 없음(P2)을 나눈다 · 여섯/여덟 사람마다", () => {
    for (const [i, n] of [[0, "여덟"], [2, "여섯"], [3, "여덟"]] as const) for (const c of none(i)) {
      expect(c.meaning).toContain(`겉으로 드러난 ${n} 글자에는 없고 지장간(`);
      expect(c.meaning).toContain("조건이 맞을 때 꺼내 쓰는 힘");
      expect(c.meaning).not.toContain(n === "여섯" ? "여덟" : "여섯");
    }
    const p2 = none(1)[0];
    expect(p2.meaning).toContain("드러난 여덟 글자에 없는");
    expect(p2.meaning).not.toContain("숨어");
  });
  it("과사용 · 장면은 싣지 않는다 · 검수 통과(draft 아님)", () => { for (const i of [0, 1, 2, 3]) for (const c of none(i)) { expect(c.overuse).toEqual([]); expect(c.scenes).toEqual({}); expect(c.draft).toBeFalsy(); } });
  it("4: 같은 묶음 「부족」은 뺀다(P2 재성)", () => expect(mats[1].cards.some(c => c.key.startsWith("tenGodBalance:WEALTH:"))).toBe(false));
});

describe("1: 판정에 딸린 카드 인용", () => {
  it("교차 장에서 판정 카드 id 인용은 C2 아님 · 카드 사용 횟수에 안 셈", () => {
    const m = mats[0], plan = plans[0], cross = plan.find(c => c.id === "cross")!;
    const jc = m.judgements.find(j => j.id === cross.judgements[0])!.lenses.flatMap(l => l.cards);
    const raw = mockManuscript(plan).replace(`[j:${cross.judgements[0]}]`, `[j:${cross.judgements[0]} c:${jc.join(",")}]`);
    const r = checkBook(raw, m, plan);
    expect(r.flags.filter(f => f.id === "C2")).toEqual([]);
    expect(r.flags.filter(f => f.id === "C11" && /책|컨설팅/.test(f.detail))).toEqual([]);
  });
  it("지침 말투 · 생활 전제 후보를 잡는다", () => {
    const m = mats[0], plan = plans[0];
    const raw = mockManuscript(plan).replace("가짜 문단 1이에요.", "여기까지만 말할게요. 아파트 반상회에서 10년째 총무를 맡아요.");
    expect(checkBook(raw, m, plan).flags.some(f => f.id === "C6" && /생활 · 지침/.test(f.detail))).toBe(true);
  });
});

describe("6: r2 상한 · 구성(시작 시각)", () => {
  it("08:25 KST 전 $3.50 · 뒤 $1.50(A 4 + C4 P2만)", () => {
    expect(roundRule("r2", new Date("2026-11-29T23:10:00Z")).cap).toBe(3.5);
    const late = roundRule("r2", new Date("2026-11-29T23:30:00Z"));
    expect(late.cap).toBe(1.5);
    expect(late.allowed!("P1", "C4")).toBe(false);
    expect(late.allowed!("P2", "C4")).toBe(true);
    expect(roundRule("r1").cap).toBe(3.0);
  });
});
