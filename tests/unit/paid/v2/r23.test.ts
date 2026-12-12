// R-2.3 시험(INTERP-01 §39 · §40 · §41 · 작가 호출 0): 십성 · 일간 뜻에서 이름 짓는 규칙 빼기.
// PKG-1 01: 답의 카드 12 · 13장 나눔(fate 칸 · line.lead 카드 근거)은 되돌렸다 — 타로는 작가 · 브리프 밖(읽는 중 뽑기 · 02 재료 조립). 브리프 판 11.
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ANNUAL_BRIEF_VERSION, briefPool, cutNamingClause } from "../../../../src/lib/paid/v2/annualBrief";
import * as annualBriefModule from "../../../../src/lib/paid/v2/annualBrief";
import { annualFieldsOf, annualWriterSystem } from "../../../../src/lib/paid/v2/annualWriter";
import { myeongriDict, NAMING_RULE } from "../../../../src/lib/paid/v2/myeongriDict";
import { briefMarkdown, briefOfFixture, MAT31_BOOKS } from "../../../../tools/paid/v2-brief";

const have = (id: keyof typeof MAT31_BOOKS) => [MAT31_BOOKS[id].book, MAT31_BOOKS[id].input, MAT31_BOOKS[id].tarot, MAT31_BOOKS[id].ziwei, MAT31_BOOKS[id].myeongri].every(f => existsSync(f));
/** 음양 낱말(「마음의 · 묶음의」 같은 낱말 속 「음의」는 아님). */
const YIN_YANG = /(?<![가-힣])(음양|음의|양의|양간|음간)/;

describe("PKG-1 01 — R-2.3 답의 카드 칸을 되돌림(작가는 카드를 모른다)", () => {
  it("브리프 모듈에 타로 칸 함수(fateFields · lineCardFields)가 없다", () => {
    expect("fateFields" in annualBriefModule).toBe(false);
    expect("lineCardFields" in annualBriefModule).toBe(false);
  });
  it.skipIf(!have("R21C"))("칸 질문: fate 칸 없음 · line.lead = 그 영역의 올해 흐름 · 좋은 달 · 근거 — 브리프에 fate · line.lead 칸 없음 · 지시 31줄 그대로", () => {
    const br = briefOfFixture("R21C"), fields = annualFieldsOf(br), role = (p: string) => fields.find(f => f.path === p)?.role ?? "";
    expect(fields.filter(f => f.path.startsWith("fate")).map(f => f.path)).toEqual([]);
    expect(role("line.lead")).toBe("11장 나의 한 줄 · 풀이 — 그 영역의 올해 흐름 · 좋은 달 · 근거");
    expect(br.slots.filter(s => s.path === "fate" || s.path === "line.lead")).toEqual([]);
    expect(annualWriterSystem().split("\n").length).toBe(31);
  });
});

describe("R-2.3 이름 짓는 규칙(생 · 극 · 음양 · 음의/양의)을 브리프에 넘기지 않음", () => {
  it("명리 사전 「왜」: 십성 · 일간 · 천간 · 12운성의 이름 짓는 규칙 문장을 건너뛰고 하는 일 뜻으로", () => {
    const d = myeongriDict();
    for (const kind of ["tenGod", "dayMaster", "stem", "stage", "shinsal"] as const) for (const e of d.entries.get(kind)?.values() ?? []) {
      if (e.why) { expect(YIN_YANG.test(e.why.text), e.why.src).toBe(false); expect(NAMING_RULE.test(e.why.text), e.why.src).toBe(false); }
    }
    expect(d.get("tenGod", "食神")?.why?.src).toBe("tenGod:食神#meaning.1");
    expect(d.get("dayMaster", "乙")?.why?.src).toBe("dayMaster:乙#meaning.2");
    // 데이터는 그대로 — 뺀 문장은 남은 줄(left)에 까닭과 함께 남는다.
    expect(d.get("tenGod", "食神")?.left.some(l => l.src === "tenGod:食神#meaning.0" && l.why.startsWith("이름 짓는 규칙"))).toBe(true);
  });
  it("재료 단위: foundation 십성 뜻은 하는 일 뜻만 · 해 뜻 첫 마디의 음양 규칙은 잘라 넘김 · 음양 낱말 단위 0", () => {
    const pool = briefPool().all;
    expect(pool.find(u => u.id === "foundation:ten_god:shi_shen")?.text).toBe("식신 — 지속적으로 만들어 전달하는 가능성");
    expect(pool.find(u => u.id === "kv5.tgp.劫財.year.mean")?.text.startsWith("내 것을 나눠 가지려는 힘이 들어오는 해입니다.")).toBe(true);
    expect(pool.filter(u => YIN_YANG.test(u.text)).map(u => u.id)).toEqual([]);
    expect(cutNamingClause("나와 같은 오행이지만 음양이 달라, 내 것을 나눠 가지려는 힘이 들어오는 해입니다.")).toBe("내 것을 나눠 가지려는 힘이 들어오는 해입니다.");
    expect(cutNamingClause("내가 만들어 내는 기운이 들어오는 해입니다. 하고 싶은 일, 먹고 즐기는 일이 늘어나요.")).toBe("내가 만들어 내는 기운이 들어오는 해입니다. 하고 싶은 일, 먹고 즐기는 일이 늘어나요.");
  });
  it.skipIf(!have("R21C") || !have("R21F"))("두 권 브리프(C · F): 판 annual-brief-11(PKG-1) · 단위에 음양 낱말 0 · 브리프 검사 0", () => {
    expect(ANNUAL_BRIEF_VERSION).toBe("annual-brief-11");
    for (const id of ["R21C", "R21F"] as const) {
      const br = briefOfFixture(id), md = briefMarkdown(br);
      expect(br.version).toBe("annual-brief-11");
      expect(br.slots.flatMap(s => s.units).filter(u => YIN_YANG.test(u.text)).map(u => u.id), id).toEqual([]);
      expect(md.split("## 브리프 검사")[1], id).toContain("8장 칸(타로 없음) 0");
    }
  });
});
