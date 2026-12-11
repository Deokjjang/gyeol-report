// INT-5.1 시험: INT-5 판독 고침 — 세기 말 · 값 차례(내 성향 먼저) · 뒤 근거 값 · 10장 글 꼴(첫머리 틀 · 「쪽이라면」) · 근거 없는 생활 처방 · 어색한 이음 ·
//  검사(howCheck 새 규칙 — 차이 풀이 · 본문 숫자 · 세기 말 · 처방 · 첫머리 틀 · 어색한 이음) · 사실 대조의 성향 세기 말 면제 · 말투 경고 면제 · 명리 마무리(금 · 수) · 자미 두 줄.
//  · 로컬 .cache 시안(민재 P2)이 없으면 그 묶음은 건너뛴다.
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildAnnualBrief, briefProblems, HOW_ROWS, type AnnualBrief } from "../../../../src/lib/paid/v2/annualBrief";
import { lensOfRows } from "../../../../src/lib/paid/v2/lens";
import { bandOf, bandSay, howKnowledge, howProfileOf, PERSONA_IDS } from "../../../../src/lib/paid/v2/how";
import { checkHow, clearBandPaths } from "../../../../src/lib/paid/v2/howCheck";
import { AWKWARD_JOIN, IF_FORM_MAX, isLifeRx, openingOf, USE_OPENING_KO, USE_OPENING_MAX, USE_TENDENCY_MAX, areaFormsOf, type UseOpening, type UseTendency } from "../../../../src/lib/paid/v2/useRules";
import { checkClaims } from "../../../../src/lib/paid/v2/claimsCheck";
import { isUseTonePath } from "../../../../src/lib/paid/v2/interpRules";
import { myeongriDict, myeongriSupplement } from "../../../../src/lib/paid/v2/myeongriDict";
import { ziweiSupplement } from "../../../../src/lib/paid/v2/ziweiDict";
import { isDirective } from "../../../../src/lib/paid/v2/principle";
import { AREAS, computeFortune, fortuneInputOf, type AreaId, type NatalPillars } from "../../../../src/lib/paid/v2/fortune";
import { annualZiweiOf } from "../../../../src/lib/paid/v2/ziwei";
import { annualDayunOf, annualMyeongriOf, type DayunPick } from "../../../../src/lib/paid/v2/myeongri";
import { natalOf, type AnnualBookLike } from "../../../../src/lib/paid/v2/annualView";
import { TAROT_DRAW_VERSION, type TarotDraw } from "../../../../src/lib/paid/v2/tarot";
import { LENS_FILES, MAT31_BOOKS } from "../../../../tools/paid/v2-brief";
import { mat31Book } from "../../../../tools/paid/v2-mat31-check";

const K = howKnowledge();
const YUNA: NatalPillars = { year: { stem: "己", branch: "卯" }, month: { stem: "丁", branch: "卯" }, day: { stem: "乙", branch: "丑" }, hour: { stem: "庚", branch: "辰" } };
const ZW = annualZiweiOf(null, 2027, "test", () => new Date("2026-12-12T00:00:00.000Z"));
const KNOWN: DayunPick = { ok: true, value: { calculationVersion: "test", targetYear: 2027, selectedCycle: { ganji: "庚午", startYear: 2026, endYear: 2035 }, transition: null, evaluatedAtKst: null, activeCycleAtEvaluation: null, notice: "" } as never };
const MR = annualMyeongriOf(YUNA, 2027, annualDayunOf("乙", KNOWN, [{ ganji: "庚午", span: "2026~2035" }]), "test", () => new Date("2026-12-12T00:00:00.000Z"));
const TAROT: TarotDraw = { version: TAROT_DRAW_VERSION, n: 15, reversed: false, drawnAt: "2026-12-08T00:00:00.000Z", by: "test" };
const F = computeFortune(fortuneInputOf(YUNA, 2027));
const brief = (key = "annual:T:2027", lens = lensOfRows([{ facet: "soc", me: 87, friend: 80 }, { facet: "plan", me: 64, friend: null }], "ENFP")): AnnualBrief =>
  buildAnnualBrief({ key, callName: "유나", fortune: F, situation: { job: "employee", love: "single" }, measure: [], lens, tarot: TAROT,
    line: { kind: "소망", text: "올해는 부수입을 만들고 싶어요", area: "money", areaFrom: "낱말 표", suggested: "money", masked: [], crisis: false, decision: null }, ziwei: ZW, myeongri: MR });

describe("1 세기 말 · 값 차례 · 뒤 근거 값(how.ts)", () => {
  it("세기: 60~69 「조금 더」 · 70~84 보통 · 85 이상 「뚜렷하게」 · 59 밑은 없음(균형 0) — 본문 말에 숫자 없음", () => {
    expect([59, 60, 69, 70, 84, 85, 100].map(bandOf)).toEqual([null, "slight", "slight", "plain", "plain", "clear", "clear"]);
    expect(bandSay(64, "계획대로")).toContain("조금 더");
    expect(bandSay(90, "계획대로")).toContain("뚜렷하게");
    expect(bandSay(75, "계획대로")).not.toMatch(/뚜렷|조금|\d/);
  });
  it("측정 값은 내 답 먼저(친구 값은 9장 비교 표 몫) · 본문 말(say)에 % 없음", () => {
    const p = howProfileOf({ lens: lensOfRows([{ facet: "soc", me: 87, friend: 20 }], null), dayMaster: "乙", ziwei: ZW }, K);
    expect([p.dims.socialEnergy!.source, p.dims.socialEnergy!.band]).toEqual(["self", "clear"]);
    expect(p.dims.socialEnergy!.say).not.toMatch(/\d|%/);
  });
  it("뒤 근거 값(alts): 첫 값(MBTI · 명궁) 뒤에 같은 차원 · 같은 쪽인 뒤 출처 값만 — 측정 값은 뒤 근거로 내려가지 않는다", () => {
    const p = howProfileOf({ lens: lensOfRows([], "ENFP"), dayMaster: "乙", ziwei: ZW }, K);
    let n = 0;
    for (const id of PERSONA_IDS) for (const h of p.alts[id] ?? []) {
      n++;
      const first = p.dims[id]!;
      expect(Math.sign(h.v), id).toBe(Math.sign(first.v));
      expect(["star", "dayMaster"], id).toContain(h.source);
      expect(h.source, id).not.toBe(first.source);
    }
    expect(n).toBeGreaterThan(0);
    const m = howProfileOf({ lens: lensOfRows([{ facet: "soc", me: 87, friend: null }], "ENFP"), dayMaster: "乙", ziwei: ZW }, K);
    expect(m.alts.socialEnergy ?? []).toEqual([]);
  });
});

describe("2 10장 글 꼴(useRules) · 생활 처방 · 어색한 이음", () => {
  it("첫머리 틀: 한 장에 같은 틀 두 번까지 · 「달 먼저」는 좋은 달 있는 칸만 · 「쪽이라면」 한 번 · 쌍 아닌 칸은 성향 꼴 없음 · 같은 열쇠 같은 값", () => {
    for (let k = 0; k < 300; k++) {
      const slots = AREAS.map((a, i) => ({ area: a.id, hasMonths: (k + i) % 3 !== 0, paired: (k * 7 + i) % 2 === 0 }));
      const f = areaFormsOf(`annual:K${k}:2027`, slots);
      expect(areaFormsOf(`annual:K${k}:2027`, slots)).toEqual(f);
      const oN = new Map<UseOpening, number>(), tN = new Map<UseTendency, number>();
      for (const s of slots) {
        const x = f[s.area]!;
        oN.set(x.opening, (oN.get(x.opening) ?? 0) + 1);
        if (x.opening === "month") expect(s.hasMonths).toBe(true);
        if (!s.paired) expect(x.tendency).toBeNull();
        else tN.set(x.tendency!, (tN.get(x.tendency!) ?? 0) + 1);
      }
      for (const n of oN.values()) expect(n).toBeLessThanOrEqual(USE_OPENING_MAX);
      for (const [t, n] of tN) expect(n).toBeLessThanOrEqual(USE_TENDENCY_MAX[t]);
      expect(tN.get("if") ?? 0).toBeLessThanOrEqual(IF_FORM_MAX);
    }
    // 고객(열쇠)마다 차례가 다르다.
    const sig = (k: string) => AREAS.map(a => areaFormsOf(k, AREAS.map(x => ({ area: x.id, hasMonths: true, paired: true })))[a.id]!.opening).join();
    expect(new Set(Array.from({ length: 30 }, (_, i) => sig(`annual:S${i}:2027`))).size).toBeGreaterThan(5);
    expect(USE_OPENING_KO.act).toContain("제 말로");
  });
  it("첫 문장 → 틀: 영역 먼저 · 운 먼저 · 달 먼저 · 할 일 먼저 · 그 밖", () => {
    expect(openingOf("일은 올해 은은한 영역이라, 틈을 남겨 두세요.")).toBe("area");
    expect(openingOf("사람 쪽은 인연·계약운이 은은하게 이어지는 해예요.")).toBe("area");
    expect(openingOf("올해 재능·표현운이 닿는 일·학업은 은은한 영역이니, 한 줄부터 적으세요.")).toBe("luck");
    expect(openingOf("올해 바탕인 자리·명예운이 돈에서도 기준을 세워 줘요.")).toBe("luck");
    expect(openingOf("7월이 돈의 좋은 달이니, 그 전에 자동이체를 걸어 두세요.")).toBe("month");
    expect(openingOf("2028년 1월, 일·학업이 가장 밝은 달을 바라보며 안부를 챙기세요.")).toBe("month");
    expect(openingOf("함께 한 일에서 내가 낸 몫은 회의록에 꼭 남겨 두세요.")).toBe("act");
    expect(openingOf("무언가 좋아요.")).toMatch(/^기타:/);
  });
  it("근거 없는 생활 · 건강 처방(먹는 시각 · 잠 · 운동 · 횟수)을 잡고, 흔한 말(기술 · 한 번 · 한 주에 하나씩)은 잡지 않는다", () => {
    for (const bad of ["잠들기 세 시간 전부터는 먹는 것을 멈추는 선을 정해 두세요.", "하루 일과 사이에 느긋한 십 분을 일정표에 넣어 보세요.", "생활을 바꿀 때는 잠 · 식사 · 운동 순서로 옮기세요.", "일주일에 한 번은 시간을 만들어요.", "스트레칭 영상을 골라 배워 보세요.", "술자리는 줄이세요."])
      expect(isLifeRx(bad), bad).toBe(true);
    for (const ok of ["새 기술을 배워 보세요.", "다른 부분을 차분히 한 번 말해 두세요.", "한 주에 하나씩만 점검하세요.", "석 달쯤 이어 가세요.", "자동이체를 걸어 두세요."])
      expect(isLifeRx(ok), ok).toBe(false);
  });
  it("어색한 이음 틀(「…하는 것의 첫 칸으로」)", () => {
    expect(AWKWARD_JOIN.test("새 모임 하나를 바꾸는 것의 첫 칸으로 삼아도 좋아요.")).toBe(true);
    expect(AWKWARD_JOIN.test("새 모임 하나를 먼저 골라 보세요.")).toBe(false);
  });
});

describe("3 브리프(annual-brief-7) — 글 꼴은 calc 밖 · 처방 재료 0 · 검사가 잡는다", () => {
  it("글 꼴(forms)은 책 열쇠 씨앗 — calc는 열쇠와 무관 · 영역 여섯 칸 모두 꼴 있음 · 브리프 검사 0", () => {
    const a = brief("annual:A:2027"), b = brief("annual:B:2027");
    expect(JSON.stringify(a.calc)).toBe(JSON.stringify(b.calc));
    expect(a.forms.map(f => f.area).sort()).toEqual(AREAS.map(x => x.id).sort());
    expect(briefProblems(a)).toEqual([]);
    for (const s of a.slots.filter(s => /^use\.(areas\.|year$)/.test(s.path))) for (const u of s.units) if (u.kind === "쓰는 법" && !HOW_ROWS.has(u.row) && u.row !== "MR") expect(isLifeRx(u.text), u.id).toBe(false);
  });
  it("검사기는 처방 단위 · 같은 첫머리 셋 · 「쪽이라면」 둘을 잡는다", () => {
    const a = brief();
    const slot = a.slots.find(s => s.path === "use.areas.condition")!, u0 = slot.units.find(u => u.kind === "쓰는 법" && !HOW_ROWS.has(u.row))!;
    const rx = { ...a, slots: a.slots.map(s => (s === slot ? { ...s, units: s.units.map(u => (u === u0 ? { ...u, text: "잠들기 세 시간 전부터는 먹는 것을 멈추는 선을 정해 두세요." } : u)) } : s)) };
    expect(briefProblems(rx).map(p => `${p.kind} ${p.path}`)).toContain("근거 없는 처방 use.areas.condition");
    const same = { ...a, forms: a.forms.map(f => ({ ...f, opening: "area" as const })) };
    expect(briefProblems(same).some(p => p.kind === "첫머리 틀" && /area 6칸/.test(p.detail))).toBe(true);
    const ifs = { ...a, forms: a.forms.map(f => ({ ...f, tendency: "if" as const })) };
    expect(briefProblems(ifs).some(p => p.kind === "첫머리 틀" && /쪽이라면/.test(p.detail))).toBe(true);
  });
  it("9 · 10 · 12장 칸 지시에 본문 % 금지 · 측정 60~69(조금 더) 성향 칸은 강한 장면으로 그리지 않음 지시", () => {
    const a = brief("annual:T:2027", lensOfRows([{ facet: "imag", me: 64, friend: null }, { facet: "emo", me: 66, friend: 61 }, { facet: "mood", me: 63, friend: null }], "ENFP"));
    for (const s of a.slots.filter(s => /^(use\.areas\.|use\.self$|line\.how$|traits\.items\.)/.test(s.path))) expect(s.need, s.path).toContain("본문에 % 숫자 없음");
    const slight = a.calc.traits.filter(t => t.band === "조금 더");
    expect(slight.length).toBeGreaterThan(0);
    for (const t of slight) expect(a.slots.find(s => s.path === `traits.items.${t.facet}`)!.need, t.facet).toContain("강한 성향 장면으로 그리지 않음");
  });
});

describe("4 사실 대조 — 성향 세기 말 「뚜렷하게」 면제 · 말투 경고 면제", () => {
  const P2 = MAT31_BOOKS.P2, haveP2 = Object.values(P2).every(f => existsSync(f)) && existsSync(LENS_FILES.P2);
  it.skipIf(!haveP2)("85 이상 칸에서 같은 마디 앞에 운 · 영역 이름이 없는 「뚜렷하게」는 운 · 영역 세기로 읽지 않는다(앞에 이름이 있으면 그대로 본다)", () => {
    const book = JSON.parse(readFileSync(P2.book, "utf8")) as AnnualBookLike, tarot = JSON.parse(readFileSync(P2.tarot, "utf8")) as TarotDraw;
    const fortune = computeFortune(fortuneInputOf(natalOf(book.draft.sheet), 2027));
    const r = mat31Book("P2"), band = clearBandPaths(r.view.how.plan);
    expect(band).toContain("use.areas.people");
    expect(band).not.toContain("traits.items.trust");
    const people = fortune.areas.find(a => a.id === "people")!;
    expect(people.level).not.toBe(3);
    const run = (text: string, bandPaths?: readonly string[]) => checkClaims([{ path: "use.areas.people.text", text }], { fortune, tarot, bandPaths }).filter(p => p.rule === "2 세기");
    const trait = "추진이 뚜렷하게 끝까지 밀어붙이는 쪽으로 기우는 만큼, 맡은 일을 끝내요.";
    expect(run(trait)).not.toEqual([]);
    expect(run(trait, band)).toEqual([]);
    expect(run("사람·관계가 뚜렷하게 열리는 해라, 맡은 일을 끝내요.", band)).not.toEqual([]);
  });
  it("「해설 니다 없음」 경고 면제 칸 = 10장 쓰는 법(use.*) · 12장 결합 쌍 · 자미 한 문장만", () => {
    for (const p of ["use.areas.work.text", "use.year.text", "use.self.text", "line.how", "line.star"]) expect(isUseTonePath(p), p).toBe(true);
    for (const p of ["line.body", "line.lead", "fate.body", "areas.work.lead", "traits.items.imag.body", "flow.steps.natal.body"]) expect(isUseTonePath(p), p).toBe(false);
  });
});

const have2 = Object.values(MAT31_BOOKS.P2).every(f => existsSync(f)) && existsSync(LENS_FILES.P2);
describe.skipIf(!have2)("5 검사(howCheck) 새 규칙 — 민재(P2) 시안에 나쁜 글을 넣으면 잡는다", () => {
  const r = have2 ? mat31Book("P2") : null;
  const base = r ? { slots: r.slots, texts: r.texts, plan: r.view.how.plan, lens: r.lens, callName: r.view.callName, hasChart: r.view.ziwei.hasChart, crisis: false } : null;
  const swap = (pairs: Record<string, string>) => r!.texts.map(t => (t.path in pairs ? { ...t, text: pairs[t.path] } : t));
  const rules = (texts: typeof base extends null ? never : NonNullable<typeof base>["texts"]) => checkHow({ ...base!, texts }, K).problems.map(p => `${p.rule} ${p.path}`);
  it("시안 그대로 0", () => expect(checkHow(base!, K).problems).toEqual([]));
  it("차이 풀이: 10점 미만(계획 7점)은 「비슷」 말만 · 10점 이상(신뢰 13점)은 사실 한 줄 · 운과 잇지 않음", () => {
    const plan = r!.view.how.plan.traits.map(t => [t.facet, t.friendSay]);
    expect(plan).toEqual([["plan", "similar"], ["trust", "less"], ["inq", "similar"]]);
    expect(rules(swap({ "traits.items.plan.body": "친구들은 더 높게 봐서, 주변이 내 일정 감각을 믿어요. 맡는 일이 늘기 쉬워요." }))).toContain("차이 풀이 traits.items.plan");
    expect(rules(swap({ "traits.items.plan.body": "정한 순서가 있을 때 마음이 놓여요. 친구들도 비슷하게 봐요." }))).toEqual([]);
    expect(rules(swap({ "traits.items.trust.body": "친구들 눈에는 덜 따지는 쪽으로 비쳐요. 친구들 눈에 덜 깐깐해 보이는 건 올해 운이 메워 주는 자리예요." }))).toContain("차이 풀이 traits.items.trust");
  });
  it("본문 숫자(9 · 10 · 12장) · 세기 말(80인데 「뚜렷하게」)", () => {
    expect(rules(swap({ "use.areas.work.text": r!.texts.find(t => t.path === "use.areas.work.text")!.text.replace("ISTJ 쪽이라면", "계획 87%인 ISTJ 쪽이라면") }))).toContain("본문 숫자 use.areas.work.text");
    expect(rules(swap({ "traits.items.trust.lead": "뚜렷하게 확인하고 믿는 쪽이라, 올해 자리·명예운이 세우는 약속과 잘 맞아요." }))).toContain("세기 말 traits.items.trust");
  });
  it("근거 없는 처방 · 같은 첫머리 셋 · 「쪽이라면」 둘 · 어색한 이음", () => {
    const cond = r!.texts.find(t => t.path === "use.areas.condition.text")!.text;
    expect(rules(swap({ "use.areas.condition.text": `${cond} 잠들기 세 시간 전부터는 먹는 것을 멈추세요.` }))).toContain("근거 없는 처방 use.areas.condition.text");
    const area3 = Object.fromEntries((["work", "money", "love"] as AreaId[]).map(a => [`use.areas.${a}.text`, `${AREAS.find(x => x.id === a)!.name.split("·")[0]}은 올해 보통으로 흐르는 영역이라, ${r!.texts.find(t => t.path === `use.areas.${a}.text`)!.text}`]));
    expect(rules(swap(area3))).toContain("첫머리 틀 use.areas");
    const love = r!.texts.find(t => t.path === "use.areas.love.text")!.text;
    expect(rules(swap({ "use.areas.love.text": love.replace("경금 일간 편인 만큼", "경금 일간 쪽이라면") }))).toContain("첫머리 틀 use");
    expect(rules(swap({ "use.areas.change.text": `${r!.texts.find(t => t.path === "use.areas.change.text")!.text} 새 모임 하나를 바꾸는 것의 첫 칸으로 삼아도 좋아요.` }))).toContain("어색한 이음 use.areas.change.text");
  });
});

describe("6 명리 마무리 문장(금 · 수 많음 · 부족) · 자미 두 줄", () => {
  it("금 · 수 많음 · 부족: 마무리 2줄(목 · 화 · 토 많음과 같은 꼴 — 그늘 한 줄 + 「…데 쓰면 됩니다」) · id int51:mr:<항목>#closing.N · 시키는 문장 · 용어 · 예언 · 직업 · 관계 · 건강 단정 0", () => {
    const d = myeongriDict(), supp = myeongriSupplement();
    expect(supp.version).toBe("int51-myeongri-principle-5");
    for (const k of ["METAL:STRONG", "METAL:WEAK", "WATER:STRONG", "WATER:WEAK"]) {
      const c = d.get("element", k)!.closing;
      expect(c.map(x => x.src), k).toEqual([`int51:mr:element:${k}#closing.0`, `int51:mr:element:${k}#closing.1`]);
      for (const x of c) {
        expect(isDirective(x.text) || /쓰면 됩니다|괜찮습니다/.test(x.text), x.text).toBe(true);
        expect(x.text, x.text).not.toMatch(/십성|비겁|식상|재성|관성|인성|용신|조후|신강|신약|[一-鿿]/);
        expect(x.text, x.text).not.toMatch(/직업|직장|승진|결혼|이혼|연애|건강|병|질환|반드시|꼭 .{0,6}(된|생긴)/);
      }
      expect(c[1].text, k).toMatch(/데 쓰면 됩니다|괜찮습니다\.$/);
    }
    // 사전 빈칸 0: 오행 다섯 × 많음 · 부족 · 없음 · 균형 모두 마무리 문장이 있다(올해 전체로 대신 길은 정말 없을 때만).
    for (const e of ["WOOD", "FIRE", "EARTH", "METAL", "WATER"]) for (const s of ["STRONG", "WEAK", "MISSING", "BALANCED"]) expect(d.get("element", `${e}:${s}`)?.closing.length ?? 0, `${e}:${s}`).toBeGreaterThan(0);
  });
  it("자미 두 줄(id 그대로 · 판만 올림)", () => {
    expect(ziweiSupplement().version).toBe("int51-ziwei-principle-4");
    const raw = readFileSync("src/data/paid/v2/ziwei/principle.json", "utf8");
    expect(raw).toContain('"id": "int41:zw:cell:cheondong@jaebaek#0", "text": "돈을 악착같이 좇기보다 편안함을 지키는 데 쓰고, 맛있는 한 끼 같은 작은 누림에는 아끼지 않아요."');
    expect(raw).toContain('"id": "int41:zw:cell:taeeum@cheoni#0", "text": "낯선 곳에 가면 먼저 둘러보고 분위기를 읽은 뒤에 움직여, 부드러운 첫인상으로 호감을 사기 쉬워요."');
  });
});
