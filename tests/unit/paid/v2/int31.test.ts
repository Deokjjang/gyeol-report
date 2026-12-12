// INT-3.1 시험(INTERP-01 판 2.3 §4 ④ ⑤ · §5.2 · §13 4.1): 채움 판정 넓히기(보탬 · 흘림) · 고리(같은 글자 = 한 고리 · 본문 좋은 쪽 2 + 넘침 1 · 출처 나눔) ·
//  고리 없음 꼴 · 채움 사실 대조(규칙 8) · 판 1 → 판 2 값 올림 · 명리 사전 「모습」 해요체 옮김(원문과 마지막 어절만 다름 · 출처 from) · 「당신에게는」 문장 ·
//  자미 별 왜 11(분류 구절 뺌) · 화기 쉬운 뜻 · 13장 채움 기준 줄 · 빈 단계 비율 도구.
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getTenGod } from "../../../../src/lib/saju/tenGods";
import type { HeavenlyStem } from "../../../../src/lib/saju/types";
import {
  annualDayunOf, annualMyeongriOf, ELEMENT_PRODUCES, FILL_GOOD_ORDER, FILL_KINDS_V22, fillPlanOf, myeongriUpgradeDiff,
  type AnnualMyeongri, type FillRow,
} from "../../../../src/lib/paid/v2/myeongri";
import { myeongriAudit, myeongriDict, myeongriSupplement } from "../../../../src/lib/paid/v2/myeongriDict";
import { isDirective, principleFormProblems, sentencesOf } from "../../../../src/lib/paid/v2/principle";
import { toneOf } from "../../../../src/lib/paid/v2/interpRules";
import { checkFillClaims } from "../../../../src/lib/paid/v2/claimsCheck";
import { MYEONGRI_MADE } from "../../../../src/lib/paid/v2/annualFixed";
import { MR_QUIET } from "../../../../src/lib/paid/v2/annualBrief";
import { ziweiDict } from "../../../../src/lib/paid/v2/ziweiDict";
import { computeFortune, fortuneInputOf, type NatalPillars } from "../../../../src/lib/paid/v2/fortune";
import { buildAnnualBrief } from "../../../../src/lib/paid/v2/annualBrief";
import { briefOfFixture, MAT31_BOOKS, readAnnualInput, readMyeongri, readZiwei } from "../../../../tools/paid/v2-brief";
import { measureOf, type AnnualBookLike } from "../../../../src/lib/paid/v2/annualView";
import { v1PathOf } from "../../../../tools/paid/v2-myeongri-fix";
import { measure, myeongriOfPerson, syntheticPeople } from "../../../../tools/paid/fill-empty-rate";

const NOW = () => new Date("2026-12-11T00:00:00.000Z");
const YUNA: NatalPillars = { year: { stem: "己", branch: "卯" }, month: { stem: "丁", branch: "卯" }, day: { stem: "乙", branch: "丑" }, hour: { stem: "庚", branch: "辰" } };
const ELEMENT_STEM: Readonly<Record<keyof typeof ELEMENT_PRODUCES, HeavenlyStem>> = { WOOD: "甲", FIRE: "丙", EARTH: "戊", METAL: "庚", WATER: "壬" };
const books = ["P1", "P2", "P1t0"] as const;
const have = books.every(p => existsSync(MAT31_BOOKS[p].myeongri) && existsSync(MAT31_BOOKS[p].slots));

describe("판 2.3 ④ 보탬 · ⑤ 흘림(엔진 판정에서만)", () => {
  it("낳는 기운 표 = 엔진 십성: 그 오행 일간에게 낳는 오행 천간은 식신 · 상관", () => {
    for (const [e, child] of Object.entries(ELEMENT_PRODUCES)) {
      const g = getTenGod(ELEMENT_STEM[e as keyof typeof ELEMENT_STEM], ELEMENT_STEM[child]);
      expect(["食神", "傷官"], `${e}→${child}`).toContain(g);
    }
  });
  it("합성 출생 30명: 보탬 = 엔진 부족 · 흘림 = 엔진 많음이 낳는 기운(받는 쪽은 많음 아님) · 빈칸 채움 = 없음 · 넘침 = 많음 · 도구 표본 = 같은 사람", { timeout: 60_000 }, () => {
    const { rows, refused } = measure(30, 7);
    expect(rows.length + refused.length).toBe(30);
    for (const p of syntheticPeople(30, 7)) {
      let m: AnnualMyeongri;
      try { m = myeongriOfPerson(p); } catch { continue; }
      const many = (Object.keys(m.balance.status) as (keyof typeof m.balance.status)[]).find(e => m.balance.status[e] === "많음") ?? null;
      for (const f of m.fill) {
        if (f.kind === "보탬") expect(m.balance.status[f.element]).toBe("부족");
        if (f.kind === "빈칸 채움") expect(m.balance.status[f.element]).toBe("없음");
        if (f.kind === "넘침") expect(m.balance.status[f.element]).toBe("많음");
        if (f.kind === "흘림") { expect(f.flow?.from).toBe(many); expect(ELEMENT_PRODUCES[many!]).toBe(f.element); expect(m.balance.status[f.element]).not.toBe("많음"); }
      }
    }
  });
  it("유나(乙 · 목 많음 · 화 부족) × 정미 세운 + 경오 대운: 丁 · 午 = 흘림 + 보탬(화) · 庚 = 보탬(금) — 같은 글자는 한 고리 · 午는 丁과 같은 길(INT-4)", () => {
    const dy = annualDayunOf("乙", { ok: true, value: { selectedCycle: { ganji: "庚午", startYear: 2026, endYear: 2035 }, transition: null, notice: "" } } as never, [{ ganji: "庚午", span: "2026~2035" }]);
    const m = annualMyeongriOf(YUNA, 2027, dy, "int31.test", NOW);
    expect(m.fill.map(f => `${f.kind} ${f.element} ${f.by}`)).toEqual(expect.arrayContaining(["보탬 FIRE 세운 천간", "흘림 FIRE 세운 천간", "보탬 METAL 대운 천간", "보탬 FIRE 대운 지지", "흘림 FIRE 대운 지지"]));
    expect(m.plan.rings.map(r => `${r.by} ${r.char} ${r.kinds.join("·")} ${r.body}`)).toEqual(["세운 천간 丁 흘림·보탬 good", "대운 천간 庚 보탬 good", "대운 지지 午 흘림·보탬 echo"]);
    expect(m.plan.rings.map(r => r.source)).toEqual(["세운", "대운", "대운"]);
  });
});

describe("고리 · 본문 고리(fillPlanOf)", () => {
  const row = (kind: FillRow["kind"], by: FillRow["by"], char: string, element: FillRow["element"] = "FIRE"): FillRow => ({ kind, element, by, char, basis: "t" }) as FillRow;
  it("같은 글자 판정은 한 고리 · 좋은 쪽은 FILL_GOOD_ORDER 차례로 2 · 넘침만 고리 1 · 좋은 고리에 넘침이 있으면 both", () => {
    expect(FILL_GOOD_ORDER).toEqual(["채움", "빈칸 채움", "흘림", "보탬", "더함"]);
    const p = fillPlanOf([row("더함", "세운 천간", "丁"), row("넘침", "세운 지지", "未", "EARTH"), row("더함", "세운 지지", "未"), row("흘림", "대운 지지", "申", "METAL")]);
    expect(p.rings.map(r => `${r.char}:${r.kinds.join("·")}:${r.body}`)).toEqual(["丁:더함:good", "未:더함·넘침:over", "申:흘림:good"]);
    expect(p.body.map(i => p.rings[i].char)).toEqual(["申", "丁", "未"]);
    const q = fillPlanOf([row("채움", "세운 천간", "丁"), row("넘침", "세운 천간", "丁")]);
    expect(q.rings[0].body).toBe("both");
    expect(q.body).toEqual([0]);
  });
  it("고리 없음 = quiet · 판 2.2 종류만 보면 보탬 · 흘림 고리는 빠진다", () => {
    expect(fillPlanOf([]).quiet).toBe(true);
    const only = [row("보탬", "세운 천간", "丁"), row("흘림", "대운 지지", "午")];
    expect(fillPlanOf(only, FILL_KINDS_V22).quiet).toBe(true);
    expect(fillPlanOf(only).quiet).toBe(false);
  });
});

describe("채움 사실 대조(규칙 8 — 2장 단계 칸)", () => {
  const dy = annualDayunOf("乙", { ok: true, value: { selectedCycle: { ganji: "庚午", startYear: 2026, endYear: 2035 }, transition: null, notice: "" } } as never, [{ ganji: "庚午", span: "2026~2035" }]);
  const m = annualMyeongriOf(YUNA, 2027, dy, "int31.test", NOW);
  const bad = (text: string, path = "flow.steps.fill.body") => checkFillClaims([{ path, text }], m).map(p => p.why);
  it("책 값과 맞는 주장 0: 흘림(목→화 · 올해 · 대운) · 보탬(화 · 금) · 「채우기보다」는 채움 부정", () => {
    expect(bad("올해 정(丁)이 많은 목(나무) 기운을 화(불)로 흘려요.")).toEqual([]);
    expect(bad("지금 대운의 오(午)도 목(나무) 기운을 화(불)로 흘려요.")).toEqual([]);
    expect(bad("지금 대운의 경(庚)이 적던 금(쇠) 기운을 보태요.")).toEqual([]);
    expect(bad("새로 채우기보다 흘려 쓰는 쪽이에요.")).toEqual([]);
  });
  it("책 값과 다른 주장 → 오류: 없는 판정 · 다른 기운 · 다른 출처 · 있는데 없다고 함", () => {
    expect(bad("올해 미(未)가 토(흙) 기운을 더 짙게 해요.").length).toBeGreaterThan(0); // 유나 토 보통 — 넘침 없음
    expect(bad("올해 정(丁)이 수(물) 기운을 보태요.").length).toBeGreaterThan(0);
    expect(bad("올해 정(丁)이 적던 금(쇠) 기운을 보태요.").length).toBeGreaterThan(0); // 금 보탬은 대운 庚
    expect(bad("화(불) 기운은 흘러 들어오지 않아요.").length).toBeGreaterThan(0);
  });
  it("고리가 있는데 「아무 일 없음」 꼴 → 오류 · 고리 없는 책은 0", () => {
    expect(bad("올해는 판의 결이 한쪽으로 쏠리지 않고 타고난 결 그대로 지나요.").length).toBeGreaterThan(0);
    const quiet = { ...m, fill: [], plan: fillPlanOf([]) } as AnnualMyeongri;
    expect(checkFillClaims([{ path: "flow.steps.fill.body", text: `올해는 ${MR_QUIET}예요.` }], quiet)).toEqual([]);
  });
  it("2장 다른 단계는 기운 낱말이 있을 때만(R-2.2: 원리 칸 why는 칸 계약에서 지움)", () => {
    expect(bad("손으로 결과물을 내는 일이 늘어 채워지는 느낌이에요.", "flow.steps.year.body")).toEqual([]);
  });
  const F = MAT31_BOOKS.R21F, haveF = existsSync(F.slots) && existsSync(F.myeongri);
  it.skipIf(!haveF)("R-2.2 기운 낱말 없는 맺음은 같은 단계가 값으로 받친 판정과 같이 읽는다(F fill.lead 거짓 걸림 → 0 · 받침 없으면 그대로 걸림)", () => {
    const fm = readMyeongri(F.myeongri);
    const lead = (JSON.parse(readFileSync(F.slots, "utf8")) as { flow: { steps: { fill: { lead: string } } } }).flow.steps.fill.lead;
    expect(checkFillClaims([{ path: "flow.steps.fill.lead", text: lead }], fm)).toEqual([]);
    // 같은 단계에 「정(丁) → 화(불) 더함」이 없으면 맺음 「필요한 불은 채워지고 … 대운이」는 받침이 없어 그대로 본다.
    const last = sentencesOf(lead).at(-1)!;
    expect(last).toContain("채워지고");
    expect(checkFillClaims([{ path: "flow.steps.fill.lead", text: last }], fm).map(p => p.rule)).toEqual(["8 채움"]);
  });
});

describe.skipIf(!have)("시안 세 권 — 값 판 2 · 2장 채움 단계 다시 쓴 시안", () => {
  it("판 1 → 판 2 올림: 채움 밖 값은 같고 판 1 채움 줄 = 판 2 줄 중 판 2.2 종류", () => {
    for (const p of books) {
      const v1 = v1PathOf(MAT31_BOOKS[p].myeongri);
      expect(existsSync(v1), v1).toBe(true);
      expect(myeongriUpgradeDiff(JSON.parse(readFileSync(v1, "utf8")), readMyeongri(MAT31_BOOKS[p].myeongri)), p).toEqual([]);
    }
  });
  it("본문 고리(INT-4 같은 길): 유나 丁 흘림 · 庚 보탬(午 흘림은 같은 길 — 한마디) · 민재 丁 더함 · 申 흘림 · 未 넘침 · 시간 모름 유나 丁 흘림 · 庚 보탬", () => {
    const body = (p: (typeof books)[number]) => { const m = readMyeongri(MAT31_BOOKS[p].myeongri); return m.plan.body.map(i => `${m.plan.rings[i].char}:${m.plan.rings[i].body === "over" ? "넘침" : m.plan.rings[i].kinds[0]}`); };
    expect(body("P1")).toEqual(["丁:흘림", "庚:보탬"]);
    expect(body("P2")).toEqual(["申:흘림", "丁:더함", "未:넘침"]);
    expect(body("P1t0")).toEqual(["丁:흘림", "庚:보탬"]);
  });
  it("2장 채움 칸: 고리 없음 꼴 0 · 본문 고리 출처(올해 / 지금 대운)를 나눠 말함 · 유나 본문 고리 庚 보탬을 씀 · 같은 길 午는 한마디(INT-4)", () => {
    for (const p of books) {
      const s = JSON.parse(readFileSync(MAT31_BOOKS[p].slots, "utf8")) as { flow: { steps: { fill: { lead: string; body: string } } } };
      const t = `${s.flow.steps.fill.lead} ${s.flow.steps.fill.body}`;
      expect(t, p).not.toMatch(/타고난 결 그대로|채우거나 [^,.]*않|아무 일/);
      expect(t, p).toMatch(/올해/);
      expect(t, p).toMatch(/지금 대운/);
      if (p !== "P2") { expect(t, p).toMatch(/경\(庚\)[^.]*보태/); expect(t, p).toMatch(/대운 오\(午\)도 같은 길/); }
      expect(checkFillClaims([{ path: "flow.steps.fill.lead", text: s.flow.steps.fill.lead }, { path: "flow.steps.fill.body", text: s.flow.steps.fill.body }], readMyeongri(MAT31_BOOKS[p].myeongri)), p).toEqual([]);
    }
  });
  it("브리프 2장 채움 칸: 흘림 · 보탬 고리는 규칙 뜻 · 규칙 모습(규칙마다 3줄 중 한 번) · 틀(출처 나눔) · 항목 모습 · 같은 길 고리는 한마디(INT-4)", () => {
    const br = briefOfFixture("P1"), fill = br.slots.find(s => s.path === "flow.steps.fill")!;
    const ids = fill.units.map(u => u.id);
    expect(ids).toEqual(expect.arrayContaining(["int31:mr:rule:fill-flow#why", "int31:mr:rule:fill-flow#frame@올해·정(丁)·목(나무)·화(불)", "int31:mr:rule:fill-add#why", "int31:mr:rule:fill-add#frame@지금 대운의·경(庚)·금(쇠)"]));
    for (const k of ["fill-flow", "fill-add"]) expect(ids.filter(i => new RegExp(`^int31:mr:rule:${k}#looks\\.[0-2]$`).test(i)).length, k).toBe(1);
    expect(ids).not.toContain("int31:mr:rule:fill-flow#frame@지금 대운의·오(午)·목(나무)·화(불)");
    expect(fill.need).toContain("「대운 오(午)도 같은 길」");
    expect(fill.need).not.toContain("근거에만");
  });
});

describe("명리 사전 「모습」 해요체 옮김(INT-3.1 — 원문 knowledge-v5 니다체 · 손으로 옮김)", () => {
  const d = myeongriDict(), supp = myeongriSupplement();
  const all = [...d.entries.values()].flatMap(x => [...x.values()]);
  const int31 = all.flatMap(e => e.looks.filter(l => l.src.startsWith("int31:mr:")).map(l => ({ e, l })));
  it("빈칸 감사: 빈칸 있는 항목 0(INT-3 97 → 0) · 관계 × 자리 빈 칸 8은 그대로(쓸 만한 원문 없음)", () => {
    const a = myeongriAudit(d);
    expect(a.rows.filter(r => r.gaps.length).map(r => r.id)).toEqual([]);
    expect(a.cells.noLooks.length).toBe(8);
  });
  it("조후 38 · 일간 8 · 오행 17 · 신살 34 항목에 옮긴 모습 2줄씩(194줄)", () => {
    const byKind = new Map<string, number>();
    for (const { e } of int31) byKind.set(e.kind, (byKind.get(e.kind) ?? 0) + 1);
    expect(Object.fromEntries(byKind)).toEqual({ climate: 76, dayMaster: 16, element: 34, shinsal: 68 });
  });
  it("옮긴 문장 = 원문과 마지막 어절만 다름(뜻 · 낱말 그대로) · 원문은 니다체 · 옮긴 문장은 해요체 · 처방 0", () => {
    for (const { e, l } of [...int31, ...all.flatMap(e => (e.forYouLines ?? []).map(l => ({ e, l })))]) {
      const o = e.left.find(x => x.src === l.from);
      expect(o, `${l.src} ← ${l.from}`).toBeDefined();
      expect(toneOf(o!.text), o!.src).toBe("니다");
      expect(toneOf(l.text), l.src).toBe("해요");
      expect(isDirective(l.text), l.src).toBe(false);
      const head = (s: string) => s.replace(/\s*\S+$/, "");
      expect(head(l.text), l.src).toBe(head(o!.text));
      expect(sentencesOf(l.text).length).toBe(1);
    }
  });
  it("「당신에게는」 원문은 항목의 당신에게는 문장(forYouLines) — 「당신에게는」으로 시작 · 꼴 문제 0", () => {
    const fy = all.flatMap(e => e.forYouLines ?? []);
    expect(fy.length).toBe(70);
    for (const l of fy) expect(l.text).toMatch(/^당신에게는 /);
    expect(principleFormProblems(all)).toEqual([]);
    for (const [id, v] of Object.entries(supp.entries)) for (const l of [...(v.looks ?? []), ...(v.forYou ?? [])]) if (l.id.startsWith("int31:")) expect(l.from.startsWith(`${id}#`), l.id).toBe(true);
  });
  it("브리프 타고난 판 칸: 그 항목에 당신에게는 문장이 있으면 「지금 맥락」으로 하나 낸다(갑목 · 봄)", () => {
    const f = MAT31_BOOKS.P1;
    if (![f.ziwei, f.book, f.input, f.tarot].every(existsSync)) return;
    const book = JSON.parse(readFileSync(f.book, "utf8")) as AnnualBookLike, inp = readAnnualInput(f.input);
    const natal: NatalPillars = { year: { stem: "甲", branch: "子" }, month: { stem: "丙", branch: "寅" }, day: { stem: "甲", branch: "子" }, hour: null };
    const my = annualMyeongriOf(natal, 2027, annualDayunOf("甲", { ok: false, error: "x" }, []), "int31.test", NOW);
    expect(my.climate.featureKey).toBe("甲:spring");
    const br = buildAnnualBrief({ key: "int31:test", callName: "가나", fortune: computeFortune(fortuneInputOf(natal, 2027)), situation: inp.situation, measure: measureOf(book.draft.sheet), tarot: JSON.parse(readFileSync(f.tarot, "utf8")), line: inp.line, ziwei: readZiwei(f.ziwei), myeongri: my });
    const natalSlot = br.slots.find(s => s.path === "flow.steps.natal")!;
    const you = natalSlot.units.filter(u => u.id.startsWith("int31:mr:") && u.id.includes("#forYou."));
    expect(you.map(u => u.id)).toContain("int31:mr:climate:甲:spring#forYou.0");
    expect(you.every(u => u.kind === "지금 맥락")).toBe(true);
  });
});

describe("자미 별 왜 11 · 화기 쉬운 뜻(ziwei/principle.json)", () => {
  const z = ziweiDict();
  const stars = ["cheongi", "mugok", "yeomjeong", "cheonbu", "tamrang", "geomun", "cheonsang", "cheonryang", "pagun", "chilsal", "cheondong"];
  it("11 별 왜 = int31 줄(분류 구절만 뺌 · 니다체 · 남두/북두 0 · from 원문)", () => {
    for (const k of stars) {
      const e = z.stars.get(k as never)!;
      expect(e.why?.src, k).toBe(`int31:zw:star:${k}#why`);
      expect(e.why?.from, k).toMatch(new RegExp(`^zw:star:${k}#meaning\\.0`));
      expect(toneOf(e.why!.text), k).toBe("니다");
      expect(e.why!.text, k).not.toMatch(/남두|북두/);
    }
  });
  it("화기 쉬운 뜻 「마음이 오래 머묾」", () => {
    expect(z.mutagens.get("gi")!.easy?.text).toMatch(/^마음이 오래 머묾/);
  });
});

describe("13장 만든 방법 — 채움 기준 줄 판 2.3(니다체)", () => {
  it("채움 · 더함 · 빈칸 채움 · 보탬 · 흘림 · 넘침 · 세운과 대운은 나눠 봄 · 억부 안 씀", () => {
    for (const w of ["채움", "더함", "빈칸 채움", "보탬", "흘림", "넘침", "나눠 봅니다", "억부"]) expect(MYEONGRI_MADE, w).toContain(w);
    for (const s of MYEONGRI_MADE.split(/(?<=[.])\s+/)) expect(toneOf(s), s).toBe("니다");
  });
});
