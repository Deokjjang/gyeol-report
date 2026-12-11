// INT-5.2 시험: 성격 꼬리표 보충(src/data/paid/v2/how/tags.json — 꼬리표만, 재료 글은 지식 DB 그대로) · 철자 「좇다」 · 「~기 쉬워요」 칸 상한.
//  · 꼬리표 파일은 tools/paid/how-tags.ts가 만들고 검사한다(줄 덮음 · 열쇠 = 지금 글 · 주 꼬리표 하나 · 확인 필요 표시 = 다시 계산한 값).
//  · 규칙 4(tagged — 주 꼬리표만)는 그대로다. 보충 꼬리표가 쌍 · 12장 조심 재료에 쓰이는지만 본다.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { howKnowledge, howMaterials, howPlanOf, howProfileOf, PERSONA_IDS, tagged, HOW_TAGS_PATH } from "../../../../src/lib/paid/v2/how";
import { lensOfRows } from "../../../../src/lib/paid/v2/lens";
import { checkInterpAnnual, easyCount, EASY_SLOT_CAP, HEDGE_CAP, type InterpInput } from "../../../../src/lib/paid/v2/interpRules";
import { AREAS, computeFortune, fortuneInputOf, type NatalPillars } from "../../../../src/lib/paid/v2/fortune";
import { annualZiweiOf } from "../../../../src/lib/paid/v2/ziwei";
import { MBTI_TYPES } from "../../../../src/lib/paid/measure/snapshot";
import { checkHowTags, howTagTargets, mainOf, readHowTags, tagKeyOf } from "../../../../tools/paid/how-tags";

const K = howKnowledge();
const F = readHowTags();
const T = howTagTargets(K);
const YUNA: NatalPillars = { year: { stem: "己", branch: "卯" }, month: { stem: "丁", branch: "卯" }, day: { stem: "乙", branch: "丑" }, hour: { stem: "庚", branch: "辰" } };
const ZW = annualZiweiOf(null, 2027, "test", () => new Date("2026-12-12T00:00:00.000Z"));
const FORTUNE = computeFortune(fortuneInputOf(YUNA, 2027));

describe("1 꼬리표 파일(tags.json)", () => {
  it("검사 0: 네 묶음 줄을 모두 덮고 · 열쇠 = 지금 재료 글 · 주 꼬리표 하나(무게 3) · 까닭 있음 · 확인 필요 = 다시 계산 · persona-tags와 열쇠 겹침 없음", () => {
    expect(checkHowTags(F, K)).toEqual([]);
  });
  it("묶음별 줄 수 — mbti-strength 64 · mbti-annual 160(16유형 × 다섯 묶음 × 첫 줄 · 둘째 줄) · star-strength 56 · star-overuse 42 = 322", () => {
    const by = (g: string) => T.filter(t => t.group === g).length;
    expect([by("mbti-strength"), by("mbti-annual"), by("star-strength"), by("star-overuse")]).toEqual([64, 160, 56, 42]);
    expect(Object.keys(F.items).length).toBe(322);
  });
  it("둘째 줄(「함정 → 쓰는 법」)은 함정 쪽 글에 단다(12장 조심 재료 = how.ts가 쪼갠 shade 글) — 화살표 없는 줄은 줄 전체(use)", () => {
    const sec = T.filter(t => t.group === "mbti-annual" && !t.id.endsWith(".look"));
    expect(sec.length).toBe(80);
    for (const t of sec) {
      const r = F.items[tagKeyOf(t.text)];
      expect(r?.id, t.id).toBe(t.id);
      if (t.id.endsWith(".shade")) expect(t.line).toContain("→");
    }
  });
  it("「없음」 줄은 꼬리표 0 + 까닭 · 「확인 필요」 줄은 주 꼬리표가 있고 표시 문장에 「확인 필요」", () => {
    const rows = Object.values(F.items);
    const none = rows.filter(r => r.d.length === 0), check = rows.filter(r => r.check);
    expect(none.length).toBeGreaterThan(0);
    for (const r of none) expect(r.why.length, r.id).toBeGreaterThan(4);
    expect(check.length).toBeGreaterThan(0);
    for (const r of check) { expect(mainOf(r), r.id).not.toBeNull(); expect(r.check, r.id).toMatch(/^확인 필요/); }
  });
  it("persona-tags 열쇠와 겹치지 않는다(겹치면 persona-tags가 이긴다 — how.ts 합치는 차례)", () => {
    const pt = JSON.parse(readFileSync("src/data/knowledge-v5/persona-tags.json", "utf8")) as { items: Record<string, unknown> };
    expect(Object.keys(F.items).filter(k => k in pt.items)).toEqual([]);
    expect(HOW_TAGS_PATH).toBe("src/data/paid/v2/how/tags.json");
  });
});

describe("2 how.ts가 보충 꼬리표를 쓴다(규칙 4는 주 꼬리표만 — 그대로)", () => {
  it("천동 강점 셋째 줄 = 주 꼬리표 다툼 때(−) · ISTJ 강점 넷째 줄 = 벌이기(−) — 재료 main이 tags.json 주 꼬리표와 같다", () => {
    // howMaterials는 프로필의 mbti · dayMaster · stars만 읽는다 — 명궁 천동 · ISTJ 재료를 함께 꺼낸다.
    const mats = howMaterials({ ...howProfileOf({ lens: lensOfRows([], "ISTJ"), dayMaster: "乙", ziwei: ZW }, K), stars: ["cheondong"] } as never, K);
    const istj = mats.find(m => m.id === "mb.ISTJ.strength.3")!;
    expect(istj.main).toEqual([["riskTaking", -1]]);
    for (const m of mats.filter(x => /^(mb\.[A-Z]{4}\.(strength|annual)|zm\.)/.test(x.id))) {
      const r = F.items[tagKeyOf(m.text)];
      if (!r) continue;
      const mn = mainOf(r);
      expect(m.main, m.id).toEqual(mn ? [[mn[0], mn[1]]] : []);
    }
    expect(mats.find(m => m.id === "zm.cheondong.strength.2")!.main).toEqual([["conflictApproach", -1]]);
  });
  it("곁 꼬리표만 맞는 재료는 쌍이 되지 않는다(tagged는 주 꼬리표만)", () => {
    const side = Object.values(F.items).find(r => r.d.some(x => x[2] === 1))!;
    const [dim, s] = side.d.find(x => x[2] === 1)!;
    const m = { main: mainOf(side) ? [mainOf(side)!] : [] } as never;
    expect(tagged(m, { dim: dim as (typeof PERSONA_IDS)[number], v: s })).toBe(mainOf(side)?.[0] === dim && mainOf(side)?.[1] === s);
  });
  it("12장 조심 재료: MBTI 올해 묶음 둘째 줄(shade)이 그 축 주 꼬리표로 조심 재료가 되는 경우가 있다 · 그때 조심 재료 주 꼬리표 = 12장 축", () => {
    let n = 0;
    for (const t of MBTI_TYPES) for (const a of AREAS) {
      const plan = howPlanOf({ lens: lensOfRows([], t), dayMaster: "乙", ziwei: ZW, fortune: FORTUNE, lineArea: a.id }, K);
      const mind = plan.line?.mind;
      if (!mind || !/^mb\.[A-Z]{4}\.annual\.[A-Z]+\.shade$/.test(mind.id)) continue;
      n++;
      expect(mind.main.some(([d, s]) => d === plan.line!.how.dim && s === plan.line!.how.side), `${t} ${a.id} ${mind.id}`).toBe(true);
    }
    expect(n).toBeGreaterThan(0);
  });
});

describe("3 「~기 쉬워요 · 쉬운」 칸마다 한 번(장 상한 2는 그대로)", () => {
  const run = (texts: InterpInput["texts"]) => checkInterpAnnual({ texts, callName: "유나", isFixedSlot: () => false });
  it(`easyCount · 칸 상한 ${EASY_SLOT_CAP} — 넘으면 경고 「~기 쉬워요 칸 상한」(오류 아님) · 장 상한 HEDGE_CAP ${HEDGE_CAP} 그대로`, () => {
    expect(EASY_SLOT_CAP).toBe(1);
    expect(HEDGE_CAP).toBe(2);
    expect(easyCount("움직이기 쉬워요. 정리하기 쉬운 해예요. 바뀌기 쉬워서예요.")).toBe(3);
    expect(easyCount("그럴 수도 있어요. 쉬운 길은 없어요.")).toBe(0);
    const two = run([{ path: "use.areas.work.text", text: "움직이기 쉬워요. 정리하기 쉬운 해예요." }]).problems.filter(p => p.rule === "~기 쉬워요 칸 상한");
    expect(two.map(p => [p.grade, p.path])).toEqual([["경고", "use.areas.work.text"]]);
    const one = run([{ path: "use.areas.work.text", text: "움직이기 쉬워요." }, { path: "use.areas.money.text", text: "정리하기 쉬운 해예요." }]).problems.filter(p => p.rule === "~기 쉬워요 칸 상한");
    expect(one).toEqual([]);
  });
});

describe("4 철자 — 「좇다」 뜻의 「쫓」을 고침(「쫓기다」는 그대로)", () => {
  const files = (dir: string): string[] => readdirSync(dir).flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx|json)$/.test(f) ? [p] : []; });
  const all = [...files("src/lib/paid"), ...files("src/data/paid")].map(p => [p, readFileSync(p, "utf8")] as const);
  it("src/lib/paid · src/data/paid에 「기회를 쫓」 · 「기록을 쫓」 없음", () => {
    expect(all.filter(([, t]) => /기회를 쫓|기록을 쫓/.test(t)).map(([p]) => p)).toEqual([]);
  });
  it("「쫓기다」 뜻(마감에 쫓기며 · 쫓기는)은 그대로", () => {
    expect(all.some(([, t]) => t.includes("마감에 쫓기며"))).toBe(true);
    expect(all.some(([, t]) => t.includes("마감에 쫓기는"))).toBe(true);
  });
});
