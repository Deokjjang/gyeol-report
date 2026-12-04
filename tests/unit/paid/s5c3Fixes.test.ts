/** S5-C3 답(2026-12-02) 다듬기 · 지도 경계(REDESIGN-03 2.2 — S5-E 답 N5로 v4 구간) — 호출 0. 엔진 값은 그대로, 글에 넘기는 재료 · 지침 · 검사만 본다. */
import { describe, expect, it } from "vitest";
import { loadKnowledge } from "@/lib/brief/knowledge";
import { SETTINGS } from "@/lib/paid/book";
import { mapDrafts } from "@/lib/paid/cards/build";
import { checkBook } from "@/lib/paid/check";
import { TIME_OPENERS } from "@/lib/paid/edit";
import type { MeasureReading } from "@/lib/paid/measure/read";
import { poleOf } from "@/lib/paid/measure/read";
import { FACET_IDS, type FacetId } from "@/lib/paid/measure/snapshot";
import { buildProductBook, parseProductSpec } from "@/lib/paid/products/books";
import { fixKeywords } from "@/lib/paid/review";
import { C22_OK, limitCounts, REL_NEGATED, REL_VALUE, tryLinked } from "@/lib/paid/textChecks";
import { writerKnowledge } from "@/lib/writer/publish";
import { worstCost } from "../../../tools/llm/budget";
import { mockManuscript, ROUND_CAP } from "../../../tools/paid/run";

const kv = writerKnowledge().version, AS_OF = "2026-12-02", k = loadKnowledge();
const dims = new Map(k.ontology.dimensions.map(d => [d.id, d.domains as readonly string[]]));
// P3-8: S5-C3 규칙(세운 · 대운 덧붙임 횟수 줄 포함)은 v13 판의 기록 — 상품 입구 기본(v15)이 아니라 v13을 직접 준다.
const B = (s: string) => buildProductBook(parseProductSpec(s), AS_OF, kv, dims, undefined, "v13");
const annual = B("annual:P2:2027"), major = B("major:P4");
const units = (b: ReturnType<typeof B>) => b.plan.filter(p => /^(month|year)-/.test(p.id)).map(p => ({ p, c: b.m.cards.find(c => c.id === p.parts[0].card)! }));
const linesOf = (c: { basis: Record<string, unknown> }) => (c.basis.lines as string[]) ?? [];
type PCard = { id: string; name?: string; where?: string; meaning?: string; lines?: string[]; brief?: string; good?: string[] };
const payloadChapters = (b: ReturnType<typeof B>) => (b.input.payload as { chapters: { n: number; cards: PCard[] }[] }).chapters;

describe("2-2 뜻 줄: 「월주 · 충」 + 영역 하나 · 측정 결 사실 · 대운 겹침 사실", () => {
  const AREA: Record<string, readonly string[]> = { 재성: ["돈", "일터"], 관성: ["일터", "윗사람"], 식상: ["표현", "후배"], 인성: ["배움", "윗사람"], 비겁: ["동료", "친구"] }; // S5-E 답 3: 비겁 영역에서 형제를 뺀다
  it("달 · 해마다 영역 줄 하나 — 천간 십성 묶음의 후보(답 표)에서, 이웃한 달 · 해는 다른 영역", () => {
    for (const b of [annual, major]) {
      const areas = units(b).map(({ c }) => { const ls = linesOf(c).filter(l => l.startsWith("영역: ")); expect(ls.length, c.name).toBe(1); const m = /^영역: (\S+)\(이 (달|해) 천간 \S+ · (\S+)\)$/.exec(ls[0])!; expect(AREA[m[3]]).toContain(m[1]); return m[1]; });
      for (let i = 1; i < areas.length; i++) expect(areas[i], `${b.title} ${i}`).not.toBe(areas[i - 1]);
    }
  });
  it("영역은 원국 관계 자리의 궁위 뜻에 든 말을 먼저(4월 갑진 편재 · 월주 충 → 일터) · S5-E 답 3: 1월 신축 겁재 · 월주 형은 형제 대신 동료", () => {
    const at = (t: string) => linesOf(units(annual).find(u => u.p.title.startsWith(t))!.c).find(l => l.startsWith("영역: "));
    expect(at("4월")).toBe("영역: 일터(이 달 천간 편재 · 재성)");
    expect(at("1월")).toBe("영역: 동료(이 달 천간 겁재 · 비겁)");
    for (const b of [annual, major]) for (const { c } of units(b)) expect(linesOf(c).join(" "), c.name).not.toContain("형제");
  });
  it("줄에 궁위 뜻 · 관계 뜻 · 「뚜렷」 · 「10년 흐름」이 없다 — 궁위 · 관계 뜻은 지침 표에 한 번만", () => {
    for (const b of [annual, major]) {
      for (const { c } of units(b)) expect(linesOf(c).join(" / "), c.name).not.toMatch(/일터 · 사회|집안 · 윗사람|나 · 배우자|자녀 · 후배|묶임 · 끌림|흔들림 · 이동|뚜렷|10년 흐름|한 번 더 겹/);
      expect(b.input.system.match(/\| 월주 \| 일터 · 사회 \|/g)?.length).toBe(1);
      expect(b.input.system).not.toContain("형제");
      expect(b.input.system).toContain("충 · 천간충 = 흔들림 · 이동 · 바뀜");
      expect(b.input.system).toMatch(/결이 뚜렷[^\n]*책 전체 3번까지/);
      expect(b.input.system).toMatch(/한 번 더 겹쳐요[^\n]*책 전체 1번까지/);
      expect(b.input.system).toMatch(/뜻이 아니에요[^\n]*책 전체 1번까지/);
    }
  });
  it("측정 결 줄 = 「면 %(극)」 사실, 대운 겹침 줄 = 같은 십성 사실", () => {
    for (const b of [annual, major]) for (const { c } of units(b)) for (const l of linesOf(c).filter(x => x.startsWith("측정 결:"))) expect(l).toMatch(/^측정 결: \S+ \d{1,3}%\([^)]+\)$/);
    expect(linesOf(units(annual).find(u => u.p.title.startsWith("6월"))!.c)).toContain("대운 겹침: 이 달 천간 편관 — 대운 병신(편관 · 비견)에도 같은 십성");
  });
});

describe("2-3 해 장의 대운 카드(이름 · 근거만)", () => {
  it("해 장마다 그 해가 속한 대운 카드가 brief로 — 전환 해 2027은 기미(d1) · 경신(d2) 둘", () => {
    const refs = Object.fromEntries(major.plan.filter(p => p.id.startsWith("year-")).map(p => [p.id.slice(5), p.parts.filter(x => x.brief).map(x => x.ref).join(",")]));
    expect(refs["2023"]).toBe("d1"); expect(refs["2026"]).toBe("d1"); expect(refs["2027"]).toBe("d1,d2"); expect(refs["2028"]).toBe("d2"); expect(refs["2036"]).toBe("d2");
  });
  it("작가 입력의 brief 카드는 id · 시선 · 이름 · 근거 줄뿐(뜻 · 장면 다시 안 넘김)", () => {
    const ch = payloadChapters(major).find(c => c.cards.some(x => x.brief))!, d = ch.cards.find(x => x.brief)!;
    expect(Object.keys(d).sort()).toEqual(["brief", "from", "id", "name", "where"]);
  });
  it("C2: 해 장이 brief 대운 카드를 근거로 달면 걸리지 않고, 카드 사용 횟수(C11)에도 세지 않는다", () => {
    const raw = mockManuscript(major.plan).replace(/(## (\d+)\. 20\d\d [^\n]+\n\n### 가짜 소제목\n가짜 문단 1이에요\. \d+장 원국 근거예요\. )\[c:(y\d+)\]/g, (_m, head: string, _n, y: string) => `${head}[c:${y},${y === "y5" ? "d1,d2" : Number(y.slice(1)) <= 4 ? "d1" : "d2"}]`);
    expect(raw).toContain("[c:y5,d1,d2]");
    const r = checkBook(raw, major.m, major.plan);
    expect(r.byId.C2 ?? 0).toBe(0);
    expect(r.flags.filter(f => f.id === "C11" && /d[12]/.test(f.detail))).toEqual([]);
  });
});

describe("1장 작은 것 둘", () => {
  it("간지 키워드 「경쟁 · 승부욕」은 그 해 십성이 비겁일 때만 — 2034 갑인(편인) 해 카드에 「경쟁자」 없음, 2026 병오(비견)는 「경쟁」 그대로", () => {
    const good = (y: string) => major.m.cards.find(c => c.key === `p5:y:${y}`)!.good;
    expect(good("2034")).toEqual(["독립", "새 길 열기"]);
    expect(good("2026")).toContain("경쟁");
    expect(fixKeywords(["승부욕", "비교"], ["WEALTH"])).toEqual(["비교"]);
  });
  it("장면은 가능성으로 — 여는 꼴 「장면부터」와 달 · 해 지침", () => {
    expect(TIME_OPENERS.장면부터).toContain("하는 날이 와요");
    for (const b of [annual, major]) expect(b.input.system).toContain("앞날의 장면을 사실로 못 박지 않는다");
  });
});

describe("2-4 오탐 셋 · C33 · C34", () => {
  it("C32: 「~라는 뜻이 아니고」 부정문은 뺀다(단정은 그대로 잡는다)", () => {
    const neg = "합은 좋은 일, 충은 나쁜 일이라는 뜻이 아니고, 어느 자리가 움직이기 쉬운지를 보여 주는 거예요.";
    expect(REL_VALUE.test(neg) && REL_NEGATED.test(neg)).toBe(true);
    expect(REL_NEGATED.test("충이 들어서 나쁜 달이에요.")).toBe(false);
  });
  it("C22: 「작고 확실한」은 예외, 다른 「확실」은 그대로", () => {
    expect(/확실/.test("작고 확실한 돈에 눈이 가는 달이에요.".replace(C22_OK, ""))).toBe(false);
    expect(/확실/.test("확실한 결과가 오는 달이에요.".replace(C22_OK, ""))).toBe(true);
  });
  it("C6 · C22 · C32: 원고에 넣으면 걸리지 않는다(C33 해명은 1번까지라 0)", () => {
    const months = annual.plan.filter(p => p.id.startsWith("month-")), zy = annual.plan.find(p => p.id === "year")!;
    let raw = mockManuscript(annual.plan);
    raw = raw.replace(new RegExp(`(## ${months[4].n}\\. [^\\n]+\\n\\n### 가짜 소제목\\n)가짜 문단 1이에요\\.`), "$1작고 확실한 돈에 눈이 가는 달이에요.");
    raw = raw.replace(new RegExp(`(## ${months[11].n}\\. [^\\n]+\\n\\n### 가짜 소제목\\n)가짜 문단 1이에요\\.`), "$1충은 나쁜 일이 온다는 뜻이 아니고 어느 자리가 움직이는지 알려 주는 표시예요.");
    raw = raw.replace(new RegExp(`(## ${zy.n}\\. [^\\n]+\\n\\n### 가짜 소제목\\n)가짜 문단 1이에요\\.`), "$1나란히 가는 형제와 곁의 동료와의 사이에 마음이 묶여서, 더 공을 들이게 돼요.");
    const r = checkBook(raw, annual.m, annual.plan);
    expect([r.byId.C6 ?? 0, r.byId.C22 ?? 0, r.byId.C32 ?? 0, r.byId.C33 ?? 0]).toEqual([0, 0, 0, 0]);
  });
  it("C33: 책 전체 상한(「결이 뚜렷」 3 · 궁위 나열 1 · 겹침 문장 1 · 해명 1)", () => {
    const n = limitCounts(["## 5. 1월", "### 결", "추진하는 결이 뚜렷한 당신. 감정을 다루는 결이 뚜렷한 당신. 계획 결이 뚜렷하다고 답했어요. 지키는 결이 뚜렷해요. [c:mo0]",
      "월주는 일터 · 사회 · 형제 자리예요. 일주는 나와 배우자 자리예요.", "10년 흐름의 결이 이 달에 한 번 더 겹쳐요.", "형이라서 나쁘다는 뜻은 아니에요. 충은 나쁘다는 뜻이 아니라 움직임이에요."].join("\n"));
    expect(n).toEqual({ "결이 뚜렷": 4, "궁위 나열": 2, "겹침 문장": 1, 해명: 2, "갈리는 지점 · 모순이 아니라": 0 });
  });
  it("C34 · 해 볼 것 근거: 해 볼 것 절 전체 + 같은 장 근거 말까지 본다(옛 대조는 마지막 권하는 문장만)", () => {
    // c3 세운 1월: 마지막 권하는 문장(「먼저 상대가 맡을 몫을 한 줄로 물어보세요.」)엔 근거 말이 없지만 절 안에 「월주의 형」.
    expect(tryLinked("## 5. 1월 · 신축월\n\n월주와 형이 걸려요. [c:mo0]\n\n### 해 볼 것: 밀어붙이기 전에 몫부터 나누기\n\n「내가 하면 빠르다」는 생각이 올라오면 바로 시작하지 마세요. 먼저 상대가 맡을 몫을 한 줄로 물어보세요. 월주의 형이 마찰과 조정을 말하는 달이라 조정을 앞에 두면 힘이 새지 않아요. [c:mo0]")).toBe(true);
    // 같은 장 다른 절의 영역 말(일터)이 해 볼 것 절에 다시 나옴.
    expect(tryLinked("## 8. 4월\n\n일터가 흔들리기 쉬운 달이에요. [c:mo3]\n\n### 해 볼 것: 칸 하나\n\n일터 일정표에 빈칸을 하나 만들어 두세요. [c:mo3]")).toBe(true);
    expect(tryLinked("## 8. 4월\n\n봄비가 잦은 달이에요. [c:mo3]\n\n### 해 볼 것: 물 한 잔\n\n아침에 물을 한 잔 마셔 보세요. [c:mo3]")).toBe(false);
  });
});

describe("4 지도 경계(REDESIGN-03 2.2 v4 — H 60 이상 · L 40 이하 · M 41~59, M은 H가 아님)", () => {
  const reading = (v: Partial<Record<FacetId, number>>): MeasureReading => ({ snapshotId: "t", people: 0, schema: 2,
    facets: Object.fromEntries(FACET_IDS.map(f => [f, { facet: f, self: v[f] === undefined ? null : { pct: v[f]!, pole: poleOf(v[f]!) }, others: null, friendsSplit: false, gap: null }])) as MeasureReading["facets"] });
  const names = (v: Partial<Record<FacetId, number>>) => mapDrafts(reading(v), { db: "t", version: "t" }).self.map(c => c.name.replace(/^.*지도: /, ""));
  it("답 시험값(v4 2.2)", () => {
    expect(names({ check: 33, dist: 47 })).toEqual(["안정형에 가까움"]);
    expect(names({ check: 33, dist: 40 })).toEqual(["안정형"]); // v4: 거리 40은 L
    expect(names({ gain: 30, guard: 50 })).toEqual(["유유자적에 가까움"]);
    expect(names({ gain: 53, guard: 80 })).toEqual(["수비형에 가까움"]);
    expect(names({ check: 70, dist: 55 })).toEqual(["불안형에 가까움"]);
  });
  it("40 · 41 · 59 · 60 경계 — 가까운 관계", () => {
    const at = (c: number, d: number) => names({ check: c, dist: d })[0];
    expect([at(40, 40), at(40, 60), at(60, 40), at(60, 60)]).toEqual(["안정형", "회피형", "불안형", "불안-회피형"]);
    expect([at(41, 40), at(59, 40), at(40, 41), at(40, 59)]).toEqual(["안정형에 가까움", "안정형에 가까움", "안정형에 가까움", "안정형에 가까움"]);
    expect([at(41, 60), at(59, 60), at(60, 41), at(60, 59)]).toEqual(["회피형에 가까움", "회피형에 가까움", "불안형에 가까움", "불안형에 가까움"]);
    expect([at(41, 41), at(59, 59), at(41, 59)]).toEqual(["가운데", "가운데", "가운데"]);
  });
  it("40 · 41 · 59 · 60 경계 — 나만 아는 나(얻기 · 지키기)", () => {
    const at = (g: number, kk: number) => names({ gain: g, guard: kk })[0];
    expect([at(40, 40), at(60, 40), at(40, 60), at(60, 60)]).toEqual(["유유자적", "공격형", "수비형", "전천후"]);
    expect([at(41, 60), at(59, 60), at(60, 41), at(60, 59), at(41, 40), at(40, 59)]).toEqual(["수비형에 가까움", "수비형에 가까움", "공격형에 가까움", "공격형에 가까움", "유유자적에 가까움", "유유자적에 가까움"]);
    expect([at(41, 41), at(59, 59)]).toEqual(["가운데", "가운데"]);
  });
});

describe("E 원가 시험(e1)", () => {
  it("종합 P4(80K) + 세운 P2 2027(64K) 최악 합이 e1 상한 $1.60 안 — 모델 · 한도 그대로, effort만", () => {
    const comp = B("comprehensive:P4"), req = (b: ReturnType<typeof B>, max: number) => ({ provider: "anthropic" as const, model: SETTINGS.C4.model, system: b.input.system, user: b.input.user, maxOutputTokens: max });
    expect(SETTINGS.C4.maxTokens).toBe(80_000);
    expect(worstCost(req(comp, SETTINGS.C4.maxTokens)) + worstCost(req(annual, annual.maxTokens))).toBeLessThanOrEqual(ROUND_CAP.e1);
    expect(ROUND_CAP.e1).toBe(1.6);
  });
});
