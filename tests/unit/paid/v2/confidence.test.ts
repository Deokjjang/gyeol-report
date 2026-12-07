// 확신도(PAID-REDESIGN-01 2.2) ← judge.ts 판정: 같은 쪽 시선 3~4 = 강 · 2 = 중 · 갈림 = 엇갈림 · 차이 · 단독. 측정은 나 + 친구 두 렌즈가 시선 하나.
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { confidenceOf, matrixRow, SIGHT_OF } from "../../../../src/lib/paid/v2/confidence";
import type { Judgement, LensReading } from "../../../../src/lib/paid/judge";

const r = (lens: LensReading["lens"], pole: LensReading["pole"]): LensReading => ({ lens, pole, value: pole === "+" ? 80 : 20, cards: [] });
const j = (kind: Judgement["kind"], lenses: LensReading[], extra: Partial<Judgement> = {}): Judgement => ({
  id: "t", kind, axis: "a", axisName: "축", poleText: { "+": "더", "-": "덜" }, lenses, quiet: [], groups: 2, selfReportOnly: false, rules: [], ...extra,
});

describe("확신도 매핑", () => {
  it("같은 쪽 시선 4 · 3 = 강, 점은 시선 수", () => {
    const four = confidenceOf(j("agree", [r("measureSelf", "+"), r("myeongri", "+"), r("ziwei", "+"), r("mbti", "+")]));
    expect([four.level, four.label, four.dots]).toEqual(["strong", "강", "●●●●"]);
    const three = confidenceOf(j("agree", [r("measureSelf", "+"), r("measureOthers", "+"), r("myeongri", "+"), r("mbti", "+")]));
    expect([three.level, three.dots, three.sights]).toEqual(["strong", "●●●○", ["measure", "myeongri", "mbti"]]);
  });
  it("측정 나 + 친구는 시선 하나로 센다 — 측정 둘 + 명리 = 2시선 = 중", () => {
    const c = confidenceOf(j("agree", [r("measureSelf", "+"), r("measureOthers", "+"), r("myeongri", "+")]));
    expect([c.level, c.label, c.dots, c.sights]).toEqual(["medium", "중", "●●○○", ["measure", "myeongri"]]);
    expect(SIGHT_OF.measureSelf).toBe(SIGHT_OF.measureOthers);
  });
  it("갈림 = 엇갈림(점 없음), 기준 쪽은 시선이 더 많은 쪽 · 같으면 +", () => {
    const c = confidenceOf(j("split", [r("measureSelf", "-"), r("myeongri", "+"), r("ziwei", "-"), r("mbti", "-")]));
    expect([c.level, c.label, c.pole, c.sights, c.against, c.dots]).toEqual(["split", "엇갈림", "-", ["measure", "ziwei", "mbti"], ["myeongri"], null]);
    expect(confidenceOf(j("split", [r("myeongri", "+"), r("ziwei", "-")])).pole).toBe("+");
  });
  it("차이 · 단독은 점이 없다, 시선 하나뿐인 agree도 단독", () => {
    expect(confidenceOf(j("gap", [r("measureSelf", "-"), r("measureOthers", "+")])).label).toBe("차이");
    expect(confidenceOf(j("solo", [r("ziwei", "+")])).dots).toBeNull();
    expect(confidenceOf(j("agree", [r("measureSelf", "+"), r("measureOthers", "+")])).level).toBe("solo");
  });
  it("일치표 줄: 같은 쪽 ● · 반대쪽 ◐ · 말하지 않음, 기준 극을 바꾸면 뒤집힌다", () => {
    const k = j("split", [r("measureSelf", "+"), r("myeongri", "-"), r("ziwei", "+")]);
    expect(matrixRow(k)).toEqual({ measure: "same", myeongri: "opposite", ziwei: "same", mbti: "quiet" });
    expect(matrixRow(k, "-")).toEqual({ measure: "opposite", myeongri: "same", ziwei: "opposite", mbti: "quiet" });
  });
});

const P37C = ".cache/paid/reader/p37c.json";
describe.skipIf(!existsSync(P37C))("유나 p37c(로컬 .cache)", () => {
  it("판정 14개 = 강 2 · 중 3 · 엇갈림 6 · 차이 1 · 단독 2", () => {
    const book = JSON.parse(readFileSync(P37C, "utf8")) as { evidencePacket: { judgements: Judgement[] } };
    const n: Record<string, number> = {};
    for (const x of book.evidencePacket.judgements) { const l = confidenceOf(x).label; n[l] = (n[l] ?? 0) + 1; }
    expect(n).toEqual({ 강: 2, 중: 3, 엇갈림: 6, 차이: 1, 단독: 2 });
  });
});
