// INT-4 시험(INTERP-01 §7 · §10 · §18 · §22 · §23): INT-3.1 후속(같은 길 고리 · 사전 권유 꼴 「~야」 좁힘 · 막혔던 조후 장면 9줄 · 보탬 · 흘림 규칙 모습 3줄) ·
//  명리 × 자미 결합 판정(영역 단위) · 1장 「두 풀이가 함께 가리키는 곳」 · 5장 결합 문장 · 결합 사실 대조 · 브리프 결합 칸 · 조합 감사 도구.
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ANNUAL_MYEONGRI_V2, fillPlanOf, myeongriUpgradeDiff, type FillRow } from "../../../../src/lib/paid/v2/myeongri";
import { myeongriDict, myeongriSupplement } from "../../../../src/lib/paid/v2/myeongriDict";
import { adviceHits, isDirective, sentencesOf } from "../../../../src/lib/paid/v2/principle";
import { toneOf } from "../../../../src/lib/paid/v2/interpRules";
import { MAT31_BOOKS, readMyeongri } from "../../../../tools/paid/v2-brief";
import { v2PathOf } from "../../../../tools/paid/v2-myeongri-fix";

const books = ["P1", "P2", "P1t0"] as const;
const have = books.every(p => existsSync(MAT31_BOOKS[p].myeongri) && existsSync(MAT31_BOOKS[p].slots));

describe("0-① 같은 길 고리(fillPlanOf 판 3)", () => {
  const row = (kind: FillRow["kind"], by: FillRow["by"], char: string, element: FillRow["element"]): FillRow => ({ kind, element, by, char, basis: "t" }) as FillRow;
  const show = (rows: FillRow[]) => { const p = fillPlanOf(rows); return { rings: p.rings.map(r => `${r.char}:${r.body}`), body: p.body.map(i => p.rings[i].char), echo: p.echo.map(i => p.rings[i].char) }; };
  it("첫 고리와 첫 판정 · 기운이 같은 고리 = 같은 길(echo) · 둘째 자리는 판정 · 기운이 다른 고리(유나: 丁 흘림 화 · 庚 보탬 금 · 午 같은 길)", () => {
    const yuna = [row("보탬", "세운 천간", "丁", "FIRE"), row("흘림", "세운 천간", "丁", "FIRE"), row("보탬", "대운 천간", "庚", "METAL"), row("보탬", "대운 지지", "午", "FIRE"), row("흘림", "대운 지지", "午", "FIRE")];
    expect(show(yuna)).toEqual({ rings: ["丁:good", "庚:good", "午:echo"], body: ["丁", "庚"], echo: ["午"] });
  });
  it("다른 고리가 없으면 둘째 자리는 비우고 같은 길만 남긴다", () => {
    expect(show([row("흘림", "세운 천간", "丁", "FIRE"), row("흘림", "대운 지지", "午", "FIRE")])).toEqual({ rings: ["丁:good", "午:echo"], body: ["丁"], echo: ["午"] });
  });
  it("판정이 다르거나 기운이 다르면 같은 길이 아니다 · 둘 다 다른 고리를 하나만 다른 고리보다 먼저 둘째 자리에", () => {
    expect(show([row("채움", "세운 천간", "丙", "FIRE"), row("흘림", "대운 지지", "午", "FIRE")]).echo).toEqual([]);
    expect(show([row("흘림", "세운 천간", "丁", "FIRE"), row("흘림", "대운 천간", "庚", "METAL")]).echo).toEqual([]);
    // 丁 흘림 화가 첫 고리 · 丙 보탬 화(판정만 다름) · 庚 더함 금(판정 · 기운 둘 다 다름) → 둘째 = 庚.
    const p = show([row("흘림", "세운 천간", "丁", "FIRE"), row("보탬", "대운 천간", "丙", "FIRE"), row("더함", "대운 지지", "申", "METAL")]);
    expect(p.body).toEqual(["丁", "申"]);
    expect(p.rings).toContain("丙:null");
  });
  it("민재처럼 같은 길이 없으면 판 2와 본문 고리가 같다(申 흘림 · 丁 더함 · 未 넘침)", () => {
    const p = fillPlanOf([row("더함", "세운 천간", "丁", "FIRE"), row("넘침", "세운 지지", "未", "EARTH"), row("더함", "세운 지지", "未", "FIRE"), row("흘림", "대운 지지", "申", "METAL")]);
    expect(p.body.map(i => p.rings[i].char)).toEqual(["申", "丁", "未"]);
    expect(p.echo).toEqual([]);
  });
});

describe.skipIf(!have)("0-① 시안 세 권 값 판 2 → 판 3", () => {
  it("판 2 파일이 남아 있고 채움 줄 · 고리 묶음이 같다(바뀐 것은 본문 자리뿐)", () => {
    for (const p of books) {
      const v2 = v2PathOf(MAT31_BOOKS[p].myeongri);
      expect(existsSync(v2), v2).toBe(true);
      const old = JSON.parse(readFileSync(v2, "utf8")) as { version: string };
      expect(old.version).toBe(ANNUAL_MYEONGRI_V2);
      expect(myeongriUpgradeDiff(old, readMyeongri(MAT31_BOOKS[p].myeongri)), p).toEqual([]);
    }
  });
  it("같은 길: 유나 · 유나 − 시간 대운 午 · 민재 없음", () => {
    const echo = (p: (typeof books)[number]) => { const m = readMyeongri(MAT31_BOOKS[p].myeongri); return m.plan.echo.map(i => `${m.plan.rings[i].source} ${m.plan.rings[i].char}`); };
    expect(echo("P1")).toEqual(["대운 午"]);
    expect(echo("P1t0")).toEqual(["대운 午"]);
    expect(echo("P2")).toEqual([]);
  });
});

describe("0-② 사전 권유 꼴 「~야 → 결과」 — 때 꼴은 모습", () => {
  it("때를 뜻하는 「나서야 · 그제야 · 고서야 · 이제야」는 걸리지 않는다", () => {
    for (const t of ["누가 응원 한마디를 건네면 그제야 첫 줄을 실행하는 편이에요.", "산책을 한 바퀴 하고 나서야 부드러운 말로 다시 쓰는 편이에요.", "햇볕이 드는 창가 자리에 앉고서야 하루를 시작하는 편이에요.", "몇 해가 지나 이제야 그 말을 이해해요.", "두 해 뒤 표를 끊고 나서야 주변이 알게 돼요."]) {
      expect(adviceHits(t), t).toEqual([]);
      expect(isDirective(t), t).toBe(false);
    }
  });
  it("「~해야 → 결과」는 그대로 잡는다(본동사 「나서다」 포함) · 시키는 꼴은 처방 패턴이 따로 잡는다", () => {
    for (const t of ["골라야 실력이 따라와요.", "앞에 나서야 일이 풀려요.", "한 번 더 봐야 정확해요."]) expect(adviceHits(t), t).toContain("~야 → 결과(꼭 해야 함)");
    expect(isDirective("꽂힌 일에 기운을 다 쓰고 나서야 지친 줄 아니, 일의 중간마다 끊어 쉬는 종을 울려 두세요.")).toBe(true);
  });
});

describe("0-② 되살린 조후 장면 9줄 · 0-③ 보탬 · 흘림 규칙 모습 3줄", () => {
  const d = myeongriDict(), supp = myeongriSupplement();
  const KEYS = ["甲:winter", "乙:autumn", "乙:winter", "丙:summer", "丁:winter", "戊:summer", "戊:winter", "己:winter", "庚:winter"];
  it("9줄 = int4 id · from 원문 life.0 · 원문과 마지막 어절만 다름 · 해요체 · 처방 0 · 사전 모습에 든다", () => {
    for (const k of KEYS) {
      const id = `climate:${k}`, e = d.get("climate", k)!;
      const l = e.looks.find(x => x.src.startsWith(`int4:mr:${id}#looks.`));
      expect(l, id).toBeDefined();
      expect(l!.from).toBe(`${id}#life.0`);
      const o = e.left.find(x => x.src === l!.from)!;
      expect(toneOf(o.text)).toBe("니다");
      expect(toneOf(l!.text)).toBe("해요");
      expect(isDirective(l!.text), l!.text).toBe(false);
      const head = (s: string) => s.replace(/\s*\S+$/, "");
      expect(head(l!.text)).toBe(head(o.text));
      expect(sentencesOf(l!.text).length).toBe(1);
    }
    const n = Object.values(supp.entries).flatMap(v => v.looks ?? []).filter(l => l.id.startsWith("int4:")).length;
    expect(n).toBe(9);
  });
  it("규칙마다 모습 3줄 · 해요체 · 처방 0 · 보탬은 「그 기운이 맡은 쪽」이 살아나는 꼴(「그쪽 결이」 없음)", () => {
    for (const k of ["fill-add", "fill-flow"]) {
      const r = d.rules.get(k)!;
      expect(r.looks.length, k).toBe(3);
      expect(r.looks.map(l => l.src)).toEqual([0, 1, 2].map(i => `int31:mr:rule:${k}#looks.${i}`));
      for (const l of r.looks) { expect(toneOf(l.text), l.text).toBe("해요"); expect(isDirective(l.text), l.text).toBe(false); }
    }
    for (const l of d.rules.get("fill-add")!.looks) { expect(l.text).toContain("그 기운이 맡은 쪽"); expect(l.text).not.toContain("그쪽 결이"); }
  });
});
