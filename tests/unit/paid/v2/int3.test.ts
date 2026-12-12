// INT-3 시험(INTERP-01 §4 · §5.1 · §5.2 · §13 INT-3): 이미지 사전 22칸 = 엔진 관계 · 명리 원리 사전 꼴 · 지금 10년(대운 known · transition · uncertain) ·
//  채움 판정(엔진 값 · 개수 규칙과 다른 곳) · 원리 한 줄 수 경고 · 문단 단위 말투 · 두 책 같은 문장 예외(같은 절 「당신에게는」) · 자녀 단정 · 남두/북두 ·
//  13장 명리 기준 줄 · 읽는 법 자미 줄 · 2장 칸 검사(빈 칸만) · 보호 경로 허용 목록 · 종합(BookV2) 화면 sha 그대로.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BookV2 } from "../../../../src/components/paid/v2/BookV2";
import { buildBookV2View, type StoredBookLike } from "../../../../src/lib/paid/v2/view";
import type { BookSlots } from "../../../../src/lib/paid/v2/slots";
import { detectRelations, detectStemClashes } from "../../../../src/lib/saju/detections/relations";
import { getTenGod } from "../../../../src/lib/saju/tenGods";
import { getAnnualPillar } from "../../../../src/lib/saju/detections/timeline";
import type { RelationHit } from "../../../../src/lib/saju/detections/types";
import type { EarthlyBranch, HeavenlyStem } from "../../../../src/lib/saju/types";
import { isDirective, principleFormProblems } from "../../../../src/lib/paid/v2/principle";
import { myeongriAudit, myeongriDict, myeongriImages } from "../../../../src/lib/paid/v2/myeongriDict";
import { annualDayunOf, annualMyeongriOf, type DayunPick } from "../../../../src/lib/paid/v2/myeongri";
import { chainOf } from "../../../../src/lib/paid/v2/annualView";
import { checkInterpAnnual, toneOf, type InterpInput } from "../../../../src/lib/paid/v2/interpRules";
import { crossBook } from "../../../../src/lib/paid/v2/bookRules";
import { checkClaims, ZIWEI_CLASS_BAN } from "../../../../src/lib/paid/v2/claimsCheck";
import { annualMade, MYEONGRI_MADE } from "../../../../src/lib/paid/v2/annualFixed";
import { READING_GUIDES } from "../../../../src/lib/paid/v2/guide";
import { annualTexts, checkAnnualLengths, type AnnualSlots, type AStep } from "../../../../src/lib/paid/v2/annualSlots";
import { ANNUAL_PALACE_EASY } from "../../../../src/lib/paid/v2/ziwei";
import { computeFortune, fortuneInputOf, type NatalPillars } from "../../../../src/lib/paid/v2/fortune";
import { ALLOWED_NEW } from "../../../../tools/paid/protected-paths";
import { MAT31_BOOKS } from "../../../../tools/paid/v2-brief";

const NOW = () => new Date("2026-12-11T00:00:00.000Z");
const YUNA: NatalPillars = { year: { stem: "己", branch: "卯" }, month: { stem: "丁", branch: "卯" }, day: { stem: "乙", branch: "丑" }, hour: { stem: "庚", branch: "辰" } };
const Y2027 = getAnnualPillar(2027);

describe("이미지 사전 2027(image-2027.json — 22칸)", () => {
  const img = myeongriImages(), d = myeongriDict();
  const relKey = (r: RelationHit) => `${r.kind}:${r.key}${r.completeness !== "full" ? `/${r.completeness}` : ""}${r.subtype ? `/${r.subtype}` : ""}`;
  /** 엔진 관계(그해 기둥 × 짝 글자): 천간 칸은 천간 관계만, 지지 칸은 지지 관계만(다른 층 글자는 관계가 생기지 않는 같은 글자로 둔다). */
  const engineRel = (layer: "stem" | "branch", mine: string): string[] => {
    const other = layer === "stem" ? { stem: mine as HeavenlyStem, branch: Y2027.branch } : { stem: Y2027.stem, branch: mine as EarthlyBranch };
    const es = [{ position: "annual" as const, pillar: Y2027 }, { position: "day" as const, pillar: other }];
    const stemKinds = new Set(["STEM_HAP", "STEM_CHUNG"]);
    return [...detectRelations(es), ...detectStemClashes(es)].filter(r => (layer === "stem") === stemKinds.has(r.kind)).map(relKey).sort();
  };
  it("丁 × 천간 10 · 未 × 지지 12 = 22칸이 다 있다(감사 빈칸 0 · 글자 이미지 빈칸 0)", () => {
    expect([img.year, img.stem, img.branch]).toEqual([2027, Y2027.stem, Y2027.branch]);
    expect(img.cells.filter(c => c.layer === "stem").map(c => c.with)).toEqual([..."甲乙丙丁戊己庚辛壬癸"]);
    expect(img.cells.filter(c => c.layer === "branch").map(c => c.with)).toEqual([..."子丑寅卯辰巳午未申酉戌亥"]);
    const a = myeongriAudit(d);
    expect(a.images.pairs).toEqual({ want: 22, have: 22, missing: [] });
    expect(a.images.chars).toEqual([]);
  });
  it("칸마다 관계 근거(basis.relations) = 엔진 detectRelations · detectStemClashes 값 그대로 · 천간 칸 십성 = 엔진 getTenGod(내 일간 → 丁)", () => {
    for (const c of img.cells) {
      expect([...c.basis.relations].sort(), c.id).toEqual(engineRel(c.layer, c.with));
      if (c.layer === "stem") expect(c.basis.tenGod, c.id).toBe(getTenGod(c.with as HeavenlyStem, Y2027.stem));
    }
  });
  it("한 줄은 해요체 한 문장 · 처방 없음 · 출처 둘 이상", () => {
    for (const c of img.cells) {
      expect(toneOf(c.line), c.id).toBe("해요");
      expect(isDirective(c.line), c.id).toBe(false);
      expect(c.sources.length, c.id).toBeGreaterThanOrEqual(2);
    }
  });
});

describe("명리 원리 사전(PrincipleEntry 꼴 — INTERP-01 §5.2)", () => {
  const d = myeongriDict(), all = [...[...d.entries.values()].flatMap(m => [...m.values()]), ...d.rules.values()];
  it("꼴 문제 0: 모습 · 그늘에 시키는 문장 0 · 모습 해요체 · 왜 니다체 · 마무리 재료는 시키는 문장만", () => expect(principleFormProblems(all)).toEqual([]));
  it("왜(원리 한 줄)에 남두 · 북두 0 · 채움 규칙의 왜는 시안 설명 말(판정) 없이 니다체", () => {
    const ban = new RegExp(ZIWEI_CLASS_BAN.source);
    for (const e of all) if (e.why) expect(ban.test(e.why.text), e.id).toBe(false);
    const fill = [...d.rules.values()].find(r => r.key === "fill");
    expect(fill?.why?.text).toBeDefined();
    expect(fill!.why!.text).not.toMatch(/판정/);
    expect(toneOf(fill!.why!.text)).toBe("니다");
  });
});

describe("지금 10년(대운) — 엔진 결과 그대로, 정하지 못하면 지어내지 않는다", () => {
  const cyc = (ganji: string, s: number, e: number) => ({ ganji, startYear: s, endYear: e }) as never;
  const table = [{ ganji: "己巳", span: "2016~2025" }, { ganji: "庚午", span: "2026~2035" }];
  const F = computeFortune(fortuneInputOf(YUNA, 2027));
  it("known: 그해 대운 · 대운표 지금 표시 · 2장 단계 값 「경오(庚午) 대운」", () => {
    const pick: DayunPick = { ok: true, value: { selectedCycle: cyc("庚午", 2026, 2035), transition: null, notice: "" } as never };
    const z = annualMyeongriOf(YUNA, 2027, annualDayunOf("乙", pick, table), "int3.test", NOW);
    expect(z.dayun.state).toBe("known");
    expect(z.dayun.table.map(r => r.current)).toEqual([false, true]);
    expect(chainOf(F.yearUnit, z, "乙").meta.decade).toBe("경오(庚午) 대운 · 2026~2035");
  });
  it("transition: 전환 전 · 뒤 둘 다 · 채움 근거에 전환 전 대운 글자도 센다", () => {
    const pick: DayunPick = { ok: true, value: { selectedCycle: cyc("庚午", 2027, 2036), transition: { beforeCycle: cyc("己巳", 2017, 2026), startSolarKst: "2027-05-01T00:00:00+09:00", startSolarRange: { earliestKst: "", latestKst: "" } }, notice: "" } as never };
    const z = annualMyeongriOf(YUNA, 2027, annualDayunOf("乙", pick, table), "int3.test", NOW);
    expect([z.dayun.state, z.dayun.before?.ganji, z.dayun.cycle?.ganji]).toEqual(["transition", "己巳", "庚午"]);
    expect(chainOf(F.yearUnit, z, "乙").meta.decade).toBe("기사(己巳) → 경오(庚午) · 2027년 안에 바뀜");
    // 세운 × 대운은 전환 뒤 대운(庚午)과 — 午未 육합(엔진 detectRelations).
    expect(z.yearDayun.map(t => `${t.name}:${t.chars}`)).toEqual(["육합:午未"]);
  });
  it("uncertain: 대운 값 없음 · 대운표 지금 표시 없음 · 세운 × 대운 관계 0 · 단계 값 「출생 시간이 있어야 정해짐」 · 근거 「출생 시간을 알면 정해집니다」", () => {
    const z = annualMyeongriOf({ ...YUNA, hour: null }, 2027, annualDayunOf("乙", { ok: false, error: "BOUNDARY_UNCERTAIN" }, table), "int3.test", NOW);
    expect([z.dayun.state, z.dayun.cycle, z.yearDayun]).toEqual(["uncertain", null, []]);
    expect(z.dayun.table.every(r => !r.current)).toBe(true);
    expect(z.fill.every(f => f.by.startsWith("세운"))).toBe(true);
    const ch = chainOf(F.yearUnit, z, "乙");
    expect(ch.meta.decade).toBe("출생 시간이 있어야 정해짐");
    expect(ch.why.find(w => w.name === "지금 10년")!.lines.join(" ")).toMatch(/출생 시간을 알면 정해집니다/);
  });
});

describe("채움 판정(엔진 analyzeClimate · judgeElementBalance — 억부 안 씀)", () => {
  const have = (["P1", "P2", "P1t0"] as const).every(p => existsSync(MAT31_BOOKS[p].myeongri));
  it("시간 모름은 6자로 판정(원국 hour 없음 · 드러난 글자 합 6)", () => {
    const z = annualMyeongriOf({ ...YUNA, hour: null }, 2027, annualDayunOf("乙", { ok: false, error: "x" }, []), "int3.test", NOW);
    expect(z.hasHour).toBe(false);
    expect(Object.values(z.balance.visible).reduce((a, b) => a + b, 0)).toBe(6);
    expect(Object.values(annualMyeongriOf(YUNA, 2027, annualDayunOf("乙", { ok: false, error: "x" }, []), "int3.test", NOW).balance.visible).reduce((a, b) => a + b, 0)).toBe(8);
  });
  it("채움 줄은 엔진 판정에서만(빈칸 채움 = 엔진 없음 · 넘침 = 엔진 많음 · 채움/더함 = 조후 필요 기운) · 개수 규칙과 다른 곳은 diffs에만", () => {
    const z = annualMyeongriOf(YUNA, 2027, annualDayunOf("乙", { ok: false, error: "x" }, []), "int3.test", NOW);
    for (const f of z.fill) {
      if (f.kind === "빈칸 채움") expect(z.balance.status[f.element]).toBe("없음");
      if (f.kind === "넘침") expect(z.balance.status[f.element]).toBe("많음");
      if (f.kind === "채움" || f.kind === "더함") expect(f.need).toBeDefined();
    }
    for (const r of z.countRule.rows) if (!z.fill.some(f => f.kind === r.kind && f.by === r.by)) expect(z.countRule.diffs.join("\n")).toContain(`${r.by} ${r.char}`);
  });
  it.skipIf(!have)("시안 세 권 저장 값: 세운 未 토 — 유나 개수 규칙 넘침(드러난 3) ↔ 엔진 보통 → 넘침 아님 · 민재 엔진 많음 → 넘침", () => {
    const read = (p: "P1" | "P2" | "P1t0") => JSON.parse(readFileSync(MAT31_BOOKS[p].myeongri, "utf8")) as ReturnType<typeof annualMyeongriOf>;
    const p1 = read("P1"), p2 = read("P2"), t0 = read("P1t0");
    expect(p1.fill.some(f => f.kind === "넘침")).toBe(false);
    expect(p1.countRule.diffs.some(x => x.startsWith("세운 지지 未(토): 개수 규칙 넘침"))).toBe(true);
    expect(p2.fill.filter(f => f.kind === "넘침").map(f => `${f.by} ${f.char}`)).toEqual(["세운 지지 未"]);
    expect(t0.hasHour).toBe(false);
  });
});

describe("R-2.2 옮겨 적기 · 문단 말투(2장 단계 · 3장 별 = 한 절 — 원리 칸 없음)", () => {
  const base = (texts: InterpInput["texts"], more: Partial<InterpInput> = {}) => checkInterpAnnual({ texts, callName: "유나", isFixedSlot: () => false, ...more });
  const P = "충은 정반대 기운이 맞부딪히는 관계입니다.";
  it("사전 원리 문장과 비슷한 문장은 어느 칸이든 「옮겨 적기」 경고(보조) · 이 사람 장면으로 새로 쓴 문장은 0", () => {
    const r = base([
      { path: "flow.steps.touch.lead", text: "충은 정반대 기운이 맞부딪히는 관계예요. 유나님의 일 자리라 판이 흔들려요." },
      { path: "ziwei.stars.gi.body", text: "충은 정반대 기운이 맞부딪히는 관계입니다." },
      { path: "months.cards.m3.body", text: "회의 자리가 자주 바뀌어 손이 바빠지는 달이에요." },
    ], { principleLines: [P] });
    // PKG-1 01: 1 · 2 · 3장의 용어 첫 뜻풀이(「충은 …」 — 용어가 주어)는 그 용어마다 한 번 뺀다 — 2장 첫 「충은」은 빠지고, 3장의 같은 용어 뜻풀이는 다시 경고.
    expect(r.problems.filter(p => p.rule === "옮겨 적기").map(p => [p.grade, p.group, p.path])).toEqual([["경고", "보조", "ziwei.stars.gi.body"]]);
    expect(r.problems.filter(p => p.rule === "원리 한 줄 둘" || p.rule === "해설 니다 없음")).toEqual([]);
  });
  it("말투는 절(문단) 단위: 결론 · 해설 해요만으로 문제 0 · 해요 뒤 니다는 「니다는 앞쪽」", () => {
    const r = base([
      { path: "ziwei.stars.gi.lead", text: "말이 오래 남아요." },
      { path: "ziwei.stars.gi.body", text: "한 번 들은 말을 곱씹어요. 그래서 말을 고르는 힘이 생겨요." },
    ]);
    expect(r.problems.filter(p => p.group === "말투").map(p => [p.rule, p.path])).toEqual([]);
    const bad = base([
      { path: "ziwei.stars.gi.lead", text: "말이 오래 남아요." },
      { path: "ziwei.stars.gi.body", text: "한 번 들은 말을 곱씹어요. 화기는 마음이 머무는 표시입니다." },
    ]);
    expect(bad.problems.filter(p => p.rule === "니다는 앞쪽").map(p => p.path)).toEqual(["ziwei.stars.gi"]);
  });
  it("옛 칸 파일의 원리 칸(…why) · 6장 머리 body는 글로 읽지 않는다(annualTexts — ANNUAL_REMOVED)", () => {
    const old = { flow: { steps: { touch: { source: "draft", why: { text: P, src: ["x#why"] }, lead: "판이 흔들려요.", body: "손이 바빠져요." } } }, months: { lead: { source: "draft", text: "가장 진한 달은 7월이에요." }, body: { source: "draft", text: "가로로 달을 읽어요." }, cards: {} } } as unknown as AnnualSlots;
    expect(annualTexts(old).map(t => t.path)).toEqual(["flow.steps.touch.lead", "flow.steps.touch.body", "months.lead.text"]);
  });
});

describe("두 책 같은 문장 — R-2.2: 원리 칸이 없어 예외 없음(사전 문장을 옮겨 적으면 두 책 사이에서도 걸린다)", () => {
  const W = "합은 두 기운이 서로 묶이는 관계예요.";
  it("두 책이 같은 사전 문장을 옮겨 적으면 같은 문장", () => {
    const a = [{ path: "flow.steps.touch.lead", text: `${W} 일 자리가 묶여요.` }], b = [{ path: "flow.steps.touch.lead", text: `${W} 돈 자리가 묶여요.` }];
    expect(crossBook(a, b).same.map(s => s.path)).toEqual(["flow.steps.touch.lead"]);
  });
});

describe("사실 대조 규칙 7 자녀 · 낱말 남두/북두(claimsCheck)", () => {
  const F = computeFortune(fortuneInputOf(YUNA, 2027));
  const claims = (text: string) => checkClaims([{ path: "ziwei.stars.gwa.body", text }], { fortune: F });
  it("자녀 단정 문장 → 오류(규칙 7)", () => {
    for (const bad of ["자녀가 올해 크게 자라요.", "아이를 키우는 일이 늘어요.", "내 아이 일로 바빠져요.", "자식 걱정이 줄어요.", "올해는 출산 소식이 있어요."]) expect(claims(bad).filter(p => p.rule === "7 자녀").length, bad).toBeGreaterThan(0);
  });
  it("자녀궁 뜻(내가 키우고 돌보는 것)은 그대로 · 받아들이 · 아이디어 · 딸기는 걸리지 않는다", () => {
    for (const ok of ["자녀궁은 내가 키우고 돌보는 것을 봐요.", "후배와 작업물을 돌보는 일이 늘어요.", "말을 받아들이는 힘이 커져요.", "아이디어가 늘어요.", "딸기를 사요."]) expect(claims(ok).filter(p => p.rule === "7 자녀"), ok).toEqual([]);
  });
  it("남두 · 북두 → 낱말 오류", () => {
    expect(claims("천동은 남두에 속한 별이에요.").filter(p => p.rule === "낱말").length).toBeGreaterThan(0);
    expect(claims("천기는 북두 별이라 빨라요.").filter(p => p.rule === "낱말").length).toBeGreaterThan(0);
  });
  it("열두 궁 쉬운 뜻: 자녀궁 = 내가 키우고 돌보는 것(후배 · 작업물 · 키우는 일) — 표에 자녀 낱말 0", () => {
    expect(ANNUAL_PALACE_EASY.janyeo).toEqual({ easy: "내가 키우고 돌보는 것", hint: "후배 · 작업물 · 키우는 일" });
    expect(Object.keys(ANNUAL_PALACE_EASY).length).toBe(12);
    for (const v of Object.values(ANNUAL_PALACE_EASY)) expect(`${v.easy} ${v.hint}`).not.toMatch(/자녀|자식|아이/);
  });
});

describe("고정 글 — 13장 명리 기준 · 읽는 법 자미 줄(니다체)", () => {
  it("13장 명리 기준 줄: 대운표 · 조후 · 오행 판정 · 억부 안 씀 — 니다체", () => {
    expect(MYEONGRI_MADE).toMatch(/조후/);
    expect(MYEONGRI_MADE).toMatch(/억부.*쓰지 않습니다/);
    for (const s of MYEONGRI_MADE.split(/(?<=[.])\s+/)) expect(toneOf(s), s).toBe("니다");
    const z = { year: 2027, stem: "丁", branch: "未", hasChart: true, rows: [], life: null, basis: { variantYear: false } } as never;
    const m = annualMade({ made: { facets: 20, friends: "", chartLine: null }, year: 2027, asOf: "2026-12-11", line: null, hasHour: true, ziwei: z } as never);
    const rows = [...m.before, ...m.after];
    expect(rows.map(r => r.key).indexOf("myeongri")).toBeLessThan(rows.map(r => r.key).indexOf("ziwei"));
  });
  it("읽는 법(신년) 자미 한 줄: 「3장은 자미두수의 그해 사화로 같은 해를 한 번 더 봅니다.」", () => {
    const l = READING_GUIDES.annual.lines.find(x => x.key === "올해 네 별");
    expect(l?.text).toBe("3장은 자미두수의 그해 사화로 같은 해를 한 번 더 봅니다.");
    expect(toneOf(l!.text)).toBe("니다");
  });
});

describe("2장 칸 검사 — 빈 칸만(문장 수 관문 없음)", () => {
  const have = existsSync(MAT31_BOOKS.P1.slots);
  it.skipIf(!have)("시안 칸 0 · 단계 결론 · 해설이 비면 오류(R-2.2: 원리 칸은 계약에서 지움 — 옛 파일에 있어도 보지 않는다)", () => {
    const s = JSON.parse(readFileSync(MAT31_BOOKS.P1.slots, "utf8")) as AnnualSlots;
    expect(checkAnnualLengths(s)).toEqual([]);
    const cut = (x: Partial<AStep>) => ({ ...s, flow: { ...s.flow, steps: { ...s.flow.steps, fill: { ...s.flow.steps.fill, ...x } } } }) as AnnualSlots;
    expect(checkAnnualLengths(cut({ body: "" })).map(p => `${p.card}.${p.field}`)).toEqual(["flow.fill.body"]);
    // 긴 해설(문장 수)은 막지 않는다.
    expect(checkAnnualLengths(cut({ body: "길어요. ".repeat(12).trim() }))).toEqual([]);
  });
});

describe("보호 경로 허용 목록(tools/paid/protected-paths)", () => {
  it("새 재료 파일은 v2/ziwei/principle.json · v2/myeongri/*.json만", () => {
    const ok = (p: string) => ALLOWED_NEW.some(a => a.re.test(p));
    for (const p of ["src/data/paid/v2/ziwei/principle.json", "src/data/paid/v2/myeongri/principle.json", "src/data/paid/v2/myeongri/image-2027.json"]) expect(ok(p), p).toBe(true);
    for (const p of ["src/data/paid/tarot-major.json", "src/data/paid/v2/myeongri/x/y.json", "src/data/paid/v2/ziwei/other.json", "src/data/paid/v2/myeongri/principle.ts"]) expect(ok(p), p).toBe(false);
  });
});

/** 종합(BookV2) 화면은 INT-3에서 바꾸지 않는다 — 정적 HTML sha256(INT-2 보고 값). 종합 화면을 바꾸는 작업은 이 값을 그 보고와 함께 고친다. */
const P37C = ".cache/paid/reader/p37c.json", P37C_SLOTS = ".cache/paid/v2/p37c-slots.json";
describe.skipIf(!existsSync(P37C) || !existsSync(P37C_SLOTS))("종합 화면 sha 그대로(로컬 .cache)", () => {
  // INT-5.2(INTERP-01 §28 철자): 얻기 높은 쪽 「더 나아질 기회를 좇음」 한 곳만 바뀜 — 그 글자를 「쫓」으로 되돌리면 INT-2 값 963e7dce…와 같다(보고 INT-5.2.md).
  // PKG-1 02: 책 뿌리 style에서 애시드 값 다섯(--acid-paper · red · cream · sticker · cyan — 종합은 쓰지 않음)만 빠짐 — 그 121자를 --violet 뒤에 되돌리면 c5618d9f…(64,795자)와 같다(02-REPORT).
  it("BookV2 정적 HTML sha256 = b207f82a…(64,674자)", () => {
    const v = buildBookV2View(JSON.parse(readFileSync(P37C, "utf8")) as StoredBookLike, JSON.parse(readFileSync(P37C_SLOTS, "utf8")) as BookSlots);
    const h = renderToStaticMarkup(createElement(BookV2, { v }));
    expect([createHash("sha256").update(h).digest("hex"), h.length]).toEqual(["b207f82a60fcaeec22af03d315af91473ab1dba697f7d263a583066831bc445d", 64674]);
  });
});
