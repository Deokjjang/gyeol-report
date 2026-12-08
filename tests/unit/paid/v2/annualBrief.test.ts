// 신년운 브리프(src/lib/paid/v2/annualBrief.ts — MAT-3 2, SELECT-01 §2~§4): 규칙마다 시험 · 결정론 · 다른 열쇠 → 다를 수 있음 · 빈 칸 0 · 같은 단위 0 · 조건 어긋남 0 · 상황 모름이면 오류(MAT-3.1 · SELECT-02 §1).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ANNUAL_BRIEF_VERSION, UNKNOWN_SITUATION, areaDomains, briefPool, briefProblems, buildAnnualBrief, condTier, situationFromInput,
  type AnnualBrief, type BriefJob, type BriefLove, type BriefSituation,
} from "../../../../src/lib/paid/v2/annualBrief";
import { computeFortune, fortuneInputOf, type NatalPillars, type Signal } from "../../../../src/lib/paid/v2/fortune";
import { GROUP_FACETS, type MeasureRow } from "../../../../src/lib/paid/v2/annualView";
import { TAROT_DRAW_VERSION, type TarotDraw } from "../../../../src/lib/paid/v2/tarot";
import type { V2Requires } from "../../../../src/data/paid/v2/schema";
import type { AnnualLine } from "../../../../src/lib/paid/v2/annualInput";

/** 유나(P1 = 7c 「A」): 己卯 · 丁卯 · 乙丑 · 庚辰. */
const YUNA: NatalPillars = { year: { stem: "己", branch: "卯" }, month: { stem: "丁", branch: "卯" }, day: { stem: "乙", branch: "丑" }, hour: { stem: "庚", branch: "辰" } };
/** 다른 일간 · 시 모름: 甲子 · 丙寅 · 壬午 · (시 없음). */
const OTHER: NatalPillars = { year: { stem: "甲", branch: "子" }, month: { stem: "丙", branch: "寅" }, day: { stem: "壬", branch: "午" }, hour: null };
const FACETS = [...new Set(Object.values(GROUP_FACETS).flat())];
/** 측정 면: 차례대로 85 · 20 · 70 · 35 … (균형 41~59 없음). */
const MEASURE: MeasureRow[] = FACETS.map((facet, i) => ({ facet, me: [85, 20, 70, 35][i % 4], friend: null }));
const TAROT: TarotDraw = { version: TAROT_DRAW_VERSION, n: 15, reversed: false, drawnAt: "2026-12-08T00:00:00.000Z", by: "test" };
const F = computeFortune(fortuneInputOf(YUNA, 2027));
/** 나의 한 줄(시안 유나 — 돈 · 소망). */
const LINE: AnnualLine = { kind: "소망", text: "올해는 내 작업으로 부수입을 만들고 싶어요", area: "money", areaFrom: "낱말 표", suggested: "money", masked: [], crisis: false, decision: null };
const brief = (sit: BriefSituation, key = "annual:P1:2027", natal = YUNA, tarot = TAROT, line = LINE) =>
  buildAnnualBrief({ key, callName: "유나", fortune: natal === YUNA ? F : computeFortune(fortuneInputOf(natal, 2027)), situation: sit, measure: MEASURE, tarot, line });
const JOBS: BriefJob[] = ["employee", "job_seeker", "student", "business", "freelancer", "other"];
const LOVES: BriefLove[] = ["single", "dating", "married"];
const ALL_SITS: BriefSituation[] = JOBS.flatMap(job => LOVES.map(love => ({ job, love })));
const B = brief({ job: "employee", love: "single" });
const units = (br: AnnualBrief) => br.slots.flatMap(s => s.units.map(u => ({ ...u, path: s.path, section: s.section })));
const src = new Map(briefPool().all.map(u => [u.id, u] as const));
const slot = (br: AnnualBrief, path: string) => br.slots.find(s => s.path === path)!;
const sigKeyOf = (s: Signal) => `${s.ref.row}|${s.ref.key}`;
const GROUP: Readonly<Record<string, string>> = { 比肩: "PEER", 劫財: "PEER", 食神: "OUTPUT", 傷官: "OUTPUT", 偏財: "WEALTH", 正財: "WEALTH", 偏官: "OFFICER", 正官: "OFFICER", 偏印: "RESOURCE", 正印: "RESOURCE" };

describe("결정론 · 돌려 고르기", () => {
  it("같은 입력 → 같은 브리프(두 번 · 입력 복사본)", () => {
    const a = JSON.stringify(B);
    expect(JSON.stringify(brief({ job: "employee", love: "single" }))).toBe(a);
    expect(JSON.stringify(buildAnnualBrief(structuredClone({ key: "annual:P1:2027", callName: "유나", fortune: F, situation: { job: "employee", love: "single" }, measure: MEASURE, tarot: TAROT, line: LINE })))).toBe(a);
    expect(B.version).toBe(ANNUAL_BRIEF_VERSION);
  });
  it("다른 책 열쇠 → 같은 계산 값, 고른 단위는 달라질 수 있다(같은 순위 후보를 씨앗으로 돌린다)", () => {
    const keys = ["annual:P1:2027", "annual:X1:2027", "annual:X2:2027", "annual:X3:2027"];
    const ids = keys.map(k => units(brief({ job: "employee", love: "single" }, k)).map(u => u.id).join(","));
    expect(new Set(keys.map(k => JSON.stringify(brief({ job: "employee", love: "single" }, k).calc))).size).toBe(1);
    expect(new Set(ids).size).toBeGreaterThan(1);
  });
  it("돌림 기록: 같은 순위 후보가 둘 이상인 칸이 있고, ties는 1 이상", () => {
    const us = units(B);
    expect(us.every(u => u.why.ties >= 1)).toBe(true);
    expect(us.some(u => u.why.ties > 1)).toBe(true);
  });
});

describe("빈 칸 0 · 같은 단위 0 · 조건 어긋남 0 (§4 · §7)", () => {
  it.each(ALL_SITS.map(s => [`${s.job} · ${s.love}`, s] as const))("유나 2027 · %s", (_, s) => expect(briefProblems(brief(s))).toEqual([]));
  it.each(ALL_SITS.filter((_, i) => i % 4 === 0).map(s => [`${s.job} · ${s.love}`, s] as const))("다른 일간 · 시 모름 · %s", (_, s) => expect(briefProblems(brief(s, "annual:X:2027", OTHER))).toEqual([]));
  it("검사기는 빈 칸 · 같은 단위 · 조건 어긋남 · 쓰는 법 둘을 잡는다", () => {
    const first = B.slots.find(s => s.path === "areas.work")!, u0 = first.units[0], use = first.units.find(u => u.kind === "쓰는 법")!;
    const married = [...src.values()].find(u => u.domain === "marriage" && u.requires.relationship === "married")!;
    const bad: AnnualBrief = { ...B, slots: B.slots.map(s => s.path === "areas.money" ? { ...s, units: [] } : s.path === "areas.change" ? { ...s, units: [...s.units, u0, { ...use, id: married.id, why: { ...use.why, key: "X" } }] } : s.path === "areas.people" ? { ...s, units: [...s.units, { ...use, id: "p1.比肩.relationships.1.use", why: { ...use.why, key: "Y" } }] } : s) };
    const kinds = briefProblems(bad).map(p => `${p.kind} ${p.path}`);
    expect(kinds).toContain("빈 칸 areas.money");
    expect(kinds).toContain("같은 단위 areas.change");
    expect(kinds).toContain("조건 어긋남 areas.change");
    expect(kinds).toContain("쓰는 법 둘 areas.people");
  });
});

describe("규칙 · 상황 맞춤(§3-2)", () => {
  const R = (job: V2Requires["job"], relationship: V2Requires["relationship"]): V2Requires => ({ job, relationship, children: "any" });
  it("condTier: 맞는 조건 0 · 조건 없음 1 · 어긋남 null · 모름이면 조건 단위는 어긋남 · unmarried = 솔로 · 연애 중", () => {
    const s: BriefSituation = { job: "employee", love: "single" };
    expect(condTier(R("any", "any"), s)).toBe(1);
    expect(condTier(R("employee", "any"), s)).toBe(0);
    expect(condTier(R("any", "single"), s)).toBe(0);
    expect(condTier(R("any", "unmarried"), s)).toBe(0);
    expect(condTier(R("any", "unmarried"), { job: null, love: "dating" })).toBe(0);
    expect(condTier(R("any", "unmarried"), { job: null, love: "married" })).toBeNull();
    expect(condTier(R("student", "any"), s)).toBeNull();
    expect(condTier(R("employee", "married"), s)).toBeNull();
    expect(condTier(R("employee", "any"), { job: null, love: null })).toBeNull();
    expect(condTier(R("any", "any"), { job: null, love: null })).toBe(1);
    expect(condTier({ ...R("any", "any"), children: "has" } as V2Requires, s)).toBeNull();
  });
  it("입력 흐름 → 상황: 자영업 · 사업 = business, 주부 · 무직 · 기타 = other, 썸 = 솔로, 결혼 준비 = 연애 중, 빈 값 = 모름", () => {
    expect(situationFromInput("employee", "single")).toEqual({ job: "employee", love: "single" });
    expect(situationFromInput("self_employed", "some")).toEqual({ job: "business", love: "single" });
    expect(situationFromInput("business_owner", "marriage_preparing")).toEqual({ job: "business", love: "dating" });
    expect(situationFromInput("homemaker", "married")).toEqual({ job: "other", love: "married" });
    expect(situationFromInput("", "")).toEqual({ job: null, love: null });
  });
  it.each(ALL_SITS.map(s => [`${s.job} · ${s.love}`, s] as const))("고른 단위는 모두 조건이 맞거나 조건 없음 · 결혼 장면은 맞는 조건만 · %s", (_, s) => {
    for (const u of units(brief(s))) {
      const x = src.get(u.id);
      if (!x) continue; // T1(운명 카드)
      const t = condTier(x.requires, s);
      expect(t, u.id).not.toBeNull();
      if (x.domain === "marriage") expect(t, u.id).toBe(0);
    }
  });
  it("상황 모름 → 오류(브리프를 만들지 않는다 — SELECT-02 §1): 둘 다 모름 · 일 상태만 모름 · 연애 상태만 모름", () => {
    expect(() => brief({ job: null, love: null })).toThrow(UNKNOWN_SITUATION);
    expect(() => brief({ job: null, love: "single" })).toThrow(UNKNOWN_SITUATION);
    expect(() => brief({ job: "employee", love: null })).toThrow(UNKNOWN_SITUATION);
    expect(() => brief(situationFromInput("", ""))).toThrow(UNKNOWN_SITUATION);
  });
  it("맞는 조건이 있으면 조건 없음보다 먼저: 한눈에 지금 맥락(C1)은 직장인이면 status:employee", () => {
    for (const l of B.calc.top) {
      const c = slot(B, `glance.lucks.${l.id}`).units.find(u => u.row === "C1")!;
      const key = c.id.split(".")[1], hasEmp = src.has(`c1.${key}.status:employee`);
      if (hasEmp) expect(c.id).toBe(`c1.${key}.status:employee`);
    }
  });
  it("두 상황(직장인 · 솔로 / 프리랜서 · 기혼)은 상황 장면이 다르다", () => {
    const a = slot(B, "flow.situation").units.map(u => u.id), b = slot(brief({ job: "freelancer", love: "married" }), "flow.situation").units.map(u => u.id);
    expect(a.length).toBe(2); expect(b.length).toBe(2);
    expect(a.some(x => x.includes("status:employee"))).toBe(true);
    expect(b.some(x => x.includes("status:freelancer"))).toBe(true);
    expect(b.some(x => x.includes("love:married"))).toBe(true);
  });
  it("옛 장면(knowledge-v5)은 v2가 모자랄 때만: 영역 칸에는 없고, 고른 신호의 v2 장면은 이미 썼거나 같은 영역 장면이 그 신호로 쓰였다", () => {
    for (const s of ALL_SITS) {
      const br = brief(s), us = units(br), used = new Set(us.map(u => u.id));
      const sigDom = new Set(us.map(u => `${u.why.key}|${u.domain}|${u.kind}`));
      for (const u of us.filter(x => x.legacy)) {
        expect(u.path.startsWith("areas."), u.id).toBe(false);
        const v2 = [...src.values()].filter(x => x.row === "P1" && x.key === u.why.key.split("|")[1] && x.kind === "장면" && condTier(x.requires, s) !== null && !(x.domain === "marriage" && condTier(x.requires, s) !== 0));
        for (const x of v2) expect(used.has(x.id) || sigDom.has(`${u.why.key}|${x.domain}|장면`), `${u.id} 앞에 ${x.id}`).toBe(true);
      }
    }
  });
});

describe("규칙 · 칸 → 재료(§2)", () => {
  it("영역 → domain: 학생이면 study 먼저, 사랑은 love · marriage, 변화는 change · alone", () => {
    expect(areaDomains("work", { job: "employee", love: null })).toEqual(["work", "study"]);
    expect(areaDomains("work", { job: "student", love: null })).toEqual(["study", "work"]);
    expect(areaDomains("love", { job: null, love: null })).toEqual(["love", "marriage"]);
    expect(areaDomains("people", { job: null, love: null })).toEqual(["relationships"]);
    expect(areaDomains("change", { job: null, love: null })).toEqual(["change", "alone"]);
  });
  it("한눈에 TOP 3: 운마다 뜻 1 + 맥락 1, 십성 뜻은 knowledge-v5 foundation", () => {
    expect(B.calc.top.map(l => l.name)).toEqual(F.lucks.slice(0, 3).map(l => l.name));
    for (const l of B.calc.top) {
      const us = slot(B, `glance.lucks.${l.id}`).units;
      expect(us.map(u => u.kind)).toEqual(["뜻", "지금 맥락"]);
    }
    expect(slot(B, "glance.lucks.talent").units[0].id).toBe("foundation:ten_god:shi_shen");
  });
  it("큰 흐름: 신호 점수 순(앞 칸의 신호 순위 ≤ 뒤 칸), 칸마다 뜻 ≤ 1 · 장면 ≤ 1, 해 볼 것 = 세운 1위 신호의 쓰는 법", () => {
    const fl = B.slots.filter(s => s.path.startsWith("flow.signal."));
    expect(fl.length).toBeGreaterThanOrEqual(4); expect(fl.length).toBeLessThanOrEqual(5);
    const ranks = fl.map(s => s.units[0].why.rank);
    expect([...ranks].sort((a, b) => a - b)).toEqual(ranks);
    for (const s of fl) { expect(s.units.filter(u => u.kind === "뜻").length).toBeLessThanOrEqual(1); expect(s.units.filter(u => u.kind === "장면").length).toBeLessThanOrEqual(1); }
    const top = [...F.yearUnit.signals].sort((a, b) => b.pts - a.pts)[0];
    expect(slot(B, "flow.tip").units.map(u => [u.kind, u.why.key])).toEqual([["쓰는 법", sigKeyOf(top)]]);
  });
  it("영역 카드: 장면 2~3(조용이면 1) · 쓰는 법 1, 장면은 그 영역 domain, 닿은 신호(조용이면 세운 십성)에서", () => {
    for (const s of ALL_SITS) {
      const br = brief(s);
      for (const a of br.calc.areas) {
        const us = slot(br, `areas.${a.id}`).units, sc = us.filter(u => u.kind === "장면");
        expect(us.filter(u => u.kind === "쓰는 법").length, `${a.id}`).toBe(1);
        if (a.n === 0) expect(sc.length).toBe(1); else { expect(sc.length).toBeGreaterThanOrEqual(2); expect(sc.length).toBeLessThanOrEqual(3); }
        for (const u of us) expect(areaDomains(a.id, s), `${a.id} ${u.id}`).toContain(u.domain);
        if (a.n === 0) for (const u of sc) expect(["P1|" + F.yearUnit.stemGod, "P1|" + F.yearUnit.branchGod, ...(s.job ? [`P1s|${GROUP[F.yearUnit.stemGod]}@status:${s.job}`, `P1s|${GROUP[F.yearUnit.branchGod]}@status:${s.job}`] : []), ...(s.love ? [`P1s|${GROUP[F.yearUnit.stemGod]}@love:${s.love}`, `P1s|${GROUP[F.yearUnit.branchGod]}@love:${s.love}`] : [])]).toContain(u.why.key);
      }
    }
  });
  it("조용한 영역(다른 일간): 세운 천간 · 지지 본기 십성 × 그 영역 장면 1", () => {
    const FO = computeFortune(fortuneInputOf(OTHER, 2027)), br = brief({ job: "freelancer", love: "married" }, "annual:X:2027", OTHER);
    const quiet = br.calc.areas.filter(a => a.n === 0);
    expect(quiet.length).toBeGreaterThan(0);
    for (const a of quiet) {
      const sc = slot(br, `areas.${a.id}`).units.filter(u => u.kind === "장면");
      expect(sc.length).toBe(1);
      expect([`P1|${FO.yearUnit.stemGod}`, `P1|${FO.yearUnit.branchGod}`]).toContain(sc[0].why.key);
      expect(slot(br, `areas.${a.id}`).need.startsWith("조용")).toBe(true);
    }
  });
  it("일·학업 장면이 상황에 안 맞으면 그 십성 묶음의 상황 장면(P1s status) — 癸 일간 2027(천간 편재 · 지지 편관) · 그 밖 · 연애 중", () => {
    const GUI: NatalPillars = { year: { stem: "乙", branch: "酉" }, month: { stem: "癸", branch: "未" }, day: { stem: "癸", branch: "亥" }, hour: { stem: "壬", branch: "子" } };
    const sit: BriefSituation = { job: "other", love: "dating" }, br = brief(sit, "annual:S8:2027", GUI);
    expect(briefProblems(br)).toEqual([]);
    const w = slot(br, "areas.work").units;
    expect(w.filter(u => u.kind === "장면").length).toBeGreaterThanOrEqual(2);
    expect(w.some(u => u.row === "P1s" && /@status:other$/.test(u.why.key))).toBe(true);
  });
  it("해 볼 것: 1위 신호의 쓰는 법이 남아 있으면 그것, 다 쓰였으면 다음 신호(빈 칸 없음)", () => {
    for (const s of ALL_SITS) {
      const br = brief(s, "annual:X:2027", OTHER), t = slot(br, "flow.tip").units;
      expect(t.length).toBe(1);
      const FO = computeFortune(fortuneInputOf(OTHER, 2027)), order = [...FO.yearUnit.signals].map((x, i) => ({ x, i })).sort((a, b) => b.x.pts - a.x.pts || a.i - b.i).map(o => sigKeyOf(o.x));
      expect(order).toContain(t[0].why.key);
    }
  });
  it("달 카드 13: 장면 1~2 · 쓰는 법 1, 단위는 그 달 1~2위 신호에서", () => {
    for (const m of F.months) {
      const us = slot(B, `months.cards.${m.key}`).units, top = [...m.signals].map((s, i) => ({ s, i })).sort((a, b) => b.s.pts - a.s.pts || a.i - b.i).slice(0, 2).map(x => sigKeyOf(x.s));
      expect(us.filter(u => u.kind === "쓰는 법").length, m.key).toBe(1);
      const sc = us.filter(u => u.kind === "장면");
      expect(sc.length).toBeGreaterThanOrEqual(1); expect(sc.length).toBeLessThanOrEqual(2);
      for (const u of us) expect(top, `${m.key} ${u.id}`).toContain(u.why.key);
    }
  });
  it("6장: M6 열쇠 = 측정 면 : high(내 값 50 이상) | low @ 그 면을 고른 세운 십성의 묶음", () => {
    expect(B.calc.traits.length).toBe(3);
    for (const t of B.calc.traits) {
      const u = slot(B, `traits.items.${t.facet}`).units, raw = MEASURE.find(r => r.facet === t.facet)!.me;
      const god = t.from.endsWith(`(${B.calc.stemGod})`) ? F.yearUnit.stemGod : F.yearUnit.branchGod;
      const g = Object.entries(GROUP_FACETS).find(([k]) => k === ({ 比肩: "PEER", 劫財: "PEER", 食神: "OUTPUT", 傷官: "OUTPUT", 偏財: "WEALTH", 正財: "WEALTH", 偏官: "OFFICER", 正官: "OFFICER", 偏印: "RESOURCE", 正印: "RESOURCE" } as Record<string, string>)[god])!;
      expect(g[1]).toContain(t.facet);
      expect(u.map(x => x.id)).toEqual([`m6.${t.facet}:${raw >= 50 ? "high" : "low"}@${g[0]}`]);
    }
  });
  it("운명 카드: 뽑힌 카드 · 방향의 T1 칸 셋(뜻 · 올해 · 조언) — 역방향이면 reversed", () => {
    expect(slot(B, "fate").units.map(u => u.id)).toEqual(["t1.15.upright.meaning", "t1.15.upright.year", "t1.15.upright.advice"]);
    const r = brief({ job: "freelancer", love: "married" }, "annual:P2:2027", YUNA, { ...TAROT, n: 18, reversed: true });
    expect(slot(r, "fate").units.map(u => u.id)).toEqual(["t1.18.reversed.meaning", "t1.18.reversed.year", "t1.18.reversed.advice"]);
    expect(r.calc.tarot).toMatchObject({ n: 18, ko: "달", roman: "XVIII", reversed: true });
  });
  it("관계(P2) 단위는 그 신호가 닿은 자리(seat)의 것만", () => {
    const seats = new Map<string, Set<string>>();
    for (const u of [F.yearUnit, ...F.months]) for (const s of u.signals) if (s.ref.row === "P2") for (const st of s.ref.seats) seats.set(s.ref.key, new Set([...(seats.get(s.ref.key) ?? []), st]));
    for (const u of units(B).filter(x => x.row === "P2")) { const x = src.get(u.id)!; if (x.seat) expect([...(seats.get(x.key) ?? [])], u.id).toContain(x.seat); }
  });
});

describe("규칙 · 책 안(§4)", () => {
  it.each(ALL_SITS.filter((_, i) => i % 3 === 0).map(s => [`${s.job} · ${s.love}`, s] as const))("쓰는 법은 한 절에 하나 · 같은 신호는 다른 영역이나 다른 종류로 · %s", (_, s) => {
    const us = units(brief(s)), per = new Map<string, number>(), dk = new Set<string>();
    for (const u of us) {
      if (u.kind === "쓰는 법") per.set(u.section, (per.get(u.section) ?? 0) + 1);
      const k = `${u.why.key}|${u.domain}|${u.kind}`; expect(dk.has(k), k).toBe(false); dk.add(k);
    }
    expect([...per.values()].every(n => n === 1)).toBe(true);
  });
  it("칸 차례는 책 차례(표지 · 한눈에 · 큰 흐름 · 영역 · 열두 달 · 내 결로 · 운명 카드 · 계획 · 고민)", () => {
    const order = [...new Set(B.slots.map(s => s.path.split(".")[0]))];
    expect(order).toEqual(["cover", "glance", "flow", "areas", "months", "traits", "fate", "plan", "worry"]);
  });
  it("브리프는 서버 전용(import \"server-only\") · 화면 쪽 파일은 브리프를 읽지 않는다", () => {
    expect(readFileSync("src/lib/paid/v2/annualBrief.ts", "utf8").startsWith('import "server-only";')).toBe(true);
    for (const f of ["src/components/paid/v2/AnnualV2.tsx"]) expect(readFileSync(f, "utf8")).not.toMatch(/annualBrief/);
  });
});
