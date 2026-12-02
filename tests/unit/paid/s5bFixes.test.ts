/** S5-B 답(2026-12-02) F1~F5 · run.ts 상품 갈래 — 호출 0. */
import { describe, expect, it } from "vitest";
import { loadKnowledge } from "@/lib/brief/knowledge";
import { assemblePerson } from "@/lib/paid/assemble";
import { BLOCKING_IDS, checkBook } from "@/lib/paid/check";
import { firmJudgements, SCENE_PLACE_MAX } from "@/lib/paid/edit";
import { josa, withJosa } from "@/lib/paid/josa";
import { STANDARD_PEOPLE } from "@/lib/paid/people";
import { buildProductBook, C_STAGE, parseProductSpec, specSlug } from "@/lib/paid/products/books";
import { loveBook } from "@/lib/paid/products/person";
import { annualBook, majorBook } from "@/lib/paid/products/timeline";
import { resultSheet } from "@/lib/paid/sheet";
import { contraHit, firmContra, firmOf, ganjiJosaErrors, inputChecks, koDate, repeats, timeWordHits } from "@/lib/paid/textChecks";
import { writerKnowledge } from "@/lib/writer/publish";
import { mockManuscript } from "../../../tools/paid/run";

const kv = writerKnowledge().version, AS_OF = "2026-12-02", k = loadKnowledge();
const dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
const P = (id: string) => STANDARD_PEOPLE.find(p => p.id === id)!;
const books = ["comprehensive:P4", ...C_STAGE].map(s => buildProductBook(parseProductSpec(s), AS_OF, kv, dims));

describe("F1 간지 조사(C24)", () => {
  it("조사 함수는 받침으로 고른다", () => {
    expect([josa("정", "은/는"), josa("기", "은/는"), josa("기미", "은/는"), josa("경신", "이/가"), josa("신(본기)", "은/는"), josa("유나", "으로/로"), josa("민재", "으로/로"), josa("을", "으로/로")]).toEqual(["은", "는", "는", "이", "은", "로", "로", "로"]);
    expect(josa("술", "으로/로")).toBe("로");
    expect(withJosa("경금", "은/는")).toBe("경금은");
  });
  it("판독본에서 본 틀린 꼴(「천간 정는」「지금 대운 기미은」)을 잡고, 맞는 꼴은 잡지 않는다", () => {
    expect(ganjiJosaErrors("일간에게 천간 정는 정관, 지지 미(본기)는 정인").length).toBe(1);
    expect(ganjiJosaErrors("사실: 지금 대운 기미은 끝난다").length).toBe(1);
    expect(ganjiJosaErrors("천간 정은 정관, 지지 미(본기)는 정인 · 지금 대운 기미는 · 경신이 · 지지 신(본기)은")).toEqual([]);
  });
  it("코드가 만드는 줄: 세운 「천간 정은」 · 대운 「지금 대운 기미는」 · 다음 대운 「지지 신(본기)은」", () => {
    const a = annualBook(P("P2"), 2027, AS_OF, kv), mj = majorBook(P("P4"), AS_OF, kv), p4 = assemblePerson(P("P4"), AS_OF, kv);
    expect(a.m.cards.find(c => c.key === "p5:year:2027")!.where).toContain("천간 정은 정관, 지지 미(본기)는 정인");
    expect(mj.plan.find(c => c.id === "summary")!.notes[0]).toContain("지금 대운 기미는");
    expect(p4.cards.find(c => c.key === "dayun:next:庚申")!.where).toContain("지지 신(본기)은 편재");
  });
  it("여섯 권 작가 입력의 간지 조사 0", () => { for (const b of books) expect(inputChecks(b.input.payload, firmContra(b.m)).filter(f => f.id === "C24"), b.slug).toEqual([]); });
  it("원고의 틀린 간지 조사는 C24(차단 갈래)", () => {
    const b = books[0], raw = mockManuscript(b.plan).replace("가짜 문단 1이에요.", "지금 대운 기미은 끝나 가요.");
    const r = checkBook(raw, b.m, b.plan);
    expect(r.byId.C24).toBe(1);
    expect(r.hard).toBeGreaterThanOrEqual(1);
  });
});

describe("F2 확실한 결 반대 — 뜻 문장까지 거름(C25)", () => {
  const love = loveBook(P("P2"), AS_OF, kv, dims), lb = books.find(b => b.spec.kind === "love")!;
  it("firmOf = edit.firmJudgements", () => { for (const b of books) expect(firmOf(b.m).map(j => j.id)).toEqual(firmJudgements(b.m).map(j => j.id)); });
  it("P2 m7(일지 오) 「배우자에게도 감정을 숨기지 못합니다」는 작가에게 가지 않는다(확실한 결: 감정 차분히 다룸)", () => {
    const m7 = love.m.cards.find(c => c.id === "m7")!;
    expect(m7.meaning).toContain("감정을 숨기지 못합니다");
    expect(lb.input.user).not.toContain("감정을 숨기지 못합니다");
    expect(lb.input.dropped).toEqual([{ where: "m7 뜻", topic: "감정", text: "연애는 뜨겁고 빠르게 시작되며, 배우자에게도 감정을 숨기지 못합니다." }]);
  });
  it("여섯 권 카드 글의 확실한 결 반대 0(거른 뒤)", () => { for (const b of books) expect(inputChecks(b.input.payload, firmContra(b.m)).filter(f => f.id === "C25"), b.slug).toEqual([]); });
  it("C25: 원고 주장은 잡고, 권하는 문장 · 부정 · 「겉으로 드러난 글자」는 잡지 않는다", () => {
    const fc = firmContra(lb.m);
    expect(contraHit("당신은 감정을 숨기지 못하는 사람이에요.", fc)?.fc.topic).toBe("감정");
    expect(contraHit("겉으로 드러난 글자와 숨은 글자를 다 살펴도 없어요.", fc)).toBeNull();
    const plan = firmContra(assemblePerson(P("P3"), AS_OF, kv));
    expect(contraHit("둘 다 즉흥으로 부딪치기 전에 판을 한 번 읽어요.", plan)).toBeNull();
    expect(contraHit("한도를 미리 정해 두면 이 마음이 오래 가요.", firmContra(assemblePerson(P("P1"), AS_OF, kv)))).toBeNull();
    const raw = mockManuscript(lb.plan).replace("가짜 문단 1이에요.", "당신은 감정을 숨기지 못하는 사람이에요.");
    expect(checkBook(raw, lb.m, lb.plan).byId.C25).toBe(1);
  });
});

describe("F3 상대 시간 · 분 단위 시각 · 「기준일」", () => {
  it("작가 입력(notes · 카드)에 「기준일」 · 「약 N개월」 · HH:MM이 없다 — 여섯 권", () => { for (const b of books) expect(inputChecks(b.input.payload, firmContra(b.m)).filter(f => f.id === "C6"), b.slug).toEqual([]); });
  it("본문에는 날짜까지: 대운 전환 「2027년 5월 10일」, 세운 달 「2027년 2월 4일 절입부터」 · 시각은 결과지 표에만", () => {
    const mj = books.find(b => b.spec.kind === "major")!, an = books.find(b => b.spec.kind === "annual")!;
    expect(mj.input.user).toContain("2027년 5월 10일");
    expect(an.m.cards.find(c => c.key === "p5:month:1")!.where).toMatch(/^2027년 2월 4일 절입부터 2027년 3월 6일 절입 전까지/);
    expect(an.facts.join("\n")).toContain("2027-02-04 10:46");
    expect(mj.facts.join("\n")).toContain("2027-05-10 12:10");
    expect(resultSheet(mj.m).markdown.join("\n")).not.toContain("기준일");
    expect(koDate("2027-05-10T12:10:00+09:00")).toBe("2027년 5월 10일");
  });
  it("원고 검사(C6): 「기준일로부터 약 5개월 뒤」 · 「12:10」", () => {
    expect(timeWordHits("기준일로부터 약 5개월 뒤예요.").length).toBe(1);
    expect(timeWordHits("지금 대운은 2027-05-10 12:10에 끝나요.").length).toBe(1);
    expect(timeWordHits("약 5개월 뒤예요.").length).toBe(1);
    expect(timeWordHits("2027년 5월 10일에 끝나요.")).toEqual([]);
  });
});

describe("F4 첫 장면 장소 · C23 되풀이", () => {
  it("장마다 장소 하나, 같은 장소는 책 전체 2장까지, 이웃한 장은 다른 장소 · 달 · 해 장은 여는 꼴이 장면부터일 때만 장소(H3)", () => {
    for (const b of books) {
      const tags = b.plan.map(c => c.notes.find(n => n.startsWith("첫 장면 장소: "))?.slice(9).split(" ")[0] ?? null);
      const count = new Map<string, number>(); for (const t of tags) if (t) count.set(t, (count.get(t) ?? 0) + 1);
      expect(Math.max(...count.values()), b.slug).toBeLessThanOrEqual(SCENE_PLACE_MAX);
      tags.forEach((t, i) => { if (t && i > 0) expect(t, `${b.slug} ${i}`).not.toBe(tags[i - 1]); });
      b.plan.forEach((c, i) => {
        if (/^(month|year)-/.test(c.id)) { const scene = c.notes.some(n => n.startsWith("여는 꼴: 장면부터")); expect(Boolean(tags[i]), c.id).toBe(scene); expect(c.notes.some(n => n.startsWith("첫 장면 없이")), c.id).toBe(!scene); }
        else if (c.id !== "summary") expect(tags[i], `${b.slug} ${c.id}`).not.toBeNull();
      });
    }
  });
  it("C23: r5 꼴(같은 대사 두 장 · 「연료」 3번 넘게 · 「~사람이 있어요」로 여는 문장 4번 넘게)을 후보로", () => {
    const md = ["## 1. 한 줄", "", "결론이에요.", "## 2. 가", "", "모임에서 \"여기 가자\"가 먼저 나오는 사람이 있어요. 이 마음은 연료예요.", "## 3. 나", "", "회의에서 먼저 말하는 사람이 있어요. 연료가 세요.", "## 4. 다", "", "\"여기 가자\" 하고 일어서는 장면이 있어요. 연료를 아껴요.", "## 5. 라", "", "문을 여는 일이 있어요. 연료예요.", "## 6. 마", "", "혼자 걷는 사람이 있어요."].join("\n");
    const r = repeats(md);
    expect([...(r.find(x => x.kind === "장면" && x.detail.includes("여기가자"))?.chapters ?? [])].sort()).toEqual([2, 4]);
    expect(r.find(x => x.kind === "비유" && x.detail.startsWith("「연료」"))).toBeTruthy();
    expect(r.find(x => x.kind === "여는 틀")?.detail).toContain("5번");
  });
});

describe("F5 대운 14해 표 2027 칸", () => {
  it("전환 해는 「기미 → 경신(5월)」 — 다른 해는 그 해 대운 하나", () => {
    const mj = majorBook(P("P4"), AS_OF, kv);
    expect(mj.table.find(r => r.해 === "2027")!.대운).toBe("기미 → 경신(5월)");
    expect(mj.table.find(r => r.해 === "2026")!.대운).toBe("기미");
    expect(mj.table.find(r => r.해 === "2028")!.대운).toBe("경신");
    expect(mj.facts.join("\n")).toContain("| 2027 | 정미 |");
  });
});

describe("run.ts 상품 갈래", () => {
  it("명세 글 → 명세 · 이름", () => {
    expect(C_STAGE.map(s => specSlug(parseProductSpec(s)))).toEqual(["career-P1", "love-P2", "compat-love-P1xP2-A", "annual-P2-2027", "major-P4"]);
    expect(() => parseProductSpec("annual:P2")).toThrow();
    expect(() => parseProductSpec("compat-love:P1:P9:A")).toThrow();
  });
  it("C 다섯 권: 출력 한도(세운 · 대운 64K — S5-C2 답 3-4) · 가짜 원고 차단 갈래 0", () => {
    const c = books.slice(1);
    expect(c.map(b => b.maxTokens)).toEqual([80_000, 80_000, 80_000, 64_000, 64_000]);
    for (const b of c) { const r = checkBook(mockManuscript(b.plan), b.m, b.plan); expect({ s: b.slug, hard: r.hard, flags: r.flags.map(f => f.id) }).toEqual({ s: b.slug, hard: 0, flags: [] }); }
  });
  it("차단 갈래 = C8 · C14 · C21 · C24 · C25", () => expect(BLOCKING_IDS).toEqual(["C8", "C14", "C21", "C24", "C25"]));
  it("S5-C: 궁합 사실 표 합계 줄은 점수 띠 이름(「[object Object]」 아님)", () => { const b = books.find(x => x.spec.kind === "compat")!; expect(b.facts.join("\n")).toContain("| **합계** | **74** | 100 | 끌림과 보완이 있는 사이 |"); expect(b.facts.join("\n")).not.toContain("[object"); });
  it("S5-C: 궁합 C8 %는 상대 스냅샷 값도 입력이다(민재 공감 33% · 확인 33%) — 둘 다 없는 값만 걸린다", () => {
    const b = books.find(x => x.spec.kind === "compat")!;
    const ok = mockManuscript(b.plan).replace("가짜 문단 1이에요.", "민재님은 33%로, 먼저 해결 방법을 찾는 쪽으로 답했어요.");
    expect(checkBook(ok, b.m, b.plan).byId.C8 ?? 0).toBe(0);
    const bad = mockManuscript(b.plan).replace("가짜 문단 1이에요.", "민재님은 99%로 답했어요.");
    expect(checkBook(bad, b.m, b.plan).byId.C8).toBe(1);
  });
});
