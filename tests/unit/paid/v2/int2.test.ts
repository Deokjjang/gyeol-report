// INT-2 시험(INTERP-01 판 2.2 §5.2 · §7 · §8 · §13): 자미 2027 값 연결 · 자미 원리 사전 · 3장 「올해 네 별」 · 차례 판 2.2.
//  · 순수: 차례 판 2.2 · 궁 → 영역 표 · 엔진 annualFlow = 책 값(무작위 명반) · 丁年 사화표 · 시간 없음 값 · 사전 꼴(시키는 문장은 마무리 재료) · 빈칸 감사 ·
//    틀 토씨 · 자미 사실 대조(맞음 / 틀림 / 시간 없음 궁 낱말) · 13장 만든 방법 글 · 1장 운 이름 굵게.
//  · 그린 화면 · 책 값(로컬 .cache 유나 · 민재 · 유나 − 시간 — 없으면 건너뜀): 저장 값 = 엔진 재계산 · 결과지 명반 = 엔진 ·
//    시간 있음 = 네 별 표 · 유년 명궁 줄 · 명반 접기 12칸 / 시간 없음 = 표 · 명반 없음 · 안내 줄 · 궁 낱말 0 · 검사 0 · 3장 브리프 재료.
import { existsSync, readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AnnualV2 } from "../../../../src/components/paid/v2/AnnualV2";
import { computeZiweiChart } from "../../../../src/lib/ziwei/chart";
import { annualFlow } from "../../../../src/lib/ziwei/horoscope";
import { MUTAGEN_SCHOOL_VARIANTS, MUTAGEN_TABLE } from "../../../../src/lib/ziwei/basis";
import { MAJOR_STARS, MUTAGEN_NAMES, PALACE_NAMES, PALACES, STAR_NAMES } from "../../../../src/lib/ziwei/ids";
import { PALACE_AREA, ZIWEI_ONLY_PALACES, annualZiweiDiff, annualZiweiOf, isAnnualZiwei, sheetChartProblems, ziweiViewOf, type AnnualZiwei } from "../../../../src/lib/paid/v2/ziwei";
import { fillZiweiFrame, ziweiAudit, ziweiDict } from "../../../../src/lib/paid/v2/ziweiDict";
import { adviceHits, isDirective, principleFormProblems } from "../../../../src/lib/paid/v2/principle";
import { checkZiweiClaims } from "../../../../src/lib/paid/v2/claimsCheck";
import { checkAnnualBook } from "../../../../src/lib/paid/v2/annualCheck";
import { LABELS, NOTICE_LINES, ziweiMadeText } from "../../../../src/lib/paid/v2/annualFixed";
import { annualFixedTexts, toneOf } from "../../../../src/lib/paid/v2/interpRules";
import { ANNUAL_CHAPTERS, ANNUAL_NAV, annualOrderOf } from "../../../../src/lib/paid/v2/sections";
import { annualBoldPlan, glanceLuckPrefix } from "../../../../src/lib/paid/v2/emphasis";
import { LUCK_OF } from "../../../../src/lib/paid/v2/fortune";
import { briefProblems } from "../../../../src/lib/paid/v2/annualBrief";
import { briefOfFixture, MAT31_BOOKS, readMyeongri, readZiwei } from "../../../../tools/paid/v2-brief";
import { mat31Book } from "../../../../tools/paid/v2-mat31-check";
import { engineChartOf, fixAnnualZiwei } from "../../../../tools/paid/v2-ziwei-fix";
import { sentencesOf } from "../../../../src/lib/paid/v2/principle";
import { randomInputs } from "../../ziwei/helpers";
import { isCrossPath } from "../../../../src/lib/paid/v2/cross";

const AS_OF = "2026-12-09";
const NOW = () => new Date("2026-12-09T00:00:00Z");
/** 시험용 명반 하나(정확한 시각) → 2027 책 값. */
const chartOf = (birthDate: string, birthTime: string, gender: "MALE" | "FEMALE") => computeZiweiChart({ birthDate, birthTime, birthTimeUnknown: false, gender } as never, AS_OF);
const Z1 = annualZiweiOf(chartOf("1996-03-14", "09:20", "FEMALE"), 2027, "int2.test", NOW);
const Z0 = annualZiweiOf(null, 2027, "int2.test", NOW);
const ko = { m: (m: keyof typeof MUTAGEN_NAMES) => MUTAGEN_NAMES[m].ko, s: (s: string) => STAR_NAMES[s as keyof typeof STAR_NAMES].ko, p: (p: keyof typeof PALACE_NAMES) => PALACE_NAMES[p].ko };

describe("차례 판 2.2(sections.ts — INTERP-01 §8)", () => {
  it("0 표지 · 1 한눈에 · 2 명리 · 3 자미 · 4 타로①(자리만) · 5 영역 · 6 상반기 · 7 타로②(자리만) · 8 하반기 · 9~14(R-2.1 12 답의 카드 · 13 나의 한 줄)", () => {
    expect(ANNUAL_CHAPTERS.map(c => c.n)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
    const c = (n: number) => ANNUAL_CHAPTERS[n];
    expect([c(3).name, c(3).drawn, c(3).slots]).toEqual(["올해 네 별", true, ["ziwei.lead", "ziwei.stars"]]);
    expect([c(4).drawn, c(4).slots, c(7).drawn, c(7).slots]).toEqual([false, [], false, []]);
    expect([c(5).name, c(5).slots]).toEqual(["영역별 운", ["areas"]]);
    // INT-3: 2장 칸 = 해석 사슬 다섯 단계(읽는 차례) + 들어오는 운 다리(INTERP-01 §4).
    expect(c(2).slots).toEqual(["flow.steps.natal", "flow.steps.decade", "flow.steps.year", "flow.steps.touch", "flow.steps.fill", "flow.bridge"]);
    expect(ANNUAL_NAV.map(x => x.n)).toEqual([1, 2, 3, 5, 6, 8, 9, 10, 11, 12, 13, 14]);
  });
});

describe("궁 → 영역 표(ziwei.ts PALACE_AREA — 한 곳)", () => {
  it("관록 → 일 · 재백 → 돈 · 부처 → 사랑 · 노복(교우) · 형제 → 사람 · 질액 → 컨디션 · 천이 → 변화", () => {
    expect(PALACE_AREA).toEqual({ gwanrok: "work", jaebaek: "money", bucheo: "love", nobok: "people", hyeongje: "people", jilaek: "condition", cheoni: "change", myeong: null, bokdeok: null, jeontaek: null, bumo: null, janyeo: null });
  });
  it("명궁 · 복덕 · 전택 · 부모 · 자녀 · 신궁은 자미 장에서만(영역 없음)", () => {
    expect([...ZIWEI_ONLY_PALACES].sort()).toEqual(["명궁", "복덕궁", "부모궁", "신궁", "자녀궁", "전택궁"].sort());
  });
});

describe("엔진 annualFlow = 책 값(annualZiweiOf — 계산은 엔진 그대로, 꼴만 바꿈)", () => {
  // 명반은 한 번만 세운다(해마다 다시 세우지 않음) — 전체 시험 부하에서도 시간 안에.
  const charts = randomInputs(20271, 120).map(input => ({ input, chart: computeZiweiChart(input, AS_OF) }));
  it.each([2027, 1999, 2040])("무작위 명반 120개 × %i년: 사화 4(별 · 궁) · 유년 명궁 · 그해 대한이 엔진과 같다", { timeout: 60_000 }, year => {
    for (const { input, chart } of charts) {
      const f = annualFlow(chart, year), z = annualZiweiOf(chart, year, "int2.test", NOW);
      const tag = `${input.birthDate} ${input.birthTime || "시진"} ${input.gender}`;
      expect(isAnnualZiwei(z), tag).toBe(true);
      expect([z.stem, z.branch, z.hasChart], tag).toEqual([f.stem, f.branch, true]);
      expect(z.mutagens.map(m => [m.mutagen, m.star, m.palace, m.schoolVariant]), tag).toEqual(f.mutagens.map(m => [m.mutagen, m.star, m.palace, m.schoolVariant]));
      for (const m of z.mutagens) expect(m.branch, tag).toBe(chart.palaces.find(p => p.id === m.palace)!.branch);
      expect([z.chart!.lifePalace, z.chart!.lifeBranch], tag).toEqual([f.lifePalace, f.branch]);
      expect(z.chart!.decadal, tag).toEqual(f.decadal ? { palace: f.decadal.palace, branch: f.decadal.branch, stem: f.decadal.stem, startYear: f.decadal.startYear, endYear: f.decadal.endYear } : null);
      expect(z.chart!.palaces.map(p => [p.id, p.branch, p.majors]), tag).toEqual(chart.palaces.map(p => [p.id, p.branch, p.majors]));
      expect(z.chart!.bodyPalace, tag).toBe(chart.bodyPalace.palace);
      // 같은 입력 = 같은 값(계산 시각 · 도구 이름은 비교에서 뺀다).
      expect(annualZiweiDiff(z, annualZiweiOf(chart, year, "다른 도구", () => new Date(0))), tag).toEqual([]);
    }
  });
  it("값이 다르면 다른 칸을 돌려준다(빈 목록 = 같음)", () => {
    const bad: AnnualZiwei = { ...Z1, mutagens: Z1.mutagens.map((m, i) => (i === 0 ? { ...m, palace: m.palace === "myeong" ? "bumo" : "myeong" } : m)) };
    expect(annualZiweiDiff(bad, Z1).length).toBeGreaterThan(0);
  });
});

describe("丁年(2027) 사화표 · 시간 없음 값", () => {
  it("화록 태음 · 화권 천동 · 화과 천기 · 화기 거문 — 학파 차이 없는 해", () => {
    expect(MUTAGEN_TABLE["丁"]).toEqual(["taeeum", "cheondong", "cheongi", "geomun"]);
    expect(MUTAGEN_SCHOOL_VARIANTS["丁"] ?? []).toEqual([]);
    expect([Z1.stem, Z1.branch, Z1.basis.variantYear]).toEqual(["丁", "未", false]);
  });
  it("출생 시간 없음: 사화 별 4개만 — 궁 · 지지 · 명반 값 없음", () => {
    expect([Z0.hasChart, Z0.chart]).toEqual([false, null]);
    expect(Z0.mutagens.map(m => [m.mutagen, m.star, m.palace, m.branch])).toEqual([["rok", "taeeum", null, null], ["gwon", "cheondong", null, null], ["gwa", "cheongi", null, null], ["gi", "geomun", null, null]]);
    const v = ziweiViewOf(Z0);
    expect([v.life, v.chart, v.rows.every(r => r.palace === null && r.palaceKo === null && r.area === null)]).toEqual([null, null, true]);
  });
});

describe("자미 원리 사전(ziweiDict — knowledge-v5/ziwei 읽기만 + 보충 파일)", () => {
  const d = ziweiDict(), all = [...d.mutagens.values(), ...d.stars.values(), ...d.palaces.values(), ...d.rules.values()];
  it("꼴: 모습 · 그늘에 시키는 문장 0 · 모습 해요체 · 왜 니다체 · 마무리 재료는 모두 시키는 문장", () => {
    expect(principleFormProblems(all)).toEqual([]);
    for (const e of all) for (const l of e.closing) expect(isDirective(l.text), l.src).toBe(true);
  });
  it("「조건 → 좋은 결과」 권유(INT-1 처방 패턴 밖)는 마무리 재료로 — 모습 설명(그늘)은 그늘에 남는다", () => {
    const closing = new Map(all.flatMap(e => e.closing.map(l => [l.src, l.text] as const)));
    const shade = new Set(all.flatMap(e => e.shade.map(l => l.src)));
    for (const src of ["zw:mutagen:rok#overuse.0.1", "zw:mutagen:gwon#overuse.0.1", "zw:mutagen:gwon#shadow.1", "zw:mutagen:gwa#overuse.0.1", "zw:star:cheondong#shadow.1", "zw:star:cheongi#shadow.1"]) expect(closing.has(src), src).toBe(true);
    for (const src of ["zw:mutagen:gwon#overuse.0.0", "zw:star:cheondong#overuse.1.0", "zw:star:cheondong#shadow.0"]) expect(shade.has(src), src).toBe(true);
    expect(adviceHits("급하지 않은 일은 한 번쯤 상대 순서대로 가 보면 믿음이 더 쌓여요.")).toEqual(["해 보면 · 해 주면 → 결과"]);
    expect(adviceHits("그럴 때는 큰 결심 말고 십 분짜리 시작 하나면 다시 굴러가요.")).toEqual(["그럴 때는 → 해 볼 것"]);
    // 본동사 「보면」 · 「~야 ~는지」 · 「나중에야」 · 「해야 하는」은 모습 설명이라 걸지 않는다.
    for (const ok of ["남의 방식을 보면 답답해질 때가 있어요.", "직접 확인해야 마음이 놓여서 오래 붙잡습니다.", "나중에야 그 뜻을 알아요.", "끝까지 해야 하는 일 앞에서 힘이 나요.", "어디까지 해야 하는지 먼저 물어요."]) expect(adviceHits(ok), ok).toEqual([]);
  });
  it("빈칸 감사(丁年 사화 4 · 주성 14 · 궁 12 + 신궁): 항목 빠짐 0 · 빈칸은 궁 · 신궁의 「모습」 13칸뿐", () => {
    const a = ziweiAudit("丁");
    expect(a.missing).toEqual([]);
    expect(a.year.map(y => `${y.mutagen}:${y.star}`)).toEqual(["rok:taeeum", "gwon:cheondong", "gwa:cheongi", "gi:geomun"]);
    const gaps = a.rows.flatMap(r => r.gaps.map(g => `${r.id}:${g.step}`));
    expect(gaps).toEqual([...PALACES.map(p => `zw:palace:${p}:looks`), "zw:palace:sin:looks"]);
    expect(a.cells.total).toBe(MAJOR_STARS.length * PALACES.length);
    expect(a.cells.withLooks + a.cells.noLooks.length).toBe(a.cells.total);
  });
  it("보충 · 다시 쓴 문장은 출처 id를 단다(int2: · int31: · from 원문 id)", () => {
    for (const e of all) for (const l of [e.term, e.easy, e.why, ...e.looks, ...e.shade, ...e.closing]) if (l) expect(l.src, `${e.id}`).toMatch(/^(?:zw:|int2:|int31:)/);
    for (const e of all) for (const l of [e.why, ...e.looks]) if (l?.src.startsWith("int2:") && l.from) expect(l.from, l.src).toMatch(/^zw:/);
    // INT-3.1 보충(왜 · 쉬운 뜻)은 모두 원문을 고친 문장 — from이 반드시 있다.
    for (const e of all) for (const l of [e.easy, e.why, ...e.looks]) if (l?.src.startsWith("int31:")) expect(l.from ?? "", l.src).toMatch(/^zw:/);
  });
  it("틀 채우기: 받침에 맞는 토씨 · 값 없는 자리는 오류(지어내지 않음)", () => {
    const f = { text: "당신에게는 {별:이} {궁}에 있어", src: "t" };
    expect(fillZiweiFrame(f, { 별: "태음", 궁: "관록궁" })).toBe("당신에게는 태음이 관록궁에 있어");
    expect(fillZiweiFrame(f, { 별: "천기", 궁: "관록궁" })).toBe("당신에게는 천기가 관록궁에 있어");
    expect(fillZiweiFrame({ text: "당신에게는 올해 {궁:이} 유년 명궁이라", src: "t" }, { 궁: "자녀궁" })).toBe("당신에게는 올해 자녀궁이 유년 명궁이라");
    expect(() => fillZiweiFrame(f, { 별: "태음" })).toThrow();
  });
});

describe("자미 사실 대조(claimsCheck 규칙 6)", () => {
  const rok = Z1.mutagens[0], gi = Z1.mutagens[3];
  const other = PALACES.find(p => p !== rok.palace)!;
  const t = (text: string) => [{ path: "ziwei.stars.rok.body", text }];
  it("시간 있음 — 책 값과 같은 주장은 통과", () => {
    expect(checkZiweiClaims(t(`화록이 붙은 태음은 한 해 동안 순하게 흘러요. 올해 화록은 ${ko.p(rok.palace!)}에 떨어져요.`), Z1)).toEqual([]);
    expect(checkZiweiClaims(t(`올해 ${ko.p(Z1.chart!.lifePalace)}이 유년 명궁이에요.`), Z1)).toEqual([]);
    expect(checkZiweiClaims(t(`화기 거문이 ${ko.p(gi.palace!)}에 앉아요.`), Z1)).toEqual([]);
  });
  it("시간 있음 — 사화 → 별 · 사화 → 궁 · 유년 명궁 · 대한이 책 값과 다르면 오류", () => {
    expect(checkZiweiClaims(t("화록이 붙은 천동은 순하게 흘러요."), Z1).map(p => p.rule)).toEqual(["6 자미"]);
    expect(checkZiweiClaims(t(`올해 화록은 ${ko.p(other)}에 떨어져요.`), Z1).length).toBe(1);
    expect(checkZiweiClaims(t(`올해 ${ko.p(PALACES.find(p => p !== Z1.chart!.lifePalace)!)}이 유년 명궁이에요.`), Z1).length).toBe(1);
    const dec = Z1.chart!.decadal;
    if (dec) expect(checkZiweiClaims(t(`지금은 ${ko.p(PALACES.find(p => p !== dec.palace)!)}이 대한이에요.`), Z1).length).toBe(1);
  });
  it("시간 없음 — 궁 이름 · 맨 「궁」 · 명반 · 유년 명궁 · 신궁 낱말은 오류, 사화 → 별은 여전히 본다", () => {
    for (const bad of ["화록은 관록궁에 떨어져요.", "올해 명반을 보면 흐름이 보여요.", "유년 명궁이 바뀌어요.", "신궁 쪽 일이 커져요.", "그 궁에 별이 앉아요."]) expect(checkZiweiClaims(t(bad), Z0).length, bad).toBeGreaterThan(0);
    expect(checkZiweiClaims(t("화록이 붙은 천동은 순하게 흘러요."), Z0).length).toBe(1);
    for (const ok of ["화록이 붙은 태음은 조금씩 모아 가는 힘을 키워요.", "어떻게 풀지 궁리하는 시간이 늘어요.", "궁금한 것을 묻는 힘이 커져요.", "두 사람의 궁합처럼 맞춰 가요.", "자미두수에서는 네 별을 봐요."]) expect(checkZiweiClaims(t(ok), Z0), ok).toEqual([]);
  });
});

describe("13장 만든 방법 — 사화 표 · 계산 기준(니다체)", () => {
  const view = (z: AnnualZiwei) => ziweiViewOf(z);
  it("시간 있음: 배치법 · 丁年 사화 넷 · 어느 기준으로 봐도 같음(INT-3 결정 ④ 문장 그대로 — 유파 이름 없음) — 모두 니다체", () => {
    const s = ziweiMadeText(view(Z1));
    expect(s).toContain("화록 태음 · 화권 천동 · 화과 천기 · 화기 거문");
    expect(s).toContain("명반은 태어난 날과 시각으로 세우고, 별 자리는 널리 쓰는 배치법을 따릅니다. 2027년(丁年)의 네 표시는 어느 기준으로 봐도 같습니다.");
    expect(s).not.toMatch(/안성|유파|학파/);
    for (const x of sentencesOf(s)) expect(toneOf(x), x).toBe("니다");
  });
  it("시간 없음: 사화 표 · 자리는 계산하지 않음 — 궁 · 명반 낱말 0", () => {
    const s = ziweiMadeText(view(Z0));
    expect(s).toContain("화록 태음 · 화권 천동 · 화과 천기 · 화기 거문");
    expect(s).toContain("계산하지 않았습니다");
    expect(checkZiweiClaims([{ path: "back.made", text: s }], Z0)).toEqual([]);
    for (const x of sentencesOf(s)) expect(toneOf(x), x).toBe("니다");
  });
});

describe("1장 운 이름 굵게(INT-2 7A — 칸 글은 그대로, 굵게 계획이 이름을 센다)", () => {
  it("glance.lucks.<운>.text 앞 이름 = fortune.ts 운 이름 · 다른 칸은 없음", () => {
    for (const [id, l] of Object.entries(LUCK_OF)) expect(glanceLuckPrefix(`glance.lucks.${id}.text`), id).toBe(l.name);
    for (const p of ["glance.lead.text", "glance.comfort.text", "flow.lead.text", "glance.lucks.없는운.text"]) expect(glanceLuckPrefix(p), p).toBeNull();
  });
});

// ---------- 로컬 .cache 시안 책(유나 · 민재 · 유나 − 시간) ----------
type Person = keyof typeof MAT31_BOOKS;
const PEOPLE: readonly Person[] = ["P1", "P2", "P1t0"];
const have = (p: Person) => Object.values(MAT31_BOOKS[p]).every(f => existsSync(f));
/** 장 n의 HTML: id="chN"부터 다음 장(id="ch…") 앞까지. */
const chapterOf = (html: string, n: number) => { const a = html.indexOf(`id="ch${n}"`); if (a < 0) return ""; const b = html.indexOf(`id="ch`, a + 1); return html.slice(a, b < 0 ? undefined : b); };
const plain = (h: string) => h.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, "\"").replace(/\s+/g, " ").trim();
const count = (h: string, s: string) => h.split(s).length - 1;

describe.each(PEOPLE.filter(have))("책 값 = 엔진(%s — 로컬 .cache)", p => {
  it("결과지 명반 = 엔진 재계산 · 저장된 값 = 엔진 annualFlow(다시 쓰지 않음)", () => {
    const r = fixAnnualZiwei(p, true);
    expect(r.sheet).toEqual([]);
    expect(r.diff).toEqual([]);
    expect(r.wrote).toBe(false);
  });
  it("저장된 사화 · 유년 명궁 · 대한 = annualFlow(명반, 2027)", () => {
    const z = readZiwei(MAT31_BOOKS[p].ziwei), chart = engineChartOf(p);
    expect(z.hasChart).toBe(chart !== null);
    if (!chart) { expect(z.mutagens.map(m => m.star)).toEqual(MUTAGEN_TABLE["丁"]); return; }
    const f = annualFlow(chart, 2027);
    expect(z.mutagens.map(m => [m.mutagen, m.star, m.palace])).toEqual(f.mutagens.map(m => [m.mutagen, m.star, m.palace]));
    expect([z.chart!.lifePalace, z.chart!.decadal?.palace ?? null]).toEqual([f.lifePalace, f.decadal?.palace ?? null]);
    const book = JSON.parse(readFileSync(MAT31_BOOKS[p].book, "utf8")) as { draft: { sheet: string[] } };
    expect(sheetChartProblems(book.draft.sheet, chart)).toEqual([]);
  });
});

describe.each(PEOPLE.filter(have))("3장 올해 네 별 화면 · 검사(%s — 로컬 .cache)", p => {
  const b = mat31Book(p), v = b.view, z = readZiwei(MAT31_BOOKS[p].ziwei), known = z.hasChart;
  const html = renderToStaticMarkup(createElement(AnnualV2, { v })), ch3 = chapterOf(html, 3);
  it("책 검사 0(칸 · 사실 대조 · 4층 · 책 안 규칙 · 고객 글 분리) · 브리프 검사 0", () => {
    expect(b.problems).toEqual([]);
    expect(b.brief).toEqual([]);
    expect(b.zwChars).toBeGreaterThan(0);
  });
  it("사화마다 소제목 + 결론 · 해설(네 별 모두 · 사화 차례)", () => {
    expect([...ch3.matchAll(/data-ziwei-star="(\w+)"/g)].map(m => m[1])).toEqual(["rok", "gwon", "gwa", "gi"]);
    for (const r of v.ziwei.rows) expect(plain(ch3), r.mutagen).toContain(`${r.mutagenKo} · ${r.starKo}`);
  });
  if (known) {
    it("시간 있음: 표 하나(사화 · 별 · 떨어진 궁 · 쉬운 뜻) + 유년 명궁 줄 · 끝에 명반 접기 12칸 · 안내 줄 없음", () => {
      expect(count(ch3, "data-ziwei-table")).toBe(1);
      for (const h of LABELS.zwTable) expect(ch3).toContain(h);
      for (const r of v.ziwei.rows) expect(plain(ch3)).toContain(`${r.mutagenKo} ${r.starKo} ${r.palaceKo}`);
      expect(count(ch3, "data-ziwei-life")).toBe(1);
      expect(plain(ch3)).toContain(`${LABELS.zwLife} ${v.ziwei.life!.ko}`);
      const fold = ch3.slice(ch3.indexOf("data-ziwei-chart"));
      expect(count(fold, "data-palace=")).toBe(12);
      expect(count(fold, "data-life=")).toBe(1);
      expect(count(ch3, "data-notime")).toBe(0);
      expect(ch3.indexOf("data-ziwei-table")).toBeLessThan(ch3.indexOf("data-ziwei-star"));
      expect(ch3.indexOf("data-ziwei-star")).toBeLessThan(ch3.indexOf("data-ziwei-chart"));
    });
  } else {
    it("시간 없음: 시각 자료 0(표 · 명반 없음) · 「올해 네 별이 하는 일」 · 안내 줄 한 번", () => {
      expect([count(ch3, "data-ziwei-table"), count(ch3, "data-ziwei-chart"), count(ch3, "data-ziwei-life"), count(ch3, 'data-block="figure"')]).toEqual([0, 0, 0, 0]);
      expect(plain(ch3)).toContain(LABELS.zwNoTime);
      expect(count(ch3, "data-notime")).toBe(1);
      expect(plain(ch3)).toContain(NOTICE_LINES.noTime.replace(/\.$/, ""));
    });
    it("시간 없음: 책 어디에도 궁 · 명반 · 유년 명궁 낱말 0(그린 화면 글 전체를 자미 사실 대조에)", () => {
      for (let n = 0; n <= 13; n++) {
        const t = plain(chapterOf(html, n));
        expect(checkZiweiClaims([{ path: `ch${n}`, text: t }], z), `ch${n}`).toEqual([]);
      }
    });
  }
  it("3장 굵게 = 사화 이름(처음 나올 때) · 4곳까지", () => {
    const strong = [...ch3.matchAll(/<strong>([^<]+)<\/strong>/g)].map(m => m[1]);
    expect(strong.length).toBeLessThanOrEqual(4);
    for (const s of strong) expect(["화록", "화권", "화과", "화기"], s).toContain(s);
  });
  it("1장 운 한 줄 문단은 운 이름(굵게)으로 시작 — 칸 글은 그대로", () => {
    const ch1 = chapterOf(html, 1);
    for (const l of v.top3.filter(x => b.slots.glance.lucks[x.id])) {
      expect(ch1, l.id).toContain(`<strong>${l.name}</strong> `);
      expect(b.slots.glance.lucks[l.id]!.text.startsWith(l.name), l.id).toBe(false);
    }
    const plan = annualBoldPlan(b.texts, annualOrderOf(v));
    for (const l of v.top3.filter(x => b.slots.glance.lucks[x.id])) expect(plan.get(`glance.lucks.${l.id}.text`)!.parts[0], l.id).toEqual({ k: "bold", s: l.name });
  });
  it("잘못된 자미 주장을 칸에 넣으면 사실 대조가 잡는다", () => {
    const wrongStar = MAJOR_STARS.find(s => s !== z.mutagens[0].star)!;
    const bad = { ...b.slots, ziwei: { ...b.slots.ziwei, stars: { ...b.slots.ziwei.stars, rok: { ...b.slots.ziwei.stars.rok, body: `화록이 붙은 ${STAR_NAMES[wrongStar].ko}은 한 해 내내 순해요.` } } } };
    const tarot = JSON.parse(readFileSync(MAT31_BOOKS[p].tarot, "utf8")) as Parameters<typeof checkAnnualBook>[0]["tarot"];
    const inp = { slots: bad, fortune: v.fortune, tarot, callName: v.callName, input: b.input, ziwei: z, myeongri: readMyeongri(MAT31_BOOKS[p].myeongri), fixed: annualFixedTexts(v), order: annualOrderOf(v) } as Parameters<typeof checkAnnualBook>[0];
    expect(checkAnnualBook(inp).problems.filter(x => x.group === "사실 대조").length).toBeGreaterThan(0);
    if (!known) {
      const bad2 = { ...b.slots, ziwei: { ...b.slots.ziwei, lead: { ...b.slots.ziwei.lead, text: `${b.slots.ziwei.lead.text} 올해 화록은 관록궁에 떨어져요.` } } };
      expect(checkAnnualBook({ ...inp, slots: bad2 }).problems.filter(x => x.group === "사실 대조").map(x => x.why).join(" ")).toContain("출생 시간 없는 책");
    }
  });
});

describe.each(PEOPLE.filter(have))("3장 브리프 재료(%s — 로컬 .cache)", p => {
  const br = briefOfFixture(p), z = readZiwei(MAT31_BOOKS[p].ziwei);
  const zw = br.slots.filter(s => s.path.startsWith("ziwei."));
  it("3장 칸 = 장 머리 + 사화 넷(INT-5: 시간 없음이면 + 「네 별 × 내 결」 칸 — how.ts mine 그대로 · 계산 값만) · 자미 사전 재료만 · 같은 재료 id는 책에서 한 번", () => {
    const mine = br.calc.how.mine.map(m => `ziwei.stars.${m.mutagen}.mine`);
    expect(mine.length > 0).toBe(!z.hasChart);
    expect(zw.map(s => s.path)).toEqual(["ziwei.lead", "ziwei.stars.rok", "ziwei.stars.gwon", "ziwei.stars.gwa", "ziwei.stars.gi", ...mine]);
    for (const p0 of mine) expect(zw.find(s => s.path === p0)!.units, p0).toEqual([]);
    for (const s of zw) for (const u of s.units) expect(u.row, `${s.path} ${u.id}`).toBe("ZW");
    const ids = zw.flatMap(s => s.units.map(u => u.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(briefProblems(br).filter(x => x.kind === "3장 칸")).toEqual([]);
  });
  it("마무리 재료(시키는 문장)는 고르지 않는다 · 자미 재료는 3장과 결합 칸(INT-4 — 1장 · 5장) 밖에 없다 — INT-5: 12장 자미 한 문장(line.star — 마무리 구간)만 그 사화 · 별의 마무리 문장", () => {
    const d = ziweiDict(), closing = new Set([...d.mutagens.values(), ...d.stars.values(), ...d.palaces.values()].flatMap(e => e.closing.map(l => l.src)));
    const cross = br.slots.filter(x => isCrossPath(x.path));
    for (const s of [...zw, ...cross]) for (const u of s.units) { expect(closing.has(u.id), u.id).toBe(false); expect(isDirective(u.text), u.id).toBe(false); }
    for (const s of br.slots.filter(x => !x.path.startsWith("ziwei.") && !isCrossPath(x.path) && x.path !== "line.star")) for (const u of s.units) expect(u.row, `${s.path} ${u.id}`).not.toBe("ZW");
    const ls = br.slots.find(x => x.path === "line.star");
    expect(!!ls).toBe(!!br.calc.how.line?.stars.length);
    for (const u of ls?.units ?? []) { expect(u.row).toBe("ZW"); expect(closing.has(u.id), u.id).toBe(true); }
  });
  it(z.hasChart ? "시간 있음: 사화마다 「당신에게는」 틀(그 사람 궁 이름)" : "시간 없음: 궁 · 명반 · 칸 낱말 재료 0 · 틀 0", () => {
    for (const s of zw.filter(x => x.path !== "ziwei.lead")) {
      const frames = s.units.filter(u => u.kind === "지금 맥락");
      if (z.hasChart) {
        const m = z.mutagens.find(x => `ziwei.stars.${x.mutagen}` === s.path)!;
        expect(frames.some(u => u.text.startsWith("당신에게는") && u.text.includes(ko.p(m.palace!))), s.path).toBe(true);
      } else {
        expect(frames, s.path).toEqual([]);
        for (const u of s.units) expect(checkZiweiClaims([{ path: s.path, text: u.text }], z), u.id).toEqual([]);
      }
    }
  });
});
