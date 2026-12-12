// INT-5.3 시험: 9장 모습 줄(src/data/paid/v2/how/looks.json — 9장 모습 칸에만) · knowledge-v5 ESTP 철자 한 줄(덕짱 승인 예외) · R-2 전 경고 셋(관문 아님).
//  · 모습 줄은 tools/paid/how-tags.ts가 검사한다(줄 덮음 · 열쇠 · 주 꼬리표 하나 · 근거 칸 · 글 규칙). how.ts는 9장 칸에서 기존 재료가 없을 때만 쓴다(10 · 12장 재료 풀에 없음).
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { UncertainBirthTimeError } from "../../../../src/lib/saju/birthTimePrecision";
import { FACET_DIM, fitsProfile, HOW_LOOKS_PATH, HOW_VERSION, howKnowledge, howLooks, howMaterials, howPlanOf, howProfileOf, materialFits, type HowPlan } from "../../../../src/lib/paid/v2/how";
import { lensOfRows, type LensBranch } from "../../../../src/lib/paid/v2/lens";
import { annualZiweiOf } from "../../../../src/lib/paid/v2/ziwei";
import { MBTI_TYPES } from "../../../../src/lib/paid/measure/snapshot";
import { checkInterpAnnual, levelPlainCount, r2Warnings, ratherCount, RATHER_SENTENCE_CAP, resultFixHits, type InterpInput } from "../../../../src/lib/paid/v2/interpRules";
import { checkHowLooks, checkHowTags, lookBasisOf, lookHead2, lookIdOf, lookTextProblems, readHowLooks, readHowTags, tagKeyOf, LOOK_HEAD_MAX } from "../../../../tools/paid/how-tags";
import { judgeKnowledgeFix, KNOWLEDGE_FIX } from "../../../../tools/paid/protected-paths";
import { baseOf, syntheticLens } from "../../../../tools/paid/int5-audit";
import { syntheticPeople } from "../../../../tools/paid/fill-empty-rate";

const K = howKnowledge();
const L = readHowLooks();
const ZW = annualZiweiOf(null, 2027, "test", () => new Date("2026-12-12T00:00:00.000Z"));
function mulberry32(a: number) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** 합성 표본(look-keys · int52-compare와 같은 씨앗) 앞 n명 × 렌즈 여섯 → 계획. */
function plans(n: number): HowPlan[] {
  const seed = 20261212, LB: LensBranch[] = ["none", "self", "friends"], out: HowPlan[] = [];
  syntheticPeople(n, seed).forEach((p, i) => {
    let base; try { base = baseOf(p, i); } catch (e) { if (e instanceof UncertainBirthTimeError) return; throw e; }
    const type = MBTI_TYPES[Math.floor(i / 2) % MBTI_TYPES.length];
    for (const lb of LB) for (const mb of [true, false]) {
      const lens = syntheticLens(lb, mb ? type : null, mulberry32(seed + i * 7919 + LB.indexOf(lb) * 131 + (mb ? 17 : 0)));
      const { fortune, ziwei, myeongri, parsed } = base;
      out.push(howPlanOf({ lens, dayMaster: myeongri.dayMaster, ziwei, fortune, lineArea: parsed.line.crisis ? null : parsed.line.area }, K));
    }
  });
  return out;
}
const P = plans(60);

describe("1 모습 줄 파일(looks.json)", () => {
  it("검사 0: 줄 덮음(열쇠마다 한 줄 · 주인 값이 그 쪽) · 열쇠(id) · 주 꼬리표 하나 · 근거 칸(경로 · 열쇠 · 앞 40자가 원문과 같음) · 글 규칙 · 기존 재료와 겹침 없음", () => {
    expect(checkHowLooks(L, K)).toEqual([]);
    expect(checkHowTags(readHowTags(), K)).toEqual([]);
    expect(HOW_LOOKS_PATH).toBe("src/data/paid/v2/how/looks.json");
  });
  it("84줄 · 150줄 이하 · 출처 셋(MBTI · 일간 · 명궁 별) · 묶음 common · 근거 앞 40자", () => {
    expect(L.items.length).toBe(84);
    expect(L.items.length).toBeLessThanOrEqual(150);
    expect(new Set(L.items.map(r => r.src))).toEqual(new Set(["mbti", "dayMaster", "star"]));
    for (const r of L.items) {
      expect(r.group, r.id).toBe("common");
      expect(r.id).toBe(lookIdOf(r.src, r.owner, r.tag[0], r.tag[1]));
      const b = lookBasisOf(r.basis.key)!;
      expect(b.path, r.id).toBe(r.basis.path);
      expect(b.text.includes(r.basis.head), r.id).toBe(true);
      expect([...r.basis.head].length, r.id).toBeLessThanOrEqual(40);
    }
  });
  it(`새 줄끼리 같은 첫머리(첫 두 어절) ${LOOK_HEAD_MAX * 100}% 이하 · 「~기 쉬워요」 줄마다 한 번까지 · 「~기보다」 문장마다 한 번까지`, () => {
    const c = new Map<string, number>();
    for (const r of L.items) c.set(lookHead2(r.text), (c.get(lookHead2(r.text)) ?? 0) + 1);
    expect(Math.max(...c.values()) / L.items.length).toBeLessThanOrEqual(LOOK_HEAD_MAX);
    for (const r of L.items) {
      expect((r.text.match(/기 쉬/g) ?? []).length, r.id).toBeLessThanOrEqual(1);
      expect(ratherCount(r.text), r.id).toBeLessThanOrEqual(1);
    }
  });
  it("글 규칙이 잡는 꼴: 숫자 · 「~기보다」 두 번 · 「쫓」(좇다 뜻) · 직업 · 관계를 정하는 말 · 일어난 일 단정 · 시키는 꼴 · 경향 말 없음", () => {
    expect(lookTextProblems("하루 3번 확인하는 편이에요.").some(x => x.includes("숫자"))).toBe(true);
    expect(lookTextProblems("다투기보다 이기기보다 웃는 편이에요.").some(x => x.includes("기보다"))).toBe(true);
    expect(lookTextProblems("기회를 쫓는 편이에요.").some(x => x.includes("쫓"))).toBe(true);
    expect(lookTextProblems("회사에서 먼저 나서는 편이에요.").some(x => x.includes("회사"))).toBe(true);
    expect(lookTextProblems("그 자리에서 바로 말했죠.").some(x => x.includes("단정"))).toBe(true);
    expect(lookTextProblems("미리 정해 두세요.").some(x => x.includes("처방"))).toBe(true);
    expect(lookTextProblems("미리 정해 둬요.").some(x => x.includes("경향 말"))).toBe(true);
    expect(lookTextProblems("마감에 쫓기는 날에도 목록을 챙기는 편이에요.")).toEqual([]);
  });
  it("근거 열쇠 다섯 꼴을 원문으로 푼다", () => {
    expect(lookBasisOf("mbti:ISTJ.signals.love[0].text")?.path).toBe("src/data/knowledge-v5/mbti/ISTJ.json");
    expect(lookBasisOf("annual-mbti:ESFJ.OFFICER[0]")?.path).toBe("src/data/knowledge-v5/deep/annual-mbti.json");
    expect(lookBasisOf("mbti-strengths:ESTP[3]")?.path).toBe("src/data/paid/knowledge/mbti-strengths.json");
    expect(lookBasisOf("dayMaster:己.forYou.base")?.path).toMatch(/^src\/data\/knowledge-v5\/myeongri\/day-master-0[12]\.json$/);
    expect(lookBasisOf("zw:star:geomun.palaceNuance.myeong")?.path).toMatch(/^src\/data\/knowledge-v5\/ziwei\/stars-major/);
    expect(lookBasisOf("mbti:ISTJ.signals.nope[9]")).toBeNull();
  });
});

describe("2 how.ts how-4 — 모습 줄은 9장 칸에만 · 기존 재료 먼저", () => {
  it("판 how-4", () => expect(HOW_VERSION).toBe("how-4"));
  it("10 · 12장 재료 풀(howMaterials)에 모습 줄이 없다 · howLooks는 그 사람 주인 줄만", () => {
    const prof = { ...howProfileOf({ lens: lensOfRows([], "ENFP"), dayMaster: "己", ziwei: ZW }, K), stars: ["geomun" as const] };
    expect(howMaterials(prof as never, K).some(m => m.id.startsWith("look.") || m.src.endsWith("-look"))).toBe(false);
    const ls = howLooks(prof as never, K);
    expect(ls.length).toBeGreaterThan(0);
    for (const m of ls) expect(m.id, m.id).toMatch(/^look\.(mb\.ENFP|dm\.己|zm\.geomun)\./);
    expect(ls.find(m => m.id.startsWith("look.dm."))!.owner).toBe("기토(己)");
    expect(ls.find(m => m.id.startsWith("look.zm."))!.owner).toBe("거문");
  });
  it(`합성 ${P.length}권: 결합 쌍 · 12장 살리고 · 조심에 모습 줄 0 · 9장 모습 줄은 기록 없음 칸에만 · 그 값에 맞음(materialFits · fitsProfile)`, () => {
    let used = 0;
    for (const plan of P) {
      const ids = [...Object.values(plan.pairs).map(x => x!.material.id), ...(plan.line ? [plan.line.keep.id, ...(plan.line.mind ? [plan.line.mind.id] : [])] : [])];
      expect(ids.filter(i => i.startsWith("look.")), ids.join(",")).toEqual([]);
      for (const t of plan.traits) {
        if (!t.look?.id.startsWith("look.")) continue;
        used++;
        expect(t.branch).toBe("none");
        const h = plan.profile.dims[FACET_DIM[t.facet].dim!]!;
        expect(materialFits(t.look, h, plan.profile), t.look.id).toBe(true);
        expect(fitsProfile(t.look, plan.profile), t.look.id).toBe(true);
      }
    }
    expect(used).toBeGreaterThan(0);
  });
  it("기존 재료 먼저: 모습 줄이 들어간 칸에는 그 값에 맞는 남은 기존 재료(장면 · 강점 · 공통 또는 그 묶음 annual-mbti)가 없다", () => {
    for (const plan of P) {
      const taken = new Set([...Object.values(plan.pairs).map(x => x!.material.id), ...(plan.line ? [plan.line.keep.id, ...(plan.line.mind ? [plan.line.mind.id] : [])] : []), ...plan.traits.flatMap(t => (t.look ? [t.look.id] : []))]);
      const mats = howMaterials(plan.profile, K).filter(m => fitsProfile(m, plan.profile));
      for (const t of plan.traits) {
        if (!t.look?.id.startsWith("look.")) continue;
        const h = plan.profile.dims[FACET_DIM[t.facet].dim!]!;
        const left = mats.filter(m => !taken.has(m.id) && ["장면", "강점"].includes(m.kind) && materialFits(m, h, plan.profile) && (m.src === "mbti-annual" ? m.domain === t.group : m.domain === "common"));
        expect(left.map(m => m.id), `${t.facet} ${t.look.id}`).toEqual([]);
      }
    }
  });
});

describe("3 knowledge-v5 ESTP 철자 한 줄(덕짱 승인 예외)", () => {
  it("annual-mbti ESTP WEALTH 둘째 줄 「좇기」 · 열쇠 둘(annual-tags · how/tags)이 새 글을 가리킨다", () => {
    const am = JSON.parse(readFileSync("src/data/knowledge-v5/deep/annual-mbti.json", "utf8")) as { entries: { key: string; items: Record<string, string[]> }[] };
    expect(am.entries.find(e => e.key === "mbti:ESTP")!.items.WEALTH[1]).toBe("긴 계획 없이 눈앞 기회만 좇기 쉬움 → 석 달 단위로 쪼갠 목표 하나 세우기");
    const at = (JSON.parse(readFileSync("src/lib/brief/design/annual-tags.json", "utf8")) as { items: Record<string, unknown> }).items;
    expect("긴 계획 없이 눈앞 기회만 좇기 쉬움" in at).toBe(true);
    expect("긴 계획 없이 눈앞 기회만 쫓기 쉬움" in at).toBe(false);
    const tg = readHowTags().items;
    expect(tg[tagKeyOf("긴 계획 없이 눈앞 기회만 좇기 쉬움")]?.id).toBe("mb.ESTP.annual.WEALTH.shade");
    expect(tagKeyOf("긴 계획 없이 눈앞 기회만 좇기 쉬움")).toBe("d86194aa485e");
    const shade = howMaterials(howProfileOf({ lens: lensOfRows([], "ESTP"), dayMaster: "甲", ziwei: ZW }, K), K).find(m => m.id === "mb.ESTP.annual.WEALTH.shade")!;
    expect(shade.text).toBe("긴 계획 없이 눈앞 기회만 좇기 쉬움");
    expect(shade.main).toEqual([["planning", -1]]);
  });
  it("보호 검사 판정: 그 파일 하나 · 새 파일 0 · 되돌리면 기준 blob · 고친 곳 하나만 통과", () => {
    const base = "x 눈앞 기회만 쫓기 쉬움 y\n", now = base.replace("쫓기", "좇기");
    const sha = (t: string) => { const b = Buffer.from(t, "utf8"); return createHash("sha1").update(`blob ${b.length}\0`).update(b).digest("hex"); };
    const F = { path: KNOWLEDGE_FIX.path, pairs: [["눈앞 기회만 좇기 쉬움", "눈앞 기회만 쫓기 쉬움"]] as const, fixes: 1 };
    const ok = (o: Partial<Parameters<typeof judgeKnowledgeFix>[0]>) => judgeKnowledgeFix({ files: [F.path], untracked: [], text: now, baseSha: sha(base), ...o }, F).ok;
    expect(ok({})).toBe(true);
    expect(ok({ files: [F.path, "src/data/knowledge-v5/mbti/ESTP.json"] })).toBe(false);
    expect(ok({ untracked: ["src/data/knowledge-v5/new.json"] })).toBe(false);
    expect(ok({ text: now.replace("y", "z") })).toBe(false);
    expect(ok({ text: base })).toBe(false);
  });
});

describe("4 R-2 전 경고 셋(관문 아님 — EASY_SLOT_CAP과 같은 층)", () => {
  const run = (texts: InterpInput["texts"]) => checkInterpAnnual({ texts, callName: "유나", isFixedSlot: () => false }).problems;
  it("a 한 문장 「~기보다」 두 번 · b 보통 세기 말(R-2.2 「보통 세기 · 보통으로」) · c 결과 단정 「~지 않아요 · 않습니다」", () => {
    expect(RATHER_SENTENCE_CAP).toBe(1);
    expect(ratherCount("다툼을 키우기보다 물러서고, 결론을 내기보다 미뤄요.")).toBe(2);
    expect(levelPlainCount("인연·계약운이 변화에 보통으로 닿으니")).toBe(1);
    expect(levelPlainCount("사랑은 올해 보통으로 흐르는 영역이라")).toBe(1);
    // R-2.2: 「보통 세기 · 세기는 보통 · 보통으로」 = 보통을 세기로 말함(걸림) · 「보통 때 · 보통은 · 보통 사람」은 세기 말이 아니다(안 걸림).
    expect(levelPlainCount("세기는 보통이에요. 고르게 닿으니")).toBe(1);
    expect(levelPlainCount("사랑·인연은 보통 세기예요. 컨디션은 보통 세기이고, 변화는 보통세기예요.")).toBe(3);
    expect(levelPlainCount("보통 때보다 일이 많고, 보통은 미뤄 두던 일이에요. 보통 사람보다 빨라요. 세기가 보통 때와 같아요.")).toBe(0);
    expect(resultFixHits("흐름이 끊기지 않아요. 틀이 흔들리지 않습니다. 관계가 틀어지지 않아요.")).toEqual(["끊기지 않아요", "흔들리지 않습니다", "틀어지지 않아요"]);
    expect(resultFixHits("흐름이 덜 끊겨요. 흔들리지 않는 중심이에요.")).toEqual([]);
    const w = r2Warnings("다툼을 키우기보다 물러서고, 결론을 내기보다 미뤄요. 올해 보통으로 흘러요. 흐름이 끊기지 않아요.");
    expect([w.rather.length, w.plain, w.fix.length]).toEqual([1, 1, 1]);
  });
  it("검사(checkInterpAnnual)는 셋 다 경고(오류 아님)로 낸다 · 고친 글은 0", () => {
    const bad = run([{ path: "use.areas.love.text", text: "다툼을 키우기보다 물러서고, 결론을 내기보다 미뤄요. 사랑은 올해 보통으로 흐르는 영역이라 좋아요. 흐름이 끊기지 않아요." }]);
    const mine = bad.filter(p => ["~기보다 문장 상한", "보통 세기 말", "결과 단정"].includes(p.rule));
    expect(mine.map(p => [p.grade, p.rule]).sort()).toEqual([["경고", "~기보다 문장 상한"], ["경고", "결과 단정"], ["경고", "보통 세기 말"]]);
    const good = run([{ path: "use.areas.love.text", text: "다툼을 키우기보다 물러서고, 결론은 하루 미뤄요. 사랑은 올해 고르게 흐르는 영역이라 좋아요. 흐름이 덜 끊겨요." }]);
    expect(good.filter(p => ["~기보다 문장 상한", "보통 세기 말", "결과 단정"].includes(p.rule))).toEqual([]);
  });
});
