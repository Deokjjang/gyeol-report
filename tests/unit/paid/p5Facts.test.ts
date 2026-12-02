/** S5-A(S4-r4 답 3장 A): 코드가 만드는 사실 부분(결과지 · 12달 표 · 14해 표 · 궁합 점수 · 방향 줄 · 대운 전환)을 엔진 값과 대조 · P5 상품 편집 흐름. */
import { describe, expect, it } from "vitest";
import { loadKnowledge } from "@/lib/brief/knowledge";
import { computeCompatScore } from "@/lib/compat/score";
import { calculateCustomerDayun } from "@/lib/saju/customerDayun";
import { getAnnualPillar, getMonthlyPillars } from "@/lib/saju/detections/timeline";
import { HIDDEN_STEMS } from "@/lib/saju/constants";
import { getTenGod } from "@/lib/saju/tenGods";
import type { EarthlyBranch, HeavenlyStem } from "@/lib/saju/types";
import { annualFlow } from "@/lib/ziwei/horoscope";
import { assemblePerson } from "@/lib/paid/assemble";
import { checkBook } from "@/lib/paid/check";
import { JUDGEMENT_CONSULT_MAX } from "@/lib/paid/edit";
import { judgementCardIds } from "@/lib/paid/judgeWords";
import { STANDARD_PEOPLE } from "@/lib/paid/people";
import { compatBook } from "@/lib/paid/products/compat";
import { CHILD_GROUP, SPOUSE_GROUP, careerBook, loveBook } from "@/lib/paid/products/person";
import { annualBook, majorBook } from "@/lib/paid/products/timeline";
import { cycleSpan, cycleSpanSheet, dayunOf, resultSheet } from "@/lib/paid/sheet";
import { writerKnowledge } from "@/lib/writer/publish";
import { mockManuscript } from "../../../tools/paid/run";

const kv = writerKnowledge().version, k = loadKnowledge(), AS_OF = "2026-12-02";
const dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
const P = (id: string) => STANDARD_PEOPLE.find(p => p.id === id)!;
const TG = { 比肩: "비견", 劫財: "겁재", 食神: "식신", 傷官: "상관", 偏財: "편재", 正財: "정재", 偏官: "편관", 正官: "정관", 偏印: "편인", 正印: "정인" } as Record<string, string>;
const mainTG = (dm: HeavenlyStem, br: string) => TG[getTenGod(dm, HIDDEN_STEMS[br as EarthlyBranch].find(h => h.kind === "MAIN")!.stem as HeavenlyStem)];

describe("결과지 = 엔진", () => {
  it("오행 수 · 대운 목록 · 지금 대운(전환 시각 기준)", () => {
    for (const p of STANDARD_PEOPLE) {
      const m = assemblePerson(p, AS_OF, kv), md = resultSheet(m).markdown.join("\n"), v = m.saju.elements.visible as Record<string, number>;
      expect(md).toContain(`오행 목 ${v.WOOD} · 화 ${v.FIRE} · 토 ${v.EARTH} · 금 ${v.METAL} · 수 ${v.WATER}`);
      const dy = dayunOf(m, AS_OF);
      expect(dy.ok).toBe(true);
      if (!dy.ok) continue;
      // S5-E 답 N4: 기간은 실제 전환 연 · 월(엔진 startKst) — 끝은 다음 대운의 전환. P2-A 답 8 ②: 시간 모름이면 연도만 + 표 아래 한 줄.
      dy.cycles.forEach((c, i) => {
        const ym = (x: (typeof dy.cycles)[number]) => (x.startKst ?? x.startRange!.earliestKst).slice(0, 7).replace("-", ".");
        const y = (x: (typeof dy.cycles)[number]) => (x.startKst ?? x.startRange!.earliestKst).slice(0, 4);
        expect(md).toContain(`${c.ganji} ${c.startKst ? ym(c) : y(c)}`);
        if (dy.cycles[i + 1]) expect(md).toContain(`${c.ganji} ${cycleSpanSheet(dy.cycles, c)}`);
        if (dy.cycles[i + 1] && c.startKst) expect(cycleSpan(dy.cycles, c)).toBe(`${ym(c)}~${ym(dy.cycles[i + 1])}`);
        if (dy.cycles[i + 1] && !c.startKst) expect(cycleSpanSheet(dy.cycles, c)).toBe(`${y(c)}~${y(dy.cycles[i + 1])}`);
      });
      expect(md.includes("태어난 시간을 몰라 대운이 바뀌는 달은")).toBe(dy.cycles.some(c => !c.startKst));
      expect(md).not.toMatch(/\d{4}\.\d{2}–\d{2}/);
      const at = Date.parse(`${AS_OF}T12:00:00+09:00`);
      const cur = [...dy.cycles].reverse().find(c => Date.parse(c.startKst ?? c.startRange!.latestKst) <= at)!;
      expect(md).toContain(`${cur.ganji} ${cycleSpanSheet(dy.cycles, cur)}(지금)`);
      expect(md).not.toMatch(new RegExp(`${cur.ganji} ${cur.startYear}~${cur.endYear}\\b`));
    }
  });
  it("대운 목록은 운영 엔진(calculateCustomerDayun)과 같다(국내 출생 P1)", () => {
    const m = assemblePerson(P("P1"), AS_OF, kv), r = calculateCustomerDayun({ birthDate: m.time.solarDate, birthTime: m.time.input.time!, birthTimeUnknown: false, gender: "FEMALE" } as never);
    const dy = dayunOf(m, AS_OF);
    expect(r.ok && dy.ok).toBe(true);
    if (r.ok && dy.ok) expect(dy.cycles.map(c => [c.ganji, c.startKst])).toEqual(r.value.cycles.map(c => [c.ganji, c.startSolarKst]));
  });
});

describe("세운 12달 표 = 엔진", () => {
  const b = annualBook(P("P2"), 2027, AS_OF, kv), dm = b.m.saju.dayMaster as HeavenlyStem;
  it("해 카드 = getAnnualPillar(2027) 정미, 십성 = getTenGod", () => {
    const y = b.m.cards.find(c => c.key === "p5:year:2027")!, yp = getAnnualPillar(2027);
    expect(`${yp.stem}${yp.branch}`).toBe("丁未");
    expect(y.basis.ganji).toBe("丁未");
    expect(TG[String(y.basis.tenGod)]).toBe(TG[getTenGod(dm, yp.stem as HeavenlyStem)]);
  });
  it("1월(다리) + 12 절월: 시작 시각 · 월주 · 천간/지지 본기 십성", () => {
    const months = [getMonthlyPillars(2026)[11], ...getMonthlyPillars(2027)];
    expect(b.table.length).toBe(13);
    months.forEach((mm, i) => {
      const row = b.table[i];
      expect(row.시작).toBe(mm.startKst.slice(0, 16).replace("T", " "));
      expect(row.천간).toBe(TG[getTenGod(dm, mm.pillar.stem as HeavenlyStem)]);
      expect(row.지지).toBe(mainTG(dm, mm.pillar.branch));
    });
  });
  it("자미 유년 카드 = annualFlow(명반, 2027)", () => {
    const z = b.m.cards.find(c => c.key === "p5:zwyear:2027")!, f = annualFlow(b.m.ziwei!, 2027);
    expect(z.basis.lifePalace).toBe(f.lifePalace);
  });
});

describe("대운 14해 표 = 엔진", () => {
  const b = majorBook(P("P4"), AS_OF, kv), dm = b.m.saju.dayMaster as HeavenlyStem;
  it("올해 −3 ~ +10(2023~2036) · 세운 · 십성 · 대운", () => {
    expect(b.table.map(r => Number(r.해))).toEqual(Array.from({ length: 14 }, (_, i) => 2023 + i));
    const dy = dayunOf(b.m, AS_OF);
    if (!dy.ok) throw new Error("dayun");
    for (const r of b.table) {
      const p = getAnnualPillar(Number(r.해));
      expect(r.천간).toBe(TG[getTenGod(dm, p.stem as HeavenlyStem)]);
      expect(r.지지).toBe(mainTG(dm, p.branch));
      const cyc = dy.cycles.find(c => c.startYear <= Number(r.해) && Number(r.해) <= c.endYear);
      expect(Boolean(cyc)).toBe(r.대운 !== "—");
    }
  });
  it("대운 전환: P4 기미 → 경신은 2027-05-10 12:10(엔진) — 표 · 사실 줄 · 다음 대운 장", () => {
    expect(b.table.find(r => r.해 === "2027")!.전환).toBe("경신 시작");
    expect(b.facts.join(" ")).toContain("2027-05-10 12:10");
    expect(b.plan.some(c => c.id === "dayun-next")).toBe(true);
  });
});

describe("궁합 점수 · 방향 줄 = 엔진", () => {
  for (const receiver of ["A", "B"] as const) it(`받는 사람 ${receiver}: 점수 · 항목 = computeCompatScore, 「나에게 상대는」 = getTenGod(나 일간, 상대 일간)`, () => {
    const b = compatBook(P("P1"), P("P2"), receiver, "love", AS_OF, kv);
    const a = assemblePerson(P("P1"), AS_OF, kv), bb = assemblePerson(P("P2"), AS_OF, kv);
    const s = computeCompatScore("love", { saju: a.saju, name: "유나", mbti: "ENFP", gender: "FEMALE" }, { saju: bb.saju, name: "민재", mbti: "ISTJ", gender: "MALE" });
    const score = b.m.cards.find(c => c.key === "compat:score")!;
    expect(score.name).toContain(`${s.total}점`);
    for (const i of s.items) expect(score.where).toContain(`${i.name} ${i.points}/${i.max}`);
    const [me, other] = receiver === "A" ? [a, bb] : [bb, a];
    const tg = getTenGod(me.saju.dayMaster as HeavenlyStem, other.saju.dayMaster as HeavenlyStem);
    expect(b.m.cards.find(c => c.key === "compat:direction:me")!.name).toContain(TG[tg]);
  });
  it("두 방향: 점수 같고 방향 줄 · MBTI 조합 줄은 다르다", () => {
    const x = compatBook(P("P1"), P("P2"), "A", "love", AS_OF, kv), y = compatBook(P("P1"), P("P2"), "B", "love", AS_OF, kv);
    const g = (b: typeof x, key: string) => b.m.cards.find(c => c.key.startsWith(key))!;
    expect(g(x, "compat:score").name).toBe(g(y, "compat:score").name);
    expect(g(x, "compat:direction:me").where).not.toBe(g(y, "compat:direction:me").where);
    expect(g(x, "compat:mbti:").meaning).not.toBe(g(y, "compat:mbti:").meaning);
  });
});

describe("연애: 배우자 별 · 자녀 별은 성별로", () => {
  it("P2(남): 배우자 별 = 재성(없음), 자녀 별 = 관성 · P1(여): 배우자 별 = 관성, 자녀 별 = 식상", () => {
    expect([SPOUSE_GROUP("MALE"), CHILD_GROUP("MALE"), SPOUSE_GROUP("FEMALE"), CHILD_GROUP("FEMALE")]).toEqual(["WEALTH", "OFFICER", "OFFICER", "OUTPUT"]);
    const b = loveBook(P("P2"), AS_OF, kv, dims);
    expect(b.m.cards.find(c => c.key === "p5:spouseStatus")!.name).toBe("배우자 별(남성 명조 — 재성): 재성 없음");
    expect(b.m.cards.find(c => c.key === "p5:childStatus")!.name).toContain("관성");
    expect(b.plan.find(c => c.id === "consult-child")!.parts.length).toBeGreaterThan(0);
  });
});

describe("P5 편집 흐름", () => {
  const books = [careerBook(P("P1"), AS_OF, kv, dims), loveBook(P("P2"), AS_OF, kv, dims), compatBook(P("P1"), P("P2"), "A", "love", AS_OF, kv), annualBook(P("P2"), 2027, AS_OF, kv), majorBook(P("P4"), AS_OF, kv)];
  it("가짜 원고(받은 id만 인용) 검사 후보 0 — 다섯 상품", () => { for (const b of books) expect({ p: b.product, flags: checkBook(mockManuscript(b.plan), b.m, b.plan).flags }).toEqual({ p: b.product, flags: [] }); });
  it("G1: 커리어 · 연애도 판정 · 그 판정 카드 컨설팅 2곳까지", () => {
    for (const b of books.slice(0, 2)) {
      const ids = new Set(b.plan.flatMap(c => c.judgements)), shown = b.m.judgements.filter(j => ids.has(j.id));
      for (const j of shown) { const own = new Set(judgementCardIds(j, shown)); expect(b.plan.filter(c => c.id.startsWith("consult-") && (c.judgements.includes(j.id) || c.parts.some(p => own.has(p.card)))).length).toBeLessThanOrEqual(JUDGEMENT_CONSULT_MAX); }
    }
  });
  it("커리어 판정 축은 일 · 돈 · 공부 영역 · 연애는 사랑 · 결혼 · 관계 영역", () => {
    for (const j of books[0].m.judgements) if (j.axis.startsWith("dim:")) expect((dims.get(j.axis.slice(4)) ?? []).some(d => ["work", "money", "study"].includes(d))).toBe(true);
    for (const j of books[1].m.judgements) if (j.axis.startsWith("dim:")) expect((dims.get(j.axis.slice(4)) ?? []).some(d => ["love", "marriage", "relationships"].includes(d))).toBe(true);
  });
});
