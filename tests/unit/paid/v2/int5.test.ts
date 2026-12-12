// INT-5 시험: 성향 · MBTI 개인화 — 렌즈(발행 때 고정) · 「어떻게」 정답지 값(근거 차례 · 엇갈림) · 성향 → 정답지 대응표 · 결합 쌍 · 칸 계약(10장 use · 12장 line.how/star · 3장 mine) ·
//  검사(howCheck — 칸 · 규칙 11 성향 · 근거 둘 · persona_mismatch · 경향 말 · 기록 없음 빈말) · 화면(9장 갈래 · 10장 쓰는 법 · 12장 · 3장 · 13장 MBTI 낱말).
//  · 로컬 .cache 시안(유나 P1 · 민재 P2 · 유나 − 시간 P1t0 · 유나 − 성향 기록 · MBTI P1x)이 없으면 그 묶음은 건너뛴다.
//  · 올해 전체로(use.year) 고리 있음 · 없음 갈래는 annualBrief.test가 본다(같은 단언을 되풀이하지 않음).
import { existsSync, readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AnnualV2 } from "../../../../src/components/paid/v2/AnnualV2";
import { buildAnnualView, natalOf, type AnnualBookLike } from "../../../../src/lib/paid/v2/annualView";
import type { AnnualSlots } from "../../../../src/lib/paid/v2/annualSlots";
import { briefProblems, buildAnnualBrief, HOW_ROWS } from "../../../../src/lib/paid/v2/annualBrief";
import { annualLensOf, FUTURE_FACETS, isAnnualLens, LENS_FACETS, lensMismatch, lensOfRows, type AnnualLens } from "../../../../src/lib/paid/v2/lens";
import { AREA_FIXED_DIMS, DIM_FACET, FACET_DIM, HOW_SOURCES, howKnowledge, howPlanOf, howProfileOf, howWord, PERSONA_IDS, personaRow, type HowPlan } from "../../../../src/lib/paid/v2/how";
import { checkHow, EMPTY_TALK, howPersonaCtx, isHowPath, TENDENCY } from "../../../../src/lib/paid/v2/howCheck";
import { NOTICE_LINES } from "../../../../src/lib/paid/v2/annualFixed";
import { AREAS, computeFortune, fortuneInputOf, LUCK_OF, TEN_GOD_LUCK, type AreaId, type NatalPillars } from "../../../../src/lib/paid/v2/fortune";
import { annualZiweiOf, type AnnualZiwei } from "../../../../src/lib/paid/v2/ziwei";
import { annualDayunOf, annualMyeongriOf, type AnnualMyeongri, type DayunPick } from "../../../../src/lib/paid/v2/myeongri";
import { TAROT_DRAW_VERSION, type TarotDraw } from "../../../../src/lib/paid/v2/tarot";
import { MEASURE_AXES } from "../../../../src/lib/paid/crosswalk";
import { briefOfFixture, LENS_FILES, lensOfFixture, MAT31_BOOKS, readLens } from "../../../../tools/paid/v2-brief";
import { mat31Book, mat31Sample, MAT31_SAMPLES } from "../../../../tools/paid/v2-mat31-check";
import { baseOf } from "../../../../tools/paid/int5-audit";
import { syntheticPeople } from "../../../../tools/paid/fill-empty-rate";
import { UncertainBirthTimeError } from "../../../../src/lib/saju/birthTimePrecision";
import { FACET_IDS } from "../../../../src/lib/paid/measure/snapshot";

type P = keyof typeof MAT31_BOOKS;
const PEOPLE: readonly P[] = ["P1", "P2", "P1t0", "P1x"];
const have = (p: P) => Object.values(MAT31_BOOKS[p]).every(f => existsSync(f)) && existsSync(LENS_FILES[p]);
const readJson = <X,>(p: string): X => JSON.parse(readFileSync(p, "utf8")) as X;
const chapterOf = (html: string, n: number) => { const a = html.indexOf(`id="ch${n}"`); if (a < 0) return ""; const b = html.indexOf(`id="ch`, a + 1); return html.slice(a, b < 0 ? undefined : b); };
const MBTI_ANY = /(?<![A-Za-z])[EI][NS][FT][JP](?![A-Za-z])/g;
const K = howKnowledge();

describe("1 렌즈(lens.ts) · 성향 → 정답지 대응표(how.ts FACET_DIM)", () => {
  it("성향 23 = 측정 20 + 새 성향 셋(갈등 · 시선 · 기준 — R-2: 무료 실제 키 clash · gaze · strict) · 갈래 셋", () => {
    expect(LENS_FACETS.length).toBe(23);
    expect([...FUTURE_FACETS]).toEqual(["clash", "gaze", "strict"]);
    const l = lensOfRows([{ facet: "soc", me: 80, friend: 70 }, { facet: "plan", me: 30, friend: null }], "ENFP");
    expect([l.traits.soc.branch, l.traits.plan.branch, l.traits.imag.branch, l.traits.clash.branch]).toEqual(["friends", "self", "none", "none"]);
    expect(l.mbti.type).toBe("ENFP");
    expect(isAnnualLens(l)).toBe(true);
    expect(isAnnualLens({ ...l, version: "annual-lens-0" })).toBe(false);
    expect(isAnnualLens({ ...l, traits: { ...l.traits, soc: { ...l.traits.soc, friend: null } } })).toBe(false);
  });
  it("대응표: 성향마다 근거 한 줄 · 차원은 정답지 20차원 안 · 맞는 차원이 없으면 null(억지로 잇지 않음) · DIM_FACET은 거꾸로 표", () => {
    for (const f of LENS_FACETS) { expect(FACET_DIM[f].why.length, f).toBeGreaterThan(8); if (FACET_DIM[f].dim) expect(PERSONA_IDS, f).toContain(FACET_DIM[f].dim); }
    const mapped = LENS_FACETS.filter(f => FACET_DIM[f].dim);
    expect([...mapped].sort()).toEqual(["clash", "dist", "drive", "emo", "lead", "plan", "soc", "strict", "trust"]);
    for (const f of mapped) expect(DIM_FACET[FACET_DIM[f].dim!]).toBe(f);
    expect(new Set(mapped.map(f => FACET_DIM[f].dim)).size).toBe(mapped.length);
    expect(AREA_FIXED_DIMS.condition!.dims).toEqual(["socialEnergy", "emotionalExpression"]);
  });
  it("대응표 ↔ crosswalk: 측정 축 · 옛 축 · 방향이 정답지 차원의 from에 그대로 든다(근거 — 측정 축 → 옛 31축 → 정답지 차원)", () => {
    let n = 0;
    for (const a of MEASURE_AXES) {
      const dim = a.facet ? FACET_DIM[a.facet].dim : null;
      if (!a.facet || !a.dim || !dim) continue;
      const from = personaRow(dim, K).from.find(([o]) => o === a.dim);
      expect(from, `${a.facet} → ${dim} ⊃ ${a.dim}`).toBeTruthy();
      expect(from![1], `${a.facet} 방향`).toBe(a.dimSign);
      n++;
    }
    expect(n).toBe(6);
  });
});

describe.each(PEOPLE.filter(have))("1 발행 때 고정(%s — 로컬 .cache)", p => {
  const book = readJson<AnnualBookLike>(MAT31_BOOKS[p].book), lens = readLens(LENS_FILES[p]);
  it("저장된 렌즈 = 결과지 그대로(lensMismatch 0) · 시험 도구도 저장 값을 쓴다 · 다시 읽어도 같다(기록 시각만 다름)", () => {
    expect(lensMismatch(lens, book.draft.sheet)).toEqual([]);
    expect(lensOfFixture(p, book)).toEqual(lens);
    expect({ ...annualLensOf(book.draft.sheet, lens.by), fixedAt: lens.fixedAt }).toEqual(lens);
  });
  it(p === "P1x" ? "기록 없음 · MBTI 없음 갈래: 성향 23 모두 기록 없음 · 친구 0" : "측정 책: 20 성향 측정(나 + 친구 17 · 나만 3) · 새 성향 셋 기록 없음 · 친구 3", () => {
    const n = (b: string) => LENS_FACETS.filter(f => lens.traits[f].branch === b).length;
    if (p === "P1x") { expect([n("friends"), n("self"), n("none"), lens.friends, lens.mbti.type]).toEqual([0, 0, 23, 0, null]); return; }
    expect([n("friends"), n("self"), n("none"), lens.friends]).toEqual([17, 3, 3, 3]);
    for (const f of FUTURE_FACETS) expect(lens.traits[f].branch).toBe("none");
  });
});

const YUNA: NatalPillars = { year: { stem: "己", branch: "卯" }, month: { stem: "丁", branch: "卯" }, day: { stem: "乙", branch: "丑" }, hour: { stem: "庚", branch: "辰" } };
const ZW: AnnualZiwei = annualZiweiOf(null, 2027, "test", () => new Date("2026-12-12T00:00:00.000Z"));

describe("2 「어떻게」 값 차례 · 엇갈림(howProfileOf)", () => {
  const prof = (lens: AnnualLens) => howProfileOf({ lens, dayMaster: "乙", ziwei: ZW }, K);
  it("차례(INT-5.1) = 내 성향 → 친구가 본 나 → MBTI → 명궁 주성(시간 있음) → 일간 · 측정이 있으면 그 값 · 없으면 MBTI · 둘 다 없으면 일간", () => {
    expect(HOW_SOURCES).toEqual(["self", "friend", "mbti", "star", "dayMaster"]);
    const p = prof(lensOfRows([{ facet: "soc", me: 85, friend: null }], "ISTJ"));
    expect([p.dims.socialEnergy!.source, Math.sign(p.dims.socialEnergy!.v)]).toEqual(["self", 1]);
    expect(p.dims.planning!.source).toBe("mbti");
    const none = prof(lensOfRows([], null));
    expect(Object.values(none.dims).every(h => !h || h.source === "dayMaster")).toBe(true);
    expect(Object.values(none.dims).some(h => h)).toBe(true);
  });
  it("내 답이 친구가 본 나보다 앞(INT-5.1 — 친구 값은 9장 비교 표 몫) · MBTI와 측정이 어긋나면 측정 앞 + 엇갈림 표시(against) · 같은 쪽이면 표시 없음", () => {
    const f = prof(lensOfRows([{ facet: "soc", me: 85, friend: 20 }], null));
    expect([f.dims.socialEnergy!.source, Math.sign(f.dims.socialEnergy!.v)]).toEqual(["self", 1]);
    expect(f.dims.socialEnergy!.say).not.toMatch(/\d/);
    const a = prof(lensOfRows([{ facet: "plan", me: 85, friend: null }], "ENFP"));
    expect([a.dims.planning!.source, Math.sign(a.dims.planning!.v), a.dims.planning!.against?.type]).toEqual(["self", 1, "ENFP"]);
    expect(prof(lensOfRows([{ facet: "plan", me: 85, friend: null }], "ISTJ")).dims.planning!.against).toBeNull();
    // 균형(41~59)은 값 0 — 어느 쪽도 아님(엇갈림도 없음).
    const b = prof(lensOfRows([{ facet: "plan", me: 52, friend: null }], "ENFP"));
    expect([b.dims.planning!.v, b.dims.planning!.against]).toEqual([0, null]);
  });
});

const TAROT: TarotDraw = { version: TAROT_DRAW_VERSION, n: 15, reversed: false, drawnAt: "2026-12-08T00:00:00.000Z", by: "test" };
const KNOWN: DayunPick = { ok: true, value: { calculationVersion: "test", targetYear: 2027, selectedCycle: { ganji: "庚午", startYear: 2026, endYear: 2035 }, transition: null, evaluatedAtKst: null, activeCycleAtEvaluation: null, notice: "" } as never };
const MR: AnnualMyeongri = annualMyeongriOf(YUNA, 2027, annualDayunOf("乙", KNOWN, [{ ganji: "庚午", span: "2026~2035" }]), "test", () => new Date("2026-12-12T00:00:00.000Z"));
const unitBrief = (lens: AnnualLens) => buildAnnualBrief({ key: "annual:T:2027", callName: "유나", fortune: computeFortune(fortuneInputOf(YUNA, 2027)), situation: { job: "employee", love: "single" }, measure: [], lens, tarot: TAROT,
  line: { kind: "소망", text: "올해는 부수입을 만들고 싶어요", area: "money", areaFrom: "낱말 표", suggested: "money", masked: [], crisis: false, decision: null }, ziwei: ZW, myeongri: MR });

describe("3 결합 쌍(how.ts pairs) · 브리프 칸(annual-brief-9)", () => {
  const LENSES: readonly [string, AnnualLens][] = [
    ["나 + 친구 · ENFP", lensOfRows([{ facet: "soc", me: 85, friend: 80 }, { facet: "plan", me: 20, friend: 30 }, { facet: "emo", me: 75, friend: 70 }], "ENFP")],
    ["나만 · MBTI 없음", lensOfRows([{ facet: "drive", me: 90, friend: null }, { facet: "trust", me: 25, friend: null }], null)],
    ["기록 없음 · MBTI 없음", lensOfRows([], null)],
  ];
  it.each(LENSES)("%s: 쌍 = 무엇(운 낱말) + 어떻게(값 · 근거 낱말) 둘 다 · 쌍 + 근거 하나 = 영역 6 · 브리프 검사 0 · 쌍인 영역 칸에만 「어떻게」 재료 1", (_, lens) => {
    const br = unitBrief(lens), hw = br.calc.how;
    for (const pr of hw.pairs) { expect(pr.whatWord.length, pr.area).toBeGreaterThan(0); expect(pr.how.word.length, pr.area).toBeGreaterThan(0); }
    expect(hw.pairs.length + hw.single.length).toBe(AREAS.length);
    expect(new Set([...hw.pairs.map(x => x.area), ...hw.single.map(x => x.area)]).size).toBe(AREAS.length);
    for (const s of hw.single) expect(s.why.length, s.area).toBeGreaterThan(4);
    const ids = br.slots.flatMap(s => s.units.map(u => u.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(briefProblems(br)).toEqual([]);
    for (const a of AREAS) {
      const s = br.slots.find(x => x.path === `use.areas.${a.id}`)!;
      expect(s.units.filter(u => HOW_ROWS.has(u.row)).length, a.id).toBe(hw.pairs.some(x => x.area === a.id) ? 1 : 0);
    }
  });
  it("측정이 있는 차원은 측정 근거 · 쌍의 「어떻게」 근거는 그 쌍 차원 값의 근거 그대로", () => {
    const lens = LENSES[0][1], plan = howPlanOf({ lens, dayMaster: "乙", ziwei: ZW, fortune: computeFortune(fortuneInputOf(YUNA, 2027)), lineArea: "money" }, K);
    for (const pr of Object.values(plan.pairs)) {
      const h = plan.profile.dims[pr!.how.dim]!;
      expect([pr!.how.source, pr!.how.basis], pr!.area).toEqual([h.source, h.basis]);
      if (DIM_FACET[pr!.how.dim] && lens.traits[DIM_FACET[pr!.how.dim]!].me !== null) expect(["friend", "self"]).toContain(pr!.how.source);
    }
  });
  it.each(LENSES)("%s: 「내 성향으로」는 쓰는 법 재료가 있는 성향만(측정 20면 — 새 성향 셋은 MBTI가 있을 때만) · 칸이 서면 재료 1", (_, lens) => {
    const br = unitBrief(lens), plan = howPlanOf({ lens, dayMaster: "乙", ziwei: ZW, fortune: computeFortune(fortuneInputOf(YUNA, 2027)), lineArea: "money" }, K);
    if (plan.self && !lens.mbti.type) expect(FACET_IDS as readonly string[]).toContain(plan.self.trait.facet);
    const s = br.slots.find(x => x.path === "use.self");
    expect(!!s).toBe(!!plan.self);
    if (s) expect(s.units.length).toBe(1);
  });
  it("기록 없음 · MBTI 없음: MBTI 재료 0 · 「어떻게」 근거는 일간뿐(시간 없는 단위 — 명궁 없음 · MBTI 근거 날조 금지)", () => {
    const br = unitBrief(LENSES[2][1]);
    expect(br.slots.flatMap(s => s.units).filter(u => u.row === "MB")).toEqual([]);
    expect(br.calc.how.mbti).toBeNull();
    expect([...new Set(br.calc.how.values.map(v => v.source))]).toEqual(["일간"]);
  });
});

describe("3 합성 표본(int5-audit 표본 앞 60명 — 엔진만)", () => {
  it("「무엇」: 운 이름이 없는 영역(조용 · 운 이름 없는 신호만)은 올해 바탕 운(세운 천간 십성 운) — 영역 이름만으로 쌍이 되지 않음 · 올해 전체로: 쓰는 법 1(빈 칸 없음) · INT-5.1 금 · 수 마무리 문장을 채워 사전 빈칸(세운 1위 신호 대신 길) 0", () => {
    let gap = 0, noLuck = 0, mr = 0;
    for (const [i, p] of syntheticPeople(60, 20261212).entries()) {
      let base: ReturnType<typeof baseOf>;
      try { base = baseOf(p, i); } catch (e) { if (e instanceof UncertainBirthTimeError) continue; throw e; }
      const { fortune, ziwei, myeongri, parsed } = base, lens = lensOfRows([], null);
      const plan = howPlanOf({ lens, dayMaster: myeongri.dayMaster, ziwei, fortune, lineArea: parsed.line.area }, K);
      const baseLuck = LUCK_OF[TEN_GOD_LUCK[fortune.yearUnit.stemGod]].name;
      for (const a of fortune.areas) {
        const w = plan.pairs[a.id]?.what;
        if (!w) continue;
        expect(w.word, `${i} ${a.id}`).not.toBe(a.name);
        if (!a.lucks.length) { noLuck++; expect([w.word, w.quietLuck], `${i} ${a.id}`).toEqual([baseLuck, baseLuck]); }
      }
      const br = buildAnnualBrief({ key: `annual:T${i}:2027`, callName: `T${i}`, fortune, situation: parsed.situation, measure: [], lens, tarot: TAROT, line: parsed.line, ziwei, myeongri });
      const u = br.slots.find(x => x.path === "use.year")!;
      expect(u.units.length, `${i} use.year`).toBe(1);
      if (u.need.includes("사전 빈칸")) { gap++; expect([u.units[0].kind, u.units[0].row === "MR"]).toEqual(["쓰는 법", false]); }
      else if (u.units[0].row === "MR") mr++;
      expect(briefProblems(br), `${i}`).toEqual([]);
    }
    expect(gap).toBe(0);
    expect(mr).toBeGreaterThan(0);
    expect(noLuck).toBeGreaterThan(0);
  }, 120_000);
});

for (const p of PEOPLE) {
  describe.skipIf(!have(p))(`4 · 5 시안(${p} — 로컬 .cache): 칸 · 검사 · 화면`, () => {
    const r = have(p) ? mat31Book(p) : null;
    const plan = r?.view.how.plan as HowPlan, lens = r?.lens as AnnualLens, slots = r?.slots as AnnualSlots;
    const html = r ? renderToStaticMarkup(createElement(AnnualV2, { v: r.view })) : "";
    const name = r?.view.callName ?? "";
    it("검사 0(칸 · 사실 대조 · 4층 · 책 안 규칙 · 고객 글 분리 · 성향) · 브리프 0 · 성향 경고(경향 말) 0", () => {
      expect(r!.problems).toEqual([]);
      expect(r!.brief).toEqual([]);
      expect(r!.interp.problems.filter(x => x.group === "성향")).toEqual([]);
    });
    it("칸 = 계획: 10장 영역 6 + 올해 전체로 + 내 성향으로 · 9장 성향 칸 = 계획 성향 · 12장 how(쌍) · star(그 궁 사화) · 3장 mine(시간 없음만) · 옛 tip 칸 없음", () => {
      expect(Object.keys(slots.use.areas).sort()).toEqual(AREAS.map(a => a.id).sort());
      expect(slots.use.year.text.length).toBeGreaterThan(0);
      expect(!!slots.use.self).toBe(!!plan.self);
      expect(Object.keys(slots.traits.items).sort()).toEqual(plan.traits.map(t => t.facet).sort());
      expect(plan.traits.length).toBeGreaterThanOrEqual(3);
      expect(!!slots.line?.how).toBe(!!plan.line);
      expect(!!slots.line?.star).toBe(!!plan.line?.stars.length);
      expect(Object.entries(slots.ziwei.stars).filter(([, s]) => s.mine !== undefined).map(([m]) => m).sort()).toEqual(plan.mine.map(m => m.mutagen).sort());
      expect(plan.mine.length > 0).toBe(p === "P1t0");
      for (const a of Object.values(slots.areas)) expect("tip" in a).toBe(false);
      expect("tip" in slots.flow).toBe(false);
      expect("tip" in slots.traits).toBe(false);
    });
    it("결합 칸: 두 근거 낱말이 모두 · 같은 결합 문장 되풀이 0 · 같은 재료 책에서 한 번", () => {
      for (const [a, pr] of Object.entries(plan.pairs)) { const t = slots.use.areas[a as AreaId].text; expect(t, a).toContain(pr!.what.word); expect(t, a).toContain(howWord(pr!.how)); }
      if (plan.line && slots.line?.how) { expect(slots.line.how).toContain(plan.line.what.word); expect(slots.line.how).toContain(howWord(plan.line.how)); }
      const sent = [...Object.values(slots.use.areas).map(x => x.text), slots.line?.how ?? ""].flatMap(x => x.split(/(?<=[.!?])\s+/)).filter(Boolean);
      expect(new Set(sent).size).toBe(sent.length);
      const mats = [...Object.values(plan.pairs).map(x => x!.material.text), ...(plan.line ? [plan.line.keep.text, plan.line.mind?.text ?? ""] : [])].filter(Boolean);
      expect(new Set(mats).size).toBe(mats.length);
    });
    it(p === "P1x" ? "기록 없음 갈래 화면: 9장 비교표 없음 · 끝에 작게 「무료 성향 테스트를 하면 …」 · %(측정 값) · MBTI 0 · 빈말 0 · 14장 MBTI 낱말 0" : "측정 갈래 화면: 9장 비교표(나 · 친구) · 「더 깊어져요」 줄 없음 · 14장은 입력한 MBTI 그 유형만", () => {
      const ch9 = chapterOf(html, 9), ch10 = chapterOf(html, 10), ch13 = chapterOf(html, 13), ch14 = chapterOf(html, 14); // R-2.1: 13 나의 한 줄 · 14 만든 방법
      expect(ch9.includes("data-trait-table")).toBe(p !== "P1x");
      expect(ch9.includes(NOTICE_LINES.lensDeeper)).toBe(p === "P1x");
      expect(ch9.match(/data-trait="/g)?.length).toBe(plan.traits.length);
      expect(ch10.match(/data-use-area="/g)?.length).toBe(6);
      expect(ch10.match(/data-pair=""/g)?.length ?? 0).toBe(Object.keys(plan.pairs).length);
      expect(ch13.includes("data-line-how")).toBe(!!plan.line);
      if (p === "P1x") {
        for (const ch of [ch9, ch10, ch13]) { expect(ch).not.toMatch(/\d+%/); expect(ch).not.toMatch(MBTI_ANY); expect(ch).not.toMatch(EMPTY_TALK); }
        expect(ch14).not.toMatch(/MBTI/);
      } else expect([...new Set([...ch14.matchAll(MBTI_ANY)].map(m => m[0]))]).toEqual([lens.mbti.type]);
    });
    it("3장: 시간 없는 책은 사화 별마다 「네 별 × 내 결」 한 문장(계획에 있는 사화만 · 별 이름 + 어떻게 낱말) · 시간 있는 책은 0", () => {
      const ch3 = chapterOf(html, 3);
      for (const m of plan.mine) {
        const t = slots.ziwei.stars[m.mutagen].mine!;
        expect(ch3, m.mutagen).toContain(t);
        expect(t, m.mutagen).toContain(m.starKo);
        expect(t, m.mutagen).toContain(howWord(m.how));
      }
      if (p !== "P1t0") expect(ch3.includes("data-mine")).toBe(false);
    });
    it("검사기가 잡는다: 칸 있음/없음 · 성향 % · MBTI 날조/다른 유형 · 일간 · 근거 둘 · 기록 없음 빈말 · 경향 말(경고) — 시안 그대로는 0", () => {
      const base = { slots, texts: r!.texts, plan, lens, callName: name, hasChart: r!.view.ziwei.hasChart, crisis: false };
      const run = (over: Partial<typeof base>) => checkHow({ ...base, ...over }, K);
      const rules = (over: Partial<typeof base>) => run(over).problems.map(x => `${x.rule} ${x.path}`);
      const t = (path: string, text: string) => [{ path, text }];
      expect(run({}).problems).toEqual([]);
      // ① 칸: 12장 결합 쌍이 있는데 how 빔 · 시간 있는 책에 mine · 「내 성향으로」 빔.
      if (plan.line) expect(rules({ slots: { ...slots, line: { ...slots.line!, how: "" } } })).toContain("칸 line.how");
      if (r!.view.ziwei.hasChart) expect(rules({ slots: { ...slots, ziwei: { ...slots.ziwei, stars: { ...slots.ziwei.stars, rok: { ...slots.ziwei.stars.rok, mine: "x" } } } } })).toContain("칸 ziwei.stars.rok.mine");
      else for (const m of plan.mine) expect(rules({ slots: { ...slots, ziwei: { ...slots.ziwei, stars: { ...slots.ziwei.stars, [m.mutagen]: { ...slots.ziwei.stars[m.mutagen], mine: "" } } } } })).toContain(`칸 ziwei.stars.${m.mutagen}.mine`);
      if (plan.self) expect(rules({ slots: { ...slots, use: { ...slots.use, self: { source: "draft", text: "" } } } })).toContain("칸 use.self");
      // ② 사실 대조(규칙 11 성향).
      const other = lens.mbti.type === "ENFP" ? "ISTJ" : "ENFP";
      expect(rules({ texts: t("use.areas.work.text", `${other} 쪽이라면 일은 차분히 보는 편이 좋아요.`) })).toContain("11 성향 use.areas.work.text");
      const dmWrong = plan.profile.dayMaster === "庚" ? "을목" : "경금";
      expect(rules({ texts: t("use.areas.love.text", `${dmWrong} 일간처럼 바로 정하는 편이라면 좋아요.`) })).toContain("11 성향 use.areas.love.text");
      if (p === "P1x") {
        expect(rules({ texts: t("use.self.text", "감정 70%인 편이라면 좋아요.") })).toContain("11 성향 use.self.text");
        expect(rules({ texts: t("traits.items.emo.body", "성향 테스트를 안 해서 이 장은 짧아요.") })).toContain("기록 없음 빈말 traits.items.emo.body");
      } else {
        const f0 = plan.traits.find(x => x.me !== null)!, wrong = f0.me === 99 ? 98 : 99;
        expect(rules({ texts: t("traits.items.x.lead", `${f0.name} ${wrong}%인 편이에요.`) })).toContain("11 성향 traits.items.x.lead");
        // 책 값과 같은 %는 규칙 11(사실)은 지나가지만 INT-5.1 본문 숫자(9 · 10 · 12장 본문 % 0)에 걸린다 — 표 밖 글이 아닌 곳(3장 등)에서는 규칙 11만.
        expect(rules({ texts: t("traits.items.x.lead", `${f0.name} ${f0.me}%인 편이에요.`) })).toEqual(["본문 숫자 traits.items.x.lead"]);
        expect(rules({ texts: t("ziwei.stars.gwon.mine", `${f0.name} ${f0.me}%인 편이에요.`) }).filter(r => r.startsWith("11 성향"))).toEqual([]);
        expect(run({ texts: t("use.areas.work.text", `${lens.mbti.type}라서 늘 그렇게 합니다.`) }).warnings.map(w => w.path)).toContain("use.areas.work.text");
        expect(run({ texts: t("use.areas.work.text", `${lens.mbti.type} 쪽이라면 그렇게 하기 쉬워요.`) }).warnings).toEqual([]);
      }
      // ③ 근거 둘: 결합 쌍 칸에서 「어떻게」 낱말을 뺀 글.
      const [a0, pr0] = Object.entries(plan.pairs)[0]!;
      const cut = { source: "draft" as const, text: `${pr0!.what.word}이 오는 해라, 하나씩 해 보면 좋아요.` };
      expect(rules({ slots: { ...slots, use: { ...slots.use, areas: { ...slots.use.areas, [a0]: cut } } }, texts: [...r!.texts.filter(x => x.path !== `use.areas.${a0}.text`), { path: `use.areas.${a0}.text`, text: cut.text }] })).toContain(`근거 둘 use.areas.${a0}.text`);
      expect(isHowPath("use.year.text") && isHowPath("ziwei.stars.gi.mine") && isHowPath("line.how") && !isHowPath("areas.work.body")).toBe(true);
      expect([TENDENCY.test("ENFP 쪽이라면"), TENDENCY.test("ENFP라서 늘 그래요")]).toEqual([true, false]);
    });
    it("persona_mismatch(HARD): 그 사람 센 값(|값| ≥ 0.5)의 반대 끝 설명을 「님」에게 붙이면 오류 · 같은 쪽 설명은 통과", () => {
      const ctx = howPersonaCtx(plan, lens, name, K), self = ctx.self[0];
      const dims = K.ontology.dimensions as readonly { id: string; poles: Record<"plus" | "minus", { description?: string }> }[];
      const one = (s: string) => checkHow({ slots, texts: [{ path: "traits.items.y.body", text: s }], plan, lens, callName: name, hasChart: r!.view.ziwei.hasChart, crisis: false }, K).problems.map(z => `${z.rule} ${z.path}`);
      let caught = 0, tried = 0;
      for (const [id, x] of Object.entries(self.tags).filter(([, v]) => Math.abs(v) >= 0.5)) {
        const d = dims.find(y => y.id === id), opp = d?.poles[x > 0 ? "minus" : "plus"]?.description, own = d?.poles[x > 0 ? "plus" : "minus"]?.description;
        if (!opp || !own || !ctx.dims.some(y => y.id === id)) continue;
        tried++;
        if (one(`${name}님은 ${opp.replace(/\.$/, "")}라서 올해도 그렇게 지내기 쉬워요.`).includes("persona_mismatch traits.items.y.body")) caught++;
        expect(one(`${name}님은 ${own.replace(/\.$/, "")}라서 올해도 그렇게 지내기 쉬워요.`).filter(z => z.startsWith("persona_mismatch")), `${id} 같은 쪽`).toEqual([]);
      }
      expect(tried).toBeGreaterThan(2);
      expect(caught / tried).toBeGreaterThanOrEqual(0.5);
    });
  });
}

describe.skipIf(!existsSync(MAT31_SAMPLES.quiet.slots) || !have("P2"))("12장 표본(민재 돈 조용 — 로컬 .cache)", () => {
  it("조용한 영역 + 올해 바탕 운 × 성향 · 그 궁 사화 한 문장 · 7장 칸 검사 0", () => {
    const x = mat31Sample("quiet");
    expect(x.problems).toEqual([]);
    expect(x.line?.how?.length).toBeGreaterThan(0);
    expect(x.line?.star?.length).toBeGreaterThan(0);
  });
});

describe.skipIf(!have("P1"))("결정론(로컬 .cache)", () => {
  it("같은 책 · 같은 렌즈 → 같은 계획(화면 · 브리프가 같은 입력으로 부른다) · 같은 브리프", () => {
    expect(JSON.stringify(briefOfFixture("P1"))).toBe(JSON.stringify(briefOfFixture("P1")));
    const b = readJson<AnnualBookLike>(MAT31_BOOKS.P1.book), lens = lensOfFixture("P1", b), zw = readJson<AnnualZiwei>(MAT31_BOOKS.P1.ziwei);
    const v = buildAnnualView(b, readJson<AnnualSlots>(MAT31_BOOKS.P1.slots), readJson<TarotDraw>(MAT31_BOOKS.P1.tarot), null, zw, readJson<AnnualMyeongri>(MAT31_BOOKS.P1.myeongri), lens);
    const natal = natalOf(b.draft.sheet);
    expect(JSON.stringify(v.how.plan)).toBe(JSON.stringify(howPlanOf({ lens, dayMaster: natal.day.stem, ziwei: zw, fortune: computeFortune(fortuneInputOf(natal, 2027)), lineArea: null }, K)));
  });
});
