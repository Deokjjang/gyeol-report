/** S5-C2 답(2026-12-02) H1~H6 · 검사 오탐 셋(C15 · C23 · C6) · 64K — 호출 0. 엔진 값은 그대로, 글에 넘기는 재료만 본다. */
import { describe, expect, it } from "vitest";
import { loadKnowledge } from "@/lib/brief/knowledge";
import { checkBook } from "@/lib/paid/check";
import { TIME_OPENERS } from "@/lib/paid/edit";
import { buildProductBook, MAX_TOKENS, parseProductSpec } from "@/lib/paid/products/books";
import { BASIS_WORD, DELEGATE, firstToSecond, GENERIC_TIP, PREV_FRAME, REL_VALUE, repeats, samePhrases } from "@/lib/paid/textChecks";
import { loadZiweiKnowledge } from "@/lib/ziwei/knowledge";
import { writerKnowledge } from "@/lib/writer/publish";
import { mockManuscript } from "../../../tools/paid/run";

const kv = writerKnowledge().version, AS_OF = "2026-12-02", k = loadKnowledge();
const dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
const B = (s: string) => buildProductBook(parseProductSpec(s), AS_OF, kv, dims);
const annual = B("annual:P2:2027"), major = B("major:P4"), annualNoTime = B("annual:P3:2027");
const units = (b: ReturnType<typeof B>) => b.plan.filter(p => /^(month|year)-/.test(p.id)).map(p => ({ p, c: b.m.cards.find(c => c.id === p.parts[0].card)! }));
const linesOf = (c: { basis: Record<string, unknown> }) => (c.basis.lines as string[]) ?? [];
const payloadCard = (b: ReturnType<typeof B>, id: string) => (b.input.payload as { chapters: { cards: { id: string; lines?: string[]; meaning?: string; good?: string[] }[] }[] }).chapters.flatMap(ch => ch.cards).find(c => c.id === id);

describe("H1 달 · 해 재료(원국 관계 · 측정 결 · 대운 겹침 · 그림)", () => {
  it("세운 13달 · 대운 14해 모두 lines가 작가 입력에 간다 — 원국 관계 2줄까지(S5-C3 답 2-2: 자리 · 관계 이름만), 그림 한 문장", () => {
    for (const b of [annual, major]) for (const { c } of units(b)) {
      const ls = linesOf(c), rel = ls.filter(l => l.startsWith("원국 관계:"));
      expect(rel.length, c.name).toBeLessThanOrEqual(2);
      for (const l of rel) expect(l).toMatch(/^원국 관계: (연주|월주|일주|시주)(·(연주|월주|일주|시주))* · (천간합|육합|삼합|방합|충|천간충|형|해|파|원진)$/);
      expect(ls.filter(l => l.startsWith("그림")).length).toBeLessThanOrEqual(1);
      for (const l of ls.filter(x => x.startsWith("그림"))) expect(l.replace(/^그림\([^)]*\): /, "").split(/(?<=[.!?])\s+/).length).toBe(1);
      expect(payloadCard(b, c.id)?.lines, c.name).toEqual(ls);
    }
    expect(units(annual).every(u => linesOf(u.c).some(l => l.startsWith("원국 관계:")))).toBe(true);
    expect(units(annual).every(u => linesOf(u.c).some(l => l.startsWith("측정 결:")))).toBe(true);
    expect(units(major).every(u => linesOf(u.c).some(l => l.startsWith("측정 결:")))).toBe(true);
  });
  it("원국 관계는 일주 · 월주의 충 · 합 · 형이 있으면 그것부터(4월 갑진 = 월주와 충, 12월 임자 = 일주와 충)", () => {
    const apr = units(annual).find(u => u.p.title.startsWith("4월"))!, dec = units(annual).find(u => u.p.title.startsWith("12월"))!;
    expect(linesOf(apr.c)[0]).toBe("원국 관계: 월주 · 충");
    expect(linesOf(dec.c)[0]).toBe("원국 관계: 일주 · 충");
  });
  it("측정 결: 십성 묶음의 측정 면 가운데 뚜렷한 극(가운데 41~59 뺌) — 민재 겁재 달 = 추진(87) · S5-E 답 N5(v4): 주도 40은 이제 극", () => {
    const jan = units(annual).find(u => u.p.title.startsWith("1월"))!;
    // S5-C3 답 2-2: 측정 사실로만(「계획 87%(계획대로)」) — % 는 측정 결 줄에만.
    expect(linesOf(jan.c).find(l => l.startsWith("측정 결:"))).toBe("측정 결: 추진 87%(끝까지 밀어붙임)");
    // v4: 40 이하는 − — 민재 주도 40이 11월(겁재) 측정 결에 처음 나온다. 얻기 · 섬세 · 회복 · 풍자(가운데)는 여전히 없다.
    expect(linesOf(units(annual).find(u => u.p.title.startsWith("11월"))!.c).find(l => l.startsWith("측정 결:"))).toBe("측정 결: 주도 40%(뒤에서 받쳐 줌)");
    for (const { c } of units(annual)) expect(linesOf(c).join(" ")).not.toMatch(/얻기|섬세|회복|풍자/);
    for (const b of [annual, major]) for (const { c } of units(b)) expect(linesOf(c).filter(l => !l.startsWith("측정 결:")).join(" ")).not.toMatch(/\d+%/);
  });
  it("대운 겹침: 같은 십성일 때만 · 전환 해(2027 경신)는 전환 줄", () => {
    const withDy = units(annual).filter(u => linesOf(u.c).some(l => l.startsWith("대운 겹침:"))).map(u => u.p.title.split(" ")[0]);
    expect(withDy).toEqual(["5월", "6월", "8월", "10월"]);
    const y27 = units(major).find(u => u.p.id === "year-2027")!;
    expect(linesOf(y27.c)).toContain("대운 겹침: 대운 전환 해 — 2027년 5월 10일에 기미 대운이 끝나고 경신 대운이 시작한다");
    expect(units(major).filter(u => linesOf(u.c).some(l => l.startsWith("대운 겹침:"))).map(u => u.p.id)).toEqual(["year-2027", "year-2028", "year-2030"]);
  });
  it("시간 모름(P3): 시주 관계 줄 · 자미 유년 카드 없음", () => {
    for (const { c } of units(annualNoTime)) expect(linesOf(c).join(" ")).not.toContain("시주");
    expect(annualNoTime.m.cards.some(c => c.lens === "ziwei")).toBe(false);
  });
});

describe("H2 같은 십성 되풀이", () => {
  it("천간 십성이 두 번째인 달 · 해는 십성 풀이 글 없이, notes에 피할 문장", () => {
    const rep = (b: ReturnType<typeof B>) => units(b).filter(u => u.c.basis.repeatOf).map(u => `${u.p.title.split(" ")[0]}←${String(u.c.basis.repeatOf)}`);
    expect(rep(annual)).toEqual(["11월←1월", "12월←2월", "2028년←3월"]);
    expect(rep(major)).toEqual(["2033←2023년", "2034←2024년", "2035←2025년", "2036←2026년"]);
    for (const b of [annual, major]) for (const { p, c } of units(b)) {
      if (c.basis.repeatOf) { expect(c.meaning).toBe(""); expect(p.notes.some(n => n.startsWith("같은 십성:") && n.includes(String(c.basis.repeatText)))).toBe(true); }
      else expect(c.meaning.length, c.name).toBeGreaterThan(0);
    }
  });
  it("samePhrases(C29): 날짜 · 십성 사실 문장은 빼고 8자 이상 같은 구절을 잡는다", () => {
    const r = samePhrases([{ n: 7, text: "2027년 3월 6일 절입부터 4월 5일 절입 전까지가 계묘월이에요. 천간은 상관, 지지 본기는 정재예요. 말이 빠르고 날카로워져요." }, { n: 17, text: "2028년 1월 6일 절입부터 2월 4일 절입 전까지가 계축월이에요. 천간은 상관, 지지 본기는 정인이에요. 앞달과 달리 말이 빠르고 날카로워져요." }]);
    expect(r.map(x => x.phrase)).toEqual(["말이빠르고날카로워져요"]);
  });
});

describe("H3 여는 꼴", () => {
  it("달 · 해마다 다섯 가지 가운데 그 장 재료가 있는 꼴, 이웃한 장은 다르고, 장면부터일 때만 장소", () => {
    for (const b of [annual, major]) {
      const op = b.plan.map(c => c.notes.find(n => n.startsWith("여는 꼴: "))?.slice(6).split(" — ")[0] ?? null);
      b.plan.forEach((c, i) => {
        if (!/^(month|year)-/.test(c.id)) return;
        expect(Object.keys(TIME_OPENERS)).toContain(op[i]);
        expect(c.openers).toContain(op[i]);
        if (op[i - 1]) expect(op[i], `${b.slug} ${c.id}`).not.toBe(op[i - 1]);
        expect(c.notes.some(n => n.startsWith("첫 장면 장소:"))).toBe(op[i] === "장면부터");
      });
      const used = new Set(units(b).map(u => op[b.plan.indexOf(u.p)]));
      expect(used.size).toBe(5);
    }
  });
  it("C23에 「앞달 / 앞 해」로 여는 문장 — 책 전체 2번 넘게", () => {
    expect(PREV_FRAME.test("앞달이 조용했다면 이달은 달라요.")).toBe(true);
    expect(PREV_FRAME.test("앞 해의 정리와 달리 이 해는 넓혀요.")).toBe(true);
    expect(PREV_FRAME.test("이달은 앞달과 달라요.")).toBe(false);
    const md = ["## 1. 한 줄", "", "결론.", "## 2. 1월", "", "앞달이 조용했다면 이달은 달라요.", "## 3. 2월", "", "앞달의 차분함과 달리 바빠요.", "## 4. 3월", "", "지난달보다 말이 늘어요."].join("\n");
    expect(repeats(md).find(x => x.kind === "여는 틀")?.detail).toContain("3번");
  });
  it("지침에서 「앞달과 달라지는 점을 쓴다」를 뺐다 · 목표 글자 수 없음(H6)", () => {
    for (const b of [annual, major]) { expect(b.input.system).not.toContain("달라지는 점을 쓴다"); expect(b.input.system).not.toMatch(/\d{3,}자/); }
  });
});

describe("H4 자미 대한 · 유년 뜻 줄", () => {
  const zk = loadZiweiKnowledge();
  it("궁 뜻 줄 1 + 사화 → 궁 줄 4(검수된 v5 궁 · 사화 한 줄 그대로)", () => {
    for (const b of [annual, major]) for (const c of b.m.cards.filter(x => x.lens === "ziwei")) {
      const ls = linesOf(c);
      expect(ls.length).toBe(5);
      expect(ls[0]).toMatch(/^궁 뜻: /);
      for (const l of ls.slice(1)) expect(l).toMatch(/^사화 → 궁: 화(록|권|과|기) .+ → .+궁 — 궁 뜻 .+ × 사화 뜻 화(록|권|과|기)\((순조 · 재물|힘 · 주도|이름 · 평판|마음이 묶임 · 공들임) — .+\)$/);
      expect(ls.join(" ")).toContain(zk.mutagens.get("gi")!.oneLiner);
      expect(payloadCard(b, c.id)?.lines).toEqual(ls.map(l => firstToSecond(l))); // P2-D 답 1장 1: 작가 입력은 1인칭 → 「당신」
    }
    expect(major.plan.find(p => p.id === "ziwei")!.notes.join(" ")).not.toContain("글감은 없다");
  });
  it("C30: 해석을 독자에게 넘기는 말", () => {
    expect(DELEGATE.test("궁 이름을 하나씩 짚으며 내 삶의 어느 자리에 해당하는지 스스로 대 보는 게 가장 좋은 방법이에요.")).toBe(true);
    expect(DELEGATE.test("스스로 답한 추진이 높아요.")).toBe(false);
    const raw = mockManuscript(major.plan).replace("가짜 문단 1이에요.", "어느 칸에 해당하는지 스스로 짚어 보세요.");
    expect(checkBook(raw, major.m, major.plan).byId.C30).toBe(1);
  });
});

describe("H5 해 볼 것 · 생활 팁", () => {
  it("달 카드에 v5 월 행동 문장(누구에게나 맞는 팁)을 넘기지 않는다 · 질문에 근거 잇기", () => {
    for (const { p, c } of units(annual)) { expect(c.good).toEqual([]); expect(p.questions.join(" ")).toContain("같은 절 안에서 이어 쓴다"); }
  });
  it("C31: 근거 말 없는 생활 팁이 책 전체 2개 넘게면 후보", () => {
    expect(GENERIC_TIP.test("평소보다 30분 일찍 잠자리에 드는 날을 하루씩 늘려 보세요.") && !BASIS_WORD.test("평소보다 30분 일찍 잠자리에 드는 날을 하루씩 늘려 보세요.")).toBe(true);
    expect(BASIS_WORD.test("월주와 충이 걸린 달이니 저녁에 산책하며 일터 일을 정리해 보세요.")).toBe(true);
    const tips = ["점심시간 15분은 밖으로 나가 햇볕을 보며 걸어 보세요.", "평소보다 30분 일찍 잠자리에 드는 날을 늘려 보세요.", "동네 산책길을 하루 걸어 보세요."];
    let raw = mockManuscript(annual.plan);
    const months = annual.plan.filter(p => p.id.startsWith("month-"));
    tips.forEach((t, i) => { raw = raw.replace(new RegExp(`(## ${months[i].n}\\. [^\\n]+\\n\\n### 가짜 소제목\\n)가짜 문단 1이에요\\.`), `$1${t}`); });
    expect(checkBook(raw, annual.m, annual.plan).byId.C31).toBe(3);
  });
  it("C32: 합 · 충을 좋다 · 나쁘다로 · 성격 근거로", () => {
    expect(REL_VALUE.test("충이 들어서 나쁜 달이에요.")).toBe(true);
    expect(REL_VALUE.test("삼합이 있어 성격이 원만해요.")).toBe(true);
    expect(REL_VALUE.test("월주와 충이 걸려 일터 쪽이 흔들리기 쉬워요.")).toBe(false);
  });
});

describe("검사 오탐 셋(S5-C2 답 3-2)", () => {
  it("C15: 시기 책 고정 문구 「두 체계가 같은 곳을 가리키는 해」는 출처 수 말이 아니다", () => {
    const raw = mockManuscript(annual.plan).replace("가짜 문단 1이에요.", "2027년은 두 체계가 같은 곳을 가리키는 해예요.");
    expect(checkBook(raw, annual.m, annual.plan).byId.C15 ?? 0).toBe(0);
    const comp = B("comprehensive:P4"), raw2 = mockManuscript(comp.plan).replace("가짜 문단 1이에요.", "두 체계가 같은 쪽을 가리켜요.");
    expect(checkBook(raw2, comp.m, comp.plan).byId.C15).toBe(1);
  });
  it("C6: 「해 볼 것은 하나예요」만으로는 걸리지 않는다(다른 내부 말은 그대로)", () => {
    expect(checkBook(mockManuscript(major.plan).replace("가짜 문단 1이에요.", "이번 달 해 볼 것은 하나예요."), major.m, major.plan).byId.C6 ?? 0).toBe(0);
    expect(checkBook(mockManuscript(major.plan).replace("가짜 문단 1이에요.", "이 장의 처방은 하나예요."), major.m, major.plan).byId.C6 ?? 0).toBeGreaterThan(0);
  });
  it("C23: 달 장 첫 문장이 날짜 · 십성 사실이면 여는 장면 문구로 세지 않는다", () => {
    const md = ["## 1. 한 줄", "", "결론.", "## 2. 1월", "", "2027년 1월 5일 절입부터 2월 4일 절입 전까지가 신축월이에요. 고요한 저녁이 길어요.", "## 3. 2월", "", "2027년 2월 4일 절입부터 3월 6일 절입 전까지가 임인월이에요. 아침 햇살이 빨라요."].join("\n");
    expect(repeats(md).filter(x => x.kind === "장면")).toEqual([]);
  });
});

describe("64K · c3 상한", () => {
  it("세운 · 대운 출력 한도 64K — 두 권 최악 합이 c3 상한 $1.40 안", async () => {
    expect([MAX_TOKENS.annual, MAX_TOKENS.major]).toEqual([64_000, 64_000]);
    const { worstCost } = await import("../../../tools/llm/budget");
    const { SETTINGS } = await import("@/lib/paid/book");
    const w = [annual, major].reduce((a, b) => a + worstCost({ provider: "anthropic", model: SETTINGS.C4.model, system: b.input.system, user: b.input.user, maxOutputTokens: b.maxTokens }), 0);
    expect(w).toBeLessThanOrEqual(1.4);
    const { ROUND_CAP } = await import("../../../tools/paid/run");
    expect(ROUND_CAP.c3).toBe(1.4);
  });
});
